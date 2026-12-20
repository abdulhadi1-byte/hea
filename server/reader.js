import { parseHTML } from 'linkedom';
import { Readability } from '@mozilla/readability';
import * as cheerio from 'cheerio';
import { buildProxyUrl, resolveAgainstBase, validateTargetUrl } from './codec.js';
import { USER_AGENTS } from './proxy-handler.js';

const ALLOWED_TAGS = new Set([
  'article', 'section', 'div', 'span', 'p', 'br', 'hr',
  'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
  'ul', 'ol', 'li', 'dl', 'dt', 'dd',
  'blockquote', 'pre', 'code', 'kbd', 'samp',
  'strong', 'b', 'em', 'i', 'u', 's', 'mark', 'small', 'sub', 'sup', 'abbr', 'cite', 'q', 'time',
  'a', 'img', 'figure', 'figcaption', 'picture',
  'table', 'caption', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
]);

const ALLOWED_ATTRS = new Map([
  ['a', new Set(['href', 'title'])],
  ['img', new Set(['src', 'alt', 'title', 'width', 'height'])],
  ['td', new Set(['colspan', 'rowspan'])],
  ['th', new Set(['colspan', 'rowspan', 'scope'])],
  ['abbr', new Set(['title'])],
  ['time', new Set(['datetime'])],
]);

function sanitizeReaderHtml(dirtyHtml, baseUrl, opts) {
  const $ = cheerio.load(`<div id="__reader_root__">${dirtyHtml || ''}</div>`, { xmlMode: false });
  const root = $('#__reader_root__');

  // Remove dangerous elements completely
  root.find('script, style, iframe, frame, object, embed, form, input, button, textarea, select, svg, math, noscript, link, meta').remove();

  root.find('*').each((_, el) => {
    const tag = (el.tagName || '').toLowerCase();
    const $el = $(el);
    if (!ALLOWED_TAGS.has(tag)) {
      $el.replaceWith($el.contents());
      return;
    }
    const allowedForTag = ALLOWED_ATTRS.get(tag) || new Set();
    const attrs = el.attribs || {};
    for (const attr of Object.keys(attrs)) {
      if (!allowedForTag.has(attr.toLowerCase())) {
        $el.removeAttr(attr);
      }
    }
    if (tag === 'a') {
      const href = $el.attr('href');
      if (href) {
        const resolved = resolveAgainstBase(href, baseUrl);
        if (resolved) {
          $el.attr('href', resolved);
          $el.attr('data-px-link', '1');
        } else {
          $el.removeAttr('href');
        }
      }
    }
    if (tag === 'img') {
      const src = $el.attr('src');
      if (src) {
        const resolved = resolveAgainstBase(src, baseUrl);
        if (resolved) {
          $el.attr('src', buildProxyUrl(resolved, { codec: opts.codec, privateMode: opts.privateMode, adblock: opts.adblock }));
          $el.attr('loading', 'lazy');
        } else {
          $el.remove();
        }
      } else {
        $el.remove();
      }
    }
  });

  return root.html() || '';
}

export async function extractReaderArticle(targetUrl, opts = {}) {
  const validation = await validateTargetUrl(targetUrl);
  if (!validation.ok) {
    return { ok: false, status: 400, error: validation.reason };
  }

  const ua = USER_AGENTS[opts.ua] || USER_AGENTS.chromeos;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);

  let res;
  try {
    res = await fetch(validation.url.href, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        'User-Agent': ua,
        'Accept': 'text/html,application/xhtml+xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
    });
  } catch (err) {
    clearTimeout(timer);
    return { ok: false, status: 502, error: err?.name === 'AbortError' ? 'Timed out fetching article.' : `Failed to fetch article: ${err?.message || 'Network error'}` };
  }
  clearTimeout(timer);

  const finalUrl = res.url || validation.url.href;
  const finalCheck = await validateTargetUrl(finalUrl);
  if (!finalCheck.ok) {
    return { ok: false, status: 400, error: finalCheck.reason };
  }

  const html = await res.text();
  let parsedTitle = '';
  let byline = '';
  let siteName = '';
  let excerpt = '';
  let cleanHtml = '';
  let wordCount = 0;

  try {
    const { document } = parseHTML(html);
    const reader = new Readability(document, { charThreshold: 120 });
    const article = reader.parse();
    if (article && article.content) {
      parsedTitle = article.title || '';
      byline = article.byline || '';
      siteName = article.siteName || '';
      excerpt = article.excerpt || '';
      cleanHtml = sanitizeReaderHtml(article.content, finalUrl, opts);
      wordCount = (article.textContent || '').trim().split(/\s+/).filter(Boolean).length;
    }
  } catch {
    // Fallback to simple Cheerio extraction below
  }

  if (!cleanHtml) {
    const $ = cheerio.load(html);
    parsedTitle = $('title').first().text().trim() || new URL(finalUrl).hostname;
    $('script, style, nav, footer, header, aside, iframe, noscript, form').remove();
    const candidate = $('main, article, [role="main"], body').first().html() || '';
    cleanHtml = sanitizeReaderHtml(candidate, finalUrl, opts);
    const text = cheerio.load(cleanHtml).text().trim();
    wordCount = text.split(/\s+/).filter(Boolean).length;
  }

  const host = new URL(finalUrl).hostname;
  return {
    ok: true,
    url: finalUrl,
    host,
    title: parsedTitle || host,
    byline,
    siteName: siteName || host,
    excerpt,
    content: cleanHtml,
    wordCount,
    readingMinutes: Math.max(1, Math.round(wordCount / 220)),
  };
}
