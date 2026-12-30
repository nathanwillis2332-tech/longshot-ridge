import { CITY, JUNGLE } from './map.js';
import { mode, SAVE } from './mode.js';
// maxPx / minPx: how many pixels are really rendered, in millions. The screen's own density is used up to maxPx; the automatic scaler never goes under minPx.
const P = {
  high:   { maxPx: 3.7, minPx: 1.15, msaa: 4, shadowSize: 2048, shadowCascades: 3, grass: 1.0,  particles: 1.0,  haze: true,  bloom: true,  lodBias: 1.0, texSize: 2048, terrainDetail: 1.0,  secondary: true },
  medium: { maxPx: 2.1, minPx: 0.92, msaa: 2, shadowSize: 1536, shadowCascades: 3, grass: 0.6,  particles: 0.65, haze: true,  bloom: true,  lodBias: 0.8, texSize: 2048, terrainDetail: 0.75, secondary: true },
  low:    { maxPx: 1.25, minPx: 0.72, msaa: 0, shadowSize: 1024, shadowCascades: 2, grass: 0.25, particles: 0.35, haze: false, bloom: false, lodBias: 0.5, texSize: 1024, terrainDetail: 0.5,  secondary: false },
};
/** First visit: guess from the graphics chip. The player can always override in the menu. */
function guess() {
  try {
    if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) return 'low';
    const c = document.createElement('canvas'), g = c.getContext('webgl2'); if (!g) return 'low'; const e = g.getExtension('WEBGL_debug_renderer_info'), n = String(e ? g.getParameter(e.UNMASKED_RENDERER_WEBGL) : g.getParameter(g.RENDERER)); g.getExtension('WEBGL_lose_context')?.loseContext();
    if (/swiftshader|llvmpipe|basic render|microsoft/i.test(n)) return 'low'; if (/intel/i.test(n) && !/arc/i.test(n)) return 'low'; if (/radeon(\(tm\))? (graphics|vega)|apple m[12]\b|mali|adreno|gtx (9|10[0-5])|mx\d/i.test(n)) return 'medium';
  } catch {}
  return 'high';
}
/** Small things remembered on this device (names begin with the mode's own prefix, core/mode.js). Private windows and blocked storage simply forget. */
export const prefs = {
  get(k, d) { try { const v = localStorage.getItem(SAVE + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem(SAVE + k, JSON.stringify(v)); } catch {} },
};
/** spread: how far hostile fire scatters. hurt: share of a hit you take. solve: aim help, the round lands on the dot and a ring shows the lead (combat/aimhelp.js). mark: ticks when a round lands. */
export const DIFFICULTY = mode.difficulty || {
  easy: { label: 'Easy', spread: 1.6, hurt: 0.55, solve: true, mark: true },
  normal: { label: 'Normal', spread: 1, hurt: 1, solve: true, mark: true },
  hard: { label: 'Hard', spread: 0.72, hurt: 1.35, solve: false, mark: false },
};
/** Where a mission begins. y is the ground there; yaw 0 faces +z (south). */
export const STARTS = mode.starts || (JUNGLE ? { ridge: { label: 'Falls Rim', x: 31, z: 4.6, yaw: Math.PI }, town: { label: 'Shrine Hill', x: -303, z: -166, yaw: 2.6 } } : CITY ? { ridge: { label: 'Hill', x: 2.2, z: -21.5, yaw: Math.PI }, town: { label: 'Cemetery', x: -228, z: -24, yaw: Math.PI } } : { ridge: { label: 'Ridge', x: 0, z: 26, yaw: Math.PI }, town: { label: 'Town', x: -0.4, z: -600, yaw: 0.2 } });
const FIRST = Object.keys(STARTS)[0];
export function setDifficulty(ctx, k, keep = true) { if (!DIFFICULTY[k]) k = 'normal'; const S = ctx.settings; S.difficulty = k; S.rule = DIFFICULTY[k]; if (ctx.enemies && mode.soldiers) ctx.enemies.difficulty = S.rule.spread * (ctx.waves?.rule.spread ?? 1); if (keep) { prefs.set('difficulty', k); S.aim = null; prefs.set('aim', null); } ctx.events.emit('settings:difficulty', { id: k }); }
export function setStart(ctx, k, keep = true) { if (!STARTS[k]) k = FIRST; ctx.settings.start = k; if (keep) prefs.set('start', k); }
/** Phones and tablets: a page that takes too much graphics memory is frozen or thrown out by the system, so every level has a tighter version. */
export const PHONE = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches));
const POCKET = { high: { maxPx: 1.7, minPx: 0.8, msaa: 2, shadowSize: 1024, texSize: 1024, particles: 0.65, grass: 0.6, lodBias: 0.8 }, medium: { maxPx: 1.25, minPx: 0.65, msaa: 2, shadowSize: 1024, texSize: 1024, particles: 0.5, grass: 0.45, lodBias: 0.65 }, low: { maxPx: 0.95, minPx: 0.55, shadowSize: 1024, texSize: 512 } };
export function makeSettings(q) {
  let s = q; try { s ||= localStorage.getItem(SAVE + 'quality'); } catch {}
  if (!P[s]) s = guess(); const U = typeof location === 'undefined' ? new URLSearchParams() : new URLSearchParams(location.search), auto = U.get('auto') === '0' || U.get('bot') === '1', pick = (k, T, d) => { const v = U.get(k) || (auto ? d : prefs.get(k, d)); return T[v] ? v : d; };
  const difficulty = pick('difficulty', DIFFICULTY, 'normal'); const phone = PHONE || U.get('phone') === '1'; return { quality: s, ...P[s], ...(phone ? POCKET[s] : {}), phone, blood: U.has('blood') ? U.get('blood') !== '0' : prefs.get('blood', true) !== false, presets: P, difficulty, rule: DIFFICULTY[difficulty], start: pick('start', STARTS, FIRST), ...Object.fromEntries(Object.entries(mode.choices || {}).map(([k, T]) => [k, pick(k, T, Object.keys(T)[0])])), aim: U.has('aim') ? U.get('aim') !== '0' : auto ? false : prefs.get('aim', null), aimHelp: U.has('help') ? U.get('help') !== '0' : auto || prefs.get('aimhelp', true), shake: auto ? 1 : +prefs.get('shake', 1) };
}
