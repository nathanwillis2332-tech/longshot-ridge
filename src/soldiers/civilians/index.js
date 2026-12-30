/*
 People of the town. ctx.civilians = {list, alive, killed, scare(pos, r)}
 They use the same bodies, paths and daily habits as everybody else, carry nothing, and belong to nobody: they are not in ctx.enemies.list, so aim help, counters and markers never see them.
 Sellers stand behind their stalls, the others shop, talk, sit in the shade, go home. At a shot or a bang near them they duck, run indoors and wait until it has been quiet for a while.
 Events: civilian:hit {who, part, point}, civilian:down {who, byPlayer}
*/
import * as THREE from 'three';
import { Fighter } from '../fighter.js';
import { Squad } from '../squad.js';
import { SITES } from '../../world/layout.js';
import { MARKET } from '../../sites/plan/town.js';
import { CITY, JUNGLE, DESERT } from '../../core/map.js';
import { clamp } from '../../core/noise.js';
import { heightAt } from '../../world/height.js';
const V3 = THREE.Vector3, _a = new V3(), HOME = JUNGLE ? 'village' : CITY ? 'market' : 'town', T = SITES.find((s) => s.id === HOME), LOOKS = [4, 2, 3, 8, 0, 9, 10, 5, 14, 15, 16, 20, 6, 21, 22, 26, 11, 27, 28, 32, 12, 33, 34, 38];   // never the one in body armour (1, 7, 13 ..)
const SELL = [...MARKET.map(([x, z, f]) => [x, z, f, 0.8]), [-1.6, 9.2, 1, 0.8]], WAIT = [16, 40];
// where people without a stall begin the day: the square, the two lanes, in front of the houses
const OUT = [[0.6, 6.4], [-0.8, -1.5], [1.0, 11.8], [-1.4, -8.9], [0.4, 18], [-0.6, -17], [9, 3], [-9, 0], [0.8, 24], [10, -10]];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

