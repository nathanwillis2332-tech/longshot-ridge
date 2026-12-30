// Places of the city map, in the shape the rest of the game expects (see world/layoutDesert.js).
import { heightAt } from './height.js';
export const MAP = { x0: -430, x1: 430, z0: -790, z1: 66 };
const S = (id, name, x, z, r) => ({ id, name, x, z, r, h: heightAt(x, z) });
export const SITES = [
  S('hill', 'Lantern Hill', 0, 16, 40), S('south', 'Lamp Arcade', -30, -122, 62), S('customs', 'Customs House', 20, -232, 44), S('hotel', 'Canal Hotel', -20, -352, 48), S('square', 'Bell Square', 0, -479, 62), S('oldtown', 'Old Town', -214, -366, 52), S('schools', 'Lane School', -228, -478, 46),
  S('depot', 'Tram Depot', -230, -608, 52), S('station', 'River Station', 0, -676, 62), S('tower', 'Tower Site', 222, -600, 48), S('harbour', 'Harbour Sheds', 290, -388, 60), S('hall', 'Market Hall', 224, -236, 50), S('market', 'Market Place', 222, -122, 48), S('cemetery', 'Old Cemetery', -246, -14, 48), S('hospital', 'Mirel Hospital', 300, 14, 60),
];
export const OUTPOSTS = [], ROCKS = [], SHELVES = [], CROSSINGS = [], KNOLL = { x: 0, z: 16, r: 1, h: 0 };
export const wadiX = () => 1e4, wadiDist = () => 1e4, wadiMask = () => 0, trailAt = () => null;
/** Way down from the start: the wide stairs, then the street. */
export const TRAIL = [[0, 24, 18], [0, -24, 18], [0, -56, 0], [3, -80, 0], [3, -120, 0], [3, -180, 0], [3, -240, 0]];
export const GARRISON = [{ site: 'south', n: 3 }, { site: 'customs', n: 4 }, { site: 'hotel', n: 4 }, { site: 'oldtown', n: 3 }, { site: 'square', n: 4 }, { site: 'station', n: 2 }];
export const HOSTILES = 40; // 20 in the trucks + 20 in the houses
export const CACHES = [{ id: 'spawn', x: 5, z: 18, site: null }, { id: 'south', site: 'south' }, { id: 'customs', site: 'customs' }, { id: 'hotel', site: 'hotel' }, { id: 'oldtown', site: 'oldtown' }, { id: 'square', site: 'square' }, { id: 'station', site: 'station' }];
export const WEAPON_SPAWNS = [{ weapon: 'shotgun', site: 'south' }, { weapon: 'rpg', site: 'customs' }, { weapon: 'dmr', site: 'customs' }, { weapon: 'gl', site: 'hotel' }, { weapon: 'amr', site: 'hotel' }, { weapon: 'lmg', site: 'square' }, { weapon: 'smg', site: 'oldtown' }, { weapon: 'mmg', site: 'station' }];
