// Single source of truth for ground shape. Metres, Y up. North (toward the valley) is -Z, east is +X.
// The player starts on the ridge around (0, ~54, 25), the lip is z≈0, the road crosses the valley near z≈-430.
// Everything (mesh, physics, foot IK, bullets, trucks) must use heightAt(); micro ripples (<3 cm) live only in normal maps.
import { noise2, fbm, smoothstep, clamp, lerp } from '../core/noise.js';
import { driftAt } from './drift.js';
import { SITES, KNOLL, wadiMask, trailAt } from './layoutDesert.js';

export const HAS_DRIFT = true;
export const RIDGE_H = 54;
export const ROAD_HALF_WIDTH = 3.1;
export const ROAD_X_MIN = -900, ROAD_X_MAX = 900;

export const roadZ = (x) => -430 + 22 * Math.sin(x * 0.0061 + 0.8) + 8 * Math.sin(x * 0.017 + 2.0);
export const roadDzDx = (x) => 22 * 0.0061 * Math.cos(x * 0.0061 + 0.8) + 8 * 0.017 * Math.cos(x * 0.017 + 2.0);
/** Signed distance (approx) from the road centre line; + is north side is negative z. */
export const roadDist = (x, z) => (z - roadZ(x)) / Math.sqrt(1 + roadDzDx(x) ** 2);
const roadBase = (x) => 2.2 * noise2(x * 0.0052, 3.1, 5) + 0.7 * noise2(x * 0.021, 9.4, 6);
/** Road centre point + unit tangent (+x travel) for arc sampling by x. */
export function roadPoint(x, out = {}) {
  const d = roadDzDx(x), l = Math.hypot(1, d);
  out.x = x; out.z = roadZ(x); out.y = heightAt(x, out.z); out.tx = 1 / l; out.tz = d / l; return out;
}
/** progress along the road (falls as the convoy drives) and distance to the side of its centre line */
export const roadU = (p) => p.x, roadLat = (p) => p.z - roadZ(p.x);
export const crestZ = (x) => 14 * noise2(x * 0.006, 1.7, 21) * smoothstep(40, 160, Math.abs(x)) + 1.6 * noise2(x * 0.045, 4.2, 22);

