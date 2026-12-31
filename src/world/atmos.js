// Atmosphere model shared by every surface, particle and the sky itself.
//  - ATMOS_GLSL: declarations + functions for raw ShaderMaterials (vertex or fragment, GLSL ES 3.00 via three's ShaderMaterial).
//  - atmosUniforms: live uniform objects. Merge them by reference: Object.assign(material.uniforms, atmosUniforms) or applyAtmos(material).
// Radiance units: a white Lambert surface facing the sun has radiance ~ sunCol. Flat sunlit sand is ~0.45.
import * as THREE from 'three';
import { SUN_DIR, SUN_COLOR } from './sun.js';
import { CITY, JUNGLE } from '../core/map.js';
import { mode } from '../core/mode.js';
// The colours of the sky, the sun and the haze are uniforms: day.js moves them through the day (daylight.js holds the numbers). Here stands what they are at the start.
import { KEYS } from './daylight.js';
const K0 = KEYS[0];

const NIGHT = mode.look.air; // a mode with an air of its own (modes/zombies/look.js)
const v3 = (x, y, z) => new THREE.Vector3(x, y, z), of = (a) => v3(...a);
export const SUN_RADIANCE = K0.radiance;                       // irradiance / PI at normal incidence
export const atmosUniforms = {
  atCamPos: { value: v3(0, 0, 0) },                    // camera world position
  atCamWorld: { value: new THREE.Matrix4() },          // camera.matrixWorld
  atNearFar: { value: new THREE.Vector4(0.1, 16000, 1, 1) }, // near, far, tan(fov/2), aspect
  atSunDir: { value: SUN_DIR.clone() },                // direction TO the sun
  atSunCol: { value: v3(SUN_COLOR.r, SUN_COLOR.g, SUN_COLOR.b).multiplyScalar(SUN_RADIANCE) },
  atSH: { value: [v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0)] }, // ambient radiance L0 + L1 (x,y,z), cosine convolved
  atBeta: { value: of(K0.beta) },
  atZen: { value: of(K0.Z) }, atMid: { value: of(K0.M) }, atHor: { value: of(K0.H) }, atGlow: { value: of(K0.S) }, atBand: { value: of(K0.band) }, // sky overhead, in between, at the horizon; glow round the sun; band of evening light above the horizon
  atCloud: { value: of(K0.cloud) }, atCloudS: { value: of(K0.shade) },   // clouds: sunlit side, shaded side
  atAir: { value: new THREE.Vector4(K0.dust, K0.mist, K0.mistH, K0.mistY) }, // dust over the ground, mist: amount, height of the bank, where its floor is
  atRoom: { value: new THREE.Vector4(1, 1, 1, K0.room) },             // colour and strength of the baked light in rooms
  atLamp: { value: K0.lit ?? 1 }, // lamps behind closed windows: how many times as many as by day (city/rooms.js)
  atDay: { value: new THREE.Vector4(Math.tan(K0.el * Math.PI / 180), 1, 0, 0) }, // tangent of the sun's height, its strength against the start, how far the clouds have drifted (turns), part of the day
  ...NIGHT?.uniforms, atTime: { value: 0 },
  atWind: { value: v3(1, 0, 0) },                      // wind velocity, m/s
  atRes: { value: new THREE.Vector2(1280, 720) },      // size of the HDR target in pixels
  atLod: { value: 1 },
};

