// The grenade hand: pin, hold for distance, throw. Holding too long lets the lever go.
import * as THREE from 'three';
import { T } from './tuning.js';
import { AMMO } from '../core/ammo.js';
import { makeFrag } from './explosives.js';
import { clamp, lerp, smoothstep } from '../core/noise.js';
const V = () => new THREE.Vector3(), _d = V(), _p = V(), G = T.frag;
export class Grenadier {
  constructor(ctx, combat) { this.ctx = ctx; this.c = combat; this.state = 'none'; this.t = 0; this.hold = 0; this.mesh = null; this.hand = { obj: null, pos: V(), weight: 0, pose: 'fist', rate: 18 }; }
  get busy() { return this.state !== 'none'; }
  reset() { this.mesh?.removeFromParent(); this.mesh = null; this.state = 'none'; this.held = false; }
  /** Touch and tests: press then release. */
  start() { const c = this.c; if (this.busy || c.arsenal.grenades <= 0 || c.arsenal.swap || this.ctx.player.vaulting || this.ctx.player.dead) return false; c.lower(); c.weapon.abort(); c.hands?.reset?.(); this.state = 'pin'; this.t = this.hold = 0; this.ctx.audio?.play?.('fragPin', { pos: this.ctx.player.eye.clone(), gain: 0.9 });
    const b = this.ctx.player.human?.rig?.bones; this.mesh = makeFrag(this.ctx); const h = b?.handR; if (h) { h.add(this.mesh); this.mesh.position.set(-0.075, -0.085, 0.012); this.mesh.rotation.set(0, 0, 0.7); } else this.ctx.scene.add(this.mesh); return true; }
  release() { if (this.state !== 'pin') return; this.state = 'throw'; this.t = 0; this.power = smoothstep(0, 1, clamp(this.hold / G.full)); this.cooked = Math.max(0, this.hold - G.cook); const P = this.ctx.player; P.animator?.setHand?.('R', null); this.dur = 0.80; this.act = P.animator?.play?.('throwGrenade', { dur: this.dur }); this.thrown = false; }
  update(dt, live) {
    const I = this.ctx.input, P = this.ctx.player; if (live && I.hit('KeyG')) { this.start(); this.byKey = true; } if (P.dead && this.busy) { if (this.state === 'pin') this._away(0.12); this.reset(); return; } if (!this.busy) return; this.t += dt;
    if (this.state === 'pin') {
      this.hold += dt; const k = smoothstep(0, 0.22, this.t), y = P.bodyYaw, s = Math.sin(y), c = Math.cos(y), pin = this.mesh?.getObjectByName('Pin'); if (pin && this.t > 0.18) pin.visible = false; this.hand.pos.set(P.pos.x - c * 0.30 - s * 0.12, P.pos.y + P.eyeH + 0.06, P.pos.z + s * 0.30 - c * 0.12); this.hand.weight = Math.max(0.01, k); P.animator?.setHand?.('R', this.hand);
      if (this.hold > G.cook && !this.lever) { this.lever = true; const l = this.mesh?.getObjectByName('Lever'); if (l) l.visible = false; this.ctx.audio?.play?.('click', { pos: P.eye.clone(), gain: 0.7, pitch: 1.4 }); }
      if (this.hold - G.cook >= AMMO.frag.fuse) { const pos = this.mesh.getWorldPosition(V()); this.c.arsenal.grenades--; this.reset(); this.lever = false; P.animator?.setHand?.('R', null); this.c.explode({ pos, ammo: 'frag', shooter: 'player' }); return; }
      if (this.byKey && !I.down('KeyG') && this.t > 0.20) this.release(); return;
    }
    if (!this.thrown && this.t >= this.dur * 0.52) { this.thrown = true; this._away(this.power); } if (this.t >= this.dur) { this.state = 'none'; this.lever = false; this.byKey = false; }
  }
  _away(power) {
    const { ctx, c } = this, P = ctx.player, m = this.mesh; this.mesh = null; const pos = m ? m.getWorldPosition(V()) : P.eye.clone(); c.arsenal.grenades = Math.max(0, c.arsenal.grenades - 1); const cam = ctx.camera; _d.set(0, 0, -1).applyQuaternion(cam.quaternion); _d.y += G.up * (1 - Math.abs(_d.y)); _d.normalize();
    // never start on the far side of a wall
    const o = _p.copy(P.eye), to = V().subVectors(pos, o), L = to.length(); if (L > 0.05 && ctx.solids?.raycast(o, to.normalize(), L + 0.08, true).length) pos.copy(o).addScaledVector(to, 0.05); ctx.audio?.play?.('cloth', { pos: pos.clone(), gain: 0.8, pitch: 1.2 });
    c.explosives.throwFrag({ pos, vel: _d.clone().multiplyScalar(lerp(G.v0, G.v1, power)).addScaledVector(P.vel, 0.8), shooter: 'player', cooked: this.cooked || 0, mesh: m });
  }
}