export function heightAt(x, z) {
  // --- valley floor
  const rd = roadDist(x, z), ard = Math.abs(rd);
  const north = smoothstep(70, 420, -rd);             // dunes grow away from the road on the far side
  const south = smoothstep(40, 130, rd);
  let h = 1.6 * fbm(x * 0.0075, z * 0.0075, 3, 31) + 0.35 * fbm(x * 0.045, z * 0.045, 3, 37) * (0.4 + 0.6 * smoothstep(8, 40, ard));
  h += south * 0.9 * fbm(x * 0.016, z * 0.02, 2, 41);
  if (north > 0) h += north * duneField(x, z);
  h += driftAt(x, z, rd);
  // --- knoll with the watchpost
  const kd = Math.hypot(x - KNOLL.x, z - KNOLL.z);
  if (kd < KNOLL.r * 1.2) { const q = 1 - smoothstep(0.1, 1, kd / KNOLL.r + 0.12 * noise2(x * 0.03, z * 0.03, 84)); h += q * (KNOLL.h + 1.2 * noise2(x * 0.07, z * 0.07, 85) * (1 - q)); }
  // --- dry river bed
  const wm = wadiMask(x, z);
  if (wm > 0) h -= wm * (2.7 + 0.5 * noise2(x * 0.06, z * 0.06, 86)) - 0.25 * wm * noise2(x * 0.25, z * 0.12, 87);
  // --- level pads under buildings
  for (const s of SITES) { const dx = x - s.x, dz = z - s.z, r = Math.hypot(dx, dz); if (r < s.r) { const k = 1 - smoothstep(s.r * 0.68, s.r, r); h = lerp(h, s.h + 0.06 * noise2(x * 0.3, z * 0.3, 88), k); } }
  // --- ridge: steep just under the lip (so a prone shooter sees the valley), easing out at the bottom
  const d = crestZ(x) - z;                             // metres north of the lip
  const soft = 2.2 * Math.log(1 + Math.exp(clamp(d / 2.2, -30, 30)));
  const len = 185 + 30 * noise2(x * 0.008, 7.7, 23);
  const t = clamp((d > 60 ? d : soft) / len);
  const prof = Math.pow(1 - t, 2.1);
  const crestH = RIDGE_H + 9 * noise2(x * 0.0042, 2.2, 24) * smoothstep(60, 260, Math.abs(x)) - 6 * smoothstep(300, 900, Math.abs(x));
  if (prof > 0) {
    const gully = noise2(x * 0.03 + 2 * noise2(z * 0.02, x * 0.01, 27), z * 0.006, 25);
    const slopeMask = smoothstep(6, 40, d) * smoothstep(0, 0.35, prof);
    let r = crestH * prof + slopeMask * (3.2 * gully + 1.3 * fbm(x * 0.05, z * 0.05, 3, 26));
    if (d < 0) {                                       // plateau behind the lip
      const b = -d;
      r += -0.045 * Math.max(0, b - 14) + smoothstep(4, 40, b) * 1.4 * fbm(x * 0.02, z * 0.02, 3, 28) + 0.12 * fbm(x * 0.16, z * 0.16, 2, 29);
    }
    h = h * (1 - smoothstep(0, 0.5, prof)) + r;
  }
  // --- footpath down the ridge face
  const tr = trailAt(x, z);
  if (tr) h = lerp(h, tr.y + 0.05 * noise2(x * 0.7, z * 0.7, 89), 1 - smoothstep(1.5, 8.5, tr.d + 1.2 * noise2(x * 0.12, z * 0.12, 90)));
  // --- road bed: flattened, slightly crowned, two ruts, washboard and pot-holes for the suspension
  if (ard < 16) {
    const k = 1 - smoothstep(ROAD_HALF_WIDTH + 0.4, 15, ard);
    let ry = roadBase(x) + 1.6 * fbm(x * 0.0075, roadZ(x) * 0.0075, 3, 31) * 0.5;
    const w = 1 - smoothstep(2.6, 4.2, ard);
    if (w > 0) {
      ry += w * (-0.05 * Math.exp(-(((ard - 0.86) / 0.24) ** 2)));
      ry += w * (0.035 * noise2(x * 0.55, rd * 0.6, 51) + 0.055 * noise2(x * 0.21, rd * 0.35, 52));
      const p = noise2(x * 0.12, rd * 0.5, 53); if (p > 0.45) ry -= w * (p - 0.45) * 0.28;
    }
    ry += 0.16 * Math.exp(-(((ard - 4.3) / 0.7) ** 2)) * (0.6 + 0.4 * noise2(x * 0.3, 0.5, 54)); // graded berm
    h = lerp(h, ry, k);
  }
  return h;
}
function duneField(x, z) {
  // asymmetric crescent ridges, wind from the west-south-west
  const u = x * 0.86 + z * 0.51, v = -x * 0.51 + z * 0.86;
  const warp = 34 * noise2(v * 0.006, u * 0.004, 61);
  const p = (u + warp) / 118; const f = p - Math.floor(p);
  const saw = f < 0.72 ? Math.sin((f / 0.72) * Math.PI / 2) ** 1.6 : 0.5 + 0.5 * Math.cos(((f - 0.72) / 0.28) * Math.PI);
  const amp = 5.5 + 5 * noise2(u * 0.0035, v * 0.0045, 62);
  return Math.max(0, amp) * saw + 2.5 * fbm(x * 0.004, z * 0.004, 2, 63) + 7 * smoothstep(-900, -2200, z);
}
export function normalAt(x, z, out = { x: 0, y: 1, z: 0 }, e = 0.25) {
  const dx = heightAt(x + e, z) - heightAt(x - e, z), dz = heightAt(x, z + e) - heightAt(x, z - e);
  const l = Math.hypot(dx, 2 * e, dz); out.x = -dx / l; out.y = 2 * e / l; out.z = -dz / l; return out;
}
/** 'road' | 'gravel' | 'sand' (rocks are separate colliders reporting 'rock') */
export function surfaceAt(x, z) {
  const ard = Math.abs(roadDist(x, z)); if (ard < ROAD_HALF_WIDTH + 0.6) return 'road';
  return gravelAt(x, z) > 0.5 ? 'gravel' : 'sand';
}
/** 0..1 gravel/hardpan coverage; world shading should use the same field. */
export function gravelAt(x, z) {
  const n = normalAt(x, z, undefined, 1.0);
  const slope = 1 - n.y;
  return clamp(0.42 + 0.9 * fbm(x * 0.021, z * 0.021, 3, 71) + 2.2 * slope + 0.35 * smoothstep(20, -60, z) * smoothstep(-260, -120, z) - 0.6 * smoothstep(60, 200, -roadDist(x, z)));
}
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
