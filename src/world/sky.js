// The sky: a clear one with wind-combed cirrus (desert), photographed clouds (city, jungle: tools/blender/world/skies.py took the sun out of them), or a mode's own. Its colours, the sun in it and the drift
// of the clouds follow the day (atmos uniforms, day.js). Also the matching image-based light (sky above, sunlit ground below), renewed bit by bit as the day goes on.
import * as THREE from 'three';
import { CubeCamera } from 'three';
import { ATMOS_GLSL, applyAtmos } from './atmos.js';
import { CITY, DESERT, JUNGLE } from '../core/map.js';
import { KEYS } from './daylight.js';
import { mode } from '../core/mode.js';
const OWN = mode.look.sky; // a mode with a sky of its own: { fs, disc, k }

const G3 = (v) => `vec3(${v.map((x) => x.toFixed(4)).join(', ')})`, K0 = KEYS[0];
/** Light round the sun in the photographs, as skies.py found it: widths in degrees, strength near and wide. */
const GLOW = JUNGLE ? { w: [6, 35], p: [16.833, 12.726, 7.319], q: [0.178, 0.989, 2.07], cloud: [0.42, 0.80] } : { w: [6, 25], p: [5.195, 4.363, 1.308], q: [4.506, 3.144, 2.19], cloud: [0.66, 1.00] };
const CITY_FS = ATMOS_GLSL + /* glsl */`
uniform sampler2D tCir; uniform float cirK;
vec3 skyFull(vec3 dir) {
  vec3 s = atmosSky(dir); float y = dir.y; if (y < 0.0) return s;
  highp vec2 uv = vec2(atan(dir.x, -dir.z) / 6.2831853 + 0.5 + atDay.z, asin(clamp(y, 0.0, 1.0)) / 1.5707963); vec3 c = textureLod(tCir, uv, 0.0).rgb; c *= c * 2.0;
  float g = acos(clamp(dot(dir, atSunDir), -1.0, 1.0)) * 57.29578, m = smoothstep(${GLOW.cloud.map((v) => v.toFixed(3)).join(', ')}, c.r / max(c.b, 0.01)), l = dot(c, vec3(0.21, 0.72, 0.07));
  vec3 blue = mix(atMid / ${G3(K0.M)}, atZen / ${G3(K0.Z)}, smoothstep(0.1, 0.7, y)), puff = mix(atCloudS, atCloud, smoothstep(0.22, 0.95, l));       // the clear parts follow the sky, the clouds the light on them
  float near = exp(-g / ${GLOW.w[0].toFixed(1)}), wide = exp(-g / ${GLOW.w[1].toFixed(1)}); vec3 warm = atSunCol / ${G3(K0.sun.map((v) => v * K0.radiance))};
  c *= mix(blue, puff, m) * (1.0 + (near * ${G3(GLOW.p)} + wide * ${G3(GLOW.q)}) * mix(vec3(1.0), warm, 0.8)); vec3 e = atBand * exp(-y * 5.0) * (0.35 + 0.65 * wide * 2.0); c += e * (0.5 + 0.5 * m);
  return mix(s, c, smoothstep(0.0, 0.16, y)); }`;
const SKY_FS = OWN ? ATMOS_GLSL + OWN.fs : !DESERT ? CITY_FS : ATMOS_GLSL + /* glsl */`
uniform sampler2D tCir; uniform float cirK;
vec3 skyFull(vec3 dir) {
  vec3 s = atmosSky(dir); float y = dir.y;
  {
    highp vec2 p = dir.xz / (max(y, 0.012) + 0.10); highp vec2 dr = vec2(atDay.z * 7.0, atDay.z * 2.0);
    float fade = smoothstep(0.02, 0.30, y);
    // two decks at different heights and headings; the streaks were combed along a curling jet when the texture was baked
    highp vec2 a = mat2(0.809, 0.588, -0.588, 0.809) * p * 0.100 + vec2(0.31, 0.62) + dr, b = mat2(0.62, 0.785, -0.785, 0.62) * p * vec2(0.062, 0.076) + vec2(0.05, 0.11) + dr * 0.6;
    vec3 A = texture2D(tCir, a).rgb, B = texture2D(tCir, b).rgb;
    float d = A.r * 1.15 + B.r * 0.75 * (0.6 + 0.4 * A.b) + (B.g + A.g) * 0.10; d = 1.0 - exp(-d * 1.55);
    float c = max(dot(dir, atSunDir), 0.0); vec3 lit = mix(atCloudS, atCloud, 0.55 + 0.45 * c) * (0.88 + 0.30 * c * c + 1.6 * pow(c, 24.0));
    lit = mix(atmosHazeCol(dir) * 1.12, lit, smoothstep(0.03, 0.34, y));
    s = mix(s, lit, d * cirK * mix(0.30, 0.86, fade) * smoothstep(0.012, 0.09, y));
  }
  return s;
}`;

