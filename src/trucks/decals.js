import * as THREE from 'three';
// Bullet holes: one small dynamic skinned mesh per truck, so holes ride on doors, wheels and flying parts.
const MAX = 56, G = 3, NV = G * G, NI = (G - 1) * (G - 1) * 6;
let MAT = null;
export function decalMaterial(tex) { if (MAT) return MAT; MAT = new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3, roughness: 0.88, metalness: 0, side: THREE.DoubleSide }); return MAT; }
export class Holes {
  constructor(model, tex) {
    const g = (this.g = new THREE.BufferGeometry()); this.p = new Float32Array(MAX * NV * 3); this.n = new Float32Array(MAX * NV * 3); this.u = new Float32Array(MAX * NV * 2); this.j = new Uint16Array(MAX * NV * 4); this.w = new Float32Array(MAX * NV * 4); const ix = []; for (let q = 0; q < MAX; q++) for (let a = 0; a < G - 1; a++) for (let b = 0; b < G - 1; b++) { const i = q * NV + a * G + b; ix.push(i, i + 1, i + G + 1, i, i + G + 1, i + G); }
    g.setAttribute('position', new THREE.BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.n, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.u, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(this.j, 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(this.w, 4)); g.setIndex(ix); g.setDrawRange(0, 0); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 4);
    const m = (this.mesh = new THREE.SkinnedMesh(g, decalMaterial(tex))); m.bind(model.skeleton, new THREE.Matrix4()); m.boundingSphere = model.sphere; m.receiveShadow = true; m.renderOrder = 2; m.visible = false; model.root.add(m); this.k = 0; this.count = 0;
  }
  /** p, n in rest truck space of the bone; project(x,y,z) -> snaps a corner onto the surface or returns null */
  add(p, n, bone, cell, size, spin, project) {
    const q = this.k; this.k = (this.k + 1) % MAX; this.count = Math.min(MAX, this.count + 1); const a = Math.abs(n.y) < 0.9 ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(1, 0, 0); const t = new THREE.Vector3().crossVectors(a, n).normalize(), b = new THREE.Vector3().crossVectors(n, t), c = Math.cos(spin), s = Math.sin(spin), T = t.clone().multiplyScalar(c).addScaledVector(b, s), B = b.clone().multiplyScalar(c).addScaledVector(t, -s), v = new THREE.Vector3();
    for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) { const x = (i / (G - 1) - 0.5) * size, y = (j / (G - 1) - 0.5) * size, k = q * NV + i * G + j; v.copy(p).addScaledVector(T, x).addScaledVector(B, y); const h = project?.(v, n); if (h != null) v.addScaledVector(n, h); v.addScaledVector(n, 0.0025); this.p.set([v.x, v.y, v.z], k * 3); this.n.set([n.x, n.y, n.z], k * 3); this.u[k * 2] = ((cell % 4) + 0.02 + 0.96 * i / (G - 1)) / 4; this.u[k * 2 + 1] = (Math.floor(cell / 4) + 0.02 + 0.96 * j / (G - 1)) / 2; this.j[k * 4] = bone; this.w[k * 4] = 1; }
    for (const at of Object.values(this.g.attributes)) at.needsUpdate = true; this.g.setDrawRange(0, this.count * NI); this.mesh.visible = true;
  }
  clear() { this.k = this.count = 0; this.g.setDrawRange(0, 0); this.mesh.visible = false; }
}
