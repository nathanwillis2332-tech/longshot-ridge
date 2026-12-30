/*
 One animal: skeleton, legs, neck, tail, detail levels, what a bullet finds. No decisions here (see index.js).
 Everything is worked out in model space: feet down, nose along +z, +x = the animal's left. A foot that carries weight stays where it stands in the world;
 a foot in the air flies to where it will be needed. The legs follow by solving three joints, the lower one (wrist or hock) folds with the lift.
   b.move(vx, vz, yawRate)  b.pose = {neck, head, look, ...}  b.seats[0].node = the saddle
*/
import * as THREE from 'three';
import { packTexture } from '../../trucks/texpack.js';
import { assetUrl } from '../../core/assets.js';
import { SHADOW_LAYER0 } from '../../world/shadows.js';
import { heightAt } from '../../world/height.js';
import { makeRng } from '../../core/noise.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, X = new V3(1, 0, 0), Y = new V3(0, 1, 0), Z = new V3(0, 0, 1), TAU = Math.PI * 2, D = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v), lerp = (a, b, k) => a + (b - a) * k, ss = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt)), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const v0 = new V3(), v1 = new V3(), v2 = new V3(), v3 = new V3(), v4 = new V3(), v5 = new V3(), v6 = new V3(), q0 = new Q4(), q1 = new Q4(), q2 = new Q4(), q3 = new Q4(), m0 = new THREE.Matrix4();
const LEGS = ['hL', 'fL', 'hR', 'fR'];
/* phase of each leg [hL, fL, hR, fR]; walk: one after the other, camels nearly both legs of a side; run: camels pace, donkeys trot on the diagonal, then canter */
export const KINDS = {
  camel: { hp: 4200, walk: 1.25, trot: 4.2, run: 8.2, stride: [1.15, 0.62], walkPh: [0, 0.14, 0.5, 0.64], runPh: [0, 0.04, 0.5, 0.54], lift: [0.16, 0.34], bob: [0.028, 0.075], roll: [0.030, 0.045], sway: 0.035, flexF: 1.15, flexH: 0.85, nod: 0.05, graze: [1.15, 0.52, 0.06, -0.62], neckUp: 0, straight: [0, -0.10, -0.20, -0.36], r: 0.62, seat: [0, 2.05, -0.22], half: 0.52, len: [-1.15, 0.75], body: [[0, 1.42, 0.30, 0.42], [0, 1.45, -0.85, 0.46]], hump: [0, 1.92, -0.42, 0.24], head: 0.17, ear: 0.25, tail: 0.25, voice: 'camel', mass: 480 },
  donkey: { hp: 2500, walk: 1.1, trot: 3.0, run: 6.2, stride: [0.62, 0.42], walkPh: [0, 0.24, 0.5, 0.74], runPh: [0, 0.5, 0.5, 0], lift: [0.09, 0.19], bob: [0.012, 0.045], roll: [0.014, 0.012], sway: 0.012, flexF: 1.25, flexH: 0.80, nod: 0.05, graze: [0.98, 0.42, 0.18], neckUp: 0, straight: [0, -0.34, -0.55], r: 0.48, seat: [0, 1.30, -0.13], half: 0.40, len: [-0.80, 0.55], body: [[0, 0.94, 0.10, 0.27], [0, 0.96, -0.52, 0.30]], head: 0.13, ear: 0.5, tail: 0.5, voice: 'bray', mass: 200 },
};
const castOnly = (m, a, b = a) => { m.castShadow = true; m.receiveShadow = false; m.layers.disableAll(); for (let i = a; i <= b; i++) m.layers.enable(SHADOW_LAYER0 + i); return m; };
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false });
const store = {};
export function loadKind(ctx, kind) {
  return (store[kind] ||= (async () => {
    const small = ctx.settings.phone || ctx.settings.quality === 'low', [g, info, map] = await Promise.all([ctx.assets.glb(`animals/${kind}.glb`), ctx.assets.json ? ctx.assets.json(`animals/${kind}.json`) : fetch(assetUrl(`animals/${kind}.json`)).then((r) => r.json()), packTexture(ctx.renderer, assetUrl(`animals/${kind}_c.webp`), { mode: 'bc1', srgb: true, max: small ? 1024 : 0, fallbackMax: small ? 512 : 1024, aniso: 4 })]);
    const geo = [0, 1, 2].map((l) => { let o = null; g.scene.traverse((x) => { if (x.isMesh && (x.name === 'lod' + l || x.parent?.name === 'lod' + l)) o = x; }); const e = o.geometry; e.boundingSphere = new THREE.Sphere(new V3(0, 1, -0.3), 2.4); e.boundingBox = new THREE.Box3(new V3(-1.5, -0.5, -2), new V3(1.5, 2.6, 2)); return e; });
    return { kind, geo, map, info };
  })());
}
function coat(map, tint) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.92, metalness: 0, color: tint }); m.name = 'beast';
  m.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.22; reflectedLight.directSpecular *= .35; reflectedLight.indirectSpecular *= .55;'); }; m.customProgramCacheKey = () => 'lr-beast-1'; return m;
}
export class Beast {
  constructor(ctx, data, id, o = {}) {
    this.ctx = ctx; this.kind = data.kind; this.K = KINDS[data.kind]; this.id = id; this.rng = makeRng(4200 + id * 97); this.o = o; const r = this.rng, K = this.K; this.size = (o.size || 1) * (0.95 + 0.09 * r()); this.root = new THREE.Group(); this.root.name = `${data.kind}${id}`; this.root.scale.setScalar(this.size); ctx.scene.add(this.root);
    const c = 0.78 + 0.22 * r(), w = (r() - 0.5) * 0.10; this.mat = coat(data.map, new THREE.Color(c * (1 + w), c, c * (1 - w * 1.3)));
    this.at = {}; this.par = {}; this.bone = {}; const bones = []; for (const b of data.info.bones) { const B = new THREE.Bone(); B.name = b.n; this.at[b.n] = new V3(...b.at); this.par[b.n] = b.p; this.bone[b.n] = B; bones.push(B); if (b.p) { this.bone[b.p].add(B); B.position.copy(this.at[b.n]).sub(this.at[b.p]); } else { this.root.add(B); B.position.copy(this.at[b.n]); } } this.ends = {}; for (const k in data.info.ends) this.ends[k] = new V3(...data.info.ends[k]);
    this.root.updateMatrixWorld(true); const inv = bones.map((b) => new THREE.Matrix4().makeTranslation(-this.at[b.name].x, -this.at[b.name].y, -this.at[b.name].z)); this.skel = new THREE.Skeleton(bones, inv);
    const mk = (g, m, n) => { const s = new THREE.SkinnedMesh(g, m); s.name = `${this.root.name}-${n}`; s.castShadow = false; s.receiveShadow = true; s.bindMode = 'attached'; this.root.add(s); s.bind(this.skel, new THREE.Matrix4()); s.boundingSphere = g.boundingSphere; s.computeBoundingSphere = () => {}; return s; };
    this.geo = data.geo; this.mesh = mk(data.geo[1], this.mat, 'skin'); const last = ctx.settings.shadowCascades - 1; castOnly(mk(data.geo[1], SHADOW_ONLY, 'castNear'), 0); if (last > 0) castOnly(mk(data.geo[2], SHADOW_ONLY, 'castFar'), 1, last); this.level = 1;
    // the saddle hangs on the trunk bone; the rider's hips rest on it
    this.saddle = new THREE.Object3D(); this.saddle.position.set(...K.seat).sub(this.at.body); this.bone.body.add(this.saddle); this.seats = [{ id: 'saddle', node: this.saddle, pose: 'ride', occupant: null, exit: null }]; this.isBeast = true; this.spec = { half: K.half, rear: K.len[0], front: K.len[1], roof: 1.9, belt: 1.5, cab: [0.3, -0.3] };
    // legs in rest
    this.legs = LEGS.map((n, i) => { const f = n[0] === 'f', s = n[1], P = (k) => this.at[n[0] + k + s], U = P('Up'), F = P('Fore'), C = P('Can'), O = P('Foot'), T = this.ends[n[0] + 'Toe' + s]; return { n, i, f, sx: s === 'L' ? 1 : -1, U, a: F.clone().sub(U), v1: C.clone().sub(F), v2: O.clone().sub(C), toe: new V3(O.x, 0, T.z), h: O.clone().sub(new V3(O.x, 0, T.z)), b: [n[0] + 'Up' + s, n[0] + 'Fore' + s, n[0] + 'Can' + s, n[0] + 'Foot' + s].map((k) => this.bone[k]), w: new V3(), from: new V3(), g: 0, air: false, u: 0, lift: 0, flex: 0, pitch: 0, qs: [new Q4(), new Q4(), new Q4(), new Q4()] }; });
    this.necks = Object.keys(this.at).filter((n) => n.startsWith('neck')).concat('head'); this.vel = new V3(); this.hit = { name: 'beast', raycast: (a, d, m, mode) => this.raycast(a, d, m, mode) }; this.reset(o.pos || new V3(), o.yaw || 0);
  }
  get pos() { return this.root.position; }
  reset(p, yaw) {
    const K = this.K, r = this.rng; this.hp = K.hp; this.alive = true; this.state = 'driving'; this.speed = 0; this.vel.set(0, 0, 0); this.yaw = yaw; this.t = r() * 50; this.ph = r(); this.fall = 0; this.side = 1; this.graze = 0; this.grazeW = 0; this.look = 0; this.lookW = 0; this.alert = 0; this.alertW = 0; this.earT = [0, 0]; this.pitch = 0; this.tilt = 0; this.dip = 0; this.flinch = 0; this.acc = 0; this.turn = 0; this.root.position.copy(p); this.y = this._ground(p.x, p.z, p.y + 1); this.root.position.y = this.y; this.root.rotation.set(0, yaw, 0); for (const s of this.seats) s.occupant = null;
    for (const l of this.legs) { this._home(l, l.w); l.w.y = this._ground(l.w.x, l.w.z, this.y + 0.8); l.air = false; l.lift = 0; l.flex = 0; l.pitch = 0; } this.root.visible = true; this.pose(0.016); this.root.updateMatrixWorld(true);
  }
  _ground(x, z, y) { const S = this.ctx.solids; return S?.floorAt ? S.floorAt(x, z, y ?? 1e8) : heightAt(x, z); }
  /** where the foot stands when the animal stands square, in the world */
  _home(l, out, ahead = 0) { const s = this.size, c = Math.cos(this.yaw), k = Math.sin(this.yaw), x = l.toe.x * s * 0.9, z = l.toe.z * s, P = this.root.position; return out.set(P.x + x * c + z * k + this.vel.x * ahead, P.y, P.z - x * k + z * c + this.vel.z * ahead); }

