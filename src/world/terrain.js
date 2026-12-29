// Terrain: baked static chunks (geometry = heightAt + drift dunes), index-stride LOD by projected size, skirts, one ground material.
import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
import { terrainChunks, stripChunks, COLS, MAPS } from './terrainLayout.js';
import { WIND_X, WIND_Z } from './drift.js';
import { groundMaterial } from './groundMaterial.js';

const idxCache = new Map(); function freeArray() { this.array = EMPTY; } const EMPTY = new Float32Array(0);
function gridIndex(nx, nz, st, flip) { // grid + 4 skirts; skirt vertices follow the grid vertices in order: z0 row, z1 row, x0 col, x1 col
  const key = nx + ',' + nz + ',' + st + (flip ? 'f' : ''); if (idxCache.has(key)) return idxCache.get(key);
  const W = nx + 1, a = [], q = (i, j) => j * W + i, base = W * (nz + 1); const sx = Math.min(st, nx), xs = []; for (let i = 0; i < nx; i += sx) xs.push(i); xs.push(nx); const zs = []; for (let j = 0; j < nz; j += st) zs.push(j); zs.push(nz);
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const A = q(xs[i], zs[j]), B = q(xs[i + 1], zs[j]), C = q(xs[i], zs[j + 1]), D = q(xs[i + 1], zs[j + 1]); if ((i + j) & 1) a.push(A, C, B, B, C, D); else a.push(A, C, D, A, D, B); }
  const s0 = base, s1 = s0 + W, s2 = s1 + W, s3 = s2 + nz + 1;
  for (let i = 0; i < xs.length - 1; i++) { const u = xs[i], v = xs[i + 1]; a.push(q(u, 0), q(v, 0), s0 + u, q(v, 0), s0 + v, s0 + u, q(u, nz), s1 + u, q(v, nz), q(v, nz), s1 + u, s1 + v); }
  for (let j = 0; j < zs.length - 1; j++) { const u = zs[j], v = zs[j + 1]; a.push(q(0, u), s2 + u, q(0, v), q(0, v), s2 + u, s2 + v, q(nx, u), q(nx, v), s3 + u, q(nx, v), s3 + v, s3 + u); }
  if (flip) for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; }
  const r = new THREE.BufferAttribute(new Uint16Array(a), 1); idxCache.set(key, r); return r;
}

