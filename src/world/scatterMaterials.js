// Materials for instanced stones, sculpted rocks, plants and their distant cards. All are MeshStandardMaterial so light, shadow and haze match.
import * as THREE from 'three';
import { INST_GLSL } from './instancing.js';
import { atmosUniforms } from './atmos.js';
import { mode } from '../core/mode.js';
const OWN = mode.look.scatter, KEY = OWN ? 'd' : '';   // colours of stones, rocks and plants of a mode with its own light

const XF_N = `vec3 objectNormal = normalize(qrot(iB, normal / iC.xyz));`;
const XF_P = `vec3 transformed = qrot(iB, position * iC.xyz) + iA.xyz;`;
const patchV = (s, n, p, pre = '') => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + INST_GLSL + pre).replace('#include <beginnormal_vertex>', n).replace('#include <begin_vertex>', p); };

export function stoneMaterial(tex, detail) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.92, metalness: 0 }); const U = { tGrain: { value: tex.grain }, tNoise: { value: tex.noise } }; m.name = 'stone'; m.customProgramCacheKey = () => KEY + 'stone' + detail;
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    patchV(s, XF_N, XF_P + ' vOb = position; vSd = vec4(aAo, iC.w, iA.w, iC.x);', 'attribute float aAo; varying vec3 vOb; varying highp vec4 vSd;\n');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vOb; varying highp vec4 vSd; uniform sampler2D tGrain, tNoise; vec3 oNb; float oH, oRo;')
      .replace('#include <map_fragment>', /* glsl */`
      { float k = fract(vSd.y * 7.31), k2 = fract(vSd.y * 13.7); vec3 c = k < 0.40 ? vec3(0.235, 0.165, 0.112) : k < 0.72 ? vec3(0.160, 0.118, 0.090) : k < 0.86 ? vec3(0.400, 0.300, 0.200) : vec3(0.130, 0.108, 0.094);
        vec4 a = texture2D(tNoise, vOb.xy * 0.23 + k), b = texture2D(tNoise, vOb.zy * 0.31 + k2); vec4 g1 = texture2D(tGrain, vOb.xz * 0.45 + k), g2 = texture2D(tGrain, vOb.zy * 0.40 + k2);
        c *= 0.72 + 0.62 * a.r * b.g * 2.0; c *= 0.85 + 0.30 * k2; c *= 0.72 + 0.56 * g1.b;
        vec3 wn = normalize(transformNormalByInverseViewMatrix(vNormal, viewMatrix)); float h = (vLrWp.y - vSd.z) / max(vSd.w, 0.02);
        float dust = clamp(smoothstep(0.62, 0.98, wn.y) * 0.25 + (1.0 - smoothstep(-0.05, 0.25, h)) * 0.70, 0.0, 0.85) * (0.6 + 0.8 * a.a); c = mix(c, ${OWN?.dust || 'vec3(0.50, 0.37, 0.238)'}, clamp(dust, 0.0, 0.9)); diffuseColor.rgb = c${OWN ? ` * ${OWN.stone}` : ''}; oRo = mix(0.70 + 0.22 * g1.b, 0.96, clamp(dust, 0.0, 1.0));
        oNb = vec3(g1.xy + g2.xy - 1.0, g2.x - g1.y) * ${detail ? '0.55' : '0.25'}; oH = smoothstep(-0.12, 0.42, h); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = oRo;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(oNb, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'float sAo = mix(0.35, 1.0, oH) * (0.4 + 0.6 * vSd.x); reflectedLight.indirectDiffuse *= sAo; reflectedLight.indirectSpecular *= sAo;'); };
  return m;
}
export function rockMaterial(tex) { // sculpted sandstone: baked object-space normal + close-up grain, wind-blown sand on ledges and at the foot
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }); const U = { tRC: { value: tex.rockC }, tRN: { value: tex.rockN }, tGrain: { value: tex.grain }, tGN: { value: tex.gravelN }, tNoise: { value: tex.noise } }; m.name = 'rock'; m.customProgramCacheKey = () => KEY + 'rock';
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    patchV(s, XF_N, XF_P + ' vRu = uv; vQ = iB; vIS = vec4(iC.xyz, iC.w); vGy = iA.w;', 'varying vec2 vRu; varying vec4 vQ; varying vec4 vIS; varying highp float vGy;\n');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec2 vRu; varying vec4 vQ; varying vec4 vIS; varying highp float vGy; uniform sampler2D tRC, tRN, tGrain, tGN, tNoise; vec3 rkN; float rkA, rkR;
      vec3 qr(vec4 q, vec3 v){ return v + 2.0 * cross(q.xyz, cross(q.xyz, v) + q.w * v); }`)
      .replace('#include <map_fragment>', /* glsl */`
      { vec4 c = texture2D(tRC, vRu); vec3 n = texture2D(tRN, vRu).xyz * 2.0 - 1.0; n = normalize(qr(normalize(vQ), normalize(n) / vIS.xyz)); highp vec3 p = vLrWp; float k = fract(vIS.w * 5.13);
        vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; float foot = length(fwidth(p)); float nr = 1.0 - smoothstep(0.004, 0.022, foot), fr = 1.0 - smoothstep(0.02, 0.10, foot);
        vec4 gx = texture2D(tGrain, p.zy * 0.62), gy = texture2D(tGrain, p.xz * 0.62), gz = texture2D(tGrain, p.xy * 0.62); vec3 q = gx.xyz * w.x + gy.xyz * w.y + gz.xyz * w.z - 0.5;
        vec3 gg = texture2D(tGN, p.zy * 0.33).xyz * w.x + texture2D(tGN, p.xy * 0.33).xyz * w.z + vec3(0.5, 0.5, 1.0) * w.y;
        n = normalize(n + vec3(q.x * (1.0 - w.x), q.y, q.x * (1.0 - w.z)) * 0.95 * nr + vec3(gg.x - 0.5, gg.y - 0.5, gg.x - 0.5) * 0.55 * fr * (1.0 - w.y));
        vec4 big = texture2D(tNoise, p.xz / 23.0 + p.y / 31.0); c.rgb *= vec3(0.50, 0.485, 0.53) * (0.80 + 0.40 * k) * (0.66 + 0.68 * big.g) * mix(vec3(1.0), vec3(1.05, 0.96, 0.88), fract(vIS.w * 9.7)); c.rgb *= 1.0 + q.z * 0.8 * nr; vec4 nz = texture2D(tNoise, p.xz / 5.3 + p.y * 0.13);
        float h = p.y - vGy; float dust = smoothstep(0.80, 0.97, n.y + 0.22 * (nz.r - 0.5)) * 0.42; float foot2 = (1.0 - smoothstep(0.02, 0.38 + 0.5 * nz.g, h)) * 0.80; dust = max(dust, foot2);
        c.rgb = mix(c.rgb${OWN ? ` * ${OWN.rock}` : ''}, ${OWN?.rockDust || 'vec3(0.500, 0.368, 0.236) * (0.92 + 0.16'} * nz.b), dust); diffuseColor.rgb = c.rgb; rkN = n; rkR = mix(${OWN?.rough?.[0] || '0.74'} + 0.20 * q.z + 0.10 * nz.b, ${OWN?.rough?.[1] || '0.97'}, dust); rkA = c.a * mix(0.42, 1.0, smoothstep(-0.1, 0.7, h)); }`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(rkR, 0.55, 1.0);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(rkN, 0.0)).xyz);')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= rkA; reflectedLight.indirectSpecular *= rkA; reflectedLight.directDiffuse *= mix(0.72, 1.0, smoothstep(0.35, 0.8, rkA));'); };
  return m;
}
export function solidDepth() { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.customProgramCacheKey = () => 'instDepth'; m.onBeforeCompile = (s) => patchV(s, '', XF_P); return m; }

