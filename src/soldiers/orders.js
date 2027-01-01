/*
 What a man does when his team is told something (command.js), mixed into Fighter. The leaves _do... belong to the tree in brain.js: each takes a place or fails.
*/
import * as THREE from 'three';
import { DOCTRINE } from './doctrine.js';
import { cry } from './calls.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z), turn = (a) => Math.atan2(Math.sin(a), Math.cos(a));
export const Orders = {
  /** The level he fights on. */
  _how() { return this.dir.command?.how || DOCTRINE.normal; },
  /** Must he keep firing now, so that others can move? */
  _covers() { return this.squad.covering(this) || !!this.dir.command?.covers(this); },
  /** He wants another place. In a team he waits until it is his pair's turn. */
  _leave() { const T = this.team; if (this.role === 'there' && this.heat <= 1.5) return false; if (T && !T.may(this, this.dir.time)) return false; this._plan(); return true; },
  /** Trained men use the cover they stand behind already instead of running about under fire. */
  _here() { const p = this.o.place; if (this.cycles || !p || this._how().team < 2 || p.type === 'street' || flat(p, this.pos) > 1.5 || Math.abs(p.y - this.pos.y) > 1) return false; const s = this.ctx.places?.spot(p, this.P.threat); return s ? this._take(s) : false; },
  _inTeam() { const T = this.team; return !!T && T.how.team > 1 && T.alive() > 1 && !T.back && this.role !== 'flank' && !this.dir.endgame; },
  /** May he run on now? In a team only when it is the turn of his pair, once. */
  _myTurn() { return !this._inTeam() || this.team.may(this, this.dir.time); },
  /** He has a place that will do, and it is not his turn. */
  _waits() { const s = this.spot; return !!s && !s.wait && !!this.cycles && (this.role === 'there' || (this._inTeam() && !this.team.turn(this))) && s.pos.distanceTo(this.pos) < 1.2 && this.heat <= 1.5; },
  /** Out of his sight a few steps from here until it is his turn. */
  _doWait() {
    const P = this.pos, s = this._hidden(14, () => true, (p) => flat(p, P)); if (s) return this._walkTo(s); _a.set(P.x, P.y + 0.72, P.z); if (this.dir.tac.sees(_a, this.P.threat)) return false;
    this.team.want[this.pair] = this.dir.time; return this._take({ pos: P.clone(), peek: P.clone(), stance: 'kneel', over: true, height: 'low', wait: true });
  },
  /** Shout something the others, and an attentive player, understand. kind: calls.js */
  call(kind) { if (!this.alive || this.puppet) return; this.talkT = this.dir.time; this.animator.play('shout', { cup: !this.S.aim && !this.seat, call: kind }); cry(this.ctx, this, kind); this.ctx.events.emit('enemy:call', { enemy: this, kind }); },
  /** The next cover on the way to him, up to 30 m on, one he can fire from or one that only hides him; else a short run along the way there; else he stays. */
  _doBound() {
    const { threat, d } = this.P, { keep, fan } = this._how(), mid = this.team.mid, a0 = Math.atan2(this.pos.x - threat.x, this.pos.z - threat.z), out = (p) => { if (!fan || mid == null) return 0; const a = Math.atan2(p.x - threat.x, p.z - threat.z), w = Math.abs(turn(a - mid)), v = Math.abs(turn(a0 - mid)); return -fan * Math.max(-1, Math.min(1, (w - v) / 0.35)); }, on = (p) => !(p.post && p.h > 3) && flat(p, threat) < d - 5, s = this.ctx.places?.next(this, threat, { r: 30, min: keep * 0.8, toward: 0.9, spread: 9, f: on, like: out }); if (s && this._walkTo(s)) return true; if (!this._myTurn()) return this._stay() || this._doWait();
    const w = this._hidden(26, (p) => on(p) && flat(p, threat) > keep * 0.8, (p) => flat(p, this.pos) * 0.6 + flat(p, threat) + out(p)); if (w && this._walkTo(w)) return true; if (!this.sees && this._advance(threat, 17)) return true; return this._stay();
  },
  /** A place within r metres that hides him from the threat, whether or not one can fire from it: the best by `score` of those that pass f. Four lines of sight at most. */
  _hidden(r, f, score) { const A = this.ctx.places, th = this.P.threat, P = this.pos; if (!A) return null; const L = A.near(P, r, (q) => q.type !== 'street' && Math.abs(q.y - P.y) < 4 && f(q)).slice(); for (const p of L) p._w = score(p); L.sort((p, q) => p._w - q._w); let n = 0; for (const p of L) { if (n++ > 3) break; if (A.taken(p, this.dir.list, this) || !A.hides(p, th)) continue; const q = new V3(p.x, p.y, p.z); return { pos: q, peek: q.clone(), stance: 'kneel', over: true, height: 'low', wait: true, place: p }; } return null; },
  /** The old place will do. */
  _stay() { const s = this.spot; if (!s || s.pos.distanceTo(this.pos) > 1.2 || this.heat > 1.5) return false; return this._take(s); },
  /** Away from him, to the side of the next team if there is one. */
  _doBack() {
    this.backed = true; const D = this.dir, { threat, d } = this.P, s = D.command._next(this.team), m = s?.members.find((f) => f.alive && !f.seat), dx = this.pos.x - threat.x, dz = this.pos.z - threat.z, l = Math.hypot(dx, dz) || 1, A = _a.set(this.pos.x + dx / l * 16, this.pos.y, this.pos.z + dz / l * 16); if (m) { const q = Math.min(1, 20 / Math.max(1, flat(m.pos, this.pos))); _b.copy(m.pos).sub(this.pos).multiplyScalar(q).add(this.pos); if (flat(_b, threat) > d - 4) A.lerp(_b, 0.65); }
    const to = this.ctx.places?.next(this, threat, { r: 26, around: A.clone(), spread: 9, f: (p) => flat(p, threat) > d + 3 && !(p.post && p.h > 3) }); if (to) return this._walkTo(to); if (!m) return false; const way = D.path(this.pos, m.pos, true); if (!way?.length || flat(m.pos, threat) < d) return false; let left = 26, x = this.pos.x, z = this.pos.z; const out = []; for (const p of way) { out.push(p); left -= Math.hypot(p.x - x, p.z - z); x = p.x; z = p.z; if (left < 0) break; } this.spot = null; this.path = out; this.pace = 'run'; this.mode = 'run'; this.state = 'cover'; this.stuck = 0; this.S.stance = 'stand'; this.S.aim = 0; this.S.weaponHold = 'ready'; this.S.look = null; return true;
  },
  /** At him, now. */
  _doRush() { const R = this.rush; if (!R || R.on || this.dir.time - R.t > 5) { this.rush = null; return false; } R.on = true; if (R.spot) return this._take(R.spot, R.way); this.spot = null; this.path = R.way; this.pace = 'run'; this.mode = 'run'; this.state = 'cover'; this.stuck = 0; this.S.stance = 'stand'; this.S.aim = 0; this.S.weaponHold = 'ready'; this.S.look = null; return true; },
  /** Is there room for a grenade: up from his hand and down behind what the other one sits behind? */
  _arc(at) { const T = this.dir.tac, h = flat(at, this.pos), t = Math.max(0.7, Math.min(1.7, h / 11)), up = 1.23 * t * t; _a.set(this.pos.x, this.pos.y + 1.8, this.pos.z); _b.set((this.pos.x + at.x) / 2, Math.max(this.pos.y + 1.8, at.y) + up, (this.pos.z + at.z) / 2); if (!T.clear(_a, _b)) return false; _a.set(at.x, at.y + 1.7, at.z); if (!T.clear(_b, _a)) return false; for (const m of this.dir.list) if (m.alive && m !== this && flat(m.pos, at) < 7.5) return false; return true; },
  /** One over his wall. */
  _flush(at) { const r = this.rng, p = new V3(at.x + r.gauss() * 1.5, at.y, at.z + r.gauss() * 1.5); this.frags--; this.path = null; this.S.stance = 'stand'; this.S.aim = 0; this.busy = 1.5; this.hideT = Math.max(this.hideT || 0, 1.8); if (this.mode === 'peek') this.mode = 'hide'; this.yawWant = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this._toss(p, 0); },
};
