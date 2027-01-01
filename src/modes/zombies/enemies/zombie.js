/*
 One of the dead. Public state: unaware | hunting | attack | feeding | rising | down.
 mode (private): wander, feed, hunt, attack, climb, dig (coming out of the ground), fallen (thrown down, will get up), leap (in the air, at you), hold (it has got you, see player/hold.js), feast (you are the meal).
 Leapers jump from a few metres off, screamers stop and call the others, bloaters burst beside you; the rest lunge when they are close and keep coming while they strike.
 It hears and sees badly but never forgets: once it knows about you it comes, round corners, up stairs and over low walls, until its head is gone or its body is ruined.
*/
import * as THREE from 'three';
import { Animator } from '../../../human/animator.js';
import { Ragdoll } from '../../../human/ragdoll.js';
import { Burst } from '../../../enemies/burst.js';
import { REST } from '../../../human/rig.js';
import { makeRng, clamp, lerp } from '../../../core/noise.js';
import { makeSway } from '../../../human/motion/sway.js';
import { HitVolumes } from '../../../enemies/volumes.js';
import { AMMO, damageAt } from '../../../core/ammo.js';
import { TYPES } from './types.js';
import { people } from '../people.js';
import { sever, mend } from './gore.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), _d = new V3(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

/** The first one of a game is announced. */
const E0 = (f) => { const D = f.dir; if (D.spitSeen) return; D.spitSeen = true; D.ctx.events.emit('enemy:spitter', { enemy: f }); };
export class Zombie {
  constructor(dir, id, kind) {
    const ctx = (this.ctx = dir.ctx); this.dir = dir; this.id = id; this.kind = this.mesh = kind; this.type = TYPES[kind]; this.isFighter = true; const r = (this.rng = makeRng(dir.seed * 31 + id * 977 + 5)); this.variant = id;
    this.traits = { pitch: r.range(0.82, 1.14) * (kind === 'brute' ? 0.62 : kind === 'fat' ? 0.8 : kind === 'nurse' ? 1.35 : 1) }; this.scale = r.range(...this.type.body); this.o = {};
    this.human = ctx.humans?.create ? ctx.humans.create({ role: 'fighter', variant: id, kind: people.bodyOf(kind, id) }) : dir.stub(); this.rig = this.human.rig; if (!this.human.root.parent) ctx.scene.add(this.human.root); if (this.human.root !== this.rig.root && !this.rig.root.parent) this.human.root.add(this.rig.root);
    this.animator = new Animator(ctx, this.rig, { seed: 100 + id * 13, scale: this.scale, who: this, style: { lean: r.range(2, 9), width: r.range(0.95, 1.3) } }); this.animator.footstep = (e) => { e.who = this; ctx.events.emit('footstep', e); };
    { const st = { hips: this.rig.bones.hips, root: this.rig.root, yawRate: 0 }; this.cloth = makeSway(() => { st.yawRate = this.ragdoll ? 0 : this.animator.yawRate || 0; return st; }, id * 1.7); if ('driver' in this.human) this.human.driver = this.cloth; }
    this.vol = new HitVolumes(this.rig, this.scale, true); this.pos = new V3(); this.vel = new V3(); this.eye = new V3(); this.look = new V3(); this.home = new V3(); this.goal = new V3(1e9, 0, 0); this.ragdoll = null; this.path = null;
    this.ground = (x, z) => dir.tac.floor(x, z, this.pos.y + 0.12); this.z = { hunch: 0, tilt: 0, lean: 0, reach: 0, arm: [1, 1] };
    this.S = { pos: this.pos, yaw: 0, vel: this.vel, stance: 'stand', aim: 0, aimDir: new V3(0, 0, 1), look: null, fatigue: 0, breath: null, weapon: null, weaponHold: 'none', seat: null, platformVel: null, ground: this.ground, peek: 0, limp: null, grips: null, z: this.z };
    this.hittable = { name: 'fighter', raycast: (a, d, max, mode) => this.raycast(a, d, max, mode) }; this.bench();
  }
  /** Two players: on the guest's machine it only shows what the host's machine decides (net/duo.js). */
  get puppet() { const D = this.ctx.duo; return !!D?.guest && D.up; }
  /** Not needed now: no body anywhere. rise() brings it back. */
  bench() { this._clean(); this.alive = false; this.benched = true; this.state = 'down'; this.mode = 'down'; this.human.root.visible = false; this.pos.set(0, -200, 0); }
  _clean() {
    this.pieces?.dispose(); this.pieces = null; this.ragdoll?.dispose(); this.ragdoll = null; mend(this.human, this.vol); for (const w of this.human.uniforms?.uWound?.value || []) w.w = 0; if (this.stains) this.stains.length = 0; if (this.human.uniforms?.uEye) this.human.uniforms.uEye.value.w = this.eyeW ??= this.human.uniforms.uEye.value.w;
    if (this.human.uniforms?.uGore) this.human.uniforms.uGore.value = 0; this.spurts = []; this.lost = {}; this.dying = null; this.rising = null; this.animator.stop();
  }
  /** The same body can be a leaper one time and a nurse the next. */
  become(kind) { const T = TYPES[kind]; if (this.cudM) this.cudM.visible = false; this.kind = kind; this.type = T; const u = this.human.uniforms; if (u?.uEye) { this.eyeW0 ??= u.uEye.value.w; const c = T.eye; this.eyeW = c ? c[3] : this.eyeW0; u.uEyeC?.value.set(...(c || [0.95, 0.98, 0.72]).slice(0, 3)); } }
  /** o: {pos, yaw, mode: wander | feed | hunt | dig, site, path} */
  rise(o) {
    this._clean(); const r = this.rng, S = this.S, T = this.type, R = this.dir.rule; this.benched = false; this.human.root.visible = true; this.alive = true; this.o = { site: o.site || null }; this.hp = this.max = T.hp * (R.hp ?? 1); this.helmet = T.helmet || 0; this.limb = { armL: 0, armR: 0, legL: 0, legR: 0 };
    const pace = (R.speed ?? 1) * (this.ctx.settings.rule?.pace ?? 1); this.runner = r() < T.runs * (T.runs >= 1 ? 1 : R.runs ?? 1); this.far = r.range(...T.far) * pace; this.walk = r.range(...T.walk) * pace; this.run = Math.min(7.3, r.range(...T.run) * pace); this.zeal = r(); this.side = r() < 0.5 ? -1 : 1; this.wind = this.fuse = this.spitT = this.rage = this.burstT = this.screaming = this.tough = this.reel = this.blind = this.bleedT = 0; this.chase = false; this.leapT = r.range(0.5, 2.5); this.lungeT = r.range(0, 2);
    this.z.hunch = r.range(4, 20); this.z.tilt = r.range(-24, 24); this.z.lean = r.range(-7, 7); this.z.reach = 0; this.z.arm[0] = r() < 0.18 ? 0.15 : 1; this.z.arm[1] = this.z.arm[0] < 1 || r() > 0.14 ? 1 : 0.15; if (this.kind === 'leaper') { this.z.hunch = 34; this.z.arm[0] = this.z.arm[1] = 1; } if (this.kind === 'brute') { this.z.hunch = 14; this.z.tilt = 4; this.z.arm[0] = this.z.arm[1] = 1; }
    S.limp = r() < (this.runner ? 0.12 : 0.40) && this.kind !== 'brute' && this.kind !== 'leaper' ? { side: r() < 0.5 ? 0 : 1, w: r.range(0.35, 0.9) } : null; S.hurt = null; S.pain = 0; S.look = null; S.stance = 'stand'; S.yaw = o.yaw || 0; S.fatigue = 0; this.crawl = false; this.cool = r.range(0, 0.6); this.busy = 0; this.stuck = this.jam = this.ghost = 0; this.t = 0; this.downT = 0; this.senseT = r() * 0.4; this.next = r.range(1, 6); this.pathT = 0; this.path = null; this.yawWant = null; this.strafe = false; this.sink = 0; this.groanT = r.range(0.5, 6); this.pooled = false; this.bledN = 0; this.lodT = 0; this.cullDt = 0; this.farT = 0; this.stillT = 0; this.vel.set(0, 0, 0); this.goal.set(1e9, 0, 0); this.sees = false; this.wall = 0; this.direct = false; this.twin = null; this.waitT = 0; this.acting = 0; /* its last life may have ended in the middle of a blow */ this.dir.pack.joins(this);
    this.pos.set(o.pos.x, 0, o.pos.z); this.pos.y = this.dir.tac.floor(o.pos.x, o.pos.z, (o.pos.y ?? 1e8) + 0.5); this.home.copy(this.pos); this.mode = o.mode || 'wander'; this.state = this.mode === 'hunt' ? 'hunting' : this.mode === 'feed' ? 'feeding' : this.mode === 'dig' ? 'rising' : 'unaware';
    if (this.mode === 'dig') { this.sink = this.sink0 = 0.62; this.digT = 0; S.stance = 'prone'; } if (this.mode === 'feed') S.stance = 'kneel'; this.animator.teleport(S); this.human.setLod?.(1); if (this.mode === 'feed') { this.animator.play('zFeed'); const f = this.ctx.fx; _a.copy(this.pos); _a.x += Math.sin(S.yaw) * 0.6; _a.z += Math.cos(S.yaw) * 0.6; f?.bloodPool?.({ pos: _a, radius: 0.72, time: 0.1 }); }
    this.dist = this.dir.P ? this.pos.distanceTo(this.dir.P) : 999;
  }