// ---- plants. mode: 'lit' | 'depth' | 'bake'
const RIB = (mode, msaa, blend) => `
  vec3 ctr = qrot(iB, position * iC.xyz) + iA.xyz; vec3 tdir = qrot(iB, aDir); float sc = iC.x;
  { float ph = dot(iA.xz, vec2(0.7, 1.3)) + fract(iC.w) * 6.0, sp = length(atWind.xz); vec2 wd = atWind.xz / max(sp, 0.1); float gust = 0.55 + 0.45 * sin(atTime * 0.9 - dot(iA.xz, wd) * 0.12);
    float f = aRib.z * aRib.z, a = f * sc * sp * 0.0085 * gust; ctr.xz += wd * a * (1.2 + sin(atTime * 3.1 + ph + position.y * 3.0)) + vec2(-wd.y, wd.x) * a * 0.6 * sin(atTime * 4.3 + ph * 1.7 + position.x * 5.0); ctr.y -= a * 0.35; }
  ${mode === 'lit' ? 'vec3 vdir = ctr - atCamPos; float dist = length(vdir); vdir /= max(dist, 1e-4); float pw = dist * 2.0 * atNearFar.z / atRes.y;' : `vec3 vdir = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]); float pw = ${mode === 'bake' ? '0.010' : '2.0 / (projectionMatrix[1][1] * 2048.0)'};`}
  vec3 side = cross(tdir, vdir); float sl = length(side); side = sl > 1e-3 ? side / sl : vec3(1.0, 0.0, 0.0);
  float w = aRib.y * sc, hw = max(w, pw * ${mode === 'depth' ? '0.75' : blend ? '0.65' : msaa ? '0.40' : '0.50'}); vec3 transformed = ctr + side * aRib.x * hw;`;
