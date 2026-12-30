// Small helpers for what goes over the line.
import * as THREE from 'three';
const r4 = (v) => Math.round(v * 1e4) / 1e4;
/** A plain copy of numbers, texts, vectors and nested plain objects; everything else is left out. */
export function strip(o, d = 0) { if (o == null || typeof o === 'string' || typeof o === 'boolean') return o ?? undefined; if (typeof o === 'number') return Number.isFinite(o) ? r4(o) : undefined; if (typeof o === 'function' || d > 3) return undefined; if (o.isVector3) return { _v: [r4(o.x), r4(o.y), r4(o.z)] }; const p = Object.getPrototypeOf(o); if (p !== Object.prototype && p !== null) return undefined; const r = {}; for (const k in o) { const v = strip(o[k], d + 1); if (v !== undefined) r[k] = v; } return r; }
export function full(o) { if (o == null || typeof o !== 'object') return o; if (o._v) return new THREE.Vector3(...o._v); const r = {}; for (const k in o) r[k] = full(o[k]); return r; }
export const v3 = (v) => [r4(v.x), r4(v.y), r4(v.z)], un3 = (a) => new THREE.Vector3(a[0], a[1], a[2]);
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// 16 bit numbers: places to 1.4 cm over 900 m, heights to 5 mm, angles to 0.0001
export const PX = 72, ZO = 362, PY = 200, PA = 10000, PV = 1000, i16 = (v) => Math.max(-32768, Math.min(32767, Math.round(v)));
