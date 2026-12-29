/*
 Jolt ragdoll for the shared skeleton: 14 capsules, swing-twist ball joints with anatomical limits, hinges in knees, elbows and ankles.
   const r = new Ragdoll(ctx, rig, {velocity, animator, state, hitBone, hitPoint, impulse, tone, scale, group})
 Death by ammunition: pass `strike: {ammo, speed, bone, part, dir, point, style?}` and the AMMO row shapes the fall: push on the struck limb, lift of the whole
 body, turn, how long the muscles still hold, and the style (crumple, fold, stagger, spin, knock, thrown).
 It starts from the exact pose the animator left (and its joint velocities when `animator` and `state` are given), holds a little muscle tone while the
 knees give, goes limp, settles, sleeps and is then frozen (no bodies left). blast() or hit() wake it again.  r.update(dt) writes the bones each frame.
*/
import * as THREE from 'three';
import { REST } from './rig.js';
import { heightAt } from '../world/height.js';
import { AMMO } from '../core/ammo.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, D = Math.PI / 180;
const R = (n) => REST[n];
// name, bone that carries it, from joint, to point (rest space), radius, mass
const PARTS = [['hips', 'hips', null, null, 0.108, 13], ['chest', 'chest', 'spine', 'upperChest', 0.118, 13], ['upper', 'upperChest', null, null, 0.128, 17], ['head', 'head', null, null, 0.092, 5.5]];
for (const s of ['L', 'R']) PARTS.push(['uarm' + s, 'upperArm' + s, 'upperArm' + s, 'foreArm' + s, 0.046, 2.4], ['farm' + s, 'foreArm' + s, 'foreArm' + s, 'middle1' + s, 0.037, 2.2], ['thigh' + s, 'thigh' + s, 'thigh' + s, 'shin' + s, 0.071, 9], ['shin' + s, 'shin' + s, 'shin' + s, 'foot' + s, 0.052, 4], ['foot' + s, 'foot' + s, null, null, 0.042, 1.4]);
const IDX = Object.fromEntries(PARTS.map((p, i) => [p[0], i])), N = PARTS.length, UP = new V3(0, 1, 0);
const special = { hips: [new V3(-0.075, 0.955, 0.0), new V3(0.075, 0.955, 0.0)], upper: [new V3(-0.055, 1.365, 0.004), new V3(0.055, 1.365, 0.004)], head: [new V3(0, 1.645, 0.020), new V3(0, 1.695, 0.012)] };
for (const s of ['L', 'R']) { const a = R('foot' + s), t = R('toesEnd' + s); special['foot' + s] = [new V3(a.x, 0.044, a.z - 0.035), new V3(t.x, 0.042, t.z - 0.03)]; }
const GEO = PARTS.map(([n, bone, a, b, r, m]) => { const p = special[n]?.[0] || R(a).clone(), q = special[n]?.[1] || R(b).clone(); if (n === 'chest') { p.y -= 0.01; } const c = p.clone().add(q).multiplyScalar(0.5), d = q.clone().sub(p), l = d.length(); return { n, bone, r, m, c, q: new Q4().setFromUnitVectors(UP, d.normalize()), hh: Math.max(0.01, l / 2 - (n === 'hips' || n === 'upper' || n === 'head' || n === 'chest' ? 0 : r * 0.55)) }; });
GEO.forEach((g) => { g.qi = g.q.clone().invert(); g.off = g.c.clone().sub(R(g.bone)); }); // offset from the bone joint in bone (= rest) space
// joints: parent, child, pivot, kind, axes. tq = [tone torque, limp torque] in Nm
const v = (x, y, z) => new V3(x, y, z).normalize(); const JOINTS = [
  { a: 'hips', b: 'chest', p: R('spine'), tw: v(0, 1, 0), c: v(0, 1, 0.12), pl: v(1, 0, 0), n: 26, m: 44, t: [-26, 26], tq: [62, 3.0] },
  { a: 'chest', b: 'upper', p: R('upperChest'), tw: v(0, 1, 0), c: v(0, 1, 0.06), pl: v(1, 0, 0), n: 18, m: 26, t: [-24, 24], tq: [50, 2.6] },
  { a: 'upper', b: 'head', p: R('neck'), tw: v(0, 1, 0), c: v(0, 1, 0.05), pl: v(1, 0, 0), n: 38, m: 52, t: [-55, 55], tq: [9, 0.7] },
];
for (const s of ['L', 'R']) { const g = s === 'L' ? 1 : -1, ua = R('foreArm' + s).clone().sub(R('upperArm' + s)).normalize(), ea = new V3().crossVectors(ua, new V3(0, 0, 1)).normalize();
  JOINTS.push({ a: 'upper', b: 'uarm' + s, p: R('upperArm' + s), tw: ua, c: v(0.62 * g, -0.50, 0.60), pl: v(0, 0.6, 0.8), n: 88, m: 88, t: [-85, 85], tq: [10, 0.8] },
    { a: 'uarm' + s, b: 'farm' + s, p: R('foreArm' + s), hinge: ea, lim: [0.03, 2.5], tq: [6, 0.5] },
    { a: 'hips', b: 'thigh' + s, p: R('thigh' + s), tw: v(0.02 * g, -1, 0), c: v(0.20 * g, -0.80, 0.56), pl: v(1, 0, 0), n: 42, m: 74, t: [-34, 34], tq: [34, 1.6] },
    { a: 'thigh' + s, b: 'shin' + s, p: R('shin' + s), hinge: new V3(1, 0, 0), lim: [0.03, 2.5], tq: [16, 1.2], knee: true }, { a: 'shin' + s, b: 'foot' + s, p: R('foot' + s), hinge: new V3(1, 0, 0), lim: [-0.45, 0.75], tq: [8, 0.8] }); }
