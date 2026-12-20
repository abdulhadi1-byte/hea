import dns from 'node:dns/promises';
import net from 'node:net';

const XOR_KEY = 0x5a;
const ENCODER = new TextEncoder();
const DECODER = new TextDecoder();

export const CODECS = ['xor', 'b64', 'plain'];

function bytesToBase64Url(bytes) {
  return Buffer.from(bytes)
    .toString('base64')
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function base64UrlToBytes(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  return new Uint8Array(Buffer.from(padded + '='.repeat(padLen), 'base64'));
}

export function encodeUrl(rawUrl, codec = 'xor') {
  const url = String(rawUrl ?? '').trim();
  if (!url) return '';
  if (codec === 'plain') {
    return 'p.' + encodeURIComponent(url);
  }
  if (codec === 'b64') {
    return 'b.' + bytesToBase64Url(ENCODER.encode(url));
  }
  const bytes = ENCODER.encode(url);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ ((XOR_KEY + i * 7) & 0xff);
  }
  return 'x.' + bytesToBase64Url(out);
}

export function decodeUrl(encoded) {
  const s = String(encoded ?? '').trim();
  if (!s) return null;
  try {
    if (s.startsWith('p.')) {
      return decodeURIComponent(s.slice(2));
    }
    if (s.startsWith('b.')) {
      return DECODER.decode(base64UrlToBytes(s.slice(2)));
    }
    if (s.startsWith('x.')) {
      const bytes = base64UrlToBytes(s.slice(2));
      const out = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) {
        out[i] = bytes[i] ^ ((XOR_KEY + i * 7) & 0xff);
      }
      return DECODER.decode(out);
    }
    if (/^https?:\/\//i.test(s)) {
      return s;
    }
    // Fallback raw base64url
    const decoded = DECODER.decode(base64UrlToBytes(s));
    if (/^https?:\/\//i.test(decoded)) return decoded;
    return null;
  } catch {
    return null;
  }
}

export function shouldSkipUrl(raw) {
  if (!raw || typeof raw !== 'string') return true;
  const trimmed = raw.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('#')) return true;
  if (/^(data|blob|javascript|mailto|tel|sms|about|chrome|chrome-extension|moz-extension|file|vbscript|cid|magnet):/i.test(trimmed)) {
    return true;
  }
  if (trimmed.startsWith('/api/proxy') || trimmed.startsWith('/api/reader') || trimmed.startsWith('/api/favicon')) {
    return true;
  }
  return false;
}

export function resolveAgainstBase(raw, baseUrl) {
  if (shouldSkipUrl(raw)) return null;
  const trimmed = raw.trim();
  try {
    const resolved = new URL(trimmed, baseUrl);
    if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') {
      return null;
    }
    return resolved.href;
  } catch {
    return null;
  }
}

export function buildProxyUrl(targetUrl, opts = {}) {
  const codec = CODECS.includes(opts.codec) ? opts.codec : 'xor';
  const params = new URLSearchParams();
  params.set('u', encodeUrl(targetUrl, codec));
  if (opts.privateMode) params.set('p', '1');
  if (opts.adblock === false) params.set('ab', '0');
  if (opts.ua && opts.ua !== 'chromeos') params.set('ua', opts.ua);
  if (opts.raw) params.set('raw', '1');
  return '/api/proxy?' + params.toString();
}

