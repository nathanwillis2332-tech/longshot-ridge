// Atmosphere model shared by every surface, particle and the sky itself.
//  - ATMOS_GLSL: declarations + functions for raw ShaderMaterials (vertex or fragment, GLSL ES 3.00 via three's ShaderMaterial).
//  - atmosUniforms: live uniform objects. Merge them by reference: Object.assign(material.uniforms, atmosUniforms) or applyAtmos(material).
// Radiance units: a white Lambert surface facing the sun has radiance ~ sunCol. Flat sunlit sand is ~0.45.
import * as THREE from 'three';
import { SUN_DIR, SUN_COLOR } from './sun.js';
import { CITY, JUNGLE } from '../core/map.js';
import { mode } from '../core/mode.js';
// clear desert morning, or the city after rain: veiled sun, grey-gold cloud, river mist
const AIR = JUNGLE ? { Z: [.17, .27, .50], M: [.36, .47, .65], H: [.58, .64, .67], S: [1, .90, .70] } : CITY ? { Z: [.40, .44, .51], M: [.54, .585, .655], H: [.50, .505, .505], S: [1, .78, .52] } : { Z: [0.115, 0.235, 0.6], M: [0.3, 0.44, 0.735], H: [0.56, 0.555, 0.56], S: [1, 0.74, 0.46] }, G3 = (v) => `vec3(${v.map((x) => x.toFixed(4)).join(', ')})`;

const NIGHT = mode.look.air; // a mode with an air of its own (modes/zombies/look.js)
const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
export const SUN_RADIANCE = NIGHT ? NIGHT.radiance : JUNGLE ? 4.2 : CITY ? 3.3 : 4.1;                       // irradiance / PI at normal incidence
export const atmosUniforms = {
  atCamPos: { value: v3(0, 0, 0) },                    // camera world position
  atCamWorld: { value: new THREE.Matrix4() },          // camera.matrixWorld
  atNearFar: { value: new THREE.Vector4(0.1, 16000, 1, 1) }, // near, far, tan(fov/2), aspect
  atSunDir: { value: SUN_DIR.clone() },                // direction TO the sun
  atSunCol: { value: v3(SUN_COLOR.r, SUN_COLOR.g, SUN_COLOR.b).multiplyScalar(SUN_RADIANCE) },
  atSH: { value: [v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0), v3(0, 0, 0)] }, // ambient radiance L0 + L1 (x,y,z), cosine convolved
  atBeta: { value: NIGHT ? v3(...NIGHT.beta) : JUNGLE ? v3(1.00, 1.10, 1.30).multiplyScalar(1 / 4300) : CITY ? v3(1.00, 1.04, 1.10).multiplyScalar(1 / 2600) : v3(1.00, 1.18, 1.52).multiplyScalar(1 / 10500) },
  ...NIGHT?.uniforms, atTime: { value: 0 },
  atWind: { value: v3(1, 0, 0) },                      // wind velocity, m/s
  atRes: { value: new THREE.Vector2(1280, 720) },      // size of the HDR target in pixels
  atLod: { value: 1 },
};

