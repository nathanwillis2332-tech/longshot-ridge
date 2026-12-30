// Thousands of modelled small things in one draw call. Every piece (a window surround, a brick, a tuft of grass) is cut into groups of 32 triangles that lie in one integer texture;
// what is drawn is one list of groups, each with a place, a size and a colour, written anew whenever the viewer has moved on. So the number of different pieces and of their levels of
// detail costs no draw calls, and there is no list per piece to keep. They wear the surface material of the buildings (sites/material.js) with its light, air and shadows, and cast no shadow themselves.
import * as THREE from 'three';
import { siteMaterial } from '../sites/material.js';
const TRIS = 32, V = TRIS * 3, W = 1024, SPAN = 16;          // a piece fits into -8..8 m around its foot, a quarter of a millimetre is the finest step
const DECL = /* glsl */`in highp vec4 aP; in highp vec4 aQ; in vec4 aR; uniform highp usampler2D tPc; vec4 pcMat, pcTint; highp vec3 pcPos, pcLoc; vec3 pcNor, pcLoN; mat3 pcRot; const vec2 pcUv = vec2(0.0);
void pcFetch() { highp int i = int(aP.w + 0.5) * ${V} + gl_VertexID; highp uvec4 d = texelFetch(tPc, ivec2(i & ${W - 1}, i >> 10), 0);
  highp vec3 p = vec3(float(d.x & 65535u), float(d.x >> 16), float(d.y & 65535u)) * ${(SPAN / 65535).toFixed(10)} - ${(SPAN / 2).toFixed(1)}; ivec3 k = ivec3(int(d.z << 24) >> 24, int(d.z << 16) >> 24, int(d.z << 8) >> 24); vec3 n = vec3(k) / 127.0;
  float c = cos(aQ.w), s = sin(aQ.w); vec3 sc = aQ.xyz; vec2 lean = vec2(0.0); if (aR.a > 0.998) { lean = sc.yz; sc = sc.xxx; }                    // on the ground: one size, and it lies as the ground does
  p *= sc; pcLoN = normalize(n / sc); pcRot = mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c); pcPos = pcRot * p; pcPos.y += dot(lean, pcPos.xz); pcPos += aP.xyz; pcNor = pcRot * pcLoN; pcLoc = p + vec3(aP.x * 1.7, aR.a * 12.75, aP.z * 1.3);
  pcMat = vec4(float((d.y >> 16) & 255u), float(d.z >> 24), 0.0, float(d.y >> 24)); pcTint = vec4(vec3(float(d.w & 255u), float((d.w >> 8) & 255u), float((d.w >> 16) & 255u)) / 127.5 * aR.rgb, float(d.w >> 24) / 255.0); }
#define position pcPos
#define normal pcNor
#define uv pcUv
#define aMat pcMat
#define aTint pcTint
`;
export function pieceMaterial(ctx, T, tex) {
  const m = siteMaterial(ctx, T), make = m.__obc, key = m.customProgramCacheKey; m.name = 'site'; m.defines = { ...m.defines, SITE_PIECE: 1 };
  m.onBeforeCompile = (s, r) => { make.call(m, s, r); s.uniforms.tPc = { value: tex }; const must = (t, a, b) => { if (!t.includes(a)) console.error('pieces: surface shader changed: ' + a.slice(0, 40)); return t.split(a).join(b); };
    let v = s.vertexShader; v = must(v, 'attribute vec4 aMat; attribute vec4 aTint;', ''); v = must(v, '#ifdef USE_INSTANCING\nflat varying mat3 vIm;\n#endif', 'flat varying mat3 vIm;'); v = must(v, 'vLp = position; vLn = normal;', 'vLp = pcLoc; vLn = pcLoN; vIm = pcRot;'); v = must(v, 'void main() {', 'void main() { pcFetch();'); s.vertexShader = v.replace(/^((?:#define LR_\w+\n)*)/, '$1' + DECL);
    let f = s.fragmentShader; f = must(f, '#ifdef USE_INSTANCING\n      flat varying mat3 vIm;\n      #endif', 'flat varying mat3 vIm;'); f = must(f, '#ifdef USE_INSTANCING\n      N = vIm * N;\n      #endif', 'N = vIm * N;'); s.fragmentShader = f; };
  m.customProgramCacheKey = () => key.call(m) + 'K'; return m;
}
export class Pieces {
  /** max: groups of triangles at once. */
  constructor(ctx, { max = 6000, name = 'pieces' } = {}) { this.ctx = ctx; this.max = max; this.name = name; this.src = []; this.at = []; this.n = 0; this.groups = 0; this.full = false; }
  /** levels: decoded meshes {P, N (4 per vertex), A, C, I}, near to far; null = the next coarser one. Returns the number of the piece. */
  add(levels) { const L = levels.map((m) => { if (!m || !m.I.length) return null; const g = Math.ceil(m.I.length / V), at = this.groups; this.src.push([m, at]); this.groups += g; return [at, g]; }); for (let i = L.length - 1; i >= 0; i--) L[i] ||= L[i + 1] || L.slice(0, i).reverse().find(Boolean) || [0, 0]; this.at.push(L); return this.at.length - 1; }
  build(T) {
    const n = this.groups * V, h = Math.max(1, Math.ceil(n / W)), D = new Uint32Array(W * h * 4), q = (v) => Math.max(0, Math.min(65535, Math.round((v + SPAN / 2) / SPAN * 65535))), b = (v) => v & 255;
    for (const [m, at] of this.src) for (let i = 0, j = at * V * 4; i < m.I.length; i++, j += 4) { const k = m.I[i]; D[j] = (q(m.P[k * 3]) | (q(m.P[k * 3 + 1]) << 16)) >>> 0; D[j + 1] = (q(m.P[k * 3 + 2]) | (b(m.A[k * 4]) << 16) | (b(m.A[k * 4 + 3]) << 24)) >>> 0; D[j + 2] = (b(m.N[k * 4]) | (b(m.N[k * 4 + 1]) << 8) | (b(m.N[k * 4 + 2]) << 16) | (b(m.A[k * 4 + 1]) << 24)) >>> 0; D[j + 3] = (b(m.C[k * 4]) | (b(m.C[k * 4 + 1]) << 8) | (b(m.C[k * 4 + 2]) << 16) | (b(m.C[k * 4 + 3]) << 24)) >>> 0; }
    const t = new THREE.DataTexture(D, W, h, THREE.RGBAIntegerFormat, THREE.UnsignedIntType); t.internalFormat = 'RGBA32UI'; t.minFilter = t.magFilter = THREE.NearestFilter; t.generateMipmaps = false; t.unpackAlignment = 4; t.needsUpdate = true; t.onUpdate = () => { t.image.data = null; t.onUpdate = null; }; this.bytes = D.byteLength; this.src = null;
    const g = new THREE.InstancedBufferGeometry(), at = (T_, k, nrm) => { const a = new THREE.InstancedBufferAttribute(new T_(this.max * 4), 4, nrm); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); return a; }; this.P = at(Float32Array, 'aP', false); this.Q = at(Float32Array, 'aQ', false); this.R = at(Uint8Array, 'aR', true);
    g.setDrawRange(0, V); g.instanceCount = 0; g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1e6, -1e6, -1e6), new THREE.Vector3(1e6, 1e6, 1e6));
    const m = (this.mesh = new THREE.Mesh(g, pieceMaterial(this.ctx, T, t))); m.name = this.name; m.frustumCulled = false; m.castShadow = false; m.receiveShadow = true; m.matrixAutoUpdate = false; this.geo = g; this.ctx.scene.add(m); return this;
  }
  begin() { this.n = 0; this.full = false; }
  /** One piece: place, size along its own axes, turn, colour 0..255, height over the foot of the house (weather). */
  put(id, level, x, y, z, sx, sy, sz, yaw, r, g, b, up) {
    const L = this.at[id][level], c = L[1]; let n = this.n; if (n + c > this.max) { this.full = true; return; } const P = this.P.array, Q = this.Q.array, R = this.R.array;
    for (let i = 0; i < c; i++, n++) { const j = n * 4; P[j] = x; P[j + 1] = y; P[j + 2] = z; P[j + 3] = L[0] + i; Q[j] = sx; Q[j + 1] = sy; Q[j + 2] = sz; Q[j + 3] = yaw; R[j] = r; R[j + 1] = g; R[j + 2] = b; R[j + 3] = up; } this.n = n;
  }
  end() { const n = (this.geo.instanceCount = this.n); this.mesh.visible = n > 0 || !this.ctx.warmed; if (n) for (const a of [this.P, this.Q, this.R]) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } }
  get tris() { return this.n * TRIS; }
}
/** What stands near the viewer: one list of pieces filled by several sources (the details of the houses, what lies about on the ground), anew when he has gone half a metre or turned. */
export class Near {
  constructor(ctx, o) { this.ctx = ctx; this.pieces = new Pieces(ctx, o); this.sources = []; this.dirty = true; this.view = { x: 1e9, y: 0, z: 0, dx: 0, dy: 0, dz: 0, k: 1, cone: 0, same: 2 }; }
  update() {
    const { ctx, view: q, pieces: P } = this, cam = ctx.camera, w = cam.matrixWorld.elements, x = w[12], y = w[13], z = w[14], dx = -w[8], dy = -w[9], dz = -w[10], k = Math.max(1, Math.min(ctx.lodScale || 1, ctx.settings.phone ? 6 : 14));
    if (!this.dirty && Math.abs(x - q.x) + Math.abs(y - q.y) + Math.abs(z - q.z) < .5 && dx * q.dx + dy * q.dy + dz * q.dz > q.same && Math.abs(k / q.k - 1) < .06) return; this.dirty = false; q.x = x; q.y = y; q.z = z; q.dx = dx; q.dy = dy; q.dz = dz; q.k = k;
    const half = Math.atan(Math.tan(cam.fov * Math.PI / 360) * Math.hypot(1, cam.aspect || 1.8)), more = Math.max(.04, Math.min(.2, half * .3)); q.same = Math.cos(more * .8); q.cone = Math.cos(Math.min(3, half + more)); P.begin(); for (const s of this.sources) s.fill(P, q); P.end();
  }
}
