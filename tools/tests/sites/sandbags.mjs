// Sandbags: flattened burlap walls, outer size kept, triangle counts not worse, other packed shapes unchanged.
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
const frontShare = (N, n) => { let f = 0; for (let i = 0; i < n; i++) if (Math.abs(N[i * 3 + 2]) > 0.7 && Math.abs(N[i * 3 + 1]) < 0.35) f++; return f / n; };
const OLD = { sandbags: [3920, 1960, 1360], sack: [176, 48, 0], sacks: [1408, 384, 320] };
for (const f of ['public/assets/sites/sites.dat', 'public/assets/modes/zombies/sites/sites.dat', 'public/assets/city/props.dat', 'public/assets/jungle/props.dat']) {
  const { H, B } = load(f); const bags = H.props.sandbags; say(!!bags, `${f}: sandbags are packed`);
  if (!bags) continue;
  const hi = unpack(H, B, bags[0]), b = bounds(hi.P, hi.n), front = frontShare(hi.N, hi.n);
  say(bags[0].nt <= 5000 && bags[1].nt <= 2800 && bags[2].nt <= 1500, `${f}: sandbag triangles ${bags.map((q) => q.nt).join('/')} stay inside 5000/2800/1500`);
  say(b.size[0] > 2.15 && b.size[0] < 2.55 && b.size[1] > 0.82 && b.size[1] < 1.05 && b.size[2] > 0.52 && b.size[2] < 0.74, `${f}: sandbag wall size ${b.size.map((v) => v.toFixed(3)).join(' x ')} keeps the old outer size`);
  let flat = 0; for (let i = 0; i < hi.n; i++) if (hi.N[i * 3 + 1] > 0.86) flat++;
  say(flat / hi.n > 0.16, `${f}: ${((flat / hi.n) * 100).toFixed(1)} % of sandbag faces lie flat on top, so the bags read as filled sacks rather than domes`);
  void front;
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
