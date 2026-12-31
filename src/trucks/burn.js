// How a wreck burns down. Everything burns for half a minute, then one place after the other goes out; the column gets thinner and paler; after two minutes it only smoulders: a small flame that comes and goes, seams that glow,
// a thread of grey smoke. After five and a half minutes it is cold. Nothing here is made anew: the fires and the smoke belong to the wreck since it blew up (Truck._burnWreck).
import { clamp } from '../core/noise.js';
export const BURN = { full: 32, out: { win1: 62, win0: 70, fire2: 80, bed: 98, tyre: 112, fire: 124 }, smoulder: 124, ember: 230, cold: 330 };
const SOOT = [0.062, 0.056, 0.052], ASH = [0.30, 0.285, 0.265];
const ease = (a, b, t) => { const k = clamp((t - a) / (b - a)); return k * k * (3 - 2 * k); };
/** How strongly the wreck burns (1 .. 0), smokes and glows t seconds after the blast. */
export function burnAt(t, o = {}) {
  o.fire = 1 - 0.55 * ease(BURN.full, BURN.smoulder, t); o.smoke = t > BURN.cold ? 0 : t > BURN.smoulder ? 0.34 - 0.24 * ease(BURN.smoulder, BURN.cold, t) : 1.5 - 1.16 * ease(BURN.full, BURN.smoulder, t); o.pale = ease(BURN.full + 30, BURN.smoulder + 20, t);
  o.heat = Math.max(1 - t / 16, t < BURN.cold ? 0.24 * (1 - ease(BURN.ember, BURN.cold, t)) : 0); o.sound = t < BURN.full ? 1 : t < BURN.ember ? 1 - 0.85 * ease(BURN.full, BURN.smoulder, t) : 0; return o;
}
const now = {};
export function burnDown(truck) {
  const X = truck._fx, t = truck.wreckT, B = burnAt(t, now), u = truck.model.u; u.uHeat.value = B.heat * (t > 16 ? 0.85 + 0.15 * Math.sin(t * 1.7 + truck.id) : 1); if (t < BURN.full) return;
  for (const k in BURN.out) { const f = X[k]; if (!f) continue; const end = BURN.out[k]; if (k === 'fire' && t >= end) { if (t < BURN.ember) f.set(0.030 + 0.035 * Math.max(0, Math.sin(t * 0.55 + truck.id))); else { f.stop(); X[k] = null; } } else if (t >= end) { f.stop(); X[k] = null; } else f.set(Math.max(0.03, 1 - (t - BURN.full) / (end - BURN.full)) ** 1.3); }
  if (X.smoke) { if (!B.smoke) { X.smoke.stop(); X.smoke = null; } else { const c = (truck.ash ||= [...SOOT]); for (let i = 0; i < 3; i++) c[i] = SOOT[i] + (ASH[i] - SOOT[i]) * B.pale; (truck.haze ||= { intensity: 1, color: c }).intensity = B.smoke; X.smoke.set(truck.haze); } }
  if (X.loop) { if (!B.sound) { X.loop.stop?.(); X.loop = null; } else { (truck.roar ||= { gain: 1 }).gain = B.sound; X.loop.set?.(truck.roar); } }
}
