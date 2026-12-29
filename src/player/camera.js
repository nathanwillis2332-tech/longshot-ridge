// Third person camera behind the shoulder (outdoors, in rooms, tight for shooting), the move into the eyepiece, and the last look after a death.
import * as THREE from 'three';
import { T } from '../combat/tuning.js';
import { heightAt } from '../world/height.js';
import { clamp, damp, lerp, smoothstep, noise2 } from '../core/noise.js';
const D = Math.PI / 180, _v = new THREE.Vector3(), _d = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _s = new THREE.Vector3(), _r = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Vector3(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _m = new THREE.Matrix4(), _qt = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0);
const OFF = [[0, 0], [0.75, 0.55], [-0.75, 0.55], [0.75, -0.6], [-0.75, -0.6]], HARD = { rock: 1, wood: 1, metal: 1, glass: 1, sand: 1 };
/** view quaternion for a heading (forward = sin yaw, cos yaw) and pitch */
export const viewQuat = (yaw, pitch, roll, out) => out.setFromEuler(_e.set(pitch, yaw + Math.PI, roll, 'YXZ'));
export class PlayerCamera {
  constructor(ctx, p) { this.ctx = ctx; this.p = p; this.pivot = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.shake = 0; this.punch = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }; this.dead = null; this.reset(); }
  reset() { const p = this.p; this.pivot.copy(p.pos); this.dist = T.cam.dist; this.up = T.cam.up; this.right = T.cam.right; this.free = 9; this.side = 1; this.t = 0; this.bob = 0; this.amp = 0; this.lean = 0; this.lagYaw = this.lagPitch = 0; this.py = p.yaw; this.pp = p.pitch; this.shake = 0; this.roof = 9; this.tight = this.tightW = this.tightT = 0; this.dead = null; for (const k in this.punch) this.punch[k] = 0; this.near = false; }
  /** Distance a small sphere can travel from o along d. */
  sweep(o, d, len, r = T.cam.near) {
    const { ctx } = this; let best = len; _r.crossVectors(d, UP); if (_r.lengthSq() < 1e-4) _r.set(1, 0, 0); _r.normalize(); _u.crossVectors(_r, d);
    for (let i = 0; i < OFF.length; i++) { _q.copy(o).addScaledVector(_r, OFF[i][0] * r).addScaledVector(_u, OFF[i][1] * r); for (const h of ctx.solids?.raycast(_q, d, len + r, false) || []) best = Math.min(best, h.t - r); }
    for (const l of ctx.hit?.list || []) { if (l.name === 'terrain' || l.name === 'solids' || l.name === 'player' || l.name === 'fighter' || l.noCollide) continue; const x = l.raycast(o, d, len + r, 'camera'); for (const h of Array.isArray(x) ? x : x ? [x] : []) if (h.t >= 0 && HARD[h.surface]) best = Math.min(best, h.t - r); }
    return Math.max(0, best);
  }
  update(dt) {
    const { ctx, p } = this, C = T.cam, cam = ctx.camera, view = ctx.combat?.view, k = view ? view.k : 0, ad = view?.a || 0; this.t += dt; if (p.dead) { this._death(dt); return; }
    // --- framing by stance and by what the hands are doing
    const sh = view?.shoulder || 0, R = view?.reloading && k <= 0.3 && ad <= 0, f = p.stance === 'prone' ? C.prone : p.stance === 'kneel' ? C.kneel : p.stance === 'crouch' ? C.crouch : C, sprint = smoothstep(4.0, 6.0, p.speed) * (p.vaulting ? 0 : 1);
    const wantDist = lerp(R ? C.reload.dist : f.dist + 0.35 * sprint, C.shoulder.dist, sh), wantUp = lerp(R ? p.eyeH + 0.38 : f.up, p.eyeH + lerp(0.10, 0.27, this.tight), sh), wantRight = lerp(R ? C.reload.right : f.right, lerp(C.shoulder.right, 0.24, this.tight), sh), rr = sh > 0.05 ? 11 : 4;
    this.dist = damp(this.dist, wantDist, rr, dt); this.up = damp(this.up, wantUp, rr, dt); this.right = damp(this.right, wantRight, rr, dt);
    // --- through a window or past a corner: if the rifle sees out but the camera is looking at the wall beside it, bring the camera in behind the scope
    if (sh > 0.3) { this.tightT -= dt; if (this.tightT <= 0) { this.tightT = 0.12; const c = Math.cos(p.pitch); _d.set(Math.sin(p.yaw) * c, Math.sin(p.pitch), Math.cos(p.yaw) * c); const reach = (o, off) => { let b = 9; for (const h of ctx.solids?.raycast(_q.copy(o).addScaledVector(_r.set(-Math.cos(p.yaw), 0, Math.sin(p.yaw)), off), _d, 9, false) || []) b = Math.min(b, h.t); return b; }; const e = reach(p.eye, 0), w = reach(p.eye, C.shoulder.right); this.tightW = e > 6 && w < 4 ? 1 : e < 5 ? 0 : w > 6 ? 0 : this.tightW; } } else this.tightW = 0;
    this.tight = damp(this.tight, this.tightW || 0, 9, dt);
    // --- follow with a little inertia; vertical is softer so foot-scale bumps vanish
    this.pivot.x = damp(this.pivot.x, p.pos.x, 13 + 14 * sh, dt); this.pivot.z = damp(this.pivot.z, p.pos.z, 13 + 14 * sh, dt); this.pivot.y = damp(this.pivot.y, p.pos.y, 9, dt); if (Math.abs(this.pivot.y - p.pos.y) > 0.9) this.pivot.y = p.pos.y + Math.sign(this.pivot.y - p.pos.y) * 0.9;
    let dy = p.yaw - this.py, dp = p.pitch - this.pp; this.py = p.yaw; this.pp = p.pitch; if (Math.abs(dy) > 1) dy = 0;
    this.lagYaw = clamp(damp(this.lagYaw + dy, 0, 15, dt), -0.2, 0.2); this.lagPitch = clamp(damp(this.lagPitch + dp, 0, 18, dt), -0.15, 0.15); const lag = 1 - sh;
    // --- jog bob, hand-held drift, blows
    this.amp = damp(this.amp, clamp(p.speed / 3.4, 0, 1.6) * (p.stance === 'prone' ? 0.15 : 1) * (1 - 0.7 * sh) * (p.grounded === false || p.vaulting ? 0.2 : 1), 5, dt); this.bob += dt * (p.speed > 0.2 ? 1.05 + 0.13 * p.speed : 0) * Math.PI * 2;
    const st = p.animator?.phase != null && p.speed > 0.3 ? p.animator.phase * Math.PI * 2 : this.bob, up2 = Math.abs(Math.sin(st)), A = this.amp, t = this.t, P = this.punch; this.shake = Math.max(0, this.shake - dt / 0.38); const sk = ctx.settings?.shake ?? 1, q = this.shake * this.shake * sk;
    for (const [x, v] of [['x', 'vx'], ['y', 'vy'], ['r', 'vr']]) { P[v] += (-P[x] * 190 - 13 * P[v]) * Math.min(dt, 0.033); P[x] += P[v] * Math.min(dt, 0.033); }
    const yaw = p.yaw - this.lagYaw * 0.55 * lag + (0.0042 * noise2(t * 0.35, 1.1, 41) + 0.0022 * noise2(t * 1.1, 4.1, 42)) * (1 + A * 0.8) * lag + 0.0024 * A * Math.sin(st) + q * 0.016 * Math.sin(t * 71 + 1) + P.x * sk + (view?.shYaw || 0);
    const pitch = p.pitch - this.lagPitch * 0.5 * lag + (0.0035 * noise2(t * 0.4, 7.7, 43) + 0.0018 * noise2(t * 1.3, 2.7, 44)) * (1 + A) * lag - 0.0035 * A * (up2 - 0.6) + q * 0.026 * Math.sin(t * 83) + P.y * sk + (view ? view.tpKick + (view.shPitch || 0) : 0);
    this.lean = damp(this.lean, clamp(-dy / Math.max(dt, 1e-3) * 0.010, -0.03, 0.03) * lag, 5, dt); const roll = this.lean + 0.0028 * noise2(t * 0.3, 9.1, 45) + 0.0045 * A * Math.sin(st) + q * 0.010 * Math.sin(t * 59 + 2) + P.r * sk;
    viewQuat(yaw, pitch, roll, this.quat);
    // --- head -> over the shoulder -> back along the view, each leg stopped by walls
    const cy = Math.cos(yaw), sy = Math.sin(yaw), S = ctx.solids, roof = S ? S.ceilingAt(this.pivot.x, this.pivot.z, p.pos.y) - p.pos.y - 0.24 : 9; this.roof = roof < this.roof ? roof : damp(this.roof, Math.min(roof, 9), 3, dt);
    _a.set(this.pivot.x, this.pivot.y + Math.min(p.eyeH + 0.06, this.roof), this.pivot.z); _s.set(this.pivot.x - cy * this.right, this.pivot.y + Math.max(0.3, Math.min(this.up, this.roof)) + 0.022 * A * (up2 - 0.6), this.pivot.z + sy * this.right);
    _d.copy(_s).sub(_a); let L = _d.length(); if (L > 1e-3) { _d.multiplyScalar(1 / L); const c = this.sweep(_a, _d, L, 0.18) / L; this.side = c < this.side ? c : damp(this.side, c, 5, dt); _s.copy(_a).addScaledVector(_d, L * this.side); }
    const pk = clamp(pitch, -1.0, 0.8) * 0.85, back = Math.cos(pk); _d.set(-sy * back, -Math.sin(pk), -cy * back).normalize(); const go = this.sweep(_s, _d, this.dist); this.free = go < this.free ? go : damp(this.free, go, 3.6, dt); L = Math.min(this.dist, this.free); this.pos.copy(_s).addScaledVector(_d, L);
    // terrain: never lower than a hand above the ground here or a step ahead (slide in along the ray first, then lift)
    const g = Math.max(heightAt(this.pos.x, this.pos.z), heightAt(this.pos.x + sy * 0.6, this.pos.z + cy * 0.6) - 0.05) + 0.30; if (this.pos.y < g) this.pos.y = Math.min(g, Math.max(this.pos.y, _s.y + 0.5));
    this.near = this.pos.distanceTo(_a) < T.cam.minDist;
    let fov = lerp(C.fov + 2.6 * sprint, C.shoulder.fov, sh) + q * 1.6; if (cam.aspect < 1) fov = 2 * Math.atan(Math.tan(fov * D / 2) * Math.min(1.5, 1.25 / Math.max(0.6, cam.aspect))) / D;
    if (ctx.freeCam) return; let near = 0.08;
    if (view && view.inScope) { cam.position.copy(view.eye); cam.quaternion.copy(view.quat); fov = view.fov; near = 0.4; }
    else {
      cam.position.copy(this.pos); cam.quaternion.copy(this.quat);
      if (k > 0) { // dolly toward the eyepiece past the right shoulder, so the head never fills the lens
        const e = smoothstep(0, 0.9, k), w = e * e * (3 - 2 * e) * 0.35 + e * 0.65, sw = 0.03 + 0.24 * Math.sin(Math.PI * Math.min(1, w)); view.eyepiece(_b); _v.set(-Math.sin(view.yaw) * 0.15 - Math.cos(view.yaw) * sw, 0.03 + 0.05 * (1 - w), -Math.cos(view.yaw) * 0.15 + Math.sin(view.yaw) * sw); _b.add(_v);
        _d.copy(_b).sub(cam.position); L = _d.length(); if (L > 1e-3) cam.position.addScaledVector(_d, w); cam.quaternion.slerp(view.quat, e); fov = lerp(fov, 21, w * w); near = 0.05;
      } else if (ad > 0) { // up to the sights of a rifle: straight into the shooter's eye
        const e = ad * ad * (3 - 2 * ad), sw = 0.16 * Math.sin(Math.PI * e); _d.copy(view.eye); _d.x -= Math.cos(view.yaw) * sw; _d.z += Math.sin(view.yaw) * sw; cam.position.lerp(_d, e); cam.quaternion.slerp(view.quat, e); fov = lerp(fov, view.aimFov, e); near = 0.05;
      }
    }
    this._set(cam, fov, near);
  }
  _set(cam, fov, near) { if (this.ctx.pipeline) near = cam.near; if (Math.abs(cam.fov - fov) > 1e-5 || cam.near !== near) { cam.fov = fov; cam.near = near; cam.updateProjectionMatrix(); } cam.updateMatrixWorld(); } // the pipeline picks near itself
  _death(dt) { // drift back and up a little, keep looking at where he fell
    const { p, ctx } = this, cam = ctx.camera; if (!this.dead) { this.dead = { t: 0, q: this.quat.clone(), from: this.pos.clone(), yaw: p.yaw }; }
    const S = this.dead; S.t += dt; const e = smoothstep(0, 1, Math.min(1, S.t / 1.1)), hip = p.human?.rig?.bones?.hips; if (hip) hip.getWorldPosition(_a); else _a.copy(p.pos); _a.y += 0.25; const slow = 1 - Math.exp(-S.t * 0.7);
    _d.set(-Math.sin(S.yaw) * 0.93 - Math.cos(S.yaw) * 0.3, 0.56 + 0.18 * slow, -Math.cos(S.yaw) * 0.93 + Math.sin(S.yaw) * 0.3).normalize(); const want = 2.7 + 1.5 * slow, L = Math.max(0.5, this.sweep(_a, _d, want)); S.L = S.L == null ? L : Math.min(L, damp(S.L, L, 3, dt)); _b.copy(_a).addScaledVector(_d, S.L); _b.y = Math.max(_b.y, heightAt(_b.x, _b.z) + 0.3);
    this.pos.lerpVectors(S.from, _b, e); _m.lookAt(this.pos, _a, UP); _qt.setFromRotationMatrix(_m); this.quat.copy(S.q).slerp(_qt, e); _qt.setFromAxisAngle(_v.set(0, 0, 1), 0.05 * slow); this.quat.multiply(_qt); if (ctx.freeCam) return; cam.position.copy(this.pos); cam.quaternion.copy(this.quat); this._set(cam, damp(cam.fov, 50, 4, dt), 0.08);
  }
}
