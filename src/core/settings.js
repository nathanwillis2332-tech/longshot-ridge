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
/** Phones and tablets: a page that takes too much graphics memory is frozen or thrown out by the system, so every level has a tighter version. */
export const PHONE = typeof navigator !== 'undefined' && (/iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1) || (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches));
const POCKET = { high: { maxPx: 1.7, minPx: 0.8, msaa: 2, shadowSize: 1024, texSize: 1024, particles: 0.65, grass: 0.6, lodBias: 0.8 }, medium: { maxPx: 1.25, minPx: 0.65, msaa: 2, shadowSize: 1024, texSize: 1024, particles: 0.5, grass: 0.45, lodBias: 0.65 }, low: { maxPx: 0.95, minPx: 0.55, shadowSize: 1024, texSize: 512 } };
export function makeSettings(q) {
  let s = q; try { s ||= localStorage.getItem('lr.quality'); } catch {}
  if (!P[s]) s = guess();
  const phone = PHONE || /[?&]phone=1/.test(location.search); return { quality: s, ...P[s], ...(phone ? POCKET[s] : {}), phone, presets: P };
}
