// The way in: https://<this service>/health says whether it works, wss://<this service>/v1/<game>/<room> is a room.
import { GAMES, allowed } from './games.js';
export { Room } from './room.js';
const VERSION = 1;
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*', 'cache-control': 'no-store' } });
/** Tell a page in words why it cannot come in: a browser hides the reason of a refused socket. */
function no(why) { const [a, b] = Object.values(new WebSocketPair()); b.accept(); b.send(JSON.stringify({ t: 'no', why })); b.close(4000, why); return new Response(null, { status: 101, webSocket: a }); }
/** The address of a visitor, for the limit only: IPv6 shortened to the part that belongs to one household. */
const from = (ip) => (ip.includes(':') ? ip.split(':').slice(0, 4).join(':') : ip);
export default {
  async fetch(req, env) {
    const u = new URL(req.url), object = (name) => env.ROOMS.get(env.ROOMS.idFromName(name));
    if (u.pathname === '/health') { let rooms = 'no'; try { rooms = await (await object('health').fetch('https://room/health')).text(); } catch {} return json({ ok: rooms === 'ok', rooms, version: VERSION, games: Object.keys(GAMES), places: Object.fromEntries(Object.entries(GAMES).map(([k, g]) => [k, g.places])) }, rooms === 'ok' ? 200 : 503); }
    const m = /^\/v1\/([a-z0-9-]{1,24})\/([A-Z0-9]{4,12})$/.exec(u.pathname); if (!m || !Object.hasOwn(GAMES, m[1])) return json({ error: 'There is nothing here' }, 404);
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return json({ error: 'This is the address of a room. It speaks WebSocket' }, 426);
    const origin = req.headers.get('origin'); if (!allowed(GAMES[m[1]], origin)) return json({ error: 'This page may not use the service' }, 403);
    const r = await object('door:' + from(req.headers.get('cf-connecting-ip') || 'here')).fetch('https://room/door?room=' + m[1] + '/' + m[2]); if (!r.ok) return no('busy');
    const h = new Headers({ upgrade: 'websocket' }); h.set('x-site', origin); h.set('x-places', String(GAMES[m[1]].places)); return object(m[1] + '/' + m[2]).fetch('https://room/in', { headers: h });
  },
};
