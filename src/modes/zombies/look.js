// How a night of the dead looks: every value and piece of shader text the shared world reads from mode.look. Nothing here may import a file of the shared game except core/map.js: it is read before the game is loaded.
import * as THREE from 'three';
import { JUNGLE } from '../../core/map.js';
import { walls } from './walls.js';
import { lampUniforms, LAMP_LOOP, LAMP_DECL } from './world/lamplight.js';
const B = (m) => [1.00 / m, 0.97 / m, 0.93 / m], K = { band: [0, 0, 0], shade: [1, 1, 1], lamp: 1, room: 5.5, dust: 0.9, mistY: 0 };
/** The night: the moon climbs (in the jungle it sinks), the cloud drifts and tears open, the mist thickens towards the middle, and at the end the east turns pale. What the words mean: world/daylight.js. */
const NIGHT = [
  { ...K, k: 0, el: JUNGLE ? 47.28 : 18.43, sun: [0.66, 0.84, 1.0], radiance: 1.45, Z: [0.022, 0.034, 0.047], M: [0.022, 0.034, 0.047], H: [0.082, 0.112, 0.134], S: [0.60, 0.78, 0.95], cloud: [1, 1, 1], beta: B(1080), mist: 2.6, mistH: 5.5, shaft: .45, shaftIn: .8, expo: 1, amb: 1.6 },
  { ...K, k: 0.5, el: JUNGLE ? 40 : 27, sun: [0.62, 0.80, 1.0], radiance: 1.62, Z: [0.016, 0.027, 0.044], M: [0.016, 0.027, 0.044], H: [0.064, 0.096, 0.134], S: [0.62, 0.82, 1.05], cloud: [0.80, 0.92, 1.10], beta: B(1000), mist: 3.6, mistH: 7, shaft: .55, shaftIn: .85, expo: 1.04, amb: 1.68 },
  { ...K, k: 1, el: JUNGLE ? 31 : 35, sun: [0.74, 0.86, 1.0], radiance: 1.70, Z: [0.028, 0.036, 0.062], M: [0.028, 0.036, 0.062], H: [0.100, 0.112, 0.138], S: [0.66, 0.78, 0.95], cloud: [1.18, 1.06, 1.20], beta: B(1180), mist: 3.0, mistH: 6.5, shaft: .5, shaftIn: .85, expo: 0.98, amb: 1.6 },
];
export const look = {
  /** The moon (everything still calls it the sun). */
  day: NIGHT,
  air: {
    uniforms: { atFlash: { value: 0 } },                                  // lightning, 0..1
    albedo: { jungle: [0.045, 0.050, 0.030], rest: [0.075, 0.070, 0.058] },
    /** The same sky on the processor, for the light it gives. */
    radianceOf(d, sun, out, { Z, H, S: M }) { const y = Math.max(d.y, 0), a = Math.max(d.dot(sun), 0), e = Math.exp(-y * 5), g = 0.10 * a ** 6 + 0.45 * a ** 60; return out.set(...[0, 1, 2].map((i) => Z[i] + (H[i] - Z[i]) * e + M[i] * g)); },
    sky: ` uniform highp float atFlash;
// Radiance of the overcast night without the cloud picture. dir must be unit length.
vec3 atmosSky(vec3 dir) {
  float y = max(dir.y, 0.0), c = dot(dir, atSunDir), a = max(c, 0.0);
  vec3 s = mix(atZen, atHor, exp(-y * 5.0));
  s += atGlow * (0.10 * pow(a, 6.0) + 0.45 * pow(a, 60.0));                      // the moon behind the cloud
  return s * (1.0 + 7.0 * atFlash);`,
  },
  /** Storm cloud with the moon behind it. */
  sky: { k: 0.96, disc: '{ highp vec3 mq = d - atSunDir * s; float mr = length(mq) / 0.0165, rim = smoothstep(1.0, 0.90, mr), mv = texture2D(tCir, mq.xy * 9.0 + 0.37).b * 0.6 + texture2D(tCir, mq.yz * 21.0 + 0.11).g * 0.4, thin = smoothstep(0.03, 0.14, dot(c, vec3(0.33))); c += vec3(0.86, 0.93, 1.0) * ((s > 0.0 ? rim : 0.0) * (0.55 + 1.5 * mv) * sqrt(max(1.0 - mr * mr * 0.75, 0.0)) * 1.35 + 0.10 * smoothstep(0.985, 1.0, s)) * (0.22 + 0.78 * thin); }', fs: /* glsl */`
uniform sampler2D tCir; uniform float cirK;
vec3 skyFull(vec3 dir) {
  vec3 s = atmosSky(dir); float y = dir.y; if (y < 0.0) return s;
  float az = atan(dir.x, -dir.z) / 6.2831853 + atDay.z * 2.2, u = abs(fract(az * 2.0 + 0.25) * 2.0 - 1.0); float el = asin(clamp(y, 0.0, 1.0)) / 1.5707963;    // the picture twice round, every other time mirrored: no seam
  highp vec2 uv = vec2(u * 0.998 + 0.001, clamp(1.0 - el * 1.45, 0.02, 0.985)); uv.y = 1.0 - uv.y; vec3 c = textureGrad(tCir, uv, vec2(length(dFdx(dir)) * 0.32, 0.0), vec2(0.0, length(dFdy(dir)) * 0.6)).rgb;
  float over = smoothstep(0.62, 0.95, el); c = mix(c, vec3(0.012, 0.018, 0.026), over * 0.7);
  float lit = max(dot(dir, atSunDir), 0.0); c *= vec3(0.50, 0.53, 0.55) * atCloud * (1.0 + 2.2 * pow(lit, 5.0) + 5.0 * pow(lit, 40.0)); c += c * atFlash * 9.0 + vec3(0.10, 0.12, 0.16) * atFlash * smoothstep(0.02, 0.10, dot(c, vec3(0.33)));
  return mix(s, c, smoothstep(0.015, 0.17, y) * cirK);
}` },
  lights: { uniforms: lampUniforms, loop: LAMP_LOOP, decl: LAMP_DECL },
  indoor: '0.40, 0.40, 0.42',
  rooms: { share: .05, lamp: .5, flicker: 1, day: 1.2 },                    // behind the city's closed windows: a few lamps are still on, and none of them burns steadily
  roomTint: 'vec3(0.86, 0.96, 1.08)',                                       // moonlight on the walls of a room
  /** times expo of the day. */
  exposure: (s) => (s.phone ? 1.38 : 1.06),                                 // phones are looked at in lit rooms
  wood: 'vec3(0.42, 0.45, 0.50)',
  scatter: { dust: 'vec3(0.045, 0.040, 0.026)', stone: 'vec3(0.52, 0.58, 0.66)', rock: 'vec3(0.60, 0.72, 0.86)', rockDust: 'vec3(0.040, 0.044, 0.024) * (0.7 + 0.6', rough: ['0.50', '0.9'], plant: 'vec3(0.30, 0.33, 0.30), vec3(0.52, 0.48, 0.36)' },
  /** Dead trees everywhere, in groups. */
  trees: { z0: -1000, z1: 20, keep: 1.5, road: 7, size: [2.4, 5.6], count: (r) => (r() < 0.75 ? 1 + (r() * 3 | 0) : 0), free: (x, z) => Math.abs(x) < 26 && z > -40 },
  /** Wet paving, deeper puddles, little colour left in the green. */
  night: true,
  jungleGround: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15))), diffuseColor.rgb, 0.45) * vec3(0.58, 0.60, 0.62); ',
  leaves: 'diffuseColor.rgb = mix(vec3(dot(diffuseColor.rgb, vec3(0.30, 0.55, 0.15))), diffuseColor.rgb, 0.40) * vec3(0.62, 0.66, 0.70); ',
  /** Chips of stone, sand and wood; blood on the ground. */
  chips: { rock: [0.12, 0.10, 0.08], sand: [0.09, 0.072, 0.052], wood: [0.16, 0.12, 0.085] },
  blood: '(mix(vec3(0.150, 0.0085, 0.006), vec3(0.090, 0.0045, 0.003), wet) * L + vec3(0.0065, 0.0004, 0.0003))',
  /** The walls of the town were one material everywhere; each house picks its own: plaster, brick or painted boards. */
  skin: (id) => { let h = 7; for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) >>> 0; return [0, 1, 12, 1, 12, 0, 12, 1][h % 8]; },
  walls,
  /** Dust, grit and spray by moonlight. */
  dust: { SAND: JUNGLE ? [0.075, 0.062, 0.045] : [0.105, 0.088, 0.066], PALE: JUNGLE ? [0.090, 0.075, 0.055] : [0.125, 0.105, 0.082], GRAVEL: JUNGLE ? [0.085, 0.072, 0.054] : [0.13, 0.125, 0.115], ROCK: [0.24, 0.23, 0.215], MUD: [0.30, 0.27, 0.235], CONC: [0.32, 0.31, 0.29], DIRT: [0.10, 0.082, 0.060], TAN: [0.11, 0.092, 0.0705], water: [[0.22, 0.25, 0.27], [0.20, 0.23, 0.25], [0.20, 0.23, 0.24]], still: true },
};
