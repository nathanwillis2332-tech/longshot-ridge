// Ground of the city: a flat river plain with a hill at the south end, slightly raised quarters, a canal and a railway embankment.
import { noise2, fbm, smoothstep, clamp, lerp } from '../core/noise.js';
import { zones, canal, bridges, streets } from './map.js';
export const HAS_DRIFT = true, RIDGE_H = 18, ROAD_HALF_WIDTH = 4.2, ROAD_X_MIN = -330, ROAD_X_MAX = 330;
const Q = Object.fromEntries(zones.map((z) => [z[0], z])), RAISED = [['cemetery', 6, 26], ['hospital', 5, 26], ['oldtown', 4, 16], ['schools', 2, 14]];
const out = (z, x, y) => Math.hypot(Math.max(Math.abs(x - z[2]) - z[4] / 2, 0), Math.max(Math.abs(y - z[3]) - z[5] / 2, 0));
/** The vehicles drive on Long Street; u is the way driven, falling as they come south from the station (see trucks/convoy.js). */
const LX = 5, U0 = -330;
export const roadU = (p) => U0 - p.z, roadLat = (p) => p.x - LX;
export function roadPoint(u, o = {}) { o.x = LX; o.z = U0 - u; o.y = heightAt(o.x, o.z); o.tx = 0; o.tz = -1; return o; }
export const roadZ = () => 1e5, roadDzDx = () => 0, roadDist = (x, z) => (z > -52 || z < -663 ? 200 : Math.abs(x) - 9), crestZ = () => 0;
export const canalZ = (x) => (x < canal[1][0] ? canal[0][1] : canal[1][1] + (x - canal[1][0]) * (canal[2][1] - canal[1][1]) / (canal[2][0] - canal[1][0]));
export const CANAL_W = 12, WATER = -1.6, STAIR = { x: 0, w: 7, z0: -26, z1: -54 };
export const onBridge = (x, z, pad = 0) => bridges.some((b) => Math.abs(x - b[1]) < b[3] / 2 + pad && Math.abs(z - b[2]) < b[4] / 2 + pad);
export function heightAt(x, z) {
  const far = Math.max(Math.abs(x) - 440, z - 74, -800 - z); let h = .05 * noise2(x * .07, z * .07, 3);
  if (far > 0) { const k = smoothstep(0, 260, far); h += k * (14 * Math.max(0, fbm(x * .0021, z * .0021, 4, 11) + .25) + 5 * fbm(x * .009, z * .009, 3, 12)) + smoothstep(500, 3000, far) * 40 * Math.max(0, fbm(x * .0006, z * .0006, 3, 13) + .1); }
  for (const [id, H, w] of RAISED) { const d = out(Q[id], x, z); if (d < w) h = Math.max(h, H * (1 - smoothstep(0, w, d))); }
  if (z < -696) h = Math.max(h, 2 * smoothstep(-699, -707, z) * (1 - smoothstep(0, 60, -790 - z)));
  if (z > -56 && Math.abs(x) < 130) { // Lantern Hill: a terrace with a steep grass bank to the north
    const dx = Math.max(Math.abs(x) - 58, 0), north = clamp((z + 54) / 27), t = clamp(1 - dx / 46) * (north < 1 ? north * north * (3 - 2 * north) * .35 + north * .65 : 1); h = Math.max(h, 18 * t * (t < 1 ? .55 + .45 * smoothstep(0, 1, t) : 1) + (t > 0 && t < 1 ? .35 * t * noise2(x * .12, z * .12, 5) : 0)); }
  if (Math.abs(x) < STAIR.w / 2 + .6 && z < STAIR.z0 + 1 && z > STAIR.z1 - .2) h = clamp((z - STAIR.z1) / (STAIR.z0 - STAIR.z1)) * 18 - .12; // earth just under the steps, so that everybody finds the way
  const cz = canalZ(x), cd = Math.abs(z - cz); if (cd < CANAL_W + 1 && Math.abs(x) < 470) { const k = 1 - smoothstep(CANAL_W - .5, CANAL_W + .1, cd); if (k > 0 && !onBridge(x, z)) h = lerp(h, -3.4 + .15 * noise2(x * .2, z * .2, 6), k); }
  return h;
}
export function normalAt(x, z, o = { x: 0, y: 1, z: 0 }, e = .25) { const dx = heightAt(x + e, z) - heightAt(x - e, z), dz = heightAt(x, z + e) - heightAt(x, z - e), l = Math.hypot(dx, 2 * e, dz); o.x = -dx / l; o.y = 2 * e / l; o.z = -dz / l; return o; }
/** [distance to the nearest carriageway edge (negative on it), kind, width] */
export function streetAt(x, z) {
  let best = 99, kind = '', wd = 0; for (const [, , k, w, P] of streets) for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)), d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t) - roadHalf(k, w); if (d < best) { best = d; kind = k; wd = w; } } return [best, kind, wd]; }
/** half width of the carriageway inside a street of width w; the rest is pavement */
export const roadHalf = (k, w) => (k === 'boulevard' ? 9 : k === 'tram' ? 7.6 : k === 'quay' ? 3.1 : k === 'alley' ? w / 2 : w <= 8 ? 2.9 : w / 2 - 2.4);
export function surfaceAt(x, z) { if (Math.abs(x) > 430 || z > -56 || z < -704) return 'gravel'; const [d, k] = streetAt(x, z); return d < 0 ? (k === 'alley' || k === 'quay' ? 'rock' : 'road') : d < 5 ? 'rock' : 'gravel'; }
export const gravelAt = (x, z) => clamp(.6 + .6 * fbm(x * .03, z * .03, 3, 71));
/** March a ray against the terrain. Returns distance or -1. */
export function raycastTerrain(o, d, maxDist) {
  let t = 0, prev = o.y - heightAt(o.x, o.z), pt = 0;
  if (prev < 0) return 0;
  while (t < maxDist) {
    const step = Math.min(maxDist - t, clamp(prev * 0.8, 0.12, 25));
    if (step <= 1e-6) break;
    pt = t; t += step;
    const g = o.y + d.y * t - heightAt(o.x + d.x * t, o.z + d.z * t);
    if (g < 0) {
      let a = pt, b = t;
      for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (o.y + d.y * m - heightAt(o.x + d.x * m, o.z + d.z * m) < 0) b = m; else a = m; }
      return (a + b) / 2;
    }
    prev = g;
  }
  return -1;
}
