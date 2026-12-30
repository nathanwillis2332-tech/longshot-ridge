// Draws the sites: one mesh per building chunk and LOD (shell + its loose objects merged at load), one texture-array material for everything.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { siteMaterial, siteDepthMaterial, loadLayers } from './material.js';
import { SHADOW_LAYER0 } from '../world/shadows.js';
import { CITY, JUNGLE, DESERT, MAP_ID } from '../core/map.js';
import { cityMesh as cityMesh_ } from '../city/render.js';
import { jungleMesh } from '../jungle/render.js';
import { layers as groundLayers } from '../city/ground.js';
import { mode } from '../core/mode.js';
const cityMesh = JUNGLE ? jungleMesh : cityMesh_, COL = { rock: 0xb39a78, wood: 0x6d563d, metal: 0x7d6a58, cloth: 0x4c443b, sand: 0xb09469, rubber: 0x2a2826 };
const LOD_DIST = [14, 90]; // metres at 50 deg fov; divided by ctx.lodScale through a scope

export class SiteRender {
  constructor(ctx, sites) { this.ctx = ctx; this.sites = sites; this.chunks = []; this.dirty = new Set(); }
  async load() {
    try {
      const tt = performance.now(); const [buf, layers] = await Promise.all([this.ctx.assets.buffer(DESERT ? 'sites/sites.dat' : MAP_ID + '/props.dat').then(inflate), loadLayers(this.ctx)]);
      this.loadMs = performance.now() - tt; this.head = parse(buf); this.texBytes = layers.bytes; this.layersT = layers; if (DESERT && mode.look.skin) for (const id in this.head.shells) for (const q of this.head.shells[id]) q.skin = mode.look.skin(id); if (!DESERT) { groundLayers.tSA.value = layers.a; groundLayers.tSB.value = layers.b; } this.material = siteMaterial(this.ctx, layers); this.depthMaterial = siteDepthMaterial(this.ctx, mode.sites?.paleShadows ? {} : null);
    } catch (e) { console.warn('sites: no bake, drawing solids', e?.message || e); return this.fallback(); }
    const H = this.head; if (!DESERT) for (const c of this.sites.plan) { const tint = (p, i) => { const k = .86 + .24 * (Math.abs(Math.sin(p.x * 13.1 + p.z * 7.7 + i))); return p.t === 'barrel' ? [k * .8, k * .62, k * .5] : p.t === 'awning' ? [k, k * .95, k * .85] : [k, k, k]; }; H.chunks[c.id] = c.props.map((p, i) => [p.t === 'awning' ? 'awning_065ed' : p.t + (p.v ?? ''), p.x, p.y, p.z, p.yaw, p.sc, 1, 1, ...tint(p, i)]); H.shells[c.id] = [0, 1, 2].map((l) => ({ nt: 0, nv: 0, city: c })); }
    for (const c of this.sites.plan) {
      const sh = H.shells[c.id]; if (!sh) { this.fallback([c]); continue; } const g = new THREE.Group(); g.position.set(c.x, c.y, c.z); g.rotation.y = c.yaw; g.name = 'site:' + c.id; const list = H.chunks[c.id] || [], tris = [0, 1, 2].map((l) => sh[l].nt + list.reduce((s, it) => s + (H.props[it[0]]?.[l].nt || 0), 0));
      g.updateMatrixWorld(true); g.matrixAutoUpdate = false; this.ctx.scene.add(g); const e = { id: c.id, site: c.site, g, sh, list, lods: [null, null, null], cast: [null, null, null], castNear: null, tris, s: null, floorY: c.floorY, lod: 2, hidden: new Set(), used: 0 }; if (c.floorY != null) { /* furniture: made when somebody comes near (room) */ const b = (e.box = new THREE.Box3()), v = new THREE.Vector3(); for (const p of c.props) b.expandByPoint(v.set(c.wx(p.x, p.z), c.floorY, c.wz(p.x, p.z))); b.min.y -= .4; b.max.y += c.tall || 2.9; e.room = true; e.coarse = !!c.coarse; if (!c.props.length) e.gone = true; else e.s = b.getBoundingSphere(new THREE.Sphere()); this.chunks.push(e); continue; } this.build(e, 2); e.s = e.lods[2].geometry.boundingSphere.clone().applyMatrix4(g.matrixWorld); if (c.house?.parts && c.interiors.length) { /* the open house of a row, for its own level of detail */ const b = (e.open = new THREE.Box3()), v = new THREE.Vector3(); for (const q of c.interiors) for (const x of [q[0], q[3]]) for (const z of [q[2], q[5]]) for (const y of [q[1], q[4]]) b.expandByPoint(v.set(c.wx(x, z), c.y + y, c.wz(x, z))); } if (!DESERT && !(JUNGLE && mode.sites?.roundJungle) && (!c.house || c.inner || c.hall)) e.box = e.lods[2].geometry.boundingBox.clone().applyMatrix4(g.matrixWorld); this.chunks.push(e); }
    if (!DESERT) this.block();
    this.byId = new Map(this.chunks.map((e) => [e.id, e])); this.todo = []; this.lazy = CITY; /* a city has too many houses to keep the middle mesh of all of them */ for (const l of [1]) for (const e of [...this.chunks].sort((p, q) => p.s?.center.z < q.s?.center.z ? 1 : -1)) if (!e.room && !e.gone) if (!this.lazy || Math.hypot(e.s.center.x, e.s.center.z - 16) < 190) this.todo.push([e, l]);
    this.stats = { chunks: this.chunks.length, tris: this.chunks.map((c) => [c.id, ...c.tris]) };
  }
  /** City: the far meshes of all houses in a square of 110 m as one, drawn while none of them is near. */
  block() {
    const cells = new Map(); this.blocks = []; for (const e of this.chunks) { if (e.room) continue; const p = e.g.position, k = Math.floor(p.x / 110) + ',' + Math.floor(p.z / 110); (cells.get(k) || cells.set(k, []).get(k)).push(e); }
    for (const list of cells.values()) { if (list.length < 2) continue; const parts = list.map((e) => [cityMesh(e.sh[2].city, 2).arrays(), e.g.matrixWorld.elements]); let nv = 0, ni = 0; for (const [M] of parts) { nv += M.P.length / 3; ni += M.I.length; }
      const o = { P: new Float32Array(nv * 3), N: new Int8Array(nv * 4), U: new Float32Array(nv * 2), A: new Uint8Array(nv * 4), C: new Uint8Array(nv * 4), I: nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni) }; let v = 0, q = 0;
      for (const [M, w] of parts) { const n = M.P.length / 3; o.U.set(M.U, v * 2); o.A.set(M.A, v * 4); o.C.set(M.C, v * 4); for (let i = 0; i < n; i++) { const x = M.P[i * 3], z = M.P[i * 3 + 2], a = M.N[i * 3], c = M.N[i * 3 + 2], j = v + i; o.P[j * 3] = w[0] * x + w[8] * z + w[12]; o.P[j * 3 + 1] = M.P[i * 3 + 1] + w[13]; o.P[j * 3 + 2] = w[2] * x + w[10] * z + w[14]; o.N[j * 4] = w[0] * a + w[8] * c; o.N[j * 4 + 1] = M.N[i * 3 + 1]; o.N[j * 4 + 2] = w[2] * a + w[10] * c; } for (let i = 0; i < M.I.length; i++) o.I[q + i] = M.I[i] + v; v += n; q += M.I.length; }
      const m = new THREE.Mesh(finish({ o, ranges: {}, ni }), this.material); m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = 'block:2'; m.visible = false; this.ctx.scene.add(m); m.updateMatrixWorld(true); this.blocks.push({ m, list }); }
  }
  /** Full detail for a house nearby, a few milliseconds per frame; until it is there the coarser mesh stays up. */
  slice(e) { const J = this.job; if (J && (J.e !== e || J.e.lods[0])) { if (!J.e.lods[0] && this.ctx.time - J.t < 1) return; this.job = null; } if (!this.job) this.job = { e, t: 0, j: begin(this.head, e.sh[0], e.list, 0, e.hidden) }; this.job.t = this.ctx.time; if (!step(this.job.j, 2.5)) return; const g = finish(this.job.j, e.hidden); this.job = null; this.build(e, 0, g); }
  build(e, l, geo) {
    if (e.lods[l]) return e.lods[l]; const m = new THREE.Mesh(geo || merge(this.head, e.sh[l], e.list, l, e.hidden), e.mat || this.material); m.castShadow = false; m.receiveShadow = true; m.visible = l === e.lod; m.name = e.id + ':' + l; m.matrixAutoUpdate = false; e.g.add(m); m.updateMatrixWorld(true); e.lods[l] = m; if (l && !e.room && e.floorY == null) this.caster(e, l); return m;
  }
  /** Shadows come from the coarser meshes (same geometry objects, so a hidden crate leaves its shadow too): cast[1] = LOD 1 for the sharp cascade and, near by, the middle one; cast[2] = LOD 2 for the rest. */
  caster(e, l) { const c = new THREE.Mesh(e.lods[l].geometry, e.mat || this.material); c.customDepthMaterial = e.depth || this.depthMaterial; c.castShadow = true; c.receiveShadow = false; c.matrixAutoUpdate = false; c.name = e.id + ':shadow' + l; e.g.add(c); c.updateMatrixWorld(true); e.cast[l] = c; e.castNear = null; this.layers(e, false); }
  layers(e, near) { if (e.castNear === near) return; e.castNear = near; const [, a, b] = e.cast, last = this.ctx.settings.shadowCascades - 1, on = (m, f) => { if (!m) return; m.layers.disableAll(); for (let i = 0; i <= last; i++) if (f(i)) m.layers.enable(SHADOW_LAYER0 + i); }; on(a, (i) => i === 0 || (near && i === 1)); on(b, (i) => (i > 0 || !a) && !(near && a && i === 1)); }
  drop(e, l) { const m = e.lods[l]; if (!m) return; if (e.cast[l]) { e.cast[l].removeFromParent(); e.cast[l] = null; } m.removeFromParent(); m.geometry.dispose(); e.lods[l] = null; }
  /** Take one loose object (index in the plan's props) out of a building's meshes: its triangles collapse, nothing is rebuilt. */
  hide(id, i) {
    const e = this.byId?.get(id); if (!e || e.hidden.has(i)) return; e.hidden.add(i); for (const m of e.lods) { if (!m) continue; const r = m.geometry.userData.ranges[i]; if (!r) continue; const x = m.geometry.index, n = m.geometry.userData.n; if (x.array.length !== n) x.array = new m.geometry.userData.T(n); else x.array.fill(0, r[0], r[0] + r[1]); x.addUpdateRange(r[0], r[1]); x.needsUpdate = true; this.dirty.add(x); }
  }
  /** Everything back in place. */
  /** Its own material for a building with holes in it; null = the common one again. */
  dress(e, mat, depth) { e.mat = mat; e.depth = depth; for (const m of e.lods) if (m) m.material = mat || this.material; for (const c of e.cast) if (c) { c.material = mat || this.material; c.customDepthMaterial = depth || this.depthMaterial; } }
  restore() { this.job = null; for (const e of this.chunks) if (e.hidden.size) { e.hidden.clear(); for (let l = 0; l < 3; l++) this.drop(e, l); if (e.room) { e.shown = false; continue; } this.build(e, e.lod); if (e.lod !== 1) this.todo.push([e, 1]); } }
  /** Furniture of a house: full detail in the room itself, less from outside, nothing beyond the distance at which one could make it out through a window. Returns what is left of the frame's budget. */
  room(e, d, pocket, sync, budget, now) {
    if (d > (pocket ? 26 : 42) && this.force == null) { if (e.shown) { for (const m of e.lods) if (m) m.visible = false; e.shown = false; e.used = now; } else if (e.made && now - e.used > 12) { for (let l = 0; l < 3; l++) this.drop(e, l); e.made = false; } return budget; }
    let l = this.force ?? (d < .6 && !e.coarse ? 0 : d < (pocket ? 9 : 22) ? 1 : 2); if (!e.lods[l]) { if (sync) this.build(e, l); else if (budget > 0) { budget--; if (l) this.build(e, l); else this.slice(e); } e.made = true; if (!e.lods[l]) { l = [1, 2, 0].find((k) => e.lods[k]) ?? -1; if (l < 0) return budget; } } if (l !== e.lod || !e.shown) { e.lod = l; e.shown = true; for (let i = 0; i < 3; i++) if (e.lods[i]) e.lods[i].visible = i === l; } if (l === 0) e.used = now; return budget;
  }
  memory() { let g = 0; for (const e of this.chunks) for (const m of e.lods) if (m) { const q = m.geometry; g += q.attributes.position.count * 32 + q.index.count * q.userData.T.BYTES_PER_ELEMENT; } return { textures: this.texBytes || 0, geometry: g, file: this.head?.bin.byteLength || 0 }; }
  update() {
    for (const x of this.dirty) if (!x.updateRanges.length) { drop.call(x); this.dirty.delete(x); } // the blanked ranges are on the GPU
    if (this.todo?.length) { const t0 = performance.now(); do { const [e, l] = this.todo.shift(); this.build(e, l); } while (this.todo.length && performance.now() - t0 < 2.5); }
    const w = this.ctx.camera.matrixWorld.elements, x = w[12], y = w[13], z = w[14], pocket = this.ctx.settings.phone, near = LOD_DIST[0] * (pocket ? .65 : 1), k = Math.max(.25, Math.min(this.ctx.lodScale, pocket ? 6 : 14)) * (this.ctx.settings.lodBias || 1), now = this.ctx.time, sync = this.ctx.freeCam || this.force != null; let budget = 1;
    for (const c of this.chunks) { if (c.gone) continue; const s = c.s; let d = Math.max(0, Math.hypot(s.center.x - x, s.center.y - y, s.center.z - z) - Math.min(s.radius * .8, 9)) / k; if (c.box) { const b = c.box; d = Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.y - y, 0, y - b.max.y), Math.max(b.min.z - z, 0, z - b.max.z)) / k; } if (c.room) { budget = this.room(c, d, pocket, sync, budget, now); continue; } if (c.open) { const b = c.open; d = Math.min(d, Math.hypot(Math.max(b.min.x - x, 0, x - b.max.x), Math.max(b.min.y - y, 0, y - b.max.y), Math.max(b.min.z - z, 0, z - b.max.z)) / k); } let l = c.lod; if (d < near * (l === 0 ? 1.12 : 1)) l = 0; else if (d < LOD_DIST[1] * (l <= 1 ? 1.12 : 1)) l = 1; else l = 2; if (this.force != null) l = this.force;
      if (l === 0) c.used = now; else if (c.lods[0] && now - c.used > 8 && d > near * 2) this.drop(c, 0);                                     // full detail only stays near the player
      if (this.lazy) { if (l < 2) c.used1 = now; else if (!c.lods[1]) { if (budget > 0 && d < LOD_DIST[1] * 1.5 && k <= 1.5) { budget--; this.build(c, 1); c.used1 = now; } } else if (budget > 0 && d > LOD_DIST[1] * 2 && now - (c.used1 ?? 0) > 15 && !this.job) { budget--; this.drop(c, 1); c.castNear = null; this.layers(c, false); } }
      if (!c.lods[l]) { if (sync || (l && budget-- > 0)) this.build(c, l); else { if (!l && budget-- > 0) this.slice(c); if (!c.lods[l]) l = c.lods[1] ? 1 : c.lod; } } else if (l === 1 && d < near * 1.5 && !c.lods[0] && budget > 0 && k <= 1.5) { budget--; c.used = now; this.slice(c); }
      this.layers(c, !pocket && d < 40 && l < 2);   // on a phone the wider shadows come from the coarse meshes
      if (l !== c.lod || (!c.lods[l].visible && !(this.blocks && l === 2))) { c.lod = l; for (let i = 0; i < 3; i++) if (c.lods[i]) c.lods[i].visible = i === l; } }
    if (this.blocks) for (const b of this.blocks) { const far = b.list.every((e) => e.lod === 2 && !e.gone && !e.mat && !e.hidden.size); b.m.visible = far; for (const e of b.list) if (e.lod === 2 && !e.gone) e.lods[2].visible = !far; }
  }
  pouch(k = 1) { const H = this.head; if (H?.props?.pouch) { const m = new THREE.Mesh(merge(H, { nt: 0 }, [['pouch', 0, 0, 0, 0, 1.15, k, k, 1, 1, 1]], 0), this.material); m.castShadow = m.receiveShadow = true; m.name = 'fieldDressing'; return m; }
    this._pg ??= new THREE.BoxGeometry(.2, .07, .14).translate(0, .035, 0); this._pm ??= new THREE.MeshStandardMaterial({ color: 0xa09a80, roughness: .95 }); const m = new THREE.Mesh(this._pg, this._pm); m.castShadow = m.receiveShadow = true; m.name = 'fieldDressing'; return m; }
  fallback(list = this.sites.plan) { const m = (this._fm ??= new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 })); const M = new THREE.Matrix4(), c = new THREE.Color();
    for (const ch of list) { const L = []; for (const s of ch.solids) { let g; if (s.kind === 'ramp') continue; if (s.kind === 'box') { g = new THREE.BoxGeometry(2 * s.hx, 2 * s.hy, 2 * s.hz); g.applyMatrix4(M.makeRotationY(s.yaw || 0).setPosition(s.x, s.y, s.z)); } else { g = new THREE.CylinderGeometry(s.r, s.r, s.h, 14); g.applyMatrix4(M.makeTranslation(s.x, s.y + s.h / 2, s.z)); } c.setHex(COL[s.surface] || COL.rock); const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); L.push(g); }
      if (!L.length) continue; const mesh = new THREE.Mesh(mergeGeometries(L), m); mesh.castShadow = mesh.receiveShadow = true; mesh.name = 'site:' + ch.id; this.ctx.scene.add(mesh); } }
}

