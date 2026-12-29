import * as THREE from 'three';
/*
 Compresses decoded images to BC1 / BC3 / BC5 on the GPU at load time (all mips, one at a time), so a 2048 colour atlas costs 2.8 MB
 instead of 22. Nothing is kept on the CPU afterwards. Falls back to plain RGBA8 when the device has no S3TC/RGTC.
   packTexture(renderer, url, {mode:'bc1'|'bc3'|'bc5', srgb, max, fallbackMax, aniso, wrap}) -> Promise<Texture>
*/
// Phones and tablets have ETC2 instead of S3TC. Same idea, same sizes: bc1 -> RGB8 ETC2, bc3 -> RGBA8 ETC2 EAC, bc5 -> RG11 EAC.
const FRAG_ETC = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; uniform sampler2D src; uniform int lod, mode, sr; uniform ivec2 size; layout(location = 0) out uvec4 o;
const vec2 T[8] = vec2[8](vec2(2., 8.), vec2(5., 17.), vec2(9., 29.), vec2(13., 42.), vec2(18., 60.), vec2(24., 80.), vec2(33., 106.), vec2(47., 183.));
const ivec4 EN[16] = ivec4[16](ivec4(3,6,9,15), ivec4(3,7,10,13), ivec4(2,5,8,13), ivec4(2,4,6,13), ivec4(3,6,8,12), ivec4(3,7,9,11), ivec4(4,7,8,11), ivec4(3,5,8,11), ivec4(2,6,8,10), ivec4(2,5,8,10), ivec4(2,4,8,10), ivec4(2,5,7,10), ivec4(3,4,7,10), ivec4(1,2,3,10), ivec4(4,6,8,9), ivec4(3,5,7,9));
vec4 px(ivec2 p) { vec4 c = texelFetch(src, min(p, size - 1), lod); if (sr == 1) c.rgb = mix(12.92 * c.rgb, 1.055 * pow(max(c.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - .055, step(vec3(.0031308), c.rgb)); return c; }
uint sw(uint v) { return v >> 24 | (v >> 8 & 0xff00u) | (v << 8 & 0xff0000u) | v << 24; }
vec4 P[16]; // P[x * 4 + y]: ETC counts down the columns
float half_(int flip, int side, vec3 b, out uint tab, out uint msb, out uint lsb) { // best intensity table for one half
  float best = 1e20; for (int t = 0; t < 8; t++) { float e = 0.0; uint m = 0u, l = 0u; for (int i = 0; i < 16; i++) { int x = i >> 2, y = i & 3; if ((flip == 0 ? x >> 1 : y >> 1) != side) continue; vec3 c = P[i].rgb; float d = dot(c - b, vec3(.3, .59, .11)), a = abs(d) > (T[t].x + T[t].y) * .5 ? 1.0 : 0.0; vec3 q = clamp(b + (d < 0.0 ? -1.0 : 1.0) * (a > .5 ? T[t].y : T[t].x), 0.0, 255.0) - c; e += dot(q * q, vec3(.3, .59, .11)); if (d < 0.0) m |= 1u << uint(i); if (a > .5) l |= 1u << uint(i); } if (e < best) { best = e; tab = uint(t); msb = m; lsb = l; } } return best; }
uvec2 etc(ivec2 bl) {
  float best = 1e20; uvec2 r = uvec2(0u);
  for (int f = 0; f < 2; f++) { vec3 a = vec3(0.0), b = vec3(0.0); for (int i = 0; i < 16; i++) { int x = i >> 2, y = i & 3; if ((f == 0 ? x >> 1 : y >> 1) == 0) a += P[i].rgb; else b += P[i].rgb; } a /= 8.0; b /= 8.0;
    ivec3 p = ivec3(a * 31.0 / 255.0 + .5), q = ivec3(b * 31.0 / 255.0 + .5), d = q - p; uint w; vec3 A, B; bool df = all(greaterThanEqual(d, ivec3(-4))) && all(lessThanEqual(d, ivec3(3)));
    if (df) { uvec3 u = uvec3(p), v = uvec3(d + 8) & 7u; w = u.r << 27 | v.r << 24 | u.g << 19 | v.g << 16 | u.b << 11 | v.b << 8 | 2u; A = vec3(p << 3 | p >> 2); B = vec3(q << 3 | q >> 2); }
    else { p = ivec3(a * 15.0 / 255.0 + .5); q = ivec3(b * 15.0 / 255.0 + .5); uvec3 u = uvec3(p), v = uvec3(q); w = u.r << 28 | v.r << 24 | u.g << 20 | v.g << 16 | u.b << 12 | v.b << 8; A = vec3(p * 17); B = vec3(q * 17); }
    uint t0, m0, l0, t1, m1, l1; float e = half_(f, 0, A, t0, m0, l0) + half_(f, 1, B, t1, m1, l1); if (e < best) { best = e; r = uvec2(w | t0 << 5 | t1 << 2 | uint(f), (m0 | m1) << 16 | l0 | l1); } }
  return uvec2(sw(r.x), sw(r.y)); }
float ev(int t, int k) { return k < 4 ? -float(EN[t][k]) : float(EN[t][k == 7 ? 3 : k - 4]) - 1.0; }
uvec2 eac(int ch) { // eight steps around a middle value
  float lo = 255.0, hi = 0.0; for (int i = 0; i < 16; i++) { lo = min(lo, P[i][ch]); hi = max(hi, P[i][ch]); } float best = 1e20; uint bb = 0u, bm = 1u, bt = 13u;
  for (int t = 0; t < 16; t++) { float s = float(EN[t].w), m = clamp(ceil((hi - lo) / (2.0 * s - 1.0) - .25), 1.0, 15.0), b = clamp(floor((lo + hi) * .5 + m * .5 + .5), 0.0, 255.0), e = 0.0; for (int i = 0; i < 16; i++) { float v = 1e9; for (int k = 0; k < 8; k++) v = min(v, abs(clamp(b + ev(t, k) * m, 0.0, 255.0) - P[i][ch])); e += v * v; } if (e < best) { best = e; bb = uint(b); bm = uint(m); bt = uint(t); } }
  uint hiw = bb << 24 | bm << 20 | bt << 16, low = 0u; for (int i = 0; i < 16; i++) { float v = 1e9; uint z = 0u; for (int k = 0; k < 8; k++) { float d = abs(clamp(float(bb) + ev(int(bt), k) * float(bm), 0.0, 255.0) - P[i][ch]); if (d < v) { v = d; z = uint(k); } } int s = 45 - 3 * i; if (s >= 32) hiw |= z << uint(s - 32); else if (s <= 29) low |= z << uint(s); else { low |= z << uint(s); hiw |= z >> uint(32 - s); } }
  return uvec2(sw(hiw), sw(low)); }
void load(ivec2 b) { for (int i = 0; i < 16; i++) P[i] = px(b * 4 + ivec2(i >> 2, i & 3)) * 255.0; }
void main() { ivec2 b = ivec2(gl_FragCoord.xy); if (mode == 0) { load(ivec2(b.x * 2, b.y)); uvec2 u = etc(b); load(ivec2(b.x * 2 + 1, b.y)); o = uvec4(u, etc(b)); } else { load(b); if (mode == 1) o = uvec4(eac(3), etc(b)); else o = uvec4(eac(0), eac(1)); } }`;
const FRAG = /* glsl */`precision highp float; precision highp int; precision highp sampler2D; uniform sampler2D src; uniform int lod, mode, sr; uniform ivec2 size; layout(location = 0) out uvec4 o;
vec4 px(ivec2 p) { vec4 c = texelFetch(src, min(p, size - 1), lod); if (sr == 1) c.rgb = mix(12.92 * c.rgb, 1.055 * pow(max(c.rgb, vec3(1e-6)), vec3(1.0 / 2.4)) - .055, step(vec3(.0031308), c.rgb)); return c; }
uint q565(vec3 c) { uvec3 q = uvec3(clamp(c, 0.0, 1.0) * vec3(31., 63., 31.) + .5); return q.r << 11 | q.g << 5 | q.b; }
vec3 x565(uint v) { return vec3(float(v >> 11 & 31u) / 31., float(v >> 5 & 63u) / 63., float(v & 31u) / 31.); }
uvec2 bc1(ivec2 b) {
  vec3 c[16], m = vec3(0.0); for (int i = 0; i < 16; i++) { c[i] = px(b * 4 + ivec2(i & 3, i >> 2)).rgb; m += c[i]; } m /= 16.0;
  vec3 d = vec3(0.0), e = vec3(0.0); for (int i = 0; i < 16; i++) { vec3 v = c[i] - m; d += v * v; e += v * v.yzx; } // xx yy zz | xy yz zx
  vec3 a = d.x > d.y ? (d.x > d.z ? vec3(d.x, e.x, e.z) : vec3(e.z, e.y, d.z)) : (d.y > d.z ? vec3(e.x, d.y, e.y) : vec3(e.z, e.y, d.z)); a += vec3(1e-7);
  for (int k = 0; k < 4; k++) { a = vec3(d.x * a.x + e.x * a.y + e.z * a.z, e.x * a.x + d.y * a.y + e.y * a.z, e.z * a.x + e.y * a.y + d.z * a.z); a /= max(max(abs(a.x), max(abs(a.y), abs(a.z))), 1e-9); }
  a = dot(a, a) > 1e-9 ? normalize(a) : vec3(.577); float lo = 1e9, hi = -1e9; for (int i = 0; i < 16; i++) { float t = dot(c[i] - m, a); lo = min(lo, t); hi = max(hi, t); } float s = (hi - lo) / 24.0;
  uint p = q565(m + a * (hi - s)), q = q565(m + a * (lo + s)); if (p < q) { uint t = p; p = q; q = t; } if (p == q) return uvec2(p | q << 16, 0u);
  vec3 u = x565(p), v = x565(q), w = (2.0 * u + v) / 3.0, z = (u + 2.0 * v) / 3.0; uint ix = 0u;
  for (int i = 0; i < 16; i++) { vec4 r = vec4(dot(c[i] - u, c[i] - u), dot(c[i] - v, c[i] - v), dot(c[i] - w, c[i] - w), dot(c[i] - z, c[i] - z)); float n = min(min(r.x, r.y), min(r.z, r.w)); uint k = r.x == n ? 0u : r.y == n ? 1u : r.z == n ? 2u : 3u; ix |= k << uint(2 * i); } return uvec2(p | q << 16, ix);
}
uvec2 bc4(ivec2 b, int ch) {
  float c[16], lo = 1.0, hi = 0.0; for (int i = 0; i < 16; i++) { c[i] = px(b * 4 + ivec2(i & 3, i >> 2))[ch]; lo = min(lo, c[i]); hi = max(hi, c[i]); } uint p = uint(hi * 255.0 + .5), q = uint(lo * 255.0 + .5); if (p == q) return uvec2(p | q << 8, 0u); float u = float(p) / 255.0, v = float(q) / 255.0; uint A = 0u, B = 0u;
  for (int i = 0; i < 16; i++) { int t = int(clamp((u - c[i]) / (u - v), 0.0, 1.0) * 7.0 + .5); uint k = t == 0 ? 0u : t == 7 ? 1u : uint(t + 1); int s = 3 * i; if (s < 16) A |= (k << uint(s)) & 65535u; if (s < 16 && s + 3 > 16) B |= k >> uint(16 - s); if (s >= 16) B |= k << uint(s - 16); } return uvec2(p | q << 8 | A << 16, B);
}
void main() { ivec2 b = ivec2(gl_FragCoord.xy); if (mode == 0) o = uvec4(bc1(ivec2(b.x * 2, b.y)), bc1(ivec2(b.x * 2 + 1, b.y))); else if (mode == 1) o = uvec4(bc4(b, 3), bc1(b)); else o = uvec4(bc4(b, 0), bc4(b, 1)); }`;
let K = null; const MODE = { bc1: 0, bc3: 1, bc5: 2 };
function kit(renderer) {
  if (K) return K; const gl = renderer.getContext(), ex = (n) => !!gl.getExtension(n); const force = /[?&]nobc/.test(globalThis.location?.search || ''); K = { bc: !force && ex('WEBGL_compressed_texture_s3tc') && ex('WEBGL_compressed_texture_s3tc_srgb') && ex('EXT_texture_compression_rgtc') }; K.etc = !K.bc && !/[?&]noetc/.test(globalThis.location?.search || '') && ex('WEBGL_compressed_texture_etc'); K.on = K.bc || K.etc;
  K.mat = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: 'in vec3 position; void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: K.etc ? FRAG_ETC : FRAG, uniforms: { src: { value: null }, lod: { value: 0 }, mode: { value: 0 }, sr: { value: 0 }, size: { value: new THREE.Vector2() } }, depthTest: false, depthWrite: false }); K.mat.uniforms.size.value = new Int32Array(2);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)); K.scene = new THREE.Scene(); const m = new THREE.Mesh(g, K.mat); m.frustumCulled = false; K.scene.add(m); K.cam = new THREE.Camera(); return K;
}
export const packSupported = (r) => kit(r).on;
/** drop the encoder's own GPU objects once loading is over */
export function packDone() { if (!K) return; K.rt?.dispose(); K.mat.dispose(); K = null; }
async function decode(url, max) { const r = await fetch(url); if (!r.ok) throw new Error(url + ' ' + r.status); const o = { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }; let b = await createImageBitmap(await r.blob(), o); if (max && b.width > max) { const s = await createImageBitmap(b, { ...o, resizeWidth: max, resizeHeight: Math.round(b.height * max / b.width), resizeQuality: 'high' }); b.close(); b = s; } return b; }
export async function packTexture(renderer, url, { mode = 'bc1', srgb = false, max = 0, fallbackMax = max, aniso = 8 } = {}) {
  const k = kit(renderer), bmp = await decode(url, k.on ? max : fallbackMax), w = bmp.width, h = bmp.height; const src = new THREE.Texture(bmp); src.flipY = false; src.generateMipmaps = true; src.minFilter = THREE.LinearMipmapLinearFilter; src.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; src.needsUpdate = true;
  if (!k.on) { src.anisotropy = aniso; src.userData.w = Math.sqrt(w * h); src.userData.bytes = w * h * 4 * 4 / 3; renderer.initTexture(src); bmp.close(); return src; }
  renderer.initTexture(src); bmp.close(); const gl = renderer.getContext(), U = k.mat.uniforms, one = mode === 'bc1', mips = []; let bytes = 0; const oldRT = renderer.getRenderTarget(), oldAuto = renderer.autoClear, sh = renderer.shadowMap.autoUpdate; renderer.autoClear = false; renderer.shadowMap.autoUpdate = false; U.src.value = src; U.mode.value = MODE[mode]; U.sr.value = srgb ? 1 : 0;
  const RW = Math.max(1, w >> (one ? 3 : 2)), RH = Math.max(1, h >> 2); if (!k.rt || k.rt.width < RW || k.rt.height < RH) { k.rt?.dispose(); k.rt = new THREE.WebGLRenderTarget(RW, RH, { format: THREE.RGBAIntegerFormat, type: THREE.UnsignedIntType, internalFormat: 'RGBA32UI', minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false, generateMipmaps: false }); }
  for (let l = 0, mw = w, mh = h; ; l++, mw = Math.max(1, mw >> 1), mh = Math.max(1, mh >> 1)) {
    const bw = Math.ceil(mw / 4), bh = Math.ceil(mh / 4), tw = one ? Math.ceil(bw / 2) : bw; U.lod.value = l; U.size.value[0] = mw; U.size.value[1] = mh; k.rt.viewport.set(0, 0, tw, bh); renderer.setRenderTarget(k.rt); renderer.render(k.scene, k.cam); const u = new Uint32Array(tw * bh * 4); gl.readPixels(0, 0, tw, bh, gl.RGBA_INTEGER, gl.UNSIGNED_INT, u);
    const n = bw * bh * (one ? 8 : 16); let d = new Uint8Array(u.buffer); if (one && bw & 1) { const c = new Uint8Array(n); for (let y = 0; y < bh; y++) c.set(d.subarray(y * tw * 16, y * tw * 16 + bw * 8), y * bw * 8); d = c; } mips.push({ data: d, width: mw, height: mh }); bytes += n; if (mw === 1 && mh === 1) break; }
  renderer.setRenderTarget(oldRT); renderer.autoClear = oldAuto; renderer.shadowMap.autoUpdate = sh; src.dispose(); U.src.value = null;
  const t = new THREE.CompressedTexture(mips, w, h, (k.bc ? { bc1: THREE.RGB_S3TC_DXT1_Format, bc3: THREE.RGBA_S3TC_DXT5_Format, bc5: THREE.RED_GREEN_RGTC2_Format } : { bc1: THREE.RGB_ETC2_Format, bc3: THREE.RGBA_ETC2_EAC_Format, bc5: THREE.RG11_EAC_Format })[mode], THREE.UnsignedByteType); t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.userData.w = Math.sqrt(w * h); t.userData.bytes = bytes; t.needsUpdate = true; renderer.initTexture(t); for (const m of mips) m.data = EMPTY; return t;
}
const EMPTY = new Uint8Array(0);
