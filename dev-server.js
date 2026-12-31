// Runs Daastaan on your own computer: "npm run dev", then open http://localhost:3000
// Vercel does not use this file. It copies what Vercel does: serve /public, run /api.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
if (existsSync(path.join(root, '.env'))) process.loadEnvFile(path.join(root, '.env'));

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.woff2': 'font/woff2', '.svg': 'image/svg+xml' };
const port = process.env.PORT || 3000;

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  res.status = code => { res.statusCode = code; return res; };
  res.json = data => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(data)); };

  const api = url.pathname.match(/^\/api\/([a-z]+)$/);
  if (api && existsSync(path.join(root, 'api', api[1] + '.js'))) {
    let raw = '';
    for await (const chunk of req) raw += chunk;
    try { req.body = raw ? JSON.parse(raw) : undefined; } catch { return res.status(400).json({ error: 'Invalid JSON' }); }
    req.query = Object.fromEntries(url.searchParams);
    return (await import(`./api/${api[1]}.js`)).default(req, res);
  }

  const file = path.join(root, 'public', path.normalize(url.pathname === '/' ? '/index.html' : decodeURIComponent(url.pathname)));
  if (!file.startsWith(path.join(root, 'public'))) return res.status(404).end();
  try {
    const data = await readFile(file);
    res.setHeader('content-type', TYPES[path.extname(file)] || 'application/octet-stream');
    res.end(data);
  } catch { res.status(404).end('Not found'); }
}).listen(port, () => console.log(`Daastaan is running at http://localhost:${port}`));
