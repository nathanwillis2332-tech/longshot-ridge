import { maker } from './lib.mjs';
export default async (T) => { const { ev } = T, s = maker(T, process.env.DIR || 'head'); await ev(() => { window.stat = () => 0; game.advance(.2); });
  const at = (i, a, d = .75, l = 0) => ev(([i, a, d, l]) => { const h = game.lineup[i + 1]; h.setLod(l); h.root.rotation.y = 1.7; h.root.updateMatrixWorld(true); const p = h.rig.bones.head.getWorldPosition(new game.THREE.Vector3()); p.y += .1; game.freeCam = true; const c = game.camera; c.position.set(p.x + Math.sin(a) * d, p.y - .03, p.z + Math.cos(a) * d); c.lookAt(p); c.fov = 22; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }, [i, a, d, l]);
  await at(2, 2.1); await s('b1'); await ev(() => { game.scene.traverse((o) => { if (o.name === 'shadow') o.visible = false; }); }); await s('b1_noshade'); await ev(() => { const m = game.lineup[3].materials.near; m.side = 2; m.needsUpdate = true; }); await s('b1_ds'); await ev(() => { game.world.sky.sky.visible = false; }); await s('b1_nosky');
};
