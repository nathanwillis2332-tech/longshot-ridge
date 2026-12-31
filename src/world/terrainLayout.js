// Static layout of terrain chunks, shared by the offline bake and the runtime loader (both must build identical grids).
import { heightAt, roadDist, roadZ, roadDzDx } from './height.js';
import { groundAt } from './ground.js';
import { smoothstep } from '../core/noise.js';
import { JUNGLE, DESERT } from '../core/map.js';

export const MAPS = { near: { x0: -640, z0: -1060, size: 1280 }, far: { x0: -4096, z0: -7400, size: 8192 } };
/** Houses of the desert as seen by the bake (built.webp): far shade, and sky light beside walls. */
export const BUILT = { x0: -320, z0: -660, size: 640 };
export const STRIP_X = 470, STRIP_W = 15;             // finely tessellated road ribbon: |x| < STRIP_X, |rd| < STRIP_W
const N = 128;
function want(x0, z0, s) { // desired vertex spacing for a square tile
  const cx = Math.max(x0, Math.min(0, x0 + s)), near = (X0, X1, Z0, Z1) => x0 < X1 && x0 + s > X0 && z0 < Z1 && z0 + s > Z0;
  if (near(-64, 64, -32, 64) || near(-88, -14, -206, 16)) return 0.5;
  if (JUNGLE ? near(-128, 128, -512, 64) || near(-320, -128, -300, -130) || near(180, 280, -320, -210) || near(-250, -150, -610, -520) : near(-448, 448, -832, 96)) return 1;   // the forest floor is hidden by plants: fine only where it is seen
  if (near(-640, 640, -1024, 128)) return 2;
  if (near(-1280, 1280, -2048, 256)) return 4;
  if (near(-2048, 2048, -3584, 512)) return 8;
  if (near(-4096, 4096, -6144, 1024)) return 16;
  return 128;
}
const sq = (x0, z0, sp, n) => ({ x0, z0, nx: n, nz: n, sp, eps: Math.max(0.5, sp * 0.5), point(i, j, o) { o.x = x0 + i * sp; o.z = z0 + j * sp; } });
export function terrainChunks() {
  const out = []; const go = (x0, z0, s) => { const w = want(x0, z0, s); if (s / N > w * 1.001) { const h = s / 2; go(x0, z0, h); go(x0 + h, z0, h); go(x0, z0 + h, h); go(x0 + h, z0 + h, h); } else { const sp = Math.max(s / N, Math.min(w, s / 32)); out.push(sq(x0, z0, sp, Math.round(s / sp))); } };
  for (let i = -1; i < 1; i++) for (let j = -1; j < 1; j++) go(i * 16384, j * 16384, 16384); return out;
}
// ribbon columns: dense across the ruts
export const COLS = (() => { const h = [0, 0.25, 0.45, 0.6, 0.73, 0.86, 0.99, 1.12, 1.3, 1.6, 2.0, 2.4, 2.8, 3.2, 3.6, 3.95, 4.3, 4.65, 5.0, 5.5, 6.2, 7, 8, 9.2, 10.6, 12.2, 13.6, STRIP_W], o = []; for (let i = h.length - 1; i > 0; i--) o.push(-h[i]); for (const v of h) o.push(v); return o; })();
export function stripChunks() {
  if (!DESERT) return [];
  const out = [], n = 12, L = 2 * STRIP_X / n, nz = 160;
  for (let k = 0; k < n; k++) { const x0 = -STRIP_X + k * L; out.push({ strip: true, x0, z0: 0, nx: COLS.length - 1, nz, sp: 0.5, eps: 0.12, point(i, j, o) { const x = x0 + L * j / nz, d = roadDzDx(x), l = Math.hypot(1, d), r = COLS[i]; o.x = x - r * d / l; o.z = roadZ(x) + r / l; } }); }
  return out;
}
/** Height used by a chunk; the square grid ducks under the ribbon. forNormal ignores the ducking. */
export function chunkHeight(c, x, z, forNormal) {
  if (c.strip) return heightAt(x, z);
  if (c.sp >= 16) { // prefilter so distant dunes do not alias
    const r = c.sp * 0.35; let s = 0; for (let i = -1; i < 2; i++) for (let j = -1; j < 2; j++) s += groundAt(x + i * r, z + j * r); let h = s / 9; const D = Math.hypot(x, z); if (D > 7000) h -= (D - 7000) * 0.0025; return h;
  }
  let h = groundAt(x, z); if (!forNormal && DESERT && Math.abs(x) < STRIP_X - 1) { const a = Math.abs(roadDist(x, z)), w = STRIP_W - 1.6 - c.sp; if (a < w) h -= 0.6 * smoothstep(w, w - 3, a); } return h;
}
