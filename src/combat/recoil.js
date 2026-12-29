// Recoil evaluated analytically from the time since each shot, so it peaks and settles the same at any frame rate.
import { T } from './tuning.js';
const R = T.recoil, D = Math.PI / 180;
const tp = Math.log(R.tauFall / R.tauRise) * R.tauFall * R.tauRise / (R.tauFall - R.tauRise), peak = Math.exp(-tp / R.tauFall) - Math.exp(-tp / R.tauRise);
export const recoilPeakTime = tp;
export class Recoil {
  constructor(rng) { this.rng = rng; this.k = []; this.pitch = this.yaw = this.roll = this.back = this.shock = this.eyebox = this.push = 0; this.sx = 0; this.sy = 0; }
  /** Returns the permanent aim shift {yaw, pitch} (rad, +yaw = right) to add to the hands. */
  kick(stance, fov, scale = 1) {
    const r = this.rng, st = R.stance[stance] || 1, amp = (R.base + R.perFov * Math.min(9, fov)) * D * st * scale * r.range(0.93, 1.08), side = r.range(0.35, 1) * (r() < 0.8 ? 1 : -1) * R.side;
    this.k.push({ t: 0, amp, side, roll: R.roll * D * st * Math.min(1.5, scale) * r.range(0.8, 1.2) * (side > 0 ? 1 : -1), ph: r() * 6 }); if (this.k.length > 3) this.k.shift();
    return { yaw: amp * side * r.range(0.4, 1) * R.residual * 1.6, pitch: amp * R.residual * r.range(0.6, 1.5) };
  }
  update(dt) {
    let p = 0, y = 0, ro = 0, b = 0, s = 0, e = 0, sx = 0, sy = 0;
    for (let i = this.k.length - 1; i >= 0; i--) {
      const k = this.k[i]; k.t += dt; const t = k.t; if (t > 1.6) { this.k.splice(i, 1); continue; }
      const main = (Math.exp(-t / R.tauFall) - Math.exp(-t / R.tauRise)) / peak, w = Math.exp(-t / R.wobbleTau) * (1 - Math.exp(-t / 0.03)), om = 2 * Math.PI * R.wobbleHz;
      const shiver = Math.exp(-t / 0.055) * (1 - Math.exp(-t / 0.004));
      p += k.amp * (main - R.wobble * w * Math.sin(om * t)) + k.amp * 0.10 * shiver * Math.sin(t * 212 + k.ph);
      y += k.amp * k.side * (main * 0.9 + R.wobble * 1.5 * w * Math.sin(om * 0.83 * t)) + k.amp * 0.08 * shiver * Math.sin(t * 187 + 1.3);
      ro += k.roll * (Math.exp(-t / 0.11) - Math.exp(-t / 0.016)) * 1.25 + k.roll * 0.35 * w * Math.sin(om * 1.2 * t);
      b += Math.exp(-t / 0.10) - Math.exp(-t / 0.010); s += Math.exp(-t / R.shock); const eb = (Math.exp(-t / 0.075) - Math.exp(-t / 0.009)) * 1.45; e += eb; sx += eb * k.side; sy += eb;
    }
    this.pitch = p; this.yaw = y; this.roll = ro; this.back = b; this.shock = Math.min(1, s); this.eyebox = Math.min(1, e); this.sx = sx; this.sy = sy;
  }
}
