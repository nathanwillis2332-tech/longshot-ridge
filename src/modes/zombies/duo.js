// Two players: the dead, what they leave behind, the flares, and the two survivors. What is the same in every mode is in net/duo.js.
/*
 Two players, one fight. The host's machine runs the dead, what they leave behind, the flares and the waves; the guest's machine shows them ("puppets") and tells the host what its player hit.
 Each machine moves its own player, flies its own player's rounds, and decides what a blast or a bullet does to its own player.
   say    (always arrives): R everybody anew, z one more comes, d one is down, P/L/l/n head, limb, legs, thrown over, p/q a movement, V a voice, v spit, m a wall, x explosions, b rounds of the other player, f/t/g hits, h it hits you, O/o/G it has got you, D/Q what they leave, r a flare, H/W the break ...
   blurt  (12 to 15 a second): where the dead, the trucks and the other player are
*/
import { MAP_ID } from '../../core/map.js';
import * as THREE from 'three';
import { Mate } from '../../net/mate.js';
import { strip, full, v3, un3, wrap, PX, ZO, PY, PA, PV, i16 } from '../../net/wire.js';
import { GUN_ORDER } from '../../core/ammo.js';
import { setDifficulty } from '../../core/settings.js';
import { DROPS } from './combat/drops.js';
import { DuoBase } from '../../net/duo.js';
import { TYPES } from './enemies/types.js';
import { mode } from '../../core/mode.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, _a = new V3(), _b = new V3(), _q = new Q4(), GHOST = { ghost: true }, HOSTILE = { isFighter: true, ghost: true, pos: null };
const STANCE = ['stand', 'crouch', 'kneel', 'prone', 'sit'], HOLD = ['low', 'ready', 'shoulder', 'sling', 'none', 'hand'], STATE = ['unaware', 'hunting', 'attack', 'feeding', 'rising'], N = 12;
const DELAY = 0.13, RATE = 1 / 12, MINE = 1 / 15, clock = () => performance.now() / 1000, idx = (l, v) => Math.max(0, l.indexOf(v));

