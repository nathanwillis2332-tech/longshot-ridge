// One room. Two (up to four) members, each with a place that is kept for a while when the line is lost. The room passes on what they say to each other and knows what is being played; it never sees the key and writes nothing down about anybody.
/*
 Text from a member to the room, always one of:
   p                    still there? The answer is "q". Cloudflare answers for the room, which goes on sleeping
   {"t": ...}           to the room itself:
      hi   first of all, within 10 seconds. { v: 1, who, proof, info } to come in, and with make: true, lock, hand, now to open the room (or to come back to it as its host)
      set  { now }      host only: what is being played. Everybody is told
      sig  { to, d }    for another member: how to reach me directly (WebRTC)
      who               who is there? A member who has not been heard for 9 seconds counts as lost
      bye               I leave for good. When the host does, the room is closed
      out  { n }        host only: this member has to go and does not get in again
   >N...                everything behind the first two characters goes to the member at place N, or to all others with *. He gets it as <M..., M is the place of the sender
 A binary message is passed on in the same way: its first byte is the place (255: all others), the second is free; he gets the sender's place in the first byte.
 From the room to a member:
   in   { you, places, seats: [{ n, here, site, info }], now }     no { why }: key, full, none, taken, busy, hello, version, out
   here { seat }     away { n }     gone { n, why: bye, late (did not come back), out }     now { now }     sig { from, d }     who { seats }     over
 who, proof, lock and hand are hashes the page makes (src/net/room.js in the game): lock of the whole key, hand of its first letters, for whoever types the code. The key itself stays behind the # of the link.
*/
const HELLO = 10e3, SILENT = 9e3, WRONG = 5, HASH = /^[0-9a-f]{32}$/, HOUR = 3600e3, ROOMS_AN_HOUR = 60, LONGEST = 131072;
const now = () => Date.now();
/** Fills up with `per` a second to at most `more`. */
class Tap { constructor(per, more) { this.per = per; this.more = this.n = more; this.t = now(); } take(k = 1) { const t = now(); this.n = Math.min(this.more, this.n + (t - this.t) / 1000 * this.per); this.t = t; if (this.n < k) return false; this.n -= k; return true; } }
export class Room {
  constructor(ctx, env) {
    this.ctx = ctx; this.keep = (+env.KEEP_SECONDS || 120) * 1000; this.R = null; this.flow = new Map(); this.seen = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('p', 'q')); ctx.blockConcurrencyWhile(async () => { this.R = (await ctx.storage.get('room')) || null; if (this.R) this._count(); });
  }
  async fetch(req) {
    const u = new URL(req.url); if (u.pathname === '/health') return new Response('ok'); if (u.pathname === '/door') return this._door(u.searchParams.get('room'));
    const open = this.ctx.getWebSockets().filter((w) => this._of(w).n < 0); for (const w of open) if (now() - this._of(w).at > HELLO) this._shut(w, 4001, 'hello'); const [a, b] = Object.values(new WebSocketPair()); this.ctx.acceptWebSocket(b);
    b.serializeAttachment({ n: -1, at: now(), site: req.headers.get('x-site') || '', places: Math.max(2, Math.min(4, +req.headers.get('x-places') || 2)) }); if (open.length >= 6) this._no(b, 'busy');
    return new Response(null, { status: 101, webSocket: a });
  }
  /** Not a room but the door of one address: at most so many different rooms an hour. Kept for an hour, under a name made from the address. */
  async _door(room) {
    const S = this.ctx.storage, L = (await S.get('door')) || {}, t = now(); for (const k in L) if (t - L[k] > HOUR) delete L[k]; if (L[room]) return new Response('ok'); if (Object.keys(L).length >= ROOMS_AN_HOUR) return new Response('busy', { status: 429 });
    L[room] = t; await S.put('door', L); await S.setAlarm(t + HOUR + 1000); return new Response('ok');
  }
  // ------------------------------------------------------------------ small things
  _of(w) { return w.deserializeAttachment() || { n: -1, at: 0, site: '', places: 2 }; }
  _tell(w, o) { try { w.send(JSON.stringify(o)); } catch {} }
  _shut(w, code, why) { try { w.close(code, why); } catch {} this.flow.delete(w); this.seen.delete(w); }
  _no(w, why) { this._tell(w, { t: 'no', why }); w.serializeAttachment({ ...this._of(w), n: -2 }); this._shut(w, 4000, why); }
  /** The socket of the member at place n. */
  _at(n) { return this.ctx.getWebSockets().find((w) => this._of(w).n === n); }
  _all(o, but = -1) { for (const w of this.ctx.getWebSockets()) { const n = this._of(w).n; if (n >= 0 && n !== but) this._tell(w, o); } }
  _seats() { return this.R.seats.flatMap((s, n) => (s ? [{ n, here: !s.away, site: s.site, info: s.info }] : [])); }
  /** Write the room down (one row) and wake up when the next kept place runs out. */
  _save() { const R = this.R, L = R.seats.filter((s) => s?.away).map((s) => s.away + this.keep); this.ctx.storage.put('room', R); if (L.length) this.ctx.storage.setAlarm(Math.max(now() + 50, Math.min(...L))); }
  /** After a sleep or a restart of the service: whose line is still there? */
  _count() { let lost = false; this.R.seats.forEach((s, n) => { if (s && !s.away && !this._at(n)) { s.away = now(); lost = true; } }); if (lost) this._save(); }
  // ------------------------------------------------------------------ coming and going
  _hello(w, m) {
    const A = this._of(w), str = (v) => typeof v === 'string' && HASH.test(v), info = small(m.info, 400); if (m.v !== 1) return this._no(w, 'version'); if (!str(m.who) || !str(m.proof)) return this._no(w, 'hello');
    let R = this.R, n = -1; if (m.make) {
      if (!str(m.lock) || !str(m.hand) || m.proof !== m.lock) return this._no(w, 'hello'); if (!R) R = this.R = { lock: m.lock, hand: m.hand, wrong: 0, now: {}, places: A.places, seats: Array(A.places).fill(null) };
      if (R.lock !== m.lock || (R.seats[0] && R.seats[0].who !== m.who)) return this._no(w, 'taken'); n = 0; const g = small(m.now, 1000); if (g) R.now = g;
    } else {
      if (!R) return this._no(w, 'none'); if (m.proof !== R.lock && !(m.proof === R.hand && R.wrong < WRONG)) { R.wrong++; this._save(); return this._no(w, 'key'); }
      if (R.out?.includes(m.who)) return this._no(w, 'out'); n = R.seats.findIndex((s, i) => i && s?.who === m.who); if (n < 0) n = R.seats.findIndex((s, i) => i && !s); if (n < 0) return this._no(w, 'full');
    }
    const old = this._at(n); w.serializeAttachment({ ...A, n }); if (old && old !== w) { old.serializeAttachment({ ...this._of(old), n: -2 }); this._shut(old, 4002, 'again'); }
    R.seats[n] = { who: m.who, away: 0, site: A.site, info: info || {} }; this.seen.set(w, now()); this._save(); this._tell(w, { t: 'in', you: n, places: R.places, seats: this._seats(), now: R.now }); this._all({ t: 'here', seat: this._seats().find((s) => s.n === n), now: R.now }, n);
  }
  _lost(w) { const { n } = this._of(w), s = this.R?.seats[n]; this.flow.delete(w); this.seen.delete(w); if (n < 0) return; w.serializeAttachment({ ...this._of(w), n: -2 }); if (!s || s.away) return; s.away = now(); this._save(); this._all({ t: 'away', n }, n); }
  _bye(w, n) { if (n === 0) { this._all({ t: 'over' }, 0); this._end(); return; } this.R.seats[n] = null; w.serializeAttachment({ ...this._of(w), n: -2 }); this._shut(w, 1000, 'bye'); this._save(); this._all({ t: 'gone', n, why: 'bye' }, n); }
  _end() { for (const w of this.ctx.getWebSockets()) { w.serializeAttachment({ ...this._of(w), n: -2 }); this._shut(w, 1000, 'over'); } this.R = null; this.ctx.storage.deleteAlarm(); this.ctx.storage.deleteAll(); }
  /** Has the member at place n gone silent without a word (a tunnel, a phone that went to sleep)? */
  _quiet(n) { const w = this._at(n); if (!w) return; const p = this.ctx.getWebSocketAutoResponseTimestamp(w)?.getTime() || 0, s = Math.max(p, this.seen.get(w) || 0); if (!s) { this.seen.set(w, now()); return; } if (now() - s > SILENT) { this._lost(w); this._shut(w, 4003, 'silent'); } }
  async alarm() {
    const D = await this.ctx.storage.get('door'); if (D) { await this.ctx.storage.deleteAll(); return; } const R = this.R; if (!R) return; const t = now();
    R.seats.forEach((s, n) => { if (s?.away && t - s.away >= this.keep - 20) { R.seats[n] = null; this._all({ t: 'gone', n, why: 'late' }); } }); if (R.seats.some((s) => s)) this._save(); else this._end();
  }
  // ------------------------------------------------------------------ what comes in
  webSocketMessage(w, d) {
    const A = this._of(w), text = typeof d === 'string', size = text ? d.length : d.byteLength; if (A.n === -2) return;
    let F = this.flow.get(w); if (!F) this.flow.set(w, (F = { n: new Tap(110, 420), b: new Tap(6e5, 4e6), bad: 0 })); if (size > LONGEST || !F.n.take() || !F.b.take(size)) { if (++F.bad > 2000 || size > 4 * LONGEST) { this._lost(w); this._shut(w, 4029, 'too much'); } return; }
    this.seen.set(w, now()); if (A.n < 0) { let m = null; if (text && size < 4000) try { m = JSON.parse(d); } catch {} if (m?.t === 'hi') this._hello(w, m); else this._no(w, 'hello'); return; } if (!this.R) return;
    if (!text) { if (size < 2) return; const b = new Uint8Array(d), to = b[0]; b[0] = A.n; this._pass(A.n, to === 255 ? -1 : to, b); return; }
    if (d[0] === '>') { this._pass(A.n, d[1] === '*' ? -1 : +d[1], '<' + A.n + d.slice(2)); return; }
    if (d[0] !== '{' || size > 24000) return; let m; try { m = JSON.parse(d); } catch { return; }
    switch (m?.t) {
      case 'set': { const g = A.n === 0 && small(m.now, 1000); if (g) { this.R.now = g; this._save(); this._all({ t: 'now', now: g }); } return; }
      case 'sig': { const to = Number.isInteger(m.to) && m.to !== A.n && this._at(m.to); if (to) this._tell(to, { t: 'sig', from: A.n, d: m.d }); return; }
      case 'who': this.R.seats.forEach((s, n) => { if (s && !s.away && n !== A.n) this._quiet(n); }); this._tell(w, { t: 'who', seats: this._seats() }); return;
      case 'bye': this._bye(w, A.n); return;
      case 'out': { const n = m.n, s = A.n === 0 && n > 0 && this.R.seats[n], v = s && this._at(n); if (!s) return; (this.R.out ||= []).push(s.who); this.R.out.splice(0, this.R.out.length - 20); this.R.seats[n] = null; this._save(); if (v) this._no(v, 'out'); this._all({ t: 'gone', n, why: 'out' }); }
    }
  }
  _pass(from, to, d) { for (const w of this.ctx.getWebSockets()) { const n = this._of(w).n; if (n >= 0 && n !== from && (to < 0 || n === to)) try { w.send(d); } catch {} } const t = now(); if (t - (this.lookT || 0) > 2000) { this.lookT = t; for (let n = 0; n < this.R.seats.length; n++) if (n !== from && this.R.seats[n] && !this.R.seats[n].away) this._quiet(n); } }
  webSocketClose(w, code) { this._lost(w); try { w.close(code === 1005 || code === 1006 ? 1000 : code); } catch {} }
  webSocketError(w) { this._lost(w); }
}
/** A plain object that is no longer than so many letters, else null. */
function small(o, most) { return o && typeof o === 'object' && !Array.isArray(o) && JSON.stringify(o).length <= most ? o : null; }
