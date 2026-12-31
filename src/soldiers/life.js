/*
 Peaceful hours. A man who has noticed nothing always has a small job: stand at a window, keep watch on a roof, sit on a bench, smoke at a wall, talk to a
 friend, walk the street. When it is done he picks another one, so people go in and out of doors all day.
   job = {kind: 'post'|'sit'|'lean'|'walk', x, z, y, yaw, post?, seat?, until, there}
*/
import * as THREE from 'three';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const TIME = { window: [16, 42], roof: [22, 55], tower: [30, 70], door: [9, 20], wall: [14, 30], sit: [24, 55], lean: [16, 36] };

export const Life = {
  /** Which site he lives in; convoy men who went for a walk borrow one. */
  _home() { return this.lifeSite || this.o.site || null; },
  /** Start or go on with everyday life. first = he already stands at his post. */
  _live(first) {
    const r = this.rng; this.mode = 'life'; this.path = null; this.S.look = null; if (first && this.post?.h !== undefined && this.post.kind !== 'patrol') { this.job = { kind: 'post', post: this.post, x: this.pos.x, y: this.pos.y, z: this.pos.z, yaw: this.S.yaw, there: true, until: r.range(8, TIME[this.post.kind]?.[1] || 30) }; this.post.occupant = this; } else this.job = null;
  },
  _endJob() { const j = this.job; this.job = null; if (!j) return; if (j.post?.occupant === this) j.post.occupant = null; if (j.seat?.user === this) j.seat.user = null; this.animator.stop('smoke'); this.animator.stop('lean'); if (this.S.stance === 'bench') this.S.stance = 'stand'; this.S.lean = 0; },
  _pickJob() {
    const H = this.dir.houses, r = this.rng, site = this._home(), P = this.pos, own = this.o.post, round = this.o.round; if (!H) return null; if (!this.lifeSite && round?.length > 1 && (own?.kind === 'patrol' && !site ? true : r() < (site ? 0.22 : 0.45))) return { kind: 'walk', way: r() < 0.5 ? [...round] : [...round].reverse(), i: -1, x: P.x, y: P.y, z: P.z }; /* his own round (deploy.js) */ if (!site) return own && own.kind !== 'patrol' ? { kind: 'post', post: own, x: own.x, y: own.y, z: own.z, yaw: own.yaw } : null; const near = (l, f) => { let best = null, bs = 1e9; for (const x of l) { if (x.site !== site || !f(x)) continue; const d = Math.hypot(x.x - P.x, x.z - P.z); if (d < 1.5) continue; const s = d + r() * 34; if (s < bs) { bs = s; best = x; } } return best; };
    const watch = site === 'watchpost' || site === 'checkpoint', hi = this.dir.lookouts(site), u = hi < 1 ? 0.30 : r(); // somebody always keeps a lookout
    const post = (k) => near(H.posts, (p) => k.includes(p.kind) && p.reach && !p.occupant), go = (p) => p && { kind: 'post', post: p, x: p.x, y: p.y, z: p.z, yaw: p.yaw };
    if (u < 0.24) { const j = go(post(['window'])); if (j) return j; } if (u < (watch ? 0.75 : 0.42)) { const j = go(post(['roof', 'tower'])); if (j) return j; } if (u < 0.50) { const j = go(post(['door', 'wall'])); if (j) return j; }
    if (u < 0.68) { const s = near(H.seats, (x) => !x.user && x.ref && !H.gone(x)); if (s) return { kind: 'sit', seat: s, x: s.x, y: s.y, z: s.z, yaw: s.yaw }; }
    if (u < 0.80) { const j = this._wallSpot(site); if (j) return j; }
    const l = this.dir.patrolPosts(this); if (!l.length) return null; const way = []; let k = r.int(0, l.length - 1); const n = Math.min(l.length, r.int(2, 4)), st = r() < 0.5 ? 1 : l.length - 1; for (let i = 0; i < n; i++) { way.push(l[k]); k = (k + st) % l.length; } return { kind: 'walk', way, i: -1, x: P.x, y: P.y, z: P.z };
  },
  /** A place with a wall behind the back, a step off the street. */
  _wallSpot(site) {
    const H = this.dir.houses, r = this.rng, l = H.list.filter((h) => h.site === site && h.wins.length); if (!l.length) return null; for (let k = 0; k < 5; k++) { const h = l[r.int(0, l.length - 1)], o = [...h.wins, ...h.doors].filter((w) => w.lv === 0 && w.kind !== 'gap'), w = o[r.int(0, Math.max(0, o.length - 1))]; if (!w) continue; const sd = (r() < 0.5 ? 1 : -1) * (w.w / 2 + 0.75), x = w.x + w.nz * sd + w.nx * 0.52, z = w.z - w.nx * sd + w.nz * 0.52; if (!h.st[0].free(x, z)) continue; _a.set(x, h.c.y + 1.2, z); _b.set(-w.nx, 0, -w.nz); const c = this.ctx.solids.raycast(_a, _b, 0.7, false)[0]; if (!c || c.t < 0.2) continue; if (this.dir.list.some((f) => f !== this && f.alive && f.job && Math.hypot(f.job.x - x, f.job.z - z) < 1)) continue; const g = c.t - 0.24; return { kind: 'lean', x: x - w.nx * g, y: h.c.y, z: z - w.nz * g, yaw: Math.atan2(w.nx, w.nz) }; } return null;
  },
  _life(dt) {
    const S = this.S, r = this.rng, A = this.animator; let j = this.job; if (this.partner) return this._post(dt); if (!j) { if (this.next > 0) return; if (!this.dir.slot()) return; j = this.job = this._pickJob(); if (!j) { this.next = r.range(3, 8); return; } j.there = false; j.tries = 0; if (j.post) j.post.occupant = this; if (j.seat) j.seat.user = this; S.weaponHold = r() < 0.7 ? 'low' : 'ready'; }
    if (this.path) return;
    if (j.kind === 'walk') { j.wait = (j.wait ?? 0) - dt; if (j.wait > 0) { this._idle(dt); return; } if (++j.i >= j.way.length) { this._endJob(); this.next = r.range(0.5, 3); return; } const p = j.way[j.i]; this.path = this.dir.path(this.pos, p); this.pace = 'walk'; this.stuck = 0; j.wait = r.range(1, 6); return; }
    if (!j.there) { const d = Math.hypot(j.x - this.pos.x, j.z - this.pos.z), dy = Math.abs(j.y - this.pos.y); if (d > 0.3 || dy > 0.6) { if (j.tries++ > 3 || !this.dir.slot()) { if (j.tries > 3) { this._endJob(); this.next = 1; } return; } this.path = this.dir.path(this.pos, j); this.pace = 'walk'; this.stuck = 0; return; }
      j.there = true; const T = TIME[j.kind === 'post' ? j.post.kind : j.kind] || [12, 30]; j.until = r.range(T[0], T[1]); this.yawWant = j.yaw; this.next = r.range(1, 4); j.t = 0; }
    j.t = (j.t || 0) + dt; const off = Math.abs(wrap(j.yaw - S.yaw)); if (off > 0.12) this.yawWant = j.yaw;
    if (j.kind === 'sit' && off < 0.3 && S.stance !== 'bench') { S.stance = 'bench'; S.sitH = j.seat.h; S.sitB = j.seat.back; S.weaponHold = r() < 0.5 ? 'low' : 'sling'; } if (j.kind === 'lean' && off < 0.25 && !j.set) { j.set = 1; A.play('lean'); if (r() < 0.7) { S.weaponHold = 'sling'; this.dir.later(0.8, () => this.alive && this.job === j && A.play('smoke', { dur: j.until - 2, onPuff: (p) => this._puff(p) })); } }
    j.until -= dt; if (j.until < 0) { this._endJob(); S.look = null; this.next = r.range(0.6, 2.5); return; } this._idle(dt);
  },
  _puff(p) { const y = this.S.yaw; this.ctx.fx?.dust?.({ pos: p, vel: _b.set(Math.sin(y) * 0.35, 0.25, Math.cos(y) * 0.35).clone(), size: 0.16, amount: 0.12 }); },
  /** Little movements while a job goes on. */
  _idle() {
    if (this.next > 0) return; const S = this.S, r = this.rng, A = this.animator, x = r(), j = this.job, busy = A.playing('smoke'), seated = S.stance === 'bench'; this.next = r.range(3.5, 9); if (!seated && j?.kind !== 'lean' && x < 0.22) { const m = this.dir.partnerFor(this); if (m && m.pos.distanceTo(this.pos) < 5 && Math.abs(m.pos.y - this.pos.y) < 0.6) { this.partner = m; m.partner = this; return; } }
    const mate = seated || j?.kind === 'lean' ? this.squad.members.find((m) => m !== this && m.alive && m.state === 'unaware' && !m.seat && !m.path && m.pos.distanceTo(this.pos) < 4) : null; if (mate && x < 0.5) { this.dir.chat(this, mate, r.range(2.5, 5)); this.next += 3; return; }
    if (x < 0.42) A.play('lookAround', { amp: seated ? 0.7 : 1 }); else if (x < 0.55 && !busy && !seated) A.play('shade'); else if (x < 0.68 && !busy) A.play('adjust'); else if (x < 0.76 && !busy && !seated && j?.kind !== 'lean') { S.weaponHold = 'sling'; this.dir.later(0.6, () => this.alive && this.state === 'unaware' && !this.path && A.play('stretch')); this.dir.later(4.4, () => this.alive && this.state === 'unaware' && (S.weaponHold = 'low')); } else if (x < 0.9) { const y = S.yaw + r.range(-0.9, 0.9); S.look = this.look.copy(this.eye).add(_a.set(Math.sin(y), -0.05, Math.cos(y)).multiplyScalar(40)); } else S.look = null;
  },
};
