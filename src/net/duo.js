// Two players, one fight: what every mode does the same way. The host's machine runs everybody else and the clock of the mode; the guest's machine shows them as puppets.
// Each mode adds who the others are and what they say to each other: soldiers/duo.js, modes/zombies/duo.js.
import * as THREE from 'three';
import { Link } from './link.js';
import { strip, v3, wrap, PX, ZO, PY, PA, PV, i16 } from './wire.js';
import { GUN_ORDER, AMMO, WEAPONS } from '../core/ammo.js';
import { fromGuest, fromHost, Gate } from './rules.js';
import { Judge } from './judge.js';
import { Team } from './team.js';
import { TeamHud } from '../hud/team.js';
import { ACTIONS } from '../human/motion/actions.js';
import { MAP } from '../world/layout.js';
import { STARTS } from '../core/settings.js';
import { heightAt } from '../world/height.js';
import { mode } from '../core/mode.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, _a = new V3(), _b = new V3(), _q = new Q4(), _p = new Q4();
const STANCE = ['stand', 'crouch', 'kneel', 'prone'], HOLD = ['low', 'ready', 'shoulder', 'sling', 'none', 'hand'];
const clock = () => performance.now() / 1000, idx = (l, v) => Math.max(0, l.indexOf(v));
export class DuoBase {
  /** menu: what to tell (state changes); see hud/duo.js */
  constructor(ctx, { host, code, broker, menu }) {
    this.ctx = ctx; this.host = host; this.guest = !host; this.code = code; this.menu = menu; this.up = false; this.meIn = this.hisIn = false; this.live = false; this.me = ctx.me = ctx.player; this.mate = null; this.mt = this.st = this.wt = 0; this.seq = 0; this.last = -1; this.heardT = clock(); this.must = null; this.hooked = false; this.inbox = []; ctx.duo = this; this.hisDown = 0;
    const words = { guns: WEAPONS, ammo: AMMO, acts: ACTIONS, bones: this.me.human?.rig?.bones, ...this.words }, gate = (this.gate = new Gate(host ? fromGuest(words) : fromHost(words), { host })); this.judge = host ? new Judge({ map: MAP, run: ctx.perks ? 1.24 : 1 }) : null; this.team = new Team(this); ctx.combat.hud.team = this.hud = new TeamHud(ctx, ctx.combat, ctx.combat.hud);
    { const S = ctx.score, kill = S.kill.bind(S); S.kill = (e, h) => { if (!this.up || e.enemy?.by !== 'friend') kill(e, h); }; }   // a kill of the other one counts on his machine, his points come over the line
    if (!host && ctx.waves) { const W = ctx.waves, skip = W.skip.bind(W); W.skip = () => { if (!this.up) skip(); else if (!W.held) this.team.ask('skip'); }; }   // the guest can only ask
    ctx.events.on('player:weapon', (e) => { if (this.up && ctx.duo === this) this.say('gun', e.id); });   // always arrives, and before the first shot with it
    if (host) { ctx.events.on('explosion', (e) => this.judge.went([e.pos.x, e.pos.y, e.pos.z], e.ammo, clock())); ctx.events.on('mission:reset', () => this._again()); }
    this.link = new Link({ host, code, broker, game: mode.line || 'ridge', gate, on: { state: (s, i) => this._state(s, i), say: (m) => { this.heardT = clock(); try { this._heard(m); } catch (e) { console.error('duo', m?.[0], e); ctx.errors.push('duo ' + m?.[0] + ': ' + (e.stack || e)); } }, blurt: (b) => { this.heardT = clock(); try { this._blurt(b); } catch (e) { console.error('duo', e); ctx.errors.push('duo: ' + (e.stack || e)); } } } }); this.link.per = this.per;
  }
  get men() { const E = this.ctx.enemies; return E.pool || E.list; }
  get trucks() { const K = this.ctx.trucks; return K?.all || K?.list || []; }
  /** Tables whose words may come over the line, and how many numbers there are for each hostile in a packet of places. */
  get words() { return {}; }
  get per() { return 13; }
  man(id) { const L = this.men, f = L[id]; return f?.id === id ? f : L.find((x) => x.id === id); }
  say(...m) { this.link.say(m); }
  /** A message has come through the gate (net/rules.js). The host now weighs what the guest says he did (net/judge.js) and puts its own numbers in place of his. */
  _heard(m) { if (this.team.heard(m) || (this.host && !this._weigh(m, clock()))) return; this._say(m); }
  _again() { const J = this.judge, p = J.p; J.clear(); J.p = p; J.pt = clock(); if (p) J.path.push(p); for (const t of this.trucks) t.killer = null; J.leap(Object.values(STARTS).map((s) => ({ x: s.x, y: heightAt(s.x, s.z), z: s.z })), 26, 8, clock()); }
  /** False: it did not happen. */
  _weigh(m, t) {
    const J = this.judge, M = this.mate, k = m[0]; if (['hi', 'in', 'beat'].includes(k)) return true; if (!this.live || !M?.here) return false; if (M.dead && t - this.hisDown > 2.5 && 'bkaftG'.includes(k)) { J.refuse('down'); return false; }
    switch (k) {
      case 'gun': J.hold(m[1], t); return false;
      case 'b': { const v = J.shot(m[1], m[2], m[3], m[4], m[6], t); if (!v) return false; m[3] = v; return true; }
      case 'k': m[4] = 0; return !!J.launch(m[1], m[2], m[3], m[5], t);
      case 'x': m[3] = 1; m[5] = 0; m[6] = -1; return m[2] === 'ammobox' ? this._crate(m[1], true) : !!J.boom(m[1], m[2], t);
      case 'f': return this._weighHit(m, t);
      case 't': return this._weighTruck(m, t);
      case 'br': return !!J.cause(m[1], t) || !!J.refuse('drum');
      default: return true;
    }
  }
  _weighHit(m, t) {
    const J = this.judge, g = this.man(m[1]), cap = g?.vol?.caps.find((c) => c[1] === m[7]); if (!g || g.benched || !cap) { J.refuse('target'); return false; } const near = g.seat ? 5 : 1.5 * (g.scale || 1), most = this.guestForce(g);
    let h = null; if (m[2] === '9mm' && m[9] > 1.5 && J.gun === 'gl') { h = J.dud(m[1], m[8], t); m[9] = 1.6; } else { h = J.hit(m[1], m[2], m[3], cap[0], m[8], t, near); m[9] = Math.min(m[9] || 1, most); } if (!h) return false; if (h.part !== cap[0]) m[7] = 'upperChest'; m[3] = h.speed; m[4] = h.energy; m[6] = h.part; return true;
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
  _trace(f, t) { const S = f.S, s = S.stance, low = f.crawl || s === 'prone' || f.mode === 'fallen' || f.mode === 'dig' ? -1 : s === 'stand' ? 0.95 : 0.3; this.judge.seen(f.id, f.pos.x, f.pos.y, f.pos.z, low, t); }
  /** Where the other player says he is. The host shortens steps no legs can make and lets nobody rise who was not helped. */
  _place(a) {
    const t = clock(), o = { x: a[2] / PX, y: a[3] / PY, z: a[4] / PX - ZO, vx: a[5] / PV, vy: a[6] / PV, vz: a[7] / PV, yaw: a[8] / PA, body: a[9] / PA, pitch: a[10] / PA, st: STANCE[a[11]], aim: Math.max(0, Math.min(1, a[12] / 100)), hold: HOLD[a[13]], gun: GUN_ORDER[a[14]], hp: a[15], dead: a[16] > 0, out: a[16] === 2, left: a[17] / 10, k: a[18] / 1000, share: a[19] }, M = this.mate; if (!M) return;
    if (this.host) { const J = this.judge; if (M.dead && !o.dead) { if (!this.team.mayStand(this.hisDown)) { J.refuse('rise'); o.dead = true; } else J.leap([this.me.pos, M.pos], 16, 4, t); } if (o.dead && !M.dead) this.hisDown = t; J.step(o, t); if (!o.dead) J.hold(o.gun, t); } M.heard(o);
  }
  /** Nothing moves until both are in, or while the guest has lost the line. */
  get frozen() { return this.up ? !this.live : this.guest; }
  /** This player has tapped "begin". */
  enter() { this.meIn = true; if (this.up) this.say('in'); this._go(); }
  _go() { if (!this.up || !this.meIn || !this.hisIn || this.live) return; this.live = true; this.menu?.('live'); if (this.host) { const H = this.ctx.combat.hud; H.restart(this.ctx.waves?.n); } }
  leave() { this.link.close(); this.up = this.live = false; this.mate?.dispose(); this.mate = null; this.ctx.duo = null; }

  _hookTruck(t, say) {
    const calls = { explode: (o) => [strip({ ...o })], ignite: (c, s) => [c, s || 0], popTyre: (i, at) => [i, at ? { _v: v3(at) } : 0], disable: (c) => [c], _engineOut: () => [], _shatter: (n) => [n], _cookOff: (l) => [!!l] }; t.orig = {};
    for (const n in calls) { const f = (t.orig[n] = t[n].bind(t)); t[n] = (...a) => { if (!this.up) return f(...a); if (this.guest) { if (t.net) return f(...a); return undefined; } if (!t.deep) say('T', t.id, n, calls[n](...a), t.byMate || t.killer === 'friend' ? 2 : t.killer === 'player' ? 1 : 0); t.deep = (t.deep || 0) + 1; try { return f(...a); } finally { t.deep--; } }; }
    const blast = t.blast.bind(t); t.blast = (o) => (this.up && this.guest ? undefined : blast(o)); const hit = t._hit.bind(t);
    t._hit = (h, x, info) => { if (!this.up) return hit(h, x, info); if (info?.net) { t.byMate = true; try { hit(h, x, info); } finally { t.byMate = false; t.killer = 'friend'; } return undefined; } if (info?.shooter === 'friend') return undefined; if (this.host) return hit(h, x, info); t._decal(h, t._round(info)); if (info?.shooter === 'player') { this.ctx.events.emit('truck:hit', { truck: t, part: x.part, point: x.point, surface: x.surface, shooter: 'player', ammo: info.ammo }); say('t', t.id, { tag: h.tag, surf: h.surf, bone: h.bone, bn: h.bn, ex: h.ex }, v3(h.lp), v3(h.ln), v3(x.point), v3(x.normal), x.part, info.ammo, info.speed || 700, info.fragment ? 1 : 0, v3(info.dir || _a.set(0, 0, 1))); } return undefined; };
  }

  /** A fuel drum near this place: off = gone without a bang (the bang comes over the line), else it goes up here. */
  _drum(p, off) { const L = this.ctx.sites?.breakables, o = L?.list?.find((q) => q.alive && q.d.fuel && q.pos.distanceTo(p) < 1.2); if (!o) return; if (off) { o.fuse = null; L._off(o); } else { o.shooter = this.host ? 'friend' : 'player'; L._boom(o); } }
  hurtMate(o) { this.say('h', strip({ amount: o.amount, from: o.from, part: o.part, dir: o.dir, ammo: o.ammo, blast: !!o.blast }) || {}); }
  lateUpdate(dt) { this.mate?.lateUpdate(dt); const H = this.ctx.combat.hud, R = H.root; this.hud.update(dt, this.ctx.freeCam && !this.ctx.params.has('hud'), R.clientWidth || innerWidth, R.clientHeight || innerHeight); }
  _mine() {
    const P = this.me, S = P.animState, a = new Int16Array(20), d = P.aimDir; a[0] = 2; a[1] = this.seq++ & 0x7fff; a[2] = i16(P.pos.x * PX); a[3] = i16(P.pos.y * PY); a[4] = i16((P.pos.z + ZO) * PX); a[5] = i16(P.vel.x * PV); a[6] = i16((P.vel.y || 0) * PV); a[7] = i16(P.vel.z * PV); a[8] = i16(wrap(Math.atan2(d.x, d.z)) * PA); a[9] = i16(wrap(P.bodyYaw) * PA); a[10] = i16(Math.asin(Math.max(-1, Math.min(1, d.y))) * PA);
    a[11] = idx(STANCE, S.stance); a[12] = Math.round((S.aim || 0) * 100); a[13] = idx(HOLD, S.weaponHold); a[14] = idx(GUN_ORDER, this.ctx.combat.weaponId); a[15] = Math.round(P.health); const T = this.team, w = this.ctx.combat.weapon; a[16] = !P.dead ? 0 : T.out > 0 ? 2 : 1; a[17] = i16((T.out > 0 ? T.out : T.left) * 10); a[18] = i16(T.k * 1000); a[19] = w ? Math.round(100 * (w.reserve + w.rounds) / (w.def.reserve + w.def.mag)) : 100; this.link.blurt(a.buffer);
  }
  // --- guest: trucks are pulled along by their speed, so that wheels, springs and dust are real
  pull(dt) {
    const P = this.ctx.physics, bi = P.bi, J = P.Jolt; for (const t of this.trucks) { const W = t.want; if (!W || t.benched || !this.up) continue; const v = t.v, id = t.body.GetID(), old = Math.min(0.25, clock() - W.at); _a.copy(W.p).addScaledVector(W.v, old); _b.subVectors(_a, v.pos); const d = _b.length(); t.ai && (t.ai.coast = 0); v.throttle = W.v.length() > 0.8 ? 0.25 : 0; v.brake = 0; v.hand = W.v.length() < 0.15 ? 1 : 0; if (t.state === 'driving' && !W.drive) t.setState('stopped'); else if (t.state === 'stopped' && W.drive) t.setState('driving');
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
