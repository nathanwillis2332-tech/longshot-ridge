// What was hit. A solid only says "rock", "wood" or "metal", enough for walking and for how deep a round goes; what the eye sees there stands in its material, its house or what kind of thing it is.
//  matterOf(ctx, hit, surface) -> one of MATTER.  hit = what core/hittables.js returns ({point, normal, dir?, surface, solid?, owner, part, truck?}); without it the surface's own name decides.
//  waterOver(p) -> height of the water over this point, or -99
import { CITY, JUNGLE } from '../core/map.js';
import { surfaceAt, waterAt } from '../world/height.js';
import { canalZ, onBridge, CANAL_W, WATER } from '../city/height.js';
import { cover } from '../jungle/height.js';
import { mode } from '../core/mode.js';
export const MATTER = ['sand', 'earth', 'mud', 'grass', 'litter', 'asphalt', 'stone', 'plaster', 'brick', 'concrete', 'wood', 'bark', 'straw', 'tin', 'steel', 'glass', 'cloth', 'sandbag', 'water', 'foliage', 'rubber', 'body'];
const NAMES = { gravel: 'earth', road: CITY ? 'asphalt' : 'sand', ground: 'sand', dirt: 'earth', leaves: 'litter', rock: 'stone', mud: 'mud', mudbrick: 'plaster', adobe: 'plaster', cement: 'concrete', metal: 'tin', sheet: 'tin', corrugated: 'tin', fabric: 'cloth', canvas: 'cloth', tent: 'cloth', rope: 'cloth', palm: 'bark', flesh: 'body', thatch: 'straw', void: 'plaster' };
const KNOWN = new Set(MATTER), named = (s) => (KNOWN.has(s) ? s : NAMES[s] || 'sand');
// things that are not what their surface says
const PART = { sandbags: 'sandbag', sacks: 'sandbag', sack: 'sandbag', hay: 'straw', bricks: 'brick', jersey: 'concrete', block: 'concrete', blockS: 'concrete', trunk: 'bark', palm: 'bark', palmDead: 'bark', palmLog: 'bark', treeDead: 'bark', logs: 'bark', log: 'bark', branches: 'bark', firewood: 'bark', jarL: 'brick', jarM: 'brick', potS: 'brick',
  engine: 'steel', engineStand: 'steel', axle: 'steel', pillar: 'steel', leg: 'steel', lampPost: 'steel', bulkhead: 'steel', pole: 'wood', prop: 'steel', rail: 'steel', plate: 'steel', stair: 'steel', landing: 'steel', chassis: 'steel', gun: 'steel', ammo: 'wood' };
const MAT = { adobe: 'plaster', plaster: 'plaster', brick: 'brick', concrete: 'concrete', stone: 'stone', wood: 'wood', tin: 'tin', cloth: 'cloth', dirt: 'earth' }, STYLE = { stucco: 'plaster', brick: 'brick', stone: 'stone', plain: 'concrete' }, LAYER = { 16: 'plaster', 17: 'brick', 19: 'stone', 4: 'concrete' }, SKIN = { 0: 'plaster', 1: 'brick', 3: 'stone', 4: 'concrete', 5: 'wood', 12: 'wood' };
const OPENING = { window: 'glass', shop: 'glass', planks: 'wood', entry: 'wood', shutter: 'tin', bricked: 'brick' }, METAL = new Set(['stair', 'landing', 'rail', 'plate', 'leg']);
const GREEN = [[0, 16, 150, 140], [-262, 4, 330, 118], [262, 8, 330, 110], [225, -472, 136, 80]]; // the city's lawns, as in tools/city/bake.mjs
let plan = null, by = null; const chunk = (ctx, id) => { const P = ctx.sites?.plan; if (!P) return null; if (P !== plan) { plan = P; by = new Map(P.map((c) => [c.id, c])); } return by.get(id) || null; };

/** The ground at a place, finer than surfaceAt(). */
export function groundOf(x, z, s = surfaceAt(x, z)) {
  if (CITY) { if (s === 'road') return 'asphalt'; if (s === 'rock') return 'stone'; if (Math.abs(x) > 430 || z < -699 || z > 66) return 'grass'; for (const [a, b, w, d] of GREEN) if (Math.abs(x - a) < w / 2 && Math.abs(z - b) < d / 2) return 'grass'; return 'earth'; }
  if (JUNGLE) { if (s === 'road') return 'earth'; if (s !== 'leaves') return named(s); const t = cover(x, z).t; return t === 1 || t === 4 || t === 9 ? 'grass' : 'litter'; }
  return named(s);
}
export function waterOver(x, z) { if (CITY) return Math.abs(z - canalZ(x)) < CANAL_W && Math.abs(x) < 470 && !onBridge(x, z) ? WATER : -99; return waterAt ? waterAt(x, z) : -99; }

