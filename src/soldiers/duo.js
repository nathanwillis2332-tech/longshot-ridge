// Two players: the soldiers, their trucks, mortars and the civilians. What is the same in every mode is in net/duo.js.
/*
 Two players, one fight. The host's machine runs the hostiles, their trucks and the waves; the guest's machine shows them ("puppets") and tells the host what its player hit.
 Each machine moves its own player, flies its own player's rounds, and decides what a blast or a bullet does to its own player.
   say    (always arrives): R everybody anew, d somebody is down, p/q a movement, s shots, x explosions, b rounds of the other player, f/t hits, h he hits you, W wave clock ... (all of them, with their rules: ARCHITECTURE.md)
   places (10 a second): where the hostiles, the trucks and the other player are; shown a little later and evenly (net/flow.js)
*/
import { MAP_ID } from '../core/map.js';
import * as THREE from 'three';
import { Mate } from '../net/mate.js';
import { strip, full, v3, un3, wrap, PX, ZO, PY, PA, PV, i16 } from '../net/wire.js';
import { AMMO, GUN_ORDER, damageAt } from '../core/ammo.js';
import { setDifficulty } from '../core/settings.js';
import { Visibility } from './senses.js';
import { cry } from './calls.js';
import { DuoBase } from '../net/duo.js';
import { Track } from '../net/flow.js';
import { ROLES } from './roles.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, _a = new V3(), _b = new V3(), _q = new Q4(), _p = new Q4(), GHOST = { ghost: true }, HOSTILE = { isFighter: true, ghost: true, pos: null };
const STANCE = ['stand', 'crouch', 'kneel', 'prone', 'bench', 'sit', 'sitOut', 'drive', 'gunner', 'crouchCover', 'high', 'passenger', 'lean'], HOLD = ['low', 'ready', 'shoulder', 'sling', 'none', 'hand'], AMS = Object.keys(AMMO), KIND = ['rifle', 'mounted'], STATE = { unaware: 0, suspicious: 1 };
/** One man in a packet; SOFT: how much of each number may change without a word (net/duo.js, _fresh), SEAT: the same for somebody on a truck, whose place is the seat. */
const MAN = () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vz: 0, st: 'stand', hold: 'low', w: 0, seat: 0, yaw: 0, ay: 0, ap: 0, peek: 0, lean: 0 }), SOFT = [0, 0, 0, 1, 3, 1, 250, 250, 250, 60, 60, 25, 25], SEAT = [0, 0, 0, 1e5, 1e5, 1e5, 1e5, 400, 400, 1e5, 1e5, 25, 25], mix = (p, q, k) => p + (q - p) * k, turn = (p, q, k) => p + wrap(q - p) * k, clock = () => performance.now() / 1000, idx = (l, v) => Math.max(0, l.indexOf(v));

