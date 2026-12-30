// What stands out of a house front, modelled in Blender (tools/blender/city/facade.py): window surrounds, sashes, shutters, doors, shop fronts, balconies, brackets, corner stones, pipes, chimney pots.
// houseMesh() goes on drawing its plain form of each of them, but marks it with its anchor (the middle of its opening): near the viewer the marked part folds up in the vertex shader (city/kit.js: HIDE)
// and the modelled piece is drawn in its place; both sides ask the same question, so there is never a gap and never a double. Farther away, in shadows and beside holes in the wall the plain form is what one sees.
import { Face, L } from './mesh.js';
/** Filled by city/kit.js once kit.dat is there: number, decoded meshes and outlines of the pieces by name. */
export const KIT = { on: false, fine: true, id: {}, mesh: {}, prof: {} };
/** Anchor <-> two numbers that fit the unused uv of a triplanar surface: 3 cm in the plan, 6 cm in height. */
const X = (v) => Math.max(0, Math.min(8191, Math.round((v + 128) * 32))), Y = (v) => Math.max(0, Math.min(1023, Math.round((v + 8) * 16)));
/** All pieces of one building: anchors in its own space, and for each a run of pieces [number, x, y, z, turn, sizes, colour]. */
export class List {
  constructor(quiet = false) { this.quiet = quiet; this.an = []; this.st = []; this.id = []; this.F = []; this.C = []; }
  anchor(x, y, z) { const a = X(x), b = Y(y), c = X(z); if (!this.quiet && (a !== this.la || b !== this.lb || c !== this.lc)) { this.la = a; this.lb = b; this.lc = c; this.st.push(this.id.length); this.an.push(a / 32 - 128, b / 16 - 8, c / 32 - 128); } return [a * 1024 + b, c * 1024]; }
  put(n, x, y, z, yaw, sx, sy, sz, c) { if (this.quiet) return; const id = KIT.id[n]; if (id === undefined) return; this.id.push(id); this.F.push(x, y, z, yaw, sx, sy, sz); for (const v of c) this.C.push(Math.max(0, Math.min(255, Math.round(v * 127.5)))); this.C.push(Math.max(0, Math.min(250, Math.round(y * 20)))); }
}
const hsh = (a, b = 0) => { const q = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return q - Math.floor(q); };
const bare_ = (q, sp) => q.open || sp.open, SIGNS = [[.9, .32, .24], [.34, .56, .62], [1.05, .85, .42], [.38, .52, .36], [1.1, 1.06, .96]], STONE = [1.06, 1.03, .98], IRON = [.32, .34, .34], CONC = [1.15, 1.12, 1.06], TIN = [.72, .74, .74];

