// Bakes the static terrain: node tools/blender/world/bake.mjs [maps|near|far|built|mesh]. Re-run whenever height.js, drift.js or sunpath.js change, built also when the plan of the sites does.
//  mask_near.webp / mask_far.webp : R height the sun must have to reach the bare terrain (0..60 degrees, src/world/sunpath.js), G gravel, B hollow/crest (0.5 = flat), A unused(255)
//  built.webp (desert)         : 640 m round the houses. R the same height for what the houses shade, G open sky beside walls, B how far off the shading wall is (metres)
//  terrain.dat                  : gzip of JSON header + quantised chunk heights and normals
import fs from 'node:fs'; import os from 'node:os'; import zlib from 'node:zlib'; import path from 'node:path'; import { execFileSync } from 'node:child_process';
import { heightAt, gravelAt, roadDist, roadZ, roadDzDx } from '../../../src/world/height.js'; import { groundAt } from '../../../src/world/ground.js'; import { wadiMask, wadiDist, trailAt, SITES } from '../../../src/world/layout.js'; import { smoothstep, noise2, fbm } from '../../../src/core/noise.js';
import { skyline, EL0, HIT } from '../../../src/world/sunpath.js'; import { MAPS, BUILT, terrainChunks, stripChunks, chunkHeight } from '../../../src/world/terrainLayout.js';
const out = path.resolve(import.meta.dirname, '../../../public/assets/' + (process.env.MAP && process.env.MAP !== 'desert' ? process.env.MAP : 'world')), what = process.argv[2] || 'all', LOW = Math.tan((EL0 - 0.6) * Math.PI / 180);
/** Tangent of the skyline from a place (in pixels), seen along DX, DZ over the heights `at`. hi: the highest point there is. */
const rise = (at, i, j, h, hi, s) => (DX, DZ) => { let m = LOW; for (let d = 1.2; (hi - h) > m * d * s; d = d * 1.045 + 0.35) { const e = (at(i + DX * d, j + DZ * d) - h) / (d * s); if (e > m) { m = e; HIT.d = d * s; } } return m <= LOW ? 0 : m; };
function map(name, R) {
  const n = 2048, s = R.size / n, H = new Float32Array(n * n), t0 = Date.now(); let lo = 1e9, hi = -1e9;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const h = groundAt(R.x0 + (i + 0.5) * s, R.z0 + (j + 0.5) * s); H[j * n + i] = h; if (h < lo) lo = h; if (h > hi) hi = h; }
  const at = (x, y) => { x = Math.min(n - 1.001, Math.max(0, x)); y = Math.min(n - 1.001, Math.max(0, y)); const i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = j * n + i; return (H[k] * (1 - fx) + H[k + 1] * fx) * (1 - fy) + (H[k + n] * (1 - fx) + H[k + n + 1] * fx) * fy; };
  const g2 = new Float32Array(1024 * 1024); for (let j = 0; j < 1024; j++) for (let i = 0; i < 1024; i++) g2[j * 1024 + i] = gravelAt(R.x0 + (i + 0.5) * s * 2, R.z0 + (j + 0.5) * s * 2);
  const G = (x, y) => { x = Math.min(1022.9, Math.max(0, x / 2 - 0.25)); y = Math.min(1022.9, Math.max(0, y / 2 - 0.25)); const i = x | 0, j = y | 0, fx = x - i, fy = y - j, k = j * 1024 + i; return (g2[k] * (1 - fx) + g2[k + 1] * fx) * (1 - fy) + (g2[k + 1024] * (1 - fx) + g2[k + 1025] * fx) * fy; };
  const B = Buffer.alloc(n * n * 3), bump = s < 1 ? 0.012 : 0.02, w = s < 1 ? 5 : 3;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, h = H[k];
    const cur = (at(i - w, j) + at(i + w, j) + at(i, j - w) + at(i, j + w)) / 4 - h;
    B[k * 3] = 255 * skyline(rise(at, i, j, h, hi, s)) / 60 + 0.5; B[k * 3 + 1] = 255 * G(i, j) + 0.5; B[k * 3 + 2] = Math.max(0, Math.min(255, 127.5 + 127 * cur / (bump * w * w * s)));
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
async function built() { // houses, walls and big props as heights: their shade far off, and how much of the sky a wall takes from the ground beside it
  const { buildPlan } = await import('../../../src/sites/plan/index.js'), n = 2048, R = BUILT, s = R.size / n, t0 = Date.now(), T = new Float32Array(n * n), H = new Float32Array(n * n); let hi = -1e9; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) T[j * n + i] = H[j * n + i] = heightAt(R.x0 + (i + 0.5) * s, R.z0 + (j + 0.5) * s);
  for (const c of buildPlan()) for (const o of c.solids) { if (o.kind === 'ramp') continue; const box = o.kind === 'box', top = box ? o.y + o.hy : o.y + o.h; if (o.floor && top < heightAt(o.x, o.z) + 2) continue; const r = box ? Math.hypot(o.hx, o.hz) : o.r, a = Math.cos(o.yaw || 0), b = Math.sin(o.yaw || 0); if (r < 0.25) continue;
    for (let j = Math.max(0, ((o.z - r - R.z0) / s) | 0); j <= Math.min(n - 1, ((o.z + r - R.z0) / s) | 0); j++) for (let i = Math.max(0, ((o.x - r - R.x0) / s) | 0); i <= Math.min(n - 1, ((o.x + r - R.x0) / s) | 0); i++) { const x = R.x0 + (i + 0.5) * s - o.x, z = R.z0 + (j + 0.5) * s - o.z, k = j * n + i; if (box ? Math.abs(x * a - z * b) < o.hx + s * 0.4 && Math.abs(x * b + z * a) < o.hz + s * 0.4 : Math.hypot(x, z) < o.r) if (top > H[k]) H[k] = top; } }
  const seen = new Uint8Array(n * n), C = 64; for (let k = 0; k < n * n; k++) { if (H[k] > hi) hi = H[k]; if (H[k] > T[k] + 0.3) seen[((k / n | 0) / C | 0) * (n / C) + ((k % n) / C | 0)] = 1; } const near = (i, j, q) => { const a = i / C | 0, b = j / C | 0; for (let y = b - q; y <= b + q; y++) for (let x = a - q; x <= a + q; x++) if (x >= 0 && y >= 0 && x < n / C && y < n / C && seen[y * (n / C) + x]) return true; return false; };
  const at = (F) => (x, y) => { x = Math.min(n - 1.001, Math.max(0, x)); y = Math.min(n - 1.001, Math.max(0, y)); return F[(y | 0) * n + (x | 0)]; }, aH = at(H), aT = at(T), B = Buffer.alloc(n * n * 3), dirs = Array.from({ length: 16 }, (_, i) => [Math.cos(i * 0.3927), Math.sin(i * 0.3927)]);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, h = T[k]; B[k * 3 + 1] = 255; if (!near(i, j, 7)) continue; const m = rise(aH, i, j, h + 0.08, Math.min(hi, h + 12), s), t = rise(aT, i, j, h + 0.08, Math.min(hi, h + 12), s), f = skyline(t), e = skyline(m); B[k * 3 + 2] = Math.min(255, HIT.d); HIT.d = 0; B[k * 3] = e > f + 0.5 ? 255 * e / 60 + 0.5 : 0; if (!near(i, j, 1)) continue; let ao = 0; for (const [a, b] of dirs) { let q = 0; for (const d of [1, 2, 3.5, 6, 10, 17, 30, 48]) { const v = (aH(i + a * d, j + b * d) - aT(i + a * d, j + b * d)) / (d * s); if (v > q) q = v; } ao += 1 / (1 + q * q); } B[k * 3 + 1] = 255 * ao / 16; }
  const raw = path.join(process.env.LR_TMP || os.tmpdir(), 'built.rgb'); fs.writeFileSync(raw, B); execFileSync('python3', ['-c', `import sys; from PIL import Image, ImageFilter; im=Image.frombytes('RGB',(${n},${n}),open(sys.argv[1],'rb').read()); r,g,b=im.split(); Image.merge('RGB',(r,g.filter(ImageFilter.GaussianBlur(1.1)),b)).save('${out}/built.webp',quality=88,method=5)`, raw]); fs.unlinkSync(raw); console.log('built', (Date.now() - t0) / 1000 + 's', fs.statSync(out + '/built.webp').size >> 10, 'KB');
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
if (what === 'all' || what === 'maps') zones(); if (['all', 'maps', 'near'].includes(what)) map('mask_near', MAPS.near); if (['all', 'maps', 'far'].includes(what)) map('mask_far', MAPS.far); if (['all', 'maps', 'built'].includes(what)) await built();
if (what === 'all' || what === 'mesh') mesh();
