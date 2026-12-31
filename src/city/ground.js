// The ground of the city: asphalt, setts, paving slabs and yards by a baked plan (tools/city/bake.mjs), worn, damp, with puddles; grass and earth outside.
import * as THREE from 'three';
import { mode } from '../core/mode.js';
import { courses } from '../sites/repeat.js';
const NIGHT = mode.look.night;
export const layers = { tSA: { value: null }, tSB: { value: null } };          // the surfaces of the houses; sites/render.js hands them over
export function cityGround(ctx, tex) {
  const low = ctx.settings.quality === 'low', m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); m.name = 'ground'; m.defines = { ...m.defines, LR_SHADOW_NO_OFFSET: 1 }; if (low) m.defines.GROUND_LOW = 1;
  const U = { ...layers, tPlan: { value: tex.plan }, tShade: { value: tex.shade }, tNoise: { value: tex.noise }, tGC: { value: tex.gravelC }, tGN: { value: tex.gravelN } }; m.userData.uniforms = U; m.customProgramCacheKey = () => 'cityGround2' + (low ? 'L' : '');
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', /* glsl */`uniform highp sampler2DArray tSA, tSB; uniform sampler2D tPlan, tShade, tNoise, tGC, tGN; vec3 cgN; float cgR, cgA, cgS;
      ${courses('cobble')}
      void lay(int L, highp vec2 u, highp vec2 dx, highp vec2 dy, float w, inout vec4 C, inout vec2 S) { if (w < 0.004) return; vec4 c = textureGrad(tSA, vec3(u, float(L)), dx, dy); vec2 t = textureGrad(tSB, vec3(u, float(L)), dx, dy).xy * 2.0 - 1.0; C += w * c; S += w * t; }`)
    .replace('#include <map_fragment>', /* glsl */`{
      highp vec2 p = vLrWp.xz, dx = dFdx(p), dy = dFdy(p); vec3 base = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); highp vec2 u = (p - vec2(-440.0, -800.0)) / 880.0; vec3 M = vec3(1.0); vec2 Q = vec2(0.0, 1.0); if (all(greaterThan(u, vec2(0.0))) && all(lessThan(u, vec2(1.0)))) { M = textureLod(tPlan, u, 0.0).rgb; Q = textureLod(tShade, u, 0.0).rg; }
      float dc = (M.r * 255.0 - 128.0) / 16.0, dp = (M.g * 255.0 - 128.0) / 16.0, k = M.b; vec4 n1 = texture2D(tNoise, p / 47.0), n2 = texture2D(tNoise, mat2(0.8, 0.6, -0.6, 0.8) * p / 11.3), n3 = texture2D(tNoise, p.yx / 3.1 + 0.4 + (n1.gb - 0.5) * 1.6 + (n2.ar - 0.5) * 0.3);
      float road = 1.0 - smoothstep(-0.03, 0.05, dc), pave = (1.0 - road) * (1.0 - smoothstep(-0.05, 0.20, dp)), rest = 1.0 - road - pave, cob = road * smoothstep(0.5, 0.6, k) * (1.0 - smoothstep(0.8, 0.9, k)); float asph = road - cob, green = rest * smoothstep(0.85, 0.95, k), yard = rest - green;
      vec4 C = vec4(0.0); vec2 S = vec2(0.0); float mend = smoothstep(0.60, 0.63, n1.g * 0.7 + n2.r * 0.3); // mended strips of asphalt, setts showing through where it is worn off
      float bare = asph * smoothstep(0.60, 0.66, n1.r * 0.55 + n2.g * 0.45 + 0.05 * n3.r); lay(11, p / 3.0 + (n1.ab - 0.5) * 1.5 + (n2.rg - 0.5) * 0.10, dx / 3.0, dy / 3.0, asph - bare, C, S); lay(17, rpCourse_cobble(p / 2.0), dx / 2.0, dy / 2.0, cob + bare, C, S); lay(15, p / 1.8, dx / 1.8, dy / 1.8, pave, C, S);
      float dirt = yard * smoothstep(0.35, 0.60, n1.b * 0.5 + n2.a * 0.5); lay(17, rpCourse_cobble(p.yx / 2.0), dx.yx / 2.0, dy.yx / 2.0, yard - dirt, C, S); lay(2, p / 2.0 + (n2.ba - 0.5) * 0.9, dx / 2.0, dy / 2.0, dirt + green, C, S);
      vec3 alb = C.rgb; float h = C.a; alb *= mix(1.0, 0.78, asph * mend); 
      alb = mix(alb, alb * mix(vec3(0.46, 0.50, 0.27), vec3(0.66, 0.58, 0.36), smoothstep(0.35, 0.65, n1.a * 0.5 + n2.b * 0.5)) * (0.7 + 0.6 * n3.g), green); alb = mix(alb, alb * vec3(0.55, 0.52, 0.48), dirt);
      alb *= 0.80 + 0.40 * n2.b; float dust = smoothstep(0.45, 0.75, n1.a * 0.5 + n2.g * 0.35 + 0.35 * (1.0 - smoothstep(0.0, 0.9, abs(dc))) + 0.15 * n3.b) * (1.0 - green); alb = mix(alb, vec3(0.235, 0.205, 0.165), dust * 0.42);
      float wet = smoothstep(0.50, 0.72, n1.g * 0.6 + n2.b * 0.4) * (1.0 - green * 0.7), low_ = n2.r * 0.62 + n1.b * 0.38 + 0.10 * (1.0 - smoothstep(0.0, 1.6, abs(dc + 0.5))) - 0.10 * h; float fp = max(length(dx), length(dy)), pud = smoothstep(${NIGHT ? '0.560, 0.585' : '0.605, 0.63'} + fp * 0.6, low_) * (1.0 - 0.75 * smoothstep(0.08, 0.6, fp)) * (1.0 - rest) * (1.0 - smoothstep(0.0, 0.04, length(base.xz) - 0.04)); 
      alb *= 1.0 - 0.32 * wet; cgR = mix(mix(${NIGHT ? '0.72, 0.34' : '0.95, 0.66'}, wet), 0.045, pud); alb = mix(alb, alb * 0.42, pud); S *= 1.0 - 0.96 * pud; cgN = normalize(base + vec3(S.x, 0.0, S.y) * 0.9); cgA = mix(0.42, 1.0, Q.g) * mix(0.72, 1.0, smoothstep(0.0, 0.5, h)); cgS = lrOver(Q.r);
      alb *= mix(1.0, 0.70, pave)${NIGHT ? ' * 0.40' : ''}; diffuseColor.rgb = clamp(alb, vec3(0.0), vec3(0.8)); }`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cgR;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(cgN, 0.0)).xyz);')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= cgA; reflectedLight.indirectSpecular *= cgA;').replace('void main() {', '#define LR_SUN_VIS cgS\nvoid main() {'); };
  return m;
}
