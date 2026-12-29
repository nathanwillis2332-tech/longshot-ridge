import { sheet } from './sheet.mjs';
export default async (a) => {
  const fr = [{ setup: 'game.wind.base = 3.4; fxlab.scope(9, 0, 1); game.fx.reset();', t: 4, label: 'wind 3.4 fov 9' }, { setup: 'game.wind.base = 5.2; game.advance(4); fxlab.scope(9, 0, 1);', t: 0.1, label: 'wind 5.2 fov 9' }, { setup: 'game.fx.ground.sandMesh.visible = false;', t: 0, label: 'without streamer pass' }, { setup: 'game.fx.ground.sandMesh.visible = true; fxlab.scope(3.5, 0, 1);', t: 3, label: 'fov 3.5' }, { setup: 'fxlab.near(4, 2, 30, 0, 0.3, 14, 50);', t: 2, label: 'third person' },
    { setup: 'game.fx.reset(); fxlab.scope(2, 0, 7); fxlab.run("explosion")', t: 0.35, label: 'explosion fov2 0.35' }, { setup: '', t: 0.45, label: '0.8' }, { setup: '', t: 0.8, label: '1.6' }, { setup: 'game.fx.reset(); fxlab.near(6, 2, -380, 0, 5, -430, 60); fxlab.run("explosion")', t: 0.6, label: 'from 50 m, 0.6' }];
  await sheet(a, 'fx/wind', fr, { cols: 3, w: 640, h: 360 });
};
