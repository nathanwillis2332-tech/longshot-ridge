import { sheet } from './sheet.mjs';
export default async (a) => {
  const V = 'new game.THREE.Vector3', hit = (list) => `{ const T = game.trucks.list[1], p = T.root.position; fxlab.scope(1.7, p.x, 1.2); for (const [s, dx, y, dz] of ${JSON.stringify(list)}) game.fx.impact({ point: ${V}(p.x + dx, p.y + y, p.z + (dz ?? 1.05)), normal: ${V}(0, 0.1, 1), dir: ${V}(0, -0.12, -1), surface: s, energy: 1 }); }`;
  const c = [0.5, 0.5, 0.62, 0.62]; const fr = [{ setup: 'for (const t of game.trucks.list) t.speed = 0; game.trucks.halt?.(); game.advance(9);' + hit([['metal', 0.3, 1.0]]), t: 0.034, label: 'metal 0.03', crop: c }, { setup: '', t: 0.12, label: 'metal 0.15', crop: c }, { setup: '', t: 0.4, label: 'metal 0.55', crop: c },
    { setup: hit([['glass', 1.2, 1.6], ['body', -1.5, 1.4, 3]]), t: 0.1, label: 'glass, body 0.1', crop: c }, { setup: '', t: 0.2, label: '0.3', crop: c }, { setup: '', t: 0.5, label: '0.8', crop: c },
    { setup: hit([['sand', -3, 0, 4], ['rock', 3, 0.5, 4]]), t: 0.1, label: 'sand, rock 0.1', crop: c }, { setup: '', t: 0.25, label: '0.35', crop: c }, { setup: '', t: 1.4, label: '1.75', crop: c }];
  await sheet(a, 'fx/truckhits', fr, { cols: 3, w: 640, h: 360 }); a.log(JSON.stringify(await a.ev(() => ({ e: game.errors.slice(0, 3), s: game.fx.stats() }))));
};
