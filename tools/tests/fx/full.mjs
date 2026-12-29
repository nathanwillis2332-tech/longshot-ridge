import { sheet } from './sheet.mjs';
export default async (a) => {
  const { ev, log } = a; log(JSON.stringify(await ev(() => ({ err: game.errors, mods: Object.keys(game.mods), roofs: game.fx.space?.items }))));
  const S = 'window.scope2 = (fov, x, up, dz = 0) => { fxlab.scope(fov, x, up, dz); };';
  const fr = [{ setup: S + 'game.advance(10); scope2(6, game.trucks?.list?.[1]?.root.position.x ?? 60, 2);', t: 0, label: 'convoy' }, { setup: 'window.TK = game.trucks?.list?.[1]; if (TK) { scope2(2.6, TK.root.position.x, 1.5); const p = TK.root.position; for (const [s, dx, y] of [["metal", 0, 1.1], ["glass", -1, 1.6]]) game.fx.impact({ point: new game.THREE.Vector3(p.x + dx, p.y + y, p.z + 1), normal: new game.THREE.Vector3(0, 0.1, 1), dir: new game.THREE.Vector3(0, -0.1, -1), surface: s, energy: 1 }); }', t: 0.06, label: 'metal+glass on truck' },
    { setup: 'if (TK) { const p = TK.root.position; scope2(2.6, p.x, 1.5); for (const [s, dx, y] of [["body", 0, 1.5], ["rubber", 1.5, 0.4], ["sand", 5, 0]]) game.fx.impact({ point: new game.THREE.Vector3(p.x + dx, p.y + y, p.z + 1), normal: new game.THREE.Vector3(0, 0.1, 1), dir: new game.THREE.Vector3(0, -0.1, -1), surface: s, energy: 1 }); }', t: 0.25, label: 'body, rubber, sand' },
    { setup: 'if (TK) { game.fx.explosion({ pos: TK.root.position.clone(), size: 1.15 }); scope2(6, TK.root.position.x, 5); }', t: 0.5, label: 'truck explosion' }, { setup: '', t: 7, label: '+7 s' }, { setup: '', t: 25, label: '+32 s' }];
  await sheet(a, 'fx/full', fr, { cols: 3, w: 640, h: 360 }); log(JSON.stringify(await ev(() => ({ err: game.errors.slice(0, 5), fx: game.fx.stats(), info: game.renderer.info.render, st: game.pipeline.stats }))));
};
