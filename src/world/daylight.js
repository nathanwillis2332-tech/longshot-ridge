// Light, sky and air at chosen moments of the day (k: 0 = the start of a game, 1 = its end). day.js moves smoothly between them. A mode may bring its own (mode.look.day).
//  el: height of the sun in degrees (where it then stands: sunpath.js)   sun, radiance: its colour and strength
//  Z, M, H: the sky overhead, in between, at the horizon   S: glow round the sun   band: evening light above the horizon   cloud, shade: lit and shaded side of the clouds
//  beta: haze per metre   dust: over the ground   mist, mistH, mistY: a bank of mist, how high, above which height   shaft: dust that shows light shafts (High and Medium on a computer), shaftIn: the same in rooms
//  expo: exposure   room: light of the windows inside, times what is baked   amb: strength of the light of sky and ground   lamp: how much more the eye opens inside when it grows dark outside   lit (city): lamps behind closed windows, times as many as by day
import { CITY, JUNGLE } from '../core/map.js';
import { mode } from '../core/mode.js';
const b = (r, g, l, m) => [r / m, g / m, l / m];
const DESERT_DAY = [   // a clear late afternoon, golden hour, the sun on the edge of the hills, dusk
  { k: 0, el: 18.43, sun: [1, .86, .68], radiance: 4.1, Z: [.115, .235, .60], M: [.30, .44, .735], H: [.56, .555, .56], S: [1, .74, .46], band: [0, 0, 0], cloud: [.98, .955, .93], shade: [.98, .955, .93], beta: b(1, 1.18, 1.52, 10500), dust: .45, mist: .5, mistH: 7, mistY: -2, shaft: 0.7, shaftIn: 1, expo: .70, amb: .90, lamp: 1, room: 1.2 },
  { k: .40, el: 12.2, sun: [1, .755, .50], radiance: 3.75, Z: [.105, .205, .52], M: [.30, .395, .62], H: [.635, .54, .455], S: [1.10, .68, .34], band: [.20, .10, .02], cloud: [1.10, .92, .74], shade: [.80, .74, .74], beta: b(1, 1.15, 1.42, 9000), dust: .60, mist: .8, mistH: 8, mistY: -2, shaft: 1, shaftIn: 1.1, expo: .73, amb: .92, lamp: 1.05, room: 1.2 },
  { k: .72, el: 7.6, sun: [1, .60, .295], radiance: 3.0, Z: [.068, .135, .31], M: [.225, .27, .38], H: [.70, .45, .275], S: [1.25, .56, .19], band: [.50, .19, .035], cloud: [1.25, .74, .44], shade: [.50, .42, .47], beta: b(1, 1.10, 1.30, 7800), dust: .75, mist: 1.1, mistH: 9, mistY: -2, shaft: 1.2, shaftIn: 1.2, expo: .80, amb: .92, lamp: 1.25, room: 1.3 },
  { k: 1, el: 4.6, sun: [1, .46, .185], radiance: 1.95, Z: [.036, .072, .165], M: [.122, .150, .212], H: [.50, .30, .20], S: [1.15, .40, .12], band: [.60, .19, .04], cloud: [1.10, .50, .30], shade: [.24, .225, .27], beta: b(1, 1.06, 1.20, 7200), dust: .85, mist: 1.3, mistH: 9, mistY: -2, shaft: 1.1, shaftIn: .85, expo: .88, amb: .95, lamp: 1.7, room: 1.4 },
];
const CITY_DAY = [     // after rain: a veiled sun over wet streets, then gold under the cloud, then violet smoke
  { k: 0, el: 18.43, sun: [1, .80, .58], radiance: 3.3, Z: [.40, .44, .51], M: [.54, .585, .655], H: [.50, .505, .505], S: [1, .78, .52], band: [0, 0, 0], cloud: [1, 1, 1], shade: [1, 1, 1], beta: b(1, 1.04, 1.10, 2600), dust: .45, mist: .35, mistH: 9, mistY: 0, shaft: 0.6, shaftIn: 1, expo: .70, amb: .90, lamp: 1, lit: 1, room: 1.2 },
  { k: .40, el: 12.2, sun: [1, .705, .44], radiance: 3.2, Z: [.335, .365, .435], M: [.50, .515, .565], H: [.56, .50, .455], S: [1.15, .74, .40], band: [.22, .11, .03], cloud: [1.16, .98, .80], shade: [.84, .83, .88], beta: b(1, 1.03, 1.08, 2550), dust: .5, mist: .5, mistH: 10, mistY: 0, shaft: 0.78, shaftIn: 1.1, expo: .73, amb: .92, lamp: 1.05, lit: 1.3, room: 1.2 },
  { k: .72, el: 7.6, sun: [1, .565, .275], radiance: 2.7, Z: [.225, .248, .305], M: [.365, .36, .405], H: [.565, .415, .335], S: [1.25, .60, .24], band: [.42, .175, .05], cloud: [1.22, .80, .54], shade: [.53, .54, .60], beta: b(1, 1.02, 1.05, 2500), dust: .55, mist: .65, mistH: 11, mistY: 0, shaft: 0.9, shaftIn: 1.2, expo: .80, amb: .94, lamp: 1.25, lit: 2.6, room: 1.3 },
  { k: 1, el: 4.6, sun: [1, .45, .20], radiance: 1.8, Z: [.138, .155, .200], M: [.222, .225, .265], H: [.43, .295, .255], S: [1.05, .42, .15], band: [.42, .145, .055], cloud: [.98, .56, .38], shade: [.31, .32, .37], beta: b(1, 1.02, 1.05, 2450), dust: .6, mist: .8, mistH: 12, mistY: 0, shaft: 0.84, shaftIn: .85, expo: .88, amb: 1.0, lamp: 1.7, lit: 4.2, room: 1.4 },
];
const JUNGLE_DAY = [   // early afternoon, late afternoon, low gold through the trunks, evening mist
  { k: 0, el: 47.28, sun: [1, .92, .77], radiance: 4.2, Z: [.17, .27, .50], M: [.36, .47, .65], H: [.58, .64, .67], S: [1, .90, .70], band: [0, 0, 0], cloud: [1, 1, 1], shade: [1, 1, 1], beta: b(1, 1.10, 1.30, 4300), dust: .45, mist: .9, mistH: 6, mistY: 5, shaft: 0.43, shaftIn: 1, expo: .70, amb: .90, lamp: 1, room: 1.2 },
  { k: .40, el: 30, sun: [1, .86, .66], radiance: 4.1, Z: [.155, .245, .46], M: [.35, .435, .59], H: [.60, .605, .585], S: [1.05, .84, .56], band: [.08, .05, .015], cloud: [1.08, 1.02, .93], shade: [.92, .92, .96], beta: b(1, 1.08, 1.25, 4300), dust: .5, mist: 1.1, mistH: 6.5, mistY: 5, shaft: 0.52, shaftIn: 1.1, expo: .72, amb: .91, lamp: 1.05, room: 1.2 },
  { k: .72, el: 16.5, sun: [1, .72, .44], radiance: 3.6, Z: [.120, .185, .36], M: [.29, .345, .44], H: [.63, .515, .405], S: [1.18, .70, .32], band: [.30, .145, .035], cloud: [1.20, .88, .62], shade: [.64, .66, .72], beta: b(1, 1.05, 1.18, 4300), dust: .55, mist: 1.5, mistH: 7.5, mistY: 5, shaft: 0.65, shaftIn: 1.2, expo: .82, amb: 1.02, lamp: 1.25, room: 1.3 },
  { k: 1, el: 8.5, sun: [1, .54, .25], radiance: 2.4, Z: [.070, .118, .220], M: [.180, .210, .272], H: [.52, .355, .275], S: [1.12, .48, .17], band: [.42, .155, .045], cloud: [1.08, .60, .38], shade: [.34, .36, .43], beta: b(1, 1.04, 1.12, 4300), dust: .6, mist: 1.9, mistH: 9, mistY: 5, shaft: 0.61, shaftIn: .85, expo: 1.0, amb: 1.14, lamp: 1.6, room: 1.4 },
];
export const KEYS = mode.look.day || (JUNGLE ? JUNGLE_DAY : CITY ? CITY_DAY : DESERT_DAY);
const lerp = (a, c, t) => a + (c - a) * t;
/** Everything at a moment k, written into out (which keeps its arrays, so that nothing is thrown away while the game runs). */
export function mixKeys(k, out) {
  let i = 1; while (i < KEYS.length - 1 && k > KEYS[i].k) i++; const A = KEYS[i - 1], B = KEYS[i], t = Math.min(1, Math.max(0, (k - A.k) / (B.k - A.k)));
  for (const n in A) { const a = A[n], c = B[n]; if (typeof a === 'number') out[n] = lerp(a, c, t); else { const o = (out[n] ||= [0, 0, 0]); for (let q = 0; q < 3; q++) o[q] = lerp(a[q], c[q], t); } } out.k = k; return out;
}