  // ------------------------------------------------------------------ being shot
  raycast(o, d, max, mode) {
    if (this.benched || this.pieces) return null; if (mode === 'camera' || (this.ragdoll && mode !== 'range' && this.ragdoll.t < 0.02)) return null; const h = this.vol.cast(o, d, max, null, mode === 'range' ? 0.05 : 0.02 + Math.min(0.03, o.distanceTo(this.pos) * 0.00005)); if (!h) return null; const steel = this.kind === 'riot' && h.part === 'head' && this.helmet > 0 && this.alive;
    return { t: h.t, point: h.point, normal: h.normal, surface: steel ? 'metal' : h.part === 'head' ? 'body' : 'cloth', owner: this, part: h.part, bone: h.bone, pass: h.part === 'arm' ? 0.75 : h.part === 'head' ? 0.5 : 0.42, onHit: (info) => this.onHit(info, h, steel) };
  }
  onHit(info, h, steel) {
    const ctx = this.ctx, dir = info.dir || _a.set(0, 0, -1), am = AMMO[info.ammo] || AMMO['.338'], big = clamp((am.dmg || 60) / 110, 0.4, 1.8); if (info.shooter === 'friend' && !info.net) { if (!steel) ctx.fx?.blood?.({ pos: h.point, dir, amount: 0.8 * big, vel: this.vel }); return; } if (info.shooter && info.shooter !== 'player' && !info.net) return; if (this.alive) this.by = info.net ? 'friend' : 'player';
    if (!steel) { this._stain(h.bone, h.point, 0.055 + 0.06 * big); ctx.fx?.blood?.({ pos: h.point, dir, amount: (h.part === 'head' ? 1.7 : h.part === 'torso' ? 1.25 : 0.95) * big, vel: this.vel }); if (big > 0.6) ctx.fx?.debris?.({ pos: h.point, vel: _b.copy(dir).multiplyScalar(2.5), count: Math.round(4 * big), kind: 'flesh', size: 0.028, speed: 2.4 }); this.dir.sound('zFlesh', h.point, 0.7, 0.9 + 0.2 * this.rng()); }
    const sp = info.speed || am.v, ammo = AMMO[info.ammo] ? info.ammo : '.338', dmg = damageAt(ammo, sp, h.part) * (info.damageScale ?? 1) * (info.net ? 1 : (ctx.perks?.v.dmg ?? 1) * (ctx.power?.on('one') ? (this.kind === 'brute' ? 6 : 40) : 1));
    if (!this.alive) { if (this.ragdoll) { if (h.part !== 'torso' && am.dmg >= 70 && this.rng() < 0.6) this._off(this._limbOf(h), dir, am, true); this.ragdoll.hit(h.bone, _a.copy(dir).multiplyScalar((am.push || 6) * 5), h.point); } return; }
    ctx.events.emit('enemy:hit', { enemy: this, part: h.part, point: h.point, shooter: info.shooter, ammo, damage: dmg, bullet: info.bullet }); if (this.puppet) { ctx.duo.hit(this, info, h, steel); return; } this.damage({ amount: dmg, part: h.part, bone: h.bone, dir: dir.clone(), point: h.point.clone(), ammo, speed: sp, steel });
  }
  _stain(bone, point, r) { const W = this.human.uniforms?.uWound?.value, B = this.rig.bones[bone], q = REST[bone]; if (!W || !B || !q || !this.ctx.settings.blood) return; const p = B.worldToLocal(_a.copy(point)); let i = W.findIndex((w) => w.w <= 0.001); if (i < 0) i = this.wi = ((this.wi || 0) + 1) % 4; W[i].set(q.x + p.x, q.y + p.y, q.z + p.z, 0.02); (this.stains ||= []).push({ w: W[i], r, t: 0 }); }
  _limbOf(h) { const s = /R$/.test(h.bone) ? 'R' : 'L'; return h.part === 'head' ? 'head' : (h.part === 'arm' ? 'arm' : 'leg') + s; }
  /** {amount, part, bone, dir, point, ammo, speed, steel} */
  damage(k) {
    if (!this.alive || this.puppet) return; if (k.kind === 'blast' || k.blast) return this.blast({ pos: k.from || k.pos || this.pos, ammo: k.ammo, amount: k.amount }); const T = this.type, A = this.animator, r = this.rng, am = AMMO[k.ammo] || {}, push = am.push || 2.5; k.part ||= 'torso'; k.bone ||= 'upperChest'; k.dir ||= new V3(0, 0, -1); this.notice(0);
    if (k.steel) { this.helmet -= k.amount * 0.5; this.ctx.fx?.sparks?.({ pos: k.point, normal: _a.copy(k.dir).negate(), count: 9, speed: 5 }); A.play('hit', { bone: 'head', part: 'head', dir: k.dir, force: 0.9 }); this.busy = Math.max(this.busy, 0.45); if (this.helmet > 0) return; this.dir.sound('impactMetal', k.point, 1); k.amount *= 0.5; }
    let dmg = k.amount * (k.part === 'torso' ? T.torso : 1); const limb = k.part === 'arm' || k.part === 'leg' ? this._limbOf({ part: k.part, bone: k.bone }) : null;
    if (k.part === 'head' && this.kind !== 'brute') { this.hp = 0; const big = (am.dmg || 0) >= 70 || r() < 0.34; if (big) this._popHead(k.dir, am); return this.down('shot', k); }
    if (limb) { this.limb[limb] += k.amount * (am.dmg >= 70 ? 2.4 : 1.25); dmg *= 0.75; if (this.limb[limb] > (this.kind === 'brute' ? 900 : 78) && !this.lost[limb]) { this._off(limb, k.dir, am); if (limb[0] === 'l') this._fall(); } else if (limb[0] === 'l' && this.kind !== 'brute') this.S.limp = { side: limb === 'legR' ? 1 : 0, w: 1 }; }
    this.hp -= dmg; if (this.hp <= 0) return this.down('shot', k); this.cloth.kick(_a.copy(k.dir).multiplyScalar(0.25 * push)); if (this.rising || this.mode === 'dig') return;
    const f = clamp((0.45 + push * 0.13) / Math.sqrt(T.weight), 0.12, 1.35); A.play('hit', { bone: k.bone, part: k.part, dir: k.dir, force: f }); if (f > 0.42 && this.t > this.tough && this.mode !== 'hold' && this.mode !== 'leap') { const k = this.runner || this.rage > this.dir.time ? 0.55 : 1; this.tough = this.t + 1.1; /* bullets stop it for a moment, not for good */ this.busy = Math.max(this.busy, (0.16 + 0.3 * f) * k); this.vel.multiplyScalar(1 - 0.55 * k); }
    if (k.part === 'torso' && !this.crawl && this.mode !== 'hold' && r() < clamp((push - 2.2) * 0.13, 0, 0.6) / T.weight) this._knock({ dir: k.dir, k }); else if (r() < 0.3) this.dir.say(this, 'zSnarl', 1.5);
  }
  _popHead(dir, am) {
    const ctx = this.ctx; if (this.lost.head) return; this.lost.head = 1; const b = this.rig.bones.head; b.getWorldPosition(_c); _c.y += 0.08; sever(ctx, this.human, this.vol, 'head', { gone: true, rng: this.rng }); if (this.human.uniforms?.uEye) this.human.uniforms.uEye.value.w = 0; const k = clamp((am?.dmg || 60) / 100, 0.7, 1.6);
    ctx.fx?.blood?.({ pos: _c, dir, amount: 2.6 * k, vel: this.vel }); ctx.fx?.blood?.({ pos: _c, dir: _b.set(0, 1, 0), amount: 1.2 * k }); ctx.fx?.debris?.({ pos: _c, vel: _b.copy(dir).multiplyScalar(4).setY(2.4), count: Math.round(12 * k), kind: 'flesh', size: 0.045, speed: 4 }); this.dir.sound('zPop', _c, 1.1, 0.9 + 0.2 * this.rng()); this._spurt('neck', new V3(0, 0.10, 0.02), new V3(0, 1, 0), 2.6);
  }
  /** A limb comes off. */
  _off(limb, dir, am, dead) {
    if (this.lost[limb]) return; if (limb === 'head') { if (dead) this._popHead(dir, am); return; } const r = this.rng, low = limb[0] === 'l' ? r() < 0.7 : r() < 0.35; this.lost[limb] = 1; const vel = _d.copy(dir).multiplyScalar(1.4 + (am?.push || 3) * 0.35).clone(); vel.y += 1.6; const s = sever(this.ctx, this.human, this.vol, limb, { low, vel, rng: r }); if (s.piece) this.dir.gib(s.piece);
    if (limb[0] === 'a') this.z.arm[limb === 'armR' ? 1 : 0] = 0; this.rig.bones[s.bone].localToWorld(_c.copy(s.at)); this.ctx.fx?.blood?.({ pos: _c, dir, amount: 1.9, vel: this.vel }); this.ctx.fx?.debris?.({ pos: _c, vel, count: 6, kind: 'flesh', size: 0.035, speed: 2.6 }); this.dir.sound('zTear', _c, 1); this._spurt(s.bone, s.at, s.dir, 2.0);
  }
  _spurt(bone, at, dir, t) { if (this.ctx.settings.blood) this.spurts.push({ b: this.rig.bones[bone], at: at.clone(), dir: dir.clone(), t, n: 0 }); }
  _fall() { if (this.crawl) return; this.crawl = true; this.S.limp = null; this.S.stance = 'prone'; this.busy = Math.max(this.busy, 1.1); this.vel.multiplyScalar(0.3); this.animator.stop(); if (this.animator.node !== 'prone') this.animator.play('throwDown'); this.path = null; }
  /** Off its feet, but not dead. */
  _knock(o) { if (this.ragdoll || this.kind === 'brute' || (this.puppet && !this.told)) return; const S = this.S; this.animator.stop(); this.path = null; this.mode = 'fallen'; this.state = 'rising'; this.rising = { t: 0, up: 0 }; this.ragdoll = new Ragdoll(this.ctx, this.rig, { scale: this.scale, animator: this.animator, state: S, velocity: this.vel.clone(), tone: 1, knees: o.bl ? 0 : 0.6, keep: true, ownBlast: true, strike: o.k ? { ammo: o.k.ammo, speed: o.k.speed || 700, bone: o.k.bone, part: o.k.part, dir: o.k.dir, point: o.k.point, style: 'knock', rng: this.rng } : null }); if (o.bl) this.ragdoll.blast(o.bl.center, o.bl.radius, Math.min(7, o.bl.strength), 0.4); this.ragdoll.toneT = 1.2; }
  _getUp(dt) {
    const R = this.rising, S = this.S, r = this.ragdoll; R.t += dt; if (r) { this.pos.copy(r.pos); if (R.t < 1.3 || (R.t < 3.4 && r.V && r.P1[0].distanceTo(r.P0[0]) > 0.004)) return; const c = r.capture(); r.dispose(); this.ragdoll = null; this.pos.set(c.hp.x, c.hp.y, c.hp.z); this.pos.y = this.dir.tac.floor(c.hp.x, c.hp.z, c.hp.y + 0.4); S.yaw = c.yaw; S.stance = 'prone'; this.vel.set(0, 0, 0); this.animator.teleport(S); this.animator.blendFrom(c, c.faceUp ? 1.1 : 0.7); this.cullDt = 1; R.up = 0.8 + this.rng() * 1.2 + (c.faceUp ? 0.4 : 0); return; }
    if ((R.up -= dt) > 0) return; if (!this.crawl && S.stance === 'prone') { S.stance = 'crouch'; R.up = 1.1; return; } if (!this.crawl) S.stance = 'stand'; this.rising = null; this.mode = 'hunt'; this.state = 'hunting'; this.busy = 0.4;
  }
  blast(e) {
    const c = e.pos || e.center; if (!c || this.benched || (this.puppet && this.alive)) return; const friend = e.shooter === 'friend', a = AMMO[e.ammo] || { radius: (e.radius || 9) * 0.5, blastR: e.radius || 9, dmg: 260, blast: e.strength || 8 }, d = this.pos.distanceTo(c), R = a.blastR || 10, now = this.dir.time; if (d > R * 1.3) return; const bl = { center: c.clone(), radius: R, strength: a.blast || 8 };
    if (this.pieces) { if (now - (this.blastT ?? -9) > 0.08) { this.blastT = now; this.pieces.push(c, R, bl.strength); } return; } if (now - (this.blastT ?? -9) < 0.05) return; _b.copy(c); _b.y += 0.35; _c.copy(this.pos); _c.y += this.crawl ? 0.3 : 0.95; const open = d < 1.6 || this.dir.tac.sees(_b, _c, null), near = d < a.radius * 1.05; if (!this.alive) { if (open && near && d < R * 0.4) { this.blastT = now; this._burst(bl, new V3()); } return; }
    this.blastT = now; const dir = _d.subVectors(this.pos, c).setY(0).normalize().clone(), dmg = (open ? (near ? a.dmg * 1.6 : a.dmg * 0.9 * Math.max(0, 1 - (d - a.radius) / Math.max(1, R - a.radius)) ** 1.6) : near ? a.dmg * 0.25 : 0) * (friend ? 1 : this.ctx.perks?.v.dmg ?? 1); this.by = friend ? 'friend' : 'player'; this.hp -= dmg; this.notice(0.4);
    if (this.hp <= 0) return this.down('explosion', { dir, blast: bl, burst: near && dmg > 90, part: 'torso', bone: 'chest', ammo: e.ammo }); if (dmg > 45 && this.kind !== 'brute') { const l = ['legL', 'legR', 'armL', 'armR'][Math.floor(this.rng() * 4)]; if (this.rng() < 0.55) { this._off(l, dir, a); if (l[0] === 'l') { this.crawl = true; this.S.limp = null; } } } if (dmg > 14) { if (this.kind === 'brute') { this.animator.play('stagger', { dur: 0.9 }); this.busy = 1; } else this._knock({ bl }); }
  }
  _burst(bl, vel) {
    const ctx = this.ctx, H = this.human; if (!H.draw || !H.scan || !ctx.physics) return false; const max = ctx.settings.phone || ctx.settings.quality === 'low' ? 7 : 14; if (this.dir.pool.filter((f) => f.pieces).length >= max) return false;
    try { const rd = this.ragdoll; this.rig.root.updateMatrixWorld(true); this.pieces = new Burst(ctx, H, { ...bl, vel, rng: this.rng }); rd?.dispose(); this.ragdoll = null; } catch (err) { console.warn('burst', err); ctx.errors?.push(String(err)); this.pieces = null; H.rig.root.visible = true; return false; } this.dying = null; return true;
  }
  /** cause: shot | explosion | burn */
  down(cause, k = {}) {
    if (this.puppet && !this.told) return; if (this.cudM) this.cudM.visible = false;
    if (!this.alive) return; const ctx = this.ctx, S = this.S, A = this.animator; this.alive = false; this.stains ||= []; this.state = this.mode = 'down'; this.path = null; this.downT = 0; S.look = null; this.z.reach = 0; const vel = this.vel.clone(), am = AMMO[k.ammo] || AMMO['.338'], up = A.node !== 'prone' && !this.ragdoll && !this.rising && this.sink <= 0; this.rising = null; A.stop(); if (this.sink > 0) this.sink = 0;
    if (k.steel) k.part = 'head'; const gut = this.kind === 'fat' && k.part !== 'head';
    if (gut) this._spill(vel); else if (k.burst && k.blast && this._burst(k.blast, vel)) { /* in pieces */ } else if (this.ragdoll) { this.ragdoll.o.keep = false; if (cause === 'shot') this.ragdoll.strike({ ...k, rng: this.rng }); else if (k.blast) this.ragdoll.blast(k.blast.center, k.blast.radius, k.blast.strength); }
    else if (up && vel.length() < 1.6 && k.part === 'head' && this.rng() < 0.4) { A.play('collapse', { dir: k.dir }); this.dying = { t: this.rng.range(0.2, 0.42), vel, k, keep: 0.4 }; this.vel.set(0, 0, 0); } else { k.style = cause !== 'shot' ? 'thrown' : k.part === 'head' ? 'crumple' : am.death; this._ragdoll(vel, k, cause); }
    if (!this.lost.head && this.rng() < 0.5) this.dir.say(this, 'zDie', 0); this.dir.onDown(this, cause, k);
  }
  _ragdoll(vel, k, cause) {
    const S = this.S, A = this.animator, keep = k.keep ?? 1, shot = cause === 'shot' && k.dir; if (shot && keep > 0.5) A._hit({ part: k.part, bone: k.bone, dir: k.dir, force: clamp((AMMO[k.ammo]?.push || 4) * 0.18, 0.3, 1.2) });
    this.ragdoll = new Ragdoll(this.ctx, this.rig, { scale: this.scale, animator: A, state: S, velocity: vel, tone: cause === 'explosion' ? 0.2 : 1, knees: cause === 'explosion' || S.stance === 'prone' ? 0 : 1.4, ownBlast: !!k.blast, strike: shot ? { ammo: k.ammo, speed: (k.speed || AMMO[k.ammo]?.v || 850) * Math.sqrt(keep), bone: k.bone, part: k.part, dir: k.dir, point: keep > 0.5 ? k.point : null, style: k.style, rng: this.rng } : null }); if (S.stance === 'prone') this.ragdoll.knees = 0; if (k.blast) this.ragdoll.blast(k.blast.center, k.blast.radius, k.blast.strength, 0.45);
  }
  /** The bloated one goes up like a boil: bits everywhere, and whoever stands close gets his share. */
  _spill(vel) {
    const ctx = this.ctx, c = this.pos.clone(); c.y += 0.95; if (!this._burst({ center: c.clone().add(_a.set(0, -0.5, 0)), radius: 5, strength: 6.5 }, vel)) this._ragdoll(vel, { blast: { center: c, radius: 5, strength: 5 } }, 'explosion'); for (let i = 0; i < 6; i++) { const a = i * 1.05; ctx.fx?.blood?.({ pos: c, dir: _b.set(Math.cos(a), 0.35, Math.sin(a)), amount: 2.2 }); } ctx.fx?.debris?.({ pos: c, vel: _b.set(0, 3, 0), count: 26, kind: 'flesh', size: 0.06, speed: 6 }); ctx.fx?.dust?.({ pos: c, size: 2.4, amount: 0.9, color: [0.10, 0.11, 0.035], vel: { x: 0, y: 0.8, z: 0 } }); this.dir.sound('zBurst', c, 1.3);
    const P = ctx.player; if (P && !P.dead) { const d = P.pos.distanceTo(this.pos); if (d < 4.2 && this.dir.tac.sees(c, P.eye)) { P.damage({ amount: 62 * (1 - d / 5.6) * (this.dir.rule.hit ?? 1), from: this.pos.clone(), blast: true }); this.dir.splat(1 - d / 6); } } for (const f of this.dir.list) if (f !== this && f.alive && f.pos.distanceTo(this.pos) < 3.2) this.dir.later(0.05, () => f.alive && f._knock({ bl: { center: c, radius: 5, strength: 4.5 } }));
  }