export class SoldierDuo extends DuoBase {
  get words() { return { trades: ROLES }; }
  _body() { return new Mate(this.ctx, this); }
  // ------------------------------------------------------------------ taking hold of the game, once
  _hook() {
    if (this.hooked) return; this.hooked = true; const { ctx } = this, D = this, C = ctx.combat, B = C.explosives, E = ctx.events, say = (...m) => this.say(...m), on = (n, f) => E.on(n, (e) => { if (this.up && ctx.duo === this) f(e || {}); });
    // rounds, rockets, grenades of this player
    const spawn = C.bullets.spawn.bind(C.bullets); let shotAt = -1; C.bullets.spawn = (o) => { if (this.up && (o.shooter ?? 'player') === 'player') { say('b', v3(o.pos), v3(o.dir), o.speed ?? 0, o.ammo || '.338', shotAt === ctx.time ? 0 : 1, C.weaponId); shotAt = ctx.time; } return spawn(o); };
    const sendable = (o) => this.up && !o.shooter?.ghost && (this.host || (o.shooter ?? 'player') === 'player'), whose = (s) => (s === 'player' || s === undefined ? 0 : 1);
    for (const n of ['launch', 'lob', 'throwFrag', 'throwPack']) { const f = B[n].bind(B); B[n] = (o) => { if (sendable(o)) say('k', n, v3(o.pos), v3(o.dir || o.vel), whose(o.shooter), o.cooked || 0); return f(o); }; }
    const boom = B.explode.bind(B); B.explode = (o) => {
      if (!this.up || o.net) return boom(o); if (o.shooter?.ghost) return null;
      if (this.guest) { if (o.ammo === 'fuel' && !o.truck) { say('br', v3(o.pos)); return null; } if (o.shooter !== 'player' || o.truck) return null; }
      this._whose(o); this.tell((p) => ['x', v3(o.pos), o.ammo || 'rocket', o.size ?? 1, o.normal ? v3(o.normal) : 0, o.shooter === 'player' ? 0 : o.shooter === 'friend' ? (o.who === p.n ? 3 : 0) : o.shooter?.isFighter ? 1 : 2, o.truck ? o.truck.id : -1]); return boom(o);
    };
    // houses: the host says when one comes down
    const R = ctx.sites?.ruin; if (R?.collapse) { const f = R.collapse.bind(R); R.collapse = (id, by, net) => { if (this.up && this.guest && !net) return false; const r = f(id, by); if (r && this.up && this.host) say('c', id); return r; }; }
    // this player's gestures
    const A = this.me.animator, play = A?.play?.bind(A); if (play) A.play = (n, o) => { if (this.up && this.live && n !== 'recoil') say('a', n, strip(o) || {}); return play(n, o); };
    let rel = false; this.poll = () => { const r = !!C.view.reloading; if (r !== rel) { rel = r; if (r) say('a', 'reload', { dur: C.weapon?.def.reload || 2.5 }); } };
    // trucks
    for (const t of this.trucks) this._hookTruck(t, say);
    const again = C.hud.restart.bind(C.hud); C.hud.restart = (w) => { if (this.up && this.guest) { this.team.ask('again'); return; } again(w); };
    if (this.guest) return; const dir = ctx.enemies;
    // the hostiles: everything somebody else has to see
    for (const f of this.men) this._hookMan(f, say); const G = dir.gun, fire = G.launch.bind(G); G.launch = (f, m, d, o) => { if (this.up) say('s', f.id, v3(m), v3(d), idx(AMS, o.ammo || '7.62x39'), idx(KIND, o.kind || 'rifle'), o.tracer ? 1 : 0, Math.round(o.r || 100)); return fire(f, m, d, o); };
    on('mission:reset', () => { for (const s of dir.squads) s.kn = null; this._muster('mission:reset'); }); on('wave:start', () => { for (const s of dir.squads) s.kn = null; this._muster('wave:start'); }); on('wave:clear', () => this._wave()); on('mission:clear', () => this._wave());
    on('wave:fled', (e) => say('F', e.n)); on('enemy:hit', (e) => { if (e.shooter === 'player' && e.enemy) e.enemy.by = 'player'; }); for (const n of ['mortar:call', 'mortar:fired', 'mortar:silenced']) on(n, (e) => say('e', n, e.enemy ? e.enemy.id : -1)); on('mortar:shell', (e) => say('w', v3(e.pos)));
  }
  _hookMan(f, say) {
    const live = () => this.up && !f.muteNet && !f.benched, A = f.animator, play = A.play.bind(A), stop = A.stop.bind(A), down = f.down.bind(f), knock = f._knockdown.bind(f), drop = f.dropWeapon.bind(f);
    A.play = (n, o) => { if (live() && f.alive && n !== 'recoil') say('p', f.id, n, strip(o) || {}); return play(n, o); }; A.stop = (n) => { if (live() && f.alive && n) say('q', f.id, n); return stop(n); };
    f.down = (cause, k = {}) => { if (!f.alive) return; if (cause === 'explosion') { const x = this.ctx.combat.explosives.log.at(-1), w = x?.shooter; f.by = w === 'friend' || w === 'player' ? w : null; if (w === 'friend') f.byN = x.who; } if (live()) { const bag = strip(k) || {}, at = v3(f.pos), yaw = +f.S.yaw.toFixed(3); this.tell((p) => ['d', f.id, cause, bag, at, yaw, f.by === 'friend' ? (f.byN === p.n ? 1 : 2) : f.by === 'player' ? 2 : 0]); } f.muteNet = true; try { down(cause, k); } finally { f.muteNet = false; } };
    f._knockdown = (b, d) => { if (live()) say('n', f.id, strip(b), strip(d)); f.muteNet = true; try { knock(b, d); } finally { f.muteNet = false; } };
    f.dropWeapon = (v, d) => { if (live() && f.alive) say('u', f.id); return drop(v, d); };
  }
  // ------------------------------------------------------------------ what the other one says
  _say(m) {
    const { ctx } = this, C = ctx.combat, M = this.mate, E = ctx.events, f = (id) => this.man(id);
    switch (m[0]) {
      case 'hi': if (this._old(m[1])) return; if (this.guest && m[1]?.map && m[1].map !== MAP_ID) { this.menu?.('map', m[1].map); this.link.close(); } return; case 'in': this.first.hisIn = true; this.menu?.('hisIn'); return this._go(); case 'beat': if (this.guest) this.ctx.world?.day?.hear(m[1]); return; case 'gun': return;
      case 'a': if (M?.here && !M.dead) M.animator.play(m[1], full(m[2])); return;
      case 'b': { const pos = un3(m[1]), dir = un3(m[2]); C.bullets.spawn({ pos, dir, ammo: m[4], speed: m[3] || undefined, shooter: 'friend', trailFrom: 3 }); if (m[5]) { ctx.fx?.muzzle?.({ pos: pos.clone(), dir: dir.clone(), kind: m[6] === 'bolt' || m[6] === 'amr' ? 'sniper' : 'rifle' }); E.emit('weapon:fired', { pos, dir, shooter: 'friend', who: M?.n, ammo: m[4], weapon: m[6] }); M?.animator.play('recoil', { amount: 0.4 }); if (M) M.speedSeen = 1; } return; }
      case 'k': { const pos = un3(m[2]), v = un3(m[3]), who = m[4] ? HOSTILE : GHOST; if (m[1] === 'throwFrag' || m[1] === 'throwPack') C.explosives[m[1]]({ pos, vel: v, shooter: who, cooked: m[5] }); else { const r = m[1] === 'launch'; ctx.fx?.muzzle?.({ pos: pos.clone(), dir: v.clone(), kind: r ? 'rpg' : 'gl' }); ctx.audio?.play?.(r ? 'rocketLaunch' : 'glShot', { pos: pos.clone(), gain: 1 }); C.explosives[m[1]]({ pos, dir: v, shooter: who }); if (!m[4]) E.emit('noise', { pos }); } return; }
      case 'x': { const pos = un3(m[1]), t = m[6] >= 0 ? this.trucks.find((q) => q.id === m[6]) : null; if (m[2] === 'fuel' && !t) this._drum(pos, true); if (m[2] === 'ammobox' && this.guest) this._crate(m[1]); C.explosives.explode({ net: true, pos, ammo: m[2], size: m[3], normal: m[4] ? un3(m[4]) : null, shooter: this.host ? 'friend' : m[5] === 1 ? { isFighter: true, pos } : m[5] === 0 ? 'friend' : m[5] === 3 ? 'player' : null, truck: t, who: this.host ? (this.blastN = this.first.n) : 0 }); return; }
      case 'h': if (this.guest) this.me.damage(full(m[1])); return; case 'over': if (this.guest) this._over(true); return; case 'c': if (this.guest) ctx.sites?.ruin?.collapse(m[1], null, true); return;   /* the host's alone */
    }
    if (this.host) return this._sayHost(m); const g = f(m[1]);
    switch (m[0]) {
      case 'R': return this._anew(m[1]); case 'W': return this._clock(m[1]);
      case 'd': if (this._kept(g, m[6] === 1 ? 'player' : m[6] === 2 ? 'friend' : null) || !g?.alive) return; if (!g.seat) { g.pos.set(...m[4]); g.S.yaw = m[5]; } { const k = full(m[3]); k.dir ||= new V3(0, 0, -1); if (g.rising) { g.rising = null; } g.by = m[6] === 1 ? 'player' : m[6] === 2 ? 'friend' : null; g.down(m[2], k); } return;
      case 'p': if (g?.alive && !g.rising) { g.animator.play(m[2], full(m[3])); if (m[2] === 'shout' || m[2] === 'point') cry(ctx, g, m[3]?.call); } return;
      case 'q': if (g?.alive) g.animator.stop(m[2]); return; case 'n': if (g?.alive && !g.rising) { g.seat = null; g.S.seat = null; g._knockdown(full(m[2]), full(m[3])); } return; case 'u': if (g?.alive && g.weapon) { g.dropWeapon(new V3()); g.unarmed = true; } return;
      case 's': if (g?.alive) { const o = un3(m[2]), d = un3(m[3]), kind = KIND[m[5]]; ctx.enemies.gun.launch(g, o, d, { ammo: AMS[m[4]], kind, tracer: !!m[6], r: m[7], harmless: true }); if (kind === 'mounted') { const G = g.truck?.gun; if (G) { G.rv += 1.6; G.shots++; } } else g.animator.play('recoil', { amount: 0.22 + (g.W?.recoil || 0.3) * 0.9 }); } return;
      case 'T': { const t = this.trucks.find((q) => q.id === m[1]); if (!t) return; const a = m[3].map((v) => (v && v._v ? un3(v._v) : v && typeof v === 'object' ? full(v) : v)); if (m[2] === 'popTyre' && !a[1]) a[1] = null; t.killer = m[4] === 2 ? 'player' : m[4] === 1 ? 'friend' : null; t.net = true; try { t[m[2]](...a); } finally { t.net = false; } return; }
      case 'F': for (const q of ctx.enemies.list) if (q.alive) q.bench(); ctx.enemies.remaining = 0; E.emit('enemies:remaining', { n: 0 }); E.emit('wave:fled', { n: m[1] }); return;
      case 'e': E.emit(m[1], { enemy: m[2] >= 0 ? f(m[2]) : null }); return; case 'w': { const p = un3(m[1]); ctx.audio?.play?.('shellFall', { pos: p.setY(p.y + 8), gain: 1.1 }); return; }
    }
  }
  _sayHost(m) {
    const { ctx } = this; switch (m[0]) {
      case 'f': { const g = this.man(m[1]); if (!g || g.benched) return; if (g.alive) { g.by = 'friend'; g.byN = this.first.n; } g.onHit({ net: true, shooter: 'friend', ammo: m[2], speed: m[3], energy: m[4], dir: un3(m[5]), damageScale: m[9] || 1 }, { part: m[6], bone: m[7], point: un3(m[8]) }); return; }
      case 't': { const t = this.trucks.find((q) => q.id === m[1]); if (!t || t.benched) return; const h = { ...m[2], lp: un3(m[3]), ln: un3(m[4]) }, x = { point: un3(m[5]), normal: un3(m[6]), part: m[7], surface: h.surf }; t._hit(h, x, { net: true, shooter: 'player', ammo: m[8], speed: m[9], fragment: !!m[10], dir: un3(m[11]) }); return; }
      case 'br': this._drum(un3(m[1]), false); return;
    }
  }
  /** A hit of this player on a puppet. */
  hit(f, info, h) { this.say('f', f.id, info.ammo || '.338', Math.round(info.speed || 700), Math.round(info.energy || 1500), v3(info.dir), h.part, h.bone, v3(h.point), info.damageScale ?? 1); const ammo = info.ammo || '.338', full = ROLES[f.trade]?.hp || 100; f.dealt = (f.dealt || 0) + damageAt(ammo, info.speed || 700, h.part) * (info.damageScale ?? 1); if (f.trade !== 'heavy' && !info.fragment && !info.bullet?.bounces && this.live && f.dealt > full * 1.15) this._expect(f, () => { f.by = 'player'; f.down('shot', { amount: full, part: h.part, bone: h.bone, dir: info.dir.clone(), point: h.point.clone(), ammo, speed: info.speed || 700 }); }); }

