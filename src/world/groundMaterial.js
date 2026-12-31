// Desert ground: sand with wind ripples, desert pavement (gravel), drift tone, dirt road. Everything is world-space and band limited
// by mipmapped textures, so it holds from 20 cm to several km and through the 25x scope.
import * as THREE from 'three';
import { MAPS, BUILT } from './terrainLayout.js';
import { WIND_X, WIND_Z } from './drift.js';

export function groundMaterial(ctx, tex) {
  const low = ctx.settings.quality === 'low';
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, metalness: 0 }); m.name = 'ground';
  const v4 = (r) => new THREE.Vector4(r.x0, r.z0, 1 / r.size, 1 / r.size);
  const U = { tNoise: { value: tex.noise }, tRip: { value: tex.ripples }, tGC: { value: tex.gravelC }, tGN: { value: tex.gravelN }, tGrain: { value: tex.grain }, tMN: { value: tex.maskNear }, tMF: { value: tex.maskFar }, uMN: { value: v4(MAPS.near) }, uMF: { value: v4(MAPS.far) }, tZone: { value: tex.zones }, tMud: { value: tex.mud }, tBuilt: { value: tex.built }, uBu: { value: v4(BUILT) } };
  m.userData.uniforms = U; m.defines = { ...m.defines, WX: WIND_X.toFixed(4), WZ: WIND_Z.toFixed(4) }; m.defines.LR_SHADOW_NO_OFFSET = 1; if (low) m.defines.GROUND_LOW = 1;
  m.customProgramCacheKey = () => 'ground2' + (low ? 'L' : '');
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.fragmentShader = s.fragmentShader.replace('#include <map_pars_fragment>', /* glsl */`
      uniform sampler2D tNoise, tRip, tGC, tGN, tGrain, tMN, tMF, tZone, tMud; uniform highp vec4 uMN, uMF;
      vec3 gN, gSide; float gSun, gAO, gRo;
      float roadZ(highp float x){ return -430.0 + 22.0 * sin(x * 0.0061 + 0.8) + 8.0 * sin(x * 0.017 + 2.0); }
      float roadD(highp vec2 p){ highp float d = 22.0 * 0.0061 * cos(p.x * 0.0061 + 0.8) + 8.0 * 0.017 * cos(p.x * 0.017 + 2.0); return (p.y - roadZ(p.x)) / sqrt(1.0 + d * d); }
      uniform sampler2D tBuilt; uniform highp vec4 uBu; float gBuilt(highp vec2 p) { highp vec2 u = (p - uBu.xy) * uBu.zw; return all(greaterThan(u, vec2(0.0))) && all(lessThan(u, vec2(1.0))) ? mix(0.30, 1.0, texture2D(tBuilt, u).g) : 1.0; }   // beside a wall half the sky is gone
      vec2 dec(vec4 t){ return t.xy * 2.0 - 1.0; }
      vec2 slope(vec2 n){ return n / sqrt(max(0.06, 1.0 - dot(n, n))); }                          // -dh/dx, -dh/dz`)
    .replace('#include <fog_pars_fragment>', '#include <fog_pars_fragment>\n' + /* glsl */`
      void ground(highp vec3 wp, vec3 baseN, out vec3 alb) {
        highp vec2 p = wp.xz; highp vec2 dx = dFdx(p), dy = dFdy(p); float foot = sqrt(min(dot(dx, dx), dot(dy, dy)));            // metres per pixel (short axis)
        float dist = length(wp - atCamPos);
        // ---- baked masks
        highp vec2 un = (p - uMN.xy) * uMN.zw, uf = (p - uMF.xy) * uMF.zw; vec2 en = abs(un - 0.5), ef = abs(uf - 0.5);
        vec3 M = mix(vec3(0.0, 0.25, 0.5), texture2D(tMF, uf).rgb, 1.0 - smoothstep(0.47, 0.495, max(ef.x, ef.y))); M = mix(M, texture2D(tMN, un).rgb, 1.0 - smoothstep(0.47, 0.495, max(en.x, en.y)));
        // ---- multi-scale variation
        vec4 n0 = texture2D(tNoise, p / 1370.0 + 0.13), n1 = texture2D(tNoise, mat2(0.83, 0.557, -0.557, 0.83) * p / 263.0), n2 = texture2D(tNoise, mat2(0.41, -0.912, 0.912, 0.41) * p / 61.0), n3 = texture2D(tNoise, mat2(-0.72, 0.694, -0.694, -0.72) * p / 13.7);
        vec2 w = vec2(p.x * WX + p.y * WZ, -p.x * WZ + p.y * WX);                                                                  // along / across the wind
        vec4 st = texture2D(tNoise, w / vec2(190.0, 27.0) + 0.31);                                                                 // wind streaks
        float rd = abs(p.x) < 1200.0 ? roadD(p) : 200.0, ard = abs(rd), road = 1.0 - smoothstep(2.7, 4.3 + 1.2 * (n3.g - 0.5), ard);
        vec3 Z = texture2D(tZone, clamp(un, 0.001, 0.999)).rgb; Z *= step(max(en.x, en.y), 0.499);
        float bed = smoothstep(0.62, 0.93, Z.r + 0.10 * (n3.r - 0.5)), bank = smoothstep(0.03, 0.30, Z.r) * (1.0 - bed), trail = smoothstep(0.25, 0.75, Z.g), yard = Z.b;
        float shoulder = exp(-(ard - 4.4) * (ard - 4.4) / 1.6);
        float g = M.g + 0.55 * (n2.r - 0.5) + 0.40 * (n3.g - 0.5) + 0.25 * (st.r - 0.5); g = clamp(g + 0.25 * shoulder + 0.22 * smoothstep(38.0, 50.0, wp.y), 0.0, 1.0);
        float lee = clamp(0.5 - M.b, 0.0, 0.5);                                                                                      // crests stay clean sand
        g = mix(g, 0.62 + 0.5 * (n3.g - 0.5), max(bed, bank)); g = mix(g, 0.16 + 0.3 * n3.g, trail); g = mix(g, 0.42 + 0.5 * (n3.g - 0.5), yard * 0.7); g = clamp(g + 0.45 * smoothstep(0.05, 0.3, Z.g) * (1.0 - trail), 0.0, 1.0);
        float patchy = smoothstep(0.468, 0.565, 0.55 * n2.g + 0.45 * n3.a + 0.40 * lee + 0.12 * (st.b - 0.5)) * (1.0 - smoothstep(0.70, 1.0, M.g)) * (1.0 - max(max(bed, bank), max(trail, yard))); g *= 1.0 - 0.80 * patchy;
        float sandy = 1.0 - smoothstep(0.34, 0.66, g);
        // ---- base sand tone
        float tone = 0.55 * n0.r + 0.75 * n1.g + 0.62 * st.g + 0.38 * n2.b - 1.15;                                                   // about -0.4..0.4
        alb = mix(vec3(0.345, 0.232, 0.142), vec3(0.560, 0.418, 0.278), smoothstep(-0.40, 0.30, tone));
        alb = mix(alb, alb * vec3(0.80, 0.735, 0.69), smoothstep(0.56, 0.74, n1.r) * (0.35 + 0.65 * n3.r) * 0.75);                    // old stains, damp crust
        alb *= 0.90 + 0.20 * n3.b; alb = mix(alb, alb * vec3(0.84, 0.80, 0.76), smoothstep(0.30, 0.75, g) * 0.8); alb = mix(alb, vec3(0.585, 0.445, 0.300), lee * 0.9 * sandy);
        vec2 S = slope(baseN.xz) ; float ao = 1.0, sv = 1.0; gSide = vec3(0.0);
        // ---- soft irregular relief at three scales (scuffed crust, scallops)
        vec2 r1 = dec(texture2D(tGrain, vec2(p.x, -p.y) / 19.0)), r2 = dec(texture2D(tGrain, vec2(-p.y, p.x) / 4.3 + 0.37)); r2 = vec2(-r2.y, r2.x) * vec2(1.0, 1.0); 
        S += r1 * 0.50 * (0.4 + n2.a) + r2 * mix(0.26, 0.52, g);
        // ---- wind ripples: patches of crisp sinuous crests, fading in and out
        float rip = patchy * (1.0 - road) * smoothstep(5.0, 8.0, ard);
        #ifndef GROUND_LOW
        if (rip > 0.004 && foot < 0.30)
        #else
        if (rip > 0.004 && foot < 0.12)
        #endif
        {
          highp vec2 ru = vec2(w.x, -w.y) / 4.0; highp vec2 rx = vec2(dx.x * WX + dx.y * WZ, dx.x * WZ - dx.y * WX) / 4.0, ry = vec2(dy.x * WX + dy.y * WZ, dy.x * WZ - dy.y * WX) / 4.0;
          vec4 A = textureGrad(tRip, ru, rx, ry), B = textureGrad(tRip, ru * 0.77 + vec2(0.37, 0.71), rx * 0.77, ry * 0.77); float k = smoothstep(0.44, 0.56, n2.a + 0.25 * (n3.r - 0.5));
          vec4 R = mix(A, B, k); vec2 s = slope(dec(R)); float mg = smoothstep(50.0, 130.0, dist); if (mg > 0.0) { vec4 Q = textureGrad(tRip, ru * 0.40 + vec2(0.13, 0.27), rx * 0.40, ry * 0.40); s = mix(s, s * 0.5 + slope(dec(Q)) * 1.25, mg); R = mix(R, Q, mg * 0.75); } s = clamp(s, -0.95, 0.95); s = vec2(s.x * WX - s.y * WZ, s.x * WZ + s.y * WX);                 // back to world axes
          S = mix(S, S * 0.45, rip) + s * rip * 1.15; float h = R.b - 0.45; alb *= 1.0 + rip * h * mix(0.24, 0.42, mg); ao *= mix(1.0, 0.70 + 0.6 * R.a, rip);
        }
        // ---- dry river bed: cracked mud plates between cobble bars, layered banks
        if (bank > 0.01) { float sl = smoothstep(0.12, 0.55, length(baseN.xz)) * bank; float yy = wp.y * 5.5 + 1.6 * n3.r + 0.8 * n2.g; float ld = max(0.0, log2(max(foot, 1e-4) * 250.0)); float bnd = textureLod(tNoise, vec2(yy * 0.021, 0.37 + p.y * 0.0007), max(0.0, ld - 2.0)).b, b2 = textureLod(tNoise, vec2(yy * 0.09, 0.71 + p.y * 0.002), ld).a;
          alb = mix(alb, mix(vec3(0.335, 0.225, 0.142), vec3(0.535, 0.415, 0.290), smoothstep(0.34, 0.66, bnd * 0.6 + b2 * 0.4)), sl * 0.85); ao *= 1.0 - 0.30 * sl * smoothstep(0.55, 0.35, b2); g *= 1.0 - 0.7 * sl; S += baseN.xz * sl * (b2 - 0.5) * 2.2; }
        if (bed > 0.01) { float k = bed * smoothstep(0.42, 0.56, n2.a * 0.6 + n3.g * 0.4);
          vec4 md = textureGrad(tMud, vec2(p.x, -p.y) / 3.0, vec2(dx.x, -dx.y) / 3.0, vec2(dy.x, -dy.y) / 3.0); vec2 ms = clamp(dec(md), -0.9, 0.9); float fr = 1.0 - smoothstep(0.02, 0.09, foot); vec3 mc = mix(vec3(0.385, 0.290, 0.200), vec3(0.500, 0.395, 0.285), clamp(md.b * 1.3 - 0.2 + 0.7 * (n3.b - 0.5), 0.0, 1.0)); mc *= mix(0.80, mix(0.32, 1.0, md.a), fr);
          alb = mix(alb, mc, k); S = mix(S, S * 0.4 + ms * 0.9 * fr, k); ao *= mix(1.0, 0.45 + 0.55 * md.a, k * fr); g = mix(max(g, 0.80 * bed), 0.03, k); }
        alb = mix(alb, vec3(0.545, 0.415, 0.288) * (0.90 + 0.2 * n3.b), trail * 0.65); alb *= 1.0 - 0.10 * yard;
        // ---- desert pavement: two sizes of settled stones that emerge from the sand by height
        float gw = 0.0; gRo = 0.97 - 0.07 * n3.b;                                                                                     // loose sand; crust, polished stones and ruts are smoother
        #ifndef GROUND_LOW
        if (g > 0.05 || road > 0.0)
        #endif
        {
          highp vec2 q = vec2(p.x, -p.y) + (n3.rb - 0.5) * 0.8 + (n2.ga - 0.5) * 2.0, qx = vec2(dx.x, -dx.y), qy = vec2(dy.x, -dy.y); float gg = mix(g, 0.40, road); /* pulled this way and that: the same stones do not lie in rows */
          #ifndef GROUND_LOW
          if (foot < 0.004) { vec3 v = normalize(atCamPos - wp); float h = textureGrad(tGC, q / 2.4, qx / 2.4, qy / 2.4).a - 0.3; q += vec2(v.x, -v.z) / max(v.y, 0.35) * h * 0.040 * smoothstep(0.004, 0.0015, foot); }
          #endif
          highp vec2 u = q / 2.4; vec4 c = textureGrad(tGC, u, qx / 2.4, qy / 2.4); vec3 nn = textureGrad(tGN, u, qx / 2.4, qy / 2.4).rgb;
          float th = mix(0.74, 0.14, gg), a = smoothstep(th - 0.13, th + 0.13, c.a); a = mix(a, gg * 0.75, smoothstep(0.01, 0.05, foot)); 
          vec3 tint = alb / vec3(0.50, 0.375, 0.258); vec3 gc = c.rgb * mix(vec3(1.0), tint, 0.75);
          alb = mix(alb, gc, a); vec2 gs = clamp(slope(nn.xy * 2.0 - 1.0), -1.8, 1.8); S = mix(S, S * 0.55 + gs, a); sv *= mix(1.0, nn.b, a * 0.9); ao *= mix(1.0, 0.86, a); gw = a; gRo = mix(gRo, 0.90 - 0.30 * smoothstep(0.35, 0.9, c.a), a * (1.0 - smoothstep(0.004, 0.03, foot)));
          #ifndef GROUND_LOW
          if (foot < 0.12) { highp vec2 u2 = q / 7.1 + vec2(0.41, 0.17); vec4 c2 = textureGrad(tGC, u2, qx / 7.1, qy / 7.1); float th2 = mix(1.02, 0.56, gg) + 0.35 * road, a2 = smoothstep(th2 - 0.05, th2 + 0.05, c2.a) * (1.0 - smoothstep(0.03, 0.12, foot));
            if (a2 > 0.003) { vec3 n4 = textureGrad(tGN, u2, qx / 7.1, qy / 7.1).rgb; alb = mix(alb, c2.rgb * mix(vec3(1.0), tint, 0.7) * (0.85 + 0.3 * textureGrad(tGrain, q * 3.0, qx * 3.0, qy * 3.0).b), a2); S = mix(S, S * 0.3 + clamp(slope(n4.xy * 2.0 - 1.0), -1.8, 1.8), a2); }
            sv *= mix(1.0, textureGrad(tGN, u2, qx / 7.1, qy / 7.1).b, 0.8 * gg * (1.0 - smoothstep(0.03, 0.12, foot))); }
          #endif
        }
        // ---- steep faces: the same soil projected from the sides (triplanar), otherwise it would run down the slope in long smears
        float steep = smoothstep(0.40, 0.66, length(baseN.xz));
        if (steep > 0.01) {
          vec2 a2 = baseN.xz * baseN.xz; a2 /= a2.x + a2.y; a2 = smoothstep(vec2(0.25), vec2(0.75), a2); highp vec3 px = dFdx(wp), py = dFdy(wp); vec4 c = vec4(0.0); vec3 nn = vec3(0.0); float gr = 0.0;
          #ifdef GROUND_LOW
          a2 = step(0.5, a2);
          #endif
          if (a2.x > 0.01) { highp vec2 q = vec2(wp.z, -wp.y), qx = vec2(px.z, -px.y), qy = vec2(py.z, -py.y); c += a2.x * textureGrad(tGC, q / 2.4, qx / 2.4, qy / 2.4); vec2 t = clamp(slope(textureGrad(tGN, q / 2.4, qx / 2.4, qy / 2.4).xy * 2.0 - 1.0), -1.6, 1.6) + dec(textureGrad(tGrain, q / 5.1, qx / 5.1, qy / 5.1)) * 0.9; nn += a2.x * vec3(0.0, -t.y, t.x); }
          if (a2.y > 0.01) { highp vec2 q = vec2(wp.x, -wp.y), qx = vec2(px.x, -px.y), qy = vec2(py.x, -py.y); c += a2.y * textureGrad(tGC, q / 2.4, qx / 2.4, qy / 2.4); vec2 t = clamp(slope(textureGrad(tGN, q / 2.4, qx / 2.4, qy / 2.4).xy * 2.0 - 1.0), -1.6, 1.6) + dec(textureGrad(tGrain, q / 5.1, qx / 5.1, qy / 5.1)) * 0.9; nn += a2.y * vec3(t.x, -t.y, 0.0); }
          float lay = texture2D(tNoise, vec2(wp.y * 0.115 + 0.3 * n3.r, 0.37 + (p.x + p.y) * 0.004)).b; vec3 soil = c.rgb * mix(vec3(1.0), alb / vec3(0.50, 0.375, 0.258), 0.6) * mix(0.82, 1.12, lay); float k = steep * (0.35 + 0.65 * smoothstep(0.30, 0.62, c.a + 0.5 * (n3.g - 0.5)));
          alb = mix(alb, soil, k); S = mix(S, slope(baseN.xz) , steep); gSide = nn * 0.55 * steep; ao *= mix(1.0, 0.72 + 0.4 * c.a, k);
        }
        // ---- dirt road: compacted darker crust, polished ruts with tread marks, loose stones between
        if (road > 0.002) {
          float s = p.x; float d1 = ard - 0.86; float rut = exp(-d1 * d1 / 0.055), edge = smoothstep(1.6, 3.4, ard);
          vec3 rc = mix(vec3(0.232, 0.180, 0.136), vec3(0.305, 0.238, 0.178), clamp(0.5 + 1.6 * (n3.r - 0.5) + 0.9 * (n2.g - 0.5), 0.0, 1.0));
          rc = mix(rc, vec3(0.38, 0.292, 0.208), edge * 0.6); rc *= mix(1.08, 0.74 + 0.2 * n3.g, rut); alb = mix(alb, rc * mix(vec3(1.0), alb / vec3(0.5, 0.375, 0.258), 0.45), road * 0.92);
          float fp = max(length(vec2(dx.x, dy.x)), 0.002), tw = 1.0 - smoothstep(0.02, 0.07, fp);                                    // tread fades before it aliases
          if (tw > 0.0) { float pat = 0.0, wob = 0.22 * (n3.a - 0.5) + 0.05 * sin(s * 0.7); vec2 ts = vec2(0.0);
            for (int i = 0; i < 2; i++) { float c0 = i == 0 ? 0.80 : 0.97, o = rd > 0.0 ? 0.0 : 0.37, e = ard - c0 - wob * (i == 0 ? 1.0 : -1.3), band = smoothstep(0.105, 0.075, abs(e)); float ph = (s + o + abs(e) * 0.55) * 6.2831853 / 0.115; ts.x += cos(ph) * band * 0.30 * (0.5 + n3.r); pat += sin(ph) * band; }
            float keep = tw * road * smoothstep(0.36, 0.52, n2.a * 0.6 + n3.b * 0.4); S = mix(S, S * 0.6, rut * keep) + ts * keep; alb *= 1.0 + 0.07 * pat * keep; }
          S *= mix(1.0, 0.72, road * rut); gRo = mix(gRo, 0.76, road * rut * 0.7);
        }
        alb = mix(alb, alb * vec3(0.90, 0.88, 0.86), shoulder * (1.0 - road) * 0.8);
        // ---- grains, only close up
        #ifndef GROUND_LOW
        if (foot < 0.014) { float k = 1.0 - smoothstep(0.0030, 0.014, foot); vec4 q = textureGrad(tGrain, vec2(p.x, -p.y) / 0.6, vec2(dx.x, -dx.y) / 0.6, vec2(dy.x, -dy.y) / 0.6); S += dec(q) * 0.50 * k * (1.0 - 0.6 * gw); alb *= 1.0 + (q.b - 0.5) * 0.95 * k * (1.0 - 0.5 * gw); }
        #endif
        ao *= clamp(1.0 + (0.5 - M.b) * 0.5, 0.75, 1.1);
        gN = normalize(normalize(vec3(S.x, 1.0, S.y)) + gSide); gSun = lrOver(M.r) * sv; gAO = ao * gBuilt(p);
      }`)
    .replace('#include <map_fragment>', 'vec3 gAlb; ground(vLrWp, normalize(transformNormalByInverseViewMatrix(vNormal, viewMatrix)), gAlb); diffuseColor.rgb = gAlb;\nlrUp = 0.0;\n#define LR_SUN_VIS gSun')
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRo;')
    .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
    .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAO; reflectedLight.indirectSpecular *= gAO;');
  };
  return m;
}
