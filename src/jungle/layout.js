// Places of the jungle map, in the shape the rest of the game expects (see world/layoutDesert.js).
import { heightAt } from './height.js';
import { paths } from './map.js';
export const MAP = { x0: -430, x1: 430, z0: -790, z1: 66 };
const S = (id, name, x, z, r) => ({ id, name, x, z, r, h: heightAt(x, z) });
export const SITES = [
  S('camp', 'Heron Camp', -14, 34, 28), S('mill', 'Old Mill', 4, -56, 16), S('roots', 'Root Maze', -122, -150, 40), S('terraces', 'Stair Fields', -250, -222, 60), S('crest', 'Shrine Hill', -318, -152, 24), S('gardens', 'River Gardens', -52, -278, 34),
  S('village', 'Lowbank', -90, -384, 52), S('walk', 'Sky Walk', 36, -364, 32), S('bamboo', 'Bamboo Halls', 126, -186, 46), S('gorge', 'Echo Gorge', 235, -265, 46), S('swamp', 'Drowned Wood', -325, -415, 50), S('burnt', 'Black Acre', -138, -466, 34),
  S('temple', 'Old Stairs', -200, -562, 54), S('sawmill', 'Sawmill', 252, -455, 42), S('ferry', 'Ferry Yard', 152, -584, 44), S('dugout', 'Snake Dugouts', -318, -672, 34), S('beach', 'Grey Beach', -66, -738, 26), S('field', 'Kite Field', 262, -712, 60), S('thumb', 'The Thumb', 385, -606, 26),
];
export const OUTPOSTS = [], ROCKS = [], SHELVES = [], CROSSINGS = [], KNOLL = { x: -14, z: 24, r: 1, h: 0 };
export const wadiX = () => 1e4, wadiDist = () => 1e4, wadiMask = () => 0, trailAt = () => null;
/** Way down from the start: the west path, then the river path. */
export const TRAIL = [[-14, 24, 56], [-40, 14, 56], [-74, -4, 52], [-104, -30, 40], [-124, -62, 27], [-108, -94, 16], [-70, -112, 9], [-34, -118, 6], [-24, -160, 6], [-16, -205, 5], [-36, -250, 5]];
/** Which places the men on foot may hold (see world/layoutDesert.js). */
export const GARRISON = [{ site: 'village', w: 4, main: 1 }, { site: 'terraces', w: 2 }, { site: 'walk', w: 1.6, max: 2 }, { site: 'temple', w: 2.6 }, { site: 'sawmill', w: 2.4, main: 1, max: 4 }, { site: 'ferry', w: 2.8, main: 1 }, { site: 'swamp', w: 2.4, max: 4 }, { site: 'dugout', w: 2.2, max: 4 }, { site: 'field', w: 2.4 }, { site: 'gardens', w: 1.6, max: 3 }, { site: 'mill', w: 1, max: 2 }, { site: 'gorge', w: 1.4, max: 3 }, { site: 'burnt', w: 1.4, max: 3 }, { site: 'bamboo', w: 1, max: 3 }];
export const ARMS = { dmr: 7, smg: 11, ar: 1 };
export const HOSTILES = 40; // 20 in the trucks + 20 in the villages and the yards
export const CACHES = [{ id: 'spawn', x: -24, z: 30, site: null }, { id: 'mill', site: 'mill' }, { id: 'terraces', site: 'terraces' }, { id: 'village', site: 'village' }, { id: 'temple', site: 'temple' }, { id: 'sawmill', site: 'sawmill' }, { id: 'ferry', site: 'ferry' }];
export const WEAPON_SPAWNS = [{ weapon: 'shotgun', site: 'mill' }, { weapon: 'smg', site: 'terraces' }, { weapon: 'rpg', site: 'village' }, { weapon: 'dmr', site: 'village' }, { weapon: 'gl', site: 'sawmill' }, { weapon: 'lmg', site: 'temple' }, { weapon: 'amr', site: 'ferry' }, { weapon: 'mmg', site: 'ferry' }];
/** Where people walk. */
export const WAYS = paths.map(([id, kind, pts]) => ({ id, kind, pts }));
