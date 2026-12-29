import { setup, maker } from './lib.mjs';
export default async (T) => { const { ev } = T, s = maker(T, 'dbg'); await setup(T);
  await s('a', () => { P({}, 1.0); });
  await s('noao', () => { game.shed = 2; }); await ev(() => { game.shed = 0; });
  await s('nofx', () => { for (const c of game.fxScene.children) { c.userData.v = c.visible; c.visible = false; } }); await ev(() => { for (const c of game.fxScene.children) c.visible = c.userData.v; });
  await s('noc1', () => { game.world.shadows.lights[1].shadow; const u = game.world.shadows; const f = u.update; u.update = function (...a) { f.apply(u, a); }; game.scene.traverse((o) => { if (/^player|leaf|shade/.test(o.name) && o.isSkinnedMesh) { console.warn(o.name, o.castShadow, o.visible, o.material.name, o.customDepthMaterial?.type); } }); });
  for (const n of ['leaf', 'shade', 'cloth']) { await s('only_' + n, (n) => { game.scene.traverse((o) => { if (o.isMesh && o.castShadow && o.visible && !o.userData.off) { let p = o, me = false; while (p) { if (p === game.player.human.root) me = true; p = p.parent; } if (me) { o.userData.cs = 1; o.castShadow = o.name.includes(n); } } }); }, n); await ev(() => game.scene.traverse((o) => { if (o.userData.cs) o.castShadow = true; })); }
};
