// Small math kit for the motion code: euler/basis quaternions, two-bone IK, smooth key curves, springs. No allocations at run time.
import * as THREE from 'three';
export const D = Math.PI / 180;
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ss = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
export const s5 = (t) => { t = clamp01(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const damp = (c, t, r, dt) => t + (c - t) * Math.exp(-r * dt);
export const wrapPi = (a) => { a = (a + Math.PI) % (2 * Math.PI); if (a < 0) a += 2 * Math.PI; return a - Math.PI; };
export const frac = (x) => x - Math.floor(x);
/** smooth bump: 0 outside [a,d], 1 inside [b,c] */
export const env = (t, a, b, c, d) => ss(a, b, t) * (1 - ss(c, d, t));

/** Q = Ry(yaw) Rx(pitch) Rz(side) Ry(twist). + pitch leans forward, + yaw turns to the character's left, + side lifts the left. */
export function eul(q, yaw, pitch, side, twist = 0) {
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cx = Math.cos(pitch / 2), sx = Math.sin(pitch / 2), cz = Math.cos(side / 2), sz = Math.sin(side / 2);
  // Ry*Rx
  const ax = cy * sx, ay = sy * cx, az = -sy * sx, aw = cy * cx;
  // *Rz
  let x = ax * cz + ay * sz, y = ay * cz - ax * sz, z = az * cz + aw * sz, w = aw * cz - az * sz;
  if (twist) { const c = Math.cos(twist / 2), s = Math.sin(twist / 2); const X = x * c - z * s, Y = y * c + w * s, Z = z * c + x * s, W = w * c - y * s; x = X; y = Y; z = Z; w = W; }
  return q.set(x, y, z, w);
}
const _m = new THREE.Matrix4(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
/** Quaternion whose +X is a and whose +Y is b made perpendicular to a. */
export function basisXY(q, a, b) {
  _x.copy(a).normalize(); _y.copy(b).addScaledVector(_x, -b.dot(_x)); if (_y.lengthSq() < 1e-10) { _y.set(_x.y, _x.z, _x.x); _y.addScaledVector(_x, -_y.dot(_x)); }
  _y.normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); return q.setFromRotationMatrix(_m);
}
const _a = new THREE.Vector3(), _u = new THREE.Vector3(), _v = new THREE.Vector3();
/** Two-bone IK: joint position J for hip H, target T (T is pulled in when out of reach), pole = direction the joint points to. Returns over-reach in metres. */
export function twoBone(H, T, l1, l2, pole, J, minFlex = 0.02) {
  _a.subVectors(T, H); let d = _a.length(); const max = Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(minFlex)), min = Math.sqrt(l1 * l1 + l2 * l2 - 2 * l1 * l2 * Math.cos(28 * D));
  let over = 0; if (d > max) { over = d - max; T.copy(H).addScaledVector(_a, max / d); d = max; } else if (d < min) { if (d < 1e-5) _a.set(0, -1, 0); T.copy(H).addScaledVector(_a.normalize(), min); d = min; _a.multiplyScalar(d); }
  _a.subVectors(T, H).normalize(); const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  _u.copy(pole).addScaledVector(_a, -pole.dot(_a)); if (_u.lengthSq() < 1e-9) _u.set(_a.y, _a.z, _a.x).addScaledVector(_a, -_a.dot(_u)); _u.normalize();
  J.copy(H).addScaledVector(_a, x).addScaledVector(_u, h); return over;
}
/** Change `pole` (unit-ish) so that the joint of the chain rests at height y (local up = +Y) or as low/high as it can; `bias` picks the side. */
export function poleForHeight(H, T, l1, l2, y, bias, pole) {
  _a.subVectors(T, H); const max = (l1 + l2) * 0.9995, d = clamp(_a.length(), 1e-4, max); _a.normalize();
  const x = (l1 * l1 - l2 * l2 + d * d) / (2 * d), h = Math.sqrt(Math.max(0, l1 * l1 - x * x)); if (h < 1e-4) return;
  _u.set(0, 1, 0).addScaledVector(_a, -_a.y); const ul = _u.length(); if (ul < 1e-3) return; _u.multiplyScalar(1 / ul); _v.crossVectors(_a, _u);
  const cy = H.y + _a.y * x, c = clamp((y - cy) / (h * ul), -1, 1), s = Math.sqrt(1 - c * c) * (bias.dot(_v) >= 0 ? 1 : -1);
  pole.copy(_u).multiplyScalar(c).addScaledVector(_v, s);
}
/** Swing/twist: twist quaternion of q about unit axis. */
export function twistOf(q, ax, out) { const d = q.x * ax.x + q.y * ax.y + q.z * ax.z; out.set(ax.x * d, ax.y * d, ax.z * d, q.w); const l = Math.hypot(out.x, out.y, out.z, out.w); if (l < 1e-8) return out.set(0, 0, 0, 1); return out.set(out.x / l, out.y / l, out.z / l, out.w / l); }
const ID = new THREE.Quaternion();
export const partial = (q, k) => { if (q.w < 0) q.set(-q.x, -q.y, -q.z, -q.w); const w = q.w; const a = Math.acos(clamp(w, -1, 1)); if (a < 1e-5) return q; const s = Math.sin(a * k) / Math.sin(a); return q.set(q.x * s, q.y * s, q.z * s, Math.cos(a * k)); };
export const angleOf = (q) => 2 * Math.acos(clamp(Math.abs(q.w), 0, 1));
/** Limit the rotation angle of q. */
export const limitAngle = (q, max) => { const a = angleOf(q); return a > max ? partial(q, max / a) : q; };
export { ID as QID };

/** Shape preserving cubic through [t, v] keys. periodic: t in [0,1) wraps. */
export function curve(keys, periodic = false) {
  let k = keys; if (periodic) k = [[keys.at(-1)[0] - 1, keys.at(-1)[1]], ...keys, [keys[0][0] + 1, keys[0][1]], [keys[1][0] + 1, keys[1][1]]];
  const n = k.length, T = k.map((a) => a[0]), V = k.map((a) => a[1]), M = new Float64Array(n);
  for (let i = 1; i < n - 1; i++) { const h0 = T[i] - T[i - 1], h1 = T[i + 1] - T[i], d0 = (V[i] - V[i - 1]) / h0, d1 = (V[i + 1] - V[i]) / h1; if (d0 * d1 > 0) { const w1 = 2 * h1 + h0, w2 = h1 + 2 * h0; M[i] = (w1 + w2) / (w1 / d0 + w2 / d1); } }
  if (n > 1) { M[0] = (V[1] - V[0]) / (T[1] - T[0]); M[n - 1] = (V[n - 1] - V[n - 2]) / (T[n - 1] - T[n - 2]); }
  return (t) => {
    if (periodic) t = t - Math.floor(t); if (t <= T[0]) return V[0]; if (t >= T[n - 1]) return V[n - 1];
    let i = 0; while (t > T[i + 1]) i++; const h = T[i + 1] - T[i], x = (t - T[i]) / h, x2 = x * x, x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * V[i] + (x3 - 2 * x2 + x) * h * M[i] + (-2 * x3 + 3 * x2) * V[i + 1] + (x3 - x2) * h * M[i + 1];
  };
}
/** Damped spring on one scalar. f = natural frequency (Hz), z = damping ratio. Semi-implicit with sub-steps so it is stable at any dt. */
export class Spring {
  constructor(f = 3, z = 0.5) { this.x = 0; this.v = 0; this.set(f, z); }
  set(f, z) { this.k = (6.2831853 * f) ** 2; this.c = 2 * z * 6.2831853 * f; return this; }
  kick(v) { this.v += v; }
  step(dt, target = 0) { let n = Math.ceil(dt * 120); if (n > 12) n = 12; const h = dt / n; for (let i = 0; i < n; i++) { this.v += (-(this.x - target) * this.k - this.v * this.c) * h; this.x += this.v * h; } return this.x; }
}
/** Critically damped follower (no overshoot, continuous velocity). */
export class Follow {
  constructor(x = 0) { this.x = x; this.v = 0; }
  step(dt, target, time) { const w = 2 / Math.max(1e-4, time), e = w * dt, k = 1 / (1 + e + 0.48 * e * e + 0.235 * e * e * e), c = this.x - target, t = (this.v + w * c) * dt; this.v = (this.v - w * t) * k; this.x = target + (c + t) * k; return this.x; }
  snap(x) { this.x = x; this.v = 0; return x; }
}
export const softplus = (x, k) => (x > 12 * k ? x : x < -12 * k ? 0 : k * Math.log(1 + Math.exp(x / k)));