export const ATMOS_GLSL = /* glsl */`
#ifndef ATMOS_INCLUDED
#define ATMOS_INCLUDED
uniform highp vec3 atCamPos; uniform highp vec4 atNearFar; uniform highp vec3 atSunDir; uniform highp vec3 atSunCol; uniform highp vec3 atSH[4];
uniform highp vec3 atBeta, atZen, atMid, atHor, atGlow, atBand, atCloud, atCloudS; uniform highp vec4 atAir, atDay, atRoom; uniform highp float atTime; uniform highp vec3 atWind; uniform highp vec2 atRes; uniform highp float atLod;${NIGHT ? NIGHT.sky : `
// Clear-sky radiance without clouds or sun disc. dir must be unit length. glow: share of the light round the sun.
vec3 atmosSkyG(vec3 dir, float glow) {
  float y = max(dir.y, 0.0), c = dot(dir, atSunDir);
  vec3 s = mix(atZen, atMid, exp(-y * 3.1));
  s = mix(s, atHor, exp(-y * 9.5));
  float a = max(c, 0.0), hz = exp(-y * 4.0);
  s *= 0.90 + 0.22 * a * a + 0.10 * hz * c;                                   // brighter toward the sun, darker opposite
  s += glow * atGlow * (0.55 * pow(a, 9.0) * (0.35 + 0.65 * hz) + 1.3 * pow(a, 90.0)) + atBand * hz * hz * (0.25 + 0.75 * a * a + 0.25 * c);
  return s;
}
vec3 atmosSky(vec3 dir) { return atmosSkyG(dir, 1.0);`}
}
// Colour of the haze looking along dir (what everything fades to with distance). When the sun stands low, the haze before it must not swallow whoever stands there.
vec3 atmosHazeCol(vec3 dir) { vec3 d = normalize(vec3(dir.x, max(dir.y, 0.0) * 0.35 + 0.004, dir.z)); return ${NIGHT ? 'atmosSky(d)' : 'atmosSkyG(d, 1.0 - 0.75 * smoothstep(0.1, 0.8, atDay.w)) * (1.0 - 0.42 * smoothstep(0.2, 1.0, atDay.w))'}; }
// Transmittance per channel between the camera and a world position: thin air + a shallow dust layer over the valley floor.
vec3 atmosTransmit(highp vec3 wp) {
  highp vec3 d = wp - atCamPos; highp float L = length(d);
  highp float h0 = max(atCamPos.y, -5.0), h1 = max(wp.y, -5.0), dh = h1 - h0;
  highp float a = exp(-h0 / 900.0), b = exp(-h1 / 900.0);
  highp float air = abs(dh) > 1.0 ? (a - b) * 900.0 / dh : a;
  highp float a2 = exp(-h0 / 38.0), b2 = exp(-h1 / 38.0);
  highp float dust = abs(dh) > 0.5 ? (a2 - b2) * 38.0 / dh : a2;
  highp float mist = 0.0;
#if defined( LR_RICH ) || ${NIGHT ? 1 : 0}
  { highp float g0 = max(h0 - atAir.w, 0.0), g1 = max(h1 - atAir.w, 0.0), a3 = exp(-g0 / atAir.z), b3 = exp(-g1 / atAir.z); mist = abs(g1 - g0) > 0.5 ? abs((a3 - b3) * atAir.z / (g1 - g0)) : a3; } // a bank of mist or smog on the ground: nights, and High and Medium on a computer
#endif
  highp float tau = L * (air + atAir.x * dust + atAir.y * mist);
  return exp(-atBeta * tau);
}
vec3 atmosHaze(vec3 col, highp vec3 wp) {
  vec3 T = atmosTransmit(wp); return col * T + atmosHazeCol(normalize(wp - atCamPos)) * (1.0 - T);
}
// Ambient radiance (irradiance / PI) for a surface with unit normal n: multiply by albedo.
vec3 atmosAmbient(vec3 n) { return max(atSH[0] + atSH[1] * n.x + atSH[2] * n.y + atSH[3] * n.z, vec3(0.0)); }
// Sun radiance for a white Lambert surface facing the sun: multiply by albedo * max(dot(n, atSunDir), 0.0).
vec3 atmosSun() { return atSunCol; }
// Positive view-space distance along the camera axis from a depth texture sample.
highp float atmosViewZ(highp float d) { return atNearFar.x * atNearFar.y / (atNearFar.y - d * (atNearFar.y - atNearFar.x)); }
#endif
`;

/** Merge the shared uniforms into a ShaderMaterial (by reference, so they update by themselves). Returns the material. */
export function applyAtmos(m) { if (m.uniforms) for (const k in atmosUniforms) m.uniforms[k] = atmosUniforms[k]; return m; }

// CPU copy of atmosSky, used to integrate the ambient terms.
export function skyRadiance(d, out = v3(), k = K0, sun = SUN_DIR) {
  if (NIGHT) return NIGHT.radianceOf(d, sun, out, k); const y = Math.max(d.y, 0), c = d.dot(sun), a = Math.max(c, 0), hz = Math.exp(-y * 4), e1 = Math.exp(-y * 3.1), e2 = Math.exp(-y * 9.5), g = 0.9 + 0.22 * a * a + 0.1 * hz * c, s1 = 0.55 * a ** 9 * (0.35 + 0.65 * hz) + 1.3 * a ** 90;
  const { Z, M, H, S, band: B } = k, r = [0, 0, 0], s2 = hz * hz * (0.25 + 0.75 * a * a + 0.25 * c);
  for (let i = 0; i < 3; i++) { let s = Z[i] + (M[i] - Z[i]) * e1; s += (H[i] - s) * e2; r[i] = s * g + S[i] * s1 + B[i] * s2; }
  return out.set(r[0], r[1], r[2]);
}
export const SAND_ALBEDO = NIGHT ? NIGHT.albedo[JUNGLE ? 'jungle' : 'rest'] : JUNGLE ? [0.14, 0.145, 0.07] : CITY ? [0.20, 0.185, 0.165] : [0.50, 0.375, 0.255];
/** L0/L1 irradiance SH of sky above + sunlit desert below, at one moment of the day. k: a key of daylight.js, sun: direction, col: colour times radiance. Answers {sh: 4 x [r, g, b], ground: [r, g, b]}. */
export function integrateAmbient(k = K0, sun = SUN_DIR, col = atmosUniforms.atSunCol.value, N = 24) {
  const c = [0, 1, 2, 3].map(() => [0, 0, 0]), d = v3(), s = v3(); let W = 0; const E = [0, 0, 0];
  const go = (f) => { for (let i = 0; i < N; i++) for (let j = 0; j < N * 2; j++) { const y = -1 + 2 * (i + 0.5) / N, p = (j + 0.5) / (N * 2) * Math.PI * 2, r = Math.sqrt(1 - y * y); d.set(Math.cos(p) * r, y, Math.sin(p) * r); f(); } };
  go(() => { if (d.y > 0) { skyRadiance(d, s, k, sun); const w = d.y; E[0] += s.x * w; E[1] += s.y * w; E[2] += s.z * w; W += w; } });
  const g = [0, 1, 2].map((i) => SAND_ALBEDO[i] * (E[i] / W + col.getComponent(i) * sun.y * 0.8)); // radiance of the ground
  const n = N * N * 2;
  go(() => { if (d.y > 0) skyRadiance(d, s, k, sun); else s.set(g[0], g[1], g[2]); for (let i = 0; i < 3; i++) { const v = s.getComponent(i) / n; c[0][i] += v; c[1][i] += v * d.x * 2; c[2][i] += v * d.y * 2; c[3][i] += v * d.z * 2; } });
  return { sh: c, ground: g };
}
