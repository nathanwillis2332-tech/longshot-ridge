// Trunks, rocks and fallen logs that stop people, bullets and eyes, and the leaves that only stop eyes.
import { trees, stones, clearing, KINDS, SKINDS, TREES, STONES, isSolid } from './forest.js';
import { heightAt, cover, waterAt, T_ } from './height.js';
export function plantSolids(ctx, world) {
  const S = ctx.solids, big = (world.cover = []); if (!S) return;
  for (const t of trees()) { if (!isSolid(t)) continue; const n = KINDS[t.k], d = TREES[n], thin = n.startsWith('slim'), bam = n.startsWith('bamboo'), h = S.addCylinder({ x: t.x, y: t.y - .4, z: t.z, r: bam ? d[0] * t.s : Math.max(.09, t.r * (n.startsWith('giant') ? 1 : 1.1)), h: d[1] * t.s + .4, surface: 'wood', owner: 'tree', part: 'trunk', walk: false, body: !thin, ...(thin && { hit: false, los: false }), ...(bam && { pass: .55 }) }); if (!thin && !bam && t.r > .24) big.push(h); }
  for (const q of stones()) { const n = SKINDS[q.k], d = STONES[n], hy = d[1] * q.s * (q.ny > .9 ? .5 : .55), log = n === 'log0'; if (hy < .2) continue; const c = Math.cos(q.yaw), s = Math.sin(q.yaw); void c; void s; big.push(S.addBox({ x: q.x + q.nx * hy * .9, y: q.y + hy * .92, z: q.z + q.nz * hy * .9, hx: d[0] * q.s * (log ? .98 : .80), hy: hy * .92, hz: d[2] * q.s * (log ? 1 : .80), yaw: q.yaw, surface: log ? 'wood' : 'rock', owner: 'rock', part: log ? 'log' : 'boulder' })); }
}
// how much of the view one metre of each kind of growth takes, low (to 1.1 m), at the height of a head, and in the crowns; from and to which height the crowns are
const D = { [T_.tall]: [.085, .036, .13, 9, 23], [T_.hill]: [.07, .045, .15, 4.5, 10], [T_.young]: [.11, .07, .11, 4, 9], [T_.bamboo]: [.035, .06, .10, 4, 13], [T_.scrub]: [.14, .06, .03, 2.4, 6], [T_.reeds]: [.30, .24, 0, 2.3, 2.3], [T_.rice]: [.22, 0, 0, 2, 2], [T_.low]: [.05, 0, 0, 2, 2], [T_.burnt]: [.01, 0, 0, 2, 2] }, LOW = { [T_.reeds]: 1.1, [T_.rice]: .8, [T_.low]: .6 };
const W = 432, G = new Uint8Array(W * W).fill(255);
function kind(x, z) { const i = (x + 432) >> 1, j = (z + 792) >> 1; if (i < 0 || j < 0 || i >= W || j >= W) return T_.tall; const k = j * W + i; let t = G[k]; if (t === 255) { const cx = i * 2 - 431, cz = j * 2 - 791, g = heightAt(cx, cz); t = cover(cx, cz, g).t; const c = clearing(cx, cz); if (c.path < .2 || c.house < .8 || waterAt(cx, cz) > g + .5) t = t === T_.tall || t === T_.hill || t === T_.young || t === T_.bamboo ? 100 + t : T_.open; G[k] = t; } return t; }
/** How thick the growth is at this point: what one metre of it takes of the view, 0 = nothing grows here. */
export function thick(x, y, z) { let k = kind(x, z), path = false; if (k >= 100) { k -= 100; path = true; } const d = D[k]; if (!d) return 0; const h = y - heightAt(x, z); return h < 0 || h > d[4] + 1 ? 0 : h > d[3] ? d[2] : path ? 0 : h < (LOW[k] || 1.1) ? d[0] : d[1]; }
/** What is left of the view from a to b behind leaves: 1 = open, 0 = nothing. */
export function leaves(a, b, floor = .02) {
  const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, l = Math.hypot(dx, dy, dz), st = l < 40 ? 1.6 : 3.2, n = Math.max(1, Math.ceil(l / st)), s = l / n; let sum = 0; const lim = -Math.log(floor);
  for (let i = 0; i < n; i++) { const t = (i + .5) / n, x = a.x + dx * t, z = a.z + dz * t, y = a.y + dy * t; let k = kind(x, z), path = false; if (k >= 100) { k -= 100; path = true; } const d = D[k]; if (!d) continue; const h = y - heightAt(x, z); if (h > d[4] + 1) continue; sum += s * (h > d[3] ? d[2] : path ? 0 : h < (LOW[k] || 1.1) ? d[0] : d[1]); if (sum > lim) return 0; }
  return Math.exp(-sum);
}
