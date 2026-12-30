/*
 Procedural full-body animator, shared by the player and the fighters.
   const a = new Animator(ctx, rig, {seed, scale, style, who, rightHanded});  a.update(dt, s)
 s: {pos, yaw, vel, stance, aim, aimDir, look, fatigue, breath, weapon, weaponHold, seat, platformVel, ground, peek, limp, grips}
 Pipeline per frame: stance pose (keyed) -> gait / idle / breathing / springs / actions -> feet locked in the world -> pelvis reach -> spine -> legs IK ->
 weapon (seated in the shoulder) -> head to the stock -> arms IK to the sockets -> fingers. Everything is solved in root space (metres of a 1.78 m body).
*/
import * as THREE from 'three';
import { REST } from './rig.js';
import { heightAt, surfaceAt } from '../world/height.js';
import { makeRng, noise2 } from '../core/noise.js';
import { D, clamp, clamp01, lerp, ss, s5, damp, wrapPi, frac, eul, basisXY, twoBone, poleForHeight, twistOf, partial, limitAngle, angleOf, Spring, Follow, softplus } from './motion/mx.js';
import { gaitParams, swingFK, stancePitch } from './motion/gait.js';
import { I, N as PN, POSE, HOLDS, transition, evalPath, mixPose } from './motion/poses.js';
import { FINGER_POSES, applyFingers, handQuat, palmPoint, GRIPS, PALM } from './motion/hands.js';
import { ACTIONS } from './motion/actions.js';
import { mode } from '../core/mode.js';

const V3 = THREE.Vector3, Q4 = THREE.Quaternion;
const off = (b, p) => new V3().subVectors(REST[b], REST[p]);
// ---- constant skeleton data
const O = { spine: off('spine', 'hips'), chest: off('chest', 'spine'), upper: off('upperChest', 'chest'), neck: off('neck', 'upperChest'), head: off('head', 'neck'), eyeR: off('eyeR', 'head'), eyeL: off('eyeL', 'head'), jaw: off('jaw', 'head') };
const SIDE = [0, 1].map((i) => {
  const s = i ? 'R' : 'L', o = { s, sg: i ? -1 : 1, thigh: off('thigh' + s, 'hips'), shin: off('shin' + s, 'thigh' + s), foot: off('foot' + s, 'shin' + s), toes: off('toes' + s, 'foot' + s),
    clav: off('clavicle' + s, 'upperChest'), upperArm: off('upperArm' + s, 'clavicle' + s), foreArm: off('foreArm' + s, 'upperArm' + s), hand: off('hand' + s, 'foreArm' + s) };
  const F = new V3(0, 0, 1), B = new V3(0, 0, -1);
  o.l1 = o.shin.length(); o.l2 = o.foot.length(); o.a1 = o.foreArm.length(); o.a2 = o.hand.length();
  o.rThigh = basisXY(new Q4(), o.shin, F).invert(); o.rShin = basisXY(new Q4(), o.foot, F).invert(); o.rUp = basisXY(new Q4(), o.foreArm, B).invert(); o.rFore = basisXY(new Q4(), o.hand, B).invert();
  o.upAx = o.foreArm.clone().normalize(); o.foreAx = o.hand.clone().normalize(); o.elbowAx = new V3().crossVectors(o.upAx, F).normalize(); // + bends the forearm forward
  return o;
});
const ANKLE = 0.085, HEEL = new V3(0, -ANKLE, -0.052), BALL = [SIDE[0].toes.clone(), SIDE[1].toes.clone()], TOE_MAX = 66 * D; // the toe joint is the pivot of push-off: toes stay flat and still
/** lowest point of the sole below the ankle for foot pitch p and toe bend t */
const soleDrop = (p, t) => (p >= 0 ? ANKLE * Math.cos(p) + 0.052 * Math.sin(p) : Math.max(ANKLE * Math.cos(p) + 0.052 * Math.sin(p), 0.063 * Math.cos(p) - 0.132 * Math.sin(p) + 0.022 * Math.cos(p + t) + Math.max(0, -Math.sin(p + t)) * 0.078));
const WDEF = {
  sniper: { butt: [0, 0.02, -0.36], gripL: [0, 0.02, 0.34], scopeEye: [0, 0.125, -0.10], bipod: [0, 0.03, 0.52], muzzle: [0, 0.065, 0.88], hb: 0.235 },
  rpg: { butt: [0, 0.10, -0.24], gripL: [0, 0.0, 0.17], scopeEye: [0.0, 0.215, -0.09], bipod: null, muzzle: [0, 0.10, 0.62], hb: 0.23 },
  smg: { butt: [0, 0.03, -0.27], gripL: [0, 0.02, 0.19], scopeEye: [0, 0.105, -0.06], bipod: null, muzzle: [0, 0.055, 0.36], hb: 0.23 },
  carbine: { butt: [0, 0.03, -0.30], gripL: [0, 0.03, 0.27], scopeEye: [0, 0.10, -0.06], bipod: null, muzzle: [0, 0.055, 0.55], hb: 0.23 },
};
const SOFT = [17, 4].map((d) => Math.sqrt(SIDE[0].l1 ** 2 + SIDE[0].l2 ** 2 + 2 * SIDE[0].l1 * SIDE[0].l2 * Math.cos(d * D)));
// ---- scratch
const v0 = new V3(), v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3(), v6 = new V3(), v7 = new V3(), vA = new V3(), vB = new V3(), vC = new V3(), vF = new V3(), vG = new V3();
const q0 = new Q4(), q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), q4 = new Q4(), qF = new Q4(), qA = new Q4(), qB = new Q4(), qC = new Q4(), IDQ = new Q4();
const m0 = new THREE.Matrix4(), m1 = new THREE.Matrix4(), UP = new V3(0, 1, 0), XA = new V3(1, 0, 0), ZA = new V3(0, 0, 1);
const fk = {}, fk0 = {}, fk1 = {}, pp = { A: new V3(), Q: new Q4(), toe: 0 };
const GROUPS = { stand: 'stand', crouch: 'crouch', crouchCover: 'crouch', kneel: 'kneel', prone: 'prone', sit: 'sit', sitOut: 'sitOut', drive: 'drive', gunner: 'gunner', bench: 'bench', ride: 'ride' };
const FREE = { stand: 1, crouch: 1, kneel: 1, prone: 1, bench: 1 }; // feet live in the world

const hn = new V3(), hy = new V3();
/** Frames of both segments of a hinge chain: they share the hinge axis, so the lower one never flips when it passes the pole direction. */
function hinge(qa, qb, da, db, pole) { basisXY(qa, da, pole); hn.crossVectors(da, pole); if (hn.lengthSq() < 1e-10) hn.set(1, 0, 0); hn.normalize(); hy.crossVectors(hn, db); basisXY(qb, db, hy); }
class Foot {
  constructor(i) { this.i = i; this.A = new V3(); this.Q = new Q4(); this.toe = 0; this.pitch = 0; this.mode = 'plant'; this.p = new V3(); this.n = new V3(0, 1, 0); this.yaw = 0; this.lie = 0; this.lieH = ANKLE; this.roll = 0;
    this.A0 = new V3(); this.Q0 = new Q4(); this.toe0 = 0; this.pitch0 = 0; this.yaw0 = 0; this.t = 0; this.dur = 0.3; this.arc = 0.05; this.home = null; this.ph0 = 0; this.ph = 0; this.tx = 0; this.tz = 0; this.oA = new V3(); this.oQ = new Q4(); this.oW = 0; this.lift = 0; this.contact = true; }
}

export class Animator {
  constructor(ctx, rig, opts = {}) {
    this.ctx = ctx; this.rig = rig; this.o = opts; this.b = rig.bones; this.scale = opts.scale || 1; this.style = typeof opts.style === 'object' && opts.style ? opts.style : {}; this.who = opts.who || null;
    const r = this.rng = makeRng((opts.seed || 1) * 7919 + 13); this.seed = r() * 1000;
    this.p = new Float64Array(PN); this.p.set(POSE.stand); this.tgt = new Float64Array(PN); this.snap = new Float64Array(PN); this.lastPose = new Float64Array(PN); this.lastPose.set(POSE.stand); this.vias = Array.from({ length: 7 }, () => new Float64Array(PN)); this.T = []; this.V = [];
    this.node = null; this.tr = null; this.trT = 0;
    this.feet = [new Foot(0), new Foot(1)]; this.phase = 0; this.moving = false; this.gp = {}; this.gw = 0; this.time = 0; this.crawlPh = 0; this.cw = 0;
    this.root = new V3(); this.rootQ = new Q4(); this.rootQi = new Q4(); this.yaw = 0; this.yawRate = 0; this.first = true;
    this.vx = new Follow(); this.vz = new Follow(); this.speed = 0; this.ax = 0; this.az = 0; this.legYaw = new Follow(); this.tnx = new Follow(); this.tnz = new Follow(); this.tiltW = 0;
    this.aimW = new Follow(); this.aimYaw = new Follow(); this.aimPitch = new Follow(); this.hy = new Follow(); this.hp = new Follow(); this.hr = new Follow(); this.cLook = new Follow(); this.sup = new Follow(); this.shW = new Follow();
    this.sp = { pitch: new Spring(2.4, 0.42), side: new Spring(2.2, 0.42), yaw: new Spring(2.6, 0.5), dy: new Spring(2.6, 0.55), hpitch: new Spring(3.4, 0.45), hside: new Spring(3.4, 0.45), pel: new Spring(2.2, 0.5), px: new Spring(2.0, 0.6), pz: new Spring(2.0, 0.6),
      wy: new Spring(3.6, 0.38), wp: new Spring(3.2, 0.36), wyaw: new Spring(2.8, 0.4), rec: new Spring(5.2, 0.62), recP: new Spring(3.8, 0.55), armL: new Spring(3, 0.4), armR: new Spring(3, 0.4) };
    this.shift = r() < 0.5 ? 1 : -1; this.shiftF = new Follow(this.shift * 0.5); this.shiftT = r.range(2, 7); this.fid = 0; this.breath = { phase: r() * 6.28, depth: 0.3, rate: 0.23 }; this.eyeT = 0; this.eyeX = 0; this.eyeY = 0; this.jaw = 0;
    this.actions = []; this.arms = [0, 1].map(() => ({ w: 0, W: new V3(), Q: new Q4(), pole: new V3(), pose: null, free: 0 })); this.hands = [0, 1].map(() => ({ obj: null, pos: new V3(), quat: null, w: 0, tw: 0, pose: null, W: new V3(), Q: new Q4() }));
    this.fingersNow = [0, 1].map(() => new Float32Array(FINGER_POSES.relaxed)); this.fingerOv = [null, null]; this.gripW = [new Follow(0), new Follow(0)];
    this.poleNow = [new V3(0.5, -0.8, -0.3), new V3(-0.5, -0.8, -0.3)];
    this.weapon = null; this.ws = null; this.wPos = new V3(-0.1, -0.2, 0.2); this.wQ = new Q4(); this.wPosR = new V3(); this.wQR = new Q4(); this.wVel = new V3(); this.wInit = false; this.weaponScale = new V3(1, 1, 1);
    this.H = new V3(); this.G = {}; for (const n of ['hips', 'spine', 'chest', 'upper', 'neck', 'head']) this.G[n] = { p: new V3(), q: new Q4() };
    this.ankle = [new V3(), new V3()]; this.ankQ = [new Q4(), new Q4()]; this.toeB = [0, 0]; this.knee = [new V3(), new V3()]; this.elbow = [new V3(), new V3()]; this.wrist = [new V3(), new V3()]; this.wristTarget = [new V3(), new V3()]; this.legPole = [new V3(0, 0, 1), new V3(0, 0, 1)];
    this.rootOv = null; this.prevChest = new V3(); this.prevChestV = new V3(); this.eyePos = new V3(); this.footstep = opts.footstep || null; this.weaponDetached = false; this.minKnee = 0.052; this.err = { hand: [0, 0], reach: [0, 0], cheek: 0 }; this.blend = null;
    this.numb = [null, null]; this.stair = null; this.stairT = 0; this.seatM = new THREE.Matrix4(); this.prevSeat = new V3(); this.prevSeatV = new V3(); this.lod = 0; this.styleLean = this.style.lean || 0; this.styleStance = this.style.width || 1;
  }

  // ------------------------------------------------------------------ public API
  /** Play a one-shot action on top of whatever the body is doing. Returns the action handle ({t, dur, stop()}). */
  play(name, o = {}) {
    if (name === 'recoil') { const k = o.amount ?? 1; this.sp.rec.kick(1.15 * k); this.sp.recP.kick(1.0 * k); this.sp.pitch.kick(-0.55 * k); this.sp.yaw.kick(-0.35 * k); this.sp.hpitch.kick(-0.5 * k); return null; }
    if (name === 'hit') this._hit(o);
    const def = ACTIONS[name]; if (!def) return null; if (def.solo !== false) for (const a of this.actions) if (a.name === name || (def.group && a.def.group === def.group)) a.stop();
    const act = { name, def, o, t: 0, dur: o.dur || def.dur, w: 1, out: 0, done: false, stop() { if (!this.out) this.out = 1e-6; } }; def.start?.(this, act, o); this.actions.push(act); return act;
  }
  playing(name) { return this.actions.some((a) => a.name === name && !a.out); }
  stop(name) { for (const a of this.actions) if (!name || a.name === name) a.stop(); }
  /**
   * Override a hand. side 'L'|'R'; t = null releases it.
   * {obj: Object3D (socket; world origin is where the palm/pinch point goes), pos: Vector3 offset in obj space (or world position without obj),
   *  quat: hand-bone orientation in obj space; when given, pos is the HAND BONE position in obj space. Without quat a sensible grip is derived from the pose name and the weapon axes. weight: 0..1 (eased by the caller or left 1: eased here), pose: finger pose, rate}
   */
  setHand(side, t) {
    const i = side === 'R' ? 1 : 0, h = this.hands[i]; if (!t || t.weight === 0 && !t.obj && !t.pos) { h.tw = 0; return h; }
    if (h.w > 0.02 && (t.obj !== h.obj || (t.pose || h.pose) !== h.pose)) { h.fromW = 1; (h.W0 ||= new V3()).copy(h.W); (h.Q0 ||= new Q4()).copy(h.Q); }
    h.obj = t.obj || null; if (t.pos) h.pos.copy(t.pos); else h.pos.set(0, 0, 0); h.quat = t.quat ? (h.qv ||= new Q4()).copy(t.quat) : null; h.tw = t.weight ?? 1; h.pose = t.pose || (i ? 'boltR' : 'magL'); h.grip = t.grip || null; h.rate = t.rate || 26; return h;
  }
  /** Blend a finger pose over whatever the hand is doing (null to release). */
  fingers(side, pose, w = 1) { this.fingerOv[side === 'R' ? 1 : 0] = pose && w > 0 ? { pose, w } : null; }
  get inTransition() { return !!this.tr; }
  get transitionProgress() { return this.tr ? clamp01(this.trT / this.tr.dur) : 1; }
  /** World position of the aiming eye. */
  eyeWorld(out = new V3()) { return out.copy(this.eyePos).multiplyScalar(this.scale).applyQuaternion(this.rootQ).add(this.root); }
  chestWorld(out = new V3()) { return out.copy(this.G.upper.p).multiplyScalar(this.scale).applyQuaternion(this.rootQ).add(this.root); }
  /** Detach the weapon (drop). The caller owns it afterwards; its world matrix is up to date. */
  releaseWeapon() { const w = this.weapon; if (!w) return null; this.rig.root.updateWorldMatrix(true, true); this.weapon = null; this.ws = null; this.wInit = false; return w; }
  /** Jump to a state with no blending (spawn, reset, teleport). */
  teleport(s) { this.first = true; this.node = null; this.tr = null; this.blend = null; this.moving = false; this.wInit = false; this.actions.length = 0; for (const k in this.sp) { this.sp[k].x = this.sp[k].v = 0; } if (s) this.update(1e-4, s); }

