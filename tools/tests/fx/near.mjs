import { sheet } from './sheet.mjs';
export default async (a) => {
  const fr = []; const seq = (setup, ts, lab, crop) => { let q = 0; ts.forEach((t, i) => { fr.push({ setup: i ? '' : 'game.fx.reset();' + setup, t: t - q, label: lab + ' ' + t, crop }); q = t; }); };
  seq('fxlab.near(1.7, 1.25, 26.6, -0.2, 0.35, 23.2, 50); fxlab.run("muzzle")', [0.017, 0.05, 0.15, 0.4, 1.0, 2.2], 'prone shot');
  for (const s of ['mud', 'metal', 'rock', 'sand']) seq(`fxlab.near(1.2, 1.5, 27, 0, 1.0, 22.5, 45); { const V = game.THREE.Vector3, y = game.mods.fx.groundY(0, 22.5); game.fx.impact({ point: new V(0, y + ${s === 'sand' ? 0 : 1.0}, 22.5), normal: ${s === 'sand' ? 'new V(0,1,0)' : 'new V(0.2, 0.1, 1)'}, dir: new V(0, -0.05, -1), surface: "${s}", energy: 0.6 }); }`, [0.04, 0.2, 0.7], s + ' at 4 m');
  await sheet(a, 'fx/near', fr, { cols: 3, w: 640, h: 360 });
};
