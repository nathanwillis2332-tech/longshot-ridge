// Ground of the jungle map "Marrow River": plateau with a waterfall, a river with fords, a gorge, rice terraces, a marsh, a truck road; and what grows where (cover()).
import { noise2, fbm, smoothstep, clamp, lerp } from '../core/noise.js';
export const HAS_DRIFT = true, RIDGE_H = 56, ROAD_HALF_WIDTH = 2.9, ROAD_X_MIN = -400, ROAD_X_MAX = 520, crestZ = () => 0;
const ss = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
// ---- lines: x, z(, width or height)
const STREAM = [[64, 170, 9], [64, 70, 9], [56, 34, 9], [46, 0, 10]];
const RIVER = [[46, -30, 40], [41, -62, 20], [27, -130, 20], [8, -205, 22], [-13, -270, 24], [-30, -330, 28], [-30, -385, 28], [8, -436, 28], [60, -474, 30], [92, -530, 32], [92, -585, 34], [62, -640, 38], [34, -700, 48], [24, -760, 64], [22, -800, 80], [10, -900, 120], [40, -1100, 170], [-30, -1500, 240], [-220, -2300, 380]];
const GORGE = [[440, -298], [340, -276], [262, -264], [190, -262], [130, -276], [60, -274], [-13, -270]], FORDS = [[27, -130], [8, -205], [60, -474], [92, -560]];
const STRIP = [[334, -318], [250, -455], [162, -580]], RUNWAY = [[140, -716], [386, -716]], AIRFIELD = [[150, -706], [372, -706]];
const FIELD_PATH = [[-160, -176], [-196, -204], [-226, -222], [-250, -218]], PADDY_PATH = [[-226, -222], [-208, -252], [-186, -284], [-160, -312]];
const FLOODBANK = [[10, -132], [-14, -134], [-32, -160], [-62, -225], [-92, -285], [-104, -345], [-60, -352], [-38, -330], [-22, -270], [0, -205]];
const INNERBEND = [[10, -205], [30, -225], [46, -300], [66, -340], [70, -400], [84, -455], [60, -470], [8, -430], [-30, -385], [-30, -330], [-13, -270]];
const FIRE = [[-184, -540], [-138, -466], [-110, -392]], LAWN = [[-180, -562], [-32, -590], [116, -594]], APPROACH = [[400, -600], [340, -588], [296, -636], [118, -668], [118, -746], [400, -746]];
const PADS = { camp: [-14, 34, 30, 56], terrace: [-246, -226, 38], crest: [-318, -152, 20], village: [-90, -384, 50], temple: [-200, -562, 52, 16], ferry: [152, -584, 46], sawmill: [252, -455, 44], dugout: [-318, -672, 34], beach: [-66, -738, 26, 1.6], thumb: [385, -606, 11, 34], mill: [4, -56, 12], cave: [44, -11, 11, 5.5], rimS: [235, -227, 19, 29], rimN: [238, -303, 19, 29], burnt: [-138, -466, 26] };
const TRAILS = { west: [[-40, 14, 56], [-74, -4, 52], [-104, -30, 40], [-124, -62, 27], [-108, -94, 16], [-70, -112, 9], [-34, -118]], east: [[80, 18, 55.6], [122, 6, 53], [160, -22, 45], [182, -60, 37], [186, -100, 30], [168, -140]], gorgeUp: [[318, -271], [338, -262, 11], [354, -240, 20], [346, -212]], shrine: [[-252, -217, 16.4], [-274, -196, 27], [-304, -167, 42.8], [-317, -160, 42.8]], cutTop: [[250, -302, 29], [276, -308]], fieldsLow: [[-160, -176], [-196, -204], [-222, -222, 16.4]], rimW: [[190, -214], [222, -218, 29]], rimPath: [[290, -207], [250, -217, 29]], dyke: [[-229, -224, 16.4], [-206, -255, 12], [-186, -284]], thumb: [[330, -640], [352, -650, 9], [384, -651, 16], [414, -632, 22], [416, -604, 28], [402, -588, 32], [387, -600, 34]] };
/** the road of the trucks: from the east edge past the sawmill, through the ford, along the flood bank to the mill */
const ROADP = [[560, -428], [430, -442], [380, -448], [330, -462], [292, -480], [258, -486], [222, -490], [176, -484], [130, -478], [96, -475], [60, -474], [22, -470], [-12, -456], [-37, -432], [-50, -404], [-51, -372], [-58, -338], [-60, -305], [-53, -270], [-49, -238], [-37, -200], [-22, -166], [-6, -138], [3, -108], [3, -84]];
export const wl = (z) => 5 * (1 - clamp((-40 - z) / 720)), SWAMP = 5.4;
// distance to a polyline; D.d, D.w (third number, interpolated), D.s (way along it)
const D = { d: 0, w: 0, s: 0 };
function poly(x, z, P) {
  let best = 1e18, w = 0, s = 0, S = 0; const L = (P.L ||= P.slice(1).map((b, i) => Math.hypot(b[0] - P[i][0], b[1] - P[i][1])));
  for (let i = 0; i < L.length; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dz = b[1] - a[1], t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (L[i] * L[i])), ex = x - a[0] - dx * t, ez = z - a[1] - dz * t, d = ex * ex + ez * ez; if (d < best) { best = d; w = a[2] + (b[2] - a[2]) * t; s = S + t * L[i]; } S += L[i]; }
  D.d = Math.sqrt(best); D.w = w; D.s = s; return D.d;
}
/** the same, but Infinity when further away than `m` from its bounding box */
function near(x, z, P, m) { let b = P.B; if (!b) { b = P.B = [1e9, 1e9, -1e9, -1e9]; for (const p of P) { b[0] = Math.min(b[0], p[0]); b[1] = Math.min(b[1], p[1]); b[2] = Math.max(b[2], p[0]); b[3] = Math.max(b[3], p[1]); } } return x < b[0] - m || x > b[2] + m || z < b[1] - m || z > b[3] + m ? 1e9 : poly(x, z, P); }
const n1 = (x, z) => .6 * Math.sin(.021 * x + 1.3) * Math.sin(.017 * z + .4) + .4 * Math.sin(.053 * x + .7) * Math.cos(.049 * z), n2 = (x, z) => .5 * Math.sin(.19 * x + .3) * Math.sin(.17 * z) + .5 * Math.sin(.31 * x + .11 * z);
const hill = (x, z, cx, cz, rx, rz, H, flat) => { const d = Math.hypot((x - cx) / rx, (z - cz) / rz); return d >= 1 ? 0 : H * (1 - ss(flat, 1, d)); };
let level = 0; // 0 raw, 1 with pads, 2 with paths, 3 with the road
function ground(x, z) {
  const dr = poly(x, z, RIVER), rw = D.w; let h = wl(z) + 2 + .9 * n1(x, z) + .25 * n2(x, z) + 5 * ss(70, 280, dr), k, d;
  h += hill(x, z, -338, -160, 165, 135, 32, .12) + hill(x, z, 292, -262, 165, 118, 25, .25) + hill(x, z, -200, -562, 92, 88, 11, .4);
  let rough = 1;
  if ((d = Math.hypot(x + 250, z + 222)) < 78) { const rd = Math.min(poly(x, z, FIELD_PATH), poly(x, z, PADDY_PATH)); k = (1 - ss(62, 78, d)) * ss(1.6, 5, rd); const f = Math.floor(h); h = lerp(h, f + ss(.82, 1, h - f), k); rough *= 1 - k; }
  if ((d = Math.hypot(x + 160, z + 312)) < 62) { k = 1 - ss(44, 62, d); h = lerp(h, 6.4 + .5 * Math.floor(clamp((-x - 100) / 24, 0, 5)), k); rough *= 1 - k; }
  if ((d = Math.hypot(x + 325, z + 415)) < 66) { k = 1 - ss(44, 66, d); h = lerp(h, wl(z) + 2.65 + .75 * n2(x * 1.6, z * 1.6), k); }
  if ((d = Math.hypot(x + 32, z + 592)) < 84) { k = 1 - ss(56, 84, d); h = lerp(h, wl(z) + .25 + .35 * n2(x, z), k); rough *= 1 - .7 * k; }
  if ((d = near(x, z, AIRFIELD, 70)) < 70) { k = 1 - ss(42, 70, d); h = lerp(h, 4.6 + .1 * n2(x, z), k); rough *= 1 - k; }
  h += hill(x, z, 385, -606, 50, 50, 28, .15);
  const ax = Math.abs(x - 46), dd = 1.5 * n1(x * 2, 5) * ss(70, 160, ax) - z + ss(7, 20, ax) * (1 - ss(120, 190, ax)) * ss(3, -4, z) * (5.5 * fbm(x * .055, 3.3, 3, 41) + 2.2 * noise2(x * .30, z * .16, 42) + 1.4 * noise2(x * .75, z * .30, 43)), L = lerp(34, 150, ss(48, 130, ax)); if (dd < L + 1) { const t = clamp((dd > 60 ? dd : 2 * Math.log(1 + Math.exp(Math.max(-30, Math.min(30, dd / 2))))) / L), prof = Math.pow(1 - t, lerp(1.5, 1.9, ss(48, 130, ax))); if (prof > 0) h = h * (1 - ss(0, .5, prof)) + 56 * prof + .5 * n1(x, z) * ss(6, 30, -dd); if (ax < 50) rough *= 1 - .8 * ss(0, .1, prof) * (1 - ss(.985, 1, prof)); }
  h += rough * (.30 * fbm(x * .085, z * .085, 3, 21) + .07 * noise2(x * .33, z * .33, 22));                              // roots and hummocks
  if (z > -3 && (d = near(x, z, STREAM, 14)) < 14) h = lerp(h, Math.min(h, 54.9), 1 - ss(D.w / 2 - 1, D.w / 2 + 5, d));
  if ((d = near(x, z, GORGE, 27)) < 27) { const bed = lerp(8.2, wl(-270) - .45, clamp(D.s / 455)); h = lerp(Math.min(bed + .02 * d, h), h, ss(6, 27, d)); }
  if (z < -12) { if (dr < rw / 2 + 11) { let fk = 0; for (const f of FORDS) fk = Math.max(fk, 1 - ss(5, 16, Math.hypot(x - f[0], z - f[1]))); const wide = ss(-800, -1000, z), depth = lerp(1.15, .5, fk) + 3 * wide, p = clamp(dr / Math.max(rw / 2, 1)), W = wl(z); h = dr < rw / 2 ? Math.min(W - depth * (1 - p * p * p), h) : lerp(Math.min(W, h), h, ss(0, 11, dr - rw / 2)); } }
  if (level > 0) for (const n in PADS) { const [px, pz, r, H] = PADS[n], q = Math.hypot(x - px, z - pz); if (q < r) h = lerp(h, H, 1 - ss(.72 * r, r, q)); }
  if (level > 1) for (const n in TRAILS) if ((d = near(x, z, TRAILS[n], 9)) < 9) h = lerp(h, D.w, 1 - ss(2, 9, d));
  return h;
}
for (const n in TRAILS) for (const p of TRAILS[n]) if (p[2] === undefined) p[2] = Math.round(ground(p[0], p[1]) * 10) / 10;
for (const n in PADS) { const p = PADS[n]; if (p[3] === undefined) p[3] = Math.round(ground(p[0], p[1]) * 10) / 10; } level = 1; for (const n in PADS) if (PADS[n][3] === undefined) PADS[n][3] = ground(...PADS[n]); level = 2;
export const padHeight = (n) => PADS[n][3];
// ---- the road: a smooth curve through its points every 2 m, its own even height
const STEP = 2, R = (() => {
  const P = ROADP, o = []; const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t); const fine = []; for (let i = 0; i < P.length - 1; i++) { const a = P[Math.max(0, i - 1)], b = P[i], c = P[i + 1], d = P[Math.min(P.length - 1, i + 2)]; for (let k = 0; k < 40; k++) fine.push([cr(a[0], b[0], c[0], d[0], k / 40), cr(a[1], b[1], c[1], d[1], k / 40)]); } fine.push(P[P.length - 1]);
  let s = 0, next = 0; for (let i = 1; i < fine.length; i++) { const a = fine[i - 1], b = fine[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]); while (next <= s + l) { const t = (next - s) / l; o.push({ x: lerp(a[0], b[0], t), z: lerp(a[1], b[1], t), y: 0 }); next += STEP; } s += l; }
  const raw = o.map((p) => ground(p.x, p.z)), wet = o.map((p) => { const d = poly(p.x, p.z, RIVER); return d < D.w / 2 + 4 ? 1 : 0; }); let y = raw.slice(); for (let it = 0; it < 24; it++) y = y.map((v, i) => (wet[i] ? raw[i] : (y[Math.max(0, i - 1)] + 2 * v + y[Math.min(y.length - 1, i + 1)]) / 4)); o.forEach((p, i) => { p.y = y[i]; const a = o[Math.max(0, i - 1)], b = o[Math.min(o.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z); p.tx = -(b.x - a.x) / l; p.tz = -(b.z - a.z) / l; }); // the tangent points against the way driven, as u grows that way
  return o; })();
