// Bakes the static terrain: node tools/blender/world/bake.mjs [maps|mesh]. Re-run whenever height.js, drift.js or sun.js change.
//  mask_near.png / mask_far.png : R sun visibility of the bare terrain, G gravel, B hollow/crest (0.5 = flat), A unused(255)
//  terrain.dat                  : gzip of JSON header + quantised chunk heights and normals
import fs from 'node:fs'; import os from 'node:os'; import zlib from 'node:zlib'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { heightAt, gravelAt, roadDist, roadZ, roadDzDx } from '../../../src/world/height.js'; import { groundAt } from '../../../src/world/ground.js'; import { wadiMask, wadiDist, trailAt, SITES } from '../../../src/world/layout.js'; import { smoothstep, noise2, fbm } from '../../../src/core/noise.js';
import { MAPS, terrainChunks, stripChunks, chunkHeight } from '../../../src/world/terrainLayout.js';
const out = path.resolve(import.meta.dirname, '../../../public/assets/' + (process.env.MAP && process.env.MAP !== 'desert' ? process.env.MAP : 'world')), what = process.argv[2] || 'all', S = [-0.82, 0.31, 0.44], hl = Math.hypot(S[0], S[2]), TAN = S[1] / hl, DX = S[0] / hl, DZ = S[2] / hl;
function map(name, R) {
  const n = 2048, s = R.size / n, H = new Float32Array(n * n), t0 = Date.now(); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = groundAt(R.x0 + (i + 0.5) * s, R.z0 + (j + 0.5) * s); H[j * n + i] = h; if (h < lo) lo = h; if (h > hi) hi = h; }
  const at = (x, y) => { x = Math.min(n - 1.001, Math.max(0, x)); y = Math.min(n - 1.001, Math.max(0, y)); const i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = j * n + i; return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fy) + (H[k + n] * (1 - fx) + H[k + n + 1] * fx) * fy; };
  const g2 = new Float32Array(1024 * 1024); for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) g2[j * 1024 + i] = gravelAt(R.x0 + (i + 0.5) * s * 2, R.z0 + (j + 0.5) * s * 2);
  const G = (x, y) => { x = Math.min(1022.9, Math.max(0, x / 2 - 0.25)); y = Math.min(1022.9, Math.max(0, y / 2 - 0.25)); const i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = j * 1024 + i; return (g2[k] * (1 - fx) + g2[k + 1] * fx) * (1 - fy) + (g2[k + 1024] * (1 - fx) + g2[k + 1025] * fx) * fy; };
  const B = Buffer.alloc(n * n * 3), bump = s < 1 ? 0.012 : 0.02, w = s < 1 ? 5 : 3;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, h = H[k]; let m = -9;
    for (let d = 1.2; ; d = d * 1.045 + 0.35) { const rh = h + d * s * TAN * 0.92; if (rh > hi) break; const e = (at(i + DX * d, j + DZ * d) - h) / (d * s); if (e > m) m = e; if (m > TAN + 0.03) break; }
    const cur = (at(i - w, j) + at(i + w, j) + at(i, j - w) + at(i, j + w)) / 4 - h;
    B[k * 3] = 255 * (1 - smoothstep(TAN - 0.022, TAN + 0.018, m)) + 0.5; B[k * 3 + 1] = 255 * G(i, j) + 0.5; B[k * 3 + 2] = Math.max(0, Math.min(255, 127.5 + 127 * cur / (bump * w * w * s)));
  }
  const raw = path.join(process.env.LR_TMP || os.tmpdir(), name + '.rgb'); fs.writeFileSync(raw, B); execFileSync('python3', ['-c', `import sys; from PIL import Image; Image.frombytes('RGB',(${n},${n}),open(sys.argv[1],'rb').read()).save('${out}/${name}.webp',quality=93,method=4)`, raw]); fs.unlinkSync(raw);
  console.log(name, lo, hi, (Date.now() - t0) / 1000 + 's', fs.statSync(out + '/' + name + '.webp').size >> 10, 'KB');
}
function zones() { // R wadi: 0..0.5 bank, 0.5..1 bed; G trail; B trampled ground at sites
  const n = 1024, R = MAPS.near, s = R.size / n, B = Buffer.alloc(n * n * 3);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = R.x0 + (i + 0.5) * s, z = R.z0 + (j + 0.5) * s, k = (j * n + i) * 3; B[k] = 255 * wadiMask(x, z) + 0.5;
    const t = trailAt(x, z); B[k + 1] = t ? 255 * (1 - smoothstep(0.55, 1.9, t.d + 0.5 * noise2(x * 0.35, z * 0.35, 95))) : 0; let b = 0; for (const q of SITES) { const d = Math.hypot(x - q.x, z - q.z) / q.r; if (d < 1.15) b = Math.max(b, 1 - smoothstep(0.55, 1.15, d + 0.18 * noise2(x * 0.09, z * 0.09, 96))); } B[k + 2] = 255 * b; }
  const raw = path.join(process.env.LR_TMP || os.tmpdir(), 'zones.rgb'); fs.writeFileSync(raw, B); execFileSync('python3', ['-c', `import sys; from PIL import Image; Image.frombytes('RGB',(${n},${n}),open(sys.argv[1],'rb').read()).save('${out}/zones.webp',quality=92,method=4)`, raw]); fs.unlinkSync(raw); console.log('zones');
}
function mesh() {
  const t0 = Date.now(), all = [...terrainChunks(), ...stripChunks()], parts = [], head = [];
  for (const c of all) {
    const nx = c.nx + 1, nz = c.nz + 1, h = new Float32Array(nx * nz), N = new Int16Array(nx * nz * 2); let lo = 1e9, hi = -1e9; const p = {};
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      c.point(i, j, p); const k = j * nx + i, y = chunkHeight(c, p.x, p.z); h[k] = y; if (y < lo) lo = y; if (y > hi) hi = y;
      const e = c.eps, gx = (chunkHeight(c, p.x + e, p.z, 1) - chunkHeight(c, p.x - e, p.z, 1)) / (2 * e), gz = (chunkHeight(c, p.x, p.z + e, 1) - chunkHeight(c, p.x, p.z - e, 1)) / (2 * e), l = Math.hypot(gx, 1, gz);
      N[k * 2] = Math.round(-gx / l * 1023); N[k * 2 + 1] = Math.round(-gz / l * 1023);
    }
    const q = new Uint16Array(nx * nz), st = c.sp >= 4 ? 0.01 : 0.002, r = Math.max((hi - lo) , st) , QL = Math.min(65535, Math.ceil(r / st)); for (let k = 0; k < q.length; k++) q[k] = Math.round((h[k] - lo) / r * QL);
    // 2D gradient prediction, bytes split into planes: compresses far better
    const n = q.length, pred = (get, k) => { const i = k % nx, j = (k / nx) | 0; return i && j ? get(k - 1) + get(k - nx) - get(k - nx - 1) : i ? get(k - 1) : j ? get(k - nx) : 0; };
    const enc = (get, buf, o) => { for (let k = 0; k < n; k++) { let v = (get(k) - pred(get, k)) << 16 >> 16; v = (v << 1 ^ v >> 31) & 65535; buf[o + k] = v & 255; buf[o + n + k] = v >> 8; } };
    const hb = Buffer.alloc(n * 2), nb = Buffer.alloc(n * 4); enc((k) => q[k], hb, 0); enc((k) => N[k * 2], nb, 0); enc((k) => N[k * 2 + 1], nb, n * 2);
    parts.push(hb, nb); head.push([+lo.toFixed(4), +r.toFixed(4), QL]);
  }
  const js = Buffer.from(JSON.stringify({ ranges: head })), len = Buffer.alloc(4); len.writeUInt32LE(js.length); const z = zlib.gzipSync(Buffer.concat([len, js, ...parts]), { level: 9 }); fs.writeFileSync(out + '/terrain.dat', z);
  console.log('terrain', all.length, 'chunks', all.reduce((a, c) => a + c.nx * c.nz * 2, 0), 'tris', z.length >> 10, 'KB', (Date.now() - t0) / 1000 + 's');
}
if (what !== 'mesh') { zones(); map('mask_near', MAPS.near); map('mask_far', MAPS.far); }
if (what !== 'maps') mesh();
