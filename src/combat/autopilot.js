// Scripted player for playtests (?bot=1). It only touches ctx.input, the same state the mouse and keyboard write to.
import * as THREE from 'three';
import { T } from './tuning.js';
import { CITY, JUNGLE } from '../core/map.js';
import { flyTo } from './ballistics.js';
import { heightAt, roadZ, raycastTerrain } from '../world/height.js';
import { clamp, damp } from '../core/noise.js';
import { TRAIL } from '../world/layout.js';
import { angDiff } from '../player/controller.js';
import { mode } from '../core/mode.js';
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _w = new THREE.Vector3();
export class Autopilot {
  constructor(ctx, combat) { this.ctx = ctx; this.c = combat; this.log = []; this.reset(); ctx.events.on('mission:reset', () => this.reset()); ctx.events.on('wave:start', () => { const far = ctx.player.pos.z < -20; this.reset(); if (far) { this.moves = 1; this.go('hunt'); } }); ctx.events.on('bullet:impact', ({ hit, info }) => { const s = this.shot; if (s && info.bullet === s.bullet) { s.hits.push((hit.surface || '?') + ':' + (hit.part || '') + (hit.owner?.id != null ? '#' + hit.owner.id : '')); } }); ctx.events.on('weapon:fired', (e) => { if (e.shooter === 'player' && this.shot && !this.shot.bullet) this.shot.bullet = e.bullet; }); }
  reset() { this.st = 'walk'; this.t = 0; this.time = 0; this.tgt = null; this.shot = null; this.track = new Map(); this.skip = new Map(); this.done = false; this.shots = 0; this.kills = 0; this.spot = null; this.settle = 0; this.dummy = false; this.route = null; this.moves = 0; this.idle = 0; }
  go(s) { this.st = s; this.t = 0; }
  tap(k) { this.ctx.input.pressed.add(k); }
  click(b) { this.ctx.input.clicked.add(b); }
  key(k, on) { const K = this.ctx.input.keys; if (on) K.add(k); else K.delete(k); }
  /** turn the mouse toward a heading/pitch like a hand does: quick, then fine */
  steer(yaw, pitch, dt, rate = 7) { const P = this.ctx.player, s = T.lookScale * P.hands.lookScale * this.c.lookScale, k = 1 - Math.exp(-rate * dt), ey = angDiff(yaw, P.yaw), ep = pitch - P.pitch, m = 1.1 * dt; this.ctx.input.dx += clamp(-ey * k, -m, m) / s; this.ctx.input.dy += clamp(-ep * k, -m, m) / s; return Math.hypot(ey, ep); }
  sees(p) { const e = this.ctx.player.eye; _b.copy(p).sub(e); const L = _b.length(); _b.multiplyScalar(1 / L); if (raycastTerrain(e, _b, L - 1.5) >= 0) return false; const S = this.ctx.solids; return !S || !S.raycast(e, _b, L - 0.35, true).some((h) => !(h.pass > 0.2)); }
  findSpot() { // a place near the lip from which a prone eye sees the whole stretch of road
    if (JUNGLE) return { x: 31, z: 3.6 }; if (CITY && !mode.rules.wander) return { x: 2.2, z: -24.7 }; let best = { x: 0, z: 1, s: -1 }; const eye = new THREE.Vector3(), p = new THREE.Vector3(); for (let x = -24; x <= 24; x += 4) for (let z = 6; z >= -4; z -= 1) { const ez = z - T.eyeF.prone; eye.set(x, heightAt(x, ez) * 0.7 + heightAt(x, z) * 0.3 + T.eye.prone, ez); let s = 0; for (let tx = -150; tx <= 180; tx += 30) { p.set(tx, heightAt(tx, roadZ(tx)) + 0.7, roadZ(tx)); _b.copy(p).sub(eye); const L = _b.length(); _b.multiplyScalar(1 / L); if (raycastTerrain(eye, _b, L - 2) < 0) s += 1; } s -= Math.abs(x) * 0.02; if (s > best.s) best = { x, z, s }; } return best; }
  aimPoint(e, out) { const b = e.human?.rig?.bones || e.rig?.bones, n = b?.upperChest || b?.chest; if (n) { n.updateWorldMatrix(true, false); return n.getWorldPosition(out); } return out.copy(e.pos).setY(e.pos.y + 1.15); }
  alive() { const E = this.ctx.enemies; if (E?.list?.length) return E.list.filter((e) => e.alive); if (!this.dummy) this.makeDummies(); return this.dummy.filter((d) => d.alive); }
  makeDummies() { // stand-in targets when the enemies module is missing: a few still, a few walking
    const ctx = this.ctx; this.dummy = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 1.3, 6, 12), new THREE.MeshStandardMaterial({ color: 0x5b5138 })); m.castShadow = true; ctx.scene.add(m); const d = { id: 'dummy' + i, alive: true, pos: new THREE.Vector3(-60 + i * 26, 0, 0), v: i % 2 ? 0 : (i - 3) * 0.9, mesh: m, dummy: true }; d.off = ctx.hit.add({ name: 'dummy', noCollide: true, raycast: (o, dir, max) => { if (!d.alive) return null; const cx = d.pos.x - o.x, cz = d.pos.z - o.z, L = Math.hypot(dir.x, dir.z), t = (cx * dir.x + cz * dir.z) / (L * L), dx = o.x + dir.x * t - d.pos.x, dz = o.z + dir.z * t - d.pos.z, y = o.y + dir.y * t; if (t < 0 || t > max || Math.hypot(dx, dz) > 0.24 || y < d.pos.y || y > d.pos.y + 1.8) return null; return { t, point: new THREE.Vector3(o.x + dir.x * t, y, o.z + dir.z * t), normal: new THREE.Vector3(-dir.x, 0, -dir.z).normalize(), surface: 'cloth', owner: d, part: 'torso', onHit: () => { d.alive = false; m.rotation.z = 1.5; m.position.y -= 0.7; ctx.events.emit('enemies:remaining', { n: this.dummy.filter((q) => q.alive).length }); } }; } }); return d; }); ctx.events.emit('enemies:remaining', { n: 6 }); }
  tick(dt) {
    const { ctx, c } = this, P = ctx.player, I = ctx.input; this.t += dt; this.time += dt; if (this.done) return; if (this.dummy) for (const d of this.dummy) if (d.alive) { d.pos.x += d.v * dt; if (Math.abs(d.pos.x) > 110) d.v *= -1; d.pos.z = roadZ(d.pos.x) + 5; d.pos.y = heightAt(d.pos.x, d.pos.z); d.mesh.position.set(d.pos.x, d.pos.y + 0.89, d.pos.z); }
    for (const e of this.dummy || ctx.enemies?.list || []) if (e.alive) { const k = this.track.get(e) || { p: new THREE.Vector3(), v: new THREE.Vector3(), n: 0 }; this.aimPoint(e, _a); if (k.n++) { _b.copy(_a).sub(k.p).multiplyScalar(1 / dt); if (_b.length() < 25) k.v.lerp(_b, 1 - Math.exp(-dt / 0.22)); } k.p.copy(_a); this.track.set(e, k); }
    if (this.shot && this.shot.bullet?.dead && !this.shot.closed) { this.shot.closed = true; const s = this.shot; this.log.push({ t: +s.t.toFixed(1), range: Math.round(s.range), speed: +s.speed.toFixed(1), dial: s.dial, target: s.target, hits: s.hits, left: ctx.enemies?.remaining ?? this.alive().length, bodies: s.hits.some((h) => /cloth|body/.test(h)) }); }
    if (this.st === 'walk') {
      this.spot ||= this.findSpot(); const dx = this.spot.x - P.pos.x, dz = this.spot.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 0.6) { this.key('KeyW', false); this.go('prone'); return; }
      this.steer(Math.atan2(dx, dz), -0.04, dt, 4); this.key('KeyW', true); return;
    }
    if (this.st === 'prone') { this.steer(Math.PI, -0.12, dt, 3); if (this.t > 0.4 && P.controller.want !== 'prone') this.tap('KeyC'); if (P.stance === 'prone' && P.controller.lock <= 0) this.go('scope'); return; }
    if (this.st === 'refill') { this.refill(dt); return; } if (this.st === 'hunt' || this.st === 'move' || this.st === 'close') { this.hunt(dt); return; }
    if (!c.weapon.sniper && !this.dummy) { if (!c.arsenal.swap) { if (c.wantAim) this.click(2); this.tap('Digit1'); } return; }
    if (this.st === 'scope') { if (!c.wantAim) this.click(2); if (c.scoped >= 1) this.go('pick'); return; }
    if (!c.wantAim && this.t > 0.5) { this.click(2); return; }
    const left = this.alive(); if (!left.length) { if (this.t > 1) { this.done = true; I.keys.clear(); this.click(2); } return; }
    if (c.rounds === 0 && c.weapon.reserve === 0 && c.state === 'ready') { if (c.wantAim) this.click(2); this.route = null; this.go('refill'); return; } if (c.rounds === 0 && c.state === 'ready') { this.tap('KeyR'); this.key('ShiftLeft', false); return; } if (c.state === 'reload') return;
    if (this.st === 'pick') {
      this.key('ShiftLeft', false); let best = null, bs = 1e9; for (const e of left) { const k = this.track.get(e); if (!k || (this.skip.get(e) || 0) > this.time || !this.sees(k.p)) continue; const h = this.blocked(e, k.p); const yaw = Math.atan2(k.p.x - P.eye.x, k.p.z - P.eye.z), s = Math.abs(angDiff(yaw, P.yaw)) * 30 + k.v.length() * 1.6 + (h ? 14 : 0) + k.p.distanceTo(P.eye) * 0.004; if (s < bs) { bs = s; best = { e, blocked: h }; } }
      if (!best) { if (this.t > 1) this.skip.clear(); this.idle += dt; if (this.idle > (this.moves ? 1.5 : 5) && ctx.nav && !this.dummy) { this.idle = 0; if (c.wantAim) this.click(2); this.go('hunt'); } return; } this.idle = 0; if (this.moves && best.e.pos.distanceTo(P.pos) < 28) { if (c.wantAim) this.click(2); this.tgt = best.e; this.go('close'); return; } this.tgt = best.e; this.block = best.blocked; this.settle = 0; this.go('aim'); return;
    }
    if (this.st === 'aim') {
      const e = this.tgt, k = this.track.get(e); if (!e.alive || !k) { this.go('pick'); return; } if (this.t > 11) { this.skip.set(e, this.time + 8); this.go('pick'); return; }
      const aim = _a.copy(k.p); let v = k.v; if (this.block) { const tr = this.block; aim.copy(tr.point); v = tr.vel || _w.set(0, 0, 0); if (((this.t * 3) | 0) !== this.bt) { this.bt = (this.t * 3) | 0; const h = this.blocked(e, k.p); this.block = h; } }
      const R0 = aim.distanceTo(P.eye); if (c.fov > 3.2 || c.fov < 1.6) { if (((this.time * 9) | 0) !== this.zt) { this.zt = (this.time * 9) | 0; I.wheel += c.fov > 3.2 ? -1 : 1; } }
      // range from the readout once the crosshair is on or near the target, otherwise a guess
      const R = c.range && Math.abs(c.range - R0) < 45 ? c.range : R0, tof = c.card.time(R); aim.addScaledVector(v, tof + 0.02); const Rl = aim.distanceTo(P.eye);
      const want = c.card.mils(Rl), dial = Math.round(want * 10) / 10, off = dial - c.elevationMils; if (Math.abs(off) > 0.45) { this.key('KeyE', off > 0); this.key('KeyQ', off < 0); } else { this.key('KeyE', false); this.key('KeyQ', false); if (Math.abs(off) > 0.05 && ((this.time * 8) | 0) !== this.et) { this.et = (this.time * 8) | 0; this.tap(off > 0 ? 'KeyE' : 'KeyQ'); } }
      const yaw = Math.atan2(aim.x - P.eye.x, aim.z - P.eye.z); ctx.wind.at(_b.copy(P.eye).lerp(aim, 0.5), _w, 6); const cross = -_w.x * Math.cos(yaw) + _w.z * Math.sin(yaw), drift = flyTo(Rl, c.card.zeroAngle, { wind: cross })?.z || 0;
      const wy = yaw + drift / Rl, wp = Math.atan2(aim.y - P.eye.y, Math.hypot(aim.x - P.eye.x, aim.z - P.eye.z)) + (want - c.elevationMils) / 1000;
      if (this.t > dt * 1.5) { const f = 1 - Math.exp(-dt / 0.2); this.wx += (clamp(angDiff(wy, this.py) / dt, -0.1, 0.1) - this.wx) * f; this.wv += (clamp((wp - this.pp) / dt, -0.1, 0.1) - this.wv) * f; } else this.wx = this.wv = 0; this.py = wy; this.pp = wp; const ahead = 1 / 8 + 0.053; this.steer(wy + this.wx * ahead, wp + this.wv * ahead, dt, 8);
      const err = Math.hypot(angDiff(wy, c.view.yaw), wp - c.view.pitch) * Rl, tol = this.block ? 0.35 : 0.10 + v.length() * 0.012 + clamp((this.t - 2.5) * 0.02, 0, 0.1); const near = err < 1.2 && Math.abs(off) < 0.25; if (near && !P.physio.holding && P.physio.debt < 0.4) this.key('ShiftLeft', true); if (P.physio.strain > 0) this.key('ShiftLeft', false);
      this.settle = err < tol ? this.settle + dt : 0; if (this.settle > 0.09 && near && c.state === 'ready' && c.scoped >= 1) { this.shot = { t: this.time, range: Rl, speed: v.length(), dial: c.elevationMils, target: (e.id ?? '?') + (this.block ? ' via ' + this.block.part : ''), hits: [], bullet: null }; this.shots++; this.click(0); this.go('watch'); this.key('KeyE', false); this.key('KeyQ', false); }
      return;
    }
    if (this.st === 'watch') { if (this.t > 0.7) this.key('ShiftLeft', false); if (this.t > 0.9 && c.state === 'ready') this.go('pick'); }
  }
  /** Nobody in sight: pick a place that sees one of them and go there on foot. */
  hunt(dt) {
    const { ctx, c } = this, P = ctx.player, I = ctx.input, S = ctx.solids, left = this.alive(); this.key('ShiftLeft', false); if (!left.length) { this.key('KeyW', false); this.key('KeyF', false); this.go('pick'); return; } if (P.dead) return;
    if (c.rounds <= 1 && c.state === 'ready' && c.weapon.mag < 4) this.tap('KeyR');
    if (this.st === 'hunt') {
      if (c.wantAim) { if (this.t > 0.5) { this.click(2); this.t = 0; } return; } if (P.stance === 'prone') { if (P.controller.want === 'prone') this.tap('KeyC'); return; }
      const near = left.filter((e) => (this.skip.get(e) || 0) < this.time).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos)); const e = near[0] || left[0]; this.tgt = e; const eye = new THREE.Vector3(), ch = new THREE.Vector3(); this.aimPoint(e, ch); let best = null, bs = 1e9; const tries = this.moves % 3;
      for (const r of tries === 0 ? [95, 65, 130] : tries === 1 ? [45, 30, 65] : [22, 14, 9]) for (let k = 0; k < 20; k++) { const a = k * Math.PI / 10 + r, x = e.pos.x + Math.cos(a) * r, z = e.pos.z + Math.sin(a) * r; if (!ctx.nav.free(x, z)) continue; eye.set(x, heightAt(x, z) + T.eye.kneel, z); if (!S.clear(eye, ch)) continue; let seen = 0; for (const o of left) if (o !== e && o.pos.distanceTo(eye) < 140 && S.clear(eye, this.aimPoint(o, _w))) seen++; const s = Math.hypot(x - P.pos.x, z - P.pos.z) + seen * 14 + r * 0.1; if (s < bs) { bs = s; best = { x, z }; } }
      const goal = best || { x: e.pos.x, z: e.pos.z }; this.moves++; let from = P.pos, pre = []; if (P.pos.z > -150 && goal.z < -200) { let k = 0, bd = 1e9; TRAIL.forEach((q, i) => { const d = Math.hypot(q[0] - P.pos.x, q[1] - P.pos.z); if (d < bd && q[1] < P.pos.z + 12) { bd = d; k = i; } }); pre = TRAIL.slice(k).map((q) => ({ x: q[0], z: q[1] })); from = pre[pre.length - 1]; }
      const path = ctx.nav.path(from, goal); if (!path) { this.skip.set(e, this.time + 25); this.t = 0; return; } this.route = [...pre, ...path]; this.last = P.pos.clone(); this.stuck = 0; this.look = 0; this.go('move'); return;
    }
    if (this.st === 'move') {
      const w = this.route[0]; if (!w) { this.key('KeyW', false); this.go(best28(this, left) ? 'close' : 'scope'); return; } const dx = w.x - P.pos.x, dz = w.z - P.pos.z, d = Math.hypot(dx, dz); if (d < 1.1) { this.route.shift(); return; }
      this.steer(Math.atan2(dx, dz), -0.03, dt, 6); this.key('KeyW', Math.abs(angDiff(Math.atan2(dx, dz), P.yaw)) < 0.9); if (P.stamina > 0.5 || (P.stamina > 0.05 && this.running)) { this.running = true; this.key('ShiftLeft', true); } else this.running = false;
      this.stuck += dt; if (this.stuck > 1.6) { this.stuck = 0; if (this.last.distanceTo(P.pos) < 0.7) { this.tap('Space'); this.jam = (this.jam || 0) + 1; if (this.jam > 4) { this.jam = 0; this.key('KeyW', false); this.go('hunt'); } } else this.jam = 0; this.last.copy(P.pos); }
      this.look -= dt; if (this.look <= 0) { this.look = 0.35; for (const e of left) { const dd = e.pos.distanceTo(P.pos); if (dd < (this.route.length > 3 ? 70 : 130) && this.sees(this.aimPoint(e, _w)) && ctx.hit && !this.blocked(e, _w.clone())) { this.key('KeyW', false); this.key('ShiftLeft', false); this.tgt = e; this.go(dd < 28 ? 'close' : 'scope'); break; } } } return;
    }
    // close: automatic rifle at the shoulder, put the dot on him and hold short bursts
    const hold = (k) => { if (k) I.buttons.add(0); else I.buttons.delete(0); }; if (c.weapon.sniper && c.arsenal.slots[1] && !c.arsenal.swap && c.arsenal.slots[1].rounds + c.arsenal.slots[1].reserve > 0) this.tap('Digit4'); const e = this.tgt; if (!e?.alive) hold(false); if (!e?.alive || this.t > 9) { this.key('KeyF', false); const n = best28(this, left); if (n && this.t <= 9) { this.tgt = n; this.t = 0; } else this.go(e?.alive ? 'hunt' : 'move'); return; }
    this.key('KeyF', true); this.aimPoint(e, _a); const k = this.track.get(e); if (k) _a.addScaledVector(k.v, _a.distanceTo(P.eye) / 800); const o = ctx.camera.position, L = Math.hypot(_a.x - o.x, _a.z - o.z), yaw = Math.atan2(_a.x - o.x, _a.z - o.z), pit = Math.atan2(_a.y - o.y, L); this.steer(yaw, pit, dt, 14); const cd = _b.set(0, 0, -1).applyQuaternion(ctx.camera.quaternion), err = Math.hypot(angDiff(yaw, Math.atan2(cd.x, cd.z)), pit - Math.asin(cd.y)) * L;
    if (!this.sees(_a)) { this.key('KeyW', L > 2 && this.t > 1.2); if (this.t > 3) { this.key('KeyW', false); this.key('KeyF', false); this.go('hunt'); } return; } this.key('KeyW', false);
    if (c.rounds === 0) { hold(false); if (c.state === 'ready') this.tap('KeyR'); return; } if (err > 0.45) hold(false); if (err < 0.2 && c.state === 'ready' && c.view.shoulder > 0.8 && this.t > 0.25) { if (c.weapon.mode === 'auto') { if (!I.buttons.has(0)) { this.shots++; this.click(0); this.shot = null; } hold(true); return; } this.shot = { t: this.time, range: L, speed: k?.v.length() || 0, dial: 'dot', target: e.id ?? '?', hits: [], bullet: null }; this.shots++; this.click(0); }
  }
  /** Out of ammunition: walk to the nearest crate and press E. */
  refill(dt) {
    const { ctx, c } = this, P = ctx.player; const it = (ctx.items?.caches || []).filter((q) => q.state === 'ok' && !(q.ready > ctx.items.time)).sort((a, b) => a.pos.distanceTo(P.pos) - b.pos.distanceTo(P.pos))[0]; if (!it) { c.arsenal.refill(); this.log.push({ t: this.time, note: 'no crates in this build, refilled directly' }); this.go(P.pos.z > -20 ? 'walk' : 'hunt'); return; }
    if (P.stance === 'prone') { if (P.controller.want === 'prone') this.tap('KeyC'); return; } if (!this.route || !this.route.length) { if (P.pos.distanceTo(it.pos) < 1.9) { this.key('KeyW', false); this.key('ShiftLeft', false); if (this.t > 0.3) { this.tap('KeyE'); this.t = 0; } if (c.weapon.reserve > 0) this.go(P.pos.z > -20 ? 'walk' : 'hunt'); return; } this.route = ctx.nav.path(P.pos, it.pos) || [{ x: it.pos.x, z: it.pos.z }]; }
    const w = this.route[0], dx = w.x - P.pos.x, dz = w.z - P.pos.z; if (Math.hypot(dx, dz) < 0.9) { this.route.shift(); return; } this.steer(Math.atan2(dx, dz), -0.03, dt, 6); this.key('KeyW', true); if (this.t > 60) { c.arsenal.refill(); this.go('hunt'); }
  }
  /** what stands between the muzzle and the target (a truck), or null */
  blocked(e, p) { const o = this.ctx.player.eye; _b.copy(p).sub(o); const L = _b.length(); _b.multiplyScalar(1 / L); const h = this.ctx.hit.cast(o, _b, L + 0.5, 'range'); if (!h || h.owner === e || h.owner?.id === e.id && h.surface === 'cloth' || h.t > L - 0.6 || h.surface === 'glass') return null; const t = h.owner; return { point: t?.fuelPoint ? t.fuelPoint(new THREE.Vector3()) : h.point.clone(), part: h.part || h.surface, vel: t?.vel || (t?.speed ? new THREE.Vector3(0, 0, 1).applyQuaternion(t.root.quaternion).multiplyScalar(t.speed) : null) }; }
  summary() { const L = this.log, n = L.length; return { state: this.st, done: this.done, time: +this.time.toFixed(1), shots: this.shots, onBody: L.filter((s) => s.bodies).length, remaining: this.ctx.enemies?.remaining ?? this.alive().length, last: L.slice(-6), n }; }
}
function best28(b, left) { return left.find((e) => e.pos.distanceTo(b.ctx.player.pos) < 28 && b.sees(b.aimPoint(e, _w))) || null; }
void damp;
