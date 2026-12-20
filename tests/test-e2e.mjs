import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { encodeUrl, decodeUrl, validateTargetUrl, isPrivateIp, buildProxyUrl } from '../server/codec.js';
import { checkAdblock } from '../server/adblock.js';
import { rewriteSetCookieHeaders, extractUpstreamCookieHeader, listHostCookies, buildClearCookieHeaders } from '../server/cookies.js';
import { rewriteCss } from '../server/rewriter-css.js';
import { rewriteJs } from '../server/rewriter-js.js';
import { rewriteHtml } from '../server/rewriter-html.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

let passed = 0;
async function test(name, fn) {
  await fn();
  console.log(`  PASS  ${name}`);
  passed++;
}

async function waitForServer(url, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const r = await fetch(url);
      if (r.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 120));
  }
  throw new Error(`Server at ${url} did not start in ${timeoutMs}ms`);
}

console.log('\n--- Unit Tests: Service-Workerless Proxy Engine ---');

await test('URL codec round-trips xor, b64, plain (including unicode & queries)', async () => {
  const urls = [
    'https://example.com/path?a=1&b=hello%20world#frag',
    'https://en.wikipedia.org/wiki/Café',
    'http://test.local:8080/search?q=chromebook+free',
  ];
  for (const codec of ['xor', 'b64', 'plain']) {
    for (const u of urls) {
      const enc = encodeUrl(u, codec);
      assert.equal(decodeUrl(enc), u, `codec=${codec} failed for ${u}`);
    }
  }
  assert.ok(!encodeUrl('https://github.com/secret', 'xor').includes('github'));
});

await test('SSRF guard blocks private/loopback/metadata/non-HTTP URLs', async () => {
  const blocked = [
    'http://127.0.0.1:8080/',
    'http://localhost:3000/admin',
    'http://10.0.0.5/',
    'http://172.16.4.2/',
    'http://192.168.1.1/',
    'http://169.254.169.254/latest/meta-data/',
    'http://[::1]/',
    'http://[::ffff:127.0.0.1]/',
    'file:///etc/passwd',
    'javascript:alert(1)',
    'http://user:pass@example.com/',
  ];
  for (const u of blocked) {
    const res = await validateTargetUrl(u, { allowPrivate: false });
    assert.equal(res.ok, false, `Should block ${u}`);
  }
  assert.equal(isPrivateIp('8.8.8.8'), false);
  assert.equal(isPrivateIp('10.2.3.4'), true);
  assert.equal(isPrivateIp('::1'), true);
  assert.equal(isPrivateIp('::ffff:7f00:1'), true);
});

await test('Adblock catches ads/trackers without false positives', async () => {
  assert.equal(checkAdblock('https://securepubads.g.doubleclick.net/tag/js/gpt.js').blocked, true);
  assert.equal(checkAdblock('https://www.google-analytics.com/analytics.js').blocked, true);
  assert.equal(checkAdblock('https://example.com/gtag/js?id=G-123').blocked, true);
  assert.equal(checkAdblock('https://ads.example.org/banner.js').blocked, true);
  assert.equal(checkAdblock('https://github.com/abdulhadi1-byte/hea').blocked, false);
  assert.equal(checkAdblock('https://example.com/blog/pixels-explained').blocked, false);
});

await test('Scoped cookie jar isolates sites & private tabs and preserves HttpOnly', async () => {
  const siteA = new URL('https://alpha.example.com/app/page');
  const siteB = new URL('https://beta.example.com/app/page');
  const setHeaders = rewriteSetCookieHeaders(
    ['sid=secretA; Path=/app; HttpOnly; Secure; SameSite=Lax', 'theme=dark; Path=/'],
    siteA,
    { privateMode: false, proxyIsHttps: true }
  );
  assert.equal(setHeaders.length, 2);
  assert.ok(setHeaders[0].includes('HttpOnly'));
  assert.ok(setHeaders[0].startsWith('__pxn__'));

  const browserCookieHeader = setHeaders.map((h) => h.split(';')[0]).join('; ');
  assert.equal(extractUpstreamCookieHeader(browserCookieHeader, siteA, false), 'sid=secretA; theme=dark');
  assert.equal(extractUpstreamCookieHeader(browserCookieHeader, siteB, false), '');
  assert.equal(extractUpstreamCookieHeader(browserCookieHeader, siteA, true), '');
  assert.equal(extractUpstreamCookieHeader(browserCookieHeader, new URL('https://alpha.example.com/other'), false), 'theme=dark');

  const listed = listHostCookies(browserCookieHeader, 'alpha.example.com', false);
  assert.equal(listed.length, 2);
  const cleared = buildClearCookieHeaders(browserCookieHeader, { host: 'alpha.example.com', scope: 'host', privateMode: false });
  assert.equal(cleared.length, 2);
});

