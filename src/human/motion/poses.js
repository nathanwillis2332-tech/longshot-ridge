/*
 Stance key poses and the transitions between them. Root space: Y up, +Z forward, +X the character's left, ground plane y = 0. Degrees and metres
 in the tables, radians at run time. Pitch + = leaning forward / looking down, yaw + = to the left, side + = left shoulder up.
 Feet: x,z = where the ankle stands when flat, yaw, pitch (- = heel raised about the ball), lie = 1 when the foot rests on the ground passively at height h.
*/
import { D, s5, lerp } from './mx.js';
export const KEYS = ['hx', 'hy', 'hz', 'pyaw', 'ppitch', 'pside', 'ptwist', 'cyaw', 'cpitch', 'cside', 'ctwist', 'hyaw', 'hpitch', 'hroll',
  'fxL', 'fzL', 'fyawL', 'fpitchL', 'frollL', 'flieL', 'fhL', 'kxL', 'kyL', 'kzL', 'fxR', 'fzR', 'fyawR', 'fpitchR', 'frollR', 'flieR', 'fhR', 'kxR', 'kyR', 'kzR',
  'gL', 'gxL', 'gzL', 'gR', 'gxR', 'gzR', 'exL', 'eyL', 'ezL', 'exR', 'eyR', 'ezR', 'elbowDown', 'tilt', 'clav', 'look'];
export const I = Object.fromEntries(KEYS.map((k, i) => [k, i])); export const N = KEYS.length;
const ANG = new Set(['pyaw', 'ppitch', 'pside', 'ptwist', 'cyaw', 'cpitch', 'cside', 'ctwist', 'hyaw', 'hpitch', 'hroll', 'fyawL', 'fpitchL', 'frollL', 'fyawR', 'fpitchR', 'frollR']);
const base = { hx: 0, hy: 0.957, hz: 0, fxL: 0.108, fzL: 0.02, fyawL: 11, fhL: 0.085, kxL: 0.12, kyL: 0, kzL: 1, fxR: -0.112, fzR: -0.035, fyawR: -15, fhR: 0.085, kxR: -0.12, kyR: 0, kzR: 1,
  exL: 0.55, eyL: -0.75, ezL: -0.35, exR: -0.6, eyR: -0.75, ezR: -0.3, look: 1 };