  // ------------------------------------------------------------------ what it wants
  /** It knows. delay: seconds until it acts on it */
  notice(delay = 0.3) {
    if (!this.alive || this.puppet || this.state === 'hunting' || this.state === 'attack' || this.mode === 'feast' || this.mode === 'dig' || this.mode === 'fallen' || this.wake) return; this.wake = true; this.dir.later(delay, () => { this.wake = false; if (!this.alive || (this.mode !== 'wander' && this.mode !== 'feed')) return; const fed = this.mode === 'feed'; this.state = 'hunting'; this.mode = 'hunt'; this.path = null; this.pathT = 0; this.S.look = this.ctx.player?.eye || null; this.busy = fed ? 1.1 : 0.35; if (fed) { this.animator.stop('zFeed'); this.S.stance = 'crouch'; this.dir.later(0.55, () => this.alive && !this.crawl && this.mode !== 'fallen' && (this.S.stance = 'stand')); }
      if (this.kind === 'brute') { this.animator.play('zRoar', { dur: 2.2 }); this.busy = 2; this.dir.say(this, 'zRoar', 0, 1.6); } else if (this.runner && this.dist < 90) { if (this.rng() < 0.6) { this.animator.play('zRoar', { dur: 1.1 }); this.busy = Math.max(this.busy, 0.8); } this.dir.say(this, 'zScream', 0, 1.1); } else this.dir.say(this, 'zGroan', 0); });
  }
  _sense() {
    const P = this.ctx.player; if (!P) return; this.dist = this.pos.distanceTo(P.pos); if (P.dead) { this.sees = false; return; } if (this.state === 'hunting' || this.state === 'attack') { this.sees = this.dist < 60 && this.dir.tac.sees(this.eye, P.eye); return; }
    const low = P.stance !== 'stand', r = (P.torch ? 62 : 40) * (low ? 0.6 : 1); if (this.dist > r) return; _a.subVectors(P.pos, this.pos).setY(0).normalize(); const f = _a.x * Math.sin(this.S.yaw) + _a.z * Math.cos(this.S.yaw); if (f < 0.15 && this.dist > 5) return; if (this.dir.tac.sees(this.eye, P.eye)) this.notice(0.25 + this.rng() * 0.7);
  }
  update(dt) {
    this.downT += dt; if (!this.alive) return; this.t += dt; this.busy -= dt; this.cool -= dt; this.senseT -= dt; if (this.senseT <= 0) { this.senseT = this.dist < 60 ? 0.22 : 0.5; this._sense(); } if ((this.groanT -= dt) <= 0) { this.groanT = this.rng.range(3, 9); if (this.dist < 70) this.dir.say(this, this.state === 'hunting' && this.dist < 14 && this.rng() < 0.5 ? 'zSnarl' : 'zGroan', 2.5); }
    if (this.rising) return this._getUp(dt); switch (this.mode) { case 'dig': return this._dig(dt); case 'climb': return this._climbing(dt); case 'leap': return this._leaping(dt); case 'hold': this._holding(dt); break; case 'feed': this._turn(dt, 0); return; case 'wander': this._wander(dt); break; case 'feast': this._feast(dt); break; default: this._hunt(dt); } this._move(dt);
  }
  _wander(dt) {
    const r = this.rng; this.z.reach = 0; if (this.path) return; if ((this.next -= dt) > 0) return; this.next = r.range(2, 9); if (r() < 0.35) { this.yawWant = this.S.yaw + r.range(-1.6, 1.6); return; } const a = r() * 6.283, d = r.range(3, 14), q = this.ctx.nav?.nearestFree?.(this.home.x + Math.cos(a) * d, this.home.z + Math.sin(a) * d, 3); if (q && this.dir.slot()) this.path = this.dir.path(this.pos, { x: q.x, y: this.dir.tac.floor(q.x, q.z, this.pos.y + 1), z: q.z }); this.yawWant = null;
  }
  _dig(dt) {
    this.digT += dt; const T = this.digT, S = this.S; this.sink = this.sink0 * clamp(1 - T / 1.7); if ((this.dustT = (this.dustT || 0) - dt) < 0 && T < 1.8) { this.dustT = 0.14; this.ctx.fx?.debris?.({ pos: _a.copy(this.pos).setY(this.pos.y + 0.05), vel: _b.set(0, 1.2, 0), count: 3, kind: 'rock', size: 0.03, speed: 1.6 }); if (this.rng() < 0.4) this.dir.sound('dirtSlide', this.pos, 0.6, 0.8); }
    if (T > 1.8 && S.stance === 'prone') { S.stance = 'crouch'; } if (T > 2.7 && S.stance === 'crouch') { S.stance = 'stand'; } if (T > 3.2) { this.sink = 0; this.mode = 'hunt'; this.state = 'hunting'; if (this.runner) this.dir.say(this, 'zScream', 0); }
  }
  /** Straight at him if nothing is between, else along the way there. */
  _hunt(dt) {
    const P = this.ctx.player, S = this.S, T = this.type; if (!P || P.dead) return this._stop(); const dx = P.pos.x - this.pos.x, dz = P.pos.z - this.pos.z, d = Math.hypot(dx, dz), dy = P.pos.y - this.pos.y; this.dist = Math.hypot(d, dy); S.look = d < 40 ? P.eye : null; this.z.reach = d < 5 ? 1 : d < 16 && this.zeal > 0.35 ? 0.85 : this.zeal > 0.8 ? 0.6 : 0.12; this.state = 'hunting';
    if (this.acting) { this.path = null; this.strafe = true; this.yawWant = Math.atan2(dx, dz); if (this.t > this.acting) { this.acting = 0; this.chase = false; } return; } this.strafe = false; if (!this.crawl && this._trick(dt, d, dy, dx, dz)) return;
    const reach = T.reach * (this.crawl ? 0.85 : 1); if (d < reach && Math.abs(dy) < 1.35 + (P.stance === 'stand' ? 0 : 0.2)) { this.path = null; this.direct = false; this.yawWant = Math.atan2(dx, dz); if (this.cool <= 0 && this.busy <= 0 && Math.abs(wrap(this.yawWant - S.yaw)) < 0.6) this._attack(d); else this.strafe = true; return; }
    this.pathT -= dt; const near = d < 24 && Math.abs(dy) < 1.4; if (near && (this.dT = (this.dT || 0) - dt) <= 0) { this.dT = 0.25; _a.set(this.pos.x, this.pos.y + 0.55, this.pos.z); _b.set(P.pos.x, P.pos.y + 0.55, P.pos.z); this.direct = this.dir.tac.clear(_a, _b) && !this.dir.tac.truckBlocks(_a, _b); } if (!near) this.direct = this.blind > this.t; if (this.dir.pack.waits(this, d)) { this.path = null; this.direct = false; this.strafe = true; this.yawWant = Math.atan2(dx, dz); return; } if (this.direct) { this.path = null; return; }
    const moved = Math.hypot(P.pos.x - this.goal.x, P.pos.z - this.goal.z); if ((!this.path || moved > Math.max(1.6, d * 0.14)) && this.pathT <= 0 && this.dir.slot()) { this.pathT = clamp(d * 0.02, 0.5, 4) * (0.8 + 0.4 * this.rng()); this.goal.copy(P.pos); const p = this.dir.path(this.pos, this.dir.pack.goal(this, P, d, _c) ? _c : P.pos); this.path = p?.length ? p : null; if (!this.path) { this.direct = true; this.blind = this.t + 1.6; } }
    if (this.kind === 'brute' && d < 45 && Math.abs(dy) < 2.5 && (this.ramT = (this.ramT || 0) - dt) <= 0) { this.ramT = 0.3; _a.set(this.pos.x, this.pos.y + 1.1, this.pos.z); _b.set(dx / d, 0, dz / d); const h = this.ctx.solids.raycast(_a, _b, 2.4, false).filter((q) => q.owner === 'site').sort((p, q) => p.t - q.t)[0]; if (h) { this._ram(h.point.clone()); return; } }   // nothing between him and you stays standing
    // he is up there and there is no way: climb
    if (d < 2.6 && dy > 0.7 && dy < 5.5 && !this.crawl && (!this.path || this.path.length < 2)) { if ((this.upT = (this.upT || 0) + dt) > 1.4) { this.upT = 0; this._climb(P.pos); } } else this.upT = 0;
  }
  /** What only some of them do. True: that is all it does now. */
  _trick(dt, d, dy, dx, dz) {
    const P = this.ctx.player, K = this.kind, r = this.rng, stand = () => { this.path = null; this.strafe = true; this.yawWant = Math.atan2(dx, dz); return true; };
    if (K === 'leaper') {
      if (this.wind > 0) { this.z.hunch = 50; if ((this.wind -= dt) <= 0) { this.z.hunch = 34; this._leap(P, d); } return stand(); }
      if (this.t > this.leapT && this.busy <= 0 && d > 3.2 && d < 10.5 && Math.abs(dy) < 1.6 && this.direct && this.sees && P.hold?.by == null) { const w = this.twin; if (w?.alive && !w.crawl && w.mode === 'hunt' && !(w.wind > 0) && w.dist > 11 && w.dist < 60 && (this.waitT += dt) < 2.6) return stand(); /* not without the other one */ this.waitT = 0; if (w?.alive && w.mode === 'hunt') w.leapT = Math.min(w.leapT, w.t + 0.25 + 0.3 * r()); this.wind = 0.42; this.dir.say(this, 'zSnarl', 0, 1.3); return stand(); }
    } else if (K === 'screamer') {
      if (this.screaming > this.t) return stand(); if (this.t > this.leapT && d < 34 && this.sees) { this.leapT = this.t + 12; this.screaming = this.t + 2.1; this.animator.play('zRoar', { dur: 2.1 }); this.dir.later(0.55, () => { if (this.alive && this.mode !== 'fallen') this.dir.rally(this); }); return stand(); }
      if (d > 4.5 && d < 13 && this.sees) return stand(); // it does not come for you itself unless you come to it
    } else if (K === 'spitter') { // stays off and throws; a puddle where you stood, then the next one
      const sp = this.dir.spit; if (this.spitT > 0) { this.z.hunch = 34; sp.cud(this, clamp(1 - this.spitT / 0.95)); if ((this.spitT -= dt) <= 0) { this.z.hunch = 12; if (this.sees || d < 34) sp.throw(this); else sp.cud(this, 0); } return stand(); }
      if (this.t > this.leapT && this.busy <= 0 && d > 5 && d < 32 && Math.abs(dy) < 7 && this.sees) { this.leapT = this.t + r.range(3.6, 6.2); this.spitT = 0.95; this.animator.play('zRoar', { dur: 1.35 }); this.dir.say(this, 'zGroan', 0, 1.5); E0(this); return stand(); }
      if (d > 6 && d < 17 && this.sees && Math.abs(dy) < 4) return stand();
    } else if (K === 'fat') {
      if (this.fuse > 0) { this.z.tilt = Math.sin(this.t * 42) * 13; if ((this.fuse -= dt) <= 0) this.down('burst', { part: 'torso', bone: 'chest', dir: new V3(0, 1, 0) }); return stand(); }
      if (d < 2.1 && Math.abs(dy) < 1.4 && this.busy <= 0 && this.sees) { this.fuse = 0.85; this.dir.sound('zScream', this.pos, 1.2, 0.5); return stand(); }
    } else if (this.direct && d > 1.8 && d < 4.4 && this.t > this.lungeT && this.busy <= 0) { this.lungeT = this.t + r.range(2.2, 5); this.burstT = this.t + 0.6; if (r() < 0.5) this.dir.say(this, 'zSnarl', 1); }
    return false;
  }
  _leap(P, d) {
    const T = clamp(d / 10.5, 0.42, 0.9), v = P.vel, x = P.pos.x + (v?.x || 0) * T * 0.55, z = P.pos.z + (v?.z || 0) * T * 0.55; if (!this.dir.tac.clear(_a.copy(this.pos).setY(this.pos.y + 1.2), _b.set(x, P.pos.y + 1.2, z))) { this.leapT = this.t + 1; return; }
    this.mode = 'leap'; this.path = null; this.lp = { t: 0, T, from: this.pos.clone(), to: new V3(x, this.dir.tac.floor(x, z, P.pos.y + 0.5), z), H: 0.75 + 0.05 * d, hit: false }; this.S.yaw = Math.atan2(x - this.pos.x, z - this.pos.z); this.z.reach = 1; this.dir.say(this, 'zScream', 0, 1.2);
  }
  _leaping(dt) {
    const l = this.lp, P = this.ctx.player, u = clamp((l.t += dt) / l.T), p = this.pos; p.set(lerp(l.from.x, l.to.x, u), lerp(l.from.y, l.to.y, u) + 4 * l.H * u * (1 - u), lerp(l.from.z, l.to.z, u)); this.vel.set((l.to.x - l.from.x) / l.T, 0, (l.to.z - l.from.z) / l.T); this.z.reach = 1; this.dist = p.distanceTo(P.pos);
    if (!l.hit && !P.dead && u > 0.3 && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < 1.15 && Math.abs(P.pos.y - p.y) < 1.7) { l.hit = true; P.damage({ amount: this.type.hit * (this.dir.rule.hit ?? 1), from: p.clone() }); this.dir.splat(0.5); this.dir.sound('zClaw', P.eye, 1); P.vel?.add?.(_a.copy(this.vel).multiplyScalar(0.35)); p.y = l.to.y; this._landed(); P.hold?.start(this); return; }
    if (u >= 1) { p.y = l.to.y; this.ctx.solids?.resolve?.(p, 0.3, 1.6); this._landed(); }
  }
  _landed() { this.mode = 'hunt'; this.state = 'hunting'; this.leapT = this.t + this.rng.range(2.6, 5); this.busy = 0.55; this.vel.multiplyScalar(0.25); this.pathT = 0; }
  /** It has got you: close, face to face, until you tear loose. */
  _holding(dt) { const P = this.ctx.player; this.state = 'attack'; this.z.reach = 1; this.S.look = P.eye; if (P.hold?.by !== this) { this.mode = P.dead ? 'feast' : 'hunt'; return; } const dx = this.pos.x - P.pos.x, dz = this.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1, k = 1 - Math.exp(-10 * dt); this.pos.x += (P.pos.x + dx / d * 0.72 - this.pos.x) * k; this.pos.z += (P.pos.z + dz / d * 0.72 - this.pos.z) * k; this.vel.set(0, 0, 0); this.strafe = true; this.yawWant = Math.atan2(-dx, -dz); }
  chew() { const P = this.ctx.player; P.damage({ amount: this.type.bite * (this.dir.rule.hit ?? 1), from: this.pos.clone(), part: 'torso' }); this.dir.splat(0.55); this.dir.sound('zFlesh', P.eye, 1); this.dir.sound('zBite', P.eye, 0.9); this.ctx.fx?.blood?.({ pos: _a.copy(P.eye).setY(P.eye.y - 0.25).lerp(this.eye, 0.35), dir: _b.set(0, 0.6, 0), amount: 1.1 }); }
  _ram(p) { if (this.acting) return; this.path = null; const dur = 1.0; this.animator.play('zSwipe', { dur, side: 2, hit: () => { if (!this.alive) return; this.ctx.sites?.ruins?.hit(p, 1.45, 1.4, {}); this.ctx.duo?.told('m', p); const P = this.ctx.player; if (P?.camera) P.camera.shake = Math.max(P.camera.shake, 0.5 * clamp(1 - this.dist / 25)); } }); this.dir.say(this, 'zRoar', 3, 1.2); this.acting = this.t + dur * 0.8; this.ramT = 0.9; this.pathT = 0.8; }
  _climb(to) { const l = Math.hypot(to.x - this.pos.x, to.z - this.pos.z) || 1; this.mode = 'climb'; this.path = null; this.vel.set(0, 0, 0); const x = to.x - (to.x - this.pos.x) / l * 0.55, z = to.z - (to.z - this.pos.z) / l * 0.55; this.cl = { t: 0, from: this.pos.clone(), to: new V3(x, this.dir.tac.floor(x, z, to.y + 0.4), z) }; if (this.cl.to.y < to.y - 0.6) this.cl.to.set(to.x, to.y, to.z); this.cl.up = Math.max(0.7, (this.cl.to.y - this.pos.y) * 0.62); this.S.yaw = Math.atan2(to.x - this.pos.x, to.z - this.pos.z); }
  _climbing(dt) { const c = this.cl; c.t += dt; this.z.reach = 1; const u = clamp(c.t / c.up), f = clamp((c.t - c.up) / 0.45); this.pos.set(lerp(c.from.x, c.to.x, f), lerp(c.from.y, c.to.y + 0.05, u), lerp(c.from.z, c.to.z, f)); if (f >= 1) { this.pos.y = c.to.y; this.mode = 'hunt'; this.busy = 0.25; } }
  _attack(d) {
    const T = this.type, r = this.rng, P = this.ctx.player, arms = this.z.arm[0] > 0.5 || this.z.arm[1] > 0.5, bite = !this.lost.head && this.kind !== 'brute' && (this.crawl || !arms || (d < T.reach * 0.98 && r() < (P.hold?.ready ? 0.5 : 0.15))); this.state = 'attack'; const mad = this.dir.rule.fury ?? 1;
    const land = (amount, sound, slack) => { if (!this.alive || P.dead || this.mode === 'fallen') return false; const dd = Math.hypot(P.pos.x - this.pos.x, P.pos.z - this.pos.z), a = Math.abs(wrap(Math.atan2(P.pos.x - this.pos.x, P.pos.z - this.pos.z) - this.S.yaw)); if (dd > T.reach + slack || a > 0.9 || Math.abs(P.pos.y - this.pos.y) > 1.7) return false; P.damage({ amount: amount * (this.dir.rule.hit ?? 1), from: this.pos.clone(), part: this.crawl ? 'leg' : 'torso' }); this.dir.splat(amount / 40); this.dir.sound(sound, P.eye, 0.9); this.ctx.fx?.blood?.({ pos: _a.copy(P.eye).setY(P.eye.y - 0.35).lerp(this.eye, 0.3), dir: _b.set(0, 0.5, 0), amount: 0.8 }); if (this.kind === 'brute') P.vel?.add?.(_b.set(Math.sin(this.S.yaw) * 6, 0, Math.cos(this.S.yaw) * 6)); return true; };
    this.dir.say(this, bite ? 'zBite' : 'zSnarl', 0, 1.1); if (this.crawl) { this.acting = this.t + 0.8; this.cool = r.range(1.1, 1.7); this.dir.later(0.35, () => land(T.bite * 0.9, 'zFlesh', 0.25)); return; } this.chase = true;
    if (bite) { const dur = 1.45; this.animator.play('zBite', { dur, hit: () => { if (land(T.bite, 'zFlesh', 0.35)) P.hold?.start(this); } }); this.acting = this.t + dur * 0.85; this.cool = dur + r.range(0.2, 0.7) / mad; } else { const dur = this.kind === 'brute' ? 1.25 : r.range(0.78, 1.0), both = this.kind === 'brute' || r() < 0.22, side = both && arms && this.z.arm[0] > 0.5 && this.z.arm[1] > 0.5 ? 2 : this.z.arm[0] < 0.5 ? 1 : this.z.arm[1] < 0.5 ? 0 : r() < 0.5 ? 0 : 1; this.animator.play('zSwipe', { dur, side, hit: () => land(T.hit * (both ? 1.25 : 1), 'zClaw', 0.55) }); this.acting = this.t + dur * 0.8; this.cool = dur + r.range(0.1, 0.65) / mad; }
  }
  _stop() { this.mode = 'feast'; this.path = null; this.direct = false; this.acting = 0; }
  /** You are down. They kneel round you and eat. */
  _feast(dt) {
    const P = this.ctx.player; if (!P) return; if (!P.dead) { this.animator.stop('zFeed'); if (!this.crawl) this.S.stance = 'stand'; this.mode = 'hunt'; return; } const c = this.ctx.player.healthSys?.rag?.pos || P.pos, d = Math.hypot(c.x - this.pos.x, c.z - this.pos.z), S = this.S; this.z.reach = d < 4 ? 0.7 : 0.2; S.look = null; this.yawWant = Math.atan2(c.x - this.pos.x, c.z - this.pos.z);
    if (d < 0.95 || (this.stillT > 1.5 && d < 2)) { this.path = null; this.z.reach = 0; if (!this.crawl && S.stance !== 'kneel') { S.stance = 'kneel'; this.animator.play('zFeed'); } if ((this.dripT = (this.dripT || 0) - dt) < 0) { this.dripT = this.rng.range(0.5, 1.6); this.ctx.fx?.blood?.({ pos: _a.set(c.x, c.y + 0.25, c.z), dir: _b.set(0, 1, 0), amount: 0.5 }); this.dir.sound('zBite', c, 0.5, 0.8 + 0.4 * this.rng()); } return; }
    if (S.stance === 'kneel') return; if (!this.path && this.pathT <= 0 && d < 60 && this.dir.slot()) { this.pathT = 2; this.path = this.dir.path(this.pos, c); } this.pathT -= dt;
  }

