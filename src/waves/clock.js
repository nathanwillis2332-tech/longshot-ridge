/*
 Waves: which one is on, what it is made of, and the break between two of them. Used by the modes Waves and Zombies; a mode without waves has none (ctx.waves is undefined).
 fight -> (everybody down) -> break -> wave:start -> fight ... -> done (mission:clear) after the last one, if there is a last one.
 Events: wave:start {n, rule}  wave:clear {n}  mission:clear {} after the last one.  mission:reset {wave} starts over at a wave.
 Everything that is left lying about is cleared under a short dip to black at the end of the break, so nothing vanishes in plain sight. hold = true stops the clock of the break.
 ?wave=N begins at wave N, ?break=S changes the length of the break (tests).
*/
import { prefs } from '../core/settings.js';
import { SAVE } from '../core/mode.js';
export const DIP = 0.4;
export class Waves {
  /** rule(n): what wave n is made of, or null. total: the last one, none = it never ends. made: how many were made by hand. rest: seconds between two. */
  constructor(ctx, { rule, total = Infinity, made = total, rest = 30 }) {
    this.ctx = ctx; this.ruleOf = rule; this.total = total; this.made = made; this.held = false; const q = ctx.params; let first = q.get('wave'); this.rest = Math.max(1, +(q.get('break') || rest) || rest);
    try { const k = sessionStorage.getItem(SAVE + 'wave'); if (k != null) { sessionStorage.removeItem(SAVE + 'wave'); first ||= k; } } catch {}   // the page had to load again in the middle of a run
    this.first = this.fit(first || 1); this.n = this.first; this.phase = 'fight'; this.t = 0; this.dip = 0;
    ctx.events.on('mission:reset', (e) => { this.n = this.fit(e?.wave || this.first); this.phase = 'fight'; this.t = this.dip = 0; this.hold = false; this._keep(); });
  }
  fit(n) { return Math.min(this.total, Math.max(1, Math.round(+n) || 1)); }
  /** He is still choosing. Two players: the clock waits for both, but not for ever. */
  get hold() { return this.held; }
  set hold(v) { v = !!v; if (v !== this.held && this.ctx.duo?.guest) this.ctx.duo.say('H', v ? 1 : 0); this.held = v; }
  get waiting() { return this.held || !!this.ctx.duo?.chooses; }
  get rule() { return this.ruleOf(this.n); }
  get next() { return this.n >= this.total ? null : this.ruleOf(this.n + 1); }
  /** The wave a new try begins with: the one he fell in, or the one about to come. */
  get again() { return this.fit(this.phase === 'break' ? this.n + 1 : this.n); }
  /** Furthest wave ever begun on this device. */
  get reached() { return this.fit(prefs.get('wave', 1)); }
  _keep() { if (this.n > this.reached) prefs.set('wave', this.n); }
  /** For a page that has to load again. */
  keep(n = this.n) { try { sessionStorage.setItem(SAVE + 'wave', String(n)); } catch {} }
  /** Everybody down. */
  clear() {
    if (this.phase !== 'fight' || this.ctx.duo?.guest) return; const { ctx, n } = this; if (n >= this.total) { this.phase = 'done'; ctx.events.emit('mission:clear', {}); return; }
    this.phase = 'break'; this.t = this.rest; ctx.events.emit('wave:clear', { n });
  }
  /** Do not wait for the rest of the break. */
  skip() { if (this.ctx.duo?.guest) { if (!this.held) this.ctx.duo.say('skip'); return; } if (this.phase === 'break' && !this.waiting && this.t > DIP) this.t = DIP; }
  /** Enough: the run ends here, won. For a mode that never ends by itself. */
  finish() { if (this.phase !== 'break') return false; this.hold = false; this.phase = 'done'; this.dip = 0; this.ctx.events.emit('mission:clear', {}); return true; }
  update(dt) {
    if (this.ctx.duo?.guest) return; if (this.phase === 'break') {
      if (this.ctx.player?.dead && !this.ctx.duo?.live) { this.dip = 0; return; } if (this.waiting) return; this.t -= dt; this.dip = Math.max(0, Math.min(1, 1.25 - this.t / DIP));
      if (this.t <= 0) { this.n++; this.phase = 'fight'; this.dip = 1.6; this._keep(); this.ctx.events.emit('wave:start', { n: this.n, rule: this.rule }); }
    } else if (this.dip > 0) this.dip = Math.max(0, this.dip - dt * 1.6);
  }
}
