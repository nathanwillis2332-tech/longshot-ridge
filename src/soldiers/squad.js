/*
 A handful of men who hear each other. Shared memory of the player {pos, aim, err (metres of doubt), t} that gets vaguer by itself, and one manoeuvre:
 while the others keep firing at him, one or two go round him on the side that never crosses their line of fire.
*/
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { clamp } from '../core/noise.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3();
/** Distance of point p from the segment a-b on the ground. */
const segDist = (px, pz, a, b) => { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(a.x + dx * t - px, a.z + dz * t - pz); };

export class Squad {
  constructor(dir, id, anchor, leash) { this.dir = dir; this.id = id; this.members = []; this.anchor = anchor; this.leash = leash; this.reset(); }
  reset() { this.known = null; this.warm = 0; this.level = 0; this.callT = -99; this.op = null; this.opT = 12; this.ops = 0; }
  alive() { let n = 0; for (const f of this.members) if (f.alive) n++; return n; }
  peeking() { let n = 0; for (const f of this.members) if (f.alive && f.mode === 'peek') n++; return n; }
  /** Somebody learned something about the player. err = radius of doubt in metres. */
  report(pos, err, seen) {
    const r = this.dir.rng, t = this.dir.time, k = this.known; if (k && !seen && err > k.err * 1.4 && t - k.t < 20) { k.err = Math.max(k.err * 0.82, 3); k.t = t; k.pos.lerp(pos, 0.18); this._aim(k, seen, pos); return; }
    const n = (this.known ||= { pos: new V3(), aim: new V3(), err: 99, t: 0 }); n.err = seen ? err : k ? Math.min(err, Math.max(4, k.err * 0.72)) : err; n.t = t; n.pos.copy(pos); if (!seen) { n.pos.x += r.gauss() * n.err * 0.6; n.pos.z += r.gauss() * n.err * 0.6; const g = heightAt(n.pos.x, n.pos.z); n.pos.y = this.dir.tac.floor(n.pos.x, n.pos.z, Math.max(g, pos.y) + 0.3); } this._aim(n, seen, pos);
  }
  _aim(k, seen, pos) { const P = this.dir.ctx.player; k.aim.copy(k.pos); k.aim.y = seen && P ? pos.y + (P.stance === 'prone' ? 0.3 : 1.05) : Math.max(heightAt(k.pos.x, k.pos.z), k.pos.y) + 0.7; }
  /** First alarm: everyone else reacts to his shout a moment later. */
  alarm(by) { this.level = 2; for (const f of this.members) if (f !== by && f.alive) this.dir.later(0.25 + f.pos.distanceTo(by.pos) / 343 + this.dir.rng() * 0.7, () => f.alarm(0.6)); }
  hurt(f) { for (const m of this.members) if (m !== f && m.alive && m.pos.distanceTo(f.pos) < 9) m.supp = clamp(m.supp + 0.35, 0, 1); }
  /** Lost him for good: back to uneasy routine with sharper eyes. */
  standDown() { this.level = 1; this.known = null; this.warm = 0; this.op = null; for (const f of this.members) if (f.alive && !f.seat && !['travel', 'raid', 'flee'].includes(f.mode)) { f.aware = 0; f._calm(); } }
  update(dt) {
    const k = this.known; if (k) { const age = this.dir.time - k.t; if (age > 2) k.err = Math.min(70, k.err + dt * 0.35); } if (!k || (this.opT -= dt) > 0) return; this.opT = 1.2 + this.dir.rng(); this._manoeuvre(k);
  }
  // ------------------------------------------------------------------ fire and movement
  /** Is somebody going round right now? Then the others owe him covering fire. */
  covering(f) { return !!this.op && this.op.men[0]?.alive && this.op.men[0] !== f && !this.op.men.includes(f) && (this.op.st === 'go'); }
  flankOrder(f) { return !!this.op && this.op.st === 'called' && this.op.men.includes(f); }
  _manoeuvre(k) {
    const D = this.dir, now = D.time, o = this.op; if (o) { const men = o.men.filter((m) => m.alive); if (!men.length || now - o.t > 45 || (o.st === 'go' && men.every((m) => m.role !== 'flank'))) { this.op = null; this.opT = D.rng.range(9, 18); for (const m of o.men) m.role = null; } return; }
    if (D.playerDown || D.siege.h || k.err > 14 || now - k.t > 9) return; const L = this.members.filter((m) => m.alive && !m.seat && !m.holds() && ['hide', 'peek', 'open'].includes(m.mode)); if (L.length < 3) return; const c = _a.set(0, 0, 0); for (const m of L) c.add(m.pos); c.divideScalar(L.length); const d = c.distanceTo(k.pos); if (d < 20 || d > 170) return;
    const able = L.filter((m) => m.arm !== 'dmr' && m.arm !== 'rpg' && !m.wounds && m.supp < 0.8 && m.traits.courage > 0.35 && m.pos.y - D.tac.height(m.pos.x, m.pos.z) < 1.5).sort((p, q) => q.traits.courage - p.traits.courage); if (!able.length) return; const f = able[0], R = clamp(d * 0.7, 16, 42), base = new V3().copy(c), rest = L.filter((m) => m !== f), dx = (base.x - k.pos.x) / d, dz = (base.z - k.pos.z) / d;
    let best = null; for (const s of [1, -1]) for (const a of [1.2, 1.75]) { const ang = s * a, tx = k.pos.x + (dx * Math.cos(ang) - dz * Math.sin(ang)) * R, tz = k.pos.z + (dx * Math.sin(ang) + dz * Math.cos(ang)) * R, m = s * a * 0.45, w = { x: k.pos.x + (dx * Math.cos(m) - dz * Math.sin(m)) * Math.max(R * 1.25, d * 0.85), z: k.pos.z + (dx * Math.sin(m) + dz * Math.cos(m)) * Math.max(R * 1.25, d * 0.85) }, g = this.dir.ctx.nav?.nearestFree?.(tx, tz, 6), h = this.dir.ctx.nav?.nearestFree?.(w.x, w.z, 6); if (!g || !h) continue;
      const p1 = D.path(f.pos, { x: h.x, y: D.tac.height(h.x, h.z), z: h.z }), p2 = p1 && D.path({ x: h.x, y: D.tac.height(h.x, h.z), z: h.z }, { x: g.x, y: D.tac.height(g.x, g.z), z: g.z }); if (!p2) continue; const way = [...p1, ...p2]; let cross = 0, open = 0, len = 0, x = f.pos.x, z = f.pos.z; _b.copy(k.aim); for (const q of way) { const l = Math.hypot(q.x - x, q.z - z), n = Math.max(1, Math.ceil(l / 5)); for (let i = 1; i <= n; i++) { const u = x + (q.x - x) * i / n, v = z + (q.z - z) * i / n; len += l / n; if (len > 8) for (const m2 of rest) if (segDist(u, v, m2.pos, k.pos) < 2.6 && Math.hypot(u - m2.pos.x, v - m2.pos.z) > 3) cross++; if (i % 2) { _c.set(u, D.tac.height(u, v) + 1.2, v); if (D.tac.sees(_b, _c)) open++; } } x = q.x; z = q.z; }
      const score = len * 0.35 + open * 2.2 + cross * 14 + D.rng() * 6; if (cross > 3 || len > d * 3.2 + 40) continue; if (!best || score < best.score) best = { score, way, g, cross, open, len }; }
    if (!best) { this.opT = 6; return; } this.op = { st: 'called', men: [f], t: now, way: best.way, goal: new V3(best.g.x, D.tac.height(best.g.x, best.g.z), best.g.z), info: best }; this.ops++; f.role = 'flank'; const by = rest.find((m) => m.traits.talk > 0.3) || rest[0]; by?.shout(true); f._plan();
  }
}
