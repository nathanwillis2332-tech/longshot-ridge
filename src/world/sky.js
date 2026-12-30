// Clear desert sky with wind-combed cirrus, the matching image-based light (sky above, sunlit sand below).
import * as THREE from 'three';
import { ATMOS_GLSL, applyAtmos } from './atmos.js';
import { CITY, DESERT } from '../core/map.js';
import { mode } from '../core/mode.js';
const OWN = mode.look.sky; // a mode with a sky of its own: { fs, disc, k }

const CITY_FS = ATMOS_GLSL + /* glsl */`
uniform sampler2D tCir; uniform float cirK;
vec3 skyFull(vec3 dir) { vec3 s = atmosSky(dir); float y = dir.y; if (y < 0.0) return s; highp vec2 uv = vec2(atan(dir.x, -dir.z) / 6.2831853 + 0.5, asin(clamp(y, 0.0, 1.0)) / 1.5707963); vec3 c = textureLod(tCir, uv, 0.0).rgb; c *= c * 4.0; return mix(s, c, smoothstep(0.0, 0.16, y)); }`;
const SKY_FS = OWN ? ATMOS_GLSL + OWN.fs : !DESERT ? CITY_FS : ATMOS_GLSL + /* glsl */`
uniform sampler2D tCir; uniform float cirK;
vec3 skyFull(vec3 dir) {
  vec3 s = atmosSky(dir); float y = dir.y;
  {
    highp vec2 p = dir.xz / (max(y, 0.012) + 0.10); highp vec2 dr = atWind.xz * atTime * 0.000035;
    float fade = smoothstep(0.02, 0.30, y);
    // two decks at different heights and headings; the streaks were combed along a curling jet when the texture was baked
    highp vec2 a = mat2(0.809, 0.588, -0.588, 0.809) * p * 0.100 + vec2(0.31, 0.62) + dr, b = mat2(0.62, 0.785, -0.785, 0.62) * p * vec2(0.062, 0.076) + vec2(0.05, 0.11) + dr * 0.6;
    vec3 A = texture2D(tCir, a).rgb, B = texture2D(tCir, b).rgb;
    float d = A.r * 1.15 + B.r * 0.75 * (0.6 + 0.4 * A.b) + (B.g + A.g) * 0.10; d = 1.0 - exp(-d * 1.55);
    float c = max(dot(dir, atSunDir), 0.0); vec3 lit = vec3(0.98, 0.955, 0.93) * (0.88 + 0.30 * c * c + 1.6 * pow(c, 24.0));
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
    fragmentShader: `varying highp vec3 vDir;\n${SKY_FS}\nvoid main(){ vec3 d = normalize(vDir); vec3 c = skyFull(d); float s = dot(d, atSunDir); ${OWN?.disc || `c += atSunCol * ${CITY ? '5.0' : '26.0'} * smoothstep(0.999955, 0.999975, s);`} gl_FragColor = vec4(c, 1.0); }` }));
  const sky = new THREE.Mesh(g, m); sky.frustumCulled = false; sky.renderOrder = 900; sky.name = 'sky'; sky.matrixAutoUpdate = false; ctx.scene.add(sky);

  // image based light
  const env = new THREE.Scene(); const em = applyAtmos(new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...uni(), gnd: { value: new THREE.Vector3() }, k: { value: 1 } },
    vertexShader: 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `varying vec3 vDir; uniform vec3 gnd; uniform float k;\n${SKY_FS}\nvoid main(){ vec3 d = normalize(vDir); vec3 c = skyFull(vec3(d.x, max(d.y, 0.0), d.z)); vec3 g = mix(gnd, atmosHazeCol(normalize(vec3(d.x, 0.0, d.z))), smoothstep(-0.10, 0.0, d.y)); gl_FragColor = vec4(mix(g, c, smoothstep(-0.004, 0.004, d.y)) * k, 1.0); }` }));
  env.add(new THREE.Mesh(new THREE.SphereGeometry(10, 32, 16), em));
  return { sky, material: m, buildEnv(ground, k) {
    em.uniforms.gnd.value.set(...ground); em.uniforms.k.value = k; const pm = new THREE.PMREMGenerator(ctx.renderer), rt = pm.fromScene(env, 0, 0.1, 20, { size: 128 }); pm.dispose(); ctx.scene.environment = rt.texture; return rt.texture; } };
}
