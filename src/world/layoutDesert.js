// Where things are on the walkable map. Used by terrain shape, sites, scatter, AI and player limits. (x east+, z north-)
import { noise2, smoothstep, clamp } from '../core/noise.js';
import { mode } from '../core/mode.js';
export const MAP = { x0: -430, x1: 430, z0: -790, z1: 66 };        // player may walk anywhere in here
export const SITES = [
  // pad: ground is levelled inside r*0.7 and blended out to r. h: extra height, null = level to local ground
  { id: 'hamlet',     name: 'mud-brick hamlet, 8 buildings, walls, alleys', x: -128, z: -474, r: 58, h: 0.5 },
  { id: 'town',       name: 'little town: main street, square, shops, school, 12 buildings', x: 30, z: -484, r: 47, h: 0.5 },
  { id: 'farm',       name: 'farm on the way to the road, two houses', x: 122, z: -256, r: 24, h: 0.4 },
  { id: 'roadhouse',  name: 'house + walled yard on the near side of the road', x: -112, z: -402, r: 17, h: 0.4 },
  { id: 'checkpoint', name: 'abandoned fuel stop / checkpoint', x: 188, z: -392, r: 21, h: 0.4 },
  { id: 'watchpost',  name: 'ruined stone watchtower on a knoll', x: -285, z: -318, r: 15, h: 15 },
  { id: 'wreck',      name: 'half buried cargo plane fuselage', x: 92, z: -566, r: 24, h: 0.6 },
  { id: 'oasis',      name: 'dry well with palms and a goat shelter', x: 268, z: -610, r: 34, h: -1.6 },
  { id: 'camp',       name: 'herder tents and stone pens', x: -40, z: -236, r: 18, h: 0.3 },
];
/** Small places with cover that stand on the ground as it is: no levelled pad, no name on the compass. Plans in sites/plan/approach.js. spots = [x, z, r] kept free of plants. */
export const OUTPOSTS = [
  { id: 'approach', x: -4, z: -330, r: 90, spots: [[-38, -212, 5.5], [-10, -258, 6.5], [3, -292, 5.5], [-21, -322, 5], [13, -336, 5], [-7, -366, 6.5], [22, -374, 6], [2, -391, 5], [-14, -391, 3.5], [8, -426, 5]] },
  { id: 'fold', x: 0, z: -590, r: 40, spots: [[0, -600, 7], [11, -574, 5], [-14, -556, 4]] },
];
export const ROCKS = [ // big climb-around rock formations / boulder fields used as cover
  { x: 232, z: -232, r: 34, h: 13 }, { x: -196, z: -196, r: 30, h: 11 }, { x: 40, z: -312, r: 17, h: 5 }, { x: -20, z: -634, r: 30, h: 12 },
  { x: 330, z: -470, r: 26, h: 9 }, { x: -300, z: -560, r: 32, h: 14 }, { x: -86, z: -330, r: 12, h: 4 }, { x: 118, z: -470, r: 11, h: 3.5 }, { x: -200, z: -690, r: 24, h: 9 }, { x: 170, z: -700, r: 28, h: 12 },
];
/** Rock shelves a marksman can walk up to: broken ledges climbing from `from` to a flat top at `top`, looking along `yaw`. f = index in ROCKS. Built in formations.js. */
export const SHELVES = [
  { f: 2, from: [24.5, -314], top: [32.5, -326.5], h: 3.1, yaw: Math.PI },   // 115 m from the road: convoy stop and the length of the town's main street
  { f: 3, from: [2, -628], top: [-9, -612], h: 4.4, yaw: 0.18 },            // behind the town: school, back yards and the road beyond
];
export const KNOLL = { x: -285, z: -318, r: 78, h: 15 };
/** Dry river bed: x of the centre line for a given z. Runs from the ridge foot through a road ford to the far dunes. */
export const wadiX = (z) => 80 + 45 * Math.sin(z * 0.013 + 1) + 18 * Math.sin(z * 0.031);
const wadiD = (z) => 45 * 0.013 * Math.cos(z * 0.013 + 1) + 18 * 0.031 * Math.cos(z * 0.031);
export const wadiDist = (x, z) => (x - wadiX(z)) / Math.sqrt(1 + wadiD(z) ** 2);
/** Places where goats and people have trodden the banks down: gentle ramps on both sides (elsewhere the bank is too steep to climb). z of each crossing. */
export const CROSSINGS = [-224, -286, -340, -388, -478, -560, -648, -742];
/** 0..1 how deep inside the wadi (1 = bed) */
export function wadiMask(x, z) {
  if (z > -140 || z < -860) return 0; const d = Math.abs(wadiDist(x, z)); if (d > 25) return 0; let k = 0; for (const c of CROSSINGS) { const e = Math.abs(z - c); if (e < 13) k = Math.max(k, 1 - smoothstep(4, 13, e)); } if (d > 16 && k === 0) return 0;
  const w = (5.2 + 1.6 * noise2(z * 0.03, 1.1, 81) + 0.7 * noise2(x * 0.2, z * 0.2, 82)) * (1 - 0.45 * k), b = (5.5 + 2 * noise2(z * 0.05, 5.5, 83)) * (1 - k) + 14 * k;
  return (1 - smoothstep(w, w + b, d)) * smoothstep(-140, -185, z) * smoothstep(-860, -780, z);
}
/** Footpath from the spawn plateau down the ridge face to the valley. [x, z, y] */
export const TRAIL = [[-24, 10, 54.0], [-34, -4, 51.5], [-54, -24, 42.5], [-73, -52, 30.5], [-53, -88, 17.0], [-32, -122, 7.6], [-46, -168, 1.0], [-42, -200, 0.4]];
export function trailAt(x, z) { // -> {d: distance, y} or null
  if (z > 24 || z < -214 || x < -96 || x > -4) return null; let best = 1e9, by = 0;
  for (let i = 0; i < TRAIL.length - 1; i++) { const a = TRAIL[i], b = TRAIL[i + 1], dx = b[0] - a[0], dz = b[1] - a[1]; const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)); const d = Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t); if (d < best) { best = d; by = a[2] + (b[2] - a[2]) * t; } }
  return best < 11 ? { d: best, y: by } : null;
}
/** Fighters who are not in the convoy: which places they may hold, w = how much each one matters, main = one of these is always held, max = how many men at most (soldiers/deploy.js). */
export const GARRISON = [
  { site: 'hamlet', w: 4, main: 1 }, { site: 'town', w: 4, main: 1 }, { site: 'farm', w: 2, max: 4 }, { site: 'checkpoint', w: 1.8, max: 3 }, { site: 'watchpost', w: 1.2, max: 2 }, { site: 'wreck', w: 1.6, max: 3 }, { site: 'roadhouse', w: 1.8, max: 3 }, { site: 'oasis', w: 1.4, max: 3 }, { site: 'camp', w: 1.2, max: 3 },
];
/** Their weapons: marksman's rifles, launchers, short guns, ARs; the rest have an AK. */
export const ARMS = { dmr: mode.rules.towerMarksmen ?? 2, rpg: 1, smg: 2, ar: 3 };
export const HOSTILES = 40; // 20 convoy + 16 garrison + 4 riders (animals/index.js)
/** Where people walk: tracks between the settlements and the river bed. [id, kind, points] (enemies/places.js) */
export const WAYS = [
  { id: 'down', kind: 'path', pts: TRAIL.map((q) => [q[0], q[1]]) }, { id: 'approach', kind: 'path', pts: [[-42, -200], [-38, -232], [-12, -262], [2, -300], [-6, -340], [-4, -392], [2, -424]] },
  { id: 'west', kind: 'track', pts: [[-40, -236], [-86, -300], [-108, -380], [-118, -424], [-128, -474]] }, { id: 'villages', kind: 'track', pts: [[-128, -474], [-70, -482], [-20, -478], [30, -484]] }, { id: 'back', kind: 'track', pts: [[30, -484], [36, -530], [70, -556], [92, -566], [180, -590], [268, -610]] },
  { id: 'farm', kind: 'track', pts: [[-12, -262], [60, -268], [122, -256], [150, -320], [176, -376], [188, -392]] }, { id: 'east', kind: 'track', pts: [[188, -392], [214, -470], [240, -548], [268, -610]] }, { id: 'knoll', kind: 'track', pts: [[-108, -380], [-180, -360], [-250, -334], [-285, -318]] }, { id: 'hills', kind: 'track', pts: [[-128, -474], [-150, -560], [-90, -620], [-20, -600], [30, -540]] },
  { id: 'wadi', kind: 'bed', pts: Array.from({ length: 30 }, (_, i) => [wadiX(-196 - i * 19), -196 - i * 19]) },
];

