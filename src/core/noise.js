// Deterministic noise + RNG shared by terrain, scattering and effects.
export function hash2(ix, iz, seed = 0) {
  let h = Math.imul(ix | 0, 374761393) ^ Math.imul(iz | 0, 668265263) ^ Math.imul(seed | 0, 1274126177);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
// Gradient noise, roughly -1..1, C2 continuous.
const GX = new Float64Array(256), GZ = new Float64Array(256); for (let i = 0; i < 256; i++) { GX[i] = Math.cos(i / 256 * 6.283185307179586); GZ[i] = Math.sin(i / 256 * 6.283185307179586); }
const gi = (ix, iz, s) => { let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ s; h = Math.imul(h ^ (h >>> 13), 1274126177); return (h ^ (h >>> 16)) >>> 24; };
export function noise2(x, z, seed = 0) {
  const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, s = Math.imul(seed | 0, 1274126177);
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const g0 = gi(ix, iz, s), g1 = gi(ix + 1, iz, s), g2 = gi(ix, iz + 1, s), g3 = gi(ix + 1, iz + 1, s);
  const a = GX[g0] * fx + GZ[g0] * fz, b = GX[g1] * (fx - 1) + GZ[g1] * fz, c = GX[g2] * fx + GZ[g2] * (fz - 1), d = GX[g3] * (fx - 1) + GZ[g3] * (fz - 1);
  return (a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v) * 1.5;
}
export function fbm(x, z, oct = 4, seed = 0, gain = 0.5, lac = 2.03) {
  let s = 0, a = 1, n = 0;
  for (let i = 0; i < oct; i++) { s += a * noise2(x, z, seed + i * 17); n += a; a *= gain; x = x * lac + 13.7; z = z * lac - 7.3; }
  return s / n;
}
export function makeRng(seed = 1) { // mulberry32
  let a = seed >>> 0;
  const r = () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (lo, hi) => lo + (hi - lo) * r();
  r.int = (lo, hi) => Math.floor(lo + (hi - lo + 1) * r());
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.gauss = () => Math.sqrt(-2 * Math.log(1 - r())) * Math.cos(6.283185307 * r());
  return r;
}
export const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smoothstep = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const damp = (cur, tgt, rate, dt) => tgt + (cur - tgt) * Math.exp(-rate * dt);
