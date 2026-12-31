// The page at the end of a run of waves: when he falls, or after the last wave if there is a last one. A mode says what stands on it: rows(o) and title(o).
import { Summary, clock } from '../hud/summary.js';
export class WaveSheet extends Summary {
  line() { const s = this.s, W = this.ctx.waves; return `${this.where(W)}, ${s.down} down, ${clock(s.time)}, ${this.tally.shots} shots, ${this.acc} % on target`; }
  /** He is down: how far he came, and another try at the same wave. */
  fallen() { if (this.open) return; if (this.ctx.waves.phase === 'done') { this.wait = -1; this.over = true; this.show(); return; } /* what is won stays won */ this.lost = true; this.over = true; this.show(); }
  show() {
    this._rank(); const s = this.s, W = this.ctx.waves, lost = this.lost, wave = lost || !Number.isFinite(W.total) ? W.n : W.total, next = W.again; this._best('waves.' + s.diff); const { old, B, rows } = this;
    const put = (name, val, k, better, fmt = String) => { const had = old[k] != null, nu = !had || better(val, old[k]); if (nu) B[k] = val; rows.push([name, fmt(val), fmt(nu ? val : old[k]), nu && had]); }, o = { s, W, lost, wave, rows, old, put, more: (a, b) => a > b, less: (a, b) => a < b };
    this.fillRows(o); this.head.textContent = this.title(o); this._table('This run');
    this.again.textContent = lost && next > 1 ? (next === wave ? `Try wave ${next} again` : `Go on with wave ${next}`) : 'Play again'; this.again.onclick = () => this.hud.restart(lost ? next : 1); this.stay.textContent = lost ? 'Start from wave 1' : 'Look around'; this.stay.onclick = () => (lost ? this.hud.restart(1) : this.hide());
    const T = this.hud.touch.on, free = T || !document.pointerLockElement, two = lost ? next > 1 : !this.ctx.player.dead; this.again.style.display = free ? '' : 'none'; this.stay.style.display = free && two ? '' : 'none'; this.keys.textContent = lost ? (two ? `Enter starts wave ${next}, N starts from wave 1` : 'Enter plays again') : two ? 'Enter plays again, Tab closes' : 'Enter plays again'; this.keys.style.display = T ? 'none' : ''; this._open(); this.hud.root.classList.toggle('fallen', !!lost);
  }
  /** He stops while he is ahead, in a mode that never ends by itself. */
  won() { if (this.open) return; this.over = true; this.wait = -1; this.show(); }
  update(dt) {
    if (this.over) { if (this.wait > 0 && (this.wait -= dt) <= 0) this.show(); if (this.open && !this.lost && !this.ctx.player.dead && this.ctx.input.hit('Tab')) this.hide(); return; } const W = this.ctx.waves; if (W.phase === 'fight' && !this.ctx.player.dead) this.s.time += dt; if (W.phase === 'done') { this.over = true; this.wait = 3.2; }
  }
}
