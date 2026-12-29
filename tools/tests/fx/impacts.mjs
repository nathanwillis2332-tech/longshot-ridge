import { sheet } from './sheet.mjs';
export default async (a) => {
  const c = [0.5, 0.47, 0.42, 0.42]; const ts = [0.03, 0.1, 0.22, 0.45, 1, 2.2], fr = []; let p = 0; for (const t of ts) { fr.push({ setup: p ? '' : 'fxlab.scope(2.4, 0, 1); game.advance(0.3); fxlab.run("sand")', t: t - p, label: 'sand ' + t, crop: c }); p = t; }
  for (const s of ['gravel', 'rock', 'metal', 'glass', 'mud', 'body', 'wood', 'rubber']) { let q = 0; for (const t of [0.06, 0.25, 0.8]) { fr.push({ setup: q ? '' : `game.fx.reset(); fxlab.scope(1.6, 0, 1); fxlab.run("${s}", 0, 0, {h: ${s === 'gravel' ? 0 : 1.2}})`, t: t - q, label: s + ' ' + t, crop: c }); q = t; } }
  await sheet(a, 'fx/impacts', fr, { cols: 3, w: 480, h: 270 });
};
