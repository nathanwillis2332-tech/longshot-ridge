// Aim help (on unless switched off): the scope works the shot out by itself. Range, drop and wind are solved for whatever lies under the crosshair, so the round lands where the dot is.
// Against something that moves a ring shows where it will be when the round arrives: put the dot on the ring.
import * as THREE from 'three';
import { step } from './ballistics.js';
import { T } from './tuning.js';
import { prefs } from '../core/settings.js';
const V = () => new THREE.Vector3(), _a = V(), _b = V(), _c = V(), _w = V(), _m = V(), H = 1 / 240;
export class AimHelp {
  constructor(ctx) { this.ctx = ctx; this.lead = null; this.range = null; this.time = 0; this.target = null; this.last = new WeakMap(); }
  /** One switch: the difficulty decides (Easy and Normal on, Hard off) until the player turns it himself. ?aim=0|1 for tests; scripted runs shoot by hand unless asked. */
  get on() { const S = this.ctx.settings; return S?.aim ?? S?.rule?.solve ?? true; }
  set on(v) { this.ctx.settings.aim = v; }   // tests; not remembered
  set(v) { this.ctx.settings.aim = v; prefs.set('aim', v); }
  /** Direction offsets (radians up and right of the sight line) that bring the round onto the sight line at this range. */
  solve(eye, d, u, r, range, ammo, len, drop = T.sightHeight) {
    const bc = ammo.bc || 0.3, W = this.ctx.wind; let up = 0.0015, rt = 0, t = 0; _m.copy(eye).addScaledVector(d, len).addScaledVector(u, -drop);
    for (let it = 0; it < 4; it++) {
      const k = Math.cos(up), b = { x: _m.x, y: _m.y, z: _m.z, vx: (d.x * k + u.x * Math.sin(up) + r.x * rt), vy: (d.y * k + u.y * Math.sin(up) + r.y * rt), vz: (d.z * k + u.z * Math.sin(up) + r.z * rt), t: 0 }, l = Math.hypot(b.vx, b.vy, b.vz) / ammo.v; b.vx /= l; b.vy /= l; b.vz /= l; let s = len, e1 = 0, e2 = 0;
      for (let i = 0; i < 1400 && s < range; i++) { if (i % 12 === 0) { if (W) W.at(_c.set(b.x, b.y, b.z), _w, 6); else _w.set(0, 0, 0); } step(b, H, _w.x, _w.z, bc); s = (b.x - eye.x) * d.x + (b.y - eye.y) * d.y + (b.z - eye.z) * d.z; }
      const x = b.x - eye.x, y = b.y - eye.y, z = b.z - eye.z; e1 = (x * u.x + y * u.y + z * u.z) - this._drift(b, d, u, s - range); e2 = (x * r.x + y * r.y + z * r.z) - this._drift(b, d, r, s - range); t = b.t; up -= e1 / range; rt -= e2 / range; if (Math.abs(e1) + Math.abs(e2) < 0.004) break;
    }
    return { up, right: rt, t };
  }
  _drift(b, d, a, over) { const vd = b.vx * d.x + b.vy * d.y + b.vz * d.z; return vd > 1 ? (b.vx * a.x + b.vy * a.y + b.vz * a.z) / vd * over : 0; }
  /** Looks for the man or truck meant, and gives the distance to use. hit: distance of whatever the crosshair itself touches. */
  update(dt, eye, d, u, r, fov, hit, card) {
    const E = this.ctx.enemies?.list || []; let best = null, bs = Math.max(0.006, fov * Math.PI / 180 * 0.16); this.lead = null; this.target = null;
    for (const e of E) { if (!e.alive) continue; _a.copy(e.pos); _a.y += e.S?.stance === 'prone' ? 0.3 : e.seat ? 0.42 : e.S?.stance === 'crouch' || e.S?.stance === 'kneel' ? 0.85 : 1.2; _a.sub(eye); const L = _a.length(); if (L > 1100 || L < 15) continue; let m = this.last.get(e); if (!m) this.last.set(e, (m = { p: e.pos.clone(), v: V(), t: -1 })); const now = this.ctx.time, h = now - m.t; if (h > 0.0001) { if (h < 0.25) { _b.copy(e.pos).sub(m.p).divideScalar(h); if (_b.length() < 25) m.v.lerp(_b, 1 - Math.exp(-7 * h)); } else m.v.set(0, 0, 0); m.p.copy(e.pos); m.t = now; }
      const al = _a.dot(d); if (al < 10) continue; const tof = card.time(L), px = (_a.dot(r) + m.v.dot(r) * tof) / al, py = (_a.dot(u) + m.v.dot(u) * tof) / al, qx = _a.dot(r) / al, qy = _a.dot(u) / al, s = Math.min(Math.hypot(px, py), Math.hypot(qx, qy)); if (s < bs) { bs = s; best = { e, L, px, py, v: m.v.length() }; } }
    if (best && !(hit && hit < best.L - 12)) { this.target = best.e; this.range = best.L; if (best.v > 0.5) this.lead = { x: best.px, y: best.py, r: 0.42 / best.L }; } else this.range = hit || null;
    return this.range;
  }
}
