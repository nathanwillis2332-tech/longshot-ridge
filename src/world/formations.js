// Where the sculpted sandstone goes: ridge outcrops, the climb-around formations of layout.js, scattered cover boulders.
// Pure layout: returns [{m: module, x,y,z, yaw, tilt:[ax,az], s:[x,y,z], gy}] plus colliders. Deterministic.
import { ROCKS, SITES, MAP, wadiMask, wadiDist, trailAt } from './layout.js';
import { roadDist } from './height.js';
import { groundAt } from './ground.js';
import { makeRng, hash2 } from '../core/noise.js';

export const HALF = [[1.0, 0.80, 0.88], [1.08, 0.67, 0.80], [0.86, 0.94, 0.75], [1.02, 0.73, 0.66], [1.44, 0.35, 0.91], [0.58, 1.33, 0.60]]; // module half extents (rocks.py)
export function layoutRocks() {
  const out = [], cover = [], boxes = []; // boxes: {x,z,y0,y1,c,s,hx,hz}: collision proxies used for stacking and for ctx.solids
  const topAt = (x, z, r) => { let t = groundAt(x, z); for (const b of boxes) { const dx = x - b.x, dz = z - b.z; if (dx * dx + dz * dz > 60) continue; const lx = Math.abs(dx * b.c - dz * b.s) - b.hx, lz = Math.abs(dx * b.s + dz * b.c) - b.hz; if (lx < r * 0.35 && lz < r * 0.35) t = Math.max(t, b.y1); } return t; };
  /** place module m at x,z; sink = fraction of height buried; y0 optional support height */
  const put = (r, m, x, z, s, { yaw = r() * 6.283, tilt = 0.10, sink = 0.22, y0 = null, sy = 1, solid = true, sx = 1, sz = 1 } = {}) => {
    const S = [s * sx * r.range(0.92, 1.08), s * sy * r.range(0.92, 1.08), s * sz * r.range(0.92, 1.08)], H = HALF[m], hy = H[1] * S[1], g = groundAt(x, z), base = y0 ?? g, y = base + hy * (1 - 2 * sink);
    const rk = { m, x, y, z, yaw, tilt: [r.gauss() * tilt, r.gauss() * tilt], s: S, gy: y0 === null ? g : base - 0.25 }; out.push(rk);
    if (solid) { const k = m === 4 ? 0.93 : 0.87, b = { x, z, y0: y0 === null ? g - 0.6 : y - hy * 0.95, y1: y + hy * (m === 4 ? 0.90 : 0.88), c: Math.cos(yaw), s: Math.sin(yaw), yaw, hx: H[0] * S[0] * k, hz: H[2] * S[2] * k, rk }; boxes.push(b); rk.box = b; }
    return rk;
  };
  const drop = (test) => { for (let j = out.length - 1; j >= 0; j--) { const q = out[j]; if (test(q)) { out.splice(j, 1); if (q.box) boxes.splice(boxes.indexOf(q.box), 1); } } };
  const blocky = [0, 1, 3, 0, 2, 3, 1];
  // ---------- formations
  ROCKS.forEach((F, fi) => {
    const r = makeRng(9100 + fi * 37), n = Math.round(F.r * F.r * 0.105), lanes = [r() * 3.14, 0]; lanes[1] = lanes[0] + 1.2 + r() * 0.7; const off = [r.range(-0.25, 0.25) * F.r, r.range(-0.3, 0.3) * F.r], ell = r.range(0.62, 0.9), ea = r() * 3.14, ca = Math.cos(ea), sa = Math.sin(ea);
    const lane = (x, z, m) => lanes.some((a, i) => Math.abs((x - F.x) * Math.sin(a) - (z - F.z) * Math.cos(a) - off[i]) < 1.15 + m); // straight walkable gaps through the pile
    const big = []; { const c = 3 + (F.h > 9 ? 2 : 0), G = Math.min(4.4, F.h * 0.33); for (let i = 0, t = 0; i < c && t < 60; t++) { const a = i / c * 6.283 + r(), d = (i ? 0.30 : 0.05) * F.r * r.range(0.7, 1.2), x = F.x + Math.cos(a) * d, z = F.z + Math.sin(a) * d * 0.7, s = G * r.range(0.72, 1.1); if (lane(x, z, s * 0.75) || Math.abs(roadDist(x, z)) < 9 + s) continue; big.push([x, z, s * 0.92, s, d / F.r]); i++; } }
    for (let i = 0; i < n * 3 && big.length < n; i++) {
      const a = r() * 6.283, d = Math.pow(r(), 0.75) * F.r, X = Math.cos(a) * d, Z = Math.sin(a) * d * ell, x = F.x + X * ca - Z * sa, z = F.z + X * sa + Z * ca, e = d / F.r; const s = (0.9 + (1 - e) * (1 - e * 0.4) * Math.min(3.1, F.h * 0.30)) * r.range(0.72, 1.25), rad = s * 0.92;
      if (lane(x, z, rad) || Math.abs(roadDist(x, z)) < 9 + rad || wadiMask(x, z) > 0.15) continue; if (big.some((b) => Math.hypot(b[0] - x, b[1] - z) < (b[2] + rad) * 0.70)) continue; big.push([x, z, rad, s, e]);
    }
    big.sort((a, b) => b[2] - a[2]); const bed = r() * 6.283; // bedding direction keeps the pile reading as one outcrop
    for (const [x, z, , s, e] of big) put(r, r() < 0.18 ? 4 : blocky[r.int(0, 6)], x, z, s, { yaw: bed + r.gauss() * 0.35 + (r() < 0.25 ? 1.57 : 0), tilt: 0.07, sink: r.range(0.16, 0.30), sy: 1 + (1 - e) * 0.35 });
    // upper courses: ledges and blocks resting on the core
    for (let lv = 0; lv < (F.h > 7 ? 2 : 1); lv++) for (const [x, z, rad, s, e] of big) { if (e > 0.62 - lv * 0.34 || r() > 0.62 - lv * 0.25) continue; const X = x + r.gauss() * rad * 0.35, Z = z + r.gauss() * rad * 0.35, q = s * r.range(0.62, 0.98) * (1 - lv * 0.2); if (lane(X, Z, q * 0.9)) continue; const t = topAt(X, Z, q * 0.4); if (t - groundAt(X, Z) > F.h * 1.05) continue; const sl = r() < 0.26; put(r, sl ? 4 : blocky[r.int(0, 6)], X, Z, sl ? q * 0.72 : q, { y0: t - 0.12 * q, sink: 0.24, yaw: bed + r.gauss() * 0.4, tilt: 0.06 }); }
    // skirt of fallen blocks: crouch-high and standing-high cover
    const m = Math.round(F.r * 1.1); for (let i = 0; i < m; i++) { const a = (i + r() * 0.8) / m * 6.283, d = F.r * r.range(0.82, 1.25), x = F.x + Math.cos(a) * d, z = F.z + Math.sin(a) * d * (0.8 + 0.2 * ell), s = r() < 0.4 ? r.range(1.05, 1.55) : r.range(0.55, 0.95); if (lane(x, z, s) || Math.abs(roadDist(x, z)) < 8 || wadiMask(x, z) > 0.2) continue; put(r, blocky[r.int(0, 6)], x, z, s, { sink: 0.2, tilt: 0.14 }); }
    { const k = Math.round(F.r * 5); for (let i = 0; i < k; i++) { const b = big.length ? big[r.int(0, big.length - 1)] : [F.x, F.z, 1]; const a = r() * 6.283, d = b[2] * r.range(0.85, 1.7), x = b[0] + Math.cos(a) * d, z = b[1] + Math.sin(a) * d, s = 0.16 + 0.42 * Math.pow(r(), 1.6); if (Math.abs(roadDist(x, z)) < 7) continue; const ln = lane(x, z, s * 0.5); if (ln && r() < 0.85) continue; put(r, blocky[r.int(0, 6)], x, z, ln ? 0.14 : s, { sink: 0.25, tilt: 0.35, solid: s > 0.42 && !ln }); } } // rubble between the blocks
    // a natural arch: two pillars carrying a slab across a lane
    if (fi === 0 || fi === 1 || fi === 3) { const a = lanes[0], ex = Math.cos(a), ez = Math.sin(a), k = F.r * 0.9, nx = Math.sin(a), nz = -Math.cos(a), x = F.x + ex * k + nx * off[0], z = F.z + ez * k + nz * off[0], yaw = Math.atan2(-nz, nx); drop((q) => Math.hypot(q.x - x, q.z - z) < 4.6);
      const g = Math.min(groundAt(x + nx * 2.4, z + nz * 2.4), groundAt(x - nx * 2.4, z - nz * 2.4)); const A = put(r, 5, x + nx * 2.35, z + nz * 2.35, 1.55, { y0: g - 0.35, sink: 0.03, tilt: 0.03, yaw, sx: 1.25, sz: 1.35 }), B = put(r, 2, x - nx * 2.75, z - nz * 2.75, 1.9, { y0: g - 0.35, sink: 0.05, tilt: 0.03, yaw, sy: 1.12 }); const top = Math.min(A.y + HALF[5][1] * A.s[1], B.y + HALF[2][1] * B.s[1]); put(r, 4, x, z, 2.55, { y0: top - 0.28, sink: 0.02, tilt: 0.02, yaw, sy: 1.25, sz: 0.85 }); A.arch = [x, z]; }
  });
  // ---------- ridge outcrops either side of the spawn corridor (ref 2): a low broken wall and a pile on the left, a bedded ledge and a pile on the right
  { const r = makeRng(4242), P = (m, x, z, s, o) => put(r, m, x, z, s, o);
    for (const [m, x, z, s, yaw] of [[3, -15.4, 5.6, 0.72, 0.2], [0, -17.2, 5.0, 0.92, 0.05], [1, -19.4, 4.6, 0.80, -0.1], [4, -16.4, 7.6, 0.75, 0.3], [2, -14.4, 3.6, 0.42, 1.0], [0, -21.0, 6.0, 0.66, 0.4]]) P(m, x, z, s, { yaw, tilt: 0.05, sink: 0.24 });
    const pile = (cx, cz, R, h, n) => { const L = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.pow(r(), 0.7) * R, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d * 0.62; const t = trailAt(x, z); if (t && t.d < 4.5) continue; const s = r.range(0.5, 1.15) * (1.25 - 0.6 * d / R); L.push([x, z, s, d / R]); } L.sort((a, b) => b[2] - a[2]); for (const [x, z, s] of L) P(r() < 0.2 ? 4 : blocky[r.int(0, 6)], x, z, s, { yaw: 0.3 + r.gauss() * 0.5, tilt: 0.12 }); for (let k = 0; k < h; k++) for (const [x, z, s, e] of L) if (e < 0.62 && r() < 0.6) { const X = x + r.gauss() * 0.5, Z = z + r.gauss() * 0.4, t = topAt(X, Z, 0.3); if (t - groundAt(X, Z) > 2.4) continue; P(r() < 0.35 ? 4 : blocky[r.int(0, 6)], X, Z, s * r.range(0.6, 0.95), { y0: t - 0.10, sink: 0.22, yaw: 0.3 + r.gauss() * 0.5, tilt: 0.08 }); } };
    pile(-52, 6, 14, 1, 64); pile(-47, 5, 6, 1, 14); pile(-22.5, -9, 6.5, 1, 26); pile(27, -9, 8, 1, 36); pile(41, -5, 9, 1, 30); pile(58, 2, 13, 1, 44); pile(-26, -22, 5, 0, 9);
    { let y = 0; for (const [m, x, z, s, yaw, top, sy] of [[4, 18.6, 3.2, 1.9, -0.18, 0, 1.5], [0, 22.6, 2.2, 1.35, 0.25, 0, 0.9], [4, 26.4, 0.8, 2.1, -0.42, 0, 1.35], [3, 30.4, -0.6, 1.25, 0.1, 0, 1.0], [4, 34.2, -2.4, 1.8, -0.2, 0, 1.3], [4, 20.4, 2.0, 1.35, 0.34, 1, 1.3], [1, 25.2, 0.2, 0.95, -0.5, 1, 0.8], [4, 28.4, -0.4, 1.5, 0.12, 1, 1.2], [0, 27.2, 0.2, 0.62, 0.8, 1, 0.9], [2, 16.2, 5.2, 0.5, 0.6, 0, 0.8], [3, 23.8, 4.6, 0.55, 1.2, 0, 0.8], [1, 15.4, 2.2, 0.4, 2.2, 0, 0.9], [3, 31.8, 2.0, 0.7, 0.4, 0, 0.9]]) P(m, x, z, s, { yaw, tilt: top ? 0.05 : 0.04, sink: top ? 0.16 : 0.22, sy, y0: top ? topAt(x, z, 0.2) - 0.12 : null }); }
    for (let i = 0; i < 26; i++) { const sd = r() < 0.5 ? -1 : 1, x = sd * r.range(14.5, 60), z = r.range(-30, 34), t = trailAt(x, z); if (t && t.d < 3.5) continue; P(blocky[r.int(0, 6)], x, z, r.range(0.22, 0.6), { sink: 0.28, tilt: 0.2 }); }
  }
  // ---------- cover boulders over the whole map
  const C = 34; for (let i = Math.floor((MAP.x0 - 60) / C); i <= (MAP.x1 + 60) / C; i++) for (let j = Math.floor((MAP.z0 - 60) / C); j <= -1; j++) {
    const r = makeRng((hash2(i, j, 771) * 4294967296) >>> 0), x = (i + r()) * C, z = (j + r()) * C, rd = Math.abs(roadDist(x, z)); if (r() > (z > -190 ? 0.55 : 0.80)) continue; if (rd < 9) continue; const t = trailAt(x, z); if (t && t.d < 4) continue; if (SITES.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 0.95) || ROCKS.some((s) => Math.hypot(s.x - x, s.z - z) < s.r * 1.3) || Math.abs(wadiDist(x, z)) < 13 || Math.hypot(x, z) < 34) continue;
    const s = r() < 0.35 ? r.range(1.25, 1.9) : r.range(0.75, 1.15), yaw = r() * 6.283, m = blocky[r.int(0, 6)]; put(r, m, x, z, s, { yaw, sink: 0.22, tilt: 0.12 }); const k = r.int(1, 4); let a = r() * 6.283; for (let q = 0; q < k; q++) { a += r.range(0.7, 2); const d = s * r.range(1.15, 1.9), b = s * r.range(0.28, 0.72); put(r, r() < 0.2 ? 4 : blocky[r.int(0, 6)], x + Math.cos(a) * d, z + Math.sin(a) * d, b, { sink: 0.26, tilt: 0.2, solid: b > 0.42 }); }
  }
  // a few outside the walkable area so the edge does not read as a line
  { const r = makeRng(555); for (let i = 0; i < 260; i++) { const x = r.range(-1100, 1100), z = r.range(-1700, 40); if (x > MAP.x0 - 30 && x < MAP.x1 + 30 && z > MAP.z0 - 30) continue; if (Math.abs(roadDist(x, z)) < 12) continue; put(r, blocky[r.int(0, 6)], x, z, r.range(0.8, 3.2), { solid: false, sink: 0.25, tilt: 0.12 }); } }
  for (const b of boxes) { const g = groundAt(b.x, b.z), h = b.y1 - g; if (h < 0.75 || b.y0 > g + 0.5) continue; b.h = h; cover.push(b); }
  return { rocks: out, boxes, cover };
}
