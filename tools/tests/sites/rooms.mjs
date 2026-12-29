// CH=w1,e2 : two eye-height pictures of every room. DIR=shots sub folder
import { fresh, setup } from './fresh.mjs';
export default async ({ page, ev, shot }) => { if (process.env.LEVEL_WORLD) await fresh(page); await setup(ev); const t0 = Date.now();
  console.log("up", process.uptime()|0); const L = await ev((ids) => game.sites.interiors.map((i, k) => [k, i.chunk, i.box]).filter((q) => ids.includes(q[1])), process.env.CH.split(',')); const n = {};
  for (const [, id, b] of L) { const j = (n[id] = (n[id] || 0) + 1), y = b[1] < 1 ? 1.65 : b[1] + 1.55, m = .55; const A = [b[0] + m, y, b[2] + m], B = [b[3] - m, y, b[5] - m], C = [b[0] + m, y, b[5] - m], D = [b[3] - m, y, b[2] + m];
    for (const [q, e, t] of [['a', A, B], ['b', C, D], ...(process.env.ALL ? [['c', B, A], ['d', D, C]] : [])]) { await ev(([id, e, t]) => { at(id, e, [t[0], t[1] - 1.1, t[2]], 82); game.draw(); }, [id, e, t]); const s0=Date.now(); await shot(`${process.env.DIR || 'level/rooms'}/${id}_${j}${q}`); if (j===1) console.log(Date.now()-s0,"ms"); } }
  console.log(((Date.now() - t0) / 1000) | 0, 's'); };