const PAIRS_OFF = [['hips', 'chest'], ['chest', 'upper'], ['hips', 'upper'], ['upper', 'head'], ['chest', 'head'], ['thighL', 'thighR'], ...['L', 'R'].flatMap((s) => [['upper', 'uarm' + s], ['chest', 'uarm' + s], ['uarm' + s, 'farm' + s], ['hips', 'thigh' + s], ['chest', 'thigh' + s], ['thigh' + s, 'shin' + s], ['shin' + s, 'foot' + s], ['thigh' + s, 'foot' + s], ['head', 'uarm' + s], ['upper', 'farm' + s]])];
const REGION = [['headEnd head neck jaw eye', 'head'], ['upperChest clavicle', 'upper'], ['spine chest', 'chest'], ['hips', 'hips'], ['upperArm', 'uarm'], ['foreArm hand thumb index middle ring pinky', 'farm'], ['thigh', 'thigh'], ['shin', 'shin'], ['foot toes', 'foot']];
export function partForBone(b = 'chest') { const s = /[LR]$/.test(b) && !/^(neck|head)$/.test(b) ? b.slice(-1) : '', k = b.replace(/[LR]$/, '').replace(/Twist|\d|End/g, ''); for (const [l, p] of REGION) if (l.split(' ').includes(k)) return IDX[p + s] ?? IDX[p] ?? 1; return 1; }
let GID = 100; const _p = new V3(), _q = new Q4(), _q2 = new Q4(), _q3 = new Q4(), _v = new V3(), _w = new V3(), _s = new V3();

