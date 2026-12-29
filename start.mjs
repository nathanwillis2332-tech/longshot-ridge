#!/usr/bin/env node
// Zero-dependency launcher: serves the prebuilt game in ./dist and opens the browser.  npm start [-- --port 8080 --no-open]
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process';
const root = path.join(import.meta.dirname, 'dist'), a = process.argv.slice(2);
let port = +(a[a.indexOf('--port') + 1] || 0) || 8080;
const T = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.glb': 'model/gltf-binary', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg', '.wasm': 'application/wasm', '.bin': 'application/octet-stream' };
if (!fs.existsSync(path.join(root, 'index.html'))) { console.error('dist/ is missing. Run: npm install && npm run build'); process.exit(1); }
const srv = http.createServer((q, r) => {
  let p; try { p = decodeURIComponent(new URL(q.url, 'http://x').pathname); } catch { r.writeHead(400).end(); return; }
  const f = path.normalize(path.join(root, p.endsWith('/') ? p + 'index.html' : p));
  if (!f.startsWith(root + path.sep)) { r.writeHead(403).end(); return; }
  fs.stat(f, (e, s) => { if (e || !s.isFile()) { r.writeHead(404).end('Not found'); return; } r.writeHead(200, { 'Content-Type': T[path.extname(f)] || 'application/octet-stream', 'Content-Length': s.size, 'Cache-Control': 'no-cache' }); fs.createReadStream(f).pipe(r); });
});
srv.on('error', (e) => { if (e.code === 'EADDRINUSE' && port < 8100) srv.listen(++port, '127.0.0.1'); else { console.error(e.message); process.exit(1); } });
srv.on('listening', () => { const u = `http://127.0.0.1:${port}/`; console.log(`\n  LONGSHOT RIDGE is running at ${u}\n  Press Ctrl+C to stop.\n`);
  if (!a.includes('--no-open')) { const [c, v] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', u]] : process.platform === 'darwin' ? ['open', [u]] : ['xdg-open', [u]]; spawn(c, v, { stdio: 'ignore', detached: true }).on('error', () => {}).unref(); } });
srv.listen(port, '127.0.0.1');