export function createSky(ctx, cirrus) {
  const uni = () => ({ tCir: { value: cirrus }, cirK: { value: OWN?.k ?? 0.86 } });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 1, 3, -1, 1, -1, 3, 1]), 3));
  const m = applyAtmos(new THREE.ShaderMaterial({ uniforms: uni(), depthWrite: false, toneMapped: false, fog: false,
    vertexShader: `uniform highp mat4 atCamWorld; uniform highp vec4 atNearFar; varying highp vec3 vDir; void main(){ vDir = mat3(atCamWorld) * vec3(position.xy * vec2(atNearFar.z * atNearFar.w, atNearFar.z), -1.0); gl_Position = vec4(position.xy, 1.0, 1.0); }`,
    fragmentShader: `varying highp vec3 vDir;\n${SKY_FS}\nvoid main(){ vec3 d = normalize(vDir); vec3 c = skyFull(d); float s = dot(d, atSunDir); ${OWN?.disc || `c += atSunCol * ${CITY ? 'mix(5.0, 2.4, smoothstep(0.2, 1.0, atDay.w))' : 'mix(26.0, 2.4, smoothstep(0.25, 0.95, atDay.w))'} * smoothstep(0.999955 - 0.00004 * atDay.w, 0.999975 - 0.00004 * atDay.w, s);`} gl_FragColor = vec4(c, 1.0); }` }));
  const sky = new THREE.Mesh(g, m); sky.frustumCulled = false; sky.renderOrder = 900; sky.name = 'sky'; sky.matrixAutoUpdate = false; ctx.scene.add(sky);

  // image based light
  const env = new THREE.Scene(); const em = applyAtmos(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...uni(), gnd: { value: new THREE.Vector3() }, k: { value: 1 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 gnd; uniform float k;\n${SKY_FS}\nvoid main(){ vec3 d = normalize(vDir); vec3 c = skyFull(vec3(d.x, max(d.y, 0.0), d.z)); vec3 g = mix(gnd, atmosHazeCol(normalize(vec3(d.x, 0.0, d.z))), smoothstep(-0.10, 0.0, d.y)); gl_FragColor = vec4(mix(g, c, smoothstep(-0.004, 0.004, d.y)) * k, 1.0); }` }));
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), em));
  // One texture for the whole game: it is drawn once behind the loading screen; later the same six faces and their rough versions are drawn again, one step per frame, so no frame has to do it all and no material notices.
  const pm = new THREE.PMREMGenerator(ctx.renderer); let rt = null, cam = null, todo = 0; const put = (ground, k) => { em.uniforms.gnd.value.set(...ground); em.uniforms.k.value = k; };
  const keep = (f) => { const r = ctx.renderer, t = r.getRenderTarget(), a = r.shadowMap.autoUpdate, c = r.autoClear; r.shadowMap.autoUpdate = false; r.autoClear = true; try { f(r); } finally { r.setRenderTarget(t); r.shadowMap.autoUpdate = a; r.autoClear = c; } };
  return { sky, material: m,
    buildEnv(ground, k) { put(ground, k); rt = pm.fromScene(env, 0, 0.1, 20, { size: 128 }); ctx.scene.environment = rt.texture; return rt.texture; },
    /** Ask for the light of the sky as it is now. */
    renew(ground, k) { if (!rt) return; put(ground, k); todo = 1; },
    /** One step of it: the six faces, then one rough level after the other. */
    step() {
      if (!todo) return; const T = rt.texture, top = T.mipmaps.length - 1, src = pm._sourceTarget, g = pm._ggxMaterial, h = pm._integrationMaterial, size = pm._cubeSize; if (!src || !g || !h) { todo = 0; return; }
      if (todo === 1) keep((r) => { cam ||= new CubeCamera(0.1, 20, src); cam.update(r, env); });
      else { const l = todo - 2, q = THREE.PMREMGenerator.lodToRoughness(l, top); keep(() => { if (l > top - 3) { h.uniforms.envMap.value = src.texture; h.uniforms.sourceLod.value = Math.log2(size / 16); h.uniforms.roughness.value = q; pm._cubeMapGenerator.render(rt, l, h); } else { g.uniforms.envMap.value = src.texture; g.uniforms.roughness.value = q; g.uniforms.lodBias.value = q > 0 ? Math.log2(size) + 0.5 * Math.log2(6 / (256 * q ** 4)) + 0.5 : 0; pm._cubeMapGenerator.render(rt, l, g); } }); }
      todo = todo - 2 >= top ? 0 : todo + 1;
    }, get busy() { return todo > 0; } };
}
