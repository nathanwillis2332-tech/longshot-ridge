// Geometry for scattered stones and dry desert plants, built from noise and branching rules (no assets).
import * as THREE from 'three';
import { makeRng, noise2 } from '../core/noise.js';

// ---------- stones: icosphere cut by random planes, then roughened. Unit radius, base sits at y ~ -0.35
export function stoneGeometry(seed, detail, { cuts = 9, flat = 0.72, rough = 0.05 } = {}) {
  const r = makeRng(seed), g0 = new THREE.IcosahedronGeometry(1, detail), p0 = g0.attributes.position, map = new Map(), P = [], idx = [];
  for (let i = 0; i < p0.count; i++) { const k = [p0.getX(i), p0.getY(i), p0.getZ(i)].map((v) => Math.round(v * 1e4)).join(); if (!map.has(k)) { map.set(k, P.length); P.push(new THREE.Vector3().fromBufferAttribute(p0, i)); } idx.push(map.get(k)); }
  const pl = []; for (let i = 0; i < cuts; i++) { const n = new THREE.Vector3(r.gauss(), r.gauss() * 0.9, r.gauss()).normalize(); pl.push([n, r.range(0.42, 0.80)]); }
  const sx = r.range(0.85, 1.15), sz = r.range(0.62, 0.95), sy = flat * r.range(0.72, 1.05), n3 = (v, f, s) => (noise2(v.x * f + s, v.y * f + v.z * f * 0.7, seed + 3) + noise2(v.z * f - s, v.x * f * 0.6 + v.y * f, seed + 4)) * 0.5;
  for (const v of P) { const d = v.clone(); let m = 1; for (const [n, h] of pl) { const c = d.dot(n); if (c > 0.05) m = Math.min(m, h / c); } m = Math.min(m, 1) ; const q = 0.93 * m + 0.07; v.multiplyScalar(q + rough * n3(d, 2.6, 7) + rough * 0.5 * n3(d, 7, 3)); v.x *= sx; v.y *= sy; v.z *= sz; }
  const pos = new Float32Array(P.length * 3), ao = new Float32Array(P.length); P.forEach((v, i) => { v.toArray(pos, i * 3); });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  const n = new THREE.Vector3(); for (let i = 0; i < P.length; i++) { const y = pos[i * 3 + 1] / sy; ao[i] = THREE.MathUtils.clamp(0.30 + 0.70 * THREE.MathUtils.smoothstep(y, -0.42, 0.25), 0, 1); }
  g.setAttribute('aAo', new THREE.BufferAttribute(ao, 1));
  // broken facets: blend smooth and face normals
  const f = g.toNonIndexed(), Q = f.attributes.position, K = f.attributes.normal, a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(); for (let i = 0; i < Q.count; i += 3) { a.fromBufferAttribute(Q, i); b.fromBufferAttribute(Q, i + 1).sub(a); c.fromBufferAttribute(Q, i + 2).sub(a); b.cross(c).normalize(); for (let k = 0; k < 3; k++) { n.fromBufferAttribute(K, i + k).lerp(b, 0.55).normalize(); K.setXYZ(i + k, n.x, n.y, n.z); } }
  f.setIndex([...Array(Q.count).keys()]); return f;
}

// ---------- plants: camera-facing tapered ribbons. Each ribbon node = 2 vertices.
// attributes: position (centre line), aDir (tangent), aRib (side, half width, flex 0..1, ao), color, normal (soft dome normal)
export class Ribbons {
  constructor() { this.p = []; this.d = []; this.r = []; this.c = []; this.n = []; this.i = []; }
  strip(pts, w0, w1, col0, col1, flex0, flex1, ao) {
    const base = this.p.length / 3, m = pts.length; for (let k = 0; k < m; k++) {
      const a = pts[Math.max(0, k - 1)], b = pts[Math.min(m - 1, k + 1)], t = k / (m - 1), q = pts[k]; let dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z; const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
      const w = (w0 + (w1 - w0) * t) * 0.5, f = flex0 + (flex1 - flex0) * t, A = typeof ao === 'function' ? ao(q) : ao;
      for (const s of [-1, 1]) { this.p.push(q.x, q.y, q.z); this.d.push(dx, dy, dz); this.r.push(s, w, f, A); for (let e = 0; e < 3; e++) this.c.push(col0[e] + (col1[e] - col0[e]) * t); this.n.push(q.nx, q.ny, q.nz); }
      if (k) { const o = base + k * 2; this.i.push(o - 2, o - 1, o, o - 1, o + 1, o); }
    }
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); f('position', this.p, 3); f('aDir', this.d, 3); f('aRib', this.r, 4); f('color', this.c, 3); f('normal', this.n, 3); g.setIndex(this.i); return g;
  }
}
const softN = (q, W, H) => { const x = q.x / W, z = q.z / W, y = (q.y / H - 0.25) * 0.9 + 0.35, l = Math.hypot(x, y, z) || 1; q.nx = x / l; q.ny = y / l; q.nz = z / l; return q; };