  reset(s) { this.teleport(s); }
  /** Radians, one turn per stride; |sin| peaks twice per stride. */
  get stridePhase() { return this.moving ? this.phase * 6.2831853 : undefined; }

  _hit(o) {
    // impulse in root space; springs give the body its jerk, `ACTIONS.hit` shapes the reaction pose
    const f = o.force ?? 1, d = v0.copy(o.dir || ZA).applyQuaternion(this.rootQi), part = o.part || partOf(o.bone); const s = this.sp;
    if (part === 'head') { s.hpitch.kick(d.z * 9 * f); s.hside.kick(-d.x * 8 * f); s.pitch.kick(d.z * 3 * f); s.side.kick(-d.x * 2.5 * f); s.pel.kick(-0.3 * f); }
    else if (part === 'leg') { s.pel.kick(-1.1 * f); s.side.kick((/R$/.test(o.bone || '') ? -1 : 1) * -1.6 * f); s.pitch.kick(1.6 * f); s.hpitch.kick(1.5 * f); }
    else if (part === 'arm') { const sg = /R$/.test(o.bone || '') ? -1 : 1, i = sg < 0 ? 1 : 0; this.numb[i] = { t: 0, dur: 0.55 + 0.35 * Math.min(1.4, f), P: null, V: new V3(d.x, d.y + 0.15, d.z).multiplyScalar(3.4 * Math.min(1.5, f)), L: new V3() }; s.yaw.kick(-sg * d.z * 4.2 * f); s.side.kick(-d.x * 2 * f); s.pitch.kick(d.z * 1.4 * f); s.hpitch.kick(1.8 * f); }
    else { s.pitch.kick(d.z * 5 * f); s.side.kick(-d.x * 4 * f); s.yaw.kick(d.x * 2 * f); s.hpitch.kick(-d.z * 4.5 * f); s.pel.kick(-0.5 * f); }
    s.pz.kick(d.z * 0.7 * f); s.px.kick(d.x * 0.7 * f);
  }

  // ------------------------------------------------------------------ frame
  update(dt, s, lod = this.lod) {
    dt = clamp(dt, 1e-5, 0.1); this.s = s; this.lod = lod; this.time += dt; const p = this.p, sc = this.scale, sp = this.sp, ground = this.ground = s.ground || heightAt, first = this.first;
    const want = GROUPS[s.stance] || 'stand', seated = !FREE[want] || !!s.seat;
    // --- actions that move the root (dismount, climb) run first
    this.rootOv = null; for (const a of this.actions) a.def.root?.(this, a, a.o, dt);
    // --- velocity, acceleration, turning
    const tv = first ? 1e-3 : 0.075, ovx = this.vx.x, ovz = this.vz.x; const vel = this.rootOv ? v0.set(0, 0, 0) : s.vel || v0.set(0, 0, 0);
    this.vx.step(dt, vel.x, tv); this.vz.step(dt, vel.z, tv); this.ax = damp(this.ax, first ? 0 : (this.vx.x - ovx) / dt, 9, dt); this.az = damp(this.az, first ? 0 : (this.vz.x - ovz) / dt, 9, dt);
    const speed = this.speed = Math.hypot(this.vx.x, this.vz.x); let yaw = this.rootOv ? this.rootOv.yaw : s.yaw;
    const yr = first ? 0 : wrapPi(yaw - this.yaw) / dt; this.yawRate = damp(this.yawRate, clamp(yr, -8, 8), 10, dt); this.yaw = yaw;
    // --- stance machine
    if (first) { this.node = want; this.tr = null; this.basePose(want, s, p); this.lastPose.set(p); this.aimW.snap(s.aim || 0); this.gw = 0; }
    else if (want !== (this.tr ? this.tr.to : this.node)) this._begin(want);
    // --- root frame
    this._root(s, dt, yaw, first); this._stair();
    // --- aim / look in root space
    this._aimLook(s, dt, first);
    // --- pose
    this._pose(s, dt, speed, want);
    // --- actions
    for (const a of this.arms) a.w = 0; this.jawT = 0; if (s.z) this._undead(p, s.z, dt, speed);
    for (let i = this.actions.length - 1; i >= 0; i--) {
      const a = this.actions[i]; a.t += dt; if (a.out) { a.out += dt; a.w = 1 - ss(0, 0.22, a.out); if (a.w <= 0) a.done = true; }
      if (a.t >= a.dur && !a.def.hold) a.done = true; if (a.done) { a.def.end?.(this, a, a.o); this.actions.splice(i, 1); a.o.onDone?.(a); continue; } a.def.pose?.(this, a, p, a.w, dt);
    }
    if (s.clutch && !s.seat) { this.clutchW = damp(this.clutchW || 0, 1, 5, dt); this.setArmIK(0, this.clutchW * 0.98, -0.265, -0.035, 0.075, -0.95, 0.1, 0.1, -0.2, 0.05, -1); } else this.clutchW = 0;   // the good hand holds the hit arm
    this.jaw = damp(this.jaw, this.jawT, 22, dt);
    // --- solve
    this._feet(s, dt, speed, seated, first); this._pelvis(s, dt, seated); this._spine(s, dt); this._legs(s); this._weapon(s, dt, first); this._head(s, dt); this._arms(s, dt, first); this._apply(s, dt);
    this.first = false;
  }

  /** What death does to a body that still walks: bent, crooked, twitching, arms hanging or stretched out for you. z: {hunch, tilt, lean (deg), reach 0..1, arm: [L, R] 0 = hangs dead or is gone, wild} */
  _undead(p, z, dt, speed) {
    const t = this.time, S = this.seed, n = (f, o) => noise2(t * f, S, o), up = this.node === 'stand' || this.node === 'crouch', run = ss(2.4, 4.0, speed), R = (this.zR = damp(this.zR || 0, z.reach, 3.5, dt)), P = 6.2831853 * this.phase;
    if ((this.zT = (this.zT ?? 1) - dt) < 0) { this.zT = 0.5 + this.rng() * 3.2; const k = 0.5 + this.rng(); this.sp.hside.kick((this.rng() - 0.5) * 9 * k); this.sp.hpitch.kick((this.rng() - 0.5) * 6 * k); if (this.rng() < 0.45) { this.sp.side.kick((this.rng() - 0.5) * 3.5 * k); this.sp.yaw.kick((this.rng() - 0.5) * 5 * k); } }
    if (up) { const sw = Math.sin(P + 0.6) * this.gw * (1 - run * 0.6); p[I.cpitch] += (z.hunch * (1 - 0.25 * run) + 7 * n(0.5, 11) + 9 * run) * D; p[I.ppitch] += (z.hunch * 0.28 + 4 * run) * D; p[I.cside] += (z.lean + 6 * n(0.45, 14) + 7 * sw) * D; p[I.cyaw] += (9 * n(0.4, 15) - 8 * sw) * D; p[I.pside] -= 4 * sw * D; p[I.hx] += 0.030 * sw; p[I.hy] -= 0.030 + 0.02 * run; p[I.hpitch] += (4 + 9 * n(0.8, 12) - 6 * R) * D; }
    p[I.hroll] += (z.tilt * (1 - 0.4 * R) + 9 * n(0.6, 13)) * D; p[I.hyaw] += 8 * n(0.55, 16) * D * (1 - R); p[I.clav] += 1.5 * R; this.jawT = Math.max(this.jawT, 0.28 + 0.38 * R + 0.35 * Math.max(0, n(2.6, 30)));
    for (let i = 0; i < 2; i++) { const a = z.arm[i], r = R * a, o = 20 + i * 7, sg = i ? -1 : 1;
      if (up) { const swing = Math.sin(P + (i ? 0 : Math.PI)) * this.gw; this.setArmFK(i, 0.97, lerp(6 + 9 * n(0.5, o) + swing * lerp(7, 34, run) * a, 74 + 13 * n(0.9, o) + swing * lerp(5, 22, run), r), lerp(10 + 5 * n(0.4, o + 1), 9 + 9 * n(0.7, o + 1), r), lerp(24, 6, r), lerp(16 + 10 * n(0.6, o + 2) + run * 34 * a, 24 + 20 * n(0.8, o + 2), r), lerp(20, 58, r), lerp(8, -26 + 22 * n(1.3, o + 3), r), r > 0.35 ? 'spread' : 'relaxed'); }
      else if (this.node === 'prone' && a > 0) { const ph = frac(this.crawlPh + i * 0.5), pull = ph < 0.6, u = pull ? ph / 0.6 : (ph - 0.6) / 0.4, zz = pull ? lerp(0.98, 0.62, u) : lerp(0.62, 0.98, s5(u)); this.setArmIK(i, 0.95, sg * (0.22 + 0.05 * Math.sin(u * 3.14)), 0.03 + (pull ? 0 : 0.13 * Math.sin(u * 3.14)), zz, sg * -0.12, -0.15, 1, 0, -1, -0.1, 'spread', 'root'); } }
    if (this.node === 'prone') { p[I.hpitch] -= 14 * D; }
  }
  _begin(to) {
    const from = this.tr ? (this.trT / this.tr.dur > 0.5 ? this.tr.keys.findLast?.((k) => k.t <= this.trT + 0.12)?.pose || this.tr.to : this.tr.from) : this.node; const base = { fours: 'prone', low: 'prone' }[from] || from;
    let tr = transition(base, to); if (!tr) tr = { dur: base === to ? 0.45 : 0.55, keys: [{ t: base === to ? 0.45 : 0.55, pose: to, w: 1 }], feet: [], from: base, to, generic: true };
    this.snap.set(this.lastPose); this.tr = { ...tr, fired: 0 }; this.trT = 0; this.T.length = this.V.length = 0; this.T.push(0); this.V.push(this.snap); let prev = this.snap;
    tr.keys.forEach((k, i) => { const v = this.vias[i]; mixPose(v, prev, POSE[k.pose] || POSE.stand, k.w); this.T.push(k.t); this.V.push(v); prev = v; });
    this.node = to; this.trLast = this.V[this.V.length - 1]; if (to === 'prone' || base === 'prone') this.ctx?.events?.emit?.('animator:prone', { who: this.who, to });
  }
  basePose(node, s, out) {
    const aw = this.aimW.x; let a = POSE[node] || POSE.stand;
    if (node === 'stand') { if (aw > 0.001) { mixPose(out, a, POSE.standAim, aw * (1 - 0.45 * this.gw)); return; } }
    else if (node === 'crouch') { mixPose(out, a, POSE.crouchAim, aw); if (s.stance === 'crouchCover') { const h = 1 - (s.peek ?? 0); mixPose(out, out, POSE.hide, h * (1 - aw * 0.5)); } return; }
    else if (node === 'kneel') { mixPose(out, a, POSE.kneelAim, aw); return; }
    out.set(a); if (node === 'bench') { out[I.hy] = (s.sitH || 0.44) / this.scale + 0.085; out[I.hz] = -(s.sitB || 0.42); }
  }

  _root(s, dt, yaw, first) {
    const g = this.ground, ov = this.rootOv; let x, y, z;
    if (s.seat && !ov) { // ride the platform: hips of the seated pose sit on the seat node
      this.seatM.copy(s.seat); this.seatM.decompose(v1, this.rootQ, v2); const sit = this.node === 'gunner' ? 0 : this.p[I.hy] * this.scale; v3.set(0, this.node === 'gunner' ? 0 : -sit, 0).applyQuaternion(this.rootQ); this.root.copy(v1).add(v3);
      if (s.seatYaw) { q0.setFromAxisAngle(UP, s.seatYaw); this.rootQ.multiply(q0); } this.rootQi.copy(this.rootQ).invert();
      // platform acceleration shakes the passenger
      if (!first && dt > 1e-4) { v2.subVectors(v1, this.prevSeat).divideScalar(dt); if (v2.lengthSq() < 2500) { v4.subVectors(v2, this.prevSeatV).divideScalar(dt); const l = v4.length(); if (l > 26) v4.multiplyScalar(26 / l); this.prevSeatV.copy(v2); v4.applyQuaternion(this.rootQi); const k = dt * 0.62; this.sp.pitch.kick(-v4.z * k * 0.5); this.sp.side.kick(v4.x * k * 0.55); this.sp.hpitch.kick(v4.y * k * 0.18 - v4.z * k * 0.2); this.sp.hside.kick(v4.x * k * 0.3); this.sp.pel.kick(-v4.y * k * 0.055); } else this.prevSeatV.set(0, 0, 0); } else this.prevSeatV.set(0, 0, 0);
      this.prevSeat.copy(v1); return;
    }
    if (ov) { x = ov.pos.x; y = ov.pos.y; z = ov.pos.z; } else { x = s.pos.x; z = s.pos.z; y = s.pos.y ?? g(x, z); }
    this.root.set(x, y, z);
    const tw = this.tiltW = first ? this.p[I.tilt] : this.lastPose[I.tilt]; q1.setFromAxisAngle(UP, yaw);
    if (tw > 0.01 && !ov) {
      const c = Math.cos(yaw), si = Math.sin(yaw), f = 0.62, l = 0.28; const hf = g(x + si * f, z + c * f), hb = g(x - si * f, z - c * f), hl = g(x + c * l, z - si * l), hr = g(x - c * l, z + si * l);
      const sf = clamp((hf - hb) / (2 * f), -0.7, 0.7), sl = clamp((hl - hr) / (2 * l), -0.6, 0.6); if (first) { this.tnx.snap(sf); this.tnz.snap(sl); } else { this.tnx.step(dt, sf, 0.1); this.tnz.step(dt, sl, 0.1); }
      this.root.y = lerp(y, (hf + hb) * 0.5, ss(0.5, 1, tw) * 0.7); eul(q0, 0, -Math.atan(this.tnx.x) * tw, Math.atan(this.tnz.x) * tw); this.rootQ.multiplyQuaternions(q1, q0);
    } else this.rootQ.copy(q1);
    this.rootQi.copy(this.rootQ).invert();
  }
  toLocal(v) { return v.sub(this.root).applyQuaternion(this.rootQi).divideScalar(this.scale); }
  toWorld(v) { return v.multiplyScalar(this.scale).applyQuaternion(this.rootQ).add(this.root); }
  /** Height of the ground above the root plane at a local x,z (local units, along local up). */
  groundLocal(x, z) { vF.set(x, 0, z); this.toWorld(vF); qF.copy(this.rootQ); const uy = 1 - 2 * (qF.x * qF.x + qF.z * qF.z); return (this.ground(vF.x, vF.z) - vF.y) / Math.max(0.4, uy) / this.scale; }

