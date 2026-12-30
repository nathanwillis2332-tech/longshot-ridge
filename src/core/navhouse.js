/*
 What the navigation mesh needs to know about one building, read from its plan (src/sites/plan): storeys, rooms, doors, windows and the stair.
 Every storey is painted into a 0.25 m grid in the building's own frame and cut into as few rectangles as possible; those are the walkable polygons.
*/
import { heightAt } from '../world/height.js';
export const CELL = 0.25, R_IN = 0.32;
export const toLocal = (c, x, z) => { const dx = x - c.x, dz = z - c.z; return [dx * c.c - dz * c.s, dx * c.s + dz * c.c]; };

/** Largest-first cut of equal cells into rectangles: seed at the first free cell, grow the way that gives the most area. -> [i0, j0, i1, j1, class] */
export function cut(C, W, D) {
  const out = [], used = new Uint8Array(W * D); for (let j = 0; j < D; j++) for (let i = 0; i < W; i++) { const k = j * W + i, c = C[k]; if (!c || used[k]) continue; let w = 0; while (i + w < W && C[k + w] === c && !used[k + w]) w++; let bw = w, bh = 1, best = w, m = w; for (let h = 1; j + h < D && m > 0; h++) { let q = 0; const r = (j + h) * W + i; while (q < m && C[r + q] === c && !used[r + q]) q++; m = q; if (m * (h + 1) > best) { best = m * (h + 1); bw = m; bh = h + 1; } } for (let y = j; y < j + bh; y++) used.fill(1, y * W + i, y * W + i + bw); out.push([i, j, i + bw, j + bh, c]); } return out;
}
/** Paint solids into a cell array. frame {x, z, c, s}, origin X, Z (local), size W x D of cells `cs`; only what stands between Y + 0.43 and Y + 1.7 blocks. top (optional) collects the floor height. */
export function paint(list, f, X, Z, W, D, cs, Y, R, C, top) {
  const each = (s, m, fn) => { const [lx, lz] = toLocal(f, s.x, s.z), yw = (s.yaw || 0) - (f.yaw || 0), a = Math.cos(yw), b = Math.sin(yw), box = s.kind === 'box', bx = (box ? s.hx * Math.abs(a) + s.hz * Math.abs(b) : s.br) + m, bz = (box ? s.hx * Math.abs(b) + s.hz * Math.abs(a) : s.br) + m, /* only the cells it can reach: a long thin wall is not as wide as it is long */ i1 = Math.min(W - 1, Math.floor((lx + bx - X) / cs)), j1 = Math.min(D - 1, Math.floor((lz + bz - Z) / cs)); for (let j = Math.max(0, Math.floor((lz - bz - Z) / cs)); j <= j1; j++) for (let i = Math.max(0, Math.floor((lx - bx - X) / cs)); i <= i1; i++) { const dx = X + (i + 0.5) * cs - lx, dz = Z + (j + 0.5) * cs - lz; fn(j * W + i, dx * a - dz * b, dx * b + dz * a); } };
  for (const s of list) { if (!s.enabled) continue; const y0 = s.kind === 'box' ? s.y - s.hy : s.kind === 'cyl' ? s.y : 0, y1 = s.kind === 'box' ? s.y + s.hy : s.kind === 'cyl' ? s.y + s.h : 0, g = typeof Y === 'function' ? Y(s) : Y;
    if (s.kind === 'ramp') { if (top) each(s, 0, (k, x, z) => { if (Math.abs(x) <= s.hw && z >= 0 && z <= s.len) { const y = s.y0 + (s.y1 - s.y0) * z / s.len; if (y >= g + 0.55) C[k] = 9; else if (y > top[k]) { top[k] = y; if (Math.abs(y - g) > 0.15) C[k] = C[k] || 8; } } }); continue; }
    if (top && s.walk && y1 <= g + 0.55 && y1 > g - 0.7) each(s, 0, (k, x, z) => { if ((s.kind === 'box' ? Math.abs(x) <= s.hx && Math.abs(z) <= s.hz : x * x + z * z <= s.r * s.r) && y1 > top[k]) { top[k] = y1; if (C[k] === 8) C[k] = 0; } });
    if (y1 <= g + 0.43 || y0 >= g + 1.7) continue; each(s, R, (k, x, z) => { if (s.kind === 'cyl' ? x * x + z * z < (s.r + R) ** 2 : Math.hypot(Math.max(0, Math.abs(x) - s.hx), Math.max(0, Math.abs(z) - s.hz)) < R) C[k] = 9; }); }
}

