// The page at the end of the mission: it opens a moment after the last hostile is down.
import { Summary, clock, big } from '../../hud/summary.js';
import { DIFFICULTY } from '../../core/settings.js';
export class MissionSheet extends Summary {
  line() { const s = this.s; return `${clock(s.time)}, ${s.shots} shots, ${this.acc} % on target`; }
  show() {
    this._rank(); const s = this.s; this._best('best.' + s.diff); const { old, B, rows } = this, put = (name, val, k, better, fmt) => { const had = old[k] != null, nu = !s.civ && (!had || better(val, old[k])); if (nu) B[k] = val; rows.push([name, fmt(val), nu ? fmt(val) : had ? fmt(old[k]) : '', nu && had]); };
    { const S = this.ctx.score; rows.push(['Points', big(S.points), big(Math.max(S.best, S.points)), S.beaten]); } put('Time', Math.round(s.time), 'time', (a, b) => a < b, clock); rows.push(['Shots', String(s.shots), '', false]); put('Accuracy', this.acc, 'acc', (a, b) => a > b, (v) => v + ' %'); put('Longest hit', Math.round(s.far), 'far', (a, b) => a > b, (v) => v + ' m'); put('Damage taken', Math.round(s.hurt), 'hurt', (a, b) => a < b, String);
    if (s.civ) rows.push(['Civilians killed', String(s.civ), 'No best counted', false]); this.head.textContent = `Area clear, ${DIFFICULTY[s.diff].label}`; this._table('This time');
    const T = this.hud.touch.on, free = T || !document.pointerLockElement; this.again.style.display = this.stay.style.display = free ? '' : 'none'; this.keys.style.display = T ? 'none' : ''; this._open();
  }
  update(dt) {
    if (this.over) { if (this.wait > 0 && (this.wait -= dt) <= 0) this.show(); if (this.open && this.ctx.input.hit('Tab')) this.hide(); return; } this.s.time += dt; if (this.hud.n <= 0) { this.over = true; this.wait = 3.2; }
  }
}
