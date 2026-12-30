/*
 Fighting in and around houses. The Siege watches one thing: do they believe the player is inside a house? Then one or two men go in room by room (a grenade
 first if somebody has one), the others take places that watch his doors and windows. Also here: running from grenades, fires and burning trucks.
*/
import * as THREE from 'three';
import { AMMO } from '../core/ammo.js';
import { clamp } from '../core/noise.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3();

export class Siege {
  constructor(dir) { this.dir = dir; this.reset(); }
  reset() { this.h = null; this.t = 0; this.since = 0; this.team = []; this.nade = null; this.nadeT = -99; this.lastTeam = -99; this.boomT = -99; this.n = 0; }
  /** Best thing anybody nearby knows: {pos, err, t} */
  best() { let b = null; for (const s of this.dir.squads) { const k = s.known; if (!k || !s.alive()) continue; if (!b || k.err + (this.dir.time - k.t) * 0.6 < b.err + (this.dir.time - b.t) * 0.6) b = k; } return b; }
  update(dt) {
    const D = this.dir; this.since += dt; if ((this.t -= dt) > 0) return; this.t = 0.4; const k = D.houses && !D.playerDown ? this.best() : null, w = k && k.err < 9 && D.time - k.t < 45 ? D.houses.at(k.pos, 0.2) : null;
    if (!w) { if (this.h && ++this.out > 7) { this.h = null; this.team.length = 0; } return; } this.out = 0; this.k = k; if (this.h !== w.h) { this.h = w.h; this.since = 0; this.team.length = 0; this.n = 0; this.lastTeam = D.time - 9; for (const f of D.list) f.watchN = undefined; } this.lv = w.lv;
    this.team = this.team.filter((f) => f.alive && f.mode === 'raid'); if (this.team.length || D.time - this.lastTeam < 11 || this.since < 5) return;
    const c = []; for (const f of D.list) { if (!f.alive || f.seat || f.rising || f.wounds > 1 || f.legs || f.crawl || f.unarmed || f.S.hurt || f.arm === 'dmr' || f.arm === 'rpg' || f.state === 'unaware' || f.state === 'suspicious' || f.gun || f.mode === 'travel' || f.mode === 'flee') continue; const d = f.pos.distanceTo(w.h.pos); if (d > 60 || (f.pos.y - D.tac.height(f.pos.x, f.pos.z) > 2 && this.since < 25)) continue; c.push([d - 30 * f.traits.courage - (f.arm === 'smg' ? 12 : 0) + (f.frags ? -6 : 0), f]); } if (!c.length || (c.length < 2 && this.since < 18)) return;
    c.sort((a, b) => a[0] - b[0]); this.lastTeam = D.time; this.n++; const door = this.pickDoor(c[0][1]); if (!door) return; this.team = c.slice(0, c.length >= 4 ? 2 : 1).map((x) => x[1]); this.team.forEach((f, i) => f._raidStart(this, door, i));
  }
  pickDoor(f) { let b = null, s = 1e9; for (const d of this.h.exits) { const q = Math.hypot(d.out.x - f.pos.x, d.out.z - f.pos.z) + this.dir.rng() * 10; if (q < s) { s = q; b = d; } } return b; }
  /** Something of the house for f to keep an eye on: doors first, then windows; spread over the men. */
  watchPoint(f) { const h = this.h; if (!h) return null; const o = [...h.exits, ...h.wins.filter((w) => w.lv === this.lv)]; if (!o.length) return null; if (f.watchN == null) { const cnt = o.map((_, i) => this.dir.list.reduce((n, m) => n + (m.alive && m !== f && m.watchN === i ? 1 : 0), 0) * 30); let b = 0, s = 1e9; o.forEach((q, i) => { const v = cnt[i] + (q.kind === 'window' ? 12 : 0) + Math.hypot(q.out.x - f.pos.x, q.out.z - f.pos.z) * 0.5; if (v < s) { s = v; b = i; } }); f.watchN = b; } return o[f.watchN % o.length]; }
}

