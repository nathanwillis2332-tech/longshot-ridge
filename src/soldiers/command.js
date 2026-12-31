/*
 What the fire teams are sent to do (dir.command). A few times a second it looks at every team that knows where a player is and gives orders by the level (doctrine.js):
   move up    pair by pair, one covers the other (teams.js)                          go round    one group fixes him, another goes round one side of him to a place of the pool that sees him from there
   rush       he reloads or cannot lift his head, and somebody near enough knows it   flush      he has been sitting behind the same thing for a while: a grenade
   help       a team in trouble calls the next one                                   fall back   half of a team is down: the rest runs to the next team and joins it
 Everything that costs time (paths, lines of sight for a way round) is a job: a generator that does one small piece per frame, and only in frames in which nobody else does his heavy thinking.
 With friends: every squad thinks about the player its men are fighting (soldiers/duo.js swaps squad.known); _who finds out which of them that is (his seat, 0 = this player).
*/
import * as THREE from 'three';
import { clamp } from '../core/noise.js';
import { doctrine } from './doctrine.js';
import { Team, split, firing } from './teams.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const FIGHTS = (f) => f.alive && !f.seat && f.state !== 'unaware' && f.state !== 'suspicious' && f.state !== 'down', AT = { hide: 1, peek: 1, open: 1 };
/** Distance of (px, pz) from the line a-b on the ground. */
const long = (p, way) => { let l = 0, x = p.x, z = p.z; for (const q of way) { l += Math.hypot(q.x - x, q.z - z); x = q.x; z = q.z; } return l; }; const segDist = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(a.x + dx * t - px, a.z + dz * t - pz); };

