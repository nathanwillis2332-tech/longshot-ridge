/*
 Loose cloth and gear on the fighters: one damped spring per man, fed by what his hips really do (speed, acceleration, turning), by the wind, by blasts and,
 once he is down, by the ragdoll. The result goes to the clothing shader (outfits/scans.js: uSway = offset in metres of a fully loose edge in root space,
 uFlut = flutter amplitude and phase), which bends hems, scarf ends and sleeves by their baked looseness.
   human.driver = makeSway(() => ({hips: Object3D, root: Object3D, yawRate, still}))
*/
import * as THREE from 'three';
const V3 = THREE.Vector3, p = new V3(), v = new V3(), a = new V3(), f = new V3(), q = new THREE.Quaternion();
const K = (6.2832 * 1.7) ** 2, C = 2 * 0.24 * 6.2832 * 1.7; // 1.7 Hz, rings for about two swings
export function makeSway(src, phase = 0) {
  const P = new V3(), VEL = new V3(), X = new V3(), U = new V3(); let first = true, ph = phase, kick = null;
  const drive = (dt, st, uSway, uFlut) => {
    const s = src(); if (!s.hips || !(dt > 0)) return; s.hips.getWorldPosition(p); if (first || p.distanceToSquared(P) > 4) { P.copy(p); VEL.set(0, 0, 0); X.set(0, 0, 0); U.set(0, 0, 0); first = false; } v.subVectors(p, P).divideScalar(dt); P.copy(p); if (v.lengthSq() > 200) v.setLength(14); a.subVectors(v, VEL).divideScalar(Math.max(dt, 1 / 60)); VEL.copy(v); if (a.lengthSq() > 3600) a.setLength(60);
    // force on the cloth: it stays behind the body (inertia), air pushes against the way he moves, wind pushes with it, gravity is the spring itself
    const w = st?.wind; f.copy(a).multiplyScalar(-0.5); f.x += (w ? w.x : 0) * 0.55 - v.x * 1.5; f.z += (w ? w.z : 0) * 0.55 - v.z * 1.5; f.y += -a.y * 0.2 - v.y * 0.8; if (s.yawRate) { q.copy(s.root.quaternion); a.set(-1, 0, 0).applyQuaternion(q).multiplyScalar(s.yawRate * 1.1); f.add(a); } if (kick) { U.add(kick); kick = null; }
    for (let n = Math.ceil(dt * 90), i = 0, h = dt / n; i < n; i++) { U.x += (f.x - X.x * K - U.x * C) * h; U.y += (f.y - X.y * K * 1.6 - U.y * C) * h; U.z += (f.z - X.z * K - U.z * C) * h; X.addScaledVector(U, h); } const l = X.length(); if (l > 0.17) X.multiplyScalar(0.17 / l);
    s.root.getWorldQuaternion(q).invert(); a.copy(X).applyQuaternion(q); uSway.set(a.x, a.y, a.z, 0); const air = Math.hypot((w ? w.x : 0) - v.x, (w ? w.z : 0) - v.z); ph = (ph + dt * (2.2 + air * 0.9)) % 6283.185; uFlut.set(Math.min(0.022, 0.0018 * air + 0.0012), 0, 0, ph);
  };
  /** A blast or a bullet hits the cloth: velocity change in m/s. */
  drive.kick = (d) => { (kick ||= new V3()).add(d).clampLength(0, 2.4); }; drive.sway = X; return drive;
}
