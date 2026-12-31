// The line between two pages, the host and one of his friends (with three friends the host has three of them, see net/duo.js): say() arrives always and in order, blurt() may be overtaken by the next one (positions).
// It has two ways. The room of our own service (room.js) always works and is the base; when the networks of the two allow it, a direct line (direct.js) opens and everything moves over to it. If that breaks, the next word goes through the room again, and nothing is lost: what the other side has not confirmed is said once more.
/*
 Text between the two pages, whichever way it takes:
   h [me, you, up]       who I am and whom I know. Each page has a name for one stretch of the line; two pages are joined when each has heard its own name from the other. A new name (a reload, a line given up) begins anew: lost, then joined
   s <me><n>.<m>|...     message number n, and I have yours up to m
   a <me><m>             I have yours up to m; also said when there is nothing else to say
   x <me>                I begin anew
   p <t>  q <t>          only on the direct line: still there? yes
 States for the game: ready (host: nobody here yet), joined, wait (nothing heard for some seconds, trying), back (heard again, nothing was lost), lost (given up after 8 seconds; joined follows when he is back), path (relayed has changed), away (friend: the host is not there yet), left (he has left for good), error with a reason.
*/
import { Room, letters, clock } from './room.js';
import { Direct } from './direct.js';
export { newCode, cleanCode, roomOf, keyOf, whole, byHand } from './room.js';
const SILENT = 3, LOST = 8, DEAF = 1.6, TRIES = [0.2, 6, 20, 60, 180], NAME = 4, MOST = 3e6;
export class Link {
  /** room: the line to the room if it stands already (door.js), else game, host, code, relay, now, info for a new one (room.js). gate: what is let through (net/rules.js). on: { state(name, info), say(message), blurt(ArrayBuffer), now(what is being played) } */
  constructor({ room = null, gate = null, on, peer = null, hub = false, ...o }) {
    this.room = room || new Room(o); this.host = this.room.host; this.code = this.room.code; this.gate = gate; this.on = on; this.peer = peer ?? (this.host ? 1 : 0); this.hub = hub; /* one of several lines in the same room: whoever made them hands on what the room says, and closes it */ this.up = this.dead = this.waiting = false; this.direct = false; this.relayed = true; this.line = null; this.n = 0; this.tryN = 0; this.slow = (this.room.local && +new URLSearchParams(location.search || '').get('patience')) || 1; /* checks on a busy machine */ this.stat = { again: 0, direct: 0, relay: 0 }; this.tickAt = clock(); this._fresh();
    if (!hub) this.room.on = (k, d) => this._room(k, d); this.watch = setInterval(() => this._tick(), 200); const R = this.room; if (R.dead) this._room('no', R.why); else if (R.in) this._room('in'); else if (R.why === 'none') this._room('no', 'none');
  }
  /** A new stretch: numbers begin at one, whatever was on its way is void. */
  _fresh() { this.me = letters(NAME); this.his = null; this.out = []; this.size = 0; this.seq = 0; this.got = 0; this.held = new Map(); this.ackT = 0; this.heard = clock(); this.wait0 = 1; }
  _state(s, i) { this.on.state?.(s, i); }
  /** Can the other one hear us through the room? */
  get _there() { return this.room.in && !!this.room.seat(this.peer)?.here; }
  // ------------------------------------------------------------------ what the room says
  _room(k, d) {
    if (this.dead) return; switch (k) {
      case 'in': case 'here': case 'seats': if (k === 'here' && d.n !== this.peer) break; if (k === 'in' && !this.up && !this._there) this._state(!this.host ? 'away' : this.room.seat(this.peer) ? 'lost' : 'ready'); if (this._there) { if (this.up) { if (!this.direct && k !== 'seats') this._repeat(); } else this._greet(); } else if (this.up && !this.direct) this._wait(); if (k === 'in') this._try(); break;
      case 'away': if (d === this.peer && this.up && !this.direct) this._wait(); break; case 'line': if (d === 'net') this._state('error', 'net'); else if (this.up && !this.direct) this._wait(); break;
      case 'gone': if (d.n !== this.peer) break; if (d.why === 'late' && this.up && this.direct && clock() - this.heard < 2) break; /* he only cannot reach the service */ this._lose(); this._state(!this.host ? 'away' : this.met ? 'left' : 'ready'); break;
      case 'now': this.on.now?.(d); break; case 'sig': if (d.from === this.peer) this._sig(d.d); break; case 'data': if (d.from === this.peer) { this.stat.relay++; if (typeof d.d === 'string') this._text(d.d, false); else this._bytes(d.d); } break;
      case 'over': this._lose(); this._end(); this._state('left'); break;
      case 'no': if (d === 'none') { if (!this.up) this._state('away'); break; } this._lose(); this._end(); this._state('error', d); break;
    }
  }
  // ------------------------------------------------------------------ out
  _put(s) { return this.direct ? this.line.text(s) || (this._fall(), this._there && this.room.send(s, this.peer)) : this._there && this.room.send(s, this.peer); }
  _greet() { this.greetT = clock(); const s = 'h' + JSON.stringify([this.me, this.his, this.up ? 1 : 0]); if (this._there) this.room.send(s, this.peer); else if (this.line?.open) this.line.text(s); }
  say(m) { this.raw(JSON.stringify(m)); }
  /** A text as it is, 125,000 letters at most. */
  raw(text) { if (!this.up) return; if (text.length > 125000) { console.warn('link: a message of', text.length, 'letters is too long'); return; } const o = { n: ++this.seq, text, t: clock() }; this.out.push(o); this.size += text.length; if (this.size > MOST || this.out.length > 4000) { this._lose(); return; } if (!this.waiting) this._put(this._line(o)); }
  _line(o) { this.ackT = 0; this.saidT = clock(); return `s${this.me}${o.n.toString(36)}.${this.got.toString(36)}|${o.text}`; }
  /** Everything he has not confirmed, once more. */
  _repeat(most = 1e9) { this.wait0 = 1; const t = clock(); if (!this.out.length) this._ack(); for (const o of this.out) { if ((most -= o.text.length) < 0) break; o.t = t; this.stat.again++; if (!this._put(this._line(o))) break; } }
  _ack() { this.ackT = 0; this.saidT = clock(); this._put(`a${this.me}${this.got.toString(36)}`); }
  blurt(b) { if (!this.up || this.waiting) return; this.saidT = clock(); if (this.direct) this.line.bytes(b); else if (this._there && !this.room.full) this.room.send(b, this.peer); }
  // ------------------------------------------------------------------ in
  _text(s, direct) {
    const k = s[0], t = clock(); if (this.shut) return; if (k === 'p') { if (direct) this.line.text('q' + s.slice(1)); return; } if (k === 'q') { if (direct) this._pong(+s.slice(1)); return; }
    if (k === 'x') { if (this.up && s.slice(1) === this.his) this._lose(); return; } if (k === 'h') { if (t < (this.rest || 0)) return; let m; try { m = JSON.parse(s.slice(1)); } catch { return; } if (Array.isArray(m) && typeof m[0] === 'string' && m[0].length === NAME) this._met(m); return; } if ((k !== 's' && k !== 'a') || !this.up || s.slice(1, 1 + NAME) !== this.his) return; this._alive(t);
    if (k === 'a') { this._has(parseInt(s.slice(1 + NAME), 36)); return; } const i = s.indexOf('|'), [n, m] = s.slice(1 + NAME, i).split('.').map((v) => parseInt(v, 36)); if (i < 0 || !(n > 0)) return; this._has(m); this.ackT ||= t; if (n <= this.got) return; const text = s.slice(i + 1); if (n > this.got + 1) { if (this.held.size < 4000) this.held.set(n, text); return; }
    this._take(text); this.got = n; while (this.held.has(this.got + 1)) { this.got++; const x = this.held.get(this.got); this.held.delete(this.got); this._take(x); }
  }
  _take(text) { const G = this.gate; let m = null; if (G) m = G.text(text); else try { m = JSON.parse(text); } catch {} if (m != null) this.on.say(m); this._flood(); }
  _bytes(b) { if (!this.up || this.shut) return; this._alive(clock()); if (!this.gate || this.gate.bytes(b, this.per)) this.on.blurt(b); this._flood(); }
  /** Thousands of messages that are none: the host closes the line for good. */
  _flood() { if (!this.gate?.flood || !this.host || this.shut) return; this.shut = true; this.room.tell({ t: 'out', n: this.peer }); this._lose(); }
  _has(m) { while (this.out.length && this.out[0].n <= m) { this.size -= this.out.shift().text.length; this.wait0 = 1; } }
  _alive(t) { this.heard = t; if (this.waiting) { this.waiting = false; this._repeat(); this._state('back'); } }
  /** The two get to know each other. */
  _met([his, me, up]) {
    if (this.up && his !== this.his) this._lose(); this.his = his; if (this.up) { if (!up) this._greet(); return; }
    if (me === this.me) { this.up = this.met = true; this.waiting = false; this.heard = clock(); this.tryN = 0; this.tryAt = clock() + TRIES[0]; this._greet(); this._state('joined'); } else if (!up || me) this._greet();
  }
  _wait() { if (this.up && !this.waiting) { this.waiting = true; this._state('wait'); } }
  _lose() { const was = this.up; this.up = this.waiting = false; this._hang(); this._fresh(); if (was) this._state('lost'); }
  /** The game has heard nothing sensible for too long: both begin anew, after a moment. */
  cut() { if (!this.up) return; this._put('x' + this.me); this._lose(); this.rest = clock() + 1.5; }
  // ------------------------------------------------------------------ the direct line
  _try() { this.tryN = 0; this.tryAt = clock() + 1; }
  _make(n) { this._hang(); this.n = n; const L = (this.line = new Direct({ offer: this.host, n, local: this.room.local, sig: (d) => this.room.tell({ t: 'sig', to: this.peer, d }), on: { open: () => { if (this.line !== L) return; this.good = []; this.dirT = clock(); this.pingT = 0; }, text: (s) => { if (this.line !== L) return; this.dirT = clock(); this.stat.direct++; this._text(s, true); }, bytes: (b) => { if (this.line !== L) return; this.dirT = clock(); this.stat.direct++; this._bytes(b); }, shut: () => { if (this.line === L) this._hang(); } } })); this.lineT = clock(); }
  _sig(d) { if (!d || !Number.isInteger(d.n) || !globalThis.RTCPeerConnection) return; if (!this.host && typeof d.o === 'string' && d.n !== this.n) this._make(d.n); if (d.n === this.n) this.line?.hear(d); }
  /** Three answers in a row, and not much slower than the room: from now on the direct way. */
  _pong(at) { const v = clock() - at / 1000, G = this.good; if (!G || !(v >= 0)) return; G.push(v); if (G.length > 5) G.shift(); if (this.direct || G.length < 3) return; const m = [...G].sort((a, b) => a - b)[G.length >> 1], r = 2 * this.room.rtt; if (this.room.in && m > Math.max(1.5 * r, r + 0.06)) return; this.direct = true; this.relayed = false; this._repeat(); this._state('path', 'direct'); }
  /** Back to the room, in this moment. The direct line may come round again within some seconds. */
  _fall() { if (!this.direct) return; this.direct = false; this.relayed = true; this.good = []; if (!this.up) return; this._repeat(); this._state('path', 'relay'); }
  _hang() { const L = this.line; this.line = null; if (L) { L.on.shut = () => {}; L.end(); this.tryAt = clock() + TRIES[Math.min(++this.tryN, TRIES.length - 1)]; } this._fall(); }
  // ------------------------------------------------------------------ five times a second
  _tick() {
    if (this.dead) return; const t = clock(), gap = t - this.tickAt; this.tickAt = t; if (gap > 2) { this.heard = Math.max(this.heard, t - 1); this.dirT = Math.max(this.dirT || 0, t - 0.5); if (gap > 5) this._try(); }   // the page has been asleep: hear first what has come in
    if (!this.up) { if (this._there && t - (this.greetT || 0) > 1 && t > (this.rest || 0)) this._greet(); return; } const L = this.line, quiet = (t - this.heard) / (this._there || L?.open ? this.slow : 1);
    if (L?.open) { if (t - this.pingT >= 0.4) { this.pingT = t; L.text('p' + Math.round(t * 1000)); } const d = (t - this.dirT) / this.slow; if (d > DEAF) this._fall(); if (d > 7) this._hang(); } else if (L && t - this.lineT > 15) this._hang(); if (this.host && !this.line && this._there && t >= this.tryAt && globalThis.RTCPeerConnection) this._make(this.n + 1);
    if (quiet > SILENT) { this._wait(); if (t - (this.askT || 0) > 2.5) { this.askT = t; this.room.tell({ t: 'who' }); } } if (quiet > LOST) { this._lose(); return; }
    if ((this.ackT && t - this.ackT > 0.4) || t - (this.saidT || 0) > 1.6) this._ack(); if (this.out.length && !this.waiting && t - this.out[0].t > this.wait0 * Math.max(1.2, 4 * this.room.rtt)) { const w = Math.min(8, this.wait0 * 2); this._repeat(6e4); this.wait0 = w; }
  }
  // ------------------------------------------------------------------
  /** Host: another mode, map, level for both. The friend hears it at once (on.now), whoever comes later as well. */
  play(now) { return this.room.play(now); }
  _end() { this.dead = true; clearInterval(this.watch); }
  /** For good: the other one is told. */
  leave() { if (!this.dead && !this.hub) this.room.leave(); this.close(); }
  /** Without a word: the place is kept for two minutes. */
  close() { this.up = false; this._hang(); this._end(); if (!this.hub) this.room.shut(); }
}