  _aimLook(s, dt, first) {
    let ay = 0, ap = 0; const has = s.aimDir && s.aimDir.lengthSq() > 1e-6;
    if (has) { v1.copy(s.aimDir).normalize().applyQuaternion(this.rootQi); ay = Math.atan2(v1.x, v1.z); ap = Math.asin(clamp(v1.y, -1, 1)); } if (this.node === 'prone' && !has) ap = 0;
    this.aimRawY = clamp(ay, -1.35, 1.35); this.aimRawP = clamp(ap, -1.1, 1.1); const tA = 0.05;
    if (first) { this.aimW.snap(s.aim || 0); this.aimYaw.snap(this.aimRawY); this.aimPitch.snap(this.aimRawP); } else { this.aimW.step(dt, clamp01(s.aim || 0), 0.13); this.aimYaw.step(dt, this.aimRawY, tA); this.aimPitch.step(dt, this.aimRawP, tA); }
    // look: chest, neck, head and eyes share the angle
    let ly = 0, lp = 0, lw = 0; if (s.look) { v1.copy(s.look); this.toLocal(v1).sub(v2.set(0, this.G.head.p.y || 1.6, this.G.head.p.z)); ly = Math.atan2(v1.x, v1.z); lp = -Math.atan2(v1.y, Math.hypot(v1.x, v1.z)); lw = 1; }
    else if (has && (this.node === 'prone' || s.weaponHold === 'shoulder')) { ly = ay * 0.8; lp = -ap * 0.9; }
    this.lookY = ly; this.lookP = lp; const cy = clamp(ly * 0.3, -0.42, 0.42) * (1 - this.aimW.x); if (first) { this.hy.snap(clamp(ly, -1.35, 1.35)); this.hp.snap(clamp(lp, -0.8, 0.7)); this.cLook.snap(cy); }
    else { const t = lw ? 0.14 : 0.2; this.hy.step(dt, clamp(ly, -1.45, 1.45), t); this.hp.step(dt, clamp(lp, -0.85, 0.75), t * 1.1); this.cLook.step(dt, cy, 0.3); }
  }

  // ------------------------------------------------------------------ pose layer
  _pose(s, dt, speed, want) {
    const p = this.p, sp = this.sp, t = this.time;
    if (this.tr) {
      this.trT += dt; this.basePose(this.node, s, this.tgt); const last = this.trLast; last.set(this.tgt); evalPath(this.T, this.V, this.trT, p); if (this.trT >= this.tr.dur) { this.tr = null; this.settleT = 0.5; }
    } else this.basePose(this.node, s, p);
    if (this.styleStance !== 1 && this.node === 'stand') { p[I.fxL] *= this.styleStance; p[I.fxR] *= this.styleStance; }
    this.lastPose.set(p); // clean stance pose: snapshots start from here so nothing is counted twice
    const f = clamp01(s.fatigue || 0), aw = this.aimW.x, stand = this.node === 'stand', up = stand || this.node === 'crouch';
    const mvT = up && speed > (this.moving ? 0.12 : 0.2) && !this.rootOv ? 1 : 0; this.gw = damp(this.gw, mvT ? clamp01(speed / 0.5) : 0, mvT ? 9 : 7, dt); const gw = this.gw, iw = 1 - gw;
    // --- breathing: own rhythm unless the caller drives it
    const b = this.breath; if (s.breath && s.breath.phase != null) { b.phase = s.breath.phase; b.depth = s.breath.depth ?? 0.4; } else { b.rate = damp(b.rate, lerp(0.22, 0.68, f), 0.6, dt); b.depth = damp(b.depth, lerp(0.34, 1, f), 0.8, dt); b.phase += dt * b.rate * 6.2831853; }
    const br = Math.sin(b.phase - 0.35 * Math.sin(b.phase)), bd = b.depth; this.br = br; // slow in, quicker out
    p[I.cpitch] -= br * bd * 1.9 * D; p[I.hy] += br * bd * 0.0022; p[I.clav] += (br * 0.5 + 0.5) * bd; if (this.node === 'prone') p[I.cpitch] -= br * bd * 0.4 * D;
    // --- exhausted: sag forward, shoulders work
    if (f > 0.45 && this.node !== 'prone') { const k = ss(0.45, 1, f) * iw * (1 - aw); p[I.cpitch] += 13 * D * k; p[I.ppitch] += 6 * D * k; p[I.hy] -= 0.02 * k; p[I.cpitch] -= br * k * 2.4 * D; p[I.hpitch] += br * k * 2 * D; }
    // --- idle: weight shift with contrapposto, postural sway
    const stF = this.stF = this.first ? (stand ? 1 : 0) : damp(this.stF ?? 1, stand ? 1 : 0, 7, dt);
    if (stF > 0.01 && iw > 0.01) {
      this.shiftT -= dt; if (this.shiftT < 0) { this.shift = this.shift > 0 ? -(0.55 + 0.45 * this.rng()) : 0.55 + 0.45 * this.rng(); if (this.rng() < 0.18) this.shift *= 0.2; this.shiftT = 3.5 + this.rng() * 7; }
      const w = this.shiftF.step(dt, this.shift * (1 - aw), 0.42) * iw * stF * (this.trF = damp(this.trF ?? 1, this.tr ? 0.4 : 1, 7, dt)); const rl = Math.abs(w);
      p[I.hx] += w * 0.046; p[I.pside] += w * 4.6 * D; p[I.cside] -= w * 1.9 * D; p[I.pyaw] -= w * 3.5 * D; p[I.hy] -= rl * 0.005; p[I.hz] -= rl * 0.008; p[I.hroll] -= w * 1.2 * D;
      if (w > 0) { p[I.kxR] -= w * 0.12; p[I.fpitchR] -= w * 7 * D; } else { p[I.kxL] -= w * 0.12; p[I.fpitchL] += w * 7 * D; }
    }
    if (this.node !== 'prone') { const n = iw * (1 - 0.5 * aw) * (0.6 + f), S = this.seed; p[I.hx] += noise2(t * 0.42, S, 3) * 0.009 * n; p[I.hz] += noise2(t * 0.38, S + 9, 4) * 0.010 * n; p[I.cpitch] += noise2(t * 0.31, S, 5) * 0.8 * D * n; p[I.cside] += noise2(t * 0.27, S, 6) * 0.7 * D * n; p[I.cyaw] += noise2(t * 0.22, S, 7) * 1.4 * D * n * (1 - aw); }
    // --- gait rhythm on pelvis and trunk (feet follow in _feet)
    const g = gaitParams(Math.max(speed, 0.35), this.gp), crouch = this.node === 'crouch' ? 1 : 0; if (crouch) { g.strike *= 0.86; g.T *= 0.94; g.d = Math.max(g.d, 0.5 + (g.d - 0.5) * 0.5); g.base *= 0.25; g.amp *= 0.55; g.to *= 0.78; g.lean *= 0.35; g.width += 0.045; g.cyaw *= 0.7; }
    const sl = this.slope = up && speed > 0.15 && !this.rootOv && !s.seat ? this._slope(dt, speed) : damp(this.slope || 0, 0, 5, dt), asl = Math.min(0.8, Math.abs(sl)); if (asl > 0.02) { g.strike *= 1 - 0.45 * asl; g.T *= 1 - 0.32 * asl; g.amp *= 1 - 0.5 * asl; g.ic *= sl < 0 ? 1 - asl : 1 - 1.4 * asl; g.to *= sl < 0 ? 1 - 0.6 * asl : 1; g.lean += sl * 16; }
    if (aw > 0.01) { g.amp *= 1 - 0.45 * aw; g.sway *= 1 - 0.3 * aw; g.cyaw *= 1 - 0.8 * aw; g.pyaw *= 1 - 0.4 * aw; g.list *= 1 - 0.4 * aw; }
    // direction of travel relative to the facing
    const cy = Math.cos(this.yaw), sy = Math.sin(this.yaw), lx = this.vx.x * cy - this.vz.x * sy, lz = this.vx.x * sy + this.vz.x * cy, al = speed > 0.05 ? Math.atan2(lx, lz) : 0; this.moveA = al;
    const back = Math.abs(al) > 1.85, by = back ? wrapPi(al - Math.PI) : al; this.back = back; this.legYaw.step(dt, mvT ? clamp(by * 0.6, -0.95, 0.95) : 0, 0.13); p[I.pyaw] += this.legYaw.x * lerp(0.6, 1, gw); if (stand || crouch) p[I.cyaw] += this.legYaw.x * 0.22 * (1 - aw);
    const P = 6.2831853 * this.phase, c0 = Math.cos(P), dirK = back ? -0.5 : Math.max(0.35, Math.cos(al - this.legYaw.x)); this.dirK = Math.cos(al - this.legYaw.x);
    if (gw > 0.001) {
      const lim = s.limp ? clamp01(s.limp.w ?? 1) : 0, lside = lim ? (s.limp.side ? 1 : 0) : 0;
      p[I.hy] += gw * (g.base + g.amp * Math.cos(2 * (P - 6.2831853 * g.top)));
      p[I.hx] += gw * g.sway * Math.cos(P - 6.2831853 * 0.31); p[I.pyaw] -= gw * g.pyaw * D * dirK * c0; p[I.pside] += gw * g.list * D * Math.cos(P - 6.2831853 * 0.15); p[I.ppitch] += gw * (g.lean * 0.55 * dirK + 1.2 * Math.cos(2 * P)) * D;
      p[I.cyaw] += gw * g.cyaw * D * dirK * Math.cos(P - 0.25); p[I.cside] -= gw * g.list * 0.42 * D * Math.cos(P - 6.2831853 * 0.13); p[I.cpitch] += gw * (g.lean * dirK + 1.0 * Math.cos(2 * P - 1.2)) * D; p[I.hpitch] += gw * g.lean * 0.16 * D;
      if (lim) { const st = Math.cos(P + (lside ? Math.PI : 0) - 6.2831853 * 0.28), k = lim * gw * Math.max(0, st), sg = lside ? -1 : 1; p[I.hy] -= k * 0.085; p[I.cside] -= sg * k * 14 * D; p[I.pside] += sg * k * 7 * D; p[I.hx] -= sg * k * 0.045; p[I.cpitch] += lim * gw * 13 * D; p[I.hpitch] += lim * gw * 6 * D; }
      if (f > 0.3) { p[I.cpitch] += gw * f * 4 * D; p[I.cside] += gw * f * 2 * D * Math.sin(P); }
    }
    if (s.pain) { const k = (this.painF = damp(this.painF || 0, s.pain, 4, dt)) * (1 - 0.7 * aw), q = this.time * 2.1; if (stand || crouch) { p[I.cpitch] += k * 24 * D; p[I.ppitch] += k * 7 * D; p[I.hpitch] += k * 9 * D; p[I.hy] -= k * 0.055; p[I.cside] += k * 4 * D * Math.sin(q) + (s.limp ? (s.limp.side ? 1 : -1) * k * 5 * D : 0); p[I.hroll] += k * 3 * D * Math.sin(q * 0.7); } } else this.painF = 0;   // bent over, swaying
    // --- lean into acceleration and turns
    const afl = (this.ax * sy + this.az * cy), all = (this.ax * cy - this.az * sy); const k = up ? 1 : 0;
    const turn = clamp(Math.atan(speed * this.yawRate / 9.81), -0.32, 0.32) * k; this.turnLean = turn; const lf = clamp(afl * 0.022, -0.16, 0.22) * k, ls = clamp(all * 0.018, -0.13, 0.13) * k;
    p[I.cpitch] += lf; p[I.ppitch] += lf * 0.6; p[I.hz] += clamp(lf * 0.25, -0.04, 0.05); p[I.cside] -= (turn * 0.8 + ls); p[I.pside] -= (turn * 0.35 + ls * 0.3); p[I.hx] += turn * 0.42; p[I.hroll] += turn * 0.45; p[I.cyaw] += clamp(this.yawRate * 0.05, -0.12, 0.12) * k * (1 - aw);
    // --- crawl
    const cwT = this.node === 'prone' && !this.tr && speed > 0.05 ? 1 : 0; this.cw = damp(this.cw, cwT, 6, dt); if (this.cw > 0.002) this._crawl(p, dt, speed, lz < -0.02 ? -1 : 1);
    // --- springs
    sp.pitch.step(dt); sp.side.step(dt); sp.yaw.step(dt); sp.dy.step(dt); sp.hpitch.step(dt); sp.hside.step(dt); sp.pel.step(dt); sp.px.step(dt); sp.pz.step(dt); sp.rec.step(dt); sp.recP.step(dt);
    p[I.cpitch] += clamp(sp.pitch.x, -0.6, 0.75) ; p[I.ppitch] += clamp(sp.pitch.x, -0.6, 0.6) * 0.4; p[I.cside] += clamp(sp.side.x, -0.5, 0.5); p[I.pside] += clamp(sp.side.x, -0.5, 0.5) * 0.35; p[I.cyaw] += clamp(sp.yaw.x, -0.6, 0.6); p[I.hy] += clamp(sp.pel.x, -0.3, 0.05); p[I.hx] += clamp(sp.px.x, -0.12, 0.12); p[I.hz] += clamp(sp.pz.x, -0.12, 0.12);
    p[I.hpitch] += clamp(sp.hpitch.x, -0.75, 0.6); p[I.hroll] += clamp(sp.hside.x, -0.5, 0.5);
    p[I.cpitch] += this.styleLean * D * (stand ? 1 : 0.4);
    // --- aim pitch and yaw carried by the trunk
    if (aw > 0.001 && this.node !== 'prone') { p[I.cpitch] -= this.aimPitch.x * 0.62 * aw; p[I.ppitch] -= this.aimPitch.x * 0.22 * aw; p[I.cyaw] += this.aimYaw.x * 0.92 * aw; p[I.pyaw] += this.aimYaw.x * 0.45 * aw; }
    else if (this.node === 'prone') p[I.cyaw] += clamp(this.aimYaw.x, -0.5, 0.5) * 0.85 * (1 - this.cw);
    p[I.cyaw] += this.cLook.x * p[I.look];
  }
  _slope(dt, speed) { const dx = this.vx.x / speed * 0.38, dz = this.vz.x / speed * 0.38, x = this.root.x, z = this.root.z; const v = clamp((this.ground(x + dx, z + dz) - this.ground(x - dx, z - dz)) / 0.76, -0.9, 0.9); return this.first ? v : damp(this.slope || 0, v, 7, dt); }
  _crawl(p, dt, speed, dir) {
    const L = 0.62, w = this.cw; this.crawlPh = frac(this.crawlPh + dir * speed * dt / L); const c = this.crawlPh, P = c * 6.2831853;
    p[I.hy] += w * 0.022; p[I.pside] += w * 0.09 * Math.sin(P); p[I.pyaw] += w * 0.12 * Math.cos(P); p[I.cyaw] -= w * 0.13 * Math.cos(P); p[I.cside] -= w * 0.08 * Math.sin(P); p[I.cpitch] = lerp(p[I.cpitch], 67 * D, w); p[I.hx] += w * 0.012 * Math.sin(P); p[I.hroll] += w * 0.03 * Math.sin(P);
    for (let i = 0; i < 2; i++) { const o = i * 10, ph = frac(c + i * 0.5), a = L * 0.275; const z = ph < 0.55 ? a * (1 - 2 * ph / 0.55) : a * (-1 + 2 * s5((ph - 0.55) / 0.45)); const up = ss(0.45, 0.8, ph) * (1 - ss(0.95, 1, ph)) + (ph < 0.3 ? 1 - ss(0, 0.3, ph) : 0) * 0.6;
      p[I.fzL + o] += w * (z + 0.17); p[I.fxL + o] += w * (i ? -1 : 1) * 0.07 * up; p[I.fhL + o] += w * 0.012 * up; }
  }

