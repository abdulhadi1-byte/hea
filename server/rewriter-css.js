import { buildProxyUrl, resolveAgainstBase } from './codec.js';

// Spec-aware CSS rewriter for url(...) and @import rules.
// Protects CSS comments and leaves data:, blob:, and #fragment refs untouched.

export function rewriteCss(css, baseUrl, opts = {}) {
  if (!css || typeof css !== 'string') return { css: '', rewritten: 0 };
  let rewritten = 0;

  const rewriteSingleUrl = (raw) => {
    const trimmed = raw.trim();
    const resolved = resolveAgainstBase(trimmed, baseUrl);
    if (!resolved) return raw;
    rewritten++;
    return buildProxyUrl(resolved, opts);
  };

  // Tokenize comments vs active CSS so commented-out url(...) isn't altered
  const parts = css.split(/(\/\*[\s\S]*?\*\/)/g);
  for (let i = 0; i < parts.length; i++) {
    // Odd indices are comments
    if (i % 2 === 1) continue;
    let chunk = parts[i];

    // Rewrite @import "..." / @import '...' (without url())
    chunk = chunk.replace(
      /(@import\s+)(['"])((?:\\.|(?!\2).)*)\2/gi,
      (match, prefix, quote, target) => {
        const next = rewriteSingleUrl(target);
        if (next === target) return match;
        return `${prefix}${quote}${next}${quote}`;
      }
    );

    // Rewrite url("..."), url('...'), and url(...)
    chunk = chunk.replace(
      /url\(\s*(?:(['"])((?:\\.|(?!\1).)*)\1|([^)'"\s][^)]*?))\s*\)/gi,
      (match, quote, quotedVal, bareVal) => {
        const rawVal = quotedVal !== undefined ? quotedVal : bareVal;
        const next = rewriteSingleUrl(rawVal);
        if (next === rawVal) return match;
        const q = quote || '"';
        return `url(${q}${next}${q})`;
      }
    );

    parts[i] = chunk;
  }

  return { css: parts.join(''), rewritten };
}
