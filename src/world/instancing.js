// Streaming instance renderer: many small things in world cells, culled on the CPU and packed into per-LOD instance buffers.
// Instance = 12 floats: iA (x, y, z, ground y)  iB (quaternion)  iC (scale x, y, z, variant + random)
import * as THREE from 'three';
import { SHADOW_LAYER0 } from './shadows.js';

export const STRIDE = 12;
export const INST_GLSL = `attribute vec4 iA; attribute vec4 iB; attribute vec4 iC;
vec3 qrot(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }\n`;
class Batch { // one instanced draw
  constructor(field, geo, mat, name) {
    this.cap = 256; this.n = 0; this.geo = new THREE.InstancedBufferGeometry(); this.geo.index = geo.index; for (const k in geo.attributes) this.geo.setAttribute(k, geo.attributes[k]);
    this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false; this._alloc(this.cap); field.group.add(this.mesh);
  }
  _alloc(n) { const old = this.data; this.data = new Float32Array(n * STRIDE); if (old) this.data.set(old.subarray(0, this.n * STRIDE)); this.cap = n; const b = this.buf = new THREE.InstancedInterleavedBuffer(this.data, STRIDE, 1); b.setUsage(THREE.DynamicDrawUsage); this.geo.dispose(); ['iA', 'iB', 'iC'].forEach((k, i) => this.geo.setAttribute(k, new THREE.InterleavedBufferAttribute(b, 4, i * 4))); this.geo._maxInstanceCount = undefined; }
  push(src, o) { if (this.n === this.cap) this._alloc(this.cap * 2); const d = this.data, q = this.n++ * STRIDE; for (let i = 0; i < STRIDE; i++) d[q + i] = src[o + i]; }
  end() { this.mesh.visible = this.n > 0; this.geo.instanceCount = this.n; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * STRIDE); this.buf.needsUpdate = true; } }
}
/** type: {name, radius (bounding radius at scale 1), lods:[{geo, mat, px}], minPx, shadow:{geo, mat, minTexels}|null, imposter:bool} lods px = switch down below this size */
export class Field {
  constructor(ctx) { this.ctx = ctx; this.types = []; this.layers = []; this.group = new THREE.Group(); this.group.name = 'scatter'; this.group.matrixAutoUpdate = false; ctx.scene.add(this.group); this.last = { x: 1e9, y: 0, z: 0, dx: 0, dy: 0, dz: 0, fov: 0 }; this.frame = 0; this._fr = new THREE.Frustum(); this._m = new THREE.Matrix4(); this._pc = new THREE.PerspectiveCamera(); this._s = new THREE.Sphere(); this.shared = new Map(); }
  addType(t) {
    const st = this.ctx.settings; t.id = this.types.length; t.batches = t.lods.map((l, i) => { if (l.share) { if (!this.shared.has(l.share)) { const b = new Batch(this, l.geo, l.mat, l.share); b.mesh.renderOrder = 20; this.shared.set(l.share, b); } return this.shared.get(l.share); } const b = new Batch(this, l.geo, l.mat, t.name + i); b.mesh.renderOrder = 10 + i; return b; });
    t.sh = []; if (t.shadow) for (let c = 0; c < Math.min(st.shadowCascades, (t.shadow.max ?? 9) + 1); c++) { const sk = t.shadow.share ? t.shadow.share + 'S' + c : null; if (sk && this.shared.has(sk)) { t.sh.push(this.shared.get(sk)); continue; } const far = c >= (t.shadow.farFrom ?? 2) && t.shadow.geo2; const b = new Batch(this, far ? t.shadow.geo2 : c === 0 && t.shadow.geo0 ? t.shadow.geo0 : t.shadow.geo, far ? t.shadow.mat2 : t.shadow.mat, t.name + 'S' + c); b.mesh.layers.set(SHADOW_LAYER0 + c); b.mesh.castShadow = true; b.mesh.customDepthMaterial = far ? t.shadow.depth2 : t.shadow.depth; t.sh.push(b); if (sk) this.shared.set(sk, b); } this.types.push(t); return t.id;
  }
  /** layer: {cell, maxDist, gen(ix, iz, push(typeId, x,y,z, qx,qy,qz,qw, sx,sy,sz, rnd, groundY)), budget ms, minZ.. bounds} */
  addLayer(l) { l.cells = new Map(); l.list = []; this.layers.push(l); return l; }
  getCell(l, ix, iz) {
    const k = ix * 65536 + iz; let c = l.cells.get(k); if (c !== undefined) return c; const per = new Map(); let y0 = 1e9, y1 = -1e9, big = 0;
    l.gen(ix, iz, (t, x, y, z, qx, qy, qz, qw, sx, sy, sz, w, gy) => { let a = per.get(t); if (!a) per.set(t, (a = [])); const r = this.types[t].radius * Math.max(sx, sy, sz); a.push([r, x, y, z, gy, qx, qy, qz, qw, sx, sy, sz, w]); y0 = Math.min(y0, y - r); y1 = Math.max(y1, y + r); big = Math.max(big, r); });
    if (!per.size) { l.cells.set(k, null); return null; } const sets = [];
    for (const [t, a] of per) { a.sort((p, q) => q[0] - p[0]); const d = new Float32Array(a.length * STRIDE), r = new Float32Array(a.length); a.forEach((e, i) => { r[i] = e[0]; d.set(e.slice(1), i * STRIDE); }); sets.push({ t: this.types[t], d, r, n: a.length }); }
    const h = l.cell / 2; c = { x: (ix + 0.5) * l.cell, z: (iz + 0.5) * l.cell, y: (y0 + y1) / 2, r: Math.hypot(h, h, (y1 - y0) / 2) + big * 0.5, big, sets }; l.cells.set(k, c); return c;
  }
  invalidate() { this.last.x = 1e9; }
  update(cam) {
    const L = this.last, e = cam.matrixWorld.elements, X = e[12], Y = e[13], Z = e[14], dx = -e[8], dy = -e[9], dz = -e[10]; const turn = Math.acos(Math.min(1, dx * L.dx + dy * L.dy + dz * L.dz)), half = cam.fov * Math.PI / 360; this.frame++;
    const moved = Math.hypot(X - L.x, Y - L.y, Z - L.z), pending = this.pending; if (!pending && moved < 0.35 && turn < half * 0.05 && Math.abs(cam.fov / L.fov - 1) < 0.04) return;
    if (moved < 3 && turn < half * 0.10 && Math.abs(cam.fov / L.fov - 1) < 0.12 && this.frame % 3) return;
    L.x = X; L.y = Y; L.z = Z; L.dx = dx; L.dy = dy; L.dz = dz; L.fov = cam.fov; this.pending = false;
    const pc = this._pc; pc.fov = Math.min(150, cam.fov * 1.2 + 0.2); pc.aspect = cam.aspect; pc.near = 0.05; pc.far = 9000; pc.updateProjectionMatrix(); pc.matrixWorld.copy(cam.matrixWorld); pc.matrixWorldInverse.copy(cam.matrixWorld).invert(); this._fr.setFromProjectionMatrix(this._m.multiplyMatrices(pc.projectionMatrix, pc.matrixWorldInverse));
    const px = this.ctx.pipeline.size.y / (2 * Math.tan(half)), S = this.ctx.world.shadows, nc = S.n, sph = this._s; for (const t of this.types) { for (const b of t.batches) b.n = 0; for (const b of t.sh) b.n = 0; }
    this.px = px; const texel = []; for (let c = 0; c < nc; c++) texel.push(2 * Math.max(S.boxes[c].hx, S.boxes[c].hy) / S.size);
    for (const l of this.layers) {
      const far = Math.min(l.maxDist, l.reach * px), C = l.cell, i0 = Math.max(l.x0, Math.floor((X - far) / C)), i1 = Math.min(l.x1, Math.floor((X + far) / C)), j0 = Math.max(l.z0, Math.floor((Z - far) / C)), j1 = Math.min(l.z1, Math.floor((Z + far) / C)), t0 = performance.now(); let gen = 0;
      const cy = Y < 30 ? 0 : 0; const cand = this._cand ||= []; cand.length = 0;
      for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const cx = (i + 0.5) * C, cz = (j + 0.5) * C, D = Math.hypot(cx - X, cz - Z); if (D > far + C) continue; // cheap horizontal wedge before the exact test
        const known = l.cells.get(i * 65536 + j); if (known === null) continue; if (!known) { sph.center.set(cx, l.yAt(cx, cz), cz); sph.radius = C * 0.95; if (D > C * 1.6 && !this._fr.intersectsSphere(sph)) continue; cand.push([D, i, j]); continue; }
        this._emit(l, known, X, Y, Z, px, S, nc, texel); }
      if (cand.length) { cand.sort((a, b) => a[0] - b[0]); for (const [, i, j] of cand) { if (gen > 0 && performance.now() - t0 > (this.ctx.freeCam || this.boot ? 1e9 : l.budget)) { this.pending = true; break; } const c = this.getCell(l, i, j); gen++; if (c) this._emit(l, c, X, Y, Z, px, S, nc, texel); } }
    }
    for (const t of this.types) { for (const b of t.batches) b.end(); for (const b of t.sh) b.end(); }
  }
  _out(x, y, z, r) { const F = this._fr.planes; for (let i = 0; i < 4; i++) { const P = F[i], n = P.normal; if (n.x * x + n.y * y + n.z * z + P.constant < -r) return true; } return false; }
  _emit(l, c, X, Y, Z, px, S, nc, texel) {
    const sph = this._s; sph.center.set(c.x, c.y, c.z); sph.radius = c.r; const vis = this._fr.intersectsSphere(sph); let near = Math.max(0.5, Math.hypot(c.x - X, c.y - Y, c.z - Z) - c.r); let sm = 0; for (let k = 0; k < nc; k++) if (S.sees(k, c.x, c.y, c.z, c.r + 1)) sm |= 1 << k; if (!vis && !sm) return;
    let inside = vis; if (vis) for (let i = 0; i < 4; i++) { const P = this._fr.planes[i]; if (P.normal.x * c.x + P.normal.y * c.y + P.normal.z * c.z + P.constant < c.r) { inside = false; break; } }
    for (const s of c.sets) {
      const t = s.t, d = s.d, L = t.lods, nl = L.length; if (vis) { const minR = t.minPx * near / px * 0.5; for (let i = 0; i < s.n; i++) { const r = s.r[i]; if (r < minR) break; const o = i * STRIDE, D = Math.max(0.3, Math.hypot(d[o] - X, d[o + 1] - Y, d[o + 2] - Z)), p = 2 * r * px / D; if (p < t.minPx || !inside && this._out(d[o], d[o + 1], d[o + 2], r)) continue; let k = 0; while (k < nl - 1 && p < L[k].px) k++; t.batches[k].push(d, o); } }
      if (sm && t.shadow) for (let k = 0; k < nc; k++) if (sm & 1 << k && t.sh[k]) { const m = texel[k] * t.shadow.minTexels * (k === 2 ? 1.7 : 1), b = t.sh[k]; for (let i = 0; i < s.n; i++) { if (s.r[i] * 2 < m) break; const o = i * STRIDE; if (S.sees(k, d[o], d[o + 1], d[o + 2], s.r[i] + 0.5)) b.push(d, o); } }
    }
  }
}