  // ------------------------------------------------------------------ feet
  /** World ankle, foot quaternion and toe bend of a foot resting at (x,z) with heading yaw. */
  _plant(f, x, y, z, n, yaw, pitch, lie, lieH, roll, out) {
    const sc = this.scale, i = f.i; q0.setFromUnitVectors(UP, n); q1.setFromAxisAngle(UP, yaw); q0.multiply(q1); // ground frame
    q1.setFromAxisAngle(XA, -pitch); out.Q.copy(q0).multiply(q1); if (roll) out.Q.multiply(q2.setFromAxisAngle(ZA, roll));
    const piv = pitch >= 0 ? HEEL : BALL[i]; v5.set(0, ANKLE, 0).add(piv).applyQuaternion(q0); // pivot contact on the ground relative to the print
    v6.copy(piv).applyQuaternion(out.Q); out.A.set(x, y, z).addScaledVector(v5, sc).addScaledVector(v6, -sc);
    out.toe = pitch < 0 ? Math.min(-pitch, TOE_MAX) : 0; if (lie > 0) { out.A.x = lerp(out.A.x, x, lie); out.A.z = lerp(out.A.z, z, lie); out.A.y = lerp(out.A.y, y + lieH * sc, lie); out.toe *= 1 - lie; }
    return out;
  }
  /** Stairs are a ramp to walk on but have real treads to stand on. Finds the flight under him a few times a second. */
  _stair() { const S = this.ctx?.solids, r = this.root; if (!S?.near || this.lod > 1) { this.stair = null; return; } if (this.stairT-- > 0) return; this.stairT = 5; this.stair = null; for (const s of S.near(r.x, r.z, 1.2)) { if (s.kind !== 'ramp') continue; const dx = r.x - s.x, dz = r.z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; if (Math.abs(lx) > s.hw + 0.1 || lz < -0.7 || lz > s.len + 0.7) continue; const y = s.y0 + (s.y1 - s.y0) * clamp01(lz / s.len); if (Math.abs(y - r.y) < 0.45) { this.stair = s; s.treads ||= Math.max(2, Math.round((s.y1 - s.y0) / 0.19)); return; } } }
  /** Tread index at x,z (or -1), with the exact position along the flight in this.trF. */
  _tread(x, z) { const s = this.stair; if (!s) return -1; const dx = x - s.x, dz = z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; if (Math.abs(lx) > s.hw || lz < 0 || lz >= s.len) return -1; this.trF2 = lz / s.len * s.treads; return Math.floor(this.trF2); }
  _treadY(i) { const s = this.stair; return s.y0 + (i + 1) * (s.y1 - s.y0) / s.treads - 0.012; }
  _normal(x, z, yaw, n) { if (this.stair) { const i = this._tread(x, z); if (i >= 0) { n.set(0, 1, 0); return this._treadY(i); } } const g = this.ground, c = Math.cos(yaw), s = Math.sin(yaw), a = 0.10, l = 0.06; let hf = g(x + s * a * 1.4, z + c * a * 1.4), hb = g(x - s * a * 0.6, z - c * a * 0.6), hl = g(x + c * l, z - s * l), hr = g(x - c * l, z + s * l); const c0 = g(x, z), J = 0.24; hf = Math.abs(hf - c0) > J ? c0 : hf; hb = Math.abs(hb - c0) > J ? c0 : hb; hl = Math.abs(hl - c0) > J ? c0 : hl; hr = Math.abs(hr - c0) > J ? c0 : hr; const sf = (hf - hb) / (2 * a), sl = (hl - hr) / (2 * l); n.set(-(sf * s + sl * c), 1, -(sf * c - sl * s)); const h = Math.hypot(n.x, n.z); if (h > 0.62) { n.x *= 0.62 / h; n.z *= 0.62 / h; } n.normalize(); return (hf * 0.35 + hb * 0.65); }
  _setPrint(f, x, z, yaw) { f.p.x = x; f.p.z = z; f.yaw = yaw; f.p.y = clamp(this._normal(x, z, yaw, f.n), this.root.y - 0.55 * this.scale, this.root.y + 0.6 * this.scale); }
  /** Foot home of a pose in the world. */
  _home(f, P, out) { const o = f.i * 10; v1.set(P[I.fxL + o], 0, P[I.fzL + o]); this.toWorld(v1); out.x = v1.x; out.z = v1.z; out.yaw = this.yaw + P[I.fyawL + o] + (this.s.seat ? 0 : 0); out.pitch = P[I.fpitchL + o]; out.lie = P[I.flieL + o]; out.lieH = P[I.fhL + o]; out.roll = P[I.frollL + o]; return out; }
  _step(f, dur, arc, home) { f.mode = 'step'; f.t = 0; f.dur = dur; f.arc = arc; f.home = home; f.A0.copy(f.A); f.Q0.copy(f.Q); f.toe0 = f.toe; f.pitch0 = f.pitch; f.lie0 = f.lie; f.contact = false; f.oW = 0; }
  _land(f, speed) { f.contact = true; if (this.lod < 2 && speed >= 0) { const e = { pos: v7.set(f.p.x, f.p.y, f.p.z).clone(), surface: this.s.seat ? 'metal' : surfaceAt(f.p.x, f.p.z), speed, who: this.who, foot: f.i ? 'R' : 'L' }; if (this.footstep) this.footstep(e); else this.ctx?.events?.emit?.('footstep', e); } }

