// Taking the dead apart. sever(): an arm, a leg or the head comes off along a ragged line. The body's shader stops drawing it (uCutA, uCutB in human/outfits/scans.js), raw stumps close the wound,
// and the limb itself flies off as a rigid body with the pose of that moment baked in.
import * as THREE from 'three';
import { REST } from '../../../human/rig.js';
const V3 = THREE.Vector3, _p = new V3(), _q = new V3(), _m = new THREE.Matrix4(), D = Math.SQRT1_2;
export const LIMBS = { armL: 0, armR: 1, legL: 2, legR: 3, head: 4 }, INTACT = { A: [9, 9, -9, -9], B: [9, 0, 0, 0] };
const GONE = { armL: /^(upperArm|foreArm|hand)L$/, armR: /^(upperArm|foreArm|hand)R$/, legL: /^(shin|foot)L$/, legR: /^(shin|foot)R$/, head: /^(head|neck)$/ }, GONE_LOW = { armL: /^(foreArm|hand)L$/, armR: /^(foreArm|hand)R$/, legL: /^(shin|foot)L$/, legR: /^(shin|foot)R$/ };
const cache = new WeakMap(); let kit = null;
function limbTris(g, k) { // triangles that belong to one limb (made once per body and limb)
  let c = cache.get(g); if (!c) cache.set(g, (c = [])); if (c[k]) return c[k]; const L = g.attributes.aLimb, P = g.attributes.position, I = g.index.array, out = []; const own = (i) => (k < 4 ? L.getComponent(i, k) > 0.42 : L.getX(i) + L.getY(i) < 0.5 && P.getY(i) > 1.44);
  for (let i = 0; i < I.length; i += 3) if (own(I[i]) || own(I[i + 1]) || own(I[i + 2])) out.push(I[i], I[i + 1], I[i + 2]); return (c[k] = out);
}
export function goreKit() { // meat and bone that every stump uses
  if (kit) return kit; const meat = new THREE.IcosahedronGeometry(1, 3), p = meat.attributes.position, h = (x, y, z) => { const s = Math.sin(x * 12.9 + y * 78.2 + z * 37.7) * 43758.5; return s - Math.floor(s); }; const seen = new Map();
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); let f = seen.get(k); if (f == null) seen.set(k, (f = 0.78 + 0.42 * h(p.getX(i), p.getY(i), p.getZ(i)))); p.setXYZ(i, p.getX(i) * f, p.getY(i) * 0.42 * f, p.getZ(i) * f); } meat.computeVertexNormals(); const bone = new THREE.CylinderGeometry(0.30, 0.26, 1.5, 9, 1).translate(0, -0.62, 0);
  return (kit = { meat, bone, red: new THREE.MeshStandardMaterial({ color: new THREE.Color(0.17, 0.010, 0.008), roughness: 0.22, metalness: 0 }), white: new THREE.MeshStandardMaterial({ color: new THREE.Color(0.42, 0.34, 0.24), roughness: 0.5 }) });
}
/** A stump: a wet lump of flesh with the bone sticking out, y down the limb. */
export function stump(r, boneK = 1) { const K = goreKit(), g = new THREE.Group(), a = new THREE.Mesh(K.meat, K.red); a.scale.setScalar(r); g.add(a); if (boneK) { const b = new THREE.Mesh(K.bone, K.white); b.scale.set(r, r * boneK, r); g.add(b); } g.name = 'stump'; return g; }

/**
 * part: armL armR legL legR head. o: {low: at the forearm / below the knee, vel, rng, gone: nothing left of it (a burst head)}
 * -> {bone, at: point in the bone's frame, piece | null}
 */
