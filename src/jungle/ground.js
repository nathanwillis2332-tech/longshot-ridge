// The ground of the jungle: leaf litter, grass, trodden earth, mud and mossy rock by a baked plan (tools/jungle/bake.mjs); under the crowns the sky and, far off, the sun are baked too.
import * as THREE from 'three';
import { layers } from '../city/ground.js';
import { mode } from '../core/mode.js';
export function jungleGround(ctx, tex) {
  const low = ctx.settings.quality === 'low', lean = low || ctx.settings.phone, m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); m.name = 'ground'; m.defines = { ...m.defines, LR_SHADOW_NO_OFFSET: 1 }; if (lean) m.defines.GROUND_LEAN = 1;
  const U = { ...layers, tPlan: { value: tex.plan }, tShade: { value: tex.shade }, tNoise: { value: tex.noise } }; m.userData.uniforms = U; m.customProgramCacheKey = () => 'jungleGround2' + (lean ? 'L' : '');
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', /* glsl */`uniform highp sampler2DArray tSA, tSB; uniform sampler2D tPlan, tShade, tNoise; vec3 cgN; float cgR, cgA, cgS;
      struct Gr { vec4 c; vec2 n; };
      Gr gro(int L, highp vec2 u, highp vec2 dx, highp vec2 dy) { Gr g; g.c = textureGrad(tSA, vec3(u, float(L)), dx, dy); g.n = textureGrad(tSB, vec3(u, float(L)), dx, dy).xy * 2.0 - 1.0; return g; }
      void over(inout Gr a, Gr b, float w, float soft) { float k = smoothstep(0.5 - soft, 0.5 + soft, w + (b.c.a - a.c.a) * 0.38 * (1.0 - abs(w * 2.0 - 1.0))); a.c = mix(a.c, b.c, k); a.n = mix(a.n, b.n, k); }   // the higher grain wins at the seam`)
    .replace('#include <map_fragment>', /* glsl */`{
      highp vec2 p = vLrWp.xz, dx = dFdx(p), dy = dFdy(p); vec3 base = normalize((vec4(normalize(vNormal), 0.0) * viewMatrix).xyz); highp vec2 u = (p - vec2(-440.0, -800.0)) / 880.0; vec3 M = vec3(0.0, 0.2, 0.0); vec2 Q = vec2(0.0, 1.0); float inn = 0.0;
      { vec2 e = min(u, 1.0 - u); inn = smoothstep(0.0, 0.012, min(e.x, e.y)); if (inn > 0.0) { M = mix(M, textureLod(tPlan, u, 0.0).rgb, inn); Q = mix(Q, textureLod(tShade, u, 0.0).rg, inn); } }
      float foot = max(length(dx), length(dy)), D = length(vLrWp - atCamPos); vec4 n1 = texture2D(tNoise, p / 41.0), n2 = texture2D(tNoise, mat2(0.8, 0.6, -0.6, 0.8) * p / 9.7), n3 = texture2D(tNoise, p.yx / 2.9 + 0.4);
      float far = smoothstep(0.02, 0.12, foot); mat2 R = mat2(0.6, 0.8, -0.8, 0.6);
      highp vec2 q = p / 2.3; Gr g = gro(9, q, dx / 2.3, dy / 2.3);
      #ifndef GROUND_LEAN
      { highp vec2 q2 = R * p / 3.7; Gr b = gro(9, q2, R * dx / 3.7, R * dy / 3.7); over(g, b, smoothstep(0.35, 0.65, n1.r), 0.25); }
      #endif
      float grass = clamp(M.g * 1.25 + (n2.g - 0.5) * 0.75 * smoothstep(0.02, 0.3, M.g), 0.0, 1.0), earth = clamp(M.r * 1.15 + (n2.r - 0.5) * 0.5 * smoothstep(0.05, 0.3, M.r), 0.0, 1.0), wet = clamp(M.b + (n2.b - 0.5) * 0.35 * smoothstep(0.02, 0.2, M.b), 0.0, 1.0), rock = smoothstep(0.80, 0.66, base.y + (n2.a - 0.5) * 0.10);
      if (grass > 0.02) over(g, gro(11, p / 2.0, dx / 2.0, dy / 2.0), grass, 0.22);
      if (earth > 0.02) over(g, gro(16, R * p / 2.4, R * dx / 2.4, R * dy / 2.4), earth, 0.20);
      if (wet > 0.02) over(g, gro(10, p / 1.9, dx / 1.9, dy / 1.9), wet, 0.24);
      if (rock > 0.02) { highp vec3 P = vLrWp; vec3 w = abs(base); w = w * w * w; w /= w.x + w.y + w.z; Gr a = gro(12, P.zy / 3.0, dFdx(P.zy) / 3.0, dFdy(P.zy) / 3.0), b = gro(12, P.xy / 3.0, dFdx(P.xy) / 3.0, dFdy(P.xy) / 3.0); a.c = mix(a.c, b.c, w.z / max(w.x + w.z, 1e-3)); a.n = mix(a.n, b.n, w.z / max(w.x + w.z, 1e-3)); Gr c = gro(12, P.zy / 8.3 + 0.3, dFdx(P.zy) / 8.3, dFdy(P.zy) / 8.3), d = gro(12, P.xy / 8.3 + 0.6, dFdx(P.xy) / 8.3, dFdy(P.xy) / 8.3); c.c = mix(c.c, d.c, w.z / max(w.x + w.z, 1e-3)); c.n = mix(c.n, d.n, w.z / max(w.x + w.z, 1e-3)); float mk = texture2D(tNoise, vec2(P.x + P.z, P.y * 0.7) / 23.0).g; over(a, c, smoothstep(0.38, 0.62, mk), 0.25);
        float run = texture2D(tNoise, vec2((P.x + P.z * 0.7) / 7.0, P.y / 46.0)).r, st = texture2D(tNoise, vec2((P.x + P.z) / 60.0, P.y / 5.5)).b; a.c.rgb *= (0.62 + 0.75 * mk) * (0.70 + 0.60 * smoothstep(0.40, 0.60, st)); a.c.rgb = mix(a.c.rgb, a.c.rgb * vec3(0.42, 0.50, 0.30), smoothstep(0.52, 0.68, run)); a.c.rgb = mix(a.c.rgb, vec3(0.050, 0.075, 0.020) * (0.6 + 0.9 * mk), 0.75 * smoothstep(0.50, 0.70, texture2D(tNoise, vec2(P.x - P.z, P.y * 1.3) / 13.0).a + 0.35 * (base.y - 0.45))); over(g, a, rock, 0.20); }
      vec3 alb = g.c.rgb; float h = g.c.a; alb *= 0.76 + 0.48 * n2.b; alb = mix(alb, alb * vec3(0.72, 1.05, 0.50), 0.55 * smoothstep(0.52, 0.72, n1.b * 0.6 + n2.a * 0.4) * (1.0 - earth) * (1.0 - wet));   // moss and seedlings
      alb = mix(alb, alb * mix(vec3(1.30, 1.12, 0.52), vec3(0.80, 1.02, 0.60), n1.g), grass * 0.85);
      float out_ = 1.0 - inn; vec3 can = mix(vec3(0.030, 0.052, 0.014), vec3(0.060, 0.088, 0.024), n1.g * 0.5 + n2.r * 0.5) * (0.65 + 0.7 * n3.b); if (out_ > 0.0) { vec4 w1 = texture2D(tNoise, p / 420.0), w2 = texture2D(tNoise, p.yx / 97.0 + 0.3); can *= (0.40 + 1.2 * w1.g) * (0.45 + 1.1 * w2.r); } alb = mix(alb, can, out_);                                         // past the edge the ground is the top of the forest
      float pud = wet * smoothstep(0.52, 0.60, n2.r * 0.55 + n1.b * 0.30 + 0.15 * (1.0 - h)) * (1.0 - smoothstep(0.0, 0.05, length(base.xz) - 0.05)) * (1.0 - far);
      float damp = max(wet, 0.35 * (1.0 - Q.g) * (1.0 - grass)); alb *= 1.0 - 0.42 * damp; cgR = mix(0.96, 0.52, damp * (0.4 + 0.6 * h)); alb = mix(alb, alb * 0.45, pud); cgR = mix(cgR, 0.06, pud);
      cgN = normalize(base + vec3(g.n.x, 0.0, g.n.y) * 0.95 * (1.0 - 0.95 * pud) * (1.0 - 0.7 * out_) + out_ * (vec3(n2.g - 0.5, 0.0, n2.b - 0.5) * 0.9 + vec3(texture2D(tNoise, p / 130.0).a - 0.5, 0.0, texture2D(tNoise, p / 130.0 + 0.5).a - 0.5) * 1.6)); cgA = mix(0.55, 1.0, smoothstep(0.0, 0.55, h)); cgS = lrOver(Q.r); diffuseColor.rgb = clamp(alb, vec3(0.0), vec3(0.7)); ${mode.look.jungleGround || ''}}`)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = cgR;').replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(cgN, 0.0)).xyz);')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= cgA; reflectedLight.indirectSpecular *= cgA * mix(0.55, 1.0, smoothstep(0.3, 0.9, cgR)); reflectedLight.directSpecular *= 0.6;'); };
  return m;
}
