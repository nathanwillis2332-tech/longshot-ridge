// Rockets, hand grenades and the one function every explosion in the game goes through.
import { packMesh, bare } from '../soldiers/charge.js';
import * as THREE from 'three';
import { T } from './tuning.js';
import { AMMO } from '../core/ammo.js';
import { heightAt, surfaceAt } from '../world/height.js';
import { clamp, noise2, smoothstep } from '../core/noise.js';
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), _a = V(), _b = V(), _d = V(), _p = V(), Z = V(0, 0, 1), _q = new THREE.Quaternion();
const SND = { he: 'explosionHE', frag: 'explosionFrag', fuel: 'explosion', ammo: 'explosionFrag' };
/** 1 near the centre, 0.5 at the lethal radius, 0 at the outer radius. */
export const blastK = (d, a) => (d <= a.radius ? 1 - 0.5 * (d / a.radius) ** 2 : Math.max(0, 0.5 * (1 - (d - a.radius) / (a.blastR - a.radius)) ** 1.7));
const mesh = (ctx, name, make) => { let m = null; try { m = ctx.humans?.weapon?.(name); } catch {} let n = 0; m?.traverse?.((o) => { if (o.isMesh) { n++; o.castShadow = true; } }); return n ? m : make(); };
const mat = () => new THREE.MeshStandardMaterial({ color: 0x3a3e2b, roughness: 0.7 });
const cylZ = (g, r0, r1, l, z, m) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, l, 16), m); o.rotation.x = Math.PI / 2; o.position.z = z; o.castShadow = true; g.add(o); };
export const makeRocket = (ctx) => mesh(ctx, 'rocket', () => { const g = new THREE.Group(), m = mat(); cylZ(g, 0.042, 0.010, 0.16, 0.14, m); cylZ(g, 0.022, 0.042, 0.10, 0.01, m); cylZ(g, 0.013, 0.013, 0.34, -0.2, m); return g; });
export const makeFrag = (ctx) => mesh(ctx, 'frag', () => { const g = new THREE.Group(), m = mat(), b = new THREE.Mesh(new THREE.SphereGeometry(0.032, 18, 14), m); b.scale.y = 1.2; b.castShadow = true; g.add(b); const n = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.03, 12), m); n.position.y = 0.045; g.add(n); const l = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.055, 0.004), m); l.name = 'Lever'; l.position.set(0, 0.03, 0.024); g.add(l); const p = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0016, 6, 16), m); p.name = 'Pin'; p.position.set(0.022, 0.05, 0); g.add(p); return g; });

