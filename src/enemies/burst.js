// A man caught in the heart of a vehicle or fuel drum explosion does not stay in one piece. His own mesh is split along the joints into scorched parts, each a rigid body thrown by the blast.
// With settings.blood the parts are soaked and leave trails and marks; without it the insides are soot black and nothing is red. No textures or geometry are copied: every part draws a slice of the same mesh with the frozen pose of the moment.
import * as THREE from 'three';
const V3 = THREE.Vector3, UP = new V3(0, 1, 0), _p = new V3(), _d = new V3(), _m = new V3();
/** upper body with head, hips, arms, legs */
const partOf = (n) => /^(upperArm|foreArm|hand|thumb|index|middle|ring|pinky)/.test(n) ? (/L$/.test(n) ? 2 : 3) : /^(thigh|shin|foot|toes)/.test(n) ? (/L$/.test(n) ? 4 : 5) : n === 'hips' ? 1 : 0;
const MASS = [30, 12, 5, 5, 13, 13], cache = new WeakMap();
/** the triangles of a body level, sorted by part (made once per mesh, shared by everybody who wears it) */
function split(g, bones) {
  let S = cache.get(g); if (S) return S; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight, n = g.attributes.position.count, own = new Uint8Array(n), I = g.index.array, L = [[], [], [], [], [], []], map = bones.map((b) => partOf(b.name));
  for (let i = 0; i < n; i++) { const w = [0, 0, 0, 0, 0, 0]; for (let k = 0; k < 4; k++) w[map[si.getComponent(i, k)] ?? 0] += sw.getComponent(i, k); let b = 0; for (let k = 1; k < 6; k++) if (w[k] > w[b]) b = k; own[i] = b; }
  for (let i = 0; i < I.length; i += 3) { const a = own[I[i]], b = own[I[i + 1]], c = own[I[i + 2]]; L[b === c ? b : a].push(I[i], I[i + 1], I[i + 2]); }
  S = L.map((l) => { const o = new THREE.BufferGeometry(); for (const k in g.attributes) o.setAttribute(k, g.attributes[k]); o.setIndex(n > 65535 ? new THREE.Uint32BufferAttribute(l, 1) : new THREE.Uint16BufferAttribute(l, 1)); const pick = [], st = Math.max(1, Math.floor(l.length / 48)); for (let i = 0; i < l.length; i += st) pick.push(l[i]); o.userData.pick = pick; return o; });
  cache.set(g, S); return S;
}
export class Burst {
  /** o: {center, strength, radius, vel, rng} */
  constructor(ctx, human, o) {
    this.ctx = ctx; this.human = human; this.parts = []; this.fx = []; this.t = 0; this.pos = new V3().setFromMatrixPosition(human.rig.bones.hips.matrixWorld); const rig = human.rig, r = o.rng, P = ctx.physics; rig.root.updateMatrixWorld(true);
    const [A, B] = human.meshes, near = human.level >= 0 && human.level < 2, src = near ? A : B, U = human.uniforms; const red = (this.red = !!ctx.settings.blood); if (U?.uChar) U.uChar.value = red ? 0.10 + 0.22 * r() : 0.72 + 0.2 * r(); if (U?.uGore) U.uGore.value = red ? 0.75 + 0.35 * r() : 0; U?.uSway?.value.set(0, 0, 0, 0); U?.uFlut?.value.set(0, 0, 0, 0);
    const geo = split(human.draw[near ? 1 : 2], rig.skeleton.bones), box = new THREE.Box3(), lite = ctx.settings.quality === 'low' || ctx.settings.phone;
    rig.root.visible = false;
    geo.forEach((g, i) => {
      if (!g.index.count) return; const m = new THREE.SkinnedMesh(g, src.material); m.bindMode = 'detached'; m.bind(rig.skeleton, new THREE.Matrix4()); box.makeEmpty(); for (const k of g.userData.pick) { m.getVertexPosition(k, _p); box.expandByPoint(_p); } if (box.isEmpty()) return;
      const c = box.getCenter(new V3()), h = box.getSize(new V3()).multiplyScalar(0.5); m.boundingSphere = new THREE.Sphere(c.clone(), h.length() + 0.12); m.computeBoundingSphere = () => {}; m.frustumCulled = true; m.castShadow = !lite; m.receiveShadow = true; m.position.copy(c).negate(); m.name = 'piece' + i;
      const q = new THREE.Group(); q.position.copy(c); q.add(m); ctx.scene.add(q);
      _d.subVectors(c, o.center); const d = Math.max(0.4, _d.length()), k = o.strength * Math.max(0.35, 1 - d / o.radius) * r.range(0.75, 1.35) * (i > 1 ? 1.25 : 0.9); _d.y = 0; if (_d.lengthSq() < 0.02) _d.set(r() - 0.5, 0, r() - 0.5); _d.normalize().multiplyScalar(k); _m.crossVectors(_d, UP).normalize().multiplyScalar((r() - 0.5) * k * 0.9); const up = r.range(3.2, 7.2) * Math.min(1.25, o.strength / 9);
      const hx = Math.max(0.05, h.x * 0.72), hy = Math.max(0.05, h.y * 0.72), hz = Math.max(0.05, h.z * 0.72), floor = ctx.solids?.floorAt?.(c.x, c.z, c.y + 0.3) ?? 0, y = Math.max(c.y, floor + hy + 0.03); q.position.y = y;
      const body = P.addBody({ shape: P.box(hx, hy, hz, 0.02), pos: { x: c.x, y, z: c.z }, layer: P.LAYER.DEBRIS, mass: MASS[i], friction: 0.8, restitution: 0.15, linDamp: 0.12, angDamp: 0.5, ccd: true, mesh: q, vel: { x: _d.x + _m.x + (o.vel?.x || 0) * 0.6, y: up + (o.vel?.y || 0) * 0.5, z: _d.z + _m.z + (o.vel?.z || 0) * 0.6 }, angVel: { x: r.range(-9, 9), y: r.range(-6, 6), z: r.range(-9, 9) } });
      this.parts.push({ q, m, body, i });
    });
    for (const p of this.parts) if (p.i === 0 || (!lite && p.i === 4)) { const s = ctx.fx?.smoke?.({ parent: p.q, intensity: 0.10, color: [0.10, 0.095, 0.09] }); if (s) this.fx.push(s); }
    if (red) { const f = ctx.fx; for (let i = 0; i < 4; i++) { const a = i * 1.57 + r(), s = { x: Math.cos(a), y: 0.35 + 0.4 * r(), z: Math.sin(a) }; f?.blood?.({ pos: this.pos, dir: s, amount: 2.4 }); } f?.debris?.({ pos: this.pos.clone(), vel: new V3(0, 3, 0), count: lite ? 12 : 24, kind: 'flesh', size: 0.055, speed: 8.5 }); f?.bloodPool?.({ pos: this.pos, radius: 0.78, time: 0.5 }); }
    ctx.fx?.debris?.({ pos: this.pos.clone(), vel: o.vel || null, count: 9, kind: 'wood', size: 0.05, speed: 9 }); ctx.fx?.dust?.({ pos: this.pos.clone(), size: 1.5, amount: 0.8, color: [0.12, 0.11, 0.10], vel: { x: 0, y: 1.5, z: 0 } });
  }
  update(dt) { this.t += dt; if (this.red && this.t < 5) for (const p of this.parts) { const q = p.q.position, v = _d.copy(q).sub(p.last || q).divideScalar(Math.max(dt, 1e-3)), s = v.length(); (p.last ||= new V3()).copy(q); if (this.t < 1.4 && s > 2 && (p.drip = (p.drip || 0) - dt) <= 0) { p.drip = 0.055; this.ctx.fx?.blood?.({ pos: q, dir: v.multiplyScalar(0.25 / s), amount: 0.22, splash: false }); } if (!p.down && this.t > 0.5 && s < 1.2) { p.down = true; this.ctx.fx?.bloodPool?.({ pos: q, radius: p.i < 2 ? 0.7 : 0.42, time: 3.5 }); } else if (!p.hitG && this.t > 0.25 && v.y > (p.vy ?? 0) + 2 && (p.vy ?? 0) < -1) { p.hitG = true; this.ctx.fx?.blood?.({ pos: q, amount: 0.7 }); } p.vy = v.y; } if (this.fx.length && this.t > 5) { for (const s of this.fx) s.stop?.(); this.fx.length = 0; } const p = this.parts[0]; if (p) this.pos.copy(p.q.position); }
  /** a later explosion throws the parts again */
  push(c, radius, strength) { for (const p of this.parts) { if (!p.body) continue; _d.subVectors(p.q.position, c); const d = _d.length(); if (d > radius) continue; const k = strength * (1 - d / radius) * MASS[p.i] * 0.7; _d.y = 0; _d.normalize(); this.ctx.physics.impulse(p.body, { x: _d.x * k, y: k * 0.7, z: _d.z * k }); } }
  dispose() { for (const s of this.fx) s.stop?.(); this.fx.length = 0; for (const p of this.parts) { if (p.body) this.ctx.physics.remove(p.body); p.q.removeFromParent(); } this.parts.length = 0; const h = this.human; h.rig.root.visible = true; if (h.uniforms?.uChar) h.uniforms.uChar.value = 0; if (h.uniforms?.uGore) h.uniforms.uGore.value = 0; }
}
