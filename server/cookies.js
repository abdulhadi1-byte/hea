// Stateless per-host & private-namespace cookie jar.
// Encodes each upstream Set-Cookie onto the proxy origin using prefixed names
// so Site A's cookies never leak to Site B, and Private tabs remain isolated.

const PREFIX_NORMAL = '__pxn__';
const PREFIX_PRIVATE = '__pxp__';

function toB64Url(str) {
  return Buffer.from(str, 'utf8')
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromB64Url(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return Buffer.from(padded + '='.repeat(padLen), 'base64').toString('utf8');
}

function sanitizeCookieNamePart(name) {
  // Replace chars invalid in RFC 6265 cookie names using hex escape
  return name.replace(/[^A-Za-z0-9!#$%&'*+\-.^`|~]/g, (ch) => '_' + ch.charCodeAt(0).toString(16));
}

function parseRequestCookies(cookieHeader) {
  const map = [];
  if (!cookieHeader || typeof cookieHeader !== 'string') return map;
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const key = part.slice(0, eq).trim();
    const val = part.slice(eq + 1).trim();
    if (key) map.push({ key, val });
  }
  return map;
}

function domainMatches(requestHost, cookieDomain) {
  const reqHost = requestHost.toLowerCase();
  const dom = cookieDomain.toLowerCase().replace(/^\./, '');
  if (!dom) return false;
  if (reqHost === dom) return true;
  if (cookieDomain.startsWith('.')) {
    return reqHost.endsWith('.' + dom);
  }
  return reqHost === dom || reqHost.endsWith('.' + dom);
}

function pathMatches(requestPath, cookiePath) {
  const p = cookiePath || '/';
  if (requestPath === p) return true;
  if (requestPath.startsWith(p)) {
    if (p.endsWith('/')) return true;
    return requestPath[p.length] === '/';
  }
  return false;
}

export function extractUpstreamCookieHeader(proxyCookieHeader, targetUrl, privateMode = false) {
  const prefix = privateMode ? PREFIX_PRIVATE : PREFIX_NORMAL;
  const entries = parseRequestCookies(proxyCookieHeader);
  if (!entries.length) return '';

  const isHttps = targetUrl.protocol === 'https:';
  const reqHost = targetUrl.hostname.toLowerCase();
  const reqPath = targetUrl.pathname || '/';
  const out = [];

  for (const { key, val } of entries) {
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    const sep = rest.indexOf('__');
    if (sep === -1) continue;
    const rawHost = rest.slice(0, sep);
    let origDomain;
    try {
      origDomain = fromB64Url(rawHost);
    } catch {
      continue;
    }

    if (val.startsWith('px1:')) {
      const segs = val.slice(4).split(':');
      if (segs.length < 4) continue;
      try {
        const metaDomain = fromB64Url(segs[0]);
        const metaPath = fromB64Url(segs[1]);
        const flags = segs[2];
        const origVal = fromB64Url(segs[3]);
        const metaName = segs[4] ? fromB64Url(segs[4]) : null;
        if (!domainMatches(reqHost, metaDomain || origDomain)) continue;
        if (!pathMatches(reqPath, metaPath)) continue;
        if (flags.includes('s') && !isHttps) continue;
        const origName = metaName || rest.slice(sep + 2);
        out.push(`${origName}=${origVal}`);
      } catch {
        continue;
      }
    } else {
      // Plain fallback from client document.cookie writes
      if (!domainMatches(reqHost, origDomain)) continue;
      const origName = rest.slice(sep + 2);
      out.push(`${origName}=${val}`);
    }
  }

  return out.join('; ');
}

export function rewriteSetCookieHeaders(setCookieList, targetUrl, opts = {}) {
  const prefix = opts.privateMode ? PREFIX_PRIVATE : PREFIX_NORMAL;
  const proxyIsHttps = Boolean(opts.proxyIsHttps);
  const out = [];

  for (const raw of setCookieList) {
    if (!raw || typeof raw !== 'string') continue;
    const segments = raw.split(';');
    const first = segments[0]?.trim();
    if (!first) continue;
    const eq = first.indexOf('=');
    if (eq === -1) continue;
    const origName = first.slice(0, eq).trim();
    const origVal = first.slice(eq + 1).trim();
    if (!origName) continue;

    let domain = targetUrl.hostname.toLowerCase();
    let path = '/';
    let expires = null;
    let maxAge = null;
    let httpOnly = false;
    let secure = false;
    let sameSite = 'Lax';

    for (let i = 1; i < segments.length; i++) {
      const part = segments[i].trim();
      const peq = part.indexOf('=');
      const attrName = (peq === -1 ? part : part.slice(0, peq)).trim().toLowerCase();
      const attrVal = peq === -1 ? '' : part.slice(peq + 1).trim();
      if (attrName === 'domain' && attrVal) {
        const cleaned = attrVal.toLowerCase().replace(/^\./, '');
        if (cleaned && domainMatches(targetUrl.hostname, '.' + cleaned)) {
          domain = '.' + cleaned;
        }
      } else if (attrName === 'path' && attrVal) {
        path = attrVal.startsWith('/') ? attrVal : '/';
      } else if (attrName === 'expires' && attrVal) {
        expires = attrVal;
      } else if (attrName === 'max-age' && attrVal !== '') {
        maxAge = attrVal;
      } else if (attrName === 'httponly') {
        httpOnly = true;
      } else if (attrName === 'secure') {
        secure = true;
      } else if (attrName === 'samesite' && attrVal) {
        const s = attrVal.toLowerCase();
        sameSite = s === 'strict' ? 'Strict' : s === 'none' ? (proxyIsHttps ? 'None' : 'Lax') : 'Lax';
      }
    }

    const proxyName = `${prefix}${toB64Url(domain)}__${sanitizeCookieNamePart(origName)}`;
    const flags = (secure ? 's' : '') + (httpOnly ? 'h' : '');
    const encodedVal = `px1:${toB64Url(domain)}:${toB64Url(path)}:${flags}:${toB64Url(origVal)}:${toB64Url(origName)}`;

    const built = [`${proxyName}=${encodedVal}`, 'Path=/'];
    if (expires) built.push(`Expires=${expires}`);
    if (maxAge !== null) built.push(`Max-Age=${maxAge}`);
    if (httpOnly) built.push('HttpOnly');
    if (proxyIsHttps && secure) built.push('Secure');
    built.push(`SameSite=${sameSite}`);
    out.push(built.join('; '));
  }

  return out;
}

export function listHostCookies(proxyCookieHeader, host, privateMode = false) {
  const prefix = privateMode ? PREFIX_PRIVATE : PREFIX_NORMAL;
  const entries = parseRequestCookies(proxyCookieHeader);
  const results = [];
  const lowerHost = (host || '').toLowerCase();

  for (const { key, val } of entries) {
    if (!key.startsWith(prefix)) continue;
    const rest = key.slice(prefix.length);
    const sep = rest.indexOf('__');
    if (sep === -1) continue;
    let domain;
    try {
      domain = fromB64Url(rest.slice(0, sep));
    } catch {
      continue;
    }
    if (lowerHost && !domainMatches(lowerHost, domain)) continue;

    if (val.startsWith('px1:')) {
      const segs = val.slice(4).split(':');
      try {
        const metaDomain = fromB64Url(segs[0]);
        const metaPath = fromB64Url(segs[1]);
        const flags = segs[2] || '';
        const origName = segs[4] ? fromB64Url(segs[4]) : rest.slice(sep + 2);
        const origVal = fromB64Url(segs[3] || '');
        results.push({
          proxyName: key,
          name: origName,
          domain: metaDomain || domain,
          path: metaPath || '/',
          secure: flags.includes('s'),
          httpOnly: flags.includes('h'),
          preview: origVal.length > 24 ? origVal.slice(0, 24) + '…' : origVal,
        });
      } catch {
        // skip malformed
      }
    } else {
      results.push({
        proxyName: key,
        name: rest.slice(sep + 2),
        domain,
        path: '/',
        secure: false,
        httpOnly: false,
        preview: val.length > 24 ? val.slice(0, 24) + '…' : val,
      });
    }
  }
  return results;
}

export function buildClearCookieHeaders(proxyCookieHeader, opts = {}) {
  const entries = parseRequestCookies(proxyCookieHeader);
  const targetHost = opts.host ? opts.host.toLowerCase() : null;
  const scope = opts.scope || 'host'; // 'host' | 'private' | 'all'
  const out = [];

  for (const { key } of entries) {
    const isNormal = key.startsWith(PREFIX_NORMAL);
    const isPrivate = key.startsWith(PREFIX_PRIVATE);
    if (!isNormal && !isPrivate) continue;

    if (scope === 'private' && !isPrivate) continue;
    if (scope === 'host') {
      const prefix = opts.privateMode ? PREFIX_PRIVATE : PREFIX_NORMAL;
      if (!key.startsWith(prefix)) continue;
      const rest = key.slice(prefix.length);
      const sep = rest.indexOf('__');
      if (sep === -1) continue;
      let domain;
      try {
        domain = fromB64Url(rest.slice(0, sep));
      } catch {
        continue;
      }
      if (targetHost && !domainMatches(targetHost, domain)) continue;
    }

    out.push(`${key}=; Path=/; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT`);
  }

  return out;
}
