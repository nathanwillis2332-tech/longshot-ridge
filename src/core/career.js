// What stays from one game to the next: experience, rank and three tasks that are always open. Everything is kept on this device.
// Events: career:rank {i, name}   career:task {task, xp}
import { prefs } from './settings.js';
export class Career {
  /** ranks: [[name, xp]...] rising. tasks: {id: {text(n), n, xp}}; score calls count(id, by). */
  constructor(ctx, { ranks, tasks, share = 1 }) {
    this.ctx = ctx; this.ranks = ranks; this.tasks = tasks; const s = prefs.get('career', null) || {}; this.xp = Math.max(0, +s.xp || 0); this.done = +s.done || 0; this.tier = s.tier || {}; this.open = (s.open || []).filter((t) => tasks[t.id]).slice(0, 3); this.last = s.last || []; this.i = this.at(this.xp); this.run = 0; this.dirty = 0; while (this.open.length < 3) this._new();
    const E = ctx.events; E.on('score', (e) => this.earn(e.n * share)); E.on('score:friend', (e) => this.earn(e.n * share)); /* what the friend brings in counts for both */ E.on('mission:reset', () => { this.run = 0; this.save(); for (const t of this.open) if (this.tasks[t.id].run) t.have = 0; }); for (const n of ['player:down', 'mission:clear', 'wave:clear']) E.on(n, () => this.save()); if (typeof addEventListener !== 'undefined') addEventListener('pagehide', () => this.save());
  }
  at(xp) { let i = 0; while (i + 1 < this.ranks.length && xp >= this.ranks[i + 1][1]) i++; return i; }
  get name() { return this.ranks[this.i][0]; }
  /** Way to the next rank: {k: 0..1, left: points still missing, next: its name or null}. */
  get way() { const a = this.ranks[this.i][1], b = this.ranks[this.i + 1]; return b ? { k: (this.xp - a) / (b[1] - a), left: Math.ceil(b[1] - this.xp), next: b[0] } : { k: 1, left: 0, next: null }; }
  earn(n) { if (!(n > 0)) return; this.xp += n; this.run += n; this.dirty = 1; const i = this.at(this.xp); if (i > this.i) { this.i = i; this.save(); this.ctx.events.emit('career:rank', { i, name: this.name }); } }
  text(t) { return this.tasks[t.id].text(t.n); }
  _new() { const free = Object.keys(this.tasks).filter((k) => !this.open.some((t) => t.id === k)), L = free.filter((k) => !this.last.includes(k)), id = (L.length ? L : free)[Math.floor(Math.random() * (L.length || free.length))], d = this.tasks[id], k = this.tier[id] || 0; this.open.push({ id, have: 0, n: d.fix ? d.n : Math.round(d.n * (1 + 0.5 * Math.min(k, 6))), xp: Math.round(d.xp * (1 + 0.5 * Math.min(k, 6)) / 50) * 50 }); }
  /** Something happened that a task may be about. */
  count(id, by = 1, set = false) { const j = this.open.findIndex((t) => t.id === id); if (j < 0) return; const t = this.open[j]; t.have = set ? Math.max(t.have, by) : t.have + by; this.dirty = 1; if (t.have < t.n) return; this.open.splice(j, 1); this.tier[id] = (this.tier[id] || 0) + 1; this.last = [id, ...this.last].slice(0, 6); this.done++; this._new(); this.open.splice(j, 0, this.open.pop()); this.ctx.events.emit('career:task', { task: t, text: this.tasks[id].text(t.n), xp: t.xp }); this.earn(t.xp); this.save(); }
  save() { if (!this.dirty) return; this.dirty = 0; prefs.set('career', { xp: Math.round(this.xp), done: this.done, tier: this.tier, open: this.open, last: this.last }); }
}