export class Explosives {
  constructor(ctx, combat, rng) { this.ctx = ctx; this.c = combat; this.rng = rng; this.rockets = []; this.lobs = []; this.frags = []; this.queue = []; this.log = []; }
  clear() { for (const r of this.rockets) { r.mesh.removeFromParent(); r.trail?.end?.(); r.loop?.stop?.(); } this.rockets.length = 0; for (const g of this.lobs) { g.mesh.removeFromParent(); g.trail?.end?.(); } this.lobs.length = 0; for (const f of this.frags) this._free(f); this.frags.length = 0; this.queue.length = 0; }
  // ------------------------------------------------------------------ rocket
  launch({ pos, dir, back, shooter }) {
    const ctx = this.ctx, a = AMMO.rocket, m = makeRocket(ctx); m.position.copy(pos); ctx.scene.add(m); const r = { pos: pos.clone(), from: pos.clone(), dir: dir.clone(), vel: dir.clone().multiplyScalar(a.v), t: 0, mesh: m, shooter, seed: this.rng() * 100, roll: 0, trail: ctx.fx?.rocketTrail?.({ pos, vel: dir }) || ctx.fx?.trail?.({ pos }) || null, loop: ctx.audio?.loop?.('rocketFly', { obj: m, gain: 0.9 }) }; this.rockets.push(r);
    // what comes out of the back end
    const bd = _d.copy(dir).negate().clone(), bp = back?.clone() || pos.clone().addScaledVector(dir, -1.1); if (ctx.fx?.backblast) ctx.fx.backblast({ pos: bp, dir: bd }); else ctx.fx?.dust?.({ pos: bp, vel: bd.clone().multiplyScalar(5), size: 1.6, amount: 1 });
    const R = T.rocket.backCone, near = (p) => { _a.copy(p).sub(bp); const d = _a.length(); return d < R && _a.dot(bd) > d * 0.55 ? 1 - d / R : 0; }; for (const f of ctx.enemies?.list || []) if (f.alive && f !== shooter) { const k = near(_b.copy(f.pos).setY(f.pos.y + 1)); if (k > 0) this._hurt(f, T.rocket.backDmg * (0.6 + k) * 1.4, bp, 'rocket', k * 0.4); }
    const wall = ctx.solids?.raycast(bp, bd, 2.2, true)?.[0]; if (wall && shooter === 'player') { ctx.player.damage?.({ amount: 26 * (1.2 - wall.t / 2.2), from: bp, part: 'torso', dir: dir.clone().negate() }); ctx.player.camera.shake = 1; } return r;
  }
  /** 40 mm: a slow, spinning round in a high arc. It arms after some metres; closer than that it is only a hard knock. */
  lob({ pos, dir, shooter }) {
    const ctx = this.ctx, a = AMMO['40mm']; let m = null; try { m = ctx.humans?.weapon?.('round40'); } catch {} m ||= makeFrag(ctx); m.traverse?.((o) => { if (o.isMesh) o.castShadow = true; }); m.position.copy(pos); ctx.scene.add(m);
    const g = { pos: pos.clone(), from: pos.clone(), vel: dir.clone().multiplyScalar(a.v * (1 + 0.004 * this.rng.gauss())), t: 0, roll: 0, mesh: m, shooter, trail: ctx.fx?.trail?.({ pos: pos.clone(), vel: dir.clone().multiplyScalar(a.v) }) || null }; this.lobs.push(g); return g;
  }
  _lob(g, dt) {
    const ctx = this.ctx, a = AMMO['40mm'], G = T.grenade; g.t += dt; const sp = g.vel.length(); g.vel.multiplyScalar(1 - G.drag * sp * dt); g.vel.y -= 9.81 * dt; const w = ctx.wind?.at?.(g.pos, _p, 5); if (w) g.vel.addScaledVector(w, dt * 0.05);
    _a.copy(g.pos); g.pos.addScaledVector(g.vel, dt); _d.subVectors(g.pos, _a); const len = _d.length(); _d.multiplyScalar(1 / len); let hit = null; for (const h of ctx.hit.castAll(_a, _d, len + 0.06, 'bullet')) { if ((h.owner === ctx.player && g.shooter === 'player') || h.owner === g.shooter || h.surface === 'glass' || h.surface === 'foliage') continue; hit = h; break; }
    if (hit) { g.pos.copy(hit.point).addScaledVector(_d, -0.08); if (hit.point.distanceTo(g.from) < a.arm) { if (hit.owner?.alive && typeof hit.onHit === 'function') hit.onHit({ hit, dir: _d.clone(), velocity: g.vel.clone(), speed: sp, energy: 0.5 * a.mass * sp * sp, shooter: g.shooter, ammo: '9mm', dud: true, damageScale: 1.6 }); ctx.fx?.impact?.({ point: hit.point, normal: hit.normal, dir: _d.clone(), surface: hit.surface, energy: 0.7, hit }); ctx.audio?.play?.('impactMetal', { pos: hit.point.clone(), gain: 0.6 }); this.c.props?.rocketDud?.(g.mesh, g.pos, _d.clone().multiplyScalar(0.5), hit.normal); if (g.shooter === 'player') ctx.events.emit('grenade:dud', { pos: g.pos.clone() }); return 'dud'; } this.explode({ pos: g.pos.clone(), ammo: '40mm', shooter: g.shooter, normal: hit.normal?.clone(), hit }); return 'done'; }
    if (g.t > G.life || g.pos.y < heightAt(g.pos.x, g.pos.z) - 1) { this.explode({ pos: g.pos.clone(), ammo: '40mm', shooter: g.shooter }); return 'done'; }
    g.roll += dt * G.spin; g.mesh.position.copy(g.pos); g.mesh.quaternion.setFromUnitVectors(Z, _d.copy(g.vel).normalize()).multiply(_q.setFromAxisAngle(Z, g.roll)); g.trail?.update?.(g.pos, g.vel); return null;
  }
  /** How far above the straight line (radians) a rocket or a 40 mm round must leave to come down on a point `range` metres away along a line that climbs at `slope` radians. */
  loft(kind, range, slope = 0) {
    const nade = kind === '40mm', a = AMMO[kind], R = clamp(range, 5, nade ? 480 : 900), tx = R * Math.cos(slope), ty = R * Math.sin(slope); let up = nade ? 0.05 : 0.01;
    const miss = (e) => { let x = 0, y = 0, vx = a.v * Math.cos(slope + e), vy = a.v * Math.sin(slope + e), t = 0; const h = 1 / 90; while (x < tx && t < 12) { const sp = Math.hypot(vx, vy); if (nade) { const k = 1 - T.grenade.drag * sp * h; vx *= k; vy = vy * k - 9.81 * h; } else { const b = t < a.boost ? (a.vmax - a.v) / a.boost : -0.00022 * sp * sp; vx += vx / sp * b * h; vy += vy / sp * b * h - 9.81 * T.rocket.grav * h; } x += vx * h; y += vy * h; t += h; if (vx < 1) break; } return y - (x - tx) * (vy / Math.max(1, vx)) - ty; };
    let lo = -0.02, hi = nade ? Math.max(0.05, 0.76 - slope) : 0.35; if (miss(hi) < 0) return hi; for (let i = 0; i < 18; i++) { up = (lo + hi) / 2; if (miss(up) < 0) lo = up; else hi = up; } return up;
  }
  _fly(r, dt) {
    const ctx = this.ctx, a = AMMO.rocket; r.t += dt; const boost = r.t < a.boost, sp = r.vel.length(), acc = boost ? (a.vmax - a.v) / a.boost : -0.00022 * sp * sp; const easy = r.shooter === 'player' && this.c.help?.on ? 0.15 : 1, w = T.rocket.wobble * (1 - Math.exp(-r.t * 6)) * easy; /* with the aim help on the player's rocket hardly wanders */ _d.copy(r.vel).normalize(); _a.crossVectors(_d, V(0, 1, 0)).normalize(); _b.crossVectors(_a, _d);
    r.vel.addScaledVector(_d, acc * dt).addScaledVector(_a, sp * w * noise2(r.t * 5, r.seed, 3) * dt * 9).addScaledVector(_b, sp * w * noise2(r.t * 5.6, r.seed + 9, 4) * dt * 9); r.vel.y -= 9.81 * T.rocket.grav * dt; const wind = ctx.wind?.at?.(r.pos, _p, 4); if (wind) r.vel.addScaledVector(wind, dt * (boost ? -0.25 : 0.12) * easy); // weathercocks into the wind while it burns
    _a.copy(r.pos); r.pos.addScaledVector(r.vel, dt); _d.subVectors(r.pos, _a); const len = _d.length(); _d.multiplyScalar(1 / len); let hit = null; for (const h of ctx.hit.castAll(_a, _d, len + 0.1, 'bullet')) { if (h.owner === ctx.player && r.shooter === 'player') continue; if (h.owner === r.shooter || h.surface === 'glass' || h.surface === 'foliage') continue; hit = h; break; }
    if (hit) { const far = hit.point.distanceTo(r.from); r.pos.copy(hit.point).addScaledVector(_d, -0.12); if (far < T.rocket.arm) { ctx.fx?.impact?.({ point: hit.point, normal: hit.normal, dir: _d.clone(), surface: hit.surface, energy: 1.2, hit }); ctx.audio?.play?.('impactMetal', { pos: hit.point.clone(), gain: 0.8 }); this.c.props?.rocketDud?.(r.mesh, r.pos, _d.clone(), hit.normal); return 'dud'; } this.explode({ pos: r.pos.clone(), ammo: 'rocket', shooter: r.shooter, normal: hit.normal?.clone(), hit }); return 'done'; }
    if (r.t > T.rocket.life || r.pos.y < heightAt(r.pos.x, r.pos.z) - 1) { this.explode({ pos: r.pos.clone(), ammo: 'rocket', shooter: r.shooter }); return 'done'; }
    r.roll += dt * 14; r.mesh.position.copy(r.pos); r.mesh.quaternion.setFromUnitVectors(Z, _d.copy(r.vel).normalize()).multiply(_q.setFromAxisAngle(Z, r.roll)); r.trail?.update?.(r.pos, r.vel, boost);
    if (!r.near && ctx.player && r.shooter !== 'player' && r.pos.distanceTo(ctx.player.eye) < 9) { r.near = true; ctx.events.emit('player:suppress', { dist: 1.5, amount: 0.9 }); } return null;
  }
  // ------------------------------------------------------------------ grenade
  /** The runner's pack (soldiers/charge.js): heavier, hardly bounces, a longer fuse. */
  throwPack({ pos, vel, shooter = null, cooked = 0 }) { const g = packMesh(), f = this.throwFrag({ pos, vel, shooter, cooked, mesh: g }); f.ammo = 'charge'; f.t = AMMO.charge.fuse - cooked; f.lamp = g.getObjectByName('Lamp'); bare(this.ctx, pos); return f; }
  throwFrag({ pos, vel, shooter = 'player', cooked = 0, mesh: m }) {
    const ctx = this.ctx, P = ctx.physics, g = m || makeFrag(ctx); g.removeFromParent(); g.position.copy(pos); ctx.scene.add(g); for (const n of ['Pin', 'Lever']) { const o = g.getObjectByName(n); if (o) o.visible = false; }
    const f = { mesh: g, t: AMMO.frag.fuse - cooked, vel: vel.clone(), shooter, bounces: 0, age: 0, pos: pos.clone() }; if (P?.addBody) f.body = P.addBody({ shape: P.sphere(T.frag.radius), layer: P.LAYER.DEBRIS, pos, vel, angVel: V(this.rng.range(-12, 12), this.rng.range(-6, 6), this.rng.range(-14, 4)), mass: AMMO.frag.mass, friction: 0.9, restitution: 0.3, linDamp: 0.08, angDamp: 2.5, ccd: true, mesh: g }); this.frags.push(f); return f;
  }
  _free(f) { if (f.body) this.ctx.physics.remove(f.body); f.mesh.removeFromParent(); }
  // ------------------------------------------------------------------ frame
  update(dt) {
    for (let i = this.rockets.length - 1; i >= 0; i--) { const r = this.rockets[i], e = this._fly(r, dt); if (e) { if (e !== 'dud' || !this.c.props?.rocketDud) r.mesh.removeFromParent(); r.trail?.end?.(); r.loop?.stop?.(); this.rockets.splice(i, 1); } }
    for (let i = this.lobs.length - 1; i >= 0; i--) { const g = this.lobs[i], e = this._lob(g, dt); if (e) { if (e !== 'dud' || !this.c.props?.rocketDud) g.mesh.removeFromParent(); g.trail?.end?.(); this.lobs.splice(i, 1); } }
    const bi = this.ctx.physics?.bi; for (let i = this.frags.length - 1; i >= 0; i--) {
      const f = this.frags[i]; f.age += dt; f.t -= dt; f.pos.copy(f.mesh.position); if (f.body && bi) { const v = bi.GetLinearVelocity(f.body.GetID()), x = v.GetX(), y = v.GetY(), z = v.GetZ(), dv = Math.hypot(x - f.vel.x, y - f.vel.y + 9.81 * dt, z - f.vel.z); f.vel.set(x, y, z); if (dv > 0.8 && f.age > 0.05 && f.bounces < 6) { f.bounces++; this.ctx.audio?.play?.('fragBounce', { pos: f.pos.clone(), gain: clamp(dv / 7, 0.15, 0.9) }); this.ctx.fx?.footPuff?.({ pos: f.pos.clone(), speed: Math.min(3, dv * 0.5), surface: surfaceAt(f.pos.x, f.pos.z) }); } const g = heightAt(f.pos.x, f.pos.z); if (f.pos.y < g - 0.25 && !(this.ctx.solids && this.ctx.solids.floorAt(f.pos.x, f.pos.z, f.pos.y + 1) > g + 0.5)) bi.SetPosition(f.body.GetID(), this.ctx.physics.setR(f.pos.setY(g + 0.05)), this.ctx.physics.Jolt.EActivation_Activate); }
      if (f.t <= 0) { this.frags.splice(i, 1); this._free(f); this.explode({ pos: f.pos.clone().setY(f.pos.y + 0.03), ammo: f.ammo || 'frag', shooter: f.shooter, vel: f.vel }); } else if (f.lamp) { const q = Math.floor(f.t * (f.t < 1.5 ? 9 : 4.5)); if (q !== f.q) { f.q = q; f.lamp.visible = !(q & 1); if (q & 1) this.ctx.audio?.play?.('click', { pos: f.pos.clone(), gain: 1.6, pitch: 2.6 }); } }
    }
    for (let i = this.queue.length - 1; i >= 0; i--) if ((this.queue[i].t -= dt) <= 0) this.queue.splice(i, 1)[0].f();
  }
  // ------------------------------------------------------------------ explosion
  _hurt(f, dmg, from, ammo, k, size = 1, truck = null) {
    const dir = V().subVectors(f.pos, from).setY(0); if (dir.lengthSq() < 1e-4) dir.set(1, 0, 0); dir.normalize(); const o = { amount: dmg, dmg, ammo, k, size, truck, from: from.clone(), pos: from.clone(), center: from.clone(), dir, part: 'torso', cause: 'explosion' };
    if (typeof f.blast === 'function') f.blast(o); else if (typeof f.damage === 'function') f.damage(o); else if (f.alive && dmg > 70) { const a = AMMO[ammo]; f.down?.('explosion', { dir, blast: { center: from.clone(), radius: a.blastR, strength: a.blast }, force: 0.4, part: 'torso', bone: 'chest', ammo }); } else if (f.alive) f.suppressed?.(1);
  }
  /** Share of a standing body the blast can see from its centre, 0..1. */
  _exposure(pos, p, h) { const S = this.ctx.solids; let n = 0; for (const y of [0.15, 0.55, 0.92]) { _b.copy(p); _b.y += h * y; if (!S || S.clear(pos, _b)) n++; } return n / 3; }
  /** {pos, ammo:'rocket'|'frag'|'fuel'|'ammobox', shooter, normal, vel, hit, size, truck} */
  explode({ pos, ammo = 'rocket', shooter = null, normal = null, vel = null, hit = null, size = 1, truck = null, who = 0 }) {
    if (ammo === 'charge') bare(this.ctx, pos); const ctx = this.ctx, a = AMMO[ammo] || AMMO.fuel, P = ctx.player, c = V().copy(pos); if (normal) c.addScaledVector(normal, 0.25); c.y = Math.max(c.y, heightAt(c.x, c.z) + 0.2); const E = { ammo, killed: 0, at: c.clone(), shooter, who, t: ctx.time, n: 0 }; this.log.push(E); if (this.log.length > 30) this.log.shift();
    ctx.fx?.explosion?.({ pos: V().copy(pos), vel: vel?.clone?.() || null, kind: a.kind, size, normal, surface: hit?.surface, hard: !!(hit?.owner?.isTruck || hit?.owner?.truck?.isTruck) }); ctx.audio?.play?.(SND[a.kind] || 'explosion', { pos: c.clone(), gain: 1 });
    // people
    const was = ctx.enemies?.remaining; for (const f of ctx.enemies?.list || []) { if (!f.alive || !f.pos) continue; const d = Math.max(0, _a.copy(f.pos).setY(f.pos.y + 0.9).distanceTo(c) - 0.3); if (d > a.blastR) continue; const e = d < 0.8 ? 1 : this._exposure(c, f.pos, f.S?.stance === 'prone' ? 0.45 : 1.65); const k = blastK(d, a) * e; if (k > 0.015) this._hurt(f, a.dmg * k * (hit?.owner === f ? 2 : 1), c, ammo, k, size, truck); else if (d < a.blastR) f.suppressed?.(2); } E.killed = was != null ? was - ctx.enemies.remaining : 0;
    if (P && !P.dead) {
      const d = Math.max(0, _a.copy(P.eye).setY(P.pos.y + P.eyeH * 0.6).distanceTo(c) - 0.3); if (d < a.blastR) { const mortal = ammo === 'fuel' && d < (truck ? 4.2 : 2.8), prone = P.stance === 'prone' ? 0.55 : P.stance === 'stand' ? 1 : 0.85, k = blastK(d, a) * this._exposure(c, P.pos, P.eyeH * 1.05) * prone; if (k > 0.02 || (mortal && truck)) P.damage?.({ amount: mortal ? 200 : Math.min(shooter?.isFighter && ammo === '40mm' ? 62 : shooter?.isFighter && ammo === 'mortar' ? 74 : shooter?.isFighter && ammo === 'rocket' && hit?.owner !== P ? 88 : 160, a.dmg * k * 0.62), from: c.clone(), part: 'torso', blast: true }); }
      const s = clamp(1.25 * (a.blastR / 13) * size - d / (a.blastR * 9)), hear = d / 343; if (s > 0.02) this.queue.push({ t: hear, f: () => { P.camera.shake = Math.max(P.camera.shake, s); P.camera.punch.vy += 0.6 * s; P.physio.suppress = clamp(P.physio.suppress + 0.5 * s * s); } }); const ring = clamp(1.15 - d / (a.blastR * 1.7)); if (ring > 0 && P.healthSys) this.queue.push({ t: hear, f: () => P.healthSys.deafen(ring) });
    }
    // machines
    for (const t of ctx.trucks?.list || []) { if (t === truck || !t.root) continue; const d = Math.max(0, t.root.position.distanceTo(c) - 1.8); const k = hit?.owner === t || hit?.owner?.truck === t ? 1 : blastK(d, a); if (k > 0.02 && d < a.blastR) { if (typeof t.blast === 'function') t.blast({ pos: c.clone(), ammo, k, normal, shooter }); else if (k > 0.75 && ammo === 'rocket') t.explode?.(); else if (k > 0.45) t.ignite?.('damage'); } }
    ctx.events.emit('physics:blast', { center: c.clone(), pos: c.clone(), radius: a.blastR, strength: a.blast * size, up: 0.5, kind: a.kind, ammo, shooter, size, truck }); ctx.events.emit('explosion', { pos: c.clone(), kind: a.kind, ammo, shooter, size });
    this._fragments(c, a, ammo, shooter); if (shooter === 'player' && ctx.events) ctx.events.emit('noise', { pos: c.clone(), loud: 1.5 }); return E;
  }
  /** Fragments: holes in tin, glass, tyres and dust off walls. People are already covered by the blast falloff. */
  _fragments(c, a, ammo, shooter) {
    const ctx = this.ctx, n = Math.round((a.frags || 0) * (ctx.settings?.quality === 'low' ? 0.35 : ctx.settings?.quality === 'medium' ? 0.6 : 0.8)); let fx = 0; const list = ctx.hit.list.filter((l) => l.name !== 'terrain' && l.name !== 'fighter' && l.name !== 'player');
    for (let i = 0; i < n; i++) { const u = this.rng() * 1.15 - 0.15, th = this.rng() * 6.2831853, s = Math.sqrt(Math.max(0, 1 - u * u)), d = V(s * Math.cos(th), u, s * Math.sin(th)); let h = null; const max = a.blastR * 1.6; for (const l of list) { const r = l.raycast(c, d, max, 'bullet'); for (const q of Array.isArray(r) ? r : r ? [r] : []) if (q.t > 0.05 && q.t <= max && (!h || q.t < h.t)) h = q; } if (!h) continue; const sp = 900 * Math.exp(-h.t / 14), info = { hit: h, dir: d, velocity: d.clone().multiplyScalar(sp), speed: sp, energy: 0.5 * 0.0015 * sp * sp, shooter, ammo: 'frag', fragment: true, bullet: null }; try { h.onHit?.(info); } catch (e) { console.error(e); } if (fx++ < 14) ctx.fx?.impact?.({ point: h.point, normal: h.normal, dir: d, surface: h.surface, energy: 0.22, hit: h }); }
  }
}
void smoothstep;
