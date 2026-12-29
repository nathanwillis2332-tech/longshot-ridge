export default async ({ shot, ev }) => {
  await ev(() => { const T = game.THREE; game.freeCam = true; const y = game.world?.heightAt?.(0, 26) ?? 55; window.Y0 = y; for (const h of game.lineup || []) h.root.visible = false;
    window.cam = (p, t, f) => { const c = game.camera; c.position.set(p[0], y + 1 + p[1], 26 + p[2]); c.fov = f; c.near = .02; c.updateProjectionMatrix(); c.lookAt(t[0], y + 1 + t[1], 26 + t[2]); c.updateMatrixWorld(); };
    ['sniper', 'carbine'].forEach((k, i) => { const o = game.humans.weapon(k); o.position.set(0, y + 1 - i * .4, 26); game.scene.add(o); }); });
  await ev(() => cam([-.55, .28, -.25], [0, .05, .06], 40)); await shot('armory/base_sniper');
  await ev(() => cam([.5, -.2, -.1], [0, -.35, .1], 50)); await shot('armory/base_carbine');
};
