import { buildProxyUrl, decodeUrl, encodeUrl, resolveAgainstBase, validateTargetUrl } from './codec.js';
import { checkAdblock, getBlocklistStats } from './adblock.js';
import { buildClearCookieHeaders, extractUpstreamCookieHeader, listHostCookies, rewriteSetCookieHeaders } from './cookies.js';
import { rewriteHtml } from './rewriter-html.js';
import { rewriteCss } from './rewriter-css.js';
import { rewriteJs } from './rewriter-js.js';

export const USER_AGENTS = {
  chromeos: 'Mozilla/5.0 (X11; CrOS x86_64 14541.0.0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  desktop: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  firefox: 'Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0',
  mobile: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1',
  lite: 'curl/8.7.1',
};

const STRIPPED_RESPONSE_HEADERS = new Set([
  'x-frame-options',
  'content-security-policy',
  'content-security-policy-report-only',
  'cross-origin-embedder-policy',
  'cross-origin-embedder-policy-report-only',
  'cross-origin-opener-policy',
  'cross-origin-opener-policy-report-only',
  'cross-origin-resource-policy',
  'permissions-policy',
  'feature-policy',
  'strict-transport-security',
  'expect-ct',
  'report-to',
  'reporting-endpoints',
  'nel',
  'content-encoding',
  'content-length',
  'transfer-encoding',
  'connection',
  'keep-alive',
  'alt-svc',
  'set-cookie',
  'set-cookie2',
]);

const DEFAULT_MAX_BYTES = Number(process.env.PROXY_MAX_BYTES || 12 * 1024 * 1024);
const REQUEST_TIMEOUT_MS = Number(process.env.PROXY_TIMEOUT_MS || 15000);
const START_TIME = Date.now();

function getHeader(req, name) {
  const val = req.headers?.[name.toLowerCase()];
  return Array.isArray(val) ? val[0] : val || '';
}

function getQuery(req) {
  if (req.query && typeof req.query === 'object') return req.query;
  try {
    const u = new URL(req.url || '/', 'http://localhost');
    return Object.fromEntries(u.searchParams.entries());
  } catch {
    return {};
  }
}