export function sever(ctx, human, vol, part, o) {
  const k = LIMBS[part], U = human.uniforms, A = U.uCutA.value, B = U.uCutB.value, s = /R$/.test(part) ? 'R' : 'L', sg = s === 'R' ? -1 : 1, rig = human.rig, r = o.rng; let bone, at, rad, dir;
  if (k < 2) { const a = o.low ? r.range(0.36, 0.42) : r.range(0.15, 0.21); A.setComponent(k, a); bone = (o.low ? 'foreArm' : 'upperArm') + s; at = new V3(sg * (0.178 + a * D), 1.43 - a * D, -0.012).sub(REST[bone]); rad = o.low ? 0.036 : 0.047; dir = new V3(sg * D, -D, 0); }
  else if (k < 4) { const y = o.low ? r.range(0.34, 0.42) : r.range(0.56, 0.66); A.setComponent(k, y); bone = (o.low ? 'shin' : 'thigh') + s; const j = REST['shin' + s]; at = new V3(j.x, y, j.z).sub(REST[bone]); rad = o.low ? 0.05 : 0.068; dir = new V3(0, -1, 0); }
  else { B.x = 1.515; bone = 'neck'; at = new V3(0, 1.50, REST.neck.z + 0.01).sub(REST.neck); rad = 0.056; dir = new V3(0, 1, 0); }
  B.z = 1; for (const re of [(o.low ? GONE_LOW : GONE)[part]]) for (const c of vol.caps) if (re.test(c[1])) (vol.gone ||= new Set()).add(c[1]);
  const st = stump(rad, 0.8 + 0.7 * r()); st.position.copy(at); st.quaternion.setFromUnitVectors(_p.set(0, -1, 0), dir); rig.bones[bone].add(st); (human.stumps ||= []).push(st);
  const out = { bone, at, dir, piece: null }; if (o.gone || !human.draw || !ctx.physics) return out; try { out.piece = piece(ctx, human, part, k, { ...o, st: { rad, at: at.clone().add(REST[bone]), dir } }); } catch (e) { console.warn('limb', e); } return out;
}
function piece(ctx, human, part, k, o) {
  const g0 = human.draw[0], tri = limbTris(g0, k), sk = human.rig.skeleton, P = g0.attributes.position, N = g0.attributes.normal, UV = g0.attributes.uv, SI = g0.attributes.skinIndex, SW = g0.attributes.skinWeight, L = g0.attributes.aLimb, r = o.rng; human.rig.root.updateMatrixWorld(true); const M = sk.bones.map((b, i) => new THREE.Matrix4().multiplyMatrices(b.matrixWorld, sk.boneInverses[i]));
  const map = new Map(), pos = [], nor = [], uv = [], rest = [], lim = [], idx = []; const skin = (i, src, dir) => { _q.set(0, 0, 0); for (let j = 0; j < 4; j++) { const w = SW.getComponent(i, j); if (w < 0.002) continue; _p.fromBufferAttribute(src, i); if (dir) _p.transformDirection(M[SI.getComponent(i, j)]); else _p.applyMatrix4(M[SI.getComponent(i, j)]); _q.addScaledVector(_p, w); } return _q; };
  for (const i of tri) { let v = map.get(i); if (v == null) { map.set(i, (v = pos.length / 3)); skin(i, P); pos.push(_q.x, _q.y, _q.z); skin(i, N, true).normalize(); nor.push(_q.x, _q.y, _q.z); uv.push(UV.getX(i), UV.getY(i)); rest.push(P.getX(i), P.getY(i), P.getZ(i)); lim.push(L.getX(i), L.getY(i), L.getZ(i), L.getW(i)); } idx.push(v); }
  const cut = human.uniforms.uCutA.value, keep = (i) => { const x = rest[i * 3], y = rest[i * 3 + 1]; return k < 2 ? (Math.abs(x) - 0.178) * D - (y - 1.43) * D > cut.getComponent(k) - 0.01 : k < 4 ? y < cut.getComponent(k) + 0.01 : y > 1.5; }; const box = new THREE.Box3(); for (let i = 0; i < pos.length / 3; i++) if (keep(i)) box.expandByPoint(_p.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2])); if (box.isEmpty()) return null;
  const c = box.getCenter(new V3()), h = box.getSize(new V3()).multiplyScalar(0.5); for (let i = 0; i < pos.length; i += 3) { pos[i] -= c.x; pos[i + 1] -= c.y; pos[i + 2] -= c.z; }
  const g = new THREE.BufferGeometry(), f = (a, n) => new THREE.BufferAttribute(new Float32Array(a), n); g.setAttribute('position', f(pos, 3)); g.setAttribute('normal', f(nor, 3)); g.setAttribute('uv', f(uv, 2)); g.setAttribute('aRest', f(rest, 3)); g.setAttribute('aLimb', f(lim, 4)); g.setIndex(idx); g.boundingSphere = new THREE.Sphere(new V3(), h.length() + 0.1);
  const mesh = new THREE.Mesh(g, human.pieceMaterial(k + 1)); mesh.castShadow = false; mesh.receiveShadow = true; mesh.name = 'limb'; const q = new THREE.Group(); q.position.copy(c); q.add(mesh); const st = stump(o.st.rad * 1.02, k === 4 ? 0 : 0.7); { const i = nearest(rest, o.st.at); st.position.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]); const b = human.rig.bones[k < 2 ? 'foreArm' + (k ? 'R' : 'L') : k < 4 ? 'shin' + (k === 3 ? 'R' : 'L') : 'head']; b.getWorldQuaternion(st.quaternion); st.quaternion.multiply(new THREE.Quaternion().setFromUnitVectors(_p.set(0, 1, 0), o.st.dir)); st.position.copy(centre(rest, pos, cut, k)); } q.add(st); ctx.scene.add(q);
  const fl = ctx.solids?.floorAt?.(c.x, c.z, c.y + 0.3) ?? 0, hx = Math.max(0.045, h.x * 0.7), hy = Math.max(0.045, h.y * 0.7), hz = Math.max(0.045, h.z * 0.7), y = Math.max(c.y, fl + hy + 0.03), v = o.vel || _p.set(0, 0, 0); q.position.y = y;
  const body = ctx.physics.addBody({ shape: ctx.physics.box(hx, hy, hz, 0.02), pos: { x: c.x, y, z: c.z }, layer: ctx.physics.LAYER.DEBRIS, mass: [4, 4, 9, 9, 5][k], friction: 0.85, restitution: 0.12, linDamp: 0.15, angDamp: 0.6, ccd: true, mesh: q, vel: { x: v.x + r.range(-0.6, 0.6), y: v.y + r.range(0.6, 2.2), z: v.z + r.range(-0.6, 0.6) }, angVel: { x: r.range(-8, 8), y: r.range(-6, 6), z: r.range(-8, 8) } });
  return { q, mesh, body, t: 0, drip: 0, last: new V3().copy(c), dispose() { if (body) ctx.physics.remove(body); q.removeFromParent(); g.dispose(); mesh.material.dispose(); },
    update(dt) { this.t += dt; if (this.t > 5) return; const p = q.position, s = p.distanceTo(this.last) / Math.max(dt, 1e-3); if (this.t < 1.3 && s > 1.5 && (this.drip -= dt) <= 0) { this.drip = 0.06; ctx.fx?.blood?.({ pos: p, dir: _p.subVectors(p, this.last).multiplyScalar(0.2 / Math.max(dt * s, 1e-3)), amount: 0.20, splash: false }); } if (!this.down && this.t > 0.6 && s < 0.7) { this.down = true; ctx.fx?.bloodPool?.({ pos: p, radius: 0.26, time: 3 }); } this.last.copy(p); } };
}
const nearest = (rest, a) => { let b = 0, bd = 1e9; for (let i = 0; i < rest.length / 3; i++) { const d = (rest[i * 3] - a.x) ** 2 + (rest[i * 3 + 1] - a.y) ** 2 + (rest[i * 3 + 2] - a.z) ** 2; if (d < bd) { bd = d; b = i; } } return b; };
/** middle of the ring where it was cut, in the posed piece */
function centre(rest, pos, cut, k) { const c = new V3(); let n = 0; for (let i = 0; i < rest.length / 3; i++) { const x = rest[i * 3], y = rest[i * 3 + 1], d = k < 2 ? (Math.abs(x) - 0.178) * D - (y - 1.43) * D - cut.getComponent(k) : k < 4 ? cut.getComponent(k) - y : y - 1.53; if (d < -0.03 || d > 0.05) continue; c.x += pos[i * 3]; c.y += pos[i * 3 + 1]; c.z += pos[i * 3 + 2]; n++; } return n ? c.divideScalar(n) : c; }
/** Everything back on. */
export function mend(human, vol) { const U = human.uniforms; if (U?.uCutA) { U.uCutA.value.set(...INTACT.A); U.uCutB.value.set(...INTACT.B); } for (const s of human.stumps || []) s.removeFromParent(); if (human.stumps) human.stumps.length = 0; vol.gone?.clear(); }
void _m;
