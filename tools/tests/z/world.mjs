// looks at the world: V = names
export default async ({ shot, ev, log }) => {
  await ev(() => { window.free = (x, y, z, tx, ty, tz, fov = 50) => { const g = game; g.freeCam = true; const c = g.camera; c.up.set(0, 1, 0); c.position.set(x, g.solids.floorAt(x, z, 1e9) + y, z); c.lookAt(tx, g.solids.floorAt(tx, tz, 1e9) + ty, tz); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }; game.advance(.5); });
  const V = { ridge: [0, 1.7, 26, 0, -4, -300, 50], road: [-40, 1.7, -426, 60, 1.5, -424, 55], town: [20, 1.7, -466, 34, 2, -520, 60], town2: [46, 1.7, -500, 10, 2, -470, 60], hamlet: [-128, 1.7, -450, -120, 1.5, -490, 60], valley: [-30, 1.7, -250, 30, 6, -480, 50], scope: [0, 1.6, 0, 20, 1.5, -455, 5] };
  for (const n of (process.env.V || Object.keys(V).join()).split(',')) { await ev((a) => { free(...a); game.advance(.6); }, V[n]); await shot('z/w_' + n); }
  log(await ev(() => JSON.stringify({ lamps: game.world.lamps.list.length, lit: game.world.lamps.lit?.length, err: game.errors, st: game.pipeline.stats })));
};
export const mode = 'zombies'; // opened with ?mode=zombies (tools/shot.mjs)
