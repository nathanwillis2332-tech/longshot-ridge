// Where the crosshair wanders. Everything in milliradians; +x right, +y up.
import { T } from './tuning.js';
import { noise2, clamp, damp, lerp } from '../core/noise.js';
export class Sway {
  constructor() { this.x = this.y = this.roll = 0; this.a = { ...T.sway.kneel }; this.t = 0; this.move = 0; this.gain = 1; }
  update(dt, stance, ph, moving = 0, brace = 0, scale = 1, easy = false) {
    this.t += dt; const t = this.t, S = T.sway[stance] || T.sway.stand, a = this.a;
    for (const k in S) a[k] = damp(a[k], S[k], 4, dt);
    this.move = damp(this.move, clamp(moving), 5, dt);
    const load = clamp((ph.hr - T.restHr) / (T.maxHr - T.restHr)), g = ph.gasp > 0 ? 1 + (T.hold.gaspSway - 1) * Math.min(1, ph.gasp / (T.hold.recover * 0.7)) : 1 + 0.6 * ph.debt * (ph.holding ? 0 : 1);
    const st = ph.steady, q = lerp(1, T.hold.floor, st);
    this.gain = damp(this.gain, (1 + T.swayFatigue * Math.max(ph.fatigue, load * 0.8)) * g * (1 + T.swayMove * this.move) * (1 + T.swaySuppress * ph.suppress) * lerp(1, T.braceSway, brace), 6, dt);
    const G = easy ? Math.min(1.5, 1 + (this.gain - 1) * 0.3) : this.gain; // with aim help on, being tired or shot at shows but never throws the picture about
    // breathing: a slow rise on the in-breath, quicker fall, short pause at the bottom; half-rate sideways drift closes the figure eight
    const p = ph.phase, up = 0.5 - 0.5 * Math.cos(p), by = Math.pow(up, 1.35) * 2 - 0.86, bx = 0.34 * Math.sin(p * 0.5 + 0.6) + 0.10 * Math.sin(p);
    // heartbeat: a sharp nudge that rings out in a fifth of a second
    const s = ph.sinceBeat, beat = s < 0.6 ? (Math.exp(-s / 0.075) * Math.sin(s * 31) + 0.45 * Math.exp(-Math.max(0, s - 0.16) / 0.07) * (s > 0.16 ? Math.sin((s - 0.16) * 29) : 0)) : 0;
    const strain = 1 + 9 * ph.strain * ph.strain;
    const tx = noise2(t * 5.1, 1.3, 7) + 0.6 * noise2(t * 11.7, 5.1, 8), ty = noise2(t * 5.7, 9.7, 9) + 0.6 * noise2(t * 12.9, 2.9, 10);
    const dx = noise2(t * 0.31, 3.7, 11) + 0.4 * noise2(t * 0.83, 0.7, 12), dy = noise2(t * 0.27, 7.7, 13) + 0.4 * noise2(t * 0.71, 4.7, 14);
    const hb = a.h * (1 + 1.3 * load) * lerp(1, 0.55, st) * (1 + 1.2 * ph.strain) * (1 + ph.suppress), tr = a.t * G * lerp(1, 0.34, st) * strain;
    this.x = a.b * G * bx * q + a.d * G * dx * q + hb * beat * 0.45 + tr * tx;
    this.y = a.b * G * by * q + a.d * G * dy * 0.8 * q + hb * beat + tr * ty;
    this.x *= scale; this.y *= scale;
    this.roll = (a.d * dx * 0.5 + a.t * tx) * 0.0016 * G * q;
  }
}
