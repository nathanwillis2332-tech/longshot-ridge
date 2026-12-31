// Two players, one fight: what every mode does the same way. The host's machine runs everybody else and the clock of the mode; the guest's machine shows them as puppets.
// Each mode adds who the others are and what they say to each other: soldiers/duo.js, modes/zombies/duo.js.
import * as THREE from 'three';
import { Link } from './link.js';
import { strip, v3, wrap, PX, ZO, PY, PA, PV, i16 } from './wire.js';
import { Playhead, Track, Mail, STEP, stampOf, toText, fromText } from './flow.js';
import { GUN_ORDER, AMMO, WEAPONS } from '../core/ammo.js';
import { fromGuest, fromHost, Gate } from './rules.js';
import { Judge } from './judge.js';
import { Team } from './team.js';
import { TeamHud } from '../hud/team.js';
import { ACTIONS } from '../human/motion/actions.js';
import { MAP } from '../world/layout.js';
import { MAP_ID } from '../core/map.js';
import { STARTS } from '../core/settings.js';
import { heightAt } from '../world/height.js';
import { mode } from '../core/mode.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, _a = new V3(), _b = new V3(), _q = new Q4(), _p = new Q4();
const STANCE = ['stand', 'crouch', 'kneel', 'prone'], HOLD = ['low', 'ready', 'shoulder', 'sling', 'none', 'hand'];
const clock = () => performance.now() / 1000, idx = (l, v) => Math.max(0, l.indexOf(v));
/** Said at once and not with the next bundle: what the other player waits for. */
const HURRY = new Set(['f', 'x', 'k', 't', 'h', 'd', 'up', 'thx', 'am', 'back', 'O', 'o', 'G', 'Q', 'g', 'T', 'hi', 'in', 'R', 'ask', 'need', 'c']);
/** Heard at once; everything else waits until the picture has come to the moment when it happened (the other one's clock). */
const ATONCE = new Set(['hi', 'in', 'beat', 'gun', 'h', 'over', 'up', 'thx', 'am', 'back', 'sp', 'sh', 'my', 'ask', 'O', 'o', 'f', 't', 'g', 'G', 'H', 'Q', 'k', 'br', 'need']);
const STATES = ['driving', 'braking', 'stopped', 'disabled', 'burning', 'wreck'], SOFT_TRUCK = [0, 1, 4, 1, 150, 150, 150, 150, 40, 1e5, 40, 200, 200];
const ABOUT = new Set(['d', 'p', 'q', 'n', 'u', 's', 'P', 'L', 'l', 'V', 'z']), TRUCK = () => ({ t: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, qx: 0, qy: 0, qz: 0, qw: 1, on: false, drive: false, gy: 0, gp: 0 });
export class DuoBase {
  /** menu: what to tell (state changes); see hud/duo.js */
  constructor(ctx, { host, code, broker, menu }) {
    this.ctx = ctx; this.host = host; this.guest = !host; this.code = code; this.menu = menu; this.up = false; this.meIn = this.hisIn = false; this.live = false; this.me = ctx.me = ctx.player; this.mate = null; this.mt = this.st = this.wt = 0; this.seq = 0; this.last = -1; this.heardT = clock(); this.must = null; this.hooked = false; this.inbox = []; ctx.duo = this; this.hisDown = 0; this.head = new Playhead(); this.mail = new Mail(); this.wait = []; this.early = new Map(); this.hope = new Map(); this.stock = new Int16Array(6 + 256 * 13 + 64 * 13 + 20); this.round = 0; this.since = -1e12; this.game = 0; this.began = false; this.at = 0; this.nextT = 0; this.allT = 0;
    const words = { guns: WEAPONS, ammo: AMMO, acts: ACTIONS, bones: this.me.human?.rig?.bones, ...this.words }, gate = (this.gate = new Gate(host ? fromGuest(words) : fromHost(words), { host })); this.judge = host ? new Judge({ map: MAP, run: ctx.perks ? 1.24 : 1 }) : null; this.team = new Team(this); ctx.combat.hud.team = this.hud = new TeamHud(ctx, ctx.combat, ctx.combat.hud);
    { const S = ctx.score, kill = S.kill.bind(S); S.kill = (e, h) => { if (!this.up || e.enemy?.by !== 'friend') kill(e, h); }; }   // a kill of the other one counts on his machine, his points come over the line
    if (!host && ctx.waves) { const W = ctx.waves, skip = W.skip.bind(W); W.skip = () => { if (!this.up) skip(); else if (!W.held) this.team.ask('skip'); }; }   // the guest can only ask
    ctx.events.on('player:weapon', (e) => { if (this.up && ctx.duo === this) this.say('gun', e.id); });   // always arrives, and before the first shot with it
    if (host) { ctx.events.on('explosion', (e) => this.judge.went([e.pos.x, e.pos.y, e.pos.z], e.ammo, clock())); ctx.events.on('mission:reset', () => this._again()); }
    this.link = new Link({ host, code, broker, game: mode.line || 'ridge', gate, on: { state: (s, i) => this._state(s, i), say: (m) => { this.heardT = clock(); this._try(() => this._heard(m), m?.[0]); }, blurt: (b) => { this.heardT = clock(); this._try(() => this._blurt(b), 'places'); } } }); this.link.per = this.per;
  }
  get men() { const E = this.ctx.enemies; return E.pool || E.list; }
  get trucks() { const K = this.ctx.trucks; return K?.all || K?.list || []; }
  /** Tables whose words may come over the line, and how many numbers there are for each hostile in a packet of places. */
  get words() { return {}; }
  get per() { return 13; }
  man(id) { const L = this.men, f = L[id]; return f?.id === id ? f : L.find((x) => x.id === id); }
  _try(f, what) { try { f(); } catch (e) { console.error('duo', what, e); this.ctx.errors.push('duo ' + what + ': ' + (e.stack || e)); } }
  /** It goes out with the next bundle, a tenth of a second later at most (flow.js, Mail). */
  say(...m) { if (this.up) this.mail.add(m, clock(), HURRY.has(m[0])); }
  _send(t) {
    const M = this.mail, L = this.link, live = this.live && t >= this.nextT; let b = null; if (live || (this.live && L.relayed && M.due(t) && t > this.nextT - STEP * 0.6)) { this.nextT = Math.max(this.nextT + STEP, t + STEP * 0.5); b = this._places(); }
    if (!this.live ? M.L.length : M.due(t) || (b && L.relayed && M.L.length)) do { const o = M.take(t, this.head.t); if (b && L.relayed && !M.L.length) { o.push(toText(b)); b = null; } L.say(o); } while (M.L.length); if (b) L.blurt(b);
  }
  /** A message has come through the gate (net/rules.js), alone or in a bundle with the clock of the other machine. The host weighs what the guest says he did (net/judge.js) and puts its own numbers in place of his; then it happens at once, or when the picture has come to that moment. */
  _heard(m) {
    const now = clock(); if (m[0] !== '+') { this._one(m, null, now); return; } const T = m[1] / 1000, H = this.head; H.hear(T, now, false); this.view = m[2] / 1000; let age = 0; for (let i = 3; i < m.length; i++) { const v = m[i]; if (typeof v === 'number') age = v / 1000; else if (typeof v === 'string') { const b = fromText(v); if (b && this.gate.bytes(b, this.per)) this._blurt(b); } else this._try(() => this._one(v, T - age, now), v[0]); } this.view = 0;
  }
  /** at: when it happened, on the other one's clock (null: not said). */
  _one(m, at, now) {
    if (this.team.heard(m)) return; if (this.host) { this.at = Math.max(this.at, Math.min(now, Math.max(now - 4, at == null ? now : this.head.when(at, now)))); if (!this._weigh(m, this.at)) return; }
    const k = m[0], H = this.head, W = this.wait; if (k === 'R') { this._due(1e12); this.since = at ?? -1e12; } if (at == null || H.t == null || ATONCE.has(k) || this._own(m) || k === 'R' || (this.host && k === 'x') || (at <= H.t && !W.length)) { if (!this.host && ABOUT.has(k) && W.length) this._before(k === 'z' ? m[1][0] : m[1]); if (at > H.t && (k === 'd' || k === 'T')) this.early.set(k + m[1], at); this._do(m); } else W.push({ at, by: now + 1.2, m });
  }
  /** What this player has done himself: he does not wait for it a second time. */
  _own(m) { return !this.host && ((m[0] === 'd' && m[6] === 1) || (m[0] === 'T' && m[4] === 2) || (m[0] === 'x' && m[5] === 3)); }
  /** Guest: a hit after which nobody stands (net/judge.js reckons the same way). He falls at once, not when the host's word is here; but who has fallen, and whose it is, still says the host: until then nothing is counted. No word after a while: he was not hit, and stands again.   fall(): lets him fall */
  _expect(f, fall) { const dir = this.ctx.enemies, own = Object.hasOwn(dir, 'onDown'), real = dir.onDown; let held = null; dir.onDown = (...a) => { held = a; }; try { fall(); } finally { if (own) dir.onDown = real; else delete dir.onDown; } if (held) this.hope.set(f.id, { a: held, t: clock() + 1.6 + 2 * Math.min(1, this.behind) }); }
  /** The host's word about somebody who already lies there. False: nobody waits for it. */
  _kept(f, by) { const h = this.hope.get(f?.id); if (!h) return false; this.hope.delete(f.id); f.by = by; this.ctx.enemies.onDown(...h.a); return true; }
  _broken(t) { for (const [id, h] of this.hope) if (t - this.heardT > 0.5) h.t = Math.max(h.t, t + 1); /* nothing at all is heard just now */ else if (t > h.t) { this.hope.delete(id); (this.fixed ||= {}).hope = (this.fixed.hope || 0) + 1; this.needT = -9; this._need(); } }
  /** Something about man `id` is shown before its time: whatever still waits about him comes first (that he is there at all) or not any more. */
  _before(id) { const W = this.wait; for (let i = 0; i < W.length; i++) { const m = W[i].m; if (!ABOUT.has(m[0]) || (m[0] === 'z' ? m[1][0] : m[1]) !== id) continue; W.splice(i--, 1); if (['z', 'd', 'P', 'L', 'l'].includes(m[0])) this._try(() => this._say(m), m[0]); } }
  /** Everything that has happened up to t. */
  _due(t) { const W = this.wait, now = clock(); while (W.length && (W[0].at <= t || W[0].by < now)) { const m = W.shift().m; this._try(() => this._do(m), m[0]); } }
  /** The two that are the same in every mode, then the mode's own. */
  _do(m) { if (m[0] === 'bk') this._thing(m[1]); else if (m[0] === 'need') { this._muster('sync'); this._all(); } else if (m[0] === '=') this._same(m[1]); else this._say(m); }
  /** Before anything else in a step: which moment of the other machine are we looking at? */
  _look(dt) { const t = this.head.advance(clock()); if (this.hope.size) this._broken(clock()); if (this.wait.length) this._due(t ?? -1e12); if (this.guest && t != null) for (const k of this.trucks) if (k.track?.n && !k.benched) this._ride(k, t, dt); }
  /** The line stands, for the first time or again. */
  _joined(more) { this.up = true; this.heardT = clock(); if (!this.hooked) this._hookThings(); this._hook(); this.hisIn = false; this.judge?.clear(); this.sT = undefined; this.head.clear(); this.mail.clear(); this.wait.length = 0; this.early.clear(); this.hope.clear(); this.since = -1e12; this.at = 0; this.nextT = 0; this.mate?.track.clear(); for (const f of this.men) f.track?.clear(); for (const t of this.trucks) { t.track?.clear(); t.want = null; } this.say('hi', { v: 3, map: MAP_ID, ...more }); if (this.meIn) this.say('in'); }
  /** Two versions of the game do not understand one another: a page that has been open since before the last release. */
  _old(o) { if (o?.v === 3) return false; this.menu?.('error', 'One of you still has an older version of the game open. Both load the page again'); this.link.close(); return true; }
  /** Everybody is sent anew, also who stands still. */
  _retell() { for (const L of [this.men, this.trucks]) for (const f of L) { f.toldT = -9; f.calm = 0; } }
  _again() { this.game++; const J = this.judge, p = J.p; J.clear(); J.p = p; J.pt = clock(); if (p) J.path.push(p); for (const t of this.trucks) t.killer = null; J.leap(Object.values(STARTS).map((s) => ({ x: s.x, y: heightAt(s.x, s.z), z: s.z })), 26, 8, clock()); }
  /** False: it did not happen. */
  _weigh(m, t) {
    const J = this.judge, M = this.mate, k = m[0]; if (['hi', 'in', 'beat'].includes(k)) return true; if (!this.live || !M?.here) return false; if (M.dead && (t - this.hisDown > 2.5 || clock() - this.hisDown > 4.5) && 'bkaftG'.includes(k)) { J.refuse('down'); return false; }
    switch (k) {
      case 'gun': J.hold(m[1], t); return false;
      case 'b': { const v = J.shot(m[1], m[2], m[3], m[4], m[6], t); if (!v) return false; m[3] = v; return true; }
      case 'k': m[4] = 0; return !!J.launch(m[1], m[2], m[3], m[5], t);
      case 'x': m[3] = 1; m[5] = 0; m[6] = -1; return m[2] === 'ammobox' ? this._crate(m[1], true) : !!J.boom(m[1], m[2], t);
      case 'f': return this._weighHit(m, t);
      case 't': return this._weighTruck(m, t);
      case 'bk': { const o = this.ctx.sites?.breakables?.list[m[1]]; return !!o?.alive && (!!J.cause([o.pos.x, o.pos.y + 0.5, o.pos.z], t) || !!J.refuse('thing')); }
      case 'br': return !!J.cause(m[1], t) || !!J.refuse('drum');
      default: return true;
    }
  }
  _weighHit(m, t) {
    const J = this.judge, g = this.man(m[1]), cap = g?.vol?.caps.find((c) => c[1] === m[7]); if (!g || g.benched || !cap) { J.refuse('target'); return false; } const near = g.seat ? 5 : t - (g.roseT ?? -9) < 2.5 ? 3.5 /* thrown over: he does not fall alike on both machines */ : 1.5 * (g.scale || 1), most = this.guestForce(g);
    let h = null; if (m[2] === '9mm' && m[9] > 1.5 && J.gun === 'gl') { h = J.dud(m[1], m[8], t, this.view); m[9] = 1.6; } else { h = J.hit(m[1], m[2], m[3], cap[0], m[8], t, near, this.view); m[9] = Math.min(m[9] || 1, most); } if (!h) return false; if (h.part !== cap[0]) m[7] = 'upperChest'; m[3] = h.speed; m[4] = h.energy; m[6] = h.part; return true;
  }
  /** How much harder than the table his rounds may hit (perks he can have by now). */
  guestForce() { return 1; }
  _weighTruck(m, t) {
    const J = this.judge, k = this.trucks.find((q) => q.id === m[1]), h = m[2], p = m[5], no = (w) => { J.refuse(w); return false; }; if (!k || k.benched || k.model.list[h.bone]?.name !== h.bn || !['metal', 'glass', 'rubber', 'cloth', 'wood'].includes(h.surf) || m[3].some((v) => Math.abs(v) > 12)) return no('truck'); const r = k.root.position; if (Math.hypot(p[0] - r.x, p[1] - r.y, p[2] - r.z) > 10) return no('truck');
    if (m[10]) { m[8] = 'frag'; m[9] = Math.min(900, m[9]); return !!J.splinter(p, t); } const P = J.passed(p, m[8], t, 3.5); if (!P || P.s.n >= 8) return no('shot'); P.s.n++; m[9] = Math.min(m[9], P.v * 1.04); return true;
  }
  /** An ammunition crate goes up: on both machines the same one, once. */
  _crate(p, ask) { const c = this.ctx.items?.caches?.find((q) => q.state !== 'gone' && Math.hypot(q.pos.x - p[0], q.pos.z - p[2]) < 1.5 && Math.abs(q.pos.y - p[1]) < 2); if (!c) { if (ask) this.judge.refuse('crate'); return false; } if (ask && !this.judge.cause(p, clock())) { this.judge.refuse('crate'); return false; } c.state = 'gone'; c.group.visible = false; if (c.solid) c.solid.enabled = false; c.smoke?.stop?.(); c.fire?.stop?.(); c.smoke = c.fire = null; for (const q of this.ctx.items.props) if (q.owner === c) q.group.visible = false; return true; }
  /** Host: remember where this one has been shown, for hits that come a moment later. */
  _trace(f, t) { if (f.rising) f.roseT = t; const S = f.S, s = S.stance, low = f.crawl || s === 'prone' || f.mode === 'fallen' || f.mode === 'dig' ? -1 : s === 'stand' ? 0.95 : 0.3; this.judge.seen(f.id, f.pos.x, f.pos.y, f.pos.z, low, t); }
  /** Where the other player says he is. The host shortens steps no legs can make and lets nobody rise who was not helped. */
  _place(a) {
    const now = clock(), T = this.head.open(a[1], now), t = this.host ? Math.max(this.judge.pt, now - 4, this.head.when(T, now)) : now, o = { t: T, x: a[2] / PX, y: a[3] / PY, z: a[4] / PX - ZO, vx: a[5] / PV, vy: a[6] / PV, vz: a[7] / PV, yaw: a[8] / PA, body: a[9] / PA, pitch: a[10] / PA, st: STANCE[a[11]], aim: Math.max(0, Math.min(1, a[12] / 100)), hold: HOLD[a[13]], gun: GUN_ORDER[a[14]], hp: a[15], dead: a[16] > 0, out: a[16] === 2, left: a[17] / 10, k: a[18] / 1000, share: a[19] }, M = this.mate; if (!M) return;
    if (this.host) { const J = this.judge; if (M.dead && !o.dead) { if (!this.team.mayStand(this.hisDown)) { J.refuse('rise'); o.dead = true; } else J.leap([this.me.pos, M.pos], 16, 4, t); } if (o.dead && !M.dead) this.hisDown = now; J.step(o, t); if (!o.dead) J.hold(o.gun, t); } M.heard(o);
  }
  // ------------------------------------------------------------------ what goes out by itself
  /** After every picture, and once a second while the page is hidden, so that a frozen game still says that it is there. */
  tick() {
    if (!this.up) return; const t = clock(), away = t - this.heardT; if (away > 30) { this.link.cut(); return; } const q = away > 4; if (q !== this.quiet) { this.quiet = q; this.menu?.(q ? 'quiet' : 'back'); } if (t - (this.bt || 0) > 1.5) { this.bt = t; const D = this.host && this.ctx.world?.day; if (D) this.say('beat', D.say()); else this.say('beat'); }
    if (this.live) { this.poll?.(); if (this.host) { this._often?.(t); if (this.ctx.waves?.phase === 'break' && t - this.wt > 1) { this.wt = t; this._wave(); } if (t - this.allT > 4) this._all(); } } this._send(t);
  }
  /** The places: the guest's own; at the host all hostiles and trucks and at the end his own. */
  _places() { const me = this._mine(); if (!this.host) return me.buffer; const a = this.stock, t = clock(); this.round++; a[0] = 1; a[1] = me[1]; a[2] = a[3] = a[4] = a[5] = 0; let o = this._men(a, 6, t); o = this._packTrucks(a, o, t); a.set(me, o); return a.slice(o = 0, 6 + a[2] * this.per + a[3] * 13 + 20).buffer; }
  /** Is there anything new in the n numbers at a[o]? They are compared with what was sent last (r); soft[i] = how much may change without a word. Who stands still is sent three times and then once a second; who is far from the friend and not where he looks, every other time. */
  _fresh(f, a, o, n, soft, t, far) {
    const r = (f.told0 ||= new Int16Array(13).fill(-32768)); let same = true; for (let i = 0; i < n; i++) if (Math.abs(a[o + i] - r[i]) > soft[i]) { same = false; break; } if (same) { f.calm = (f.calm || 0) + 1; if (f.calm > 3 && t - f.toldT < 1 && t >= f.toldT) return false; } else { if (far && (this.round + f.id) % 2) return false; f.calm = 0; }
    for (let i = 0; i < n; i++) r[i] = a[o + i]; f.toldT = t; return true;
  }
  /** Guest: he was thrown over and is getting up. When the host's is on his way already, he makes haste, or he would have to jump after him. */
  _hasten(f) { const R = f.track, T = this.head.t; if (!R?.n || T == null || f.ragdoll) return; R.at(T); if (Math.abs(R.b.vx) + Math.abs(R.b.vz) > 0.4 && f.rising.up > 0.25) f.rising.up = 0.25; }
  /** Has he moved since he was last sent? (Somebody who runs against a wall has not.) */
  _moved(f, x, z) { const r = f.told0; return !r || Math.abs(r[this.per === 13 ? 3 : 2] - x) > 1 || Math.abs(r[this.per === 13 ? 5 : 4] - z) > 1; }
  _far(p) { const M = this.mate, x = p.x - M.pos.x, z = p.z - M.pos.z, d = Math.hypot(x, z); return d > 120 && (x * M.aimDir.x + z * M.aimDir.z) / d < 0.97; }
  _packTrucks(a, o, t) {
    for (const k of this.trucks) { if (k.benched) continue; const v = k.v, q = v.quat, g = k.gun; a[o] = k.id | (k.engineOn ? 256 : 0) | (k.state === 'driving' ? 512 : 0); a[o + 1] = i16(v.pos.x * PX); a[o + 2] = i16(v.pos.y * PY); a[o + 3] = i16((v.pos.z + ZO) * PX); a[o + 4] = i16(q.x * 32000); a[o + 5] = i16(q.y * 32000); a[o + 6] = i16(q.z * 32000); a[o + 7] = i16(q.w * 32000); a[o + 8] = i16(v.vel.x * PV); a[o + 9] = i16(v.vel.y * PV); a[o + 10] = i16(v.vel.z * PV); a[o + 11] = i16((g?.yaw || 0) * PA); a[o + 12] = i16((g?.pitch || 0) * PA); if (!this._fresh(k, a, o, 13, SOFT_TRUCK, t, false)) continue; a[3]++; o += 13; } return o;
  }
  _hearTrucks(a, o, n, T) { for (let i = 0; i < n; i++, o += 13) { const k = this.trucks.find((q) => q.id === (a[o] & 255)); if (!k) continue; const R = (k.track ||= new Track(TRUCK, 1.5)), s = R.next(); s.t = T; s.x = a[o + 1] / PX; s.y = a[o + 2] / PY; s.z = a[o + 3] / PX - ZO; s.qx = a[o + 4]; s.qy = a[o + 5]; s.qz = a[o + 6]; s.qw = a[o + 7]; s.vx = a[o + 8] / PV; s.vy = a[o + 9] / PV; s.vz = a[o + 10] / PV; s.gy = a[o + 11] / PA; s.gp = a[o + 12] / PA; s.on = !!(a[o] & 256); s.drive = !!(a[o] & 512); R.put(this.head.t); } return o; }
  /** Guest: where this truck should be in this picture. */
  _ride(k, t, dt) { const W = (k.want ||= { p: new V3(), q: new Q4(), v: new V3() }), R = k.track; R.place(t, dt, W.p); const { a, b, k: f } = R, s = R.now, w = a.qx * b.qx + a.qy * b.qy + a.qz * b.qz + a.qw * b.qw < 0 ? -f : f, u = 1 - f; W.q.set(a.qx * u + b.qx * w, a.qy * u + b.qy * w, a.qz * u + b.qz * w, a.qw * u + b.qw * w).normalize(); W.v.set(a.vx * u + b.vx * f, a.vy * u + b.vy * f, a.vz * u + b.vz * f); W.drive = s.drive; if (!k.exploded) { k.engineOn = s.on; if (k.gun) { k.gun.wantYaw = a.gy + wrap(b.gy - a.gy) * f; k.gun.wantPitch = a.gp + (b.gp - a.gp) * f; } } }
  // ------------------------------------------------------------------ the whole state, every four seconds: puts right what is different all the same
  _all() {
    if (!this.host || !this.up) return; const { ctx } = this, S = ctx.sites, W = ctx.waves, t = (this.allT = clock()); this.say('=', { g: this.game, t, n: W?.n || 1, phase: W?.phase || 'fight', left: W ? +W.t.toFixed(2) : 0, men: ctx.enemies.list.filter((f) => f.alive).map((f) => f.id), trucks: this.trucks.filter((k) => !k.benched).map((k) => [k.id, STATES.indexOf(k.state), k.exploded ? 1 : 0, k.v.w.reduce((m, w, i) => m | (w.pop ? 1 << i : 0), 0)]), houses: this._houses(), crates: (ctx.items?.caches || []).flatMap((c, i) => (c.state === 'gone' ? [i] : [])), broken: (S?.breakables?.list || []).flatMap((o, i) => (o.alive ? [] : [i])).slice(-300), ...this._extra?.() });
  }
  _houses() { const S = this.ctx.sites; return (S?.ruin?.list || []).filter((e) => e.down).map((e) => e.c.id).concat((S?.ruins?.boxes || []).filter((b) => b.fallen || b.falling).map((b) => b.c.id)); }
  _same(o) {
    if (o.g !== this.gid || !this.must) return; const { ctx } = this, S = ctx.sites, W = ctx.waves, ahead = (k) => (this.early.get(k) ?? -1e12) >= o.t - 0.001, on = new Set(o.men), fix = (this.fixed ||= {}), note = (k) => { fix[k] = (fix[k] || 0) + 1; }; if (W && (W.n !== o.n || W.phase !== o.phase)) { note('wave'); if (W.n !== o.n) { this._need(); return; } this._clock({ n: o.n, phase: o.phase, t: o.left }); }
    let need = false; for (const f of this.men) { if (f.isCivilian) continue; const is = f.alive && !f.benched; if (is && !on.has(f.id)) { note('man'); this._gone(f); } else if (!is && on.has(f.id) && !ahead('d' + f.id) && !this.hope.has(f.id)) { note('man'); need = true; } }
    for (const [id, st, blown, flat] of o.trucks) { const k = this.trucks.find((q) => q.id === id); if (!k) continue; if (k.benched) { need = true; continue; } if (ahead('T' + id)) continue; if (blown && !k.exploded) k.killer = 'friend'; k.net = true; try { if (blown && !k.exploded) { note('truck'); k.explode({}); } else if (!blown && k.exploded) { note('truck'); const w = k.want; if (w) k.reset(w.p, w.q, 0); } if (STATES[st] === 'burning' && k.state !== 'burning' && !k.exploded) { note('truck'); k.ignite('fire'); } for (let i = 0; i < 4; i++) if (flat & 1 << i && !k.v.w[i].pop) { note('truck'); k.popTyre(i, null); } if (STATES[st] === 'disabled' && ['driving', 'braking', 'stopped'].includes(k.state)) k.disable('driver'); } finally { k.net = false; } }
    const down = new Set(this._houses()); for (const id of o.houses) if (!down.has(id)) { note('house'); this._say(['c', id]); } const C = ctx.items?.caches || []; for (const i of o.crates) if (C[i] && C[i].state !== 'gone') { note('crate'); this._crate([C[i].pos.x, C[i].pos.y, C[i].pos.z]); } const B = S?.breakables; if (B) for (const i of o.broken) { const q = B.list[i]; if (q?.alive) { note('thing'); q.fuse = null; B._off(q); } }
    this._extraSame?.(o); if (need) this._need();
  }
  /** Somebody is missing here: the host says anew who there is. */
  _need() { const t = clock(); if (t - (this.needT ?? -9) < 3) return; this.needT = t; this.say('need'); }
  /** Nothing moves until both are in, or while the guest has lost the line. */
  get frozen() { return this.up ? !this.live : this.guest; }
  /** Seconds between something at the friend and the picture of it here (for the check and the settings). */
  get behind() { return this.head.t == null ? 0 : clock() - this.head.base - this.head.t; }
  /** This player has tapped "begin". */
  enter() { this.meIn = true; if (this.up) this.say('in'); this._go(); }
  _go() { if (!this.up || !this.meIn || !this.hisIn || this.live) return; this.live = true; this.menu?.('live'); if (!this.host) return; if (!this.began) { this.began = true; const H = this.ctx.combat.hud; H.restart(this.ctx.waves?.n); } else { this._muster('resume'); this._all(); } }   // a friend who comes back joins the running game
  leave() { this.link.close(); this.up = this.live = false; this.mate?.dispose(); this.mate = null; this.ctx.duo = null; }