/** kind: 'mound' (dense tumbleweed-like dome), 'open' (tall leafless twiggy bush), 'low' (flat dead brush), 'grass' (tuft).  lod 0|1 */
export function plantGeometry(kind, seed, lod) {
  const lod2 = lod === 2; const r = makeRng(seed), R = new Ribbons(); let W, H;
  const lerp3 = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
  if (kind === 'grass') {
    W = 0.32; H = 0.42; const n = lod2 ? 9 : lod ? 26 : 90;
    for (let i = 0; i < n; i++) { const a = r() * 6.283, l = H * r.range(0.45, 1.1), lean = 0.10 + 0.95 * Math.pow(r(), 1.5), bx = Math.cos(a) * 0.05 * r(), bz = Math.sin(a) * 0.05 * r(), pts = [], m = lod ? 3 : 5, dr = r.range(0.2, 0.9); for (let k = 0; k < m; k++) { const t = k / (m - 1); pts.push(softN({ x: bx + Math.cos(a) * l * lean * t * (0.35 + 0.65 * t), z: bz + Math.sin(a) * l * lean * t * (0.35 + 0.65 * t), y: l * (t - dr * lean * t * t * 0.55) - 0.01 }, W, H)); }
      const c = lerp3([0.225, 0.170, 0.102], [0.335, 0.262, 0.165], r()); R.strip(pts, (lod2 ? 0.02 : lod ? 0.008 : 0.0042) * r.range(0.7, 1.3), 0.0012, c.map((v) => v * 0.55), c, 0, 1, (q) => 0.45 + 0.55 * Math.min(1, q.y / H * 2.2)); }
    return R.build();
  }
  const P = { mound: { W: 0.62, H: 0.62, stems: 26, up: 0.35, spread: 1.25, len: 0.60, kids: [6, 5], ang: 0.55, twist: 0.75, w: 0.011, wt: 0.0034, leaf: 330, dome: 1 },
    open: { W: 0.75, H: 1.25, stems: 11, up: 1.0, spread: 0.75, len: 1.0, kids: [5, 5], ang: 0.55, twist: 0.6, w: 0.017, wt: 0.0032, leaf: 0, dome: 0.2 },
    low: { W: 0.70, H: 0.28, stems: 20, up: 0.22, spread: 1.5, len: 0.62, kids: [4, 4], ang: 0.65, twist: 0.8, w: 0.009, wt: 0.0032, leaf: 120, dome: 0.6 },
    tree: { W: 1.15, H: 1.4, stems: 3, up: 1.0, spread: 0.55, len: 1.05, kids: [7, 6, 6], ang: 0.85, twist: 0.80, w: 0.075, wt: 0.0022, leaf: 0, dome: 0.55, lev: 3 } }[kind]; W = P.W; H = P.H;
  if (lod2) { P.stems = Math.ceil(P.stems * (kind === 'tree' ? 1 : 0.5)); P.lev = kind === 'tree' ? 2 : 1; P.kids = P.kids.map((k) => Math.ceil(k * 0.7)); P.wt *= 5; P.w *= 1.6; P.leaf = 0; }
  const bark = kind === 'open' || kind === 'tree' ? [0.185, 0.140, 0.100] : [0.135, 0.100, 0.066], tip = kind === 'open' || kind === 'tree' ? [0.215, 0.160, 0.108] : kind === 'low' ? [0.235, 0.180, 0.112] : [0.205, 0.158, 0.098], tips = [];
  const ao = (q) => { const e = Math.min(1, Math.hypot(q.x / W, q.z / W, (q.y / H) * 0.95)); return THREE.MathUtils.clamp((kind === 'open' || kind === 'tree' ? 0.60 : 0.20) + (kind === 'open' || kind === 'tree' ? 0.40 : 0.80) * e * e * e, 0, 1) * (0.55 + 0.45 * Math.min(1, q.y / H * 3)); };
  const grow = (x, y, z, dx, dy, dz, len, w, lev, flex) => {
    const m = lev === 0 ? (lod ? 4 : 7) : lod ? 3 : lev === 1 ? 5 : 4, pts = [], st = len / (m - 1); let px = x, py = y, pz = z; const nodes = [];
    for (let k = 0; k < m; k++) {
      pts.push(softN({ x: px, y: Math.max(py, -0.02), z: pz }, W, H)); nodes.push([px, py, pz, dx, dy, dz]); if (k === m - 1) break;
      const tw = P.twist * (lev === 0 ? 0.45 : 0.6); dx += r.gauss() * tw * 0.35; dy += r.gauss() * tw * 0.22 + (kind === 'open' ? 0.10 : 0.055) * (1 - P.dome * Math.max(0, py / H)); dz += r.gauss() * tw * 0.35;
      if (P.dome > 0.4) { const e = Math.hypot(px / W, py / H, pz / W); if (e > 0.82) { dx -= px / W * (e - 0.82) * 2.2; dy -= (py / H) * (e - 0.82) * 2.6; dz -= pz / W * (e - 0.82) * 2.2; } if (py < 0.03) dy += 0.12; }
      const l = Math.hypot(dx, dy, dz); dx /= l; dy /= l; dz /= l; px += dx * st; py += dy * st; pz += dz * st;
    }
    const t0 = lev / 3.4, c0 = lerp3(bark, tip, t0 * 0.8), c1 = lerp3(bark, tip, Math.min(1, t0 + 0.4)), vv = r.range(0.78, 1.22); const e = Math.max(P.wt * 0.55, w * 0.42);
    R.strip(pts, w * (lod && lev ? 1.9 : 1), e * (lod && lev ? 1.8 : 1), c0.map((v) => v * vv), c1.map((v) => v * vv), flex, flex + 0.3, ao);
    if (lev < (P.lev || 2)) { let n = P.kids[lev]; if (lod) n = Math.ceil(n * (lev ? 0.6 : 0.8)); for (let k = 0; k < n; k++) { const u = lev === 0 ? r.range(0.22, 1) : r.range(0.12, 1), q = nodes[Math.min(m - 1, Math.floor(u * (m - 1) + 0.5))], a = P.ang * r.range(0.6, 1.5); let ex = r.gauss(), ey = r.gauss() * 0.7 + 0.15, ez = r.gauss(); const l = Math.hypot(ex, ey, ez) || 1; ex = q[3] + ex / l * a; ey = q[4] + ey / l * a; ez = q[5] + ez / l * a; const l2 = Math.hypot(ex, ey, ez); grow(q[0], q[1], q[2], ex / l2, ey / l2, ez / l2, len * r.range(0.34, 0.62) * (lev ? 0.75 : 0.95) * (kind === 'tree' ? 1.35 : 1), Math.max(P.wt, w * (kind === 'tree' ? 0.42 : 0.55)), lev + 1, flex + 0.3 * u); } }
    else tips.push(nodes[m - 1], nodes[m >> 1]);
  };
  for (let i = 0; i < P.stems; i++) { const a = (i + r()) / P.stems * 6.283, s = Math.pow(r(), 0.7) * P.spread; const dx = Math.cos(a) * s, dz = Math.sin(a) * s, dy = P.up + 0.75 * (1 - s / P.spread) + 0.1 * r(), l = Math.hypot(dx, dy, dz), b = 0.05 * r(); grow(Math.cos(a) * b, -0.03, Math.sin(a) * b, dx / l, dy / l, dz / l, P.len * r.range(0.62, 1.05), P.w * r.range(0.6, 1.15), 0, 0); }
  // small dry leaves and seed heads clustered on the outer twigs: short wide ribbons
  const nl = lod ? P.leaf * 0.35 : P.leaf; for (let i = 0; i < nl; i++) { const q = tips[Math.floor(r() * tips.length)], l = r.range(0.012, 0.030) * (lod ? 1.6 : 1), ex = q[3] + r.gauss() * 0.7, ey = q[4] + r.gauss() * 0.7, ez = q[5] + r.gauss() * 0.7, n = Math.hypot(ex, ey, ez) || 1, ox = q[0] + r.gauss() * 0.012, oy = q[1] + r.gauss() * 0.012, oz = q[2] + r.gauss() * 0.012; const c = lerp3([0.140, 0.110, 0.062], [0.262, 0.202, 0.122], r()); const A = softN({ x: ox, y: oy, z: oz }, W, H), B = softN({ x: ox + ex / n * l, y: oy + ey / n * l, z: oz + ez / n * l }, W, H); R.strip([A, B], l * 0.62, l * 0.30, c, c, 0.9, 1, ao); }
  return R.build();
}