const cells = new Map(); R.forEach((p, i) => { for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const k = (Math.floor(p.x / 8) + a) * 4096 + Math.floor(p.z / 8) + b; (cells.get(k) || cells.set(k, []).get(k)).push(i); } });
const HALT = R.reduce((b, p, i) => (Math.hypot(p.x + 59, p.z + 300) < Math.hypot(R[b].x + 59, R[b].z + 300) ? i : b), 0) * STEP, U0 = HALT - 62; // the first truck stops at u = -62, on the flood bank in full view of the rim
const Q = { s: 0, lat: 0, d: 0, y: 0 };
function toRoad(x, z, far) { let L = cells.get(Math.floor(x / 8) * 4096 + Math.floor(z / 8)); if (!L) { if (!far) return null; L = R.keys(); } let best = 1e18, bi = 0; for (const i of L) { const d = (R[i].x - x) ** 2 + (R[i].z - z) ** 2; if (d < best) { best = d; bi = i; } } const p = R[bi], dx = x - p.x, dz = z - p.z, along = -(dx * p.tx + dz * p.tz); Q.s = bi * STEP + along; Q.lat = dx * -p.tz + dz * p.tx; const f = clamp(Q.s / STEP, 0, R.length - 1.001), i = f | 0; Q.y = lerp(R[i].y, R[i + 1].y, f - i); Q.d = Math.abs(along) > 3 ? Math.sqrt(best) : Math.abs(Q.lat); return Q; }
export const roadU = (p) => U0 - toRoad(p.x, p.z, 1).s, roadLat = (p) => toRoad(p.x, p.z, 1).lat;
export function roadPoint(u, o = {}) { const f = clamp((U0 - u) / STEP, 0, R.length - 1.001), i = f | 0, a = R[i], b = R[i + 1], k = f - i, over = (U0 - u) / STEP - f; o.x = lerp(a.x, b.x, k) - a.tx * over * STEP; o.z = lerp(a.z, b.z, k) - a.tz * over * STEP; o.tx = a.tx; o.tz = a.tz; o.y = heightAt(o.x, o.z); return o; }
export const roadZ = () => 1e5, roadDzDx = () => 0, roadDist = (x, z) => (toRoad(x, z) ? Q.d : 200), roadS = (x, z) => (toRoad(x, z) ? Q.s : -1), ROAD = R;
const RIDGES = (x, z) => { const a = Math.abs(noise2(x * .0011, z * .0011, 31)), b = Math.abs(noise2(x * .0027, z * .0027, 32)); return (1 - a) ** 3 * .75 + (1 - b) ** 3 * .25; };
export function heightAt(x, z) {
  let h = ground(x, z); const q = toRoad(x, z); if (q && q.d < 9) { const wet = z < -12 && poly(x, z, RIVER) < D.w / 2 + 2; if (!wet) h = lerp(h, q.y - .10 * (1 - ss(.35, .75, Math.abs(Math.abs(q.lat) - .85))) - .04, 1 - ss(2.9, 9, q.d)); }
  const far = Math.max(Math.abs(x) - 440, z - 74, -800 - z); if (far > 0) { const dr = poly(x, z, RIVER) - D.w / 2; const k = ss(0, 90, dr) * ss(20, 170, far); if (k > 0) h += k * (13 + 5 * fbm(x * .06, z * .06, 3, 33) + ss(80, 1500, far) * 210 * RIDGES(x, z) * ss(0, 500, dr)); } // beyond the edge the ground is drawn as the top of the forest
  return h;
}
export function normalAt(x, z, o = { x: 0, y: 1, z: 0 }, e = .25) { const dx = heightAt(x + e, z) - heightAt(x - e, z), dz = heightAt(x, z + e) - heightAt(x, z - e), l = Math.hypot(dx, 2 * e, dz); o.x = -dx / l; o.y = 2 * e / l; o.z = -dz / l; return o; }
/** March a ray against the terrain. Returns distance or -1. */
export function raycastTerrain(o, d, maxDist) {
  let t = 0, prev = o.y - heightAt(o.x, o.z), pt = 0; if (prev < 0) return 0;
  while (t < maxDist) { const step = Math.min(maxDist - t, clamp(prev * .6, .12, 25)); if (step <= 1e-6) break; pt = t; t += step; const g = o.y + d.y * t - heightAt(o.x + d.x * t, o.z + d.z * t);
    if (g < 0) { let a = pt, b = t; for (let i = 0; i < 14; i++) { const m = (a + b) / 2; if (o.y + d.y * m - heightAt(o.x + d.x * m, o.z + d.z * m) < 0) b = m; else a = m; } return (a + b) / 2; } prev = g; } return -1;
}
// ---- water
/** Height of the water surface here, or -99. */
export function waterAt(x, z) {
  if (z < -4) { const d = poly(x, z, RIVER); if (d < D.w / 2 + 4) return wl(z); } else if (near(x, z, STREAM, 9) < D.w / 2 + 2 && z > -3) return 55.15;
  if (Math.hypot(x + 325, z + 415) < 64) return SWAMP; if (near(x, z, GORGE, 9) < 7) return lerp(8.2, wl(-270) - .45, clamp(D.s / 455)) + .24; return -99;
}
export const lines = { STREAM, RIVER, GORGE, FORDS, STRIP, RUNWAY, LAWN, FIRE, FIELD_PATH, PADDY_PATH };
// ---- plants
const inside = (x, z, P) => { let r = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i][1] > z) !== (P[j][1] > z) && x < (P[j][0] - P[i][0]) * (z - P[i][1]) / (P[j][1] - P[i][1]) + P[i][0]) r = !r; return r; };
export const TYPES = ['open', 'low', 'reeds', 'rice', 'scrub', 'young', 'bamboo', 'hill', 'tall', 'burnt', 'water'], T_ = Object.fromEntries(TYPES.map((t, i) => [t, i]));
const C = { t: 8, h: 26 };
/** What grows at a place: C.t = number in TYPES, C.h = height of what blocks a high sight line. The later rule wins. */
export function cover(x, z, g = heightAt(x, z)) {
  let t = 8, h = 26; const put = (c, H, k) => { if (c) { h = H; t = k; } }, r = (cx, cz) => Math.hypot(x - cx, z - cz);
  put(g > 17, 12, 7); put(r(-200, -562) < 100, 13, 5); put(inside(x, z, APPROACH), 4, 4); put(r(126, -186) < 58, 14, 6); put(z > -48 && Math.abs(x - 46) < 78 + 9 * n1(z * 3, x), 5, 4); put(z > -2, 9, 7); put(r(34, 12) < 34, 0, 0); put(r(-14, 34) < 32, 0, 0); put(Math.abs(x - 46) < 42 && z > -62 && z < 2, .5, 1);
  put(r(50, -376) < 14, 7, 5); put(r(-250, -222) < 78, .6, 3); put(r(-160, -312) < 62, .6, 3); put(r(-318, -152) < 30, .6, 1); put(r(-52, -276) < 44, .9, 1); put(r(-46, -320) < 30, .9, 1); put(r(-90, -384) < 54, .3, 0);
  put(r(-138, -464) < 46, .5, 9); put(r(-200, -562) < 60, .4, 1); put(r(-32, -592) < 84, 2.4, 2); put(r(50, -590) < 40, 2.4, 2); put(r(152, -584) < 46, .3, 0); put(r(252, -455) < 44, .3, 0);
  put(near(x, z, STRIP, 27) < 27, .9, 1); put(near(x, z, RUNWAY, 30) < 30, .7, 1); put(r(100, -722) < 48, 1.5, 2); put(r(-66, -738) < 28, .2, 0); put(r(385, -606) < 52, 3, 4); put(r(385, -606) < 9, .3, 0); put(r(-318, -672) < 20, 7, 5);
  put(inside(x, z, INNERBEND), 3.5, 4); put(inside(x, z, FLOODBANK), 1, 1); put(r(4, -56) < 17, .4, 0); put(near(x, z, FIRE, 24) < 24 && r(-90, -384) > 56, .5, 9); put(near(x, z, LAWN, 24) < 24, .8, 1); put(near(x, z, AIRFIELD, 48) < 48, .7, 1);
  const dg = near(x, z, GORGE, 24); put(dg < 24, 3, 4); put(dg < 9, .3, 0); put(r(235, -228) < 20 || r(238, -300) < 22 || r(206, -236) < 14, .4, 1);
  if (z < -12) { const d = poly(x, z, RIVER); put(d < D.w / 2 + 9 && h > 2, 1.6, 2); put(d < D.w / 2, 0, 10); } if (z > -6) { const d = near(x, z, STREAM, 9); put(d < D.w / 2 + 3, .3, 1); }
  const q = roadDist(x, z); put(q < 9 && h > 1.5, 1, 1); put(q < 4.2 && t !== 10, .1, 0); C.t = t; C.h = h; return C;
}
export function surfaceAt(x, z) { const g = heightAt(x, z); if (waterAt(x, z) > g + .06) return 'water'; if (Math.abs(x) > 430 || roadDist(x, z) < 3.2) return 'road'; const t = cover(x, z, g).t; return t === 3 || t === 2 || t === 0 ? 'mud' : t === 7 && normalAt(x, z).y < .72 ? 'rock' : 'leaves'; }
export const gravelAt = () => 0;
