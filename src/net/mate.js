// Another player: a body that follows what comes over the line, a gun in its hands, a name above it, and enough of a "player" that hostiles can see, shoot and hurt it.
import * as THREE from 'three';
import { Animator } from '../human/animator.js';
import { Ragdoll } from '../human/ragdoll.js';
import { WEAPONS } from '../core/ammo.js';
import { T } from '../combat/tuning.js';
import { FONT } from '../hud/font.js';
import { clamp } from '../core/noise.js';
import { wrap } from './wire.js';
import { Track } from './flow.js';
import { COLOURS } from './peer.js';
const V3 = THREE.Vector3, _a = new V3(), T_EYE = T.eye, PLACE = () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, yaw: 0, body: 0, pitch: 0, st: 'stand', aim: 0, hold: 'ready' });
const CSS = `#ui .mate{position:absolute;left:0;top:0;font-family:${FONT};font-size:clamp(11px,1.6vh,14px);letter-spacing:.08em;text-transform:none;color:var(--c,#bfe6ff);text-shadow:0 0 .35em rgba(10,20,30,.85),0 .06em .14em rgba(8,12,18,.8);white-space:nowrap;text-align:center;pointer-events:none;will-change:transform;display:none}#ui .mate b{font-weight:400;display:block;transform:translateX(-50%)}#ui .mate i{display:block;width:44px;height:3px;margin:3px 0 0 -22px;background:rgba(191,230,255,.28);border-radius:2px;overflow:hidden}#ui .mate i u{display:block;height:100%;background:var(--c,#bfe6ff);transform-origin:0 50%}#ui .mate.low b{color:#ff9d8c}#ui .mate.low i u{background:#ff7a66}#ui.sheeted .mate,#ui.summed .mate{opacity:0}`;
export class Mate {
  constructor(ctx, duo, who = null) {
    this.ctx = ctx; this.duo = duo; this.mate = true; /* n: his seat, 0 = the host. head: the clock his places are told in */ this.n = 0; this.head = duo.head; this.gunId = null; this.res = { points: 0, kills: 0, heads: 0, shots: 0, hits: 0, ups: 0 }; this.lifted = -99; this.thanked = true; this.who = who; this.pos = new V3(); this.vel = new V3(); this.eye = new V3(); this.aimDir = new V3(0, 0, 1); this.look = new V3(); this.yaw = this.bodyYaw = this.pitch = 0; this.stance = 'stand'; this.eyeH = T.eye.stand; this.speed = 0; this.health = 100; this.dead = null; this.aim = 0; this.weaponId = null; this.camera = { shake: 0, punch: {} }; this.controller = { stagger: 0 }; this.physio = { suppress: 0 }; this.healthSys = { god: false }; this.track = new Track(PLACE); this.guns = new Map(); this.here = false; this.left = this.k = 0; this.out = false; this.share = 100;
    this.human = ctx.humans.create({ role: 'player', who }); if (!this.human.root.parent) ctx.scene.add(this.human.root); this.rig = this.human.rig; this.animator = new Animator(ctx, this.rig, { seed: 9, scale: 1, who: this }); this.animator.footstep = (e) => { e.who = this; ctx.events.emit('footstep', e); };
    this.S = { pos: this.pos, yaw: 0, vel: this.vel, stance: 'stand', aim: 0, aimDir: this.aimDir, look: null, fatigue: 0, breath: null, weapon: null, weaponHold: 'ready', seat: null, platformVel: null, ground: (x, z) => ctx.solids?.floorAt?.(x, z, this.pos.y + 0.4) ?? this.pos.y }; this.animState = this.S;
    if (!document.getElementById('mate-css')) { const s = document.createElement('style'); s.id = 'mate-css'; s.textContent = CSS; document.head.append(s); } const e = (this.tag = document.createElement('div')); e.className = 'mate'; this.tb = document.createElement('b'); const i = document.createElement('i'); this.tu = document.createElement('u'); i.append(this.tu); e.append(this.tb, i); ctx.combat.hud.root.append(e); this.show(false);
  }
  show(on) { this.here = on; this.human.root.visible = on; if (!on) this.tag.style.display = 'none'; }
  gun(id) { if (id === this.weaponId) return; const W = WEAPONS[id]; if (!W) return; this.weaponId = id; let g = this.guns.get(id); if (!g) { try { g = this.ctx.humans.weapon(W.model); } catch { g = null; } if (!g) return; g.name = id; g.userData.kind ||= W.model; this.guns.set(id, g); } if (this.S.weapon && this.S.weapon !== g) this.S.weapon.removeFromParent(); g.visible = true; this.S.weapon = g; if (g.parent !== this.rig.root) this.rig.root.add(g); }
  /** o: {x,y,z,vx,vy,vz,yaw,body,pitch,st,aim,hold,gun,hp,dead, out: bled out, left: seconds, k: how far he is being helped up, share: ammunition of his gun in %} at the time it was heard. */
  heard(o) { const T = this.track, s = T.next(), t = this.head.t; this.gunId = o.gun; s.t = o.t; s.x = o.x; s.y = o.y; s.z = o.z; s.vx = o.vx; s.vz = o.vz; s.yaw = o.yaw; s.body = o.body; s.pitch = o.pitch; s.st = o.st; s.aim = o.aim; s.hold = o.hold; T.put(t); this.left = o.left || 0; this.k = o.k || 0; this.out = !!o.out; this.share = o.share ?? 100; this.health = o.hp; this.gun(o.gun); if (!this.here) { this.show(true); this.pos.set(o.x, o.y, o.z); this.bodyYaw = o.body; } if (o.dead && !this.dead) this._fall(); else if (!o.dead && this.dead) this._stand(o); }
  _fall() { this.dead = { t: 0 }; const S = this.S; try { this.animator.releaseWeapon?.(); if (S.weapon) S.weapon.removeFromParent(); S.weapon = null; this.weaponId = null; this.rag = new Ragdoll(this.ctx, this.rig, { velocity: this.vel.clone(), animator: this.animator, state: S, hitBone: 'chest', tone: 1, knees: 1.2 }); } catch (e) { console.warn('mate ragdoll', e); this.rag = null; } }
  _stand(o) { this.dead = null; try { this.rag?.dispose?.(); } catch {} this.rag = null; this.pos.set(o.x, o.y, o.z); this.vel.set(0, 0, 0); this.S.yaw = this.bodyYaw = o.body; this.S.stance = 'stand'; this.S.aim = 0; this.animator.teleport?.(this.S); this.gun(o.gun); }
  /** A hostile hit him: his own machine decides what it does to him. */
  damage(o) { if (this.dead) return; this.duo.hurtMate(o, this); }
  /** What he is called: with one friend simply that, with more of them by his seat. */
  get name() { return this.duo.mates.length > 1 ? `Player ${this.n + 1}` : 'Your friend'; }
  get label() { return this.duo.mates.length > 1 ? `Player ${this.n + 1}` : 'Friend'; }
  get inText() { return this.duo.mates.length > 1 ? `Player ${this.n + 1}` : 'your friend'; }
  get colour() { return this.duo.mates.length > 1 ? COLOURS[this.n] : '#bfe6ff'; }
  heal() {}
  update(dt) {
    if (!this.here) return; if (this.dead) { this.dead.t += dt; try { this.rag?.update?.(dt); } catch {} return; } const T = this.track, t = this.head.t; if (!T.n || t == null) return; T.place(t, dt, this.pos); const { a, b, k } = T, q = T.now, turn = (x, y) => x + wrap(y - x) * k;
    this.vel.set(a.vx + (b.vx - a.vx) * k, 0, a.vz + (b.vz - a.vz) * k); if (T.over) this.vel.multiplyScalar(Math.max(0, 1 - T.over / 0.13)); this.speed = Math.hypot(this.vel.x, this.vel.z); this.yaw = turn(a.yaw, b.yaw); this.bodyYaw = turn(a.body, b.body); this.pitch = a.pitch + (b.pitch - a.pitch) * k; this.stance = q.st; this.eyeH = T_EYE[q.st] ?? T_EYE.stand; this.aim = a.aim + (b.aim - a.aim) * k;
    const S = this.S, c = Math.cos(this.pitch); this.aimDir.set(Math.sin(this.yaw) * c, Math.sin(this.pitch), Math.cos(this.yaw) * c); S.yaw = this.bodyYaw; S.stance = q.st; S.aim = this.aim; S.weaponHold = q.hold; S.look = this.look.copy(this.eye).addScaledVector(this.aimDir, 30);
  }
  lateUpdate(dt) {
    if (!this.here || this.dead) { if (this.here) this._tag(); return; } const cam = this.ctx.camera, d = this.pos.distanceTo(cam.position), h = this.stance === 'prone' ? 0.3 : 1.2, inside = Math.hypot(this.pos.x - cam.position.x, this.pos.y + h - cam.position.y, this.pos.z - cam.position.z) < 0.75; if (inside === this.human.root.visible) this.human.root.visible = !inside; /* the camera is in his back */ const l = d < 14 ? 0 : d < 60 ? 1 : 2; if (l !== this.lod) { this.lod = l; this.human.setLod?.(l); } this.animator.update(dt, this.S, l); this.animator.eyeWorld?.(this.eye); if (!(this.eye.y > this.pos.y - 1)) this.eye.copy(this.pos).setY(this.pos.y + this.eyeH); this.human.update?.(dt, { wind: this.ctx.wind?.vec, vel: this.vel }); this._tag();
  }
  _tag() {
    const { ctx } = this, H = ctx.combat.hud, W = H.root.clientWidth || innerWidth, h = H.root.clientHeight || innerHeight, e = this.tag; if (ctx.freeCam || (ctx.duo?.team.act?.k === 'up' && ctx.duo.team.act.m === this)) { e.style.display = 'none'; return; } /* right before him the line about helping stands there */ _a.copy(this.pos); _a.y += (this.dead ? 0.6 : this.stance === 'prone' ? 0.8 : this.eyeH + 0.42); const d = this.pos.distanceTo(ctx.me?.pos || ctx.player.pos); _a.project(ctx.camera); let x = _a.x, y = _a.y; if (_a.z > 1) { x = -x; y = -Math.abs(y) - 0.2; const m = Math.max(Math.abs(x), Math.abs(y), 0.01); x /= m; y /= m; } const mx = 1 - 2 * 44 / W; x = clamp(x, -mx, mx); y = clamp(y, -0.42, 0.74);
    e.style.display = 'block'; this.sx = (x * 0.5 + 0.5) * W; this.sy = (0.5 - y * 0.5) * h - 22; this.put(); const t = this.dead ? (this.out ? `${this.label}, back in ${Math.ceil(this.left)}` : `${this.label}, down ${Math.ceil(this.left)}`) : `${this.label} ${Math.round(d)} m${this.share < 25 ? ', low on ammo' : ''}`; if (t !== this.tt) { this.tt = t; this.tb.textContent = t; const c = this.colour; if (c !== this.tc) { this.tc = c; e.style.setProperty('--c', c); } } this.tu.style.transform = `scaleX(${clamp(this.dead ? this.k : this.health / 100).toFixed(2)})`; const low = this.dead || this.health < 35; if (low !== this.wasLow) { this.wasLow = low; e.classList.toggle('low', !!low); }
  }
  put() { this.tag.style.transform = `translate(${this.sx.toFixed(0)}px,${this.sy.toFixed(0)}px)`; }
  dispose() { try { this.rag?.dispose?.(); } catch {} this.S.weapon?.removeFromParent(); this.human.root.removeFromParent(); this.human.dispose?.(); this.tag.remove(); this.here = false; }
}