/** The front of a house in the city: its style, the house of the row it belongs to, the window, shutter or boards at this very place. */
function house(c, h, inside) {
  const H = c.house, p = h.point, n = h.normal, dx = p.x - c.x, dz = p.z - c.z, x = dx * c.c - dz * c.s, z = dx * c.s + dz * c.c, y = p.y - c.y; if (Math.abs(n.y) > 0.6) return 'concrete'; const nx = n.x * c.c - n.z * c.s, nz = n.x * c.s + n.z * c.c;
  let q = H, X = x, Z = z, Y = y; if (H.parts) { for (const k of H.parts) if (Math.abs(x - k.x) <= k.w / 2 + 0.06) { q = k; break; } X = x - (q.x || 0); Z = z - (q.z || 0); Y = y - (q.lift || 0); }
  const side = Math.abs(nz) > Math.abs(nx) ? (nz > 0 ? 'S' : 'N') : nx > 0 ? 'E' : 'W', s = side === 'S' ? X + q.w / 2 : side === 'N' ? q.w / 2 - X : side === 'E' ? q.d / 2 - Z : Z + q.d / 2; if (inside && (side === 'S' ? Z < q.d / 2 - 0.2 : side === 'N' ? Z > 0.2 - q.d / 2 : side === 'E' ? X < q.w / 2 - 0.2 : X > 0.2 - q.w / 2)) return 'plaster'; // the inner face of a wall, or one between two rooms
  if (!inside) for (const o of q.holes?.[side] || []) if (s > o.s0 && s < o.s1 && Y > o.y0 && Y < o.y1) { const m = OPENING[o.k]; if (m) return m; break; }
  for (const t of q.sections?.[side] || H.sections?.[side] || []) if (s >= t.s0 && s <= t.s1 && LAYER[t.l]) return LAYER[t.l]; return STYLE[q.style] || 'plaster';
}
export function matterOf(ctx, h, surface = h?.surface) {
  if (!h) return named(surface); if (surface === 'water') return 'water'; const p = h.point; if (h.owner === 'terrain') return groundOf(p.x, p.z, surface);
  if (h.truck) return surface === 'metal' ? (h.part === 'engine' || h.part === 'chassis' || h.part === 'gun' ? 'steel' : 'tin') : named(surface); if (surface === 'glass' || surface === 'foliage' || surface === 'body') return surface;
  const t = h.solid; if (!t) return named(surface); if (t.matter) return t.matter; const s = t.ruin?.s || t, keep = (m) => (t.matter = m), part = s.part || h.part, c = s.chunk != null ? chunk(ctx, s.chunk) : null;
  if (part === 'floor') return c?.house || c?.skin === 'stone' ? 'concrete' : JUNGLE ? 'wood' : 'earth';
  if (METAL.has(part)) return keep(surface === 'metal' ? 'steel' : surface === 'wood' ? 'wood' : JUNGLE ? 'stone' : CITY ? 'concrete' : 'plaster'); const own = PART[part]; if (own && (own !== 'steel' || surface === 'metal')) return keep(own); const rock = JUNGLE ? 'stone' : CITY ? 'concrete' : 'plaster';
  if (s.wall || part === 'wall' || part === 'house') { if (c?.house) return house(c, h, part !== 'house'); if (surface === 'wood') return keep(c?.skin === 'tin' ? 'tin' : c?.skin === 'bamboo' ? 'straw' : 'wood'); if (s.mat === 'adobe' && mode.look.skin) return keep(SKIN[mode.look.skin(s.chunk)] || 'plaster'); return keep(MAT[s.mat] || (c?.house ? 'plaster' : 'stone')); }
  if (part === 'roof') return keep(surface === 'wood' ? (c?.skin === 'tin' ? 'tin' : 'straw') : CITY ? 'brick' : rock); if (part === 'slab' || part === 'parapet' || part === 'platform' || part === 'rubble' || (part === 'tower' && !JUNGLE)) return keep(surface === 'wood' ? 'wood' : surface === 'metal' ? 'steel' : rock); if (part === 'earth' || part === 'mound') return keep('earth');
  return keep(surface === 'mud' ? 'brick' : named(surface));
}
/** Is this something that stays where it is, so that a mark can be left on it? */
export const stands = (h) => !!h && !h.truck && (h.owner === 'terrain' || !!h.solid || (h.owner === 'site' && !h.owner.alive));
