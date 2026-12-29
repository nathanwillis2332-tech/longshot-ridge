/*
 What a wound does to a man who is still alive.
 leg   he limps and can never run again; a heavy round or a second leg hit puts him on the ground and he crawls
 arm   left: the arm hangs, he holds the gun in one hand and sprays; right: he drops the gun, holds his arm and gets away
 any   he bleeds: drops on the ground behind him, weaker and slower, and in the end he falls
 S.hurt = [left arm, right arm] 0..1 and S.clutch are read by the animator.
*/
import * as THREE from 'three';
import { clamp } from '../core/noise.js';
import { AMMO } from '../core/ammo.js';
const V3 = THREE.Vector3, _p = new V3(), DROP = { arm: 1, leg: 1.15, torso: 1.1, head: 1 };
export const Wounds = {
  _heal0() { this.bleed = 0; this.dripT = 0; this.legs = 0; this.crawl = false; this.unarmed = false; this.woundBone = null; this.woundAmmo = null; this.safe = 0; this.saveT = 0; this.fellT = 0; this.stillT = 0; const S = this.S; S.hurt = null; S.clutch = 0; S.pain = 0; },
  /** k as in damage(); called once per hit he survives */
  _wound(k, push) {
    const S = this.S, r = this.rng, A = AMMO[k.ammo] || AMMO['5.56'], big = push >= 4; this.bleed = Math.min(6, this.bleed + clamp((A.dmg || 40) * 0.024, 0.8, 3) * (DROP[k.part] || 1)); this.woundBone = k.bone; this.woundAmmo = k.ammo; this.dripT = 0.15;
    if (k.part === 'leg') { const side = /R$/.test(k.bone) ? 2 : 1; this.legs |= side; S.limp = { side: side === 2 ? 1 : 0, w: 1 }; if (big || this.legs === 3) this._fall(); return; }
    if (k.part !== 'arm') return; const right = /R$/.test(k.bone), H = (S.hurt ||= [0, 0]); H[right ? 1 : 0] = 1; this.traits.aim *= 1.9; if (this.reloading) { this.reloading = false; this.animator.stop('reload'); this.animator.stop('reloadRpg'); }
    if (right || this.arm === 'rpg' || H[0] + H[1] > 1) { if (this.seat) { if (this.gun && Math.abs(this.truck?.speed || 0) < 1.6) this._bailNow(); this.loseGun = true; } else this._loseGun(k.dir); }
    void r;
  },
  _loseGun(dir) { this.loseGun = false; if (this.unarmed) return; this.unarmed = true; this.S.aim = 0; this.S.weaponHold = 'none'; this.dropWeapon(_p.copy(this.vel).clone(), dir || null); this.weapon = null; this.safe = 0; this.frags = 0; if (this.raid) this.raid = null; const H = this.S.hurt; this.S.clutch = H && H[1] && !H[0] ? 1 : 0; },
  /** The leg gives way: down on the ground, and from now on he only crawls. */
  _fall() { if (this.crawl) return; this.crawl = true; if (this.seat || this.mode === 'travel') return; this._endJob(); this.raid = null; this.path = null; this.S.stance = 'prone'; this.kneeT = 0; this.fellT = 1.5; this.busy = Math.max(this.busy, 1.6); if (this.animator.node !== 'prone') this.animator.play('throwDown'); },
  /** Every frame after he has decided what he wants: what his body still allows. */
  _suffer(dt) {
    const S = this.S; if (this.bleed > 0) {
      this.hp -= this.bleed * dt; S.fatigue = Math.max(S.fatigue, clamp(1 - this.hp / 90)); S.pain = this.woundBone && (S.limp || S.hurt) ? 0.6 + 0.4 * clamp(1 - this.hp / 80) : clamp(1.1 - this.hp / 70); const low = this.hp < 30;
      if ((this.dripT -= dt) <= 0) { const m = Math.hypot(this.vel.x, this.vel.z), b = this.rig.bones[this.woundBone]; this.dripT = this.rng.range(0.28, 0.6) / clamp(this.bleed * 0.55, 0.6, 2); if (b && !this.seat && this.dist < 260) { b.getWorldPosition(_p); this.ctx.fx?.bloodDrip?.({ pos: _p, amount: clamp(this.bleed / 3, 0.35, 1.2) * (low ? 1.3 : 1) }); }
        if (m < 0.15 && !this.seat) { if ((this.stillT += 1) === 7) this.ctx.fx?.bloodPool?.({ pos: this.pos, radius: 0.4, time: 16 }); } else this.stillT = 0; }
      if (this.hp <= 0) { this.bled = true; this.down('shot', { part: 'leg', bone: this.woundBone || 'upperChest', dir: new V3(Math.sin(S.yaw) * 0.3, -0.6, Math.cos(S.yaw) * 0.3), ammo: '9mm', speed: 60, point: this.eye.clone(), bled: true }); return false; }
      if (low && !this.crawl && !this.seat && this.mode !== 'travel') this._fall();   // too weak to stand
    }
    if (this.seat || this.mode === 'travel' || this.rising) return true; if (this.loseGun) this._loseGun(null);
    if (this.crawl) { if (this.fellT > 0) this.fellT -= dt; else if (S.stance !== 'prone' && this.animator.node !== 'prone') this.animator.play('throwDown'); S.stance = 'prone'; if (this.mode === 'run' && this.sees && !this.unarmed && this.P?.d != null && this.rng() < dt * 0.6) this._doOpen(true); S.stance = 'prone'; }
    if (this.unarmed) { S.aim = 0; S.weaponHold = 'none'; } else if (S.hurt?.[0] && S.weaponHold !== 'shoulder') S.weaponHold = 'hand';
    return true;
  },
  /** Without a gun he only wants to get behind something, and stays there. */
  _saveHimself(dt) {
    const S = this.S; this.mode = 'hurt'; this.state = 'cover'; S.aim = 0; S.look = null; if (this.path) { this.pace = 'jog'; if (!this.crawl) S.stance = 'stand'; if ((this.saveT += dt) > 25) this.path = null; return; }
    if (!this.safe && this.busy <= 0) { this.safe = 1; this.saveT = 0; const k = this.squad.known, th = k?.aim || this.ctx.player?.eye, P = this.pos; if (th) { let to = null; for (const c of this.ctx.sites?.coverNear?.(P, this.crawl ? 7 : 24, th, 8) || []) if (!this.ctx.nav || this.ctx.nav.free(c.pos.x, c.pos.z)) { to = c.pos; break; }
      if (!to) { const dx = P.x - th.x, dz = P.z - th.z, l = Math.hypot(dx, dz) || 1, d = this.crawl ? 4 : 13, q = this.ctx.nav?.nearestFree?.(P.x + dx / l * d, P.z + dz / l * d, 6); if (q) to = { x: q.x, y: this.dir.tac.floor(q.x, q.z, P.y + 1), z: q.z }; } if (to) { this.path = this.dir.path(P, { x: to.x, y: to.y, z: to.z }); this.stuck = 0; } } return; }
    if (!this.crawl) S.stance = 'kneel';
  },
};
