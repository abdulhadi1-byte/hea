import * as cheerio from 'cheerio';
import { buildProxyUrl, resolveAgainstBase } from './codec.js';
import { checkAdblock } from './adblock.js';
import { rewriteCss } from './rewriter-css.js';
import { rewriteJs } from './rewriter-js.js';
import { buildRuntimeShimScript } from './runtime-shim.js';

function rewriteSrcset(val, baseUrl, opts) {
  if (!val || typeof val !== 'string') return { value: val, count: 0 };
  let count = 0;
  const rewritten = val
    .split(',')
    .map((entry) => {
      const trimmed = entry.trim();
      if (!trimmed) return entry;
      const wsIdx = trimmed.search(/\s/);
      const urlPart = wsIdx === -1 ? trimmed : trimmed.slice(0, wsIdx);
      const descriptor = wsIdx === -1 ? '' : trimmed.slice(wsIdx);
      const resolved = resolveAgainstBase(urlPart, baseUrl);
      if (!resolved) return entry;
      count++;
      return buildProxyUrl(resolved, opts) + descriptor;
    })
    .join(', ');
  return { value: rewritten, count };
}

export async function rewriteHtml(html, pageUrl, opts = {}) {
  const isXhtml = Boolean(opts.isXhtml);
  const $ = cheerio.load(html, { xmlMode: isXhtml });
  const adblockEnabled = opts.adblock !== false;

  let rewrittenCount = 0;
  let blockedCount = 0;
  const blockedDomains = new Set();

  // Resolve <base href="..."> first so all relative URLs respect it
  let baseUrl = pageUrl;
  const baseEl = $('base[href]').first();
  if (baseEl.length) {
    const rawBase = baseEl.attr('href');
    const resolvedBase = resolveAgainstBase(rawBase, pageUrl);
    if (resolvedBase) {
      baseUrl = resolvedBase;
    }
    baseEl.remove();
  }

  // Remove existing referrer meta so our same-origin policy takes effect (server spoofs upstream Referer)
  $('meta[name="referrer"]').remove();

  // Strip restrictive security meta tags and rewrite meta refresh
  $('meta[http-equiv]').each((_, el) => {
    const $el = $(el);
    const equiv = ($el.attr('http-equiv') || '').toLowerCase().trim();
    if (
      equiv === 'content-security-policy' ||
      equiv === 'content-security-policy-report-only' ||
      equiv === 'x-frame-options' ||
      equiv === 'strict-transport-security'
    ) {
      $el.remove();
      return;
    }
    if (equiv === 'refresh') {
      const content = $el.attr('content') || '';
      const match = content.match(/^(\s*\d+\s*;\s*url\s*=\s*)(['"]?)([^'"]+)\2(.*)$/i);
      if (match) {
        const resolved = resolveAgainstBase(match[3], baseUrl);
        if (resolved) {
          $el.attr('content', `${match[1]}${buildProxyUrl(resolved, opts)}${match[4]}`);
          rewrittenCount++;
        }
      }
    }
  });

  // Remove integrity / nonce / crossorigin / ping attributes that break proxied assets
  $('[integrity]').removeAttr('integrity');
  $('[nonce]').removeAttr('nonce');
  $('[crossorigin]').removeAttr('crossorigin');
  $('[ping]').removeAttr('ping');

  // Rewrite target=_top / target=_parent to prevent breaking out of the browser shell
  $('[target]').each((_, el) => {
    const $el = $(el);
    const t = ($el.attr('target') || '').toLowerCase();
    if (t === '_top' || t === '_parent') {
      $el.attr('target', '_self');
    }
  });

  // Block ads & trackers directly in HTML (faster loading on Chromebooks!)
  if (adblockEnabled) {
    $('script[src], iframe[src], img[src]').each((_, el) => {
      const $el = $(el);
      const src = $el.attr('src');
      const resolved = resolveAgainstBase(src, baseUrl);
      if (!resolved) return;
      const check = checkAdblock(resolved, { enabled: true });
      if (check.blocked) {
        blockedCount++;
        if (check.domain) blockedDomains.add(check.domain);
        $el.remove();
      }
    });
    // Remove prefetch/preconnect hints to blocked ad domains
    $('link[rel="dns-prefetch"][href], link[rel="preconnect"][href], link[rel="preload"][href]').each((_, el) => {
      const $el = $(el);
      const href = $el.attr('href');
      const resolved = resolveAgainstBase(href, baseUrl);
      if (!resolved) return;
      const check = checkAdblock(resolved, { enabled: true });
      if (check.blocked) {
        blockedCount++;
        $el.remove();
      }
    });
  }

  // Rewrite single-URL attributes
  const singleAttrs = [
    { sel: 'a[href], area[href], link[href]', attr: 'href' },
    { sel: 'script[src], img[src], iframe[src], frame[src], source[src], video[src], audio[src], track[src], embed[src], input[src]', attr: 'src' },
    { sel: 'img[data-src], source[data-src], iframe[data-src]', attr: 'data-src' },
    { sel: 'form[action]', attr: 'action' },
    { sel: 'button[formaction], input[formaction]', attr: 'formaction' },
    { sel: 'video[poster]', attr: 'poster' },
    { sel: 'object[data]', attr: 'data' },
    { sel: '[background]', attr: 'background' },
    { sel: 'image[href], use[href], feImage[href]', attr: 'href' },
    { sel: 'image[xlink\\:href], use[xlink\\:href], a[xlink\\:href]', attr: 'xlink:href' },
  ];

  for (const { sel, attr } of singleAttrs) {
    $(sel).each((_, el) => {
      const $el = $(el);
      const raw = $el.attr(attr);
      if (!raw) return;
      const resolved = resolveAgainstBase(raw, baseUrl);
      if (!resolved) return;
      // Leave canonical / alternate links unproxied? Better to leave rel="canonical" readable or skip.
      if (attr === 'href' && el.tagName?.toLowerCase() === 'link') {
        const rel = ($el.attr('rel') || '').toLowerCase();
        if (rel === 'canonical' || rel === 'alternate' || rel === 'shortlink') return;
        if (rel === 'dns-prefetch' || rel === 'preconnect') {
          $el.remove();
          return;
        }
      }
      $el.attr(attr, buildProxyUrl(resolved, opts));
      rewrittenCount++;
    });
  }

  // Rewrite srcset & imagesrcset & data-srcset
  for (const attr of ['srcset', 'imagesrcset', 'data-srcset']) {
    $(`[${attr}]`).each((_, el) => {
      const $el = $(el);
      const val = $el.attr(attr);
      if (!val) return;
      const res = rewriteSrcset(val, baseUrl, opts);
      $el.attr(attr, res.value);
      rewrittenCount += res.count;
    });
  }

  // Rewrite <style> blocks
  $('style').each((_, el) => {
    const $el = $(el);
    const css = $el.html() || '';
    if (!css.trim()) return;
    const res = rewriteCss(css, baseUrl, opts);
    $el.html(res.css);
    rewrittenCount += res.rewritten;
  });

  // Rewrite inline style="..." attributes
  $('[style]').each((_, el) => {
    const $el = $(el);
    const css = $el.attr('style') || '';
    if (!css.includes('url(') && !css.includes('@import')) return;
    const res = rewriteCss(css, baseUrl, opts);
    $el.attr('style', res.css);
    rewrittenCount += res.rewritten;
  });

  // Rewrite inline <script> blocks (ES modules & importScripts only — safe AST-verified)
  const scriptTasks = [];
  $('script:not([src])').each((_, el) => {
    const $el = $(el);
    const type = ($el.attr('type') || '').toLowerCase().trim();
    if (
      type === 'application/json' ||
      type === 'application/ld+json' ||
      type === 'importmap' ||
      type === 'text/template' ||
      type === 'text/html'
    ) {
      return;
    }
    const code = $el.html() || '';
    if (!code.trim()) return;
    if (/\b(import|export|importScripts)\b/.test(code)) {
      scriptTasks.push(
        rewriteJs(code, baseUrl, opts).then((res) => {
          if (res.rewritten > 0) {
            $el.text(res.code);
            rewrittenCount += res.rewritten;
          }
        })
      );
    }
  });
  if (scriptTasks.length) {
    await Promise.all(scriptTasks);
  }

  // Inject runtime shim right at the top of <head>
  let parsedUrl;
  try {
    parsedUrl = new URL(pageUrl);
  } catch {
    parsedUrl = new URL('https://example.com/');
  }

  const shimCode = buildRuntimeShimScript({
    url: parsedUrl.href,
    origin: parsedUrl.origin,
    host: parsedUrl.hostname,
    codec: opts.codec || 'xor',
    privateMode: Boolean(opts.privateMode),
    adblock: adblockEnabled,
    ua: opts.ua || 'chromeos',
    blockedCount,
    contentType: opts.contentType || 'text/html',
  });

  const referrerMeta = '<meta name="referrer" content="same-origin" data-px-meta="1">';
  const shimTag = `<script data-px-shim="1">${shimCode}</script>`;

  const head = $('head').first();
  if (head.length) {
    head.prepend(referrerMeta + shimTag);
  } else {
    const htmlEl = $('html').first();
    if (htmlEl.length) {
      htmlEl.prepend(`<head>${referrerMeta}${shimTag}</head>`);
    } else {
      $.root().prepend(`${referrerMeta}${shimTag}`);
    }
  }

  return {
    html: $.html(),
    rewrittenCount,
    blockedCount,
    blockedDomains: Array.from(blockedDomains),
  };
}
