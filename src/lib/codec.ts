import type { UrlCodec, UserAgentPreset } from '../types';

const XOR_KEY = 0x5a;
const ENC = new TextEncoder();
const DEC = new TextDecoder();

function bytesToBase64Url(bytes: Uint8Array): string {
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToBytes(str: string): Uint8Array {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const bin = atob(padded + '='.repeat(padLen));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function encodeProxyUrl(rawUrl: string, codec: UrlCodec = 'xor'): string {
  const u = rawUrl.trim();
  if (!u) return '';
  if (codec === 'plain') return 'p.' + encodeURIComponent(u);
  const bytes = ENC.encode(u);
  if (codec === 'b64') return 'b.' + bytesToBase64Url(bytes);
  const out = new Uint8Array(bytes.length);
  for (let i = 0; i < bytes.length; i++) {
    out[i] = bytes[i] ^ ((XOR_KEY + i * 7) & 0xff);
  }
  return 'x.' + bytesToBase64Url(out);
}

export function decodeProxyUrl(encoded: string): string | null {
  if (!encoded) return null;
  try {
    if (encoded.startsWith('p.')) return decodeURIComponent(encoded.slice(2));
    if (encoded.startsWith('b.')) return DEC.decode(base64UrlToBytes(encoded.slice(2)));
    if (encoded.startsWith('x.')) {
      const bytes = base64UrlToBytes(encoded.slice(2));
      const out = new Uint8Array(bytes.length);
      for (let i = 0; i < bytes.length; i++) {
        out[i] = bytes[i] ^ ((XOR_KEY + i * 7) & 0xff);
      }
      return DEC.decode(out);
    }
    if (/^https?:\/\//i.test(encoded)) return encoded;
    return null;
  } catch {
    return null;
  }
}

export function buildProxyEndpoint(
  targetUrl: string,
  opts: { codec: UrlCodec; privateMode: boolean; adblock: boolean; ua: UserAgentPreset; raw?: boolean }
): string {
  const params = new URLSearchParams();
  params.set('u', encodeProxyUrl(targetUrl, opts.codec));
  if (opts.privateMode) params.set('p', '1');
  if (!opts.adblock) params.set('ab', '0');
  if (opts.ua && opts.ua !== 'chromeos') params.set('ua', opts.ua);
  if (opts.raw) params.set('raw', '1');
  return '/api/proxy?' + params.toString();
}

export function buildFaviconEndpoint(url: string): string {
  if (!url || url.startsWith('about:')) return '/favicon.svg';
  try {
    const parsed = new URL(url);
    return '/api/favicon?u=' + encodeURIComponent(parsed.origin + '/favicon.ico');
  } catch {
    return '/favicon.svg';
  }
}
