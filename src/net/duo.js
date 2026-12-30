/*
 Two players, one fight. The host's machine runs the hostiles, their trucks and the waves; the guest's machine shows them ("puppets") and tells the host what its player hit.
 Each machine moves its own player, flies its own player's rounds, and decides what a blast or a bullet does to its own player.
   say    (always arrives): R everybody anew, d somebody is down, p/q a movement, s shots, x explosions, b rounds of the other player, f/t hits, h he hits you, W wave clock ...
   blurt  (12 to 15 a second): where the hostiles, the trucks and the other player are
*/
import { MAP_ID } from '../core/map.js';
import * as THREE from 'three';
import { Link } from './link.js';
import { Mate } from './mate.js';
import { strip, full, v3, un3, wrap, PX, ZO, PY, PA, PV, i16 } from './wire.js';
import { AMMO, GUN_ORDER } from '../core/ammo.js';
import { setDifficulty } from '../core/settings.js';
import { Visibility } from '../enemies/senses.js';
import { heightAt } from '../world/height.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, _a = new V3(), _b = new V3(), _q = new Q4(), _p = new Q4(), GHOST = { ghost: true }, HOSTILE = { isFighter: true, ghost: true, pos: null };
const STANCE = ['stand', 'crouch', 'kneel', 'prone', 'bench', 'sit', 'sitOut', 'drive', 'gunner', 'crouchCover', 'high', 'passenger', 'lean'], HOLD = ['low', 'ready', 'shoulder', 'sling', 'none', 'hand'], AMS = Object.keys(AMMO), KIND = ['rifle', 'mounted'], STATE = { unaware: 0, suspicious: 1 };
const DELAY = 0.13, RATE = 1 / 12, MINE = 1 / 15, REVIVE = 14, clock = () => performance.now() / 1000, idx = (l, v) => Math.max(0, l.indexOf(v));
export class Duo {
  /** menu: what to tell (state changes); see hud/duo.js */
  constructor(ctx, { host, code, broker, menu }) {
    this.ctx = ctx; this.host = host; this.guest = !host; this.code = code; this.menu = menu; this.up = false; this.meIn = this.hisIn = false; this.live = false; this.me = ctx.me = ctx.player; this.mate = null; this.mt = this.st = this.wt = 0; this.seq = 0; this.last = -1; this.heardT = clock(); this.must = null; this.hooked = false; this.inbox = []; ctx.duo = this;
    this.link = new Link({ host, code, broker, game: ctx.waves ? 'waves' : 'ridge', on: { state: (s, i) => this._state(s, i), say: (m) => { this.heardT = clock(); try { this._say(m); } catch (e) { console.error('duo', m?.[0], e); ctx.errors.push('duo ' + m?.[0] + ': ' + (e.stack || e)); } }, blurt: (b) => { this.heardT = clock(); try { this._blurt(b); } catch (e) { console.error('duo', e); ctx.errors.push('duo: ' + (e.stack || e)); } } } });
  }
  get men() { const E = this.ctx.enemies; return E.pool || E.list; }
  get trucks() { const K = this.ctx.trucks; return K?.all || K?.list || []; }
  man(id) { const L = this.men, f = L[id]; return f?.id === id ? f : L.find((x) => x.id === id); }
  say(...m) { this.link.say(m); }
  /** Nothing moves until both are in, or while the guest has lost the line. */
  get frozen() { return this.up ? !this.live : this.guest; }
  _state(s, info) {
    const { ctx } = this; if (s === 'joined') { this.up = true; this.heardT = clock(); this._hook(); this.mate ||= new Mate(ctx, this); this.hisIn = false; this.say('hi', { v: 1, map: MAP_ID }); if (this.meIn) this.say('in'); }
    if (s === 'lost') { this.up = this.live = false; this.hisIn = false; this.mate?.show(false); if (this.host) for (const f of this.men) f.tgt = 0; } this.menu?.(s, info);
  }
  /** This player has tapped "begin". */
  enter() { this.meIn = true; if (this.up) this.say('in'); this._go(); }
  _go() { if (!this.up || !this.meIn || !this.hisIn || this.live) return; this.live = true; this.menu?.('live'); if (this.host) { const H = this.ctx.combat.hud; H.restart(this.ctx.waves?.n); } }
  leave() { this.link.close(); this.up = this.live = false; this.mate?.dispose(); this.mate = null; this.ctx.duo = null; }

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
      say('x', v3(o.pos), o.ammo || 'rocket', o.size ?? 1, o.normal ? v3(o.normal) : 0, o.shooter === 'player' ? 0 : o.shooter?.isFighter ? 1 : 2, o.truck ? o.truck.id : -1); return boom(o);
    };
    // houses: the host says when one comes down
    const R = ctx.sites?.ruin; if (R?.collapse) { const f = R.collapse.bind(R); R.collapse = (id, by, net) => { if (this.up && this.guest && !net) return false; const r = f(id, by); if (r && this.up && this.host) say('c', id); return r; }; }
    // this player's gestures
    const A = this.me.animator, play = A?.play?.bind(A); if (play) A.play = (n, o) => { if (this.up && this.live && n !== 'recoil') say('a', n, strip(o) || {}); return play(n, o); };
    let rel = false; this.poll = () => { const r = !!C.view.reloading; if (r !== rel) { rel = r; if (r) say('a', 'reload', { dur: C.weapon?.def.reload || 2.5 }); } };
    // trucks
    for (const t of this.trucks) this._hookTruck(t, say);
    const again = C.hud.restart.bind(C.hud); C.hud.restart = (w) => { if (this.up && this.guest) { say('again', w ?? 0); return; } again(w); };
    if (this.guest) return; const dir = ctx.enemies; this.vis2 = new Visibility(ctx);
    // the hostiles: everything somebody else has to see
    for (const f of this.men) this._hookMan(f, say); const G = dir.gun, fire = G.launch.bind(G); G.launch = (f, m, d, o) => { if (this.up) say('s', f.id, v3(m), v3(d), idx(AMS, o.ammo || '7.62x39'), idx(KIND, o.kind || 'rifle'), o.tracer ? 1 : 0, Math.round(o.r || 100)); return fire(f, m, d, o); };
    on('mission:reset', () => { for (const s of dir.squads) s.kn = null; this._muster('mission:reset'); }); on('wave:start', () => { for (const s of dir.squads) s.kn = null; this._muster('wave:start'); }); on('wave:clear', () => this._wave()); on('mission:clear', () => this._wave());
    on('wave:fled', (e) => say('F', e.n)); for (const n of ['mortar:call', 'mortar:fired', 'mortar:silenced']) on(n, (e) => say('e', n, e.enemy ? e.enemy.id : -1)); on('mortar:shell', (e) => say('w', v3(e.pos)));
  }
  _hookMan(f, say) {
    const live = () => this.up && !f.muteNet && !f.benched, A = f.animator, play = A.play.bind(A), stop = A.stop.bind(A), down = f.down.bind(f), knock = f._knockdown.bind(f), drop = f.dropWeapon.bind(f);
    A.play = (n, o) => { if (live() && f.alive && n !== 'recoil') say('p', f.id, n, strip(o) || {}); return play(n, o); }; A.stop = (n) => { if (live() && f.alive && n) say('q', f.id, n); return stop(n); };
    f.down = (cause, k = {}) => { if (!f.alive) return; if (live()) say('d', f.id, cause, strip(k) || {}, v3(f.pos), +f.S.yaw.toFixed(3)); f.muteNet = true; try { down(cause, k); } finally { f.muteNet = false; } };
    f._knockdown = (b, d) => { if (live()) say('n', f.id, strip(b), strip(d)); f.muteNet = true; try { knock(b, d); } finally { f.muteNet = false; } };
    f.dropWeapon = (v, d) => { if (live() && f.alive) say('u', f.id); return drop(v, d); };
  }
  _hookTruck(t, say) {
    const calls = { explode: (o) => [strip({ ...o })], ignite: (c, s) => [c, s || 0], popTyre: (i, at) => [i, at ? { _v: v3(at) } : 0], disable: (c) => [c], _engineOut: () => [], _shatter: (n) => [n], _cookOff: (l) => [!!l] }; t.orig = {};
    for (const n in calls) { const f = (t.orig[n] = t[n].bind(t)); t[n] = (...a) => { if (!this.up) return f(...a); if (this.guest) { if (t.net) return f(...a); return undefined; } if (!t.deep) say('T', t.id, n, calls[n](...a)); t.deep = (t.deep || 0) + 1; try { return f(...a); } finally { t.deep--; } }; }
    const blast = t.blast.bind(t); t.blast = (o) => (this.up && this.guest ? undefined : blast(o)); const hit = t._hit.bind(t);
    t._hit = (h, x, info) => { if (!this.up || info?.net) return hit(h, x, info); if (info?.shooter === 'friend') return undefined; if (this.host) return hit(h, x, info); t._decal(h, t._round(info)); if (info?.shooter === 'player') { this.ctx.events.emit('truck:hit', { truck: t, part: x.part, point: x.point, surface: x.surface, shooter: 'player', ammo: info.ammo }); say('t', t.id, { tag: h.tag, surf: h.surf, bone: h.bone, bn: h.bn, ex: h.ex }, v3(h.lp), v3(h.ln), v3(x.point), v3(x.normal), x.part, info.ammo, info.speed || 700, info.fragment ? 1 : 0, v3(info.dir || _a.set(0, 0, 1))); } return undefined; };
  }

  // ------------------------------------------------------------------ what the other one says
  _say(m) {
    const { ctx } = this, C = ctx.combat, M = this.mate, E = ctx.events, f = (id) => this.man(id);
    switch (m[0]) {
      case 'hi': if (this.guest && m[1]?.map && m[1].map !== MAP_ID) { this.menu?.('map', m[1].map); this.link.close(); } return; case 'in': this.hisIn = true; this.menu?.('hisIn'); return this._go(); case 'beat': return;
      case 'a': if (M?.here && !M.dead) M.animator.play(m[1], full(m[2])); return;
      case 'b': { const pos = un3(m[1]), dir = un3(m[2]); C.bullets.spawn({ pos, dir, ammo: m[4], speed: m[3] || undefined, shooter: 'friend', trailFrom: 3 }); if (m[5]) { ctx.fx?.muzzle?.({ pos: pos.clone(), dir: dir.clone(), kind: m[6] === 'bolt' || m[6] === 'amr' ? 'sniper' : 'rifle' }); E.emit('weapon:fired', { pos, dir, shooter: 'friend', ammo: m[4], weapon: m[6] }); M?.animator.play('recoil', { amount: 0.4 }); if (M) M.speedSeen = 1; } return; }
      case 'k': { const pos = un3(m[2]), v = un3(m[3]), who = m[4] ? HOSTILE : GHOST; if (m[1] === 'throwFrag') C.explosives.throwFrag({ pos, vel: v, shooter: who, cooked: m[5] }); else { const r = m[1] === 'launch'; ctx.fx?.muzzle?.({ pos: pos.clone(), dir: v.clone(), kind: r ? 'rpg' : 'gl' }); ctx.audio?.play?.(r ? 'rocketLaunch' : 'glShot', { pos: pos.clone(), gain: 1 }); C.explosives[m[1]]({ pos, dir: v, shooter: who }); if (!m[4]) E.emit('noise', { pos }); } return; }
      case 'x': { const pos = un3(m[1]), t = m[6] >= 0 ? this.trucks.find((q) => q.id === m[6]) : null; if (m[2] === 'fuel' && !t) this._drum(pos, true); C.explosives.explode({ net: true, pos, ammo: m[2], size: m[3], normal: m[4] ? un3(m[4]) : null, shooter: this.host ? 'friend' : m[5] === 1 ? { isFighter: true, pos } : m[5] === 0 ? 'friend' : null, truck: t }); return; }
      case 'h': return this.me.damage(full(m[1])); case 'again': if (this.host) C.hud.restart(m[1] || ctx.waves?.again); return; case 'over': return this._over(true); case 'c': ctx.sites?.ruin?.collapse(m[1], null, true); return;
    }
    if (this.host) return this._sayHost(m); const g = f(m[1]);
    switch (m[0]) {
      case 'R': return this._anew(m[1]); case 'W': return this._clock(m[1]);
      case 'd': if (!g?.alive) return; if (!g.seat) { g.pos.set(...m[4]); g.S.yaw = m[5]; } { const k = full(m[3]); k.dir ||= new V3(0, 0, -1); if (g.rising) { g.rising = null; } g.down(m[2], k); } return;
      case 'p': if (g?.alive && !g.rising) { g.animator.play(m[2], full(m[3])); if (m[2] === 'shout' || m[2] === 'point') ctx.audio?.play?.('shout', { pos: g.eye.clone(), gain: 0.9, pitch: g.traits.pitch }); } return;
      case 'q': if (g?.alive) g.animator.stop(m[2]); return; case 'n': if (g?.alive && !g.rising) { g.seat = null; g.S.seat = null; g._knockdown(full(m[2]), full(m[3])); } return; case 'u': if (g?.alive && g.weapon) { g.dropWeapon(new V3()); g.unarmed = true; } return;
      case 's': if (g?.alive) { const o = un3(m[2]), d = un3(m[3]), kind = KIND[m[5]]; ctx.enemies.gun.launch(g, o, d, { ammo: AMS[m[4]], kind, tracer: !!m[6], r: m[7], harmless: true }); if (kind === 'mounted') { const G = g.truck?.gun; if (G) { G.rv += 1.6; G.shots++; } } else g.animator.play('recoil', { amount: 0.22 + (g.W?.recoil || 0.3) * 0.9 }); } return;
      case 'T': { const t = this.trucks.find((q) => q.id === m[1]); if (!t) return; const a = m[3].map((v) => (v && v._v ? un3(v._v) : v && typeof v === 'object' ? full(v) : v)); if (m[2] === 'popTyre' && !a[1]) a[1] = null; t.net = true; try { t[m[2]](...a); } finally { t.net = false; } return; }
      case 'F': for (const q of ctx.enemies.list) if (q.alive) q.bench(); ctx.enemies.remaining = 0; E.emit('enemies:remaining', { n: 0 }); E.emit('wave:fled', { n: m[1] }); return;
      case 'e': E.emit(m[1], { enemy: m[2] >= 0 ? f(m[2]) : null }); return; case 'w': { const p = un3(m[1]); ctx.audio?.play?.('shellFall', { pos: p.setY(p.y + 8), gain: 1.1 }); return; }
    }
  }
  _sayHost(m) {
    const { ctx } = this; switch (m[0]) {
      case 'f': { const g = this.man(m[1]); if (!g || g.benched) return; g.onHit({ net: true, shooter: 'friend', ammo: m[2], speed: m[3], energy: m[4], dir: un3(m[5]), damageScale: m[9] || 1 }, { part: m[6], bone: m[7], point: un3(m[8]) }); return; }
      case 't': { const t = this.trucks.find((q) => q.id === m[1]); if (!t || t.benched) return; const h = { ...m[2], lp: un3(m[3]), ln: un3(m[4]) }, x = { point: un3(m[5]), normal: un3(m[6]), part: m[7], surface: h.surf }; t._hit(h, x, { net: true, shooter: 'player', ammo: m[8], speed: m[9], fragment: !!m[10], dir: un3(m[11]) }); return; }
      case 'br': this._drum(un3(m[1]), false); return; case 'skip': ctx.waves?.skip(); return;
    }
  }
  /** A fuel drum near this place: off = gone without a bang (the bang comes over the line), else it goes up here. */
  _drum(p, off) { const L = this.ctx.sites?.breakables, o = L?.list?.find((q) => q.alive && q.d.fuel && q.pos.distanceTo(p) < 1.2); if (!o) return; if (off) { o.fuse = null; L._off(o); } else { o.shooter = 'player'; L._boom(o); } }
  hurtMate(o) { this.say('h', strip({ amount: o.amount, from: o.from, part: o.part, dir: o.dir, ammo: o.ammo, blast: !!o.blast }) || {}); }
  /** A hit of this player on a puppet. */
  hit(f, info, h) { this.say('f', f.id, info.ammo || '.338', Math.round(info.speed || 700), Math.round(info.energy || 1500), v3(info.dir), h.part, h.bone, v3(h.point), info.damageScale ?? 1); }

  // ------------------------------------------------------------------ who is there
  _muster(why) { const { ctx } = this, W = ctx.waves; this.say('R', { why, n: W?.n || 1, diff: ctx.settings.difficulty, men: ctx.enemies.list.map((f) => [f.id, f.arm, f.trade || 0, f.seat && !f.truck?.isBeast ? f.truck.id : -1, f.seat && !f.truck?.isBeast ? this._trucksSeat(f) : -1, +f.pos.x.toFixed(2), +f.pos.y.toFixed(2), +f.pos.z.toFixed(2), +f.S.yaw.toFixed(2)]) }); this._wave(); }
  _trucksSeat(f) { return f.truck?.seats?.indexOf(f.seat) ?? -1; }
  _wave() { const W = this.ctx.waves; this.say('W', { n: W?.n || 1, phase: W?.phase || 'fight', t: W ? +W.t.toFixed(2) : 0 }); }
  _anew(o) { const { ctx } = this, W = ctx.waves; this.must = o.men; setDifficulty(ctx, o.diff, false); if (W) { W.n = o.n; W.phase = 'fight'; } for (const f of this.men) f.snap = null; for (const t of this.trucks) t.want = null; if (o.why === 'wave:start') { if (W) W.dip = 1.2; ctx.events.emit('wave:start', { n: o.n, rule: W?.rule }); } else { ctx.events.emit('mission:reset', { wave: o.n }); this._beside(); } }
  /** Called by the hostiles' director on the guest instead of choosing men itself. False: nothing has been heard yet. */
  muster(dir) {
    if (!this.must) return false; const on = new Map(this.must.map((m) => [m[0], m])); dir.rule = this.ctx.waves?.rule || dir.rule; if (dir.pool) dir.list.length = 0; for (const s of dir.squads) if (dir.pool) s.members.length = 0;
    for (const f of this.men) { const m = on.get(f.id), o0 = f.o0 || (f.o0 = f.o); f.setRole?.(null); if (!m) { f.o = o0; f.bench?.(); continue; } f.setArm(m[1]); if (m[2]) f.setRole(m[2]); const t = m[3] >= 0 ? this.trucks.find((q) => q.id === m[3]) : null, seat = t?.seats[m[4]] || null; f.o = { ...o0, truck: t || null, seat, pos: new V3(m[5], m[6] + 0.3, m[7]), yaw: m[8], post: null, site: null, route: null }; if (dir.pool) { dir.list.push(f); f.squad.members.push(f); } } dir.total = dir.list.length; return true;
  }
  _clock(o) { const { ctx } = this, W = ctx.waves; if (!W) return; const was = W.phase; W.n = o.n; W.phase = o.phase; W.t = o.t; this.wAt = clock(); if (was !== o.phase) { if (o.phase === 'break') ctx.events.emit('wave:clear', { n: o.n }); else if (o.phase === 'done') ctx.events.emit('mission:clear', {}); } }

  // ------------------------------------------------------------------ every frame
  /** Before the modules. */
  update(dt) {
    const { ctx } = this, P = this.me, H = ctx.combat.hud; if (!this.up) return; this.mate?.update(dt); P.controls = !P.dead && !H.overlay.open && !H.guns?.open && !H.sum.open; if (this.host && ctx.enemies.playerDown && !this.mate.dead && this.mate.here) ctx.enemies.playerDown = false;
    if (this.guest) { const W = ctx.waves; if (W) { if (W.phase === 'break') { W.t = Math.max(0.05, W.t - dt); W.dip = Math.max(0, Math.min(1, 1.25 - W.t / 0.9)); } else if (W.dip > 0) W.dip = Math.max(0, W.dip - dt * 1.6); } }
    if (P.dead) this._fallen(dt); else { this.back = 0; this._apart(dt); } if (this.safe > 0 && (this.safe -= dt) <= 0) P.healthSys.god = this.wasGod || false;
  }
  lateUpdate(dt) { this.mate?.lateUpdate(dt); }
  /** On its own clock too, so that a hidden or frozen game still says that it is there. */
  tick() {
    if (!this.up) return; const t = clock(), away = t - this.heardT; if (away > 30) { this.link.cut(); return; } const q = away > 4; if (q !== this.quiet) { this.quiet = q; this.menu?.(q ? 'quiet' : 'back'); } if (t - (this.bt || 0) > 1.5) { this.bt = t; this.say('beat'); } if (!this.live) return; this.poll?.();
    if (t - this.mt > MINE) { this.mt = t; this._mine(); } if (this.host) { if (t - this.st > RATE) { this.st = t; this._show(); } if (this.ctx.waves?.phase === 'break' && t - this.wt > 1) { this.wt = t; this._wave(); } }
  }
  _mine() {
    const P = this.me, S = P.animState, a = new Int16Array(20), d = P.aimDir; a[0] = 2; a[1] = this.seq++ & 0x7fff; a[2] = i16(P.pos.x * PX); a[3] = i16(P.pos.y * PY); a[4] = i16((P.pos.z + ZO) * PX); a[5] = i16(P.vel.x * PV); a[6] = i16((P.vel.y || 0) * PV); a[7] = i16(P.vel.z * PV); a[8] = i16(wrap(Math.atan2(d.x, d.z)) * PA); a[9] = i16(wrap(P.bodyYaw) * PA); a[10] = i16(Math.asin(Math.max(-1, Math.min(1, d.y))) * PA);
    a[11] = idx(STANCE, S.stance); a[12] = Math.round((S.aim || 0) * 100); a[13] = idx(HOLD, S.weaponHold); a[14] = idx(GUN_ORDER, this.ctx.combat.weaponId); a[15] = Math.round(P.health); a[16] = P.dead ? 1 : 0; this.link.blurt(a.buffer);
  }
  /** Host: all hostiles and trucks in one packet. */
  _show() {
    const E = this.ctx.enemies, L = E.list.filter((f) => f.alive), K = this.trucks.filter((t) => !t.benched), a = new Int16Array(6 + L.length * 13 + K.length * 13); a[0] = 1; a[1] = this.seq++ & 0x7fff; a[2] = L.length; a[3] = K.length; let o = 6;
    for (const f of L) { const S = f.S, d = S.aimDir, H = S.hurt; a[o] = f.id | idx(STANCE, typeof S.stance === 'string' ? S.stance : 'stand') << 8 | idx(HOLD, S.weaponHold) << 12; a[o + 1] = Math.round((S.aim || 0) * 15) | (S.limp ? 16 | (S.limp.side ? 32 : 0) : 0) | (H?.[0] ? 64 : 0) | (H?.[1] ? 128 : 0) | (STATE[f.state] ?? 2) << 8 | (f.crawl ? 1024 : 0) | (f.strafe ? 2048 : 0) | (f.arm === 'dmr' && f.charge > 0.25 ? 4096 : 0); a[o + 2] = f.seat && !f.truck?.isBeast ? (f.truck.id + 1) * 16 + Math.max(0, this._trucksSeat(f)) : 0;
      a[o + 3] = i16(f.pos.x * PX); a[o + 4] = i16(f.pos.y * PY); a[o + 5] = i16((f.pos.z + ZO) * PX); a[o + 6] = i16(wrap(S.yaw) * PA); a[o + 7] = i16(Math.atan2(d.x, d.z) * PA); a[o + 8] = i16(Math.asin(Math.max(-1, Math.min(1, d.y))) * PA); a[o + 9] = i16(f.vel.x * PV); a[o + 10] = i16(f.vel.z * PV); a[o + 11] = i16((S.peek || 0) * 1000); a[o + 12] = i16((S.lean || 0) * 1000); o += 13; }
    for (const t of K) { const v = t.v, q = v.quat, g = t.gun; a[o] = t.id | (t.engineOn ? 256 : 0) | (t.state === 'driving' ? 512 : 0); a[o + 1] = i16(v.pos.x * PX); a[o + 2] = i16(v.pos.y * PY); a[o + 3] = i16((v.pos.z + ZO) * PX); a[o + 4] = i16(q.x * 32000); a[o + 5] = i16(q.y * 32000); a[o + 6] = i16(q.z * 32000); a[o + 7] = i16(q.w * 32000); a[o + 8] = i16(v.vel.x * PV); a[o + 9] = i16(v.vel.y * PV); a[o + 10] = i16(v.vel.z * PV); a[o + 11] = i16((g?.yaw || 0) * PA); a[o + 12] = i16((g?.pitch || 0) * PA); o += 13; } this.link.blurt(a.buffer);
  }
  _blurt(b) {
    if (b.byteLength % 2) return; const a = new Int16Array(b), t = clock(); if (a[0] === 2) { if (((a[1] - (this.mSeq ?? a[1] - 1)) & 0x7fff) > 0x4000) return; this.mSeq = a[1]; this.mate?.heard({ x: a[2] / PX, y: a[3] / PY, z: a[4] / PX - ZO, vx: a[5] / PV, vy: a[6] / PV, vz: a[7] / PV, yaw: a[8] / PA, body: a[9] / PA, pitch: a[10] / PA, st: STANCE[a[11]], aim: a[12] / 100, hold: HOLD[a[13]], gun: GUN_ORDER[a[14]], hp: a[15], dead: !!a[16] }); return; }
    if (a[0] !== 1 || this.host || !this.must) return; if (((a[1] - (this.sSeq ?? a[1] - 1)) & 0x7fff) > 0x4000) return; this.sSeq = a[1]; let o = 6; this.snapAt = t;
    for (let i = 0; i < a[2]; i++, o += 13) { const w = a[o] & 0xffff, f = this.man(w & 255); if (!f) continue; const s = { at: t, st: STANCE[w >> 8 & 15], hold: HOLD[w >> 12 & 7], w: a[o + 1], seat: a[o + 2], x: a[o + 3] / PX, y: a[o + 4] / PY, z: a[o + 5] / PX - ZO, yaw: a[o + 6] / PA, ay: a[o + 7] / PA, ap: a[o + 8] / PA, vx: a[o + 9] / PV, vz: a[o + 10] / PV, peek: a[o + 11] / 1000, lean: a[o + 12] / 1000 }; f.prev = f.snap && t - f.snap.at < 0.6 ? f.snap : s; f.snap = s; }
    for (let i = 0; i < a[3]; i++, o += 13) { const k = this.trucks.find((q) => q.id === (a[o] & 255)); if (!k) continue; const W = (k.want ||= { p: new V3(), q: new Q4(), v: new V3() }); W.at = t; W.p.set(a[o + 1] / PX, a[o + 2] / PY, a[o + 3] / PX - ZO); W.q.set(a[o + 4], a[o + 5], a[o + 6], a[o + 7]).normalize(); W.v.set(a[o + 8] / PV, a[o + 9] / PV, a[o + 10] / PV); W.drive = !!(a[o] & 512); if (!k.exploded) { k.engineOn = !!(a[o] & 256); if (k.gun) { k.gun.wantYaw = a[o + 11] / PA; k.gun.wantPitch = a[o + 12] / PA; } } }
  }
  // --- host: each hostile thinks about the player who is nearer to him
  turn(f, dt) {
    const { ctx } = this, M = this.mate, P = this.me, dir = ctx.enemies; if (!this.up || !M?.here || !f.alive) return f.update(dt);
    if ((f.tgtT = (f.tgtT || 0) - dt) <= 0) { f.tgtT = 0.7 + 0.5 * Math.random(); const a = P.dead ? 1e9 : f.pos.distanceTo(P.pos), b = M.dead ? 1e9 : f.pos.distanceTo(M.pos); f.tgt = f.tgt ? (a < b * 0.75 ? 0 : 1) : b < a * 0.75 ? 1 : 0; }
    const s = f.squad, w = f.tgt ? 1 : 0, kn = (s.kn ||= [s.known, null, 0]); if (kn[2] !== w) { kn[kn[2]] = s.known; kn[2] = w; s.known = kn[w]; } if (!w) return f.update(dt); const v = dir.vis; ctx.player = M; dir.vis = this.vis2; try { f.update(dt); } finally { ctx.player = P; dir.vis = v; }
  }
  eyes(dt) { if (!this.up || !this.mate?.here) return; const { ctx } = this; ctx.player = this.mate; try { this.vis2.update(dt); } finally { ctx.player = this.me; } }
  // --- guest: hostiles follow what was heard
  puppets(dir, dt) { for (const f of dir.list) this._puppet(f, dt); }
  _puppet(f, dt) {
    if (!f.alive) return; f.t += dt; f.busy -= dt; if (f.rising) { f._rise(dt); return; } const s = f.snap, S = f.S; f.strafe = false; if (!s) return; const a = f.prev || s, t = clock() - DELAY, k = s.at > a.at ? Math.max(0, Math.min(1, (t - a.at) / (s.at - a.at))) : 1, over = Math.max(0, Math.min(0.2, t - s.at));
    f.state = ['unaware', 'suspicious', 'peek'][s.w >> 8 & 3] || 'peek'; f.aimYaw = a.ay + wrap(s.ay - a.ay) * k; f.aimPitch = a.ap + (s.ap - a.ap) * k; f.dist = f.pos.distanceTo(this.me.pos);
    if (s.seat) { const tr = this.trucks.find((q) => q.id === (s.seat >> 4) - 1), seat = tr?.seats[s.seat & 15]; if (seat && f.seat !== seat) { if (f.seat) f.seat.occupant = null; f.truck = tr; f.seat = seat; seat.occupant = f; f._sit(); if (seat.pose === 'gunner') f._takeGun(); } S.yaw = s.yaw; S.aim = (s.w & 15) / 15; return; }
    if (f.seat) { if (f.gun) f._leaveGun(); if (f.seat.occupant === f) f.seat.occupant = null; f.seat = null; S.seat = null; S.grips = null; if (f.weapon) f.weapon.visible = true; f.pos.set(s.x, s.y, s.z); f.mode = 'net'; }
    const x = a.x + (s.x - a.x) * k + s.vx * over, y = a.y + (s.y - a.y) * k, z = a.z + (s.z - a.z) * k + s.vz * over; if (Math.hypot(x - f.pos.x, z - f.pos.z) > 3.5) f.pos.set(x, y, z); else { const g = 1 - Math.exp(-20 * dt); f.pos.x += (x - f.pos.x) * g; f.pos.y += (y - f.pos.y) * g; f.pos.z += (z - f.pos.z) * g; }
    f.vel.set(s.vx, 0, s.vz); S.yaw = wrap(a.yaw + wrap(s.yaw - a.yaw) * k); S.stance = s.st; S.weaponHold = s.hold; S.aim = (s.w & 15) / 15; S.peek = s.peek; S.lean = s.lean; f.strafe = !!(s.w & 2048); f.crawl = !!(s.w & 1024); S.limp = s.w & 16 ? S.limp || { side: s.w & 32 ? 1 : 0, w: 0.7 } : null; S.hurt = s.w & 192 ? [s.w & 64 ? 1 : 0, s.w & 128 ? 1 : 0] : null; f.mode = 'net'; S.look = f.state !== 'unaware' ? f._estimate() : null;
    if (s.w & 4096) { f.muzzleWorld(f.muzzle); f.charge = Math.min(1, (f.charge || 0) + dt * 1.4); this.ctx.enemies.glint(f, f.muzzle, f.charge); } else f.charge = 0;
  }
  aimPoint(f) { const c = Math.cos(f.aimPitch || 0); return f.aimAt.set(f.pos.x + Math.sin(f.aimYaw || 0) * c * 80, f.pos.y + 1.4 + Math.sin(f.aimPitch || 0) * 80, f.pos.z + Math.cos(f.aimYaw || 0) * c * 80); }
  // --- guest: trucks are pulled along by their speed, so that wheels, springs and dust are real
  pull(dt) {
    const P = this.ctx.physics, bi = P.bi, J = P.Jolt; for (const t of this.trucks) { const W = t.want; if (!W || t.benched || !this.up) continue; const v = t.v, id = t.body.GetID(), old = Math.min(0.25, clock() - W.at); _a.copy(W.p).addScaledVector(W.v, old); _b.subVectors(_a, v.pos); const d = _b.length(); t.ai && (t.ai.coast = 0); v.throttle = W.v.length() > 0.8 ? 0.25 : 0; v.brake = 0; v.hand = W.v.length() < 0.15 ? 1 : 0; if (t.state === 'driving' && !W.drive) t.setState('stopped'); else if (t.state === 'stopped' && W.drive) t.setState('driving');
      if (d > 5) { if (t.state !== 'wreck') { const f = v.w.map((w) => w.flat); v.place(_a, W.q, W.v.length()); v.w.forEach((w, i) => { w.flat = f[i]; }); } else { const q = P.q4(W.q); bi.SetPositionAndRotation(id, P.setR(_a), q, J.EActivation_Activate); J.destroy(q); } continue; } if (d < 0.02 && W.v.lengthSq() < 0.01) continue;
      const g = t.state === 'wreck' ? 4 : 7; _b.multiplyScalar(g).add(W.v); if (t.state !== 'wreck') _b.y = v.vel.y * 0.6 + _b.y * 0.4; bi.SetLinearVelocity(id, P.setV(_b)); _q.copy(v.quat).invert().premultiply(W.q); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); const s = 2 * g; _b.set(_q.x * s, _q.y * s, _q.z * s); bi.SetAngularVelocity(id, P.setV(_b)); if (t.gun && t.gun.wantYaw != null) { t.gun.yaw += wrap(t.gun.wantYaw - t.gun.yaw) * Math.min(1, 12 * dt); t.gun.pitch += (t.gun.wantPitch - t.gun.pitch) * Math.min(1, 12 * dt); } }
  }

  // ------------------------------------------------------------------ down and up again
  _fallen(dt) { const P = this.me, M = this.mate; void dt; if (P.dead.over) return; if (M.dead) { if (this.host && P.dead.t > (this.ctx.waves ? 2.5 : 3.6)) this._over(false); return; } const left = Math.ceil(REVIVE - P.dead.t); if (left !== this.back) { this.back = left; this.menu?.('note', left > 0 ? `You are down. Your friend is still up. Back in ${left}` : ''); } if (P.dead.t > REVIVE) this._rise(); }
  /** Two men do not stand in one another. */
  _apart(dt) { const P = this.me, M = this.mate; if (!M?.here || M.dead || P.vaulting || Math.abs(P.pos.y - M.pos.y) > 1.2) return; let dx = P.pos.x - M.pos.x, dz = P.pos.z - M.pos.z, d = Math.hypot(dx, dz); if (d > 0.62) return; if (d < 0.02) { dx = this.host ? 1 : -1; dz = 0; d = 1; } const k = Math.min(0.62 - Math.min(d, 0.6), 1.6 * dt) / d; P.pos.x += dx * k; P.pos.z += dz * k; this.ctx.solids?.resolve?.(P.pos, 0.3, 1.6); }
  /** The guest begins a step to the side of the host. */
  _beside() { const { ctx } = this, P = this.me, s = Math.sin(P.bodyYaw), c = Math.cos(P.bodyYaw); for (const [a, b] of [[1.7, 0.3], [-1.7, 0.3], [1.2, -1.2], [-1.2, -1.2]]) { const x = P.pos.x - c * a + s * b, z = P.pos.z + s * a + c * b, y = ctx.solids.floorAt(x, z, P.pos.y + 0.6); if (Math.abs(y - P.pos.y) > 0.5 || (ctx.nav && !ctx.nav.free(x, z) && ctx.nav.free(P.pos.x, P.pos.z))) continue; P.pos.set(x, y, z); P.debugSet({ y }); return; } }
  _over(heard) { this.menu?.('note', ''); const P = this.me, H = this.ctx.combat.hud; if (!heard) this.say('over'); if (P.dead) { P.dead.over = P.dead.done = true; } if (H.sum.fallen) H.sum.fallen(); else if (this.host) H.restart(); }
  _rise() { this.menu?.('note', ''); const { ctx } = this, P = this.me, M = this.mate, C = ctx.combat, back = _a.set(-Math.sin(M.bodyYaw), 0, -Math.cos(M.bodyYaw)), q = ctx.nav?.nearestFree?.(M.pos.x + back.x * 2, M.pos.z + back.z * 2, 6) || M.pos, y = ctx.solids.floorAt(q.x, q.z, M.pos.y + 0.6), yaw = M.bodyYaw; P.resetState(); P.pos.set(q.x, Number.isFinite(y) && Math.abs(y - M.pos.y) < 3 ? y : Math.max(M.pos.y, heightAt(q.x, q.z)), q.z); P.debugSet({ yaw, y: P.pos.y }); C.equip?.(); P.animState.weapon = P.rifle; P.animator?.teleport?.(P.animState); C.hud.fadeEl.style.display = 'none'; this.wasGod = P.healthSys.god; P.healthSys.god = true; this.safe = 3.5; ctx.events.emit('player:back', {}); }
}