  _feet(s, dt, speed, seated, first) {
    const p = this.p, g = this.gp, sc = this.scale; const free = !seated && !this.rootOv && this.cw < 0.05;
    if (!free) { // carried by the platform / in the air / crawling: feet follow the pose in root space
      for (const f of this.feet) {
        const o = f.i * 10, x = p[I.fxL + o], z = p[I.fzL + o]; v2.set(x, 0, z); const wl = this.cw >= 0.05 || (this.rootOv && this.rootOv.ground) ? this.groundLocal(x, z) : (s.floor || 0); v2.y = wl; this.toWorld(v2); v3.set(0, 1, 0).applyQuaternion(this.rootQ);
        this._plantSeat(f, v2, p, o, pp); if (f.mode !== 'free' && !first) { f.oA.subVectors(f.A, pp.A); f.oQ.copy(pp.Q).invert().multiply(f.Q); f.oW = 1; } f.mode = 'free'; f.contact = false;
        if (first) f.oW = 0; f.oW = Math.max(0, f.oW - dt / (this.cw > 0 ? 0.5 : 0.28)); const k = f.oW * f.oW * (3 - 2 * f.oW); f.A.copy(pp.A).addScaledVector(f.oA, k); f.Q.copy(pp.Q); if (k > 0) f.Q.multiply(q3.copy(IDQ).slerp(f.oQ, k)); f.toe = pp.toe; f.p.copy(v2); f.yaw = this.yaw + p[I.fyawL + o];
      }
      this.moving = false; return;
    }
    const canGait = (this.node === 'stand' || this.node === 'crouch') && (!this.tr || this.tr.generic || (this.tr.from !== 'prone' && this.tr.from !== 'kneel') || this.trT / this.tr.dur > 0.6);
    const mv = canGait && speed > (this.moving ? 0.12 : 0.2);
    if (first) { for (const f of this.feet) { this._home(f, p, H); this._setPrint(f, H.x, H.z, H.yaw); f.mode = 'plant'; f.pitch = H.pitch; f.lie = H.lie; f.lieH = H.lieH; f.roll = H.roll; f.contact = true; this._plant(f, f.p.x, f.p.y, f.p.z, f.n, f.yaw, f.pitch, f.lie, f.lieH, f.roll, pp); f.A.copy(pp.A); f.Q.copy(pp.Q); f.toe = pp.toe; } }
    for (const f of this.feet) if (f.mode === 'free') { // back on the ground
      if (this.tr && !this.tr.generic || f.A.y - this.ground(f.A.x, f.A.z) < 0.16 * sc) { this._setPrint(f, f.A.x, f.A.z, f.yaw); f.lie = this.node === 'prone' ? 1 : 0; f.lieH = p[I.fhL + f.i * 10]; f.pitch = this.node === 'prone' ? p[I.fpitchL + f.i * 10] : 0; f.roll = p[I.frollL + f.i * 10]; if (f.lie < 0.5) { this._step(f, 0.18, 0, null); f.keep = true; } else { f.mode = 'plant'; } } else this._step(f, 0.24, 0, null);
    }
    const run = ss(1.7, 2.5, speed), dx = speed > 1e-3 ? this.vx.x / speed : 0, dz = speed > 1e-3 ? this.vz.x / speed : 0, legYaw = this.yaw + this.legYaw.x;
    if (mv) {
      if (!this.moving) { // pick the foot that is behind to go first
        const a = this.feet[0], b = this.feet[1], ba = -((a.A.x - this.root.x) * dx + (a.A.z - this.root.z) * dz), bb = -((b.A.x - this.root.x) * dx + (b.A.z - this.root.z) * dz); let f = ba > bb ? a : b, ph;
        if (a.mode === 'step') { f = a; ph = 1 - Math.max(0.02, a.dur - a.t) / g.T; } else if (b.mode === 'step') { f = b; ph = 1 - Math.max(0.02, b.dur - b.t) / g.T; } else ph = Math.max(g.d, 0.55); this.phase = frac(ph - f.i * 0.5);
      } else this.phase = frac(this.phase + dt / g.T);
    }
    const starting = mv && !this.moving; this.moving = mv;
    // --- scripted steps of a stance transition
    if (this.tr) { const e = this.tr.feet; for (let j = 0; j < e.length; j++) if (!(this.tr.fired & (1 << j)) && this.trT >= e[j].t0 && !mv) { this.tr.fired |= 1 << j; this._step(this.feet[e[j].i], e[j].dur, e[j].arc, j === lastFor(e, e[j].i) ? null : POSE[e[j].pose]); this.feet[e[j].i].keep = false; } }
    swingFK(0, speed, fk0); swingFK(1, speed, fk1);
    for (const f of this.feet) {
      const ph = mv ? frac(this.phase + f.i * 0.5) : f.ph, o = f.i * 10;
      if (f.mode === 'plant') {
        if (mv) {
          if ((ph >= g.d || (ph > g.d * 0.7 && f.over > 0.02) || (ph > 0.12 && f.A.y - this.root.y > 0.42 * sc)) && ph < 0.9 && !starting || (starting && ph >= g.d - 1e-6 && ph < 0.95)) { f.mode = 'gait'; f.ph0 = starting ? ph - 1e-4 : ph - dt / g.T; f.early = false; f.A0.copy(f.A); f.Q0.copy(f.Q); f.toe0 = f.toe; f.pitch0 = f.pitch; f.yaw0 = f.yaw; f.contact = false; f.hip0 = this._hipY(p); f.y0 = f.A.y; }
          else { const q = ph / g.d, bk = this.dirK < 0 ? 0.4 : lerp(0.55, 1, clamp01(this.dirK)); const want = q > 1 ? f.pitch : stancePitch(q, g.ic * (this.back ? -0.8 : bk), g.to * (this.back ? 0.45 : bk), run); f.pitch = f.early ? damp(f.pitch, want, 14, dt) : want; if (Math.abs(f.pitch - want) < 0.01) f.early = false; f.lie = damp(f.lie, 0, 12, dt); f.roll = damp(f.roll, 0, 12, dt); }
        } else { const P = p, k = this.tr ? 7 : 9; f.early = true; f.pitch = damp(f.pitch, P[I.fpitchL + o], k, dt); if (this.node === 'prone' || !this.tr) { f.lie = damp(f.lie, P[I.flieL + o], 8, dt); f.roll = damp(f.roll, P[I.frollL + o], 8, dt); f.lieH = P[I.fhL + o]; } }
      }
      if (f.mode === 'gait') {
        if (!mv) { const rem = clamp((1 - f.ph) * (g.T || 1), 0.16, 0.32); this._step(f, rem, 0.0, null); f.keep = false; }
        else if (ph < f.ph - 0.3) { this._gaitTarget(f, 0, g, dx, dz, legYaw); this._setPrint(f, f.tx, f.tz, f.tyaw); f.mode = 'plant'; f.pitch = stancePitch(ph / g.d, f.ic, 0, run); f.lie = 0; f.roll = 0; f.early = false; this._land(f, speed); }
        else {
          const rem = (1 - ph) * g.T, u = clamp01((ph - f.ph0) / (1 - f.ph0)); this._gaitTarget(f, rem, g, dx, dz, legYaw); const e = ss(0, 1, u), Tsw = (1 - f.ph0) * g.T; swingFK(u, speed, fk);
          const c = clamp01(this.dirK * 1.4 - 0.2); let den = fk1.f - fk0.f + speed * Tsw / sc, pr = den > 0.2 ? (fk.f - fk0.f + speed * Tsw * u / sc) / den : e; pr = lerp(s5(u * 0.98 + 0.01), pr, c); if (u >= 1) pr = 1;
          f.ic = g.ic * (this.back ? -0.8 : lerp(0.4, 1, c)); f.fkKnee = fk.knee; f.u = u; f.kc = this.node === 'crouch' ? 0 : c * (1 - ss(0.12, 0.35, Math.abs(this.slope))) * (1 - ss(0.05, 0.12, Math.abs(this.sup.x))); const pt = lerp(f.pitch0, f.ic * D, e), pf = fk.pitch + lerp(f.pitch0 - fk0.pitch, f.ic * D - fk1.pitch, e); f.pitch = lerp(pt - 14 * D * Math.sin(Math.PI * u), pf, c);
          const gy = this._normal(f.tx, f.tz, f.tyaw, v4); this._plant(f, f.tx, gy, f.tz, v4, f.tyaw, f.ic * D, 0, ANKLE, 0, pp); // where it will touch
          f.A.x = lerp(f.A0.x, pp.A.x, pr); f.A.z = lerp(f.A0.z, pp.A.z, pr); const hip = this._hipY(p), arcW = this.node === 'crouch' ? 0.55 : 1; const yf = (hip + fk.y * sc) + lerp(f.y0 - (f.hip0 + fk0.y * sc), pp.A.y - (hip + fk1.y * sc), e), ys = lerp(f.y0, pp.A.y, e) + (0.05 + 0.03 * speed) * sc * Math.sin(Math.PI * Math.min(1, u * 1.05)); f.A.y = lerp(ys, yf, c * arcW);
          f.toe = lerp(f.toe0, 0, ss(0, 0.3, u)) - 0.16 * Math.sin(Math.PI * clamp01((u - 0.4) / 0.6)) * c;
          f.yaw = f.yaw0 + wrapPi(f.tyaw - f.yaw0) * e; q0.setFromUnitVectors(UP, v3.copy(f.n).lerp(v4, e).normalize()); q1.setFromAxisAngle(UP, f.yaw); f.Q.copy(q0).multiply(q1).multiply(q2.setFromAxisAngle(XA, -f.pitch)); if (u >= 1) f.n.copy(v4); { const nd = this._clear(f, 0.008 * Math.sin(Math.PI * u) * sc); f.lowY = f.A.y + nd; f.A.y += softplus(nd, 0.002); }
        }
      }
      if (f.mode === 'step') {
        f.t += dt; const u = clamp01(f.t / f.dur), e = s5(u); const P = f.home || (this.tr && !mv ? this.trLast : p); this._home(f, P, H); if (f.keep) { H.x = f.p.x; H.z = f.p.z; H.yaw = f.yaw; H.pitch = 0; H.lie = 0; }
        else if (mv) { this._gaitTarget(f, Math.max(0, f.dur - f.t), g, dx, dz, legYaw); H.x = f.tx; H.z = f.tz; H.yaw = f.tyaw; H.pitch = f.ic = g.ic * 0.5 * D; f.ic /= D; H.lie = 0; }
        const gy = this._normal(H.x, H.z, H.yaw, v4); this._plant(f, H.x, gy, H.z, v4, H.yaw, H.pitch, H.lie, H.lieH, H.roll, pp);
        if (u >= 1) { const keep = f.keep; f.keep = false; f.mode = 'plant'; f.p.set(H.x, gy, H.z); f.n.copy(v4); f.yaw = H.yaw; f.pitch = H.pitch; f.lie = H.lie; f.lieH = H.lieH; f.roll = H.roll; f.home = null; this._land(f, keep ? 1.5 : 0.6); }
        else { f.A.lerpVectors(f.A0, pp.A, e); f.A.y += f.arc * sc * 4 * u * (1 - u) * (1 - 0.3 * u); f.Q.copy(f.Q0).slerp(pp.Q, e); f.pitch = lerp(f.pitch, H.pitch, e); if (f.arc > 0.03) f.Q.multiply(q2.setFromAxisAngle(XA, 0.28 * Math.sin(Math.PI * u) * (1 - u))); f.toe = lerp(f.toe0, pp.toe, e); f.A.y += softplus(this._clear(f, 0) - 0.03 * (H.lie > 0.5 ? e : f.lie0 > 0.5 ? 1 - e : 0), 0.003); }
      }
      if (f.mode === 'plant') { this._plant(f, f.p.x, f.p.y, f.p.z, f.n, f.yaw, f.pitch, f.lie, f.lieH, f.roll, pp); f.A.copy(pp.A); f.Q.copy(pp.Q); f.toe = pp.toe; }
      // a target that jumps (edge of a stair, a step that turns into a stride) is melted away instead of followed at once
      if (first || !f.raw) { (f.raw ||= new V3()).copy(f.A); (f.jo ||= new V3()).set(0, 0, 0); } else { v3.subVectors(f.A, f.raw); f.raw.copy(f.A); if ((this.node === 'stand' || this.node === 'crouch') && (!this.tr || this.tr.from !== 'prone') && v3.length() > (3 + 3.2 * speed) * dt + 0.03) { f.jo.sub(v3); if (f.jo.lengthSq() > 0.49) f.jo.setLength(0.7); } if (f.jo.lengthSq() > 1e-7) { f.jo.multiplyScalar(Math.exp(-13 * dt)); f.A.add(f.jo); const nd = this._clear(f, 0); if (nd > 0) f.A.y += nd; } }
      f.ph = ph;
    }
    // --- standing still: bring stray feet home, one at a time (this is also how the body turns in place)
    if (!mv && !this.tr && !first && this.feet[0].mode === 'plant' && this.feet[1].mode === 'plant') {
      this.stepWait = Math.max(0, (this.stepWait || 0) - dt); let worst = null, we = 1; const pr = this.node === 'prone', kn = this.node === 'kneel';
      for (const f of this.feet) { this._home(f, p, H); const d = Math.hypot(H.x - f.p.x, H.z - f.p.z) / sc, y = Math.abs(wrapPi(H.yaw - f.yaw)); const e = d / (pr ? 0.10 : kn ? 0.09 : 0.085) + y / (pr ? 0.35 : 0.42); if (e > we) { we = e; worst = f; } }
      if (worst && this.stepWait <= 0) { this._step(worst, pr ? 0.34 : lerp(0.40, 0.27, clamp01((we - 1) / 2)), pr ? 0.012 : kn ? 0.03 : 0.055 + 0.01 * Math.min(3, we), null); worst.keep = false; this.stepWait = we > 2 ? 0.02 : 0.1; }
    }
  }
  _hipY(p) { return this.root.y + (p[I.hy] + SIDE[0].thigh.y) * this.scale; }
  _plantSeat(f, base, p, o, out) { // foot on a moving floor: ground frame = root frame
    const sc = this.scale, pitch = p[I.fpitchL + o], lie = p[I.flieL + o], roll = p[I.frollL + o]; q0.copy(this.rootQ).multiply(q1.setFromAxisAngle(UP, p[I.fyawL + o])); out.Q.copy(q0).multiply(q1.setFromAxisAngle(XA, -pitch)); if (roll) out.Q.multiply(q2.setFromAxisAngle(ZA, roll));
    const piv = pitch >= 0 ? HEEL : BALL[f.i]; v5.set(0, ANKLE, 0).add(piv).applyQuaternion(q0); v6.copy(piv).applyQuaternion(out.Q); out.A.copy(base).addScaledVector(v5, sc).addScaledVector(v6, -sc); out.toe = pitch < 0 ? Math.min(-pitch, TOE_MAX) * (1 - lie) : 0;
    if (lie > 0) { v5.copy(base).addScaledVector(v3, p[I.fhL + o] * sc); out.A.lerp(v5, lie); } return out;
  }
  /** Height the foot must rise so that heel, ball and toe tip clear the terrain. */
  _clear(f, margin) {
    const sc = this.scale, t = f.toe, T = BALL[f.i], ct = Math.cos(t), st = Math.sin(t); let need = -1; for (let k = 0; k < 3; k++) { if (k === 0) v5.copy(HEEL); else if (k === 1) v5.set(T.x, T.y - 0.022, T.z); else v5.set(T.x, T.y - 0.022 * ct + 0.076 * st, T.z + 0.022 * st + 0.076 * ct); v5.applyQuaternion(f.Q).multiplyScalar(sc).add(f.A); need = Math.max(need, this.ground(v5.x, v5.z) + margin - v5.y); } return need;
  }
  _gaitTarget(f, rem, g, dx, dz, legYaw) {
    const p = this.p, sc = this.scale, yr = this.yawRate * rem, sg = f.i ? -1 : 1, c2 = Math.cos(yr * 0.5), s2 = Math.sin(yr * 0.5), ex = dx * c2 + dz * s2, ez = dz * c2 - dx * s2; // path curves with the turn
    const side = Math.abs(Math.sin(this.moveA - this.legYaw.x)), reach = g.strike * sc * (this.back ? 0.72 : 1 - 0.3 * side) * (1 + clamp(-(this.ax * dx + this.az * dz) * 0.03, -0.15, 0.3));
    const yaw = legYaw + yr, w = (g.width + 0.05 * side + (this.s.limp ? 0.02 : 0)) * sc, cx = Math.cos(yaw), sx = -Math.sin(yaw), hz = p[I.hz] * sc, lean = Math.tan(this.turnLean || 0) * -0.42 * sc * 0;
    f.tx = this.root.x + this.vx.x * rem + ex * reach + cx * (w * sg + lean) + Math.sin(yaw) * hz; f.tz = this.root.z + this.vz.x * rem + ez * reach + sx * (w * sg + lean) + Math.cos(yaw) * hz; f.tyaw = yaw + sg * g.toeOut * D;
    const st = this.stair; if (st) { const ah = 0.07 * sc, fx = Math.sin(f.tyaw) * ah, fz = Math.cos(f.tyaw) * ah; let i = this._tread(f.tx + fx, f.tz + fz); if (i >= 0) { const t = this.trF2; if (f.trS === st && Math.abs(t - f.trI - 0.5) < 0.9) i = f.trI; f.trS = st; f.trI = i; const k = (i + 0.5 - t) * st.len / st.treads; f.tx += st.s * k; f.tz += st.c * k; } else f.trS = null; }
  }

  // ------------------------------------------------------------------ pelvis, spine, legs
  _pelvis(s, dt, seated) {
    const p = this.p, H = this.H, G = this.G.hips; let sup = 0;
    if (!seated && this.cw < 0.05 && !this.rootOv && this.node !== 'prone') { const a = (this.feet[0].p.y - this.root.y) / this.scale, b = (this.feet[1].p.y - this.root.y) / this.scale; sup = this.moving ? -Math.max(0, -this.slope) * (this.gp.strike + 0.10) * 0.95 - Math.max(0, this.slope) * 0.10 : clamp(lerp((a + b) / 2, Math.min(a, b), 0.5), -0.3, 0.15); }
    if (this.first) this.sup.snap(sup); else this.sup.step(dt, sup, 0.12);
    H.set(p[I.hx], p[I.hy] + this.sup.x * (1 - ss(0.4, 1, this.tiltW)), p[I.hz]); eul(G.q, p[I.pyaw], p[I.ppitch], p[I.pside], p[I.ptwist]);
    let need = 0; for (const f of this.feet) {
      const i = f.i; this.ankle[i].copy(f.A); this.toLocal(this.ankle[i]); this.ankQ[i].copy(this.rootQi).multiply(f.Q); const u = f.mode === 'gait' ? clamp01((f.ph - f.ph0) / (1 - f.ph0)) : 0, rw = f.mode === 'gait' ? Math.max(1 - ss(0, 0.3, u), ss(0.75, 1, u)) : 1;
      v1.copy(SIDE[i].thigh).applyQuaternion(G.q).add(H); const A = this.ankle[i], L = 0.8425, r2 = (v1.x - A.x) ** 2 + (v1.z - A.z) ** 2, top = A.y + Math.sqrt(Math.max(0.01, L * L - r2)); const over = v1.y - top; f.over = over; need = Math.max(need, rw * softplus(over, 0.006));
    }
    H.y -= Math.min(need, 0.3); this.drop = need; G.p.copy(H);
  }
  _spine(s, dt) {
    const p = this.p, G = this.G, dy = clamp(wrapPi(p[I.cyaw] - p[I.pyaw]), -0.95, 0.95); eul(q0, p[I.pyaw] + dy, p[I.cpitch], p[I.cside], p[I.ctwist]);
    this._chain(q0);
  }
  _chain(Qu) { const G = this.G; q1.copy(G.hips.q).invert().multiply(Qu); if (q1.w < 0) q1.set(-q1.x, -q1.y, -q1.z, -q1.w);
    G.spine.q.copy(G.hips.q).multiply(q2.copy(IDQ).slerp(q1, 0.30)); G.chest.q.copy(G.hips.q).multiply(q2.copy(IDQ).slerp(q1, 0.66)); G.upper.q.copy(Qu);
    G.spine.p.copy(O.spine).applyQuaternion(G.hips.q).add(G.hips.p); G.chest.p.copy(O.chest).applyQuaternion(G.spine.q).add(G.spine.p); G.upper.p.copy(O.upper).applyQuaternion(G.chest.q).add(G.chest.p); G.neck.p.copy(O.neck).applyQuaternion(G.upper.q).add(G.upper.p); }
  _legs(s) {
    const p = this.p, b = this.b, Gh = this.G.hips;
    for (let i = 0; i < 2; i++) {
      const S = SIDE[i], o = i * 10, A = this.ankle[i], K = this.knee[i], f = this.feet[i]; v1.copy(S.thigh).applyQuaternion(Gh.q).add(Gh.p); // hip joint
      // the knee points along the leg's own front (hip->ankle x left axis), so it can never flip when the foot travels under the body; the pose adds splay
      const up = this.node === 'stand' || this.node === 'crouch', fy = this.s.seat || this.rootOv ? p[I.fyawL + o] : wrapPi(f.yaw - this.yaw), yw = p[I.pyaw] + (up ? clamp(wrapPi(fy - p[I.pyaw]), -0.9, 0.9) * 0.55 : 0), k = p[I.kxL + o]; this.kneeK ||= [k, k]; this.kneeY ||= [yw, yw]; const e = this.first ? 1 : 1 - Math.exp(-14 * (this.dtNow || 0.016)); this.kneeK[i] += (k - this.kneeK[i]) * e; this.kneeY[i] += wrapPi(yw - this.kneeY[i]) * e;
      v4.set(Math.cos(this.kneeY[i]), 0, -Math.sin(this.kneeY[i])); v3.subVectors(A, v1); v2.crossVectors(v3, v4).normalize().addScaledVector(v4, this.kneeK[i]).normalize();
      if (f.mode === 'gait') { // swing leg: the knee follows the measured curve (a nearly straight leg is too sensitive to the ankle distance), never snaps straight
        const kd = (k) => Math.sqrt(S.l1 * S.l1 + S.l2 * S.l2 + 2 * S.l1 * S.l2 * Math.cos(k)), y0 = A.y; v3.subVectors(A, v1); let d = v3.length(); const d0 = d; d = lerp(d, kd(f.fkKnee), f.kc * ss(0, 0.2, f.u) * (1 - ss(0.72, 1, f.u))); const ds = SOFT[0], dm = SOFT[1], sw = ss(0, 0.12, f.u) * (1 - ss(0.93, 1, f.u)); if (d > ds) d = lerp(d, ds + (dm - ds) * (1 - Math.exp(-(d - ds) / (dm - ds))), sw); A.copy(v1).addScaledVector(v3, d / d0);
        const low = y0 - (f.A.y - f.lowY) / this.scale - 0.004; A.y += softplus(low - A.y, 0.002); }
      const reach = twoBone(v1, A, S.l1, S.l2, v2, K); this.err.reach[i] = reach;
      if (K.y < 0.30 && !this.s.seat && !this.rootOv) { const g = this.groundLocal(K.x, K.z) + this.minKnee; if (K.y < g) { v3.copy(v2); poleForHeight(v1, A, S.l1, S.l2, g, v3.set(i ? -1 : 1, 0, 0.2), v2); twoBone(v1, A, S.l1, S.l2, v2, K); } }
      v3.subVectors(K, v1); v4.subVectors(A, K); hinge(q0, q1, v3, v4, v2); q0.multiply(S.rThigh); q1.multiply(S.rShin); // global thigh, shin
      b['thigh' + S.s].quaternion.copy(Gh.q).invert().multiply(q0); b['shin' + S.s].quaternion.copy(q0).invert().multiply(q1);
      q2.copy(q1).invert().multiply(this.ankQ[i]); limitAngle(q2, 80 * D); b['foot' + S.s].quaternion.copy(q2); b['toes' + S.s].quaternion.setFromAxisAngle(XA, -f.toe);
    }
  }

