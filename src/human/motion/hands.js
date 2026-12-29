// Finger poses and hand orientation helpers. Rest hand (left): fingers F=(.707,-.707,0), palm N=(-.707,-.707,0), thumb side T=+Z. Right is mirrored in x.
import * as THREE from 'three';
import { D, basisXY } from './mx.js';
const F = ['index', 'middle', 'ring', 'pinky'];
// per finger [mcp, pip, dip, spread] degrees of curl toward the palm; thumb [flex, opposition, tip, tip2]
const P = {
  relaxed:   { index: [18, 26, 16, 2], middle: [22, 32, 18, 0], ring: [27, 36, 20, -1], pinky: [30, 38, 22, -3], thumb: [8, 16, 14, 12] },
  flat:      { index: [2, 4, 3, 4], middle: [2, 4, 3, 0], ring: [3, 5, 3, -3], pinky: [4, 7, 4, -7], thumb: [-8, 4, 4, 4] },
  spread:    { index: [-4, 6, 4, 9], middle: [-3, 6, 4, 1], ring: [-2, 7, 4, -6], pinky: [0, 9, 5, -14], thumb: [-18, 0, 6, 4] },
  fist:      { index: [82, 96, 58, 0], middle: [84, 98, 60, 0], ring: [84, 98, 60, 0], pinky: [82, 94, 58, 0], thumb: [22, 46, 42, 38] },
  rifleGripR:{ index: [8, 13, 8, 3], middle: [58, 74, 40, 0], ring: [62, 76, 42, 0], pinky: [64, 74, 42, -2], thumb: [2, 58, 14, 10] },
  trigger:   { index: [26, 62, 34, 4], middle: [58, 74, 40, 0], ring: [62, 76, 42, 0], pinky: [64, 74, 42, -2], thumb: [2, 58, 14, 10] },
  rifleGripL:{ index: [40, 52, 26, 4], middle: [44, 54, 28, 1], ring: [47, 54, 28, -2], pinky: [50, 52, 28, -4], thumb: [-14, 2, 10, 8] },
  boltR:     { index: [44, 58, 34, 0], middle: [52, 66, 38, 0], ring: [66, 76, 44, 0], pinky: [70, 76, 44, 0], thumb: [18, 34, 26, 18] },
  magL:      { index: [30, 50, 26, 3], middle: [32, 52, 28, 0], ring: [36, 54, 28, -2], pinky: [40, 54, 28, -4], thumb: [8, 34, 20, 14] },
  wheel:     { index: [56, 66, 38, 1], middle: [60, 68, 40, 0], ring: [62, 68, 40, 0], pinky: [62, 66, 40, -1], thumb: [10, 34, 26, 20] },
  rearBag:   { index: [52, 70, 40, 2], middle: [56, 74, 42, 0], ring: [60, 74, 42, 0], pinky: [62, 72, 42, -2], thumb: [12, 30, 26, 22] },
  point:     { index: [0, 5, 4, 0], middle: [66, 86, 50, 0], ring: [72, 90, 52, 0], pinky: [74, 88, 52, 0], thumb: [18, 42, 36, 30] },
  prop:      { index: [26, 32, 20, 2], middle: [30, 36, 22, 0], ring: [34, 38, 22, -1], pinky: [36, 38, 22, -2], thumb: [6, 18, 14, 12] },
};
const LIST = []; for (const f of F) for (let k = 1; k <= 3; k++) LIST.push(f + k); LIST.push('thumb1', 'thumb2', 'thumb3');
export const FINGER_BONES = LIST;
/** Flattened poses: 12 finger curls + 4 spreads + 4 thumb values (radians). */
export const FINGER_POSES = Object.fromEntries(Object.entries(P).map(([n, p]) => [n, new Float32Array([...F.flatMap((f) => p[f].slice(0, 3)), ...F.map((f) => p[f][3]), ...p.thumb].map((x) => x * D))]));
const q1 = new THREE.Quaternion(), q2 = new THREE.Quaternion(), ax = new THREE.Vector3();
const N = [new THREE.Vector3(-Math.SQRT1_2, -Math.SQRT1_2, 0), new THREE.Vector3(Math.SQRT1_2, -Math.SQRT1_2, 0)];
const FD = [new THREE.Vector3(Math.SQRT1_2, -Math.SQRT1_2, 0), new THREE.Vector3(-Math.SQRT1_2, -Math.SQRT1_2, 0)];
/** side 0 = L, 1 = R; v = current 20 values */
export function applyFingers(bones, side, v) {
  const s = side ? 'R' : 'L', sg = side ? 1 : -1; let k = 0;
  for (let f = 0; f < 4; f++) for (let j = 1; j <= 3; j++) {
    const b = bones[F[f] + j + s]; ax.set(0, 0, sg); b.quaternion.setFromAxisAngle(ax, v[k++]);
    if (j === 1) { q1.setFromAxisAngle(N[side], v[12 + f] * -sg); b.quaternion.premultiply(q1); }
  }
  // thumb: opposition about the finger axis (swings it in front of the palm), then flexion across the palm
  const t = 16, b1 = bones['thumb1' + s];
  q1.setFromAxisAngle(FD[side], v[t + 1] * sg); q2.setFromAxisAngle(ax.set(FD[side].x * 0.2 + N[side].x * 0.98, FD[side].y * 0.2 + N[side].y * 0.98, 0).normalize(), v[t] * sg); b1.quaternion.multiplyQuaternions(q1, q2);
  bones['thumb2' + s].quaternion.setFromAxisAngle(ax, v[t + 2] * sg); bones['thumb3' + s].quaternion.setFromAxisAngle(ax, v[t + 3] * sg);
}
// Rest basis inverse: x = fingers, y = palm normal
const RI = [basisXY(new THREE.Quaternion(), FD[0], N[0]).invert(), basisXY(new THREE.Quaternion(), FD[1], N[1]).invert()];
/** Global hand quaternion with fingers along f and palm facing n. */
export function handQuat(q, side, f, n) { return basisXY(q, f, n).multiply(RI[side]); }
/** Point of the hand that must sit on the socket, in rest hand space (metres), as fingers/palm/thumb components. */
export const PALM = { grip: [0.072, 0.030, 0.012], fore: [0.080, 0.034, 0.004], pinch: [0.098, 0.052, 0.030], bolt: [0.090, 0.040, 0.016], mag: [0.084, 0.034, 0.010], flat: [0.070, 0.022, 0], wheel: [0.082, 0.030, 0.0] };
export function palmPoint(out, side, p) { const f = FD[side], n = N[side]; return out.set(f.x * p[0] + n.x * p[1], f.y * p[0] + n.y * p[1], p[2]); }
/*
 How each grip sits on the object, in the frame of the object: fingers direction, palm normal, which palm point.
 Right pistol grip: palm on the right rear face, fingers forward then curling to the left. Left fore-end: palm up underneath, fingers wrap up the right side.
*/
export const GRIPS = {
  gripR: { side: 1, f: [0.14, 0.20, 0.96], n: [0.95, 0.10, 0.02], p: PALM.grip, pose: 'rifleGripR' },
  gripL: { side: 0, f: [-0.76, 0.10, 0.64], n: [0.10, 0.99, 0.02], p: [0.074, 0.040, 0.004], pose: 'rifleGripL' },
  rearL: { side: 0, f: [-0.86, 0.10, 0.45], n: [0.05, 0.98, -0.18], p: PALM.fore, pose: 'rearBag' },
  boltR: { side: 1, f: [0.62, -0.18, 0.76], n: [0.55, -0.72, -0.42], p: PALM.bolt, pose: 'boltR' },
  boltL: { side: 0, f: [-0.62, -0.18, 0.76], n: [-0.55, -0.72, -0.42], p: PALM.bolt, pose: 'boltR' },
  magL:  { side: 0, f: [-0.50, 0.62, 0.60], n: [-0.80, -0.10, -0.55], p: PALM.mag, pose: 'magL' },
  magR:  { side: 1, f: [0.50, 0.62, 0.60], n: [0.80, -0.10, -0.55], p: PALM.mag, pose: 'magL' },
  wheelL:{ side: 0, f: [-0.25, 0.35, 0.90], n: [-0.55, -0.80, 0.25], p: PALM.wheel, pose: 'wheel' },
  wheelR:{ side: 1, f: [0.25, 0.35, 0.90], n: [0.55, -0.80, 0.25], p: PALM.wheel, pose: 'wheel' },
  spadeL:{ side: 0, f: [-0.2, -0.05, 0.98], n: [-0.96, -0.1, -0.2], p: PALM.wheel, pose: 'wheel' },
  spadeR:{ side: 1, f: [0.2, -0.05, 0.98], n: [0.96, -0.1, -0.2], p: PALM.wheel, pose: 'wheel' },
};