  // ------------------------------------------------------------------ who is there
  _muster(why) { this._retell(); const { ctx } = this, W = ctx.waves; for (const f of this.men) f.by = null; this.say('R', { why, ...(why === 'resume' && { at: this._where }), g: this.game, n: W?.n || 1, diff: ctx.settings.difficulty, men: ctx.enemies.list.map((f) => [f.id, f.arm, f.trade || 0, f.seat && !f.truck?.isBeast ? f.truck.id : -1, f.seat && !f.truck?.isBeast ? this._trucksSeat(f) : -1, +f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2), +f.S.yaw.toFixed(2)]) }); this._wave(); }
  _trucksSeat(f) { return f.truck?.seats?.indexOf(f.seat) ?? -1; }
  _wave() { const W = this.ctx.waves; this.say('W', { n: W?.n || 1, phase: W?.phase || 'fight', t: W ? +W.t.toFixed(2) : 0 }); }
  _anew(o) {
    const { ctx } = this, W = ctx.waves, dir = ctx.enemies, same = this.gid === o.g && o.why !== 'mission:reset', here = same && (!W || W.n === o.n); this.gid = o.g; this.must = o.men; this.early.clear(); this.hope.clear(); setDifficulty(ctx, o.diff, false);
    if (here && ['resume', 'sync'].includes(o.why)) { /* the same fight goes on: only what is missing is put there */ const on = new Set(o.men.map((m) => m[0])); for (const m of o.men) { const f = this.man(m[0]); if (!f || (f.alive && !f.benched)) continue; if (f.seat?.occupant === f) f.seat.occupant = null; this._enrol(dir, f, m); if (!dir.list.includes(f)) dir.list.push(f); f.weaponGroup?.removeFromParent(); f.weaponStill = false; f.slumped = false; f.reset(); f.track?.clear(); } for (const f of dir.list) if (f.alive && !on.has(f.id)) this._gone(f); dir.remaining = o.men.length; ctx.events.emit('enemies:remaining', { n: dir.remaining }); return; }
    if (W) { W.n = o.n; W.phase = 'fight'; } for (const f of this.men) f.track?.clear(); for (const t of this.trucks) { t.want = null; t.track?.clear(); } if (o.why === 'wave:start' || same) { if (W) W.dip = 1.2; ctx.events.emit('wave:start', { n: o.n, rule: W?.rule }); } else { ctx.events.emit('mission:reset', { wave: o.n }); if (o.at && o.why === 'resume') this._joinAt(o.at); else this._beside(); }
  }
  /** He has fallen over there and nobody has told us. */
  _gone(f) { f.by = 'friend'; if (f.rising) f.rising = null; f.down('shot', { part: 'torso', bone: 'chest', amount: 1, dir: new V3(0, 0, -1) }); }
  /** Called by the hostiles' director on the guest instead of choosing men itself. False: nothing has been heard yet. */
  muster(dir) {
    if (!this.must) return false; const on = new Map(this.must.map((m) => [m[0], m])); dir.rule = this.ctx.waves?.rule || dir.rule; if (dir.pool) dir.list.length = 0; for (const s of dir.squads) if (dir.pool) s.members.length = 0;
    for (const f of this.men) { const m = on.get(f.id); if (!m) { f.setRole?.(null); f.o = f.o0 || (f.o0 = f.o); f.bench?.(); continue; } this._enrol(dir, f, m); if (dir.pool) { dir.list.push(f); f.squad.members.push(f); } } dir.total = dir.list.length; return true;
  }
  _enrol(dir, f, m) { f.dealt = 0; const o0 = f.o0 || (f.o0 = f.o); f.setRole?.(null); f.setArm(m[1]); if (m[2]) f.setRole(m[2]); const t = m[3] >= 0 ? this.trucks.find((q) => q.id === m[3]) : null, seat = t?.seats[m[4]] || null; f.o = { ...o0, truck: t || null, seat, pos: new V3(m[5], m[6] + 0.3, m[7]), yaw: m[8], post: null, site: null, route: null }; }
  _clock(o) { const { ctx } = this, W = ctx.waves; if (!W) return; const was = W.phase; W.n = o.n; W.phase = o.phase; W.t = o.t; this.wAt = clock(); if (was !== o.phase) { if (o.phase === 'break') ctx.events.emit('wave:clear', { n: o.n }); else if (o.phase === 'done') ctx.events.emit('mission:clear', {}); } }

  // ------------------------------------------------------------------ every frame
  /** Before the modules. */
  update(dt) {
    const { ctx } = this, P = this.me, H = ctx.combat.hud; if (!this.up) return; this._look(dt); for (const m of this.mates) m.update(dt); P.controls = !P.dead && !H.overlay.open && !H.guns?.open && !H.sum.open; if (this.host && ctx.enemies.playerDown && this.standing.length) ctx.enemies.playerDown = false;
    if (this.guest) { const W = ctx.waves; if (W) { if (W.phase === 'break') { W.t = Math.max(0.05, W.t - dt); W.dip = Math.max(0, Math.min(1, 1.25 - W.t / 0.9)); } else if (W.dip > 0) W.dip = Math.max(0, W.dip - dt * 1.6); } }
    this.team.update(dt); if (P.dead) this._fallen(dt); else this._apart(dt); if (this.safe > 0 && (this.safe -= dt) <= 0) P.healthSys.god = this.wasGod || false;
  }
  /** Host: the hostiles into the packet of places; gives back where the next number goes. */
  _men(a, o, now) {
    for (const f of this.ctx.enemies.list) {
      if (!f.alive) continue; this._trace(f, now); if (a[2] > 250) continue; const S = f.S, d = S.aimDir, H = S.hurt, on = f.seat && !f.truck?.isBeast, x = i16(f.pos.x * PX), z = i16((f.pos.z + ZO) * PX), go = !on && this._moved(f, x, z); a[o] = f.id | idx(STANCE, typeof S.stance === 'string' ? S.stance : 'stand') << 8 | idx(HOLD, S.weaponHold) << 12; a[o + 1] = Math.round((S.aim || 0) * 15) | (S.limp ? 16 | (S.limp.side ? 32 : 0) : 0) | (H?.[0] ? 64 : 0) | (H?.[1] ? 128 : 0) | (STATE[f.state] ?? 2) << 8 | (f.crawl ? 1024 : 0) | (f.strafe ? 2048 : 0) | (f.arm === 'dmr' && f.charge > 0.25 ? 4096 : 0); a[o + 2] = on ? (f.truck.id + 1) * 16 + Math.max(0, this._trucksSeat(f)) : 0;
      a[o + 3] = x; a[o + 4] = i16(f.pos.y * PY); a[o + 5] = z; a[o + 6] = i16(wrap(S.yaw) * PA); a[o + 7] = i16(Math.atan2(d.x, d.z) * PA); a[o + 8] = i16(Math.asin(Math.max(-1, Math.min(1, d.y))) * PA); a[o + 9] = go ? i16(f.vel.x * PV) : 0; a[o + 10] = go ? i16(f.vel.z * PV) : 0; a[o + 11] = i16((S.peek || 0) * 1000); a[o + 12] = i16((S.lean || 0) * 1000); if (!this._fresh(f, a, o, 13, on ? SEAT : SOFT, now, this._far(f.pos))) continue; a[2]++; o += 13;
    } return o;
  }
  _blurt(b) {
    if (b.byteLength % 2) return; const a = new Int16Array(b), now = clock(), H = this.head; if (a[0] !== 1 && a[0] !== 2) return; const T = H.open(a[1], now); H.hear(T, now); if (T <= (this.sT ?? -1e12) && this.sT - T < 30) return; this.sT = T; if (a[0] === 2) { this._place(a); return; } if (this.host) return; const all = 6 + a[2] * 13 + a[3] * 13; this._players(a, all); if (!this.must || T < this.since) return; let o = 6;
    for (let i = 0; i < a[2]; i++, o += 13) { const w = a[o] & 0xffff, f = this.man(w & 255); if (!f) continue; const R = (f.track ||= new Track(MAN)), s = R.next(); s.t = T; s.st = STANCE[w >> 8 & 15]; s.hold = HOLD[w >> 12 & 7]; s.w = a[o + 1]; s.seat = a[o + 2]; s.x = a[o + 3] / PX; s.y = a[o + 4] / PY; s.z = a[o + 5] / PX - ZO; s.yaw = a[o + 6] / PA; s.ay = a[o + 7] / PA; s.ap = a[o + 8] / PA; s.vx = a[o + 9] / PV; s.vz = a[o + 10] / PV; s.peek = a[o + 11] / 1000; s.lean = a[o + 12] / 1000; R.put(H.t); }
    this._hearTrucks(a, o, a[3], T);
  }
  // --- host: each hostile thinks about the player who is nearer to him
  turn(f, dt) {
    const { ctx } = this, P = this.me, dir = ctx.enemies; if (!this.up || !f.alive) return f.update(dt); let M = f.tgt ? this.mateAt(f.tgt) : null; if (f.tgt && !M?.here) { f.tgt = 0; M = null; f.tgtT = 0; } if (!f.tgt && !this.mates.some((m) => m.here)) return f.update(dt);
    if ((f.tgtT = (f.tgtT || 0) - dt) <= 0) { f.tgtT = 0.7 + 0.5 * Math.random(); f.tgt = this._nearer(f); M = f.tgt ? this.mateAt(f.tgt) : null; }
    const s = f.squad, w = f.tgt || 0, kn = (s.kn ||= { n: 0, k: [s.known, null, null, null] }); if (kn.n !== w) { kn.k[kn.n] = s.known; kn.n = w; s.known = kn.k[w]; } if (!w) return f.update(dt); const v = dir.vis; ctx.player = M; dir.vis = M.vis ||= new Visibility(ctx); try { f.update(dt); } finally { ctx.player = P; dir.vis = v; }
  }
  eyes(dt) { if (!this.up) return; const { ctx } = this; for (const M of this.mates) { if (!M.here) continue; ctx.player = M; try { (M.vis ||= new Visibility(ctx)).update(dt); } finally { ctx.player = this.me; } } }
  // --- guest: hostiles follow what was heard
  puppets(dir, dt) { for (const f of dir.list) this._puppet(f, dt); }
  _puppet(f, dt) {
    if (!f.alive) return; f.t += dt; f.busy -= dt; const R = f.track, T = this.head.t; if (f.rising) { this._hasten(f); f._rise(dt); f.led = false; return; } const S = f.S; f.strafe = false; if (!R?.n || T == null) return; R.at(T); const { a, b, k } = R, s = R.now;
    f.state = ['unaware', 'suspicious', 'peek'][s.w >> 8 & 3] || 'peek'; f.aimYaw = turn(a.ay, b.ay, k); f.aimPitch = mix(a.ap, b.ap, k); f.dist = f.pos.distanceTo(this.me.pos);
    if (s.seat) { const tr = this.trucks.find((q) => q.id === (s.seat >> 4) - 1), seat = tr?.seats[s.seat & 15]; if (seat && f.seat !== seat) { if (f.seat) f.seat.occupant = null; f.truck = tr; f.seat = seat; seat.occupant = f; f._sit(); if (seat.pose === 'gunner') f._takeGun(); } S.yaw = s.yaw; S.aim = (s.w & 15) / 15; f.led = false; return; }
    if (f.seat) { if (f.gun) f._leaveGun(); if (f.seat.occupant === f) f.seat.occupant = null; f.seat = null; S.seat = null; S.grips = null; if (f.weapon) f.weapon.visible = true; f.mode = 'net'; }
    if (!f.led) { f.led = true; R.from(T, f.pos.x, f.pos.y, f.pos.z); } R.place(T, dt, f.pos); f.vel.set(mix(a.vx, b.vx, k), 0, mix(a.vz, b.vz, k)); if (R.over) f.vel.multiplyScalar(Math.max(0, 1 - R.over / 0.13));
    S.yaw = wrap(turn(a.yaw, b.yaw, k)); S.stance = s.st; S.weaponHold = s.hold; S.aim = (s.w & 15) / 15; S.peek = mix(a.peek, b.peek, k); S.lean = mix(a.lean, b.lean, k); f.strafe = !!(s.w & 2048); f.crawl = !!(s.w & 1024); S.limp = s.w & 16 ? S.limp || { side: s.w & 32 ? 1 : 0, w: 0.7 } : null; S.hurt = s.w & 192 ? [s.w & 64 ? 1 : 0, s.w & 128 ? 1 : 0] : null; f.mode = 'net'; S.look = f.state !== 'unaware' ? f._estimate() : null;
    if (s.w & 4096) { f.muzzleWorld(f.muzzle); f.charge = Math.min(1, (f.charge || 0) + dt * 1.4); this.ctx.enemies.glint(f, f.muzzle, f.charge); } else f.charge = 0;
  }
  aimPoint(f) { const c = Math.cos(f.aimPitch || 0); return f.aimAt.set(f.pos.x + Math.sin(f.aimYaw || 0) * c * 80, f.pos.y + 1.4 + Math.sin(f.aimPitch || 0) * 80, f.pos.z + Math.cos(f.aimYaw || 0) * c * 80); }
}
