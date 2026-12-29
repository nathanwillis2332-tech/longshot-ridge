import { sheet } from './sheet.mjs';
export default async (a) => {
  const fr = []; const seq = (setup, ts, lab, crop) => { let q = 0; ts.forEach((t, i) => { fr.push({ setup: i ? '' : 'game.fx.reset();' + setup, t: t - q, label: lab + ' ' + t, crop }); q = t; }); };
  seq('fxlab.near(1.5, 0.9, 25.6, 0, 0.35, 23.6, 40); fxlab.run("muzzle")', [0.017, 0.034, 0.05], 'flash side', [0.5, 0.55, 0.5, 0.5]);
  seq('fxlab.near(2, 1.6, 28, 0, 1.0, 21, 50); { const y = game.fx.groundY(0, 21); window.F1 = game.fx.fire({ pos: new game.THREE.Vector3(0, y, 21), size: 1 }); }', [1.5, 2.1, 2.9], 'fire 7 m');
  seq('fxlab.scope(4.5, 0, 6); fxlab.run("fire"); fxlab.run("smoke")', [3, 12, 40], 'wreck');
  seq('fxlab.scope(7, 0, 4); { const T = game.THREE; window.wd = (n) => { for (let i = 0; i < n * 60; i++) { for (let k = 0; k < 3; k++) for (const s of [-0.8, 0.8]) { const x = 60 + k * 24 - (window.wt += 0) - window.wx; const p = fxlab.at(x + 1.4, s); game.fx.wheelDust("t" + k + s, { pos: p, vel: new T.Vector3(-8.5, 0, 0), amount: 1 }); } window.wx += 8.5 / 60; game.advance(1 / 60); } }; window.wt = 0; window.wx = 0; wd(4); }', [0], 'wheel dust 4s'); fr.push({ setup: 'wd(5)', t: 0, label: 'wheel dust 9 s' }); fr.push({ setup: '', t: 6, label: '+6 s' });
  await sheet(a, 'fx/fire', fr, { cols: 3, w: 640, h: 360 }); console.log(JSON.stringify(await a.ev(() => game.fx.stats())));
};
