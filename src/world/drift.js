// Wind-blown drift dunes (barchan lenses) on the open valley floor: never on the road (|rd|<24 m), ridge slope, sites, wadi or trail.
import { SITES, wadiDist } from './layoutDesert.js';
import { hash2, noise2, smoothstep } from '../core/noise.js';

export const WIND_X = 0.86, WIND_Z = 0.51; // direction the sand moves (matches the big dune field)
function layer(x, z, cell, seed, p, pk, h0, h1) { // presence is decided once per cell (p + pk * regional density)
  const ix = Math.floor(x / cell), iz = Math.floor(z / cell); let s = 0;
  const r = hash2(ix, iz, seed); if (r > p + pk || (pk && r > p + pk * smoothstep(-0.25, 0.35, noise2((ix + 0.5) * cell * 0.011, (iz + 0.5) * cell * 0.013, 81)))) return 0;
  const H = h0 + (h1 - h0) * Math.pow(hash2(ix, iz, seed + 1), 1.8), W = Math.min(cell * 0.42, H * (5.5 + 5 * hash2(ix, iz, seed + 2)) + 1.2), Lw = Math.min(cell * 0.46, H * (7 + 5 * hash2(ix, iz, seed + 3)) + 0.8);
  const jx = (ix + 0.5 + (hash2(ix, iz, seed + 4) - 0.5) * 0.16) * cell, jz = (iz + 0.5 + (hash2(ix, iz, seed + 5) - 0.5) * 0.16) * cell, dx = x - jx, dz = z - jz;
  let X = dx * WIND_X + dz * WIND_Z, Y = -dx * WIND_Z + dz * WIND_X; Y += 0.12 * W * Math.sin(X * 2.2 / W + r * 60); const q = Y / W; if (q > 1 || q < -1) return 0;
  const c = 1 - q * q, Hc = H * c * Math.sqrt(c), Xc = W * 0.55 * q * q + 0.25 * W * q * (hash2(ix, iz, seed + 6) - 0.5) - H; X -= Xc;
  if (X < 0) { const t = 1 + X / (Lw * (0.55 + 0.45 * c)); if (t <= 0) return 0; s = Hc * t * t * (3 - 2 * t) * (1 - 0.10 * (1 - t)); }
  else { const w = X / Math.max(0.05, Hc / 0.56); s = w >= 1.25 ? 0 : w < 0.8 ? Hc * (1 - w) : Hc * (1.25 - w) * (1.25 - w) / 0.9 * 0.889; }
  // never let a dune be cut by its cell border
  const u = x / cell - ix, v = z / cell - iz, m = Math.min(u, 1 - u, v, 1 - v) * cell; const f = Math.max(0.9, H * 2.2); return m >= f ? s : s * smoothstep(0, f, m);
}
/** Extra ground height from drift dunes. rd = signed road distance (height.js roadDist). Pure function, no import of height.js. */
export function driftAt(x, z, rd) {
  if (z > -232 || z < -2300 || x > 1500 || x < -1500) return 0;
  rd = Math.abs(rd); if (rd < 24) return 0;
  let m = smoothstep(24, 40, rd) * smoothstep(-232, -262, z) * (1 - smoothstep(-1900, -2300, z)); if (m <= 0) return 0;
  for (const s of SITES) { const d = Math.hypot(x - s.x, z - s.z); if (d < s.r * 1.25) { m *= smoothstep(s.r * 0.9, s.r * 1.25, d); if (m <= 0) return 0; } }
  if (z > -880) { const w = Math.abs(wadiDist(x, z)); if (w < 24) { m *= smoothstep(14, 24, w); if (m <= 0) return 0; } }
  const big = smoothstep(-500, -570, z); // tall lone barchans far behind the road: the dark slip faces on the skyline
  return m * ((big > 0 ? big * (layer(x, z, 165, 261, 0.42, 0, 3.2, 8.5) + layer(x + 60, z + 40, 78, 281, 0.34, 0, 1.6, 4.2)) : 0) + layer(x, z, 34, 201, 0.32, 0.30, 0.55, 1.8) + layer(x + 7, z + 3, 15, 221, 0.16, 0.34, 0.16, 0.6) + layer(x + 2, z + 5, 7.5, 241, 0.08, 0.26, 0.06, 0.24));
}
