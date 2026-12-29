// Placeholder skinned body (tapered tubes + ellipsoids). Only for use until humans.glb is ready.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { REST, BONE_INDEX, BONES } from './rig.js';
export function makeStubMesh(rig, color = 0x8a7a5c) {
  const parts = []; const R = { hips: .14, spine: .13, chest: .15, upperChest: .15, neck: .055, head: .09, thigh: .078, shin: .055, foot: .042, toes: .035, clavicle: .06, upperArm: .05, foreArm: .04, hand: .03 };
  for (const b of BONES) {
    const kids = BONES.filter((c) => c.parent === b.name && !/Twist|eye|jaw|clavicle|thigh|thumb1|index1|ring1|pinky1/.test(c.name)); const c = kids[0]; if (!c || /Twist|jaw|eye/.test(b.name)) continue;
    const base = b.name.replace(/[LR]$/, ''), r = R[base] ?? .009; const a = REST[b.name], e = REST[c.name], d = new THREE.Vector3().subVectors(e, a), l = d.length();
    const g = new THREE.CapsuleGeometry(r, l, 4, 10); g.translate(0, l / 2, 0); if (/hips|spine|hest/.test(base)) g.scale(1.15, 1, .75);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())); g.translate(a.x, a.y, a.z);
    const n = g.attributes.position.count, si = new Uint16Array(n * 4), sw = new Float32Array(n * 4); for (let i = 0; i < n; i++) { si[i * 4] = BONE_INDEX[b.name]; sw[i * 4] = 1; }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(si, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(sw, 4)); parts.push(g);
  }
  const m = new THREE.SkinnedMesh(mergeGeometries(parts), new THREE.MeshStandardMaterial({ color, roughness: .9 })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
  rig.root.add(m); m.bind(rig.skeleton, new THREE.Matrix4()); rig.meshes.push(m); return m;
}
