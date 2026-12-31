/*
 Navigation mesh for people on foot: the whole map, every room, every upper floor and roof.
   Walkable polygons  = rectangles without anything to bump into (walls and rocks already grown by the walker's radius). Open country is cut into 16 m tiles,
                        tiles with obstacles into smaller rectangles, each storey of a house into rectangles in the house's own frame.
   Links              = shared edges, outside doors (a narrow gate between the street and the room) and stairs (a fixed line up to a roof or upper floor).
   nav.path(from, to) = A* over the polygons, then the string is pulled tight through the gates (funnel). -> [{x, z, n, in, st}] or null
                        from/to {x, z, y?}: with y the right storey is used, without y the ground. n = keep to this point closely, in = under a roof or on it, st = on a stair.
   nav.free(x, z), nav.nearestFree(x, z, r), nav.lineFree(ax, az, bx, bz) as before; nav.houses, nav.stats, nav.locate(p)
 Built at the first question (about 0.3 s), patched when a solid is added later. If building fails the old 1 m grid (navgrid.js) takes over.
*/
import { heightAt } from '../world/height.js';
import { MAP } from '../world/layout.js';
import { DESERT, JUNGLE } from './map.js';
import { NavGrid } from './navgrid.js';
import { House, cut, paint, toLocal, CELL } from './navhouse.js';
const T = 16, CS = 0.4, N = T / CS, R_OUT = 0.38, STEEP = DESERT ? 1.05 : JUNGLE ? .62 : .72, W = Math.ceil((MAP.x1 - MAP.x0) / T), H = Math.ceil((MAP.z1 - MAP.z0) / T), EPS = 1e-6;
const WORLD = { x: 0, z: 0, c: 1, s: 0, yaw: 0 }; let RUN = 0;
class Poly { constructor(reg, x0, z0, x1, z1, cost) { this.reg = reg; this.x0 = x0; this.z0 = z0; this.x1 = x1; this.z1 = z1; this.cost = cost; this.nb = null; this.extra = null; this.dead = false; this.run = 0; this.g = 0; this.px = 0; this.pz = 0; this.par = null; this.via = null; this.done = false; } }

