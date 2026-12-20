import { init, parse } from 'es-module-lexer';
import { buildProxyUrl, resolveAgainstBase } from './codec.js';

let lexerReady = null;
async function ensureLexer() {
  if (!lexerReady) {
    lexerReady = typeof init === 'function' ? init() : init;
  }
  return lexerReady;
}

// Rewrites only spec-verified ES module static/dynamic imports using es-module-lexer
// so JS strings, regexes, and minified bundles are never corrupted.
export async function rewriteJs(code, baseUrl, opts = {}) {
  if (!code || typeof code !== 'string') return { code: '', rewritten: 0 };
  if (!/\b(import|export|importScripts)\b/.test(code)) {
    return { code, rewritten: 0 };
  }

  let rewritten = 0;
  let result = code;

  try {
    await ensureLexer();
    const [imports] = parse(code);
    if (imports && imports.length > 0) {
      const edits = [];
      for (const imp of imports) {
        // Support es-module-lexer v2 ({ specifier, start, end, type }) and v1 ({ n, s, e, d })
        const spec = imp.specifier ?? imp.n;
        const rawStart = imp.start ?? imp.s;
        const rawEnd = imp.end ?? imp.e;
        if (typeof spec !== 'string' || typeof rawStart !== 'number' || typeof rawEnd !== 'number') {
          continue;
        }
        const isUrlOrPath =
          spec.startsWith('/') ||
          spec.startsWith('./') ||
          spec.startsWith('../') ||
          spec.startsWith('http://') ||
          spec.startsWith('https://') ||
          spec.startsWith('//');
        if (!isUrlOrPath) continue;

        const resolved = resolveAgainstBase(spec, baseUrl);
        if (!resolved) continue;
        const proxied = buildProxyUrl(resolved, opts);

        const slice = code.slice(rawStart, rawEnd);
        if (slice === spec) {
          edits.push({ start: rawStart, end: rawEnd, replacement: proxied });
        } else if (
          slice.length === spec.length + 2 &&
          (slice[0] === "'" || slice[0] === '"' || slice[0] === '`') &&
          slice[0] === slice[slice.length - 1] &&
          slice.slice(1, -1) === spec
        ) {
          edits.push({ start: rawStart + 1, end: rawEnd - 1, replacement: proxied });
        }
      }

      if (edits.length > 0) {
        edits.sort((a, b) => b.start - a.start);
        for (const edit of edits) {
          result = result.slice(0, edit.start) + edit.replacement + result.slice(edit.end);
          rewritten++;
        }
      }
    }
  } catch {
    // Non-module or unparseable JS — leave original untouched
  }

  // Also rewrite unambiguous literal importScripts('...') calls for Web Workers
  result = result.replace(
    /\bimportScripts\s*\(\s*(['"])([^'"]+)\1\s*\)/g,
    (match, quote, spec) => {
      const resolved = resolveAgainstBase(spec, baseUrl);
      if (!resolved) return match;
      rewritten++;
      return `importScripts(${quote}${buildProxyUrl(resolved, opts)}${quote})`;
    }
  );

  return { code: result, rewritten };
}
