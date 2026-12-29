// Heart, lungs and tired legs. Drives animation, sway and the breathing/heartbeat sounds.
import { T } from '../combat/tuning.js';
import { clamp, damp } from '../core/noise.js';
const TAU = Math.PI * 2;
export class Physio {
  constructor() { this.on = {}; this.reset(); }
  reset() {
    this.fatigue = 0; this.effort = 0; this.hr = T.restHr; this.phase = 1.2; this.depth = 0.3; this.rate = 0.23;
    this.sinceBeat = 9; this.beatIn = 0.4; this.holding = false; this.held = 0; this.debt = 0; this.gasp = 0; this.steady = 0; this.strain = 0; this.suppress = 0;
    this.breath = { phase: this.phase, depth: this.depth };
  }
  /** effort 0 rest .. 0.35 jog .. 1 sprint; wantHold = breath key down while aiming; rest = how restful the stance is (prone 1.6) */
  update(dt, effort, wantHold, rest = 1) {
    this.effort = damp(this.effort, effort, 2.5, dt);
    const f = this.fatigue, up = effort > 0.7 ? 1 / 13 : effort > 0.2 ? (f < 0.22 ? 1 / 45 : -1 / 60) : -rest / 21;
    this.fatigue = clamp(f + up * dt);
    const hrT = T.restHr + (T.maxHr - T.restHr) * clamp(this.effort * 0.5 + this.fatigue * 0.55 + this.suppress * 0.18);
    this.hr += (hrT - this.hr) * (1 - Math.exp(-dt / (hrT > this.hr ? 5 : 11)));
    const load = clamp((this.hr - T.restHr) / (T.maxHr - T.restHr));
    // --- breath hold
    const good = T.hold.good * (1 - 0.55 * this.fatigue), fail = good + (T.hold.fail - T.hold.good) * (1 - 0.3 * this.fatigue);
    if (wantHold && !this.holding && this.gasp <= 0 && this.debt < 0.55) { this.holding = true; this.held = this.debt * good; this.on.hold?.(); }
    if (this.holding && !wantHold) { this.holding = false; this.debt = Math.max(this.debt, clamp(this.held / good)); if (this.held > 1) this.on.release?.(this.held / good); }
    if (this.holding) {
      this.held += dt; this.strain = clamp((this.held - good) / (fail - good));
      if (this.held >= fail) { this.holding = false; this.gasp = T.hold.recover; this.debt = 1; this.on.gasp?.(); }
    } else { this.strain = damp(this.strain, 0, 3, dt); this.debt = Math.max(0, this.debt - dt / 3.6); }
    if (this.gasp > 0) this.gasp = Math.max(0, this.gasp - dt);
    this.steady += ((this.holding ? 1 : 0) - this.steady) * (1 - Math.exp(-dt / (this.holding ? T.hold.settle : 0.28)));
    // --- breathing cycle
    const g = this.gasp / T.hold.recover;
    this.rate = damp(this.rate, 0.21 + 0.52 * load + 0.45 * g, 1.6, dt); this.depth = damp(this.depth, 0.28 + 0.72 * load + 0.5 * g, 1.8, dt);
    if (!this.holding) {
      const a = this.phase; this.phase += TAU * this.rate * dt * (this.gasp > T.hold.recover - 0.5 ? 1.7 : 1);
      const cyc = (x) => Math.floor(x / Math.PI); if (cyc(a) !== cyc(this.phase)) this.on.breath?.(cyc(this.phase) & 1 ? 'out' : 'in', this.depth);
      if (this.phase > TAU * 64) this.phase -= TAU * 64;
    }
    this.breath.phase = this.phase; this.breath.depth = this.depth * (1 - this.steady);
    // --- heart
    this.sinceBeat += dt; this.beatIn -= dt; if (this.beatIn <= 0) { this.beatIn += 60 / this.hr; this.sinceBeat = 0; this.on.beat?.(load); }
    this.suppress = Math.max(0, this.suppress - dt / 2.6);
  }
}
