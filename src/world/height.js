// Single source of truth for ground shape: the desert (heightDesert.js) or the city (../city/height.js), chosen once at load.
import { CITY, JUNGLE } from '../core/map.js';
import * as D from './heightDesert.js';
import * as C from '../city/height.js';
import * as J from '../jungle/height.js';
const M = CITY ? C : JUNGLE ? J : D;
export const HAS_DRIFT = M.HAS_DRIFT, RIDGE_H = M.RIDGE_H, ROAD_HALF_WIDTH = M.ROAD_HALF_WIDTH, ROAD_X_MAX = M.ROAD_X_MAX, ROAD_X_MIN = M.ROAD_X_MIN, crestZ = M.crestZ, gravelAt = M.gravelAt, heightAt = M.heightAt, normalAt = M.normalAt, raycastTerrain = M.raycastTerrain, roadDist = M.roadDist, roadDzDx = M.roadDzDx, roadPoint = M.roadPoint, roadZ = M.roadZ, surfaceAt = M.surfaceAt, roadU = M.roadU, roadLat = M.roadLat, waterAt = M.waterAt;
