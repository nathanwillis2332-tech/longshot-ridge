import { sheet } from './sheet.mjs';
export default async (a) => {
  const fr = []; const seq = (setup, ts, lab, crop) => { let q = 0; ts.forEach((t, i) => { fr.push({ setup: i ? '' : 'game.fx.reset();' + setup, t: t - q, label: lab + ' ' + t, crop }); q = t; }); };
  const c = [0.5, 0.52, 0.5, 0.5];
  seq('fxlab.near(1.5, 0.9, 25.6, 0, 0.35, 23.6, 50); fxlab.run("muzzle")', [0.017, 0.05, 0.15, 0.4, 1.0, 2.0], 'shot side');
  seq('fxlab.near(0.5, 1.3, 28.2, 0, 0.5, 20, 45); fxlab.run("muzzle", 0, 0, {h: 1.35})', [0.017, 0.034, 0.12], 'standing', c);
  seq('fxlab.scope(4, 0, 2, 0); window.tt = game.fx.trail({}); window.tp = new game.THREE.Vector3(0.0, game.camera.position.y - 0.05, -1.2); window.td = new game.THREE.Vector3(); game.camera.getWorldDirection(window.td); for (let i = 0; i < 24; i++) { window.tt.update(window.tp); window.tp.addScaledVector(window.td, 13); window.tp.y += 0.09 - i * 0.008; game.advance(1/60); }', [0.0, 0.15, 0.35], 'trail', c);
  seq('fxlab.scope(3, 0, 1); { const e = fxlab.at(0); game.fx.muzzle({ pos: e.clone().add(new game.THREE.Vector3(0, 1.5, 0)), dir: new game.THREE.Vector3(0, 0.12, 1), kind: "rifle" }); game.fx.tracer(e.clone().add(new game.THREE.Vector3(2, 1.5, 3)), e.clone().add(new game.THREE.Vector3(3, 3, 12))); }', [0.017], 'enemy muzzle', c);
  await sheet(a, 'fx/shot', fr, { cols: 3, w: 640, h: 360 });
};
