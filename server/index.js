import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import {
  handleCookiesRequest,
  handleFaviconRequest,
  handleHealthRequest,
  handleProxyRequest,
  handleSuggestRequest,
  resolveRefererFallback,
} from './proxy-handler.js';
import { extractReaderArticle } from './reader.js';
import { buildProxyUrl } from './codec.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const distDir = path.join(rootDir, 'dist');

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', true);

// API Routes
app.get('/api/health', (req, res) => handleHealthRequest(req, res));
app.get('/api/suggest', (req, res) => handleSuggestRequest(req, res));
app.get('/api/favicon', (req, res) => handleFaviconRequest(req, res));
app.all('/api/cookies', (req, res) => handleCookiesRequest(req, res));

app.get('/api/reader', async (req, res) => {
  const url = String(req.query.u || '').trim();
  if (!url) {
    return res.status(400).json({ ok: false, error: 'Missing ?u= URL parameter.' });
  }
  const result = await extractReaderArticle(url, {
    codec: String(req.query.codec || 'xor'),
    privateMode: req.query.p === '1',
    adblock: req.query.ab !== '0',
    ua: String(req.query.ua || 'chromeos'),
  });
  res.status(result.ok ? 200 : result.status || 502).json(result);
});

app.all('/api/proxy', (req, res) => {
  handleProxyRequest(req, res).catch((err) => {
    console.error('[proxy error]', err);
    if (!res.headersSent) {
      res.status(500).send('Internal proxy error');
    }
  });
});

// Serve built static assets from dist/
const hasDist = fs.existsSync(distDir);
if (hasDist) {
  app.use('/assets', express.static(path.join(distDir, 'assets'), { immutable: true, maxAge: '1y' }));
  app.get('/favicon.svg', (_req, res) => res.sendFile(path.join(distDir, 'favicon.svg')));
  app.get('/manifest.json', (_req, res) => res.sendFile(path.join(distDir, 'manifest.json')));
}

const OWN_API_PATHS = new Set([
  '/api/health',
  '/api/suggest',
  '/api/favicon',
  '/api/cookies',
  '/api/reader',
  '/api/proxy',
]);

// Smart Referer fallback: if a proxied page fires an unrewritten relative fetch('/foo.json')
// or '/api/v1/items' or dynamic import('/chunk.js'), redirect/proxy it transparently!
app.use((req, res, next) => {
  if (OWN_API_PATHS.has(req.path)) return next();
  if (req.path === '/' || req.path === '/index.html') return next();
  const fallback = resolveRefererFallback(req);
  if (fallback) {
    const dest = req.headers.accept?.includes('text/html') && req.method === 'GET'
      ? buildProxyUrl(fallback.targetUrl, {
          privateMode: fallback.privateMode,
          adblock: fallback.adblock,
          ua: fallback.ua,
        })
      : null;
    if (dest) {
      res.redirect(307, dest);
      return;
    }
    handleProxyRequest(req, res, fallback.targetUrl).catch(() => {
      if (!res.headersSent) res.status(502).end();
    });
    return;
  }
  next();
});

// SPA Fallback
if (hasDist) {
  app.use(express.static(distDir));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distDir, 'index.html'));
  });
} else {
  app.get('/', (_req, res) => {
    res.type('text/plain').send('Hea Browser API running. Run `npm run build` to serve the frontend UI.');
  });
}

const PORT = Number(process.env.PORT || 3000);
const HOST = process.env.HOST || '0.0.0.0';

app.listen(PORT, HOST, () => {
  console.log(`Hea Browser (service-workerless proxy) listening on http://${HOST}:${PORT}`);
});
