// A small file server for a finished build: const s = await serve('dist'); s.url; s.close()
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const TYPE = { html: 'text/html; charset=utf-8', js: 'text/javascript', mjs: 'text/javascript', css: 'text/css', json: 'application/json', wasm: 'application/wasm', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', glb: 'model/gltf-binary' };
export function serve(dir, port = 0) {
  dir = path.resolve(dir); const s = http.createServer((q, r) => {
    let f; try { f = path.join(dir, decodeURIComponent(new URL(q.url, 'http://x').pathname)); } catch { r.writeHead(400); return r.end(); }
    if (f !== dir && !f.startsWith(dir + path.sep)) { r.writeHead(403); return r.end(); } if (f.endsWith(path.sep) || f === dir) f = path.join(f, 'index.html');
    fs.stat(f, (e, st) => { if (e || !st.isFile()) { r.writeHead(404); return r.end('not found'); } r.writeHead(200, { 'content-type': TYPE[path.extname(f).slice(1)] || 'application/octet-stream', 'content-length': st.size, 'cache-control': 'no-store' }); if (q.method === 'HEAD') return r.end(); fs.createReadStream(f).on('error', () => r.destroy()).pipe(r); });
  });
  return new Promise((ok, no) => { s.on('error', no); s.listen(port, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${s.address().port}/`, close: () => { s.closeAllConnections?.(); s.close(); } })); });
}