/** One opening: called where houseMesh() has just set its anchor. m = materials, seed, seed2 = the chances the plain form uses as well. */
export function trimOpening(sp, F, q, m, seed, seed2, sign) {
  const M = F.m, { s0, s1, y0, y1, k } = q, w = s1 - s0, h = y1 - y0, c = (s0 + s1) / 2, up = y0 > 3, plain = sp.style === 'plain', put = (n, s, y, d, sx, sy, sz, col, turn) => M.piece(n, F, s, y, d, sx, sy, sz, col, turn), u = hsh(s0 + y0 * 3.1, sp.r % 977);
  if (k === 'entry') {
    const a = w / 1.2, b = h / 2.56; put(sp.head === 'point' || sp.home ? 'doorSur' : 'doorSurB', c, y0, 0, a, b, 1, sp.trim); if (!q.open) { put('doorLeaf', c, y0, 0, a, b, 1, sp.door); put('knob', c + .10, y0 + 1.08, -.165, 1, 1, 1, [1.1, .95, .6]); }
    const st = Math.max(1, Math.round((sp.lift + .14) / .17)); for (let i = 0; i < st; i++) put(hsh(u, i) < .5 ? 'stepC' : 'step', c, y0 - i * .17 - .02, i * .28 - .05, (w + .44) / 1.72, 1, 1, STONE); if (u < .45 && !plain) put('lantern', u < .22 ? s0 - .12 * a : s1 + .12 * a, y0 + 2.05, .09, 1, 1, 1, [1, 1, 1]); return;
  }
  if (k === 'back' || k === 'gate') return;
  if (sp.leaf && (up || sp.home) && k !== 'bricked' && w < 1.6) for (const e of [0, 1]) { if (Math.abs(Math.sin(seed * 91 + e * 5.3)) < .12) continue; const o = hsh(u + e, 5), t = o < .62 ? .03 * o : o < .9 ? (o - .55) * 1.6 : 1.1; put(e ? 'louvre' : 'louvreR', e ? s1 + .05 : s0 - .05, y0 - .01, .052, (w * .5 - .02) / .48, (h + .02) / 1.72, 1, sp.leaf, e ? -t : t); }
  if (up || !m.street || sp.home) {
    const street = m.street && !plain, a = w, b = h / 1.7; if (street) put(sp.head === 'point' && q.f > 0 && q.f < sp.n - 1 ? 'surB' : q.f === 1 || q.balcony || sp.head === 'flat' ? 'surA' : sp.r % 4 === 1 ? 'surC' : 'surD', c, y0, 0, a, b, 1, m.trim.c); else put(u < .3 ? 'sillB' : 'sillC', c, y0, 0, (w + .22) / 1.24, 1, 1, plain ? [1.1, 1.1, 1.08] : m.trim.c);
    if (street && !q.balcony && !bare_(q, sp) && k !== 'bricked' && u > .30 && u < .43) put('flowerbox', c, y0 - .02, .02, a / .9, 1, 1, [.8 + 1.2 * (u - .3), 1, 1 - (u - .3)]);
  }
  if (m.street && q.f === 0 && k !== 'bricked' && w > 1.8 && !sp.home && seed >= .28 && u < .4) put('sign', s0 - .10, 2.86, .03, 1, 1, 1, SIGNS[Math.floor(u * 12.4)]);
  if (q.balcony) { const a = (w + 1.1) / 2.2; put('balSlab', c, y0 - .02, 0, a, 1, 1.06, CONC); put('balRail', c, y0 - .02, 0, a, 1, 1.06, IRON); }
  if (m.street && q.f === 0 && k !== 'bricked' && w > 1.8 && !sp.home) { const n = k === 'shop' ? Math.max(1, Math.round(w / 2.7)) : 1, g = w / n; for (let i = 0; i < n; i++) { const x = s0 + g * (i + .5); put('shopHead', x, 0, 0, g / 2.6, 1, 1, sign); if (k === 'shop') { put('shop', x, 0, 0, g / 2.6, 1, 1, sp.frame); put('shopFoot', x, 0, 0, g / 2.6, 1, 1, sign.map((v) => v * .9)); } } if (k === 'shop' && !q.open) return; }
  if (k !== 'window' && k !== 'broken' && !((q.open || sp.open) && k !== 'door')) return;
  const n = w > 1.6 ? 2 : 1, g = w / n, b = h / 1.7, bare = q.open || sp.open; for (let i = 0; i < n; i++) put(bare ? 'case' : k === 'broken' ? (hsh(u, i + 2) < .45 ? 'case' : 'sashO') : 'sash', s0 + g * (i + .5), y0, 0, g, b, 1, sp.frame);
}
/** Corner stones over the ground floor, a run of brackets under the cornice, rain pipes, flat columns. */
export function trimCorner(F, len, y0, y1, corner_, c, plain) { const n = Math.max(1, Math.round((y1 - y0) / 3.2)), g = (y1 - y0) / n; for (let i = 0; i < n; i++) for (const e of [0, 1]) { const s = e ? len - (corner_[1] ? 0 : .05) : corner_[0] ? 0 : .05, y = y0 + g * i; F.m.anchor(F, s, y + g / 2); F.m.piece(e ? 'quoinSR' : 'quoinS', F, s, y, 0, 1, g / 3.2, 1, c); plain(e, y, y + g); F.m.free(); } }
export function trimBrackets(F, len, y, c) { const n = Math.max(1, Math.round(len / 2)), g = len / n; for (let i = 0; i < n; i++) { F.m.anchor(F, g * (i + .5), y); F.m.piece('modilS', F, g * (i + .5), y, 0, g / 2, 1, 1, c); } F.m.free(); }
export function trimPipe(F, s, y0, y1, plain) { const n = Math.max(1, Math.round((y1 - y0) / 4)), g = (y1 - y0) / n; for (let i = 0; i < n; i++) { const y = y0 + g * i; F.m.anchor(F, s, y + g / 2); for (const e of [0, .5]) F.m.piece('pipe', F, s, y + g * e, 0, 1, g / 4, 1, TIN); if (i === n - 1) F.m.piece('hopper', F, s, y1 - .12, 0, 1, 1, 1, TIN); plain(y, y + g); F.m.free(); } }
export function trimPilaster(F, s, y0, y1, c, plain) { const a = y0 + .2, b = y1 - .36, n = Math.max(1, Math.round((b - a) / 3.2)), g = (b - a) / n; for (let i = 0; i < n; i++) { F.m.anchor(F, s, a + g * (i + .5)); F.m.piece('shaft', F, s, a + g * i, 0, 1, g, 1.2, c); if (i === n - 1) F.m.piece('pil', F, s, y1, 0, 1.2, 1.1, 1.15, c); plain(a + g * i, a + g * (i + 1), i === 0, i === n - 1); F.m.free(); } }

