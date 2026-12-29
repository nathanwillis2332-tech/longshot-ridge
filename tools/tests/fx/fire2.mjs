import { sheet } from './sheet.mjs';
export default async (a) => {
  const fr = []; const seq = (setup, ts, lab, crop) => { let q = 0; ts.forEach((t, i) => { fr.push({ setup: i ? '' : 'game.fx.reset();' + setup, t: t - q, label: lab + ' ' + t, crop }); q = t; }); };
  seq('fxlab.near(1.5, 1.6, 25.5, 0, 0.8, 21, 50); { const y = game.fx.groundY(0, 21); window.F1 = game.fx.fire({ pos: new game.THREE.Vector3(0, y, 21), size: 1 }); }', [1.5, 2.1], 'fire 5 m');
  seq('fxlab.scope(2.6, 0, 3); fxlab.run("explosion"); game.advance(9); fxlab.run("fire", 0, 0, {size: 1.6}); fxlab.run("smoke")', [3, 25], 'wreck close');
  seq('fxlab.scope(5, 0, 7); fxlab.run("fire", 0, 0, {size: 1.6}); fxlab.run("smoke")', [40], 'wreck');
  seq('fxlab.scope(7, 0, 4); { const T = game.THREE; window.wd = (n) => { for (let i = 0; i < n * 60; i++) { for (let k = 0; k < 3; k++) for (const s of [-0.8, 0.8]) { const p = fxlab.at(61 + k * 24 - window.wx, s); game.fx.wheelDust("t" + k + s, { pos: p, vel: new T.Vector3(-8.5, 0, 0), amount: 1 }); } window.wx += 8.5 / 60; game.advance(1 / 60); } }; window.wx = 0; wd(7); }', [0], 'wheel dust 7s'); fr.push({ setup: 'fxlab.scope(3, 10, 2)', t: 0, label: 'closer' }); fr.push({ setup: 'fxlab.scope(7, 0, 4)', t: 6, label: '+6 s' }); fr.push({ setup: 'game.wind.base = 5.2; game.advance(6); fxlab.scope(3.5, 0, 1);', t: 0.1, label: 'streamers wind 5.2' });
  await sheet(a, 'fx/fire2', fr, { cols: 3, w: 640, h: 360 }); console.log(JSON.stringify(await a.ev(() => game.fx.stats())));
};
