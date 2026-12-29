// Point-mass bullet flight: G7-type drag, gravity, wind. Pure functions, no scene access, so it runs in node tests too.
import { T } from './tuning.js';
const G7 = [ // Mach, Cd of the long boat-tail reference projectile
  0, .1198, .5, .1194, .7, .1197, .8, .1242, .875, .1368, .925, .1660, .95, .2054, .975, .2993, 1, .3803, 1.025, .4015, 1.05, .4043, 1.1, .4014, 1.2, .3884,
  1.3, .3732, 1.4, .3580, 1.5, .3440, 1.6, .3376, 1.8, .3232, 2, .2980, 2.2, .2864, 2.5, .2697, 3, .2424, 3.5, .2186, 4, .1984, 5, .1618];
const N = 401, CD = new Float64Array(N);   // resampled to 0.0125 Mach so the lookup is a multiply and a lerp
for (let i = 0, k = 0; i < N; i++) { const m = i * 0.0125; while (k < G7.length / 2 - 2 && G7[(k + 1) * 2] < m) k++; const a = G7[k * 2], b = G7[k * 2 + 2]; CD[i] = G7[k * 2 + 1] + (G7[k * 2 + 3] - G7[k * 2 + 1]) * Math.min(1, (m - a) / (b - a)); }
export const RHO = 1.14, SOUND = 346, GRAV = 9.81;
const cdAt = (m) => { const x = Math.min(N - 1.001, m / 0.0125), i = x | 0; return CD[i] + (CD[i + 1] - CD[i]) * (x - i); };
/** drag deceleration divided by speed, 1/s */
export const dragK = (v, bc = T.bc) => (RHO * (Math.PI / 8) * cdAt(v / SOUND) * v) / (bc * 703.07);

export const STEP = 1 / 480;
/** Advance state b {x,y,z,vx,vy,vz} by h seconds (midpoint rule) with wind (wx,wz). */
export function step(b, h, wx = 0, wz = 0, bc = T.bc, wy = 0) {
  let rx = b.vx - wx, ry = b.vy - wy, rz = b.vz - wz, k = dragK(Math.sqrt(rx * rx + ry * ry + rz * rz), bc);
  const hx = b.vx - k * rx * h * .5, hy = b.vy - (k * ry + GRAV) * h * .5, hz = b.vz - k * rz * h * .5;
  rx = hx - wx; ry = hy - wy; rz = hz - wz; k = dragK(Math.sqrt(rx * rx + ry * ry + rz * rz), bc);
  b.x += hx * h; b.y += hy * h; b.z += hz * h;
  b.vx -= k * rx * h; b.vy -= (k * ry + GRAV) * h; b.vz -= k * rz * h; b.t = (b.t || 0) + h; return b;
}
/** Fly flat (line of sight = +x) with the bore raised `angle` rad above the sight line, from sightHeight below it. Returns {y, t, v, z} at range. `slope` tips gravity. */
export function flyTo(range, angle, { wind = 0, slope = 0, bc = T.bc, v0 = T.muzzleSpeed } = {}) {
  const b = { x: 0, y: -T.sightHeight, z: 0, vx: v0 * Math.cos(angle + slope), vy: v0 * Math.sin(angle + slope), vz: 0, t: 0 };
  const c = Math.cos(slope), s = Math.sin(slope); let along = 0, pa = 0, px, py, pz, pt; b.x = T.sightHeight * s; b.y = -T.sightHeight * c;
  for (let i = 0; i < 6000; i++) {
    pa = along; px = b.x; py = b.y; pz = b.z; pt = b.t; step(b, STEP, 0, wind, bc); along = b.x * c + b.y * s;
    if (along >= range) { const f = (range - pa) / (along - pa), X = px + (b.x - px) * f, Y = py + (b.y - py) * f; return { y: -X * s + Y * c, z: pz + (b.z - pz) * f, t: pt + (b.t - pt) * f, v: Math.hypot(b.vx, b.vy, b.vz) }; }
  }
  return null;
}
/** Bore angle above the sight line that puts the bullet on the crosshair at `range`. */
export function solve(range, o = {}) { let a = 0.001; for (let i = 0; i < 12; i++) { const r = flyTo(range, a, o); if (!r) return NaN; a -= r.y / range; if (Math.abs(r.y) < 1e-5) break; } return a; }

/** Precomputed range card in the rifle's own units. mils(range) is what to dial; rangeFor(mils) is what the turret is set for. */
export class RangeCard {
  constructor({ max = 1200, dr = 10, bc = T.bc, v0 = T.muzzleSpeed, zero = T.zero } = {}) {
    this.dr = dr; this.zero = zero; const o = { bc, v0 }; this.o = o; this.zeroAngle = solve(zero, o); this.r = []; this.m = []; this.t = [];
    for (let r = 20; r <= max; r += dr) { const a = solve(r, o), f = Number.isFinite(a) && flyTo(r, a, o); if (!f || f.v < 90) break; this.r.push(r); this.m.push((a - this.zeroAngle) * 1000); this.t.push(f.t); }
  }
  _at(arr, range) { const x = Math.max(0, Math.min(this.r.length - 1.001, (range - this.r[0]) / this.dr)), i = x | 0; return arr[i] + (arr[i + 1] - arr[i]) * (x - i); }
  mils(range) { return range <= this.zero ? 0 : this._at(this.m, range); }
  time(range) { return this._at(this.t, range); }
  rangeFor(mils) { if (mils <= 0) return this.zero; const m = this.m; let i = Math.round((this.zero - this.r[0]) / this.dr); while (i < m.length - 2 && m[i + 1] < mils) i++; return this.r[i] + this.dr * Math.min(1, (mils - m[i]) / (m[i + 1] - m[i])); }
}
