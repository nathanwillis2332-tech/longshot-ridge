// The host's own opinion of what the guest says he did. Plain JavaScript without the scene, so that node can check it (tools/tests/net/judge.test.mjs).
// It remembers the guest's last shots, throws and steps, and works out from the tables (core/ammo.js) and the flight of a bullet (combat/ballistics.js) what a hit is worth. All times are seconds on the host's clock.
import { AMMO, WEAPONS } from '../core/ammo.js';
import { step, STEP } from '../combat/ballistics.js';
import { T } from '../combat/tuning.js';
import { Tap } from './rules.js';
const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]), GAP = 5, SEEN = 48, flat = {};
/** Speed, time and fall of a round after so many metres of level flight, every 5 m. */
export function flight(id) {
  if (flat[id]) return flat[id]; const a = AMMO[id], b = { x: 0, y: 0, z: 0, vx: a.v, vy: 0, vz: 0, t: 0 }, F = { v: [a.v], t: [0], y: [0] }; let at = GAP; for (let i = 0; i < 5 / STEP; i++) { step(b, STEP, 0, 0, a.bc || 0.3); if (b.x >= at) { at += GAP; F.v.push(Math.hypot(b.vx, b.vy)); F.t.push(b.t); F.y.push(-b.y); } if (Math.hypot(b.vx, b.vy) < 60) break; } return (flat[id] = F);
}
const look = (L, d) => { const x = d / GAP, i = Math.floor(x); return i >= L.length - 1 ? L[L.length - 1] : L[i] + (L[i + 1] - L[i]) * (x - i); };
/** Longest way a round flies (metres). */
export const reach = (id) => (flight(id).v.length - 1) * GAP;
/** What each kind of launch may turn into, how fast it goes and how long it may take. */
const THROWN = { launch: { ammo: 'rocket', gun: 'rpg', v: 300, life: 7, per: 0.4, more: 2 }, lob: { ammo: '40mm', gun: 'gl', v: 84, life: 14, per: 2.4, more: 9 }, throwFrag: { ammo: 'frag', v: 26, life: 5, per: 1.2, more: 4 } };
/** The ammunition crate at this place, one that still stands rather than one that is gone. */
export const crateAt = (list, p) => { const L = list.filter((q) => Math.hypot(q.pos.x - p[0], q.pos.z - p[2]) < 1.5 && Math.abs(q.pos.y - p[1]) < 2); return L.find((q) => q.state !== 'gone') || L[0] || null; };
export class Judge {
  /** map: { x0, x1, z0, z1 }. run: share of the normal sprint he may reach (perks). */
  constructor({ map = { x0: -430, x1: 430, z0: -790, z1: 66 }, run = 1 } = {}) { this.map = map; this.run = run; this.no = {}; this.clear(); }
  clear() { this.p = null; this.path = []; this.pt = 0; this.free = 0; this.guns = new Map(); this.gun = null; this.shots = []; this.thrown = []; this.booms = []; this.taps = new Map(); this.trace = new Map(); this.struck = new Map(); }
  refuse(why) { this.no[why] = (this.no[why] || 0) + 1; return null; }
  get refused() { return Object.values(this.no).reduce((a, b) => a + b, 0); }
  tap(k, per, more, t, n = 1) { let q = this.taps.get(k); if (!q) this.taps.set(k, (q = new Tap(per, more, t))); return q.take(t, n); }
  // ------------------------------------------------------------------ where he is
  /** For the next moment he may turn up somewhere else (a new game, he is back on his feet): only within r metres of one of these places. */
  leap(places, r, sec, t) { this.jump = { places: places.map((q) => [q.x, q.y, q.z]), r, until: t + sec }; }
  /** A step he claims: comes back shortened to what legs can do. o: {x, y, z, vx, vy, vz} is changed in place. */
  step(o, t) {
    const M = this.map, top = T.sprint * 1.12 * this.run * 1.12, q = [Math.min(M.x1, Math.max(M.x0, o.x)), Math.min(400, Math.max(-100, o.y)), Math.min(M.z1, Math.max(M.z0, o.z))], v = Math.hypot(o.vx, o.vz); if (v > top) { o.vx *= top / v; o.vz *= top / v; }
    const J = this.jump; if (!this.p || (J && t < J.until && J.places.some((a) => len(a, q) < J.r))) { this.p = q; this.pt = t; this.free = 2; } else {
      const gap = Math.max(0, t - this.pt); this.pt = t; this.free = Math.min(top * Math.min(4, Math.max(0.9, gap + 0.4)), this.free + gap * top); const p = this.p, d = Math.hypot(q[0] - p[0], q[2] - p[2]), up = q[1] - p[1], most = 2 + 32 * Math.min(4, gap + 0.3);
      const k = d > this.free ? Math.max(0, this.free) / d : 1; if (k < 0.98) this.refuse('fast'); this.free -= d * k; q[0] = p[0] + (q[0] - p[0]) * k; q[2] = p[2] + (q[2] - p[2]) * k; q[1] = p[1] + Math.max(-most, Math.min(most, up)) * k; this.p = q;
    }
    this.path.push(this.p); if (this.path.length > 24) this.path.shift(); [o.x, o.y, o.z] = this.p; return o;
  }
  /** The gun he shows in his hands. */
  hold(id, t) { this.gun = id; this.guns.set(id, t); }
  has(id, t) { return id === this.gun || t - (this.guns.get(id) ?? -99) < 2.5; }
  /** Beside him, or where he was a moment ago (the last 24 places, a second and a half): places and shots do not come by the same way. */
  close(q, r, t = this.pt) { const gap = t - this.pt; if (gap > 0.25) r += Math.min(4, gap) * T.sprint * 1.12 * this.run; /* nothing was heard of his steps for a moment: he may have come so far */ return this.path.some((p) => Math.hypot(q[0] - p[0], q[2] - p[2]) < r && Math.abs(q[1] - p[1]) < r + 1.5); }
  // ------------------------------------------------------------------ what he fires
  /** One round leaves his gun. Gives back its speed, or null. */
  shot(pos, dir, speed, ammo, gun, t) {
    const W = WEAPONS[gun], a = AMMO[ammo]; if (!W || W.ammo !== ammo || W.cls === 'launcher' || W.cls === 'gl') return this.refuse('gun'); if (!this.has(gun, t)) return this.refuse('hands'); if (!this.close(pos, 4.5, t)) return this.refuse('muzzle');
    const n = W.pellets || 1, per = (W.rpm ? W.rpm / 60 : 1 / (W.cycle || 1)) * 1.2 * n; if (!this.tap('s' + gun, per, per * 2.5 + 2 * n, t)) return this.refuse('trigger');
    this.shots.push({ t, pos, dir, ammo, n: 0, on: new Map() }); if (this.shots.length > 260) this.shots.shift(); return Math.min(a.v * 1.06, Math.max(a.v * 0.9, speed || a.v));
  }
  /** A rocket, a 40 mm round or a hand grenade. */
  launch(n, pos, v, cooked, t) {
    const L = THROWN[n]; if (L.gun && !this.has(L.gun, t)) return this.refuse('hands'); if (!this.close(pos, 4.5, t)) return this.refuse('muzzle'); const s = Math.hypot(...v); if (L.gun ? Math.abs(s - 1) > 0.05 : s > L.v) return this.refuse('throw'); if (!this.tap(n, L.per, L.more, t)) return this.refuse('trigger');
    const h = Math.hypot(v[0], v[2]) || 1; this.thrown.push({ t, n, pos, x: v[0] / h, z: v[2] / h, flat: L.gun ? h : 0, cooked: Math.min(AMMO.frag.fuse, cooked) }); if (this.thrown.length > 40) this.thrown.shift(); return true;
  }
  /** Which of the things in the air is it? Of all that may be it (can) the one that fits best: flown that way and for about that long; a hand grenade, whose fuse is done. The first one that may be it would be wrong: a near round lands before a far one that left earlier, and then the far one would have none left. */
  which(pos, t, can) {
    let best = -1, least = 1e9; this.thrown.forEach((q, i) => {
      if (!can(q)) return; const age = t - q.t, x = pos[0] - q.pos[0], z = pos[2] - q.pos[2], far = x * q.x + z * q.z, off = q.n === 'throwFrag' ? Math.abs(age - AMMO.frag.fuse + q.cooked) : Math.abs(x * q.z - z * q.x) + 0.3 * Math.abs(far - q.flat * AMMO[THROWN[q.n].ammo].v * age * 0.9); if (off < least) { least = off; best = i; }
    }); return best;
  }
  /** Something of his goes up: only what he has launched, once, and no farther than it can have come. */
  boom(pos, ammo, t) {
    const L = this.thrown, i = this.which(pos, t, (q) => { const H = THROWN[q.n], age = t - q.t; return H.ammo === ammo && age < H.life && len(q.pos, pos) < (age + 0.6) * H.v + 8 && (ammo !== 'frag' || age > AMMO.frag.fuse - q.cooked - 1.2); });
    if (i < 0) { if (ammo === 'frag' && this.close(pos, 3) && this.tap('held', 0.3, 1, t)) { this.went(pos, ammo, t); return true; } return this.refuse('blast'); } L.splice(i, 1); this.went(pos, ammo, t); return true;   // held too long, it goes off in the hand
  }
  /** Any explosion the host has seen or allowed: fragments and drums may follow from it. */
  went(pos, ammo, t) { this.booms.push({ t, pos, R: AMMO[ammo]?.blastR || 12, n: 0 }); if (this.booms.length > 24) this.booms.shift(); }
  /** Has one of his rounds passed so near to this point? Gives back the round, how far it came and how fast it still is. */
  passed(point, ammo, t, wide = 0.8, late = 0) {
    let best = null; for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i], age = t - s.t; if (age > 17) break; if (ammo && s.ammo !== ammo) continue; const F = flight(s.ammo), at = (y) => (point[0] - s.pos[0]) * s.dir[0] + (point[1] + y - s.pos[1]) * s.dir[1] + (point[2] - s.pos[2]) * s.dir[2]; let d = at(0); if (d < -0.6 || d > reach(s.ammo) + 5) continue; d = Math.max(0, at(look(F.y, Math.max(0, d)))); const y = look(F.y, d);
      if (age > 2 + late + 3 * look(F.t, d)) continue; const off = Math.hypot(s.pos[0] + s.dir[0] * d - point[0], s.pos[1] + s.dir[1] * d - y - point[1], s.pos[2] + s.dir[2] * d - point[2]) - wide - 0.02 * d; if (off > 0) continue; if (!best || off + s.n < best.off + best.s.n) best = { s, d, off, v: look(F.v, d) };
    } return best;
  }
  // ------------------------------------------------------------------ whom he hits
  /** Where the host has shown this man: kept for a moment, because the guest sees him a little later. low: a head is not under this height. */
  seen(id, x, y, z, low, t) { let L = this.trace.get(id); if (!L) this.trace.set(id, (L = { a: new Float64Array(SEEN * 5).fill(-1e9), i: 0 })); L.a.set([x, y, z, low, t], L.i * 5); L.i = (L.i + 1) % SEEN; }
  /** Was he there a moment ago? r: how far beside him. view: which moment the guest was looking at, as he says (not older than 4 s, never later than now); then only the places around that moment count. Gives back {low} or null. */
  there(id, q, r, t, view = 0) { const L = this.trace.get(id); if (!L) return null; let low = 1e9, any = false; let known = view > t - 4 && view <= t + 0.3; if (known) { known = false; for (let i = 4; i < SEEN * 5; i += 5) if (Math.abs(L.a[i] - view) <= 0.35) { known = true; break; } } /* nothing of him from that moment (he has only just come, or he lay there and is up again): then the last 1.7 s */ for (let i = 0; i < SEEN; i++) { const o = i * 5, a = L.a; if (known ? Math.abs(a[o + 4] - view) > 0.35 : t - a[o + 4] > 1.7) continue; const dy = q[1] - a[o + 1]; if (Math.hypot(q[0] - a[o], q[2] - a[o + 2]) > r || dy < -0.8 || dy > 2.9 * Math.max(1, r / 1.5)) continue; any = true; low = Math.min(low, a[o + 1] + a[o + 3]); } return any ? { low } : null; }
  /** A round of his has struck man `id` at `point`. Gives back { speed, part, energy, dist } as the host works it out, or null. */
  hit(id, ammo, speed, part, point, t, r = 1.5, view = 0) {
    const at = this.there(id, point, r, t, view); if (!at) return this.refuse('target'); const P = this.passed(point, ammo, t); if (!P) return this.refuse('shot'); const s = P.s, k = s.on.get(id) || 0; if (s.n >= 5 || k >= 2) return this.refuse('twice'); s.n++; s.on.set(id, k + 1); this.struck.set(id, t);
    const v = Math.min(speed, P.v * 1.04); return { speed: v, energy: 0.5 * AMMO[ammo].mass * v * v, part: part === 'head' && point[1] < at.low ? 'torso' : part, dist: P.d };
  }
  /** A 40 mm round that has not armed yet: a hard knock, close by. */
  dud(id, point, t, view = 0) { const i = this.which(point, t, (q) => q.n === 'lob' && t - q.t < 2 && len(q.pos, point) < (AMMO['40mm'].arm || 14) + 2); if (i < 0 || !this.there(id, point, 1.5, t, view)) return this.refuse('shot'); this.thrown.splice(i, 1); return { speed: 80, energy: 700, part: 'torso', dist: 0 }; }
  /** A splinter of one of the last explosions. */
  splinter(point, t) { const b = this.booms.find((q) => t - q.t < 2.5 && q.n < 70 && len(q.pos, point) < q.R * 1.6 + 4); if (!b) return this.refuse('blast'); b.n++; return true; }
  /** An ammunition crate goes up, he says: the crate, or null. Each machine lets a burning crate go up in its own time (weapons/index.js, 2.1 to 2.8 s): when the host's was first, his word is true but there is nothing left to do. */
  crate(list, p, t) { const c = crateAt(list, p); if (!c || !this.cause(p, t)) return this.refuse('crate'); return c.state === 'gone' ? null : c; }
  /** Something that burns or bursts beside this place because of a shot or an explosion of the last seconds. */
  cause(q, t, sec = 9) { return this.booms.some((b) => t - b.t < sec && len(b.pos, q) < b.R + 4) || !!this.passed(q, null, t, 2.2, sec); }
}