class Civilian extends Fighter {
  get isCivilian() { return true; }
  _live(first) { super._live(false); this.next = this.rng.range(0.2, 6); void first; }
  /** He walks the streets, goes to a stall, or does what anybody does in a village; a few are always on the way between the two places. */
  _pickJob() {
    const r = this.rng, st = this.dir.stalls; if (this.o.stall) { const s = this.o.stall; return { kind: 'sell', x: s.x, y: s.y, z: s.z, yaw: s.yaw, stall: s }; }
    if (this.o.travel) { const a = this.dir.gates, t = (this.trip = ((this.trip ?? this.id) + 1) % 2), p = a[t], q = this.dir.patrolPosts(this), way = [p]; for (let k = 0; k < 2 && q.length; k++) way.push(q[r.int(0, q.length - 1)]); return p ? { kind: 'walk', way: t ? [p] : way, i: -1, x: this.pos.x, y: this.pos.y, z: this.pos.z } : super._pickJob(); }
    const u = r(), town = this.o.site === HOME; if (u < 0.40) { const l = this.dir.patrolPosts(this); if (l.length > 1) { const way = []; let c = this.pos; for (let n = r.int(2, 4); n > 0; n--) { let b = null, bs = -1; for (let k = 0; k < 4; k++) { const p = l[r.int(0, l.length - 1)], s = Math.min(45, Math.hypot(p.x - c.x, p.z - c.z)) * (0.6 + 0.4 * r()); if (s > bs && !way.includes(p)) { bs = s; b = p; } } if (b) { way.push(b); c = b; } } if (way.length) return { kind: 'walk', way, i: -1, x: this.pos.x, y: this.pos.y, z: this.pos.z }; } }
    if (town && u < 0.70) for (let k = 0; k < 6; k++) { const s = st[r.int(0, st.length - 1)], c = s.front[r.int(0, s.front.length - 1)]; if (c.user && c.user !== this && c.user.alive && c.user.job?.spot === c) continue; if (Math.hypot(c.x - this.pos.x, c.z - this.pos.z) < 1) continue; c.user = this; return { kind: 'shop', x: c.x, y: c.y, z: c.z, yaw: c.yaw, stall: s, spot: c }; }
    return super._pickJob();
  }
  _idle(dt) {
    const j = this.job, A = this.animator, r = this.rng; if (j?.kind !== 'sell' && j?.kind !== 'shop') return super._idle(dt); if (this.next > 0) return; this.next = r.range(2.5, 7);
    const S = this.S, L = this.dir.list, other = j.kind === 'shop' ? j.stall.seller : L.find((m) => m.alive && m.job?.kind === 'shop' && m.job.stall === j.stall && m.job.there); const ok = other?.alive && other.state === 'unaware' && !other.path && other.pos.distanceTo(this.pos) < 3.4, x = r();
    if (ok && x < 0.55) { this.dir.chat(this, other, r.range(2.5, 5)); this.next += 3; } else if (ok && x < 0.68) A.play('nod'); else if (ok && x < 0.76) A.play('laugh'); else if (j.kind === 'shop') { if (x < 0.9) { S.look = this.look.set(j.x + Math.sin(j.yaw) * 0.9 + r.range(-0.6, 0.6), this.pos.y + 0.85, j.z + Math.cos(j.yaw) * 0.9); this.dir.later(2.6, () => { if (this.state === 'unaware') S.look = null; }); } else A.play('adjust'); }
    else if (x < 0.84 && !ok) A.play(r() < 0.5 ? 'beckon' : 'wave'); else if (x < 0.93) A.play('lookAround', { amp: 0.8 }); else A.play('adjust');
  }
  alarm(sev = 1) { this.fright(sev); }
  suspect() {}
  suppressed() { this.fright(0.8); }
  _plan() { if (this.alive) this.fright(1); }
  /** Never torn to pieces. */
  _burst() { return false; }
  _voice(name, gain = 0.8) { const t = this.ctx.time; if (t - (this.vT ?? -9) < 2.5) return; this.vT = t; this.ctx.audio?.play?.(name, { pos: this.eye.clone(), gain, pitch: this.traits.pitch * 1.16 }); }
  /** Something bad close by: duck, shout, run. */
  fright(sev = 1) {
    if (!this.alive) return; this.quiet = 0; if (this.state === 'panic') { if (!this.rising && this.mode === 'travel') this.mode = 'panic'; return; } const r = this.rng, S = this.S; this._endJob(); this.partner = null; this.state = 'panic'; this.mode = 'panic'; this.path = null; this.hideAt = null; S.look = null; S.stance = 'stand'; this.animator.stop('smoke'); this.animator.stop('lean'); this.animator.stop('chat');
    this.animator.play(r() < 0.6 ? 'duck' : 'flinch', { amount: 1, dur: 1 }); this.busy = r.range(0.25, 0.9) * (1.3 - 0.5 * sev); if (r() < 0.5) this._voice('shout', 0.75);
  }
  /** The nearest room that is not towards the danger. */
  _shelter() {
    const P = this.pos, r = this.rng, H = this.dir.houses?.list.filter((h) => (this.o.travel || h.site === this.o.site) && !h.gone && h.rooms.length) || [], bad = this.dir.badT > this.dir.time - 8 ? this.dir.bad : null; let best = null, bs = 1e9;
    for (const h of H) for (const m of h.rooms) { if (m.lv !== 0) continue; const d = Math.hypot(m.x - P.x, m.z - P.z); if (d > 60) continue; const n = this.dir.list.reduce((k, o) => k + (o !== this && o.alive && o.hideAt && Math.hypot(o.hideAt.x - m.x, o.hideAt.z - m.z) < 2.5 ? 1 : 0), 0), s = d + n * 9 + r() * 10 + (bad && Math.hypot(m.x - bad.x, m.z - bad.z) < 14 ? 40 : 0); if (s < bs) { bs = s; best = { m, h }; } }
    if (!best) return null; const b = best.m.box || [0, 0, 0, 0, 0, 0], w = Math.max(0, Math.abs(b[3] - b[0]) / 2 - 1), l = Math.max(0, Math.abs(b[5] - b[2]) / 2 - 1), f = this.ctx.nav?.nearestFree?.(best.m.x + r.range(-w, w) * 0.7, best.m.z + r.range(-l, l) * 0.7, 3) || best.m; return { x: f.x, z: f.z, y: best.h.c.y + (best.h.st?.[0]?.y ?? 0.12) };
  }
  _panic(dt) {
    const S = this.S, r = this.rng; this.quiet += dt; if (this.busy > 0) return; if (!this.hideAt) { if (!this.dir.slot()) return; this.hideAt = this._shelter() || { x: this.pos.x, y: this.pos.y, z: this.pos.z }; this.path = this.dir.path(this.pos, this.hideAt); this.pace = r() < 0.7 ? 'run' : 'jog'; this.stuck = 0; this.tries = 0; this.nerve = r.range(22, 50); return; }
    if (this.path) { S.stance = 'stand'; return; } const d = Math.hypot(this.hideAt.x - this.pos.x, this.hideAt.z - this.pos.z); if (d > 1.6 && this.tries++ < 3 && !this.crawl) { this.path = this.dir.path(this.pos, this.hideAt); this.stuck = 0; return; }
    if (!this.crawl) S.stance = this.id % 3 ? 'crouch' : 'kneel'; if (this.next < 0) { this.next = r.range(3, 9); if (r() < 0.4) this.animator.play('lookAround', { amp: 0.6 }); }
    if (this.quiet > this.nerve && !this.bleed && this.dir.calmAround(this.pos)) { S.stance = 'stand'; this.state = 'unaware'; this.hideAt = null; this._live(); }
  }
  _saveHimself() {}
  update(dt) {
    if (!this.alive) return; const S = this.S, P = this.ctx.player; this.t += dt; this.busy -= dt; this.next -= dt; this.supp = Math.max(0, this.supp - dt * 0.3); this.dtN = dt; this.strafe = false; S.aim = 0; if (this.stun > 0) this.stun -= dt; if ((this.senseT -= dt) <= 0) { this.senseT = 0.4; this.dist = P ? P.pos.distanceTo(this.pos) : 999; }
    if (this.rising) this._rise(dt); else if (this.kneeT > 0) this._kneel(dt); else if (this.state === 'panic') this._panic(dt); else if (this.mode === 'stroll') this._stroll(); else this._life(dt);
    if (!this.alive || !this._suffer(dt)) return; S.weaponHold = 'none'; if (!this.rising && !(this.kneeT > 0)) this._move(dt);
    if (this.job?.kind === 'sell' && this.job.there && !this.path && this.partner == null && Math.abs(wrap(this.job.yaw - S.yaw)) > 0.2) this.yawWant = this.job.yaw;
  }
}

