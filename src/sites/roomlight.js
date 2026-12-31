// Soft light in rooms that are built in the browser (city, jungle): how much of the sky and the bright ground outside comes in through windows, doors and open sides, what the walls throw back, and how
// little of it reaches the corners. Worked out once per point while a house is put together (the desert has the same from Blender: tools/blender/sites/light.py); it goes into the one byte "light" of the
// surface shader (sites/material.js), so it costs nothing afterwards, on a phone either.
const PI = Math.PI, GROUND = .42, BACK = .62;                                                      // light of the ground against that of the sky; what walls and floor give back in all
const N = 512, CURVE = new Float32Array(N + 1); for (let i = 0; i <= N; i++) { const w = i / N; let t = Math.min(1, Math.max(0, (w - .4) / .5)); t = t * t * (3 - 2 * t); CURVE[i] = w * w * (1 - t) + w * t; }   // what the shader makes of the stored value
/** Light 0..1 -> stored value 0..1; dark places get most of the steps. */
export function store(E) { if (E <= 0) return 0; if (E < .155) return Math.sqrt(E); if (E >= 1) return 1; let a = 0, b = N; while (b - a > 1) { const m = (a + b) >> 1; if (CURVE[m] < E) a = m; else b = m; } return (a + (E - CURVE[a]) / (CURVE[b] - CURVE[a] || 1)) / N; }
const SIDE = { S: [0, -1], N: [0, 1], E: [-1, 0], W: [1, 0] };
/** c: a chunk of the plan (sites/plan/kit.js) with walls, openings and interiors. Null when it has no rooms. */
export function roomLight(c) {
  if (c._light !== undefined) return c._light; if (!c.interiors?.length || !c.prims.some((p) => p.k === 'wall')) return (c._light = null);
  const walls = c.prims.filter((p) => p.k === 'wall'), rooms = c.interiors.map((b) => {
    const win = [], inner = [], cx = (b[0] + b[3]) / 2, cz = (b[2] + b[5]) / 2, hx = (b[3] - b[0]) / 2, hz = (b[5] - b[2]) / 2, has = { S: 0, N: 0, E: 0, W: 0 };
    for (const w of walls) { if (w.h < b[1] + .5 || w.y0 > b[4] - .3) continue; const ax = w.a[0], az = w.a[1], L = Math.hypot(w.b[0] - ax, w.b[1] - az) || 1, ux = (w.b[0] - ax) / L, uz = (w.b[1] - az) / L, mx = ax + ux * L / 2 - cx, mz = az + uz * L / 2 - cz, alongX = Math.abs(ux) > .7;
      const s = alongX ? (Math.abs(Math.abs(mz) - hz) < .75 && Math.abs(mx) < hx ? (mz > 0 ? 'S' : 'N') : null) : Math.abs(Math.abs(mx) - hx) < .75 && Math.abs(mz) < hz ? (mx > 0 ? 'E' : 'W') : null;
      if (!s) { if (Math.abs(mx) < hx + .2 && Math.abs(mz) < hz + .2) inner.push({ ax, az, ux, uz, L, doors: w.open.map((q) => [q.s - q.w / 2, q.s + q.w / 2, q.y1]) }); continue; }
      has[s] += L; for (const q of w.open) { const y0 = Math.max(q.y0, b[1]), y1 = Math.min(q.y1, b[4] + (c.timber ? .4 : 0)); if (y1 - y0 < .15) continue; const n = Math.max(1, Math.round(q.w / 1.6)); for (let i = 0; i < n; i++) { const t = q.s - q.w / 2 + q.w * (i + .5) / n; win.push({ x: ax + ux * t, y: (y0 + y1) / 2, z: az + uz * t, nx: SIDE[s][0], nz: SIDE[s][1], a: q.w / n * (y1 - y0) }); } } }
    for (const s in SIDE) { const len = s === 'S' || s === 'N' ? 2 * hx : 2 * hz; if (has[s] > len * .35) continue; const n = Math.max(1, Math.round(len / 2)), h = b[4] - b[1]; for (let i = 0; i < n; i++) { const t = -len / 2 + len * (i + .5) / n; win.push({ x: cx + (s === 'S' || s === 'N' ? t : s === 'E' ? hx : -hx), y: b[1] + h / 2, z: cz + (s === 'E' || s === 'W' ? t : s === 'S' ? hz : -hz), nx: SIDE[s][0], nz: SIDE[s][1], a: len / n * h }); } }   // a side without a wall
    return { b, win, inner, top: b[4] + (c.timber && !c.interiors.some((q) => q !== b && q[1] >= b[4] - .4) ? 2.2 : .32) }; });
  const find = (x, y, z) => { for (const r of rooms) { const b = r.b; if (x > b[0] - .05 && x < b[3] + .05 && z > b[2] - .05 && z < b[5] + .05 && y > b[1] - .3 && y < r.top) return r; } return null; };
  /** 0 = a wall stands between, 1 = free */
  const sees = (r, x, y, z, w) => { for (const q of r.inner) { const p0 = (x - q.ax) * -q.uz + (z - q.az) * q.ux, p1 = (w.x - q.ax) * -q.uz + (w.z - q.az) * q.ux; if (p0 * p1 >= 0) continue; const k = p0 / (p0 - p1), s = (x + (w.x - x) * k - q.ax) * q.ux + (z + (w.z - z) * k - q.az) * q.uz; if (s < 0 || s > q.L) continue; const h = y + (w.y - y) * k; if (!q.doors.some((d) => s > d[0] && s < d[1] && h < d[2])) return 0; } return 1; };
  /** Stored light of a point with its normal, or -1 outside every room. */
  const at = (x, y, z, nx, ny, nz) => {
    const px = x + nx * .06, py = y + ny * .06, pz = z + nz * .06, r = find(px, py, pz); if (!r) return -1; let E = c.timber ? .026 : .005, back = 0;                                    // boards and reed let a little through everywhere
   
    for (const w of r.win) { const dx = w.x - px, dy = w.y - py, dz = w.z - pz, d2 = dx * dx + dy * dy + dz * dz; if (d2 > 170) continue; const c0 = -(dx * w.nx + dz * w.nz), c1 = dx * nx + dy * ny + dz * nz, hit = c0 > 0 && c1 > 0, v = hit || d2 < 50 ? sees(r, px, py, pz, w) : .5; back += w.a / (d2 + 5) * (.22 + .78 * v); if (!hit || !v) continue; const d = Math.sqrt(d2) + 1e-4, cw = c0 / d, cp = c1 / d;
      const sky = Math.min(1, Math.max(0, .5 + dy / d * 3)); E += (c.timber ? 3.2 : 2.2) * w.a * cp * cw / (PI * d2 + w.a) * (GROUND + (1 - GROUND) * sky); }
    E += back * BACK / (4 * PI) * 1.5; const b = r.b, e = (d) => 1 - .34 * Math.exp(-Math.max(0, d) / .28);                                                          // edges where walls, floor and ceiling meet
    if (Math.abs(nx) < .6) E *= e(Math.min(px - b[0], b[3] - px)); if (Math.abs(nz) < .6) E *= e(Math.min(pz - b[2], b[5] - pz)); if (Math.abs(ny) < .6) E *= e(Math.min(py - b[1] - .1, c.timber ? 9 : b[4] - py)); return store(E); };
  const five = [[0, 1, 0], [.95, .3, 0], [-.95, .3, 0], [0, .3, .95], [0, .3, -.95]];
  /** Stored light at the foot and at the top of a thing, or null outside. */
  const thing = (x, y, z, h) => { const out = [0, 0]; for (const k of [0, 1]) for (const [a, b, d] of five) { const v = at(x, y + (k ? h : .12), z, a, b, d); if (v < 0) return null; out[k] += v / 5; } return out; };
  return (c._light = { at, thing, find, rooms });
}
/** Heights of things, for the light at their top. */
export const HIGH = { cabinet: 1.8, shelf: 1.8, stove: .9, table: .8, desk: .8, bed: .6, crateL: .72, barrel: .9, poster: .1, wallRug: .1 };
