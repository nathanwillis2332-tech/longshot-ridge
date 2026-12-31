// The way the sun (or the moon) takes over each map: for every height above the horizon one direction. The game (day.js) and the bakes (tools/blender/world, tools/city, tools/jungle)
// use the same way, so that the baked shadows of dunes, houses and crowns fit the light at any time of the day.
import { JUNGLE } from '../core/map.js';
const D = Math.PI / 180;
/** Degrees: height at the start of a day game, compass angle there (0 = +z south, -90 = -x west), and how far it turns to the west for every degree it sinks. */
export const PATH = JUNGLE ? { el: 47.28, az: -60.49, turn: .68 } : { el: 18.43, az: -61.78, turn: 1.1 };
/** What the baked pictures know: between these heights. The number stored is the height below which the place lies in the shade, 255 = 60 degrees. */
export const EL0 = 3, EL1 = JUNGLE ? 50 : 40, ELMAX = 60;
/** Unit vector to the sun at a height in degrees. o: {x, y, z} */
export function sunAt(el, o) { const a = (PATH.az - (PATH.el - el) * PATH.turn) * D, c = Math.cos(el * D); o.x = Math.sin(a) * c; o.y = Math.sin(el * D); o.z = Math.cos(a) * c; return o; }
/** For the bakes. rise(dx, dz): tangent of the skyline seen in a horizontal direction (unit vector), and in HIT.d how far off the thing is that makes it. Answers the height in degrees above which the sun reaches the place for good, 0..60; HIT.d = that distance. */
export const HIT = { d: 0 };
const AT = JUNGLE ? [3, 12, 22, 34, 50] : [3, 9, 18.43, 28, 40], DIR = AT.map((el) => { const o = sunAt(el, {}), l = Math.hypot(o.x, o.z); return [o.x / l, o.z / l]; });
export function skyline(rise) { let hi = 0, pe = 0, pf = 0, far = 0; for (let i = AT.length - 1; i >= 0; i--) { const f = Math.atan(Math.max(0, rise(DIR[i][0], DIR[i][1]))) / D - AT[i]; if (f >= 0) { far = HIT.d; hi = i === AT.length - 1 ? ELMAX : AT[i] + (pe - AT[i]) * f / (f - pf); break; } pe = AT[i]; pf = f; } HIT.d = far; return hi; }
export const TURNS = DIR;