  _hookTruck(t, say) {
    const calls = { explode: (o) => [strip({ ...o })], ignite: (c, s) => [c, s || 0], popTyre: (i, at) => [i, at ? { _v: v3(at) } : 0], disable: (c) => [c], _engineOut: () => [], _shatter: (n) => [n], _cookOff: (l) => [!!l] }; t.orig = {};
    for (const n in calls) { const f = (t.orig[n] = t[n].bind(t)); t[n] = (...a) => { if (!this.up) return f(...a); if (this.guest) { if (t.net) return f(...a); return undefined; } if (!t.deep) say('T', t.id, n, calls[n](...a), t.byMate || t.killer === 'friend' ? 2 : t.killer === 'player' ? 1 : 0); t.deep = (t.deep || 0) + 1; try { return f(...a); } finally { t.deep--; } }; }
    const blast = t.blast.bind(t); t.blast = (o) => (this.up && this.guest ? undefined : blast(o)); const hit = t._hit.bind(t);
    t._hit = (h, x, info) => { if (!this.up) return hit(h, x, info); if (info?.net) { t.byMate = true; try { hit(h, x, info); } finally { t.byMate = false; t.killer = 'friend'; } return undefined; } if (info?.shooter === 'friend') return undefined; if (this.host) return hit(h, x, info); t._decal(h, t._round(info)); if (info?.shooter === 'player') { this.ctx.events.emit('truck:hit', { truck: t, part: x.part, point: x.point, surface: x.surface, shooter: 'player', ammo: info.ammo }); say('t', t.id, { tag: h.tag, surf: h.surf, bone: h.bone, bn: h.bn, ex: h.ex }, v3(h.lp), v3(h.ln), v3(x.point), v3(x.normal), x.part, info.ammo, info.speed || 700, info.fragment ? 1 : 0, v3(info.dir || _a.set(0, 0, 1))); } return undefined; };
  }