  // ------------------------------------------------------------------ weapon
  _useWeapon(w) {
    const had = this.weaponSeen; this.weapon = w; this.wInit = false; if (w && had && !this.first) { this.wPos.fromArray(HOLDS.sling.p); this.wPos.x = -0.12; eul(this.wQ, ...HOLDS.sling.r); this.wInit = true; } /* a new gun comes from the back */ this.weaponSeen = true; if (!w) { this.ws = null; return; } const nm = (w.userData.kind || w.name || '').toLowerCase(), d = WDEF[/rpg|launch/.test(nm) ? 'rpg' : /smg/.test(nm) ? 'smg' : /carb|lmg|mmg|shotgun|^gl$|^ak|^ar/.test(nm) ? 'carbine' : 'sniper'], ws = this.ws = { bipodH: d.hb, rpg: d === WDEF.rpg, smg: d === WDEF.smg, heavy: /amr|mmg|lmg5/.test(nm) };
    if (w.parent !== this.rig.root) this.rig.root.add(w); w.position.set(0, 0, 0); w.quaternion.identity(); w.scale.setScalar(1 / this.scale); if (mode.people?.parentsFirst) w.updateWorldMatrix(true, true); /* the body may just have been moved: parents first, or the grips end up as places on the map */ else w.updateMatrixWorld(true); m0.copy(w.matrixWorld).invert();
    const get = (n, def) => { const o = w.getObjectByName(n); if (o) { o.updateWorldMatrix(true, false); return new V3().setFromMatrixPosition(o.matrixWorld).applyMatrix4(m0); } return def ? new V3(...def) : null; };
    ws.gripR = get('socket_gripR', [0, 0, 0]); ws.gripL = get('socket_gripL', d.gripL); ws.butt = get('socket_butt', d.butt); ws.eye = get('socket_scopeEye', null) || get('socket_sight', d.scopeEye); ws.mag = get('socket_magGrab', [0, -0.09, 0.12]); ws.rocket = get('socket_rocket', [0, 0.10, 0.5]); if (ws.rpg) ws.butt.set(0, ws.rocket.y, Math.min(-0.18, ws.butt.z * 0.5)); /* the tube lies on the shoulder, the sight sits left of it */ if (ws.rpg) ws.eye.x = Math.max(ws.eye.x, 0.095); ws.bipod = d === WDEF.sniper ? get('BipodL', w.children.length > 3 ? null : d.bipod) : null; { const bp = get('socket_bipod', null); if (bp) { ws.bipod = bp; const f = get('socket_footL', null); ws.bipodH = w.userData.bipodLength || (f && f.y < bp.y - 0.1 ? bp.y - f.y : 0.2266); } if (ws.bipod) ws.bipod.x = 0; } ws.muzzle = get('socket_muzzle', d.muzzle); ws.long = ws.muzzle.z > 0.7;
    if (this.scale !== 1) for (const k of ['gripR', 'gripL', 'butt', 'eye', 'bipod', 'muzzle']) ws[k]?.multiplyScalar(1 / this.scale);
  }
  _weapon(s, dt, first) {
    if ((s.weapon || null) !== this.weapon) this._useWeapon(s.weapon || null); const w = this.weapon, p = this.p, G = this.G; if (!w) { this.shW.step(dt, 0, 0.1); return; } const ws = this.ws, sp = this.sp, hold = s.weaponHold || 'ready';
    const aw = this.aimW.x, prone = this.node === 'prone' ? (this.tr ? ss(0.52, 0.94, this.trT / this.tr.dur) : 1) : (this.tr && this.tr.from === 'prone' ? 1 - ss(0, 0.25, this.trT / this.tr.dur) : 0), carried = hold === 'sling' || hold === 'none' || this.weaponOff;
    const lame = s.hurt && s.hurt[0] && !s.seat ? 1 : 0, wl = clamp01(s.wall || 0), shT = carried || (lame && this.node !== 'prone') ? 0 : (1 - wl) * Math.max(aw, hold === 'shoulder' ? 1 : 0, prone * (1 - this.cw)); const sh = first ? this.shW.snap(shT) : this.shW.step(dt, shT, shT > this.shW.x ? 0.05 : 0.09); this.sh = s5(sh);
    // --- carry position in the chest frame
    let h = carried ? HOLDS.sling : lame && aw > 0.25 ? HOLDS.hip : hold === 'hand' || lame ? HOLDS.hand : this.node === 'sit' || this.node === 'sitOut' || this.node === 'ride' || this.node === 'bench' ? HOLDS.sit : ws.rpg ? HOLDS.rpg : hold === 'low' ? HOLDS.low : ws.smg ? HOLDS.smg : ws.heavy ? HOLDS.heavy : HOLDS.ready; v1.fromArray(h.p); eul(q0, h.r[0], h.r[1], h.r[2]);
    if (!carried) {
      const lowS = hold === 'hand' || ws.rpg ? 0 : this.lowF = damp(this.lowF ?? 0, this.node === 'crouch' || this.node === 'kneel' ? 1 : 0, 6, dt); if (lowS > 0.001) { v1.lerp(v2.fromArray(HOLDS.kneel.p), lowS); q0.slerp(eul(q1, ...HOLDS.kneel.r), lowS); }
      const jog = ss(1.6, 2.6, this.speed), run = ss(4.0, 5.2, this.speed); if (jog > 0 && hold !== 'hand' && !ws.rpg) { v1.lerp(v2.fromArray(HOLDS.port.p), jog); q0.slerp(eul(q1, ...HOLDS.port.r), jog); v1.lerp(v2.fromArray(HOLDS.run.p), run); q0.slerp(eul(q1, ...HOLDS.run.r), run); }
      if (wl > 0.01 && this.node !== 'prone') { v1.lerp(v2.fromArray(HOLDS.high.p), wl); q0.slerp(eul(q1, ...HOLDS.high.r), wl); }
      if (this.cw > 0.01) { v1.lerp(v2.fromArray(HOLDS.crawl.p), this.cw); v1.x += Math.cos(this.crawlPh * 6.2831853) * 0.03 * this.cw; q0.slerp(eul(q1, ...HOLDS.crawl.r), this.cw); }
      const lowN = this.tr && (this.tr.to === 'prone' || this.tr.from === 'prone') ? Math.sin(Math.PI * clamp01(this.trT / this.tr.dur)) : 0; if (lowN > 0) { v1.lerp(v2.set(-0.17, 0.09, 0.36), lowN * 0.9); q0.slerp(eul(q1, 0.18, -1.0, 0.1), lowN * 0.85); }
      if (this.gw > 0.01) { const P = 6.2831853 * this.phase, k = this.gw * lerp(0.35, 1, jog); v1.x += Math.cos(P - 0.5) * 0.020 * k; v1.y += Math.cos(2 * (P - 6.2831853 * this.gp.top) - 1.0) * -0.012 * k; v1.z += Math.cos(2 * P) * 0.006 * k; q0.premultiply(eul(q1, Math.cos(P - 0.7) * 0.09 * k, Math.sin(2 * P - 0.4) * 0.035 * k, Math.cos(P - 0.6) * 0.06 * k)); }
    }
    // carried weight lags the chest a little
    if (!first && dt > 1e-4) { v3.copy(G.upper.p); this.toWorld(v3); v4.subVectors(v3, this.prevChest).divideScalar(dt); if (v4.lengthSq() < 400) { v5.subVectors(v4, this.prevChestV).multiplyScalar(1 / dt); const l = v5.length(); if (l > 30) v5.multiplyScalar(30 / l); v5.applyQuaternion(this.rootQi); sp.wy.kick(-v5.y * dt * 0.07); sp.wp.kick(v5.y * dt * 0.22); sp.wyaw.kick(-v5.x * dt * 0.25); } this.prevChestV.copy(v4); this.prevChest.copy(v3); } else { this.prevChest.copy(G.upper.p); this.toWorld(this.prevChest); this.prevChestV.set(0, 0, 0); }
    sp.wy.step(dt); sp.wp.step(dt); sp.wyaw.step(dt); v1.y += clamp(sp.wy.x, -0.03, 0.03); q0.premultiply(eul(q1, clamp(sp.wyaw.x, -0.12, 0.12), clamp(sp.wp.x, -0.12, 0.12), 0));
    if (!this.wInit || first) { this.wPos.copy(v1); this.wQ.copy(q0); this.wInit = true; } else { const k = 1 - Math.exp(-(ws.heavy || ws.rpg ? 7.5 : ws.smg ? 13 : 11) * dt); this.wPos.lerp(v1, k); this.wQ.slerp(q0, k); }
    const lean = carried || this.node === 'prone' || (this.tr && (this.tr.to === 'prone' || this.tr.from === 'prone')) ? 1 : 0.45; this.leanF = first ? lean : damp(this.leanF ?? lean, lean, 5, dt);
    const cyw = p[I.pyaw] + clamp(wrapPi(p[I.cyaw] - p[I.pyaw]), -0.95, 0.95); eul(qB, cyw, p[I.cpitch] * this.leanF, p[I.cside] * lerp(0.5, 1, this.leanF), p[I.ctwist]);
    const P = this.wPosR.copy(this.wPos).applyQuaternion(G.upper.q).add(G.upper.p), Q = this.wQR.copy(qB).multiply(this.wQ);
    if (this.sh > 0.0005) this._shoulder(s, dt, prone, P, Q); else this.cheek = 0;
    w.position.copy(P); w.quaternion.copy(Q);
  }
  /** Butt in the shoulder pocket, bore on the aim line. Prone also lifts the chest until the bipod stands on the ground. */
  _shoulder(s, dt, prone, P, Q) {
    const p = this.p, G = this.G, ws = this.ws, sp = this.sp, exact = this.aimW.x; const ay = lerp(this.aimYaw.x, this.aimRawY, exact), ap = lerp(this.aimPitch.x, this.aimRawP, exact); const wait = 1 - Math.max(exact, prone); // shouldered but not on target yet: muzzle a little low
    eul(qA, ay, -ap + wait * 0.16 - sp.recP.x * 0.05, prone > 0.5 ? 0 : -0.03 * exact); vA.set(0, 0, 1).applyQuaternion(qA);
    const pocket = (o) => (ws.rpg ? o.set(-0.125, 0.178, 0.012) : o.set(-0.098, 0.100, 0.088)).applyQuaternion(G.upper.q).add(G.upper.p);
    if (prone > 0.01 && ws.bipod) {
      pocket(vB); vC.subVectors(ws.bipod, ws.butt).applyQuaternion(qA); const gx = vB.x + vC.x, gz = vB.z + vC.z; const g = this.groundLocal(gx, gz); let want = g + ws.bipodH - vC.y; let c = p[I.cpitch]; const c0 = c;
      for (let k = 0; k < 4; k++) { const e = want - vB.y; if (Math.abs(e) < 5e-4) break; c = clamp(c - e / 0.36, 40 * D, 86 * D); const dy = clamp(wrapPi(p[I.cyaw] - p[I.pyaw]), -0.95, 0.95); eul(q0, p[I.pyaw] + dy, c, p[I.cside], p[I.ctwist]); this._chain(q0); pocket(vB); }
      const f = this.first ? c : (this.proneC = this.proneC == null ? c0 : damp(this.proneC, c, 14, dt)); if (prone < 1 || Math.abs(f - c) > 1e-4) { const cc = lerp(c0, f, prone), dy = clamp(wrapPi(p[I.cyaw] - p[I.pyaw]), -0.95, 0.95); eul(q0, p[I.pyaw] + dy, cc, p[I.cside], p[I.ctwist]); this._chain(q0); pocket(vB); } if (this.first) this.proneC = c; vB.y += clamp(want - vB.y, -0.05, 0.05) * prone; this.bipodGap = want - vB.y;
    } else { this.proneC = null; pocket(vB); }
    vC.copy(ws.butt).applyQuaternion(qA); vB.sub(vC).addScaledVector(vA, -clamp(sp.rec.x, -0.02, 0.06));
    // --- the eye finds the sight: neck bends to the stock, the rest is taken by sliding the butt in the pocket
    const cw = this.cheek = Math.min(1, exact * 1.02) * ss(0.25, 0.95, this.sh); if (cw > 0.01) {
      eul(this.headAim ||= new Q4(), ay, -ap + 13 * D, (ws.rpg ? 4 : prone > 0.5 ? 8 : 14) * D); const qh = this.headAim; v1.copy(ws.eye).applyQuaternion(qA).add(vB); // where the eye should be
      this._neckTo(v1, qh, 1); v2.subVectors(v1, this.eyePos); const al = v2.dot(vA); v2.addScaledVector(vA, -al); this.err.cheek = v2.length(); this.err.relief = al; const l = v2.length(), m = 0.055; if (l > m) v2.multiplyScalar(m / l); vB.addScaledVector(v2, -cw);
    }
    const k = this.sh; if (k >= 0.9995) { P.copy(vB); Q.copy(qA); } else { P.lerp(vB, k); P.y += Math.sin(Math.PI * k) * 0.02; Q.slerp(qA, k); }
  }
  /** Rotate the neck so that the right eye reaches E while the head keeps orientation qh. */
  _neckTo(E, qh, k) {
    const G = this.G; v3.copy(O.eyeR).applyQuaternion(qh); v3.subVectors(E, v3).sub(G.neck.p); q1.copy(G.upper.q).slerp(qh, 0.42); v4.copy(O.head).applyQuaternion(q1).normalize(); q2.setFromUnitVectors(v4, v3.normalize()); limitAngle(q2, 54 * D); G.neck.q.copy(q2).multiply(q1);
    G.head.q.copy(qh); G.head.p.copy(O.head).applyQuaternion(G.neck.q).add(G.neck.p); this.eyePos.copy(O.eyeR).applyQuaternion(qh).add(G.head.p);
  }

