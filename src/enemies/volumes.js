// Hit volumes posed from the bones: bounding sphere first, then capsules per bone. Works for any rig (fighters and the player).
import * as THREE from 'three';
const V3 = THREE.Vector3; // [part, bone, from offset, end bone or offset, radius]
const CAPS = [['head', 'head', [0, 0.05, 0.012], [0, 0.098, 0.012], 0.102], ['head', 'neck', [0, 0.01, 0], [0, 0.085, 0.015], 0.064],
  ['torso', 'upperChest', [-0.085, 0.045, 0.012], [0.085, 0.045, 0.012], 0.128], ['torso', 'chest', [-0.055, 0.03, 0.01], [0.055, 0.03, 0.01], 0.130], ['torso', 'hips', [-0.07, 0.01, 0], [0.07, 0.01, 0], 0.130]];
for (const s of ['L', 'R']) CAPS.push(['arm', 'upperArm' + s, null, 'foreArm' + s, 0.053], ['arm', 'foreArm' + s, null, 'hand' + s, 0.043], ['arm', 'hand' + s, null, 'middle2' + s, 0.038], ['leg', 'thigh' + s, null, 'shin' + s, 0.082], ['leg', 'shin' + s, null, 'foot' + s, 0.058], ['leg', 'foot' + s, null, 'toesEnd' + s, 0.046]);
// Dressed men: sleeves, trousers and loose shirts are much wider than the limbs inside. Radii follow the outline of the visible meshes, and the belly has its own capsule.
const DRESS = { head: 0.122, neck: 0.085, upperChest: 0.165, chest: 0.168, hips: 0.165, upperArm: 0.098, foreArm: 0.080, hand: 0.062, thigh: 0.125, shin: 0.098, foot: 0.070 }, BELLY = ['torso', 'hips', [0, 0.02, 0], 'chest', 0.172];
const a = new V3(), b = new V3(), u = new V3(), w = new V3(), p = new V3(), c = new V3();
export class HitVolumes {
  constructor(rig, scale = 1, dressed = false) { this.rig = rig; this.scale = scale; this.caps = dressed ? [...CAPS.map((k) => [k[0], k[1], k[2], k[3], DRESS[k[1].replace(/[LR]$/, '')] ?? k[4]]), BELLY] : CAPS; this.off = this.caps.map((k) => [k[2] ? new V3(...k[2]) : new V3(), typeof k[3] === 'string' ? null : new V3(...k[3])]); this.frame = -1; }
  sync(frame) { if (frame === this.frame && frame != null) return; this.frame = frame; this.rig.root.updateWorldMatrix(true, true); }
  /** Nearest hit of a ray: {t, part, bone, point, normal} or null. grow fattens the capsules (clothing, assist). */
  cast(o, d, max, frame, grow = 0) {
    const B = this.rig.bones, s = this.scale, r0 = this.rig.root; c.copy(B.hips.position).multiplyScalar(r0.scale.x).applyQuaternion(r0.quaternion).add(r0.position); // cheap reject around the hips
    u.subVectors(c, o); const tc = u.dot(d); if (tc < -1.4 || tc > max + 1.4 || u.lengthSq() - tc * tc > 1.75) return null; this.sync(frame);
    let best = null, bt = max; for (let i = 0; i < this.caps.length; i++) {
      const k = this.caps[i]; if (this.gone?.has(k[1])) continue; const m = B[k[1]].matrixWorld; a.copy(this.off[i][0]).applyMatrix4(m); if (this.off[i][1]) b.copy(this.off[i][1]).applyMatrix4(m); else b.setFromMatrixPosition(B[k[3]].matrixWorld); const r = k[4] * s + grow;
      u.subVectors(b, a); w.subVectors(o, a); const A = u.dot(u), du = d.dot(u), wu = w.dot(u), dw = d.dot(w), den = A - du * du; let sc = den > 1e-8 ? (wu - dw * du) / den : 0; sc = sc < 0 ? 0 : sc > 1 ? 1 : sc; // closest point on the segment to the line
      p.copy(a).addScaledVector(u, sc); w.subVectors(p, o); const t = w.dot(d), q = w.lengthSq() - t * t; if (q > r * r) continue; const ti = t - Math.sqrt(r * r - q); if (ti < 0 || ti >= bt) continue; bt = ti; best ||= { point: new V3(), normal: new V3() }; best.t = ti; best.part = k[0]; best.bone = k[1]; best.point.copy(o).addScaledVector(d, ti); best.normal.subVectors(best.point, p).normalize();
    } return best;
  }
}
