// One town house: fronts, windows, shops, roof. houseSpec() decides once what is where (openings, damage); houseMesh() draws it at one of three levels:
// 0 near (window bars, dentils, railings), 1 street (every window is a real recess), 2 far (flat windows, plain roof).
import { Mesh, Face, L, TILE } from './mesh.js';
export const ST = 3.2, WT = 0.36;                                             // storey height, wall thickness
const rnd = (s) => { let a = (s * 2654435761) >>> 0 || 1; return () => { a ^= a << 13; a >>>= 0; a ^= a >>> 17; a ^= a << 5; a >>>= 0; return a / 4294967296; }; };
export const hash = (str) => { let h = 2166136261; for (const c of String(str)) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return (h >>> 0) % 1000003 + 1; };
const vn = (x, y, s) => { const f = (i, j) => { const q = Math.sin(i * 127.1 + j * 311.7 + s * 74.7) * 43758.5453; return q - Math.floor(q); }, i = Math.floor(x), j = Math.floor(y), a = x - i, b = y - j, u = a * a * (3 - 2 * a), v = b * b * (3 - 2 * b); return (f(i, j) * (1 - u) + f(i + 1, j) * u) * (1 - v) + (f(i, j + 1) * (1 - u) + f(i + 1, j + 1) * u) * v; };
const PAINT = [[1.02, .90, .66], [1.10, 1.05, .94], [.80, .88, .78], [1.04, .82, .70], [.88, .89, .92], [.76, .84, .92], [1.16, 1.14, 1.08], [.94, .80, .66], [.84, .79, .70], [1.02, .94, .76]];
const BRICKS = [[1.02, .98, .96], [.84, .86, .88], [1.12, 1.10, 1.02], [.92, .82, .80]];
const TRIM = [1.12, 1.08, 1.0], FRAME = [[1.55, 1.5, 1.4], [.55, .42, .30], [.42, .50, .46], [.9, .88, .84]], SHUT = [[.62, .70, .74], [.52, .60, .52], [.80, .74, .62], [.74, .46, .38], [.9, .9, .9]], SIGN = [[.62, .22, .17], [.20, .36, .42], [.72, .56, .26], [.26, .34, .24], [.75, .73, .68]];
export const SIDES = ['S', 'E', 'N', 'W'];
export function faceOf(mesh, side, w, d, off = 0) { const x = w / 2 - off, z = d / 2 - off; return side === 'S' ? new Face(mesh, -x, z, 1, 0) : side === 'E' ? new Face(mesh, x, z, 0, -1) : side === 'N' ? new Face(mesh, x, -z, -1, 0) : new Face(mesh, -x, -z, 0, 1); }
export const lenOf = (side, w, d) => (side === 'S' || side === 'N' ? w : d);