  _head(s, dt) {
    const p = this.p, G = this.G, cw = this.weapon ? this.cheek || 0 : 0; // free look
    const cyw = p[I.pyaw] + clamp(wrapPi(p[I.cyaw] - p[I.pyaw]), -0.95, 0.95); const follow = 0.25; let y = this.hy.x * p[I.look] + p[I.hyaw]; const base = cyw * follow * (1 - Math.min(1, Math.abs(this.hy.x) * 2)); y += base; y = cyw + clamp(wrapPi(y - cyw), -1.25, 1.25); let pi = this.hp.x * p[I.look] + p[I.hpitch] + this.br * this.breath.depth * -0.012; const rel = clamp(pi - p[I.cpitch], -1.32, 0.8); pi = p[I.cpitch] + rel;
    eul(qB, y, pi, p[I.hroll] + clamp(wrapPi(y - cyw), -1, 1) * -0.06); G.neck.q.copy(cw > 0 ? qC.copy(G.neck.q) : IDQ);
    const fq = q3.copy(G.upper.q).slerp(qB, 0.46); // free neck
    if (cw > 0.01) { G.neck.q.copy(fq).slerp(qC, cw); G.head.q.copy(qB).slerp(this.headAim, cw); } else { G.neck.q.copy(fq); G.head.q.copy(qB); }
    G.head.p.copy(O.head).applyQuaternion(G.neck.q).add(G.neck.p); this.eyePos.copy(O.eyeR).applyQuaternion(G.head.q).add(G.head.p);
    // eyes lead the head and make small saccades
    this.eyeT -= dt; if (this.eyeT < 0) { this.eyeT = 0.5 + this.rng() * 2.4; this.eyeX = (this.rng() - 0.5) * 0.22; this.eyeY = (this.rng() - 0.5) * 0.09; } const ex = clamp(wrapPi(this.lookY - y) + this.eyeX * (1 - cw), -0.5, 0.5), ey = clamp(this.lookP - pi * (s.look ? 1 : 0) + this.eyeY * (1 - cw), -0.32, 0.32);
    eul(q0, ex * (1 - cw), ey * (1 - cw), 0); this.b.eyeL.quaternion.slerp(q0, 1 - Math.exp(-30 * dt)); this.b.eyeR.quaternion.copy(this.b.eyeL.quaternion);
  }

  // ------------------------------------------------------------------ arms
  /** Free arm from joint angles (radians) in the chest frame: writes wrist, hand quaternion and elbow pole. */
  armFK(i, flex, abd, tw, elbow, pron, wf, W, Q, pole) {
    const S = SIDE[i], G = this.G.upper; q0.setFromAxisAngle(XA, -flex); q1.setFromAxisAngle(ZA, S.sg * (abd - 45 * D)); q0.multiply(q1); q1.setFromAxisAngle(S.upAx, tw * S.sg); q0.multiply(q1); qA.copy(G.q).multiply(q0); // upper arm
    v1.copy(S.clav).applyQuaternion(G.q).add(G.p); v2.copy(S.upperArm).applyQuaternion(G.q).add(v1); v3.copy(S.foreArm).applyQuaternion(qA).add(v2); q1.setFromAxisAngle(S.elbowAx, elbow); qB.copy(qA).multiply(q1); W.copy(S.hand).applyQuaternion(qB).add(v3);
    pole.set(0, 0, -1).applyQuaternion(qA); Q.copy(qB).multiply(q1.setFromAxisAngle(S.foreAx, pron * S.sg)); if (wf) Q.multiply(q1.setFromAxisAngle(ZA, -wf * S.sg)); return W;
  }
  /** Actions call these: blend an arm toward joint angles (deg) or toward a point (chest frame) with fingers f / palm n directions (chest frame). */
  setArmFK(i, w, flex, abd, tw, elbow, pron = 0, wf = 0, pose = null) { const a = this.arms[i]; if (w <= 0.001 || w < a.w) return; a.w = w; a.pose = pose; a.fk = true; const A = (a.a ||= [0, 0, 0, 0, 0, 0]); A[0] = flex * D; A[1] = abd * D; A[2] = tw * D; A[3] = elbow * D; A[4] = pron * D; A[5] = wf * D; }
  setArmIK(i, w, x, y, z, fx, fy, fz, nx, ny, nz, pose = null, frame = 'upper', pal = PALM.flat) { const a = this.arms[i]; if (w <= 0.001 || w < a.w) return; a.w = w; a.pose = pose; a.fk = false; a.frame = frame; a.pal = pal; (a.t ||= new V3()).set(x, y, z); (a.f ||= new V3()).set(fx, fy, fz); (a.n ||= new V3()).set(nx, ny, nz); }