export class DeadDuo extends DuoBase {
  get words() { return { kinds: TYPES, drops: DROPS }; }
  get per() { return N; }
  _state(s, info) {
    const { ctx } = this; if (s === 'joined') { this.up = true; this.heardT = clock(); this._hook(); this.mate ||= this._mate(ctx.settings.survivor); this.hisIn = false; this.judge?.clear(); this.mSeq = this.sSeq = undefined; this.say('hi', { v: 2, map: MAP_ID, who: this.ctx.settings.survivor }); if (this.meIn) this.say('in'); }
    if (s === 'lost') { this.up = this.live = false; this.hisIn = false; this.mate?.show(false); this.hisHold = 0; if (this.host) for (const f of this.men) { f.tgt = 0; if (f.mode === 'hold' && ctx.player.hold.by !== f) f.mode = 'hunt'; } } this.menu?.(s, info);
  }
  // ------------------------------------------------------------------ taking hold of the game, once
  _hook() {
    if (this.hooked) return; this.hooked = true; const { ctx } = this, D = this, C = ctx.combat, B = C.explosives, E = ctx.events, say = (...m) => this.link.say(m), on = (n, f) => E.on(n, (e) => { if (this.up && ctx.duo === this) f(e || {}); });
    // rounds, rockets, grenades of this player
    const spawn = C.bullets.spawn.bind(C.bullets); let shotAt = -1; C.bullets.spawn = (o) => { if (this.up && (o.shooter ?? 'player') === 'player') { say('b', v3(o.pos), v3(o.dir), o.speed ?? 0, o.ammo || '.338', shotAt === ctx.time ? 0 : 1, C.weaponId); shotAt = ctx.time; } return spawn(o); };
    const sendable = (o) => this.up && !o.shooter?.ghost && (this.host || (o.shooter ?? 'player') === 'player'), whose = (s) => (s === 'player' || s === undefined ? 0 : 1);
    for (const n of ['launch', 'lob', 'throwFrag']) { const f = B[n].bind(B); B[n] = (o) => { if (sendable(o)) say('k', n, v3(o.pos), v3(o.dir || o.vel), whose(o.shooter), o.cooked || 0); return f(o); }; }
    const boom = B.explode.bind(B); B.explode = (o) => {
      if (!this.up || o.net) return boom(o); if (o.shooter?.ghost) return null;
      if (this.guest) { if (o.ammo === 'fuel' && !o.truck) { say('br', v3(o.pos)); return null; } if (o.shooter !== 'player' || o.truck) return null; }
      say('x', v3(o.pos), o.ammo || 'rocket', o.size ?? 1, o.normal ? v3(o.normal) : 0, o.shooter === 'player' ? 0 : o.shooter === 'friend' ? 3 : o.shooter?.isFighter ? 1 : 2, o.truck ? o.truck.id : -1); return boom(o);
    };
    // houses: the host says when one comes down
    const R = ctx.sites?.ruins; if (R?.collapse) { const f = R.collapse.bind(R); R.collapse = (q, net) => { if (this.up && this.guest && !net) return; if (this.up && this.host && !q.falling && !q.fallen) say('c', q.c.id); f(q); }; }
    // this player's gestures
    const A = this.me.animator, play = A?.play?.bind(A); if (play) A.play = (n, o) => { if (this.up && this.live && n !== 'recoil') say('a', n, strip(o) || {}); return play(n, o); };
    let rel = false; this.poll = () => { const r = !!C.view.reloading; if (r !== rel) { rel = r; if (r) say('a', 'reload', { dur: C.weapon?.def.reload || 2.5 }); } };
    // trucks
    for (const t of this.trucks) this._hookTruck(t, say);
    const again = C.hud.restart.bind(C.hud); C.hud.restart = (w) => { if (this.up && this.guest) { this.team.ask('again'); return; } again(w); };
    if (this.guest) return;
    for (const f of this.men) this._hookMan(f, say); on('mission:reset', () => { this.mate.hold.by = null; this.hisHold = 0; this._muster('mission:reset'); }); on('wave:start', () => { this.mate.hold.by = null; this.hisHold = 0; this._muster('wave:start'); }); on('wave:clear', () => this._wave());
    for (const n of ['enemy:scream', 'enemy:spitter', 'night:on', 'night:won']) on(n, (e) => say('e', n, e.enemy ? e.enemy.id : -1));
  }
  /** Everything one of the dead does that the other one has to see. */
  _hookMan(f, say) {
    const live = () => this.up && !f.mute && !f.benched, A = f.animator, play = A.play.bind(A), stop = A.stop.bind(A), mute = (g) => { const m = f.mute; f.mute = true; try { return g(); } finally { f.mute = m; } };
    A.play = (n, o) => { if (live() && f.alive) say('p', f.id, n, strip(o) || {}); return play(n, o); }; A.stop = (n) => { if (live() && f.alive && n) say('q', f.id, n); return stop(n); };
    const wrapIt = (n, tell) => { const g = f[n].bind(f); f[n] = (...a) => { if (live() && f.alive) tell(...a); return mute(() => g(...a)); }; };
    wrapIt('_popHead', (d, am) => { if (!f.lost.head) say('P', f.id, v3(d), am?.dmg || 60); }); wrapIt('_off', (l, d, am, dead) => { if (!dead && !f.lost[l]) say('L', f.id, l, v3(d), am?.dmg || 60, am?.push || 3); }); wrapIt('_fall', () => { if (!f.crawl) say('l', f.id); });
    { const g = f._knock.bind(f); f._knock = (o) => { if (live() && f.alive && !f.ragdoll && f.kind !== 'brute') say('n', f.id, strip(o) || {}); mute(() => g(o)); }; }
    { const g = f.down.bind(f); f.down = (cause, k = {}) => { if (!f.alive) return; if (live()) say('d', f.id, cause, strip(k) || {}, v3(f.pos), +f.S.yaw.toFixed(3), f.by === 'friend' ? 1 : 0); if (f.by === 'friend' && k.part === 'head' && cause === 'shot') { const L = (this.pops ||= []); L.push({ t: clock(), at: f.pos.clone(), on: new Set() }); if (L.length > 12) L.shift(); } this.as(this.me, () => mute(() => g(cause, k))); }; }
    { const g = f.rise.bind(f); f.rise = (o) => { mute(() => g(o)); if (this.up && !this.ctx.enemies.mustering) say('z', this._card(f)); }; }
  }
  _card(f) { return [f.id, f.kind, +f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2), +f.S.yaw.toFixed(2), f.mode === 'dig' || f.mode === 'feed' ? f.mode : 'hunt', f.runner ? 1 : 0]; }
  /** With another player in the place of this machine's own. */
  as(M, f) { const { ctx } = this, was = ctx.player; ctx.player = M || this.me; try { return f(); } finally { ctx.player = was; } }
  /** The host tells the guest something about the world. */
  told(n, p, v, ...r) { if (this.up && this.host) this.link.say([n, p ? v3(p) : 0, v ? v3(v) : 0, ...r]); }
  voice(f, name, gain) { if (this.up && this.host && !f.mute) this.link.say(['V', f.id, name, +gain.toFixed(2)]); }
  get chooses() { return !!this.hisHold && this.live && clock() - this.hisHold < 45; }
  focus() { const M = this.mate; if (!this.live || !M?.here) return null; if (M.dead) return this.me; return this.me.dead || Math.random() < 0.5 ? M : this.me; }
  /** The other player as the dead know him: he can be taken hold of too, but tears himself loose on his own machine. */
  _mate(who) {
    const M = new Mate(this.ctx, this, who), D = this; M.torch = true; M.hold = {
      by: null, rest: 0, t: 0, bite: 0, get ready() { return !this.by && this.rest <= 0 && !M.dead && M.stance !== 'prone'; },
      start(f) { if (!this.ready || !f.alive) return false; this.by = f; this.t = 0; this.bite = 0.35; f.mode = 'hold'; f.path = null; f.acting = 0; f.direct = false; D.say('O', f.id); D.ctx.enemies.say(f, 'zSnarl', 0, 1.2); return true; },
      free() { const f = this.by; this.by = null; this.rest = 4; this.freeT = clock(); if (f?.mode === 'hold') { f.mode = 'hunt'; f.state = 'hunting'; f.cool = 1.2; f.pathT = 0; } },
      update(dt) { if (this.rest > 0) this.rest -= dt; const f = this.by; if (!f) return; this.t += dt; if (!f.alive || f.mode !== 'hold' || M.dead || this.t > 25) { this.free(); return; } if ((this.bite -= dt) <= 0) { this.bite = 0.85; f.mute = true; f.animator.play('zBite', { dur: 0.95 }); f.mute = false; } },
    }; return M;
  }
  // ------------------------------------------------------------------ what the other one says
  _say(m) {
    const { ctx } = this, C = ctx.combat, M = this.mate, E = ctx.events, f = (id) => this.man(id);
    switch (m[0]) {
      case 'hi': if (this.guest && m[1]?.map && m[1].map !== MAP_ID) { this.menu?.('map', m[1].map); this.link.close(); return; } { const w = m[1]?.who; if (w && !this.live && mode.choices?.survivor && Object.hasOwn(mode.choices.survivor, w) && this.mate && this.mate.who !== w) { const old = this.mate; this.mate = this._mate(w); old.dispose(); } } return; case 'in': this.hisIn = true; this.menu?.('hisIn'); return this._go(); case 'beat': if (this.guest) this.ctx.world?.day?.hear(m[1]); return; case 'gun': return;
      case 'a': if (M?.here && !M.dead) M.animator.play(m[1], full(m[2])); return;
      case 'b': { const pos = un3(m[1]), dir = un3(m[2]); C.bullets.spawn({ pos, dir, ammo: m[4], speed: m[3] || undefined, shooter: 'friend', trailFrom: 3 }); if (m[5]) { ctx.fx?.muzzle?.({ pos: pos.clone(), dir: dir.clone(), kind: m[6] === 'bolt' || m[6] === 'amr' ? 'sniper' : 'rifle' }); E.emit('weapon:fired', { pos, dir, shooter: 'friend', ammo: m[4], weapon: m[6] }); M?.animator.play('recoil', { amount: 0.4 }); if (M) M.speedSeen = 1; } return; }
      case 'k': { const pos = un3(m[2]), v = un3(m[3]), who = m[4] ? HOSTILE : GHOST; if (m[1] === 'throwFrag') C.explosives.throwFrag({ pos, vel: v, shooter: who, cooked: m[5] }); else { const r = m[1] === 'launch'; ctx.fx?.muzzle?.({ pos: pos.clone(), dir: v.clone(), kind: r ? 'rpg' : 'gl' }); ctx.audio?.play?.(r ? 'rocketLaunch' : 'glShot', { pos: pos.clone(), gain: 1 }); C.explosives[m[1]]({ pos, dir: v, shooter: who }); if (!m[4]) E.emit('noise', { pos }); } return; }
      case 'x': { const pos = un3(m[1]), t = m[6] >= 0 ? this.trucks.find((q) => q.id === m[6]) : null; if (m[2] === 'fuel' && !t) this._drum(pos, true); if (m[2] === 'ammobox' && this.guest) this._crate(m[1]); C.explosives.explode({ net: true, pos, ammo: m[2], size: m[3], normal: m[4] ? un3(m[4]) : null, shooter: this.host ? 'friend' : m[5] === 1 ? { isFighter: true, pos } : m[5] === 0 ? 'friend' : m[5] === 3 ? 'player' : null, truck: t }); return; }
      case 'h': if (this.host) return; if (m[1].from) ctx.enemies.sound('zClaw', this.me.eye, 0.9); return this.me.damage(full(m[1])); case 'Q': { const L = C.drops, d = L.list.find((q) => q.id === m[1]); if (d) L._gone(d); L.give(m[2], M); return; } case 'over': if (this.guest) this._over(true); return; case 'c': { if (this.host) return; const R = ctx.sites?.ruins, B = R?.boxes.find((b) => b.c.id === m[1]); if (B) R.collapse(R._of(B), true); return; }
    }
    if (this.host) return this._sayHost(m); const g = f(m[1]);
    const dir = ctx.enemies, told = (h) => { g.told = true; try { h(); } finally { g.told = false; } }; switch (m[0]) {
      case 'R': return this._anew(m[1]); case 'W': return this._clock(m[1]);
      case 'z': { const q = m[1], h = f(q[0]); if (!h) return; this._up(dir, h, q); return; }
      case 'd': if (!g?.alive) return; g.pos.set(...m[4]); g.S.yaw = m[5]; g.by = m[6] ? 'player' : 'friend'; told(() => { const k = full(m[3]); k.dir ||= new V3(0, 0, -1); g.down(m[2], k); }); return;
      case 'P': if (g?.alive) told(() => g._popHead(un3(m[2]), { dmg: m[3] })); return; case 'L': if (g?.alive) told(() => g._off(m[2], un3(m[3]), { dmg: m[4], push: m[5] })); return; case 'l': if (g?.alive) told(() => g._fall()); return;
      case 'n': if (g?.alive && !g.rising) told(() => g._knock(full(m[2]))); return;
      case 'p': if (g?.alive && !g.rising) g.animator.play(m[2], full(m[3])); return; case 'q': if (g?.alive) g.animator.stop(m[2]); return;
      case 'V': if (g && !g.lost.head) ctx.audio?.play?.(m[2], { pos: { x: g.pos.x, y: g.pos.y + (g.crawl ? 0.4 : 1.55), z: g.pos.z }, gain: m[3], pitch: g.traits.pitch * (0.93 + 0.14 * Math.random()) }); return;
      case 'S': return dir.splat(m[1]); case 'm': ctx.sites?.ruins?.hit(un3(m[1]), 1.45, 1.4, {}); return;
      case 'v': { const h = f(m[3]), p = un3(m[1]); if (!h) return; dir.spit.cud(h, 0); dir.spit.fly(h, p, un3(m[2])); dir.sound('zFlesh', p, 1.1, 0.7); dir.sound('zSnarl', p, 1, 0.7); return; }
      case 'O': if (!g || !this.me.hold.start(g)) this.say('o'); return;
      case 'D': C.drops.put(m[3], un3(m[1]), m[4]); return;
      case 'r': { const R = C.rush; if (m[3] === 'start') R.start({ to: un3(m[1]), l: 0, T: m[4] }); else if (R.on) { R.on.left = m[4]; if (m[3] === 'won') R.win(true); else if (m[3] === 'lost') R.lose(true); } return; }
      case 'e': if (m[1] === 'enemy:scream' && g) { ctx.audio?.play?.('zScream', { pos: g.pos.clone().setY(g.pos.y + 1.6), gain: 2.4, pitch: 0.72 }); const c = this.me.camera; c.shake = Math.max(c.shake, 0.8 * Math.max(0, 1 - g.pos.distanceTo(this.me.pos) / 45)); } E.emit(m[1], { enemy: g || null }); return;
      case 'T': { const t = this.trucks.find((q) => q.id === m[1]); if (!t) return; const a = m[3].map((v) => (v && v._v ? un3(v._v) : v && typeof v === 'object' ? full(v) : v)); if (m[2] === 'popTyre' && !a[1]) a[1] = null; t.killer = m[4] === 2 ? 'player' : m[4] === 1 ? 'friend' : null; t.net = true; try { t[m[2]](...a); } finally { t.net = false; } return; }
    }
  }
  /** The host's own numbers for what only the dead bring along: a burst head, a hand that tears loose, a power picked up. */
  _weigh(m, t) {
    const J = this.judge, k = m[0], M = this.mate, W = this.ctx.waves, no = (w) => { J.refuse(w); return false; }; if (!super._weigh(m, t)) return false;
    if (k === 'g') { const f = this.man(m[1]), n = Math.min(3, W.n); if (!f?.alive || !J.there(m[1], [f.pos.x, f.pos.y + 1, f.pos.z], 2, t)) return no('target'); const by = (this.pops ||= []).find((p) => t - p.t < 2.5 && !p.on.has(m[1]) && f.pos.distanceTo(p.at) < 2.4 + 0.5 * n + 2); if (!by) return no('shot'); by.on.add(m[1]); m[2] = Math.min(m[2], 45 + 45 * n); return true; }
    if (k === 'H') { if (!m[1]) return true; if (W.phase !== 'break') return no('wait'); if (this.waitFor !== W.n) { this.waitFor = W.n; this.waitT = t; } return t - this.waitT < 45 || no('wait'); }
    if (k === 'G') { const held = M.hold.by || t - (M.hold.freeT ?? -99) < 2.5, stand = m[1] >= 4.9 && this.stood !== W.n; if (!held && !stand) return no('hold'); if (!held) this.stood = W.n; m[1] = Math.min(held ? 3.4 : 5, m[1]); M.hold.freeT = -99; return true; }
    if (k === 'Q') { const d = this.ctx.combat.drops.list.find((q) => q.id === m[1]); return d && d.k === m[2] && DROPS[d.k].power && Math.hypot(d.m.position.x - M.pos.x, d.m.position.z - M.pos.z) < 5 ? true : no('drop'); }
    return true;
  }
  /** 20 % for every pick of hollow points; he can have made one for each wave. While "one shot, one kill" runs, that too. */
  guestForce(f) { const P = this.ctx.power, one = P?.on('one') ? (this.oneT = clock()) : this.oneT; return (1 + 0.2 * Math.min(5, this.ctx.waves.n)) * (clock() - (one ?? -99) < 1.5 ? (f.kind === 'brute' ? 6 : 40) : 1); }
  _sayHost(m) {
    const { ctx } = this; switch (m[0]) {
      case 'g': { const g = this.man(m[1]); if (g?.alive) { g.by = 'friend'; g.damage({ amount: m[2], part: 'torso', dir: un3(m[3]), ammo: '7.62x51' }); } return; } case 'o': this.mate.hold.free(); return; case 'H': this.hisHold = m[1] ? clock() : 0; return;
      case 'G': this.mate.hold.free(); this.as(this.mate, () => this.me.hold.push(m[1], !!m[2], m[3] >= 0 ? this.man(m[3]) : null, this.mate)); return;
      case 'f': { const g = this.man(m[1]); if (!g?.alive) return; this.as(this.mate, () => g.onHit({ net: true, shooter: 'friend', ammo: m[2], speed: m[3], dir: un3(m[5]), damageScale: m[9] || 1 }, { part: m[6], bone: m[7], point: un3(m[8]) }, g.kind === 'riot' && m[6] === 'head' && g.helmet > 0)); return; }
      case 't': { const t = this.trucks.find((q) => q.id === m[1]); if (!t || t.benched) return; const h = { ...m[2], lp: un3(m[3]), ln: un3(m[4]) }, x = { point: un3(m[5]), normal: un3(m[6]), part: m[7], surface: h.surf }; t._hit(h, x, { net: true, shooter: 'player', ammo: m[8], speed: m[9], fragment: !!m[10], dir: un3(m[11]) }); return; }
      case 'br': this._drum(un3(m[1]), false); return;
    }
  }
  /** A hit of this player on a puppet: his perks count, so they go along. */
  hit(f, info, h) { const { ctx } = this, k = (info.damageScale ?? 1) * (ctx.perks?.v.dmg ?? 1) * (ctx.power?.on('one') ? (f.kind === 'brute' ? 6 : 40) : 1); this.say('f', f.id, info.ammo || '.338', Math.round(info.speed || 700), 0, v3(info.dir), h.part, h.bone, v3(h.point), +k.toFixed(3)); }

  // ------------------------------------------------------------------ who is there
  _muster(why) { const { ctx } = this, E = ctx.enemies, W = ctx.waves; this.say('R', { why, n: W.n, diff: ctx.settings.difficulty, all: E.total, left: E.remaining, men: E.list.filter((f) => f.alive).map((f) => this._card(f)) }); this._wave(); }
  _wave() { const W = this.ctx.waves; this.say('W', { n: W?.n || 1, phase: W?.phase || 'fight', t: W ? +W.t.toFixed(2) : 0, hold: W?.waiting ? 1 : 0 }); }
  _anew(o) { const { ctx } = this, W = ctx.waves; this.must = o.men; this.mustAll = o.all; this.mustLeft = o.left; setDifficulty(ctx, o.diff, false); if (W) { W.n = o.n; W.phase = 'fight'; } for (const f of this.men) f.snap = null; this.sSeq = undefined; for (const t of this.trucks) t.want = null; if (o.why === 'wave:start') { if (W) W.dip = 1.2; ctx.events.emit('wave:start', { n: o.n, rule: W?.rule }); } else { ctx.events.emit('mission:reset', { wave: o.n }); this._beside(); } }
  /** Called by the director on the guest instead of choosing the dead itself. False: nothing has been heard yet. */
  muster(dir) { if (!this.must) return false; dir.rule = this.ctx.waves.rule; dir.toCome = []; dir.list.length = 0; for (const f of this.men) if (!f.benched) f.bench(); for (const m of this.must) this._up(dir, this.man(m[0]), m); dir.total = this.mustAll; dir.remaining = this.mustLeft; return true; }
  _up(dir, f, m) { if (!f) return; f.snap = f.prev = null; f.become(m[1]); f.rise({ pos: new V3(m[2], m[3], m[4]), yaw: m[5], mode: m[6] }); f.runner = !!m[7]; if (!dir.list.includes(f)) dir.list.push(f); }
  _clock(o) { const { ctx } = this, W = ctx.waves; if (!W) return; const was = W.phase; W.n = o.n; W.phase = o.phase; W.t = o.t; this.stands = !!o.hold; if (was !== o.phase) { if (o.phase === 'break') ctx.events.emit('wave:clear', { n: o.n }); else if (o.phase === 'done') ctx.events.emit('mission:clear', {}); } }

  // ------------------------------------------------------------------ every frame
  /** Before the modules. */
  update(dt) {
    const { ctx } = this, P = this.me, H = ctx.combat.hud; if (!this.up) return; this.mate?.update(dt); if (this.host) this.mate?.hold.update(dt); P.controls = !P.dead && !H.overlay.open && !H.guns?.open && !H.sum.open && !H.picker?.open && !H.victory?.open; if (this.host && ctx.enemies.playerDown && !this.mate.dead && this.mate.here) ctx.enemies.playerDown = false; if (this.host && this.live && P.dead && this.mate.dead && !ctx.enemies.playerDown) ctx.enemies.playerDown = true;
    if (this.guest) { const W = ctx.waves; if (W) { if (W.phase === 'break' && !this.stands && !W.held) { W.t = Math.max(0.05, W.t - dt); W.dip = Math.max(0, Math.min(1, 1.25 - W.t / 0.9)); } else if (W.dip > 0) W.dip = Math.max(0, W.dip - dt * 1.6); } }
    this.team.update(dt); if (P.dead) this._fallen(dt); else this._apart(dt); if (this.safe > 0 && (this.safe -= dt) <= 0) P.healthSys.god = this.wasGod || false;
  }
  /** On its own clock too, so that a hidden or frozen game still says that it is there. */
  tick() {
    if (!this.up) return; const t = clock(), away = t - this.heardT; if (away > 30) { this.link.cut(); return; } const q = away > 4; if (q !== this.quiet) { this.quiet = q; this.menu?.(q ? 'quiet' : 'back'); } if (t - (this.bt || 0) > 1.5) { this.bt = t; const D = this.host && this.ctx.world?.day; if (D) this.say('beat', D.say()); else this.say('beat'); } if (!this.live) return; this.poll?.();
    if (t - this.mt > MINE) { this.mt = t; this._mine(); } if (this.host) { if (t - this.st > RATE) { this.st = t; this._show(); } { const o = this.ctx.combat.rush.on; if (o && t - (this.rt || 0) > 1) { this.rt = t; this.told('r', null, null, 'left', +o.left.toFixed(2)); } } if (this.ctx.waves?.phase === 'break' && t - this.wt > 1) { this.wt = t; this._wave(); } }
  }
  /** Host: all of the dead and the trucks in one packet. */
  _show() {
    const E = this.ctx.enemies, L = E.list.filter((f) => f.alive), K = this.trucks.filter((t) => !t.benched && (t.v.vel.lengthSq() > 0.002 || (this.kt = (this.kt || 0) + 1) % 24 < 5)), a = new Int16Array(6 + L.length * N + K.length * 13); a[0] = 1; a[1] = this.seq++ & 0x7fff; a[2] = L.length; a[3] = K.length; a[4] = E.remaining; a[5] = E.total; let o = 6; const M = this.mate;
    const now = clock(); for (const f of L) { this._trace(f, now); const S = f.S, z = f.z, l = S.limp; a[o] = f.id | idx(STANCE, S.stance) << 8 | idx(STATE, f.state) << 11; a[o + 1] = (f.crawl ? 1 : 0) | (f.strafe ? 2 : 0) | (f.mode === 'hold' ? 4 : 0) | (l ? 8 | (l.side ? 16 : 0) | Math.round(l.w * 15) << 5 : 0) | (f.helmet > 0 ? 512 : 0) | (f.spitT > 0 ? 1024 : 0) | (S.look ? (S.look === M?.eye ? 4096 : 2048) : 0);
      a[o + 2] = i16(f.pos.x * PX); a[o + 3] = i16(f.pos.y * PY); a[o + 4] = i16((f.pos.z + ZO) * PX); a[o + 5] = i16(wrap(S.yaw) * PA); a[o + 6] = i16(f.vel.x * PV); a[o + 7] = i16(f.vel.z * PV); a[o + 8] = (Math.round(z.hunch) + 128 & 255) | (Math.round(z.tilt) + 128 & 255) << 8; a[o + 9] = (Math.round(z.lean) + 128 & 255) | Math.round(Math.min(1, z.reach) * 255) << 8; a[o + 10] = i16((f.sink || 0) * 1000); a[o + 11] = Math.round(z.arm[0] * 15) | Math.round(z.arm[1] * 15) << 4; o += N; }
    for (const t of K) { const v = t.v, q = v.quat, g = t.gun; a[o] = t.id | (t.engineOn ? 256 : 0) | (t.state === 'driving' ? 512 : 0); a[o + 1] = i16(v.pos.x * PX); a[o + 2] = i16(v.pos.y * PY); a[o + 3] = i16((v.pos.z + ZO) * PX); a[o + 4] = i16(q.x * 32000); a[o + 5] = i16(q.y * 32000); a[o + 6] = i16(q.z * 32000); a[o + 7] = i16(q.w * 32000); a[o + 8] = i16(v.vel.x * PV); a[o + 9] = i16(v.vel.y * PV); a[o + 10] = i16(v.vel.z * PV); a[o + 11] = i16((g?.yaw || 0) * PA); a[o + 12] = i16((g?.pitch || 0) * PA); o += 13; } this.link.blurt(a.buffer);
  }
  _blurt(b) {
    if (b.byteLength % 2) return; const a = new Int16Array(b), t = clock(); if (a[0] === 2) { if (((a[1] - (this.mSeq ?? a[1] - 1)) & 0x7fff) > 0x4000) return; this.mSeq = a[1]; this._place(a); return; }
    if (a[0] !== 1 || this.host || !this.must) return; if (((a[1] - (this.sSeq ?? a[1] - 1)) & 0x7fff) > 0x4000) return; this.sSeq = a[1]; let o = 6; this.snapAt = t;
    const E = this.ctx.enemies; if (E.remaining !== a[4]) { E.remaining = a[4]; this.ctx.events.emit('enemies:remaining', { n: a[4] }); } E.total = a[5];
    for (let i = 0; i < a[2]; i++, o += N) { const w = a[o] & 0xffff, f = this.man(w & 255); if (!f) continue; const b8 = a[o + 8] & 0xffff, b9 = a[o + 9] & 0xffff, s = { at: t, st: STANCE[w >> 8 & 7], state: STATE[w >> 11 & 7], w: a[o + 1], x: a[o + 2] / PX, y: a[o + 3] / PY, z: a[o + 4] / PX - ZO, yaw: a[o + 5] / PA, vx: a[o + 6] / PV, vz: a[o + 7] / PV, hunch: (b8 & 255) - 128, tilt: (b8 >> 8) - 128, lean: (b9 & 255) - 128, reach: (b9 >> 8) / 255, sink: a[o + 10] / 1000, arm: [(a[o + 11] & 15) / 15, (a[o + 11] >> 4 & 15) / 15] }; f.prev = f.snap && t - f.snap.at < 0.6 ? f.snap : s; f.snap = s; }
    for (let i = 0; i < a[3]; i++, o += 13) { const k = this.trucks.find((q) => q.id === (a[o] & 255)); if (!k) continue; const W = (k.want ||= { p: new V3(), q: new Q4(), v: new V3() }); W.at = t; W.p.set(a[o + 1] / PX, a[o + 2] / PY, a[o + 3] / PX - ZO); W.q.set(a[o + 4], a[o + 5], a[o + 6], a[o + 7]).normalize(); W.v.set(a[o + 8] / PV, a[o + 9] / PV, a[o + 10] / PV); W.drive = !!(a[o] & 512); if (!k.exploded) { k.engineOn = !!(a[o] & 256); if (k.gun) { k.gun.wantYaw = a[o + 11] / PA; k.gun.wantPitch = a[o + 12] / PA; } } }
  }
  // --- host: each of them goes for the player who is nearer to it
  turn(f, dt) {
    const M = this.mate, P = this.me; if (!this.up || !M?.here || !f.alive) { f.tgt = 0; return f.update(dt); }
    if ((f.tgtT = (f.tgtT || 0) - dt) <= 0 && f.mode !== 'hold' && f.mode !== 'leap' && !(f.wind > 0) && !f.acting) { f.tgtT = 0.6 + 0.5 * Math.random(); const a = P.dead ? 1e9 : f.pos.distanceTo(P.pos), b = M.dead ? 1e9 : f.pos.distanceTo(M.pos), was = f.tgt || 0; f.tgt = was ? (a < b * 0.75 ? 0 : 1) : b < a * 0.75 ? 1 : 0; if (f.tgt !== was) { f.path = null; f.pathT = 0; f.direct = false; f.best = null; f.farT = 0; } }
    if (!f.tgt) return f.update(dt); const dir = this.ctx.enemies, at = dir.P; dir.P = M.pos; try { this.as(M, () => f.update(dt)); } finally { dir.P = at; }
  }
  // --- guest: they follow what was heard
  puppets(dir, dt) { for (const f of dir.list) this._puppet(f, dt, dir); }
  _puppet(f, dt, dir) {
    f.downT += dt; if (!f.alive) return; f.t += dt; f.busy -= dt; f.dist = f.pos.distanceTo(this.me.pos); if (f.rising) { f._getUp(dt); return; } const s = f.snap, S = f.S, z = f.z; if (!s) return; const a = f.prev || s, t = clock() - DELAY, k = s.at > a.at ? Math.max(0, Math.min(1, (t - a.at) / (s.at - a.at))) : 1, over = Math.max(0, Math.min(0.2, t - s.at)), mix = (p, q) => p + (q - p) * k;
    const x = mix(a.x, s.x) + s.vx * over, y = mix(a.y, s.y), Z = mix(a.z, s.z) + s.vz * over; if (Math.hypot(x - f.pos.x, Z - f.pos.z) > 3.5) f.pos.set(x, y, Z); else { const g = 1 - Math.exp(-20 * dt); f.pos.x += (x - f.pos.x) * g; f.pos.y += (y - f.pos.y) * g; f.pos.z += (Z - f.pos.z) * g; }
    f.vel.set(s.vx, 0, s.vz); S.yaw = wrap(a.yaw + wrap(s.yaw - a.yaw) * k); S.stance = s.st; f.state = s.state; f.crawl = !!(s.w & 1); f.strafe = !!(s.w & 2); f.mode = s.w & 4 ? 'hold' : 'net'; S.limp = s.w & 8 ? Object.assign(S.limp || {}, { side: s.w & 16 ? 1 : 0, w: (s.w >> 5 & 15) / 15 }) : null; f.helmet = s.w & 512 ? Math.max(1, f.helmet) : 0; S.look = s.w & 4096 ? this.me.eye : s.w & 2048 && this.mate?.here ? this.mate.eye : null;
    z.hunch = mix(a.hunch, s.hunch); z.tilt = mix(a.tilt, s.tilt); z.lean = mix(a.lean, s.lean); z.reach = mix(a.reach, s.reach); z.arm[0] = s.arm[0]; z.arm[1] = s.arm[1]; f.sink = mix(a.sink, s.sink);
    if (s.w & 1024) { f.cudK = Math.min(1, (f.cudK || 0) + dt); dir.spit.cud(f, f.cudK); } else if (f.cudK) { f.cudK = 0; dir.spit.cud(f, 0); }
    if (f.sink > 0.05 && (f.dustT = (f.dustT || 0) - dt) < 0) { f.dustT = 0.14; const F = this.ctx.fx; F?.debris?.({ pos: _a.copy(f.pos).setY(f.pos.y + 0.05), vel: _b.set(0, 1.2, 0), count: 3, kind: 'rock', size: 0.03, speed: 1.6 }); if (Math.random() < 0.4) dir.sound('dirtSlide', f.pos, 0.6, 0.8); }
  }
}
