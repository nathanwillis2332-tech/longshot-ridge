import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
import { makeRng } from '../core/noise.js';
import { packTexture, packDone } from './texpack.js';
import { SHADOW_LAYER0 } from '../world/shadows.js';
import { partTrees, freeScratch } from './bvh.js';
/*
 One skinned mesh per level of detail holds the whole truck (rigid bones: wheels, axles, doors, hood, tailgate, steering wheel,
 rack, panes ...), so a truck costs one draw for the body and one for the glass, and any part can swing, fall off or fly away
 by moving its bone. Leaf springs and prop shafts are blended between chassis and axle bones.
*/
export const POS_SCALE = 4; const X4 = new THREE.Matrix4().makeScale(POS_SCALE, POS_SCALE, POS_SCALE); const MAXB = 56;
function detailTexture() { // tileable close-up grain: R fine grit, G blotches, BA bump slope
  const n = 256, a = new Float32Array(n * n), g = new Float32Array(n * n), rng = makeRng(5); const lat = (S, seed) => (x, y) => { const X = (x / n) * S, Y = (y / n) * S, i = Math.floor(X), j = Math.floor(Y), u = X - i, v = Y - j, q = (p, r) => { const k = ((p % S) + S) % S, l = ((r % S) + S) % S; let h = Math.imul(k + 7 * seed, 374761393) ^ Math.imul(l + 13 * seed, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; }; const su = u * u * (3 - 2 * u), sv = v * v * (3 - 2 * v); return (q(i, j) * (1 - su) + q(i + 1, j) * su) * (1 - sv) + (q(i, j + 1) * (1 - su) + q(i + 1, j + 1) * su) * sv; };
  const L = [[lat(16, 1), .25], [lat(37, 2), .3], [lat(83, 3), .3], [lat(170, 4), .25]], B = [[lat(5, 5), .6], [lat(13, 6), .4]]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0; for (const [f, w] of L) s += f(x, y) * w; a[y * n + x] = s; s = 0; for (const [f, w] of B) s += f(x, y) * w; g[y * n + x] = s; }
  for (let k = 0; k < 90; k++) { let x = rng() * n, y = rng() * n; const th = rng() * 0.5 - 0.25, l = 8 + rng() * 60, d = (rng() < .5 ? -1 : 1) * (.12 + rng() * .22); for (let i = 0; i < l; i++) { const p = ((Math.floor(y + Math.sin(th) * i) % n + n) % n) * n + ((Math.floor(x + Math.cos(th) * i) % n + n) % n); a[p] += d * (1 - i / l); } }
  const o = new Uint8Array(n * n * 4), at = (x, y) => a[((y + n) % n) * n + ((x + n) % n)]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4; o[i] = Math.max(0, Math.min(255, a[y * n + x] * 255)); o[i + 1] = g[y * n + x] * 255; o[i + 2] = Math.max(0, Math.min(255, 128 + (at(x + 1, y) - at(x - 1, y)) * 260)); o[i + 3] = Math.max(0, Math.min(255, 128 + (at(x, y + 1) - at(x, y - 1)) * 260)); }
  const t = new THREE.DataTexture(o, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true; return t;
}
const TYRE_GLSL = /* glsl */`
uniform vec4 uTyre[4]; uniform float uBurn; uniform float uCrush;
float th3(vec3 p){ return sin(p.x*2.1+1.7*sin(p.z*1.3+p.y))*sin(p.y*2.9+p.x*.7)*sin(p.z*1.9-p.y*1.1); }
void lrTruck(inout vec3 p, inout vec3 n, float tag){
  if (tag > 4.5 && tag < 8.5) { // tyre: flatten on the ground plane, bulge, sag when the air is out
    int i = int(tag - 4.5); vec4 t = uTyre[i]; float s = p.x > 0.0 ? 1.0 : -1.0, d = t.x - p.y; float side = (p.x - t.z) * s;
    float near = exp(-max(p.y - t.x, 0.0) * 14.0); p.x += s * sign(side) * near * smoothstep(0.02, 0.09, abs(side)) * t.y; if (d > -0.012) { p.y = t.x - 0.012 + 0.012 * exp(-(d + 0.012) * 60.0) * step(0.0, d + 0.012); if (d > 0.0) p.y = t.x + 0.002 - 0.001 * d; }
  } else if (uCrush > 0.0) { // after the blast: roof and sheet metal buckled
    float up = smoothstep(0.75, 1.9, p.y); vec3 q = p * 1.7; vec3 w = vec3(th3(q + 1.0), th3(q * 1.3 + 4.0), th3(q * 1.1 + 9.0)); vec3 f = vec3(th3(p * 5.0), th3(p * 5.7 + 2.0), th3(p * 4.6 + 7.0));
    p += uCrush * (w * vec3(.09, .07, .09) * (0.35 + up) + f * .018); p.y -= uCrush * up * (0.13 + 0.05 * sin(p.z * 3.0 + p.x * 2.0)); p.x += uCrush * up * 0.06 * sin(p.z * 2.3); n = normalize(n + uCrush * 0.35 * f);
  }
}`;
export function truckMaterial(T, shared) {
  const m = new THREE.MeshStandardMaterial({ map: T.a, aoMap: T.o, roughnessMap: T.o, metalnessMap: T.o, normalMap: T.n, roughness: 1, metalness: 1, side: THREE.DoubleSide, envMapIntensity: 1 }); m.aoMapIntensity = 1; m.normalScale.set(1, 1); m.shadowSide = THREE.DoubleSide;
  const u = { uTyre: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, uBurn: { value: 0 }, uCrush: { value: 0 }, tDet: { value: shared.detail }, uSeed: { value: T.id * 3.7 }, uHeat: { value: 0 } }; m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); patchVertex(s);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vTp; varying float vTag; uniform sampler2D tDet; uniform float uBurn, uSeed, uHeat; vec4 lrDet; float lrNear, lrChar;