export default async function init(ctx) {
  const E = ctx.enemies, api = (ctx.civilians = { list: [], killed: 0, get alive() { return this.list.reduce((n, c) => n + (c.alive ? 1 : 0), 0); }, scare() {} }); if (!E?.houses || !ctx.sites?.plan || ctx.params?.get('civilians') === '0') return api;
  // The directors of the hostiles lend their clock, their paths and their houses; everything that counts men is replaced.
  const dir = Object.create(E, Object.fromEntries(Object.entries({
    list: api.list, squads: [], stalls: [], bad: new V3(), badT: -99, slots: 1, playerDown: false, gunModel: () => null, lookouts: () => 1, spreadAlarm() {}, alarmConvoy() {},
    onDown(f, cause) { const by = f.lastBy !== 'enemy' || cause === 'shot'; /* hostiles never hit them with bullets */ if (by) api.killed++; void cause; ctx.events.emit('civilian:down', { who: f, byPlayer: by }); for (const m of api.list) if (m.alive && m.pos.distanceTo(f.pos) < 45) dir.later(0.2 + m.rng() * 0.6, () => m.fright(1)); },
    calmAround: (p) => E.time - dir.badT > 14 && !(ctx.enemies.list.some((e) => e.alive && !['unaware', 'suspicious'].includes(e.state) && e.pos.distanceTo(p) < 70)),
  }).map(([k, value]) => [k, { value, writable: true, enumerable: true, configurable: true }])));
  const at = (x, z) => { const X = T.x + x, Z = T.z + z; return { x: X, y: ctx.solids.floorAt(X, Z, T.h + 0.4), z: Z }; };
  const sell = !DESERT ? ctx.sites.plan.filter((c) => c.floorY == null /* nobody trades in the Market Hall any more */).flatMap((c) => c.props.filter((p) => p.t === 'stall').map((p) => [c.wx(p.x, p.z) - T.x, c.wz(p.x, p.z) - T.z, c.yaw + p.yaw, 0.8])).sort((a, b) => Math.hypot(a[0], a[1]) - Math.hypot(b[0], b[1])) : SELL.map(([x, z, f, b]) => [x, z, f * Math.PI / 2, b]);
  for (const [x, z, yaw, back] of sell) { const fx = Math.sin(yaw), fz = Math.cos(yaw), s = { ...at(x - fx * back, z - fz * back), yaw, front: [], seller: null }; for (const u of [-0.7, 0, 0.7]) { let p = at(x + fx * 0.95 + fz * u, z + fz * 0.95 - fx * u); if (ctx.nav && !ctx.nav.free(p.x, p.z)) { const n = ctx.nav.nearestFree?.(p.x + fx * 0.3, p.z + fz * 0.3, 0.9); if (n) p = at(n.x - T.x, n.z - T.z); } if (!ctx.nav || ctx.nav.free(p.x, p.z)) s.front.push({ ...p, yaw: yaw + Math.PI, user: null }); } if (s.front.length) dir.stalls.push(s); }
  const small = ctx.settings.phone || ctx.settings.quality === 'low', sellers = Math.min(small ? 6 : 99, dir.stalls.length), walkers = (small ? 15 : 24) - sellers, sq = new Squad(dir, 'people', new V3(T.x, T.h, T.z), 60); dir.squads.push(sq); let id = 0;
  const add = (o) => { const f = new Civilian(dir, 500 + id, { ...o, squad: sq, site: o.site || HOME, arm: 'ak', look: LOOKS[id % LOOKS.length] }); id++; sq.members.push(f); api.list.push(f); ctx.hit.add(f.hittable); return f; };
  for (let i = 0; i < sellers; i++) { const s = dir.stalls[i]; s.seller = add({ stall: s, pos: new V3(s.x, s.y, s.z), yaw: s.yaw }); }
  for (let i = 0; i < walkers; i++) { const s = dir.stalls[(i * 3 + 1) % dir.stalls.length], c = s.front[(i >> 1) % s.front.length], st = OUT[(i >> 1) % OUT.length], fr = ctx.nav?.nearestFree?.(T.x + st[0], T.z + st[1], 6), q = i % 2 ? c : fr ? at(fr.x - T.x, fr.z - T.z) : at(...st); add({ pos: new V3(q.x, q.y, q.z), yaw: q.yaw ?? i * 1.7 }); }
  // the other places have their people too, and somebody is always on the road between the two villages
  for (const [site, n, m] of JUNGLE ? [['terraces', 3, 5], ['gardens', 1, 2], ['burnt', 0, 1]] : CITY ? [['hall', 3, 5], ['hospital', 2, 4], ['schools', 1, 2], ['harbour', 1, 2]] : [['hamlet', 5, 8], ['farm', 2, 3], ['camp', 1, 2]]) { const s = SITES.find((q) => q.id === site), l = (ctx.sites.list?.find((x) => x.id === site)?.posts || []).filter((p) => p.kind === 'patrol' && !p.indoor); for (let i = 0; i < (small ? n : m); i++) { const p = l.length ? l[(i * 3 + 1) % l.length] : null, a = i * 2.2 + 0.7, f = ctx.nav?.nearestFree?.((p?.x ?? s.x + Math.cos(a) * s.r * 0.4) + Math.cos(a), (p?.z ?? s.z + Math.sin(a) * s.r * 0.4) + Math.sin(a), 8); if (f) add({ site, pos: new V3(f.x, ctx.solids.floorAt(f.x, f.z, heightAt(f.x, f.z) + 1), f.z), yaw: a }); } }
  dir.gates = (JUNGLE ? [[-112, -350], [-196, -204]] : CITY ? [[224, -84], [224, -205]] : [[-16, -486], [-76, -470]]).map(([x, z]) => { const f = ctx.nav?.nearestFree?.(x, z, 10) || { x, z }; return { x: f.x, z: f.z, y: heightAt(f.x, f.z) }; }); for (let i = 0; i < (small ? 1 : 3); i++) { const g = dir.gates[i % 2]; add({ travel: true, pos: new V3(g.x + i * 0.8, g.y, g.z + 0.6 * i), yaw: i % 2 ? 1.6 : -1.6 }); }

  const near = (p, r, sev, by) => { for (const f of api.list) { if (!f.alive) continue; const d = f.pos.distanceTo(p); if (d < r) dir.later(0.05 + d / 343 + f.rng() * 0.35, () => f.fright(sev)); } if (api.list.some((f) => f.alive && f.pos.distanceTo(p) < r)) { dir.bad.copy(p); dir.badT = E.time; } void by; };
  api.scare = near; const ev = ctx.events, reset = (all) => { dir.queue.length = 0; for (const s of dir.stalls) for (const c of s.front) c.user = null; for (const f of api.list) { f.blastT = -9; if (!all && f.alive && !f.bleed && !f.wounds) { f.hp = 100; f.lastBy = null; continue; } f.slumped = f.weaponStill = false; f.lastBy = null; f.reset(); } if (all) api.killed = 0; dir.badT = -99; };
  ev.on('weapon:fired', (e) => { if (e.pos) near(e.pos, e.shooter === 'player' ? 190 : 150, 1); }); ev.on('enemy:fired', (e) => { if (e.pos) near(e.pos, 110, 0.8); }); ev.on('bullet:impact', (e) => { const p = e.hit?.point; if (p) near(p, 38, 1); });
  ev.on('explosion', (e) => near(e.pos, 260, 1)); ev.on('physics:blast', (e) => { const c = e.pos || e.center; if (!c) return; for (const f of api.list) { if (f.pos.distanceTo(c) > 60) continue; f.lastBy = e.shooter?.isFighter ? 'enemy' : 'player'; if (f.lastBy === 'enemy') { f.fright(1); continue; } f.blast({ ...e, pos: c }); } });
  ev.on('mission:reset', () => reset(true)); ev.on('wave:start', () => reset(false));
  // nobody walks through anybody: people make room for the player and for the armed men, and he cannot walk through them
  let turn = 0; function apart(dt) {
    const P = ctx.player, L = api.list; turn = (turn + 1) % 4; for (let i = 0; i < L.length; i++) { const f = L[i]; if (!f.alive || f.rising || f.ragdoll) continue; const p = f.pos;
      if (P && !P.dead && Math.abs(P.pos.y - p.y) < 1.4) { const dx = P.pos.x - p.x, dz = P.pos.z - p.z, d2 = dx * dx + dz * dz; if (d2 < 0.36) { const d = Math.sqrt(d2) || 0.01, m = 0.6 - d, ux = d > 0.02 ? dx / d : 1, uz = d > 0.02 ? dz / d : 0, room = !f.job?.stall && dir.canStep(p, p.x - ux * m * 0.6, p.z - uz * m * 0.6) ? 0.6 : 0; p.x -= ux * m * room; p.z -= uz * m * room; P.pos.x += ux * m * (1 - room); P.pos.z += uz * m * (1 - room); } }
      if (i % 4 !== turn) continue; for (const e of ctx.enemies.list) { if (!e.alive || e.seat) continue; const dx = p.x - e.pos.x, dz = p.z - e.pos.z, d2 = dx * dx + dz * dz; if (d2 > 0.3 || Math.abs(e.pos.y - p.y) > 1) continue; const d = Math.sqrt(d2) || 0.01, m = Math.min(0.55 - d, dt * 5), ux = d > 0.02 ? dx / d : 1, uz = d > 0.02 ? dz / d : 0; if (dir.canStep(p, p.x + ux * m, p.z + uz * m)) { p.x += ux * m; p.z += uz * m; } else if (dir.canStep(p, p.x + uz * m, p.z - ux * m)) { p.x += uz * m; p.z -= ux * m; } } }
  }
  return Object.assign(api, { dir, update(dt) { dir.slots = 1; if (ctx.enemies.time < 1) for (const f of api.list) f.talkT = 0; for (const f of api.list) f.update(dt); apart(dt); }, lateUpdate(dt) { for (const f of api.list) f.lateUpdate(dt); } });
}