/** Ammunition caches (refill everything) and weapons lying in the world. y is resolved with solids.floorAt; SITES places the crate/rack props and may nudge them. */
export const CACHES = [
  { id: 'spawn', x: 7, z: 21, site: null }, { id: 'camp', site: 'camp' }, { id: 'watchpost', site: 'watchpost' }, { id: 'checkpoint', site: 'checkpoint' },
  { id: 'roadhouse', site: 'roadhouse' }, { id: 'hamletA', site: 'hamlet' }, { id: 'hamletB', site: 'hamlet' }, { id: 'wreck', site: 'wreck' }, { id: 'oasis', site: 'oasis' }, { id: 'townA', site: 'town' }, { id: 'townB', site: 'town' }, { id: 'farm', site: 'farm' }, { id: 'approach', site: 'approach' },
];
export const WEAPON_SPAWNS = mode.spots || [
  { weapon: 'dmr', site: 'camp' }, { weapon: 'amr', site: 'watchpost' }, { weapon: 'rpg', site: 'checkpoint' }, { weapon: 'smg', site: 'roadhouse' },
  { weapon: 'rpg', site: 'hamlet' }, { weapon: 'ak', site: 'hamlet' }, { weapon: 'smg', site: 'wreck' }, { weapon: 'dmr', site: 'oasis' }, { weapon: 'rpg', site: 'town' }, { weapon: 'smg', site: 'town' }, { weapon: 'ak', site: 'farm' },
  { weapon: 'lmg', site: 'camp' }, { weapon: 'mmg', site: 'checkpoint' }, { weapon: 'shotgun', site: 'town' }, { weapon: 'gl', site: 'town' }, { weapon: 'shotgun', site: 'roadhouse' }, { weapon: 'gl', site: 'watchpost' },
];
