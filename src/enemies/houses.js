/*
 Firing posts, seats and hiding places in and around the houses, on top of the navigation mesh (ctx.nav.houses has storeys, doors, windows, rooms).
   houses.route(from, to)      way points on the mesh, then round parked trucks: [{x, z, n: keep close, st: on a stair, in: under a roof}]
   houses.at(pos)              {h, lv} when pos is inside a house or on its roof, else null
   houses.station(f, threat)   best firing post (window, roof, door, low wall) for fighter f against a point
*/
import * as THREE from 'three';
const V3 = THREE.Vector3, p0 = new V3(), a0 = new V3(), b0 = new V3();

export class Houses {
  constructor(ctx, tac) {
    this.ctx = ctx; this.tac = tac; ctx.nav?._sync?.(); this.list = ctx.nav?.houses || []; this.posts = []; this.seats = []; const sites = ctx.sites; const by = Object.fromEntries(this.list.map((h) => [h.id, h]));
    for (const p of sites?.posts || []) { const h = by[p.chunk]; p.h = h && (p.indoor || p.y - h.c.y > 1.5) ? h : null; p.lv = p.h ? h.lvOf(p.y - h.c.y) : 0; p.reach = !p.h || p.lv > 0 || p.y - h.c.y < 1.5; p.hot = 0; p.hide = undefined; if (p.kind !== 'patrol') this.posts.push(p); }
    const SEAT = { bench: [0.42, 0.20], stool: [0.40, 0.17], chest: [0.48, 0.26], crate: [0.46, 0.30], hay: [0.42, 0.36] }; for (const c of sites?.plan || []) for (const q of c.props) { const k = SEAT[q.t]; if (!k || (q.sc && q.sc !== 1)) continue; const h = by[c.id]; let best = null; for (const f of [0, Math.PI]) { const yaw = q.yaw + f, x = q.x + Math.sin(yaw) * (k[1] + 0.24), z = q.z + Math.cos(yaw) * (k[1] + 0.24); p0.set(c.wx(x, z), c.y + q.y, c.wz(x, z)); const y = ctx.solids.floorAt(p0.x, p0.z, p0.y + 0.1); a0.copy(p0).setY(y); ctx.solids.resolve(a0, 0.28, 1.7); if (Math.abs(y - p0.y) > 0.1 || Math.hypot(a0.x - p0.x, a0.z - p0.z) > 0.05) continue; b0.set(Math.sin(c.yaw + yaw), 0, Math.cos(c.yaw + yaw)); a0.set(p0.x, y + 1.1, p0.z); const w = ctx.solids.raycast(a0, b0, 6, false).reduce((m, r) => Math.min(m, r.t), 6); if (!best || w > best.open) best = { x: p0.x, y, z: p0.z, yaw: c.yaw + yaw, h: k[0], back: k[1] + 0.24, open: w, site: c.site, kind: q.t, user: null, h2: h, lv: h ? h.lvOf(q.y) : 0, ref: [c, c.props.indexOf(q)] }; } if (best && best.open > 1.1) this.seats.push(best); }
  }
  reset() { for (const p of this.posts) { p.occupant = null; p.hot = 0; } for (const s of this.seats) s.user = null; }
  /** Somebody shot this seat to pieces. */
  gone(s) { return this.ctx.sites?.breakables?.by?.get(s.ref[0].id + ':' + s.ref[1])?.alive === false; }
  at(p, m = 0) {
    for (const h of this.list) { if (h.gone || (p.x - h.pos.x) ** 2 + (p.z - h.pos.z) ** 2 > (h.r + 1) ** 2) continue; if (!h.inside(p.x, p.z, m)) continue; const y = p.y - h.c.y; let lv = 0; h.st.forEach((s, i) => { if (y > s.y - 0.45) lv = i; }); if (lv === 0 && y > 2.2) continue; if (!h.c.interiors.length && lv === 0) continue; return { h, lv }; } return null;
  }
  route(from, to, strict, m = this.ctx.nav?.path?.(from, to)) { // strict: null when there is no way, instead of the straight line. m: the way on the mesh if somebody has asked for it already
    if (!m) return strict ? null : this.tac.path(from, to); if (!this.ctx.trucks?.list?.length) return m; const out = []; let c = from; for (const p of m) { if (!p.in && !c.in) for (let g = 0; g < 4; g++) { const k = this.tac._corner(c, p); if (!k) break; k.n = 0; out.push(k); c = k; } out.push(p); c = p; } return out;
  }
  /** Standing in a doorway? -> the opening {x, z, nx, nz} */
  inDoor(p, r = 0.62) { for (const h of this.list) { if (h.gone || (p.x - h.pos.x) ** 2 + (p.z - h.pos.z) ** 2 > (h.r + 1) ** 2) continue; for (const l of [h.doors, h.inner]) for (const d of l) if (Math.abs((d.y ?? p.y) - p.y) < 1.6 && Math.hypot(d.x - p.x, d.z - p.z) < r) return d; } return null; }
  static length(p, pts) { let l = 0, x = p.x, z = p.z; for (const q of pts || []) { l += Math.hypot(q.x - x, q.z - z); x = q.x; z = q.z; } return l; }
  /** Place beside a window or door, out of sight from outside, or null = duck below it. */
  hideOf(p) { if (p.hide !== undefined) return p.hide; p.hide = null; if (p.h && !p.low) { const s = p.h.st[p.lv], rx = Math.cos(p.yaw), rz = -Math.sin(p.yaw), fx = Math.sin(p.yaw), fz = Math.cos(p.yaw); for (const m of [0.85, -0.85, 1.1, -1.1]) for (const b of [0.12, -0.1]) { const x = p.x + rx * m + fx * b, z = p.z + rz * m + fz * b; if (!p.hide && s.clean?.(x, z)) { a0.set(x, p.y + 1.4, z); b0.set(fx, 0, fz); if (this.ctx.solids.raycast(a0, b0, 1.6, false).length) p.hide = new V3(x, p.y, z); } } } return p.hide; }
  /**
   * Firing post for f against point t. o: {r radius, around, avoid house, sure: line of sight must be real, houseless: low walls allowed}. Heavy: at most 7 sight checks.
   */
  station(f, t, o = {}) {
    const P = f.pos, now = f.dir.time, r = o.r || 60, A = o.around || P, crowd = (this.crowd ||= new Map()); crowd.clear(); for (const m of f.dir.list) if (m.alive && m !== f && m.spot?.post?.h) crowd.set(m.spot.post.h, (crowd.get(m.spot.post.h) || 0) + 1); const at = this.at(P), L = (this._l ||= []); L.length = 0;
    for (const p of this.posts) { if (!p.reach || p.dead || (p.place?.off && p !== f.spot?.post && f.rng() < 0.9) || (p.occupant && p.occupant !== f && p.occupant.alive && p.occupant.spot?.post === p)) continue; const d = Math.hypot(p.x - A.x, p.z - A.z); if (d > r) continue; if (o.site && p.site !== o.site) continue; const dx = t.x - p.x, dz = t.z - p.z, l = Math.hypot(dx, dz) || 1, face = (Math.sin(p.yaw) * dx + Math.cos(p.yaw) * dz) / l; if (face < (p.kind === 'roof' || p.kind === 'tower' ? 0.05 : p.kind === 'wall' ? 0.45 : 0.42)) continue; if (l < 6) continue; if (o.avoid && p.h === o.avoid) continue;
      let s = Math.hypot(p.x - P.x, p.z - P.z) * 0.8 + (1 - face) * 14 + (p.hot > now ? 40 : 0) + (p.h ? (crowd.get(p.h) || 0) * 9 : 5) + (p.kind === 'door' ? 9 : p.kind === 'wall' ? 4 : 0) + (p.lv > 0 && !(at && at.h === p.h && at.lv === p.lv) ? 9 : 0) + (at && p.h && at.h !== p.h ? 7 : 0) + f.rng() * 9; if (p === f.spot?.post) s += 12; if (o.max && l > o.max) s += (l - o.max) * 0.6; if (o.roof && p.kind !== 'roof') s += 8; L.push([s, p]); }
    L.sort((x, y) => x[0] - y[0]); for (let i = 0; i < Math.min(7, L.length); i++) { const p = L[i][1]; a0.set(p.x + Math.sin(p.yaw) * 0.35, p.y + (p.low ? 1.12 : 1.5), p.z + Math.cos(p.yaw) * 0.35); if (this.tac.sees(a0, t)) return this.spotFor(p); } if (!o.sure && L.length) return this.spotFor(L[0][1]); return null;
  }
  spotFor(p) { const h = this.hideOf(p), q = new V3(p.x, p.y, p.z); return { post: p, pos: h ? h.clone() : q, peek: q.clone(), stance: p.low ? 'kneel' : 'stand', over: !h, tall: !!h, height: p.low ? 'low' : 'high' }; }
}