function decode(raw, o, W, n) { // inverse of the 2D gradient predictor in bake.mjs
  const a = new Int16Array(n); for (let k = 0; k < n; k++) { let v = raw[o + k] | raw[o + n + k] << 8; v = v >>> 1 ^ -(v & 1); const i = k % W; a[k] = v + (i ? (k >= W ? a[k - 1] + a[k - W] - a[k - W - 1] : a[k - 1]) : k >= W ? a[k - W] : 0); } return a;
}
export async function createTerrain(ctx, tex) {
  const res = await fetch(assetUrl('world/terrain.dat')); const raw = new Uint8Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const dv = new DataView(raw.buffer), jl = dv.getUint32(0, true), head = JSON.parse(new TextDecoder().decode(raw.subarray(4, 4 + jl))); let o = 4 + jl;
  const group = new THREE.Group(); group.name = 'terrain'; const mat = groundMaterial(ctx, tex), chunks = [], P = {}, far = [], sectors = [];
  const all = [...terrainChunks(), ...stripChunks()];
  all.forEach((c, ci) => {
    const [lo, r, ql] = head.ranges[ci], W = c.nx + 1, H = c.nz + 1, n = W * H, ns = 2 * W + 2 * H, pos = new Float32Array((n + ns) * 3), nor = new Int16Array((n + ns) * 4); let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9;
    const hs = decode(raw, o, W, n), na = decode(raw, o + 2 * n, W, n), nb = decode(raw, o + 4 * n, W, n); o += 6 * n;
    for (let j = 0, k = 0; j < H; j++) for (let i = 0; i < W; i++, k++) {
      c.point(i, j, P); pos[k * 3] = P.x; pos[k * 3 + 1] = lo + r * (hs[k] & 65535) / ql; pos[k * 3 + 2] = P.z; const A = na[k] / 1023, B = nb[k] / 1023; nor[k * 4] = A * 32767; nor[k * 4 + 1] = Math.sqrt(Math.max(0, 1 - A * A - B * B)) * 32767; nor[k * 4 + 2] = B * 32767;
      if (P.x < x0) x0 = P.x; if (P.x > x1) x1 = P.x; if (P.z < z0) z0 = P.z; if (P.z > z1) z1 = P.z;
    }
    const drop = c.strip ? 0.5 : Math.min(30, c.sp * 0.9 + 0.1); let s = n; const sk = (k) => { pos[s * 3] = pos[k * 3]; pos[s * 3 + 1] = pos[k * 3 + 1] - drop; pos[s * 3 + 2] = pos[k * 3 + 2]; for (let q = 0; q < 3; q++) nor[s * 4 + q] = nor[k * 4 + q]; s++; };
    for (let i = 0; i < W; i++) sk(i); for (let i = 0; i < W; i++) sk((H - 1) * W + i); for (let j = 0; j < H; j++) sk(j * W); for (let j = 0; j < H; j++) sk(j * W + W - 1);
    if (!c.strip && c.sp >= 8) { const a = Math.floor((Math.atan2((x0 + x1) / 2, -(z0 + z1) / 2 - 300) / (2 * Math.PI) + 0.5) * 8) & 7; (far[a] ||= []).push({ pos, nor, idx: gridIndex(c.nx, c.nz, 1).array, low: gridIndex(c.nx, c.nz, c.nx > 64 ? 4 : 2).array }); return; } // far ground: merged by sector
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true));
    const st = c.strip ? [1, 2, 4] : [1, 2, 4, 8]; const lods = st.map((k) => gridIndex(c.nx, c.nz, k, c.strip)); g.setIndex(lods[0]);
    const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, hh = r / 2 + drop; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(cx, lo + r / 2, cz), Math.hypot((x1 - x0) / 2, (z1 - z0) / 2, hh)); g.boundingBox = new THREE.Box3(new THREE.Vector3(x0, lo - drop, z0), new THREE.Vector3(x1, lo + r, z1));
    for (const k of ['position', 'normal']) g.attributes[k].onUpload(freeArray); const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.matrixAutoUpdate = false; m.castShadow = false; m.receiveShadow = true; m.renderOrder = 50; m.name = c.strip ? 'road' : 'ground'; group.add(m); chunks.push({ c, m, lods, x0, x1, z0, z1, lo, hi: lo + r, lod: 0 });
  });
  for (const L of far) { if (!L) continue; let nv = 0, ni = 0, nl = 0; for (const q of L) { nv += q.pos.length / 3; ni += q.idx.length; nl += q.low.length; } const low = new Uint32Array(nl); let il = 0; const pos = new Float32Array(nv * 3), nor = new Int16Array(nv * 4), idx = new Uint32Array(ni); let v = 0, i = 0; for (const q of L) { pos.set(q.pos, v * 3); nor.set(q.nor, v * 4); for (let k = 0; k < q.idx.length; k++) idx[i + k] = q.idx[k] + v; for (let k = 0; k < q.low.length; k++) low[il + k] = q.low[k] + v; il += q.low.length; v += q.pos.length / 3; i += q.idx.length; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 4, true)); g.setIndex(new THREE.BufferAttribute(idx, 1)); g.computeBoundingBox(); g.computeBoundingSphere(); for (const k of ['position', 'normal']) g.attributes[k].onUpload(freeArray); const hi = g.index, lo = new THREE.BufferAttribute(low, 1); const m = new THREE.Mesh(g, mat); m.matrixAutoUpdate = false; m.receiveShadow = true; m.renderOrder = 55; m.name = 'groundFar'; group.add(m); sectors.push({ g, hi, lo }); }
  ctx.scene.add(group);
  const detail = ctx.settings.terrainDetail, fr = new THREE.Frustum(), pm = new THREE.Matrix4();
  return { group, material: mat, chunks,
    /** choose index LOD so a grid cell covers roughly a constant number of pixels */
    update(cam) {
      const e = cam.matrixWorld.elements, X = e[12], Y = e[13], Z = e[14], k = ctx.pipeline.size.y / (2 * Math.tan(cam.fov * Math.PI / 360));
      for (const s of sectors) { const w = cam.fov > 16 ? s.lo : s.hi; if (s.g.index !== w) s.g.setIndex(w); }
      fr.setFromProjectionMatrix(pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse));
      for (const t of chunks) {
        if (!(t.m.visible = fr.intersectsBox(t.m.geometry.boundingBox))) continue;
        const dx = Math.max(t.x0 - X, 0, X - t.x1), dz = Math.max(t.z0 - Z, 0, Z - t.z1), dy = Math.max(t.lo - Y, 0, Y - t.hi), d = Math.max(1, Math.hypot(dx, dy, dz)), px = (t.c.strip ? 0.25 : t.c.sp) * k / d * detail;
        const target = 16; let l = px >= target ? 0 : px * 2 >= target ? 1 : px * 4 >= target ? 2 : 3; l = Math.min(l, t.lods.length - 1); if (l !== t.lod) { t.lod = l; t.m.geometry.setIndex(t.lods[l]); }
      }
    } };
}