function isProxyHttps(req) {
  const xfProto = getHeader(req, 'x-forwarded-proto');
  if (xfProto) return xfProto.split(',')[0].trim() === 'https';
  return Boolean(req.socket?.encrypted);
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function renderErrorPage({ title, heading, message, url, status = 502, hint }) {
  const safeUrl = escapeHtml(url || '');
  const safeHeading = escapeHtml(heading);
  const safeMsg = escapeHtml(message);
  const safeHint = escapeHtml(hint || 'Try Reader Mode, switch User-Agent in Settings, or check that the URL is reachable.');
  const readerBtn = url
    ? `<button onclick="parent.postMessage({__px:true,type:'switch-mode',payload:{mode:'reader',url:${JSON.stringify(String(url))}}},'*')" class="btn secondary">Try Reader Mode</button>`
    : '';
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width,initial-scale=1" />
<title>${escapeHtml(title || heading)} — Hea Browser</title>
<style>
  * { box-sizing: border-box; }
  body {
    margin: 0; min-height: 100vh; display: grid; place-items: center; padding: 24px;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, sans-serif;
    background: #f5f7fa; color: #0f172a;
  }
  @media (prefers-color-scheme: dark) {
    body { background: #0f1115; color: #e5e7eb; }
    .card { background: #181b21 !important; border-color: #262b35 !important; }
    .muted { color: #9ca3af !important; }
    .url { background: #111318 !important; border-color: #262b35 !important; color: #cbd5e1 !important; }
    .btn.secondary { background: #22262f !important; color: #e5e7eb !important; border-color: #323846 !important; }
  }
  .card {
    max-width: 540px; width: 100%; background: #ffffff; border: 1px solid #e2e8f0;
    border-radius: 16px; padding: 28px 32px; box-shadow: 0 8px 30px rgba(15,23,42,0.06);
  }
  .badge {
    display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px;
    border-radius: 999px; background: #eff6ff; color: #2563eb; font-size: 12px;
    font-weight: 600; margin-bottom: 14px;
  }
  h1 { font-size: 20px; line-height: 1.3; margin: 0 0 8px; font-weight: 650; }
  p { margin: 0 0 12px; line-height: 1.55; font-size: 14px; }
  .muted { color: #64748b; font-size: 13px; }
  .url {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 12px;
    padding: 9px 12px; border-radius: 8px; background: #f8fafc; border: 1px solid #e2e8f0;
    word-break: break-all; margin: 14px 0; color: #334155;
  }
  .actions { display: flex; flex-wrap: wrap; gap: 10px; margin-top: 20px; }
  .btn {
    border: 1px solid transparent; border-radius: 8px; padding: 8px 14px;
    font-size: 13px; font-weight: 550; cursor: pointer; background: #2563eb; color: #fff;
  }
  .btn:hover { background: #1d4ed8; }
  .btn.secondary { background: #fff; color: #1e293b; border-color: #cbd5e1; }
  .btn.secondary:hover { opacity: 0.9; }
</style>
</head>
<body>
  <div class="card">
    <div class="badge">HTTP ${Number(status)} · Service-Workerless Proxy</div>
    <h1>${safeHeading}</h1>
    <p>${safeMsg}</p>
    ${safeUrl ? `<div class="url">${safeUrl}</div>` : ''}
    <p class="muted">${safeHint}</p>
    <div class="actions">
      <button class="btn" onclick="location.reload()">Try Again</button>
      ${readerBtn}
      <button class="btn secondary" onclick="parent.postMessage({__px:true,type:'go-home',payload:{}},'*')">New Tab</button>
    </div>
  </div>
</body>
</html>`;
}

async function readRawBody(req, maxBytes = 5 * 1024 * 1024) {
  if (req.body !== undefined && req.body !== null) {
    if (Buffer.isBuffer(req.body)) return req.body;
    if (typeof req.body === 'string') return Buffer.from(req.body);
    if (typeof req.body === 'object') {
      const ct = getHeader(req, 'content-type');
      if (ct.includes('application/x-www-form-urlencoded')) {
        return Buffer.from(new URLSearchParams(req.body).toString());
      }
      return Buffer.from(JSON.stringify(req.body));
    }
  }
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

function sendHtml(res, status, html, extraHeaders = {}) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-PX-Mode', 'service-workerless');
  for (const [k, v] of Object.entries(extraHeaders)) {
    res.setHeader(k, v);
  }
  res.end(html);
}

function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

function inferCodecFromEncoded(encoded) {
  if (typeof encoded === 'string') {
    if (encoded.startsWith('p.')) return 'plain';
    if (encoded.startsWith('b.')) return 'b64';
    if (encoded.startsWith('x.')) return 'xor';
  }
  return 'xor';
}

export async function handleProxyRequest(req, res, overrideTargetUrl = null) {
  const startedAt = Date.now();
  const method = (req.method || 'GET').toUpperCase();

  if (method === 'OPTIONS') {
    res.statusCode = 204;
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', '*');
    res.end();
    return;
  }

  const query = getQuery(req);
  const rawEncoded = query.u || '';
  const targetUrlStr = overrideTargetUrl || decodeUrl(rawEncoded);
  const codec = query.codec || inferCodecFromEncoded(rawEncoded);
  const privateMode = query.p === '1';
  const adblock = query.ab !== '0';
  const uaKey = USER_AGENTS[query.ua] ? query.ua : 'chromeos';
  const rawOnly = query.raw === '1';
  const rewriteOpts = { codec, privateMode, adblock, ua: uaKey };

  if (!targetUrlStr) {
    return sendHtml(
      res,
      400,
      renderErrorPage({
        status: 400,
        heading: 'Missing or invalid URL',
        message: 'The proxy request did not contain a valid encoded destination URL.',
      })
    );
  }

  const validation = await validateTargetUrl(targetUrlStr);
  if (!validation.ok) {
    return sendHtml(
      res,
      403,
      renderErrorPage({
        status: 403,
        heading: 'Address blocked by SSRF protection',
        message: validation.reason,
        url: targetUrlStr,
        hint: 'Hea blocks loopback, link-local, private LAN, and non-HTTP protocols to keep the proxy server safe.',
      })
    );
  }

  const targetUrl = validation.url;

  // Ad/tracker blocking at server edge
  const adCheck = checkAdblock(targetUrl.href, { enabled: adblock });
  if (adCheck.blocked) {
    res.statusCode = 204;
    res.setHeader('X-PX-Blocked', '1');
    res.setHeader('X-PX-Blocked-Reason', adCheck.reason || 'blocked');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.end();
    return;
  }

  // Construct sanitized upstream headers
  const upstreamHeaders = new Headers();
  upstreamHeaders.set('User-Agent', USER_AGENTS[uaKey]);
  upstreamHeaders.set('Accept', getHeader(req, 'accept') || 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8');
  upstreamHeaders.set('Accept-Language', getHeader(req, 'accept-language') || 'en-US,en;q=0.9');
  upstreamHeaders.set('Accept-Encoding', 'gzip, deflate, br');

  const contentTypeIn = getHeader(req, 'content-type');
  if (contentTypeIn) upstreamHeaders.set('Content-Type', contentTypeIn);

  const rangeIn = getHeader(req, 'range');
  if (rangeIn) upstreamHeaders.set('Range', rangeIn);

  // Spoof upstream Referer & Origin to match target site (never leak proxy host!)
  const incomingReferer = getHeader(req, 'referer');
  if (incomingReferer) {
    try {
      const refParsed = new URL(incomingReferer);
      if (refParsed.pathname === '/api/proxy') {
        const realRef = decodeUrl(refParsed.searchParams.get('u'));
        if (realRef) {
          upstreamHeaders.set('Referer', realRef);
        }
      }
    } catch {
      // ignore invalid referer
    }
  }
  if (!upstreamHeaders.has('Referer')) {
    upstreamHeaders.set('Referer', targetUrl.origin + '/');
  }
  if (method !== 'GET' && method !== 'HEAD') {
    upstreamHeaders.set('Origin', targetUrl.origin);
  }

  // Forward scoped cookies from the virtualized jar
  const upstreamCookie = extractUpstreamCookieHeader(getHeader(req, 'cookie'), targetUrl, privateMode);
  if (upstreamCookie) {
    upstreamHeaders.set('Cookie', upstreamCookie);
  }

  let body;
  if (method !== 'GET' && method !== 'HEAD') {
    try {
      const buf = await readRawBody(req);
      if (buf && buf.length > 0) body = buf;
    } catch {
      return sendHtml(
        res,
        413,
        renderErrorPage({
          status: 413,
          heading: 'Request body too large',
          message: 'The form submission or upload exceeded the maximum proxy request size.',
          url: targetUrl.href,
        })
      );
    }
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let upstreamRes;
  try {
    upstreamRes = await fetch(targetUrl.href, {
      method,
      headers: upstreamHeaders,
      body,
      redirect: 'manual',
      signal: controller.signal,
    });
  } catch (err) {
    clearTimeout(timer);
    const isTimeout = err?.name === 'AbortError';
    const causeMsg = err?.cause?.code || err?.cause?.message || err?.message || 'Network failure';
    return sendHtml(
      res,
      isTimeout ? 504 : 502,
      renderErrorPage({
        status: isTimeout ? 504 : 502,
        heading: isTimeout ? 'Site took too long to respond' : 'Could not reach this website',
        message: isTimeout
          ? `The remote server did not respond within ${Math.round(REQUEST_TIMEOUT_MS / 1000)} seconds.`
          : `Connection error: ${causeMsg}`,
        url: targetUrl.href,
        hint: 'Double-check the address. Note: in restricted sandboxes, only allowlisted outbound hosts can be reached; deploy Hea free to Vercel/Render for full public web access.',
      })
    );
  }
  clearTimeout(timer);

  // Track stripped headers for Inspector drawer
  const stripped = [];
  for (const [k] of upstreamRes.headers.entries()) {
    if (STRIPPED_RESPONSE_HEADERS.has(k.toLowerCase()) && k.toLowerCase() !== 'content-length' && k.toLowerCase() !== 'content-encoding' && k.toLowerCase() !== 'transfer-encoding' && k.toLowerCase() !== 'connection' && k.toLowerCase() !== 'keep-alive') {
      stripped.push(k);
    }
  }

  // Rewrite upstream Set-Cookie headers into stateless namespaced cookies
  const rawSetCookies = typeof upstreamRes.headers.getSetCookie === 'function'
    ? upstreamRes.headers.getSetCookie()
    : (upstreamRes.headers.get('set-cookie') ? [upstreamRes.headers.get('set-cookie')] : []);
  const rewrittenCookies = rewriteSetCookieHeaders(rawSetCookies, targetUrl, {
    privateMode,
    proxyIsHttps: isProxyHttps(req),
  });
  if (rewrittenCookies.length) {
    res.setHeader('Set-Cookie', rewrittenCookies);
  }

  // Handle redirects (3xx Location) manually so cookies & proxy URL stay intact
  if ([301, 302, 303, 307, 308].includes(upstreamRes.status)) {
    const loc = upstreamRes.headers.get('location');
    if (loc) {
      const resolved = resolveAgainstBase(loc, targetUrl.href);
      if (resolved) {
        const nextProxy = buildProxyUrl(resolved, rewriteOpts);
        res.statusCode = upstreamRes.status;
        res.setHeader('Location', nextProxy);
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-PX-Target-URL', targetUrl.href);
        res.setHeader('X-PX-Redirect-To', resolved);
        res.setHeader('X-PX-Mode', 'service-workerless');
        res.end();
        return;
      }
    }
  }

  // Copy safe response headers
  for (const [k, v] of upstreamRes.headers.entries()) {
    const lower = k.toLowerCase();
    if (STRIPPED_RESPONSE_HEADERS.has(lower)) continue;
    try {
      res.setHeader(k, v);
    } catch {
      // ignore invalid header values
    }
  }

  const contentType = (upstreamRes.headers.get('content-type') || 'application/octet-stream').toLowerCase();
  const contentDisp = (upstreamRes.headers.get('content-disposition') || '').toLowerCase();
  const isAttachment = contentDisp.includes('attachment');

  res.statusCode = upstreamRes.status;
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('X-Robots-Tag', 'noindex, nofollow');
  res.setHeader('X-PX-Mode', 'service-workerless');
  res.setHeader('X-PX-Target-URL', encodeURIComponent(targetUrl.href));
  res.setHeader('X-PX-Stripped-Headers', stripped.slice(0, 20).join(','));
  res.setHeader('X-PX-Elapsed-Ms', String(Date.now() - startedAt));
  res.setHeader('X-PX-Content-Type', contentType.split(';')[0].trim());

  if (method === 'HEAD') {
    res.end();
    return;
  }

  // Determine whether to rewrite body
  const isHtml = !rawOnly && !isAttachment && (contentType.includes('text/html') || contentType.includes('application/xhtml+xml'));
  const isCss = !rawOnly && !isAttachment && contentType.includes('text/css');
  const isJs = !rawOnly && !isAttachment && (
    contentType.includes('javascript') ||
    contentType.includes('ecmascript') ||
    contentType.includes('text/jscript')
  );
  const isSvg = !rawOnly && !isAttachment && contentType.includes('image/svg+xml');

  const declaredLen = Number(upstreamRes.headers.get('content-length') || 0);
  if (declaredLen > DEFAULT_MAX_BYTES && (isHtml || isCss || isJs || isSvg)) {
    return sendHtml(
      res,
      413,
      renderErrorPage({
        status: 413,
        heading: 'Page exceeded proxy rewrite limit',
        message: `This response is ${(declaredLen / 1024 / 1024).toFixed(1)} MB, exceeding the ${(DEFAULT_MAX_BYTES / 1024 / 1024).toFixed(0)} MB limit.`,
        url: targetUrl.href,
      })
    );
  }

  // Read body buffer with hard cap to protect free-tier serverless memory
  let buf;
  try {
    const ab = await upstreamRes.arrayBuffer();
    if (ab.byteLength > DEFAULT_MAX_BYTES) {
      return sendHtml(
        res,
        413,
        renderErrorPage({
          status: 413,
          heading: 'File too large for proxy tier',
          message: `The file is ${(ab.byteLength / 1024 / 1024).toFixed(1)} MB (limit: ${(DEFAULT_MAX_BYTES / 1024 / 1024).toFixed(0)} MB).`,
          url: targetUrl.href,
          hint: 'Free serverless hosts cap response payloads. Try opening the direct URL or self-hosting Hea on a stateful Node host.',
        })
      );
    }
    buf = Buffer.from(ab);
  } catch (err) {
    return sendHtml(
      res,
      502,
      renderErrorPage({
        status: 502,
        heading: 'Error reading response',
        message: err?.message || 'The remote response stream was interrupted.',
        url: targetUrl.href,
      })
    );
  }

  if (isHtml) {
    const htmlStr = buf.toString('utf8');
    const result = await rewriteHtml(htmlStr, targetUrl.href, {
      ...rewriteOpts,
      isXhtml: contentType.includes('application/xhtml+xml'),
      contentType: contentType.split(';')[0].trim(),
    });
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-PX-Rewritten-Count', String(result.rewrittenCount));
    res.setHeader('X-PX-Blocked-Count', String(result.blockedCount));
    if (result.blockedDomains.length) {
      res.setHeader('X-PX-Blocked-Domains', result.blockedDomains.slice(0, 12).join(','));
    }
    res.end(result.html);
    return;
  }

  if (isCss) {
    const cssStr = buf.toString('utf8');
    const result = rewriteCss(cssStr, targetUrl.href, rewriteOpts);
    res.setHeader('Content-Type', 'text/css; charset=utf-8');
    res.setHeader('X-PX-Rewritten-Count', String(result.rewritten));
    res.end(result.css);
    return;
  }

  if (isJs) {
    const jsStr = buf.toString('utf8');
    const result = await rewriteJs(jsStr, targetUrl.href, rewriteOpts);
    res.setHeader('Content-Type', contentType.split(';')[0].trim() + '; charset=utf-8');
    res.setHeader('X-PX-Rewritten-Count', String(result.rewritten));
    res.end(result.code);
    return;
  }

  if (isSvg) {
    const svgStr = buf.toString('utf8');
    const rewritten = svgStr.replace(
      /(href|xlink:href)\s*=\s*(["'])([^"']+)\2/gi,
      (m, attr, q, val) => {
        const resolved = resolveAgainstBase(val, targetUrl.href);
        return resolved ? `${attr}=${q}${buildProxyUrl(resolved, rewriteOpts)}${q}` : m;
      }
    );
    res.setHeader('Content-Type', 'image/svg+xml');
    res.end(rewritten);
    return;
  }

  // Binary pass-through (images, fonts, PDFs, audio, video chunks, JSON APIs)
  res.end(buf);
}

export async function handleFaviconRequest(req, res) {
  const query = getQuery(req);
  const rawUrl = query.u || '';
  const fallbackSvg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#64748b" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M3 12h18"/><ellipse cx="12" cy="12" rx="4" ry="9"/></svg>`;

  const validation = await validateTargetUrl(rawUrl);
  if (!validation.ok) {
    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.end(fallbackSvg);
    return;
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const r = await fetch(validation.url.href, {
      headers: { 'User-Agent': USER_AGENTS.chromeos },
      redirect: 'follow',
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!r.ok) throw new Error('not found');
    const ct = (r.headers.get('content-type') || '').toLowerCase();
    if (!ct.startsWith('image/')) throw new Error('not image');
    const buf = Buffer.from(await r.arrayBuffer());
    if (buf.length > 256 * 1024 || buf.length === 0) throw new Error('bad size');
    res.statusCode = 200;
    res.setHeader('Content-Type', ct);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.end(buf);
  } catch {
    clearTimeout(timer);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'image/svg+xml');
    res.setHeader('Cache-Control', 'public, max-age=3600');
    res.end(fallbackSvg);
  }
}

export async function handleSuggestRequest(req, res) {
  const query = getQuery(req);
  const q = String(query.q || '').trim();
  if (!q || q.length > 120) return sendJson(res, 200, []);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 2500);
  try {
    const r = await fetch(`https://duckduckgo.com/ac/?q=${encodeURIComponent(q)}&type=list`, {
      signal: controller.signal,
      headers: { 'User-Agent': USER_AGENTS.chromeos },
    });
    clearTimeout(timer);
    if (!r.ok) return sendJson(res, 200, []);
    const data = await r.json();
    const list = Array.isArray(data) && Array.isArray(data[1]) ? data[1].slice(0, 6) : [];
    return sendJson(res, 200, list);
  } catch {
    clearTimeout(timer);
    return sendJson(res, 200, []);
  }
}

export function handleCookiesRequest(req, res) {
  const query = getQuery(req);
  const action = query.action || 'list';
  const host = query.host || '';
  const privateMode = query.p === '1';
  const cookieHeader = getHeader(req, 'cookie');

  if (action === 'clear' || req.method === 'DELETE' || req.method === 'POST') {
    const scope = query.scope || (privateMode ? 'private' : 'host');
    const clearHeaders = buildClearCookieHeaders(cookieHeader, { host, scope, privateMode });
    if (clearHeaders.length) res.setHeader('Set-Cookie', clearHeaders);
    return sendJson(res, 200, { cleared: clearHeaders.length, scope, host });
  }

  const list = listHostCookies(cookieHeader, host, privateMode);
  return sendJson(res, 200, { host, privateMode, cookies: list });
}

export function handleHealthRequest(_req, res) {
  const isVercel = Boolean(process.env.VERCEL);
  return sendJson(res, 200, {
    ok: true,
    name: 'Hea Browser Proxy Engine',
    mode: 'service-workerless',
    serviceWorker: false,
    runtime: isVercel ? 'vercel-serverless' : `node-${process.version}`,
    ssrfProtection: process.env.ALLOW_PRIVATE_HOSTS !== '1',
    maxResponseBytes: DEFAULT_MAX_BYTES,
    timeoutMs: REQUEST_TIMEOUT_MS,
    blocklist: getBlocklistStats(),
    uptimeSeconds: Math.round((Date.now() - START_TIME) / 1000),
    sampleEncoded: encodeUrl('https://example.com', 'xor'),
  });
}

export function resolveRefererFallback(req) {
  const referer = getHeader(req, 'referer');
  if (!referer) return null;
  try {
    const refUrl = new URL(referer);
    if (refUrl.pathname !== '/api/proxy') return null;
    const realBase = decodeUrl(refUrl.searchParams.get('u'));
    if (!realBase) return null;
    const target = new URL(req.url || '/', realBase);
    if (target.protocol !== 'http:' && target.protocol !== 'https:') return null;
    return {
      targetUrl: target.href,
      privateMode: refUrl.searchParams.get('p') === '1',
      adblock: refUrl.searchParams.get('ab') !== '0',
      ua: refUrl.searchParams.get('ua') || 'chromeos',
    };
  } catch {
    return null;
  }
}