export class Storey {
  constructor(h, y, climb) { this.h = h; this.y = y; this.climb = climb; this.polys = []; this.cell = null; }
  /** cells: 0 blocked, 1 floor, 2 furniture one could step on */
  build(solids) {
    const c = this.h.c, up = this.y > 1.5, b = up ? this.h.b : this.h.fp, Y = c.y + this.y; this.w = Math.ceil((b[2] - b[0]) / CELL); this.d = Math.ceil((b[3] - b[1]) / CELL); this.x0 = b[0]; this.z0 = b[1]; const n = this.w * this.d, C = (this.cell = new Uint8Array(n)), top = new Float32Array(n).fill(up ? -1e3 : heightAt(this.h.pos.x, this.h.pos.z)); const L = [...solids.near(this.h.pos.x, this.h.pos.z, this.h.r)];
    paint(L, c, b[0], b[1], this.w, this.d, CELL, Y, R_IN, C, top); for (let k = 0; k < n; k++) { const y = top[k]; C[k] = C[k] > 7 || (up ? Math.abs(y - Y) > 0.5 : y - Y > 0.5) ? 0 : y - Y > 0.16 ? 2 : 1; }
    this.rects = cut(C, this.w, this.d);
  }
  idx(x, z) { const [lx, lz] = toLocal(this.h.c, x, z), i = Math.floor((lx - this.x0) / CELL), j = Math.floor((lz - this.z0) / CELL); return i < 0 || j < 0 || i >= this.w || j >= this.d ? -1 : j * this.w + i; }
  free(x, z) { const k = this.idx(x, z); return k >= 0 && this.cell[k] > 0; }
  clean(x, z) { const k = this.idx(x, z); return k >= 0 && this.cell[k] === 1; }
}

