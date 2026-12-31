/* The room service on this machine, for the checks: the real code of relay/src, run by a small stand-in for Cloudflare that needs no package.
   const r = await relay(); r.at ("127.0.0.1:12345", goes into ?relay=); r.close().        As a program: node tools/tests/lib/relay.mjs 8787
   o: { port, keep: seconds a lost place is kept (120), sleepy: true = after 30 ms without a message the room forgets everything it has not written down, as it does on Cloudflare after some seconds }
   For lines that break: r.cut(ms, who) ends the sockets and lets nobody in for so long (who: 'host', 'guest' or nobody named = all), r.mute(ms, who) keeps them open but passes nothing (a tunnel), r.restart() is a new release of the service. r.log counts what came in and went out.
   That relay/src does the same on Cloudflare's own runtime is checked in relay/ (npm test there). */
import http from 'node:http'; import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url';
const pack = (d) => { const text = typeof d === 'string', b = text ? Buffer.from(d) : Buffer.from(d.buffer || d, d.byteOffset || 0, d.byteLength), n = b.length, op = text ? 0x81 : 0x82, h = n < 126 ? Buffer.from([op, n]) : n < 65536 ? Buffer.from([op, 126, n >> 8, n & 255]) : (() => { const x = Buffer.alloc(10); x[0] = op; x[1] = 127; x.writeBigUInt64BE(BigInt(n), 2); return x; })(); return Buffer.concat([h, b]); };
/** Messages of a browser (always masked), also when they come in pieces. on(kind, data): text, binary, ping, close */
function reader(on) {
  let buf = Buffer.alloc(0), part = [], kind = 1; return (d) => {
    buf = buf.length ? Buffer.concat([buf, d]) : d; for (;;) {
      if (buf.length < 2) return; const fin = buf[0] & 128, op = buf[0] & 15; let n = buf[1] & 127, o = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); o = 10; }
      const masked = buf[1] & 128; if (buf.length < o + (masked ? 4 : 0) + n) return; const m = masked ? buf.subarray(o, o + 4) : null; if (m) o += 4; const p = Buffer.from(buf.subarray(o, o + n)); if (m) for (let i = 0; i < n; i++) p[i] ^= m[i & 3]; buf = buf.subarray(o + n);
      if (op === 8) { on('close', p.length > 1 ? p.readUInt16BE(0) : 1005); return; } if (op === 9) { on('ping', p); continue; } if (op > 2) continue; if (op) { kind = op; part = []; } part.push(p); if (fin) { const b = Buffer.concat(part); part = []; if (kind === 1) on('text', b.toString()); else on('binary', b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); }
    }
  };
}
/** What the code of the service expects to find on Cloudflare. */
class Half { constructor() { this.tags = []; this.note = null; this.early = []; this.net = null; } accept() {} serializeAttachment(o) { this.note = structuredClone(o); } deserializeAttachment() { return this.note && structuredClone(this.note); } send(d) { if (this.shut) throw new Error('closed'); const c = typeof d === 'string' ? d : new Uint8Array(d).slice(); if (this.net) this.net.send(c); else this.early.push(c); } close(code = 1000, why = '') { if (this.shut) return; this.shut = true; if (this.net) this.net.end(code, why); else this.last = [code, why]; } }
globalThis.WebSocketPair ??= class { constructor() { const b = new Half(); this[0] = { other: b }; this[1] = b; } };
globalThis.WebSocketRequestResponsePair ??= class { constructor(q, a) { this.request = q; this.response = a; } };
{ const R = globalThis.Response; if (!R.lr) { globalThis.Response = class extends R { constructor(b, o) { if (o?.status === 101) { super(null, { status: 200 }); this.webSocket = o.webSocket; } else super(b, o); } }; globalThis.Response.lr = true; globalThis.Response.json = R.json; } }
const { default: worker, Room } = await import('../../../relay/src/index.js');
export async function relay({ port = 0, keep = 120, sleepy = false } = {}) {
  const objects = new Map(), nets = new Set(), log = { in: 0, out: 0, bytes: 0, joins: 0 }; let shutTill = 0, shutWho = null;
  const env = { KEEP_SECONDS: String(keep), ROOMS: { idFromName: (n) => n, get: (n) => ({ fetch: async (u, o) => { const h = hold(n), r = await (await h.ready()).fetch(new Request(u, o)); return r; } }) } };
  /** One object: its storage and its sockets stay, the thing itself may be thrown away and made anew. */
  const hold = (name) => {
    let O = objects.get(name); if (O) return O; const store = new Map(); let alarm = null, at = null; O = { name, socks: new Set(), auto: null, obj: null, gate: null, store };
    const storage = { get: async (k) => structuredClone(store.get(k)), put: async (k, v) => { store.set(k, structuredClone(v)); }, delete: async (k) => store.delete(k), deleteAll: async () => { store.clear(); }, deleteAlarm: async () => { clearTimeout(alarm); at = null; }, getAlarm: async () => at, setAlarm: async (t) => { clearTimeout(alarm); at = +t; alarm = setTimeout(async () => { at = null; await (await O.ready()).alarm(); O.after(); }, Math.max(0, t - Date.now())); alarm.unref(); } };
    O.state = { storage, acceptWebSocket: (w) => { O.socks.add(w); w.home = O; }, getWebSockets: () => [...O.socks].filter((w) => !w.shut), setWebSocketAutoResponse: (p) => { O.auto = p; }, getWebSocketAutoResponseTimestamp: (w) => (w.auto ? new Date(w.auto) : null), blockConcurrencyWhile: (f) => { O.gate = f(); return O.gate; } };
    O.ready = async () => { O.obj ||= new Room(O.state, env); await O.gate; return O.obj; }; O.after = () => { if (sleepy) { clearTimeout(O.nap); O.nap = setTimeout(() => { O.obj = null; }, 30); } }; O.end = () => clearTimeout(alarm); objects.set(name, O); return O;
  };
  const srv = http.createServer(async (q, r) => { const a = await worker.fetch(new Request('http://' + (q.headers.host || 'x') + q.url, { headers: Object.fromEntries(Object.entries(q.headers).filter(([, v]) => typeof v === 'string')) }), env); r.writeHead(a.status, Object.fromEntries(a.headers)); r.end(await a.text()); });
  srv.on('upgrade', async (q, s) => {
    s.on('error', () => {}); s.setNoDelay(true); const N = { s, who: null, dumb: 0, q: [] }; if (Date.now() < shutTill && !shutWho) { s.destroy(); return; }
    let a; try { a = await worker.fetch(new Request('http://' + q.headers.host + q.url, { headers: Object.fromEntries(Object.entries(q.headers).filter(([k, v]) => typeof v === 'string' && !/^(connection|sec-|host|upgrade)/.test(k)).concat([['upgrade', 'websocket']])) }), env); } catch (e) { console.error('relay', e); s.destroy(); return; }
    if (!a.webSocket) { s.end(`HTTP/1.1 ${a.status} No\r\nConnection: close\r\nContent-Length: 0\r\n\r\n`); return; } const w = a.webSocket.other; log.joins++;
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    // everything the room is told comes in order, one after the other
    let line = Promise.resolve(); const tell = (f) => { line = line.then(async () => { const O = w.home; if (!O) return; const r = await O.ready(); await f(r); O.after(); }).catch((e) => console.error('relay', e)); };
    N.send = (d) => { if (Date.now() < N.dumb) return; log.out++; log.bytes += d.length; if (!s.destroyed) s.write(pack(d)); }; N.end = (code, why) => { const b = Buffer.alloc(2 + Buffer.byteLength(why)); b.writeUInt16BE(code); b.write(why, 2); if (!s.destroyed) { if (Date.now() >= N.dumb) s.write(Buffer.concat([Buffer.from([0x88, b.length]), b])); setTimeout(() => s.destroy(), 200).unref(); } nets.delete(N); w.home?.socks.delete(w); };
    N.drop = () => { s.destroy(); }; w.net = N; nets.add(N); for (const d of w.early) N.send(d); if (w.last) { N.end(...w.last); return; }
    s.on('close', () => { nets.delete(N); if (w.shut) return; tell((r) => { if (w.shut) return; w.shut = true; w.home.socks.delete(w); r.webSocketClose(w, 1006, '', false); }); });
    s.on('data', reader((k, d) => {
      if (k === 'close') { s.end(); return; } if (k === 'ping' || Date.now() < N.dumb) return; if (k === 'text' && d.startsWith('{"t":"hi"')) { N.who = d.includes('"make":true') ? 'host' : 'guest'; if (Date.now() < shutTill && (!shutWho || shutWho === N.who)) { s.destroy(); return; } } const O = w.home;
      if (k === 'text' && O?.auto && d === O.auto.request) { w.auto = Date.now(); if (!w.shut) N.send(O.auto.response); return; } log.in++; tell((r) => { if (!w.shut) return r.webSocketMessage(w, d); });
    }));
  });
  await new Promise((ok, no) => { srv.on('error', no); srv.listen(port, '127.0.0.1', ok); }); const mine = (who) => [...nets].filter((n) => !who || n.who === who);
  return { at: `127.0.0.1:${srv.address().port}`, log, room: (n) => objects.get(n)?.store.get('room'), rooms: () => [...objects.keys()].filter((k) => objects.get(k).store.has('room')), cut: (ms, who = null) => { shutTill = Date.now() + ms; shutWho = who; for (const n of mine(who)) n.drop(); }, mute: (ms, who) => { for (const n of mine(who)) n.dumb = Date.now() + ms; }, /** Whoever is away loses his place now and not after two minutes. */ forget: () => { for (const O of objects.values()) { const R = O.store.get('room'); if (R) { for (const s of R.seats) if (s?.away) s.away = 1; O.obj = null; O.ready().then((r) => r.alarm()); } } }, restart: () => { for (const n of mine()) n.drop(); for (const O of objects.values()) O.obj = null; }, close: () => { for (const n of nets) n.s.destroy(); for (const O of objects.values()) O.end(); srv.closeAllConnections?.(); srv.close(); } };
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log('up', (await relay({ port: +process.argv[2] || 8787 })).at);