const defs = {
  stand: { ppitch: 1.5, cpitch: 2, hz: 0.0 },
  standAim: { hy: 0.915, hz: 0.015, pyaw: -22, ppitch: 4, cyaw: -35, cpitch: 15, cside: 7, fxL: 0.10, fzL: 0.19, fyawL: 4, fxR: -0.15, fzR: -0.20, fyawR: -42, kxL: 0.05, kxR: -0.5 },
  crouch: { hy: 0.63, hz: -0.095, ppitch: 26, cpitch: 34, fxL: 0.13, fzL: 0.16, fyawL: 12, fxR: -0.14, fzR: -0.17, fyawR: -20, fpitchR: -26, kxL: 0.28, kxR: -0.34, tilt: 0.1 },
  crouchAim: { hy: 0.66, hz: -0.06, pyaw: -18, ppitch: 20, cyaw: -28, cpitch: 28, cside: 7, fxL: 0.11, fzL: 0.24, fyawL: 4, fxR: -0.17, fzR: -0.22, fyawR: -36, fpitchR: -28, kxL: 0.15, kxR: -0.55, tilt: 0.1 },
  hide: { hy: 0.50, hz: -0.10, ppitch: 26, cpitch: 44, cside: 3, hpitch: 14, fxL: 0.14, fzL: 0.18, fyawL: 14, fxR: -0.14, fzR: -0.16, fyawR: -20, fpitchR: -38, kxL: 0.34, kxR: -0.36, tilt: 0.1 },
  kneel: { hy: 0.478, hz: -0.012, ppitch: 6, cpitch: 11, fxL: 0.125, fzL: 0.40, fyawL: 8, fxR: -0.125, fzR: -0.40, fyawR: -6, fpitchR: -64, kxL: 0.12, kyL: 0.3, kxR: -0.10, kyR: -0.6, kzR: 1, tilt: 0.3 },
  kneelAim: { hy: 0.455, hz: -0.035, pyaw: -24, ppitch: 9, cyaw: -32, cpitch: 20, cside: 6, fxL: 0.115, fzL: 0.40, fyawL: -4, fxR: -0.165, fzR: -0.39, fyawR: -32, fpitchR: -64, kxL: 0.02, kyL: 0.3, kxR: -0.45, kyR: -0.6, kzR: 0.9, tilt: 0.3 },
  // both knees and the left hand down, rifle hand forward
  fours: { hy: 0.475, hz: 0.045, ppitch: 58, cpitch: 72, cside: 5, hpitch: 18, fxL: 0.12, fzL: -0.52, fyawL: 6, fpitchL: -66, fxR: -0.13, fzR: -0.50, fyawR: -8, fpitchR: -66, kxL: 0.15, kyL: -1, kzL: 0.2, kxR: -0.15, kyR: -1, kzR: 0.2,
    gL: 1, gxL: 0.24, gzL: 0.60, tilt: 0.8 },
  // hips going down and back legs sliding out, weight on hand and forearm
  low: { hy: 0.265, hz: 0.045, ppitch: 74, cpitch: 66, cside: 3, hpitch: 10, fxL: 0.20, fzL: -0.80, fyawL: 34, fpitchL: -70, flieL: 0.5, fhL: 0.10, fxR: -0.19, fzR: -0.84, fyawR: -36, fpitchR: -74, flieR: 0.6, fhR: 0.10, kxL: 0.6, kyL: -1, kzL: 0, kxR: -0.6, kyR: -1, kzR: 0,
    gL: 0.8, gxL: 0.26, gzL: 0.62, elbowDown: 0.6, exL: 1, eyL: -0.4, ezL: 0, exR: -1, eyR: -0.4, ezR: 0, tilt: 1 },
  prone: { hy: 0.118, hz: 0.03, ppitch: 86, cpitch: 65, hpitch: 0, fxL: 0.31, fzL: -0.80, fyawL: 116, fpitchL: 0, frollL: 78, flieL: 1, fhL: 0.058, fxR: -0.27, fzR: -0.82, fyawR: -112, fpitchR: 0, frollR: -78, flieR: 1, fhR: 0.058,
    kxL: 1, kyL: -0.75, kzL: 0, kxR: -1, kyR: -0.75, kzR: 0, elbowDown: 1, exL: 1, eyL: -0.3, ezL: 0.1, exR: -1, eyR: -0.3, ezR: 0, tilt: 1 },
  // seated: root is placed so the hips rest on the seat; feet are carried by the platform
  sit: { hy: 0.42, hz: 0, ppitch: -9, cpitch: 9, fxL: 0.17, fzL: 0.36, fyawL: 13, fxR: -0.15, fzR: 0.42, fyawR: -10, kxL: 0.25, kyL: 0.8, kxR: -0.2, kyR: 0.8, kzL: 0.6, kzR: 0.6 },
  bench: { hy: 0.53, hz: -0.42, ppitch: -4, cpitch: 15, hpitch: 2, fxL: 0.17, fzL: 0.06, fyawL: 14, fxR: -0.16, fzR: 0.0, fyawR: -12, kxL: 0.25, kyL: 0.5, kzL: 1, kxR: -0.22, kyR: 0.5, kzR: 1 }, // on a bench or crate: feet stay on the ground in front of it
  sitOut: { hy: 0.42, hz: 0, ppitch: -6, cpitch: 7, fxL: 0.17, fzL: 0.57, fyawL: 12, fpitchL: -16, fxR: -0.15, fzR: 0.54, fyawR: -9, fpitchR: -20, kxL: 0.2, kxR: -0.15 },
  ride: { hy: 0.74, hz: -0.02, ppitch: 2, cpitch: 8, fxL: 0.43, fzL: 0.12, fyawL: 16, fpitchL: 6, fxR: -0.43, fzR: 0.10, fyawR: -16, fpitchR: 6, kxL: 0.75, kyL: 0.4, kzL: 1, kxR: -0.75, kyR: 0.4, kzR: 1 }, // astride: hips on the saddle, legs hang down the flanks
  drive: { hy: 0.30, hz: 0, ppitch: -16, cpitch: -9, hpitch: 2, fxL: 0.15, fzL: 0.50, fyawL: 8, fpitchL: 24, fxR: -0.10, fzR: 0.56, fyawR: -6, fpitchR: 30, kxL: 0.3, kyL: 1, kzL: 0.3, kxR: -0.2, kyR: 1, kzR: 0.3 },
  gunner: { hy: 0.915, hz: -0.02, ppitch: 7, cpitch: 11, hpitch: 2, fxL: 0.17, fzL: 0.13, fyawL: 10, fxR: -0.18, fzR: -0.15, fyawR: -26, exL: 0.9, eyL: -0.5, exR: -0.9, eyR: -0.5 },
  // dismount helpers
  air: { hy: 0.86, hz: -0.02, ppitch: 9, cpitch: 16, fxL: 0.14, fzL: 0.18, fyawL: 8, fpitchL: -28, flieL: 1, fhL: 0.24, fxR: -0.13, fzR: -0.10, fyawR: -8, fpitchR: -38, flieR: 1, fhR: 0.13, kxL: 0.15, kxR: -0.15 },
  land: { hy: 0.56, hz: -0.13, ppitch: 32, cpitch: 44, hpitch: 6, fxL: 0.15, fzL: 0.14, fyawL: 12, fxR: -0.15, fzR: -0.08, fyawR: -15, kxL: 0.3, kxR: -0.3 },
  climb1: { hy: 0.90, hz: 0.02, ppitch: 16, cpitch: 20, fxL: 0.13, fzL: 0.36, fyawL: 6, flieL: 1, fhL: 0.62, fxR: -0.11, fzR: -0.06, fyawR: -10, kxL: 0.35, kyL: 0.5 },
};
export const POSE = {};
for (const [n, d] of Object.entries(defs)) { const o = { ...base, ...d }, a = new Float64Array(N); KEYS.forEach((k, i) => (a[i] = (o[k] || 0) * (ANG.has(k) ? D : 1))); POSE[n] = a; }