export const ATMOS_GLSL = /* glsl */`
#ifndef ATMOS_INCLUDED
#define ATMOS_INCLUDED
uniform highp vec3 atCamPos; uniform highp vec4 atNearFar; uniform highp vec3 atSunDir; uniform highp vec3 atSunCol; uniform highp vec3 atSH[4];
uniform highp vec3 atBeta; uniform highp float atTime; uniform highp vec3 atWind; uniform highp vec2 atRes; uniform highp float atLod;${NIGHT ? NIGHT.sky : `
// Clear-sky radiance without clouds or sun disc. dir must be unit length.
vec3 atmosSky(vec3 dir) {
  float y = max(dir.y, 0.0), c = dot(dir, atSunDir);
  vec3 zen = ${G3(AIR.Z)}, mid = ${G3(AIR.M)}, hor = ${G3(AIR.H)};
  vec3 s = mix(zen, mid, exp(-y * 3.1));
  s = mix(s, hor, exp(-y * 9.5));
  float a = max(c, 0.0), hz = exp(-y * 4.0);
  s *= 0.90 + 0.22 * a * a + 0.10 * hz * c;                                   // brighter toward the sun, darker opposite
  s += ${G3(AIR.S)} * (0.55 * pow(a, 9.0) * (0.35 + 0.65 * hz) + 1.3 * pow(a, 90.0));
  return s;`}
}
// Colour of the haze looking along dir (what everything fades to with distance).
vec3 atmosHazeCol(vec3 dir) { vec3 d = normalize(vec3(dir.x, max(dir.y, 0.0) * 0.35 + 0.004, dir.z)); return atmosSky(d); }
// Transmittance per channel between the camera and a world position: thin air + a shallow dust layer over the valley floor.
vec3 atmosTransmit(highp vec3 wp) {
  highp vec3 d = wp - atCamPos; highp float L = length(d);
  highp float h0 = max(atCamPos.y, -5.0), h1 = max(wp.y, -5.0), dh = h1 - h0;
  highp float a = exp(-h0 / 900.0), b = exp(-h1 / 900.0);
  highp float air = abs(dh) > 1.0 ? (a - b) * 900.0 / dh : a;
  highp float a2 = exp(-h0 / 38.0), b2 = exp(-h1 / 38.0);
  highp float dust = abs(dh) > 0.5 ? (a2 - b2) * 38.0 / dh : a2;
  highp ${NIGHT ? NIGHT.haze : ''}float tau = L * (air + ${NIGHT ? NIGHT.dust : '0.45 * dust'});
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
export function skyRadiance(d, out = v3()) {
  if (NIGHT) return NIGHT.radianceOf(d, SUN_DIR, out); const y = Math.max(d.y, 0), c = d.dot(SUN_DIR), a = Math.max(c, 0), hz = Math.exp(-y * 4), e1 = Math.exp(-y * 3.1), e2 = Math.exp(-y * 9.5), g = 0.9 + 0.22 * a * a + 0.1 * hz * c, s1 = 0.55 * a ** 9 * (0.35 + 0.65 * hz) + 1.3 * a ** 90;
  const { Z, M, H, S } = AIR, r = [0, 0, 0];
  for (let i = 0; i < 3; i++) { let s = Z[i] + (M[i] - Z[i]) * e1; s += (H[i] - s) * e2; r[i] = s * g + S[i] * s1; }
  return out.set(r[0], r[1], r[2]);
}
export const SAND_ALBEDO = NIGHT ? NIGHT.albedo[JUNGLE ? 'jungle' : 'rest'] : JUNGLE ? [0.14, 0.145, 0.07] : CITY ? [0.20, 0.185, 0.165] : [0.50, 0.375, 0.255];
/** L0/L1 irradiance SH of sky above + sunlit desert below. */
export function integrateAmbient() {
  const c = [0, 1, 2, 3].map(() => [0, 0, 0]), d = v3(), s = v3(), N = 48; let W = 0; const E = [0, 0, 0];
  const go = (f) => { for (let i = 0; i < N; i++) for (let j = 0; j < N * 2; j++) { const y = -1 + 2 * (i + 0.5) / N, p = (j + 0.5) / (N * 2) * Math.PI * 2, r = Math.sqrt(1 - y * y); d.set(Math.cos(p) * r, y, Math.sin(p) * r); f(); } };
  go(() => { if (d.y > 0) { skyRadiance(d, s); const w = d.y; E[0] += s.x * w; E[1] += s.y * w; E[2] += s.z * w; W += w; } });
  const g = [0, 1, 2].map((i) => SAND_ALBEDO[i] * (E[i] / W + atmosUniforms.atSunCol.value.getComponent(i) * SUN_DIR.y * 0.8)); // radiance of the ground
  const n = N * N * 2;
  go(() => { if (d.y > 0) skyRadiance(d, s); else s.set(g[0], g[1], g[2]); for (let i = 0; i < 3; i++) { const v = s.getComponent(i) / n; c[0][i] += v; c[1][i] += v * d.x * 2; c[2][i] += v * d.y * 2; c[3][i] += v * d.z * 2; } });
  for (let k = 0; k < 4; k++) atmosUniforms.atSH.value[k].set(c[k][0], c[k][1], c[k][2]);
  return { ground: g };
}