  /** A fuel drum near this place: off = gone without a bang (the bang comes over the line), else it goes up here. */
  _drum(p, off) { const L = this.ctx.sites?.breakables, o = L?.list?.find((q) => q.alive && q.d.fuel && q.pos.distanceTo(p) < 1.2); if (!o) return; if (off) { o.fuse = null; L._off(o); } else { o.shooter = this.host ? 'friend' : 'player'; L._boom(o); } }
  /** Doors, crates, jugs: whoever shoots one to pieces says so, else it would still stand on the other machine (and stop bullets and eyes there). Explosions break the same things on both by themselves. */
  _hookThings() { const B = this.ctx.sites?.breakables; if (!B?._hit) return; const hit = B._hit.bind(B), at = new Map(); B._hit = (o, i) => { const n = B.queue.length; hit(o, i); if (this.up && B.queue.length > n && (this.host || (i?.shooter ?? 'player') === 'player')) { if (!at.size) B.list.forEach((q, k) => at.set(q, k)); this.say('bk', at.get(o)); } }; }
  _thing(i) { const B = this.ctx.sites?.breakables, o = B?.list[i]; if (o?.alive && !o.d.fuel) B.smash(o, null); }
  hurtMate(o) { this.say('h', strip({ amount: o.amount, from: o.from, part: o.part, dir: o.dir, ammo: o.ammo, blast: !!o.blast }) || {}); }
  lateUpdate(dt) { this.mate?.lateUpdate(dt); const H = this.ctx.combat.hud, R = H.root; this.hud.update(dt, this.ctx.freeCam && !this.ctx.params.has('hud'), R.clientWidth || innerWidth, R.clientHeight || innerHeight); }
  _mine() {
    const P = this.me, S = P.animState, a = new Int16Array(20), d = P.aimDir; a[0] = 2; a[1] = stampOf(performance.now()); a[2] = i16(P.pos.x * PX); a[3] = i16(P.pos.y * PY); a[4] = i16((P.pos.z + ZO) * PX); a[5] = i16(P.vel.x * PV); a[6] = i16((P.vel.y || 0) * PV); a[7] = i16(P.vel.z * PV); a[8] = i16(wrap(Math.atan2(d.x, d.z)) * PA); a[9] = i16(wrap(P.bodyYaw) * PA); a[10] = i16(Math.asin(Math.max(-1, Math.min(1, d.y))) * PA);
    a[11] = idx(STANCE, S.stance); a[12] = Math.round((S.aim || 0) * 100); a[13] = idx(HOLD, S.weaponHold); a[14] = idx(GUN_ORDER, this.ctx.combat.weaponId); a[15] = Math.round(P.health); const T = this.team, w = this.ctx.combat.weapon; a[16] = !P.dead ? 0 : T.out > 0 ? 2 : 1; a[17] = i16((T.out > 0 ? T.out : T.left) * 10); a[18] = i16(T.k * 1000); a[19] = w ? Math.round(100 * (w.reserve + w.rounds) / (w.def.reserve + w.def.mag)) : 100; return a;
  }
  // --- guest: trucks are pulled along by their speed, so that wheels, springs and dust are real
  pull(dt) {
    const P = this.ctx.physics, bi = P.bi, J = P.Jolt; for (const t of this.trucks) { const W = t.want; if (!W || t.benched || !this.up) continue; const v = t.v, id = t.body.GetID(); _a.copy(W.p).addScaledVector(W.v, -dt); _b.subVectors(_a, v.pos); const d = _b.length(); t.ai && (t.ai.coast = 0); v.throttle = W.v.length() > 0.8 ? 0.25 : 0; v.brake = 0; v.hand = W.v.length() < 0.15 ? 1 : 0; if (t.state === 'driving' && !W.drive) t.setState('stopped'); else if (t.state === 'stopped' && W.drive) t.setState('driving');
      if (d > 5) { if (t.state !== 'wreck') { const f = v.w.map((w) => w.flat); v.place(_a, W.q, W.v.length()); v.w.forEach((w, i) => { w.flat = f[i]; }); } else { const q = P.q4(W.q); bi.SetPositionAndRotation(id, P.setR(_a), q, J.EActivation_Activate); J.destroy(q); } continue; } if (d < 0.02 && W.v.lengthSq() < 0.01) continue;
      const g = t.state === 'wreck' ? 4 : 7; _b.multiplyScalar(g).add(W.v); if (t.state !== 'wreck') _b.y = v.vel.y * 0.6 + _b.y * 0.4; bi.SetLinearVelocity(id, P.setV(_b)); _q.copy(v.quat).invert().premultiply(W.q); if (_q.w < 0) _q.set(-_q.x, -_q.y, -_q.z, -_q.w); const s = 2 * g; _b.set(_q.x * s, _q.y * s, _q.z * s); bi.SetAngularVelocity(id, P.setV(_b)); if (t.gun && t.gun.wantYaw != null) { t.gun.yaw += wrap(t.gun.wantYaw - t.gun.yaw) * Math.min(1, 12 * dt); t.gun.pitch += (t.gun.wantPitch - t.gun.pitch) * Math.min(1, 12 * dt); } }
  }