export class Command {
  constructor(dir) {
    this.dir = dir; this.level(); this.teams = []; this.ops = []; this.jobs = []; this.eyes = Array.from({ length: 4 }, () => this._fresh()); const E = dir.ctx.events;
    E.on('weapon:fired', (e) => { if (e.shooter === 'player') this.eyes[0].shotT = dir.time; else if (e.shooter === 'friend') this.eyes[e.who || 1].shotT = dir.time; }); E.on('settings:difficulty', () => { if (this.how !== doctrine(dir.ctx)) this.form(); });
  }
  /** What the men can tell about a player: when he fired, whether he reloads, how close the rounds pass him, how long he has stayed where he is. */
  _fresh() { return { shotT: -99, load: false, asked: false, pin: 0, x: 1e9, z: 0, since: 0, fireT: -99, foundT: 0, overT: -99 }; }
  reset() { this.jobs.length = 0; this.ops.length = 0; this.t = 0; this.idle = 0; this.flankT = this.how.flanks > 1 ? 3 : 7; this.rushT = this.callT = -99; this.eyes = Array.from({ length: 4 }, () => this._fresh()); this.stats = { bounds: 0, flanks: 0, rushes: 0, flush: 0, calls: 0, back: 0, joined: 0 }; this.form(); }
  level() { return (this.how = doctrine(this.dir.ctx)); }
  /** Teams out of the men who are there. */
  form() { const D = this.dir; this.level(); this.teams.length = 0; for (const s of D.squads) { const L = s.members.filter((f) => f.alive); for (const m of split(L, this.how.team)) this.teams.push(new Team(s, m, this.how, D.rng)); } for (const f of D.list) { f.role = null; f.rush = null; } for (const o of this.ops) o.squad.op = null; this.ops.length = 0; }
  _who(k) { const D = this.dir.ctx.duo, P = this.dir.ctx.player; let b = 0, bd = P.dead ? 1e9 : flat(P.pos, k.pos); if (D) for (const M of D.standing) { const d = flat(M.pos, k.pos); if (d < bd) { bd = d; b = M.n; } } return b; }
  /** How much wider than usual a round goes now that is meant for the player of this knowledge. */
  ranging(k) { const e = this.eyes[this._who(k)], t = this.dir.time, [a, s] = this.how.range; if (t - e.fireT > 25) e.foundT = t; e.fireT = t; return 1 + a * Math.exp((e.foundT - t) / s); }
  /** Nobody has fired at him for too long: then they fire over his cover, so that he keeps his head down. */
  hush(k) { const e = this.eyes[this._who(k)], t = this.dir.time, n = this.how.hush; if (n == null) return false; if (t - e.fireT > n) e.overT = t + 4; return t < e.overT; }
  /** A round of theirs went by a player at this distance (gunfire.js). */
  passed(P, dist) { const e = this.eyes[P.mate ? P.n : 0]; if (dist < 3.4) e.pin = Math.min(1, e.pin + 0.17 * (1 - dist / 5)); }
  /** Shall this man keep firing so that others can move? */
  covers(f) { const T = f.team; if (f.rush || f.role === 'flank') return false; if (T && (T.covers(f) || this.dir.time - (T.rushT ?? -99) < 5)) return true; for (const o of this.ops) if (o.st === 'go' && o.base.includes(f)) return true; return false; }
  // ------------------------------------------------------------------ losses
  fell(f) {
    const T = f.team, D = this.dir, now = D.time; if (!T || this.how.team < 2) return; const led = T.fell(f, now), n = T.alive(); if (!n) return; if (led) for (const m of T.men) if (m.alive) { m.hideT = Math.max(m.hideT || 0, 0.8 + D.rng()); if (m === T.lead) D.later(0.5 + 0.4 * D.rng(), () => m.alive && m.call('lost')); }
    if (this.how.back && T.size > 1 && !T.done && T.lost / T.size >= this.how.back && D.remaining > 4 && T.men.some(FIGHTS) && this._next(T)) { T.done = true; T.back = true; T.push = false; T.backT = now; T.pause = Math.max(T.confused, now); T.want[0] = T.want[1] = now; for (const m of T.men) m.backed = false; this.stats.back++; T.lead?.call('back'); }
  }
  /** The nearest other squad with somebody on his feet. */
  _next(T, r = 140) { let b = null, bd = r; const c = T.lead?.pos; if (!c) return null; for (const s of this.dir.squads) { if (s === T.squad) continue; for (const m of s.members) if (m.alive && !m.seat && !m.crawl) { const d = flat(m.pos, c); if (d < bd) { bd = d; b = s; } } } return b; }
  /** What is left of a team joins the next one. */
  _join(T) {
    T.back = false; const s = this._next(T); if (!s) return; const old = T.squad, k = old.known, men = T.men.filter((f) => f.alive); if (!men.length) return; if (old.op && men.some((f) => old.op.men.includes(f))) return; for (const f of men) { const i = old.members.indexOf(f); if (i >= 0) old.members.splice(i, 1); f.squad = s; s.members.push(f); } if (k && (!s.known || s.known.err > k.err + 3)) s.report(k.pos, k.err + 2, false);
    const O = this.teams.find((q) => q !== T && q.squad === s && q.alive() > 0 && q.alive() + men.length <= 4); this.teams.splice(this.teams.indexOf(T), 1); if (O) this.teams.splice(this.teams.indexOf(O), 1); const N = new Team(s, [...(O ? O.men.filter((f) => f.alive) : []), ...men], this.how, this.dir.rng); N.done = N.size < 3; this.teams.push(N); this.stats.joined++;
  }
  // ------------------------------------------------------------------ every frame
  update(dt) {
    const D = this.dir, now = D.time, ctx = D.ctx; if (D.playerDown) return; for (let w = 0; w < 4; w++) { const e = this.eyes[w], P = w ? ctx.duo?.mateAt(w) : ctx.player; e.pin = Math.max(0, e.pin - dt / 3.2); const load = !!P && !P.dead && (w ? !!P.here && !!P.animator?.playing?.('reload') : !!ctx.combat?.view?.reloading); if (load && !e.load) { e.asked = false; e.loadT = now; } e.load = load; }
    if (this.how.team > 1) for (const T of this.teams) { const e = T.step(now); if (e === 'cover') this._cover(T); else if (e === 'go') this._go(T, now); else if (e === 'done' && T.squad.come > now) T.pause = now + (T.pause - now) * 0.4; /* somebody called for them */ }
    if (this.ops.length) this._ops(now); this._work(); if ((this.t -= dt) > 0) return; this.t = 0.25; this._think(now);
  }
  /** One piece of one job. */
  _work() { const D = this.dir, J = this.jobs; if (!J.length) return; if (D.slots <= 0 && ++this.idle < 14) return; this.idle = 0; D.slots--; if (J[0].next().done) J.shift(); }
  _cover(T) { const r = this.dir.rng; for (const f of T.pairs[1 - T.mover]) if (f.alive && f.mode === 'hide' && !f.reloading) f.hideT = Math.min(f.hideT, (0.1 + 0.4 * r()) * this.how.react); }
  /** One of a pair sets off: he says so. */
  going(f) { const s = f.squad, now = this.dir.time; if (f.role === 'flank' || f.rush || f.team.st !== 'move' || now - (s.goT ?? -99) < 6) return; s.goT = now; f.call('go'); }
  _go(T, now) { this.stats.bounds++; T.movers().forEach((f, i) => { if (T.back) f.backed = false; if (!i) f._plan(); else { f.mode = f.mode === 'peek' ? 'hide' : f.mode; f.hideT = 9; this.dir.later((0.35 + 0.5 * this.dir.rng()) * this.how.react, () => f.alive && AT[f.mode] && !f.seat && f._plan()); } }); void now; }
  // ------------------------------------------------------------------ four times a second
  _think(now) {
    const D = this.dir, how = this.how, r = D.rng; for (const f of D.list) if (f.rush && now - f.rush.t > 13) f.rush = null;
    for (const T of this.teams) if (T.back && (now - T.backT > 13 || T.men.every((f) => !f.alive || (f.backed && AT[f.mode])))) { this._join(T); break; } else if (T.back && T.alive() === 1) { const f = T.men.find((m) => m.alive); if (!f.backed && AT[f.mode]) f._plan(); }
    for (const e of this.eyes) e.L = null; let any = false; for (const T of this.teams) { const k = T.squad.known; T.d = null; if (!k || k.err > 14 || now - k.t > 10) { T.push = false; continue; } let n = 0, x = 0, z = 0; for (const f of T.men) if (FIGHTS(f)) { n++; x += f.pos.x; z += f.pos.z; } if (!n) { T.push = false; continue; } T.c = { x: x / n, z: z / n }; T.n = n; T.d = flat(T.c, k.pos); if (T.d > 190) continue; T.k = k; (this.eyes[this._who(k)].L ||= []).push(T); any = true; }
    if (!any) return; for (const e of this.eyes) {
      const L = e.L; if (!L) continue; L.sort((a, b) => a.d - b.d); const k = L[0].k; if (Math.hypot(k.pos.x - e.x, k.pos.z - e.z) > 3.5) { e.x = k.pos.x; e.z = k.pos.z; e.since = now; } if (D.siege.h || D.endgame) { for (const T of L) T.push = false; continue; }
      this._rush(e, L, now); this._flush(e, L, now); this._round(e, L, now); this._up(L, now); if (how.call) this._help(L, now, r);
    }
  }
  /** Who moves up: on Normal one team at a time and only while nobody goes round him, on Hard all of them, overlapping. */
  _up(L, now) { const how = this.how, all = how.flanks > 1; { let x = 0, z = 0; for (const T of L) { x += T.c.x - T.k.pos.x; z += T.c.z - T.k.pos.z; } const mid = Math.atan2(x, z); for (const T of L) T.mid = mid; } let one = L.some((T) => T.push); for (const T of L) { if (T.d < how.keep + 5 || T.back || (!all && this.ops.length)) { T.push = false; continue; } if (T.push || how.team < 2 || !T.men.some((f) => f.alive && f.combatT > 4)) continue; if (all || T.squad.come > now || (!one && T.men.some((f) => f.alive && f.combatT > 12))) { T.push = one = true; T.pushT = now; } } if (!all) for (const T of L) if (T.push && now - T.pushT > 16) { T.push = false; T.pushT = now; } }
  // --- he reloads, or he cannot lift his head
  _rush(e, L, now) {
    const how = this.how.rush, D = this.dir; if (!how || e.asked && e.load) return; if (now - this.rushT < how.gap || this.jobs.length > 2) return; const T = L[0], k = T.k, calm = e.pin > 0.72 && now - e.shotT > 2.6; if (!e.load && !calm) return; if (k.err > 6) return;
    const able = (f) => f.alive && AT[f.mode] && !f.seat && !f.rush && !f.holds() && !f.wounds && !f.crawl && !f.unarmed && f.role !== 'flank' && f.arm !== 'dmr' && f.arm !== 'rpg' && f.arm !== 'gl' && f.traits.courage > 0.3 && Math.abs(f.pos.y - k.pos.y) < 2.6; const C = []; for (const Q of L) for (const f of Q.men) { if (!able(f)) continue; const d = flat(f.pos, k.pos); if (d < (e.load ? how.r : how.r * 0.8) && d > 7 && (f.sees || d < 26 || calm)) C.push([d, f, Q]); } if (!C.length) return;   // near enough to hear the magazine, or he can see him do it
    if (e.load) e.asked = true; C.sort((a, b) => a[0] - b[0]); const Q = C[0][2], men = C.filter((c) => c[2] === Q || this.how.flanks > 1).slice(0, how.men).map((c) => c[1]); if (this.how.team > 1 && Q.n - men.filter((f) => f.team === Q).length < 1) men.pop(); if (!men.length) return; this.rushT = now - how.gap + 3; if (D.rng() > how.p) return; this.rushT = now; this.jobs.push(this._runAt(Q, men, k));
  }
  *_runAt(T, men, k) {
    const D = this.dir, A = D.ctx.places, N = D.ctx.nav, at = k.pos.clone(), aim = k.aim.clone(), go = [], taken = []; const L = (A?.near(at, 12, (p) => p.type !== 'street' && !p.post?.h && !p.indoor && Math.abs(p.y - at.y) < 1.8 && Math.hypot(p.x - at.x, p.z - at.z) > 3.4) || []).slice(); yield;
    for (const [i, f] of men.entries()) {
      const a0 = Math.atan2(f.pos.x - at.x, f.pos.z - at.z), want = a0 + (i % 2 ? -1 : 1) * (0.55 + 0.35 * i); let to = null, spot = null; L.sort((p, q) => Math.abs(wrap(Math.atan2(p.x - at.x, p.z - at.z) - want)) - Math.abs(wrap(Math.atan2(q.x - at.x, q.z - at.z) - want))); let n = 0; for (const p of L) { if (n > 1 || Math.abs(wrap(Math.atan2(p.x - at.x, p.z - at.z) - want)) > 1) break; if (taken.includes(p)) continue; n++; const s = A.spot(p, aim); yield; if (s) { to = s.pos; spot = s; taken.push(p); break; } }
      if (!to) { const q = N?.nearestFree?.(at.x + Math.sin(want) * 5.6, at.z + Math.cos(want) * 5.6, 3); if (!q) continue; to = { x: q.x, y: D.tac.floor(q.x, q.z, at.y + 1), z: q.z }; } const way = D.path(f.pos, to, true); yield; if (!way) continue; let l = 0, x = f.pos.x, z = f.pos.z; for (const q of way) { l += Math.hypot(q.x - x, q.z - z); x = q.x; z = q.z; } if (l < flat(f.pos, at) * 1.9 + 8) go.push([f, way, spot]);
    }
    const ok = go.filter(([f]) => f.alive && AT[f.mode] && !f.reloading); if (!ok.length) return; const [a, b] = this.how.rush.react; this.stats.rushes++; T.rushT = D.time; ok[0][0].call('rush'); ok.forEach(([f, way, spot], i) => { f.rush = { t: D.time, way, spot, on: false }; D.later(a + (b - a) * D.rng() + i * 0.25, () => { if (f.alive && f.rush && AT[f.mode]) f._plan(); else f.rush = null; }); });
  }
  // --- he sits there
  _flush(e, L, now) {
    const how = this.how.flush, D = this.dir, k = L[0].k; if (now - e.since < how.after || now - D.grenadeT < how.gap || k.err > 7 || now - k.t > 6) return; let b = null, bs = 1e9, far = null, fs = 1e9; for (const T of L) for (const f of T.men) { if (!f.alive || !f.frags || !AT[f.mode] || f.seat || f.reloading || f.rush || f.unarmed || f.crawl || f.busy > 0 || f.role === 'flank') continue; const d = flat(f.pos, k.pos), s = d + (f.sees ? 8 : 0); if (d < 10) continue; if (d < how.reach) { if (s < bs) { bs = s; b = f; } } else if (d < how.reach + 40 && d < fs) { fs = d; far = f; } }
    if (!b) { if (how.fetch && far?.team) { far.team.push = true; far.team.pushT = now; far.team.want[far.pair] = now; } return; } if (!b._arc(k.pos)) { D.grenadeT = now - how.gap + 2.5; return; }
    D.grenadeT = now; e.since = now - how.after * 0.4; this.stats.flush++; b.call('nade'); D.later(0.45 * this.how.react + 0.1, () => { if (b.alive && AT[b.mode] && b.squad.known) b._flush(b.squad.known.pos); });
  }
  // --- round him
  /** Groups that count against the level: on Normal until the next one may start, on Hard only while they are on their way. */
  _out() { let n = 0; for (const o of this.ops) if (o.st !== 'there' || this.how.flanks < 2) n++; return n; }
  _round(e, L, now) {
    const how = this.how, D = this.dir; if (this._out() + this.jobs.length >= how.flanks || now < this.flankT) return; this.flankT = now + 1.5; const T0 = L[0], k = T0.k, busy = new Set(this.ops.flatMap((o) => o.men)); let sum = 0; for (const T of L) sum += T.n; if (sum - busy.size < 3) return;
    const fit = (f) => f.alive && AT[f.mode] && !f.seat && !f.holds() && !f.wounds && !f.rush && !f.crawl && !f.unarmed && !busy.has(f) && f.arm !== 'dmr' && f.arm !== 'rpg' && f.supp < 0.8 && f.traits.courage > 0.3 && f.pos.y - D.tac.height(f.pos.x, f.pos.z) < 1.5;
    // the team that sees least of him, if another one can fix him; else one pair of a team that is large enough
    let mx = 0, mz = 0; for (const T of L) { mx += (T.c.x - k.pos.x) / L.length; mz += (T.c.z - k.pos.z) / L.length; } const mid = Math.atan2(mx, mz), aside = (f) => 14 * Math.min(1.3, Math.abs(wrap(Math.atan2(f.pos.x - k.pos.x, f.pos.z - k.pos.z) - mid))); /* those who stand at the edge have the shortest way */
    let men = null, bs = 1e9; for (const T of L) { if (T.back || now < T.confused || T.st === 'move' || T.d < 18 || T.d > 150 || T.squad.op) continue; const rest = sum - busy.size - T.n, F = T.men.filter(fit); if (rest >= 2 && F.length >= 2) { const s = F.filter((f) => f.sees).length * 5 + T.d * 0.25 - aside(F[0]) + D.rng() * 8; if (s < bs) { bs = s; men = F.slice(0, how.by); men.T = T; } } else if (T.n > 2) for (const p of T.pairs) { const G = p.filter(fit); if (!G.length || T.n - G.length < 1) continue; const s = 10 + G.filter((f) => f.sees).length * 5 + (2 - G.length) * 6 + T.d * 0.25 - aside(G[0]) + D.rng() * 8; if (s < bs) { bs = s; men = G; men.T = T; } } }
    if (!men) return; const T = men.T, base = []; for (const Q of L) for (const f of Q.men) if (f.alive && !men.includes(f) && !busy.has(f) && flat(f.pos, k.pos) < 170) base.push(f); if (base.length) this.jobs.push(this._way(T, men, base, k));
  }
  /** Work out a way round: places beside him that see him, a way there that keeps off his field of view and out of the line of fire of the others. */
  *_way(T, men, base, k) {
    const D = this.dir, A = D.ctx.places, N = D.ctx.nav, f = men[0], at = k.pos.clone(), aim = k.aim.clone(), eye = at.clone().setY(at.y + 1.55), c = { x: 0, z: 0 }; if (!A || !N) return; for (const m of base) { c.x += m.pos.x / base.length; c.z += m.pos.z / base.length; } const d = Math.max(1, flat(c, at)), R = clamp(d * 0.7, 16, 42), used = new Set(this.ops.filter((o) => o.st !== 'there').map((o) => o.side)), held = new Set(this.ops.map((o) => o.side)), a0 = Math.atan2(c.x - at.x, c.z - at.z), here = Math.sign(wrap(Math.atan2(f.pos.x - at.x, f.pos.z - at.z) - a0)) || 1;
    const L = A.flank(c, at, { r: R + 12, min: 10, clear: false }).filter((q) => !used.has(q.side) && Math.abs(q.p.y - at.y) < 5 && !(q.p.post?.h && q.p.h > 1.5)); const own = flat(f.pos, at), most = Math.min(130, own * 1.4 + 42); for (const q of L) q.s += (q.p.off ? 14 : 0) + (q.side === here ? 0 : 5) + (held.has(q.side) ? 16 : 0) + flat(q.p, f.pos) * 0.35 + D.rng() * 10; L.sort((p, q) => p.s - q.s); yield;
    let best = null, seen = 0, tried = 0; const n = { '-1': 0, 1: 0 }; for (const q of L) {
      if (tried > 3 || seen > 16) break; if (n[q.side] > 1) continue; seen++; const ok = A.sees(q.p, aim); yield; if (!ok || A.taken(q.p, D.list, f)) continue; n[q.side]++; tried++;
      for (const wide of [0.85, 0, 1.25]) { // by a point well out to the side; straight there, which in a town leads round the corner by itself; further out
        if (wide > 1 && best && best.open < 3) break; let via = null, p1 = null, p2 = null; if (wide) { const m = a0 + q.side * q.turn * 0.45, far = Math.max(R * 1.25, d * wide), h = N.nearestFree?.(at.x + Math.sin(m) * far, at.z + Math.cos(m) * far, 6); if (!h) continue; via = { x: h.x, y: D.tac.height(h.x, h.z), z: h.z }; p1 = D.path(f.pos, via, true); yield; if (!p1 || long(f.pos, p1) > most) continue; p2 = D.path(via, q.p, true); yield; if (!p2) continue; } else { via = f.pos.clone(); p1 = []; p2 = D.path(f.pos, q.p, true); yield; if (!p2) continue; }
        let cross = 0, open = 0, len = 0, near = 0, x = f.pos.x, z = f.pos.z, rays = 0; const way = [...p1, ...p2]; for (const w of way) { const l = Math.hypot(w.x - x, w.z - z), s = Math.max(1, Math.ceil(l / 5)); for (let i = 1; i <= s; i++) { const u = x + (w.x - x) * i / s, v = z + (w.z - z) * i / s; len += l / s; if (Math.hypot(u - at.x, v - at.z) < 9) near++; if (len > 8) for (const b of base) if (segDist(u, v, b.pos, at) < 2.2 && Math.hypot(u - b.pos.x, v - b.pos.z) > 3) { cross++; break; } if (rays < 14 && len > rays * 9) { _b.set(u, D.tac.height(u, v) + 1.2, v); if (D.tac.sees(eye, _b)) open++; if (++rays % 5 === 0) yield; } } x = w.x; z = w.z; }
        if (cross > 5 || near || len > most) continue; const s = len * 0.3 + open * 7 + cross * 6 + q.s * 0.4; if (!best || s < best.s) best = { s, q, via, p2, way, open, cross, len }; }
    }
    // nothing in the pool: any corner beside him with a shot at him
    if (!best) for (const [side, turn] of [[here, 1.3], [-here, 1.3], [here, 1.85], [-here, 1.85]]) {
      if (used.has(side)) continue; const w = a0 + side * turn, g = N.nearestFree?.(at.x + Math.sin(w) * R * 0.8, at.z + Math.cos(w) * R * 0.8, 6); if (!g) continue; const G = new V3(g.x, D.tac.height(g.x, g.z), g.z); let s = D.tac.cover(f, aim, 13, { around: G, min: 9, max: 60 }); yield; if (!s && D.tac.sees(_b.copy(G).setY(G.y + 1.1), aim)) s = { pos: G, peek: G.clone(), stance: 'kneel', over: true, height: 'low' }; /* bare ground, on one knee */ if (!s || Math.abs(wrap(Math.atan2(s.pos.x - at.x, s.pos.z - at.z) - a0)) < 0.85) continue; const m = a0 + side * turn * 0.45, far = Math.max(R * 1.25, d * 0.85), h = N.nearestFree?.(at.x + Math.sin(m) * far, at.z + Math.cos(m) * far, 6); if (!h) continue; const via = { x: h.x, y: D.tac.height(h.x, h.z), z: h.z }, p1 = D.path(f.pos, via, true); yield; const p2 = p1 && D.path(via, s.pos, true); yield; if (!p2) continue;
      let len = 0, x = f.pos.x, z = f.pos.z, cross = 0; const way = [...p1, ...p2]; for (const q of way) { len += Math.hypot(q.x - x, q.z - z); x = q.x; z = q.z; if (len > 8) for (const b of base) if (segDist(x, z, b.pos, at) < 2.2 && Math.hypot(x - b.pos.x, z - b.pos.z) > 3) { cross++; break; } } if (len > most || cross > 3) continue; best = { q: { p: { x: s.pos.x, y: s.pos.y, z: s.pos.z }, side }, S: s, via, p2, way, open: 0, cross, len }; break;
    }
    if (!best) { this.flankT = D.time + (this.how.flanks > 1 ? 2 : 5); return; }
    // a place for each: the best one for the first man, others beside it for the rest
    const spots = new Map(), ways = new Map(), goal = new V3(best.q.p.x, best.q.p.y, best.q.p.z), S = best.S || A.spot(best.q.p, aim); if (!S) return; spots.set(f, S); ways.set(f, best.way); yield;
    const B = A.near(goal, 13, (p) => p.type !== 'street' && p !== best.q.p && Math.abs(p.y - goal.y) < 3 && !(p.post?.h && p.h > 1.5)).slice().sort((p, q) => flat(p, goal) - flat(q, goal)); let tries = 0; for (const m of men.slice(1)) { let s = null; while (!s && B.length && tries++ < 7) { const p = B.shift(); if ([...spots.values()].some((o) => flat(o.pos, p) < 2.2)) continue; s = A.spot(p, aim); yield; } const p1 = D.path(m.pos, best.via, true); yield; if (!p1 || long(m.pos, p1) + long(best.via, best.p2) > flat(m.pos, at) * 1.35 + 50) continue; const way = [...p1, ...best.p2]; if (s) { const l = D.path(goal, s.pos, true); yield; if (l) way.push(...l); else s = null; } spots.set(m, s || { pos: goal.clone().add(_a.set(D.rng.range(-2, 2), 0, D.rng.range(-2, 2))), peek: goal.clone(), stance: 'kneel', over: true, height: 'low' }); ways.set(m, way); }
    const go = men.filter((m) => ways.has(m) && m.alive && AT[m.mode] && !m.rush); if (!go.length || T.squad.op) return; const o = { st: 'called', side: best.q.side, a0, men: go, base, t: D.time, t0: D.time, at, way: best.way, ways, spots, goal, squad: T.squad, T, info: { len: best.len, open: best.open, cross: best.cross } }; T.squad.op = o; this.ops.push(o); this.stats.flanks++; T.squad.ops++;
    for (const m of go) m.role = 'flank'; const by = base.find((m) => m.alive && m.team === T) || base.find((m) => m.alive); by?.call('round'); D.later(0.7, () => go[0].alive && go[0].call('answer'));
  }
  _ops(now) {
    for (let i = this.ops.length - 1; i >= 0; i--) {
      const o = this.ops[i], L = o.men.filter((m) => m.alive); let end = !L.length || o.squad.op !== o;
      // they leave one after the other, and not before the others have opened fire
      if (!end && o.st !== 'there') { for (const [n, m] of o.men.entries()) if (m.alive && m.role === 'flank' && !m.gone && AT[m.mode] && now - o.t0 > (0.4 + n * 0.9) * this.how.react && (n > 0 || o.base.some((b) => firing(b, now)) || now - o.t0 > 3.5)) m._plan(); if (L.every((m) => m.role !== 'flank')) { o.st = o.st === 'go' ? 'there' : 'over'; o.t2 = now; } else if (now - o.t > (o.st === 'go' ? 50 : 12)) o.st = 'over'; else { const q = o.squad.known; if (q && q.err < 12 && flat(q.pos, o.at) > 26) o.st = 'over'; } }
      if (o.st === 'there' && now - o.t2 > 11) end = true; if (o.st === 'over') end = true; if (!end) continue; this.ops.splice(i, 1); if (o.squad.op === o) o.squad.op = null; for (const m of o.men) { if (m.role === 'flank' && m.alive && m.mode === 'run') m._plan(); m.role = null; m.gone = null; } const [a, b] = this.how.gap; this.flankT = Math.max(this.flankT, now + a + (b - a) * this.dir.rng());
    }
  }
  // --- the next team
  _help(L, now, r) {
    const how = this.how.call, D = this.dir; for (const s of D.squads) if (s.come > now && L[0].k && now - (s.known?.t ?? -99) > 4) s.report(L[0].k.pos, L[0].k.err + 4, false); if (now - this.callT < how.gap) return; const T = L.find((q) => q.lead && FIGHTS(q.lead) && now >= q.confused && (q.lost > 0 || q.lead.combatT > 9)); if (!T) return; const by = T.lead, k = T.k; let b = null, bd = how.r; for (const s of D.squads) { if (s === T.squad || (s.come ?? 0) > now || L.some((q) => q.squad === s && ((q.push && this.how.flanks < 2) || q.back || q.d < T.d + 12 || q.d < this.how.keep + 20))) continue; /* one that does not know, or hangs back */ const m = s.members.find((f) => f.alive && !f.holds() && (!f.seat || (f.truck?.speed || 0) < 0.5)); if (!m) continue; const d = flat(m.pos, by.pos); if (d < bd) { bd = d; b = s; } }
    if (!b) { this.callT = now - how.gap + 4; return; } this.callT = now; this.stats.calls++; by.call('help'); const pos = k.pos.clone(); b.come = now + 60; D.later(how.wait[0] + (how.wait[1] - how.wait[0]) * r(), () => { if (!b.alive()) return; b.report(pos, 7, false); for (const m of b.members) if (m.alive) D.later(D.rng() * 1.5, () => m.alive && (m.state === 'unaware' || m.state === 'suspicious') && m.alarm(0.5)); });
  }
}