export class House {
  constructor(c, solids) {
    this.c = c; this.id = c.id; this.site = c.site; const I = c.interiors, b = (this.b = [1e9, 1e9, -1e9, -1e9]); const add = (x, z, m) => { b[0] = Math.min(b[0], x - m); b[1] = Math.min(b[1], z - m); b[2] = Math.max(b[2], x + m); b[3] = Math.max(b[3], z + m); };
    for (const r of I) { add(r[0], r[2], 0.55); add(r[3], r[5], 0.55); } this.fp = b.slice(); const climbs = c.tests.filter((t) => t.kind === 'climb'); for (const t of climbs) { const [x, z] = toLocal(c, t.x, t.z); add(x, z, 1); for (const q of t.climb.slice(1)) { const [u, v] = toLocal(c, q[0], q[1]); add(u, v, 0.7); } } for (const p of c.posts) if (p.kind !== 'patrol' && (p.indoor || p.y - c.y > 1.5)) { const [x, z] = toLocal(c, p.x, p.z); add(x, z, 0.3); }
    this.any = b[2] > b[0]; if (!I.length) this.fp = b.slice(); this.roomy = I.length > 0; const f = this.fp; this.pos = { x: c.wx((f[0] + f[2]) / 2, (f[1] + f[3]) / 2), y: c.y, z: c.wz((f[0] + f[2]) / 2, (f[1] + f[3]) / 2) }; this.r = Math.hypot(b[2] - b[0], b[3] - b[1]) / 2 + 1.5;
    this.st = [new Storey(this, 0.12, null)]; for (const t of [...climbs].sort((p, q) => p.y - q.y)) { const y = t.y - c.y; if (this.st.some((s) => Math.abs(s.y - y) < 0.8)) continue; const pts = t.climb.map((q) => ({ x: q[0], z: q[1] })), ys = [solids.floorAt(pts[0].x, pts[0].z, c.y + 0.4)]; for (let k = 1, v = ys[0]; k < pts.length; k++) { const A = pts[k - 1], B = pts[k], n = Math.ceil(Math.hypot(B.x - A.x, B.z - A.z) / 0.24); for (let m = 1; m <= n; m++) v = solids.floorAt(A.x + (B.x - A.x) * m / n, A.z + (B.z - A.z) * m / n, v + 0.1); ys.push(v); } // walk up once and note the heights
      let i = ys.findIndex((v) => Math.abs(v - t.y) < 0.2); if (i < 1) i = pts.length - 1; const s = new Storey(this, y, pts); s.top = i; s.from = null; for (const w of this.st) if (w.y > 1.5) for (let k = i - 1; k > 0; k--) if (Math.abs(ys[k] - c.y - w.y) < 0.2) { s.from = w; s.climb = pts.slice(k); s.top = i - k; break; } this.st.push(s); } // a stair that starts on the floor below
    this.rooms = I.map((r) => ({ x: c.wx((r[0] + r[3]) / 2, (r[2] + r[5]) / 2), z: c.wz((r[0] + r[3]) / 2, (r[2] + r[5]) / 2), lv: this.lvOf(r[1]), box: r })); this.doors = []; this.wins = []; this.inner = [];
    for (const w of c.prims) if (w.k === 'wall') { const L = Math.hypot(w.b[0] - w.a[0], w.b[1] - w.a[1]) || 1, ux = (w.b[0] - w.a[0]) / L, uz = (w.b[1] - w.a[1]) / L; for (const q of w.open) { const x = w.a[0] + ux * q.s, z = w.a[1] + uz * q.s; let nx = -uz, nz = ux; const y = q.y0 > 1.6 ? q.y0 : 0, A = this.room(x + nx * 0.95, z + nz * 0.95, y + 0.6), B = this.room(x - nx * 0.95, z - nz * 0.95, y + 0.6); if (A && B && A !== B && q.kind === 'door') this.inner.push({ x: c.wx(x, z), z: c.wz(x, z), y: c.y + y, nx: nx * c.c + nz * c.s, nz: -nx * c.s + nz * c.c }); if (!!A === !!B) continue; if (A) { nx = -nx; nz = -nz; } // n points outside
      const o = { kind: q.kind, w: q.w, t: w.t, lv: this.lvOf(y), x: c.wx(x, z), y: c.y + (q.kind === 'window' ? (q.y0 + q.y1) / 2 : y + 1.15), z: c.wz(x, z), nx: nx * c.c + nz * c.s, nz: -nx * c.s + nz * c.c, room: A || B }; o.out = { x: o.x + o.nx, z: o.z + o.nz }; o.in = { x: o.x - o.nx * 0.8, z: o.z - o.nz * 0.8 }; (q.kind === 'window' ? this.wins : this.doors).push(o); } }
    this.exits = this.doors.filter((d) => d.lv === 0 && d.kind !== 'breach');
  }
  lvOf(y) { let b = 0, d = 1e9; this.st.forEach((s, i) => { const e = Math.abs(s.y - y); if (e < d) { d = e; b = i; } }); return b; }
  room(lx, lz, y) { for (const r of this.c.interiors) if (lx > r[0] - 0.12 && lx < r[3] + 0.12 && lz > r[2] - 0.12 && lz < r[5] + 0.12 && y > r[1] - 0.3 && y < r[4]) return r; return null; }
  inside(x, z, m = 0) { const [a, b] = toLocal(this.c, x, z), f = this.fp; return a > f[0] - m && a < f[2] + m && b > f[1] - m && b < f[3] + m; }
}
