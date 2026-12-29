// One MeshStandardMaterial for all site geometry: 12 surface layers in two texture arrays, triplanar in building space or by uv, plaster over
// brick with a broken edge, sand dust, baked ambient occlusion, wind sway. World adds shadows and haze through its chunk patches.
import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
export const LAYERS = ['plaster', 'brick', 'dirt', 'stone', 'concrete', 'wood', 'metal', 'alu', 'cloth', 'bark', 'reed', 'rug'];
const TILE = [2, 1.44, 2, 2.4, 2, .8, 1, 2, .28, 1, .8, 1];

const BIG = [0, 1, 2, 3, 4, 5, 6, 7, 11], SMALL = [8, 9, 10];            // cloth, bark and reed repeat over short distances: half size is enough

/** Streams the layers one by one straight into GPU arrays (colour + height RGBA8, normal RG8), so no full copy ever sits in memory. */
export async function loadLayers(ctx) {
  const S = ctx.settings.phone ? (ctx.settings.quality === 'low' ? 384 : 512) : { low: 512, medium: 768 }[ctx.settings.quality] || 1024, r = ctx.renderer, gl = r.getContext(), an = Math.min(ctx.settings.quality === 'low' ? 4 : 8, r.capabilities.getMaxAnisotropy()); let bytes = 0;
  const mk = (s, n, rg) => { const t = new THREE.DataArrayTexture(null, s, s, n); t.format = rg ? THREE.RGFormat : THREE.RGBAFormat; t.type = THREE.UnsignedByteType; t.colorSpace = rg ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = an; t.unpackAlignment = 1; t.source.dataReady = false; t.needsUpdate = true; r.initTexture(t); bytes += s * s * n * (rg ? 2 : 4) * 4 / 3; return t; };
  const T = { a: mk(S, BIG.length, 0), b: mk(S, BIG.length, 1), a2: mk(S >> 1, SMALL.length, 0), b2: mk(S >> 1, SMALL.length, 1) }; T.bytes = Math.round(bytes);
  const put = (t, layer, s, d, rg) => { const st = r.state, h = r.properties.get(t).__webglTexture; st.bindTexture(gl.TEXTURE_2D_ARRAY, h); for (const [k, v] of [[gl.UNPACK_FLIP_Y_WEBGL, false], [gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false], [gl.UNPACK_ALIGNMENT, 1]]) st.pixelStorei ? st.pixelStorei(k, v) : gl.pixelStorei(k, v); gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, layer, s, s, 1, rg ? gl.RG : gl.RGBA, gl.UNSIGNED_BYTE, d); };
  const get = async (f) => { const q = await fetch(assetUrl('sites/' + f)); if (!q.ok) throw new Error(f + ' ' + q.status); return q.blob(); }, bm = (b) => createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' });
  const blobs = await Promise.all(LAYERS.map((l) => Promise.all([get(l + '_c.webp'), get(l + '_n.webp')]))); const cv = document.createElement('canvas'); let g = null;
  for (const [L, s, ta, tb] of [[BIG, S, T.a, T.b], [SMALL, S >> 1, T.a2, T.b2]]) { const N = s * s, A = new Uint8Array(N * 4), B = new Uint8Array(N * 2); cv.width = s; cv.height = s * 4; g = cv.getContext('2d', { willReadFrequently: true }); g.imageSmoothingQuality = 'high';
    for (let k = 0; k < L.length; k++) { const c = await bm(blobs[L[k]][0]), m = await bm(blobs[L[k]][1]); g.drawImage(c, 0, 0, s, s); g.drawImage(m, 0, s, s, s * 3); c.close(); m.close(); blobs[L[k]] = null; const d = g.getImageData(0, 0, s, s * 4).data;
      for (let i = 0; i < N; i++) { const q = i * 4; A[q] = d[q]; A[q + 1] = d[q + 1]; A[q + 2] = d[q + 2]; A[q + 3] = d[q + 12 * N]; B[i * 2] = d[q + 4 * N]; B[i * 2 + 1] = d[q + 8 * N]; } put(ta, k, s, A, 0); put(tb, k, s, B, 1); } }
  cv.width = cv.height = 0; for (const t of [T.a, T.b, T.a2, T.b2]) { r.state.bindTexture(gl.TEXTURE_2D_ARRAY, r.properties.get(t).__webglTexture); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); } r.state.unbindTexture(); return T;
}

