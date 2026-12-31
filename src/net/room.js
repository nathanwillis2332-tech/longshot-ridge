// The line to a room of our own service (folder relay/): a WebSocket on port 443, which works wherever web pages work. It comes back by itself after another app, a locked screen, a change from wifi to mobile data or a new release of the service.
// It knows nothing of the game. What the two say to each other over it, and the direct line, is in link.js.
/*
 The code has two parts: a room of 6 letters, which the service knows, and a key of 12 letters that it never sees. The link carries both, the key behind the "#", which browsers do not send to any server. The page shows the service a hash of the key.
 Whoever types the code by hand types the room and the first 4 letters of the key (10 letters in all); that is about 900,000 possibilities, and after 5 wrong tries the room only opens to the whole key.
 A place belongs to the device that took it: its name is a hash as well, another one in every room.
*/
import { RELAY, localRelay } from './address.js';
const ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ROOM = 6, KEY = 12, HAND = 4;
export const letters = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => ABC[v % ABC.length]).join('');
export const newCode = () => letters(ROOM + KEY);
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM + KEY);
export const roomOf = (code) => code.slice(0, ROOM), keyOf = (code) => code.slice(ROOM);
/** Is there a whole key in it? A host must not wait with less. */
export const whole = (code) => code.length === ROOM + KEY;
/** What a friend types who has no link: "ABC DEF K7M2". */
export const byHand = (code) => `${code.slice(0, 3)} ${code.slice(3, ROOM)} ${code.slice(ROOM, ROOM + HAND)}`;
/** The name of this device: a new tab or the link opened again is still the same friend. */
const myName = () => { let n = null; try { n = localStorage.getItem('lr.friend'); if (!n) localStorage.setItem('lr.friend', (n = letters(16))); } catch {} return n || (myName.once ||= letters(16)); };
const hash = async (s) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s))).slice(0, 16), (v) => v.toString(16).padStart(2, '0')).join('');
/** Seconds. Taken before a check can put its own clock in the place of performance.now(): the line lives by the real one. */
const real = performance.now.bind(performance); export const clock = () => real() / 1000;
const BEAT = 2, DEAF = 6.5, WAITS = [0.2, 0.6, 1, 1.5], LATER = (n) => (n < 25 ? 2 : 10);
export class Room {
  /** game: the family the room belongs to (relay/src/games.js). now: what is being played, info: about this page; plain small objects. on: see on() */
  constructor({ game, host, code, relay = null, now = null, info = null }) {
    this.game = game; this.host = host; this.code = code; this.relay = localRelay(relay) || RELAY; this.local = this.relay !== RELAY; this.now = now; this.info = info; this.on = null; this.seats = []; this.you = -1; this.in = false; this.dead = false; this.why = ''; this.was = false; this.tries = 0; this.rtt = 0.1; this.sent = this.got = 0; this.heard = 0; this.tickAt = clock();
    if (!this.relay) { this._end('service'); return; } if (!globalThis.crypto?.subtle || !globalThis.WebSocket) { this._end('browser'); return; }
    this.watch = setInterval(() => this._tick(), 500); this.look = () => { if (!document.hidden) this.check(); }; document.addEventListener('visibilitychange', this.look); for (const n of ['pageshow', 'online', 'focus']) addEventListener(n, this.look); this._go();
  }
  /** Tell somebody: room(kind, data). in, no, here, away, gone, now, sig, seats, over, line (off or on), data {from, d} */
  _say(k, d) { try { this.on?.(k, d); } catch (e) { console.error('room', k, e); } }
  async _go() {
    if (!this.hello) { const r = roomOf(this.code), k = keyOf(this.code), p = `${this.game}|${r}|`, [lock, hand, who] = await Promise.all([hash(p + k), hash(p + k.slice(0, HAND)), hash(p + myName())]); this.hello = { t: 'hi', v: 1, who, proof: lock, ...(this.host && { make: true, lock, hand }) }; } if (this.dead || this.w) return;
    let w; try { w = this.w = new WebSocket(`${this.local ? 'ws' : 'wss'}://${this.relay}/v1/${this.game}/${roomOf(this.code)}`); } catch { this._again(); return; } w.binaryType = 'arraybuffer'; this.since = clock();
    w.onopen = () => { if (this.w === w) w.send(JSON.stringify({ ...this.hello, info: this.info || {}, ...(this.host && this.now && { now: this.now }) })); }; w.onclose = (e) => { if (this.w !== w) return; if (e.code === 4002) this._end('moved'); else this._off(); }; w.onerror = () => {};
    w.onmessage = ({ data: d }) => { if (this.w !== w) return; this.heard = clock(); this.got++; if (d === 'q') { if (this.pingT) { const v = clock() - this.pingT; this.pingT = 0; this.rtt += (v - this.rtt) * 0.3; } return; } if (typeof d !== 'string') { if (d.byteLength > 2) this._say('data', { from: new Uint8Array(d, 0, 1)[0], d: d.slice(2) }); return; } if (d[0] === '<') { this._say('data', { from: +d[1], d: d.slice(2) }); return; } let m; try { m = JSON.parse(d); } catch { return; } this._hear(m); };
  }
  _hear(m) {
    const S = this.seats, put = (s) => { const i = S.findIndex((q) => q.n === s.n); if (i < 0) S.push(s); else S[i] = s; }; switch (m.t) {
      case 'in': this.in = this.was = true; this.tries = 0; this.you = m.you; this.seats = m.seats; if (!this.host) this.now = m.now; this._say('in', m); break;
      case 'no': this.w = null; if (m.why === 'none' && !this.host) { this.in = false; this.why = 'none'; this._say('no', 'none'); this._again(this.tries++ < 40 ? 2 : 6); } else this._end(m.why); break;
      case 'here': put(m.seat); if (!this.host) this.now = m.now; this._say('here', m.seat); if (!this.host && m.seat.n === 0) this._say('now', this.now); break;
      case 'away': { const s = S.find((q) => q.n === m.n); if (s) s.here = false; this._say('away', m.n); break; } case 'gone': this.seats = S.filter((q) => q.n !== m.n); this._say('gone', m); break;
      case 'now': if (!this.host) this.now = m.now; this.told?.(); this._say('now', m.now); break; case 'who': this.seats = m.seats; this._say('seats', m.seats); break; case 'sig': this._say('sig', m); break; case 'over': this._end('over'); break;
    }
  }
  seat(n) { return this.seats.find((s) => s.n === n); }
  _off() { const w = this.w; this.w = null; if (w) { w.onclose = w.onmessage = w.onopen = null; try { w.close(); } catch {} } const was = this.in; this.in = false; if (this.dead) return; if (was) this._say('line', false); this._again(); }
  _again(sec = WAITS[this.tries++] ?? LATER(this.tries)) { clearTimeout(this.t1); if (this.dead) return; if (!this.was && this.why !== 'none' && this.tries === 4) this._say('line', 'net'); this.t1 = setTimeout(() => this._go(), sec * 1000); }
  /** It is over, and why: key, full, taken, busy, version, hello, out, over (the host has left), moved (this device has opened the game a second time), service (no address), browser. */
  _end(why) { this.why = why; this.shut(); setTimeout(() => this._say(why === 'over' ? 'over' : 'no', why)); }
  _tick() {
    const t = clock(), gap = t - this.tickAt; this.tickAt = t; if (gap > 4) { this.check(); return; }   // the page has been asleep
    if (!this.w) return; if (!this.in) { if (t - this.since > 7) this._off(); return; } if (t - this.heard > DEAF) { this._off(); return; } if (t - (this.beatT || 0) >= BEAT) { this.beatT = t; this._ping(); }
  }
  _ping() { if (this.w?.readyState !== 1) return; if (!this.pingT) this.pingT = clock(); try { this.w.send('p'); } catch {} }
  /** The page is awake again, or the phone has another net: is the line still there? Answers within two seconds or begins anew. */
  check() { if (this.dead) return; if (!this.w) { this._go(); return; } if (!this.in) return; if (this.w.readyState !== 1) { this._off(); return; } const t = clock(); if (t - (this.checkT || -9) < 1) return; this.checkT = t; this.pingT = 0; this.heard = t; const w = this.w; this._ping(); const wait = (n) => { const from = clock(); setTimeout(() => { if (this.w !== w || this.heard > t) return; if (n && clock() - from > 2.5) { wait(n - 1); return; } /* the page has stood still again: what has come in meanwhile is heard only after this */ this._off(); }, 2000); }; wait(3); }
  /** d: text or ArrayBuffer for the member at place `to`. False: there is no line. */
  send(d, to) { const w = this.w; if (!this.in || w.readyState !== 1) return false; this.sent++; if (typeof d === 'string') w.send('>' + to + d); else { const b = new Uint8Array(d.byteLength + 2); b[0] = to; b.set(new Uint8Array(d), 2); w.send(b); } return true; }
  get full() { return (this.w?.bufferedAmount || 0) > 60000; }
  tell(o) { if (!this.in || this.w.readyState !== 1) return false; this.w.send(JSON.stringify(o)); return true; }
  /** Host: something else is being played from now on. Resolves when the service has it (or after a second). */
  play(now) { this.now = { ...this.now, ...now }; return new Promise((ok) => { this.told = ok; if (!this.tell({ t: 'set', now: this.now })) ok(); setTimeout(ok, 1000); }); }
  /** For good: the others are told. */
  leave() { this.tell({ t: 'bye' }); this.shut(); }
  /** Close without a word: the place is kept for a while. */
  shut() { if (this.dead) return; this.dead = true; this.in = false; clearInterval(this.watch); clearTimeout(this.t1); if (this.look) { document.removeEventListener('visibilitychange', this.look); for (const n of ['pageshow', 'online', 'focus']) removeEventListener(n, this.look); } const w = this.w; this.w = null; if (w) { w.onclose = w.onmessage = w.onopen = null; try { w.close(1000); } catch {} } }
}
