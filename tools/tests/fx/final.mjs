import { sheet } from './sheet.mjs';
export default async (a) => {
  const { ev, log } = a; const fr = [
   { setup: 'game.advance(9); fxlab.scope(7, game.trucks.list[1].root.position.x, 3);', t: 0, label: 'convoy' },
   { setup: 'window.X = game.trucks.list[2].root.position.x; fxlab.run("explosion", X); fxlab.scope(7, X, 5);', t: 0.4, label: 'explosion 0.4' }, { setup: 'fxlab.run("fire", X, 0, {size:1.3}); fxlab.run("smoke", X, 0, {size:1.25});', t: 1.2, label: '1.6' }, { setup: '', t: 6, label: '8' }, { setup: '', t: 30, label: '38' }, { setup: 'fxlab.scope(3, X - 6, 4)', t: 0.1, label: 'closer' },
   { setup: 'game.fx.reset(); { const T = game.trucks.list[1], p = T.root.position; fxlab.scope(1.7, p.x, 1.2); game.fx.impact({ point: new game.THREE.Vector3(p.x + 0.3, p.y + 0.9, p.z + 1.2), normal: new game.THREE.Vector3(0, 0.1, 1), dir: new game.THREE.Vector3(0, -0.12, -1), surface: "metal", energy: 1 }); }', t: 0.05, label: 'metal' }, { setup: '', t: 0.15, label: '0.2' },
   { setup: 'fxlab.near(1.6, 1.6, 26, 0, 0.6, 21, 50); { const y = game.fx.groundY(0, 21); game.fx.fire({ pos: new game.THREE.Vector3(0, y, 21), size: 1 }); }', t: 2.4, label: 'fire 5 m' }];
  await sheet(a, 'fx/final' + (await ev(() => game.settings.quality)), fr, { cols: 3, w: 640, h: 360 }); log(JSON.stringify(await ev(() => ({ e: game.errors.slice(0, 3), s: game.fx.stats() }))));
};