export class Nav {
  constructor(ctx) { this.ctx = ctx; this.ver = -1; this.mesh = null; this.grid = null; this.seen = new Set(); this.houses = []; this.stats = { polys: 0, ms: 0, tiles: 0, storeys: 0, links: 0, queries: 0, fails: 0 }; }
  // ------------------------------------------------------------------ building
  _sync() {
    const S = this.ctx.solids; if (this.ver === S.version && (this.mesh || this.grid)) return; if (this.grid) { this.ver = S.version; return; }
    if (!this.mesh) { const t = performance.now(); try { this._build(); } catch (e) { console.warn('navmesh failed, using the grid', e); this.grid = new NavGrid(this.ctx); this.mesh = null; } this.ver = S.version; this.stats.ms = performance.now() - t; return; }
    this.ver = S.version; const dt = new Set(), dh = new Set(), touch = (s) => { const r = s.br + 0.5; for (let i = Math.floor((s.x - r - MAP.x0) / T); i <= Math.floor((s.x + r - MAP.x0) / T); i++) for (let j = Math.floor((s.z - r - MAP.z0) / T); j <= Math.floor((s.z + r - MAP.z0) / T); j++) if (i >= 0 && j >= 0 && i < W && j < H) dt.add(j * W + i); for (const h of this.houses) if (Math.hypot(s.x - h.pos.x, s.z - h.pos.z) < h.r + s.br) dh.add(h); };
    for (const s of S.items) if (!this.seen.has(s)) { this.seen.add(s); touch(s); } for (const s of this.seen) if (!S.items.has(s)) { this.seen.delete(s); touch(s); } if (!dt.size && !dh.size) return;
    for (const k of dt) { this._kill(this.mesh[k].polys); this._tile(k); } for (const h of dh) { for (const s of h.st) { this._kill(s.polys); s.build(S); this._storey(s); } } for (const k of dt) for (const d of [-1, 1, -W, W]) { const q = this.mesh[k + d]; if (q) for (const p of q.polys) p.nb = null; } this._links();
  }
  _kill(l) { for (const p of l) p.dead = true; }
  _build() {
    const { solids } = this.ctx; for (const s of solids.items) this.seen.add(s); const plan = this.ctx.sites?.plan || []; this.houses = []; for (const c of plan) if (c.interiors.length || c.tests.some((t) => t.kind === 'climb')) { const h = new House(c, solids); if (h.any) this.houses.push(h); }
    this.byTile = new Map(); for (const h of this.houses) if (h.roomy) for (let i = Math.floor((h.pos.x - h.r - MAP.x0) / T); i <= Math.floor((h.pos.x + h.r - MAP.x0) / T); i++) for (let j = Math.floor((h.pos.z - h.r - MAP.z0) / T); j <= Math.floor((h.pos.z + h.r - MAP.z0) / T); j++) { const k = j * W + i; (this.byTile.get(k) || this.byTile.set(k, []).get(k)).push(h); }
    const C4 = 8, gw = Math.ceil((MAP.x1 - MAP.x0) / C4) + 2, gh = Math.ceil((MAP.z1 - MAP.z0) / C4) + 2, G = (this.hg = new Float32Array(gw * gh)); this.gw = gw; for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) G[j * gw + i] = heightAt(MAP.x0 + i * C4, MAP.z0 + j * C4);
    this.mesh = Array.from({ length: W * H }, () => ({ polys: [], cell: null })); for (let k = 0; k < W * H; k++) this._tile(k); for (const h of this.houses) for (const s of h.st) { s.build(solids); this._storey(s); } this._links(); this.stats.polys = this.mesh.reduce((n, t) => n + t.polys.length, 0) + this.houses.reduce((n, h) => n + h.st.reduce((m, s) => m + s.polys.length, 0), 0); this.stats.storeys = this.houses.reduce((n, h) => n + h.st.length, 0);
  }
  _ground(x, z) { const g = this.hg, w = this.gw, u = Math.max(0, (x - MAP.x0) / 8), v = Math.max(0, (z - MAP.z0) / 8), i = u | 0, j = v | 0, a = g[j * w + i], b = g[j * w + i + 1], c = g[(j + 1) * w + i], d = g[(j + 1) * w + i + 1]; return [a, b, c, d]; }
  _tile(k) {
    const t = this.mesh[k], i = k % W, j = (k / W) | 0, X = MAP.x0 + i * T, Z = MAP.z0 + j * T; t.x = X; t.z = Z; t.polys = []; t.cell = null; const S = this.ctx.solids, hs = this.byTile.get(k), L = [];
    for (const s of S.near(X + T / 2, Z + T / 2, T * 0.5 + 0.5)) if (s.kind !== 'ramp') L.push(s); let steep = false; for (let b = 0; b < 2 && !steep; b++) for (let a = 0; a < 2; a++) { const q = this._ground(X + a * 8 + 1, Z + b * 8 + 1); if (Math.max(...q) - Math.min(...q) > 8 * 0.75) steep = true; }
    const ge = L.length ? (s) => (s.gy ??= heightAt(s.x, s.z)) : null; const M = L.filter((s) => { const g = ge(s), y0 = s.kind === 'box' ? s.y - s.hy : s.y, y1 = s.kind === 'box' ? s.y + s.hy : s.y + s.h; return y0 < g + 1.7 && y1 > g + 0.43; });
    if (!M.length && !steep && !hs && X + T <= MAP.x1 && Z + T <= MAP.z1) { t.polys.push(new Poly(t, X, Z, X + T, Z + T, 1)); return; }
    const C = (t.cell = new Uint8Array(N * N)); paint(M, WORLD, X, Z, N, N, CS, ge || 0, R_OUT, C, null); if (steep) { const h = new Float32Array((N / 4 + 1) ** 2), n = N / 4 + 1; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) h[b * n + a] = heightAt(X + a * 1.6, Z + b * 1.6); for (let b = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) { const q = b * n + a, sl = Math.hypot(h[q + 1] - h[q], h[q + n] - h[q]) / 1.6; if (sl > STEEP) for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) C[(b * 4 + y) * N + a * 4 + x] = 9; } }
    if (hs) for (const h of hs) { const c = h.c, f = h.fp, m = 0.05; for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) { const [lx, lz] = toLocal(c, X + (a + 0.5) * CS, Z + (b + 0.5) * CS); if (lx > f[0] - m && lx < f[2] + m && lz > f[1] - m && lz < f[3] + m) C[b * N + a] = 9; } }
    for (let q = 0; q < C.length; q++) C[q] = C[q] ? 0 : 1; if (X + T > MAP.x1 || Z + T > MAP.z1) for (let b = 0; b < N; b++) for (let a = 0; a < N; a++) if (X + (a + 1) * CS > MAP.x1 || Z + (b + 1) * CS > MAP.z1) C[b * N + a] = 0;
    for (const r of cut(C, N, N)) t.polys.push(new Poly(t, X + r[0] * CS, Z + r[1] * CS, X + r[2] * CS, Z + r[3] * CS, 1));
  }
  _storey(s) { s.polys = s.rects.map((r) => new Poly(s, s.x0 + r[0] * CELL, s.z0 + r[1] * CELL, s.x0 + r[2] * CELL, s.z0 + r[3] * CELL, r[4] === 2 ? 7 : 1.05)); }
  /** Doors and stairs. A gate is [ax, az, bx, bz]; `pts` = fixed way points of a stair. */
  _links() {
    for (const h of this.houses) for (const s of h.st) for (const p of s.polys) p.extra = null; for (const p of this.linked || []) p.extra = null; const all = (this.linked = []); let n = 0; const join = (a, b, gates, pts, len, st) => { (a.extra ||= []).push({ p: b, gates, pts, len, st }); (b.extra ||= []).push({ p: a, gates: gates && [...gates].reverse(), pts: pts && [...pts].reverse(), len, st }); all.push(a, b); n++; };
    for (const h of this.houses) { const g0 = h.st[0]; if (h.roomy) for (const d of h.exits) { const a = this._near(this._outAt(d.out.x, d.out.z), d.out, 1.1), b = this._near(g0.polys, d.in, 0.9); d.link = !!(a && b); if (!d.link) continue; const w = Math.max(0.06, d.w / 2 - 0.36), tx = d.nz * w, tz = -d.nx * w, g = (k) => [d.x + d.nx * k + tx, d.z + d.nz * k + tz, d.x + d.nx * k - tx, d.z + d.nz * k - tz]; join(a, b, [g((d.t || 0.5) / 2 + 0.37), g(-(d.t || 0.5) / 2 - 0.35)], null, 0.6, false); }
      // where the outer wall has fallen in or never was: the edge of the footprint is open ground
      if (h.roomy) { const f = h.fp, c = h.c, e = 0.02; for (const p of g0.polys) for (const [on, u0, v0, u1, v1, nx, nz] of [[p.x0 <= f[0] + e, p.x0, p.z0, p.x0, p.z1, -1, 0], [p.x1 >= f[2] - CELL, p.x1, p.z0, p.x1, p.z1, 1, 0], [p.z0 <= f[1] + e, p.x0, p.z0, p.x1, p.z0, 0, -1], [p.z1 >= f[3] - CELL, p.x0, p.z1, p.x1, p.z1, 0, 1]]) { if (!on || Math.hypot(u1 - u0, v1 - v0) < 0.4) continue; const m = Math.max(1, Math.round(Math.hypot(u1 - u0, v1 - v0) / 1.6)); for (let i = 0; i < m; i++) { const a0 = u0 + (u1 - u0) * i / m, b0 = v0 + (v1 - v0) * i / m, a1 = u0 + (u1 - u0) * (i + 1) / m, b1 = v0 + (v1 - v0) * (i + 1) / m, q = { x: c.wx((a0 + a1) / 2 + nx * 0.45, (b0 + b1) / 2 + nz * 0.45), z: c.wz((a0 + a1) / 2 + nx * 0.45, (b0 + b1) / 2 + nz * 0.45) }, o = this._near(this._outAt(q.x, q.z), q, 0.3); if (!o) continue; const G = (k) => [c.wx(a0 + nx * k, b0 + nz * k), c.wz(a0 + nx * k, b0 + nz * k), c.wx(a1 + nx * k, b1 + nz * k), c.wz(a1 + nx * k, b1 + nz * k)]; join(o, p, [G(0.4), G(0)], null, 0.1, false); } } }
      for (const s of h.st) { if (!s.climb) continue; const lo = s.climb[0], hi = s.climb[s.top], a = this._foot(s), b = this._near(s.polys, hi, 1); void lo; s.link = !!(a && b); if (!s.link) continue; const pts = s.climb.slice(0, s.top + 1); let l = 0; for (let i = 1; i < pts.length; i++) l += Math.hypot(pts[i].x - pts[i - 1].x, pts[i].z - pts[i - 1].z); join(a, b, null, pts, l + 3, true); } }
    this.stats.links = n;
  }
  _foot(w) { const q = w.climb[0]; return w.from ? this._near(w.from.polys, q, 1.2) : w.h.c.stairsInside ? this._near(w.h.st[0].polys, q, 1.2) : this._near(this._outAt(q.x, q.z), q, 1.6) || this._near(w.h.st[0].polys, q, 1); }
  // ------------------------------------------------------------------ where is what
  _t(x, z) { const i = Math.floor((x - MAP.x0) / T), j = Math.floor((z - MAP.z0) / T); return i < 0 || j < 0 || i >= W || j >= H ? null : this.mesh[j * W + i]; }
  _outAt(x, z) { const out = []; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const t = this._t(x + a * 2.5, z + b * 2.5); if (t && !out.includes(t)) out.push(t); } return out.flatMap((t) => t.polys); }
  _frame(p) { return p.reg.h ? p.reg.h.c : WORLD; }
  /** Nearest polygon of a list to a world point, not further than r. */
  _near(l, q, r) { let b = null, bd = r * r; for (const p of l) { const [x, z] = toLocal(this._frame(p), q.x, q.z), dx = Math.max(p.x0 - x, 0, x - p.x1), dz = Math.max(p.z0 - z, 0, z - p.z1), d = dx * dx + dz * dz + (p.cost > 2 ? 0.02 : 0); if (d < bd) { bd = d; b = p; if (d === 0) break; } } return b; }
  /** -> {p: polygon} or {stair: storey, k: index} for somebody half way up. */
  locate(q, r = 2.5) {
    const y = q.y; for (const h of this.houses) { if ((q.x - h.pos.x) ** 2 + (q.z - h.pos.z) ** 2 > (h.r + 3) ** 2) continue; const dy = y == null ? 0 : y - h.c.y; if (y != null) for (let i = h.st.length - 1; i > 0; i--) { const s = h.st[i]; if (Math.abs(dy - s.y) < 0.36) { const p = this._near(s.polys, q, 1.0); if (p) return { p }; } if (dy > 0.4 && dy < s.y - 0.15) { const c = s.climb; for (let k = 1; k <= s.top; k++) { const a = c[k - 1], b = c[k], dx = b.x - a.x, dz = b.z - a.z, l = dx * dx + dz * dz || 1, t = ((q.x - a.x) * dx + (q.z - a.z) * dz) / l; if (t > -0.05 && t < 1.1 && Math.hypot(a.x + dx * t - q.x, a.z + dz * t - q.z) < 0.85) return { stair: s, k, h }; } } }
      if (dy < 1.3 && h.roomy && h.inside(q.x, q.z)) { const p = this._near(h.st[0].polys, q, 1.2); if (p) return { p }; } }
    const p = this._near(this._outAt(q.x, q.z), q, r); return p ? { p } : null;
  }
  // ------------------------------------------------------------------ neighbours
  _nb(p) {
    if (p.nb) return p.nb; const out = (p.nb = []), reg = p.reg, add = (q) => { if (q === p || q.dead) return; const xo = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0), zo = Math.min(p.z1, q.z1) - Math.max(p.z0, q.z0); if (xo < -EPS || zo < -EPS) return; const v = Math.abs(p.x1 - q.x0) < 1e-4 || Math.abs(p.x0 - q.x1) < 1e-4; if (v ? zo < 0.1 : xo < 0.1) return; let a, b; if (v) { const x = Math.abs(p.x1 - q.x0) < 1e-4 ? p.x1 : p.x0; a = [x, Math.max(p.z0, q.z0)]; b = [x, Math.min(p.z1, q.z1)]; } else { const z = Math.abs(p.z1 - q.z0) < 1e-4 ? p.z1 : p.z0; a = [Math.max(p.x0, q.x0), z]; b = [Math.min(p.x1, q.x1), z]; } if (reg.h) { const c = reg.h.c; out.push({ p: q, gates: [[c.wx(a[0], a[1]), c.wz(a[0], a[1]), c.wx(b[0], b[1]), c.wz(b[0], b[1])]] }); } else out.push({ p: q, gates: [[a[0], a[1], b[0], b[1]]] }); };
    for (const q of reg.polys) add(q); if (!reg.h) { const e = 0.01; for (const [on, x, z] of [[p.x0 <= reg.x + e, reg.x - 1, reg.z + 1], [p.x1 >= reg.x + T - e, reg.x + T + 1, reg.z + 1], [p.z0 <= reg.z + e, reg.x + 1, reg.z - 1], [p.z1 >= reg.z + T - e, reg.x + 1, reg.z + T + 1]]) if (on) { const t = this._t(x, z); if (t) for (const q of t.polys) add(q); } } return out;
  }
  // ------------------------------------------------------------------ search
  _search(A, a, B, b, max) {
    const run = ++RUN, hp = [], push = (f, p) => { let i = hp.push([f, p]) - 1; while (i) { const q = (i - 1) >> 1; if (hp[q][0] <= hp[i][0]) break; const t = hp[q]; hp[q] = hp[i]; hp[i] = t; i = q; } }, pop = () => { const r = hp[0], l = hp.pop(); if (hp.length) { hp[0] = l; let i = 0; for (;;) { let c = 2 * i + 1; if (c >= hp.length) break; if (c + 1 < hp.length && hp[c + 1][0] < hp[c][0]) c++; if (hp[i][0] <= hp[c][0]) break; const t = hp[c]; hp[c] = hp[i]; hp[i] = t; i = c; } } return r[1]; };
    A.run = run; A.g = 0; A.px = a.x; A.pz = a.z; A.par = null; A.done = false; push(Math.hypot(a.x - b.x, a.z - b.z), A); let n = 0;
    while (hp.length && n++ < max) { const p = pop(); if (p.done) continue; p.done = true; if (p === B) return p; const go = (l) => { const q = l.p; if (q.dead || (q.run === run && q.done)) return; let x, z, c; if (l.pts) { const e = l.pts[l.pts.length - 1], s = l.pts[0]; x = e.x; z = e.z; c = Math.hypot(s.x - p.px, s.z - p.pz) * p.cost + l.len; } else { x = p.px; z = p.pz; c = l.len || 0; for (const g of l.gates) { const dx = g[2] - g[0], dz = g[3] - g[1], k = Math.max(0, Math.min(1, ((x + (b.x - x) * 0.02 - g[0]) * dx + (z + (b.z - z) * 0.02 - g[1]) * dz) / (dx * dx + dz * dz || 1))), u = g[0] + dx * k, v = g[1] + dz * k; c += Math.hypot(u - x, v - z) * p.cost; x = u; z = v; } } const gg = p.g + c; if (q.run === run && gg >= q.g - 1e-4) return; q.run = run; q.done = false; q.g = gg; q.px = x; q.pz = z; q.par = p; q.via = l; push(gg + Math.hypot(b.x - x, b.z - z), q); };
      for (const l of this._nb(p)) go(l); if (p.extra) for (const l of p.extra) go(l); } return null;
  }
  /**
   Which piece of the map a polygon belongs to, so that asking for a way to a place nobody can reach does not search the whole map (a quarter of a second in the city). Small pieces (a roof without a stair, a yard behind walls)
   are found by walking all of them, everything larger than `few` polygons counts as the mainland, 0; two large pieces are told apart once a search between them has failed. Forgotten when a wall falls.
  */
  _isle(p, few = 90) {
    if (p.isleV === this.ver) return p.isle; const L = [p], seen = ++RUN; p.mark = seen; for (let i = 0; i < L.length && L.length <= few; i++) { const q = L[i], go = (l) => { const t = l.p; if (!t.dead && t.mark !== seen) { t.mark = seen; L.push(t); } }; for (const l of this._nb(q)) go(l); if (q.extra) for (const l of q.extra) go(l); }
    if (L.length > few) { p.isleV = this.ver; return (p.isle = 0); } for (const q of L) { q.isleV = this.ver; q.isle = seen; } return seen;
  }
  /** A search from A has been everywhere it can go and has not met B. */
  _split(A, B) { const id = ++RUN, L = [A], ver = this.ver; A.mark = id; for (let i = 0; i < L.length; i++) { const q = L[i]; q.isleV = ver; q.isle = id; const go = (l) => { const t = l.p; if (!t.dead && t.mark !== id) { t.mark = id; L.push(t); } }; for (const l of this._nb(q)) go(l); if (q.extra) for (const l of q.extra) go(l); } if (B.isle === id) for (const q of L) q.isle = 0; }
  path(from, to, o = {}) {
    this._sync(); if (this.grid) return this.grid.path(from, to, o); this.stats.queries++; const a = this.locate(from, 6), b = this.locate(to, 6); if (!a || !b) { this.stats.fails++; return null; } let A = a.p, B = b.p, s = from, head = null, tail = null, e = to; const foot = (w) => this._foot(w);
    if (a.stair) { const w = a.stair, up = (b.p && b.p.reg === w) || (b.stair === w && b.k > a.k); if (up) { head = w.climb.slice(a.k, w.top + 1); A = this._near(w.polys, w.climb[w.top], 1); s = w.climb[w.top]; } else { head = w.climb.slice(0, a.k).reverse(); A = foot(w); s = w.climb[0]; } head = head.map((q) => ({ x: q.x, z: q.z, n: 1, st: 1, in: 1 })); } if (b.stair) { const w = b.stair; tail = w.climb.slice(0, b.k).map((q) => ({ x: q.x, z: q.z, n: 1, st: 1, in: 1 })); tail.push({ x: to.x, z: to.z, n: 1, st: 1, in: 1 }); B = foot(w); e = w.climb[0]; } if (!A || !B) return null;
    if (this._isle(A) !== this._isle(B)) { this.stats.fails++; return null; } const end = this._search(A, s, B, e, o.max || 40000); if (!end) { this.stats.fails++; if (!o.max) this._split(A, B); return null; } const seq = []; for (let p = end; p.par; p = p.par) seq.push(p); seq.reverse();
    // clamp the ends into their polygons, then pull the string between fixed points (stairs)
    const cl = (p, q) => { const f = this._frame(p), [x, z] = toLocal(f, q.x, q.z), u = Math.max(p.x0, Math.min(p.x1, x)), v = Math.max(p.z0, Math.min(p.z1, z)); return f === WORLD ? { x: u, z: v } : { x: f.wx(u, v), z: f.wz(u, v) }; }; const out = head ? [...head] : [], E = cl(B, e); let cur = { x: s.x, z: s.z }, gates = [], ins = [], dirs = [], reg = A.reg; const flush = (goal, st) => { this._pull(cur, goal, gates, ins, dirs, out, reg); gates = []; ins = []; dirs = []; if (st) out[out.length - 1].st = 1; };
    for (const p of seq) { const l = p.via; if (l.pts) { flush(l.pts[0]); for (let i = 1; i < l.pts.length; i++) out.push({ x: l.pts[i].x, z: l.pts[i].z, n: 1, st: 1, in: 1 }); cur = { x: l.pts[l.pts.length - 1].x, z: l.pts[l.pts.length - 1].z }; reg = p.reg; } else { let dx, dz; if (l.gates.length > 1) { const [g, q] = l.gates; dx = q[0] + q[2] - g[0] - g[2]; dz = q[1] + q[3] - g[1] - g[3]; } else { const f = this._frame(p), a0 = p.par, u = (p.x0 + p.x1 - a0.x0 - a0.x1) / 2, v = (p.z0 + p.z1 - a0.z0 - a0.z1) / 2; dx = u * f.c + v * f.s; dz = -u * f.s + v * f.c; } for (const g of l.gates) { gates.push(g); dirs.push(dx, dz); ins.push(p.reg.h || l.gates.length > 1 ? 1 : 0); } } } flush(E); if (tail) out.push(...tail); if (out.length) { const last = out[out.length - 1]; last.in = B.reg.h ? 1 : last.in || 0; }
    return out;
  }
  /** Funnel: shortest string from a to b through the gates; corners go to out. */
  _pull(a, b, G, ins, dirs, out, reg) {
    const n = G.length, P = new Array(n + 2); P[0] = [a.x, a.z, a.x, a.z, reg.h ? 1 : 0]; for (let i = 0; i < n; i++) { const g = G[i]; P[i + 1] = (g[2] - g[0]) * dirs[2 * i + 1] - (g[3] - g[1]) * dirs[2 * i] > 0 ? [g[0], g[1], g[2], g[3], ins[i]] : [g[2], g[3], g[0], g[1], ins[i]]; } P[n + 1] = [b.x, b.z, b.x, b.z, n ? ins[n - 1] : reg.h ? 1 : 0]; // [left, right] seen in walking direction
    const area = (ax, az, bx, bz, cx, cz) => (cx - ax) * (bz - az) - (bx - ax) * (cz - az); let ax = a.x, az = a.z, lx = ax, lz = az, rx = ax, rz = az, ai = 0, li = 0, ri = 0; const same = (p, q, u, v) => Math.abs(p - u) + Math.abs(q - v) < 1e-5, put = (x, z, i) => { const l = out[out.length - 1]; if (!l || !same(l.x, l.z, x, z)) out.push({ x, z, n: 1, in: P[i][4] }); };
    for (let i = 1, guard = 0; i <= n + 1 && guard < 4000; i++, guard++) { const g = P[i];
      if (area(ax, az, rx, rz, g[2], g[3]) <= 0) { if (same(ax, az, rx, rz) || area(ax, az, lx, lz, g[2], g[3]) > 0) { rx = g[2]; rz = g[3]; ri = i; } else { put(lx, lz, li); ax = lx; az = lz; ai = li; lx = rx = ax; lz = rz = az; ri = li = ai; i = ai; continue; } }
      if (area(ax, az, lx, lz, g[0], g[1]) >= 0) { if (same(ax, az, lx, lz) || area(ax, az, rx, rz, g[0], g[1]) < 0) { lx = g[0]; lz = g[1]; li = i; } else { put(rx, rz, ri); ax = rx; az = rz; ai = ri; lx = rx = ax; lz = rz = az; li = ri = ai; i = ai; continue; } } }
    put(b.x, b.z, n + 1);
  }
  // ------------------------------------------------------------------ simple questions, ground level
  free(x, z) { this._sync(); if (this.grid) return this.grid.free(x, z); const t = this._t(x, z); if (!t) return false; for (const h of this.houses) if (h.roomy && Math.abs(x - h.pos.x) < h.r && Math.abs(z - h.pos.z) < h.r && h.inside(x, z, 0.05)) { if (h.st[0].free(x, z)) return true; if (h.inside(x, z)) { const d = h.exits.find((q) => Math.abs((x - q.x) * q.nx + (z - q.z) * q.nz) < 0.5 && Math.abs((x - q.x) * q.nz - (z - q.z) * q.nx) < q.w / 2 - 0.33); return !!d; } } if (!t.cell) return true; const i = Math.floor((x - t.x) / CS), j = Math.floor((z - t.z) / CS); return !!t.cell[j * N + i]; }
  nearestFree(x, z, r = 6) { if (this.free(x, z)) return { x, z }; for (let d = 0.5; d <= r; d += d < 2 ? 0.5 : 1) for (let a = 0; a < 16; a++) { const px = x + Math.cos(a * 0.3927) * d, pz = z + Math.sin(a * 0.3927) * d; if (this.free(px, pz)) return { x: px, z: pz }; } return null; }
  lineFree(ax, az, bx, bz) { const l = Math.hypot(bx - ax, bz - az), n = Math.ceil(l / 0.3); for (let i = 0; i <= n; i++) { const t = i / Math.max(1, n); if (!this.free(ax + (bx - ax) * t, az + (bz - az) * t)) return false; } return true; }
}
