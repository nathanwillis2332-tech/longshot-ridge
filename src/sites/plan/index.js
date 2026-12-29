import { hamlet } from './hamlet.js';
import { roadhouse, checkpoint, watchpost, wreck, oasis, camp } from './others.js';
import { town, farm } from './town.js';
export const PLANS = { hamlet, town, farm, roadhouse, checkpoint, watchpost, wreck, oasis, camp };
export function buildPlan(only) { const r = []; for (const k in PLANS) if (!only || only.includes(k)) r.push(...PLANS[k]()); return r; }
