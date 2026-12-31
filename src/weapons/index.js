/*
 WorldItems (ctx.items): ammunition crates, guns on display, and guns that somebody dropped.
   nearest(pos, radius=2.1) -> item | null      item = {type:'cache'|'weapon', kind, id, weapon?, rounds?, pos:Vector3, label, site}
   take(item)                                   the gun leaves the world
   openCache(item, {sound=false})               lid swings open, crate is empty for 20 s (sound: play cacheOpen + ammoRefill here; COMBAT's interact already does)
   drop({weapon|id, ammoLeft|rounds, pos, quat?, yaw?, vel?, angVel?, ammo?}) -> item     falls as a rigid body and settles; weapon = WEAPONS key or any humans.weapon() name
   reset()                                      back to the start of the mission (also on 'mission:reset')
   list, caches                                 everything that exists
 Three hits on a crate, or an explosion close by, set the cartridges off: 'items:cookoff' {pos, item}, a couple of seconds of popping, then ctx.combat.explode({pos, ammo:'ammobox'}).
 Places come from ctx.sites.itemSpots[siteId] = [{x, y?, z, yaw?, kind?:'cache'|'weapon'}] when SITES provides them, otherwise free ground beside a wall near the middle of the site.
*/
import * as THREE from 'three';
import { WEAPONS } from '../core/ammo.js';
import { heightAt, normalAt } from '../world/height.js';
import { SITES, CACHES, WEAPON_SPAWNS } from '../world/layout.js';
import { makeRng } from '../core/noise.js';
import { assetUrl } from '../core/assets.js';
import { mode } from '../core/mode.js';

const V3 = THREE.Vector3, UP = new V3(0, 1, 0), _a = new V3(), _b = new V3(), _n = new V3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const ALIAS = { sniper: 'bolt', carbine: 'ak', carbineA: 'ak', carbineB: 'ar' };
const COOLDOWN = mode.rules.crateWait ?? 20, MAX_DROPS = 44, CRATE = { hx: 0.315, hy: 0.150, hz: 0.200 }, RACK_Y = 0.327, RACK_Z = [-0.22, 0.24];
const LOD = { gun: [3.2, 15, 170], crate: [4.5, 18, 260], prop: [4, 16, 150] };
const ease = (x) => { x = Math.min(1, Math.max(0, x)); return x * x * (3 - 2 * x); };

