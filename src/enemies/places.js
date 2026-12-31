/*
 Every place on the map somebody can fight from, stand watch at or come out of: a few hundred to two thousand per map, made once from what is there anyway
 (firing posts, walls, wrecks, boulders, trunks, doors, the shape of the ground). ctx.places, for soldiers and for the dead alike.

   place = {id, x, y (feet), z, yaw (0 = +z, where it looks), type, h: metres over the ground, high: hides a standing man, low: one fires over it, q: how good it is 0..1,
            cov: what it covers, bits of COV (ROAD the convoy, WAY how the player comes, SITE the middle of its settlement), site: id or null, indoor, crowd: how many share its corner, post?: the firing post of the site}
   type  = window | roof | tower | door | wall (a low one) | corner | wreck | stack (crates, sandbags, barriers) | rock | tree | ditch | street (no cover: where people walk)

 Asking (none of these builds anything; near, watching and flank only read the list, the others test lines of sight):
   near(pos, r, f?, out?)            places within r metres, f(place) = keep it
   hides(p, from)                    nobody at `from` sees a crouched man there                      sees(p, point)   a man standing or kneeling there sees the point
   spot(p, threat)                   what a fighter takes: {pos, peek, stance, over, post, place}, or null when there is no way to shoot at the threat from it
   next(f, threat, o)                the next place for fighter f against a point: near him, facing it, not taken, not given up a moment ago; one of the best few by chance, so two fights differ
                                     o: {r, min, max: metres from the threat, toward, around, f: more conditions, like: metres of way a place is worth less or more, spread: how much chance (12)}
   flank(from, target, o)            places beside the target as seen from `from`, [{p, side: -1 | 1, turn: radians round it}], best first. o: {r: 45, min: 12, side, clear: true = the target must be visible from it}
   watching(point, r)                places within r metres that look towards the point, best first: where fire can come from, or where to send those who hold him down
   choose(rng, list, weight)         one of the list by weight
   shuffle(rng)                      once per run and wave: draws which places are in use (p.off = not this time); next() and the groups keep to the others, near() and the rest return them all
   way(rng, from, o)                 a round to walk: 3 to 5 places in the streets, o: {r, n}
 All chance comes from the generator that is handed in (dir.rng, f.rng).
*/
import * as THREE from 'three';
import { heightAt, roadPoint, waterAt } from '../world/height.js';
import { SITES, TRAIL, MAP, WAYS } from '../world/layout.js';
import { JUNGLE } from '../core/map.js';
import { hash2 } from '../core/noise.js';
const V3 = THREE.Vector3, _a = new V3(), _c = new V3(), C = 12;
export const COV = { ROAD: 1, WAY: 2, SITE: 4 };
/** q: how good a kind of place is to fight from; far: how far it is worth looking from there */
const KIND = { window: [0.9, 170], roof: [0.85, 220], tower: [0.9, 260], door: [0.6, 70], wall: [0.8, 130], corner: [0.6, 90], wreck: [0.7, 110], stack: [0.7, 100], rock: [0.75, 130], tree: [0.55, 80], ditch: [0.65, 110], street: [0.1, 60] };
const PART = { car: 'wreck', tomb: 'stack', stone: 'stack', logs: 'stack', sandbags: 'stack', jersey: 'stack', crateL: 'stack', crate: 'stack', cargoCrate: 'stack', stall: 'stack', cart: 'stack', bricks: 'stack', block: 'stack', barrel: 'stack', parapet: 'wall', boulder: 'rock', log: 'stack', trunk: 'tree' };
/** In every run and every wave this share of the map is left alone (shuffle): nobody stands there and nobody makes for it while there is something else. More of the places high up, which everybody would choose. */
const SHUT = 0.64, HIGH = 0.77;
const key = (x, z) => Math.floor(x / C) * 73856093 ^ Math.floor(z / C) * 19349663;

