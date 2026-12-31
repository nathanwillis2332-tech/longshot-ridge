// Ground of the dead valley: withered grass over mud, a cracked asphalt road and town streets, puddles. Everything is world-space and band limited
// by mipmapped textures, so it holds from 20 cm to several km and through the 25x scope.
import * as THREE from 'three';
import { MAPS, BUILT } from '../../../world/terrainLayout.js';
import { WIND_X, WIND_Z } from '../../../world/drift.js';

export function groundMaterial(ctx, tex) {
  const low = ctx.settings.quality === 'low';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); m.name = 'ground';
  const v4 = (r) => new THREE.Vector4(r.x0, r.z0, 1 / r.size, 1 / r.size);
  const U = { tNoise: { value: tex.noise }, tGC: { value: tex.grassC }, tGN: { value: tex.grassN }, tAC: { value: tex.aspC }, tAN: { value: tex.aspN }, tMN: { value: tex.maskNear }, tMF: { value: tex.maskFar }, uMN: { value: v4(MAPS.near) }, uMF: { value: v4(MAPS.far) }, tZone: { value: tex.zones }, tBuilt: { value: tex.built }, uBu: { value: v4(BUILT) } };
  m.userData.uniforms = U; m.defines = { ...m.defines, WX: WIND_X.toFixed(4), WZ: WIND_Z.toFixed(4) }; m.defines.LR_SHADOW_NO_OFFSET = 1; if (low) m.defines.GROUND_LOW = 1;
  m.customProgramCacheKey = () => 'dground2' + (low ? 'L' : '');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', /* glsl */`
      uniform sampler2D tNoise, tGC, tGN, tAC, tAN, tMN, tMF, tZone; uniform highp vec4 uMN, uMF;
      vec3 gN, gSide; float gSun, gAO, gRo;
      float roadZ(highp float x){ return -430.0 + 22.0 * sin(x * 0.0061 + 0.8) + 8.0 * sin(x * 0.017 + 2.0); }
      float roadD(highp vec2 p){ highp float d = 22.0 * 0.0061 * cos(p.x * 0.0061 + 0.8) + 8.0 * 0.017 * cos(p.x * 0.017 + 2.0); return (p.y - roadZ(p.x)) / sqrt(1.0 + d * d); }
      uniform sampler2D tBuilt; uniform highp vec4 uBu; float gBuilt(highp vec2 p) { highp vec2 u = (p - uBu.xy) * uBu.zw; return all(greaterThan(u, vec2(0.0))) && all(lessThan(u, vec2(1.0))) ? mix(0.30, 1.0, texture2D(tBuilt, u).g) : 1.0; }   // beside a wall half the sky is gone
      vec2 slope(vec2 n){ return n / sqrt(max(0.06, 1.0 - dot(n, n))); }                          // -dh/dx, -dh/dz`)
    .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + /* glsl */`
      void ground(highp vec3 wp, vec3 baseN, out vec3 alb) {
        highp vec2 p = wp.xz; highp vec2 dx = dFdx(p), dy = dFdy(p); float foot = sqrt(min(dot(dx, dx), dot(dy, dy)));            // metres per pixel (short axis)
        float dist = length(wp - atCamPos);
        // ---- baked masks
        highp vec2 un = (p - uMN.xy) * uMN.zw, uf = (p - uMF.xy) * uMF.zw; vec2 en = abs(un - 0.5), ef = abs(uf - 0.5);
        vec3 M = mix(vec3(0.0, 0.25, 0.5), texture2D(tMF, uf).rgb, 1.0 - smoothstep(0.47, 0.495, max(ef.x, ef.y))); M = mix(M, texture2D(tMN, un).rgb, 1.0 - smoothstep(0.47, 0.495, max(en.x, en.y)));
        vec4 n1 = texture2D(tNoise, mat2(0.83, 0.557, -0.557, 0.83) * p / 163.0), n2 = texture2D(tNoise, mat2(0.41, -0.912, 0.912, 0.41) * p / 37.0), n3 = texture2D(tNoise, mat2(-0.72, 0.694, -0.694, -0.72) * p / 9.7);
        float rd = abs(p.x) < 1200.0 ? roadD(p) : 200.0, ard = abs(rd), road = 1.0 - smoothstep(3.35, 3.95, ard + 0.9 * (n3.g - 0.5) + 0.5 * (n2.r - 0.5));
        vec3 Z = texture2D(tZone, clamp(un, 0.001, 0.999)).rgb; Z *= step(max(en.x, en.y), 0.499);
        float bed = smoothstep(0.45, 0.93, Z.r), trail = smoothstep(0.25, 0.75, Z.g + 0.4 * (n3.g - 0.5)), yard = smoothstep(0.42, 0.62, Z.b + 0.7 * (n2.g - 0.5) + 0.25 * (n3.r - 0.5)); float paved = max(road, yard);
        highp vec2 q = vec2(p.x, -p.y), qx = vec2(dx.x, -dx.y), qy = vec2(dy.x, -dy.y); vec2 S = slope(baseN.xz); float ao = 1.0; gSide = vec3(0.0);
        // ---- dead grass over mud, two sizes so the repeat does not show
        vec4 c = textureGrad(tGC, q / 2.3, qx / 2.3, qy / 2.3); vec2 gs = textureGrad(tGN, q / 2.3, qx / 2.3, qy / 2.3).xy * 2.0 - 1.0;
        #ifndef GROUND_LOW
        { highp vec2 r = mat2(0.80, 0.60, -0.60, 0.80) * q / 6.1; highp vec2 rx = mat2(0.80, 0.60, -0.60, 0.80) * qx / 6.1, ry = mat2(0.80, 0.60, -0.60, 0.80) * qy / 6.1; vec4 c2 = textureGrad(tGC, r, rx, ry); float k = smoothstep(0.35, 0.65, n2.b); c = mix(c, vec4(c2.rgb, c.a), 0.25 + 0.5 * k); }
        #endif
        float tone = 0.55 + 0.55 * n1.g + 0.35 * n2.r; vec3 gr = c.rgb * vec3(0.50, 0.50, 0.40) * tone; gr = mix(gr, gr * vec3(1.28, 1.02, 0.66), smoothstep(0.40, 0.70, n1.r) * 0.7);    // yellowed patches
        float mud = clamp(smoothstep(0.44, 0.62, 0.55 * n2.g + 0.45 * n3.a + 0.10 * (0.5 - c.a)) * 0.85 + trail + bed + 0.6 * smoothstep(5.6, 4.0, ard), 0.0, 1.0); mud = clamp(mud + (0.5 - c.a) * 0.6 * mud, 0.0, 1.0);
        vec3 mc = mix(vec3(0.030, 0.023, 0.017), vec3(0.062, 0.049, 0.036), c.a * 0.6 + 0.4 * n3.b); alb = mix(gr, mc, mud); gRo = mix(0.88, 0.58, mud); S += vec2(gs.x, -gs.y) * mix(0.85, 0.55, mud) * (1.0 - smoothstep(0.03, 0.25, foot)); ao *= mix(0.70 + 0.45 * c.a, 1.0, mud * 0.6);
        // ---- cracked wet asphalt: the road and the streets of the town
        if (paved > 0.004) {
          vec4 a = textureGrad(tAC, q / 3.4, qx / 3.4, qy / 3.4); vec2 as = textureGrad(tAN, q / 3.4, qx / 3.4, qy / 3.4).xy * 2.0 - 1.0; vec3 ac = a.rgb * vec3(0.50, 0.53, 0.58) * (0.70 + 0.5 * n3.b); float w = clamp(paved * 1.5 - 0.5 * smoothstep(0.50, 0.75, n3.r * 0.5 + c.a * 0.5) * (1.0 - smoothstep(0.85, 1.0, paved)), 0.0, 1.0);
          float wear = smoothstep(0.36, 0.56, n3.g * 0.55 + a.a * 0.45), ln = (1.0 - smoothstep(0.055, 0.075, abs(rd))) * step(fract(p.x / 7.0), 0.45) + 0.8 * (1.0 - smoothstep(0.05, 0.07, abs(ard - 3.05))); ac = mix(ac, ard < 1.0 ? vec3(0.30, 0.21, 0.045) : vec3(0.26, 0.26, 0.24), clamp(ln, 0.0, 1.0) * wear * road * 0.75);
          alb = mix(alb, ac, w); gRo = mix(gRo, 0.46 + 0.14 * a.a, w); S = mix(S, slope(baseN.xz) + vec2(as.x, -as.y) * 0.55 * (1.0 - smoothstep(0.03, 0.2, foot)), w); ao = mix(ao, 1.0, w); }
        // ---- standing water: black mirrors in every hollow, pocked by the rain
        float flatK = 1.0 - smoothstep(0.03, 0.12, length(baseN.xz)); float pd = smoothstep(0.545, 0.60, 0.50 * n3.r + 0.50 * n2.b + 0.05 * paved + 0.08 * bed + 0.05 * (0.5 - c.a) * (1.0 - paved)) * flatK * max(paved, mud * 0.8);
        if (pd > 0.01) { vec2 rp = vec2(0.0); if (foot < 0.03) { highp vec2 cell = floor(p * 3.1); for (int i = 0; i < 2; i++) { highp vec2 g = p * (3.1 + float(i) * 1.7) + float(i) * 7.3; highp vec2 id = floor(g); vec2 f = fract(g) - 0.5; highp float h = fract(sin(dot(id, vec2(127.1, 311.7))) * 43758.5453), t = fract(atTime * 0.9 + h); float r = length(f), wv = sin((r - t * 0.55) * 60.0) * exp(-abs(r - t * 0.55) * 26.0) * (1.0 - t); rp += f / max(r, 0.02) * wv * 0.35; } rp *= 1.0 - smoothstep(0.01, 0.03, foot); }
          alb *= mix(1.0, 0.42, pd); gRo = mix(gRo, 0.07, pd); S = mix(S, rp, pd); ao = mix(ao, 1.0, pd); }
        // ---- steep faces: soil from the sides
        float steep = smoothstep(0.40, 0.66, length(baseN.xz));
        if (steep > 0.01) { vec2 a2 = step(vec2(abs(baseN.z), abs(baseN.x)), vec2(abs(baseN.x), abs(baseN.z))); highp vec3 px = dFdx(wp), py = dFdy(wp); highp vec2 u = a2.x > 0.5 ? vec2(wp.z, wp.y) : vec2(wp.x, wp.y), ux = a2.x > 0.5 ? vec2(px.z, px.y) : vec2(px.x, px.y), uy = a2.x > 0.5 ? vec2(py.z, py.y) : vec2(py.x, py.y); vec4 e = textureGrad(tGC, u / 2.3, ux / 2.3, uy / 2.3); alb = mix(alb, mix(vec3(0.030, 0.023, 0.017), vec3(0.075, 0.060, 0.045), e.a) * tone, steep * 0.9); gRo = mix(gRo, 0.75, steep); }
        gN = normalize(normalize(vec3(S.x, 1.0, S.y)) + gSide); gSun = lrOver(M.r); gAO = ao * clamp(1.0 + (0.5 - M.b) * 0.5, 0.75, 1.1) * gBuilt(p);
      }`)
    .replace('#include <map_fragment>', 'vec3 gAlb; ground(vLrWp, normalize(transformNormalByInverseViewMatrix(vNormal, viewMatrix)), gAlb); diffuseColor.rgb = gAlb;\nlrUp = 0.0;\n#define LR_SUN_VIS gSun')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRo;')
    .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO;');
  };
  return m;
}