/** b: {id, w, d, n: storeys, sides: {S, E, N, W: 'street'|'yard'|'blind'}, open: bool, style?, roof?} */
export function houseSpec(b) {
  const r = rnd(hash(b.id)), sp = { ...b, r: hash(b.id), h: b.n * ST }; const big = b.w * b.d > 900;
  sp.style = b.style || (r() < .62 ? 'stucco' : r() < .55 ? 'brick' : 'plain'); if (big && !b.style) sp.style = 'stone'; sp.paint = b.paint || PAINT[(r() * PAINT.length) | 0]; sp.trim = sp.style === 'brick' ? [1.12, 1.04, .92] : TRIM; sp.frame = FRAME[(r() * FRAME.length) | 0]; sp.shut = SHUT[(r() * SHUT.length) | 0];
  sp.roof = b.roof || (sp.style === 'plain' ? 'flat' : big ? 'mansard' : r() < .60 ? 'gable' : r() < .6 ? 'mansard' : 'flat'); sp.tile = r() < .62 ? L.roof : L.slate; sp.wear = .15 + .55 * r(); sp.pitch = .62 + .25 * r(); sp.hurt = b.hurt ?? (r() < .34 ? 1 + ((r() * 3) | 0) : 0);
  sp.scars = Array.from({ length: sp.hurt }, () => ({ side: SIDES[(r() * 4) | 0], s: r(), y: .15 + .8 * r(), R: 1.2 + 2.6 * r() })); sp.win = [1.08 + .22 * r(), 1.55 + .3 * r()]; sp.pitchS = 2.9 + .8 * r(); sp.open = !!b.open;
  sp.holes = {}; for (const side of SIDES) sp.holes[side] = holesOf(sp, side, r); sp.burnt = !b.open && (sp.r >>> 5) % 10 < 3; if (sp.burnt) for (const side of SIDES) for (const q of sp.holes[side]) if (q.f > 0) { const u = Math.abs(Math.sin(q.s0 * 12.9 + q.y0 * 7.7 + sp.r % 97)) ; if (u < .72 && q.k !== 'bricked') { q.k = 'broken'; q.soot = u < .5 ? 1.2 + 1.9 * u : 0; } } return sp;
}
function holesOf(sp, side, r) {
  const kind = sp.sides[side] || 'yard', len = lenOf(side, sp.w, sp.d), out = []; if (kind === 'blind') return out;
  const given = sp.given?.[side]; if (given) return given.map((h) => ({ ...h }));
  const n = Math.max(1, Math.floor((len - 1.0) / sp.pitchS)), gap = len / n, mid = (n - 1) / 2, street = kind === 'street', balc = street && sp.style !== 'plain' && r() < .6, balN = r() < .5 ? [Math.round(mid)] : [1, n - 2];
  for (let f = 0; f < sp.n; f++) for (let i = 0; i < n; i++) {
    const s = gap * (i + .5), y = f * ST;
    if (f === 0 && street) { // shops; a closed house shows no door in the street: shutter down, planks, bricks or a window
      const w = Math.min(gap - .7, 2.5), q = r(), k = q < .34 ? 'shutter' : q < .62 ? 'shop' : q < .78 ? 'planks' : q < .88 ? 'bricked' : 'window'; out.push(k === 'window' ? { s0: s - sp.win[0] / 2, s1: s + sp.win[0] / 2, y0: 1.0, y1: 2.6, k, f } : { s0: s - w / 2, s1: s + w / 2, y0: k === 'shop' ? .5 : .04, y1: 2.66, k, f }); continue; }
    if (!street && r() < (f ? .28 : .45)) continue; const door = balc && f > 0 && f < sp.n - 1 && balN.includes(i), top = f === sp.n - 1 && sp.n > 2, h = top ? sp.win[1] - .3 : sp.win[1], w = sp.win[0];
    const q = r(), k = q < .10 ? 'planks' : q < .30 ? 'broken' : q < .34 ? 'bricked' : 'window'; out.push(door ? { s0: s - w / 2 - .05, s1: s + w / 2 + .05, y0: y + .10, y1: y + 2.45, k: 'window', f, balcony: 1 } : { s0: s - w / 2, s1: s + w / 2, y0: y + .86, y1: y + .86 + h, k, f, lit: r() });
  }
  return out;
}

