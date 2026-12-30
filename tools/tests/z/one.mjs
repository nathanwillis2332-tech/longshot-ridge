// close look at one body: WHO variant, Y height, F fov, YAW, O name
export default async ({ shot, ev }) => {
  await ev(() => { game.freeCam = true; game.advance(.3); });
  for (const [k, v] of (process.env.LIST || '3:1.05:6:0').split(',').map((x, i) => [i, x.split(':').map(Number)])) { await ev(([who, y, fov, yaw, l]) => { const L = game.lineup; for (const h of L) if (h) h.root.visible = false; const h = L[who + 1], c = game.camera; h.root.visible = true; h.auto = false; h.show(l || 0); const p = h.root.position; h.root.rotation.y = yaw; c.position.set(p.x, p.y + y + .02, p.z + 3); c.fov = fov; c.updateProjectionMatrix(); c.lookAt(p.x, p.y + y, p.z); }, v); await shot((process.env.O || 'z/one') + k); }
};
export const mode = 'zombies'; // opened with ?mode=zombies (tools/shot.mjs)