export const Assault = {
  // ------------------------------------------------------------------ entering a house
  _raidStart(sg, door, i) { this._endJob(); this.raid = { sg, h: sg.h, door, i, st: 'go', t: 0, side: i % 2 ? -1 : 1, rooms: null }; this.mode = 'raid'; this.state = 'alert'; this.path = null; this.spot = null; this.S.aim = 0; this.S.stance = 'stand'; this.S.weaponHold = 'ready'; if (i === 0) this.shout(true); },
  _raidStop(hide) { this.raid = null; this.aimPt = null; this.S.aim = 0; if (hide) this._plan(hide); else { this.state = 'search'; this.mode = 'hunt'; this.huntT = 0; this.wait = 0; } },
  /** Straight at him, or a point ahead on the way at chest height. */
  _raidLook(far) { const p = this.path?.[0]; if (this.sees) { this.aimPt = null; return this._estimate(); } const q = (this.rp ||= new V3()); if (far) q.copy(far); else if (p) { const n = this.path[1] && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 1.3 ? this.path[1] : p; const dx = n.x - this.pos.x, dz = n.z - this.pos.z, l = Math.hypot(dx, dz) || 1; q.set(this.pos.x + dx / l * 4, this.pos.y + 1.35, this.pos.z + dz / l * 4); } else return this.aimPt || null; if (!this.aimPt) this.aimPt = q.clone(); else this.aimPt.lerp(q, 0.12); return this.aimPt; },
  _raid(dt) {
    const R = this.raid, S = this.S, D = this.dir, r = this.rng, d = R.door, k = this.squad.known || R.sg.k; R.t += dt; if (D.playerDown) { this.raid = null; this.mode = 'stood'; return; } S.weaponHold = 'ready'; this.strafe = false;
    if (this.sees && this.dist < 60) { // contact: never from inside a doorway, step through or back out of it
      this.aimPt = null; const e = this._estimate(); if (this.path && !R.step) this.path = null; if (!this.path) { R.step = false; const g = (this.doorT = (this.doorT || 0) - dt) < 0 ? this.dir.houses.inDoor(this.pos) : null; if (g) { this.doorT = 1.2; const s0 = (e.x - g.x) * g.nx + (e.z - g.z) * g.nz > 0 ? 1 : -1; for (const [n, t] of [[s0, 0.75], [s0, -0.75], [s0, 0], [-s0, 0.8], [-s0, -0.8]]) { const x = g.x + g.nx * n * 0.95 + g.nz * t, z = g.z + g.nz * n * 0.95 - g.nx * t; if (this.dir.canStep(this.pos, x, z)) { this.path = [{ x, z, n: 1 }]; this.pace = 'side'; R.step = true; break; } } } } S.look = e; S.aim = this.busy > 0 ? 0 : 1; S.weaponHold = 'shoulder'; this.yawWant = Math.atan2(e.x - this.pos.x, e.z - this.pos.z); this.strafe = true; this.state = 'suppress'; this._shoot(dt, e); R.lost = 0; if (R.shots !== this.shots) { R.shots = this.shots; R.quiet = 0; } else if (!this.reloading && (R.quiet += dt) > 7) return this._raidStop(); /* sees him but cannot shoot from here: try another way */ if (this.mag <= 0 && !this.reloading) this._reload(); if (this.supp > 0.85 && this.traits.courage < 0.55) this._raidStop(1); return; }
    if (R.lost != null && (R.lost += dt) < 0.9) { S.aim = 1; return; } if (R.st !== 'go' && R.st !== 'stack' && this.reloading) { S.aim = 0; return; } if (this.mag < 6 && !this.reloading && this.W.mag > 10) this._reload();
    const side = R.side * (d.w / 2 + 0.42), sx = d.x + d.nz * side + d.nx * 0.62, sz = d.z - d.nx * side + d.nz * 0.62;
    switch (R.st) {
      case 'go': { this.pace = Math.hypot(sx - this.pos.x, sz - this.pos.z) > 9 ? 'run' : 'jog'; S.look = null; S.aim = 0; if (this.path) { if (R.t > 40) this._raidStop(1); return; } if (Math.hypot(sx - this.pos.x, sz - this.pos.z) < 0.45) { R.st = 'stack'; R.t = 0; return; } if ((R.try = (R.try || 0) + 1) > 4) return this._raidStop(1); this.path = D.path(this.pos, { x: sx, y: this.pos.y, z: sz }); this.stuck = 0; return; }
      case 'stack': { // back to the wall beside the door
        S.stance = 'crouch'; this.yawWant = Math.atan2(-d.nz * R.side, d.nx * R.side); S.look = (R.l ||= new V3()).set(d.x - d.nx, this.pos.y + 1.3, d.z - d.nz); const mate = R.sg.team.find((m) => m !== this && m.alive && m.raid && m.raid.st === 'go'); if (R.i === 1 && R.sg.team[0]?.raid && (R.sg.team[0].raid.st === 'stack' || R.sg.team[0].raid.st === 'nade' || R.sg.team[0].raid.st === 'go') && R.t < 14) return;
        if (R.t < 1.1 || (mate && R.t < 5)) return; if (R.sg.boomT > D.time - 4.4) return; // his grenade is still in there
        if (R.i === 0 && !R.thrown && D.time - R.sg.nadeT > 12) { const m = this.frags > 0 ? this : null; if (m) { R.thrown = 1; R.st = 'nade'; R.t = 0; this.frags--; R.sg.nadeT = D.time; const at = _a.set(d.x - d.nx * 2.2, d.y - 0.5, d.z - d.nz * 2.2).clone(); this.yawWant = Math.atan2(at.x - this.pos.x, at.z - this.pos.z); S.stance = 'stand'; this.path = [{ x: d.x + d.nx * 1.3 + d.nz * side * 0.62, z: d.z + d.nz * 1.3 - d.nx * side * 0.62, n: 1 }]; this.pace = 'side'; R.at = at; return; } }
        R.st = 'in'; R.t = 0; S.stance = 'stand'; R.rooms = this._roomOrder(R); return; }
      case 'nade': { this.strafe = true; this.yawWant = Math.atan2(R.at.x - this.pos.x, R.at.z - this.pos.z); if (this.path && R.t < 1.6) return; this.path = null; if (!R.act) { R.act = 1; this._toss(R.at, 0.55); R.sg.boomT = D.time + 3.9; } if (R.t > 2.4) { R.st = 'go'; R.try = 0; } return; }
      case 'in': { // room after room, muzzle first
        S.stance = 'stand'; this.pace = 'sneak'; S.aim = 1; S.weaponHold = 'shoulder'; this.state = 'search'; if (this.path) { const e = this._raidLook(); if (e) { S.look = e; this.yawWant = Math.atan2(e.x - this.pos.x, e.z - this.pos.z); this.strafe = Math.abs(Math.sin((this.yawWant - S.yaw) / 2)) < 0.6; } return; }
        if (R.scan > 0) { R.scan -= dt; const a = R.a0 + Math.sin((1.5 - R.scan) * 2.6) * 1.1, e = this._raidLook(_a.set(this.pos.x + Math.sin(a) * 4, this.pos.y + 1.3, this.pos.z + Math.cos(a) * 4)); if (e) { S.look = e; this.yawWant = a; } return; }
        const n = R.rooms?.shift(); if (!n || R.t > 60) { if (k && D.houses.at(k.pos)?.h === R.h) k.err = Math.min(70, k.err + 24); this.shout(false); return this._raidStop(); } R.scan = 1.5; R.a0 = Math.atan2(n.x - this.pos.x, n.z - this.pos.z); this.path = D.path(this.pos, n); this.stuck = 0; return; }
    }
  },
  /** Rooms from the door inward, his believed room weighing in; upper floor last. Points are pulled off the middle so furniture does not matter. */
  _roomOrder(R) { const h = R.h, D = this.dir, k = R.sg.k, l = h.rooms.map((q) => ({ x: q.x, z: q.z, y: h.c.y + h.st[q.lv].y, s: Math.hypot(q.x - R.door.x, q.z - R.door.z) + q.lv * 20 - (R.i ? 0 : 0) })); l.sort((a, b) => a.s - b.s); if (R.i && l.length > 1) l.push(l.shift()); if (h.st.length > 1 && R.sg.lv > 0 && k) { const q = { x: k.pos.x, y: h.c.y + h.st[R.sg.lv].y, z: k.pos.z, s: 0 }; l.unshift(q); } void D; return l; },
  // ------------------------------------------------------------------ grenades
  /** Arc from the hand to `at`; flat = seconds of flight for short throws through openings. */
  _toss(at, flat) { const C = this.ctx.combat, th = C?.throwGrenade || C?.explosives?.throwFrag?.bind(C.explosives); if (!th) return false; this.dir.grenadeT = this.dir.time; this.shout(false); this.animator.play('throwGrenade', { at, onRelease: (p) => { if (!this.alive) return; const dx = at.x - p.x, dz = at.z - p.z, h = Math.hypot(dx, dz), t = flat ? clamp(h / 9, 0.28, 1.2) : clamp(h / 11, 0.7, 1.7), vel = new V3(dx / t, clamp((at.y - p.y + 0.5 * 9.81 * t * t) / t, -3, 13), dz / t); vel.clampLength(0, AMMO.frag.v * 1.15); th.call(C, { pos: p.clone(), vel, shooter: this, fuse: AMMO.frag.fuse }); } }); return true; },
  /** Opening of the besieged house he could throw through from where he stands, or null. */
  _opening() { const sg = this.dir.siege, h = sg.h; if (!h || !sg.k) return null; let b = null, bs = 1e9; for (const o of [...h.wins, ...h.doors]) { if (o.lv !== sg.lv || o.kind === 'breach') continue; const dx = this.pos.x - o.x, dz = this.pos.z - o.z, d = Math.hypot(dx, dz); if (d < 3.5 || d > 15 || (dx * o.nx + dz * o.nz) / d < 0.72 || o.y - this.pos.y > 2.4) continue; const s = d + Math.hypot(sg.k.pos.x - o.x, sg.k.pos.z - o.z) * 1.6; if (s < bs) { _a.set(this.pos.x, this.pos.y + 1.7, this.pos.z); _b.set(o.x + o.nx * 0.4, o.y + 0.1, o.z + o.nz * 0.4); if (this.dir.tac.sees(_a, _b)) { bs = s; b = o; } } } return b; },
  _maybeGrenade(dt, e) {
    const k = this.squad.known, D = this.dir, sg = D.siege; if (!this.frags || !k || D.playerDown) return false; const d = e.distanceTo(this.pos); this.campT = !this.sees && k.err < 9 && d < 30 && d > 6 ? this.campT + dt : 0; if (this.campT < 3 || D.time - D.grenadeT < 14 || this.rng() > dt * 0.8) return false; const r = this.rng, inside = sg.h && D.houses.at(k.pos)?.h === sg.h; let at, flat = 0;
    if (inside) { if (sg.team.some((m) => m.alive && m.raid?.st === 'in')) return false; const o = this._opening(); if (!o) return false; at = new V3(o.x - o.nx * 0.5 + r.gauss() * 0.13, o.y + (o.kind === 'window' ? 0.12 : 0), o.z - o.nz * 0.5 + r.gauss() * 0.13); flat = 1; sg.nadeT = D.time; sg.boomT = D.time + 4; } else { if (d < 9) return false; at = e.clone(); at.x += r.gauss() * 1.6; at.z += r.gauss() * 1.6; at.y -= 0.6; for (const m of D.list) if (m.alive && m.pos.distanceTo(at) < 7) return false; }
    this.campT = 0; this.frags--; this.busy = 1.5; this.S.stance = 'stand'; this.yawWant = Math.atan2(at.x - this.pos.x, at.z - this.pos.z); this._toss(at, flat); return true;
  },
  // ------------------------------------------------------------------ get out of there
  /** Anything about to kill him here? Called a few times a second. */
  _danger(dt) {
    if (this.seat || this.rising || this.gun || this.mode === 'travel' || this.mode === 'flee' || (this.stun || 0) > 0.5) return false; let hz = null, bd = 1e9; for (const h of this.dir.hazards) { const d = Math.hypot(h.pos.x - this.pos.x, h.pos.z - this.pos.z); if (Math.abs(h.pos.y - this.pos.y) > 2.6 || d > h.r || d > bd) continue; if (h.frag) { _a.set(this.pos.x, this.pos.y + 1.4, this.pos.z); if ((d > 3.5 || (this.raid && h.own)) && !this.dir.tac.sees(_a, _b.copy(h.pos).setY(h.pos.y + 0.12))) continue; } bd = d; hz = h; }
    if (!hz) { this.dread = 0; return false; } this.dread = (this.dread || 0) + dt; if (this.dread < this.traits.react * 0.7 + 0.25) return false; this.dread = 0; return this._flee(hz);
  },
  _flee(hz) {
    const H = this.dir.houses, r = this.rng, P = this.pos, w = H?.at(P), c = []; this._endJob(); if (this.raid && this.raid.st === 'in') this.raid = null; if (w) { for (const d of w.h.exits) c.push({ x: d.out.x + d.nx * 2.2 + d.nz * r.range(-2, 2), y: w.h.c.y, z: d.out.z + d.nz * 2.2 - d.nx * r.range(-2, 2) }); for (const q of w.h.rooms) if (q.lv === w.lv) c.push({ x: q.x, y: P.y, z: q.z }); }
    if (!w || w.lv === 0) for (let k = 0; k < 9; k++) { const a = Math.atan2(P.x - hz.pos.x, P.z - hz.pos.z) + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.45, d = hz.r * 0.9 + 1.5, x = P.x + Math.sin(a) * d, z = P.z + Math.cos(a) * d; if (this.ctx.nav?.free(x, z)) c.push({ x, y: this.dir.tac.floor(x, z, P.y + 1), z }); }
    let b = null, bs = 1e9; for (const q of c) { _a.set(q.x, q.y + 0.6, q.z); _b.copy(hz.pos).setY(hz.pos.y + 0.4); const dh = Math.hypot(q.x - hz.pos.x, q.z - hz.pos.z), s = Math.hypot(q.x - P.x, q.z - P.z) + (dh < hz.r ? (hz.r - dh) * 4 : 0) + (this.dir.tac.sees(_b, _a) ? 7 : 0) + (Math.hypot(P.x - hz.pos.x, P.z - hz.pos.z) > 1.2 && ((q.x - P.x) * (hz.pos.x - P.x) + (q.z - P.z) * (hz.pos.z - P.z)) > 0 ? 6 : 0) + r() * 2; if (s < bs) { bs = s; b = q; } }
    this.path = b ? this.dir.path(P, b) : null; if (!this.path) { this.S.stance = 'prone'; this.animator.play('throwDown'); this.busy = 1.2; return true; } if (this.spot?.post) this.spot.post.hot = this.dir.time + 20; this.spot = null; this.mode = 'flee'; this.pace = 'run'; this.stuck = 0; this.fleeT = 0; this.hz = hz; this.S.stance = 'stand'; this.S.aim = 0; this.S.look = null; this.S.weaponHold = 'ready'; if (this.state === 'unaware' || this.state === 'suspicious') { this.state = 'alert'; this.squad.alarm(this); } if (r() < 0.6) this.shout(false); return true;
  },
  _fleeing(dt) {
    const S = this.S, h = this.hz; if (this.mode !== 'flee' || !h) return; /* nowhere to run to: he has thrown himself down where he was */ this.fleeT += dt; if (h.frag && h.t < 0.35 && Math.hypot(h.pos.x - this.pos.x, h.pos.z - this.pos.z) < 11 && !this.dove) { this.dove = true; this.path = null; S.stance = 'prone'; this.animator.play('throwDown'); }
    if (this.path && this.fleeT < 5) return; const live = this.dir.hazards.includes(h); if (live && h.frag) { if (!this.dove) S.stance = 'crouch'; return; } if (this.dove && (this.fleeW = (this.fleeW || 0) + dt) < 1.2) return; this.dove = false; this.fleeW = 0; S.stance = 'stand'; this._plan(0.8);
  },
};
void _c;