  // ------------------------------------------------------------------ getting there
  _speed(d) { if (this.crawl) return this.dist < 12 ? 1.0 : 1.3; let v = this.mode === 'wander' ? this.walk * 0.62 : this.mode === 'feast' ? this.walk : this.runner && d < 75 ? this.run : d > 26 ? this.far * (d > 130 ? 1.55 : 1) : lerp(this.walk, this.far, clamp((d - 6) / 20)); if (this.S.limp && !this.runner) v *= 1 - 0.22 * this.S.limp.w; if (this.rage > this.dir.time && this.mode === 'hunt') v = Math.min(7.3, Math.max(v * 1.3, this.run)); if (this.burstT > this.t) v = Math.max(v, this.runner ? 7.2 : 5.6); if (this.lost.armL || this.lost.armR) v *= 0.92; return v; }
  _move(dt) {
    const S = this.S, p = this.pos, tac = this.dir.tac, P = this.ctx.player; let vx = 0, vz = 0, narrow = false; const chase = this.acting && this.chase && this.busy <= 0.05, held = this.busy > 0.05 || (this.acting && !chase) || this.wind > 0 || this.fuse > 0 || this.screaming > this.t || (this.strafe && !chase) || this.reel > this.t; if (this.reel > this.t) { vx = this.vel.x; vz = this.vel.z; }
    if (!held) { if ((this.direct || chase) && P && this.mode === 'hunt') { let dx = P.pos.x - p.x, dz = P.pos.z - p.z; const d = Math.hypot(dx, dz) || 1, v = (chase ? Math.min(3.4, this._speed(d) + 0.6) : this._speed(d)) * clamp((d - this.type.reach * 0.62) * 2.5, 0, 1); /* runners come round the side, and never in a straight line */ if (!chase && this.runner && this.cuts && P.flow && d > 4) { const T = Math.min(1.3, d / 8); dx += P.flow.x * T; dz += P.flow.z * T; } const a = !chase && this.runner && d > 4.5 ? this.side * 0.62 * clamp((d - 4.5) / 9) + 0.22 * Math.sin(this.t * 2.6 + this.id) : 0, c = Math.cos(a), s = Math.sin(a), e = Math.hypot(dx, dz) || 1, ux = dx / e, uz = dz / e; vx = (ux * c + uz * s) * v; vz = (uz * c - ux * s) * v; }
      else if (this.path?.length) { const w = this.path[0], last = this.path.length === 1, dx = w.x - p.x, dz = w.z - p.z, d = Math.hypot(dx, dz); narrow = !!(w.in || w.st); let v = this._speed(this.dist); if (w.st) v = Math.min(v, 2.4); else if (w.in) v = Math.min(v, 3.4); if (last && this.mode === 'wander') v = Math.min(v, Math.max(0.3, d * 2)); if (d < (w.st ? 0.12 : w.n ? 0.25 : 0.55)) { this.path.shift(); if (!this.path.length) this.path = null; } else { vx = dx / d * v; vz = dz / d * v; }
        if (Math.hypot(this.vel.x, this.vel.z) < 0.3 * v) { this.stuck += dt; if (this.stuck > 0.7) this.ghost = 1.6; if (this.stuck > 1.6) { this.stuck = 0; if (++this.jam > 2 && this.path.length > 1) { this.path.shift(); this.jam = 0; } else { this.path = null; this.pathT = 0; } } } else this.stuck = Math.max(0, this.stuck - dt); } else this.path = null; }
    if ((vx || vz || this.mode === 'hunt') && (this.ghost -= dt) <= 0) for (const f of this.dir.list) { if (f === this || !f.alive) continue; const dx = p.x - f.pos.x, dz = p.z - f.pos.z, d2 = dx * dx + dz * dz; if (d2 > 1.2 || Math.abs(f.pos.y - p.y) > 1) continue; const d = Math.sqrt(d2) || 0.1, wide = narrow ? 0.5 : 0.62 + 0.3 * (f.type.weight > 1.5 ? 1 : 0); if (d < wide) { const k = (wide - d) * 4 / d; vx += dx * k; vz += dz * k; } else if (!narrow && (vx || vz)) { const k = (1.1 - d) * 0.9 / d; vx += dz * k * (this.id & 1 ? 1 : -1); vz -= dx * k * (this.id & 1 ? 1 : -1); } }
    // never inside him
    if (P && !P.dead && this.mode !== 'wander') { const dx = p.x - P.pos.x, dz = p.z - P.pos.z, d = Math.hypot(dx, dz) || 0.01, m = 0.58 * (this.kind === 'brute' ? 1.5 : 1); if (d < m && Math.abs(p.y - P.pos.y) < 1.5) { vx += dx / d * (m - d) * 9; vz += dz / d * (m - d) * 9; } }
    if (!vx && !vz && this.vel.x === 0 && this.vel.z === 0) { this.stillT += dt; this._turn(dt, 0); return; } this.stillT = 0; const a = (this.burstT > this.t || this.reel > this.t ? 24 : this.runner ? 10 : 6.5) * dt, ex = vx - this.vel.x, ez = vz - this.vel.z, el = Math.hypot(ex, ez); if (!vx && !vz && el < 0.02) this.vel.set(0, 0, 0); else if (el > 0) { const k = Math.min(1, (vx || vz ? a : a * 1.6) / el); this.vel.x += ex * k; this.vel.z += ez * k; } const ox = p.x, oz = p.z; p.x += this.vel.x * dt; p.z += this.vel.z * dt; const sp = Math.hypot(this.vel.x, this.vel.z);
    if (sp > 0.02) { this.ctx.solids?.resolve?.(p, 0.3, 1.6); tac.pushOut(p); if (dt > 0) { const rx = (p.x - ox) / dt, rz = (p.z - oz) / dt; if (Math.hypot(rx, rz) < sp) { if (this.direct && Math.hypot(rx, rz) < sp * 0.35 && (this.blockT = (this.blockT || 0) + dt) > 0.5) { this.blockT = 0; this.direct = false; this.dT = 2.5; this.pathT = 0; } this.vel.x = rx; this.vel.z = rz; } } } const fy = tac.floor(p.x, p.z, p.y + 0.35); p.y = fy < p.y - 0.02 ? Math.max(fy, p.y - Math.max(3, 9 * (p.y - fy)) * dt) : lerp(p.y, fy, Math.min(1, dt * 12)); this._turn(dt, sp);
  }
  _turn(dt, sp) { const S = this.S; let want = this.yawWant; if (sp > 0.3 && !this.strafe) want = Math.atan2(this.vel.x, this.vel.z); if (want == null) return; const d = wrap(want - S.yaw), m = (this.runner || this.acting || this.mode === 'hold' ? 6.5 : 3.8) * dt; S.yaw += clamp(d * Math.min(1, dt * 8), -m, m); }

