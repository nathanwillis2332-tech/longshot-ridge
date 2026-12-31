// Bullets in the world: flight through moving air, hits, penetration, ricochet, trail and near misses.
import * as THREE from 'three';
import { T } from './tuning.js';
import { step, STEP } from './ballistics.js';
import { AMMO } from '../core/ammo.js';
import { clamp } from '../core/noise.js';
const SOUND = { sand: 'impactSand', gravel: 'impactSand', road: 'impactSand', rock: 'impactRock', metal: 'impactMetal', glass: 'impactGlass', wood: 'impactWood', mud: 'impactMud', foliage: 'impactSand', rubber: 'impactSand', cloth: 'impactBody', body: 'impactBody' };
const _i = { point: null, normal: null, dir: null, surface: '', energy: 1, speed: 0, ammo: '', hit: null }; // one for all calls of fx.impact
const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
export class Projectiles {
  constructor(ctx, rng) { this.ctx = ctx; this.rng = rng; this.live = []; this.last = null; this.count = 0; }
  clear() { for (const b of this.live) b.trail?.end?.(); this.live.length = 0; }
  /** {pos, dir, speed, shooter, bc, mass, trail:true, tag} -> bullet. Usable by anyone who fires a gun. */
  spawn(o) {
    const am = AMMO[o.ammo ||= '.338'] || AMMO['.338'], s = o.speed ?? am.v, b = { x: o.pos.x, y: o.pos.y, z: o.pos.z, vx: o.dir.x * s, vy: o.dir.y * s, vz: o.dir.z * s, t: 0, pos: o.pos.clone(), from: o.pos.clone(), dir: o.dir.clone(), v0: s, shooter: o.shooter ?? 'player', bc: o.bc ?? am.bc, mass: o.mass ?? am.mass, ammo: o.ammo, pen: am.pen, fx: am.fx, tracer: !!o.tracer, id: ++this.count, hits: [], passed: null, bounces: 0, tag: o.tag, near: new Map(), at: this.ctx.time, gun: this.ctx.combat?.weaponId };   // at: pellets of one shell left in the same moment
    b.vel = new THREE.Vector3(b.vx, b.vy, b.vz); b.trail = null; b.trailAt = o.trail === false ? 1e9 : o.trailFrom ?? 0; this.live.push(b); this.last = b; return b;
  }
  update(dt) { for (let i = this.live.length - 1; i >= 0; i--) { const b = this.live[i]; if (!this._fly(b, dt)) { b.dead = true; b.trail?.update?.(b.pos); b.trail?.end?.(); this.live.splice(i, 1); } } }
  _fly(b, dt) {
    const ctx = this.ctx; let left = dt;
    while (left > 1e-7) {
      const chunk = Math.min(left, 1 / 60); left -= chunk; _a.set(b.x, b.y, b.z);
      if (ctx.wind) ctx.wind.at(_a, _w, 6); else _w.set(0, 0, 0);
      for (let r = chunk; r > 1e-7; r -= STEP) step(b, Math.min(r, STEP), _w.x, _w.z, b.bc);
      _p.set(b.x, b.y, b.z); _d.copy(_p).sub(_a); const len = _d.length(); if (len < 1e-6) return false; _d.multiplyScalar(1 / len);
      const alive = this._sweep(b, _a, _d, len); ctx.fx?.flight?.(b, _a, _d, alive ? len : _q.copy(b.pos).sub(_a).length()); this._near(b, _a, _d, alive ? len : _q.copy(b.pos).sub(_a).length()); if (!alive) return false;
      b.pos.set(b.x, b.y, b.z); b.vel.set(b.vx, b.vy, b.vz); if (!b.trail && b.trailAt < 1e8 && b.pos.distanceTo(b.from) > b.trailAt) { b.trailAt = 1e9; b.trail = ctx.fx?.trail?.(b, { tracer: b.tracer }) || null; } b.trail?.update?.(b.pos);
    }
    return b.t < 5 && b.vel.length() > 60;
  }
  _sweep(b, o, d, len) {
    const ctx = this.ctx, hits = ctx.hit.castAll(o, d, len, 'bullet');
    for (const h of hits) {
      if (h.owner && (h.owner === b.shooter || (h.owner === ctx.player && b.shooter === 'player'))) continue; if (b.skip && b.skip.owner === h.owner && b.skip.part === h.part && b.t - b.skip.t < 0.004) continue;
      if (h.solid && h.solid === b.skipSolid) continue; const v = Math.hypot(b.vx, b.vy, b.vz), info = { hit: h, dir: d.clone(), velocity: new THREE.Vector3(b.vx, b.vy, b.vz), speed: v, energy: 0.5 * b.mass * v * v, shooter: b.shooter, bullet: b, ammo: b.ammo };
      b.hits.push({ surface: h.surface, part: h.part, point: h.point.clone(), t: b.t, range: h.point.distanceTo(b.from), owner: h.owner }); if (b.shooter === 'player') ctx.combat.lastHit = b.hits[b.hits.length - 1];
      try { h.onHit?.(info); } catch (e) { console.error(e); ctx.errors?.push(String(e.stack || e)); }
      const graze = h.normal ? -d.dot(h.normal) : 1; // sine of the angle between the path and the surface
      _i.point = h.point; _i.normal = h.normal; _i.dir = info.dir; _i.surface = h.surface; _i.energy = b.fx * (v / b.v0) ** 2; _i.speed = v; _i.ammo = b.ammo; _i.hit = h; ctx.fx?.impact?.(_i); ctx.audio?.play?.(SOUND[h.surface] || 'impactSand', { pos: h.point.clone(), gain: clamp(v / 700, 0.25, 1) * clamp(0.45 + 0.55 * b.fx) * (b.shooter === 'player' ? 1 + clamp((b.pos.distanceTo(b.from) - 90) / 110, 0, 3.2) : 1) }); // the shooter listens for his own strike: far ones are lifted so the thud comes back after flight time plus sound travel
      ctx.events.emit('bullet:impact', { hit: h, info });
      const pass = this._pass(b, h, v); if (pass > 0.02) { // carries on, slower and a little deflected
        if (h.solid && h.exit > h.t) { const out = o.clone().addScaledVector(d, h.exit); b.skipSolid = h.solid; ctx.fx?.impact?.({ point: out, normal: d.clone(), dir: d.clone(), surface: h.surface, energy: 0.6 * b.fx * pass, hit: { ...h, point: out, normal: d.clone() } }); }
        const k = Math.sqrt(Math.min(1, pass)), sp = v * k, j = (1 - k) * 0.05 + 0.002; b.skip = { owner: h.owner, part: h.part, t: b.t };
        b.vx *= k; b.vy *= k; b.vz *= k; b.vx += sp * j * this.rng.gauss() * 0.6; b.vy += sp * j * this.rng.gauss() * 0.6; b.vz += sp * j * this.rng.gauss() * 0.6; continue;
      }
      if ((h.surface === 'rock' || h.surface === 'metal') && h.normal && graze > 0 && b.bounces < 2 && this.rng() < clamp((0.42 - graze) / 0.22)) {
        const keep = 0.62 - graze * 0.7, vn = b.vx * h.normal.x + b.vy * h.normal.y + b.vz * h.normal.z, up = 1.35 + 0.35 * this.rng(); b.bounces++;
        b.vx = (b.vx - h.normal.x * vn * up) * keep + v * 0.05 * this.rng.gauss(); b.vy = (b.vy - h.normal.y * vn * up) * keep + v * 0.05 * this.rng.gauss(); b.vz = (b.vz - h.normal.z * vn * up) * keep + v * 0.05 * this.rng.gauss();
        b.x = h.point.x + h.normal.x * 0.03; b.y = h.point.y + h.normal.y * 0.03; b.z = h.point.z + h.normal.z * 0.03; b.bc = 0.09; b.pos.set(b.x, b.y, b.z); ctx.audio?.play?.('ricochet', { pos: h.point.clone(), gain: 0.8 }); return true;
      }
      b.pos.copy(h.point); return false;
    }
    return true;
  }
  /** Share of the energy left after going through what was hit. Panels carry their own `pass` (written for the .338); plain solids are judged by thickness. */
  _pass(b, h, v) {
    const pen = b.pen * (v / b.v0) ** 2; if (h.pass > 0.02) return h.surface === 'glass' || h.surface === 'foliage' ? h.pass : clamp(1 - (1 - h.pass) * 16 / Math.max(0.5, pen), 0, 0.97);
    if (!h.solid || !(h.exit > h.t)) return 0; const res = T.drag[h.surface]; if (!res) return 0; const need = res * (h.exit - h.t); return pen > need * 1.08 ? 1 - need / pen : 0;
  }
  /** Tell the people the bullet snaps past. */
  _near(b, o, d, len) {
    const ctx = this.ctx, test = (key, x, y, z, lim, enemy) => { if (b.near.has(key)) return; const s = (x - o.x) * d.x + (y - o.y) * d.y + (z - o.z) * d.z; if (s < 0 || s > len) return; const px = o.x + d.x * s, py = o.y + d.y * s, pz = o.z + d.z * s, dist = Math.hypot(px - x, py - y, pz - z); if (dist > lim) return; b.near.set(key, dist); ctx.events.emit('bullet:pass', { pos: new THREE.Vector3(px, py, pz), dist, enemy, shooter: b.shooter, speed: b.vel.length() }); };
    if (b.shooter === 'player' || b.shooter === 'friend') { for (const e of ctx.enemies?.list || []) if (e.alive && e.pos) test(e, e.pos.x, e.pos.y + 1.2, e.pos.z, 7, e); }
    else if (ctx.player) { const e = ctx.player.eye; test('player', e.x, e.y, e.z, 9, null); }
  }
}
