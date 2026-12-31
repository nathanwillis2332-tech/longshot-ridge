/*
 Who stands where on foot this time. Before every run and every wave the men who did not come by truck are split into groups of two to five, and every group gets a place on the map
 and every man in it a place of his own, all drawn from ctx.places with dir.rng: the same seed gives the same places, another seed others.
   holding   a settlement or a yard (GARRISON in world/layout.js says how much each one matters): one lookout where he sees far, the next ones so that their fields of fire cross his, some of them on a round
   ambush    two to four men beside the road or the way down: ditches, wrecks, boulders, the edge of the trees
   patrol    two or three men on a round of a hundred metres or more
 Rules: nobody nearer to the player than `clear` metres (95), nobody in his sight nearer than 170, everybody can walk from his place to the others, as many men and as many of each weapon as ever.
*/
import * as THREE from 'three';
import { SITES, GARRISON } from '../world/layout.js';
import { heightAt } from '../world/height.js';
import { Squad } from './squad.js';
import { COV } from '../enemies/places.js';
const V3 = THREE.Vector3, _v = new V3(), _e = new V3(), IN = 170, SQUADS = 9;
export class Deploy {
  constructor(dir, places) { this.dir = dir; this.places = places; this.squads = Array.from({ length: SQUADS }, (_, i) => new Squad(dir, 'foot' + i, new V3(), 90)); dir.squads.push(...this.squads); this.clear = 95; this.info = []; }
  /** May somebody begin here? P: where the player is. */
  allowed(p, P) { if (!P) return true; const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < this.clear) return false; if (d > IN) return true; return !this.dir.tac.clear(_e.set(P.x, P.y + 1.6, P.z), _v.set(p.x, p.y + 1.4, p.z)); }
  /** Can one walk between the two? Remembered: the map does not change. */
  linked(p, q) { if (p.way === undefined) p.way = new Map(); let w = p.way.get(q.id); if (w === undefined) { const l = this.dir.ctx.nav?.path?.(p, q); w = !!l?.length && l.length < 90; p.way.set(q.id, w); q.way ??= new Map(); q.way.set(p.id, w); } return w; }
  /** Put `n` of these men on the map. -> those who are on it, their `o` filled in. */
  muster(men, n, P) {
    const r = this.dir.rng, A = this.places, slots = [], groups = (this.info = []), sites = GARRISON.map((g) => ({ ...g, s: SITES.find((q) => q.id === g.site) })).filter((g) => g.s); n = Math.min(n, men.length); for (const s of this.squads) { s.members.length = 0; } A.shuffle(r);
    let left = n, guard = 0, main = true, field = 0; while (left > 0 && guard++ < 60) {
      const want = Math.min(left, r.pick([2, 2, 3, 3, 3, 4, 4, 5])); let g = null; const u = main ? 1 : r();
      if (groups.length >= SQUADS) { const q = r.pick(groups); const p = this._more(q, 1, P)[0]; if (p) { slots.push([p, q]); left--; } continue; }
      if (u < 0.2 && field < 2) g = this._ambush(Math.min(want, 4), P); else if (u < 0.36 && field < 2) g = this._patrol(Math.min(want, 3), P); if (g) field++; else { const L = sites.filter((q) => !q.used && (!main || q.main)), q = A.choose(r, L, (x) => x.w * (Math.hypot(x.s.x - (P?.x ?? 0), x.s.z - (P?.z ?? 1e4)) < this.clear + x.s.r * 0.3 ? 0.15 : 1)); main = false; if (!q) { if (!sites.some((x) => !x.used)) for (const x of sites) x.used = false; continue; } q.used = true; g = this._hold(q, Math.min(want, q.max || 5), P); }
      if (!g || !g.list.length) continue; g.squad = this.squads[groups.length]; groups.push(g); for (const p of g.list) slots.push([p, g]); left -= g.list.length;
    }
    // no group found room (he stands in the middle of everything): single men on streets far from him
    for (let k = 0; left > 0 && k < 400; k++) { const p = r.pick(this.streets ||= A.list.filter((q) => q.type === 'street' && q.h < 1.5)); if (!p || !this.allowed(p, P) || slots.some((s) => s[0] === p) || !this._open(p)) continue; let g = groups.at(-1); if (!g || groups.length < SQUADS) { g = this._group('patrol', [], { site: null, c: p, squad: this.squads[groups.length] }); groups.push(g); } g.list.push(p); slots.push([p, g]); left--; }
    this._arm(men, slots, n); return this.on;
  }
  /** Weight of a place for the next man of a group: good, high, covering something, its field of fire crossing the others'. */
  _worth(p, g) {
    let w = p.q * p.q / Math.sqrt(p.crowd) * (p.cov & COV.ROAD ? 1.5 : 1) * (p.cov & COV.WAY ? 1.25 : 1) * (p.indoor ? 0.8 : 1); if (p.type === 'street') w = 0.5; if (!g.list.length) w *= p.h > 2.5 ? 2.4 : p.type === 'street' ? 0.1 : 1; else { let near = 1e9, cross = 0, same = 0; for (const q of g.list) { const d = Math.hypot(q.x - p.x, q.z - p.z); near = Math.min(near, d + Math.abs(q.y - p.y) * 2); if (q.type === p.type) same++; const c = Math.cos(q.yaw - p.yaw); if (d > 5 && c > -0.2 && c < 0.97 && (q.cov & p.cov || !p.cov)) cross++; } if (near < 4) return 0; w *= (near < 45 ? 1 : near < 70 ? 0.35 : 0.05) * (1 + cross * 0.7) * (same > 1 ? 0.3 : same ? 0.7 : 1); } return w;
  }
  _more(g, n, P) { const A = this.places, r = this.dir.rng, out = []; for (let k = 0; k < n; k++) { let p = null; for (let t = 0; t < 12 && !p; t++) { const q = A.choose(r, g.all, (x) => (x._no === g.tag ? 0 : this._worth(x, g) * (x.off ? 0.02 : 1))); if (!q) break; if (!this.allowed(q, P) || (g.list[0] && !this.linked(q, g.list[0])) || (!g.list[0] && !this._open(q))) { q._no = g.tag; continue; } p = q; } if (!p) break; p._no = g.tag; g.list.push(p); out.push(p); } return out; }
  /** The first of a group decides where it is: there must be a way out to the nearest street. */
  _open(p) { if (p.open === undefined) { const q = this.places.near(p, 60, (x) => x.type === 'street' && x.h < 1.5).sort((a, b) => Math.hypot(a.x - p.x, a.z - p.z) - Math.hypot(b.x - p.x, b.z - p.z))[0]; p.open = q ? q === p || this.linked(p, q) : false; } return p.open; }
  _group(kind, all, o = {}) { return { kind, all, list: [], tag: ++this.tag, ...o }; }
  tag = 0;
  _hold(q, n, P) { const s = q.s, g = this._group('hold', this.places.near(s, s.r + 12, (p) => p.site === s.id && (p.type !== 'street' || p.h < 1.5)), { site: s.id, c: s }); this._more(g, n, P); return g; }
  _ambush(n, P) { const A = this.places, r = this.dir.rng, L = this.beside ||= A.list.filter((p) => ['ditch', 'rock', 'tree', 'wreck', 'stack', 'corner', 'wall'].includes(p.type) && !p.indoor && p.cov & (COV.ROAD | COV.WAY)), at = A.choose(r, L, (p) => (p.off ? 0 : (p.type === 'corner' ? 0.4 : 1) * p.q)); if (!at || !this.allowed(at, P)) return null; const g = this._group('ambush', A.near(at, 38, (p) => p.type !== 'street' && p.h < 4), { site: null, c: at }); g.list.push(at); at._no = g.tag; if (!this._open(at)) return null; this._more(g, n - 1, P); return g; }
  _patrol(n, P) { const A = this.places, r = this.dir.rng, L = this.streets ||= A.list.filter((p) => p.type === 'street' && p.h < 1.5), at = A.choose(r, L, (p) => (p.off ? 0 : 1)); if (!at || !this.allowed(at, P)) return null; const round = A.way(r, at, { r: 120, n: r.int(4, 6) }).filter((p) => this.linked(p, at)); if (round.length < 3) return null; const g = this._group('patrol', [], { site: null, c: at, round: [at, ...round] }); for (let k = 0; k < n; k++) { const a = r() * 6.283, q = k ? this.dir.ctx.nav?.nearestFree?.(at.x + Math.cos(a) * 2.2, at.z + Math.sin(a) * 2.2, 3) || at : at; g.list.push(k ? { ...at, x: q.x, z: q.z, _no: 0 } : at); } return g; }
  /** Which man goes where: launchers and marksmen to the places that suit them, short guns indoors. */
  _arm(men, slots, n) {
    const r = this.dir.rng, D = this.dir, free = [...men], fit = (f, p) => { const a = f.arm0; return (a === 'dmr' ? (p.type === 'tower' || p.type === 'roof' ? 9 : p.h > 2.5 ? 5 : p.type === 'rock' ? 3 : 0) : a === 'smg' ? (p.indoor ? 6 : p.type === 'corner' ? 2 : 0) : a === 'rpg' ? (p.indoor ? -9 : p.type === 'street' ? 2 : p.h > 2.5 ? -2 : 4) : p.indoor ? 0 : 1.5) + r() * 1.5; }; const all = []; slots.length = Math.min(slots.length, n);
    for (const f of free) for (const s of slots) all.push([fit(f, s[0]), f, s]); all.sort((a, b) => b[0] - a[0]); const done = new Set(), on = []; for (const [, f, s] of all) { if (done.has(f) || done.has(s)) continue; done.add(f); done.add(s); const [p, g] = s; const post = p.post || { x: p.x, y: p.y, z: p.z, yaw: p.yaw, kind: p.type === 'street' ? 'patrol' : 'wall', low: p.low, indoor: p.indoor, cover: p.type !== 'street', site: g.site, h: null, lv: 0, reach: true, hot: 0 };
      const round = g.round || (g.way ||= this.places.way(r, g.c.r ? { x: g.c.x, z: g.c.z } : g.c, { r: g.site ? Math.max(30, g.c.r) : 45 })); f.o = f.o0 = { arm: f.arm0, squad: g.squad, pos: new V3(p.x, p.y, p.z), yaw: p.yaw, post, site: g.site, near: g.site || this._nearest(p), round, place: p }; f.squad = g.squad; on.push(f); }
    for (const g of this.info) { const s = g.squad, c = g.c; s.id = `${g.kind}:${g.site || this._nearest(c)}`; s.anchor.set(c.x, heightAt(c.x, c.z), c.z); s.leash = g.kind === 'patrol' ? 130 : (g.c.r || 35) + 45; s.all = s.members = on.filter((f) => f.squad === s); } on.sort((a, b) => a.id - b.id); this.on = on;
  }
  _nearest(p) { let b = null, d = 1e9; for (const s of SITES) { const q = Math.hypot(s.x - p.x, s.z - p.z) - s.r; if (q < d) { d = q; b = s.id; } } return b; }
}
