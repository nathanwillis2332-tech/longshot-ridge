// Vertex buffers in the layout of the site material (see sites/material.js): position, normal, uv, aMat = layer + flags / broken plaster / dust / open sky, aTint = colour / sway.
export const L = { concrete: 4, wood: 5, metal: 6, cloth: 8, plaster: 16, brick: 17, asphalt: 18, stone: 19, roof: 20, slate: 21, paving: 22, shutter: 23, cobble: 24, glass: 25, soot: 26 };   // 0-15 the common set, 16-31 the city's own
export const TILE = { 4: 2, 5: .8, 6: 1, 8: .28, 16: 2, 17: 1.5, 18: 3, 19: 2, 20: 2.6, 21: 1.5, 22: 1.8, 23: 2, 24: 2, 25: 1 };
const code = (l) => (l & 15) | (l > 15 ? 64 : 0);
const INN = 16, TRI = 32;
export class Mesh {
  constructor() { this.P = []; this.N = []; this.U = []; this.A = []; this.C = []; this.I = []; this.n = 0; this.ox = this.oy = this.oz = 0; /* where the house being drawn stands inside its row */ }
  /** m: {l: layer, c: [r, g, b], tri: false for uv mapping, inn, dust}; corners a b c d counter clockwise from outside, n = normal, uv = [[u, v] x 4], ao = number or 4 numbers, brk likewise */
  quad(a, b, c, d, n, m, uv = null, ao = 1, brk = 0) {
    const lay = code(m.l) | (m.inn ? INN : 0) | (uv ? 0 : TRI), k = this.n, q = [a, b, c, d]; for (let i = 0; i < 4; i++) { this.P.push(q[i][0] + this.ox, q[i][1] + this.oy, q[i][2] + this.oz); this.N.push(n[0], n[1], n[2]); this.U.push(uv ? uv[i][0] : 0, uv ? uv[i][1] : 0); const o = typeof ao === 'number' ? ao : ao[i], w = typeof brk === 'number' ? brk : brk[i]; this.A.push(lay, Math.round(255 * w), Math.round(255 * (m.dust || 0)), Math.round(255 * o)); this.C.push(...m.c.map((v) => Math.min(255, Math.round(v * 127.5))), 0); }
    this.I.push(k, k + 1, k + 2, k, k + 2, k + 3); this.n += 4;
  }
  tri(a, b, c, n, m, ao = 1) { const k = this.n; for (const p of [a, b, c]) { this.P.push(p[0] + this.ox, p[1] + this.oy, p[2] + this.oz); this.N.push(...n); this.U.push(0, 0); this.A.push(code(m.l) | TRI, 0, 0, Math.round(255 * ao)); this.C.push(...m.c.map((v) => Math.min(255, Math.round(v * 127.5))), 0); } this.I.push(k, k + 1, k + 2); this.n += 3; }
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