  // ------------------------------------------------------------------ down and up again
  _fallen(dt) { const P = this.me, M = this.mate; if (P.dead.over) return; if (M.dead) { if (this.host && P.dead.t > (this.ctx.waves ? 2.5 : 3.6)) this._over(false); return; } this.team.fallen(dt); }
  /** Two men do not stand in one another. */
  _apart(dt) { const P = this.me, M = this.mate; if (!M?.here || M.dead || P.vaulting || Math.abs(P.pos.y - M.pos.y) > 1.2) return; let dx = P.pos.x - M.pos.x, dz = P.pos.z - M.pos.z, d = Math.hypot(dx, dz); if (d > 0.62) return; if (d < 0.02) { dx = this.host ? 1 : -1; dz = 0; d = 1; } const k = Math.min(0.62 - Math.min(d, 0.6), 1.6 * dt) / d; P.pos.x += dx * k; P.pos.z += dz * k; this.ctx.solids?.resolve?.(P.pos, 0.3, 1.6); }
  /** The guest begins a step to the side of the host. */
  _beside() { const { ctx } = this, P = this.me, s = Math.sin(P.bodyYaw), c = Math.cos(P.bodyYaw); for (const [a, b] of [[1.7, 0.3], [-1.7, 0.3], [1.2, -1.2], [-1.2, -1.2]]) { const x = P.pos.x - c * a + s * b, z = P.pos.z + s * a + c * b, y = ctx.solids.floorAt(x, z, P.pos.y + 0.6); if (Math.abs(y - P.pos.y) > 0.5 || (ctx.nav && !ctx.nav.free(x, z) && ctx.nav.free(P.pos.x, P.pos.z))) continue; P.pos.set(x, y, z); P.debugSet({ y }); return; } }
  _over(heard) { this.menu?.('note', ''); const P = this.me, H = this.ctx.combat.hud; if (!heard) this.say('over'); if (P.dead) { P.dead.over = P.dead.done = true; } if (H.sum.fallen) H.sum.fallen(); else if (this.host) H.restart(); }
  /** On his feet again. how: 'help' = where he lies, else beside the friend; 'wave' = the wave is over: whole again. */
  _rise(how) {
    this.menu?.('note', ''); const { ctx } = this, P = this.me, M = this.mate, C = ctx.combat, here = how === 'help', max = P.healthSys.max, at = _b.copy(P.pos), yaw = here ? P.yaw : M.bodyYaw; if (!here) { const back = _a.set(-Math.sin(M.bodyYaw), 0, -Math.cos(M.bodyYaw)), q = ctx.nav?.nearestFree?.(M.pos.x + back.x * 2, M.pos.z + back.z * 2, 6) || M.pos, y = ctx.solids.floorAt(q.x, q.z, M.pos.y + 0.6); at.set(q.x, Number.isFinite(y) && Math.abs(y - M.pos.y) < 3 ? y : Math.max(M.pos.y, heightAt(q.x, q.z)), q.z); }
    P.resetState(); P.pos.copy(at); P.debugSet({ yaw, y: at.y, ...(here && { stance: 'prone' }) }); if (here) P.controller.want = 'stand'; if (how !== 'wave') P.health = max / 2; C.equip?.(); P.animState.weapon = P.rifle; P.animator?.teleport?.(P.animState); C.hud.fadeEl.style.display = 'none'; if (!(this.safe > 0)) this.wasGod = P.healthSys.god; P.healthSys.god = true; this.safe = here ? 2.5 : 3.5; ctx.events.emit('player:back', { how });
  }
}
