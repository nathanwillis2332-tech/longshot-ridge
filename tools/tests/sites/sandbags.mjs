// Sandbags: walls without holes, outer size kept, triangle counts not worse, other packed shapes unchanged.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
const ROOT = path.resolve(import.meta.dirname, '../../..'); let bad = 0; const say = (ok, ...x) => { if (!ok) bad++; console.log(ok ? 'ok  ' : 'FAIL', ...x); };
const load = (f) => { const raw = zlib.gunzipSync(fs.readFileSync(path.join(ROOT, f))), n = raw.readUInt32LE(0); return { H: JSON.parse(raw.subarray(4, 4 + n)), B: raw.subarray(4 + n) }; };
const unpack = (H, B, h) => {
  const n = h.nv; let p = h.at; const q16 = () => { let a = 0; const o = new Uint16Array(n); for (let i = 0; i < n; i++) { a = (a + (B[p + i] | (B[p + n + i] << 8))) & 65535; o[i] = a; } p += 2 * n; return o; };
  const q8 = () => { let a = 0; const o = new Uint8Array(n); for (let i = 0; i < n; i++) { a = (a + B[p + i]) & 255; o[i] = a; } p += n; return o; };
  const X = q16(), Y = q16(), Z = q16(), NX = q8(), NY = q8(), NZ = q8(); q16(); q16(); for (let k = 0; k < 8; k++) q8();
  const P = new Float32Array(n * 3), N = new Float32Array(n * 3); const sgn = (v) => (v << 24) >> 24;
  for (let i = 0; i < n; i++) { P[i * 3] = h.o[0] + X[i] * h.s; P[i * 3 + 1] = h.o[1] + Y[i] * h.s; P[i * 3 + 2] = h.o[2] + Z[i] * h.s; const nx = sgn(NX[i]), ny = sgn(NY[i]), nz = sgn(NZ[i]), L = Math.hypot(nx, ny, nz) || 1; N[i * 3] = nx / L; N[i * 3 + 1] = ny / L; N[i * 3 + 2] = nz / L; }
  return { P, N, n };
};
const bounds = (P, n) => { const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; } return { lo, hi, size: hi.map((v, k) => v - lo[k]) }; };
/** share of straight lines from front to back, over the inner nine tenths of the wall, that meet no bag */
const holes = ({ P, n }, h, B) => { let p = h.at + n * 21, top = -1; const m = h.nt * 3, I = new Uint32Array(m); for (let i = 0; i < m; i++) { const v = top + 1 - (B[p + i] | (B[p + m + i] << 8) | (B[p + 2 * m + i] << 16)); I[i] = v; if (v > top) top = v; } const b = bounds(P, n), W = 120, H = 60, hit = new Uint8Array(W * H), gx = (x) => ((x - b.lo[0]) / b.size[0] - 0.05) / 0.9 * W, gy = (y) => ((y - b.lo[1]) / b.size[1] - 0.05) / 0.8 * H;
  for (let t = 0; t < m; t += 3) { const q = [0, 1, 2].map((k) => [gx(P[I[t + k] * 3]), gy(P[I[t + k] * 3 + 1])]), x0 = Math.max(0, Math.ceil(Math.min(...q.map((v) => v[0])) - 0.5)), x1 = Math.min(W - 1, Math.floor(Math.max(...q.map((v) => v[0])) - 0.5)), y0 = Math.max(0, Math.ceil(Math.min(...q.map((v) => v[1])) - 0.5)), y1 = Math.min(H - 1, Math.floor(Math.max(...q.map((v) => v[1])) - 0.5)), side = (a, c, x, y) => (c[0] - a[0]) * (y - a[1]) - (c[1] - a[1]) * (x - a[0]);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const e = [0, 1, 2].map((k) => side(q[k], q[(k + 1) % 3], x + 0.5, y + 0.5)); if (e.every((v) => v >= 0) || e.every((v) => v <= 0)) hit[y * W + x] = 1; } }
  return 1 - hit.reduce((a, v) => a + v, 0) / hit.length; };
for (const f of ['public/assets/sites/sites.dat', 'public/assets/modes/zombies/sites/sites.dat', 'public/assets/city/props.dat', 'public/assets/jungle/props.dat']) {
  const { H, B } = load(f); const bags = H.props.sandbags; say(!!bags, `${f}: sandbags are packed`);
  if (!bags) continue;
  const hi = unpack(H, B, bags[0]), b = bounds(hi.P, hi.n);
  say(bags[0].nt <= 5000 && bags[1].nt <= 2800 && bags[2].nt <= 1500, `${f}: sandbag triangles ${bags.map((q) => q.nt).join('/')} stay inside 5000/2800/1500`);
  say(b.size[0] > 2.15 && b.size[0] < 2.55 && b.size[1] > 0.82 && b.size[1] < 1.05 && b.size[2] > 0.52 && b.size[2] < 0.74, `${f}: sandbag wall size ${b.size.map((v) => v.toFixed(3)).join(' x ')} keeps the old outer size`);
  const see = holes(hi, bags[0], B); say(see < 0.01, `${f}: ${(see * 100).toFixed(1)} % of the wall can be looked through (version 37: 56 %, before that 13 %)`);
}
{
  const A = load('public/assets/sites/sites.dat'), Z = load('public/assets/modes/zombies/sites/sites.dat');
  const skip = new Set(['sandbags', 'sack', 'sacks']);
  let same = 0, changed = [];
  for (const k of Object.keys(A.H.props)) { if (skip.has(k) || !Z.H.props[k]) continue; const ah = A.H.props[k], zh = Z.H.props[k]; const eq = ah.length === zh.length && ah.every((h, i) => h.nv === zh[i].nv && h.nt === zh[i].nt); if (eq) same++; else changed.push(k); }
  say(changed.length === 0, `zombies still shares the other desert props with Mission (${same} unchanged besides bags)`);
  say(Object.keys(A.H.shells).length === 61 && Object.keys(Z.H.shells).length === 61, 'both desert packs still hold 61 building shells');
}
console.log(bad ? `BAD ${bad}` : 'ALL OK'); process.exit(bad ? 1 : 0);
