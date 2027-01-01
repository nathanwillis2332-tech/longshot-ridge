import { CITY, JUNGLE, DESERT } from '../core/map.js';
import initJolt from 'jolt-physics/wasm-compat';
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { mode } from '../core/mode.js';

export const LAYER = { STATIC: 0, VEHICLE: 1, RAGDOLL: 2, DEBRIS: 3, SMALL: 4 }; // SMALL (casings, chips) only touches STATIC
const PAIRS = [[0, 1], [0, 2], [0, 3], [0, 4], [1, 1], [1, 2], [1, 3], [2, 2], [2, 3], [3, 3]];

export async function createPhysics(ctx) {
  const Jolt = await initJolt();
  const N = 5, s = new Jolt.JoltSettings(); s.mMaxWorkerThreads = 0; s.mMaxBodies = JUNGLE ? 14336 : CITY ? (mode.sites?.hollow ? 15360 : 13312) : 4096; s.mMaxBodyPairs = 8192; s.mMaxContactConstraints = 4096;
  const pair = new Jolt.ObjectLayerPairFilterTable(N); for (const [a, b] of PAIRS) pair.EnableCollision(a, b);
  const bp = new Jolt.BroadPhaseLayerInterfaceTable(N, 2), S = new Jolt.BroadPhaseLayer(0), M = new Jolt.BroadPhaseLayer(1);
  bp.MapObjectToBroadPhaseLayer(0, S); for (let i = 1; i < N; i++) bp.MapObjectToBroadPhaseLayer(i, M);
  s.mObjectLayerPairFilter = pair; s.mBroadPhaseLayerInterface = bp;
  s.mObjectVsBroadPhaseLayerFilter = new Jolt.ObjectVsBroadPhaseLayerFilterTable(bp, 2, pair, N);
  const jolt = new Jolt.JoltInterface(s); Jolt.destroy(s);
  const system = jolt.GetPhysicsSystem(), bi = system.GetBodyInterface();
  // One "not a number" in a position, a turn or a speed and Jolt never comes back from its next step: the whole game stands still. So none gets in; what was wrong is noted once in game.errors.
  let told = 0; const broken = (what) => { if (told++) return; const e = new Error('physics: not a number in ' + what); console.error(e); ctx.errors?.push(String(e.stack || e).slice(0, 600)); }, fine = (v) => Number.isFinite(v.x + v.y + v.z), under = () => ({ x: told * 0.37 % 9, y: -150, z: told * 0.91 % 9 });
  const v3 = (x, y, z) => new Jolt.Vec3(x, y, z), r3 = (x, y, z) => { if (!Number.isFinite(x + y + z)) { broken('a position'); ({ x, y, z } = under()); } return new Jolt.RVec3(x, y, z); }, q4 = (q) => { if (q && !(Math.hypot(q.x, q.y, q.z, q.w) > 1e-6)) { broken('a turn'); q = null; } return q ? new Jolt.Quat(q.x, q.y, q.z, q.w) : new Jolt.Quat(0, 0, 0, 1); };
  const _tv = new Jolt.Vec3(0, 0, 0), _tr = new Jolt.RVec3(0, 0, 0);
  const setV = (v) => { if (fine(v)) _tv.Set(v.x, v.y, v.z); else { broken('a speed or push'); _tv.Set(0, 0, 0); } return _tv; };
  const setR = (v) => { if (!fine(v)) { broken('a position'); v = under(); } _tr.Set(v.x, v.y, v.z); return _tr; };

  const P = {
    Jolt, jolt, system, bi, LAYER, v3, r3, q4, setV, setR, synced: new Set(), preStep: new Set(), postStep: new Set(),
    /** opts: {shape, pos, quat, layer, type:'static'|'dynamic'|'kinematic', mass, friction, restitution, linDamp, angDamp, ccd, mesh, vel, angVel, group}. Takes ownership of shape. */
    addBody(o) {
      const type = o.type || (o.layer === LAYER.STATIC ? 'static' : 'dynamic');
      const mt = type === 'static' ? Jolt.EMotionType_Static : type === 'kinematic' ? Jolt.EMotionType_Kinematic : Jolt.EMotionType_Dynamic;
      const p = r3(o.pos?.x || 0, o.pos?.y || 0, o.pos?.z || 0), q = q4(o.quat);
      const c = new Jolt.BodyCreationSettings(o.shape, p, q, mt, o.layer ?? LAYER.DEBRIS);
      if (o.mass) { c.mOverrideMassProperties = Jolt.EOverrideMassProperties_CalculateInertia; c.mMassPropertiesOverride.mMass = o.mass; }
      c.mFriction = o.friction ?? 0.6; c.mRestitution = o.restitution ?? 0.1;
      if (o.linDamp != null) c.mLinearDamping = o.linDamp; if (o.angDamp != null) c.mAngularDamping = o.angDamp;
      if (o.ccd) c.mMotionQuality = Jolt.EMotionQuality_LinearCast;
      if (o.allowSleep === false) c.mAllowSleeping = false;
      const b = bi.CreateBody(c); b.__dead = false; b.__sync = null; Jolt.destroy(c); Jolt.destroy(p); Jolt.destroy(q);
      bi.AddBody(b.GetID(), type === 'static' ? Jolt.EActivation_DontActivate : Jolt.EActivation_Activate);
      if (o.vel) bi.SetLinearVelocity(b.GetID(), setV(o.vel)); if (o.angVel) bi.SetAngularVelocity(b.GetID(), setV(o.angVel));
      if (o.mesh) P.sync(b, o.mesh);
      return b;
    },
    sync(body, obj) { const e = { body, obj }; P.synced.add(e); body.__sync = e; return e; },
    remove(body) { if (!body || body.__dead) return; body.__dead = true; if (body.__sync) P.synced.delete(body.__sync); const id = body.GetID(); bi.RemoveBody(id); bi.DestroyBody(id); },
    box: (hx, hy, hz, r = 0.02) => { const e = v3(hx, hy, hz); const s = new Jolt.BoxShape(e, Math.min(r, hx * 0.5, hy * 0.5, hz * 0.5)); Jolt.destroy(e); return s; },
    sphere: (r) => new Jolt.SphereShape(r),
    capsule: (hh, r) => new Jolt.CapsuleShape(hh, r),          // along local Y
    cylinder: (hh, r) => new Jolt.CylinderShape(hh, r, Math.min(0.02, r * 0.3)),
    convex(points) { // Float32Array | Vector3[]
      const cs = new Jolt.ConvexHullShapeSettings(), v = v3(0, 0, 0), n = points[0]?.isVector3 ? points.length : points.length / 3;
      for (let i = 0; i < n; i++) { if (points[0]?.isVector3) v.Set(points[i].x, points[i].y, points[i].z); else v.Set(points[i * 3], points[i * 3 + 1], points[i * 3 + 2]); cs.mPoints.push_back(v); }
      const r = cs.Create(); const s = r.IsValid() ? r.Get() : null; if (!s) console.warn('convex failed', r.HasError() && r.GetError().c_str()); else s.AddRef(); Jolt.destroy(v); Jolt.destroy(cs); return s;
    },
    trimesh(pos, idx) {
      const n = idx.length / 3, t = new Jolt.TriangleList(); t.resize(n);
      for (let i = 0; i < n; i++) { const tr = t.at(i); for (let k = 0; k < 3; k++) { const j = idx[i * 3 + k] * 3, v = tr.get_mV(k); v.x = pos[j]; v.y = pos[j + 1]; v.z = pos[j + 2]; } }
      const mats = new Jolt.PhysicsMaterialList(), ms = new Jolt.MeshShapeSettings(t, mats), r = ms.Create(); if (!r.IsValid()) { console.warn('mesh failed', r.GetError().c_str()); return null; } const s = r.Get(); s.AddRef(); Jolt.destroy(ms); Jolt.destroy(t); Jolt.destroy(mats); return s;
    },
    heightTile(cx, cz, size, samples = 256, block = 4) {
      const hs = new Jolt.HeightFieldShapeSettings(), sp = size / (samples - 1), x0 = cx - size / 2, z0 = cz - size / 2;
      hs.mOffset.Set(x0, 0, z0); hs.mScale.Set(sp, 1, sp); hs.mSampleCount = samples; hs.mBlockSize = block; hs.mBitsPerSample = 16 <= 8 ? 16 : 8;
      hs.mHeightSamples.resize(samples * samples);
      const a = new Float32Array(Jolt.HEAPF32.buffer, Jolt.getPointer(hs.mHeightSamples.data()), samples * samples);
      for (let j = 0; j < samples; j++) for (let i = 0; i < samples; i++) a[j * samples + i] = heightAt(x0 + i * sp, z0 + j * sp);
      const r = hs.Create(); if (!r.IsValid()) { console.warn('heightfield failed', r.GetError().c_str()); return; } const s = r.Get(); Jolt.destroy(hs);
      return P.addBody({ shape: s, layer: LAYER.STATIC, friction: 0.85 });
    },
    impulse(body, imp, at) { if (at) bi.AddImpulse(body.GetID(), setV(imp), setR(at)); else bi.AddImpulse(body.GetID(), setV(imp)); },
    radialImpulse(center, radius, strength, up = 0.5) { ctx.events.emit('physics:blast', { center, radius, strength, up }); },
    acc: 0, stepping: 1 / 60,
    /** Fixed 60 Hz steps with render interpolation for synced meshes. */
    update(dt) {
      if (P.queue.length) { const t = P.queue.shift(); P.heightTile(t.x, t.z, 128, t.n); }
      P.acc = Math.min(P.acc + dt, 0.1);
      while (P.acc >= P.stepping - 1e-7) {
        for (const e of P.synced) { const p = e.body.GetPosition(), q = e.body.GetRotation(); (e.p0 ||= new THREE.Vector3()).set(p.GetX(), p.GetY(), p.GetZ()); (e.q0 ||= new THREE.Quaternion()).set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); }
        for (const f of P.preStep) f(P.stepping); jolt.Step(P.stepping, 1); for (const f of P.postStep) f(P.stepping); P.acc -= P.stepping;
      }
      const k = P.alpha = P.acc / P.stepping;
      for (const e of P.synced) { const p = e.body.GetPosition(), q = e.body.GetRotation(); e.obj.position.set(p.GetX(), p.GetY(), p.GetZ()); e.obj.quaternion.set(q.GetX(), q.GetY(), q.GetZ(), q.GetW()); if (e.p0) { e.obj.position.lerpVectors(e.p0, e.obj.position, k); _q.copy(e.obj.quaternion); e.obj.quaternion.copy(e.q0).slerp(_q, k); } }
    },
  };
  const _q = new THREE.Quaternion();
  // Road strip at 0.5 m resolution now; the rest of the walkable map is filled in one tile per update.
  // (In the city that strip is Long Street, running north.)
  const first = JUNGLE ? (x, z) => (x === -64 && z < -100 && z > -500) || (x > 0 && x < 400 && z === -430) : CITY ? (x, z) => x === 64 && z > -700 && z < -100 : () => false; if (DESERT) for (let i = -3; i <= 3; i++) P.heightTile(i * 128, -430, 128, 256);
  P.queue = [];
  for (const z of [-46, -174, -302, ...(!DESERT ? [-430] : []), -558, -686, -814, 82]) for (let i = 0; i < 8; i++) { const x = (i - 3.5) * 128, near = (z > -200 && Math.abs(x) < 130) || (CITY && z === -302); if (first(x, z)) P.heightTile(x, z, 128, z === -302 && !JUNGLE ? 256 : 128); else P.queue.push({ x, z, n: near ? 128 : 96, d: Math.hypot(x, z) }); }
  P.queue.sort((a, b) => a.d - b.d); for (let i = 0; i < 4; i++) { const t = P.queue.shift(); P.heightTile(t.x, t.z, 128, t.n); }
  return P;
}
