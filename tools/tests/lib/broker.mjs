// A small stand-in for the PeerJS service, so that two pages on this machine find each other without the internet and without another package.
// const b = await broker(); b.at ("127.0.0.1:12345", goes into ?broker=); b.close().   As a program: node tools/tests/lib/broker.mjs 9100
// It speaks as much of the protocol as the client in node_modules/peerjs uses: GET /peerjs/id, then one web socket per page that carries OFFER, ANSWER, CANDIDATE, LEAVE from one id to another.
import http from 'node:http'; import crypto from 'node:crypto'; import { pathToFileURL } from 'node:url';
const frame = (s) => { const b = Buffer.from(s), n = b.length, h = n < 126 ? Buffer.from([0x81, n]) : n < 65536 ? Buffer.from([0x81, 126, n >> 8, n & 255]) : (() => { const x = Buffer.alloc(10); x[0] = 0x81; x[1] = 127; x.writeBigUInt64BE(BigInt(n), 2); return x; })(); return Buffer.concat([h, b]); };
/** Text messages of a browser (always masked), also when they come in pieces. */
function reader(onText, onClose) {
  let buf = Buffer.alloc(0), part = []; return (d) => {
    buf = Buffer.concat([buf, d]); for (;;) {
      if (buf.length < 2) return; const fin = buf[0] & 128, op = buf[0] & 15; let n = buf[1] & 127, o = 2; if (n === 126) { if (buf.length < 4) return; n = buf.readUInt16BE(2); o = 4; } else if (n === 127) { if (buf.length < 10) return; n = Number(buf.readBigUInt64BE(2)); o = 10; }
      const masked = buf[1] & 128; if (buf.length < o + (masked ? 4 : 0) + n) return; const m = masked ? buf.subarray(o, o + 4) : null; if (m) o += 4; const p = Buffer.from(buf.subarray(o, o + n)); if (m) for (let i = 0; i < n; i++) p[i] ^= m[i & 3]; buf = buf.subarray(o + n);
      if (op === 8) return onClose(); if (op === 0 || op === 1) { part.push(p); if (fin) { const t = Buffer.concat(part).toString(); part = []; onText(t); } }
    }
  };
}
export function broker(port = 0) {
  const on = new Map(), late = new Map(), send = (c, m) => { try { c.s.write(frame(JSON.stringify(m))); } catch {} };
  const srv = http.createServer((q, r) => { r.setHeader('access-control-allow-origin', '*'); r.setHeader('content-type', 'text/plain'); r.end(/\/id\b/.test(q.url) ? crypto.randomUUID() : 'stand-in for the PeerJS service'); });
  srv.on('upgrade', (q, s) => {
    const u = new URL(q.url, 'http://x').searchParams, id = u.get('id'), token = u.get('token'); s.on('error', () => {}); s.setNoDelay(true);
    s.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${crypto.createHash('sha1').update(q.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11').digest('base64')}\r\n\r\n`);
    const c = { s, id, token }, old = on.get(id); if (old && old.token !== token) { send(c, { type: 'ID-TAKEN', payload: { msg: 'ID is taken' } }); s.end(); return; } if (old) try { old.s.destroy(); } catch {}
    on.set(id, c); send(c, { type: 'OPEN' }); for (const m of late.get(id) || []) send(c, m); late.delete(id); const gone = () => { if (on.get(id) === c) on.delete(id); s.destroy(); }; s.on('close', gone);
    s.on('data', reader((t) => {
      let m; try { m = JSON.parse(t); } catch { return; } if (!m?.dst || m.type === 'HEARTBEAT') return; m.src = id; const to = on.get(m.dst); if (to) { send(to, m); return; }
      if (m.type === 'LEAVE' || m.type === 'EXPIRE') return; (late.get(m.dst) || late.set(m.dst, []).get(m.dst)).push(m); setTimeout(() => { const L = late.get(m.dst); if (!L?.includes(m)) return; L.splice(L.indexOf(m), 1); send(c, { type: 'EXPIRE', src: m.dst, dst: id }); }, 5000).unref();
    }, gone));
  });
  return new Promise((ok, no) => { srv.on('error', no); srv.listen(port, '127.0.0.1', () => ok({ at: `127.0.0.1:${srv.address().port}`, ids: () => [...on.keys()], close: () => { for (const c of on.values()) c.s.destroy(); srv.closeAllConnections?.(); srv.close(); } })); });
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) console.log('up', (await broker(+process.argv[2] || 9100)).at);
