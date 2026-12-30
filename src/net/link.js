// A line between two browsers. They find each other through the free PeerJS service with a short code; after that everything goes straight from one to the other (WebRTC, encrypted).
// two channels: say() arrives always and in order, blurt() may be overtaken by the next one (positions).
const PRE = 'longshot-ridge-', ABC = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => Array.from(crypto.getRandomValues(new Uint8Array(6)), (v) => ABC[v % ABC.length]).join('');
export const cleanCode = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 8);
export class Link {
  /** on: {state(name, info), say(msg), blurt(ArrayBuffer)}   state: ready (host: waiting), joined, lost, error */
  constructor({ host, code, game, on, broker }) { this.host = host; this.code = code; this.on = on; this.id = `${PRE}${game}-${code}`; this.broker = broker; this.r = this.u = this.peer = null; this.up = false; this.dead = false; this.tries = 0; this._start(); }
  async _start() {
    let Peer; try { ({ Peer } = await import('peerjs')); } catch (e) { this.on.state('error', 'The connection code could not be loaded'); return; } if (this.dead) return; const o = { debug: 0, token: this._token() }; if (this.broker) { const [h, p] = this.broker.split(':'); Object.assign(o, { host: h, port: +p, path: '/', secure: false, config: { iceServers: [] } }); }
    const p = (this.peer = this.host ? new Peer(this.id, o) : new Peer(o));
    p.on('open', () => { if (this.host) { if (!this.up) this.on.state('ready'); } else this._dial(); });
    const again = () => { try { if (!this.dead && this.peer === p && !p.destroyed && p.disconnected) p.reconnect(); } catch {} }; p.on('disconnected', () => { this.known = true; if (!this.dead) setTimeout(again, 1500); }); clearInterval(this.watch); this.watch = setInterval(again, 5000); document.addEventListener('visibilitychange', () => { if (!document.hidden) setTimeout(again, 300); });
    p.on('error', (e) => { if (this.dead) return; if (e.type === 'unavailable-id') { if (this.known && ++this.tries < 20) { setTimeout(() => { if (!this.dead) this._start(); }, 4000); return; } this.on.state('error', 'taken'); return; } if (e.type === 'peer-unavailable') { this._again(); return; } if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { if (!this.up) { this.on.state('error', 'net'); } return; } if (e.type === 'browser-incompatible') this.on.state('error', 'This browser cannot connect two players'); });
    if (this.host) p.on('connection', (c) => { if (this.who && this.who !== c.peer && this.up) { c.close(); return; } this.who = c.peer; this._take(c); });
  }
  /** The same tab keeps its place in the queue, also after a reload or a visit to another app: without it the service would call our own code taken. */
  _token() { const k = 'lr.line.' + this.id + (this.host ? '' : '.g'); let t = null; try { t = sessionStorage.getItem(k); if (!t) { t = newCode() + newCode(); sessionStorage.setItem(k, t); } else this.known = true; } catch {} return t || newCode() + newCode(); }
  _dial() { if (this.dead || this.up) return; for (const c of [this.r, this.u]) try { c?.close(); } catch {} this.r = this.u = null; for (const [l, reliable] of [['r', true], ['u', false]]) this._take(this.peer.connect(this.id, { label: l, reliable, serialization: 'raw' })); clearTimeout(this.t1); this.t1 = setTimeout(() => { if (!this.up) this._again(); }, 9000); }
  _again() { clearTimeout(this.t1); if (this.dead || this.up) return; if (++this.tries > 12) { this.on.state('error', 'gone'); return; } this.t1 = setTimeout(() => (this.peer.open ? this._dial() : null), 2500); }
  _take(c) {
    const k = c.label === 'u' ? 'u' : 'r', old = this[k]; if (old && old !== c) try { old.removeAllListeners?.(); old.close(); } catch {} this[k] = c; const open = () => { if (this.r?.open && this.u?.open && !this.up) { this.up = true; this.tries = 0; clearTimeout(this.t1); this.on.state('joined'); } }; if (c.open) open(); else c.on('open', open);
    c.on('data', (d) => { if (this[k] !== c) return; if (typeof d === 'string') { let m; try { m = JSON.parse(d); } catch { return; } this.on.say(m); } else if (d instanceof ArrayBuffer) this.on.blurt(d); else if (ArrayBuffer.isView(d)) this.on.blurt(d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength)); else if (d?.arrayBuffer) d.arrayBuffer().then((b) => this.on.blurt(b)); });
    c.on('close', () => { if (this[k] === c) this._drop(); }); c.on('error', () => {});
  }
  _drop() { if (!this.up) return; this.up = false; this.on.state('lost'); if (!this.host && !this.dead) { this.tries = 0; this._again(); } }
  /** Nothing heard for too long: treat it as cut. */
  cut() { for (const c of [this.r, this.u]) try { c?.close(); } catch {} this._drop(); }
  say(m) { if (this.up) try { this.r.send(JSON.stringify(m)); } catch (e) { console.warn('net', e); } }
  blurt(b) { if (!this.up || !this.u) return; const ch = this.u.dataChannel; if (ch && ch.bufferedAmount > 60000) return; try { this.u.send(b); } catch {} }
  close() { this.dead = true; clearInterval(this.watch); clearTimeout(this.t1); try { this.peer?.destroy(); } catch {} this.up = false; }
}
