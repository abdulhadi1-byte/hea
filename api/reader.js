import { extractReaderArticle } from '../server/reader.js';

export default async function handler(req, res) {
  const url = String(req.query?.u || '').trim();
  if (!url) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ ok: false, error: 'Missing ?u= URL parameter.' }));
    return;
  }
  const result = await extractReaderArticle(url, {
    codec: String(req.query?.codec || 'xor'),
    privateMode: req.query?.p === '1',
    adblock: req.query?.ab !== '0',
    ua: String(req.query?.ua || 'chromeos'),
  });
  res.statusCode = result.ok ? 200 : result.status || 502;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(result));
}
