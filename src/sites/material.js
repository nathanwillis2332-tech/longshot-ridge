// One MeshStandardMaterial for all site geometry: 12 surface layers in two texture arrays, triplanar in building space or by uv, plaster over
// brick with a broken edge, sand dust, baked ambient occlusion, wind sway. World adds shadows and haze through its chunk patches.
import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
import { CITY, JUNGLE } from '../core/map.js';
import { mode } from '../core/mode.js';
import { kitUniforms, cutUniforms, HIDE, HIDE_DECL } from '../city/trim.js';
import { courses } from './repeat.js';
import { roomUniforms, ROOM_DECL, ROOM_FRAG } from '../city/rooms.js';
const OWN = mode.look.walls;   // a mode with walls of its own (colours, damage): modes/zombies/walls.js
export const LAYERS = ['plaster', 'brick', 'dirt', 'stone', 'concrete', 'wood', 'metal', 'alu', 'cloth', 'bark', 'reed', 'rug', ...(CITY ? [null, null, null, null, '../city/plaster', '../city/brick', '../city/asphalt', '../city/stone', '../city/roof', '../city/slate', '../city/paving', '../city/shutter', '../city/cobble', null] : JUNGLE ? [null, null, null, null, ...['litter', 'mud', 'grass', 'rock', 'thatch', 'bamboo', 'planks', 'bank', 'temple'].map((n) => '../jungle/' + n)] : OWN?.layers || [])];   // the city adds its own surfaces from 16 on; 25 is window glass, made in the shader
const TILE = [...(OWN?.tile || [2, 1.44, 2, 2.4, 2, .8, 1]), 2, .28, 1, .8, 1, ...(CITY ? [1, 1, 1, 1, 2, 1.5, 3, 2, 2.6, 1.5, 1.8, 2, 2, 1] : JUNGLE ? [1, 1, 1, 1, 2.3, 1.9, 2, 3, 1.1, 1.6, 1.5, 2.4, 2] : OWN?.tileMore || [])];

/** Scanned props (tools/blender/sites/scans.py): four pictures after all others, each with the pieces of one to three things on it. aMat.x = 76 + number (from 128 on the city folds things away, city/trim.js), aMat.y = 4 x the surface whose grain is laid over it up close. */
const BASE = LAYERS.length; LAYERS.push('scan0', 'scan1', 'scan2', 'scan3');
const BIG = [0, 1, 2, 3, 4, 5, 6, 7, 11, ...(CITY || JUNGLE ? [16, 17, 18, 19, 20, 21, 22, 23, 24] : OWN?.big || []), BASE, BASE + 1, BASE + 2, BASE + 3], SCAN0 = BIG.length - 4, SMALL = [8, 9, 10];            // cloth, bark and reed repeat over short distances: half size is enough

/** Streams the layers one by one straight into GPU arrays (colour + height RGBA8, normal RG8), so no full copy ever sits in memory. */
export async function loadLayers(ctx) {
  const S = ctx.settings.phone ? (ctx.settings.quality === 'low' ? 384 : 512) : { low: 512, medium: 768 }[ctx.settings.quality] || 1024, r = ctx.renderer, gl = r.getContext(), an = Math.min(ctx.settings.quality === 'low' ? 4 : 8, r.capabilities.getMaxAnisotropy()); let bytes = 0;
  const mk = (s, n, rg) => { const t = new THREE.DataArrayTexture(null, s, s, n); t.format = rg ? THREE.RGFormat : THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = rg ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; t.unpackAlignment = 1; t.source.dataReady = false; t.needsUpdate = true; r.initTexture(t); bytes += s * s * n * (rg ? 2 : 4) * 4 / 3; return t; };
  const T = { a: mk(S, BIG.length, 0), b: mk(S, BIG.length, 1), a2: mk(S >> 1, SMALL.length, 0), b2: mk(S >> 1, SMALL.length, 1) }; T.bytes = Math.round(bytes);
  const put = (t, layer, s, d, rg) => { const st = r.state, h = r.properties.get(t).__webglTexture; st.bindTexture(gl.TEXTURE_2D_ARRAY, h); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 1]]) st.pixelStorei ? st.pixelStorei(k, v) : gl.pixelStorei(k, v); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, s, s, 1, rg ? gl.RG : gl.RGBA, gl.UNSIGNED_BYTE, d); };
  const get = async (f) => { const q = await fetch(assetUrl('sites/' + f)); if (!q.ok) throw new Error(f + ' ' + q.status); return q.blob(); }, bm = (b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const blobs = await Promise.all(LAYERS.map((l) => l && Promise.all([get(l + '_c.webp'), get(l + '_n.webp')]))); const cv = document.createElement('canvas'); let g = null;
  for (const [L, s, ta, tb] of [[BIG, S, T.a, T.b], [SMALL, S >> 1, T.a2, T.b2]]) { const N = s * s, A = new Uint8Array(N * 4), B = new Uint8Array(N * 2); cv.width = s; cv.height = s * 4; g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    for (let k = 0; k < L.length; k++) { const c = await bm(blobs[L[k]][0]), m = await bm(blobs[L[k]][1]); g.drawImage(c, 0, 0, s, s); g.drawImage(m, 0, s, s, s * 3); c.close(); m.close(); blobs[L[k]] = null; const d = g.getImageData(0, 0, s, s * 4).data;
      for (let i = 0; i < N; i++) { const q = i * 4; A[q] = d[q]; A[q + 1] = d[q + 1]; A[q + 2] = d[q + 2]; A[q + 3] = d[q + 12 * N]; B[i * 2] = d[q + 4 * N]; B[i * 2 + 1] = d[q + 8 * N]; } put(ta, k, s, A, 0); put(tb, k, s, B, 1); } }
  cv.width = cv.height = 0; for (const t of [T.a, T.b, T.a2, T.b2]) { r.state.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } r.state.unbindTexture(); return T;
}