await test('CSS rewriter handles url(), @import, comments, data:, #fragment', async () => {
  const css = `
    /* url(/ignored-in-comment.png) */
    @import "/styles/reset.css";
    .hero { background: url(../img/bg.png); mask: url(#clip1); }
    .icon { src: url("data:image/svg+xml,<svg/>"); }
  `;
  const { css: out, rewritten } = rewriteCss(css, 'https://example.com/assets/app.css', { codec: 'plain' });
  assert.equal(rewritten, 2);
  assert.ok(out.includes('url(/ignored-in-comment.png)'));
  assert.ok(out.includes('url(#clip1)'));
  assert.ok(out.includes('data:image/svg+xml'));
  assert.ok(out.includes(buildProxyUrl('https://example.com/styles/reset.css', { codec: 'plain' })));
  assert.ok(out.includes(buildProxyUrl('https://example.com/img/bg.png', { codec: 'plain' })));
});

await test('JS rewriter accurately rewrites ES module static/dynamic imports without breaking regexes', async () => {
  const js = `
    import util from './util.js';
    export { helper } from '/lib/helper.js';
    const lazy = () => import('../chunks/page.js');
    importScripts('/worker-dep.js');
    const rx = /from '\\/not-an-import'/g;
  `;
  const { code, rewritten } = await rewriteJs(js, 'https://example.com/app/main.js', { codec: 'plain' });
  assert.equal(rewritten, 4);
  assert.ok(code.includes(buildProxyUrl('https://example.com/app/util.js', { codec: 'plain' })));
  assert.ok(code.includes(buildProxyUrl('https://example.com/lib/helper.js', { codec: 'plain' })));
  assert.ok(code.includes(buildProxyUrl('https://example.com/chunks/page.js', { codec: 'plain' })));
  assert.ok(code.includes(buildProxyUrl('https://example.com/worker-dep.js', { codec: 'plain' })));
  assert.ok(code.includes(`/from '\\/not-an-import'/g`));
});

await test('HTML rewriter handles <base>, CSP/SRI removal, ads, forms, targets, and shim injection', async () => {
  const html = `<!doctype html>
    <html>
      <head>
        <base href="https://docs.example.com/v2/">
        <meta http-equiv="Content-Security-Policy" content="default-src 'self'">
        <meta name="referrer" content="no-referrer">
        <meta http-equiv="refresh" content="5;url=next.html">
        <script src="https://www.googletagmanager.com/gtag/js?id=G-1"></script>
        <link rel="stylesheet" href="theme.css" integrity="sha384-abc" crossorigin="anonymous">
      </head>
      <body>
        <a href="guide.html" target="_top">Guide</a>
        <a href="https://other.org" target="_blank">External</a>
        <img srcset="a.png 1x, b.png 2x" src="a.png">
        <div style="background:url(bg.jpg)"></div>
        <form action="/search" method="GET"><input name="q"></form>
      </body>
    </html>`;
  const res = await rewriteHtml(html, 'https://example.com/start', { codec: 'plain', adblock: true });
  assert.equal(res.blockedCount, 1);
  assert.ok(res.rewrittenCount >= 6);
  assert.ok(!res.html.includes('default-src'));
  assert.ok(!res.html.includes('integrity='));
  assert.ok(!res.html.includes('gtag/js?id=G-1'));
  assert.ok(!res.html.includes('content="no-referrer"'));
  assert.ok(res.html.includes('data-px-shim="1"'));
  assert.ok(res.html.includes('target="_self"'));
  assert.ok(res.html.includes('target="_blank"'));
  assert.ok(res.html.includes(buildProxyUrl('https://docs.example.com/v2/guide.html', { codec: 'plain' })));
  assert.ok(res.html.includes(buildProxyUrl('https://docs.example.com/v2/theme.css', { codec: 'plain' })));
  assert.ok(res.html.includes(buildProxyUrl('https://docs.example.com/v2/next.html', { codec: 'plain' })));
  assert.ok(res.html.includes(buildProxyUrl('https://docs.example.com/search', { codec: 'plain' })));
});