export function plantMaterial(mode, msaa, blend = false) { // blend: alpha-blended thin wires
  const thin = msaa || blend;
  const m = mode === 'lit' ? new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, vertexColors: true }) : mode === 'bake' ? new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, vertexColors: true, fog: false }) : new THREE.MeshDepthMaterial({ side: THREE.DoubleSide });
  m.name = 'plant'; if (blend) { m.transparent = true; m.depthWrite = false; } else if (mode === 'lit' && msaa) m.alphaToCoverage = true; m.customProgramCacheKey = () => KEY + 'plant' + mode + (msaa ? 1 : 0) + (blend ? 'b' : '');
  m.onBeforeCompile = (s) => { for (const k of ['atTime', 'atWind', 'atCamPos', 'atNearFar', 'atRes']) s.uniforms[k] = atmosUniforms[k];
    const pre = 'attribute vec3 aDir; attribute vec4 aRib; varying vec2 vCv; varying float vRn; uniform highp float atTime; uniform highp vec3 atWind; uniform highp vec3 atCamPos; uniform highp vec4 atNearFar; uniform highp vec2 atRes;\n';
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + INST_GLSL + pre);
    const N = mode === 'lit' ? 'vec3 cyl = normalize(side * aRib.x * 0.9 - vdir * 0.55); vec3 objectNormal = normalize(mix(qrot(iB, normal), cyl, 0.45));' : '';
    const all = RIB(mode, msaa, blend) + ' vCv = vec2(clamp(w / hw, 0.0, 1.0), aRib.w); vRn = fract(iC.w);\n' + N;
    s.vertexShader = mode === 'lit' ? s.vertexShader.replace('#include <beginnormal_vertex>', all).replace('#include <begin_vertex>', '') : s.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace('#include <begin_vertex>', all);
    if (mode === 'depth') { s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCv; varying float vRn;'); return; }
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCv; varying float vRn;')
      .replace('#include <map_fragment>', mode === 'bake' ? 'diffuseColor.rgb *= 1.0;' : `diffuseColor.rgb *= mix(${OWN?.plant || 'vec3(0.82, 0.80, 0.76), vec3(1.22, 1.10, 0.95)'}, vRn); ${thin ? 'diffuseColor.a = vCv.x;' : ''}`);
    if (mode === 'bake') s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', 'gl_FragColor = vec4(diffuseColor.rgb * (0.45 + 0.55 * vCv.y), 1.0);');
    else s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (viewMatrix * vec4(atSunDir, 0.0)).xyz * 0.55); nonPerturbedNormal = normal;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= vCv.y; reflectedLight.directDiffuse *= 0.30 + 0.70 * vCv.y; reflectedLight.directSpecular *= 0.2; reflectedLight.indirectSpecular *= 0.2;'); };
  return m;
}
export function cardMaterial(atlas, sizes, rows, msaa) { // distant plants: yaw-facing card from an atlas baked at boot
  const n = sizes.length, m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide }); const U = { tCard: { value: atlas }, uCS: { value: sizes } }; m.name = 'plantCard'; if (msaa) m.alphaToCoverage = true; m.customProgramCacheKey = () => KEY + 'card' + n + (msaa ? 1 : 0);
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U, { atCamPos: atmosUniforms.atCamPos });
    patchV(s, `vec2 tc = iA.xz - atCamPos.xz; tc /= max(length(tc), 1e-3); vec3 sd = vec3(-tc.y, 0.0, tc.x); float fl = fract(iC.w * 3.7) < 0.5 ? -1.0 : 1.0; float vi = floor(iC.w + 0.001); vec2 wh = uCS[int(vi)];
      vec3 transformed = iA.xyz + sd * position.x * wh.x * iC.x + vec3(0.0, position.y * wh.y * iC.y, 0.0); vec3 objectNormal = normalize(sd * position.x * 0.9 + vec3(-tc.x, 0.0, -tc.y) * 0.55 + vec3(0.0, 0.25 + 0.6 * position.y, 0.0)); vCu = vec2((vi + 0.5 + position.x * fl * 0.485) / ${n}.0, (0.01 + position.y * 0.98 + floor(fract(iC.w * 5.3) * ${rows}.0)) / ${rows}.0); vRn = fract(iC.w);`, '', `uniform highp vec3 atCamPos; uniform vec2 uCS[${n}]; varying vec2 vCu; varying float vRn;\n`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vCu; varying float vRn; uniform sampler2D tCard;')
      .replace('#include <map_fragment>', `vec4 cc = texture2D(tCard, vCu); float ca = clamp(cc.a * 1.18, 0.0, 1.0); if (ca < 0.06) discard; diffuseColor.rgb = cc.rgb / max(cc.a, 0.05) * mix(${OWN?.plant || 'vec3(0.82, 0.80, 0.76), vec3(1.22, 1.10, 0.95)'}, vRn); ${msaa ? 'diffuseColor.a = ca;' : 'if (ca < 0.4) discard;'}`).replace('#include <normal_fragment_maps>', 'normal = normalize(normalize(vNormal) + (viewMatrix * vec4(atSunDir, 0.0)).xyz * 0.55); nonPerturbedNormal = normal;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.65; reflectedLight.directDiffuse *= 0.62; reflectedLight.indirectSpecular *= 0.0; reflectedLight.directSpecular *= 0.0;'); };
  return m;
}