export class Ragdoll {
  constructor(ctx, rig, o = {}) {
    this.ctx = ctx; this.rig = rig; this.scale = o.scale || rig.root.scale.x || 1; this.o = o; this.t = 0; this.frozen = false; this.dead = false; this.tone = o.tone ?? 1; this.pos = new V3(); this.group = o.group || ++GID; this.settledT = 0;
    this.P0 = GEO.map(() => new V3()); this.Q0 = GEO.map(() => new Q4()); this.P1 = GEO.map(() => new V3()); this.Q1 = GEO.map(() => new Q4()); this.V = GEO.map(() => new V3()); this.W = GEO.map(() => new V3());
    if (o.animator && o.state) { // joint velocities from one more animation step
      const h = 1 / 60; this._read(this.P0, this.Q0); const vel = o.velocity || o.state.vel; if (vel && !o.state.seat) { o.state.pos.x += vel.x * h; o.state.pos.z += vel.z * h; } o.animator.update(h, o.state); this._read(this.P1, this.Q1);
      for (let i = 0; i < N; i++) { this.V[i].subVectors(this.P1[i], this.P0[i]).divideScalar(h).clampLength(0, 9); _q.copy(this.Q0[i]).invert().premultiply(this.Q1[i]); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); const a = 2 * Math.acos(Math.min(1, _q.w)), s = Math.sin(a / 2); this.W[i].set(_q.x, _q.y, _q.z).multiplyScalar(s > 1e-4 ? a / s / h : 0).clampLength(0, 9); if (o.addVelocity) this.V[i].add(o.addVelocity); }
    } else { this._read(this.P1, this.Q1); for (const x of this.V) x.copy(o.velocity || _p.set(0, 0, 0)); }
    this.clav = ['clavicleL', 'clavicleR'].map((n) => rig.bones[n].quaternion.clone()); this._build();
    this.knees = o.knees ?? 1.5; this.toneT = 1.15; this.kneeNm = 48; if (o.strike) this.strike(o.strike); else if (o.impulse) this.hit(o.hitBone, o.impulse, o.hitPoint); this._setTone(1);
    this._pre = () => { for (let i = 0; i < N; i++) { this.P0[i].copy(this.P1[i]); this.Q0[i].copy(this.Q1[i]); } }; this._post = (h) => this._step(h); ctx.physics.preStep.add(this._pre); ctx.physics.postStep.add(this._post);
    this.offBlast = o.ownBlast ? null : ctx.events?.on?.('physics:blast', (e) => this.blastEvent(e)); this.update(0);
  }
  /** Capsule transforms from the current bone pose. */
  _read(P, Q) { this.rig.root.updateWorldMatrix(true, true); GEO.forEach((g, i) => { const b = this.rig.bones[g.bone]; b.matrixWorld.decompose(_p, _q, _s); P[i].copy(g.off).multiplyScalar(this.scale).applyQuaternion(_q).add(_p); Q[i].copy(_q).multiply(g.q); }); }
  _build() {
    const PH = this.ctx.physics, J = PH.Jolt, sc = this.scale; this.bodies = []; this.cons = [];
    this.filter = Ragdoll.filter ||= (() => { const f = new J.GroupFilterTable(N); for (const [a, b] of PAIRS_OFF) f.DisableCollision(IDX[a], IDX[b]); f.AddRef?.(); return f; })();
    GEO.forEach((g, i) => { const b = PH.addBody({ shape: PH.capsule(g.hh * sc, g.r * sc), pos: this.P1[i], quat: this.Q1[i], layer: PH.LAYER.RAGDOLL, mass: g.m * sc ** 3, friction: 0.85, restitution: 0.02, linDamp: 0.12, angDamp: 0.55, vel: this.V[i], angVel: this.W[i] }); b.__dead = false; /* emscripten reuses wrapper objects for recycled addresses */ const cg = b.GetCollisionGroup(); cg.SetGroupFilter(this.filter); cg.SetGroupID(this.group); cg.SetSubGroupID(i); this.bodies.push(b); this.P0[i].copy(this.P1[i]); this.Q0[i].copy(this.Q1[i]); });
    const setV = (t, x) => t.Set(x.x, x.y, x.z), loc = (x, g) => _v.copy(x).applyQuaternion(g.qi), pt = (x, g) => _v.copy(x).sub(g.c).applyQuaternion(g.qi).multiplyScalar(sc);
    for (const j of JOINTS) {
      const A = GEO[IDX[j.a]], B = GEO[IDX[j.b]]; let s, c;
      if (j.hinge) { s = new J.HingeConstraintSettings(); s.mSpace = J.EConstraintSpace_LocalToBodyCOM; setV(s.mPoint1, pt(j.p, A)); setV(s.mPoint2, pt(j.p, B)); setV(s.mHingeAxis1, loc(j.hinge, A)); setV(s.mHingeAxis2, loc(j.hinge, B)); _w.set(j.hinge.y, j.hinge.z, j.hinge.x).cross(j.hinge).normalize(); setV(s.mNormalAxis1, loc(_w, A)); setV(s.mNormalAxis2, loc(_w, B)); s.mLimitsMin = j.lim[0]; s.mLimitsMax = j.lim[1]; s.mMaxFrictionTorque = j.tq[0];
        if (j.knee) { s.mMotorSettings.mMinTorqueLimit = -52; s.mMotorSettings.mMaxTorqueLimit = 52; s.mMotorSettings.mSpringSettings.mFrequency = 2.6; s.mMotorSettings.mSpringSettings.mDamping = 1; } }
      else { s = new J.SwingTwistConstraintSettings(); s.mSpace = J.EConstraintSpace_LocalToBodyCOM; setV(s.mPosition1, pt(j.p, A)); setV(s.mPosition2, pt(j.p, B)); setV(s.mTwistAxis1, loc(j.c, A)); setV(s.mTwistAxis2, loc(j.tw, B));
        _w.copy(j.pl).addScaledVector(j.c, -j.pl.dot(j.c)).normalize(); setV(s.mPlaneAxis1, loc(_w, A)); _q3.setFromUnitVectors(j.c, j.tw); _w.applyQuaternion(_q3); setV(s.mPlaneAxis2, loc(_w, B)); s.mNormalHalfConeAngle = j.n * D; s.mPlaneHalfConeAngle = j.m * D; s.mTwistMinAngle = j.t[0] * D; s.mTwistMaxAngle = j.t[1] * D; s.mMaxFrictionTorque = j.tq[0]; }
      c = s.Create(this.bodies[IDX[j.a]], this.bodies[IDX[j.b]]); J.destroy(s); PH.system.AddConstraint(c); const cc = J.castObject(c, j.hinge ? J.HingeConstraint : J.SwingTwistConstraint); this.cons.push({ c, cc, j });
    }
    this.kneeOn = false; this.toneNow = 1; this.frozen = false; this.settledT = 0;
  }
  _setTone(k) { if (Math.abs(k - this.toneNow) < 0.03 && k > 0) return; this.toneNow = k; for (const { cc, j } of this.cons) cc.SetMaxFrictionTorque(j.tq[1] + (j.tq[0] - j.tq[1]) * k * this.tone); }
  _step(h) {
    if (this.frozen || this.dead) return; this.t += h; const J = this.ctx.physics.Jolt; let active = false, vmax = 0; const early = this.t < 0.5;
    if (this.t < 0.05 && !this.kneeOn && this.knees > 0) { this.kneeOn = true; for (const { cc, j } of this.cons) if (j.knee && (!this.kneeSide || j.a.endsWith(this.kneeSide))) { cc.SetTargetAngle(this.knees); cc.SetMotorState(J.EMotorState_Position); } }
    if (this.kneeOn && this.t > 0.42) { this.kneeOn = false; this.knees = 0; for (const { cc, j } of this.cons) if (j.knee) cc.SetMotorState(J.EMotorState_Off); }
    const k = this.toneT <= 0.01 ? 0 : 1 - Math.min(1, Math.max(0, (this.t - this.toneT * 0.15) / this.toneT)); this._setTone(k * k * (3 - 2 * k));
    for (let i = 0; i < N; i++) {
      const b = this.bodies[i], p = b.GetPosition(), q = b.GetRotation(); this.P1[i].set(p.GetX(), p.GetY(), p.GetZ()); this.Q1[i].set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); if (b.IsActive()) active = true;
      const v = b.GetLinearVelocity(), x = v.GetX(), y = v.GetY(), z = v.GetZ(), l = Math.hypot(x, y, z); vmax = Math.max(vmax, l); if (l > 15) { b.SetLinearVelocity(this.ctx.physics.setV(_p.set(x, y, z).multiplyScalar(15 / l))); }
      const w = b.GetAngularVelocity(), wl = Math.hypot(w.GetX(), w.GetY(), w.GetZ()), wm = early ? 14 : 18; if (wl > wm) b.SetAngularVelocity(this.ctx.physics.setV(_p.set(w.GetX(), w.GetY(), w.GetZ()).multiplyScalar(wm / wl)));
      const g = heightAt(this.P1[i].x, this.P1[i].z); if (this.P1[i].y < g - 0.05) { this.P1[i].y = g + GEO[i].r; this.ctx.physics.bi.SetPosition(b.GetID(), this.ctx.physics.setR(this.P1[i]), J.EActivation_Activate); b.SetLinearVelocity(this.ctx.physics.setV(_p.set(0, 0, 0))); }
    }
    if (vmax < 0.07 && this.t > 1.2) this.settledT += h; else this.settledT = Math.max(0, this.settledT - h * 0.5);
    if (((!active && this.t > 1) || this.settledT > 0.9 || this.t > 10) && !this.o.keep && this._grounded()) this._freeze();
  }
  _grounded() { const p = this.P1[0]; return p.y - heightAt(p.x, p.z) < 0.45 || this.t > 14 || !!this.o.freezeAnywhere || this.ctx.solids?.floorAt?.(p.x, p.z, p.y) > p.y - 0.5; }
  _freeze() { this._destroy(); this.frozen = true; for (let i = 0; i < N; i++) { this.P0[i].copy(this.P1[i]); this.Q0[i].copy(this.Q1[i]); } this.o.onSettled?.(this); }
  _destroy() { const PH = this.ctx.physics; for (const { c } of this.cons) PH.system.RemoveConstraint(c); for (const b of this.bodies) PH.remove(b); this.cons = []; this.bodies = []; }
  wake() { if (!this.frozen || this.dead) return; for (let i = 0; i < N; i++) { this.V[i].set(0, 0, 0); this.W[i].set(0, 0, 0); } this.knees = 0; this.t = 1; this._build(); this._setTone(0); }
  /** Bullet push. impulse in N s, point in world space (optional). */
  hit(bone, impulse, point) { if (this.dead) return; this.wake(); const i = partForBone(bone), PH = this.ctx.physics; _p.copy(impulse); const m = GEO[i].m * 7; if (_p.length() > m) _p.setLength(m); if (point && point.distanceTo(this.P1[i]) < 0.45) PH.impulse(this.bodies[i], _p, point); else PH.impulse(this.bodies[i], _p); _p.multiplyScalar(0.35); const n = i === IDX.head ? IDX.upper : i === IDX.upper ? IDX.chest : IDX.upper; PH.impulse(this.bodies[n], _p); }
  _addV(i, dv) { const PH = this.ctx.physics, g = GEO[i]; _s.copy(dv).multiplyScalar(g.m * this.scale ** 3); PH.impulse(this.bodies[i], _s); }
  /** Apply the terminal effect of one round. Speeds stay physical: the struck part gets `push`, the whole body only a fraction of it. */
  strike({ ammo = '.338', speed, bone = 'upperChest', part = 'torso', dir, point, style, rng = Math.random }) {
    const a = AMMO[ammo] || AMMO['.338'], e = speed && a.v ? Math.min(1.1, Math.max(0.3, speed / a.v)) : 1, push = (a.push || 3) * e, st = style || (part === 'head' ? 'crumple' : part === 'leg' ? 'crumple' : a.death), d = _w.copy(dir).normalize().clone(), hd = new V3(d.x, 0, d.z).normalize(), I0 = partForBone(bone), dv = new V3();
    this.style = st; this.toneT = part === 'head' ? 0 : (a.tone ?? 0.4) * (st === 'crumple' ? 1.5 : 1.2); this.kneeSide = null; const V0 = this.V[0].length(); // running: momentum is already in the bodies
    // struck part and what hangs on it
    const m = Math.min(push, 9) * (part === 'head' ? 0.75 : 1); dv.copy(d).multiplyScalar(m); this._addV(I0, dv); for (const j of JOINTS) { const x = IDX[j.a] === I0 ? IDX[j.b] : IDX[j.b] === I0 ? IDX[j.a] : -1; if (x >= 0) this._addV(x, dv.copy(d).multiplyScalar(m * 0.22)); }
    // whole body: a little along the shot, a little up
    const lift = (a.lift || 0) * e * (part === 'torso' ? 1 : 0.4); if (lift > 0) for (let i = 0; i < N; i++) { const leg = i >= IDX.thighL && /thigh|shin|foot/.test(GEO[i].n) ? 0.55 : 1; this._addV(i, dv.copy(hd).multiplyScalar(Math.min(lift, 1.6) * 0.6 * leg).setY(Math.min(lift, 1.6) * 0.32)); }
    // turn about the vertical: which side of the spine was hit decides the way
    let side = 0; if (point) { _p.subVectors(point, this.P1[IDX.upper]); side = hd.x * _p.z - hd.z * _p.x; } const sg = Math.abs(side) > 0.02 ? -Math.sign(side) : rng() < 0.5 ? 1 : -1, om = (a.spin || 0) * e * (st === 'spin' ? 1.35 : 0.5) * (part === 'arm' ? 1.3 : 1); this._turn(new V3(0, sg * om, 0), 1);
    switch (st) {
      case 'crumple': { const k = part === 'head' ? 0.35 : 1; this._addV(IDX.hips, dv.copy(hd).multiplyScalar(0.7 * k)); this._addV(IDX.upper, dv.copy(hd).multiplyScalar(-1.9 * k)); this._addV(IDX.head, dv.copy(hd).multiplyScalar(-1.8 * k)); } this.knees = part === 'leg' ? 1.9 : 1.7; this.kneeNm = 55; if (part === 'leg') this.kneeSide = /R$/.test(bone) ? 'R' : 'L'; break;
      case 'fold': this.knees = 1.0; for (const [n, k] of [['hips', 1.5], ['chest', 0.2], ['upper', -2.9], ['head', -3.4], ['uarmL', -2.2], ['uarmR', -2.2]]) this._addV(IDX[n], dv.copy(hd).multiplyScalar(k * Math.min(1.1, push * 0.4)).setY(n === 'hips' ? 0.2 : -0.6)); for (const s of ['L', 'R']) this._addV(IDX['shin' + s], dv.copy(hd).multiplyScalar(0.8)); this.toneT = Math.max(this.toneT, 0.55); break;
      case 'stagger': this.knees = 0.9; break;
      case 'spin': this.knees = 0.8; this.kneeSide = sg > 0 ? 'L' : 'R'; break;
      case 'knock': this.knees = 0; for (let i = 0; i < N; i++) { const up = i <= IDX.head || /arm/.test(GEO[i].n) ? 1 : /thigh/.test(GEO[i].n) ? 0.65 : 0.2; this._addV(i, dv.copy(hd).multiplyScalar(Math.min(push, 8) * 0.13 * up).setY(-0.25 * (1 - up))); } break;
      default: this.knees = 0;
    }
    if (V0 > 2) this.knees = Math.min(this.knees, 0.7); this.hitDone = true;
  }
  /** Add a rigid rotation (rad/s, world axis) to the whole body about its middle. */
  _turn(w, k = 1) { _p.copy(this.P1[0]).add(this.P1[IDX.upper]).multiplyScalar(0.5); const c = _p.clone(), dv = new V3(); for (let i = 0; i < N; i++) { dv.subVectors(this.P1[i], c); this._addV(i, dv.crossVectors(w, dv).multiplyScalar(k)); } }
  /** physics:blast {center|pos, radius, strength, up} or {pos, ammo} */
  blastEvent(e) { const c = e.center || e.pos; if (!c) return; const a = e.ammo && AMMO[e.ammo]; this.blast(c, e.radius || a?.blastR || 9, e.strength || a?.blast || 8, e.up ?? 0.45); }
  /** strength = peak speed change (m/s) at the centre. */
  blast(center, radius, strength, up = 0.5) {
    if (this.dead || !center) return; _w.copy(center); if (this.P1[0].distanceTo(_w) > radius + 1) return; this.wake(); const PH = this.ctx.physics;
    for (let i = 0; i < N; i++) { _p.subVectors(this.P1[i], _w); const d = Math.max(0.6, _p.length()); if (d > radius) continue; const k = (1 - d / radius) ** 1.2 * Math.min(9.5, strength); _p.normalize(); _p.y += up; _p.normalize().multiplyScalar(k * GEO[i].m * this.scale ** 3 * (0.92 + 0.16 * ((i * 37 % 11) / 11))); PH.impulse(this.bodies[i], _p); } if (!this.hitDone) { _p.subVectors(this.P1[0], _w).setY(0); const d = _p.length(); if (d < radius) { _p.normalize(); const k = (1 - d / radius) * Math.min(4.2, strength * 0.42) * (((this.group * 7) % 5) / 5 * 0.7 + 0.6); this._turn(new V3(_p.z, (((this.group * 13) % 7) / 7 - 0.5) * 1.2, -_p.x).multiplyScalar(k)); } } this.toneT = 0.25; this.knees = 0; this.t = Math.max(this.t, 0.06); this.settledT = 0;
  }
  /** Write the pose into the rig (call in lateUpdate). */
  update() {
    const A = this.frozen ? 1 : this.ctx.physics.alpha ?? 1; if (this.frozen && this.written) return; const G = (this.gq ||= GEO.map(() => new Q4())), b = this.rig.bones, sc = this.scale;
    for (let i = 0; i < N; i++) G[i].copy(this.Q0[i]).slerp(this.Q1[i], A).multiply(GEO[i].qi); // global bone rotations
    _p.lerpVectors(this.P0[0], this.P1[0], A); _v.copy(GEO[0].off).multiplyScalar(sc).applyQuaternion(G[0]); _p.sub(_v); // hips joint
    const r = this.rig.root; r.quaternion.identity(); r.position.set(_p.x, _p.y - 0.12 * sc, _p.z); r.scale.setScalar(sc); b.hips.position.set(0, 0.12, 0); b.hips.quaternion.copy(G[0]); this.pos.copy(_p);
    const loc = (bone, parentQ, q) => bone.quaternion.copy(parentQ).invert().multiply(q); _q.copy(G[0]).slerp(G[IDX.chest], 0.5); loc(b.spine, G[0], _q); loc(b.chest, _q, G[IDX.chest]); loc(b.upperChest, G[IDX.chest], G[IDX.upper]); _q.copy(G[IDX.upper]).slerp(G[IDX.head], 0.5); loc(b.neck, G[IDX.upper], _q); loc(b.head, _q, G[IDX.head]);
    for (let k = 0; k < 2; k++) { const s = k ? 'R' : 'L'; const cl = b['clavicle' + s].quaternion.copy(this.clav[k]); if (this.t > 0) this.clav[k].slerp(_q3.set(0, 0, 0, 1), 0.04); _q2.copy(G[IDX.upper]).multiply(cl); const ua = G[IDX['uarm' + s]], fa = G[IDX['farm' + s]]; loc(b['upperArm' + s], _q2, ua); b['upperArmTwist' + s].quaternion.identity(); loc(b['foreArm' + s], ua, fa); b['foreArmTwist' + s].quaternion.identity(); const h = b['hand' + s].quaternion; h.slerp(_q3.set(0, 0, 0, 1), 0.08);
      loc(b['thigh' + s], G[0], G[IDX['thigh' + s]]); loc(b['shin' + s], G[IDX['thigh' + s]], G[IDX['shin' + s]]); loc(b['foot' + s], G[IDX['shin' + s]], G[IDX['foot' + s]]); b['toes' + s].quaternion.slerp(_q3.set(0, 0, 0, 1), 0.1); }
    b.jaw.quaternion.setFromAxisAngle(_v.set(1, 0, 0), 0.14); this.written = this.frozen;
  }
  /** Largest joint gap in metres (tests). */
  stretch() { let m = 0; for (const j of JOINTS) { const f = (g, i) => _p.copy(j.p).sub(g.c).applyQuaternion(g.qi).multiplyScalar(this.scale).applyQuaternion(this.Q1[i]).add(this.P1[i]).clone(); m = Math.max(m, f(GEO[IDX[j.a]], IDX[j.a]).distanceTo(f(GEO[IDX[j.b]], IDX[j.b]))); } return m; }
  /** World pose for handing the body back to the animator (stunned, gets up again). */
  capture() { this.rig.root.updateWorldMatrix(true, true); const b = this.rig.bones, o = { q: this.rig.list.map((x) => x.quaternion.clone()), hp: new V3(), hq: new Q4() }; b.hips.matrixWorld.decompose(o.hp, o.hq, _s); _v.set(0, 1, 0).applyQuaternion(o.hq); o.yaw = Math.atan2(_v.x, _v.z); _v.set(0, 0, 1).applyQuaternion(o.hq); o.faceUp = _v.y > 0; return o; }
  dispose() { if (this.dead) return; if (!this.frozen) this._destroy(); this.dead = true; this.offBlast?.(); this.ctx.physics.preStep.delete(this._pre); this.ctx.physics.postStep.delete(this._post); }
}
export default Ragdoll;
