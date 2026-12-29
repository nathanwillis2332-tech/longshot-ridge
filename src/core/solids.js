import * as THREE from 'three';
import { heightAt } from '../world/height.js';
/*
 Simple solid shapes for walking, line of sight and bullets: oriented boxes, cylinders, ramps (stairs).
 Everything a person can bump into, stand on or hide behind goes here. Shapes are automatically
 registered as hittable (surface) and given a static Jolt body, unless {hit:false} / {body:false}.
   addBox({x,y,z (centre), hx,hy,hz, yaw=0, surface='rock', walk=true, pass=0, owner, part, hit, body, los=true})
   addCylinder({x,y (base),z, r, h, ...})      addRamp({x,z, yaw, hw, len, y0, y1})  rises along local +Z from y0 to y1, walkable only
   handle: {enabled, set({x,y,z,yaw}), remove()}
*/
const C = 8;
export class Solids {
  constructor(ctx) {
    this.ctx = ctx; this.grid = new Map(); this.items = new Set(); this.stamp = 0; this.version = 0;
    ctx.hit.add({ name: 'solids', raycast: (o, d, max, mode) => this.raycast(o, d, max, mode === 'bullet' || mode === 'range') });
  }
  _cells(s, f) { const x0 = Math.floor((s.x - s.br) / C), x1 = Math.floor((s.x + s.br) / C), z0 = Math.floor((s.z - s.br) / C), z1 = Math.floor((s.z + s.br) / C); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) f(i * 73856093 ^ j * 19349663); }
  _in(s) { this._cells(s, (k) => { let a = this.grid.get(k); if (!a) this.grid.set(k, (a = [])); a.push(s); }); this.version++; }
  _out(s) { this._cells(s, (k) => { const a = this.grid.get(k); const i = a ? a.indexOf(s) : -1; if (i >= 0) a.splice(i, 1); }); this.version++; }
  _reg(s) {
    s.enabled = true; s.st = 0; s.solids = this; this.items.add(s); this._in(s);
    s.set = (o) => { this._out(s); Object.assign(s, o); prep(s); this._in(s); }; s.remove = () => { this._out(s); this.items.delete(s); if (s.jbody) this.ctx.physics.remove(s.jbody); };
    if (s.body !== false && s.kind !== 'ramp') { const P = this.ctx.physics; const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), s.yaw || 0);
      s.jbody = s.kind === 'box' ? P.addBody({ shape: P.box(s.hx, s.hy, s.hz), layer: 0, pos: s, quat: q }) : P.addBody({ shape: P.cylinder(s.h / 2, s.r), layer: 0, pos: { x: s.x, y: s.y + s.h / 2, z: s.z } }); }
    return s;
  }
  addBox(o) { return this._reg(prep({ kind: 'box', yaw: 0, surface: 'rock', walk: true, los: true, ...o })); }
  addCylinder(o) { return this._reg(prep({ kind: 'cyl', yaw: 0, surface: 'rock', walk: true, los: true, ...o })); }
  addRamp(o) { return this._reg(prep({ kind: 'ramp', yaw: 0, ...o })); }
  *near(x, z, r = 0.1) { const st = ++this.stamp; const x0 = Math.floor((x - r) / C), x1 = Math.floor((x + r) / C), z0 = Math.floor((z - r) / C), z1 = Math.floor((z + r) / C); for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const a = this.grid.get(i * 73856093 ^ j * 19349663); if (a) for (const s of a) if (s.st !== st && s.enabled) { s.st = st; yield s; } } }
  /** Highest walkable surface at x,z that is not more than `step` above y. */
  floorAt(x, z, y = 1e9, step = 0.5) {
    let g = heightAt(x, z); if (y === 1e9) return g;
    for (const s of this.near(x, z)) {
      const dx = x - s.x, dz = z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; let top = null;
      if (s.kind === 'box') { if (s.walk && Math.abs(lx) <= s.hx && Math.abs(lz) <= s.hz) top = s.y + s.hy; }
      else if (s.kind === 'cyl') { if (s.walk && dx * dx + dz * dz <= s.r * s.r) top = s.y + s.h; }
      else if (Math.abs(lx) <= s.hw && lz >= 0 && lz <= s.len) top = s.y0 + (s.y1 - s.y0) * (lz / s.len);
      if (top !== null && top <= y + step && top > g) g = top;
    }
    return g;
  }
  /** Push an upright capsule out of walls. Mutates p (feet position) in xz. Returns true if touched. */
  resolve(p, r = 0.32, height = 1.7, step = 0.45) {
    let touched = false;
    for (let it = 0; it < 3; it++) { let moved = false;
      for (const s of this.near(p.x, p.z, r)) {
        if (s.kind === 'ramp') continue; const y0 = s.kind === 'box' ? s.y - s.hy : s.y, y1 = s.kind === 'box' ? s.y + s.hy : s.y + s.h; if (y1 <= p.y + step || y0 >= p.y + height) continue;
        const dx = p.x - s.x, dz = p.z - s.z;
        if (s.kind === 'cyl') { const d = Math.hypot(dx, dz), m = s.r + r; if (d < m) { const k = d > 1e-4 ? m / d : 0; p.x = s.x + (k ? dx * k : m); p.z = s.z + dz * k; moved = true; } continue; }
        const lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; const cx = Math.max(-s.hx, Math.min(s.hx, lx)), cz = Math.max(-s.hz, Math.min(s.hz, lz)); let ex = lx - cx, ez = lz - cz; const d = Math.hypot(ex, ez); if (d >= r) continue;
        let nx, nz; if (d > 1e-5) { const k = r / d; nx = cx + ex * k; nz = cz + ez * k; } else { const px = s.hx - Math.abs(lx), pz = s.hz - Math.abs(lz); if (px < pz) { nx = Math.sign(lx || 1) * (s.hx + r); nz = lz; } else { nx = lx; nz = Math.sign(lz || 1) * (s.hz + r); } }
        p.x = s.x + nx * s.c + nz * s.s; p.z = s.z - nx * s.s + nz * s.c; moved = true;
      }
      if (!moved) break; touched = true;
    } return touched;
  }
  ceilingAt(x, z, y) { let g = 1e9; for (const s of this.near(x, z)) { if (s.kind !== 'box') continue; const dx = x - s.x, dz = z - s.z; if (Math.abs(dx * s.c - dz * s.s) <= s.hx && Math.abs(dx * s.s + dz * s.c) <= s.hz && s.y - s.hy > y + 0.5) g = Math.min(g, s.y - s.hy); } return g; }
  /** bullets/range use hit===false filter; camera and line of sight use los. Returns nearest hit(s). */
  raycast(o, d, max, bullet = true) {
    const out = [], st = ++this.stamp; const L = Math.hypot(d.x, d.z) * max, n = Math.max(1, Math.ceil(L / (C * 0.5))); let lk = null; const seen = [];
    for (let i = 0; i <= n; i++) { const t = (i / n) * max; const cx = Math.floor((o.x + d.x * t) / C), cz = Math.floor((o.z + d.z * t) / C), k0 = cx * 73856093 ^ cz * 19349663; if (k0 === lk) continue; lk = k0;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (a && b) continue; const arr = this.grid.get((cx + a) * 73856093 ^ (cz + b) * 19349663); if (arr) for (const s of arr) if (s.st !== st && s.enabled) { s.st = st; seen.push(s); } } }
    for (const s of seen) { if (s.kind === 'ramp' || (bullet ? s.hit === false : !s.los)) continue; const h = rayShape(s, o, d, max); if (h) out.push(h); }
    return out;
  }
  /** Clear line between two points (terrain + solids)? */
  clear(a, b) { _d.subVectors(b, a); const l = _d.length(); if (l < 0.01) return true; _d.divideScalar(l); if (this.raycast(a, _d, l - 0.05, false).length) return false; const steps = Math.min(60, Math.ceil(l / 6)); for (let i = 1; i < steps; i++) { const t = (i / steps) * l; if (a.y + _d.y * t < heightAt(a.x + _d.x * t, a.z + _d.z * t)) return false; } return true; }
}
const _d = new THREE.Vector3();
function prep(s) { s.c = Math.cos(s.yaw || 0); s.s = Math.sin(s.yaw || 0); s.br = s.kind === 'box' ? Math.hypot(s.hx, s.hz) : s.kind === 'cyl' ? s.r : s.len + s.hw; return s; }
function rayShape(s, o, d, max) {
  const ox = o.x - s.x, oz = o.z - s.z; let t0 = 0, t1 = max, nx = 0, ny = 0, nz = 0;
  const slab = (p, v, h, ax) => { if (Math.abs(v) < 1e-9) return Math.abs(p) <= h; let a = (-h - p) / v, b = (h - p) / v, sg = -1; if (a > b) { const q = a; a = b; b = q; sg = 1; } if (a > t0) { t0 = a; nx = ny = nz = 0; if (ax === 0) nx = sg; else if (ax === 1) ny = sg; else nz = sg; } if (b < t1) t1 = b; return t0 <= t1; };
  let wx, wz;
  if (s.kind === 'box') {
    const lx = ox * s.c - oz * s.s, lz = ox * s.s + oz * s.c, vx = d.x * s.c - d.z * s.s, vz = d.x * s.s + d.z * s.c;
    if (!slab(lx, vx, s.hx, 0) || !slab(o.y - s.y, d.y, s.hy, 1) || !slab(lz, vz, s.hz, 2)) return null; if (t0 <= 0) return null; wx = nx * s.c + nz * s.s; wz = -nx * s.s + nz * s.c;
  } else {
    const a = d.x * d.x + d.z * d.z; if (a > 1e-9) { const b = ox * d.x + oz * d.z, c = ox * ox + oz * oz - s.r * s.r, q = b * b - a * c; if (q < 0) return null; const sq = Math.sqrt(q); t0 = (-b - sq) / a; t1 = (-b + sq) / a; } if (!slab(o.y - s.y - s.h / 2, d.y, s.h / 2, 1)) return null; if (t0 <= 0 || t0 > max) return null; if (ny) { wx = wz = 0; } else { wx = (ox + d.x * t0) / s.r; wz = (oz + d.z * t0) / s.r; }
  }
  return { t: t0, exit: t1, point: new THREE.Vector3(o.x + d.x * t0, o.y + d.y * t0, o.z + d.z * t0), normal: new THREE.Vector3(wx, ny, wz).normalize(), surface: s.surface, owner: s.owner || 'solid', part: s.part || s.kind, pass: s.pass || 0, onHit: s.onHit, solid: s };
}
