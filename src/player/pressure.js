/*
 Rounds that pass close. The first one after a quiet moment makes him start: the head jerks, the crosshair jumps, a heartbeat. In a hail of them every further one counts for less, so that he can still aim, move and shoot back;
 what stays is a level (k, 0..1) that says "they have you pinned": the edges of the picture grow a little darker, the world sounds a little duller, the crosshair wanders a little more. No blur, no pass over the picture, nothing that takes the controls away.
*/
import { clamp } from '../core/noise.js';
export const PRESS = { full: 1.3, least: 0.22, add: 0.42, cap: 0.7, rise: 6, fall: 0.42, edge: 0.5, dull: 0.24 };
export class Pressure {
  constructor() { this.reset(); }
  reset() { this.t = 9; this.want = 0; this.k = 0; }
  /** A round passed. a: 0..1 how close. -> how much of a start it gives him, 0..1 */
  pass(a) { const fresh = clamp(this.t / PRESS.full, PRESS.least, 1); this.t = 0; this.want = Math.min(1, this.want + 0.24 * a); return a * fresh; }
  /** The level of unrest that goes into heart and sway (physio.suppress): rounds alone never drive it over `cap`. */
  unrest(now, k) { return now >= PRESS.cap ? now : Math.min(PRESS.cap, now + PRESS.add * k); }
  update(dt) { this.t += dt; this.want = Math.max(0, this.want - dt * PRESS.fall * (this.t > 0.7 ? 1 : 0.35)); this.k += (this.want - this.k) * (1 - Math.exp(-(this.want > this.k ? PRESS.rise : 2.5) * dt)); if (this.k < 0.004) this.k = 0; }
}
/** The darker edges: one element whose picture never changes, only how much of it shows. */
export class PressureEdge {
  constructor(root, before) { const e = (this.el = document.createElement('div')); e.style.cssText = 'position:absolute;inset:0;display:none;pointer-events:none;background:radial-gradient(ellipse 74% 78% at 50% 50%,rgba(10,8,6,0) 58%,rgba(10,8,6,.5) 86%,rgba(8,6,5,.92) 100%)'; root.insertBefore(e, before || null); this.o = 0; }
  update(k, hide) { const o = hide ? 0 : Math.round(PRESS.edge * k * 50) / 50; if (o === this.o) return; this.o = o; this.el.style.display = o > 0 ? 'block' : 'none'; this.el.style.opacity = o; }
}
