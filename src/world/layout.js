// Where things are on the walkable map: the desert (layoutDesert.js) or the city (../city/layout.js), chosen once at load.
import { CITY, JUNGLE } from '../core/map.js';
import * as D from './layoutDesert.js';
import * as C from '../city/layout.js';
import * as J from '../jungle/layout.js';
const M = CITY ? C : JUNGLE ? J : D;
export const ARMS = M.ARMS, CACHES = M.CACHES, CROSSINGS = M.CROSSINGS, GARRISON = M.GARRISON, HOSTILES = M.HOSTILES, KNOLL = M.KNOLL, MAP = M.MAP, OUTPOSTS = M.OUTPOSTS, ROCKS = M.ROCKS, SHELVES = M.SHELVES, SITES = M.SITES, TRAIL = M.TRAIL, WEAPON_SPAWNS = M.WEAPON_SPAWNS, trailAt = M.trailAt, wadiDist = M.wadiDist, wadiMask = M.wadiMask, wadiX = M.wadiX, WAYS = M.WAYS;
