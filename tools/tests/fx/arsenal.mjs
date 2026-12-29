import { sheet } from './sheet.mjs';
export default async (a) => {
  const fr = []; const seq = (setup, ts, lab, crop) => { let q = 0; ts.forEach((t, i) => { fr.push({ setup: i ? '' : 'game.fx.reset();' + setup, t: t - q, label: lab + ' ' + t, crop }); q = t; }); };
  const near = 'fxlab.near(1.5, 1.6, 26, 0, 1.6, 12, 55);', at = (k, d) => `game.fx.explosion({ pos: new game.THREE.Vector3(0, game.fx.groundY(0, ${d}) + 0.1, ${d}), kind: "${k}", seed: 5 });`;
  seq(near + at('he', 12), [0.017, 0.05, 0.12, 0.35, 0.9, 2.5], 'HE 14 m');
  seq(near + at('frag', 16), [0.017, 0.06, 0.2, 0.6, 1.4, 3], 'frag 10 m');
  seq(near + at('ammo', 14), [0.05, 0.3, 0.9, 2, 4, 7], 'ammo box 12 m');
  await sheet(a, 'fx/arsenal', fr, { cols: 3, w: 640, h: 360 }); a.log(JSON.stringify(await a.ev(() => ({ e: game.errors.slice(0, 3), s: game.fx.stats() }))));
};