// ---------------------------------------------------------------- mouldings: an outline drawn along a wall, mitred at the corners of the house
const upN = (F, q) => [F.nx * q[2], q[3], F.nz * q[2]];
/** From s0 to s1 along the wall; ea, eb = 1 where it goes round the corner of the house, 0 where it ends (then it gets a closed end). */
export function mould(F, s0, s1, y, P, m, ea = 0, eb = 0, k = 1) {
  const M = F.m; for (let i = 0; i < P.length; i += 2) { const A = P[i], B = P[i + 1], a = A[0] * k, b = B[0] * k, na = upN(F, A), nb = upN(F, B), ao = A[3] + B[3] < -.7 ? .60 : .95; M.quadN(F.p(s0 - ea * a, y + A[1], a), F.p(s1 + eb * a, y + A[1], a), F.p(s1 + eb * b, y + B[1], b), F.p(s0 - ea * b, y + B[1], b), na, na, nb, nb, m, ao); }
  for (const [e, s, d] of [[ea, s0, -1], [eb, s1, 1]]) if (!e) { const n = [F.ux * d, 0, F.uz * d]; for (let i = 0; i < P.length; i += 2) { const A = P[i], B = P[i + 1]; if (B[1] - A[1] < .015) continue; const q = [F.p(s, y + A[1], Math.max(-.05, A[0] * k)), F.p(s, y + A[1], -.05), F.p(s, y + B[1], -.05), F.p(s, y + B[1], Math.max(-.05, B[0] * k))]; M.quad(...(d > 0 ? q : [q[1], q[0], q[3], q[2]]), n, m, null, .85); } }
}
/** The ledge of one side of the house. A street side is richer than a yard side, so it is led round the corner for a hand's breadth and closed there. nx = [neighbour before, after] as {F, len, rank}, or null beside another house. */
export function ledge(F, len, y, P, m, rank, nx) {
  const R = .42, e = nx.map((q) => (q ? 1 : 0)), at = nx.map((q) => (q && q.rank > rank ? R - .04 : 0)); mould(F, at[0], len - at[1], y, P, m, at[0] ? 0 : e[0], at[1] ? 0 : e[1]);
  if (nx[0] && nx[0].rank < rank) mould(nx[0].F, nx[0].len - R, nx[0].len, y, P, m, 0, 1); if (nx[1] && nx[1].rank < rank) mould(nx[1].F, 0, R, y, P, m, 1, 0);
}
/** The upright edge where two walls meet: a little round, and here and there a piece is broken off it. F ends there; the next wall begins where F would go on, turned by a quarter. */
export const EDGE = .05;
export function corner(F, len, y0, y1, m, near, seed) {
  const M = F.m, n2 = [F.ux, 0, F.uz], nm = [(F.nx + F.ux) * .7071, 0, (F.nz + F.uz) * .7071], E = EDGE, n = near ? Math.max(1, Math.round((y1 - y0) / .34)) : 1, mid = (i) => { if (!near) return .016; const q = hsh(i, seed); return q > .84 ? .034 + .012 * (q - .84) / .16 : .012 + .008 * q; };
  let a = mid(0); for (let i = 0; i < n; i++) { const b = mid(i + 1), ya = y0 + (y1 - y0) * i / n, yb = y0 + (y1 - y0) * (i + 1) / n, A = (y) => F.p(len - E, y, 0), B = (y) => F.p(len, y, -E), C = (y, d) => F.p(len - d, y, -d), ba = a > .03 ? .95 : 0, bb = b > .03 ? .95 : 0; M.quadN(A(ya), C(ya, a), C(yb, b), A(yb), F.nor, nm, nm, F.nor, m, .92, [0, ba, bb, 0]); M.quadN(C(ya, a), B(ya), B(yb), C(yb, b), nm, n2, n2, nm, m, .92, [ba, 0, 0, bb]); a = b; }
}
/** Front of a dormer window with a round head, its little barrel roof and its sash. y = its foot, d = the plane of its front, deep = how far it reaches back into the roof. */
export function dormerRound(sp, F, s, y, d, deep, m, slate, seed) {
  const M = F.m, w = .62, p = F.p(s, y, d + .12), n = 6, r = .26, R = (w * w + r * r) / (2 * r), am = Math.asin(w / R), at = (i) => { const a = -am + 2 * am * i / n; return [s + R * Math.sin(a), y + 1.18 + r - R + R * Math.cos(a)]; };
  F.box(s - w, s + w, y, y + 1.18, d - deep, d, m.trim, { skip: 'ut', ao: .95 }); for (let i = 0; i < n; i++) { const a = at(i), b = at(i + 1); M.quad(F.p(a[0], y + 1.17, d), F.p(b[0], y + 1.17, d), F.p(b[0], b[1], d), F.p(a[0], a[1], d), F.nor, m.trim, null, .9); }
  F.quad(s - .44, s + .44, y + .05, y + 1.08, d + .015, seed < .25 ? { l: L.plaster, c: [.05, .05, .055] } : { l: L.glass, c: [1, 1, 1] }, seed < .25 ? { ao: .5 } : { uv: [0, 0, 1, 1], brk: seed, ao: .9 }); M.bake('dormRoof', 1, p[0], p[1] - .02, p[2], Math.atan2(-F.uz, F.ux), 1, 1, (deep + .9) / 2, slate);
  M.anchor(F, s, y + .6); M.piece('dormer', F, s, y, d + .12, 1, 1, 1, m.trim.c); M.piece('sash', F, s, y + .04, d + .19, .85, .61, 1, sp.frame); const fr = { l: L.wood, c: sp.frame }; F.quad(s - .035, s + .035, y + .06, y + 1.06, d + .03, fr); F.quad(s - .44, s + .44, y + .72, y + .77, d + .03, fr); M.free();
}
/** Half-round tiles along the ridge from a to b (points of the house's plan at height y). */
export function ridge(M, a, b, y, m) { const dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz), px = dz / l, pz = -dx / l, r = .14, n = 4, P = (q, t) => [q[0] + px * r * Math.cos(t), y + r * Math.sin(t) - .02, q[1] + pz * r * Math.cos(t)], N = (t) => [px * Math.cos(t), Math.sin(t), pz * Math.cos(t)]; for (let i = 0; i < n; i++) { const t0 = Math.PI * i / n, t1 = Math.PI * (i + 1) / n; M.quadN(P(b, t0), P(a, t0), P(a, t1), P(b, t1), N(t0), N(t0), N(t1), N(t1), m, .95); } }
/** Outline of the half-round gutter that hangs from the eaves, [out, y, normal] like the ledges. */
export const GUTTER = (() => { const o = [], n = 5, r = .075, f = (i) => { const a = Math.PI + Math.PI * i / n; return [r + r * Math.cos(a), r * Math.sin(a), Math.cos(a), Math.sin(a)]; }; for (let i = 0; i < n; i++) o.push(f(i), f(i + 1)); o.push([2 * r, 0, 1, 0], [2 * r, .02, 1, 0], [2 * r, .02, 0, 1], [0, .02, 0, 1]); return o; })();

