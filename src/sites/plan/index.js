import { hamlet } from './hamlet.js';
import { roadhouse, checkpoint, watchpost, wreck, oasis, camp } from './others.js';
import { approach, fold } from './approach.js';
import { town, farm } from './town.js';
import { CITY, JUNGLE } from '../../core/map.js';
import { city } from '../../city/plan.js';
import { jungle } from '../../jungle/plan.js';
export const PLANS = CITY ? { city } : JUNGLE ? { jungle } : { hamlet, town, farm, roadhouse, checkpoint, watchpost, wreck, oasis, camp, approach, fold };
export function buildPlan(only) { const r = []; for (const k in PLANS) if (!only || only.includes(k)) r.push(...PLANS[k]()); return r; }
