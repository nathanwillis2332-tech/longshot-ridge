// Time over a line. Plain JavaScript without the scene, so that node can check it (tools/tests/net/flow.test.mjs).
// Everything the other machine sends carries that machine's clock. What is heard is not shown at once but a little later, as much later as the line is uneven: then there is nearly always a next place to walk to.
//   Playhead   at which moment of the other one's clock are we looking?    Track   where was one body at that moment?
/** How often places are sent (seconds). */
export const STEP = 0.1;
const TICK = 4, WRAP = 32768, OVER = 0.25, TAU = 0.15, MOST = 0.45;
/** 15 bits of a clock in milliseconds, for packets of 16 bit numbers: a number that grows, and the time. */
export const stampOf = (ms) => Math.floor(ms / TICK) % WRAP;
export class Playhead {
  constructor() { this.D = new Float64Array(64); this.N = new Float64Array(64); this.late = new Float32Array(48); this.sort = new Float32Array(48); this.clear(); }
  clear() { this.i = this.n = 0; this.li = this.ln = 0; this.ref = null; this.t = null; this.newest = -1e12; this.base = 0; this.buf = STEP + 0.05; this.want = this.buf; this.rate = 1; this.wall = null; this.oddT = null; }
  /** The whole time (seconds) behind a 15 bit stamp: the one nearest to what was heard last. Without anything to go by the two clocks are taken for the same. */
  open(stamp, now) { const s = (stamp & 32767) * TICK, all = WRAP * TICK, r = this.ref ?? now * 1000; return (s + Math.round((r - s) / all) * all) / 1000; }
  /** Something stamped t (seconds of the other clock) has come in. even: it tells how even the line is (places do; what is sent again after a loss does not). */
  hear(t, now, even = true) {
    if (this.ref != null && Math.abs(t * 1000 - this.ref) > 30000) this.clear(); this.ref = Math.max(this.ref ?? -1e15, t * 1000); const d = now - t; if (!this.n || d < this.base) this.base = d;
    if (d - this.base > 0.5) { /* a gap has ended, or the way has become longer for good: only when it stays so */ this.oddT ??= now; if (now - this.oddT > 0.7) { this.n = 0; this.base = d; this.oddT = null; } } else this.oddT = null;
    this.D[this.i] = d; this.N[this.i] = now; this.i = (this.i + 1) % 64; this.n = Math.min(64, this.n + 1); let b = d; for (let k = 0; k < this.n; k++) if (now - this.N[k] < 3 && this.D[k] < b) b = this.D[k]; this.base = b;
    if (!even) return; if (t > this.newest) this.newest = t; const l = d - b; if (l > 0.5) return; this.late[this.li] = l; this.li = (this.li + 1) % 48; this.ln = Math.min(48, this.ln + 1); const S = this.sort.subarray(0, this.ln); S.set(this.late.subarray(0, this.ln)); S.sort(); this.want = Math.min(MOST, STEP + 0.02 + S[Math.floor((this.ln - 1) * 0.94)]);
  }
  /** When was it sent, on our own clock (as if the line were always as quick as it can be)? Never later than now. */
  when(t, now) { return this.n ? Math.min(now, t + this.base) : now; }
  /** Once a picture. Goes on evenly, a little quicker or slower to stay where it should be; after a gap it runs up to two and a half times as fast until it has caught up. */
  advance(now) {
    const el = this.wall == null ? 0 : Math.max(0, Math.min(0.25, now - this.wall)); this.wall = now; if (!this.n || this.newest < -1e11) return this.t; this.buf += Math.max(-0.05 * el, Math.min(0.12 * el, this.want - this.buf)); const goal = now - this.base - this.buf, cap = this.newest + OVER + 0.05;
    if (this.t == null || Math.abs(goal - this.t) > 3) { this.t = Math.min(goal, cap); return this.t; } const err = goal - this.t - el; this.rate = 1 + Math.max(-0.4, Math.min(1.5, err * 1.6)); this.t = Math.max(this.t, Math.min(cap, this.t + el * this.rate)); return this.t;
  }
}
/** The last places of one body. A sample has at least t, x, y, z, vx, vz; whatever else it carries is the caller's. */
export class Track {
  /** goes: seconds until he has lost his speed when nothing new comes (a truck rolls on, a man may turn round at any moment). */
  constructor(make, goes = TAU) { this.goes = goes; this.L = Array.from({ length: 10 }, make); this.pre = make(); this.spare = make(); this.clear(); }
  clear() { this.n = 0; this.head = -1; this.ex = this.ey = this.ez = 0; this.a = this.b = null; this.k = 1; this.over = 0; this.x = this.y = this.z = 0; }
  get last() { return this.n ? this.L[this.head] : null; }
  /** An empty sample to write into; put() then takes it. */
  next() { return this.pre; }
  _add() { const s = this.pre; this.head = (this.head + 1) % this.L.length; this.pre = this.L[this.head]; this.L[this.head] = s; this.n = Math.min(this.L.length, this.n + 1); }
  /** t: the moment being shown just now. What the new place changes about it is not a jump but melts away. False: older than what we have. */
  put(t) {
    const s = this.pre, l = this.last; if (l && s.t <= l.t) return false; const run = !!l && t != null; let x, y, z; if (run) { this.at(t); x = this.x; y = this.y; z = this.z; }
    if (l && s.t - l.t > STEP * 2.5 && Math.abs(l.vx) + Math.abs(l.vz) < 0.05 && s.t - l.t < 3) { /* he stood still and nothing was said about it: he still stood there one step ago */ this.pre = this.spare; Object.assign(this.pre, l, { t: s.t - STEP }); this._add(); this.spare = this.pre; this.pre = s; } this._add();
    if (run) { this.at(t); this.ex += x - this.x; this.ey += y - this.y; this.ez += z - this.z; if (Math.hypot(this.ex, this.ez) > 3.5 || Math.abs(this.ey) > 3) this.ex = this.ey = this.ez = 0; } return true;
  }
  /** He was shown at this place by something else (thrown over, on a truck): goes on from there. */
  from(t, x, y, z) { if (!this.n) return; this.at(t); this.ex = x - this.x; this.ey = y - this.y; this.ez = z - this.z; if (Math.hypot(this.ex, this.ez) > 3.5 || Math.abs(this.ey) > 3) this.ex = this.ey = this.ez = 0; }
  /** Finds the two samples around t: a, b, how far between them (k), and for how long already nothing new has come (over: seconds of his speed still to go). x, y, z is the place without what melts away. */
  at(t) {
    const L = this.L, m = L.length; if (!this.n) return this; let b = L[this.head], a = b; for (let i = 1; i < this.n && b.t > t; i++) { a = L[(this.head - i + m) % m]; if (a.t <= t) break; b = a; } if (b.t <= t) a = b; this.a = a; this.b = b; const w = b.t - a.t; let k = w > 0 ? Math.max(0, Math.min(1, (t - a.t) / w)) : 1;
    if (w > 0 && Math.hypot(b.x - a.x, b.z - a.z) > 2.5 + 16 * w) k = k < 1 ? 0 : 1;   /* nobody is that quick: he was put there */ this.k = k; const o = this.over = t > b.t ? this.goes * (1 - Math.exp(-Math.min(OVER, t - b.t) / this.goes)) : 0; this.x = a.x + (b.x - a.x) * k + b.vx * o; this.y = a.y + (b.y - a.y) * k; this.z = a.z + (b.z - a.z) * k + b.vz * o; return this;
  }
  /** Where to draw him now; dt: seconds since the last picture. */
  place(t, dt, out) { this.at(t); const f = Math.exp(-dt / 0.16); this.ex *= f; this.ey *= f; this.ez *= f; out.x = this.x + this.ex; out.y = this.y + this.ey; out.z = this.z + this.ez; return out; }
  /** The nearer one of the two, for everything that has no in-between. */
  get now() { return this.k > 0.5 ? this.b : this.a; }
}
/** A packet as text, for a line that counts every message: it goes along with what is said. */
export const toText = (buf) => { const a = new Uint8Array(buf); let s = ''; for (let i = 0; i < a.length; i += 4096) s += String.fromCharCode(...a.subarray(i, i + 4096)); return btoa(s); };
export const fromText = (t) => { let s; try { s = atob(t); } catch { return null; } const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a.buffer; };
/*
 What is said is collected and goes out together: ["+", clock, shown, 80, [..], [..], 30, [..], "packet as text"]
   clock   when it was sent (milliseconds of the sender's clock)      shown   which moment of the other one's clock the sender was looking at
   a number: so many milliseconds before `clock` the following ones happened      a text: a packet of places
*/
export const HURRY = 0.07;
export class Mail {
  constructor() { this.clear(); } clear() { this.L = []; this.hurry = false; this.sent = -9; }
  add(m, t, hurry) { this.L.push(t, m); if (hurry) this.hurry = true; }
  due(t) { return this.L.length > 0 && t - this.sent >= (this.hurry ? HURRY : STEP) - 0.004; }
  /** One bundle of at most `most` messages. */
  take(t, shown, most = 80) { const o = ['+', Math.round(t * 1000), Math.round((shown || 0) * 1000)], L = this.L; let age = null, i = 0; for (; i < L.length && i < most * 2; i += 2) { const a = Math.max(0, Math.round((t - L[i]) * 1000)); if (a !== age) { o.push(a); age = a; } o.push(L[i + 1]); } L.splice(0, i); if (!L.length) this.hurry = false; this.sent = t; return o; }
}