/** Wall with a window in it for bays and corner towers, where the wall stands before the house: glass a hand deep in its reveal. */
export function niche(sp, G, n, y, yh, g, y0, y1, m, wall, seed, nor) {
  const M = G.m, H = [{ s0: g, s1: n - g, y0, y1 }]; if (n - 2 * g < .3) { M.quadN(G.p(0, y), G.p(n, y), G.p(n, yh), G.p(0, yh), nor[0], nor[1], nor[1], nor[0], wall, .95); return false; }
  const at = (s) => { const t = s / n, a = nor[0].map((v, i) => v + (nor[1][i] - v) * t), l = Math.hypot(...a) || 1; return a.map((v) => v / l); }, q = (a, b, c, d) => { const na = at(a), nb = at(b); M.quadN(G.p(a, c), G.p(b, c), G.p(b, d), G.p(a, d), na, nb, nb, na, wall, .95); };
  q(0, g, y, yh); q(n - g, n, y, yh); q(g, n - g, y, y0); q(g, n - g, y1, yh); G.reveal(g, n - g, y0, y1, .22, wall); G.quad(g, n - g, y0, y1, -.2, seed < .2 ? { l: L.plaster, c: [.05, .05, .055] } : { l: L.glass, c: [1, 1, 1] }, seed < .2 ? { ao: .5 } : { uv: [0, 0, 1, 1], brk: seed, ao: .9 });
  M.anchor(G, n / 2, (y0 + y1) / 2); const w = n - 2 * g, h = (y1 - y0) / 1.7, fr = { l: L.wood, c: sp.frame }; M.piece('surD', G, n / 2, y0, 0, w, h, 1, m.trim.c); M.piece('sash', G, n / 2, y0, 0, w, h, 1, sp.frame);
  G.quad(g - .09, g, y0, y1, .03, m.trim); G.quad(n - g, n - g + .09, y0, y1, .03, m.trim); G.quad(g - .09, n - g + .09, y1, y1 + .12, .03, m.trim); G.box(g - .12, n - g + .12, y0 - .09, y0, 0, .11, m.trim, { skip: 'lru' }); G.quad(n / 2 - .035, n / 2 + .035, y0, y1, -.17, fr); G.quad(g, n - g, y1 - .5, y1 - .45, -.17, fr); M.free(); return true;
}
/** The corner tower: a drum of 24 sides with a window in every second pair of them, on a turned foot, ledges at the floors, a slate or copper roof like a bell. */
export function tower(sp, M, r, m, spire) {
  const s = sp.tower, C = [s * (sp.w / 2 - .25), sp.d / 2 - .25], R = 1.75, y0 = 3.15, y1 = sp.h + 1.5, half = .5, ta = Math.asin(half / R), rh = 3.6 + (sp.r % 5) * .35, copper = !(sp.r % 3), dir = (a) => [Math.sin(a), 0, Math.cos(a)], P = (a) => [C[0] + Math.sin(a) * R, C[1] + Math.cos(a) * R];
  const side = (a, b) => { const p = P(a), q = P(b), l = Math.hypot(q[0] - p[0], q[1] - p[1]), G = new Face(M, p[0], p[1], (q[0] - p[0]) / l, (q[1] - p[1]) / l); G.len = l; return G; }, wall = (a, b, c, d) => { const G = side(a, b), na = dir(a), nb = dir(b); M.quadN(G.p(0, c), G.p(G.len, c), G.p(G.len, d), G.p(0, d), na, nb, nb, na, m.wall, .95); };
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, nx = Math.sin(a), nz = Math.cos(a), inn = nx * s < -.1 && nz < .1, hid = nx * s < -.1 || nz < -.1, lo = inn ? sp.h - .02 : 3.2, G = side(a - ta, a + ta), nn = [dir(a - ta), dir(a + ta)], mid = a + Math.PI / 8;
    if (!inn) for (let f = 1; f < sp.n; f++) { const seed = hid ? 0 : r(); if (hid) { wall(a - ta, a + ta, f * 3.2, (f + 1) * 3.2); continue; } niche(sp, G, G.len, f * 3.2, (f + 1) * 3.2, .11, f * 3.2 + .85, f * 3.2 + 2.55, m, m.wall, seed, nn); }
    wall(a - ta, a + ta, sp.h - .02, y1); G.quad(.3, G.len - .3, sp.h + .45, sp.h + 1.05, .02, { l: L.plaster, c: [.05, .05, .055] }); wall(a + ta, mid, lo, y1); wall(mid, a + Math.PI / 4 - ta, lo, y1); }
  const v = KIT.fine ? 1 : 2; M.bake('towFoot', v, C[0], y0, C[1], 0, 1, .74, 1, m.trim); for (let f = 1; f <= sp.n; f++) M.bake('towBand', v, C[0], f * 3.2 - (f === sp.n ? .1 : 0), C[1], 0, 1, 1, 1, m.trim); M.bake('towTop', v, C[0], y1, C[1], 0, 1, 1, 1, m.trim); M.bake('spire', v, C[0], y1 + .08, C[1], 0, 1, rh / 4, 1, copper ? { l: L.metal, c: [.62, .95, .84] } : spire); M.bake('spireTip', 2, C[0], y1 + rh - .06, C[1], 0, 1, 1, 1, { l: L.metal, c: [.5, .5, .48] });
}
/** Three-sided bay on a foot that tapers back into the wall, under a little roof of its own. */
export function bay(sp, M, F, r, m, slate) {
  const { c, hw, f1 } = sp.bay, e = .52 * hw / 1.3, D = .82, at = (s, k) => { const p = F.p(s, 0, k); return [p[0], p[2]]; }, P = [at(c - hw, 0), at(c - hw + e, D), at(c + hw - e, D), at(c + hw, 0)], y1 = (f1 + 1) * 3.2 + .06, stuff = sp.style === 'brick' ? m.trim : m.wall, k = hw / 1.3, a = Math.atan2(-F.uz, F.ux);
  for (let i = 0; i < 3; i++) { const p = P[i], q = P[i + 1], l = Math.hypot(q[0] - p[0], q[1] - p[1]), G = new Face(M, p[0], p[1], (q[0] - p[0]) / l, (q[1] - p[1]) / l); for (let f = 1; f <= f1; f++) { const y = f * 3.2, g = i === 1 ? .24 : .2; niche(sp, G, l, y, y + 3.2, g, y + .8, y + 2.6, m, stuff, r(), [G.nor, G.nor]); } }
  const p = F.p(c, 0, 0), put = (n, y, sy, mt) => M.bake(n, 1, p[0], y, p[2], a, k, sy, 1, mt); put('bayFoot', 3.2, .8, m.trim); for (let f = 1; f <= f1; f++) if (f > 1) put('bayBand', f * 3.2, 1, m.trim); put('bayTop', y1, 1, m.trim); put('bayRoof', y1 + .08, f1 === sp.n - 1 ? 1.5 : .85, slate);
}