/*
 Transitions. path: [time, pose] keys between the start (a snapshot of whatever the body is doing) and the target stance; feet: [foot 0=L 1=R, start, duration, arc height, pose whose foot home it goes to].
 Longer routes are chained (stand -> kneel -> prone) and flow through the middle pose without stopping.
*/
const SEG = {
  'stand>crouch': { dur: 0.42, path: [], feet: [[0, 0.02, 0.3, 0.05], [1, 0.12, 0.28, 0.035]] },
  'crouch>stand': { dur: 0.5, path: [], feet: [[1, 0.06, 0.3, 0.04], [0, 0.2, 0.3, 0.05]] },
  'stand>kneel': { dur: 0.72, path: [[0.3, 'crouch', 0.62]], feet: [[0, 0, 0.34, 0.07], [1, 0.16, 0.34, 0.06]] },
  'kneel>stand': { dur: 0.78, path: [[0.38, 'crouch', 0.7]], feet: [[1, 0.24, 0.36, 0.06], [0, 0.5, 0.3, 0.05]] },
  'stand>bench': { dur: 1.0, path: [[0.5, 'crouch', 0.5]], feet: [[0, 0.05, 0.34, 0.05], [1, 0.34, 0.34, 0.05]] },
  'bench>stand': { dur: 0.9, path: [[0.42, 'crouch', 0.6]], feet: [[1, 0.36, 0.34, 0.05], [0, 0.56, 0.3, 0.05]] },
  'crouch>kneel': { dur: 0.42, path: [], feet: [[0, 0, 0.26, 0.05], [1, 0.08, 0.28, 0.05]] },
  'kneel>crouch': { dur: 0.42, path: [], feet: [[1, 0.06, 0.3, 0.05], [0, 0.14, 0.26, 0.05]] },
  'kneel>prone': { dur: 0.94, path: [[0.32, 'fours', 1], [0.64, 'low', 1]], feet: [[0, 0.12, 0.30, 0.09, 'fours'], [1, 0.02, 0.24, 0.02, 'fours'], [1, 0.36, 0.40, 0.02], [0, 0.46, 0.44, 0.02]] },
  'prone>kneel': { dur: 1.0, path: [[0.34, 'low', 1], [0.62, 'fours', 1]], feet: [[1, 0.08, 0.40, 0.02, 'fours'], [0, 0.20, 0.36, 0.03, 'fours'], [0, 0.62, 0.34, 0.09], [1, 0.70, 0.28, 0.02]] },
};
const ROUTE = { 'stand>prone': ['stand>kneel', 'kneel>prone'], 'prone>stand': ['prone>kneel', 'kneel>stand'], 'crouch>prone': ['crouch>kneel', 'kneel>prone'], 'prone>crouch': ['prone>kneel', 'kneel>crouch'] };
const TIGHT = 0.96; // chained segments overlap a little so stand -> prone lands at 1.6 s
/** -> {dur, keys:[{t, pose, w}], feet:[{i,t0,dur,arc,pose}]}; last key is the target stance itself. */
export function transition(from, to) {
  const k = from + '>' + to, names = ROUTE[k] || (SEG[k] ? [k] : null); if (!names) return null; const r = { dur: 0, keys: [], feet: [], from, to }; let t = 0;
  names.forEach((n, j) => { const s = SEG[n], end = n.split('>')[1], f = j < names.length - 1 ? TIGHT : 1;
    for (const p of s.path) r.keys.push({ t: t + p[0] * f, pose: p[1], w: p[2] ?? 1 }); for (const e of s.feet) r.feet.push({ i: e[0], t0: t + e[1] * f, dur: e[2], arc: e[3], pose: e[4] || end });
    t += s.dur * f; r.keys.push({ t, pose: end, w: 1 }); });
  r.dur = t; return r;
}
/** Evaluate a Catmull-Rom path through snapshot + keys at time t into out. val(i) are pose arrays, T times. */
export function evalPath(T, V, t, out) {
  const n = T.length; if (t >= T[n - 1]) { out.set(V[n - 1]); return; } let i = 0; while (i < n - 2 && t > T[i + 1]) i++;
  const h = T[i + 1] - T[i], x0 = Math.max(0, (t - T[i]) / h); const x = n === 2 ? s5(x0) : x0, x2 = x * x, x3 = x2 * x, a = V[i], b = V[i + 1], p = i > 0 ? V[i - 1] : null, q = i < n - 2 ? V[i + 2] : null;
  const h00 = 2 * x3 - 3 * x2 + 1, h10 = x3 - 2 * x2 + x, h01 = -2 * x3 + 3 * x2, h11 = x3 - x2;
  for (let k = 0; k < out.length; k++) {
    let ma = 0, mb = 0; // zero speed at the ends, monotone slopes inside
    if (p) { const d0 = (a[k] - p[k]) / (T[i] - T[i - 1]), d1 = (b[k] - a[k]) / h; ma = d0 * d1 > 0 ? 2 * d0 * d1 / (d0 + d1) : 0; }
    if (q) { const d0 = (b[k] - a[k]) / h, d1 = (q[k] - b[k]) / (T[i + 2] - T[i + 1]); mb = d0 * d1 > 0 ? 2 * d0 * d1 / (d0 + d1) : 0; }
    out[k] = h00 * a[k] + h10 * h * ma + h01 * b[k] + h11 * h * mb;
  }
}
export const mixPose = (out, a, b, w) => { for (let k = 0; k < out.length; k++) out[k] = lerp(a[k], b[k], w); };
/** Weapon carries, in the frame of the upper chest: grip position relative to the upperChest joint, then yaw/pitch/roll of the muzzle direction. */
export const HOLDS = {
  ready:  { p: [-0.125, -0.150, 0.235], r: [38, 34, 12] },     // low ready: butt near the shoulder, muzzle down-left
  kneel:  { p: [-0.125, -0.165, 0.255], r: [34, 2, 10] },
  low:    { p: [-0.150, -0.270, 0.205], r: [58, 24, 18] },     // relaxed carry across the belly
  port:   { p: [-0.130, -0.225, 0.235], r: [56, -30, 10] },    // muzzle up-left while jogging
  run:    { p: [-0.120, -0.215, 0.235], r: [64, -16, 8] },
  smg:    { p: [-0.115, -0.135, 0.245], r: [30, 30, 8] },
  heavy:  { p: [-0.145, -0.245, 0.215], r: [48, 26, 10] },
  rpg:    { p: [-0.135, -0.135, 0.225], r: [34, -46, 6] },     // launcher across the chest, rocket up
  sit:    { p: [-0.135, -0.315, 0.275], r: [66, -14, 6] },
  sling:  { p: [0.02, 0.02, -0.180], r: [100, 62, 90] },       // on the back, muzzle down
  high:   { p: [-0.105, -0.150, 0.215], r: [24, -62, 6] },     // against a wall: muzzle up, gun close to the chest
  crawl:  { p: [-0.10, 0.27, 0.13], r: [38, -52, 10] },
  hand:   { p: [-0.29, -0.33, 0.13], r: [10, 26, 4] },         // one-handed, right side
  hip:    { p: [-0.235, -0.250, 0.150], r: [4, 6, -12] },      // one-handed, fired from the hip
};
for (const h of Object.values(HOLDS)) h.r = h.r.map((x) => x * D);
