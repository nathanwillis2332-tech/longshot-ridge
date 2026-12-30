// Site plan DSL. One description of every wall, floor, stair and object produces (a) solids for walking / bullets, (b) posts, cover, interiors,
// (c) the input of the offline mesh builder (tools/blender/sites). Chunk-local frame: x right, z front, y up from chunk.y, rotated by yaw like three's rotation.y.
import { heightAt } from '../../world/height.js';
import { SITES, OUTPOSTS } from '../../world/layout.js';

/** Sub-metre shifts that line doorways up with the 1 m navigation grid (found by tools/tests/sites/tune.mjs). */
export const NUDGE = { h1: [-0.3, -0.3], h2: [-0.3, 0.15], h3: [-0.3, -0.15], h4: [0.15, 0], h5: [0.3, 0], h7: [0.3, 0], station: [0, 0.45], w1: [0,0], w2: [-0.15,0], w3: [0.3,0], e1: [-0.15,0.3], e2: [0.15,-0.15], e3: [0,0], nn: [0.3,0], bw: [0,0.3], bs: [0,0], be: [0,0], bh: [-0.3,0], f1: [0,0], f2: [0,0] };
const r3 = (v) => Math.round(v * 1000) / 1000;
/** Collision of the loose objects: [kind, dims..., surface, options]; b = box half sizes (x, height, z), c = cylinder r, h. Everything sits on its base. */
export const PROPS = {
  barrel: { c: [0.29, 0.88], s: 'metal' }, barrelLying: { b: [0.44, 0.57, 0.29], s: 'metal' }, jerrycan: { b: [0.17, 0.44, 0.09], s: 'metal', small: 1 },
  crate: { b: [0.42, 0.46, 0.30], s: 'wood' }, crateL: { b: [0.60, 0.72, 0.44], s: 'wood' }, crateOpen: { b: [0.42, 0.40, 0.30], s: 'wood' },
  jarL: { c: [0.27, 0.82], s: 'rock' }, jarM: { c: [0.20, 0.52], s: 'rock' }, potS: { small: 1 }, potBroken: { small: 1 }, bowls: { small: 1 }, basket: { c: [0.24, 0.32], s: 'wood', small: 1 },
  sack: { b: [0.33, 0.24, 0.22], s: 'sand', small: 1 }, sacks: { b: [0.62, 0.62, 0.42], s: 'sand' }, sackSpill: { small: 1 },
  tableLow: { b: [0.55, 0.32, 0.38], s: 'wood', small: 1 }, table: { b: [0.62, 0.74, 0.38], s: 'wood' }, tableBroken: { b: [0.60, 0.42, 0.36], s: 'wood' }, stool: { c: [0.17, 0.40], s: 'wood', small: 1 }, chairBroken: { small: 1 },
  shelf: { b: [0.52, 1.70, 0.17], s: 'wood' }, wallShelf: { small: 1 }, bed: { b: [0.96, 0.44, 0.45], s: 'wood' }, chest: { b: [0.45, 0.48, 0.26], s: 'wood' }, cushions: { small: 1 }, rug: { small: 1 }, rugRolled: { small: 1 }, blanketHeap: { small: 1 },
  tyre: { c: [0.37, 0.21], s: 'rubber', small: 1 }, tyres: { c: [0.38, 0.66], s: 'rubber' }, cart: { b: [0.62, 0.95, 1.05], s: 'wood' }, wheel: { small: 1 },
  firewood: { b: [0.85, 0.70, 0.30], s: 'wood' }, bricks: { b: [0.55, 0.62, 0.36], s: 'rock' }, bricksFallen: { small: 1 }, planks: { small: 1 }, planksWall: { small: 1 }, beamFallen: { small: 1 },
  ladder: { small: 1 }, bucket: { c: [0.15, 0.28], s: 'metal', small: 1 }, lantern: { small: 1 }, door: { small: 1 }, doorFallen: { small: 1 }, shutter: { small: 1 }, frame: { small: 1 }, viga: { small: 1 }, hoe: { small: 1 }, scrapSheet: { small: 1 },
  laundry: { small: 1 }, awning: { small: 1 }, cloth: { small: 1 }, curtain: { small: 1 }, rope: { small: 1 }, straw: { small: 1 }, hay: { b: [0.55, 0.42, 0.36], s: 'cloth' }, stones: { small: 1 }, rockS: { small: 1 }, rubble: { small: 1 },
  trough: { b: [0.95, 0.48, 0.32], s: 'rock' }, bench: { b: [0.70, 0.42, 0.18], s: 'wood', small: 1 }, pole: { c: [0.07, 2.5], s: 'wood' }, stakes: { small: 1 },
  sandbags: { b: [1.0, 0.95, 0.30], s: 'sand' }, block: { b: [0.60, 0.80, 0.30], s: 'rock' }, blockS: { b: [0.40, 0.40, 0.20], s: 'rock' }, jersey: { b: [1.0, 0.82, 0.24], s: 'rock' }, pump: { b: [0.33, 1.45, 0.24], s: 'metal' }, carShell: { small: 1 },
  tank: { small: 1 }, barrierPole: { small: 1 }, cabinet: { b: [0.40, 1.25, 0.22], s: 'metal' }, desk: { b: [0.70, 0.75, 0.36], s: 'wood' }, sheet: { small: 1 }, signFrame: { small: 1 }, cableDrum: { b: [0.33, 1.1, 0.55], s: 'wood' }, lampPost: { c: [0.06, 5], s: 'metal' }, gutterPipe: { small: 1 },
  firepit: { small: 1 }, bundle: { b: [0.42, 0.34, 0.26], s: 'cloth', small: 1 }, saddle: { small: 1 }, kettle: { small: 1 }, palm: { c: [0.20, 6], s: 'wood' }, palmDead: { c: [0.18, 4], s: 'wood' }, palmLog: { b: [2.2, 0.36, 0.18], s: 'wood' }, frondFallen: { small: 1 }, treeDead: { c: [0.16, 2.2], s: 'wood' }, brush: { small: 1 },
  engine: { b: [0.7, 1.0, 0.6], s: 'metal' }, prop: { small: 1 }, seatRow: { b: [0.24, 0.8, 0.5], s: 'metal' }, panelScrap: { small: 1 }, cargoCrate: { b: [0.55, 0.62, 0.45], s: 'wood' }, pouch: { small: 1 },
  // town life: hung on walls (origin on the wall, front +z), on counters, on roofs, in the workshop
  sign: { small: 1 }, poster: { small: 1 }, blackboard: { small: 1 }, wallRug: { small: 1 }, coats: { small: 1 }, toolWall: { small: 1 }, bulb: { small: 1 }, meter: { small: 1 }, acUnit: { small: 1 }, cable: { small: 1 }, mat: { small: 1 }, bedroll: { small: 1 }, bolts: { small: 1 }, plant: { small: 1 }, drip: { small: 1 },
  stall: { b: [1.19, 0.80, 0.38], s: 'wood' }, spices: { small: 1 }, bread: { small: 1 }, pans: { small: 1 }, scarves: { small: 1 }, bunting: { small: 1 },
  fruit: { b: [0.30, 0.26, 0.21], s: 'wood', small: 1 }, stove: { c: [0.24, 0.72], s: 'metal' }, roofTank: { c: [0.56, 1.34], s: 'metal' }, dish: { c: [0.10, 0.9], s: 'metal', small: 1 }, engineStand: { b: [0.42, 1.05, 0.36], s: 'metal' }, axle: { b: [0.78, 0.62, 0.32], s: 'metal' }, jack: { small: 1 },
};