// ---------------------------------------------------------------- the question both sides ask: is this anchor near enough for its modelled form?
export const CUTS = 12;
export const kitUniforms = { uKit: { value: { x: 0, y: -1e4, z: 0, w: 0 } } };   // where the viewer was when the pieces were chosen, and how far they reach
export const cutUniforms = () => ({ uCut: { value: new Float32Array(CUTS * 4) }, uCuts: { value: 0 } });   // places of one building where its plain form must stay: holes in its walls
export const HIDE_DECL = /* glsl */`uniform highp vec4 uKit;
#ifdef SITE_CUT
uniform highp vec4 uCut[${CUTS}]; uniform int uCuts;
#endif
`;
export const HIDE = /* glsl */` if (vLay > 127) { vLay -= 128; highp float ku = floor(uv.x / 1024.0), kw = floor(uv.y / 1024.0); highp vec3 ka = vec3(ku / 32.0 - 128.0, (uv.x - ku * 1024.0) / 16.0 - 8.0, kw / 32.0 - 128.0); bool kh = distance((modelMatrix * vec4(ka, 1.0)).xyz, uKit.xyz) < uKit.w;
#ifdef SITE_CUT
for (int i = 0; i < ${CUTS}; i++) { if (i >= uCuts) break; if (distance(ka, uCut[i].xyz) < uCut[i].w) kh = false; }
#endif
if (kh) transformed = ka; }
`;
