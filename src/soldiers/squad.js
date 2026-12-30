/*
 A handful of men who hear each other. Shared memory of the player {pos, aim, err (metres of doubt), t} that gets vaguer by itself.
 Who moves, who covers him and who goes round is decided in command.js; `op` is the group of this squad that is on its way round him.
*/
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { clamp } from '../core/noise.js';
const V3 = THREE.Vector3;

export class Squad {
  constructor(dir, id, anchor, leash) { this.dir = dir; this.id = id; this.members = []; this.anchor = anchor; this.leash = leash; this.reset(); }
  reset() { this.known = null; this.warm = 0; this.level = 0; this.callT = this.goT = -99; this.op = null; this.ops = 0; this.come = 0; }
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
    const k = this.known; if (k) { const age = this.dir.time - k.t; if (age > 2) k.err = Math.min(70, k.err + dt * 0.35); }
  }
  // ------------------------------------------------------------------ fire and movement
  /** Is somebody going round right now? Then the others owe him covering fire. */
  covering(f) { const o = this.op; return !!o && o.st === 'go' && !o.men.includes(f) && o.men.some((m) => m.alive); }
  flankOrder(f) { const o = this.op; return !!o && (o.st === 'called' || o.st === 'go') && f.role === 'flank' && f.gone !== o && o.men.includes(f); }
}
