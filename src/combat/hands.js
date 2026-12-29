// Bolt and magazine work in third person: moves the rifle's nodes and gives the animator hand targets.
import * as THREE from 'three';
import { T } from './tuning.js';
import { makeRocket } from './explosives.js';
import { smoothstep, clamp, lerp } from '../core/noise.js';
const M = T.reload, B = T.bolt, F = T.boxReload, R = T.rpgReload;
const V = (x, y, z) => new THREE.Vector3(x, y, z), _m = new THREE.Matrix4(), _p = V(0, 0, 0), _q = new THREE.Quaternion(), _s = V(1, 1, 1), _a = V(0, 0, 0), _b = V(0, 0, 0), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
export class Hands {
  constructor(ctx, weapon, props) {
    this.ctx = ctx; this.get = weapon; this.props = props; this.frame = new THREE.Object3D(); this.frame.name = 'reloadHand'; ctx.scene.add(this.frame); this.mag = null; this.r = this.l = 0; this.trig = 0;
    this.boltR = { obj: null, weight: 0, pose: 'boltR', rate: 60 }; this.magL = { obj: this.frame, pos: V(0, -0.025, 0), weight: 0, pose: 'magL', rate: 60 }; this.chargeL = { obj: null, weight: 0, pose: 'boltR', rate: 60 }; this.rocketR = { obj: this.frame, pos: V(0, 0, -0.05), weight: 0, pose: 'rifleGripL', rate: 60 };
  }
  get w() { return this.get(); }
  reset() { this._freeMag(); const P = this.ctx.player, N = P?.nodes; if (N?.Magazine) N.Magazine.visible = true;  P?.animator?.setHand?.('R', null); P?.animator?.setHand?.('L', null); this.r = this.l = 0; }
  _freeMag() { if (this.mag) { this.mag.parent?.remove(this.mag); this.mag = null; } }
  _cloneMag() { if (this.w.isTube) return makeRocket(this.ctx); const n = this.ctx.player.nodes.Magazine; if (!n) return null; const c = n.clone(true); c.visible = true; c.position.set(0, 0, 0); c.quaternion.identity(); c.traverse((o) => { o.castShadow = true; }); return c; }
  rocketAway() { const r = this.ctx.player.nodes.Rocket; if (r) r.visible = false; }
  magOut(rounds) { const n = this.ctx.player.nodes.Magazine; if (!n) return; this._freeMag(); this.mag = this._cloneMag(); this.frame.add(this.mag); n.visible = false; this.magRounds = rounds; }
  magStowed() { // empty ones are let go, partly full ones go into the pouch
    if (this.w.def.cls === 'gl') { const fr = this.frame; fr.updateMatrixWorld(true); this._freeMag(); for (let i = 0; i < 6 - this.magRounds - (this.w.chamber === 'live' ? 1 : 0); i++) { fr.matrixWorld.decompose(_p, _q, _s); this.props.casing(_p.clone().add(V(this.ctx.rng.range(-0.04, 0.04), -0.05, this.ctx.rng.range(-0.04, 0.04))), _q.clone(), V(this.ctx.rng.range(-0.4, 0.4), -0.2, this.ctx.rng.range(-0.4, 0.4)), V(this.ctx.rng.range(-5, 5), 2, this.ctx.rng.range(-5, 5)), 1.8, true, 'casing40'); } return; }
    if (!this.mag) return; if (this.magRounds > 0) { this._freeMag(); return; } const m = this.mag; this.frame.updateMatrixWorld(true); m.matrixWorld.decompose(_p, _q, _s); this.mag = null; m.parent.remove(m);
    this.props.magazine(m, _p.clone(), _q.clone(), V(this.ctx.rng.range(-0.3, 0.3), -0.3, this.ctx.rng.range(-0.3, 0.3)), V(2, 1, 3));
  }
  magTaken() { this._freeMag(); this.mag = this._cloneMag(); if (this.mag) this.frame.add(this.mag); }
  magSeated() { this._freeMag(); const N = this.ctx.player.nodes; if (N.Magazine) N.Magazine.visible = true; if (N.Rocket) N.Rocket.visible = true; }
  fired() { this.trig = 1; }
  update(dt) { this.trig = Math.max(0, this.trig - dt * 5); this.apply(dt); }
  _set(side, t, on) { const an = this.ctx.player.animator, k = side === 'R' ? 'r' : 'l'; if (!an?.setHand) return; if (on) { an.setHand(side, t); this[k] = 1; } else if (this[k]) { an.setHand(side, null); this[k] = 0; } }
  apply() {
    const w = this.w, P = this.ctx.player, N = P?.nodes; if (!N || !w) return; const slideZ = (o, d) => { if (o?.userData.rest) o.position.z = o.userData.rest.p.z - d; };
    if (w.isTube && N.Rocket && w.state !== 'reload' && (P.weaponInfo?.id ?? w.id) === w.id) N.Rocket.visible = w.chamber === 'live';
    // --- moving parts of the gun
    if (w.isBolt) { const b = N.BoltHandle; if (b) { const u = b.userData, r = u.rest; b.rotation.z = r.r.z + (u.liftAngle ?? -1.22) * w.lift; b.position.z = r.p.z + (u.slide ?? -0.10) * w.slide; } }
    else if (!w.isTube) { const one = !N.BoltCarrier || !N.ChargingHandle || w.id === 'ak'; const tr = (o, d) => Math.abs(o?.userData.travel ?? o?.userData.slide ?? d); if (N.BoltCarrier) slideZ(N.BoltCarrier, tr(N.BoltCarrier, 0.075) * Math.max(w.slide, w.charge)); if (N.ChargingHandle) slideZ(N.ChargingHandle, tr(N.ChargingHandle, 0.075) * (one ? Math.max(w.slide, w.charge) : w.charge)); if (N.BoltHandle && !N.BoltCarrier) slideZ(N.BoltHandle, 0.08 * Math.max(w.slide, w.charge)); }
    if (w.def.cls === 'gl' && N.Magazine?.userData.rest) { const want = w.count * Math.PI / 3; this.drum = Math.abs(want - (this.drum ?? want)) > 1.2 ? want : this.drum + (want - (this.drum ?? want)) * 0.3; if (this.drum == null || Number.isNaN(this.drum)) this.drum = want; N.Magazine.rotation.z = this.drum % (Math.PI * 2); }
    if (N.Trigger) N.Trigger.rotation.x = N.Trigger.userData.rest.r.x + 0.16 * Math.min(1, this.trig * 1.6); if (N.TurretElevation) N.TurretElevation.rotation.y = N.TurretElevation.userData.rest.r.y - (this.ctx.combat?.elevationMils || 0) * 0.628;
    if (N.FireSelector) N.FireSelector.rotation.x = N.FireSelector.userData.rest.r.x + (w.mode === 'semi' ? 0.7 : 0);
    // --- right hand: bolt knob, or a rocket from the pack
    let r = 0; const bt = !w.isBolt ? -1 : w.state === 'bolt' ? w.t : w.state === 'reload' && w.needBolt ? w.t - (M.end - B.reach * 0.5) : -1; if (bt >= 0) r = smoothstep(0, B.reach, bt) * (1 - smoothstep(B.down, B.end, bt));
    if (!w.isTube) { this.boltR.obj = N.socket_boltGrab || N.BoltHandle; this.boltR.weight = r; this._set('R', this.boltR, r > 0.001); }
    const K = w.isBolt ? M : w.isTube ? R : F, L = w.isBolt ? 1 : w.def.reload, t = w.state === 'reload' ? w.t / L : -1; let l = 0;
    if (t >= 0 && w.isTube) l = this._rocket(t, K); else if (t >= 0) {
      const back = w.isBolt ? M.end + 0.1 : K.grab, grab = !w.isBolt && w.needBolt; l = smoothstep(0, K.reach, t) * (1 - smoothstep(K.tap, back, t)); const rifle = P.rifle, hips = P.human?.rig?.bones?.hips; rifle.updateWorldMatrix(true, false); const rest = N.Magazine?.userData.rest;
      if (rest) { // frame origin = magazine origin
        const base = N.Magazine.parent && N.Magazine.parent !== rifle ? N.Magazine.parent : rifle; base.updateWorldMatrix(true, false); _m.compose(rest.p, rest.q, _s.set(1, 1, 1)).premultiply(base.matrixWorld); _m.decompose(_a, _qa, _s); _b.copy(_a); _qb.copy(_qa); const prone = P.stance === 'prone';
        if (hips) { hips.updateWorldMatrix(true, false); _b.set(0.20, 0.06, prone ? 0.10 : 0.08).applyMatrix4(hips.matrixWorld); hips.getWorldQuaternion(_qb); _q.setFromAxisAngle(_p.set(1, 0, 0), prone ? -0.9 : -0.35); _qb.multiply(_q); }
        const u = w.isBolt ? 1 : 1 / L, away = smoothstep(K.reach, K.stow, t) * (1 - smoothstep(K.pouch, K.up, t)), drop = Math.max(smoothstep(K.reach, K.out, t) * (1 - smoothstep(K.up, K.seat, t)), 0), tap = t > K.seat ? Math.exp(-(((t - K.tap) / (0.05 * u)) ** 2)) - 0.7 * smoothstep(K.seat, K.seat + 0.07 * u, t) * (1 - smoothstep(K.tap - 0.06 * u, K.tap, t)) : 0;
        _p.set(0.015, -0.085 * drop + 0.012 * tap, 0.02 * drop).applyQuaternion(_qa); this.frame.position.copy(_a).add(_p).lerp(_p.copy(_b), away); const arc = Math.sin(Math.PI * clamp(away)) * 0.07; _p.set(1, 0, 0).applyQuaternion(_qa); this.frame.position.addScaledVector(_p, arc);
        this.frame.quaternion.copy(_qa); _q.setFromAxisAngle(_p.set(1, 0, 0), 0.32 * drop * (1 - away)); this.frame.quaternion.multiply(_q).slerp(_qb, away); this.frame.updateMatrixWorld(true);
      }
      const g = N.socket_charge || N.ChargingHandle; if (grab && g && t > K.tap) { const c = smoothstep(K.tap, K.grab - 0.01, t) * (1 - smoothstep(K.rel + 0.02, K.end, t)); this.chargeL.obj = g; this.chargeL.weight = Math.max(0.01, c); this._set('L', this.chargeL, c > 0.002); return; }
    }
    const vl = P.vaulting; if (vl && l <= 0.001) { this.wall ||= { obj: null, pos: V(0, 0, 0), weight: 0, pose: 'flat', rate: 40 }; this.wall.pos.set(vl.hx, vl.top + 0.01, vl.hz); this.wall.weight = Math.max(0.01, smoothstep(0, 0.12, vl.t) * (1 - smoothstep(0.55, 0.78, vl.t / vl.T))); this._set('L', this.wall, true); }
    else if (!w.isTube) { this.magL.pos.copy(N.socket_magGrab?.userData.rest?.p || _p.set(0, -0.025, 0)); this.magL.weight = l; this._set('L', this.magL, l > 0.001); } else this._set('L', null, false);
  }
  /** A fresh rocket comes over the right shoulder, goes in from the front and is turned home. */
  _rocket(t, K) {
    const P = this.ctx.player, N = P.nodes, s = N.socket_rocket || N.Rocket, chest = P.human?.rig?.bones?.upperChest; if (!s) return 0; s.updateWorldMatrix(true, false); s.matrixWorld.decompose(_a, _qa, _s); _b.copy(_a); _qb.copy(_qa); if (chest) { chest.updateWorldMatrix(true, false); _b.set(-0.16, 0.12, -0.26).applyMatrix4(chest.matrixWorld); chest.getWorldQuaternion(_qb); _q.setFromAxisAngle(_p.set(1, 0, 0), -1.35); _qb.multiply(_q); }
    const out = 1 - smoothstep(K.pouch, K.up, t), ahead = 0.34 * (1 - smoothstep(K.up, K.seat, t)), twist = 0.9 * smoothstep(K.slide, K.tap, t); _p.set(0, 0, ahead).applyQuaternion(_qa).add(_a); const mid = Math.sin(Math.PI * out); this.frame.position.copy(_p).lerp(_b, out); _p.set(-0.26, 0.10, 0.05).applyQuaternion(_qa); this.frame.position.addScaledVector(_p, mid);
    this.frame.quaternion.copy(_qa).multiply(_q.setFromAxisAngle(_p.set(0, 0, 1), twist)).slerp(_qb, out); this.frame.updateMatrixWorld(true); const w = smoothstep(0, K.reach, t) * (1 - smoothstep(K.tap, K.end, t)); this.rocketR.weight = Math.max(0.01, w); this._set('R', this.rocketR, w > 0.002); return 0;
  }
}
void lerp; void _p;
