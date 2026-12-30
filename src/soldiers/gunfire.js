/*
 Rounds fired by the hostiles. Each one is a real line through the world: solids, terrain and trucks stop it; it reaches the player after distance / 760 s
 and is tested against his posed body at THAT moment, so moving, ducking or getting behind a wall in time works.
*/
import * as THREE from 'three';
import { clamp } from '../core/noise.js';
import { HitVolumes } from '../enemies/volumes.js';
import { AMMO } from '../core/ammo.js';
const V3 = THREE.Vector3, HURT = { '9mm': 0.7, '5.56': 0.9, '7.62x39': 1, '7.62x51': 1.55, '12.7': 1.5 }, d0 = new V3(), e0 = new V3(), r0 = new V3(), u0 = new V3(), c0 = new V3();
export const DAMAGE = { torso: 27, arm: 14, leg: 14, head: 55 };
export class Gunfire {
  constructor(ctx, rng) { this.ctx = ctx; this.rng = rng; this.live = []; this.pool = []; this.stats = { shots: 0, hits: 0 }; this.vol = null; }
  clear() { for (const b of this.live) b.trail?.end?.(); this.live.length = 0; }
  /** 1-sigma miss distance in metres at range r: 0.32 at 15 m, 0.46 at 40, 0.79 at 100, 2.6 from the ridge. */
  static sigma(r) { return 0.24 + 0.0055 * r; }
  fire(f, muzzle, target, o = {}) {
    const ctx = this.ctx, P = ctx.player, rng = this.rng; d0.subVectors(target, muzzle); const r = d0.length(); if (r < 0.5) return; d0.divideScalar(r); u0.set(-d0.z, 0, d0.x).normalize(); e0.crossVectors(u0, d0).normalize();
    const sp = P?.vel ? P.vel.length() : 0, s = Gunfire.sigma(r) * (o.spread ?? 1) * (1 + 0.10 * Math.min(6, sp)) / r; const dir = d0.clone().addScaledVector(u0, rng.gauss() * s).addScaledVector(e0, rng.gauss() * s * 0.85).normalize();
    this.launch(f, muzzle, dir, { ...o, r });
  }
  /** The round itself, once its way is settled. o.harmless: only seen and heard (the other player's machine decides). */
  launch(f, muzzle, dir, o = {}) {
    const ctx = this.ctx, rng = this.rng, r = o.r ?? 100, stop = this._stop(f, muzzle, dir, r + 90); { const P = ctx.player, D = ctx.enemies; f.shotT = D?.time ?? 0; if (P?.eye && D?.command) { r0.subVectors(P.eye, muzzle); const t = r0.dot(dir); if (t > 0 && t < (stop ? stop.t + 2.5 : 1e9)) D.command.passed(P, Math.sqrt(Math.max(0, r0.lengthSq() - t * t))); } }   // how much lead goes by his ears: a man who cannot lift his head is rushed
    const A = AMMO[o.ammo || '7.62x39'], v = A.v * clamp(1 - r / (A.v * (A.bc > 0.2 ? 5 : 3.4)), 0.5, 1); /* mean speed over the path */ const b = { ammo: o.ammo || '7.62x39', v, from: muzzle.clone(), dir, max: stop ? stop.t : r + 90, stop, t: 0, f, pos: muzzle.clone(), near: false, trail: null, dmg: o.damage ?? 1, tracer: !!o.tracer, P: ctx.player, harmless: !!o.harmless }; if (o.tracer) { b.trail = ctx.fx?.trail?.(b, { tracer: true }) || null; } this.live.push(b); this.stats.shots++;
    const kind = o.kind || 'rifle'; ctx.fx?.muzzle?.({ pos: muzzle.clone(), dir, kind }); ctx.audio?.play?.(kind === 'mounted' ? 'mountedGun' : A.sound || 'enemyRifle', { pos: muzzle.clone(), gain: 1, pitch: 0.95 + 0.1 * rng() }); ctx.events.emit('weapon:fired', { pos: muzzle.clone(), dir, shooter: f, kind, ammo: b.ammo });
  }
  /** First thing in the way: walls, then ground, then trucks and loose objects, each only as far as the last one left open. A muzzle poking through a wall fires from this side of it. */
  _stop(f, m, dir, max) {
    const ctx = this.ctx; let stop = null; const P = ctx.player, take = (x) => { for (const h of Array.isArray(x) ? x : x ? [x] : []) { if (h.t > max || h.t < 0 || (h.pass || 0) > 0.5 || (h.owner && (h.owner === P || h.owner === 'player' || (f.gun && h.owner === f.gun.truck) || (h.owner === f.truck && h.t < 3)))) continue; stop = h; max = h.t; } };
    if (!f.gun && ctx.solids) { c0.set(f.pos.x, m.y, f.pos.z); r0.subVectors(m, c0); const l = r0.length(); if (l > 0.05) { r0.divideScalar(l); const w = ctx.solids.raycast(c0, r0, l, true)[0]; if (w && (w.pass || 0) < 0.5) { w.t = 0; return w; } } }
    const L = ctx.hit.list; for (const n of ['solids', 'terrain', null]) for (const h of L) { if (n ? h.name !== n : h.name === 'solids' || h.name === 'terrain' || h.name === 'fighter' || h.name === 'player') continue; take(h.raycast(m, dir, max, 'bullet')); } return stop;
  }
  _player(b, a, len) { // did this step of the flight touch him?
    const P = b.P || this.ctx.player, rig = P?.human?.rig; if (!P?.pos || P.health <= 0 || P.dead) return null; if (rig) { const vol = (P.vol ||= new HitVolumes(rig, 1)); if (P.human?.root?.visible !== false || P.animator) return vol.cast(a, b.dir, len, null, 0.012); }
    const pr = P.stance === 'prone', h = pr ? 0.34 : P.stance === 'stand' ? 1.74 : 1.18; c0.set(P.pos.x, P.pos.y + h / 2, P.pos.z); r0.subVectors(c0, a); const t = r0.dot(b.dir); if (t < 0 || t > len) return null; const y = a.y + b.dir.y * t - P.pos.y, x = Math.hypot(a.x + b.dir.x * t - P.pos.x, a.z + b.dir.z * t - P.pos.z); if (x > (pr ? 0.3 : 0.25) || y < 0 || y > h) return null; return { t, part: y > h - 0.24 ? 'head' : y < h * 0.46 ? 'leg' : 'torso', point: a.clone().addScaledVector(b.dir, t), normal: b.dir.clone().negate() };
  }
  update(dt) {
    const ctx = this.ctx; for (let i = this.live.length - 1; i >= 0; i--) {
      const b = this.live[i]; if (!b) continue; const P = b.P || ctx.player; const a = b.pos, SPEED = b.v, done = b.t * SPEED; b.t += dt; let len = Math.min(SPEED * dt, b.max - done), dead = done + len >= b.max - 1e-3;
      const hp = b.harmless ? null : this._player(b, a, len); if (hp) { this.stats.hits++; const range = done + hp.t, fall = clamp(1.05 - range / 900, 0.6, 1); ctx.fx?.impact?.({ point: hp.point.clone(), normal: hp.normal.clone(), dir: b.dir, surface: 'cloth', energy: 900 }); ctx.audio?.play?.('impactBody', { pos: hp.point.clone(), gain: 0.9 });
        P.damage?.({ amount: DAMAGE[hp.part] * (HURT[b.ammo] || 1) * b.dmg * fall * (0.88 + 0.24 * this.rng()), from: b.from.clone(), part: hp.part, dir: b.dir.clone(), ammo: b.ammo, speed: b.v, shooter: b.f }); dead = true; len = hp.t; }
      else if (!b.near && P?.eye && !P.mate) { r0.subVectors(P.eye, a); const t = clamp(r0.dot(b.dir), 0, len); c0.copy(a).addScaledVector(b.dir, t); const ds = c0.distanceTo(P.eye); if (ds < 9 && (t < len || dead)) { b.near = true; ctx.events.emit('bullet:pass', { pos: c0.clone(), dist: ds, enemy: null, shooter: b.f, speed: SPEED }); if (ds < 2.6) { ctx.events.emit('player:suppress', { amount: clamp(1 - ds / 2.9, 0.1, 1), dist: ds }); ctx.audio?.play?.('bulletSnap', { pos: c0.clone(), gain: clamp(1.2 - ds / 4, 0.3, 1) }); } } }
      a.addScaledVector(b.dir, len); b.trail?.update?.(a);
      if (dead) { if (!hp && b.stop) { const h = b.stop; ctx.fx?.impact?.({ point: h.point, normal: h.normal, dir: b.dir, surface: h.surface, energy: 1500, speed: 650, hit: h }); const d = P?.eye ? h.point.distanceTo(P.eye) : 99; if (d < 60) ctx.audio?.play?.(h.surface === 'rock' ? 'impactRock' : h.surface === 'metal' ? 'impactMetal' : 'impactSand', { pos: h.point.clone(), gain: clamp(1 - d / 70, 0.1, 0.8) }); ctx.events.emit('bullet:impact', { hit: h, info: { hit: h, dir: b.dir, shooter: b.f, speed: b.v, ammo: b.ammo, energy: 1500 } }); if (h.surface === 'glass') h.onHit?.({ hit: h, dir: b.dir, shooter: b.f, speed: 650, energy: 1500 }); if (!b.near && !P?.mate && d < 2.5) ctx.events.emit('player:suppress', { amount: 0.35 * (1 - d / 2.6), dist: d }); } b.trail?.end?.(); const j = this.live.indexOf(b); if (j >= 0) this.live.splice(j, 1); }
    }
  }
}