export class WorldItems {
  constructor(ctx) {
    this.ctx = ctx; this.rng = makeRng(ctx.params?.get?.('seed') ? 4711 : 977); this.list = []; this.caches = []; this.props = []; this.root = new THREE.Group(); this.root.name = 'items'; ctx.scene.add(this.root); this.uid = 0; this.time = 0; this.meta = { rest: {} }; this.hulls = new Map(); this.offs = [];
  }
  async load() { try { const r = await fetch(assetUrl('armory/sockets.json')); if (r.ok) this.meta = await r.json(); } catch (e) { console.warn('armory sockets missing', String(e)); } }
  build() {
    this._glints(); this.taken = []; let k = 0; const per = {}; for (const c of CACHES) { const p = c.site ? this._spot(c.site, 'cache') : this._free(c.x, c.z); this._cache(c.id, c.site, p, k++); per[c.site] = 1; }
    this.spawns = WEAPON_SPAWNS.map((w, i) => ({ ...w, i, p: this._spot(w.site, 'weapon') })); for (const s of this.spawns) { this._rack(s); this._display(s); }
    this.offs.push(this.ctx.events.on('mission:reset', () => this.reset()), this.ctx.events.on('wave:start', () => this.reset()), this.ctx.events.on('physics:blast', (e) => this._blast(e)));
    return this;
  }
  /* ---------------------------------------------------------------- places */
  _floor(x, z, y) { const g = heightAt(x, z); return this.ctx.solids ? this.ctx.solids.floorAt(x, z, y ?? g + 0.3) : g; }
  _clear(x, z, r) { const S = this.ctx.solids; if (!S) return true; _a.set(x, this._floor(x, z), z); return !S.resolve(_a, r, 1.2, 0.12); }
  _free(x, z) { const f = this.ctx.nav?.nearestFree?.(x, z) || { x, z }; const p = { x: f.x, z: f.z, y: 0, yaw: 0 }; p.y = this._floor(p.x, p.z); p.yaw = this._facing(p); this.taken.push(p); return p; }
  /** Back to the nearest wall, front to the open side. */
  _facing(p) { const S = this.ctx.solids; if (!S) return 0; let sx = 0, sz = 0; const y = p.y + 0.5; for (let i = 0; i < 16; i++) { const a = i * 0.3927; _a.set(p.x, y, p.z); _b.set(Math.sin(a), 0, Math.cos(a)); let d = 3.2; for (const h of S.raycast(_a, _b, 3.2, false)) d = Math.min(d, h.t); const w = 1 / (0.4 + d); sx -= _b.x * w; sz -= _b.z * w; } return Math.hypot(sx, sz) < 0.05 ? this.rng.range(0, 6.28) : Math.atan2(sx, sz); }
  _spot(site, kind) {
    const S = this.ctx.sites, given = S?.itemSpots?.[site]; if (given?.length) { const free = given.filter((q) => !q._used && (!q.kind || q.kind === kind)); const g = free.find((q) => q.kind === kind) || free[0]; if (g) { g._used = true; const p = { x: g.x, z: g.z, y: g.y ?? this._floor(g.x, g.z), yaw: g.yaw ?? null, given: true }; p.yaw ??= this._facing(p); this.taken.push(p); return p; } }
    const s = SITES.find((q) => q.id === site) || { x: 0, z: 0, r: 10 }, c = S?.list?.find?.((q) => q.id === site)?.center || s, need = kind === 'cache' ? 0.62 : 0.85; let best = null, bs = -1e9; const spin = this.rng.range(0, 6.28);
    for (let i = 0; i < 260; i++) {
      const r = 1.2 + Math.sqrt(i / 260) * s.r * 0.62, a = spin + i * 2.39996, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r; if (this.ctx.nav && !this.ctx.nav.free(x, z)) continue; if (!this._clear(x, z, need)) continue; const n = normalAt(x, z); if (n.y < 0.94) continue; let d = 1e9; for (const t of this.taken) d = Math.min(d, Math.hypot(t.x - x, t.z - z)); if (d < 2.6) continue;
      const wall = !this._clear(x, z, need + 0.45), y = this._floor(x, z), roof = this.ctx.solids?.ceilingAt?.(x, z, y) < y + 6; const sc = (wall ? 3 : 0) + (roof ? 2.5 : 0) - r * 0.10 + Math.min(d, 14) * 0.12 + (n.y - 1) * 10; if (sc > bs) { bs = sc; best = { x, z, y }; }
    }
    if (!best) { const f = this.ctx.nav?.nearestFree?.(c.x + 2, c.z + 2, 12) || { x: c.x + 2, z: c.z + 2 }; best = { x: f.x, z: f.z, y: this._floor(f.x, f.z) }; } best.yaw = this._facing(best); this.taken.push(best); return best;
  }
  _ground(o, p, tilt = 1) { const flat = Math.abs(p.y - heightAt(p.x, p.z)) > 0.06; o.position.set(p.x, p.y, p.z); o.quaternion.setFromAxisAngle(UP, p.yaw); if (!flat && tilt) { const n = normalAt(p.x, p.z); o.quaternion.premultiply(_q.setFromUnitVectors(UP, _n.set(n.x, n.y, n.z))); } }
  _model(name) { let m = null; try { m = this.ctx.humans?.weapon?.(name); } catch {} let n = 0; m?.traverse?.((c) => { if (c.isMesh) n++; }); return n ? m : null; }
  _still(g) { g.updateMatrixWorld(true); g.traverse((c) => { c.matrixAutoUpdate = false; if (c.isMesh && c.castShadow && !c.userData.lim) { c.userData.lim = 1; this.ctx.world?.shadows?.castUpTo?.(c, 1); } }); } // too small for the widest shadow cascade
  /* ---------------------------------------------------------------- crates */
  _cache(id, site, p, k) {
    const g = new THREE.Group(), m = this._model('ammoCrate'); if (m) g.add(m); this._ground(g, p); this.root.add(g);
    const it = { type: 'cache', kind: 'cache', id, site, pos: new V3(p.x, p.y, p.z), label: 'Ammo', group: g, model: m, lod: LOD.crate, open: 0, want: 0, ready: 0, hits: 0, state: 'ok', p };
    // a steel tin or two and a stray magazine beside it
    const R = this.rng, put = (n, x, z, yaw, f) => { const o = this._model(n); if (!o) return; const q = { x: p.x + x * Math.cos(p.yaw) + z * Math.sin(p.yaw), z: p.z - x * Math.sin(p.yaw) + z * Math.cos(p.yaw), yaw: p.yaw + yaw }; if (this.ctx.solids) { _a.set(q.x, p.y, q.z); if (this.ctx.solids.resolve(_a, 0.12, 0.6, 0.1)) return; } q.y = this._floor(q.x, q.z, p.y + 0.3); const h = new THREE.Group(); h.add(o); this._ground(h, q); f?.(o); this.root.add(h); this._still(h); this.props.push({ group: h, model: o, lod: LOD.prop, owner: it }); };
    const sd = k % 2 ? 1 : -1; put('ammoTin', sd * 0.52, -0.02 + R.range(-0.05, 0.05), R.range(-0.35, 0.35)); if (k % 3 !== 1) put('ammoTin', sd * 0.60, 0.33, 1.3 + R.range(-0.3, 0.3)); put(k % 2 ? 'mag_ak' : 'mag_ar', -sd * 0.44, 0.24, R.range(0, 6), (o) => { o.rotation.set(0, 0, Math.PI / 2); o.position.y = 0.014; });
    if (this.ctx.solids) it.solid = this.ctx.solids.addBox({ x: p.x, y: p.y + CRATE.hy, z: p.z, hx: CRATE.hx, hy: CRATE.hy, hz: CRATE.hz, yaw: p.yaw, surface: 'wood', owner: 'crate', part: 'crate', los: false, onHit: (i) => this._shot(it, i) });
    this._still(g); this.caches.push(it); this.list.push(it); return it;
  }
  _shot(it, i) { if (it.state !== 'ok') return; it.hits += i?.ammo === '12.7' ? 2 : i?.fragment ? 0.34 : 1; const h = i?.hit; if (h) { this.ctx.fx?.debris?.({ pos: h.point, vel: _a.copy(h.normal).multiplyScalar(1.5), count: 4, kind: 'wood', size: 0.03, speed: 2.5 }); } if (it.hits >= 2.99) this.cookOff(it, i?.shooter); }
  /** Start the cartridges burning. */
  cookOff(it, shooter = null, delay = 0) {
    if (it.state !== 'ok') return; it.state = 'burning'; it.t = -delay; it.end = 2.1 + this.rng.range(0, 0.7); it.pop = 0; it.shooter = shooter; it.fxOn = false;
  }
  _burn(it, dt) {
    const ctx = this.ctx, R = this.rng; it.t += dt; if (it.t < 0) return; _b.copy(it.pos).addScaledVector(UP, 0.26);
    if (!it.fxOn) { it.fxOn = true; it.want = Math.max(it.want, 0.34); it.speed = 5; ctx.events.emit('items:cookoff', { pos: it.pos.clone(), item: it }); ctx.audio?.play?.('cookoff', { pos: _b.clone(), gain: 0.9 }); it.smoke = ctx.fx?.smoke?.({ pos: _b.clone(), intensity: 0.35, color: [0.30, 0.29, 0.27] }); it.fire = ctx.fx?.fire?.({ pos: _b.clone(), size: 0.42 }); }
    const k = it.t / it.end; it.fire?.set?.(0.35 + 0.65 * k); it.pop -= dt; if (it.pop <= 0) {
      it.pop = R.range(0.04, 0.24) * (1.25 - 0.85 * k); const d = new V3(R.range(-1, 1), R.range(0.25, 1.2), R.range(-1, 1)).normalize(); const p = _b.clone().add(_a.set(R.range(-0.2, 0.2), R.range(-0.1, 0.06), R.range(-0.12, 0.12)));
      ctx.fx?.sparks?.({ pos: p, normal: d, count: 5 + ((R() * 9) | 0), speed: 7 + 7 * R(), life: 0.45 }); if (R() < 0.4) ctx.fx?.dust?.({ pos: p, vel: d.clone().multiplyScalar(1.4), size: 0.35, amount: 0.4, color: [0.5, 0.48, 0.45] });
      it.kick = 0.05 + 0.05 * R(); if (R() < 0.3) { ctx.audio?.play?.('bulletSnap', { pos: p, gain: 0.35, pitch: R.range(0.8, 1.2) }); const h = ctx.hit?.cast?.(p.clone().addScaledVector(d, 0.6), d, 14, 'bullet'); if (h && h.owner !== 'crate') ctx.fx?.impact?.({ point: h.point, normal: h.normal, dir: d, surface: h.surface, energy: 0.25, hit: h }); }
    }
    if (it.t >= it.end) this._explode(it);
  }
  _explode(it) {
    const ctx = this.ctx, pos = it.pos.clone().addScaledVector(UP, 0.25); it.state = 'gone'; it.group.visible = false; if (it.solid) { it.solid.enabled = false; } for (const p of this.props) if (p.owner === it) p.group.visible = false; it.smoke?.stop?.(); it.fire?.stop?.(); it.smoke = it.fire = null;
    if (ctx.combat?.explode) ctx.combat.explode({ pos, ammo: 'ammobox', shooter: it.shooter }); else { ctx.fx?.explosion?.({ pos, kind: 'ammo', size: 1 }); ctx.audio?.play?.('explosion', { pos, gain: 0.8 }); ctx.events.emit('physics:blast', { center: pos.clone(), pos: pos.clone(), radius: 10, strength: 7, up: 0.5, kind: 'ammo', ammo: 'ammobox' }); }
    ctx.fx?.debris?.({ pos, vel: _a.set(0, 3, 0), count: 26, kind: 'wood', size: 0.10, speed: 9 }); ctx.fx?.scorch?.({ pos: it.pos, radius: 1.6 });
  }
  openCache(it, { sound = false } = {}) { if (!it || it.type !== 'cache' || it.state !== 'ok') return false; it.want = 1; it.speed = 1.75; it.ready = this.time + COOLDOWN; if (sound) { this.ctx.audio?.play?.('cacheOpen', { pos: it.pos.clone(), gain: 0.8 }); this.ctx.audio?.play?.('ammoRefill', { pos: it.pos.clone(), gain: 0.8, delay: 0.35 }); } return true; }
  /* ---------------------------------------------------------------- guns */
  _rest(model, name) { const r = this.meta.rest?.[name] || this.meta.rest?.[model?.userData.kind]; if (!r) return { y: RACK_Y - 0.01, a: 0 }; const a = Math.atan((r[1][1] - r[0][1]) / (r[1][0] - r[0][0])); return { a, y: RACK_Y - (r[0][1] * Math.cos(a) - r[0][0] * Math.sin(a)) }; }
  _rack(s) { const g = new THREE.Group(), m = this._model('weaponRack'); if (m) g.add(m); s.p.yaw += Math.PI / 2; this._ground(g, s.p); this.root.add(g); this._still(g); this.props.push({ group: g, model: m, lod: LOD.prop }); this.ctx.solids?.addBox({ x: s.p.x, y: s.p.y + 0.17, z: s.p.z, hx: 0.06, hy: 0.17, hz: 0.26, yaw: s.p.yaw, surface: 'wood', owner: 'rack', walk: false, los: false, body: false }); }
  _display(s) {
    const d = WEAPONS[s.weapon], m = this._model(d?.model || s.weapon), g = new THREE.Group(); if (!m) return null; g.add(m); this._ground(g, s.p); const r = this._rest(m, d?.model || s.weapon); m.position.set(0, r.y, 0); m.rotation.set(r.a, 0, 0); m.userData.setBipod?.(0); this.root.add(g); this._still(g);
    return this._gun(s.weapon, g, m, new V3(s.p.x, s.p.y, s.p.z), d ? d.mag * 2 : 1, { site: s.site, spawn: s });
  }
  _gun(weapon, g, m, pos, rounds, o = {}) { const it = { type: 'weapon', kind: 'weapon', id: 'gun' + ++this.uid, weapon, rounds, pos, label: WEAPONS[weapon]?.name || weapon, group: g, model: m, lod: LOD.gun, born: this.time, ...o }; this.list.push(it); return it; }
  /** 40-odd outermost points of the lowest LOD: a resting object only ever touches its hull. */
  _hull(name, m) {
    let h = this.hulls.get(name); if (h) return h; const P = []; m.updateMatrixWorld(true); const inv = m.matrixWorld.clone().invert(), M = new THREE.Matrix4(); let top = 0; m.traverse((c) => { if (c.isMesh) top = Math.max(top, c.userData.lod || 0); });
    m.traverse((c) => { if (!c.isMesh || (c.userData.lod ?? top) !== top || c.name === 'Reticle') return; M.multiplyMatrices(inv, c.matrixWorld); const a = c.geometry.attributes.position; for (let i = 0; i < a.count; i++) P.push(new V3().fromBufferAttribute(a, i).applyMatrix4(M)); }); if (P.length < 8) return null;
    const S = new Set(); for (let i = 0; i < 64; i++) { const y = 1 - (2 * i + 1) / 64, r = Math.sqrt(1 - y * y), a = i * 2.39996; _a.set(Math.cos(a) * r, y, Math.sin(a) * r); _a.z *= 0.35; let b = -1e9, k = 0; for (let j = 0; j < P.length; j++) { const d = P[j].dot(_a); if (d > b) { b = d; k = j; } } S.add(k); }
    h = [...S].map((k) => P[k]); this.hulls.set(name, h); return h;
  }
  drop(o) {
    const ctx = this.ctx, src = o.weapon || o.id, weapon = WEAPONS[src] ? src : ALIAS[src] || src, name = WEAPONS[src]?.model || src, d = WEAPONS[weapon], m = this._model(name) || this._model(d?.model); if (!m || !o.pos) return null; const R = this.rng;
    const g = new THREE.Group(); g.add(m); m.userData.setBipod?.(0); if (name === 'rpg' && (o.ammoLeft === 0 || o.rounds === 0)) { const r = m.getObjectByName('Rocket'); if (r) r.visible = false; }
    const pos = new V3(o.pos.x, o.pos.y, o.pos.z); if (o.quat) g.quaternion.set(o.quat.x, o.quat.y, o.quat.z, o.quat.w); else { pos.y += 0.55; g.quaternion.setFromEuler(_e.set(0, (o.yaw ?? R.range(0, 6.28)) + 1.3, 1.15, 'YXZ')); } g.position.copy(pos); this.root.add(g);
    const mag = d?.mag || 1, rounds = o.rounds ?? (o.ammoLeft != null ? o.ammoLeft + mag * (R() < 0.5 ? 1 : 0) : mag); const it = this._gun(weapon, g, m, pos, rounds, { dropped: true, live: 0, name }); this._body(it, o.vel, o.angVel); while (this.list.reduce((n, x) => n + (x.dropped ? 1 : 0), 0) > MAX_DROPS) this._expire(); return it;
  }
  _body(it, vel, ang) {
    const P = this.ctx.physics; it.settled = false; it.live = 0; it.group.traverse((c) => { c.matrixAutoUpdate = true; }); if (!P?.addBody) { it.group.position.y = this._floor(it.pos.x, it.pos.z, it.pos.y) + 0.04; return this._settle(it); }
    const h = this._hull(it.name, it.model), shape = (h && P.convex(h)) || P.box(0.03, 0.08, 0.40, 0.01), R = this.rng, m = { smg: 3, lmg5: 7.5, mmg: 11.5, gl: 5.5, amr: 13.5, rpg: 7, dmr: 5, sniper: 7 }[it.name] || 3.8; const v = vel || { x: 0, y: 0, z: 0 };
    it.body = P.addBody({ shape, pos: it.group.position, quat: it.group.quaternion, layer: P.LAYER.DEBRIS, mass: m, friction: 0.75, restitution: 0.08, linDamp: 0.05, angDamp: 0.55, ccd: true, mesh: it.group, vel: v, angVel: ang || { x: R.range(-2.5, 2.5), y: R.range(-2.5, 2.5), z: R.range(-2, 2) } }); it.vy = v.y;
  }
  _settle(it) { if (it.body) { this.ctx.physics.remove(it.body); it.body = null; } it.settled = true; it.pos.copy(it.group.position); this._still(it.group); }
  _expire() { let w = null, s = -1e9; const P = this.ctx.player?.pos; for (const x of this.list) if (x.dropped) { const v = (this.time - x.born) + (P ? Math.min(300, P.distanceTo(x.pos)) : 0); if (v > s) { s = v; w = x; } } if (w) this.take(w); }
  take(it) { const i = this.list.indexOf(it); if (i < 0 || it.type !== 'weapon') return false; this.list.splice(i, 1); if (it.body) { this.ctx.physics.remove(it.body); it.body = null; } it.group.removeFromParent(); it.gone = true; return true; }
  /** Nearest thing that E would do something with. The returned object is the live item: do not modify it. */
  nearest(pos, radius = 2.1) {
    let b = null, bd = radius; for (const it of this.list) { if (it.type === 'cache' ? it.state !== 'ok' || it.ready > this.time : it.body && it.live < 0.5) continue; const dy = Math.abs(it.pos.y - pos.y); if (dy > 1.5) continue; const d = Math.hypot(it.pos.x - pos.x, it.pos.z - pos.z) + dy * 0.4; if (d < bd) { bd = d; b = it; } } return b;
  }
  _blast(e) {
    const c = e.center || e.pos; if (!c) return; const r = e.radius || 8; for (const it of this.list) {
      const d = it.pos.distanceTo(c); if (it.type === 'cache') { if (it.state === 'ok' && d < r * 0.45) this.cookOff(it, e.shooter, 0.15 + this.rng() * 0.5); continue; }
      if (d > r * 0.8 || !it.name) { if (d > r * 0.55 || it.dropped) continue; it.name = it.model.userData.kind; it.dropped = true; it.spawn = null; it.model.updateMatrixWorld(true); it.model.matrixWorld.decompose(it.group.position, it.group.quaternion, _a); it.model.position.set(0, 0, 0); it.model.quaternion.identity(); }
      const k = (1 - d / r) * (e.strength || 8) * 0.7; _b.subVectors(it.pos, c).setY(0).normalize().multiplyScalar(k); _b.y = k * 0.7; if (it.body) { this.ctx.physics.bi.ActivateBody?.(it.body.GetID()); this.ctx.physics.bi.AddLinearVelocity?.(it.body.GetID(), this.ctx.physics.setV(_b)); it.live = 0; } else this._body(it, { x: _b.x, y: _b.y, z: _b.z }, { x: this.rng.range(-8, 8), y: this.rng.range(-8, 8), z: this.rng.range(-8, 8) });
    }
  }
  /* ---------------------------------------------------------------- frame */
  update(dt) {
    this.time += dt; const P = this.ctx.player?.pos; for (const it of this.caches) {
      if (it.state === 'burning') this._burn(it, dt); else if (it.want === 1 && it.state === 'ok' && this.time > it.ready && (!P || P.distanceTo(it.pos) > 14)) { it.want = 0; it.speed = 2.4; }
      if (it.kick || it.open !== it.want) { const s = (it.speed || 1.6) * dt; it.open += Math.max(-s, Math.min(s, it.want - it.open)); it.kick = Math.max(0, (it.kick || 0) - dt * 0.6); const u = it.model?.userData, l = u?.nodes?.Lid; if (l) { const x = it.open, o = x >= 1 ? 1 : ease(x) * (1 + 0.05 * Math.sin(x * 9) * x); u.setLid(o + it.kick); l.updateMatrix(); l.updateMatrixWorld(true); } }
    }
  }
  lateUpdate(dt) {
    const P = this.ctx.physics; for (const it of this.list) { if (!it.body) continue; it.live += dt; const g = it.group.position; it.pos.copy(g); const v = P.bi.GetLinearVelocity(it.body.GetID()), vy = v.GetY();
      if (vy - (it.vy ?? vy) > 1.1 && it.live - (it.knock || -1) > 0.18) { it.knock = it.live; this.ctx.audio?.play?.('fragBounce', { pos: g.clone(), gain: Math.min(1, (vy - it.vy) / 5) * 0.7, pitch: 0.62 }); if (g.y - heightAt(g.x, g.z) < 0.4) this.ctx.fx?.dust?.({ pos: g.clone(), size: 0.35, amount: 0.35 }); } it.vy = vy;
      if (g.y < heightAt(g.x, g.z) - 0.35) { g.y = heightAt(g.x, g.z) + 0.05; this._settle(it); continue; }
      if (it.live > 0.6 && (!it.body.IsActive() || it.live > 9)) { if (g.y - this._floor(g.x, g.z, g.y + 0.1) < 0.45) this._settle(it); else if (it.live > 60) it.live = 1; } }
  }
  preRender() {
    const c = this.ctx.camera, z = this.ctx.lodScale || 1, b = this.ctx.settings?.lodBias || 1; const each = (it) => { if (it.state === 'gone' || !it.model) return; const d = c.position.distanceTo(it.group.position) / (z * b), L = it.lod, cur = it._l ?? 9; const l = d < L[0] * (cur === 0 ? 1.1 : 1) ? 0 : d < L[1] * (cur === 1 ? 1.1 : 1) ? 1 : d < L[2] ? 2 : 3; if (l === cur) return; it._l = l; it.group.visible = l < 3; if (l < 3) it.model.userData.setLod?.(l); };
    for (const it of this.list) each(it); for (const it of this.props) if (it.owner?.state !== 'gone') each(it); this._glintUpdate();
    for (const p of this.ctx.sites?.pickups || []) if (p.mesh) { p.mesh.layers.mask = c.position.distanceTo(p.mesh.position) < 90 * z * b ? 1 : 0; if (!p.mesh.userData.lim) { p.mesh.userData.lim = 1; this.ctx.world?.shadows?.castUpTo?.(p.mesh, 1); } }
  }
  /* a short wink of sunlight off the metal every few seconds, nothing more */
  _glints() {
    const n = 32, g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3)); g.setAttribute('ph', new THREE.BufferAttribute(Float32Array.from({ length: n }, (_, i) => (i * 0.618) % 1), 1)); g.setDrawRange(0, 0);
    const m = new THREE.ShaderMaterial({ name: 'item-glint', transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, px: { value: 900 }, zoom: { value: 1 } }, vertexShader: 'attribute float ph; uniform float t,px,zoom; varying float vA; void main(){ vec4 v=modelViewMatrix*vec4(position,1.); float d=length(v.xyz), q=fract(t*(.19+.07*ph)+ph), k=exp(-pow((q-.5)*34.,2.)); vA=k*smoothstep(2.5,6.,d)*(1.-smoothstep(38.,60.,d)); gl_Position=projectionMatrix*v; gl_PointSize=vA<.01?0.:clamp(px*.085/d,3.,20.); }',
      fragmentShader: 'varying float vA; void main(){ vec2 p=gl_PointCoord*2.-1.; float r=length(p), s=exp(-r*r*14.)+.45*exp(-abs(p.x)*14.-abs(p.y)*3.)*(1.-r)+.45*exp(-abs(p.y)*14.-abs(p.x)*3.)*(1.-r); if(r>1.) discard; gl_FragColor=vec4(vec3(1.,.90,.70)*max(s,0.)*vA*1.5,1.); }' });
    this.glint = new THREE.Points(g, m); this.glint.name = 'itemGlint'; this.glint.frustumCulled = false; this.glint.renderOrder = 4; this.root.add(this.glint);
  }
  _glintUpdate() {
    const G = this.glint; if (!G) return; const c = this.ctx.camera, a = G.geometry.attributes.position; let n = 0; for (const it of this.list) { if (n >= 32) break; if (it.body || it.state === 'gone' || it.state === 'burning' || (it.type === 'cache' && it.ready > this.time)) continue; const d = c.position.distanceTo(it.pos); if (d < 2.5 || d > 60) continue; a.setXYZ(n++, it.pos.x, it.pos.y + (it.type === 'cache' ? 0.29 : it.spawn ? 0.42 : 0.09), it.pos.z); }
    G.geometry.setDrawRange(0, n); G.visible = n > 0; if (n) a.needsUpdate = true; G.material.uniforms.t.value = this.time; G.material.uniforms.px.value = this.ctx.pipeline?.size?.y || this.ctx.renderer?.domElement?.height || 900;
  }
  reset() {
    for (const it of [...this.list]) if (it.type === 'weapon') this.take(it);
    for (const it of this.caches) { it.smoke?.stop?.(); it.fire?.stop?.(); it.smoke = it.fire = null; it.state = 'ok'; it.hits = 0; it.want = it.open = it.kick = 0; it.ready = 0; it._l = 9; it.group.visible = true; if (it.solid) it.solid.enabled = true; const u = it.model?.userData, l = u?.nodes?.Lid; if (l) { u.setLid(0); l.updateMatrix(); l.updateMatrixWorld(true); } }
    for (const p of this.props) { p.group.visible = true; p._l = 9; } for (const s of this.spawns || []) this._display(s);
  }
  dispose() { for (const f of this.offs) f?.(); this.reset(); this.root.removeFromParent(); }
}
export default async function init(ctx) { const w = new WorldItems(ctx); await w.load(); w.build(); ctx.items = w; return w; }