  /** vx, vz: wanted velocity in the world (m/s); called once per frame while alive */
  drive(vx, vz, dt, turnRate = 1.6) {
    const want = Math.hypot(vx, vz), K = this.K; if (want > 0.05) { const y = Math.atan2(vx, vz), d = wrap(y - this.yaw), m = turnRate * (0.7 + 0.5 * Math.min(1, this.speed / 2)); const step = clamp(d * 3.2, -m, m); this.turn = damp(this.turn, step, 6, dt); } else this.turn = damp(this.turn, 0, 6, dt); this.yaw = wrap(this.yaw + this.turn * dt);
    const face = want > 0.05 ? Math.max(0, Math.cos(wrap(Math.atan2(vx, vz) - this.yaw))) ** 1.5 : 0, target = want * face, a = target > this.speed ? 2.6 : 3.6; this.speed += clamp(target - this.speed, -a * dt, a * dt); if (this.speed < 0.02 && !target) this.speed = 0; this.vel.set(Math.sin(this.yaw) * this.speed, 0, Math.cos(this.yaw) * this.speed);
    const P = this.root.position, ox = P.x, oz = P.z; P.x += this.vel.x * dt; P.z += this.vel.z * dt; if (this.speed > 0 && this.ctx.solids?.resolve) { v0.set(P.x, P.y + 0.05, P.z); this.ctx.solids.resolve(v0, K.r * this.size, 1.7); P.x = v0.x; P.z = v0.z; const go = Math.hypot(P.x - ox, P.z - oz) / dt; this.blocked = go < this.speed * 0.45 ? (this.blocked || 0) + dt : 0; if (this.blocked > 0.15) this.speed = Math.min(this.speed, go + 0.4); } else this.blocked = 0;
  }

