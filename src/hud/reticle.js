// First focal plane reticle and the small readouts, drawn on a 2D canvas at device resolution.
// Proportions measured from the reference frames (1320x715): gap 10 px, hash 5 px, long hash every fifth 9 px, posts start 475 px out and thin away over 110 px,
// lower post 243..298 px down, upper line ends 277 px up, open red centre 1.7 px.
import { FONT } from './font.js';
const INK = '20,15,11';
export const STEPS = [0.5, 1, 2, 5, 10];
export const pxPerMrad = (h, fov) => (h / 2) / Math.tan(fov * Math.PI / 360) / 1000;
/** hash spacing in milliradians for this zoom */
export function hashStep(h, fov) { const k = pxPerMrad(h, fov), min = 19 * h / 720; for (const s of STEPS) if (s * k >= min) return s; return 10; }

export function drawReticle(g, W, H, fov, alpha = 1, kind = 'bolt') { // W, H in device pixels
  const S = H / 715, line = Math.max(1, Math.round(1.05 * S)), odd = line % 2 ? 0.5 : 0, cx = Math.floor(W / 2) + odd, cy = Math.floor(H / 2) + odd, c = (a) => `rgba(${INK},${a * alpha})`;
  const gap = 10 * S, postX = Math.min(0.36 * W, 0.664 * H), fadeX = postX + 110 * S, endX = W / 2 + 2, postY = 0.340 * H, fadeY = 0.417 * H, topY = 0.387 * H;
  g.lineCap = 'butt'; g.lineWidth = line; g.strokeStyle = c(0.9); g.beginPath();
  g.moveTo(cx - postX, cy); g.lineTo(cx - gap, cy); g.moveTo(cx + gap, cy); g.lineTo(cx + postX, cy); g.moveTo(cx, cy - topY); g.lineTo(cx, cy - gap); g.moveTo(cx, cy + gap); g.lineTo(cx, cy + postY); g.stroke();
  // hashes: true angles (tangent plane), so they mean the same thing at any zoom
  const step = hashStep(H, fov), f = (H / 2) / Math.tan(fov * Math.PI / 360), s = 2.7 * S, l = 4.6 * S; g.beginPath();
  for (let i = 1; i < 400; i++) { const d = f * Math.tan(i * step / 1000), r = i % 5 ? s : l, p = Math.round(d); if (d > Math.max(postX, topY)) break; if (d < gap) continue;
    if (d < postX - 3 * S) { g.moveTo(cx + p, cy - r); g.lineTo(cx + p, cy + r); g.moveTo(cx - p, cy - r); g.lineTo(cx - p, cy + r); }
    if (d < postY - 3 * S) { g.moveTo(cx - r, cy + p); g.lineTo(cx + r, cy + p); } if (d < topY - 2 * S) { g.moveTo(cx - r, cy - p); g.lineTo(cx + r, cy - p); } }
  g.stroke();
  // posts: full weight at the inner end, thinning and fading outward
  const t = 1.45 * S, th = line / 2, post = (x0, y0, x1, y1, x2, y2, e) => { const dx = Math.sign(x1 - x0), dy = Math.sign(y1 - y0), gr = g.createLinearGradient(x0, y0, x1, y1); gr.addColorStop(0, c(0.96)); gr.addColorStop(0.55, c(0.9)); gr.addColorStop(1, c(e)); g.fillStyle = gr; g.beginPath(); g.moveTo(x0 - dy * t, y0 - dx * t); g.lineTo(x0 + dy * t, y0 + dx * t); g.lineTo(x1 + dy * th, y1 + dx * th); g.lineTo(x1 - dy * th, y1 - dx * th); g.fill(); if (x2 != null) { g.strokeStyle = c(e); g.beginPath(); g.moveTo(x1, y1); g.lineTo(x2, y2); g.stroke(); } };
  if (endX > postX) { const fx = Math.min(fadeX, endX); post(cx - postX, cy, cx - fx, cy, cx - endX, cy, 0.62); post(cx + postX, cy, cx + fx, cy, cx + endX, cy, 0.62); } post(cx, cy + postY, cx, cy + fadeY, null, null, 0);
  if (kind === 'dmr') { // a sparse tree of windage dots under the centre for quick holds
    g.fillStyle = c(0.85); const dr = Math.max(0.7, 0.85 * S); for (let i = 2; i < 40; i += 2) { const y = f * Math.tan(i * step / 1000); if (y > postY - 6 * S) break; for (let j = 1; j <= Math.min(4, 1 + i / 2); j++) for (const q of [-1, 1]) { g.beginPath(); g.arc(cx + q * f * Math.tan(j * step / 1000), cy + y, dr, 0, 7); g.fill(); } }
  } else if (kind === 'amr') { // heavy glass: brackets on the holds instead of hashes, wider toward the bottom
    g.strokeStyle = c(0.9); g.lineWidth = line; g.beginPath(); for (let i = 5; i < 60; i += 5) { const y = Math.round(f * Math.tan(i * step / 1000)); if (y > postY - 4 * S) break; const w = (10 + i * 0.9) * S; g.moveTo(cx - w, cy + y); g.lineTo(cx - w * 0.45, cy + y); g.moveTo(cx + w * 0.45, cy + y); g.lineTo(cx + w, cy + y); } g.stroke();
  }
  // open centre
  g.lineWidth = Math.max(1, 1.05 * S); g.strokeStyle = `rgba(196,44,32,${0.92 * alpha})`; g.beginPath(); g.arc(cx, cy, Math.max(1.5, 1.75 * S), 0, 7); g.stroke();
  return step;
}
/** Where a moving man will be when the round gets there: put the centre dot on this ring. */
export function drawLead(g, W, H, fov, lead, alpha) {
  const S = Math.max(H / 715, Math.min(W, H) / 430 * 0.72), f = (H / 2) / Math.tan(fov * Math.PI / 360), x = W / 2 + f * lead.x, y = H / 2 - f * lead.y, r = Math.max(7 * S, Math.min(26 * S, f * lead.r)); if (x < -r || x > W + r || y < -r || y > H + r) return;
  g.beginPath(); g.arc(x, y, r, 0, 7); g.lineWidth = 3.4 * S; g.strokeStyle = `rgba(10,14,20,${0.42 * alpha})`; g.stroke(); g.lineWidth = 1.7 * S; g.strokeStyle = `rgba(150,226,255,${0.98 * alpha})`; g.stroke();
}
/** Manual shooting: how far down the round lands at each hundred metres with the present setting. */
export function drawDrops(g, W, H, fov, card, elev, alpha) {
  const S = Math.max(H / 715, Math.min(W, H) / 430 * 0.72), f = (H / 2) / Math.tan(fov * Math.PI / 360), size = 10.5 * S; let last = -1e9; for (let d = 200; d <= 1000; d += 100) { const y = H / 2 + f * Math.tan((card.mils(d) - elev) / 1000); if (y < H / 2 + 8 * S || y - last < size * 1.15) continue; if (y > H * 0.80) break; last = y; g.lineWidth = 1.4 * S; g.strokeStyle = `rgba(20,15,11,${0.95 * alpha})`; g.beginPath(); g.moveTo(W / 2 - 8 * S, y); g.lineTo(W / 2 + 8 * S, y); g.stroke(); text(g, String(d), W / 2 + 12 * S, y + size * 0.36, size, 'l', 0.92 * alpha); }
}
function text(g, s, x, y, size, align, a) { // letter spaced by hand so every browser agrees
  g.font = `${size}px ${FONT}`; const sp = size * 0.13; let w = -sp; for (const c of s) w += g.measureText(c).width + sp; if (align === 'r') x -= w; else if (align === 'c') x -= w / 2; g.textBaseline = 'alphabetic';
  g.shadowColor = 'rgba(44,28,14,0.7)'; g.shadowBlur = size * 0.34; g.shadowOffsetY = size * 0.06; g.fillStyle = `rgba(255,250,240,${a})`; for (let k = 0, X = x; k < 1; k++) for (const c of s) { g.fillText(c, X, y); X += g.measureText(c).width + sp; } g.shadowBlur = 0; g.shadowColor = 'transparent'; g.shadowOffsetY = 0; return w;
}
/** info: {range, elev, elevRange, zoom, step, windAngle (0 = away, + = to the right), windSpeed} */
export function drawReadouts(g, W, H, info, alpha = 1) {
  const S = Math.max(H / 715, Math.min(W, H) / 430 * 0.72), size = Math.max(11.6 * S, 10.5 * (info.dpr || 1)), cx = W / 2, y = H * (info.top ? 0.085 : 0.879), u = Math.min(S, W / 640), a = 0.88 * alpha, b = 0.66 * alpha, narrow = W < 48 * size, y2 = narrow ? y - size * 1.9 : y;
  text(g, info.range ? `${Math.round(info.range)} M` : '– – –', cx + 20 * u, y, size, 'l', a);
  if (info.help) { text(g, !info.range ? 'NO RANGE' : info.range > 1100 ? 'TOO FAR' : 'SET FOR', cx - 20 * u, y, size, 'r', b); } else {
  const w = text(g, `${info.elev < 0 ? '–' : ''}${Math.abs(info.elev).toFixed(1)}`, cx - 20 * u, y, size, 'r', a); text(g, `${Math.round(info.elevRange / 5) * 5} M`, cx - 20 * u - w - 9 * S, y, size, 'r', b); }
  const ox = narrow ? 20 * u : 132 * S; text(g, `${info.zoom.toFixed(1)}×`, cx - ox - (narrow ? 0 : 14 * S), y2, size, 'r', b);
  // wind: a fine arrow pointing where the air is going, seen from above with the view at the top
  const ax = cx + ox + 12 * S, ay = y2 - size * 0.35, r = 7.4 * S; g.save(); g.translate(ax, ay); g.rotate(info.windAngle); g.lineWidth = Math.max(1, 1.15 * S); g.strokeStyle = `rgba(255,250,240,${a})`; g.shadowColor = 'rgba(38,24,12,0.85)'; g.shadowBlur = size * 0.34; g.lineCap = 'round'; g.lineJoin = 'round'; g.beginPath(); g.moveTo(0, r); g.lineTo(0, -r); g.moveTo(-r * 0.42, -r * 0.48); g.lineTo(0, -r); g.lineTo(r * 0.42, -r * 0.48); g.stroke(); g.restore();
  text(g, `${info.windSpeed.toFixed(1)} M/S`, ax + 14 * S, y2, size, 'l', b);
}
