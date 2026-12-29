import * as THREE from 'three';
import { makeRng } from '../../core/noise.js';
/* Ghillie cover: thousands of small sprig / grass / jute cards sewn to the hood, shoulders, upper back and ruck. Each card is a bent two-segment strip
   (4 triangles) skinned like the cloth under it, shaded with a blended volume normal, loose at the tip. */
const CELLS = [[0, 0], [1, 0], [2, 0], [3, 0], [0, 1], [1, 1], [2, 1], [3, 1]]; // leaf, dark leaf, brown leaf, straw grass, green grass, jute, dark jute, burlap
export function growGhillie(B, regions, seed = 5, budget = 7600) {
  const g = makeRng(seed), out = { P: [], N: [], U: [], J: [], W: [], C: [], I: [], n: 0 }, A = new THREE.Vector3(), E = new THREE.Vector3(), F = new THREE.Vector3(), n = new THREE.Vector3(), p = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Vector3(), vn = new THREE.Vector3(), q = new THREE.Vector3();
  // area weighted triangle table over the host surfaces
  const tri = [], cum = []; let tot = 0; for (let i = 0; i < B.I.length; i += 3) { const a = B.I[i] * 3, b = B.I[i + 1] * 3, e = B.I[i + 2] * 3; A.fromArray(B.P, a); E.fromArray(B.P, b); F.fromArray(B.P, e); p.copy(A).add(E).add(F).multiplyScalar(1 / 3); const w = regions(p, B.C[B.I[i] * 4] >> 3); if (w <= 0) continue; const ar = E.sub(A).cross(F.sub(A)).length() * .5 * w; tot += ar; tri.push(i); cum.push(tot); }
  for (let k = 0; k < budget; k++) {
    const r = g() * tot; let lo = 0, hi = cum.length - 1; while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m] < r) lo = m + 1; else hi = m; } const t = tri[lo], ia = B.I[t], ib = B.I[t + 1], ic = B.I[t + 2]; let u = g(), v = g(); if (u + v > 1) { u = 1 - u; v = 1 - v; } const w0 = 1 - u - v;
    for (const [o, src] of [[p, B.P], [n, B.N]]) o.set(src[ia * 3] * w0 + src[ib * 3] * u + src[ic * 3] * v, src[ia * 3 + 1] * w0 + src[ib * 3 + 1] * u + src[ic * 3 + 1] * v, src[ia * 3 + 2] * w0 + src[ib * 3 + 2] * u + src[ic * 3 + 2] * v); n.normalize();
    const top = p.y, head = top > 1.56, x = g(); let cell = x < .13 ? 0 : x < .23 ? 1 : x < .37 ? 2 : x < .52 ? 3 : x < .58 ? 4 : x < .78 ? 5 : x < .88 ? 6 : 7; const face = p.z > .02 && top > 1.52; if (face && p.y > 1.60 && Math.abs(p.x) < .055 && p.y < 1.70) continue;
    const jute = cell >= 5, grass = cell === 3 || cell === 4; const crown = head && top > 1.70;
    let L = (jute ? g.range(.15, .31) : grass ? g.range(.12, .22) : g.range(.09, .17)) * (face ? .62 : 1), wd = (jute ? .36 : grass ? .60 : .70) * L; { const cl = Math.sin(p.x * 31 + p.y * 17) * Math.sin(p.z * 27 - p.y * 23 + 1.3) + .6 * Math.sin(p.x * 67 + p.z * 51 + p.y * 40); const m = .82 + .34 * cl; L *= m; wd *= .6 + .4 * m; } const spike = g() < .07 && !face; if (spike) { L *= 1.55; wd *= 1.1; } if (cell === 7) { L *= .85; wd = L * .30; }
    // growth direction: leaves and grass stand off the cloth and fan outwards, jute hangs
    d.copy(n).multiplyScalar(jute ? .30 : grass ? .75 : spike ? 1.1 : .62); d.y += jute ? -.95 : (crown ? .60 : head ? .22 : -.42); if (!head && !jute) d.z -= .12; if (!jute) { d.x += (g() - .5) * 1.0; d.z += (g() - .5) * 1.0 - .10; d.y += (g() - .5) * .5; } else { d.x += (g() - .5) * .35; d.z += (g() - .5) * .35; } if (face) d.z += .1, d.y += p.y > 1.69 ? .5 : -.5; d.normalize();
    s.crossVectors(d, n); if (s.lengthSq() < .02) s.set(1, 0, 0); s.normalize(); const tw = (g() - .5) * 2.2; s.applyAxisAngle(d, tw); vn.crossVectors(s, d).normalize(); if (vn.dot(n) < 0) vn.negate();
    const base = out.n, bend = jute ? .10 : g.range(.05, .45), kind = cell <= 1 ? 0 : cell === 2 ? 1 : cell === 3 ? 2 : cell === 4 ? 3 : cell === 5 ? (g() < .5 ? 1 : 2) : cell === 6 ? 3 : 1, tint = Math.min(63, Math.floor(g() * 64)), [cu, cv] = CELLS[cell], fl = g() < .5; const lift = g.range(.0, .018); c.copy(p).addScaledVector(n, lift - .004);
    for (let j = 0; j < 3; j++) { const h = j / 2, ww = wd * .5; q.copy(c); if (j) { c.addScaledVector(d, L * .5); d.y -= bend; d.normalize(); q.copy(c); }
      for (const e of [-1, 1]) { out.P.push(q.x + s.x * e * ww, q.y + s.y * e * ww, q.z + s.z * e * ww); A.copy(n).multiplyScalar(.9).addScaledVector(vn, .45).addScaledVector(s, e * .25); A.y += .25; A.normalize(); out.N.push(A.x, A.y, A.z); const uu = (fl ? -e : e) * .5 + .5, vv = jute ? h : 1 - h; out.U.push((cu + .01 + uu * .98) / 4, 1 - (cv + .004 + vv * .992) / 2); for (let z = 0; z < 4; z++) { out.J.push(B.J[ia * 4 + z]); out.W.push(B.W[ia * 4 + z]); } const occ = Math.min(1, (.26 + .74 * h) * (.62 + .38 * Math.min(1, lift / .015))); out.C.push(0, 255 * (.05 + .55 * h * h), 255 * occ, kind * 64 + tint); out.n++; }
      if (j) { const a = base + (j - 1) * 2; out.I.push(a, a + 1, a + 3, a, a + 3, a + 2); } }
  }
  return out;
}