float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f*f*(3.-2.*f); return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z); }`)
      .replace('#include <map_fragment>', `#include <map_fragment>
  { float px = length(fwidth(vMapUv)) * 2048.0; lrNear = 1.0 - smoothstep(0.35, 1.6, px); lrDet = texture2D(tDet, vMapUv * 19.0); vec4 d2 = texture2D(tDet, vMapUv * 5.3 + .37);
    float lum = dot(diffuseColor.rgb, vec3(.3,.6,.1)); diffuseColor.rgb *= 1.0 + lrNear * ((lrDet.r - .5) * .36 + (d2.r - .5) * .22); diffuseColor.rgb *= 1.0 + (d2.g - .5) * .10;
    lrChar = 0.0; if (uBurn > 0.0) { float a = n3(vTp * 3.1 + uSeed) * .6 + n3(vTp * 9.0 + uSeed) * .3 + n3(vTp * 31.0) * .1; float k = clamp(uBurn * 1.7 - .55 * a - .12, 0.0, 1.0); k = smoothstep(0.0, .35, k); lrChar = k;
      vec3 soot = vec3(.020,.0185,.017), ash = vec3(.21,.195,.175), ox = mix(vec3(.075,.030,.015), vec3(.25,.105,.044), n3(vTp * 23.0 + 5.0)); float hi = smoothstep(.36, .60, n3(vTp * 2.3 + 11.0 + uSeed) + .25 * (vTp.y - 1.0) * .6); vec3 c = mix(soot, ox, hi * smoothstep(.25, .75, a + .15)); c = mix(c, ash, smoothstep(.55, .78, n3(vTp * 6.1 + 30.0)) * .60); c *= .8 + .5 * lrDet.r; diffuseColor.rgb = mix(diffuseColor.rgb, c, k); } }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n  roughnessFactor = clamp(roughnessFactor + lrNear * (lrDet.r - .5) * .22, .05, 1.0); roughnessFactor = mix(roughnessFactor, .93, lrChar);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n  metalnessFactor *= 1.0 - lrChar;`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale; mapN.xy += lrNear * (lrDet.ba - .502) * .11;'))
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  if (uHeat > 0.0) { float e = smoothstep(.70, .98, n3(vTp * 9.0 + uSeed) * .55 + n3(vTp * 31.0) * .45); totalEmissiveRadiance += uHeat * e * e * vec3(2.6, .42, .03) * lrChar; }`); };
  m.customProgramCacheKey = () => 'lrTruck2'; return m;
}
function patchVertex(s) {
  s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 _info; varying vec3 vTp; varying float vTag;\n${TYRE_GLSL}`)
    .replace('#include <skinning_vertex>', `#include <skinning_vertex>\n  vTag = _info.x; vTp = transformed; { vec3 lrN = vec3(0.0, 1.0, 0.0);\n #ifdef LR_HASN\n lrN = objectNormal;\n #endif\n lrTruck(transformed, lrN, _info.x);\n }`);
}
export function depthMaterial(u) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, side: THREE.DoubleSide }); m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u); patchVertex(s); }; m.customProgramCacheKey = () => 'lrTruckD'; return m; }
export function glassMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, roughness: 0.06, metalness: 0, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.25 }); m.blending = THREE.CustomBlending; m.blendSrc = THREE.OneFactor; m.blendDst = THREE.OneMinusSrcAlphaFactor; m.blendSrcAlpha = THREE.OneFactor; m.blendDstAlpha = THREE.OneMinusSrcAlphaFactor;
  const u = { uStyle: { value: new Float32Array(MAXB).fill(-1) } }; m.userData.u = u;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, u);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nattribute vec4 _info; uniform float uStyle[${MAXB}]; varying vec2 vGuv; varying float vSt;`).replace('#include <skinning_vertex>', `#include <skinning_vertex>\n  { float ov = uStyle[int(skinIndex.x + .5)], st = ov >= 0.0 ? ov : _info.z; vSt = st; vGuv = (vec2(mod(st, 4.0), floor(st / 4.0)) + clamp(uv, .004, .996)) * vec2(.25, .5); if (st > 90.0) transformed = vec3(0.0); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vGuv; varying float vSt;').replace('#include <map_fragment>', 'vec4 gl = texture2D(map, vGuv); diffuseColor = vec4(gl.rgb, 1.0);').replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(.05, .75, smoothstep(.12, .6, gl.a));')
      .replace('#include <opaque_fragment>', `float film = gl.a, open = vSt > 5.5 && vSt < 6.5 ? smoothstep(.02, .08, gl.a) : 1.0; vec3 dif = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse, spc = (reflectedLight.directSpecular + reflectedLight.indirectSpecular) * open;
  float fr = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 5.0) * open; float al = clamp(film + (1.0 - film) * (.05 * open + .75 * fr), 0.0, 1.0); gl_FragColor = vec4(dif * film + spc, al);`)
      .replace('#include <fog_fragment>', `{ vec4 k = gl_FragColor; gl_FragColor.rgb = k.a > .001 ? k.rgb / max(k.a, .001) : vec3(0.0);\n#include <fog_fragment>\n gl_FragColor = vec4(gl_FragColor.rgb * k.a, k.a); }`); };
  m.customProgramCacheKey = () => 'lrGlass2'; return m;
}
const NONE = new Uint8Array(0); function free() { this.array = NONE; }
/** one atlas and one truck at a time, so the peak stays near one decoded image */
export async function loadTrucks(ctx) {
  const R = ctx.renderer, Q = ctx.settings.quality, low = Q === 'low' || !!ctx.settings.phone, aniso = low ? 4 : 8, url = (f) => assetUrl('trucks/' + f), pack = (f, mode, srgb, max, fallbackMax) => packTexture(R, url(f), { mode, srgb, aniso, max, fallbackMax });
  const meta = await (await fetch(url('trucks.json'))).json(), kits = {}; const shared = { detail: detailTexture(), glass: await pack('glass.webp', 'bc3', true, low ? 1024 : 0, 1024), holes: await pack('holes.webp', 'bc3', true, 0, 1024) }; let bytes = shared.glass.userData.bytes + shared.holes.userData.bytes + 256 * 256 * 4 * 4 / 3, geoBytes = 0, treeBytes = 0;
  for (const n of Object.keys(meta)) {
    const f = `trucks/${n}.glb`, g = await ctx.assets.glb(f); ctx.assets.cache.delete(f); const geo = {};
    g.scene.traverse((m) => { if (m.isMesh) { const G = m.geometry; for (const k of Object.keys(G.attributes)) if (k.toLowerCase() === '_info' && k !== '_info') { G.setAttribute('_info', G.attributes[k]); G.deleteAttribute(k); } G.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .25, 0), .95); G.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -1, -1), new THREE.Vector3(1, 1, 1)); geo[m.name] = G; } });
    const trees = [partTrees(geo.lod0, POS_SCALE), partTrees(geo.glass0, POS_SCALE)]; for (const t of trees) treeBytes += t.bytes; const seen = new Set(); for (const G of Object.values(geo)) for (const at of [...Object.values(G.attributes), G.index]) { const q = at.data || at; if (seen.has(q)) continue; seen.add(q); geoBytes += q.array.byteLength; q.onUpload(free); }
    const a = await pack(n + '_a.webp', 'bc1', true, low ? 1024 : 0, low ? 768 : 1536), o = await pack(n + '_o.webp', 'bc1', false, low ? 512 : 0, low ? 256 : 512), nm = await pack(n + '_n.webp', 'bc5', false, Q === 'high' ? 0 : 1024, low ? 512 : 1024); for (const t of [a, o, nm]) bytes += t.userData.bytes;
    kits[n] = { meta: meta[n], geo, trees, tex: { a, o, n: nm, id: meta[n].id } };
  }
  packDone(); freeScratch(); shared.memory = { textures: bytes, geometry: geoBytes, hitTrees: treeBytes }; return { kits, shared };
}
/** scene instance: bones + meshes */
export class TruckModel {
  constructor(ctx, kit, shared, root) {
    this.ctx = ctx; this.kit = kit; const M = (this.meta = kit.meta); this.root = root; this.bones = {}; this.list = []; this.rest = []; const inv = [];
    for (const b of M.bones) { const o = new THREE.Bone(); o.name = b.name; const par = b.parent === 'root' || !b.parent ? null : M.bones.find((q) => q.name === b.parent); const pp = par ? par.pivot : [0, 0, 0]; o.position.set(b.pivot[0] - pp[0], b.pivot[1] - pp[1], b.pivot[2] - pp[2]); o.userData.home = o.position.clone(); o.userData.parent = par ? this.bones[par.name] : root; o.userData.pivot = new THREE.Vector3(...b.pivot); o.userData.parent.add(o); this.bones[b.name] = o; this.list.push(o); inv.push(new THREE.Matrix4().makeTranslation(-b.pivot[0], -b.pivot[1], -b.pivot[2])); }
    this.index = Object.fromEntries(M.bones.map((b, i) => [b.name, i])); this.skeleton = new THREE.Skeleton(this.list, inv); this.mat = truckMaterial(kit.tex, shared); this.u = this.mat.userData.u; this.depth = depthMaterial(this.u); this.glassMat = glassMaterial(shared.glass); this.style = this.glassMat.userData.u.uStyle.value;
    this.sphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 3.6); const mk = (g, mat, sh) => { const m = new THREE.SkinnedMesh(g, mat); m.bind(this.skeleton, X4); m.castShadow = sh; m.receiveShadow = true; m.boundingSphere = this.sphere; m.customDepthMaterial = this.depth; m.visible = false; root.add(m); return m; };
    this.lods = [0, 1, 2].map((l) => ({ body: mk(kit.geo['lod' + l], this.mat, false), glass: kit.geo['glass' + l] ? mk(kit.geo['glass' + l], this.glassMat, false) : null })); for (const l of this.lods) if (l.glass) l.glass.renderOrder = 3; this.lod = -1; this.setLod(1);
    // shadows come from cheaper meshes: the middle one close by, the low one in the wide cascades
    const last = ctx.settings.shadowCascades - 1; this.casters = [['lod1', 0, 0], ['lod2', 1, last]].map(([g, a, b]) => { const m = mk(kit.geo[g], this.mat, true); m.name = 'truckCaster'; m.visible = true; m.receiveShadow = false; m.layers.disableAll(); for (let i = a; i <= b; i++) m.layers.enable(SHADOW_LAYER0 + i); return m; });
  }
  setLod(l) { if (l === this.lod) return; this.lod = l; this.lods.forEach((o, i) => { o.body.visible = i === l; if (o.glass) o.glass.visible = i === l && !this.noGlass; }); }
  pickLod(cam, scale, bias) { const e = cam.matrixWorld.elements, r = this.root.matrixWorld.elements; const d = Math.max(0.1, Math.hypot(e[12] - r[12], e[13] - r[13], e[14] - r[14]) - 2.5) / Math.max(scale, 0.5) / bias; const cur = this.lod, h = (a, l) => (cur <= l ? a * 1.08 : a * 0.94); this.setLod(d < h(15, 0) ? 0 : d < h(80, 1) ? 1 : 2); }
  resetBones() { for (const b of this.list) { b.userData.parent.add(b); b.position.copy(b.userData.home); b.quaternion.identity(); b.scale.setScalar(1); } this.style.fill(-1); this.u.uBurn.value = this.u.uCrush.value = this.u.uHeat.value = 0; this.noGlass = false; this.sphere.radius = 3.6; const l = this.lod; this.lod = -1; this.setLod(l); }
}
