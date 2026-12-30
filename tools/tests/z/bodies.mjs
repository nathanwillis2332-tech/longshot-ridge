// full bodies and heads of the first six people, front and three-quarter
export default async ({ shot, ev }) => {
  await ev(() => { game.freeCam = true; game.advance(.3); });
  const n = +(process.env.N || 6), at = process.env.AT ? process.env.AT.split(',').map(Number) : [...Array(n).keys()];
  for (const [name, y, fov, d, sp, yaw] of [['full', .95, 34, 3.6, .95, 0], ['back', .95, 34, 3.6, .95, 2.7], ['head', 1.66, 15, 3.0, .40, -.35]]) {
    if (process.env.V && !process.env.V.split(',').includes(name)) continue;
    await ev(([at, y, fov, d, sp, yaw]) => { const L = game.lineup; for (const h of L) if (h) h.root.visible = false; const c = game.camera; window.Y0 ??= L.find(Boolean).root.position.y; at.forEach((i, k) => { const h = L[i + 1]; h.root.visible = true; h.auto = false; h.show(0); h.root.position.set((k - (at.length - 1) / 2) * sp, Y0, 26); h.root.rotation.y = yaw; }); c.position.set(0, Y0 + y + .05, 26 + d); c.fov = fov; c.updateProjectionMatrix(); c.lookAt(0, Y0 + y, 26); }, [at, y, fov, d, sp, yaw]);
    await shot((process.env.O || 'z/base') + '_' + name);
  }
};
export const mode = 'zombies'; // opened with ?mode=zombies (tools/shot.mjs)