  // ------------------------------------------------------------------ body
  lateUpdate(dt) {
    if (this.benched) return; const S = this.S, A = this.animator, ctx = this.ctx, cam = ctx.camera; if (this.stains) for (let i = this.stains.length - 1; i >= 0; i--) { const s = this.stains[i]; s.t += dt; s.w.w = 0.02 + s.r * (1 - Math.exp(-s.t * 0.9)); if (s.t > 7) this.stains.splice(i, 1); } if (this.spurts.length) this._bleed(dt); if (this.pieces) { this.pieces.update(dt); this.pos.copy(this.pieces.pos); return; }
    if (!this.alive && !this.pooled && this.ragdoll && (this.ragdoll.frozen || this.ragdoll.t > 2.6)) { this.pooled = true; ctx.fx?.bloodPool?.({ pos: this.ragdoll.pos, radius: this.rng.range(0.55, 0.79) }); if (this.lost.head) { this.rig.bones.neck.getWorldPosition(_a); ctx.fx?.bloodPool?.({ pos: _a, radius: 0.7, time: 5 }); } }
    const hp = this.ragdoll ? this.ragdoll.pos : this.pos; _a.subVectors(hp, cam.position); const d = _a.length() || 1; cam.getWorldDirection(_b); const ls = ctx.lodScale || 1, half = Math.max(0.25, 0.62 / ls * (cam.aspect || 1.7)), inView = _a.dot(_b) > d * Math.cos(Math.min(1.4, Math.atan(half) + 3 / d + 0.05)), px = 1.8 / d * ls * 1158 * 0.95, bias = ctx.settings?.lodBias || 1; this.inView = inView;
    if ((this.lodT -= dt) < 0 || (inView && !this.wasIn)) { this.lodT = 0.25; const l = px * bias > 150 ? 0 : px * bias > 42 ? 1 : 2; if (l !== this.lodN) { this.lodN = l; this.human.setLod?.(l); } } this.wasIn = inView; A.lod = this.lodN || 0;
    if (this.ragdoll) { this.ragdoll.update(); this.pos.copy(this.ragdoll.pos); if (this.alive) this.eye.copy(this.pos); if (!this.ragdoll.frozen) this.human.update?.(dt, { wind: ctx.wind?.vec, vel: this.vel.set(0, 0, 0) }); return; }
    if (this.dying) { const y = this.dying; y.t -= dt; if (y.t <= 0) { this.dying = null; this._ragdoll(this.vel.clone(), { ...y.k, keep: y.keep }, 'shot'); return; } }
    this.cullDt += dt; const every = this.dying ? 0 : inView || d < 30 ? (px > 26 ? 0 : 0.034) : 0.12; if (this.cullDt < every) return; const h = Math.min(this.cullDt, 0.12); this.cullDt = 0; S.aimDir.set(Math.sin(S.yaw), -0.1, Math.cos(S.yaw)); A.update(h, S, this.lodN); if (this.sink > 0) { this.rig.root.position.y -= this.sink; this.rig.root.updateMatrixWorld(true); } A.eyeWorld(this.eye); this.human.update?.(h, { wind: ctx.wind?.vec, vel: this.vel });
  }
  /** Stumps pump for a moment. */
  _bleed(dt) { for (let i = this.spurts.length - 1; i >= 0; i--) { const s = this.spurts[i]; if ((s.t -= dt) <= 0) { this.spurts.splice(i, 1); continue; } if ((s.n -= dt) > 0) continue; s.n = 0.11 + 0.05 * this.rng(); const beat = 0.5 + 0.5 * Math.abs(Math.sin(s.t * 7)); s.b.localToWorld(_a.copy(s.at)); _b.copy(s.dir).transformDirection(s.b.matrixWorld); this.ctx.fx?.blood?.({ pos: _a, dir: _b.multiplyScalar(0.55 * beat * Math.min(1, s.t)), amount: 0.42 * beat, splash: this.rng() < 0.4 }); } }
  dispose() { this.pieces?.dispose(); this.ragdoll?.dispose(); this.human.dispose?.(); this.human.root.removeFromParent(); }
}