/** Holes shot into walls: up to HOLES per building, each two vec4: centre (building space) and radius, direction through the wall and half depth. ruin.js knows the same outline. */
export const HOLES = 16;
const RUIN = /* glsl */`
  uniform highp vec4 uHole[${HOLES * 2}]; uniform int uHoles;
  float ruinAt(highp vec3 p) { float m = 9.0; for (int i = 0; i < ${HOLES}; i++) { if (i >= uHoles) break; highp vec4 A = uHole[i * 2], B = uHole[i * 2 + 1]; highp vec3 q = p - A.xyz; float d = dot(q, B.xyz); if (abs(d) > B.w) continue; bool fl = abs(B.y) > 0.5; vec3 U = fl ? vec3(1.0, 0.0, 0.0) : vec3(B.z, 0.0, -B.x), W = fl ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
      highp vec2 k = vec2(dot(q, U), dot(q, W)); float l = length(k); if (l > A.w * 2.4) continue; float a = l > 1e-4 ? atan(k.y, k.x) : 0.0, s = dot(A.xyz, vec3(3.1, 1.7, 2.3)); m = min(m, l / (A.w * (1.0 + 0.10 * sin(3.0 * a + s) + 0.075 * sin(5.0 * a + 2.3 * s) + 0.05 * sin(9.0 * a + 4.1 * s) + 0.035 * sin(17.0 * a + 7.7 * s)))); } return m; }
`;
const SWAY = /* glsl */`
  uniform highp float atTime; uniform highp vec3 atWind; attribute vec4 aMat; attribute vec4 aTint;
  vec3 siteSway(vec3 p, mat4 mm) { float w = aTint.a; if (w <= 0.001) return p; highp vec3 q = (mm * vec4(p, 1.0)).xyz; float v = length(atWind.xz), k = w * w; vec3 d = vec3(atWind.x, 0.0, atWind.z) / max(v, 0.01);
    float a = sin(atTime * 1.35 + q.x * 0.55 + q.z * 0.43) * 0.6 + sin(atTime * 2.9 + q.x * 1.7 - q.z * 1.3) * 0.3 + sin(atTime * 6.1 + q.x * 5.0 + q.y * 4.0) * 0.12; float s = min(1.4, 0.18 + v * 0.13);
    vec3 off = d * (a * 0.30 + 0.16) * s * k; off.y += (sin(atTime * 2.3 + q.x * 2.1 + q.z) * 0.10 - 0.05 * a) * s * k; return p + transpose(mat3(mm)) * off; }
`;
const IDX = CITY || JUNGLE ? 'L == 11 ? 8 : L >= 16 ? L - 7 : L' : OWN?.index || 'L == 11 ? 8 : L';
export function siteDepthMaterial(ctx, H = null) { if (OWN) return OWN.depth(SWAY, H); const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.name = 'siteDepth'; m.side = THREE.DoubleSide; m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY).replace('#include <begin_vertex>', 'vec3 transformed = siteSway(position, modelMatrix); vCut = (aMat.x == 34.0 || aMat.x == 2.0) ? aMat.y : (aMat.x == 8.0 && aMat.y > 253.0) ? 255.0 : 0.0;').replace('void main() {', 'varying float vCut;\nvoid main() {'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vCut;\nvoid main() { if (vCut > 1.0) discard;'); if (H) { Object.assign(s.uniforms, H); s.vertexShader = s.vertexShader.replace('varying float vCut;', 'varying float vCut; varying highp vec3 vHp;').replace('vCut = (', 'vHp = position; vCut = ('); s.fragmentShader = s.fragmentShader.replace('varying float vCut;', 'varying float vCut; varying highp vec3 vHp;' + RUIN).replace('if (vCut > 1.0) discard;', 'if (vCut > 1.0 || ruinAt(vHp) < 1.0) discard;'); } }; m.customProgramCacheKey = () => 'siteDepth5' + (H ? 'H' : ''); return m; }

export function siteMaterial(ctx, T, H = null) {
  const low = ctx.settings.quality === 'low', m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, metalness: 0 }); m.name = 'site'; m.shadowSide = THREE.DoubleSide; const U = { tSA: { value: T.a }, tSB: { value: T.b }, tSC: { value: T.a2 }, tSD: { value: T.b2 } }; m.userData.uniforms = U; if (CITY) { Object.assign(U, kitUniforms); if (roomUniforms.tRooms.value) { Object.assign(U, roomUniforms); m.defines = { ...m.defines, SITE_ROOMS: 1 }; } if (H) { H.uCut ||= cutUniforms().uCut; H.uCuts ||= { value: 0 }; m.userData.cut = H; m.defines = { ...m.defines, SITE_CUT: 1 }; } } const lean = low || ctx.settings.phone; if (low) m.defines = { ...m.defines, SITE_LOW: 1 }; if (lean && !OWN) m.defines = { ...m.defines, SITE_LEAN: 1 }; if (CITY) m.defines = { ...m.defines, SITE_CITY: 1 }; if (JUNGLE) m.defines = { ...m.defines, SITE_JUNGLE: 1 };
  m.customProgramCacheKey = () => (OWN?.key || 'site22') + (low ? 'L' : lean && !OWN ? 'P' : '') + (H ? 'H' : ''); if (H && OWN) { m.side = THREE.DoubleSide; m.defines = { ...m.defines, SITE_HOLE: 1 }; } else if (H) { Object.assign(U, H); m.defines = { ...m.defines, SITE_HOLES: 1 }; }
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, (OWN && H) || {});
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY + (CITY ? HIDE_DECL : '') + (OWN && H ? OWN.hole.vert : '') + 'flat varying int vLay; varying vec3 vLp, vLn, vTint; varying vec2 vSuv; varying vec3 vMk;\n#ifdef USE_INSTANCING\nflat varying mat3 vIm;\n#endif')
      .replace('#include <begin_vertex>', 'vec3 transformed = siteSway(position, modelMatrix); vLay = int(aMat.x + 0.5); vLp = position; vLn = normal; vTint = aTint.rgb * 2.0; vSuv = uv; vMk = aMat.yzw / 255.0;' + (CITY ? HIDE : '') + (OWN && H ? OWN.hole.fall : '') + '\n#ifdef USE_INSTANCING\nvIm = mat3(instanceMatrix);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', /* glsl */`
      flat varying int vLay; varying vec3 vLp, vLn, vTint; varying vec2 vSuv; varying vec3 vMk; uniform mat3 normalMatrix;
      #ifdef USE_INSTANCING
      flat varying mat3 vIm;
      #endif
${OWN ? '' : `      #ifdef SITE_HOLES
      ${RUIN}
      #endif
`}      uniform highp sampler2DArray tSA, tSB, tSC, tSD;${OWN ? OWN.hole.frag : ''}
      vec4 siTA(highp vec2 u, int L, highp vec2 dx, highp vec2 dy) { return L >= 8 && L < 11 ? textureGrad(tSC, vec3(u, float(L - 8)), dx, dy) : textureGrad(tSA, vec3(u, float(${IDX})), dx, dy); }
      vec2 siTB(highp vec2 u, int L, highp vec2 dx, highp vec2 dy) { return (L >= 8 && L < 11 ? textureGrad(tSD, vec3(u, float(L - 8)), dx, dy) : textureGrad(tSB, vec3(u, float(${IDX})), dx, dy)).xy * 2.0 - 1.0; }
      const float SITE_TILE[${BASE}] = float[${BASE}](${TILE.map((v) => (1 / v).toFixed(5)).join(', ')});
      const float SITE_ALB[${BASE}] = float[${BASE}](${OWN ? OWN.albedo : `0.74, 0.76, 0.80, 0.62, 0.66, 0.80, 0.95, 0.60, 0.74, 0.74, 0.78, 0.85${JUNGLE ? ', 1.0'.repeat(13) : CITY ? ', 1.0, 1.0, 1.0, 1.0, 0.80, 0.95, 1.0, 0.86, 1.0, 1.0, 1.0, 0.9, 1.0, 1.0' : ''}`}); // sunlit walls get three times the light of the ground
      float siH(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
      float siV(highp vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(siH(i), siH(i + vec3(1, 0, 0)), f.x), mix(siH(i + vec3(0, 1, 0)), siH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(siH(i + vec3(0, 0, 1)), siH(i + vec3(1, 0, 1)), f.x), mix(siH(i + vec3(0, 1, 1)), siH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
      vec3 siN; float siR, siM, siAO; vec3 siGlow = vec3(0.0);${CITY ? '\n      #ifdef SITE_ROOMS\n      ' + ROOM_DECL + '\n      #endif' : ''}
      ${courses(...(CITY ? ['brick', 'stone', 'cobble'] : OWN || JUNGLE ? [] : ['mud']))}
      highp vec2 siU(int L, highp vec2 u) {                                  // the same picture in another place: see repeat.js
        ${CITY ? 'if (L == 17) return rpCourse_brick(u); if (L == 19) return rpCourse_stone(u); if (L == 24) return rpCourse_cobble(u);' : OWN || JUNGLE ? '' : 'if (L == 1) return rpCourse_mud(u);'}
        if (L == 0 || L == 16) { float a = siV(vec3(u * 0.9, 2.5)), b = siV(vec3(u.yx * 0.7, 8.5)); return u + (vec2(a, b) - 0.5) * 0.75; } return u; }
      struct Srf { vec4 c; vec3 p; };                                     // colour + height, normal offset in local space
      Srf siTri(int L, highp vec3 P, highp vec3 dx, highp vec3 dy, vec3 n, float dk) {
        float k = SITE_TILE[L]; vec3 w = abs(n); w = w * w * w; w *= w; w /= w.x + w.y + w.z; w = max(w - 0.06, 0.0); w /= w.x + w.y + w.z; Srf r; r.c = vec4(0.0); r.p = vec3(0.0); P *= k; dx *= k; dy *= k;
        if (w.x > 0.0) { highp vec2 u = P.zy + 0.37, q = siU(L, u); vec2 t = siTB(q, L, dx.zy, dy.zy); if (dk > 0.0) t += dk * siTB(u * 5.3, L, dx.zy * 5.3, dy.zy * 5.3); r.c += w.x * siTA(q, L, dx.zy, dy.zy); r.p += w.x * vec3(0.0, t.y, t.x); }
        if (w.y > 0.0) { highp vec2 u = P.xz + 0.11; vec2 t = siTB(u, L, dx.xz, dy.xz); if (dk > 0.0) t += dk * siTB(u * 5.3, L, dx.xz * 5.3, dy.xz * 5.3); r.c += w.y * siTA(u, L, dx.xz, dy.xz); r.p += w.y * vec3(t.x, 0.0, t.y); }
        if (w.z > 0.0) { highp vec2 u = P.xy, q = siU(L, u); vec2 t = siTB(q, L, dx.xy, dy.xy); if (dk > 0.0) t += dk * siTB(u * 5.3, L, dx.xy * 5.3, dy.xy * 5.3); r.c += w.z * siTA(q, L, dx.xy, dy.xy); r.p += w.z * vec3(t.x, t.y, 0.0); }
        return r; }`)
    .replace('#include <map_fragment>', /* glsl */`{
      int L = vLay & 15, pt = vLay >> 6, scn = -1, gr9 = 0; vec3 mk0 = vMk; if (pt == 1 && L >= 12) { scn = L - 12; pt = 0; gr9 = int(vMk.x * 63.75 + 0.5); mk0.x = 0.0; L = gr9 == 6 ? 6 : 9; }
      #ifdef SITE_CITY
        if (pt == 1) L += 16; pt = 0; float smk = 0.0; if (L == 26) { smk = 1.0; float ex = abs(vSuv.x - 0.5) * 2.0, cv = (1.0 - vSuv.y) * (1.0 - smoothstep(0.45 + 0.3 * vSuv.y, 1.0, ex)) * 1.75 + 0.30 * (siV(vLp * vec3(3.1, 1.2, 3.1)) - 0.5); highp vec3 g3 = fract(vec3(gl_FragCoord.xyx) * 0.1031); g3 += dot(g3, g3.yzx + 33.33); if (cv < mix(0.08 + 0.84 * fract((g3.x + g3.y) * g3.z), 0.42, smoothstep(0.004, 0.016, fwidth(vSuv.y)))) discard; L = 16; }
      #endif
      #ifdef SITE_JUNGLE
        if (pt == 1) L += 16; pt = 0;
      #endif
      bool tri = (vLay & 32) != 0, inn = (vLay & 16) != 0; vec3 n = normalize(vLn); highp vec3 dx = dFdx(vLp), dy = dFdy(vLp); highp vec2 ux = dFdx(vSuv), uy = dFdy(vSuv);
      float foot = max(length(dx), length(dy)); float dk = 0.55 * (1.0 - smoothstep(0.0009, 0.0034, foot)); Srf a; float rough = 0.94, metal = 0.0;
      #ifdef SITE_LOW
        dk = 0.0;
      #endif
      if (scn >= 0) { highp vec3 su = vec3(vSuv, float(${SCAN0} + scn)); a.c = textureGrad(tSA, su, ux, uy); vec2 t = textureGrad(tSB, su, ux, uy).xy * 2.0 - 1.0; vec3 q1 = cross(dy, n), q0 = cross(n, dx), Tn = q1 * ux.x + q0 * uy.x, Bn = q1 * ux.y + q0 * uy.y; a.p = (Tn * inversesqrt(max(dot(Tn, Tn), 1e-20)) * t.x + Bn * inversesqrt(max(dot(Bn, Bn), 1e-20)) * t.y) * 1.25;
        float near = 1.0 - smoothstep(0.0025, 0.0100, foot); if (gr9 > 0 && near > 0.0) { Srf g = siTri(gr9, vLp, dx, dy, n, 0.0); vec3 av = gr9 >= 8 && gr9 < 11 ? textureLod(tSC, vec3(0.5, 0.5, float(gr9 - 8)), 9.0).rgb : textureLod(tSA, vec3(0.5, 0.5, float(gr9)), 9.0).rgb; a.c.rgb *= mix(vec3(1.0), clamp(g.c.rgb / max(av, vec3(0.02)), 0.3, 2.0), 0.8 * near); a.p += g.p * 0.8 * near; } }
      else if (tri) a = siTri(L, vLp, dx, dy, n, dk);
      else { a.c = siTA(vSuv, L, ux, uy); vec2 t = siTB(vSuv, L, ux, uy); vec3 q1 = cross(dy, n), q0 = cross(n, dx), Tn = q1 * ux.x + q0 * uy.x, Bn = q1 * ux.y + q0 * uy.y; float sc = 1.0 / sqrt(max(max(dot(Tn, Tn), dot(Bn, Bn)), 1e-20)); a.p = (Tn * t.x + Bn * t.y) * sc; }
      ${OWN ? OWN.hole.cut : ''}#ifdef SITE_CITY
      if (L != 25 && scn < 0) { float fr = smoothstep(0.012, 0.075, foot) * (L == 17 || L == 6 ? 0.85 : 0.6); if (fr > 0.0) { vec3 av = L >= 8 && L < 11 ? textureLod(tSC, vec3(0.5, 0.5, float(L - 8)), 9.0).rgb : textureLod(tSA, vec3(0.5, 0.5, float(${IDX})), 9.0).rgb; a.c.rgb = mix(a.c.rgb, av * (0.82 + 0.36 * siV(vLp * 0.35)), fr); } } // far away the same few square metres over and over look like wallpaper
      if (smk > 0.5) a.c.rgb = vec3(0.045, 0.040, 0.036);
      #endif
      vec3 alb = a.c.rgb; vec3 Mk = clamp(mk0, 0.0, 1.0);${OWN ? '' : `
      #ifdef SITE_HOLES
        float ru = ruinAt(vLp); if (ru < 1.0) discard; float rn = siV(vLp * 9.0) * 0.5; Mk.x = max(Mk.x, 1.0 - smoothstep(1.03, 1.30, ru - rn * 0.45)); float soot = 1.0 - smoothstep(1.0, 1.9, ru - rn * 0.5);
      #endif`}
      float h = a.c.a, ao = clamp(vMk.z, 0.0, 1.0);
      #ifdef SITE_HOLES
        if (ao < 0.8) { float E = 0.0; for (int i = 0; i < ${HOLES}; i++) { if (i >= uHoles) break; highp vec4 A = uHole[i * 2]; highp vec3 q = A.xyz - vLp; float d2 = dot(q, q), d = sqrt(d2) + 1e-3, S = 2.4 * A.w * A.w; E += S * (max(dot(q, n), 0.0) * abs(dot(q, uHole[i * 2 + 1].xyz)) / (d2 * (3.14 * d2 + S)) + 0.05 / (d2 + 3.0)); } ao = sqrt(ao * ao + min(E, 0.6)); } // light falls in through what was shot open
      #endif
      #ifdef SITE_HOLE
        if (ao < 0.8) { float E = 0.0; for (int i = 0; i < 6; i++) { highp vec4 A = uGap[i]; if (A.w <= 0.0) break; highp vec3 q = A.xyz - vLp; float d2 = dot(q, q) + 0.05, d = sqrt(d2); E += A.w * (max(dot(q, n), 0.0) / (d * (4.2 * d2 + A.w)) + 0.05 / (d2 + 3.0)); } ao = sqrt(ao * ao + min(E, 0.6)); ao = mix(ao, 0.9, uFall); }
      #endif
      ${OWN ? 'float gl = 0.0; ' : `float gl = 0.0, wst = 0.0, wfo = 0.0, wlo = 0.5;
      float h0 = a.c.a;
      #ifndef USE_INSTANCING
      if ((L == 0 || L == 1 || L == 4 || L == 16 || L == 17) && !inn && abs(n.y) < 0.6) {      // weather on outside walls: runs of rain and dust from the top, a scoured and splashed foot, broad patches of older and newer render
        highp vec3 q = vLp; bool sx = abs(n.x) > abs(n.z); float al = sx ? q.z + 31.0 : q.x, sd = sx ? 5.0 * sign(n.x) : 11.0 * sign(n.z); wlo = siV(vec3(al * 0.55 + 7.0, q.y * 0.7, sd)); float r1 = siV(vec3(al * 4.6, q.y * 0.42, sd)), r2 = h0;
        #ifndef SITE_LEAN
        wlo = 0.65 * wlo + 0.35 * siV(vec3(al * 1.9, q.y * 2.1, sd + 3.0)); r2 = siV(vec3(al * 17.0, q.y * 0.9, sd + 9.0));
        #endif
        float yy = q.y > 3.1 ? q.y - 3.0 : q.y;
        wst = smoothstep(0.50, 0.86, r1 * 0.55 + r2 * 0.45 + 0.16 * (wlo - 0.5) + 0.10 * (h0 - 0.5)) * smoothstep(0.2, 1.6, yy); wfo = 1.0 - smoothstep(0.05, 0.62 + 0.5 * (r1 - 0.5), q.y); if (L == 0 || L == 16) Mk.x = clamp(Mk.x + wfo * (0.62 * smoothstep(0.42, 0.72, siV(q * vec3(2.3, 3.1, 2.3)) * 0.7 + r2 * 0.3)) + 0.30 * smoothstep(0.62, 0.82, wlo), 0.0, 1.0); }
      #endif
      `}vec3 tint = vTint; vec3 bare = vec3(dot(vTint, vec3(0.3333)) * 0.92);
      if (pt > 0) {                                                      // limewash and oil paint: a coloured band to chest height, worn at the foot, on corners and in patches
        highp vec3 q = vLp * vec3(0.9, 1.1, 0.9); float n1 = siV(q * 1.3) * 0.6 + siV(q * 4.1) * 0.4, n2 = siV(q * 17.0), y = vLp.y; if (inn) y = y > 2.98 ? y - 3.02 : y - 0.12; else if (y > 2.6) y = 2.6;
        float cov = smoothstep(0.30, 0.52, n1 * 0.75 + n2 * 0.18 + (h - 0.5) * 0.35 + (inn ? 0.02 : -0.10) + 0.22 * smoothstep(0.05, 0.60, y) - 0.6 * Mk.x), ed = y + (n2 - 0.5) * 0.014, band = pt < 3 ? 1.0 - smoothstep(1.105, 1.115, ed) : 0.0, line = pt < 3 ? smoothstep(1.105, 1.112, ed) * (1.0 - smoothstep(1.140, 1.148, ed)) : 0.0;
        vec3 wash = pt == 2 ? vec3(0.555, 0.505, 0.415) : vec3(0.56, 0.535, 0.475), dado = pt == 1 ? vec3(0.205, 0.265, 0.250) : vec3(0.215, 0.240, 0.258); vec3 P = mix(wash, dado, band); P = mix(P, dado * 0.42, line); P *= 0.80 + 0.34 * h + 0.10 * (n1 - 0.5); P *= 1.0 - 0.22 * (1.0 - smoothstep(0.0, 0.30, y)); float st = smoothstep(0.50, 0.82, siV(vec3(q.x * 5.0 + q.z * 5.0, q.y * 0.55, q.x - q.z))); P *= 1.0 - (inn ? 0.10 : 0.20) * st; P = mix(P, vec3(0.40, 0.33, 0.245), 0.16 + 0.12 * n1); // rain runs and years of dust
        alb = mix(alb, P, cov * 0.92); a.p *= 1.0 - 0.35 * cov * band; gl = cov * band; tint = mix(bare, vTint, cov); }                 // where the paint is gone the mud keeps its own colour
      if ((L == 0 || L == 16) && Mk.x > 0.02) {                                       // plaster broken away: brick below, sharp crumbling edge
        Srf b = siTri(L == 16 ? 17 : 1, vLp, dx, dy, n, dk); float e = Mk.x + (0.5 - h) * 0.30 + (b.c.a - 0.5) * 0.10; float wd = max(0.035, fwidth(vMk.x) * 1.5); float k = smoothstep(0.5 - wd, 0.5 + wd, e); float lip = smoothstep(0.30, 0.5, e) * (1.0 - k), sh = k * (1.0 - smoothstep(0.52, 0.80, e));
        alb = mix(alb * (1.0 + 0.10 * lip), b.c.rgb * (1.0 - 0.38 * sh), k); if (pt > 0) tint = mix(tint, bare, k); a.p = mix(a.p, b.p, k); h = mix(h, b.c.a, k); ao *= 1.0 - 0.30 * sh; }
      else if (L != 0 && L != 2 && L < 25 && Mk.x > 0.02) alb *= 1.0 - 0.35 * Mk.x;
      alb *= clamp(tint, 0.0, 2.0) * SITE_ALB[L];
      #ifdef SITE_JUNGLE
      #ifndef USE_INSTANCING
      { float far1 = smoothstep(0.012, 0.075, foot) * 0.7; if (scn < 0 && (L == 6 || L == 24 || L == 21)) { vec3 av = textureLod(tSA, vec3(0.5, 0.5, float(${IDX})), 9.0).rgb * clamp(tint, 0.0, 2.0) * SITE_ALB[L]; alb = mix(alb, av, far1); }
        if (L >= 20 && !inn) { float g1 = siV(vLp * 0.42 + 3.0), g2 = siV(vLp * 2.7), g3 = siV(vLp * 11.0), up = max(n.y, 0.0), grn = L == 24 ? 0.62 : L == 20 ? 0.30 : 0.20, mo = smoothstep(0.50, 0.78, g1 * 0.55 + g2 * 0.30 + g3 * 0.15 + 0.24 * up + 0.30 * (1.0 - smoothstep(0.0, 0.9, vLp.y)) + (L == 24 ? 0.10 : 0.0)); alb *= (0.62 + 0.62 * g1) * (0.80 + 0.40 * g2); alb = mix(alb, vec3(0.052, 0.074, 0.022) * (0.55 + 0.9 * g3), mo * grn * 1.25); if (L == 24) { float run = siV(vec3(vLp.x * 2.3, vLp.y * 0.22, vLp.z * 2.3)); alb *= 1.0 - 0.45 * smoothstep(0.52, 0.80, run); } }
        else if (L == 6 && !inn) alb *= 0.55 + 0.75 * siV(vLp * vec3(0.8, 0.8, 0.8)); }
      #endif
      #endif
      ${OWN ? '' : `alb *= mix(0.74, 1.16, smoothstep(0.18, 0.82, wlo)) * (1.0 - vec3(0.34, 0.375, 0.41) * wst); alb = mix(alb, alb * vec3(0.72, 0.655, 0.59), wfo * 0.75 * (0.35 + h));
      #ifdef SITE_HOLES
        alb *= 1.0 - 0.42 * soot;
      #endif
     
      `}if (L == 2 && Mk.x > 0.01) { highp vec2 gp = foot < 0.004 ? floor(vLp.xz * 160.0) : gl_FragCoord.xy; highp vec3 g3 = fract(gp.xyx * 0.1031); g3 += dot(g3, g3.yzx + 33.33); float gr = fract((g3.x + g3.y) * g3.z); if (Mk.x > gr * 0.75 + h * 0.3 + 0.02) discard; } // drifted sand thins out in grains
      if (L == 6) { float sat = (alb.r - alb.b) / max(alb.r, 0.02); float ru = smoothstep(0.34, 0.50, sat); rough = mix(0.52, 0.92, ru); metal = 0.12 * (1.0 - ru); }
      else if (L == 7) { float sat = (alb.r - alb.b) / max(alb.r, 0.02); float ba = 1.0 - smoothstep(0.09, 0.20, sat); rough = mix(0.78, 0.44, ba); metal = 0.62 * ba; }
      else if (L == 5) rough = 0.90 - 0.18 * h; else if (L == 4) rough = 0.97 - 0.20 * h; else if (L == 0) rough = 0.98 - 0.10 * h; else if (L == 8 || L == 11) rough = 1.0; // high spots are rubbed smoother
      #ifdef SITE_CITY
      if (L == 16) rough = 0.97 - 0.12 * h; else if (L == 23) { rough = 0.62; metal = 0.15; } else if (L == 20 || L == 21) rough = 0.86 - 0.2 * h; else if (L == 25) { // window: a dark room, sometimes a curtain, dusty glass in front
        float sd = Mk.x, cu = abs(vSuv.x - 0.5) * 2.0, fold = 0.5 + 0.5 * sin(vSuv.x * 74.0 + sd * 40.0); alb = mix(vec3(0.010, 0.012, 0.015), vec3(0.034, 0.030, 0.025), smoothstep(0.1, 1.0, vSuv.y) * fract(sd * 7.3)); tint = vec3(1.0);
        if (sd < 0.99) {${CITY ? '\n        #ifdef SITE_ROOMS' + ROOM_FRAG + '        #endif\n       ' : ''} float k = sd > 0.50 ? smoothstep(0.0, 0.03, cu - 1.05 + sd * 0.95) : 0.0; alb = mix(alb, mix(vec3(0.21, 0.19, 0.155), vec3(0.17, 0.10, 0.07), step(0.8, fract(sd * 13.7))) * (0.45 + 0.55 * fold) * (0.6 + 0.4 * vSuv.y), k); siGlow *= 1.0 - 0.94 * k; float dirt = siV(vLp * vec3(2.1, 1.3, 2.1)) * 0.6 + siV(vLp * 9.0) * 0.4; alb += vec3(0.026, 0.024, 0.020) * dirt; a.p = vec3(0.0); vec3 tl = vec3(siH(vec3(sd, 1.0, 2.0)) - 0.5, siH(vec3(sd, 3.0, 4.0)) - 0.5, siH(vec3(sd, 5.0, 6.0)) - 0.5); a.p = tl * 0.035 + (siV(vLp * 1.7) - 0.5) * 0.02; rough = 0.05 + 0.10 * dirt; }
        else { alb = vec3(0.030, 0.034, 0.028); rough = 0.10; highp vec2 wq = vLp.xz; a.p = vec3(siV(vec3(wq * 0.9, 1.0)) - 0.5, 0.0, siV(vec3(wq * 0.9 + 40.0, 2.0)) - 0.5) * 0.10; } h = 0.5; }
      #endif
      rough = mix(rough, 0.62 + 0.2 * (1.0 - h), gl * 0.8);
      vec3 N = n + a.p * (L == 8 ? 0.8 : L == 4 ? 0.55 : L == 0 ? 0.85 : 1.0); float du = Mk.y;
      if (du > 0.01) { float up = 0.5 + 0.5 * n.y; float k = smoothstep(0.34, 0.80, du + (0.5 - h) * 0.55 * (1.0 - du * 0.7) + (up - 0.6) * 0.15); vec3 sand = ${OWN?.dust || 'vec3(0.455, 0.343, 0.239) * mix(0.80, 1.0, up) * (0.86 + 0.28 * h)'}; alb = mix(alb, sand, k * ${OWN?.dustK || '0.94'}); N = mix(N, n + a.p * 0.45, k); rough = mix(rough, 1.0, k); metal *= 1.0 - k; ao = mix(ao, sqrt(ao), 0.35 * k); }
      ${OWN ? OWN.finish : ''}diffuseColor.rgb *= min(alb, vec3(${OWN?.most || '0.80'})); 
      #ifdef USE_INSTANCING
      N = vIm * N;
      #endif
      siN = normalize(normalMatrix * N); siR = rough;
      #ifndef USE_INSTANCING
      lrUp = inn ? -1.0 : max(vLp.y, 0.0);
      #endif
      siM = metal; siAO = ao * mix(0.80, 1.0, smoothstep(0.1, 0.5, h)); }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = siR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = siM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += siGlow;').replace('#include <normal_fragment_maps>', 'normal = siN;')
    .replace('#include <aomap_fragment>', /* baked light: outside how open the sky is, in rooms the light of the windows as Cycles or sites/roomlight.js found it (stored so that dark places get most of the steps) */ 'float siL = mix(siAO * siAO, siAO, smoothstep(0.4, 0.9, siAO)), siI = max(1.0 - smoothstep(0.40, 0.88, siAO), vLrIn); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse * (0.34 + 0.66 * siL), mix(vec3(dot(atSH[0], vec3(0.33))), atSH[0], 0.6) * ' + (mode.look.roomTint || 'vec3(1.10, 0.99, 0.87)') + ' * diffuseColor.rgb * (min(0.12 + 1.0 * siAO + 2.5 * siAO * siAO, 1.7) * mix(1.0, atRoom.w, vLrIn)), siI); reflectedLight.indirectSpecular *= siAO * siAO; reflectedLight.directSpecular *= smoothstep(0.0, 0.4, siAO);\n#if defined( LR_RICH ) && defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n if ((vLay & 15) == 8 && (vLay >> 6) == 0) { float bk = dot(-nonPerturbedNormal, (viewMatrix * vec4(atSunDir, 0.0)).xyz); if (bk > 0.0) reflectedLight.directDiffuse += atSunCol * diffuseColor.rgb * (0.42 * bk * lrSunShadow(vLrWp + atSunDir * 0.35, atSunDir)); } // awnings, curtains and washing glow in their own colour with the sun behind them\n#endif\n'); };
  return m;
}
