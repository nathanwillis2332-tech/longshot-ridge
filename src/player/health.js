// Being shot at, being hit, patching up and dying.
import * as THREE from 'three';
import { T } from '../combat/tuning.js';
import { clamp } from '../core/noise.js';
import { PRESS } from './pressure.js';
import { mode } from '../core/mode.js';
const H = T.health, V = () => new THREE.Vector3(), lazy = import.meta.glob('../human/ragdoll.js');
export class Health {
  constructor(ctx, player) {
    this.ctx = ctx; this.p = player; this.god = ctx.params?.get('god') === '1'; this.hits = []; this.near = null; this.Ragdoll = null; Object.values(lazy)[0]?.().then((m) => { this.Ragdoll = m.Ragdoll || null; }).catch(() => {});
    player.damage = (o) => this.damage(o || {}); player.heal = (n, q) => this.heal(n, q); this.reset();
    // the body as something a bullet can strike; the player's own rounds skip it
    this.shape = { name: 'player', noCollide: true, raycast: (o, d, max, mode) => (mode === 'bullet' && !player.dead ? this._ray(o, d, max) : null) }; ctx.hit?.add(this.shape);
  }
  get max() { return this.ctx.perks?.v.hp ?? H.max; }
  reset() { this.p.health = this.max; this.stood = 0; this.p.dead = null; this.sinceHit = 99; this.hits.length = 0; this.low = 0; this.dull = 0; this.ears = 0; if (this.rag) { try { this.rag.dispose?.(); this.rag.remove?.(); } catch (e) { console.warn(e); } this.rag = null; } this.muffled = 0; this.ctx.audio?.setMuffle?.(0); }
  _ray(o, d, max) { // three spheres along the body: legs, chest, head
    const p = this.p, st = p.stance, h = p.eyeH, s = Math.sin(p.bodyYaw), c = Math.cos(p.bodyYaw), parts = st === 'prone' ? [['leg', -0.62, 0.14, 0.19], ['torso', 0.02, 0.17, 0.24], ['torso', 0.38, 0.24, 0.22], ['head', 0.66, 0.40, 0.13]] : [['leg', 0, h * 0.16, 0.17], ['leg', 0, h * 0.38, 0.19], ['torso', 0.02, h * 0.62, 0.23], ['torso', 0.05, h * 0.82, 0.22], ['head', 0.08, h + 0.05, 0.125]]; let best = null;
    for (const [part, f, y, r] of parts) { const x = p.pos.x + s * f - o.x, yy = p.pos.y + y - o.y, z = p.pos.z + c * f - o.z, b = x * d.x + yy * d.y + z * d.z; if (b < 0 || b > max + r) continue; const q = x * x + yy * yy + z * z - b * b; if (q > r * r) continue; const t = Math.max(0, b - Math.sqrt(r * r - q)); if (t <= max && (!best || t < best.t)) best = { t, part }; }
    if (!best) return null; const pt = V().copy(d).multiplyScalar(best.t).add(o); return { t: best.t, point: pt, normal: V().copy(d).negate(), surface: 'cloth', owner: this.p, part: best.part, pass: 0, onHit: (i) => { if (i.shooter === 'player' || i.shooter === 'friend') return; const e = i.shooter, k = clamp((i.speed || 700) / 700, 0.45, 1.1), b = i.bullet || {}; this.damage({ amount: (i.damage ?? b.damage ?? H[best.part] ?? H.torso) * (i.damage ?? b.damage ? 1 : k * (b.kind === 'mounted' ? H.mounted : 1)), from: b.from || e?.pos || V().copy(pt).addScaledVector(d, -50), part: best.part, dir: i.dir }); } };
  }
  damage({ amount = H.torso, from = null, part = 'torso', dir = null, blast = false }) {
    const p = this.p, ctx = this.ctx; if (p.dead || !(amount > 0)) return; amount *= (ctx.settings?.rule?.hurt ?? 1) * (ctx.perks?.v.armor ?? 1); if (this.safe > 0) return; const D = dir ? V().copy(dir) : from ? V().subVectors(p.pos, from).setY(0) : V().set(Math.sin(p.yaw), 0, Math.cos(p.yaw)).negate(); if (D.lengthSq() < 1e-6) D.set(0, 0, 1); D.normalize();
    if (!this.god) p.health = Math.max(0, p.health - amount); if (p.health <= 0) ctx.perks?.save?.(this); this.sinceHit = 0; const k = clamp(amount / 40, 0.35, 1.3), rel = Math.atan2(-(-D.x * Math.cos(p.yaw) + D.z * Math.sin(p.yaw)), -(D.x * Math.sin(p.yaw) + D.z * Math.cos(p.yaw))); // where it came from: 0 = ahead, + = right
    this.hits.push({ t: 0, k, a: rel }); if (this.hits.length > 4) this.hits.shift(); this.dull = Math.min(1, this.dull + 0.5 * k);
    const q = p.camera.punch; q.vx += Math.sin(rel) * 0.9 * k; q.vy += (Math.cos(rel) > 0 ? 0.72 : -0.54) * k; q.vr += (Math.sin(rel) || 0.5) * 0.66 * k; p.camera.shake = Math.max(p.camera.shake, 0.46 * k); /* felt as its square: 0.6 of what it was */ p.flinch = { t: 0, a: 0.84 * k, s: Math.sin(rel) > 0 ? -1 : 1, up: 0.9 }; p.physio.suppress = clamp(p.physio.suppress + 0.7 * k); p.controller.stagger = Math.max(p.controller.stagger, 0.26 * k); p.vel.addScaledVector(D, 0.9 * k).setY(0);
    p.animator?.play?.('hit', { part, dir: D, force: 0.5 * k, bone: part === 'head' ? 'head' : part === 'leg' ? 'thighL' : part === 'arm' ? 'upperArmL' : 'chest' }); ctx.audio?.setMuffle?.(this.dull);
    ctx.events.emit('player:hit', { amount, from, part, health: p.health, dir: D, angle: rel }); if (p.health <= 0) this.die(D, k, part, from, blast);
  }
  /** Ears after something loud and close: dull for a few seconds. */
  deafen(k) { this.dull = Math.max(this.dull, k); this.ears = Math.max(this.ears || 0, 1.2 + 4.5 * k); this.ctx.audio?.setMuffle?.(this.dull); }
  heal(n = H.dressing, quiet = false) { const p = this.p; if (p.dead || p.health >= this.max) return false; p.health = Math.min(this.max, p.health + n); if (quiet) return true; this.ctx.audio?.play?.('cloth', { pos: p.pos.clone(), gain: 0.7 }); this.ctx.events.emit('player:heal', { amount: n, health: p.health }); return true; }
  die(dir, k, part, from = null, blast = false) {
    const p = this.p, ctx = this.ctx; p.dead = { t: 0, from: from?.clone?.() || null, blast }; p.controls = false; ctx.combat?.setScope?.(false, true); ctx.events.emit('player:down', { pos: p.pos.clone() });
    if (this.Ragdoll && p.animator) try { p.weaponDropped = p.animator.releaseWeapon?.() || null; p.animState.weapon = null; if (p.weaponDropped) ctx.combat?.props?.rifle?.(p.weaponDropped, p.vel); this.rag = new this.Ragdoll(ctx, p.human.rig, { velocity: p.vel.clone(), animator: p.animator, state: p.animState, hitBone: part === 'head' ? 'head' : 'chest', hitPoint: p.pos.clone().setY(p.pos.y + p.eyeH * 0.8), impulse: dir.clone().multiplyScalar(26 * k) }); } catch (e) { console.warn('player ragdoll', e); this.rag = null; }
    ctx.audio?.setMuffle?.(1);
  }
  update(dt) {
    const p = this.p, ctx = this.ctx; for (let i = this.hits.length - 1; i >= 0; i--) if ((this.hits[i].t += dt) > 2.2) this.hits.splice(i, 1); this.sinceHit += dt; this.safe = Math.max(0, (this.safe || 0) - dt);
    const lowT = p.dead ? 1 : clamp((H.low + 6 - p.health) / 22); this.low += (lowT - this.low) * (1 - Math.exp(-2.5 * dt)); this.dull = p.dead ? 1 : Math.max(0.35 * this.low, this.dull - dt / (this.ears > 0 ? 9 : 2.6)); this.ears = Math.max(0, (this.ears || 0) - dt); const m = Math.max(this.dull, p.dead ? 0 : PRESS.dull * (p.pressure?.k || 0)); /* under fire the world sounds a little duller */ if (Math.abs(m - (this.muffled ?? 0)) > 1e-3 || (!m && this.muffled)) { this.muffled = m; ctx.audio?.setMuffle?.(m); }
    if (p.dead) { p.dead.t += dt; try { this.rag?.update?.(dt); } catch (e) { if (!this.warned) { this.warned = 1; console.warn(e); } } if (p.dead.t > H.down && !p.dead.done && !ctx.duo?.live) { p.dead.done = true; if (mode.fallen) mode.fallen(ctx); else ctx.combat?.hud?.restart(); } return; }
    const rest = H.back ? this.max * H.back : H.low; if (p.health < rest && this.sinceHit > H.trickleAfter && (H.back || p.speed < 2.2)) p.health = Math.min(rest, p.health + H.trickle * dt);   // left alone you get this much of it back, no more
    // --- field dressings
    this.near = null; if (!p.aiming && p.health < this.max - 0.5) { let bd = H.dressReach; for (const k of ctx.sites?.pickups || []) { if (k.taken || k.enabled === false || k.used) continue; const q = k.pos || k.position || k; const d = Math.hypot(q.x - p.pos.x, q.z - p.pos.z); if (d < bd && Math.abs((q.y ?? p.pos.y) - p.pos.y) < 1.6) { bd = d; this.near = k; } } }
  }
  /** E pressed near a dressing. */
  use() { const k = this.near; if (!k || !this.heal(k.amount ?? H.dressing)) return false; if (typeof k.take === 'function') k.take(); else { k.taken = true; const o = k.object || k.mesh || k.node || k.obj; if (o) o.visible = false; } this.ctx.events.emit('pickup:taken', k); this.near = null; return true; }
}