  _grip(name, socket, Qw, Pw, W, Q) { const g = GRIPS[name]; v1.fromArray(g.f); v2.fromArray(g.n); handQuat(Q, g.side, v1, v2).premultiply(Qw); palmPoint(v3, g.side, g.p).applyQuaternion(Q); return W.copy(socket).applyQuaternion(Qw).add(Pw).sub(v3); }
  _arms(s, dt, first) {
    this.dtNow = dt; const p = this.p, G = this.G, ws = this.ws, hold = s.weaponHold || 'ready', carried = !ws || hold === 'sling' || hold === 'none' || this.weaponOff, sp = this.sp; const P = 6.2831853 * this.phase, g = this.gp, gw = this.gw;
    for (let i = 0; i < 2; i++) {
      const S = SIDE[i], W = this.wrist[i], Q = this.handQ?.[i] || (this.handQ = [new Q4(), new Q4()])[i], pole = v7; let pose = 'relaxed'; const arm = this.arms[i];
      const dead = s.hurt && s.hurt[i] && !s.seat ? 1 : 0, gwT = carried || dead ? 0 : (i === 0 && hold === 'hand' ? 0 : 1); const grip = first ? this.gripW[i].snap(gwT) : this.gripW[i].step(dt, gwT, 0.12);
      // --- free arm: hang or swing against the leg of the same side
      if (grip < 0.999) {
        const sw = -Math.cos(P + (i ? Math.PI : 0)), amp = g.arm * gw * D * (dead ? 0.25 : 1), run = ss(1.8, 3, this.speed) * gw; const fl = 5 * D + sw * amp + run * -6 * D - p[I.cpitch] * 0.75 * (this.node === 'stand' ? 1 : 0.4), el = (13 + 3 * this.br * this.breath.depth) * D * (1 - gw) + gw * (g.elbow * D + Math.max(0, sw) * 16 * D * (1 - run * 0.4) - run * Math.max(0, -sw) * 14 * D);
        this.armFK(i, fl, (8 + run * 6 + Math.abs(p[I.cside]) * 0) * D + p[I.cside] * S.sg * -0.6, (22 + run * 26) * D, el, 12 * D, 4 * D, W, Q, pole);
        if (this.node === 'drive' && s.grips) { /* wheel targets come through s.grips */ }
      }
      if (grip > 0.001 && ws) {
        const sock = i ? ws.gripR : ws.gripL; vA.copy(sock); vG.copy(W); qC.copy(Q); vC.copy(pole);
        const rear = !i && ws.bipod && this.node === 'prone' ? 1 - this.cw : 0; this.rearW = !i ? (first ? rear : damp(this.rearW || 0, rear, 7, dt)) : this.rearW;
        this._grip(i ? 'gripR' : 'gripL', vA, this.wQR, this.wPosR, W, Q);
        if (!i && this.rearW > 0.005) { v4.copy(W); qA.copy(Q); vB.set(0, ws.butt.y - 0.075, ws.butt.z + 0.13); this._grip('rearL', vB, this.wQR, this.wPosR, W, Q); const k = ss(0, 1, this.rearW); W.lerpVectors(v4, v6.copy(W), k); W.y -= Math.sin(Math.PI * k) * 0.05; Q.copy(qA.slerp(Q, k)); }
        if (!i && this.rearW < 0.02) { // carry: the support hand slides back along the fore-end when the reach runs out
          v4.copy(S.clav).add(S.upperArm).applyQuaternion(G.upper.q).add(G.upper.p); const max = (S.a1 + S.a2) * 0.955; let d = W.distanceTo(v4); if (d > max) { v5.set(0, 0, 1).applyQuaternion(this.wQR); v6.subVectors(W, v4); const b = v6.dot(v5), c = v6.lengthSq() - max * max, disc = b * b - c; let t = disc > 0 ? b - Math.sqrt(disc) : b; t = clamp(t, 0, vA.z - 0.10); W.addScaledVector(v5, -t); }
        }
        const o = i * 3, dn = p[I.elbowDown]; v4.set(p[I.exL + o], p[I.eyL + o], p[I.ezL + o]); if (this.sh > 0.01 && this.node !== 'prone') { if (ws.rpg) v5.set(i ? -0.5 : 0.35, -0.85, i ? -0.1 : 0.1); else if (ws.bipod) v5.set(i ? -0.75 : 0.30, i ? -0.62 : -0.95, i ? -0.25 : 0.0); else v5.set(i ? -0.48 : 0.22, i ? -0.85 : -0.97, i ? -0.22 : 0.0); if (this.node === 'kneel' && !i) v5.set(0.12, -1, 0.05); v4.lerp(v5, this.sh); } q0.setFromAxisAngle(UP, p[I.cyaw]); if (this.node === 'prone') v4.applyQuaternion(q0); else v4.applyQuaternion(G.upper.q); pole.copy(v4); if (dn > 0) pole.lerp(v4, 1);
        if (this.sh > 0.5 && i && this.trigger) pose = 'trigger'; else pose = !i && this.rearW > 0.5 ? 'rearBag' : GRIPS[i ? 'gripR' : 'gripL'].pose;
        if (grip < 0.999) { W.lerpVectors(vG, W, grip); Q.copy(qC.slerp(Q, grip)); pole.lerpVectors(vC, pole, grip); if (grip < 0.4) pose = 'relaxed'; }
      } else if (hold === 'hand' && i && ws) this._grip('gripR', ws.gripR, this.wQR, this.wPosR, W, Q);
      // --- hands on fixed grips (steering wheel, mounted gun, rail)
      const hg = s.grips && (i ? s.grips.R : s.grips.L), gk = (this.fixW ||= [new Follow(0), new Follow(0)])[i]; if (first) gk.snap(hg ? 1 : 0); else gk.step(dt, hg ? 1 : 0, 0.12);
      if (hg) { vB.copy(W); qC.copy(Q); vC.copy(pole); const o = i ? s.grips.R : s.grips.L, gn = (s.grips.kind || (this.node === 'drive' ? 'wheel' : 'spade')) + (i ? 'R' : 'L'); this._worldRel(o, vA, qA); this._grip(gn, v6.set(0, 0, 0), qA, vA, W, Q); pose = 'wheel'; if (this.node === 'drive') pole.set(S.sg * 0.7, -0.7, -0.1); else pole.set(S.sg * 0.9, -0.5, -0.2); if (gk.x < 0.999) { const k = clamp01(gk.x); W.lerpVectors(vB, W, k); Q.copy(qC.slerp(Q, k)); pole.lerpVectors(vC, pole, k); } }
      // --- action overlay
      if (arm.w > 0.001) { const k = Math.min(1, arm.w); vB.copy(W); qC.copy(Q); vC.copy(pole);
        if (arm.fk) { const a = arm.a; this.armFK(i, a[0], a[1], a[2], a[3], a[4], a[5], W, Q, pole); } else { const F = arm.frame === 'head' ? G.head : arm.frame === 'root' ? null : G.upper; v4.copy(arm.f); v5.copy(arm.n); handQuat(Q, i, v4, v5); if (F) Q.premultiply(F.q); v6.copy(arm.t); if (F) v6.applyQuaternion(F.q).add(F.p); palmPoint(v4, i, arm.pal).applyQuaternion(Q); W.copy(v6).sub(v4); pole.set(S.sg * 0.75, -0.65, -0.15).applyQuaternion(G.upper.q); }
        W.lerpVectors(vB, W, k); Q.copy(qC.slerp(Q, k)); pole.lerpVectors(vC, pole, k); if (k > 0.5 && arm.pose) pose = arm.pose; }
      // --- hand on the ground while going down or getting up
      const gwn = p[(i ? I.gR : I.gL)]; if (gwn > 0.01) { const gx = p[i ? I.gxR : I.gxL], gz = p[i ? I.gzR : I.gzL], gy = this.groundLocal(gx, gz), k = ss(0, 0.55, gwn); v4.set(S.sg * 0.25, -0.1, 1).normalize(); v5.set(0, -1, -0.08); handQuat(qA, i, v4, v5); palmPoint(v5, i, PALM.flat).applyQuaternion(qA); v6.set(gx, gy + 0.012, gz).sub(v5); W.lerp(v6, k); W.y += Math.sin(Math.PI * k) * 0.04; Q.slerp(qA, k); pole.lerp(v4.set(S.sg * 0.6, 0.1, -0.8), k); if (k > 0.5) pose = 'spread'; }
      // --- caller override (bolt, magazine, rail)
      const h = this.hands[i]; h.w = damp(h.w, h.tw, h.rate || 26, dt); if (h.tw >= 1 && h.w > 0.995) h.w = 1; if (h.w > 0.004) {
        const gn = GRIPS[h.grip || h.pose] && GRIPS[h.grip || h.pose].side === i ? h.grip || h.pose : h.pose === 'boltR' ? (i ? 'boltR' : 'boltL') : h.pose === 'magL' ? (i ? 'magR' : 'magL') : i ? 'gripR' : 'gripL';
        if (h.obj) { this._worldRel(h.obj, vA, qA); if (h.quat) { h.Q.copy(qA).multiply(h.quat); h.W.copy(h.pos).applyQuaternion(qA).add(vA); } else this._grip(gn, h.pos, h.follow || !ws ? qA : this.wQR, vA, h.W, h.Q); }
        else { h.W.copy(h.pos); this.toLocal(h.W); if (h.quat) h.Q.copy(this.rootQi).multiply(h.quat); else h.Q.copy(Q); palmPoint(v3, i, GRIPS[gn].p).applyQuaternion(h.Q); h.W.sub(v3); }
        if (h.fromW > 0) { h.fromW = Math.max(0, h.fromW - dt * 7); const e = ss(0, 1, h.fromW); h.W.lerp(h.W0, e); h.Q.slerp(h.Q0, e); } const k = ss(0, 1, h.w); W.lerp(h.W, k); Q.slerp(h.Q, k); if (h.w > 0.35) pose = h.pose;
      }
      // --- shot through the arm: the muscles let go. The wrist becomes a weight on the end of the arm with the speed it had plus the blow, and strength returns
      const nb = this.numb[i]; if (nb && !first) { nb.t += dt; if (nb.t >= nb.dur) this.numb[i] = null; else { v4.copy(this.prevW ? this.prevW[i] : W); if (!nb.P) nb.P = v4.clone(); const m = ss(0.15, 1, nb.t / nb.dur), k = 6 + 520 * m * m, c = 2.2 + 30 * m; for (let q = 0, n = Math.ceil(dt * 120); q < n; q++) { const h = dt / n; nb.V.x += ((W.x - nb.P.x) * k - nb.V.x * c) * h; nb.V.y += ((W.y - nb.P.y) * k - nb.V.y * c - 9.81 * (1 - m)) * h; nb.V.z += ((W.z - nb.P.z) * k - nb.V.z * c) * h; nb.P.addScaledVector(nb.V, h); v5.copy(S.clav).add(S.upperArm).applyQuaternion(G.upper.q).add(G.upper.p); v6.subVectors(nb.P, v5); const L = v6.length(), M = (S.a1 + S.a2) * 0.985; if (L > M) { v6.multiplyScalar(1 / L); nb.P.copy(v5).addScaledVector(v6, M); const o = nb.V.dot(v6); if (o > 0) nb.V.addScaledVector(v6, -o); } if (nb.P.x * S.sg < 0.06 && nb.P.z < 0.12) nb.P.x = 0.06 * S.sg; } W.copy(nb.P); if (nb.t < nb.dur * 0.7) pose = 'relaxed'; if (this.prevW) this.prevW[i].copy(W); if (this.handV) this.handV[i] = nb.V.length(); } }
      // --- a hand cannot teleport: cap its speed and turn rate relative to the body (hidden jumps between grips, ground and gestures become quick moves)
      const pw = this.prevW ||= [new V3(), new V3()], pq = this.prevHQ ||= [new Q4(), new Q4()]; if (!first) { v4.subVectors(W, pw[i]); const l = v4.length(), hv = this.handV ||= [0, 0], m = Math.min(3.4, hv[i] + 42 * dt) * dt; hv[i] = Math.min(l, m) / dt; if (l > m) W.copy(pw[i]).addScaledVector(v4, m / l); q0.copy(pq[i]).invert().multiply(Q); const an = angleOf(q0), mr = 11 * dt; if (an > mr) { partial(q0, mr / an); Q.copy(pq[i]).multiply(q0); } } pw[i].copy(W); pq[i].copy(Q);
      this._arm(i, W, Q, pole, dt, first);
      const ov = this.fingerOv[i], F = FINGER_POSES[ov ? ov.pose : pose] || FINGER_POSES.relaxed, N = this.fingersNow[i], k = first ? 1 : 1 - Math.exp(-13 * dt), B = ov && ov.w < 1 ? FINGER_POSES[pose] || FINGER_POSES.relaxed : null; let ch = 0; for (let n = 0; n < 20; n++) { const t = B ? lerp(B[n], F[n], ov.w) : F[n], d = (t - N[n]) * k; N[n] += d; ch += Math.abs(d); } if ((ch > 1e-4 && this.lod < 2) || first) applyFingers(this.b, i, N);
    }
  }
  /** Transform of a scene object relative to our root (local metres). */
  _worldRel(o, P, Q) { o.updateWorldMatrix(true, false); o.matrixWorld.decompose(P, Q, v4); if (o === this.weapon || this._inRig(o)) { m0.compose(this.rig.root.position, this.rig.root.quaternion, this.rig.root.scale).invert(); m1.copy(o.matrixWorld).premultiply(m0); /* pose of last frame */ m0.copy(this.weapon.matrix).invert(); m1.premultiply(m0); m0.compose(this.weapon.position, this.weapon.quaternion, this.weapon.scale); m1.premultiply(m0); m1.decompose(P, Q, v4); return; } this.toLocal(P); Q.premultiply(this.rootQi); }
  _inRig(o) { if (!this.weapon) return false; for (let x = o; x; x = x.parent) if (x === this.weapon) return true; return false; }
  /** 62% of a twist goes to the twist bone; its angle slides instead of jumping when the arm turns past half a circle. */
  _twist(out, seg, i, q, ax, dt, first) { const st = (this.tws ||= [[0, 0], [0, 0]])[seg], t = 0.62 * 2 * Math.atan2(q.x * ax.x + q.y * ax.y + q.z * ax.z, q.w), m = 13 * dt; st[i] = first ? t : st[i] + clamp(t - st[i], -m, m); return out.setFromAxisAngle(ax, st[i]); }
  _arm(i, W, Q, pole, dt, first) {
    const S = SIDE[i], G = this.G.upper, b = this.b, p = this.p, el = this.elbow[i]; this.wristTarget[i].copy(W);
    // --- shoulder girdle: shrugs with the arm, reaches forward with it
    v1.copy(S.clav).applyQuaternion(G.q).add(G.p); v2.copy(S.upperArm).applyQuaternion(G.q).add(v1); v3.subVectors(W, v2); q0.copy(G.q).invert(); v3.applyQuaternion(q0); const r = clamp01(v3.length() / 0.5); v3.normalize();
    const elev = clamp((v3.y + 0.35) * 24, -4, 30) * r + p[I.clav] * 2.6 + (this.shrug || 0) * 16, prot = clamp((v3.z - 0.25) * 24 * r, -8, 22) + (this.sh > 0.01 ? this.sh * (i ? 6 : 9) : 0), back = clamp(-v3.x * S.sg * 14, 0, 12) * r; q1.setFromAxisAngle(UP, -S.sg * (prot + back * 0.6) * D); q2.setFromAxisAngle(ZA, S.sg * elev * D); q1.multiply(q2);
    const cb = b['clavicle' + S.s].quaternion; if (first) cb.copy(q1); else cb.slerp(q1, 1 - Math.exp(-18 * dt)); qA.copy(G.q).multiply(cb); v2.copy(S.upperArm).applyQuaternion(qA).add(v1); // shoulder joint
    // --- elbow: swivel angle about the shoulder-wrist axis turns toward the wanted side at a human rate, so it never flips
    { const g = this.groundLocal(W.x, W.z) + 0.035; if (W.y < g && !this.s.seat && !this.rootOv) W.y = g; this.wristTarget[i].copy(W); }
    const po = this.poleNow[i]; pole.normalize(); v6.subVectors(W, v2).normalize(); v5.copy(pole).addScaledVector(v6, -pole.dot(v6)); let low = 10, str = clamp01(v5.length() * 1.6); if (str < 1e-3) v5.copy(po); v5.normalize();
    if (!this.s.seat && !this.rootOv && v2.y < 0.75) { twoBone(v2, W, S.a1, S.a2, v5, el, 0.06); const g = this.groundLocal(el.x, el.z) + 0.042, dn = p[I.elbowDown] * (1 - this.arms[i].w) * (1 - ss(0.1, 0.5, p[i ? I.gR : I.gL])); if (dn > 0.01 || el.y < g) { v7.copy(v5); poleForHeight(v2, W, S.a1, S.a2, g, v4.set(S.sg, 0, 0).applyQuaternion(q1.setFromAxisAngle(UP, p[I.cyaw])), v7); v5.lerp(v7, el.y < g ? 1 : dn).normalize(); twoBone(v2, W, S.a1, S.a2, v5, el, 0.06); if (el.y < this.groundLocal(el.x, el.z) + 0.03) v5.copy(v7); str = 1; if (el.lowBy > -0.01) low = 30; } }
    if (first) po.copy(v5); else { po.addScaledVector(v6, -po.dot(v6)); if (po.lengthSq() < 1e-4) po.copy(v5); po.normalize(); v4.crossVectors(po, v5); const an = Math.atan2(v4.dot(v6), po.dot(v5)), st = clamp(an * (1 - Math.exp(-(low > 10 ? 48 : 17) * dt)) * str, -low * dt, low * dt); q1.setFromAxisAngle(v6, st); po.applyQuaternion(q1); } v5.copy(po); const over = twoBone(v2, W, S.a1, S.a2, v5, el, 0.06); el.lowBy = v2.y < 0.75 && !this.s.seat ? this.groundLocal(el.x, el.z) + 0.03 - el.y : 0;
    this.err.reach[i] = over; v3.subVectors(el, v2); v4.subVectors(W, el); hinge(q0, q1, v3, v4, v5); q0.multiply(S.rUp); q1.multiply(S.rFore); // global upper arm, forearm
    { // the upper arm turns at a human rate even when the hand target passes close to the shoulder
      const pv = (this.prevUA ||= [new Q4(), new Q4()])[i]; q2.copy(qA).invert().multiply(q0); if (!first) { q3.copy(pv).invert().multiply(q2); const an = angleOf(q3), mx = 24 * dt; if (an > mx) { partial(q3, mx / an); q2.copy(pv).multiply(q3); q0.copy(qA).multiply(q2); v3.copy(S.foreArm).applyQuaternion(q0); el.copy(v2).add(v3); v4.subVectors(W, el); q4.copy(S.rUp).invert(); hinge(qB, q1, v3, v4, v5); q1.multiply(S.rFore); } } pv.copy(q2); }
    // --- humeral rotation is spread down the upper arm, pronation down the forearm
    qB.copy(qA).invert().multiply(q0); twistOf(qB, S.upAx, q2); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w); this._twist(q3, 0, i, q2, S.upAx, dt, first); q4.copy(q3).invert(); const ub = b['upperArm' + S.s].quaternion.copy(qB).multiply(q4); /* swing + 38% */ b['upperArmTwist' + S.s].quaternion.copy(q3); qC.copy(qA).multiply(ub); // global of the upperArm bone
    b['foreArm' + S.s].quaternion.copy(qC).invert().multiply(q1); qB.copy(q1).invert().multiply(Q); twistOf(qB, S.foreAx, q2); if (q2.w < 0) q2.set(-q2.x, -q2.y, -q2.z, -q2.w);
    this._twist(b['foreArmTwist' + S.s].quaternion, 1, i, q2, S.foreAx, dt, first); b['hand' + S.s].quaternion.copy(qB); this.wristAngle ||= [0, 0]; q3.copy(q2).invert(); this.wristAngle[i] = angleOf(q3.premultiply(qB)); this.err.hand[i] = over;
  }

  // ------------------------------------------------------------------ write bones
  _apply(s, dt) {
    const b = this.b, G = this.G, r = this.rig.root; r.position.copy(this.root); r.quaternion.copy(this.rootQ); r.scale.setScalar(this.scale);
    b.hips.position.copy(G.hips.p); b.hips.quaternion.copy(G.hips.q); q0.copy(G.hips.q).invert(); b.spine.quaternion.copy(q0).multiply(G.spine.q); q0.copy(G.spine.q).invert(); b.chest.quaternion.copy(q0).multiply(G.chest.q); q0.copy(G.chest.q).invert(); b.upperChest.quaternion.copy(q0).multiply(G.upper.q);
    q0.copy(G.upper.q).invert(); b.neck.quaternion.copy(q0).multiply(G.neck.q); q0.copy(G.neck.q).invert(); b.head.quaternion.copy(q0).multiply(G.head.q); b.jaw.quaternion.setFromAxisAngle(XA, this.jaw * 0.36);
    const B = this.from; if (B) { // rising from a ragdoll: melt the captured pose into the animated one
      B.t += dt; const k = 1 - s5(B.t / B.dur); if (k <= 0) this.from = null; else { const L = this.rig.list; for (let i = 0; i < L.length; i++) if (L[i] !== b.hips) L[i].quaternion.slerp(B.q[i], k); v1.copy(B.hp).sub(this.root).applyQuaternion(this.rootQi).divideScalar(this.scale); b.hips.position.lerp(v1, k); q0.copy(this.rootQi).multiply(B.hq); b.hips.quaternion.slerp(q0, k); } }
    if (this.weapon) this.weapon.updateMatrix();
  }
  /** Continue from a pose captured by Ragdoll.capture(). Call after teleport(). */
  blendFrom(c, dur = 0.7) { this.from = { ...c, t: 0, dur }; }
  /** Weapon carried on the back (null to clear). It rides on the upper chest; the active weapon stays in s.weapon. */
  setBack(w) { if (this.back === w) return; this.back?.removeFromParent(); this.back = w; if (!w) return; const h = HOLDS.sling; this.b.upperChest.add(w); w.visible = true; w.scale.setScalar(1 / this.scale); w.position.fromArray(h.p); w.position.x += 0.05; eul(w.quaternion, h.r[0], h.r[1], h.r[2]); w.updateMatrix(); }
}
const H = {};
const lastFor = (e, i) => { let l = -1; for (let j = 0; j < e.length; j++) if (e[j].i === i) l = j; return l; };
export const partOf = (b = '') => (/head|neck|jaw|eye/i.test(b) ? 'head' : /arm|hand|clav|thumb|index|middle|ring|pinky/i.test(b) ? 'arm' : /thigh|shin|foot|toes/i.test(b) ? 'leg' : 'torso');
export default Animator;
