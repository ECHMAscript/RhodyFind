// Serves dist/ the way GitHub Pages does, for testing a production build:
// under /RhodyFind, and any path without a file gets 404.html (the app),
// with a 404 status like the real site.
//   node scripts/serve-pages.mjs [port]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, normalize } from 'node:path';

const dist = new URL('../dist/', import.meta.url);
const base = '/RhodyFind';
const port = Number(process.argv[2] ?? 8083);
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
};

createServer(async (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (!path.startsWith(base)) {
    res.writeHead(302, { location: base + '/' }).end();
    return;
  }
  const asked = normalize(path.slice(base.length)).replace(/^\/+/, '');
  // A folder opens its index.html ("/privacy/"), as on GitHub Pages.
  const rel = asked === '' || asked.endsWith('/') ? asked + 'index.html' : asked;
  try {
    const body = await readFile(new URL(rel, dist));
    res.writeHead(200, { 'content-type': types[extname(rel)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/html' }).end(await readFile(new URL('404.html', dist)));
  }
}).listen(port, () => console.log(`Serving dist/ at http://localhost:${port}${base}/`));
