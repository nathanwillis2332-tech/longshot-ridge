// Which map is being played: the desert, the city or the jungle.  ?map=city in the address, else what was chosen on the start screen.  MAP=city for tools run in node.
const web = typeof location !== 'undefined', U = new URLSearchParams(web ? location.search : ''), test = U.get('auto') === '0' || U.get('bot') === '1'; let kept = null; try { kept = web && !test ? localStorage.getItem('lr.map') : null; } catch {}
export const MAPS = [['desert', 'Desert'], ['city', 'City'], ['jungle', 'Jungle']];
const want = U.get('map') || kept || (typeof process !== 'undefined' && process.env?.MAP) || 'desert';
export const MAP_ID = MAPS.some((m) => m[0] === want) ? want : 'desert', CITY = MAP_ID === 'city', JUNGLE = MAP_ID === 'jungle', DESERT = MAP_ID === 'desert';
/** The other map is another set of files, so the page loads again. */
export function chooseMap(k) { try { localStorage.setItem('lr.map', k); } catch {} const u = new URL(location.href); u.hash = ''; for (const n of ['map', 'duo', 'host']) u.searchParams.delete(n); try { if (localStorage.getItem('lr.map') !== k) u.searchParams.set('map', k); } catch { u.searchParams.set('map', k); } if (u.href === location.href) location.reload(); else location.href = u.href; }
