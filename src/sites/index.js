// SITES: buildings, wreck, oasis, camp. The plan (./plan) drives collision, posts, cover and interiors; ./render.js draws the baked meshes.
//  ctx.sites = { list:[{id, center:Vector3, radius, posts, interiors, chunks}], posts, interiors, pickups, coverNear(pos, r, threatPos), interiorAt(pos), reset() }
//  post     {x, y, z, yaw, kind:'window'|'roof'|'door'|'wall'|'patrol'|'tower', cover, indoor, low?} y = feet, yaw 0 faces +z; low = fire crouched over the edge
//  itemSpots {siteId: [{x, y, z, yaw, kind:'cache'|'weapon', indoor}]}  clear places in order of preference; breakables: see ./breakables.js
//  cover    {pos:Vector3 (feet), normal:Vector3 (from the wall toward pos), height:'low'|'high', edge:bool (a corner or opening to lean round), site}
//  interior {min:Vector3, max:Vector3, chunk, yaw}  world aligned bounds; interiorAt() tests the exact rotated box and returns 0..1 enclosure
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { SITES, OUTPOSTS } from '../world/layout.js';
import { buildPlan } from './plan/index.js';
import { SiteRender } from './render.js';
import { Breakables } from './breakables.js';
import { Ruin } from './ruin.js';
import { mode } from '../core/mode.js';

const PICKUP_CHUNKS = ['h5', 'h7', 'rh', 'station', 'wfront', 't1', 'w3', 'e2', 'nn', 'w2', 'be', 'f1', 'a3'];

