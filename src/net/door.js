// Before the game loads: the page goes to the room of its code. A friend learns there what his host is playing (mode, map, version of the game, which of the sites) and turns to it at once, instead of loading the wrong map first. Later in the game he follows the host in the same way.
import { Room, cleanCode, newCode, roomOf, keyOf, whole } from './room.js';
import { localRelay } from './address.js';
import { MODE_ID, HOME, jump } from '../core/mode.js';
import { MAP_ID } from '../core/map.js';
const web = typeof location !== 'undefined', U = new URLSearchParams(web ? location.search : ''), LOCAL = web && /^(127\.0\.0\.1|localhost)$/.test(location.hostname), HOLD = 'lr.old';
/** The room that all three modes share: one entry of relay/src/games.js. */
export const GAME = 'longshot';
/** The sites of the game. A friend is only ever sent to one of these. */
const SITES = ['https://longshot-ridge.vercel.app', 'https://longshot-ridge-waves.vercel.app', 'https://longshot-dead-waves.vercel.app'], OURS = /^https:\/\/longshot-(ridge|ridge-waves|dead-waves)(-[a-z0-9-]+)?\.vercel\.app$/;
const known = (o) => SITES.includes(o) || (LOCAL ? /^http:\/\/(127\.0\.0\.1|localhost):\d+$/.test(o) : !SITES.includes(location.origin) && OURS.test(location.origin) && OURS.test(o));   // a preview of a site may send to another preview
/** Two pages can only play together when they were built from the same files (vite.config.js counts them). */
export const BUILD = (LOCAL && U.get('build')) || (typeof __BUILD__ !== 'undefined' && __BUILD__) || 'dev';
const note = (v) => { try { if (v === undefined) return sessionStorage.getItem(HOLD); if (v) sessionStorage.setItem(HOLD, v); else sessionStorage.removeItem(HOLD); } catch {} return null; };
/** code, host: from the address. room: the line. old: the friend's page and the host's do not fit together, and loading again did not help. */
export const door = { code: '', host: U.get('host') === '1', room: null, old: false, on: null };
door.code = web ? cleanCode((U.get('duo') || '') + (/^#k=([A-Z0-9]+)$/i.exec(location.hash)?.[1] || '')) : '';
/** An address of the game: this one, but with what is said in o (duo: a whole code; null takes something away). */
export function address(o, base = location.href) {
  const u = new URL(base), old = new URLSearchParams(u.search); u.search = ''; u.hash = ''; const keep = Object.fromEntries((LOCAL ? ['q', 'relay', 'patience', 'auto', 'phone', 'seed', 'nowarm', 'guide', 'touch', 'overlay'] : ['q']).filter((n) => old.has(n)).map((n) => [n, old.get(n)]));
  for (const [a, b] of Object.entries({ mode: MODE_ID === HOME ? null : MODE_ID, map: MAP_ID, ...keep, ...o })) if (b != null) u.searchParams.set(a, a === 'duo' ? roomOf(b) : b); if (o.duo && keyOf(o.duo)) u.hash = 'k=' + keyOf(o.duo); return u.href;
}
/** The friend: is this page what the host plays? 'here' = yes, 'gone' = the page is on its way to it, 'old' = no, and it cannot be helped from here. */
export function follow() {
  const R = door.room, H = R?.seat(0), now = R?.now; if (door.host || !H || !now?.mode) return 'here'; const theirs = H.info?.build, to = { mode: now.mode, map: now.map, duo: door.code };
  if (theirs && theirs !== BUILD) {
    if (H.site && H.site !== location.origin && known(H.site)) { door.leaving = true; R.leave(); const u = new URL(address(to)), s = new URL(H.site); u.protocol = s.protocol; u.host = s.host; if (LOCAL) u.searchParams.delete('build'); setTimeout(() => jump(u.href, true), 150); return 'gone'; }   // another device name over there: this place must be free first
    if (note() !== theirs) { note(theirs); door.leaving = true; jump(location.href, true); return 'gone'; } door.old = true; return 'old';
  }
  door.old = false; if (note()) note(''); if (now.mode === MODE_ID && now.map === MAP_ID) return 'here'; door.leaving = true; jump(address(to), true); return 'gone';
}
/** say(text): on the loading screen. True: this page is being left, do not load the game. */
export async function enter(say) {
  const code = door.code; if (!code) return false; if (door.host && !whole(code) && !localRelay(U.get('relay'))) { jump(address({ duo: newCode(), host: 1 }), true); return true; }   // a host never waits behind a code without a whole key
  const R = (door.room = new Room({ game: GAME, host: door.host, code, relay: U.get('relay'), now: door.host ? { mode: MODE_ID, map: MAP_ID } : null, info: { build: BUILD, ...(!door.host && note() && { old: note() }) } })); if (door.host || R.dead) return false; say('Looking for your friend');
  await new Promise((ok) => { R.on = (k) => { if (['in', 'no', 'over'].includes(k)) ok(); }; setTimeout(ok, 5000); }); R.on = (k) => { if (['in', 'here', 'now'].includes(k) && !door.leaving) follow(); }; return R.in && follow() === 'gone';   // until link.js takes over, a change is followed right away
}