const SWAY = /* glsl */`
  uniform highp float atTime; uniform highp vec3 atWind; attribute vec4 aMat; attribute vec4 aTint;
  vec3 siteSway(vec3 p, mat4 mm) { float w = aTint.a; if (w <= 0.001) return p; highp vec3 q = (mm * vec4(p, 1.0)).xyz; float v = length(atWind.xz), k = w * w; vec3 d = vec3(atWind.x, 0.0, atWind.z) / max(v, 0.01);
    float a = sin(atTime * 1.35 + q.x * 0.55 + q.z * 0.43) * 0.6 + sin(atTime * 2.9 + q.x * 1.7 - q.z * 1.3) * 0.3 + sin(atTime * 6.1 + q.x * 5.0 + q.y * 4.0) * 0.12; float s = min(1.4, 0.18 + v * 0.13);
    vec3 off = d * (a * 0.30 + 0.16) * s * k; off.y += (sin(atTime * 2.3 + q.x * 2.1 + q.z) * 0.10 - 0.05 * a) * s * k; return p + transpose(mat3(mm)) * off; }
`;
export function siteDepthMaterial() { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.name = 'siteDepth'; m.side = THREE.DoubleSide; m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY).replace('#include <begin_vertex>', 'vec3 transformed = siteSway(position, modelMatrix); vCut = (aMat.x == 34.0 || aMat.x == 2.0) ? aMat.y : 0.0;').replace('void main() {', 'varying float vCut;\nvoid main() {'); s.fragmentShader = s.fragmentShader.replace('void main() {', 'varying float vCut;\nvoid main() { if (vCut > 1.0) discard;'); }; m.customProgramCacheKey = () => 'siteDepth3'; return m; }