  // ------------------------------------------------------------------ body
  /** gait 0 walk .. 1 run */
  _gait() { const K = this.K; return ss(K.walk * 1.25, K.trot * 0.85, this.speed / this.size); }
  pose(dt) {
    const K = this.K, B = this.bone, P = this.root.position, s = this.size, run = this._gait(), v = this.speed / s; this.t += dt; const t = this.t;
    const stride = lerp(K.stride[0], K.stride[1], run) , T = v > 0.05 ? lerp(clamp(1.9 * stride / Math.max(0.5, v), 0.8, 1.9), clamp(1.02 - 0.045 * v, 0.55, 0.95) * (this.kind === 'camel' ? 1.02 : 0.72), run) : 1.1, duty = lerp(0.62, 0.40, run), moving = v > 0.06; let busy = false; for (const l of this.legs) if (l.air) busy = true;
    if (moving || busy) this.ph = (this.ph + dt / T) % 1;
    // --- feet
    for (const l of this.legs) {
      const off = lerp(K.walkPh[l.i], K.runPh[l.i], run > 0.5 ? 1 : 0), p = (this.ph - off + 2) % 1; if (!l.air) { this._home(l, v1); const far = Math.hypot(v1.x - l.w.x, v1.z - l.w.z); if ((moving && p >= duty && p < duty + 0.45) || far > 1.1 * s || (!moving && far > 0.13 * s && this.alive && !this.legs.some((o) => o.air))) { l.air = true; l.u = 0; l.from.copy(l.w); l.big = clamp(v / 1.2, 0.35, 1); } }
      if (l.air) { const dur = moving ? Math.max(0.16, (1 - duty) * T) : 0.42; l.u += dt / dur; const u = Math.min(1, l.u), land = this._home(l, v2, moving ? duty * T * 0.5 + (1 - u) * dur : 0); land.y = this._ground(land.x, land.z, P.y + 0.8 * s); const k = ss(0.05, 0.98, u); l.w.lerpVectors(l.from, land, k); l.lift = Math.sin(Math.PI * Math.min(1, u ** 0.85)) * lerp(K.lift[0], K.lift[1], run) * l.big; l.flex = Math.sin(Math.PI * clamp(u * 1.08, 0, 1)) ** 1.2 * lerp(0.62, 1, run) * l.big; l.pitch = u < 0.5 ? lerp(l.p0 ?? 0.35, 0.75 * l.big, ss(0, 0.35, u)) * (1 - ss(0.35, 0.5, u)) + 0 : -0.16 * Math.sin((u - 0.5) * TAU); if (u >= 1) { l.air = false; l.lift = l.flex = l.pitch = 0; l.w.copy(land); if (this.level < 2 && this.alive) this.onStep?.(l.w, v, l); } }
      else { const lag = moving ? ss(duty * 0.72, duty, p) * (p < duty + 0.1 ? 1 : 0) : 0; l.pitch = damp(l.pitch, lag * 0.42, 22, dt); l.p0 = l.pitch; }
    }
    // --- the ground under the four feet carries the trunk
    const L = this.legs, gy = (L[0].w.y + L[1].w.y + L[2].w.y + L[3].w.y) / 4, fr = (L[1].w.y + L[3].w.y) / 2, bk = (L[0].w.y + L[2].w.y) / 2, span = (L[1].toe.z - L[0].toe.z) * s; this.y = damp(this.y, gy, 9, dt); if (Math.abs(this.y - gy) > 0.6) this.y = gy; P.y = this.y; this.pitch = damp(this.pitch, clamp(Math.atan2(fr - bk, span), -0.5, 0.5), 6, dt);
    if (this.alive) this.fall = 0; const w = Math.min(1, v / 0.8), a2 = this.ph * TAU, bob = lerp(K.bob[0], K.bob[1], run) * w, f = this.fall;
    this.acc = damp(this.acc, clamp((this.speed - (this.ps ?? this.speed)) / Math.max(dt, 0.004), -4, 4), 4, dt); this.ps = this.speed; this.flinch = damp(this.flinch, 0, 5, dt);
    const by = -Math.abs(bob) * 0.7 + Math.cos(a2 * 2 + 0.7) * bob - run * 0.05 * w - this.flinch * 0.09, br = Math.sin(a2 + 0.4) * lerp(K.roll[0], K.roll[1], run) * w, bp = -this.pitch + Math.sin(a2 * 2 + 1.9) * (0.012 + 0.035 * run) * w - this.acc * 0.012 + this.flinch * 0.05, bw = Math.sin(a2 + 1.2) * 0.02 * w, sx = Math.sin(a2 + 0.3) * K.sway * w + Math.sin(t * 0.43) * 0.012 * (1 - w);
    const body = this.bone.body, C = this.at.body; q0.setFromAxisAngle(Y, bw).multiply(q1.setFromAxisAngle(X, bp)).multiply(q1.setFromAxisAngle(Z, br)); this.bq ||= new Q4(); this.bq.copy(q0); this.bp ||= new V3(); this.bp.set(C.x + sx, C.y + by + Math.sin(t * 1.5) * 0.004, C.z);
    if (f > 0) this._fallen(f); body.position.copy(this.bp); body.quaternion.copy(this.bq); if (this.level > 2) return;
    // --- legs
    for (const l of L) f > 0 ? this._limp(l, f) : this._leg(l);
    // --- neck and head: q of each vertebra in model space, first the bend out of the model, then grazing, looking, nodding
    this.grazeW = damp(this.grazeW, this.alive ? this.graze : 0, 1.7, dt); this.alertW = damp(this.alertW, this.alive ? this.alert : 0, 3, dt); this.lookW = damp(this.lookW, this.look, 2.6, dt); const n = this.necks.length, G = K.graze, nod = Math.sin(a2 * 2 + 0.9) * K.nod * w * (1 - this.grazeW), ty = clamp(this.turn * 0.35, -0.4, 0.4) + this.lookW; let par = this.bq;
    for (let i = 0; i < n; i++) {
      const last = i === n - 1, k = (i + 1) / n, gr = this.grazeW, chew = last && gr > 0.7 ? Math.sin(t * 5.2) * 0.03 : 0; let pit = G[i] * (last ? -Math.abs(G[i]) / Math.max(0.01, Math.abs(G[i])) : 1); pit = 0; for (let j = 0; j <= Math.min(i, G.length - 1); j++) pit += G[j]; pit = Math.min(pit, 1.75) * gr; const tw = this.kind === 'camel' ? -0.10 : -0.16; pit += tw * this.alertW * k + nod * k + (run * w * (this.kind === 'camel' ? 0.10 : 0.16)) * (last ? -0.3 : k) + chew + f * 0.25 * k; if (last) pit += this.alertW * 0.12;
      const yw = (K.straight[i] ?? 0) + ty * k * (1 - gr * 0.6) + Math.sin(t * 0.31 + this.id) * 0.06 * k; q2.setFromAxisAngle(Y, yw).multiply(q3.setFromAxisAngle(X, pit + (f ? 0 : 0))); if (f > 0) q2.premultiply(this.bq); else q2.multiply(q3.setFromAxisAngle(Z, br * 0.4)); const b = B[this.necks[i]]; b.quaternion.copy(q3.copy(par).invert()).multiply(q2); b.userData.q ||= new Q4(); b.userData.q.copy(q2); par = b.userData.q;
    }
    // --- ears and tail
    for (const [i, e] of ['earL', 'earR'].entries()) { this.earT[i] -= dt; if (this.earT[i] < -this.rng() * 9) this.earT[i] = 0.35; const fl = this.earT[i] > 0 ? Math.sin((0.35 - this.earT[i]) / 0.35 * Math.PI) : 0, sg = i ? -1 : 1; B[e].quaternion.setFromEuler(new THREE.Euler((-0.25 * this.alertW + 0.5 * run * w * 0.6 + fl * 0.3) * -K.ear * 2, sg * fl * K.ear * 1.4, sg * (fl * 0.5 - 0.1) * -K.ear)); }
    const sw = Math.sin(t * 1.7 + this.id) * Math.max(0, Math.sin(t * 0.37 + this.id * 2)), tp = K.tail * (0.18 + 0.9 * run * w); B.tail1.quaternion.setFromEuler(new THREE.Euler(tp + 0, 0, sw * 0.35 * (f ? 0 : 1))); B.tail2.quaternion.setFromEuler(new THREE.Euler(tp * 0.6, 0, sw * 0.5 * (f ? 0 : 1)));
  }
  /** three joints: the lower one folds with the lift, the upper two bring the end of the limb to the foot */
  _leg(l) {
    const s = this.size, P = this.root.position, c = Math.cos(-this.yaw), k = Math.sin(-this.yaw), dx = l.w.x - P.x, dz = l.w.z - P.z, K = this.K; v0.set((dx * c + dz * k) / s, (l.w.y - P.y + l.lift) / s, (-dx * k + dz * c) / s); // toe, model space
    q3.setFromAxisAngle(X, l.pitch - (l.air ? 0 : this.pitch * 0.8)); v1.copy(l.h).applyQuaternion(q3).add(v0); // end of the cannon bone
    v2.copy(l.U).sub(this.at.body).applyQuaternion(this.bq).add(this.bp); v2.z += (v1.z - (l.toe.z + l.h.z)) * (l.f ? 0.20 : 0.08); // the shoulder blade glides along the ribs
    const phi = l.flex * (l.f ? K.flexF : -K.flexH); q0.setFromAxisAngle(X, phi); v3.copy(l.v2).applyQuaternion(q0).add(l.v1); const la = l.a.length(), lm = v3.length(); v4.subVectors(v1, v2); let d = v4.length(); const mx = (la + lm) * 0.997; if (d > mx) { v4.multiplyScalar(mx / d); d = mx; } const dir = v5.copy(v4).divideScalar(d), ca = clamp((la * la + d * d - lm * lm) / (2 * la * d), -1, 1), sa = Math.sqrt(1 - ca * ca); // elbow bends back, stifle forward
    v6.set(0, 0, l.f ? -1 : 1).addScaledVector(dir, -(l.f ? -dir.z : dir.z)).normalize(); v6.multiplyScalar(la * sa).addScaledVector(dir, la * ca); // upper segment
    l.qs[0].setFromUnitVectors(v0.copy(l.a).normalize(), v1.copy(v6).normalize()); v4.sub(v6).normalize(); l.qs[1].setFromUnitVectors(v0.copy(v3).normalize(), v4); l.qs[2].copy(l.qs[1]).multiply(q0); l.qs[3].copy(q3); l.b[0].position.copy(v2).sub(this.bp).applyQuaternion(q1.copy(this.bq).invert()); this._set(l);
  }
  _set(l) { let p = this.bq; for (let i = 0; i < 4; i++) { l.b[i].quaternion.copy(q1.copy(p).invert()).multiply(l.qs[i]); p = l.qs[i]; } }
  /** falling over: the front goes first, then the flank meets the ground */
  _fallen(f) { const C = this.at.body, K = this.K, kn = ss(0, 0.42, f), ov = ss(0.28, 1, f), hw = K.half * 0.78; q1.setFromAxisAngle(X, 0.34 * kn * (1 - ov)); q2.setFromAxisAngle(Z, -this.side * ov * 1.50); this.bq.premultiply(q1).premultiply(q2); this.bp.y = lerp(lerp(this.bp.y, C.y * 0.62, kn), hw + 0.03 * Math.sin(Math.min(1, f) * Math.PI), ov); this.bp.x += this.side * ov * 0.5; }
  _limp(l, f) { const k = ss(0.05, 0.6, f), ov = ss(0.3, 1, f), up = l.sx === -this.side ? 1 : 0, a = [l.f ? 0.55 : -0.45, l.f ? -0.55 : 0.75, l.f ? 0.95 : -0.55, 0.5]; let ang = 0; for (let i = 0; i < 4; i++) { ang += a[i] * (k * (1 - ov * 0.45) + (i === 0 ? ov * 0.12 * (l.f ? -1 : 1) : 0)); q2.setFromAxisAngle(X, ang); q3.setFromAxisAngle(Z, ov * this.side * (up ? 0.16 : -0.02)); l.qs[i].copy(this.bq).multiply(q3).multiply(q2); } l.b[0].position.copy(l.U).sub(this.at.body); this._set(l); }

