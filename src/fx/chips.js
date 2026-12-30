// Solid flying bits: rock chips, wood splinters, glass shards, torn metal, rubber crumbs, clods. One InstancedMesh lit like everything else; burning pieces trail smoke.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { makeRng } from '../core/noise.js';
import { fxU } from './common.js';
import { mode } from '../core/mode.js';
const OWN = mode.look.chips;
export const KINDS = { flesh: { c: [0.13, 0.014, 0.011], v: 0.35, e: 0.12, s: [1.3, 0.9, 0.7] }, rock: { c: OWN?.rock || [0.36, 0.27, 0.19], v: 0.25, e: 0.38, s: [1, 0.7, 0.55] }, sand: { c: OWN?.sand || [0.40, 0.30, 0.20], v: 0.15, e: 0.1, s: [1, 0.8, 0.8] }, wood: { c: OWN?.wood || [0.30, 0.20, 0.12], v: 0.3, e: 0.25, s: [2.6, 0.32, 0.25] }, glass: { c: [0.62, 0.74, 0.72], v: 0.1, e: 0.3, s: [1.2, 1.0, 0.12] }, metal: { c: [0.10, 0.085, 0.07], v: 0.5, e: 0.32, s: [1.6, 1.0, 0.16] }, rubber: { c: [0.022, 0.021, 0.020], v: 0.2, e: 0.45, s: [1.2, 0.8, 0.5] }, mud: { c: [0.39, 0.275, 0.170], v: 0.2, e: 0.12, s: [1, 0.85, 0.75] }, concrete: { c: [0.44, 0.42, 0.38], v: 0.2, e: 0.3, s: [1, 0.8, 0.6] }, straw: { c: [0.55, 0.44, 0.24], v: 0.25, e: 0.05, s: [3.2, 0.12, 0.10] }, leaf: { c: [0.13, 0.16, 0.06], v: 0.3, e: 0.02, s: [2.6, 0.7, 0.05] }, cloth: { c: [0.22, 0.18, 0.12], v: 0.2, e: 0.0, s: [1.4, 1, 0.06] }, burning: { c: [0.03, 0.027, 0.025], v: 0.3, e: 0.28, s: [1.5, 0.9, 0.35] } };
const ST = 22;
export class Chips {
  constructor(ctx, rng) {
    this.ctx = ctx; this.rng = rng; this.max = Math.round(420 * ctx.settings.particles) + 60; this.p = new Float32Array(this.max * ST); this.n = 0; this.onTrail = null;
    // irregular 20-face shard: squashed icosahedron with displaced corners, flat shaded
    const g = new THREE.IcosahedronGeometry(0.5, 1), q = g.getAttribute('position'), r = makeRng(5), m = new Map(); for (let i = 0; i < q.count; i++) { const k = [q.getX(i), q.getY(i), q.getZ(i)].map((x) => x.toFixed(3)).join(); if (!m.has(k)) m.set(k, 0.70 + r() * 0.42); const f = m.get(k); q.setXYZ(i, q.getX(i) * f, q.getY(i) * f, q.getZ(i) * f); } g.computeVertexNormals();
    this.mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.88, metalness: 0.0, flatShading: true });
    // broken-surface look for the big pieces: grain, pits and a bumped normal from the shared 3D noise, in metres so every size has the same grain
    this.mat.onBeforeCompile = (sh) => { sh.uniforms.fxNoise = fxU.fxNoise; sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vChip;').replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\nvChip = position * vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz)) + instanceColor.rgb * 31.0;\n#else\nvChip = position;\n#endif');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vChip; uniform highp sampler3D fxNoise;').replace('#include <color_fragment>', '#include <color_fragment>\nvec4 cn = texture(fxNoise, vChip * 2.6), cf = texture(fxNoise, vChip * 11.0); diffuseColor.rgb *= 0.42 + 0.55 * cn.g + 0.42 * cf.b;').replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nnormal = normalize(normal + (vec3(cf.r, cf.g, cf.b) - 0.55) * 0.85 + (cn.rgb - 0.55) * 0.5);'); };
    this.mat.customProgramCacheKey = () => 'fxchip1'; this.mesh = new THREE.InstancedMesh(g, this.mat, this.max); this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.mesh.setColorAt(0, new THREE.Color(1, 1, 1)); this.mesh.frustumCulled = false; this.mesh.castShadow = ctx.settings.quality === 'high'; this.mesh.receiveShadow = true; this.mesh.count = 0; this.mesh.visible = false; ctx.scene.add(this.mesh);
  }
  add(kind, x, y, z, vx, vy, vz, size, life) {
    let i = this.n; if (i >= this.max) { let best = 0, a = -1; for (let j = 0; j < this.max; j += 3) { const u = this.p[j * ST + 6] / this.p[j * ST + 7]; if (u > a) { a = u; best = j; } } i = best; } else this.n++; const p = this.p, o = i * ST, K = KINDS[kind] || KINDS.rock, R = this.rng, v = 1 + (R() * 2 - 1) * K.v; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = vx; p[o + 4] = vy; p[o + 5] = vz; p[o + 6] = 0; p[o + 7] = life; p[o + 8] = size * K.s[0] * (0.7 + R() * 0.6); p[o + 9] = size * K.s[1] * (0.7 + R() * 0.6); p[o + 10] = size * K.s[2] * (0.7 + R() * 0.6);
    const a = R() * 6.283, c = R() * 2 - 1, s = Math.sqrt(1 - c * c); p[o + 11] = Math.cos(a) * s; p[o + 12] = c; p[o + 13] = Math.sin(a) * s; p[o + 14] = R() * 6.28; p[o + 15] = (R() * 2 - 1) * Math.min(40, 6 + 2 / Math.max(0.02, size)); p[o + 16] = K.c[0] * v; p[o + 17] = K.c[1] * v; p[o + 18] = K.c[2] * v; p[o + 19] = K.e; p[o + 20] = kind === 'burning' ? 1 : 0; p[o + 21] = 0; return o;
  }
  update(dt) {
    const p = this.p; for (let i = 0; i < this.n; i++) {
      const o = i * ST; p[o + 6] += dt; if (p[o + 6] > p[o + 7]) { const l = --this.n * ST; if (l !== o) p.copyWithin(o, l, l + ST); i--; continue; } if (p[o + 21] > 2) { if (p[o + 20]) this.onTrail?.(p, o, dt, true); continue; }
      const sp = Math.hypot(p[o + 3], p[o + 4], p[o + 5]), dr = Math.min(0.9, sp * 0.018 / (0.25 + p[o + 8] * 6) * dt * 4); p[o + 3] -= p[o + 3] * dr; p[o + 4] -= p[o + 4] * dr + 9.81 * dt; p[o + 5] -= p[o + 5] * dr; p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt; p[o + 14] += p[o + 15] * dt;
      if (p[o + 4] < 0) { const h = (this.ctx.solids ? this.ctx.solids.floorAt(p[o], p[o + 2], p[o + 1] - p[o + 4] * dt, 0.35) : heightAt(p[o], p[o + 2])) + p[o + 10] * 0.4; if (p[o + 1] < h) { p[o + 1] = h; const e = p[o + 19]; p[o + 4] = -p[o + 4] * e; p[o + 3] *= 0.5; p[o + 5] *= 0.5; p[o + 15] *= 0.45; if (p[o + 4] < 0.5) { p[o + 21] = 3; p[o + 4] = 0; } } }
      if (p[o + 20]) this.onTrail?.(p, o, dt, false);
    }
  }
  build() {
    const p = this.p, M = this.mesh.instanceMatrix.array, C = this.mesh.instanceColor.array; for (let i = 0; i < this.n; i++) {
      const o = i * ST, q = i * 16, a = p[o + 14], c = Math.cos(a), s = Math.sin(a), t = 1 - c, x = p[o + 11], y = p[o + 12], z = p[o + 13], f = Math.min(1, (p[o + 7] - p[o + 6]) * 2), sx = p[o + 8] * f, sy = p[o + 9] * f, sz = p[o + 10] * f;
      M[q] = (t * x * x + c) * sx; M[q + 1] = (t * x * y + s * z) * sx; M[q + 2] = (t * x * z - s * y) * sx; M[q + 3] = 0; M[q + 4] = (t * x * y - s * z) * sy; M[q + 5] = (t * y * y + c) * sy; M[q + 6] = (t * y * z + s * x) * sy; M[q + 7] = 0; M[q + 8] = (t * x * z + s * y) * sz; M[q + 9] = (t * y * z - s * x) * sz; M[q + 10] = (t * z * z + c) * sz; M[q + 11] = 0; M[q + 12] = p[o]; M[q + 13] = p[o + 1]; M[q + 14] = p[o + 2]; M[q + 15] = 1; C[i * 3] = p[o + 16]; C[i * 3 + 1] = p[o + 17]; C[i * 3 + 2] = p[o + 18];
    } this.mesh.count = this.n; this.mesh.visible = this.n > 0; if (this.n) { const m = this.mesh.instanceMatrix, k = this.mesh.instanceColor; m.clearUpdateRanges(); m.addUpdateRange(0, this.n * 16); m.needsUpdate = true; k.clearUpdateRanges(); k.addUpdateRange(0, this.n * 3); k.needsUpdate = true; }
  }
  clear() { this.n = 0; }
}
