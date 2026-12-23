// Serves the exported web app (dist/) like production does: the same security headers, and /api
// proxied to the API. For local testing only; production uses Nginx (infra/nginx).
import { createReadStream, existsSync, readFileSync, statSync } from 'node:fs';
import { createServer, request as httpRequest } from 'node:http';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../dist/', import.meta.url));
const port = Number(process.env.PORT ?? 8081);
const api = new URL(process.env.QA_API_ORIGIN ?? 'http://127.0.0.1:8080');

// Kept in step with infra/nginx/snippets/pwa-headers.conf.
const conf = readFileSync(fileURLToPath(new URL('../../../infra/nginx/snippets/pwa-headers.conf', import.meta.url)), 'utf8');
const headers = Object.fromEntries([...conf.matchAll(/add_header\s+(\S+)\s+"([^"]*)"/g)].map((m) => [m[1], m[2]]));

const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.png': 'image/png', '.ico': 'image/x-icon', '.ttf': 'font/ttf', '.wasm': 'application/wasm', '.css': 'text/css' };

createServer((req, res) => {
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname.startsWith('/api/')) {
    // A new connection each time: a reused one that Docker has dropped would hang the request.
    const upstream = httpRequest({ agent: false, host: api.hostname, port: api.port, method: req.method, path: url.pathname + url.search, headers: { ...req.headers, host: api.host } }, (answer) => {
      res.writeHead(answer.statusCode ?? 502, answer.headers);
      answer.pipe(res);
    });
    upstream.on('error', () => {
      res.writeHead(502, { 'Content-Type': 'application/json' });
      res.end('{"code":"BAD_GATEWAY","message":"API unreachable"}');
    });
    req.pipe(upstream);
    return;
  }
  let file = normalize(join(root, decodeURIComponent(url.pathname)));
  if (!file.startsWith(normalize(root))) return res.writeHead(400).end();
  if (!existsSync(file) || statSync(file).isDirectory()) file = join(root, 'index.html'); // single-page app
  const type = types[extname(file)] ?? 'application/octet-stream';
  const hashed = url.pathname.startsWith('/_expo/static/') || url.pathname.startsWith('/assets/') || /^\/zxing_reader-[\d.]+\.wasm$/.test(url.pathname);
  res.writeHead(200, { ...headers, 'Content-Type': type, 'Cache-Control': hashed ? 'public, max-age=31536000, immutable' : 'no-cache' });
  createReadStream(file).pipe(res);
}).listen(port, '127.0.0.1', () => console.log(`Quantum Access web on http://localhost:${port} (API ${api.origin})`));
