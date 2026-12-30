import * as THREE from 'three';
import { clamp, damp, noise2, makeRng } from '../core/noise.js';
import { heightAt } from '../world/height.js';
import { LAYER } from '../physics/physics.js';
import { Vehicle } from './vehicle.js';
import { AMMO } from '../core/ammo.js';
import { TruckModel } from './model.js';
import { Holes } from './decals.js';
import { fallbackGun } from './gunModel.js';
import { mode } from '../core/mode.js';
/** How much they stand. hit: how hard a round of the player's counts, cap: never more than the round itself for engine and tank, leak: fuel lost until it burns, ammo: chance that the load goes, smoke: smokes before it burns, fuse: seconds until the tank goes, blast: damage of explosions. */
const TOUGH = { hit: 3.3, cap: true, leak: 0.32, ammo: [0.12, 0.5], smoke: true, fuse: [2.4, 2.4], cook: 1.6, blast: { he: 160, fuel: 95, ammo: 75, frag: 78, nade: 135 }, ...mode.rules.trucks };
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), _o = new V3(), _m = new THREE.Matrix4(), _mi = new THREE.Matrix4(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ'), _v = new V3();
const SURF = ['metal', 'glass', 'rubber', 'wood', 'cloth'];
// energy a .338 keeps; COMBAT rescales by the round's penetration: 9 mm stops in the first sheet, rifles go through doors, only a 12.7 clears the engine block
const PASS = { body: 0.86, door: 0.86, cargo: 0.42, ammo: 0.35, engine: 0.35, tank: 0.6, hood: 0.86, chassis: 0.35, interior: 0.92, gun: 0.3, glass: 0.95, lamp: 0.8, spare: 0.35 };
const NAME = { tyreFL: 'tyreFL', tyreFR: 'tyreFR', tyreRL: 'tyreRL', tyreRR: 'tyreRR' };
const DOOR = { doorFL: 1.12, doorFR: 1.12, doorRL: 1.1, doorRR: 1.1 };
const UPX = new V3(1, 0, 0), UPY = new V3(0, 1, 0), UPZ = new V3(0, 0, 1);

export class Truck {
  constructor(ctx, spec, kit, shared, seed, show) {
    this.ctx = ctx; this.spec = spec; this.id = spec.id; this.name = spec.name; this.kit = kit; this.shared = shared; this.seed = seed; this.rng = makeRng(seed); this.isTruck = true; this.show = show;
    this.root = new THREE.Group(); this.root.name = 'truck_' + spec.name; ctx.scene.add(this.root); this.model = new TruckModel(ctx, kit, shared, this.root); const M = this.model, B = M.bones; this.holes = new Holes(M, shared.holes);
    this.v = new Vehicle(ctx, spec, new V3(spec.id * 6, -60, 0), null, this.root); this.body = this.v.body; this.wheels = this.v.w; this.loose = []; this.state = 'driving'; this.seats = []; const meta = kit.meta;
    this.wb = ['FL', 'FR', 'RL', 'RR'].map((n) => B['wheel' + n]); this.steerAxis = new V3(...meta.steerAxis);
    for (const s of meta.seats) { const n = new THREE.Object3D(); n.name = 'seat_' + s.id; n.position.set(...s.pos); n.rotation.y = s.yaw * Math.PI / 180; B.body.add(n); this.seats.push({ id: s.id, node: n, pose: s.pose, occupant: null, exit: new V3(...s.exit), door: s.door || null, truck: this }); }
    // hands on the wheel rim, turning with it
    const st = B.steer, ax = this.steerAxis, side = UPX, up = _a.crossVectors(ax, side).normalize().multiplyScalar(-1).clone(); const grip = (x) => { const o = new THREE.Object3D(); o.position.copy(side).multiplyScalar(x * 0.198).addScaledVector(up.y < 0 ? up.negate() : up, 0.045); o.rotation.x = -0.45; st.add(o); return o; }; this.wheelGrips = { L: grip(1), R: grip(-1), kind: 'wheel' }; this.steeringWheel = st;
    this.doors = Object.keys(DOOR).filter((d) => B[d]).map((d) => ({ name: d, bone: B[d], side: d[5] === 'L' ? 1 : -1, t: 0, want: 0, vel: 0, off: false })); this.panes = {}; for (const p of meta.panes) this.panes[p.name] = { hits: 0, broken: false, bone: M.index[p.name] };
    if (meta.gun) this._gun(meta.gun); this.sway = { x: 0, z: 0, y: 0, vx: 0, vz: 0, vy: 0 }; this.solids = []; this.later = [];
    this.unhit = ctx.hit.add({ name: 'truck' + this.id, truck: this, raycast: (o, d, max, mode) => this.raycast(o, d, max, mode) }); this._fx = {}; this.engLoop = null;
  }
  _gun() {
    const B = this.model.bones, real = this.ctx.humans?.weapon?.('mountedGun'), w = real || fallbackGun(), n = (k) => w.getObjectByName(k); const holder = new THREE.Object3D(); w.traverse((o) => { if (o.isMesh) o.castShadow = true; }); const own = !(n('yaw') && n('pitch'));
    if (own) { B.gunPitch.add(holder); holder.add(w); w.position.set(0, 0.03, -0.42); } else { B.body.add(holder); holder.position.copy(B.gunYaw.userData.pivot); holder.add(w); } // the real one brings its own cradle and sits on the post
    const mk = (x) => { const o = new THREE.Object3D(); o.position.set(x * 0.055, 0.0, -0.06); w.add(o); return o; }, L = n('gripL') || n('socket_gripL'), R = n('gripR') || n('socket_gripR');
    const g = (this.gun = { yawNode: own ? B.gunYaw : n('yaw'), pitchNode: own ? B.gunPitch : n('pitch'), muzzle: n('muzzle') || n('socket_muzzle'), grips: L && R ? { L, R } : { L: mk(1), R: mk(-1) }, yaw: 0, pitch: 0, recoil: 0, rv: 0, holder, model: w, own, heat: 0, shots: 0 }); g.eye = n('eye') || null; g.z0 = own ? 0 : g.pitchNode.position.z;
    /** turn toward a world point; returns the remaining error in radians */
    g.aim = (p, dt = 1 / 60) => { this.root.updateWorldMatrix(true, false); B.body.updateWorldMatrix(true, false); _a.copy(p).applyMatrix4(_mi.copy(B.body.matrixWorld).invert()).sub(B.gunPitch.userData.pivot); if (!own) _a.y += 0.05; const yw = Math.atan2(_a.x, _a.z), pw = clamp(Math.atan2(_a.y, Math.hypot(_a.x, _a.z)), -0.28, 0.75); let dy = yw - g.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); const ry = 2.2 * dt, rp = 1.5 * dt; g.yaw += clamp(dy * Math.min(1, 9 * dt), -ry, ry); g.pitch += clamp((pw - g.pitch) * Math.min(1, 9 * dt), -rp, rp); return Math.hypot(dy, pw - g.pitch); };
    /** kick the gun; the caller owns the bullet, flash and sound. Returns muzzle position and direction in world space */
    g.fire = () => { g.rv += 1.6; g.heat = Math.min(1, g.heat + 0.05); g.shots++; g.yaw += (this.rng() - 0.5) * 0.006; g.pitch += (this.rng() - 0.35) * 0.007; this.sway.vx -= 0.02; g.muzzle.updateWorldMatrix(true, false); return { pos: new V3().setFromMatrixPosition(g.muzzle.matrixWorld), dir: new V3(0, 0, 1).transformDirection(g.muzzle.matrixWorld) }; };
  }
  get speed() { return this.v.speed; }
  get steerAngle() { return this.wheels[0].steer; }
  setState(s, cause) { if (this.state === s) return; const prev = this.state; this.state = s; if (s === 'disabled') this.ctx.events.emit('truck:disabled', { truck: this, cause }); this._solid(); void prev; }
  reset(p, q, speed) {
    if (this.benched) { this.benched = false; this.root.visible = true; this.ctx.physics.bi.SetGravityFactor(this.body.GetID(), 1); }
    for (const l of this.loose) this.ctx.physics.remove(l.body); this.loose.length = 0; for (const k in this._fx) this._fx[k]?.stop?.(); this._fx = {}; this.model.resetBones(); this.holes.clear();
    this.v.con.SetMaxPitchRollAngle(1.15); this.v.place(p, q, speed); this.steamT = 0; this.root.position.copy(p); this.root.quaternion.copy(q); this.state = speed > 0 ? 'driving' : 'stopped'; this.deadCause = null; this.atRest = false; this.hp = 100; this.engineHp = 1; this.engineOn = true; this.burnT = 0; this.exploded = false; this.fuse = 0; this.leak = 0; this.killer = null; this.later.length = 0; this.ammo = this.model.bones.ammo ? 2 : 0; this.cookAt = 1e9; this.rpmV = 800; for (const d of this.doors) { d.t = d.want = d.vel = 0; d.off = false; } for (const k in this.panes) { this.panes[k].hits = 0; this.panes[k].broken = false; } for (const w of this.wheels) { w.off = false; w.pop = 0; } if (this.gun) { this.gun.yaw = Math.PI * (this.rng() < 0.5 ? 0.1 : -0.12); this.gun.pitch = 0.08; this.gun.heat = 0; this.gun.holder.visible = true; } Object.assign(this.sway, { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0 }); this.rng = makeRng(this.seed); this._solid(true); this.root.updateMatrixWorld(true);
  }
  /** Not in this wave: out of sight under the map, silent, asleep. reset() brings it back. */
  bench() {
    const P = this.ctx.physics, id = this.body.GetID(); this.root.visible = true; this.reset(_d.set(this.id * 6, -60, 0), _q.set(0, 0, 0, 1), 0); this.benched = true; this.root.visible = false; this.engineOn = false; this.engLoop?.stop?.(); this.engLoop = null; this._solid(true); P.bi.SetGravityFactor(id, 0); P.bi.DeactivateBody(id);
  }
  // ------------------------------------------------------------------ simulation
  pre(dt) {
    const v = this.v; for (const w of this.wheels) if (w.pop > 0 && w.flat < 1) { w.flat = Math.min(1, w.flat + dt / w.pop); }
    if (this.state === 'wreck') { v.pre(dt); return; }
    const L = this.wheels.reduce((s, w) => s + (w.flat ? (w.left ? 1 : -1) * w.flat * (w.front ? 0.055 : 0.02) : 0), 0); this.ai.pull = L; v.pre(dt); // pulls toward the flat side
  }
  post(dt) {
    const v = this.v; v.post(dt); // --- light body-on-frame sway on top of the suspension
    const s = this.sway; _a.copy(v.acc).applyQuaternion(_q.copy(v.quat).invert()); const ax = clamp(_a.z, -12, 12), az = clamp(_a.x, -12, 12), ay = clamp(_a.y, -25, 25); const k = 95, c = 5.2;
    s.vx += (-k * s.x - c * s.vx - ax * 0.30) * dt; s.vz += (-k * s.z - c * s.vz + az * 0.40) * dt; s.vy += (-420 * s.y - 9 * s.vy - ay * 0.10) * dt; s.x += s.vx * dt; s.z += s.vz * dt; s.y = clamp(s.y + s.vy * dt, -0.02, 0.02);
    if (Math.abs(v.up.y) < 0.35 && this.state !== 'wreck' && Math.abs(v.speed) < 1) { this.tipT = (this.tipT || 0) + dt; if (this.tipT > 2 && this.state !== 'disabled' && this.state !== 'burning') { this.deadCause = 'tipped'; this.setState('disabled', 'tipped'); } } else this.tipT = 0;
  }
  disable(cause) { if (this.state === 'burning' || this.state === 'wreck') { return; } if (this.state === 'disabled') return; this.deadCause = cause; this.ai.coast = 0; this.ai.drift = cause === 'driver' ? (this.rng() - 0.5) * 0.7 : (this.ai.pull || 0) * 2; if (cause !== 'tire') this.engineOn = cause === 'driver'; this.setState('disabled', cause); }
  onDriverDown() { if (this.state === 'driving' || this.state === 'braking') this.disable('driver'); else if (this.state === 'stopped') { this.deadCause = 'driver'; } }
  // ------------------------------------------------------------------ hits
  _tree() { return this.kit.trees; }
  raycast(o, d, max, mode) {
    if (this.benched) return null; const r = this.root.position; _a.subVectors(r, o); _a.y += 1; const tc = _a.dot(d), rad = this.loose.length ? 14 : 3.4; if (tc < -rad || tc > max + rad || _a.lengthSq() - tc * tc > rad * rad) return null; const out = [], T = this._tree(), list = this.model.list, single = mode !== 'bullet'; const pivots = list; let best = max;
    for (let g = 0; g < 2; g++) { if (g && (mode === 'camera')) break; const tr = T[g]; for (const p of tr.parts) {
      const b = pivots[p.bone]; if (b.scale.x < 0.5) continue; const pv = b.userData.pivot, name = b.name; if (g) { const st = this.model.style[p.bone]; if (st > 5.5) continue; } _m.copy(b.matrixWorld).invert(); _o.copy(o).applyMatrix4(_m).add(pv); _d.copy(d).transformDirection(_m);
      _o.multiplyScalar(tr.q); _d.multiplyScalar(tr.q); p.bvh.cast(_o, _d, best, (t, v0, nx, ny, nz) => { if (single) { if (t < best || !out.length) { best = t; out.length = 0; } else return; } const tag = this.kit.meta.tags[tr.info[v0 * 2]], surf = SURF[tr.info[v0 * 2 + 1]]; const n = _c.set(nx, ny, nz).normalize(); const iq = 1 / tr.q, ex = n.dot(_d) > 0; if (ex) n.negate(); out.push({ t, tag, surf, bone: p.bone, bn: name, ex, ln: n.clone(), lp: new V3().copy(_o).addScaledVector(_d, t).multiplyScalar(iq), wn: n.clone().transformDirection(b.matrixWorld) }); }); } }
    if (!out.length) return null; out.sort((a, b) => a.t - b.t); const res = [], seen = []; for (const h of out) { // sheet metal has two faces and liners: one hit per layer group
      let dup = false; for (let i = seen.length - 1; i >= 0; i--) if (h.t - seen[i].t < (seen[i].surf === 'glass' || h.surf === 'glass' ? 0.0 : 0.10) && seen[i].surf === h.surf) { dup = true; break; } if (dup) continue; seen.push(h); let part = h.surf === 'glass' && h.tag === 'glass' ? (/^ws/.test(h.bn) ? 'windscreen' : 'window') : NAME[h.tag] || h.tag; if (h.tag === 'interior') { if (h.surf === 'cloth') part = 'seat'; if (seen.some((q) => q !== h && q.tag === 'interior')) continue; } if (h.tag !== 'interior' && h.surf === 'cloth' && seen.length > 1 && h.tag !== 'cargo') continue; if (res.some((q) => q.part === part && q.surface === h.surf && h.t - q.t < 0.3)) continue;
      const wreck = this.state === 'wreck', pass = h.tag === 'ammo' ? PASS.ammo : h.surf === 'wood' ? 0.6 : h.surf === 'cloth' ? 0.92 : NAME[h.tag] ? 0.45 : PASS[h.tag] ?? 0.5;
      const hit = { t: h.t, point: new V3().copy(d).multiplyScalar(h.t).add(o), normal: h.wn, surface: h.surf, owner: this, part, pass: pass, truck: this, bone: h.bn }; hit.onHit = (info) => this._hit(h, hit, info); res.push(hit); if (res.length > 14) break; }
    return single ? res[0] : res;
  }
  /** what this round can still do: remaining penetration (mm of steel), effect size, scale for friendly fire */
  _round(info) {
    const frag = info?.fragment || info?.ammo === 'frag', A = AMMO[info?.ammo] || AMMO['.338'], v = info?.speed ?? 650, r = Math.min(1, (v / (frag ? 900 : A.v)) ** 2), own = !!info?.shooter && info.shooter !== 'player'; return { frag, r, pen: (frag ? 3.4 : A.pen || 6) * r, fx: frag ? 0.2 : A.fx || 1, own, k: own ? 0.2 : TOUGH.hit };   // k: a handful of .338 anywhere, one or two in the right place
  }
  _hit(h, hit, info) {
    const R = this._round(info), { pen, fx, k, own } = R; if (!own) this.killer = info?.shooter || null; if (!R.frag) this.ctx.events.emit('truck:hit', { truck: this, part: hit.part, point: hit.point, surface: hit.surface, shooter: info?.shooter, ammo: info?.ammo });
    this._decal(h, R); const sh = this.sway, imp = info?.dir; if (imp && !own) { _a.copy(imp).applyQuaternion(_q.copy(this.v.quat).invert()); sh.vx += _a.z * 0.05 * fx; sh.vz -= _a.x * 0.07 * fx; }
    if (this.state === 'wreck') return; if (h.surf === 'glass' && h.tag === 'glass') return this._glass(h, hit, info);
    if (h.tag.startsWith('tyre')) { const i = ['tyreFL', 'tyreFR', 'tyreRL', 'tyreRR'].indexOf(h.tag); if (h.surf === 'rubber' && pen > 0.6 && (!R.frag || this.rng() < 0.6)) this.popTyre(i, hit.point); return; }
    if (h.tag === 'engine') { // .338: one or two rounds, 12.7: one, rifles: a few, 9 mm: hopeless
      this.engineHp -= Math.pow(pen / 16, 0.9) * (0.62 + 0.4 * this.rng()) * (TOUGH.cap ? Math.min(k, 1) : k); this.hp -= 9 * fx * k; if (!own && this.engineHp <= 0.45) this._engineOut(hit.point); }
    else if (h.tag === 'tank') { this.hp -= 16 * fx * k; if (pen > 2.5) this.leak += Math.pow(fx, 1.5) * Math.pow(R.r, 0.3) * (TOUGH.cap ? Math.min(k, 1) : k); if (!own && this.leak > TOUGH.leak) this.ignite('tank', this.leak > 1.7 ? 3 : 0); }
    else if (h.tag === 'ammo') { this.hp -= 5 * fx * k; if (!own && this.ammo > 0 && pen > 2.5 && this.rng() < TOUGH.ammo[0] + TOUGH.ammo[1] * fx) { this.ignite('ammo'); this.cookAt = Math.min(this.cookAt, this.burnT + 0.5 + this.rng()); } }
    else if (h.surf === 'metal' && !h.ex) this.hp -= (h.tag === 'interior' ? 3 : h.tag === 'chassis' ? 5 : 8) * Math.pow(fx, 1.6) * k;
    if (this.hp <= 0 && !own) this.ignite('damage'); else this._hurtSmoke();
  }
  /** Badly hit: it smokes, so that everybody sees that a few more will do. */
  _hurtSmoke() { if (TOUGH.smoke && this.hp < 55 && !this._fx.warn && this.state !== 'burning' && this.state !== 'wreck') this._fx.warn = this.ctx.fx?.smoke?.({ parent: this._engineAnchor(), intensity: 0.32, color: [0.20, 0.19, 0.18] }) || { stop() {} }; }
  _decal(h, R) {
    if (h.tag === 'chassis' && h.surf === 'metal' && this.rng() < 0.3) return; if (R.frag && this.rng() < 0.35) return; const pane = h.surf === 'glass' && h.tag === 'glass', dent = h.surf === 'metal' && R.pen < 2.7, cell = h.surf === 'metal' ? (dent ? 3 : Math.floor(this.rng() * 3)) : h.surf === 'glass' ? 4 + Math.floor(this.rng() * 2) : h.surf === 'wood' ? 6 : 7; const cal = Math.pow(R.fx, 0.85), sz = (h.surf === 'metal' ? (dent ? 0.075 + 0.05 * cal : 0.046 + 0.058 * cal) : h.surf === 'glass' ? 0.20 + 0.17 * cal : 0.045 + 0.058 * cal) * (0.9 + 0.25 * this.rng()); const tr = this._tree()[pane ? 1 : 0], T = tr.parts.find((p) => p.bone === h.bone), big = sz > 0.2;
    const pr = T && ((v, n) => { _o.copy(v).addScaledVector(n, 0.06).multiplyScalar(tr.q); _d.copy(n).multiplyScalar(-tr.q); let bt = 0.12, f = false; T.bvh.cast(_o, _d, 0.12, (t) => { if (t < bt) { bt = t; f = true; } }); return f ? 0.06 - bt : big ? null : 0; }); this.holes.add(h.lp, h.ln, h.bone, cell, sz, this.rng() * 6.28, pr);
  }
  _glass(h, hit, info) {
    const p = this.panes[h.bn], ctx = this.ctx; if (!p) return; p.hits++; const lam = h.bn.startsWith('ws'); const spray = (size) => ctx.fx?.glass?.({ pos: hit.point.clone(), normal: hit.normal.clone(), size, vel: this.v.vel });
    if (lam) { spray(0.35); if (p.hits >= 2) this.model.style[p.bone] = 5; if (p.hits >= 5) this._shatter(h.bn, info); } else if (p.hits >= 1) this._shatter(h.bn, info); }
  _shatter(name, info) { const p = this.panes[name]; if (!p || p.broken) return; p.broken = true; this.model.style[p.bone] = 6; const b = this.model.list[p.bone]; b.updateWorldMatrix(true, false); _a.setFromMatrixPosition(b.matrixWorld); this.ctx.fx?.glass?.({ pos: _a.clone(), normal: new V3(0, 0.3, 0), size: 1, vel: this.v.vel }); this.ctx.audio?.play?.('impactGlass', { pos: _a.clone(), gain: 1 }); void info; }
  popTyre(i, at) {
    const w = this.wheels[i]; if (w.pop) return; w.pop = 0.9; w.flat = 0.12; const ctx = this.ctx; ctx.audio?.play?.('tirePop', { pos: (at || this.root.position).clone(), gain: 1 }); if (at) ctx.fx?.dust?.({ pos: at.clone(), vel: new V3((w.left ? 1 : -1) * 2, 0.6, 0).applyQuaternion(this.v.quat), size: 0.7, amount: 0.8 }); ctx.events.emit('truck:tire', { truck: this, wheel: i, point: at }); this.sway.vz += (w.left ? 1 : -1) * 0.25; if (this.state !== 'burning' && this.state !== 'wreck') this.disable('tire');
  }
  _engineOut(at) {
    if (!this._fx.steam) { const p = this._engineAnchor(); this._fx.steam = this.ctx.fx?.smoke?.({ parent: p, intensity: 0.30, color: [0.62, 0.60, 0.57] }) || { stop() {} }; } if (this.engineOn) { this.engineOn = false; this.ctx.audio?.play?.('engineStall', { pos: this.root.position.clone(), gain: 1 }); } this.disable('engine'); if (this.engineHp <= -0.35) this.ignite('engine'); void at; }
  _engineAnchor() { if (!this.eng) { this.eng = new THREE.Object3D(); const e = this.kit.meta.engine; this.eng.position.set(0, e[1][1] - 0.05, (e[0][2] + e[1][2]) / 2); this.model.bones.body.add(this.eng); } return this.eng; }
  _tankAnchor() { if (!this.tnk) { this.tnk = new THREE.Object3D(); const e = this.kit.meta.tank; this.tnk.position.set((e[0][0] + e[1][0]) / 2, e[1][1], (e[0][2] + e[1][2]) / 2); this.model.bones.body.add(this.tnk); } return this.tnk; }
  /** fire, then 2-5 s later the tank goes */
  ignite(cause = 'fire', soon = 0) {
    if (this.state === 'wreck' || this.state === 'burning') { if (soon) this.fuse = Math.min(this.fuse, this.burnT + soon * 0.5); return; } if (this.state !== 'disabled') { this.deadCause = cause; this.ai.coast = 0; this.ai.drift = (this.rng() - 0.5) * 0.4; this.setState('disabled', cause); }
    this.engineOn = false; this.burnT = 0; this.fuse = soon || TOUGH.fuse[0] + this.rng() * TOUGH.fuse[1]; this.cookAt = this.fuse * (0.30 + 0.15 * this.rng()); this.fuse = this.ammo > 0 ? Math.max(this.fuse, this.cookAt + TOUGH.cook) : this.fuse; const f = this.ctx.fx, an = cause === 'engine' || cause === 'damage' ? this._engineAnchor() : this._tankAnchor(); this._fx.fire = f?.fire?.({ parent: an, size: 0.55 }); this._fx.smoke = f?.smoke?.({ parent: an, intensity: 0.55 }); this._fx.loop = this.ctx.audio?.loop?.('fireLoop', { obj: this.root, gain: 0.7 }); this.setState('burning'); this.ctx.events.emit('truck:fire', { truck: this, cause });
  }
  _ammoAnchor() { if (!this.amo) { const b = this.model.bones.ammo; if (!b) return this._tankAnchor(); this.amo = new THREE.Object3D(); this.amo.position.copy(b.userData.home).y += 0.3; this.model.bones.body.add(this.amo); } return this.amo; }
  /** one explosion through COMBAT when it is there (it owns blast damage, fx and sound), else our own effects */
  _boom(pos, ammo, size) {
    const ctx = this.ctx, A = AMMO[ammo]; if (ctx.combat?.explode) return ctx.combat.explode({ pos: pos.clone(), ammo, truck: this, vel: this.v.vel.clone().multiplyScalar(0.5), size, shooter: this.killer || null }); ctx.fx?.explosion?.({ pos: pos.clone(), vel: this.v.vel.clone().multiplyScalar(0.5), size, kind: A.kind, seed: this.seed }); ctx.audio?.play?.('explosion', { pos: pos.clone(), gain: A.kind === 'ammo' ? 0.7 : 1 });
    for (const t of ctx.trucks?.list || []) if (t !== this) { const d = Math.max(0, t.root.position.distanceTo(pos) - 1.8), k = d < A.blastR ? clamp(1 - (d - A.radius * 0.5) / (A.blastR - A.radius * 0.5)) ** 2 : 0; if (k > 0.02) t.blast({ pos: pos.clone(), ammo, k }); } ctx.events.emit('physics:blast', { center: pos.clone(), pos: pos.clone(), radius: A.blastR, strength: A.blast * size, up: 0.5, kind: A.kind, ammo });
  }
  /** the crates in the bed go first: two sharp bangs, crackle from the effects, crates gone */
  _cookOff(last) {
    if (this.ammo <= 0) return; this.ammo = last ? 0 : this.ammo - 1; const p = this._ammoAnchor().getWorldPosition(new V3()); this.sway.vz += (this.rng() - 0.5) * 1.4; this.sway.vx += (this.rng() - 0.5) * 0.8; const m = this.spec.mass; this.ctx.physics.impulse(this.body, { x: 0, y: m * 0.55, z: 0 }, p); for (const n in this.panes) if (this.rng() < 0.6) this._shatter(n);
    if (this.ammo <= 0) { const b = this.model.bones.ammo; if (b) b.scale.setScalar(0.001); } this._boom(p, 'ammobox', last ? 1 : 0.8); this.ctx.fx?.debris?.({ pos: p, vel: this.v.vel.clone(), count: 14, kind: 'wood', size: 0.1, speed: 9 });
  }
  /**
   Blast wave from an explosion at pos. k = 0..1 share of the full effect at this distance.
   Rocket on or right beside the truck: it is destroyed on the spot and thrown by an impulse at the struck side. Further out: shove, glass, tyres, perhaps fire.
  */
  blast({ pos, ammo = 'rocket', k = 1, shooter = null }) {
    const A = AMMO[ammo] || AMMO.rocket, P = this.ctx.physics, r = this.rng, m = this.spec.mass, kind = A.kind, away = _v.copy(this.v.pos); away.y += 0.8; away.sub(pos); away.y = 0; if (away.lengthSq() < 0.01) away.set(1, 0, 0); away.normalize(); if (shooter) this.killer = shooter;
    const S = this.spec, inv = _mi.copy(this.root.matrixWorld).invert(), hp = new V3().copy(pos).applyMatrix4(inv); hp.set(clamp(hp.x, -S.half, S.half), clamp(hp.y, S.floor, S.belt), clamp(hp.z, S.rear, S.front)); const at = hp.clone().applyMatrix4(this.root.matrixWorld), near = at.distanceTo(pos);
    if (this.state !== 'wreck' && kind === 'he' && (k > 0.72 || near < 1.1)) return this.explode({ from: pos.clone(), away: away.clone(), at, ammo, k });
    const dv = A.blast * k * (kind === 'he' ? 0.24 : kind === 'fuel' ? 0.17 : kind === 'ammo' ? 0.10 : 0.05) * (this.state === 'wreck' ? 1.3 : 1); P.impulse(this.body, { x: away.x * m * dv, y: m * dv * 0.5, z: away.z * m * dv }, at); _a.copy(away).applyQuaternion(_q.copy(this.v.quat).invert()); this.sway.vz -= _a.x * 1.6 * k; this.sway.vx += _a.z * 1.0 * k; this.atRest = false;
    for (const l of this.loose) P.impulse(l.body, { x: away.x * 60 * k, y: 45 * k, z: away.z * 60 * k }); if (this.state === 'wreck') return;
    for (const n in this.panes) if (r() < k * 3.2) this._shatter(n); for (let i = 0; i < 4; i++) if (k > 0.22 && r() < k * (kind === 'frag' ? 0.9 : 0.75)) this.popTyre(i, null); for (const d of this.doors) if (!d.off && k > 0.35 && r() < k * 0.6) d.want = 0.35 + 0.6 * r();
    this.hp -= ((kind === 'frag' && ammo === '40mm' ? TOUGH.blast.nade : TOUGH.blast[kind]) || 60) * k; if (kind !== 'frag' && k > 0.4 && r() < k * 0.75) this.engineHp -= 0.6; if (this.hp <= 0 || (kind !== 'frag' && k > 0.45 && r() < k * 0.7)) this.ignite('blast', this.hp <= -15 ? 2.5 : 0); else if (this.engineHp <= 0.45) this._engineOut(); this._hurtSmoke();
  }
  /** o.from = centre of the blast that destroyed it (thrown away from it), none = its own fuel */
  explode(o = {}) {
    if (this.exploded) return; this.exploded = true; const ctx = this.ctx, P = ctx.physics, v = this.v, r = this.rng, pos = this.root.position.clone(), ammo0 = this.ammo; pos.y += 0.7; for (const k in this._fx) this._fx[k]?.stop?.(); this._fx = {}; this.engineOn = false; const near = o.away ? new V3().copy(o.away).applyQuaternion(_q.copy(v.quat).invert()) : null, sp = this.spec.mass, w3 = (x, y, z) => ({ x: x * sp, y: y * sp, z: z * sp });
    this.setState('wreck'); this.atRest = false; v.con.SetMaxPitchRollAngle(Math.PI); ctx.fx?.debris?.({ pos: pos.clone(), vel: v.vel.clone(), count: o.from ? 60 : 46, kind: 'metal', size: 0.12, speed: 14 }); ctx.events.emit('truck:explode', { truck: this, pos: pos.clone(), cause: o.ammo || 'fuel' });
    const tank = () => this._tankAnchor().getWorldPosition(new V3()).setY(this.root.position.y + 0.7); this.later.length = 0;
    if (o.from) { // the warhead already went off: crates, then fuel, a heartbeat apart
      if (ammo0 > 0) this.later.push({ t: 0.09, f: () => this._cookOff(true) }); this.later.push({ t: ammo0 > 0 ? 0.34 : 0.13, f: () => this._boom(tank(), 'fuel', 1) }); } else { if (ammo0 > 0) this._cookOff(true); this._boom(tank(), 'fuel', 1.1); }
    const m = this.model; for (const k in this.panes) { this.panes[k].broken = true; } m.noGlass = true; for (const l of m.lods) if (l.glass) l.glass.visible = false; m.u.uBurn.value = 0.45; m.u.uHeat.value = 1; m.sphere.radius = 26; this.holes.clear();
    if (o.from) { // thrown and rolled away from the struck side: push through the middle, lift at the near edge
      const u = o.away, dv = 3.4 + 1.6 * r(); P.impulse(this.body, w3(u.x * dv, 1.7 + 0.6 * r(), u.z * dv)); P.impulse(this.body, w3(u.x * 0.4, 1.0 + 0.55 * r(), u.z * 0.4), o.at); }
    else { const side = r() < 0.5 ? -1 : 1; P.impulse(this.body, w3((r() - 0.5) * 1.4, 2.9 + r() * 0.9, (r() - 0.5) * 1.4)); const J = P.Jolt, la = _a.set((r() - 0.5) * 0.7, (r() - 0.5) * 0.8, side * (r() < 0.2 ? 0.6 + 0.4 * r() : 0.02 + 0.10 * r())).multiplyScalar(sp).applyQuaternion(v.quat), L = new J.Vec3(la.x, la.y, la.z); P.bi.AddAngularImpulse(this.body.GetID(), L); J.destroy(L); }
    for (const w of this.wheels) { w.flat = 1; w.pop = 1; }
    const out = (name, s, o = {}) => this.detach(name, { vel: new V3((o.x ?? 0) * (near ? 0.6 : 1) + (near ? near.x * (5 + 4 * r()) : 0), o.y ?? 5, (o.z ?? 0) * (near ? 0.6 : 1) + (near ? near.z * (5 + 4 * r()) : 0)).applyQuaternion(v.quat).multiplyScalar(s), spin: 9, ...o });
    out('hood', 1, { x: r() * 4 - 2, y: 11 + r() * 4, z: 2.5, size: [0.62, 0.03, 0.52], c: [0, 0, 0.55], mass: 22 }); const dl = (near && Math.abs(near.x) > 0.3 ? near.x > 0 : r() < 0.5) ? 'doorFL' : 'doorFR'; out(dl, 1, { x: (dl === 'doorFL' ? 1 : -1) * (6 + r() * 4), y: 5 + r() * 3, z: r() * 3 - 1, size: [0.04, 0.34, 0.46], c: [0, 0, -0.45], mass: 26 }); if (r() < 0.6) { const o2 = dl === 'doorFL' ? 'doorFR' : 'doorFL'; out(o2, 1, { x: (o2 === 'doorFL' ? 1 : -1) * (4 + r() * 3), y: 4 + r() * 3, z: r() * 2, size: [0.04, 0.34, 0.46], c: [0, 0, -0.45], mass: 26 }); } else this.openDoor(dl === 'doorFL' ? 'passenger' : 'driver', 0.8);
    out('tailgate', 1, { x: r() * 3 - 1.5, y: 5 + r() * 3, z: -7 - r() * 4, size: [0.72, 0.2, 0.03], c: [0, 0.18, 0], mass: 24 }); out('rack', 1, { x: r() * 5 - 2.5, y: 10 + r() * 4, z: r() * 4 - 2, size: [0.62, 0.14, 0.62], c: [0, 0.1, 0], mass: 60 }); if (m.bones.barrel) out('barrel', 1, { x: (r() < 0.5 ? -1 : 1) * 4, y: 9 + r() * 4, z: -3 - r() * 3, size: [0.28, 0.42, 0.28], c: [0.03, 0.43, 0], mass: 30, cyl: true });
    const lose = near ? [near.x > 0 ? 0 : 1, near.x > 0 ? 2 : 3] : r() < 0.5 ? [r() < 0.5 ? 0 : 1] : [r() < 0.5 ? 0 : 1, r() < 0.5 ? 2 : 3]; for (const i of lose) { const w = this.wheels[i]; w.off = true; out(this.wb[i].name, 1, { x: (w.left ? 1 : -1) * (4 + r() * 4), y: 5 + r() * 5, z: (w.front ? 1 : -1) * 3, size: [this.spec.Wt / 2, this.spec.R - 0.02, 0], c: [0, 0, 0], mass: 28, wheel: true, spin: 16 }); w.set.mRadius = w.R = 0.16; }
    if (this.gun) this.gun.pitch = -0.2; this._burnWreck(); this._pops(); this._fx.loop = ctx.audio?.loop?.('fireLoop', { obj: this.root, gain: 1 }); this.wreckT = 0;
  }
  /** a wreck burns from everywhere: engine bay, both cab windows, load bed, tank, one tyre */
  _burnWreck() {
    const f = this.ctx.fx, S = this.spec, r = this.rng, body = this.model.bones.body, zc = (S.cab[0] + S.cab[1]) / 2; if (!f?.fire) return; const at = (k, x, y, z, size) => (this._fx[k] = f.fire({ parent: body, offset: new V3(x, y, z), size, haze: k === 'fire' })), wy = S.belt - 0.12;
    const e = this._engineAnchor().position, t = this._tankAnchor().position; at('fire', e.x, e.y, e.z, 1.35); at('fire2', t.x, t.y, t.z, 0.95); at('win0', S.half * 0.82, wy, zc, 0.85); at('win1', -S.half * 0.82, wy, zc + 0.1, 0.8); at('bed', (r() - 0.5) * 0.5, S.floor + 0.45, (S.cab[1] + S.rear) / 2 - 0.2, 1.15); if (this.ctx.settings?.quality !== 'low') at('tyre', (r() < 0.5 ? 1 : -1) * S.track / 2, 0.1, r() < 0.5 ? S.zf : S.zr, 0.6);
    this._fx.smoke = f.smoke?.({ parent: body, offset: new V3(0, S.belt, zc * 0.5), intensity: 1.5 });
  }
  /** what is left in the wreck lets go a few seconds later: a jerrycan, a tyre, a box of rounds. Effects and a nudge only, no blast damage. */
  _pops() {
    const r = this.rng, n = r() < 0.7 ? (r() < 0.35 ? 2 : 1) : 0; let t = 2.4 + 3.2 * r();
    for (let i = 0; i < n; i++, t += 2 + 5 * r()) { const fuel = r() < 0.65, s = 0.26 + 0.16 * r(), z = r() < 0.5 ? this.spec.rear * 0.55 : this.spec.front * 0.4; this.later.push({ t, f: () => { const p = new V3(0, this.spec.floor + 0.5, z).applyMatrix4(this.model.bones.body.matrixWorld), m = this.spec.mass; this.ctx.fx?.explosion?.({ pos: p, kind: fuel ? 'fuel' : 'ammo', size: fuel ? s : 0.7, kicks: false, spill: false }); this.ctx.audio?.play?.(fuel ? 'explosion' : 'explosionFrag', { pos: p.clone(), gain: 0.5, pitch: 1.25 }); this.ctx.physics.impulse(this.body, { x: (r() - 0.5) * m * 0.5, y: m * 0.7, z: 0 }, p); this.atRest = false; this.ctx.events.emit('truck:pop', { truck: this, pos: p.clone() }); } }); }
  }
  /** turn a bone into a free Jolt body that keeps carrying its triangles */
  detach(name, o = {}) {
    const b = this.model.bones[name], P = this.ctx.physics; if (!b || b.scale.x < 0.5 || this.loose.some((l) => l.bone === b)) return null; b.updateWorldMatrix(true, false); b.matrixWorld.decompose(_a, _q, _b); this.ctx.scene.attach(b); b.scale.setScalar(1); const s = o.size || [0.3, 0.1, 0.3], c = o.c || [0, 0, 0]; const J = P.Jolt; let shape;
    const e = P.v3(s[0], s[1], s[2] || s[0]), inner = o.wheel ? new J.CylinderShapeSettings(s[0], s[1], 0.02) : o.cyl ? new J.CylinderShapeSettings(s[1], s[0], 0.02) : new J.BoxShapeSettings(e, Math.min(0.015, s[0] * 0.4, s[1] * 0.4, s[2] * 0.4)); const q0 = o.wheel ? new J.Quat(0, 0, Math.SQRT1_2, Math.SQRT1_2) : P.q4(), z0 = P.v3(c[0], c[1], c[2]), rs = new J.RotatedTranslatedShapeSettings(z0, q0, inner); shape = rs.Create().Get(); shape.AddRef(); J.destroy(e); J.destroy(q0); J.destroy(z0); J.destroy(rs);
    const r = this.rng, body = P.addBody({ shape, pos: _a, quat: _q, layer: LAYER.DEBRIS, mass: o.mass || 20, friction: 0.7, restitution: 0.18, linDamp: 0.08, angDamp: 0.35, ccd: true, mesh: b, vel: (o.vel || new V3()).clone().add(this.v.vel), angVel: { x: (r() - 0.5) * o.spin, y: (r() - 0.5) * o.spin, z: (r() - 0.5) * o.spin } }); shape.Release(); const l = { bone: b, body, name, t: 0 }; this.loose.push(l); for (const d of this.doors) if (d.bone === b) d.off = true; return l;
  }
  // ------------------------------------------------------------------ doors, cover, walking
  openDoor(seatId, t) { const s = this.seats.find((q) => q.id === seatId), d = this.doors.find((q) => q.name === (s?.door || seatId)); if (!d || d.off) return false; if (t > 0.02 && d.want <= 0.02) this.ctx.audio?.play?.('doorOpen', { pos: this.root.position.clone(), gain: 0.7 }); d.want = clamp(t); return true; }
  doorAngle(seatId) { const s = this.seats.find((q) => q.id === seatId), d = this.doors.find((q) => q.name === s?.door); return d ? d.t : 0; }
  /** crouching places behind the hull as seen from threatPos, best first */
  cover(threat) {
    const S = this.spec, x = S.half + 0.55, out = []; this.root.updateWorldMatrix(true, false); _mi.copy(this.root.matrixWorld).invert(); _a.copy(threat).applyMatrix4(_mi); const l = Math.hypot(_a.x, _a.z) || 1, tx = _a.x / l, tz = _a.z / l; const C = [[x, S.zf, 1, 0, 0.0], [x, S.zr, 1, 0, 0.0], [x, (S.zf + S.zr) / 2, 1, 0, 0.25], [-x, S.zf, -1, 0, 0], [-x, S.zr, -1, 0, 0], [-x, (S.zf + S.zr) / 2, -1, 0, 0.25], [0.4, S.front + 0.6, 0, 1, 0.1], [-0.4, S.front + 0.6, 0, 1, 0.1], [0.4, S.rear - 0.6, 0, -1, 0.15], [-0.4, S.rear - 0.6, 0, -1, 0.15]];
    for (const [px, pz, nx, nz, pen] of C) { const f = -(nx * tx + nz * tz); if (f < 0.25) continue; const p = new V3(px, 0, pz).applyMatrix4(this.root.matrixWorld); p.y = this.ctx.solids?.floorAt?.(p.x, p.z, p.y + 0.6) ?? heightAt(p.x, p.z); out.push({ pos: p, normal: new V3(-nx, 0, -nz).transformDirection(this.root.matrixWorld), height: 'low', truck: this, s: f - pen }); } return out.sort((a, b) => b.s - a.s);
  }
  /** push a walker (feet position) out of the hull */
  resolve(p, r = 0.32, h = 1.7) {
    const q = this.root.position, dx = p.x - q.x, dz = p.z - q.z; if (dx * dx + dz * dz > 16 || Math.abs(this.v.up.y) < 0.4) { if (dx * dx + dz * dz > 16) return false; } _v.copy(p).applyMatrix4(_mi.copy(this.root.matrixWorld).invert()); const S = this.spec; if (_v.y > S.roof - 0.1 || _v.y + h < 0.25) return false; let hit = false;
    const box = (hx, z0, z1, y0, y1) => { if (_v.y > y1 || _v.y + h < y0) return; const cx = clamp(_v.x, -hx, hx), cz = clamp(_v.z, z0, z1); let ex = _v.x - cx, ez = _v.z - cz; const d = Math.hypot(ex, ez); if (d >= r) return; hit = true; if (d > 1e-4) { _v.x = cx + ex / d * r; _v.z = cz + ez / d * r; } else { const a = hx - Math.abs(_v.x), b0 = _v.z - z0, b1 = z1 - _v.z; if (a < b0 && a < b1) _v.x = Math.sign(_v.x || 1) * (hx + r); else if (b0 < b1) _v.z = z0 - r; else _v.z = z1 + r; } };
    box(S.half + 0.02, S.rear - 0.08, S.front + 0.12, 0.2, S.belt); box(S.half - 0.04, S.cab[1], S.cab[0], S.belt, S.roof); for (const d of this.doors) if (!d.off && d.t > 0.25) { const pv = d.bone.userData.pivot, a = d.t * DOOR[d.name], L = 0.9; for (const k of [0.35, 0.7, 1]) { const x = pv.x + d.side * Math.sin(a) * L * k, z = pv.z - Math.cos(a) * L * k, ex = _v.x - x, ez = _v.z - z, dd = Math.hypot(ex, ez), m = r + 0.06; if (dd < m && dd > 1e-4) { _v.x = x + ex / dd * m; _v.z = z + ez / dd * m; hit = true; } } }
    if (hit) { _v.applyMatrix4(this.root.matrixWorld); p.x = _v.x; p.z = _v.z; } return hit;   // p may be a plain {x, y, z}
  }
  /** nav / line-of-sight proxies while the truck stands still (never bullet targets, no bodies) */
  _solid(clear) {
    const S = this.ctx.solids; if (!S) return; const still = !clear && Math.abs(this.v.speed) < 0.4 && ['stopped', 'disabled', 'burning', 'wreck'].includes(this.state); if (!still) { for (const s of this.solids) s.remove(); this.solids.length = 0; this.solidAt = null; return; }
    const p = this.v.pos; if (this.solidAt && this.solidAt.distanceToSquared(p) < 0.04) return; this.solidAt = p.clone(); for (const s of this.solids) s.remove(); this.solids.length = 0; const P = this.spec, f = this.v.fwd, yaw = Math.atan2(f.x, f.z), c = Math.cos(yaw), s = Math.sin(yaw), wr = this.state === 'wreck' ? 0.2 : 0; const add = (hx, z0, z1, y0, y1, los) => { const zc = (z0 + z1) / 2; this.solids.push(S.addBox({ x: p.x + s * zc, y: p.y + (y0 + y1) / 2 - wr, z: p.z + c * zc, hx, hy: (y1 - y0) / 2, hz: (z1 - z0) / 2, yaw, surface: 'metal', walk: false, hit: false, body: false, los, owner: this, truck: this })); };
    add(P.half, P.rear, P.front, 0.35, P.belt, true); add(P.half - 0.1, P.cab[1], P.cab[0], P.belt, P.roof, true);
  }
  // ------------------------------------------------------------------ frame
  update(dt) {
    const v = this.v, ctx = this.ctx; for (let i = 0; i < this.later.length; i++) { const q = this.later[i]; if ((q.t -= dt) <= 0) { this.later.splice(i--, 1); q.f(); } } const st = this.state; if (st === 'burning') { this.burnT += dt; if (this.ammo > 0 && this.burnT >= this.cookAt) { this.cookAt = this.burnT + 0.7 + 0.9 * this.rng(); this.fuse = Math.max(this.fuse, this.burnT + 1.6); this._cookOff(); } const k = this.burnT / this.fuse; this._fx.fire?.set?.(0.7 + 1.5 * k); this._fx.smoke?.set?.(0.55 + 0.9 * k); if (k > 0.35 && !this._fx.lick) this._fx.lick = ctx.fx?.fire?.({ parent: this.model.bones.body, offset: new V3((this.rng() < 0.5 ? 1 : -1) * this.spec.half * 0.8, this.spec.belt - 0.1, (this.spec.cab[0] + this.spec.cab[1]) / 2), size: 0.75, haze: false }); this.model.u.uBurn.value = clamp(k * 0.42); if (this.burnT >= this.fuse) this.explode(); }
    if (st === 'wreck') { this.wreckT += dt; const u = this.model.u; u.uBurn.value = damp(u.uBurn.value, 1.35, 2.2, dt); u.uCrush.value = damp(u.uCrush.value, 1, 9, dt); u.uHeat.value = Math.max(0, 1 - this.wreckT / 16); if (this.wreckT > 25) { const X = this._fx, w = this.wreckT - 25, f = clamp(1 - w / 80, 0.3, 1); X.fire?.set?.(f); X.fire2?.set?.(clamp(1 - w / 50, 0.12, 1)); X.bed?.set?.(clamp(1 - w / 65, 0.2, 1)); X.win0?.set?.(clamp(1 - w / 55, 0, 1)); X.win1?.set?.(clamp(1 - w / 45, 0, 1)); X.tyre?.set?.(clamp(1 - w / 90, 0, 1)); X.smoke?.set?.(clamp(1.5 - w / 110, 0.55, 1.5)); } }
    if (Math.abs(v.speed) < 0.35 && st !== 'driving') { this.solidT = (this.solidT || 0) + dt; if (this.solidT > 0.5) { this.solidT = 0; this._solid(); } }
    if (this._fx.steam && st !== 'burning') { this.steamT += dt; this._fx.steam.set?.(0.55 * clamp(1 - (this.steamT - 5) / 14, 0.10, 1)); }
    // engine sound
    if (this.engineOn && !this.show) { const rp = clamp(700 + Math.abs(v.speed) * 190 + v.throttle * 900 - (Math.abs(v.speed) > 5 ? 900 : 0), 650, 3600); this.rpmV = damp(this.rpmV || 800, rp, 3, dt); if (!this.engLoop) this.engLoop = ctx.audio?.loop?.('engineDiesel', { obj: this.root, gain: 0.8 }) || null; this.engLoop?.set?.({ rpm: this.rpmV * (0.96 + 0.03 * this.id), load: v.throttle, gain: 0.55 + 0.45 * v.throttle }); } else if (this.engLoop) { this.engLoop.stop?.(); this.engLoop = null; }
    if (this.gun) { const g = this.gun; g.rv += (-g.recoil * 900 - g.rv * 34) * dt; g.recoil += g.rv * dt; g.heat = Math.max(0, g.heat - dt * 0.05); }
    for (const d of this.doors) { if (d.off) continue; const inert = clamp(-this.sway.x * 6, -0.2, 0.2) * (d.want > 0.05 ? 1 : 0); d.vel += ((d.want + inert - d.t) * 46 - d.vel * 9.5) * dt; d.t = clamp(d.t + d.vel * dt, 0, 1.05); }
  }
  lateUpdate(dt) {
    const v = this.v, k = this.ctx.physics.alpha ?? 1, B = this.model.bones, S = this.spec, t = this.ctx.time, sp = Math.abs(v.speed);
    // body on its mounts: sway + rattle + idle shake
    const s = this.sway, b = B.body, id = this.engineOn ? 1 : 0, rat = Math.min(1, sp / 7), n = this.id * 9.1; b.rotation.set(clamp(s.x, -0.06, 0.06) + rat * 0.0022 * noise2(t * 9, n, 3), 0, clamp(s.z, -0.07, 0.07) + rat * 0.0035 * noise2(t * 8, n, 4) + id * 0.0006 * Math.sin(t * 74 + n)); b.position.y = s.y + rat * 0.0025 * noise2(t * 14, n, 5) + id * 0.0005 * Math.sin(t * 81);
    const W = this.wheels, U = this.model.u.uTyre.value, hy = []; for (let i = 0; i < 4; i++) { const w = W[i], len = w.plen + (w.len - w.plen) * k, y = (hy[i] = w.y0 - len); w.y = y; }
    for (let a = 0; a < 2; a++) { const i = a * 2, l = W[i], r = W[i + 1], ax = a ? B.axleR : B.axleF; const roll = Math.atan2(hy[i] - hy[i + 1], l.x - r.x); ax.position.set(0, (hy[i] + hy[i + 1]) / 2, l.z); ax.rotation.set(0, 0, roll); l.roll = r.roll = roll; }
    for (let i = 0; i < 4; i++) { const w = W[i]; if (w.off) { U[i].set(-9, 0, 0, 0); continue; } const o = this.wb[i], rot = w.prot + (w.rot - w.prot) * k, stv = w.psteer + (w.steer - w.psteer) * k, wob = w.flat * 0.035 * Math.sin(rot) * Math.min(1, sp / 2); o.position.set(w.x, hy[i], w.z); _q.setFromAxisAngle(UPZ, w.roll + wob); _q2.setFromAxisAngle(UPY, stv + wob * 0.5); _q.multiply(_q2); _q2.setFromAxisAngle(UPX, rot); o.quaternion.copy(_q).multiply(_q2);
      const defl = w.contact ? 0.010 + 0.05 * w.flat : 0; U[i].set(hy[i] - w.R + defl - 0.004, 0.012 + 0.060 * w.flat, w.x, 0); }
    if (!B.steer.userData.lost) B.steer.quaternion.setFromAxisAngle(this.steerAxis, -(W[0].steer) * 3.4); if (B.gear) B.gear.rotation.set(0.05 * noise2(t * 3, n, 6) * rat, 0, 0.03 * noise2(t * 7, n, 7) * (rat + 0.2 * id));
    for (const d of this.doors) if (!d.off) d.bone.rotation.y = -d.side * (d.t * DOOR[d.name] + (d.t < 0.02 ? 0.0015 * rat * noise2(t * 12, n + d.side, 8) : 0)); if (this.gun) { const g = this.gun; g.yawNode.rotation.y = g.yaw; g.pitchNode.rotation.x = -g.pitch; if (g.own) g.holder.position.z = g.recoil; else g.pitchNode.position.z = g.z0 + g.recoil; }
    this.root.updateMatrixWorld(true);
    // dust
    const fx = this.ctx.fx; if (fx?.wheelDust && sp > 0.8) for (let i = 0; i < 4; i++) { const w = W[i]; if (w.contact && !w.off) { (this._wd ||= { pos: null, vel: null, amount: 1 }).pos = w.cp; this._wd.vel = v.vel; this._wd.amount = (w.front ? 0.55 : 1) * (0.75 + 0.25 * v.throttle + 0.8 * v.brake) * (w.flat ? 1.25 : 1); fx.wheelDust(this.id * 4 + i, this._wd); } }
    if (this.gun?.heat > 0.25 && fx?.hotBarrel) { this.gun.muzzle.getWorldPosition(_a); fx.hotBarrel({ pos: _a, k: this.gun.heat }); }
  }
  preRender() { this.model.pickLod(this.ctx.camera, this.ctx.lodScale || 1, this.ctx.settings.lodBias || 1); }
}