async function inflate(buf) { const u = new Uint8Array(buf); if (u[0] !== 0x1f || u[1] !== 0x8b) return buf; return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(); }
function parse(buf) { const n = new DataView(buf).getUint32(0, true), H = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, n))); H.bin = new Uint8Array(buf, 4 + n); return H; }
/** Decode one packed mesh and append it, moved by (x,y,z,yaw,scale) with its ambient level, to the output arrays. */
function put(H, h, out, inst) {
  const B = H.bin, n = h.nv, b0 = out.v; let p = h.at; const P = out.P, N = out.N, U = out.U, A = out.A, C = out.C; const x = inst ? inst[1] : 0, y = inst ? inst[2] : 0, z = inst ? inst[3] : 0, c = inst ? Math.cos(inst[4]) : 1, s = inst ? Math.sin(inst[4]) : 0, sc = inst ? inst[5] : 1, e0 = inst ? inst[6] : 1, e1 = inst ? inst[7] : 1, tr = inst ? inst[8] : 1, tg = inst ? inst[9] : 1, tb = inst ? inst[10] : 1;
  const q = (k) => { let a = 0; const lo = p, hi = p + n; for (let i = 0; i < n; i++) { a = (a + (B[lo + i] | (B[hi + i] << 8))) & 65535; tmp[k][i] = a; } p += 2 * n; }, r = (k) => { let a = 0; for (let i = 0; i < n; i++) { a = (a + B[p + i]) & 255; tm8[k][i] = a; } p += n; };
  if (tmp[0].length < n) for (let k = 0; k < 5; k++) tmp[k] = new Uint16Array(n + 4096); if (tm8[0].length < n) for (let k = 0; k < 11; k++) tm8[k] = new Uint8Array(n + 4096);
  q(0); q(1); q(2); r(0); r(1); r(2); q(3); q(4); for (let k = 3; k < 11; k++) r(k); let top = 0; for (let i = 0; i < n; i++) if (tmp[1][i] > top) top = tmp[1][i]; const yt = Math.max(.05, h.o[1] + top * h.s);
  for (let i = 0; i < n; i++) { const j = b0 + i, a = (h.o[0] + tmp[0][i] * h.s) * sc, b = (h.o[1] + tmp[1][i] * h.s), d = (h.o[2] + tmp[2][i] * h.s) * sc, nx = tm8[0][i] << 24 >> 24, ny = tm8[1][i] << 24 >> 24, nz = tm8[2][i] << 24 >> 24;
    P[j * 3] = x + a * c + d * s; P[j * 3 + 1] = y + b * sc; P[j * 3 + 2] = z - a * s + d * c; N[j * 4] = Math.round(nx * c + nz * s); N[j * 4 + 1] = ny; N[j * 4 + 2] = Math.round(-nx * s + nz * c); U[j * 2] = tmp[3][i] / 2048; U[j * 2 + 1] = tmp[4][i] / 2048;
    const t = Math.min(1, Math.max(0, b / yt)); A[j * 4] = tm8[3][i]; const G = tm8[4][i], R = (G + tm8[5][i]) & 255, Bl = (G + tm8[6][i]) & 255; A[j * 4 + 1] = tm8[7][i]; A[j * 4 + 2] = tm8[8][i]; A[j * 4 + 3] = tm8[9][i] * (e0 + (e1 - e0) * t); C[j * 4] = Math.min(255, R * tr); C[j * 4 + 1] = Math.min(255, G * tg); C[j * 4 + 2] = Math.min(255, Bl * tb); C[j * 4 + 3] = tm8[10][i]; }
  const m = h.nt * 3, I = out.I, i0 = out.i; let hi = -1; for (let i = 0; i < m; i++) { const k = B[p + i] | (B[p + m + i] << 8) | (B[p + 2 * m + i] << 16), v = hi + 1 - k; if (v > hi) hi = v; I[i0 + i] = b0 + v; } out.v += n; out.i += m;
}
function drop() { this.array = new this.array.constructor(0); }
const tmp = Array.from({ length: 5 }, () => new Uint16Array(0)), tm8 = Array.from({ length: 11 }, () => new Uint8Array(0));
/** Merging one house at full detail takes tens of milliseconds, so it can be done in slices: begin, step until true, finish. */
function begin(H, shell, list, l, hidden) {
  const parts = shell.nt ? [[shell, null]] : []; if (shell.city && l === 2) list = []; for (let i = 0; i < list.length; i++) { const it = list[i], p = H.props[it[0]]; if (p && p[l].nt && !hidden?.has(i)) parts.push([p[l], it, i]); } let nv = 0, ni = 0; for (const [h] of parts) { nv += h.nv; ni += h.nt * 3; }
  if (shell.city) { const M = cityMesh(shell.city, l), a = M.arrays(), n0 = M.n, i0 = a.I.length, V = nv + n0, o = { P: new Float32Array(V * 3), N: new Int8Array(V * 4), U: new Float32Array(V * 2), A: new Uint8Array(V * 4), C: new Uint8Array(V * 4), I: V > 65535 ? new Uint32Array(ni + i0) : new Uint16Array(ni + i0), v: n0, i: i0 }; o.P.set(a.P); o.U.set(a.U); o.A.set(a.A); o.C.set(a.C); o.I.set(a.I); for (let i = 0; i < n0; i++) for (let k = 0; k < 3; k++) o.N[i * 4 + k] = a.N[i * 3 + k]; return { H, parts, k: 0, ni: ni + i0, ranges: M.ranges || {}, o }; }   // houses of the city are made here, not loaded
  return { H, parts, k: 0, ni, skin: shell.skin || 0, ranges: {}, o: { P: new Float32Array(nv * 3), N: new Int8Array(nv * 4), U: new Float32Array(nv * 2), A: new Uint8Array(nv * 4), C: new Uint8Array(nv * 4), I: nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni), v: 0, i: 0 } };
}
function step(j, ms = 1e9) { const t = performance.now(); while (j.k < j.parts.length) { const [h, it, i] = j.parts[j.k++]; if (it) j.ranges[i] = [j.o.i, h.nt * 3]; const v0 = j.o.v; put(j.H, h, j.o, it); if (!it && j.skin) for (let q = v0; q < j.o.v; q++) { const m = j.o.A[q * 4]; if ((m & 15) === 0 && (m & 32)) j.o.A[q * 4] = (m & 48) | j.skin; } if (performance.now() - t > ms) return j.k >= j.parts.length; } return true; }
function finish(j, hidden) {
  const { o, ranges, ni } = j; if (hidden) for (const i of hidden) if (ranges[i]) o.I.fill(0, ranges[i][0], ranges[i][0] + ranges[i][1]); // broken while the merge was running
  const g = new THREE.BufferGeometry(); g.userData = { ranges, n: ni, T: o.I.constructor }; g.setAttribute('position', new THREE.BufferAttribute(o.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(o.N, 4, true)); g.setAttribute('uv', new THREE.BufferAttribute(o.U, 2)); g.setAttribute('aMat', new THREE.BufferAttribute(o.A, 4, false)); g.setAttribute('aTint', new THREE.BufferAttribute(o.C, 4, true)); g.setIndex(new THREE.BufferAttribute(o.I, 1)); g.computeBoundingSphere(); g.computeBoundingBox(); for (const k in g.attributes) g.attributes[k].onUpload(drop); g.index.onUpload(drop); return g;
}
function merge(H, shell, list, l, hidden) { const j = begin(H, shell, list, l, hidden); step(j); return finish(j, hidden); }