  // ------------------------------------------------------------------ drawing and bullets
  /** k = pixels per metre at one metre distance */
  pick(x, y, z, k) { const p = this.root.position, px = 2 * k / Math.max(0.3, Math.hypot(p.x - x, p.y + 1 - y, p.z - z)), low = this.ctx.settings.quality === 'low', A = low ? 620 : 380, C = low ? 130 : 80; this.px = px; const l = px > A * (this.level === 0 ? 0.92 : 1) ? 0 : px > C * (this.level <= 1 ? 0.92 : 1) ? 1 : px > 2.5 ? 2 : 3; if (l === this.level) return; this.level = l; this.mesh.visible = l < 3; if (l < 3) this.mesh.geometry = this.geo[l]; }
  _pt(n, v, out) { return out.copy(v).applyMatrix4(this.bone[n].matrixWorld); }
  raycast(o, d, max, mode) {
    if (mode === 'camera') return null; const P = this.root.position, s = this.size, cy = P.y + (this.fall > 0.6 ? 0.4 : 1.15 * s); v0.set(P.x - o.x, cy - o.y, P.z - o.z); const tc = v0.dot(d), R = 2.2 * s; if (tc < -R || tc > max + R || v0.lengthSq() - tc * tc > R * R) return null; const K = this.K; let best = null, part = '';
    const cap = (a, b, r, name) => { const t = rayCapsule(o, d, a, b, r); if (t >= 0 && t <= max && (best === null || t < best)) { best = t; part = name; } }, bw = this.bone.body.matrixWorld, A = this.at.body, tr = (p, out) => out.set(p[0], p[1], p[2]).sub(A).applyMatrix4(bw); cap(tr(K.body[0], v1), tr(K.body[1], v2), (K.body[0][3] + K.body[1][3]) / 2 * s, 'body'); if (K.hump) { tr(K.hump, v1); cap(v1, v2.copy(v1).addScalar(0.01), K.hump[3] * s, 'body'); }
    const j = (n, out) => out.setFromMatrixPosition(this.bone[n].matrixWorld), nk = this.necks; for (let i = 0; i + 1 < nk.length; i++) cap(j(nk[i], v1), j(nk[i + 1], v2), (this.kind === 'camel' ? 0.15 : 0.14) * s * (1.15 - 0.2 * i), 'neck'); j('head', v1); v2.copy(this.ends.nose).sub(this.at.head).applyMatrix4(this.bone.head.matrixWorld); cap(v1, v2, K.head * s * 0.8, 'head');
    for (const l of this.legs) { cap(v1.setFromMatrixPosition(l.b[0].matrixWorld), v2.setFromMatrixPosition(l.b[1].matrixWorld), (this.kind === 'camel' ? 0.15 : 0.11) * s, 'leg'); cap(v1.setFromMatrixPosition(l.b[1].matrixWorld), v2.setFromMatrixPosition(l.b[2].matrixWorld), 0.075 * s, 'leg'); cap(v1.setFromMatrixPosition(l.b[2].matrixWorld), v2.setFromMatrixPosition(l.b[3].matrixWorld), 0.055 * s, 'leg'); }
    if (best === null) return null; const p = new V3().copy(d).multiplyScalar(best).add(o); return { t: best, point: p, normal: d.clone().negate(), surface: 'body', owner: this, part, pass: part === 'leg' ? 0.8 : 0.35, onHit: (i) => this.onHit?.(i, part) };
  }
  dispose() { this.root.removeFromParent(); this.mat.dispose(); this.skel.dispose(); }
}
const ab = new V3(), ao = new V3();
function rayCapsule(o, d, a, b, r) { ab.subVectors(b, a); ao.subVectors(o, a); const L = ab.lengthSq(), abd = ab.dot(d), abo = ab.dot(ao), A = L - abd * abd, B = L * ao.dot(d) - abo * abd, C = L * ao.lengthSq() - abo * abo - r * r * L; let h = B * B - A * C; if (h >= 0 && A > 1e-9) { const t = (-B - Math.sqrt(h)) / A, y = abo + t * abd; if (y > 0 && y < L) return t; } let best = -1; for (const c of [a, b]) { ao.subVectors(o, c); const e = ao.dot(d), f = ao.lengthSq() - r * r; h = e * e - f; if (h >= 0) { const t = -e - Math.sqrt(h); if (t >= 0 && (best < 0 || t < best)) best = t; } } return best; }
void m0; void D;
