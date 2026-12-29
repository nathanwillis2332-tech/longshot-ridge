// Space questions for the fighters: lines of sight that respect trucks, cover against a threat, ways around trucks.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { MAP } from '../world/layout.js';
const V3 = THREE.Vector3, a0 = new V3(), b0 = new V3(), m0 = new THREE.Matrix4(), t0 = new V3(), t1 = new V3();
export const EYE = { stand: 1.60, crouch: 1.26, kneel: 1.14, prone: 0.34 };
export class Tactics {
  constructor(ctx) { this.ctx = ctx; this.taken = new Map(); }
  /** Walkable height. Terrain is read from a 0.2 m cache (bilinear), buildings only where the solids grid has something. */
  floor(x, z, y) { const S = this.ctx.solids; if (S?.grid) { const a = S.grid.get(Math.floor(x / 8) * 73856093 ^ Math.floor(z / 8) * 19349663); if (a && a.length) return S.floorAt(x, z, y ?? 1e9); } return this.height(x, z); }
  height(x, z) { const u = x * 5, v = z * 5, i = Math.floor(u), j = Math.floor(v), fx = u - i, fz = v - j, a = this._h(i, j), b = this._h(i + 1, j), c = this._h(i, j + 1), d = this._h(i + 1, j + 1); return a + (b - a) * fx + (c - a) * fz + (a - b - c + d) * fx * fz; }
  _h(i, j) { const k = (i + 8192) * 16384 + (j + 8192), m = (this.hc ||= new Map()); let h = m.get(k); if (h === undefined) { if (m.size > 120000) m.clear(); h = heightAt(i / 5, j / 5); m.set(k, h); } return h; }
  dims(t) { const s = t.spec || {}; return t._dims ||= { hx: (s.half || 0.88) + 0.06, z0: (s.rear || -2.5) - 0.05, z1: (s.front || 2.35) + 0.05, top: s.roof || 1.8, belt: s.belt || 1.1, cab: s.cab || [1, -0.6] }; }
  /** Does a truck stand between a and b? Above the belt only the cab blocks; the wheels leave a gap nobody can use. */
  truckBlocks(a, b, skip) {
    for (const t of this.ctx.trucks?.list || []) { if (t === skip) continue; const p = t.root.position; const dx = b.x - a.x, dz = b.z - a.z, l2 = dx * dx + dz * dz || 1, k = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / l2)); if ((a.x + dx * k - p.x) ** 2 + (a.z + dz * k - p.z) ** 2 > 12) continue;
      m0.copy(t.root.matrixWorld).invert(); a0.copy(a).applyMatrix4(m0); b0.copy(b).applyMatrix4(m0); const D = this.dims(t); if (seg(a0, b0, -D.hx, 0.32, D.z0, D.hx, D.belt, D.z1) || seg(a0, b0, -D.hx * 0.9, D.belt, D.cab[1], D.hx * 0.9, D.top, D.cab[0])) return t; }
    return null;
  }
  sees(a, b, skip) { return (this.ctx.solids?.clear ? this.ctx.solids.clear(a, b) : terrainClear(a, b)) && !this.truckBlocks(a, b, skip); }
  /** Keep a walker out of parked trucks. */
  pushOut(p, r = 0.38) { for (const t of this.ctx.trucks?.list || []) { const q = t.root.position; if ((p.x - q.x) ** 2 + (p.z - q.z) ** 2 > 16) continue; const D = this.dims(t); m0.copy(t.root.matrixWorld).invert(); a0.copy(p).applyMatrix4(m0); if (a0.y > 1.2 || a0.x < -D.hx - r || a0.x > D.hx + r || a0.z < D.z0 - r || a0.z > D.z1 + r) continue; const dx = D.hx + r - Math.abs(a0.x), dz0 = a0.z - (D.z0 - r), dz1 = D.z1 + r - a0.z; if (dx < dz0 && dx < dz1) a0.x += Math.sign(a0.x || 1) * dx; else if (dz0 < dz1) a0.z = D.z0 - r; else a0.z = D.z1 + r; const y = p.y; p.copy(a0).applyMatrix4(t.root.matrixWorld); p.y = y; } }
  /** Path as a list of {x,z}: nav grid for buildings and rocks, then corners around trucks. */
  path(from, to) {
    let pts = this.ctx.nav?.path?.(from, to, { max: 60000 }) || null; if (!pts) pts = [{ x: to.x, z: to.z }]; const out = []; let c = { x: from.x, z: from.z };
    for (const p of pts) { let guard = 0, from2 = c; for (;;) { const cor = guard++ < 4 && this._corner(from2, p); if (!cor) break; out.push(cor); from2 = cor; } out.push(p); c = p; } return out;
  }
  _corner(a, b) {
    let best = null, bd = 1e9; for (const t of this.ctx.trucks?.list || []) { const D = this.dims(t), q = t.root.position, y = q.y + 0.7; if (Math.min(Math.hypot(a.x - q.x, a.z - q.z), Math.hypot(b.x - q.x, b.z - q.z)) > 90) continue; m0.copy(t.root.matrixWorld).invert(); a0.set(a.x, y, a.z).applyMatrix4(m0); b0.set(b.x, y, b.z).applyMatrix4(m0); a0.y = b0.y = 0.7; const g = 0.32; if (!seg(a0, b0, -D.hx - g, 0, D.z0 - g, D.hx + g, 2, D.z1 + g)) continue; const d = a0.length(); if (d > bd) continue; bd = d; const e = 0.58; let bl = 1e9; best = null;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { t0.set(sx * (D.hx + e), 0.7, sz > 0 ? D.z1 + e : D.z0 - e); if (t0.distanceTo(a0) < 0.25) continue; if (seg(a0, t0, -D.hx - g, 0, D.z0 - g, D.hx + g, 2, D.z1 + g)) continue; const l = t0.distanceTo(a0) + t0.distanceTo(b0) + (seg(t0, b0, -D.hx - g, 0, D.z0 - g, D.hx + g, 2, D.z1 + g) ? 2.5 : 0); if (l < bl) { bl = l; t1.copy(t0).applyMatrix4(t.root.matrixWorld); best = { x: t1.x, z: t1.z }; } } }
    return best;
  }
  /** Candidate cover spots within r of pos against threat: [{pos, normal, height, truck?}] from trucks, sites, rocks and any solid standing around. */
  candidates(pos, r, threat, out = []) {
    out.length = 0; const ctx = this.ctx, push = (x, z, h, truck, y) => { if (x < MAP.x0 + 6 || x > MAP.x1 - 6 || z < MAP.z0 + 6 || z > MAP.z1 - 6) return; const d = Math.hypot(x - pos.x, z - pos.z); if (d < r) out.push({ pos: new V3(x, this.floor(x, z, (y ?? pos.y) + 0.6), z), height: h, d, truck }); };
    for (const t of ctx.trucks?.list || []) { if (t.state === 'burning' || t.state === 'driving' || (t.speed || 0) > 0.8) continue; const q = t.root.position; if (Math.hypot(q.x - pos.x, q.z - pos.z) > r + 4) continue; const D = this.dims(t); m0.copy(t.root.matrixWorld).invert(); a0.copy(threat).applyMatrix4(m0); const side = a0.x > 0 ? -1 : 1, end = Math.abs(a0.x) < Math.abs(a0.z) * 0.45;
      if (end) { const z = a0.z > 0 ? D.z0 - 0.62 : D.z1 + 0.62; for (const x of [-0.45, 0.45]) { t0.set(x, 0, z).applyMatrix4(t.root.matrixWorld); push(t0.x, t0.z, 'low', t); } } else for (const z of [D.z1 - 0.55, D.z1 - 1.5, 0.2, D.z0 + 0.6, D.z0 + 1.5]) { t0.set(side * (D.hx + 0.55), 0, z).applyMatrix4(t.root.matrixWorld); push(t0.x, t0.z, z > D.cab[1] && z < D.cab[0] ? 'high' : 'low', t); } }
    for (const src of [ctx.sites?.coverNear, ctx.world?.coverNear]) if (src) try { const own = src === ctx.sites?.coverNear ? ctx.sites : ctx.world; for (const c of src.call(own, pos, r, threat) || []) { const p = c.pos || c; push(p.x, p.z, c.height === 'high' ? 'high' : 'low', null, p.y); } } catch { /* half built module */ }
    if (ctx.solids?.near && out.length < 40) for (const s of ctx.solids.near(pos.x, pos.z, Math.min(r, 32))) { if (s.kind === 'ramp') continue; const top = s.kind === 'box' ? s.y + s.hy : s.y + s.h, bot = s.kind === 'box' ? s.y - s.hy : s.y, g = this.floor(s.x, s.z, pos.y + 0.5), g0 = heightAt(s.x, s.z); if (top - g0 < 0.75 || bot - g0 > 0.7 || s.br > 14 || s.br < 0.35) continue; let dx = s.x - threat.x, dz = s.z - threat.z; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l; void g;
      if (s.kind === 'cyl') push(s.x + dx * (s.r + 0.45), s.z + dz * (s.r + 0.45), top - g0 > 1.5 ? 'high' : 'low'); else { const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c, fx = Math.abs(lx) * s.hz > Math.abs(lz) * s.hx; const L = fx ? s.hz : s.hx, n = L > 1.6 ? [-1, 1] : [0]; for (const k of n) { const ex = fx ? Math.sign(lx) * (s.hx + 0.45) : k * (L - 0.45), ez = fx ? k * (L - 0.45) : Math.sign(lz) * (s.hz + 0.45); push(s.x + ex * s.c + ez * s.s, s.z - ex * s.s + ez * s.c, top - g0 > 1.5 ? 'high' : 'low'); } } if (out.length > 70) break; }
    return out;
  }
  /** Best spot for fighter f against threat point: covers him crouched and offers a way to look and shoot from it. */
  cover(f, threat, r, o = {}) {
    const c = this.candidates(o.around || f.pos, r, threat, this._c ||= []), eye = a0b.set(threat.x, threat.y, threat.z); for (const k of c) { const dt = k.pos.distanceTo(threat); let s = k.pos.distanceTo(f.pos) * 1.0; s += Math.max(0, (o.min ?? 0) - dt) * 1.5 + Math.max(0, dt - (o.max ?? 1e9)) * 0.8; if (o.toward) s += dt * o.toward; if (o.avoid && k.pos.distanceTo(o.avoid) < 3) s += 14; for (const e of f.mates) if (e !== f && e.alive) { const p = e.spot?.pos || e.pos, d = p.distanceTo(k.pos); if (d < 1.3) s += 60; else if (d < 2.6) s += 5; } if (k.truck && k.truck.state === 'burning') s += 100; k.s = s + f.rng() * 3; }
    c.sort((x, y) => x.s - y.s); let n = 0; for (const k of c) { if (n++ > 14 || k.s > 90) break; const spot = this.evaluate(k, eye, o.hold); if (spot) return spot; } return null;
  }
  evaluate(k, eye, any) {
    const p = k.pos; p2.set(p.x, p.y + 0.72, p.z); if (this.sees(p2, eye)) return null; // crouched he must be hidden
    const dx = eye.x - p.x, dz = eye.z - p.z, l = Math.hypot(dx, dz) || 1, sx = -dz / l, sz = dx / l; const spot = { pos: p.clone(), height: k.height, truck: k.truck, peek: null, stance: 'crouch' };
    for (const st of ['kneel', 'stand']) { p2.set(p.x, p.y + EYE[st] - 0.05, p.z); if (this.sees(p2, eye)) { spot.peek = p.clone(); spot.stance = st; spot.over = true; return spot; } }
    for (const m of [0.7, 1.15, 1.7]) for (const g of [1, -1]) { const x = p.x + sx * m * g, z = p.z + sz * m * g; if (this.ctx.nav && !this.ctx.nav.free(x, z) && k.truck == null) continue; const y = this.floor(x, z, p.y + 0.5); if (Math.abs(y - p.y) > 0.6) continue; for (const st of ['kneel', 'stand']) { p2.set(x, y + EYE[st] - 0.05, z); if (this.sees(p2, eye)) { spot.peek = new V3(x, y, z); spot.stance = st; return spot; } } }
    return any ? spot : null;
  }
}
const p2 = new V3(), a0b = new V3();
function seg(a, b, x0, y0, z0, x1, y1, z1) { let t0 = 0, t1 = 1; const f = (p, d, lo, hi) => { if (Math.abs(d) < 1e-9) return p >= lo && p <= hi; let u = (lo - p) / d, v = (hi - p) / d; if (u > v) { const w = u; u = v; v = w; } if (u > t0) t0 = u; if (v < t1) t1 = v; return t0 <= t1; }; return f(a.x, b.x - a.x, x0, x1) && f(a.y, b.y - a.y, y0, y1) && f(a.z, b.z - a.z, z0, z1); }
function terrainClear(a, b) { const n = 24; for (let i = 1; i < n; i++) { const t = i / n; if (a.y + (b.y - a.y) * t < heightAt(a.x + (b.x - a.x) * t, a.z + (b.z - a.z) * t)) return false; } return true; }