export class Places {
  constructor(ctx, tac, houses) {
    const t0 = performance.now(); this.ctx = ctx; this.tac = tac; this.houses = houses; this.list = []; this.grid = new Map(); this.road = []; for (let u = -330; u <= 330; u += 20) { const p = roadPoint(u, {}); if (p.x > MAP.x0 && p.x < MAP.x1 && p.z > MAP.z0 && p.z < MAP.z1) this.road.push([p.x, p.z]); }
    this.trail = TRAIL.map((q) => [q[0], q[1]]); this._posts(); this._cover(); this._rocks(); this._ditches(); this._streets(); /* four posts on one platform are not four times as likely */ { const n = new Map(), k = (p) => `${Math.round(p.x / 4)},${Math.round(p.z / 4)},${Math.round(p.y / 3)}`; for (const p of this.list) n.set(k(p), (n.get(k(p)) || 0) + 1); for (const p of this.list) p.crowd = n.get(k(p)); } this.ms = performance.now() - t0;
  }
  // ------------------------------------------------------------------ gathering
  _add(x, y, z, yaw, type, o = {}) {
    const [q0, far] = KIND[type], g = heightAt(x, z), p = { id: this.list.length, x, y, z, yaw, type, h: Math.max(0, y - g), high: false, low: false, q: q0, cov: 0, site: null, indoor: false, post: null, hot: 0, crowd: 1, ...o }; let bs = 1e9; if (!p.site) for (const s of SITES) { const d = Math.hypot(s.x - x, s.z - z) - s.r; if (d < 14 && d < bs) { bs = d; p.site = s.id; } }
    const fx = Math.sin(yaw), fz = Math.cos(yaw), all = type === 'tower' || type === 'street', see = (L, R) => { for (const [u, v] of L) { const dx = u - x, dz = v - z, l = Math.hypot(dx, dz); if (l < R && l > 5 && (all || (dx * fx + dz * fz) / l > 0.35)) return true; } return false; }; const s = p.site && SITES.find((q) => q.id === p.site);
    if (see(this.road, far)) p.cov |= COV.ROAD; if (see(this.trail, far)) p.cov |= COV.WAY; if (s && see([[s.x, s.z]], far)) p.cov |= COV.SITE; if (p.h > 2.5) p.q = Math.min(1, p.q + 0.08); if (!p.cov) p.q *= 0.75;
    this.list.push(p); const k = key(x, z); (this.grid.get(k) || this.grid.set(k, []).get(k)).push(p); return p;
  }
  /** Windows, roofs, towers, doors and low walls that the buildings bring along. */
  _posts() {
    const H = this.houses; for (const p of this.ctx.sites?.posts || []) { if (p.kind === 'patrol' || p.reach === false) continue; const q = this._add(p.x, p.y, p.z, p.yaw, KIND[p.kind] ? p.kind : 'wall', { site: p.site, post: p, indoor: !!p.indoor, low: !!p.low || p.kind === 'wall', high: p.kind === 'window' || p.kind === 'door' }); p.place = q; }
    // a step inside every door that leads into the open, unless the plan has a post there already
    const all = this.ctx.sites?.posts || []; for (const h of H?.list || []) for (const d of h.exits) { if (!d.link || d.kind === 'gap') continue; const x = d.x - d.nx * 1.5 + d.nz * 0.55, z = d.z - d.nz * 1.5 - d.nx * 0.55; if (!h.st[0].clean?.(x, z) || all.some((p) => p.kind === 'door' && Math.hypot(p.x - x, p.z - z) < 2)) continue; const y = h.c.y + h.st[0].y; this._add(x, y, z, Math.atan2(d.nx, d.nz), 'door', { site: h.site, indoor: true, high: true, door: { x: d.out.x + d.nx * 0.6, z: d.out.z + d.nz * 0.6 } }); }
  }
  /** Beside and behind everything solid in the open; of many close together the best one or two. */
  _cover() {
    const S = this.ctx.sites, cells = new Map(), F = this.ctx.nav; for (const c of S?.cover || []) { const h = c.height === 'high', part = PART[c.part] || 'wall', type = h ? (part === 'wall' ? 'corner' : part) : part; if (h && !c.edge) continue; if (c.pos.y - heightAt(c.pos.x, c.pos.z) > 0.6) continue; const m = type === 'corner' ? 9 : 6, k = `${type === 'corner'}${Math.round(c.pos.x / m)},${Math.round(c.pos.z / m)}`, s = (type === 'wreck' ? 3 : type === 'stack' ? 2.5 : type === 'corner' ? 1 : 2) + (c.edge ? 0.5 : 0) + ((c.pos.x * 7.3 + c.pos.z * 3.1) % 1) * 0.4, L = cells.get(k) || cells.set(k, []).get(k), dir = Math.atan2(-c.normal.x, -c.normal.z); const same = L.findIndex((q) => Math.cos(q.dir - dir) > 0.5); if (same >= 0) { if (L[same].s < s) L[same] = { s, c, type, dir, h }; } else L.push({ s, c, type, dir, h }); }
    for (const L of cells.values()) { L.sort((a, b) => b.s - a.s); for (const { c, type, dir, h } of L.slice(0, 2)) if (!(S.interiorAt?.(c.pos) > 0) && F.free(c.pos.x, c.pos.z)) this._add(c.pos.x, c.pos.y, c.pos.z, dir, type, { site: c.site && this._within(c.site, c.pos) ? c.site : null, high: h, low: !h }); }
  }
  _within(id, p) { const s = SITES.find((q) => q.id === id); return !!s && Math.hypot(s.x - p.x, s.z - p.z) < s.r + 14; }
  /** Boulders and trunks out in the country, near where people go. */
  _rocks() {
    const N = this.ctx.nav, S = this.ctx.solids, near = this._byWay(), taken = new Set(this.list.map((p) => `${Math.round(p.x / 10)},${Math.round(p.z / 10)}`)); for (const s of S?.items || []) { if (s.owner !== 'rock' && s.owner !== 'tree') continue; if (s.los === false || (s.kind === 'cyl' && s.r < 0.24)) continue; const tree = s.owner === 'tree', top = s.kind === 'box' ? s.y + s.hy : s.y + s.h, g = heightAt(s.x, s.z), k = `${Math.round(s.x / 10)},${Math.round(s.z / 10)}`; if (top - g < 0.75 || taken.has(k) || !near(s.x, s.z, tree ? 26 : 60)) continue;
      let any = false; for (let i = 0; i < 4; i++) { const a = (s.yaw || 0) + i * Math.PI / 2, r = (s.kind === 'cyl' ? s.r : i & 1 ? s.hx : s.hz) + 0.5, nx = Math.sin(a), nz = Math.cos(a), x = s.x + nx * r, z = s.z + nz * r; if (x < MAP.x0 + 8 || x > MAP.x1 - 8 || z < MAP.z0 + 8 || z > MAP.z1 - 8 || !N.free(x, z) || this._wet(x, z)) continue; const y = this.tac.height(x, z); if (Math.abs(y - g) > 1.2) continue; this._add(x, y, z, Math.atan2(-nx, -nz), tree ? 'tree' : 'rock', { high: top - y > 1.45, low: top - y <= 1.45 }); any = true; } if (any) taken.add(k); }
  }
  _wet(x, z) { return JUNGLE && waterAt(x, z) > heightAt(x, z) + 0.5; }
  /** Is this within r metres of a road, a path or a settlement? */
  _byWay() { const P = new Map(), put = (x, z, r) => { const k = Math.floor(x / 16) + ',' + Math.floor(z / 16); (P.get(k) || P.set(k, []).get(k)).push([x, z, r]); }; for (const w of WAYS) for (const q of dense(w.pts, 12)) put(q[0], q[1], 0); for (const q of this.road) put(q[0], q[1], 0); for (const s of SITES) for (let a = 0; a < 12; a++) put(s.x + Math.cos(a * 0.524) * s.r * 0.7, s.z + Math.sin(a * 0.524) * s.r * 0.7, 0); return (x, z, r) => { const n = Math.ceil(r / 16), i = Math.floor(x / 16), j = Math.floor(z / 16); for (let a = -n; a <= n; a++) for (let b = -n; b <= n; b++) for (const q of P.get(i + a + ',' + (j + b)) || []) if (Math.hypot(q[0] - x, q[1] - z) < r) return true; return false; }; }
  /** Folds in the ground beside the ways: a bank of 0.7 to 2.2 m towards the road or the path, with a floor one can lie on. */
  _ditches() {
    const N = this.ctx.nav, seen = new Set(), look = (x0, z0) => { for (const d of [9, 16, 25, 36]) for (let i = 0; i < 6; i++) { const a = i * 1.047 + d, x = x0 + Math.cos(a) * d, z = z0 + Math.sin(a) * d, k = `${Math.round(x / 9)},${Math.round(z / 9)}`; if (seen.has(k) || x < MAP.x0 + 8 || x > MAP.x1 - 8 || z < MAP.z0 + 8 || z > MAP.z1 - 8) continue; seen.add(k); const g = heightAt(x, z), dx = x0 - x, dz = z0 - z, l = Math.hypot(dx, dz), ux = dx / l, uz = dz / l, up = Math.max(heightAt(x + ux * 2.2, z + uz * 2.2), heightAt(x + ux * 3.4, z + uz * 3.4)) - g; if (up < 0.75 || up > 2.3 || heightAt(x0, z0) - g > 3.5 || this._wet(x, z) || !N.free(x, z)) continue; this._add(x, this.tac.height(x, z), z, Math.atan2(ux, uz), 'ditch', { low: up < 1.45, high: up >= 1.45 }); } };
    for (const q of this.road) look(q[0], q[1]); for (const w of WAYS) for (const q of dense(w.pts, 26)) look(q[0], q[1]);
  }
  /** Points along streets and paths, for rounds: no cover at all. */
  _streets() {
    const N = this.ctx.nav, seen = new Set(); const put = (x, z, yaw, site) => { const k = `${Math.round(x / 8)},${Math.round(z / 8)}`; if (seen.has(k) || !N.free(x, z) || this._wet(x, z)) return; seen.add(k); const S = this.ctx.solids; this._add(x, S.floorAt(x, z, this.tac.height(x, z) + 0.4), z, yaw, 'street', site ? { site } : {}); };
    for (const p of this.ctx.sites?.posts || []) if (p.kind === 'patrol' && !p.indoor) put(p.x, p.z, p.yaw, p.site); for (const w of WAYS) { const L = dense(w.pts, 14); L.forEach((q, i) => { const n = L[Math.min(L.length - 1, i + 1)]; put(q[0], q[1], Math.atan2(n[0] - q[0], n[1] - q[1])); }); }
    for (const s of SITES) for (let i = 0; i < 6; i++) { const a = i * 1.047 + 0.4, q = N.nearestFree(s.x + Math.cos(a) * s.r * 0.6, s.z + Math.sin(a) * s.r * 0.6, 5); if (q) put(q.x, q.z, a, s.id); }
  }
  // ------------------------------------------------------------------ asking
  near(pos, r, f = null, out = []) { out.length = 0; const x0 = Math.floor((pos.x - r) / C), x1 = Math.floor((pos.x + r) / C), z0 = Math.floor((pos.z - r) / C), z1 = Math.floor((pos.z + r) / C), r2 = r * r; for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) { const L = this.grid.get(i * 73856093 ^ j * 19349663); if (L) for (const p of L) if ((p.x - pos.x) ** 2 + (p.z - pos.z) ** 2 <= r2 && !this.lost(p) && (!f || f(p))) out.push(p); } return out; }
  /** A new run or a new wave: nobody has been anywhere yet, and another part of the places is in use this time. */
  shuffle(rng) { this.salt = 1 + Math.floor(rng() * 1e6); for (const p of this.list) { p.hot = 0; p.off = this.shut(p.x, p.y, p.z); } }
  /** Is this corner of the map left alone in this run? By cells of 3 m on each storey, so it answers for any point, not only for those of the pool. */
  shut(x, y, z) { return !!this.salt && hash2(Math.round(x / 3), Math.round(z / 3) + 4099 * Math.round(y / 3), this.salt) < (y - heightAt(x, z) > 2.5 ? HIGH : SHUT); }
  /** Gone with its house or its wall. */
  lost(p) { return !!p.post?.dead || p.post?.reach === false; }
  /** Somebody else is there, or on his way. */
  taken(p, men, me) { if (p.post?.occupant && p.post.occupant !== me && p.post.occupant.alive && p.post.occupant.spot?.post === p.post) return true; for (const m of men) { if (m === me || !m.alive || m.seat) continue; const q = m.spot?.pos || m.pos; if (Math.abs(q.y - p.y) < 1.5 && (q.x - p.x) ** 2 + (q.z - p.z) ** 2 < 2.4) return true; } return false; }
  hides(p, from) { return !this.tac.sees(_a.set(p.x, p.y + 0.72, p.z), from); }
  sees(p, point) { if (p.post || p.indoor) return this.tac.sees(_a.set(p.x + Math.sin(p.yaw) * 0.35, p.y + (p.low ? 1.12 : 1.5), p.z + Math.cos(p.yaw) * 0.35), point); return !!this.tac.evaluate({ pos: _c.set(p.x, p.y, p.z), height: p.high ? 'high' : 'low' }, point); }
  spot(p, threat) {
    if (p.post) { if (!this.sees(p, threat)) return null; const s = this.houses.spotFor(p.post); s.place = p; s.type = p.type; return s; }
    if (p.type === 'door') { if (!this.sees(p, threat)) return null; const q = new V3(p.x, p.y, p.z); return { pos: q, peek: q.clone(), stance: 'stand', over: true, height: 'high', place: p, type: p.type }; }
    const s = this.tac.evaluate({ pos: _c.set(p.x, p.y, p.z), height: p.high ? 'high' : 'low' }, threat); if (s) { s.place = p; s.type = p.type; } return s;
  }
  next(f, threat, o = {}) {
    const P = f.pos, r = o.r || 40, now = f.dir.time, men = f.dir.list, L = this.near(o.around || P, r, null, this._l ||= []), rng = f.rng, spread = o.spread ?? 12, S = (this._s ||= []), crowd = (this._h ||= new Map()); S.length = 0; crowd.clear(); for (const m of men) if (m.alive && m !== f && m.spot?.post?.h) crowd.set(m.spot.post.h, (crowd.get(m.spot.post.h) || 0) + 1);
    for (const p of L) {
      if (p.type === 'street' || p.off || p.hot > now || (p.post && p.post.hot > now) || Math.abs(p.y - P.y) > 9 || p === f.spot?.place || (o.f && !o.f(p))) continue; const dx = threat.x - p.x, dz = threat.z - p.z, l = Math.hypot(dx, dz) || 1, face = (Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / l; if (l < (o.min ?? 8) || l > (o.max ?? 1e9) || face < (p.post ? (p.type === 'roof' || p.type === 'tower' ? 0.05 : 0.42) : p.type === 'tree' || p.type === 'corner' ? 0.3 : 0.45)) continue;
      const way = Math.hypot(p.x - P.x, p.z - P.z) + Math.abs(p.y - P.y) * 2.5; S.push([way * 0.8 + (1 - face) * 8 + (1 - p.q) * 16 + Math.min(4, p.crowd - 1) * 1.6 + (o.toward ? l * o.toward : 0) + (p.post?.h ? (crowd.get(p.post.h) || 0) * 9 : 0) + (o.like ? o.like(p) : 0) + rng() * spread, p]);
    }
    S.sort((a, b) => a[0] - b[0]); let n = 0, got = 0, best = null; for (const [, p] of S) { if (n++ >= (o.tries || 7)) break; if (this.taken(p, men, f)) { n -= 0.5; continue; } const s = this.spot(p, threat); if (!s) continue; got++; /* the first that will do, the second or the third */ if (!best || rng() < 0.34) best = s; if (got > 2) break; } if (best) best.place.hot = now + 6; return best;
  }
  flank(from, target, o = {}) {
    const r = o.r || 45, a0 = Math.atan2(from.x - target.x, from.z - target.z), out = []; for (const p of this.near(target, r, (q) => q.type !== 'street')) { const dx = p.x - target.x, dz = p.z - target.z, l = Math.hypot(dx, dz); if (l < (o.min ?? 12)) continue; let t = Math.atan2(dx, dz) - a0; t = Math.atan2(Math.sin(t), Math.cos(t)); const side = t < 0 ? -1 : 1, turn = Math.abs(t); if (turn < 0.85 || turn > 2.3 || (o.side && o.side !== side)) continue; const face = -(Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / l; if (face < 0.3) continue; out.push({ p, side, turn, s: Math.abs(turn - 1.5) * 14 + Math.abs(l - r * 0.6) * 0.4 + (1 - p.q) * 18 + (1 - face) * 8 }); }
    out.sort((x, y) => x.s - y.s); if (o.clear !== false) { let n = 0; const ok = []; for (const q of out) { if (n++ > 12 || ok.length > 4) break; if (this.sees(q.p, target)) ok.push(q); } return ok; } return out;
  }
  watching(point, r = 60) { const L = this.near(point, r, (p) => p.type !== 'street').map((p) => { const dx = point.x - p.x, dz = point.z - p.z, l = Math.hypot(dx, dz) || 1; return [(Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / l, p, l]; }).filter((q) => q[0] > 0.5 && q[2] > 6); L.sort((a, b) => b[0] * b[1].q - a[0] * a[1].q); return L.map((q) => q[1]); }
  choose(rng, list, weight) { let t = 0; for (const p of list) t += p._w = Math.max(0, weight(p)); if (!(t > 0)) return null; t *= rng(); for (const p of list) if ((t -= p._w) <= 0) return p; return list[list.length - 1]; }
  way(rng, from, o = {}) { const n = o.n || rng.int(3, 5), out = [], L = this.near(from, o.r || 60, (p) => p.type === 'street' && p.h < 1.5); let c = from; for (let i = 0; i < n && L.length; i++) { const p = this.choose(rng, L, (q) => { const d = Math.hypot(q.x - c.x, q.z - c.z); return d < 10 || out.some((k) => Math.hypot(k.x - q.x, k.z - q.z) < 12) ? 0 : d < 45 ? 1 : 0.3; }); if (!p) break; out.push(p); c = p; } return out; }
  /** Numbers for tests and for ?log. */
  count() { const o = {}; for (const p of this.list) o[p.type] = (o[p.type] || 0) + 1; return { all: this.list.length, ms: Math.round(this.ms), ...o }; }
}
/** A line of points as one with a point every `s` metres. */
export function dense(P, s) { const out = []; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / s)); for (let k = 0; k < n; k++) out.push([a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n]); } if (P.length) out.push(P[P.length - 1]); return out; }