export class Chunk {
  constructor(site, id, x, z, yaw = 0, o = {}) { const s = SITES.find((q) => q.id === site) || OUTPOSTS.find((q) => q.id === site); this.site = site; this.id = id; const nu = NUDGE[id] || [0, 0]; this.x = s.x + x + nu[0]; this.z = s.z + z + nu[1]; this.yaw = yaw; this.y = o.y ?? s.h; this.c = Math.cos(yaw); this.s = Math.sin(yaw); Object.assign(this, { prims: [], props: [], solids: [], posts: [], interiors: [], pickups: [], spots: [], tests: [] }); this.opt = o; }
  wx(x, z) { return this.x + x * this.c + z * this.s; } wz(x, z) { return this.z - x * this.s + z * this.c; }
  ground(x, z) { return heightAt(this.wx(x, z), this.wz(x, z)) - this.y; }
  // ---- raw solids (local, axis aligned in the chunk frame, optional extra yaw)
  box(x0, y0, z0, x1, y1, z1, surface = 'rock', o = {}) { if (x1 - x0 < 0.02 || y1 - y0 < 0.02 || z1 - z0 < 0.02) return; const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2; this.solids.push({ kind: 'box', x: r3(this.wx(cx, cz)), y: r3(this.y + (y0 + y1) / 2), z: r3(this.wz(cx, cz)), hx: r3((x1 - x0) / 2), hy: r3((y1 - y0) / 2), hz: r3((z1 - z0) / 2), yaw: this.yaw, surface, ...o }); }
  boxC(x, z, hx, hz, y0, y1, yaw = 0, surface = 'rock', o = {}) { this.solids.push({ kind: 'box', x: r3(this.wx(x, z)), y: r3(this.y + (y0 + y1) / 2), z: r3(this.wz(x, z)), hx: r3(hx), hy: r3((y1 - y0) / 2), hz: r3(hz), yaw: this.yaw + yaw, surface, ...o }); }
  cyl(x, z, r, y0, y1, surface = 'rock', o = {}) { this.solids.push({ kind: 'cyl', x: r3(this.wx(x, z)), y: r3(this.y + y0), z: r3(this.wz(x, z)), r: r3(r), h: r3(y1 - y0), surface, ...o }); }
  ramp(x, z, yaw, hw, len, y0, y1) { this.solids.push({ kind: 'ramp', x: r3(this.wx(x, z)), z: r3(this.wz(x, z)), yaw: this.yaw + yaw, hw, len, y0: r3(this.y + y0), y1: r3(this.y + y1) }); }
  /** Straight wall from a to b. open: [{s (centre along wall), w, y0, y1, kind:'door'|'window'|'gap'|'breach'}]; prof: [[s, topHeight], ...] crumbled top. */
  wall(ax, az, bx, bz, o) {
    const w = { k: 'wall', a: [ax, az], b: [bx, bz], t: 0.5, y0: 0, h: 2.7, mat: 'adobe', open: [], prof: null, ...o }; this.prims.push(w); if (o.solid === false) return w;
    const dx = bx - ax, dz = bz - az, L = Math.hypot(dx, dz), yaw = Math.atan2(-dz, dx), ux = dx / L, uz = dz / L, ht = w.t / 2, sf = w.mat === 'wood' ? 'wood' : 'rock';
    const top = (s) => { if (!w.prof) return w.h; const p = w.prof; if (s <= p[0][0]) return p[0][1]; for (let i = 1; i < p.length; i++) if (s <= p[i][0]) { const k = (s - p[i - 1][0]) / (p[i][0] - p[i - 1][0]); return p[i - 1][1] + (p[i][1] - p[i - 1][1]) * k; } return p[p.length - 1][1]; };
    const put = (s0, s1, y0, y1, part) => { if (s1 - s0 < 0.03 || y1 - y0 < 0.06) return; const m = (s0 + s1) / 2; this.boxC(ax + ux * m, az + uz * m, (s1 - s0) / 2, ht, y0, y1, yaw, sf, { wall: true, mat: w.mat, ...(part ? { part } : {}) }); };
    const run = (s0, s1, y0, yTop) => { // [y0, min(yTop, profile)] split where the profile varies
      if (!w.prof) return put(s0, s1, y0, Math.min(yTop, w.h)); const n = Math.max(1, Math.round((s1 - s0) / 0.6)); let st = s0, hh = null; const seg = [];
      for (let i = 0; i < n; i++) { const a = s0 + (s1 - s0) * i / n, b = s0 + (s1 - s0) * (i + 1) / n, h = Math.min(yTop, (top(a) + top(b) + top((a + b) / 2)) / 3); if (hh !== null && Math.abs(h - hh) < 0.08) continue; if (hh !== null) seg.push([st, a, hh]); st = a; hh = h; } seg.push([st, s1, hh]);
      for (const [a, b, h] of seg) put(a, b, y0, h); };
    const O = [...w.open].sort((p, q) => p.s - q.s); let s = 0; const yb = w.y0 > 0 ? w.y0 : -0.4;
    for (const q of O) { const s0 = q.s - q.w / 2, s1 = q.s + q.w / 2; run(s, s0, yb, 99); if (q.y0 > w.y0 + 0.05) run(s0, s1, yb, q.y0); if (q.y1 < 90) run(s0, s1, q.y1, 99); s = s1; } run(s, L, yb, 99); return w;
  }
  /** Four walls of a rectangular room given by outer edges. S/N: openings use local x, W/E: local z as `at`. */
  room(x0, z0, x1, z1, o) {
    const t = o.t ?? 0.5, h2 = t / 2, m = (L, a0) => (L || []).map((q) => ({ y0: 0, y1: 2.15, w: 1.3, kind: 'door', ...q, s: q.at - a0 })); const c = { t, y0: o.y0 ?? 0, h: o.h, mat: o.mat || 'adobe' }; const P = (p, a0) => (p ? p.map(([a, h]) => [a - a0, h]) : null);
    if (o.S !== null) this.wall(x0, z1 - h2, x1, z1 - h2, { ...c, open: m(o.S, x0), prof: P(o.pS, x0), side: 'S' }); if (o.N !== null) this.wall(x0, z0 + h2, x1, z0 + h2, { ...c, open: m(o.N, x0), prof: P(o.pN, x0), side: 'N' });
    if (o.W !== null) this.wall(x0 + h2, z0, x0 + h2, z1, { ...c, open: m(o.W, z0), prof: P(o.pW, z0), side: 'W' }); if (o.E !== null) this.wall(x1 - h2, z0, x1 - h2, z1, { ...c, open: m(o.E, z0), prof: P(o.pE, z0), side: 'E' });
  }
  /** Horizontal slab. holes: [{x, z, rx, rz}] ellipses (collapsed parts), rects: [{x0,z0,x1,z1}] clean cut-outs. */
  slab(x0, z0, x1, z1, y0, y1, o = {}) {
    this.prims.push({ k: 'slab', x0, z0, x1, z1, y0, y1, mat: 'adobe', holes: [], rects: [], beams: 'z', ...o }); const H = o.holes || [], R = o.rects || []; const sf = o.surface || 'rock'; if (!H.length && !R.length) return this.box(x0, y0, z0, x1, y1, z1, sf, { part: 'slab' });
    const g = 0.5, nx = Math.max(1, Math.round((x1 - x0) / g)), nz = Math.max(1, Math.round((z1 - z0) / g)), hit = (x, z) => H.some((h) => ((x - h.x) / h.rx) ** 2 + ((z - h.z) / h.rz) ** 2 < 1) || R.some((r) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1);
    let open = []; for (let j = 0; j <= nz; j++) { const runs = []; if (j < nz) { let s = -1; for (let i = 0; i <= nx; i++) { const solid = i < nx && !hit(x0 + (i + 0.5) * (x1 - x0) / nx, z0 + (j + 0.5) * (z1 - z0) / nz); if (solid && s < 0) s = i; if (!solid && s >= 0) { runs.push([s, i]); s = -1; } } }
      const next = []; for (const r of runs) { const p = open.find((q) => q.a === r[0] && q.b === r[1]); if (p) { next.push(p); open.splice(open.indexOf(p), 1); } else next.push({ a: r[0], b: r[1], j }); }
      for (const q of open) this.box(x0 + q.a * (x1 - x0) / nx, y0, z0 + q.j * (z1 - z0) / nz, x0 + q.b * (x1 - x0) / nx, y1, z0 + j * (z1 - z0) / nz, sf, { part: 'slab' }); open = next; }
  }
  floor(x0, z0, x1, z1, o = {}) { const y = o.y ?? 0.12; this.prims.push({ k: 'floor', x0, z0, x1, z1, y, mat: o.mat || 'dirt' }); this.box(x0, y - 0.5, z0, x1, y, z1, 'sand', { part: 'floor', body: true, floor: true }); }
  interior(x0, z0, x1, z1, y0, y1) { this.interiors.push([x0, y0, z0, x1, y1, z1]); }
  /** Stair rising along local direction yaw (0 = +z) from (x,z) centre of the bottom edge. mat adobe = solid mass below. */
  steps(x, z, yaw, w, y0, y1, o = {}) {
    const run = o.run ?? (y1 - y0) / Math.tan((o.deg ?? 34) * Math.PI / 180), n = Math.max(2, Math.round((y1 - y0) / 0.19)); this.prims.push({ k: 'steps', x, z, yaw, w, y0, y1, run, n, mat: 'adobe', solidBase: true, ...o });
    this.ramp(x, z, yaw, w / 2, run, y0, y1); const m = Math.max(1, Math.round((y1 - y0) / 0.34)), s = Math.sin(yaw), c = Math.cos(yaw); // blockers below the walking surface, so the flank of the stair is a wall
    if (o.solidBase !== false) for (let i = 1; i < m; i++) { const l0 = run * i / m, l1 = i === m - 1 ? run : run * (i + 1) / m, mid = (l0 + l1) / 2; this.boxC(x + s * mid, z + c * mid, w / 2, (l1 - l0) / 2, o.base ?? -0.4, y0 + (y1 - y0) * i / m - 0.02, yaw, o.surface || 'rock', { part: 'stair' }); }
    return { run, ex: x + s * run, ez: z + c * run };
  }
  prim(k, o) { this.prims.push({ k, ...o }); }
  prop(type, x, z, o = {}) {
    const d = PROPS[type]; if (!d) throw new Error('prop ' + type); const y = o.y === undefined ? (o.floor ? 0.12 : this.ground(x, z)) : o.y, sc = o.sc ?? 1, yaw = o.yaw ?? 0; const e = { t: type, x: r3(x), y: r3(y), z: r3(z), yaw: r3(yaw), sc, ...o }; delete e.floor; e.y = r3(y); this.props.push(e); if (o.solid === false) return e; const pi = this.props.length - 1;
    const sm = d.small ? { body: true, small: true, pi } : { pi }; if (d.b) this.boxC(x, z, d.b[0] * sc, d.b[2] * sc, y - (y > 0.3 ? 0 : 0.1), y + d.b[1] * sc, yaw, d.s, { part: type, ...sm }); else if (d.c) this.cyl(x, z, d.c[0] * sc, y - (y > 0.3 ? 0 : 0.1), y + (o.h ?? d.c[1]) * sc, d.s, { part: type, ...sm }); return e;
  }
  /** yaw: facing, 0 = local +z. */
  post(x, z, yaw, kind, o = {}) { this.posts.push({ x: r3(this.wx(x, z)), y: r3(this.y + (o.y ?? 0.12)), z: r3(this.wz(x, z)), yaw: r3(this.yaw + yaw), kind, cover: o.cover ?? kind !== 'patrol', indoor: !!o.indoor, chunk: this.id, ...(o.low ? { low: true } : {}) }); }
  patrol(x, z, yaw = 0) { this.posts.push({ x: r3(this.wx(x, z)), y: r3(this.y + this.ground(x, z)), z: r3(this.wz(x, z)), yaw: r3(this.yaw + yaw), kind: 'patrol', cover: false, indoor: false, chunk: this.id }); }
  pickup(x, z, y, o = {}) { this.pickups.push({ x: r3(this.wx(x, z)), y: r3(this.y + y), z: r3(this.wz(x, z)), yaw: this.yaw + (o.yaw || 0) }); }
  /** Clear place for an ammunition crate ('cache') or a gun on its rest ('weapon', which lies across the facing). yaw faces away from the wall. */
  spot(kind, x, z, yaw, o = {}) { this.spots.push({ x: r3(this.wx(x, z)), y: r3(this.y + (o.y ?? (o.ground ? this.ground(x, z) : 0.12))), z: r3(this.wz(x, z)), yaw: r3(this.yaw + yaw), kind, indoor: o.indoor ?? !o.ground, chunk: this.id, ord: o.ord ?? 5 }); }
  /** Named inside points for automatic walk / nav tests. */
  test(name, x, z, o = {}) { this.tests.push({ name, x: r3(this.wx(x, z)), y: r3(this.y + (o.y ?? 0.12)), z: r3(this.wz(x, z)), kind: o.kind || 'nav', climb: o.climb?.map((p) => [r3(this.wx(p[0], p[1])), r3(this.wz(p[0], p[1]))]) }); }
}