export function normalizeUserInputUrl(input) {
  const raw = String(input ?? '').trim();
  if (!raw) return null;
  if (/^https?:\/\//i.test(raw)) {
    try {
      return new URL(raw).href;
    } catch {
      return null;
    }
  }
  if (/^[a-z0-9-]+(\.[a-z0-9-]+)+([:/?#].*)?$/i.test(raw)) {
    try {
      return new URL('https://' + raw).href;
    } catch {
      return null;
    }
  }
  return null;
}

function ipv4ToInt(ip) {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return null;
  }
  return ((parts[0] << 24) >>> 0) + (parts[1] << 16) + (parts[2] << 8) + parts[3];
}

function isPrivateIpv4(ip) {
  const n = ipv4ToInt(ip);
  if (n === null) return true;
  const ranges = [
    [0x00000000, 0x00ffffff], // 0.0.0.0/8
    [0x0a000000, 0x0affffff], // 10.0.0.0/8
    [0x64400000, 0x647fffff], // 100.64.0.0/10 (CGNAT)
    [0x7f000000, 0x7fffffff], // 127.0.0.0/8
    [0xa9fe0000, 0xa9feffff], // 169.254.0.0/16 (link-local / cloud metadata)
    [0xac100000, 0xac1fffff], // 172.16.0.0/12
    [0xc0000000, 0xc00000ff], // 192.0.0.0/24
    [0xc0a80000, 0xc0a8ffff], // 192.168.0.0/16
    [0xc6120000, 0xc613ffff], // 198.18.0.0/15
    [0xe0000000, 0xffffffff], // multicast & reserved
  ];
  return ranges.some(([start, end]) => n >= start && n <= end);
}

export function isPrivateIp(ip) {
  const clean = ip.replace(/^\[|\]$/g, '').split('%')[0].toLowerCase();
  const ver = net.isIP(clean);
  if (ver === 4) return isPrivateIpv4(clean);
  if (ver === 6) {
    if (clean === '::' || clean === '::1' || clean === '0:0:0:0:0:0:0:1') return true;
    // IPv4-mapped IPv6
    const mapped = clean.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
    if (mapped) return isPrivateIpv4(mapped[1]);
    // Also hex form ::ffff:7f00:1
    const mappedHex = clean.match(/^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/);
    if (mappedHex) {
      const hi = parseInt(mappedHex[1], 16);
      const lo = parseInt(mappedHex[2], 16);
      const ip4 = `${(hi >> 8) & 255}.${hi & 255}.${(lo >> 8) & 255}.${lo & 255}`;
      return isPrivateIpv4(ip4);
    }
    // Unique local fc00::/7, link-local fe80::/10, multicast ff00::/8
    if (/^(fc|fd|fe8|fe9|fea|feb|ff)/.test(clean)) return true;
    return false;
  }
  return false;
}

export async function validateTargetUrl(rawUrl, opts = {}) {
  const allowPrivate = opts.allowPrivate ?? process.env.ALLOW_PRIVATE_HOSTS === '1';
  let parsed;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: 'Invalid URL format.' };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return { ok: false, reason: `Unsupported protocol "${parsed.protocol}". Only http:// and https:// are allowed.` };
  }
  if (parsed.username || parsed.password) {
    return { ok: false, reason: 'Embedded credentials in URLs are blocked for security.' };
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname) {
    return { ok: false, reason: 'Missing hostname.' };
  }

  if (!allowPrivate) {
    if (
      hostname === 'localhost' ||
      hostname.endsWith('.localhost') ||
      hostname.endsWith('.local') ||
      hostname.endsWith('.internal') ||
      hostname === 'metadata.google.internal'
    ) {
      return { ok: false, reason: 'Access to local or internal network addresses is blocked.' };
    }

    if (net.isIP(hostname) && isPrivateIp(hostname)) {
      return { ok: false, reason: 'Access to private or loopback IP addresses is blocked.' };
    }

    // DNS check to defend against DNS rebinding
    if (!net.isIP(hostname)) {
      try {
        const records = await dns.lookup(hostname, { all: true, verbatim: true });
        for (const rec of records) {
          if (isPrivateIp(rec.address)) {
            return { ok: false, reason: `Blocked: "${hostname}" resolves to a private IP address.` };
          }
        }
      } catch (err) {
        // Let actual fetch produce a nicer DNS error page if unresolved
        if (err && (err.code === 'ENOTFOUND' || err.code === 'EAI_AGAIN')) {
          return { ok: false, reason: `Could not resolve hostname "${hostname}".` };
        }
      }
    }
  }

  return { ok: true, url: parsed };
}
