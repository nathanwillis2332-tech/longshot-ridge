// Vertex buffers in the layout of the site material (see sites/material.js): position, normal, uv, aMat = layer + flags / broken plaster / dust / open sky, aTint = colour / sway.
import { KIT } from './trim.js';
export const L = { concrete: 4, wood: 5, metal: 6, cloth: 8, plaster: 16, brick: 17, asphalt: 18, stone: 19, roof: 20, slate: 21, paving: 22, shutter: 23, cobble: 24, glass: 25, soot: 26 };   // 0-15 the common set, 16-31 the city's own
export const TILE = { 4: 2, 5: .8, 6: 1, 8: .28, 16: 2, 17: 1.5, 18: 3, 19: 2, 20: 2.6, 21: 1.5, 22: 1.8, 23: 2, 24: 2, 25: 1 };
const code = (l) => (l & 15) | (l > 15 ? 64 : 0);
const INN = 16, TRI = 32, OFF = 128;   // OFF: this part folds up while its modelled form is drawn instead (trim.js)
const snap = (v) => Math.round(v * 4096) / 4096;   // neighbouring pieces must meet in the very same point, or the sky shines through the crack
/** How coarse the light in rooms is worked out: k = 1 on a computer, more on phones (sites/render.js). */
export const CELL = { k: 1 };
export class Mesh {
  constructor() { this.P = []; this.N = []; this.U = []; this.A = []; this.C = []; this.I = []; this.n = 0; this.late = []; this.ox = this.oy = this.oz = 0; /* where the house being drawn stands inside its row */ this.kit = null; this.det = null; this.near = false; }
  /** Modelled details (trim.js), only while `kit` is set: what is drawn between anchor() and free() is the plain form of the pieces put there with piece(). */
  anchor(F, s, y) { if (this.kit) { const p = F.p(s, y); this.det = this.kit.anchor(p[0] + this.ox, p[1] + this.oy, p[2] + this.oz); } }
  free() { this.det = null; }
  /** Something that stays although it belongs to an opening. */
  real(f) { const d = this.det; this.det = null; f(); this.det = d; }
  piece(n, F, s, y, d, sx, sy, sz, c, turn = 0) { const p = F.p(s, y, d); this.kit?.put(n, p[0] + this.ox, p[1] + this.oy, p[2] + this.oz, Math.atan2(-F.uz, F.ux) + turn, sx, sy, sz, c); }
  /** A modelled piece as part of this mesh, for what makes the outline of a house. */
  bake(n, level, x, y, z, yaw, sx, sy, sz, m) {
    const g = KIT.mesh[n]?.[level]; if (!g) return; const c = Math.cos(yaw), s = Math.sin(yaw), k = this.n, v = g.P.length / 3; for (let i = 0; i < v; i++) { const a = g.P[i * 3] * sx, b = g.P[i * 3 + 2] * sz; let e = g.N[i * 4] / sx, f = g.N[i * 4 + 1] / sy, h = g.N[i * 4 + 2] / sz; const l = Math.hypot(e, f, h) || 1; e /= l; f /= l; h /= l; this.P.push(x + a * c + b * s + this.ox, y + g.P[i * 3 + 1] * sy + this.oy, z - a * s + b * c + this.oz); this.N.push(e * c + h * s, f, -e * s + h * c); this.U.push(0, 0); this.A.push(code(m.l) | TRI, 0, 0, g.A[i * 4 + 3]); for (let j = 0; j < 3; j++) this.C.push(Math.min(255, Math.round(g.C[i * 4 + j] * m.c[j]))); this.C.push(0); }
    for (let i = 0; i < g.I.length; i++) this.I.push(k + g.I[i]); this.n += v;
  }
  /** Four corners with a normal each. */
  quadN(a, b, c, d, na, nb, nc, nd, m, ao = 1, brk = 0) { const k = this.n, lay = code(m.l) | (m.inn ? INN : 0) | TRI | (this.det ? OFF : 0), Q = [a, b, c, d], N = [na, nb, nc, nd]; for (let i = 0; i < 4; i++) { this.P.push(Q[i][0] + this.ox, Q[i][1] + this.oy, Q[i][2] + this.oz); this.N.push(...N[i]); this.U.push(this.det ? this.det[0] : 0, this.det ? this.det[1] : 0); this.A.push(lay, Math.round(255 * (typeof brk === 'number' ? brk : brk[i])), Math.round(255 * (m.dust || 0)), Math.round(255 * (typeof ao === 'number' ? ao : ao[i]))); this.C.push(...m.c.map((v) => Math.min(255, Math.round(v * 127.5))), 0); } this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); this.n += 4; }
  /** From here on faces inside a room are cut into pieces of about `cell` metres and carry the light of the windows (sites/roomlight.js). Cuts lie on a common grid, so neighbours share their corners. */
  light(L, cell) { this.lit = this.by = L; this.cell = cell * CELL.k; return this; }
  /** The light itself is worked out afterwards, some points at a time (sites/render.js step()): late = first point, how many share it, place, normal. A: the array of the finished mesh. True when all is done. */
  static fill(M, A, t0, ms) { const q = M.late; for (let i = M.at || 0; i < q.length; i += 8) { if (i % 512 === 0 && performance.now() - t0 > ms) { M.at = i; return false; } const w = M.by.at(q[i + 2], q[i + 3], q[i + 4], q[i + 5], q[i + 6], q[i + 7]), v = Math.round(255 * (w < 0 ? .3 : w)); for (let k = 0; k < q[i + 1]; k++) A[(q[i] + k) * 4 + 3] = v; } M.at = q.length; return true; }
  _room(a, b, c, d, n, m, uv) {
    const L = this.lit, x = (a[0] + c[0]) / 2 + this.ox, y = (a[1] + c[1]) / 2 + this.oy, z = (a[2] + c[2]) / 2 + this.oz; if (!L.find(x + n[0] * .06, y + n[1] * .06, z + n[2] * .06)) return false;
    const cut = (p, q) => { const D = [Math.abs(q[0] - p[0]), Math.abs(q[1] - p[1]), Math.abs(q[2] - p[2])], k = D[0] >= D[1] && D[0] >= D[2] ? 0 : D[1] >= D[2] ? 1 : 2, len = D[k]; if (len < this.cell * 1.25) return [0, 1]; const s = p[k], t = q[k], lo = Math.min(s, t), hi = Math.max(s, t), o = [0]; for (let g = Math.ceil(lo / this.cell) * this.cell; g < hi; g += this.cell) if (g - lo > .2 && hi - g > .2) o.push((g - s) / (t - s)); o.push(1); return o.sort((e, f) => e - f); };
    const U = cut(a, b), V = cut(a, d), lay = code(m.l) | (m.inn ? INN : 0) | (uv ? 0 : TRI), k0 = this.n, nu = U.length, nv = V.length, one = nu === 2 && nv === 2 && Math.hypot(c[0] - a[0], c[1] - a[1], c[2] - a[2]) < .75, mix = (i, u, v) => (a[i] * (1 - u) + b[i] * u) * (1 - v) + (d[i] * (1 - u) + c[i] * u) * v, col = m.c.map((e) => Math.min(255, Math.round(e * 127.5)));
    if (one) this.late.push(k0, 4, x, y, z, n[0], n[1], n[2]); for (const v of V) for (const u of U) { const X = snap(mix(0, u, v) + this.ox), Y = snap(mix(1, u, v) + this.oy), Z = snap(mix(2, u, v) + this.oz); if (!one) this.late.push(this.P.length / 3, 1, X, Y, Z, n[0], n[1], n[2]); this.P.push(X, Y, Z); this.N.push(n[0], n[1], n[2]); if (uv) { const f = (i) => (uv[0][i] * (1 - u) + uv[1][i] * u) * (1 - v) + (uv[3][i] * (1 - u) + uv[2][i] * u) * v; this.U.push(f(0), f(1)); } else this.U.push(0, 0); this.A.push(lay, 0, Math.round(255 * (m.dust || 0)), 77); this.C.push(col[0], col[1], col[2], 0); }
    for (let j = 0; j + 1 < nv; j++) for (let i = 0; i + 1 < nu; i++) { const p = k0 + j * nu + i; this.I.push(p, p + 1, p + nu + 1, p, p + nu + 1, p + nu); } this.n += nu * nv; return true;
  }
  /** m: {l: layer, c: [r, g, b], tri: false for uv mapping, inn, dust}; corners a b c d counter clockwise from outside, n = normal, uv = [[u, v] x 4], ao = number or 4 numbers, brk likewise */
  quad(a, b, c, d, n, m, uv = null, ao = 1, brk = 0) {
    if (m.l === L.glass && uv) { const w = Math.hypot(b[0] - a[0], b[2] - a[2]) / Math.max(.05, Math.abs(uv[1][0] - uv[0][0])), h = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]) / Math.max(.05, Math.abs(uv[3][1] - uv[0][1])); m = { ...m, c: [Math.min(2, w / 2), Math.min(2, h / 2), 0] }; } /* a pane knows its size, for the room behind it (rooms.js) */
    if (this.lit && !this.det && m.l !== L.glass && this._room(a, b, c, d, n, m, uv)) return; const lay = code(m.l) | (m.inn ? INN : 0) | (uv ? 0 : TRI) | (this.det && !uv ? OFF : 0), k = this.n, q = [a, b, c, d], det = this.det; for (let i = 0; i < 4; i++) { this.P.push(q[i][0] + this.ox, q[i][1] + this.oy, q[i][2] + this.oz); this.N.push(n[0], n[1], n[2]); this.U.push(uv ? uv[i][0] : det ? det[0] : 0, uv ? uv[i][1] : det ? det[1] : 0); const o = typeof ao === 'number' ? ao : ao[i], w = typeof brk === 'number' ? brk : brk[i]; this.A.push(lay, Math.round(255 * w), Math.round(255 * (m.dust || 0)), Math.round(255 * o)); this.C.push(...m.c.map((v) => Math.min(255, Math.round(v * 127.5))), 0); }
    this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); this.n += 4;
  }
  tri(a, b, c, n, m, ao = 1) { const k = this.n, det = this.det; for (const p of [a, b, c]) { this.P.push(p[0] + this.ox, p[1] + this.oy, p[2] + this.oz); this.N.push(...n); this.U.push(det ? det[0] : 0, det ? det[1] : 0); this.A.push(code(m.l) | TRI | (det ? OFF : 0), 0, 0, Math.round(255 * ao)); this.C.push(...m.c.map((v) => Math.min(255, Math.round(v * 127.5))), 0); } this.I.push(k, k + 1, k + 2); this.n += 3; }
  /** axis aligned or turned box: centre, half sizes, yaw */
  box(x, y, z, hx, hy, hz, yaw, m, ao = 1, skip = '') {
    const c = Math.cos(yaw), s = Math.sin(yaw), p = (a, b, d) => [x + a * hx * c + d * hz * s, y + b * hy, z - a * hx * s + d * hz * c], r = (a, d) => [a * c + d * s, 0, -a * s + d * c];
    if (!skip.includes('f')) this.quad(p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1), r(0, 1), m, null, ao); if (!skip.includes('b')) this.quad(p(1, -1, -1), p(-1, -1, -1), p(-1, 1, -1), p(1, 1, -1), r(0, -1), m, null, ao);
    if (!skip.includes('r')) this.quad(p(1, -1, 1), p(1, -1, -1), p(1, 1, -1), p(1, 1, 1), r(1, 0), m, null, ao); if (!skip.includes('l')) this.quad(p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1), r(-1, 0), m, null, ao);
    if (!skip.includes('t')) this.quad(p(-1, 1, 1), p(1, 1, 1), p(1, 1, -1), p(-1, 1, -1), [0, 1, 0], m, null, ao); if (!skip.includes('u')) this.quad(p(-1, -1, -1), p(1, -1, -1), p(1, -1, 1), p(-1, -1, 1), [0, -1, 0], m, null, ao * .7);
  }
  get tris() { return this.I.length / 3; }
  arrays() { return { P: new Float32Array(this.P), N: new Int8Array(this.N.map((v) => Math.round(v * 127))), U: new Float32Array(this.U), A: new Uint8Array(this.A), C: new Uint8Array(this.C), I: this.n > 65535 ? new Uint32Array(this.I) : new Uint16Array(this.I) }; }
}
/** A wall plane: s runs to the right seen from outside, y up, d outwards. */
export class Face {
  constructor(mesh, ox, oz, ux, uz) { this.m = mesh; this.ox = ox; this.oz = oz; this.ux = ux; this.uz = uz; this.nx = -uz; this.nz = ux; /* u x up = outwards */ this.nor = [this.nx, 0, this.nz]; }
  p(s, y, d = 0) { return [this.ox + this.ux * s + this.nx * d, y, this.oz + this.uz * s + this.nz * d]; }
  quad(s0, s1, y0, y1, d, m, o = {}) { if (s1 - s0 < .005 || y1 - y0 < .005) return; const uv = o.uv ? [[o.uv[0], o.uv[1]], [o.uv[2], o.uv[1]], [o.uv[2], o.uv[3]], [o.uv[0], o.uv[3]]] : null; this.m.quad(this.p(s0, y0, d), this.p(s1, y0, d), this.p(s1, y1, d), this.p(s0, y1, d), this.nor, m, uv, o.ao ?? 1, o.brk ?? 0); }
  /** box standing out of the wall from d0 to d1; skip: letters of faces left out (l r t u) */
  box(s0, s1, y0, y1, d0, d1, m, o = {}) {
    const k = o.skip || '', a = o.ao ?? 1, M = this.m, L_ = [-this.ux, 0, -this.uz], R = [this.ux, 0, this.uz]; if (!k.includes('f')) this.quad(s0, s1, y0, y1, d1, m, { ao: a });
    if (!k.includes('l')) M.quad(this.p(s0, y0, d0), this.p(s0, y0, d1), this.p(s0, y1, d1), this.p(s0, y1, d0), L_, m, null, a); if (!k.includes('r')) M.quad(this.p(s1, y0, d1), this.p(s1, y0, d0), this.p(s1, y1, d0), this.p(s1, y1, d1), R, m, null, a);
    if (!k.includes('t')) M.quad(this.p(s0, y1, d1), this.p(s1, y1, d1), this.p(s1, y1, d0), this.p(s0, y1, d0), [0, 1, 0], m, null, a); if (!k.includes('u')) M.quad(this.p(s0, y0, d0), this.p(s1, y0, d0), this.p(s1, y0, d1), this.p(s0, y0, d1), [0, -1, 0], m, null, a * .6);
  }
  /** the four cheeks of an opening, from the wall face d = 0 back to d = -t */
  reveal(s0, s1, y0, y1, t, m, ao = .75) {
    const M = this.m, R = [this.ux, 0, this.uz], L_ = [-this.ux, 0, -this.uz], A = [ao, ao * .72, ao * .72, ao]; M.quad(this.p(s0, y0, 0), this.p(s0, y0, -t), this.p(s0, y1, -t), this.p(s0, y1, 0), R, m, null, A); M.quad(this.p(s1, y0, -t), this.p(s1, y0, 0), this.p(s1, y1, 0), this.p(s1, y1, -t), L_, m, null, [ao * .72, ao, ao, ao * .72]);
    M.quad(this.p(s0, y0, 0), this.p(s1, y0, 0), this.p(s1, y0, -t), this.p(s0, y0, -t), [0, 1, 0], m, null, ao); M.quad(this.p(s0, y1, -t), this.p(s1, y1, -t), this.p(s1, y1, 0), this.p(s0, y1, 0), [0, -1, 0], m, null, ao * .6);
  }
  /** wall with rectangular holes: columns between the cuts. fn(s, y) -> broken plaster 0..1, ao(s, y) */
  holed(s0, s1, y0, y1, holes, m, fn, aof, d = 0) {
    const H = holes.filter((h) => h.s1 > s0 && h.s0 < s1 && h.y1 > y0 && h.y0 < y1), cut = [...new Set([s0, s1, ...H.flatMap((h) => [Math.max(s0, h.s0), Math.min(s1, h.s1)])])].sort((a, b) => a - b);
    const put = (a, b, c, e) => this.quad(a, b, c, e, d, m, { brk: fn ? [fn(a, c), fn(b, c), fn(b, e), fn(a, e)] : 0, ao: aof ? [aof(a, c), aof(b, c), aof(b, e), aof(a, e)] : 1 });
    for (let i = 0; i < cut.length - 1; i++) { const a = cut[i], b = cut[i + 1]; if (b - a < .004) continue; const mid = (a + b) / 2, V = H.filter((h) => h.s0 <= mid && h.s1 >= mid).sort((p, q) => p.y0 - q.y0); let y = y0; for (const h of V) { if (h.y0 > y) put(a, b, y, h.y0); y = Math.max(y, h.y1); } if (y < y1) put(a, b, y, y1); }
  }
}
