// A line between two browsers. They find each other through the free PeerJS service with a short code; after that everything goes straight from one to the other (WebRTC, encrypted).
// two channels: say() arrives always and in order, blurt() may be overtaken by the next one (positions).
/*
 The code has two parts: a room of 6 letters, under which the service finds the host, and a key of 12 letters that the service never sees. The link carries both, the key behind the "#", which browsers do not send to any server.
 The guest shows the key to the host over the finished line, before anything else is listened to. Whoever types the code by hand types the room and the first 4 letters of the key (10 letters in all);
 four letters are 900,000 possibilities, and after 5 wrong tries the host only opens to the whole key. The first who gets in is the friend: his device keeps a name of its own, and from then on nobody else is let in.
*/
const PRE = 'longshot-ridge-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', ROOM = 6, KEY = 12, HAND = 4, WRONG = 5;
const letters = (n) => Array.from(crypto.getRandomValues(new Uint8Array(n)), (v) => ABC[v % ABC.length]).join('');
export const newCode = () => letters(ROOM + KEY);
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, ROOM + KEY);
export const roomOf = (code) => code.slice(0, ROOM), keyOf = (code) => code.slice(ROOM);
/** Is there a whole key in it? A host must not wait with less. */
export const whole = (code) => code.length === ROOM + KEY;
/** What a friend types who has no link: "ABC DEF K7M2". */
export const byHand = (code) => `${code.slice(0, 3)} ${code.slice(3, ROOM)} ${code.slice(ROOM, ROOM + HAND)}`;
/** Another service than the real one: only on this machine, for tests. */
export const localBroker = (b) => (/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(b || '') ? b : null);
/** The name of this device for the host: a new tab or the link opened again is still the same friend. */
const myName = () => { let n = null; try { n = localStorage.getItem('lr.friend'); if (!n) localStorage.setItem('lr.friend', (n = letters(16))); } catch {} return n || letters(16); };
export class Link {
  /** on: {state(name, info), say(msg), blurt(ArrayBuffer)}   state: ready (host: waiting), joined, lost, error.   gate: what is let through (net/rules.js) */
  constructor({ host, code, game, on, broker, gate }) { this.host = host; this.code = code; this.on = on; this.gate = gate; this.id = `${PRE}${game}-${roomOf(code)}`; this.key = keyOf(code); this.broker = localBroker(broker); this.r = this.u = this.peer = null; this.up = false; this.dead = false; this.tries = 0; this.wrong = 0; this.wait = new Map(); this.friend = null; if (host) try { this.friend = sessionStorage.getItem('lr.line.' + this.id + '.f'); } catch {} this._start(); }
  async _start() {
    let Peer; try { ({ Peer } = await import('peerjs')); } catch (e) { this.on.state('error', 'The connection code could not be loaded'); return; } if (this.dead) return; const o = { debug: 0, token: this._token() }; if (this.broker) { const [h, p] = this.broker.split(':'); Object.assign(o, { host: h, port: +p, path: '/', secure: false, config: { iceServers: [] } }); }
    const p = (this.peer = this.host ? new Peer(this.id, o) : new Peer(o));
    p.on('open', () => { if (this.host) { if (!this.up) this.on.state('ready'); } else this._dial(); });
    const again = () => { try { if (!this.dead && this.peer === p && !p.destroyed && p.disconnected) p.reconnect(); } catch {} }; p.on('disconnected', () => { this.known = true; if (!this.dead) setTimeout(again, 1500); }); clearInterval(this.watch); this.watch = setInterval(again, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(again, 300); });
    p.on('error', (e) => { if (this.dead) return; if (e.type === 'unavailable-id') { if (this.known && ++this.tries < 20) { setTimeout(() => { if (!this.dead) this._start(); }, 4000); return; } this.on.state('error', 'taken'); return; } if (e.type === 'peer-unavailable') { this._again(); return; } if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { if (!this.up) { this.on.state('error', 'net'); } return; } if (e.type === 'browser-incompatible') this.on.state('error', 'This browser cannot connect two players'); });
    if (this.host) p.on('connection', (c) => this._knock(c));
  }
  /** The same tab keeps its place in the queue, also after a reload or a visit to another app: without it the service would call our own code taken. */
  _token() { const k = 'lr.line.' + this.id + (this.host ? '' : '.g'); let t = null; try { t = sessionStorage.getItem(k); if (!t) { t = letters(12); sessionStorage.setItem(k, t); } else this.known = true; } catch {} return t || letters(12); }
  _dial() { if (this.dead || this.up) return; for (const c of [this.r, this.u]) try { c?.close(); } catch {} this.r = this.u = null; for (const [l, reliable] of [['r', true], ['u', false]]) this._take(this.peer.connect(this.id, { label: l, reliable, serialization: 'raw' })); clearTimeout(this.t1); this.t1 = setTimeout(() => { if (!this.up) this._again(); }, 9000); }
  _again() { clearTimeout(this.t1); if (this.dead || this.up) return; if (++this.tries > 12) { this.on.state('error', 'gone'); return; } this.t1 = setTimeout(() => (this.peer.open ? this._dial() : null), 2500); }
  /** Host: somebody is at the door. Nothing he sends is looked at but the key, and he has 12 seconds for it. */
  _knock(c) {
    const W = this.wait, shut = () => { try { c.close(); } catch {} }; if (this.dead || this.shut || !['r', 'u'].includes(c.label) || (!W.has(c.peer) && W.size >= 6)) { shut(); return; }
    let w = W.get(c.peer); if (!w) { W.set(c.peer, (w = { ok: null, off: setTimeout(() => this._away(c.peer), 12000) })); } if (w[c.label]) { shut(); return; } w[c.label] = c; c.on('error', () => {}); c.on('close', () => { if (W.get(c.peer) === w && !w.in) this._away(c.peer); });
    const go = () => { if (w.in || !w.ok || !w.r?.open || !w.u?.open) return; w.in = true; clearTimeout(w.off); W.delete(c.peer); if (this.up) { this.up = false; this.on.state('lost'); } this.friend = w.ok; try { sessionStorage.setItem('lr.line.' + this.id + '.f', w.ok); } catch {} this._take(w.r); this._take(w.u); try { w.r.send('["ok"]'); } catch {} this._up(); };
    if (c.open) go(); else c.on('open', go); if (c.label !== 'r') return;
    c.on('data', (d) => { if (w.in || w.ok) return; let m = null; try { if (typeof d === 'string' && d.length < 200) m = JSON.parse(d); } catch {} const why = Array.isArray(m) && m[0] === 'key' && typeof m[1] === 'string' && typeof m[2] === 'string' && m[2].length === 16 ? this._opens(m[1], m[2]) : 'code'; if (why) { try { c.send(JSON.stringify(['no', why])); } catch {} setTimeout(() => this._away(c.peer), 400); return; } w.ok = m[2]; go(); });
  }
  _away(id) { const w = this.wait.get(id); if (!w) return; this.wait.delete(id); clearTimeout(w.off); for (const c of [w.r, w.u]) try { c?.close(); } catch {} }
  /** null: come in. Else the reason why not. */
  _opens(key, name) { const right = key === this.key || (key.length === HAND && this.key.length > HAND && this.wrong < WRONG && this.key.startsWith(key)); if (!right) { this.wrong++; return 'code'; } return this.friend && this.friend !== name ? 'full' : null; }
  _up() { this.up = true; this.tries = 0; clearTimeout(this.t1); this.on.state('joined'); }
  _take(c) {
    const k = c.label === 'u' ? 'u' : 'r', old = this[k]; if (old && old !== c) try { old.removeAllListeners?.(); old.close(); } catch {} this[k] = c;
    if (!this.host) { let shown = false; const open = () => { if (shown || !this.r?.open || !this.u?.open || this.up) return; shown = true; try { this.r.send(JSON.stringify(['key', this.key, myName()])); } catch {} }; if (c.open) open(); else c.on('open', open); }
    const G = this.gate; c.on('data', (d) => { if (this[k] !== c) return;
      if (!this.up) { if (this.host || typeof d !== 'string' || d.length > 200) return; let m = null; try { m = JSON.parse(d); } catch {} if (m?.[0] === 'ok') this._up(); else if (m?.[0] === 'no') { this.dead = true; clearTimeout(this.t1); this.on.state('error', m[1] === 'full' ? 'full' : 'code'); } return; }   // the guest waits for the host's word
      if (typeof d === 'string') { const m = G ? G.text(d) : JSON.parse(d); if (m) this.on.say(m); } else if (d instanceof ArrayBuffer) { if (!G || G.bytes(d, this.per)) this.on.blurt(d); } else if (ArrayBuffer.isView(d) && d.byteLength <= 12000) { const b = d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength); if (!G || G.bytes(b, this.per)) this.on.blurt(b); } else if (d?.arrayBuffer && d.size <= 12000) d.arrayBuffer().then((b) => { if (this[k] === c && (!G || G.bytes(b, this.per))) this.on.blurt(b); }); else G?.refuse('size');
      if (G?.flood && this.host && !this.shut) { this.shut = true; this.cut(); } });   // thousands of messages that are none: this line stays closed
    c.on('close', () => { if (this[k] === c) this._drop(); }); c.on('error', () => {});
  }
  _drop() { if (!this.up) return; this.up = false; this.on.state('lost'); if (!this.host && !this.dead) { this.tries = 0; this._again(); } }
  /** Nothing heard for too long: treat it as cut. */
  cut() { for (const c of [this.r, this.u]) try { c?.close(); } catch {} this._drop(); }
  say(m) { if (this.up) try { this.r.send(JSON.stringify(m)); } catch (e) { console.warn('net', e); } }
  blurt(b) { if (!this.up || !this.u) return; const ch = this.u.dataChannel; if (ch && ch.bufferedAmount > 60000) return; try { this.u.send(b); } catch {} }
  close() { this.dead = true; for (const id of [...this.wait.keys()]) this._away(id); clearInterval(this.watch); clearTimeout(this.t1); try { this.peer?.destroy(); } catch {} this.up = false; }
}