export default async function init(ctx) {
  const t0 = performance.now(), plan = buildPlan(), S = ctx.solids, V = (x, y, z) => new THREE.Vector3(x, y, z);
  const sites = { list: [...SITES, ...OUTPOSTS].map((s) => ({ id: s.id, center: V(s.x, heightAt(s.x, s.z), s.z), radius: s.r, posts: [], interiors: [], chunks: [] })), posts: [], interiors: [], pickups: [], plan, itemSpots: {} }, linked = [], own = new Map();
  const by = Object.fromEntries(sites.list.map((s) => [s.id, s])), solid = [];
  for (const c of plan) { const s = by[c.site]; s.chunks.push(c); c.handles = [];
    for (const o of c.solids) { const k = { owner: 'site', chunk: c.id, ...o }; const h = o.kind === 'ramp' ? S.addRamp(k) : o.kind === 'box' ? S.addBox(k) : S.addCylinder(k); c.handles.push(h); if (o.kind !== 'ramp' && !o.floor) solid.push([h, s]); if (o.pi != null) linked.push([c.id, o.pi, h]); else (own.get(c.id) || own.set(c.id, []).get(c.id)).push(h); }
    for (const q of c.spots) (sites.itemSpots[c.site] ||= []).push(q);
    for (const p of c.posts) { p.site = s.id; p.occupant = null; s.posts.push(p); sites.posts.push(p); }
    for (const b of c.interiors) { const min = V(1e9, c.y + b[1], 1e9), max = V(-1e9, c.y + b[4], -1e9); for (const x of [b[0], b[3]]) for (const z of [b[2], b[5]]) { const wx = c.wx(x, z), wz = c.wz(x, z); min.x = Math.min(min.x, wx); max.x = Math.max(max.x, wx); min.z = Math.min(min.z, wz); max.z = Math.max(max.z, wz); } const it = { min, max, chunk: c.id, yaw: c.yaw, box: b, c }; s.interiors.push(it); sites.interiors.push(it); }
  }
  for (const k in sites.itemSpots) sites.itemSpots[k].sort((a, b) => a.ord - b.ord);
  // ---- cover: points along both sides of everything solid that starts at the ground, checked once against the walls
  const cover = [], q = V(0, 0, 0), G = 8, grid = new Map(), key = (i, j) => i * 73856093 ^ j * 19349663;
  const add = (x, z, nx, nz, h, edge, site) => { q.set(x, 0, z); q.y = S.floorAt(x, z, heightAt(x, z) + .3); const y = q.y; S.resolve(q, .3, 1.7); if (Math.hypot(q.x - x, q.z - z) > .06) return; const c = { pos: V(x, y, z), normal: V(nx, 0, nz), height: h > 1.35 ? 'high' : 'low', edge, site: site.id, chunk: q.chunk, part: q.part }; cover.push(c); const k = key(Math.floor(x / G), Math.floor(z / G)); (grid.get(k) || grid.set(k, []).get(k)).push(c); };
  for (const [s, site] of solid) { q.chunk = s.chunk; q.part = s.part; const g = heightAt(s.x, s.z), top = (s.kind === 'box' ? s.y + s.hy : s.y + s.h) - g, bot = (s.kind === 'box' ? s.y - s.hy : s.y) - g; if (bot > .3 || top < .75 || s.surface === 'cloth' || s.pass > .7) continue;
    if (s.kind === 'cyl') { if (s.r < .25) continue; for (let a = 0; a < 6; a++) { const n = [Math.sin(a * 1.047), Math.cos(a * 1.047)]; add(s.x + n[0] * (s.r + .42), s.z + n[1] * (s.r + .42), n[0], n[1], top, true, site); } continue; }
    for (const [L, w, ax] of [[s.hx, s.hz, 0], [s.hz, s.hx, 1]]) { if (L < .28) continue; const n = Math.max(1, Math.round(2 * L / 1.3)); for (const sd of [-1, 1]) for (let i = 0; i < n; i++) { const u = n === 1 ? 0 : -L + .35 + (2 * L - .7) * i / (n - 1), v = sd * (w + .42); const lx = ax ? v : u, lz = ax ? u : v, nx = ax ? sd : 0, nz = ax ? 0 : sd; add(s.x + lx * s.c + lz * s.s, s.z - lx * s.s + lz * s.c, nx * s.c + nz * s.s, -nx * s.s + nz * s.c, top, i === 0 || i === n - 1, site); } } }
  // trunks and boulders of the jungle, where people fight
  for (const h of ctx.world?.cover || []) { let b = null, bd = 1e9; for (const s of sites.list) { const d = Math.hypot(h.x - s.center.x, h.z - s.center.z) - s.radius; if (d < bd) { bd = d; b = s; } } if (bd > 45) continue; const top = (h.kind === 'box' ? h.y + h.hy : h.y + h.h) - heightAt(h.x, h.z); if (top < .75) continue; const r = h.kind === 'box' ? Math.max(h.hx, h.hz) * .9 : h.r; for (let a = 0; a < 4; a++) { const n = [Math.sin(a * 1.571 + .4), Math.cos(a * 1.571 + .4)]; q.chunk = undefined; q.part = h.part; add(h.x + n[0] * (r + .42), h.z + n[1] * (r + .42), n[0], n[1], top, true, b); } }
  sites.cover = cover;
  sites.coverNear = (pos, r = 20, threat = null, max = 24) => { const out = []; const a = Math.floor((pos.x - r) / G), b = Math.floor((pos.x + r) / G), e = Math.floor((pos.z - r) / G), f = Math.floor((pos.z + r) / G);
    for (let i = a; i <= b; i++) for (let j = e; j <= f; j++) { const L = grid.get(key(i, j)); if (L) for (const c of L) { if (c.dead) continue; const d = Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z); if (d > r || Math.abs(c.pos.y - pos.y) > 8) continue; let m = 1; if (threat) { const tx = threat.x - c.pos.x, tz = threat.z - c.pos.z, l = Math.hypot(tx, tz) || 1; m = -(tx * c.normal.x + tz * c.normal.z) / l; if (m < .45) continue; } out.push([d + 6 * (1 - m) - (c.edge ? 1 : 0), c]); } }
    out.sort((x, y) => x[0] - y[0]); return out.slice(0, max).map((x) => x[1]); };
  /** 0 outside .. 1 well inside a room. Use for indoor sound and to dim ambient light on characters. */
  sites.interiorAt = (p) => { let k = 0; for (const it of sites.interiors) { if (it.c.gone || it.open || p.x < it.min.x || p.x > it.max.x || p.z < it.min.z || p.z > it.max.z || p.y < it.min.y - .3 || p.y > it.max.y) continue; const c = it.c, dx = p.x - c.x, dz = p.z - c.z, x = dx * c.c - dz * c.s, z = dx * c.s + dz * c.c, b = it.box; const e = Math.min(x - b[0], b[3] - x, z - b[2], b[5] - z); if (e > 0) k = Math.max(k, Math.min(1, .35 + e * .65)); } return k; };

  sites.render = new SiteRender(ctx, sites); await sites.render.load();
  // ---- field dressings
  let id = 0; for (const c of plan) { const i = PICKUP_CHUNKS.indexOf(c.id); if (i < 0 || !c.pickups.length) continue; const p = c.pickups[0], mesh = sites.render.pouch(1 - .6 * sites.interiorAt(p)); mesh.position.set(p.x, p.y, p.z); mesh.rotation.y = p.yaw + id * 1.7; mesh.updateMatrixWorld(); ctx.scene.add(mesh); sites.pickups.push({ id: id++, pos: V(p.x, p.y, p.z), taken: false, mesh, site: c.site }); }
  const brk = (sites.breakables = new Breakables(ctx, sites)); for (const [c, i, h] of linked) brk.link(c, i, h);
  const S_ = mode.sites || {}, ruin = S_.Ruins ? (sites.ruins = new S_.Ruins(ctx, sites, own)) : (sites.ruin = new Ruin(ctx, sites));   // walls that break: the common way, or the mode's own
  sites.take = (p) => { p.taken = true; p.mesh.visible = false; };
  sites.reset = (P = null) => { for (const p of sites.pickups) { p.taken = false; p.mesh.visible = true; } for (const p of sites.posts) p.occupant = null; if (!S_.Ruins) ruin.reset(P?.isVector3 ? P : null); brk.reset(P?.isVector3 ? P : null); };
  ctx.events.on('mission:reset', (e) => { if (S_.Ruins) ruin.reset(); sites.reset(e); }); ctx.events.on('wave:start', () => sites.reset(ctx.player?.pos));
  sites.update = (dt) => { brk.update(dt); ruin.update(dt); }; sites.lateUpdate = (dt) => brk.lateUpdate(dt); sites.preRender = (dt) => { for (const p of sites.pickups) if (p.mesh.visible === p.taken) p.mesh.visible = !p.taken; sites.render.update(dt); };
  if (ctx.params.has('log')) console.log('sites', solid.length, 'solids', cover.length, 'cover', 'assets', sites.render.loadMs | 0, 'total', (performance.now() - t0) | 0, 'ms');
  ctx.sites = sites;
  if (ctx.params.has('site')) (await import('./debug.js')).default(ctx, sites, ctx.params.get('site'));
  return sites;
}
