/*
 Perception. Sight: a cone from the head bone, a range that depends on the player's stance, movement, light and muzzle flash, how much of him sticks out of cover,
 and a level of awareness that has to fill up before "something there" becomes "it is him". Hearing: index.js turns shots, steps, impacts and explosions into
 reports with an error that grows with distance. Memory lives in the squad (squad.js): last place, doubt that grows with time, shared by voice.
*/
import * as THREE from 'three';
import { clamp } from '../core/noise.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _d = new V3(), _q = new THREE.Quaternion();
export const SIGHT = { prone: 26, low: 80, stand: 160, centre: 0.55, edge: 0.05, back: -0.35, fillMax: 2.2, fillAlert: 3.2, fade: 0.12 };

/** Things about the player that are the same for every watcher, worked out a few times a second. */
export class Visibility {
  constructor(ctx) { this.ctx = ctx; this.t = 0; this.light = 1; this.indoors = 0; this.flash = 0; ctx.events.on('weapon:fired', (e) => { if (e.shooter === 'player') this.flash = 1.3; }); }
  update(dt) { this.flash = Math.max(0, this.flash - dt); if ((this.t -= dt) > 0) return; this.t = 0.35; const P = this.ctx.player, S = this.ctx.solids; if (!P?.pos) return; this.indoors = this.ctx.sites?.interiorAt?.(P.pos) || 0; let shade = 0; const s = this.ctx.sun?.dir || this.ctx.world?.sunDir; if (s && S) { _a.copy(P.pos).setY(P.pos.y + 1); _b.copy(s); if (_b.y < 0) _b.negate(); shade = S.raycast(_a, _b.normalize(), 30, false).length ? 1 : 0; } this.light = this.indoors > 0.5 ? 0.5 : shade ? 0.72 : 1; }
}
export const Senses = {
  sense(dt) {
    const P = this.ctx.player, D = this.dir; if (!P?.pos || D.playerDown) { this.sees = false; return; } const e = this.eye, t = (this.target ||= new V3()), pr = P.stance === 'prone', low = P.stance === 'kneel' || P.stance === 'crouch', T = D.tac, skip = this.truck && this.seat ? this.truck : null; t.copy(P.pos); t.y += pr ? 0.25 : low ? 0.8 : 1.25; _d.subVectors(t, e); const d = _d.length(); this.dist = d;
    const engaged = this.state !== 'unaware' && this.state !== 'suspicious', V = D.vis, inside = V.indoors > 0.5 && this.ctx.sites?.interiorAt?.(this.pos) > 0; let range = (pr ? SIGHT.prone : low ? SIGHT.low : SIGHT.stand) * this.traits.eyes * (1 + clamp(P.speed ?? P.vel?.length() ?? 0, 0, 5) * (pr ? 0.35 : 0.14)) * (inside ? 1 : V.light) * (V.flash > 0 ? 1.9 : 1);
    if (engaged) { const k = this.squad.known; range *= 1.6; if (k && k.pos.distanceTo(P.pos) < k.err + 14) range = Math.max(range * 1.4, (k.err < 16 ? 520 : 240) * (inside ? 1 : V.light)); }
    let los = false, part = 0; if (d < range * 2.1 && d < 620) {
      _a.set(0, 0, 1).applyQuaternion(this.rig.bones.head.getWorldQuaternion(_q)); const c = _a.dot(_d) / d, cone = c > SIGHT.centre ? 1 : c > SIGHT.edge ? (engaged ? 0.6 : 0.35) : d < 4 ? 0.5 : engaged && (c > SIGHT.back || this.sees) ? 0.25 : 0;
      if (cone > 0) { const body = T.sees(e, t, skip), head = !pr && (body || T.sees(e, _b.copy(P.eye || t), skip)); los = body || head; part = body ? 1 : head ? 0.45 : 0; if (los) { this.aware += dt * clamp((range / d) ** 2 * 0.42, 0, engaged ? SIGHT.fillAlert : SIGHT.fillMax) * cone * part; if (!body) t.copy(P.eye); } } }
    if (!los) this.aware = Math.max(0, this.aware - dt * (engaged ? 0.35 : SIGHT.fade)); this.aware = Math.min(this.aware, 1.4); const was = this.sees, now = D.time, sq = this.squad; this.sees = los && this.aware >= 1;
    if (this.sees) { this.seenT = now; if (!engaged) this.spot1(); sq.report(P.pos, clamp(d * 0.012, 0.3, 5), true, this); if (!was) { if (now - (this.lostT || -99) > 2.5) { this.zero = 0; this.warnN = Math.max(this.warnN, 1); sq.warm = Math.min(sq.warm || 0, 0.5); } if (engaged && now - (sq.callT || -99) > 6) { sq.callT = now; this.shout(true); D.share(this); } } }
    else { if (was) this.lostT = now; if (this.aware > 0.4 && !engaged) this.suspect(P.pos, 6); }
  },
};