await test('Strictly zero navigator.serviceWorker.register calls in repo', async () => {
  const dirs = ['src', 'server', 'api', 'public'];
  const checkFile = (f) => {
    const content = fs.readFileSync(f, 'utf8');
    assert.ok(!/serviceWorker\s*\.\s*register\s*\(/i.test(content), `Found SW registration in ${f}`);
  };
  for (const d of dirs) {
    const full = path.join(rootDir, d);
    if (!fs.existsSync(full)) continue;
    const walk = (p) => {
      for (const entry of fs.readdirSync(p, { withFileTypes: true })) {
        const ep = path.join(p, entry.name);
        if (entry.isDirectory()) walk(ep);
        else if (/\.(js|mjs|ts|tsx|html|json)$/.test(entry.name)) checkFile(ep);
      }
    };
    walk(full);
  }
  checkFile(path.join(rootDir, 'index.html'));
});

console.log('\n--- Integration Tests: Live Express Server + Mock Target ---');

// Spin up a mock target web server exercising framing headers, cookies, redirects, POST, Reader XSS
const mockServer = http.createServer((req, res) => {
  if (req.url === '/page') {
    res.writeHead(200, {
      'Content-Type': 'text/html; charset=utf-8',
      'X-Frame-Options': 'DENY',
      'Content-Security-Policy': "frame-ancestors 'none'",
      'Set-Cookie': 'session=mock123; Path=/; HttpOnly',
    });
    res.end(`<!doctype html><html><head><title>Mock Target</title></head><body>
      <article>
        <h1>Chromebook Proxy Architecture</h1>
        <p>This article explains why a service-workerless rewriting proxy works well on managed Chromebooks without Linux. It strips restrictive framing headers and rewrites links cleanly for fast browsing.</p>
        <p>Additional paragraph content ensures Readability scores this page accurately with plenty of words for extraction and sanitization testing.</p>
        <script>window.__evil = true;</script>
        <img src="/logo.png" onerror="alert('xss')" alt="logo">
      </article>
      <a href="/check-cookie">Check Cookie</a>
    </body></html>`);
    return;
  }
  if (req.url === '/check-cookie') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ cookie: req.headers.cookie || '' }));
    return;
  }
  if (req.url === '/redirect') {
    res.writeHead(302, { Location: '/page' });
    res.end();
    return;
  }
  if (req.url === '/echo' && req.method === 'POST') {
    const chunks = [];
    req.on('data', (c) => chunks.push(c));
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ method: 'POST', body: Buffer.concat(chunks).toString('utf8') }));
    });
    return;
  }
  if (req.url === '/api/data.json') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ fallback: 'ok' }));
    return;
  }
  res.writeHead(404);
  res.end('not found');
});

await new Promise((r) => mockServer.listen(0, '127.0.0.1', r));
const mockPort = mockServer.address().port;
const mockBase = `http://127.0.0.1:${mockPort}`;