export function houseMesh(sp, lod, M = new Mesh()) {
  const { w, d, h } = sp, X = w / 2, Z = d / 2, r = rnd(sp.r + 7), plaster = { l: L.plaster, c: sp.paint }, brick = { l: L.brick, c: BRICKS[sp.r % BRICKS.length] }, stone = { l: L.stone, c: [1.06, 1.03, .98] }, conc = { l: L.concrete, c: [1.18, 1.16, 1.12] }, trim = { l: L.plaster, c: sp.trim }, wall = sp.style === 'brick' ? brick : sp.style === 'stone' ? { l: L.stone, c: [1.16, 1.12, 1.04] } : sp.style === 'plain' ? { l: L.plaster, c: sp.paint.map((v) => v * .92) } : plaster;
  for (const side of SIDES) {
    const len = lenOf(side, w, d), F = faceOf(M, side, w, d), kind = sp.sides[side] || 'yard', street = kind === 'street', blind = kind === 'blind', H = sp.holes[side], body = blind ? brick : kind === 'yard' && sp.style === 'stucco' ? { l: L.plaster, c: sp.paint.map((v) => v * .85) } : wall, S0 = sp.r % 97 + side.charCodeAt(0);
    const scar = sp.scars.filter((q) => q.side === side), brk = (s, y) => { let k = (vn(s * .33, y * .37, S0) - .62) * 1.6 * sp.wear + (y < 1.4 ? .22 * sp.wear : 0); for (const q of scar) k = Math.max(k, 1.15 - Math.hypot(s - q.s * len, y - q.y * h) / q.R); return Math.max(0, Math.min(1, k)); };
    const ao = (s, y) => Math.min(1, .66 + .34 * Math.min(1, y / 2.2)) * (y > h - .3 ? .82 : 1), ribs = street && sp.style !== 'plain' && sp.style !== 'brick';
    const rows = lod === 2 ? [[ribs ? ST : -.3, h]] : Array.from({ length: sp.n }, (_, f) => [f ? f * ST : ribs ? ST : -.3, (f + 1) * ST]).filter(([a, b]) => b > a + .1);
    for (const [a, b] of rows) { // a wall is cut every few metres so that loose plaster has somewhere to be
      const n = lod === 2 ? 1 : Math.max(1, Math.round(len / (lod ? 7 : 3.2))); for (let i = 0; i < n; i++) F.holed(len * i / n, len * (i + 1) / n, a, b, lod === 2 ? [] : H, body, body.l === L.plaster ? brk : null, ao); }
    if (ribs) F.holed(0, len, -.3, ST, lod === 2 ? [] : H, stone, null, ao);
    for (const q of H) opening(sp, F, q, lod, r, { street, body, trim, brick, stone });
    if (blind) { if (lod < 2 && len > 5) F.box(len * .3, len * .3 + 1.1, h - .4, h + 1.5, -.5, .12, brick, { skip: 'u' }); continue; }
    const cor = sp.style === 'plain' ? .10 : street ? .42 : .22, cm = sp.style === 'plain' ? conc : trim; F.box(-cor, len + cor, h - .16, h + .14, -.05, cor, cm, { ao: .95 }); if (lod < 2 && sp.style !== 'plain') { F.box(-cor * .55, len + cor * .55, h - .40, h - .16, -.02, cor * .55, cm, { ao: .72, skip: 't' }); if (street) F.box(0, len, h - .78, h - .68, -.02, .07, cm, { ao: .9 }); }
    if (lod === 0 && street && sp.style !== 'plain') for (let s = .25; s < len - .1; s += .46) F.box(s, s + .2, h - .36, h - .17, 0, cor * .82, cm, { ao: .7, skip: 't' });
    if (street && sp.style !== 'plain') { F.box(-.10, len + .10, ST - .05, ST + .22, -.02, .14, trim, { ao: .95 }); if (lod < 2) for (let f = 2; f < sp.n; f++) if (sp.style !== 'brick' || f % 2 === 0) F.box(-.04, len + .04, f * ST - .02, f * ST + .10, -.02, .06, trim, { ao: .95 }); }
    if (lod < 2 && ribs && sp.style === 'stucco') for (const e of [0, len - .5]) for (let y = ST + .3, k = 0; y < h - .9; y += .46, k++) F.box(e + (k & 1 ? 0 : .06), e + (k & 1 ? .5 : .44), y, y + .40, 0, .045, trim, { ao: .95, skip: lod ? 'tu' : '' });
    if (lod < 2 && len > 7) for (const s of street ? [.32] : [len * .5]) { pipe(M, F, s, .1, h - .2, lod); }
  }
  roof(sp, M, lod, r, { trim, brick, conc }); return M;
}
function pipe(M, F, s, y0, y1, lod) { const m = { l: L.metal, c: [.72, .74, .74] }; F.box(s, s + .10, y0, y1, .04, .15, m, { skip: 'tu', ao: .9 }); if (!lod) for (let y = y0 + 1; y < y1; y += 2.1) F.box(s - .03, s + .13, y, y + .06, 0, .17, m); }
function opening(sp, F, q, lod, r, m) {
  const { s0, s1, y0, y1, k } = q, w = s1 - s0, up = y0 > 3, t = .24, fr = { l: L.wood, c: sp.frame }, dark = { l: L.plaster, c: [.05, .05, .055] }, seed = r(), seed2 = r(); const gl = { l: L.glass, c: [1, 1, 1] };
  if (q.soot) F.quad(s0 - .3, s1 + .3, y1 - .05, y1 + q.soot, .05, { l: L.soot, c: [1, 1, 1] }, { uv: [0, 0, 1, 1], ao: .8 });
  if (lod === 2) { const mm = k === 'shutter' ? { l: L.shutter, c: sp.shut } : k === 'planks' ? { l: L.wood, c: [.8, .7, .58] } : k === 'bricked' ? m.brick : k === 'broken' || sp.open ? dark : gl, uv = mm.l === L.glass ? [0, 0, 1, 1] : mm.l === L.shutter ? [0, 0, w / 2, (y1 - y0) / 2] : null; F.quad(s0, s1, y0, y1, .03, mm, { uv, brk: mm.l === L.glass ? seed : 0, ao: .9 }); return; }
  const rm = m.street && q.f === 0 && sp.style !== 'plain' && sp.style !== 'brick' ? m.stone : m.body, th = sp.open ? WT : t; F.reveal(s0, s1, y0, y1, th, rm);
  if (up || !m.street) { // surround and sill
    if (m.street && sp.style !== 'plain') { const b = .13; F.box(s0 - b, s0, y0, y1, 0, .05, m.trim, { skip: 'tu', ao: .95 }); F.box(s1, s1 + b, y0, y1, 0, .05, m.trim, { skip: 'tu', ao: .95 }); F.box(s0 - b, s1 + b, y1, y1 + .16, 0, .06, m.trim, { ao: .95 }); if (q.f === 1 || q.balcony) F.box(s0 - b - .08, s1 + b + .08, y1 + .20, y1 + .33, 0, .20, m.trim, { ao: .95 }); }
    if (!q.balcony) F.box(s0 - .10, s1 + .10, y0 - .10, y0, -.02, .13, sp.style === 'plain' ? { l: L.concrete, c: [1.1, 1.1, 1.08] } : m.trim, { ao: .95 }); }
  if (q.balcony) balcony(sp, F, q, lod, m); if (m.street && q.f === 0 && k !== 'bricked' && w > 1.8) { const sg = SIGN[(seed2 * SIGN.length) | 0]; F.box(s0 - .12, s1 + .12, 2.70, 3.06, 0, .07, { l: L.wood, c: sg }, { ao: .95 }); if (seed < .28) awning(F, s0 - .15, s1 + .15, 2.72, seed2, lod); }
  if (sp.open && k !== 'bricked') { if (k !== 'door' && lod === 0) { F.box(s0, s0 + .05, y0, y1, -.2, -.14, fr); F.box(s1 - .05, s1, y0, y1, -.2, -.14, fr); F.box(s0, s1, y1 - .06, y1, -.2, -.14, fr); } return; }
  const D = -t + .02;
  if (k === 'shutter') { const v = (y1 - y0) / 2; F.quad(s0, s1, y0, y1, D + .06, { l: L.shutter, c: sp.shut }, { uv: [seed, 0, seed + w / 2, v], ao: [.75, .75, .6, .6] }); F.box(s0, s1, y1 - .22, y1, D, D + .16, { l: L.metal, c: [.8, .8, .8] }, { skip: 'lrt' }); return; }
  if (k === 'bricked') { F.quad(s0, s1, y0, y1, -.10, m.brick, { ao: .85 }); return; }
  if (k === 'planks') { F.quad(s0, s1, y0, y1, D, dark, { ao: .5 }); const n = Math.max(3, Math.round((y1 - y0) / .34)); for (let i = 0; i < n; i++) { const y = y0 + (y1 - y0) * i / n + .03 * Math.sin(i * 7 + seed * 9), c = .75 + .4 * Math.abs(Math.sin(i * 3.1 + seed * 20)); F.box(s0 - .05, s1 + .05, y, y + (y1 - y0) / n - .05 - .05 * Math.abs(Math.sin(i * 5 + seed)), -.03, .02, { l: L.wood, c: [c, c * .88, c * .74] }, { skip: lod ? 'lrtu' : '' }); } return; }
  if (k === 'broken') { F.quad(s0, s1, y0, y1, -t - .3 + .06, dark, { ao: .4 }); if (lod === 0) for (const e of [0, 1]) F.quad(e ? s1 - .28 : s0, e ? s1 : s0 + .28, y0, y1, -t - .1, { l: L.cloth, c: [.8, .74, .64] }, { ao: .5 }); }
  else F.quad(s0, s1, y0, y1, D, gl, { uv: [0, 0, 1, 1], brk: seed, ao: .9 });
  const e = lod ? .07 : .06, a = D, b = D + .05, bars = (x0, x1, c0, c1) => (lod ? F.quad(x0, x1, c0, c1, b, fr, { ao: .85 }) : F.box(x0, x1, c0, c1, a, b, fr, { ao: .9 })); bars(s0, s0 + e, y0, y1); bars(s1 - e, s1, y0, y1); bars(s0, s1, y0, y0 + e); bars(s0, s1, y1 - e, y1); if (w > 1.8) { bars((s0 + s1) / 2 - .03, (s0 + s1) / 2 + .03, y0, y1); bars(s0, s1, y1 - .55, y1 - .50); } else { bars((s0 + s1) / 2 - .035, (s0 + s1) / 2 + .035, y0, y1); bars(s0, s1, y1 - .52, y1 - .46); if (!lod) bars(s0, s1, y0 + .55, y0 + .585); }
}
function balcony(sp, F, q, lod, m) {
  const a = q.s0 - .55, b = q.s1 + .55, y = q.y0 - .02, D = .92, ir = { l: L.metal, c: [.32, .34, .34] }; F.box(a, b, y - .14, y, 0, D, { l: L.concrete, c: [1.15, 1.12, 1.06] }, { ao: .95 }); for (const s of [a + .2, b - .35]) F.box(s, s + .15, y - .48, y - .14, 0, .55, m.trim, { ao: .8, skip: 't' });
  F.box(a, b, y + .98, y + 1.03, D - .06, D - .01, ir); F.box(a, a + .05, y + .98, y + 1.03, 0, D, ir); F.box(b - .05, b, y + .98, y + 1.03, 0, D, ir); const st = lod ? .5 : .13; for (let s = a; s < b; s += st) F.box(s, s + (lod ? .05 : .022), y, y + .98, D - .045, D - .022, ir, { skip: 'tu' }); for (let e = .12; e < D; e += st) for (const s of [a, b - .03]) F.box(s, s + .025, y, y + .98, e, e + .022, ir, { skip: 'tu' });
}
function awning(F, s0, s1, y, seed, lod) { // striped cloth on a frame
  const c = [[1.0, .36, .28], [.36, .56, .44], [.95, .70, .32], [.42, .52, .70]][(seed * 4) | 0], n = lod ? 1 : Math.round((s1 - s0) / .3), M = F.m, D = 1.25, yo = y - .55; for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, m = { l: L.cloth, c: i & 1 ? [1.25, 1.2, 1.1] : lod ? c.map((v) => (v + 1.2) / 2) : c }, l = Math.hypot(D, .55), nr = [F.nx * .55 / l, D / l, F.nz * .55 / l];
    M.quad(F.p(a, yo, D), F.p(b, yo, D), F.p(b, y, .05), F.p(a, y, .05), nr, m); M.quad(F.p(b, yo, D), F.p(a, yo, D), F.p(a, y, .05), F.p(b, y, .05), nr.map((v) => -v), m, null, .6); F.quad(a, b, yo - .22, yo, D, m); }
}
function roof(sp, M, lod, r, m) {
  const { w, d, h } = sp, X = w / 2, Z = d / 2, T = TILE[sp.tile], tm = { l: sp.tile, c: sp.tile === L.roof ? [.80 + .16 * r(), .84, .86] : [1.1, 1.1, 1.12] }, y = h + .14;
  const slope = (a, b, c, e, len, run) => { const n = [(b[1] - a[1]) * (c[2] - b[2]) - (b[2] - a[2]) * (c[1] - b[1]), (b[2] - a[2]) * (c[0] - b[0]) - (b[0] - a[0]) * (c[2] - b[2]), (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])], l = Math.hypot(...n), k = n.map((v) => v / l); const du = Math.hypot(e[0] - a[0], e[2] - a[2]), in0 = 0; void du; void in0; M.quad(a, b, c, e, k, tm, [[0, 0], [len / T, 0], [(len + (Math.hypot(c[0] - e[0], c[2] - e[2]) - len) / 2) / T, run / T], [(len - Math.hypot(c[0] - e[0], c[2] - e[2])) / 2 / T, run / T]], [.9, .9, 1, 1]); };
  const chimney = (x, z, y0, y1) => { M.box(x, (y0 + y1) / 2, z, .42, (y1 - y0) / 2, .28, 0, m.brick, .95, 'u'); if (lod < 2) { M.box(x, y1 + .05, z, .50, .07, .36, 0, m.conc, 1); for (const e of [-.2, .2]) M.box(x + e, y1 + .28, z, .09, .17, .09, 0, { l: L.brick, c: [1.2, .95, .85] }); } };
  if (sp.roof === 'flat') {
    const p = .9, t = .26, pm = sp.style === 'plain' ? m.conc : m.trim; M.quad([-X, h + .02, Z], [X, h + .02, Z], [X, h + .02, -Z], [-X, h + .02, -Z], [0, 1, 0], { l: L.concrete, c: [.62, .60, .58], dust: .25 }, null, .9); for (const s of SIDES) { const F = faceOf(M, s, w, d), n = lenOf(s, w, d); F.box(0, n, h, h + p, -t, 0, pm, { skip: 'u' }); if (lod < 2) F.box(-.05, n + .05, h + p, h + p + .08, -t - .05, .05, m.conc); }
    if (w > 9 && d > 8 && !sp.noHut) { const x = (r() - .5) * (w - 6), z = (r() - .5) * (d - 6); sp.hut = [x, z]; M.box(x, h + 1.2, z, 1.5, 1.2, 1.3, 0, sp.style === 'brick' ? m.brick : { l: L.plaster, c: sp.paint }, .95, 'u'); M.box(x, h + 2.46, z, 1.7, .07, 1.5, 0, m.conc); } if (lod < 2) { chimney(X - 1.2, -Z + 1, h, h + 1.9); if (w > 12) { const x = -X * .5; M.box(x, h + .9, -Z * .4, .55, .55, .55, 0, { l: L.metal, c: [.9, .9, .92] }); } } return; }
  const alongX = w >= d, A = alongX ? X : Z, B = alongX ? Z : X, q = (a, b, yy) => (alongX ? [a, yy, b] : [b, yy, -a]);   // a along the ridge, b across
  if (sp.roof === 'mansard') { // steep slate skirt with windows in it, flat top
    const H = 2.7, i = 1.05, o = .12, t = { l: L.slate, c: [1.1, 1.1, 1.14] }, T2 = TILE[L.slate]; const P = (sx, sz, k) => [sx * (X + (k ? -i : o)), y + (k ? H : 0), sz * (Z + (k ? -i : o))];
    for (const [a, b] of [[[-1, 1], [1, 1]], [[1, 1], [1, -1]], [[1, -1], [-1, -1]], [[-1, -1], [-1, 1]]]) { const p0 = P(...a, 0), p1 = P(...b, 0), p2 = P(...b, 1), p3 = P(...a, 1), l = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]), rn = Math.hypot(H, i + o), nx = (p1[2] - p0[2]) / l, nz = (p0[0] - p1[0]) / l; M.quad(p0, p1, p2, p3, [-nx * H / rn, (i + o) / rn, -nz * H / rn], t, [[0, 0], [l / T2, 0], [(l - i - o) / T2, rn / T2], [(i + o) / T2, rn / T2]], [.85, .85, 1, 1]); }
    M.quad([-X + i, y + H, Z - i], [X - i, y + H, Z - i], [X - i, y + H, -Z + i], [-X + i, y + H, -Z + i], [0, 1, 0], { l: L.metal, c: [.8, .82, .84], dust: .2 }); if (lod < 2) for (const s of SIDES) { const F = faceOf(M, s, w - 1.1, d - 1.1), n = lenOf(s, w - 1.1, d - 1.1); F.box(-.0, n, y + H - .06, y + H + .06, -.2, .12, m.trim); }
    for (const s of SIDES) { if ((sp.sides[s] || 'yard') === 'blind') continue; const n = lenOf(s, w, d), F = faceOf(M, s, w, d), k = Math.max(1, Math.floor((n - 2.4) / 3.6)); for (let j = 0; j < k; j++) dormer(sp, F, 1.2 + (n - 2.4) * (j + .5) / k, y + .35, lod, m, r); } for (const e of [-1, 1]) chimney(e * (X - 1.6), -Z * .2, y + H - .2, y + H + 1.7); return; }
  const rise = Math.min(B * sp.pitch, 6.2), e = .45, k = rise / B; // gable
  for (const sd of [1, -1]) { const b0 = sd * (B + e), y0 = y - e * k, run = Math.hypot(B + e, rise + e * k); if ((sd > 0) === true) slope(q(-A - .12, b0, y0), q(A + .12, b0, y0), q(A + .12, 0, y + rise), q(-A - .12, 0, y + rise), 2 * A + .24, run); else slope(q(A + .12, b0, y0), q(-A - .12, b0, y0), q(-A - .12, 0, y + rise), q(A + .12, 0, y + rise), 2 * A + .24, run); }
  const gw = sp.style === 'brick' ? m.brick : { l: L.plaster, c: sp.paint.map((v) => v * .9) }; for (const s of [1, -1]) { const a = s * A, p = s > 0 ? [q(a, B, y), q(a, -B, y), q(a, 0, y + rise)] : [q(a, -B, y), q(a, B, y), q(a, 0, y + rise)]; M.tri(...p, alongX ? [s, 0, 0] : [0, 0, -s], gw, .95); }
  if (lod < 2) { const rx = alongX ? [A + .15, .09, .14] : [.14, .09, A + .15]; M.box(0, y + rise + .02, 0, ...rx, 0, { l: L.brick, c: [1.1, .8, .7] }); }
  for (const s of [-.62, .55]) { const p = q(A * s, B * .28 * (s > 0 ? 1 : -1), 0); chimney(p[0], p[2], y + rise * .5, y + rise + 1.1); }
  for (const s of alongX ? ['S', 'N'] : ['E', 'W']) { if ((sp.sides[s] || 'yard') !== 'street') continue; const n = lenOf(s, w, d), c = Math.floor(n / 5.5), F = faceOf(M, s, w, d); for (let j = 0; j < c; j++) dormer(sp, F, n * (j + .5) / c, y + .55 * k * 1.2 + .1, lod, m, r, Math.max(1.0, 1.5 / k)); }
}
function dormer(sp, F, s, y, lod, m, r, deep = 1.0) {
  const w = .62, h = 1.35, d1 = -.32, sl = { l: L.slate, c: [1.0, 1.0, 1.05] }, seed = r(); F.box(s - w - .12, s + w + .12, y, y + h + .16, d1 - deep, d1, m.trim, { skip: 'u', ao: .95 }); F.box(s - w - .24, s + w + .24, y + h + .16, y + h + .28, d1 - deep, d1 + .14, sl); F.quad(s - w + .06, s + w - .06, y + .12, y + h, d1 + .015, seed < .25 ? { l: L.plaster, c: [.05, .05, .055] } : { l: L.glass, c: [1, 1, 1] }, { uv: [0, 0, 1, 1], brk: seed, ao: .9 });
  if (lod === 0) { const fr = { l: L.wood, c: sp.frame }; F.box(s - .03, s + .03, y + .12, y + h, d1, d1 + .04, fr); F.box(s - w + .06, s + w - .06, y + .85, y + .90, d1, d1 + .04, fr); }
}
