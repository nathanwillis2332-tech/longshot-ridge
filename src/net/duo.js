// Two players, one fight: what every mode does the same way. The host's machine runs everybody else and the clock of the mode; the guest's machine shows them as puppets.
// Each mode adds who the others are and what they say to each other: soldiers/duo.js, modes/zombies/duo.js.
import * as THREE from 'three';
import { Link } from './link.js';
import { strip, v3, wrap, PX, ZO, PY, PA, PV, i16 } from './wire.js';
import { GUN_ORDER } from '../core/ammo.js';
import { heightAt } from '../world/height.js';
import { mode } from '../core/mode.js';
const V3 = THREE.Vector3, Q4 = THREE.Quaternion, _a = new V3(), _b = new V3(), _q = new Q4(), _p = new Q4();
const STANCE = ['stand', 'crouch', 'kneel', 'prone'], HOLD = ['low', 'ready', 'shoulder', 'sling', 'none', 'hand'];
const REVIVE = 14, clock = () => performance.now() / 1000, idx = (l, v) => Math.max(0, l.indexOf(v));
export class DuoBase {
  /** menu: what to tell (state changes); see hud/duo.js */
  constructor(ctx, { host, code, broker, menu }) {
    this.ctx = ctx; this.host = host; this.guest = !host; this.code = code; this.menu = menu; this.up = false; this.meIn = this.hisIn = false; this.live = false; this.me = ctx.me = ctx.player; this.mate = null; this.mt = this.st = this.wt = 0; this.seq = 0; this.last = -1; this.heardT = clock(); this.must = null; this.hooked = false; this.inbox = []; ctx.duo = this;
    this.link = new Link({ host, code, broker, game: mode.line || 'ridge', on: { state: (s, i) => this._state(s, i), say: (m) => { this.heardT = clock(); try { this._say(m); } catch (e) { console.error('duo', m?.[0], e); ctx.errors.push('duo ' + m?.[0] + ': ' + (e.stack || e)); } }, blurt: (b) => { this.heardT = clock(); try { this._blurt(b); } catch (e) { console.error('duo', e); ctx.errors.push('duo: ' + (e.stack || e)); } } } });
  }
  get men() { const E = this.ctx.enemies; return E.pool || E.list; }
  get trucks() { const K = this.ctx.trucks; return K?.all || K?.list || []; }
  man(id) { const L = this.men, f = L[id]; return f?.id === id ? f : L.find((x) => x.id === id); }
  say(...m) { this.link.say(m); }
  /** Nothing moves until both are in, or while the guest has lost the line. */
  get frozen() { return this.up ? !this.live : this.guest; }
  /** This player has tapped "begin". */
  enter() { this.meIn = true; if (this.up) this.say('in'); this._go(); }
  _go() { if (!this.up || !this.meIn || !this.hisIn || this.live) return; this.live = true; this.menu?.('live'); if (this.host) { const H = this.ctx.combat.hud; H.restart(this.ctx.waves?.n); } }
  leave() { this.link.close(); this.up = this.live = false; this.mate?.dispose(); this.mate = null; this.ctx.duo = null; }

  _hookTruck(t, say) {
    const calls = { explode: (o) => [strip({ ...o })], ignite: (c, s) => [c, s || 0], popTyre: (i, at) => [i, at ? { _v: v3(at) } : 0], disable: (c) => [c], _engineOut: () => [], _shatter: (n) => [n], _cookOff: (l) => [!!l] }; t.orig = {};
    for (const n in calls) { const f = (t.orig[n] = t[n].bind(t)); t[n] = (...a) => { if (!this.up) return f(...a); if (this.guest) { if (t.net) return f(...a); return undefined; } if (!t.deep) say('T', t.id, n, calls[n](...a)); t.deep = (t.deep || 0) + 1; try { return f(...a); } finally { t.deep--; } }; }
    const blast = t.blast.bind(t); t.blast = (o) => (this.up && this.guest ? undefined : blast(o)); const hit = t._hit.bind(t);
    t._hit = (h, x, info) => { if (!this.up || info?.net) return hit(h, x, info); if (info?.shooter === 'friend') return undefined; if (this.host) return hit(h, x, info); t._decal(h, t._round(info)); if (info?.shooter === 'player') { this.ctx.events.emit('truck:hit', { truck: t, part: x.part, point: x.point, surface: x.surface, shooter: 'player', ammo: info.ammo }); say('t', t.id, { tag: h.tag, surf: h.surf, bone: h.bone, bn: h.bn, ex: h.ex }, v3(h.lp), v3(h.ln), v3(x.point), v3(x.normal), x.part, info.ammo, info.speed || 700, info.fragment ? 1 : 0, v3(info.dir || _a.set(0, 0, 1))); } return undefined; };
  }

  /** A fuel drum near this place: off = gone without a bang (the bang comes over the line), else it goes up here. */
  _drum(p, off) { const L = this.ctx.sites?.breakables, o = L?.list?.find((q) => q.alive && q.d.fuel && q.pos.distanceTo(p) < 1.2); if (!o) return; if (off) { o.fuse = null; L._off(o); } else { o.shooter = 'player'; L._boom(o); } }
  hurtMate(o) { this.say('h', strip({ amount: o.amount, from: o.from, part: o.part, dir: o.dir, ammo: o.ammo, blast: !!o.blast }) || {}); }
  lateUpdate(dt) { this.mate?.lateUpdate(dt); }
  _mine() {
    const P = this.me, S = P.animState, a = new Int16Array(20), d = P.aimDir; a[0] = 2; a[1] = this.seq++ & 0x7fff; a[2] = i16(P.pos.x * PX); a[3] = i16(P.pos.y * PY); a[4] = i16((P.pos.z + ZO) * PX); a[5] = i16(P.vel.x * PV); a[6] = i16((P.vel.y || 0) * PV); a[7] = i16(P.vel.z * PV); a[8] = i16(wrap(Math.atan2(d.x, d.z)) * PA); a[9] = i16(wrap(P.bodyYaw) * PA); a[10] = i16(Math.asin(Math.max(-1, Math.min(1, d.y))) * PA);
    a[11] = idx(STANCE, S.stance); a[12] = Math.round((S.aim || 0) * 100); a[13] = idx(HOLD, S.weaponHold); a[14] = idx(GUN_ORDER, this.ctx.combat.weaponId); a[15] = Math.round(P.health); a[16] = P.dead ? 1 : 0; this.link.blurt(a.buffer);
  }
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