// 1) Server with ALLOW_PRIVATE_HOSTS=1 for local mock integration tests
const proxyPort = 3981;
const proxyProc = spawn('node', ['server/index.js'], {
  cwd: rootDir,
  env: { ...process.env, PORT: String(proxyPort), HOST: '127.0.0.1', ALLOW_PRIVATE_HOSTS: '1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

// 2) Server with default SSRF protection enabled
const securePort = 3982;
const secureProc = spawn('node', ['server/index.js'], {
  cwd: rootDir,
  env: { ...process.env, PORT: String(securePort), HOST: '127.0.0.1', ALLOW_PRIVATE_HOSTS: '0' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

try {
  await waitForServer(`http://127.0.0.1:${proxyPort}/api/health`);
  await waitForServer(`http://127.0.0.1:${securePort}/api/health`);

  await test('/api/health reports service-workerless mode and zero SWs', async () => {
    const r = await fetch(`http://127.0.0.1:${securePort}/api/health`);
    const d = await r.json();
    assert.equal(d.ok, true);
    assert.equal(d.mode, 'service-workerless');
    assert.equal(d.serviceWorker, false);
    assert.equal(d.ssrfProtection, true);
  });

  await test('SSRF protection blocks 127.0.0.1 with HTTP 403 by default', async () => {
    const r = await fetch(`http://127.0.0.1:${securePort}/api/proxy?u=${encodeUrl(mockBase + '/page', 'xor')}`);
    assert.equal(r.status, 403);
    const html = await r.text();
    assert.ok(html.includes('SSRF protection'));
  });

  await test('Proxy strips X-Frame-Options & CSP, injects shim, rewrites Set-Cookie', async () => {
    const r = await fetch(`http://127.0.0.1:${proxyPort}/api/proxy?u=${encodeUrl(mockBase + '/page', 'xor')}`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-frame-options'), null);
    assert.equal(r.headers.get('content-security-policy'), null);
    assert.equal(r.headers.get('x-px-mode'), 'service-workerless');
    const setCookies = r.headers.getSetCookie();
    assert.equal(setCookies.length, 1);
    assert.ok(setCookies[0].startsWith('__pxn__'));
    const html = await r.text();
    assert.ok(html.includes('data-px-shim="1"'));
    assert.ok(html.includes('/api/proxy?u='));

    // Follow-up request sends scoped cookie back upstream
    const cookiePair = setCookies[0].split(';')[0];
    const r2 = await fetch(`http://127.0.0.1:${proxyPort}/api/proxy?u=${encodeUrl(mockBase + '/check-cookie', 'xor')}`, {
      headers: { Cookie: cookiePair },
    });
    const d2 = await r2.json();
    assert.equal(d2.cookie, 'session=mock123');
  });

  await test('Proxy rewrites 302 Location redirects into /api/proxy', async () => {
    const r = await fetch(`http://127.0.0.1:${proxyPort}/api/proxy?u=${encodeUrl(mockBase + '/redirect', 'xor')}`, {
      redirect: 'manual',
    });
    assert.equal(r.status, 302);
    const loc = r.headers.get('location') || '';
    assert.ok(loc.startsWith('/api/proxy?u='));
  });

  await test('Proxy forwards POST request body accurately', async () => {
    const r = await fetch(`http://127.0.0.1:${proxyPort}/api/proxy?u=${encodeUrl(mockBase + '/echo', 'xor')}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'q=chromebook&lang=en',
    });
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.method, 'POST');
    assert.equal(d.body, 'q=chromebook&lang=en');
  });

  await test('Referer fallback transparently proxies unrewritten relative fetch', async () => {
    const ref = `http://127.0.0.1:${proxyPort}/api/proxy?u=${encodeUrl(mockBase + '/page', 'xor')}`;
    const r = await fetch(`http://127.0.0.1:${proxyPort}/api/data.json`, {
      headers: { Referer: ref },
    });
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.fallback, 'ok');
  });

  await test('Reader Mode extracts article and strips <script> / onerror XSS vectors', async () => {
    const r = await fetch(`http://127.0.0.1:${proxyPort}/api/reader?u=${encodeURIComponent(mockBase + '/page')}`);
    assert.equal(r.status, 200);
    const d = await r.json();
    assert.equal(d.ok, true);
    assert.ok(d.content.includes('service-workerless'));
    assert.ok(!d.content.includes('<script'));
    assert.ok(!d.content.includes('onerror='));
  });

  await test('Static SPA serves built index.html & favicon.svg', async () => {
    const r = await fetch(`http://127.0.0.1:${securePort}/`);
    assert.equal(r.status, 200);
    const html = await r.text();
    assert.ok(html.includes('<title>Hea Browser</title>'));
    const f = await fetch(`http://127.0.0.1:${securePort}/favicon.svg`);
    assert.equal(f.status, 200);
  });

  await test('Live outbound HTTPS proxy works against github.com', async () => {
    const r = await fetch(`http://127.0.0.1:${securePort}/api/proxy?u=${encodeUrl('https://github.com/abdulhadi1-byte/hea', 'xor')}`);
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('x-frame-options'), null);
    assert.equal(r.headers.get('content-security-policy'), null);
    const html = await r.text();
    assert.ok(html.includes('data-px-shim="1"'));
    assert.ok(html.toLowerCase().includes('hea'));
  });
} finally {
  proxyProc.kill('SIGTERM');
  secureProc.kill('SIGTERM');
  mockServer.close();
}

console.log(`\nALL ${passed} TESTS PASSED!\n`);