export function siteMaterial(ctx, T) {
  const low = ctx.settings.quality === 'low', m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .95, metalness: 0 }); m.name = 'site'; m.shadowSide = THREE.DoubleSide; const U = { tSA: { value: T.a }, tSB: { value: T.b }, tSC: { value: T.a2 }, tSD: { value: T.b2 } }; m.userData.uniforms = U; if (low) m.defines = { ...m.defines, SITE_LOW: 1 };
  m.customProgramCacheKey = () => 'site13' + (low ? 'L' : '');
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY + 'flat varying int vLay; varying vec3 vLp, vLn, vTint; varying vec2 vSuv; varying vec3 vMk;\n#ifdef USE_INSTANCING\nflat varying mat3 vIm;\n#endif')
      .replace('#include <begin_vertex>', 'vec3 transformed = siteSway(position, modelMatrix); vLay = int(aMat.x + 0.5); vLp = position; vLn = normal; vTint = aTint.rgb * 2.0; vSuv = uv; vMk = aMat.yzw / 255.0;\n#ifdef USE_INSTANCING\nvIm = mat3(instanceMatrix);\n#endif');
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', /* glsl */`
      flat varying int vLay; varying vec3 vLp, vLn, vTint; varying vec2 vSuv; varying vec3 vMk; uniform mat3 normalMatrix;
      #ifdef USE_INSTANCING
      flat varying mat3 vIm;
      #endif
      uniform highp sampler2DArray tSA, tSB, tSC, tSD;
      vec4 siTA(highp vec2 u, int L, highp vec2 dx, highp vec2 dy) { return L >= 8 && L < 11 ? textureGrad(tSC, vec3(u, float(L - 8)), dx, dy) : textureGrad(tSA, vec3(u, float(L == 11 ? 8 : L)), dx, dy); }
      vec2 siTB(highp vec2 u, int L, highp vec2 dx, highp vec2 dy) { return (L >= 8 && L < 11 ? textureGrad(tSD, vec3(u, float(L - 8)), dx, dy) : textureGrad(tSB, vec3(u, float(L == 11 ? 8 : L)), dx, dy)).xy * 2.0 - 1.0; }
      const float SITE_TILE[12] = float[12](${TILE.map((v) => (1 / v).toFixed(5)).join(', ')});
      const float SITE_ALB[12] = float[12](0.74, 0.76, 0.80, 0.62, 0.66, 0.80, 0.95, 0.60, 0.74, 0.74, 0.78, 0.85); // sunlit walls get three times the light of the ground
      vec3 siN; float siR, siM, siAO;
      struct Srf { vec4 c; vec3 p; };                                     // colour + height, normal offset in local space
      Srf siTri(int L, highp vec3 P, highp vec3 dx, highp vec3 dy, vec3 n, float dk) {
        float k = SITE_TILE[L]; vec3 w = abs(n); w = w * w * w; w *= w; w /= w.x + w.y + w.z; w = max(w - 0.06, 0.0); w /= w.x + w.y + w.z; Srf r; r.c = vec4(0.0); r.p = vec3(0.0); P *= k; dx *= k; dy *= k;
        if (w.x > 0.0) { highp vec2 u = P.zy + 0.37; vec2 t = siTB(u, L, dx.zy, dy.zy); if (dk > 0.0) t += dk * siTB(u * 5.3, L, dx.zy * 5.3, dy.zy * 5.3); r.c += w.x * siTA(u, L, dx.zy, dy.zy); r.p += w.x * vec3(0.0, t.y, t.x); }
        if (w.y > 0.0) { highp vec2 u = P.xz + 0.11; vec2 t = siTB(u, L, dx.xz, dy.xz); if (dk > 0.0) t += dk * siTB(u * 5.3, L, dx.xz * 5.3, dy.xz * 5.3); r.c += w.y * siTA(u, L, dx.xz, dy.xz); r.p += w.y * vec3(t.x, 0.0, t.y); }
        if (w.z > 0.0) { highp vec2 u = P.xy; vec2 t = siTB(u, L, dx.xy, dy.xy); if (dk > 0.0) t += dk * siTB(u * 5.3, L, dx.xy * 5.3, dy.xy * 5.3); r.c += w.z * siTA(u, L, dx.xy, dy.xy); r.p += w.z * vec3(t.x, t.y, 0.0); }
        return r; }`)
    .replace('#include <map_fragment>', /* glsl */`{
      int L = vLay; bool tri = L >= 32; if (tri) L -= 32; vec3 n = normalize(vLn); highp vec3 dx = dFdx(vLp), dy = dFdy(vLp); highp vec2 ux = dFdx(vSuv), uy = dFdy(vSuv);
      float foot = max(length(dx), length(dy)); float dk = 0.55 * (1.0 - smoothstep(0.0009, 0.0034, foot)); Srf a; float rough = 0.94, metal = 0.0;
      #ifdef SITE_LOW
        dk = 0.0;
      #endif
      if (tri) a = siTri(L, vLp, dx, dy, n, dk);
      else { a.c = siTA(vSuv, L, ux, uy); vec2 t = siTB(vSuv, L, ux, uy); vec3 q1 = cross(dy, n), q0 = cross(n, dx), Tn = q1 * ux.x + q0 * uy.x, Bn = q1 * ux.y + q0 * uy.y; float sc = 1.0 / sqrt(max(max(dot(Tn, Tn), dot(Bn, Bn)), 1e-20)); a.p = (Tn * t.x + Bn * t.y) * sc; }
      vec3 alb = a.c.rgb; vec3 Mk = clamp(vMk, 0.0, 1.0); float h = a.c.a, ao = clamp(vMk.z, 0.0, 1.0);
      if (L == 0 && Mk.x > 0.02) {                                       // plaster broken away: brick below, sharp crumbling edge
        Srf b = siTri(1, vLp, dx, dy, n, dk); float e = Mk.x + (0.5 - h) * 0.30 + (b.c.a - 0.5) * 0.10; float wd = max(0.035, fwidth(vMk.x) * 1.5); float k = smoothstep(0.5 - wd, 0.5 + wd, e); float lip = smoothstep(0.30, 0.5, e) * (1.0 - k), sh = k * (1.0 - smoothstep(0.52, 0.80, e));
        alb = mix(alb * (1.0 + 0.10 * lip), b.c.rgb * (1.0 - 0.38 * sh), k); a.p = mix(a.p, b.p, k); h = mix(h, b.c.a, k); ao *= 1.0 - 0.30 * sh; }
      else if (L != 0 && L != 2 && Mk.x > 0.02) alb *= 1.0 - 0.35 * Mk.x;
      alb *= clamp(vTint, 0.0, 2.0) * SITE_ALB[L];
      if (L == 2 && Mk.x > 0.01) { highp vec2 gp = foot < 0.004 ? floor(vLp.xz * 160.0) : gl_FragCoord.xy; highp vec3 g3 = fract(gp.xyx * 0.1031); g3 += dot(g3, g3.yzx + 33.33); float gr = fract((g3.x + g3.y) * g3.z); if (Mk.x > gr * 0.75 + h * 0.3 + 0.02) discard; } // drifted sand thins out in grains
      if (L == 6) { float sat = (alb.r - alb.b) / max(alb.r, 0.02); float ru = smoothstep(0.34, 0.50, sat); rough = mix(0.52, 0.92, ru); metal = 0.12 * (1.0 - ru); }
      else if (L == 7) { float sat = (alb.r - alb.b) / max(alb.r, 0.02); float ba = 1.0 - smoothstep(0.09, 0.20, sat); rough = mix(0.78, 0.44, ba); metal = 0.62 * ba; }
      else if (L == 5) rough = 0.86; else if (L == 8 || L == 11) rough = 1.0;
      vec3 N = n + a.p * (L == 8 ? 0.8 : L == 4 ? 0.55 : L == 0 ? 0.85 : 1.0); float du = Mk.y;
      if (du > 0.01) { float up = 0.5 + 0.5 * n.y; float k = smoothstep(0.34, 0.80, du + (0.5 - h) * 0.55 * (1.0 - du * 0.7) + (up - 0.6) * 0.15); vec3 sand = vec3(0.455, 0.343, 0.239) * mix(0.80, 1.0, up) * (0.86 + 0.28 * h); alb = mix(alb, sand, k * 0.94); N = mix(N, n + a.p * 0.45, k); rough = mix(rough, 1.0, k); metal *= 1.0 - k; ao = mix(ao, sqrt(ao), 0.35 * k); }
      diffuseColor.rgb *= min(alb, vec3(0.80)); 
      #ifdef USE_INSTANCING
      N = vIm * N;
      #endif
      siN = normalize(normalMatrix * N); siR = rough; siM = metal; siAO = ao * mix(0.80, 1.0, smoothstep(0.1, 0.5, h)); }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = siR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = siM;').replace('#include <normal_fragment_maps>', 'normal = siN;')
    .replace('#include <aomap_fragment>', 'float siE = 0.34 + 0.66 * siAO, siI = 1.0 - smoothstep(0.12, 0.74, siAO); vec3 siO = vec3(siE); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, atSH[0] * vec3(1.10, 0.99, 0.87) * diffuseColor.rgb * (0.86 + 0.14 * dot(normalize(vLn), vec3(0.0, 1.0, 0.0))), 0.85 * siI); reflectedLight.indirectDiffuse *= 1.0 + 0.35 * siI; reflectedLight.indirectDiffuse *= siO; reflectedLight.indirectSpecular *= siAO * siAO; reflectedLight.directSpecular *= smoothstep(0.0, 0.4, siAO);'); };
  return m;
}
