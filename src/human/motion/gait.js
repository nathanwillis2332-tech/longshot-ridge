/*
 Gait tables from published human gait analysis (treadmill/overground means): spatio-temporal values, thigh and knee angles over swing,
 foot roll over stance. Everything between the rows is interpolated by speed. Angles in degrees, lengths for a 1.78 m body.
 Phase 0 = heel strike of that leg, d = duty factor (stance fraction), T = stride time.
*/
import { curve, lerp, clamp, D } from './mx.js';
const V = [0.35, 0.8, 1.3, 2.0, 3.0, 4.2, 5.5, 7.0];
const ROWS = {
  T:      [1.60, 1.24, 1.07, 0.87, 0.735, 0.665, 0.61, 0.56],
  d:      [0.72, 0.655, 0.62, 0.52, 0.375, 0.305, 0.255, 0.23],
  strike: [0.13, 0.245, 0.335, 0.335, 0.285, 0.30, 0.31, 0.32],   // ankle ahead of the hip at touch-down
  base:   [-0.012, -0.020, -0.034, -0.056, -0.066, -0.075, -0.088, -0.094], // mean pelvis height change
  amp:    [0.006, 0.013, 0.021, 0.026, 0.033, 0.034, 0.030, 0.027],       // vertical double bump (half amplitude)
  top:    [0.31, 0.31, 0.31, 0.37, 0.435, 0.405, 0.385, 0.375],           // phase of the highest point
  sway:   [0.036, 0.030, 0.023, 0.017, 0.010, 0.008, 0.006, 0.006],
  pyaw:   [2, 3.5, 5, 6, 7, 9, 11, 12],
  list:   [2, 3.2, 4.4, 5, 5, 5, 4.6, 4.6],
  cyaw:   [1, 2.5, 4, 6, 9, 12, 15, 16],
  lean:   [0.5, 1.5, 2.5, 5, 8.5, 12, 16, 18],
  width:  [0.075, 0.062, 0.052, 0.044, 0.034, 0.028, 0.024, 0.024],       // lateral ankle offset from the midline
  toeOut: [9, 8, 7, 6, 5, 4, 4, 4],
  ic:     [9, 15, 19, 15, 9, 2, -7, -9],     // foot pitch at contact (+ toes up)
  to:     [-40, -54, -64, -64, -62, -68, -74, -76],  // foot pitch at toe-off
  arm:    [6, 14, 21, 24, 28, 36, 46, 50],   // shoulder swing amplitude
  elbow:  [14, 17, 22, 45, 84, 92, 96, 98],
};
const NAMES = Object.keys(ROWS);
export function gaitParams(v, out) {
  v = clamp(v, V[0], V[V.length - 1]); let i = 0; while (i < V.length - 2 && v > V[i + 1]) i++; let t = (v - V[i]) / (V[i + 1] - V[i]);
  for (const n of NAMES) out[n] = lerp(ROWS[n][i], ROWS[n][i + 1], t); return out;
}
// Swing phase, u = 0 toe-off .. 1 next contact. thigh = segment angle from vertical (+ forward), knee = flexion, ank = dorsiflexion.
const SW = [
  { v: 1.3, thigh: curve([[0, -11], [.12, -5], [.3, 9], [.5, 20.5], [.72, 26], [.9, 24.5], [1, 22.5]]), knee: curve([[0, 39], [.14, 54], [.28, 62], [.45, 52], [.7, 20], [.9, 4], [1, 5]]), ank: curve([[0, -18], [.12, -15], [.3, -4], [.5, 1], [1, -1]]) },
  { v: 3.0, thigh: curve([[0, -21], [.12, -16], [.4, 14], [.65, 37], [.78, 39], [.9, 33], [1, 26]]), knee: curve([[0, 19], [.15, 45], [.38, 90], [.48, 95], [.7, 65], [.88, 23], [1, 16]]), ank: curve([[0, -21], [.15, -14], [.35, -3], [.7, 2], [1, 1]]) },
  { v: 5.5, thigh: curve([[0, -25], [.12, -20], [.4, 20], [.65, 56], [.78, 57], [.9, 44], [1, 32]]), knee: curve([[0, 21], [.2, 68], [.42, 114], [.52, 113], [.72, 80], [.9, 31], [1, 23]]), ank: curve([[0, -26], [.2, -12], [.4, 2], [.75, 5], [1, -4]]) },
];
const L1 = 0.4302, L2 = 0.4165;
/** Swing leg: forward and down offset of the ankle from the hip joint, foot pitch (rad, + toes up). */
export function swingFK(u, v, out) {
  const j = v < 3 ? 0 : 1, a = SW[j], b = SW[j + 1], t = clamp((v - a.v) / (b.v - a.v), 0, 1);
  const th = lerp(a.thigh(u), b.thigh(u), t) * D, kn = lerp(a.knee(u), b.knee(u), t) * D, an = lerp(a.ank(u), b.ank(u), t) * D, sh = th - kn;
  out.f = L1 * Math.sin(th) + L2 * Math.sin(sh); out.y = -(L1 * Math.cos(th) + L2 * Math.cos(sh)); out.pitch = sh + an; out.knee = kn; return out;
}
// Foot roll in stance q = 0..1: share of contact pitch left, share of push-off pitch reached (walk, run)
const icW = curve([[0, 1], [.06, .55], [.13, .08], [.18, 0], [1, 0]]), icR = curve([[0, 1], [.12, .3], [.22, 0], [1, 0]]);
const toW = curve([[0, 0], [.48, 0], [.62, .07], [.76, .26], [.88, .56], [1, 1]]), toR = curve([[0, 0], [.42, 0], [.56, .12], [.72, .38], [.86, .7], [1, 1]]);
export function stancePitch(q, ic, to, run) { return (lerp(icW(q), icR(q), run) * ic + lerp(toW(q), toR(q), run) * to) * D; }
export { L1 as THIGH, L2 as SHIN };
