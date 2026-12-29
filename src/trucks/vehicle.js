import * as THREE from 'three';
import { LAYER } from '../physics/physics.js';
/** Jolt wheeled vehicle: soft, long-travel, badly damped old suspension. Wheels in order FL FR RL RR (L = +X). */
export class Vehicle {
  constructor(ctx, spec, pos, quat, root) {
    const P = ctx.physics, J = P.Jolt; this.ctx = ctx; this.spec = spec; this.P = P; this.J = J;
    // hull: lower body + cab. Kept clear of the ground so the suspension does the work.
    const h = spec.half - 0.03, y0 = spec.floor - 0.02, y1 = spec.belt, zc0 = spec.cab[0], zc1 = spec.cab[1];
    const box = (x, ya, yb, za, zb, c = 0.1) => { const a = []; for (const sx of [-1, 1]) for (const [y, dx] of [[ya, c], [ya + c, 0], [yb - c * 0.5, 0], [yb, c]]) for (const [z, dz] of [[za, c], [zb, -c]]) { a.push(sx * (x - dx), y, z + (y === ya || y === yb ? dz : 0)); } return new Float32Array(a); };
    const lower = P.convex(box(h, y0, y1, spec.rear + 0.05, spec.front - 0.05, 0.12)), cab = P.convex(box(h - 0.12, y1 - 0.1, spec.roof, zc1, zc0 - (spec.id === 4 ? 0.1 : 0.45), 0.12));
    const cs = new J.StaticCompoundShapeSettings(), z3 = P.v3(0, 0, 0), q1 = P.q4();
    cs.AddShapeShape(z3, q1, lower, 0); cs.AddShapeShape(z3, q1, cab, 0);
    const comp = cs.Create().Get(); comp.AddRef(); const c0 = comp.GetCenterOfMass();
    const off = P.v3(spec.com[0] - c0.GetX(), spec.com[1] - c0.GetY(), spec.com[2] - c0.GetZ());
    const shape = new J.OffsetCenterOfMassShape(comp, off); J.destroy(off); J.destroy(cs);
    this.body = P.addBody({ shape, pos, quat, layer: LAYER.VEHICLE, mass: spec.mass, friction: 0.55, restitution: 0.05, linDamp: 0.02, angDamp: 0.08, allowSleep: false, mesh: root });
    this.id = this.body.GetID();
    // --- wheels
    const vs = new J.VehicleConstraintSettings(); vs.mMaxPitchRollAngle = 1.15; vs.mWheels.clear();
    const g = 9.81, wb = spec.zf - spec.zr, fF = (spec.com[2] - spec.zr) / wb; // front share
    this.w = []; this.static = [];
    for (let i = 0; i < 4; i++) {
      const front = i < 2, left = i % 2 === 0, s = new J.WheelSettingsWV();
      const load = spec.mass * g * (front ? fF : 1 - fF) / 2, f = spec.freq[front ? 0 : 1], k = (load / g) * (2 * Math.PI * f) ** 2, cr = 2 * spec.damp * Math.sqrt(k * load / g);
      const sag = load / k, bump = 0.115, droop = Math.min(0.13, sag), x = (front ? spec.track : spec.trackR) / 2 * (left ? 1 : -1), z = front ? spec.zf : spec.zr;
      // static length L0 puts the hub at y = R
      const L0 = 0.3, max = L0 + droop, min = L0 - bump; // preload so that the spring carries the load exactly at L0
      const pre = sag - (max - L0);
      const v = P.v3(x, spec.R + L0, z); s.mPosition = v; v.Set(0, -1, 0); s.mSuspensionDirection = v; v.Set(0, 1, 0); s.mSteeringAxis = v; s.mWheelUp = v; v.Set(0, 0, 1); s.mWheelForward = v; J.destroy(v);
      s.mSuspensionMinLength = min; s.mSuspensionMaxLength = max; s.mSuspensionPreloadLength = pre;
      const sp = s.mSuspensionSpring; sp.mMode = J.ESpringMode_StiffnessAndDamping; sp.mStiffness = k; sp.mDamping = cr;
      s.mRadius = spec.R; s.mWidth = spec.Wt; s.mInertia = 1.6; s.mAngularDamping = 0.25;
      s.mMaxSteerAngle = front ? 0.58 : 0; s.mMaxBrakeTorque = front ? 2600 : 1700; s.mMaxHandBrakeTorque = front ? 0 : 5200;
      vs.mWheels.push_back(s);
      this.w.push({ i, front, left, x, z, y0: spec.R + L0, L0, len: L0, plen: L0, rot: 0, prot: 0, steer: 0, psteer: 0, contact: false, cp: new THREE.Vector3(), flat: 0, R: spec.R, set: null, slip: 0, lift: 0 });
    }
    const wc = new J.WheeledVehicleControllerSettings();
    wc.mEngine.mMaxTorque = 420; wc.mEngine.mMinRPM = 700; wc.mEngine.mMaxRPM = 4200; wc.mEngine.mInertia = 0.6;
    const T = wc.mTransmission; T.mMode = J.ETransmissionMode_Auto; T.mGearRatios.clear(); for (const r of [3.6, 2.2, 1.45, 1.0]) T.mGearRatios.push_back(r); T.mSwitchTime = 0.35; T.mClutchReleaseTime = 0.3; T.mShiftUpRPM = 2700; T.mShiftDownRPM = 1300; T.mClutchStrength = 8;
    wc.mDifferentials.clear();
    const awd = true; for (const [l, r, share] of awd ? [[0, 1, 0.35], [2, 3, 0.65]] : [[2, 3, 1]]) { const d = new J.VehicleDifferentialSettings(); d.mLeftWheel = l; d.mRightWheel = r; d.mDifferentialRatio = 4.1; d.mEngineTorqueRatio = share; d.mLimitedSlipRatio = 1.6; wc.mDifferentials.push_back(d); J.destroy(d); }
    vs.mAntiRollBars.clear(); const ab = new J.VehicleAntiRollBar(); ab.mLeftWheel = 0; ab.mRightWheel = 1; ab.mStiffness = 3500; vs.mAntiRollBars.push_back(ab); J.destroy(ab);
    vs.mController = wc;
    this.con = new J.VehicleConstraint(this.body, vs); this.con.AddRef?.();
    const tester = new J.VehicleCollisionTesterCastCylinder(LAYER.SMALL, 0.2); this.con.SetVehicleCollisionTester(tester);
    P.system.AddConstraint(this.con); this.step = new J.VehicleConstraintStepListener(this.con); P.system.AddStepListener(this.step);
    this.ctl = J.castObject(this.con.GetController(), J.WheeledVehicleController);
    this.eng = this.ctl.GetEngine();
    for (const w of this.w) { w.j = J.castObject(this.con.GetWheel(w.i), J.WheelWV); w.set = w.j.GetSettings(); }
    this.pos = new THREE.Vector3(); this.quat = new THREE.Quaternion(); this.vel = new THREE.Vector3(); this.ang = new THREE.Vector3(); this.fwd = new THREE.Vector3(); this.up = new THREE.Vector3();
    this.speed = 0; this.acc = new THREE.Vector3(); this.pv = new THREE.Vector3(); this.steerCmd = 0; this.throttle = 0; this.brake = 0; this.hand = 0; this.read(1 / 60);
  }
  read(dt) {
    const b = this.body, p = b.GetPosition(), q = b.GetRotation(); this.pos.set(p.GetX(), p.GetY(), p.GetZ()); this.quat.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW());
    const v = b.GetLinearVelocity(); this.pv.copy(this.vel); this.vel.set(v.GetX(), v.GetY(), v.GetZ()); const a = b.GetAngularVelocity(); this.ang.set(a.GetX(), a.GetY(), a.GetZ());
    this.acc.subVectors(this.vel, this.pv).divideScalar(dt); this.fwd.set(0, 0, 1).applyQuaternion(this.quat); this.up.set(0, 1, 0).applyQuaternion(this.quat); this.speed = this.vel.dot(this.fwd);
  }
  /** before each fixed step */
  pre(dt) {
    const r = this.steerCmd, idle = this.throttle > 0.02 ? 700 : 40; if (idle !== this.idle) this.eng.mMinRPM = this.idle = idle; // clutch in
    this.ctl.SetDriverInput(this.throttle, r, this.brake, this.hand);
    for (const w of this.w) if (w.flat > 0) { // dying tyre: radius drops to the bead and lumps once per turn
      const s = this.spec, Rf = s.rim + 0.045; w.R = s.R + (Rf - s.R) * w.flat + 0.012 * w.flat * Math.sin(w.j.GetRotationAngle()) * Math.min(1, Math.abs(this.speed)); w.set.mRadius = w.R;
    }
  }
  post(dt) {
    this.read(dt);
    for (const w of this.w) {
      const j = w.j; w.plen = w.len; w.prot = w.rot; w.psteer = w.steer; w.len = j.GetSuspensionLength(); w.rot = j.GetRotationAngle(); w.steer = j.GetSteerAngle(); w.contact = j.HasContact();
      if (w.rot - w.prot > Math.PI) w.prot += 2 * Math.PI; else if (w.rot - w.prot < -Math.PI) w.prot -= 2 * Math.PI;
      if (w.contact) { const c = j.GetContactPosition(); w.cp.set(c.GetX(), c.GetY(), c.GetZ()); }
    }
  }
  setFlat(i, k) { this.w[i].flat = k; }
  /** put the truck back on its wheels at a pose, at rest or rolling */
  place(pos, quat, speed = 0) {
    const P = this.P, bi = P.bi, q = P.q4(quat); bi.SetPositionAndRotation(this.id, P.setR(pos), q, this.J.EActivation_Activate); this.J.destroy(q);
    const f = new THREE.Vector3(0, 0, 1).applyQuaternion(quat).multiplyScalar(speed); bi.SetLinearVelocity(this.id, P.setV(f)); f.set(0, 0, 0); bi.SetAngularVelocity(this.id, P.setV(f));
    for (const w of this.w) { w.flat = 0; w.R = this.spec.R; w.set.mRadius = w.R; w.j.SetAngularVelocity(speed / w.R); w.j.SetRotationAngle(0); w.j.SetSteerAngle(0); w.len = w.plen = w.L0; w.rot = w.prot = 0; }
    this.ctl.GetEngine().SetCurrentRPM(1200); this.throttle = this.brake = this.steerCmd = this.hand = 0; const e = this.body.__sync; if (e) { e.p0 = null; e.q0 = null; } this.read(1 / 60); this.vel.copy(this.pv); this.acc.set(0, 0, 0);
  }
  rpm() { return this.ctl.GetEngine().GetCurrentRPM(); }
}
