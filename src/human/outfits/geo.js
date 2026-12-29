import * as THREE from 'three';
/* Loads the part library (skin.glb, cloth.glb) into flat arrays and merges any selection of parts into one skinned geometry. */
const V = new THREE.Vector3(), N = new THREE.Vector3();
export async function loadParts(ctx) {
  const [skin, cloth, outer] = await Promise.all([ctx.assets.glb('human/skin.glb'), ctx.assets.glb('human/cloth.glb'), ctx.assets.buffer('human/outer.json')]); const parts = {};
  for (const g of [skin, cloth]) g.scene.traverse((m) => {
    if (!m.isMesh) return; const k = /^(.*)_LOD(\d)$/.exec(m.name); if (!k) return; const s = m.geometry.attributes, n = s.position.count, P = new Float32Array(n * 3), Q = new Float32Array(n * 3), U = new Float32Array(n * 2); m.updateMatrix();
    for (let i = 0; i < n; i++) { V.fromBufferAttribute(s.position, i).applyMatrix4(m.matrix).toArray(P, i * 3); N.fromBufferAttribute(s.normal, i).normalize().toArray(Q, i * 3); U[i * 2] = s.uv.getX(i); U[i * 2 + 1] = s.uv.getY(i); }
    const J = new Uint8Array(n * 4), W = new Uint8Array(n * 4), C = new Uint8Array(n * 4); for (let i = 0; i < n; i++) for (let j = 0; j < 4; j++) { J[i * 4 + j] = s.skinIndex.getComponent(i, j); W[i * 4 + j] = Math.round(s.skinWeight.getComponent(i, j) * 255); C[i * 4 + j] = Math.round(s.color.getComponent(i, j) * 255); }
    (parts[k[1]] ??= [])[+k[2]] = { P, N: Q, U, J, W, C, I: Array.from(m.geometry.index.array), n };
  });
  return { parts, outer: new Outer(JSON.parse(new TextDecoder().decode(outer))) };
}
/** Smoothed outer radius of every top around the vertical axis: lets straps and pouches sit on whatever is worn. */
export class Outer {
  constructor(d) { Object.assign(this, d); }
  r(top, a, y) {
    const t = this.top[top], fy = Math.min(this.ny - 1.001, Math.max(0, (y - this.y0) / (this.y1 - this.y0) * (this.ny - 1))), fa = ((a / (2 * Math.PI) % 1) + 1) % 1 * this.na, i = fy | 0, j = fa | 0, u = fy - i, v = fa - j, j1 = (j + 1) % this.na, A = this.na;
    return ((t[i * A + j] * (1 - v) + t[i * A + j1] * v) * (1 - u) + (t[i * A + A + j] * (1 - v) + t[i * A + A + j1] * v) * u) / 1000;
  }
  p(top, a, y, off = 0, o = new THREE.Vector3()) { const r = this.r(top, a, y) + off; return o.set(Math.sin(a) * r, y, this.z0 + Math.cos(a) * r); }
  n(top, a, y, o = new THREE.Vector3()) { const e = .05, d = this.p(top, a + e, y).sub(this.p(top, a - e, y)), u = this.p(top, a, y + .025).sub(this.p(top, a, y - .025)); return o.crossVectors(u, d).normalize(); }
}
/** torso chain weights for rigid gear and straps */
const YB = [['hips', 1.045], ['spine', 1.175], ['chest', 1.315], ['upperChest', 9]];
export function torsoW(y, BI) { for (let i = 0; i < 4; i++) { const b = YB[i][1]; if (y < b + .055 || i === 3) { const t = i < 3 ? THREE.MathUtils.smoothstep(y, b - .055, b + .055) : 0; return t > 0 ? [BI[YB[i][0]], BI[YB[i + 1][0]], 1 - t, t] : [BI[YB[i][0]], 0, 1, 0]; } } }
export class Builder {
  constructor() { this.P = []; this.N = []; this.U = []; this.J = []; this.W = []; this.C = []; this.I = []; this.n = 0; }
  /** item: {part, row, mirror, matrix, bones:[i,j,wi,wj], keep:(x,y,z)=>bool, sway, noAtlas, offset} */
  add(src, o = {}) {
    if (!src) return this; const b = this.n, m = o.mirror ? -1 : 1, nm = o.matrix ? new THREE.Matrix3().getNormalMatrix(o.matrix) : null; let map = null;
    let I = src.I; if (o.keep) { I = []; for (let i = 0; i < src.I.length; i += 3) { let k = 0; for (let j = 0; j < 3; j++) { const a = src.I[i + j] * 3; if (o.keep(src.P[a], src.P[a + 1], src.P[a + 2])) k++; } if (k) I.push(src.I[i], src.I[i + 1], src.I[i + 2]); } map = new Int32Array(src.n).fill(-1); }
    const push = (i) => {
      V.fromArray(src.P, i * 3); N.fromArray(src.N, i * 3); V.x *= m; N.x *= m; if (o.offset) V.addScaledVector(N, o.offset); if (o.matrix) { V.applyMatrix4(o.matrix); N.applyMatrix3(nm).normalize(); } if (o.fn) o.fn(V, N); this.P.push(V.x, V.y, V.z); this.N.push(N.x, N.y, N.z); this.U.push(src.U[i * 2], src.U[i * 2 + 1]);
      for (let j = 0; j < 4; j++) { let q = src.J[i * 4 + j]; if (o.mirror) q = o.mir[q]; this.J.push(o.bones ? [o.bones[0], o.bones[1], 0, 0][j] : q); this.W.push(o.bones ? [Math.round(o.bones[2] * 255), 255 - Math.round(o.bones[2] * 255), 0, 0][j] : src.W[i * 4 + j]); }
      const c = src.C, page = c[i * 4] >= 128 ? 1 : 0; this.C.push((o.row ?? Math.round((c[i * 4] & 127) / 8)) * 8 + (o.noAtlas ? 2 : page), o.sway != null ? o.sway * 255 : c[i * 4 + 1], c[i * 4 + 2], o.aux != null ? o.aux * 255 : c[i * 4 + 3]); return this.n++;
    };
    if (map) { for (const i of I) if (map[i] < 0) map[i] = push(i); } else for (let i = 0; i < src.n; i++) push(i);
    for (let i = 0; i < I.length; i += 3) { const a = map ? map[I[i]] : b + I[i], c = map ? map[I[i + 1]] : b + I[i + 1], d = map ? map[I[i + 2]] : b + I[i + 2]; if (o.mirror) this.I.push(a, d, c); else this.I.push(a, c, d); } return this;
  }
  /** apply (V,N)->void to vertices from index a on */
  warp(fn, a = 0) { for (let i = a; i < this.n; i++) { V.fromArray(this.P, i * 3); N.fromArray(this.N, i * 3); fn(V, N, this.J[i * 4]); V.toArray(this.P, i * 3); N.normalize().toArray(this.N, i * 3); } return this; }
  build() {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); const n8 = new Int8Array(this.N.length); for (let i = 0; i < n8.length; i++) n8[i] = Math.round(this.N[i] * 127); const n4 = new Int8Array(this.n * 4); for (let i = 0; i < this.n; i++) { n4[i * 4] = n8[i * 3]; n4[i * 4 + 1] = n8[i * 3 + 1]; n4[i * 4 + 2] = n8[i * 3 + 2]; }
    g.setAttribute('normal', new THREE.BufferAttribute(n8, 3, true)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.U, 2)); g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint16Array(this.J), 4)); g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(this.W), 4, true)); g.setAttribute('info', new THREE.BufferAttribute(new Uint8Array(this.C.map((x) => Math.max(0, Math.min(255, Math.round(x))))), 4, false));
    g.setIndex(this.n < 65536 ? new THREE.Uint16BufferAttribute(this.I, 1) : new THREE.Uint32BufferAttribute(this.I, 1)); g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, .95, 0), 1.6); g.boundingBox = new THREE.Box3(new THREE.Vector3(-1, -.1, -1), new THREE.Vector3(1, 2.4, 1)); return g;
  }
}
/** webbing strap following control points ([angleDeg, y] on the torso, or Vector3); returned as a part */
export function strapPart(outer, top, pts, { w = .038, t = .0026, n = 60, off = .002, seg = null, row = 4, sway = 0, BI, bones = null, closed = false, roof = null } = {}) {
  const P = pts.map((q) => (q.isVector3 ? q.clone() : outer.p(top, q[0] * Math.PI / 180, q[1]))), c = new THREE.CatmullRomCurve3(P, closed, 'centripetal'), C = c.getSpacedPoints(n - 1), z0 = outer.z0;
  for (let it = 0; it < 22; it++) { for (const p of C) if (p.y < 1.44) { const a = Math.atan2(p.x, p.z - z0), r = Math.hypot(p.x, p.z - z0), q = outer.r(top, a, p.y) + off; if (r < q) { p.x *= q / r; p.z = z0 + (p.z - z0) * q / r; } } if (roof) for (const p of C) if (p.y > 1.40) { const g = roof(p.x, p.z), d = g + off + .002 - p.y; if (d > 0 && d < .085) p.y += d; } const S = C.map((p) => p.clone()); for (let i = closed ? 0 : 1; i < C.length - (closed ? 0 : 1); i++) { const a = S[(i - 1 + n) % n], b = S[(i + 1) % n]; C[i].multiplyScalar(.5).addScaledVector(a, .25).addScaledVector(b, .25); } if (closed) { C[0].copy(C[n - 1].add(C[0]).multiplyScalar(.5)); C[n - 1].copy(C[0]); } }
  const sec = [[-1, 0], [-.94, 1], [0, 1.25], [.94, 1], [1, 0]], m = sec.length, o = { P: [], N: [], U: [], J: [], W: [], C: [], I: [], n: 0 }, T = new THREE.Vector3(), O = new THREE.Vector3(), S = new THREE.Vector3(), ax = new THREE.Vector3(); let L = 0;
  for (let i = 0; i < n; i++) {
    const a = C[Math.max(0, i - 1)], b = C[Math.min(n - 1, i + 1)]; T.subVectors(b, a).normalize(); ax.set(0, C[i].y, z0); O.subVectors(C[i], ax); if (C[i].y > 1.36) O.y += (C[i].y - 1.36) * 2.2; O.addScaledVector(T, -O.dot(T)).normalize(); S.crossVectors(T, O); if (i) L += C[i].distanceTo(C[i - 1]); const y = C[i].y, bw = bones || torsoW(y, BI);
    const sh = y > 1.36 && Math.abs(C[i].x) > .06 ? THREE.MathUtils.smoothstep(y, 1.36, 1.46) * .45 : 0, cl = BI[C[i].x > 0 ? 'clavicleL' : 'clavicleR'], sw = typeof sway === 'function' ? sway(i / (n - 1)) : sway;
    for (let k = 0; k < m; k++) { const [u, h] = sec[k]; o.P.push(C[i].x + S.x * u * w / 2 + O.x * h * t, C[i].y + S.y * u * w / 2 + O.y * h * t, C[i].z + S.z * u * w / 2 + O.z * h * t); const e = Math.abs(u) > .97 ? 1.2 : Math.abs(u) > .9 ? .5 : 0, s = Math.sign(u); N.set(O.x + S.x * e * s, O.y + S.y * e * s, O.z + S.z * e * s).normalize(); o.N.push(N.x, N.y, N.z); o.U.push(.5 + u * w / 2 / 3, L / 3);
      o.J.push(bw[0], bw[1], cl, 0); const w0 = Math.round(bw[2] * (1 - sh) * 255), w2 = Math.round(sh * 255); o.W.push(w0, 255 - w0 - w2, w2, 0); o.C.push(row * 8, sw * 255, 225, 128 + 100 * u); o.n++; }
    if (i) for (let k = 0; k < m - 1; k++) { const p = (i - 1) * m + k, q = p + 1, r = p + m, s = r + 1; o.I.push(p, s, q, p, r, s); }
  }
  // make sure the winding matches the outward normal
  const A = new THREE.Vector3().fromArray(o.P, o.I[0] * 3), B = new THREE.Vector3().fromArray(o.P, o.I[1] * 3).sub(A), D = new THREE.Vector3().fromArray(o.P, o.I[2] * 3).sub(A); if (B.cross(D).dot(N.fromArray(o.N, o.I[0] * 3)) < 0) for (let i = 0; i < o.I.length; i += 3) { const x = o.I[i + 1]; o.I[i + 1] = o.I[i + 2]; o.I[i + 2] = x; } o.curve = C; return o;
}
/** simple box/cylinder helpers for buckles, antenna etc. */
export function fromGeometry(g, { row = 7, bones, sway = 0 }) { g = g.index ? g : g; const p = g.attributes.position, nn = g.attributes.normal, uv = g.attributes.uv, n = p.count, o = { P: Array.from(p.array), N: Array.from(nn.array), U: [], J: [], W: [], C: [], I: g.index ? Array.from(g.index.array) : [...Array(n).keys()], n }; for (let i = 0; i < n; i++) { o.U.push(uv ? uv.getX(i) * .02 : 0, uv ? uv.getY(i) * .02 : 0); const b = typeof bones === 'function' ? bones(p.getX(i), p.getY(i), p.getZ(i)) : bones; const w = Math.round(b[2] * 255); o.J.push(b[0], b[1], 0, 0); o.W.push(w, 255 - w, 0, 0); o.C.push(row * 8, 255 * (typeof sway === 'function' ? sway(p.getX(i), p.getY(i), p.getZ(i)) : sway), 235, 0); } return o; }
/** frame matrix: local x right, y up, z = outward normal */
export function surfaceMatrix(pos, nrm, { up = new THREE.Vector3(0, 1, 0), roll = 0, scale = 1 } = {}) { const z = nrm.clone().normalize(), y = up.clone().addScaledVector(z, -up.dot(z)).normalize(), x = new THREE.Vector3().crossVectors(y, z); const m = new THREE.Matrix4().makeBasis(x, y, z); if (roll) m.multiply(new THREE.Matrix4().makeRotationZ(roll)); m.scale(new THREE.Vector3(scale, scale, scale)); return m.setPosition(pos); }
