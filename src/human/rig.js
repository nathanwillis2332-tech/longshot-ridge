import * as THREE from 'three';
import SK from './skeleton.json';
/*
 The one runtime skeleton. Every bone has identity rest rotation and only a translation offset, so
 "rotate the bone about model X by a" always means the same thing no matter which mesh is worn.
 bindMesh() re-binds any SkinnedMesh exported from Blender (whatever its bone roll) to this rig by bone NAME.
*/
export const BONES = (() => {
  const out = SK.center.map(([n, p, x, y, z]) => ({ name: n, parent: p, pos: [x, y, z] }));
  const ctr = new Set(SK.center.map((b) => b[0]));
  for (const s of ['L', 'R']) for (const [n, p, x, y, z] of SK.left) out.push({ name: n + s, parent: ctr.has(p) ? p : p + s, pos: [s === 'L' ? x : -x, y, z] });
  return out;
})();
export const BONE_INDEX = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
export const REST = Object.fromEntries(BONES.map((b) => [b.name, new THREE.Vector3(...b.pos)]));

export class Rig {
  constructor() {
    this.root = new THREE.Group(); this.root.name = 'humanRig';
    this.bones = {}; this.list = [];
    for (const b of BONES) {
      const o = new THREE.Bone(); o.name = b.name; const p = b.parent ? REST[b.parent] : { x: 0, y: 0, z: 0 };
      o.position.set(b.pos[0] - p.x, b.pos[1] - p.y, b.pos[2] - p.z); o.userData.rest = o.position.clone();
      (b.parent ? this.bones[b.parent] : this.root).add(o); this.bones[b.name] = o; this.list.push(o);
    }
    this.inverses = BONES.map((b) => new THREE.Matrix4().makeTranslation(-b.pos[0], -b.pos[1], -b.pos[2]));
    this.skeleton = new THREE.Skeleton(this.list, this.inverses);
    this.meshes = [];
  }
  /** Clone a skinned mesh (from a GLB in rest pose, model space as above) onto this rig. Extra bones (spring bones) may be passed by name -> parent bone. */
  bindMesh(src, material) {
    const g = src.geometry.userData.remapped || remap(src);
    const m = new THREE.SkinnedMesh(g, material || src.material); m.name = src.name; m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    this.root.add(m); m.bind(this.skeleton, new THREE.Matrix4()); this.meshes.push(m); return m;
  }
  resetPose() { for (const b of this.list) { b.quaternion.identity(); b.position.copy(b.userData.rest); } }
}
function remap(src) {
  // bake the node transform into the geometry, then translate the exporter's joint indices to ours by name
  src.updateWorldMatrix(true, false);
  const g = src.geometry.clone(); const names = src.skeleton.bones.map((b) => b.name.replace(/[.\s]/g, ''));
  const map = names.map((n) => { if (BONE_INDEX[n] == null) console.warn('unknown bone', n); return BONE_INDEX[n] ?? 0; });
  const si = g.attributes.skinIndex, a = new Uint16Array(si.count * 4);
  for (let i = 0; i < si.count; i++) for (let k = 0; k < 4; k++) a[i * 4 + k] = map[si.getComponent(i, k)];
  g.setAttribute('skinIndex', new THREE.BufferAttribute(a, 4)); g.applyMatrix4(src.matrixWorld);
  src.geometry.userData.remapped = g; return g;
}
