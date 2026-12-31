// how the spare guns hang on the back, and the real aiming view of every gun.  G=ar,bolt
export default async ({ shot, ev, log }) => {
  await ev(() => { const g = game, P = g.player; P.healthSys.god = true; g.enemies.remaining -= g.enemies.toCome.length; g.enemies.toCome.length = 0; for (const f of g.enemies.pool) f.bench(); g.pipeline.exposure = 1.8; g.world.lamps.torchOv = 3.2; window.at = [P.pos.x, P.pos.z]; });
  for (const gun of (process.env.G || 'ar,bolt').split(',')) {
    await ev((gun) => { const g = game, P = g.player; g.freeCam = false; g.input.keys.clear(); g.combat.debugWeapon(gun); P.pos.x = at[0]; P.pos.z = at[1]; g.advance(1.5); }, gun);
    await ev(() => { for (let i = 0; i < 3; i++) game.draw(1 / 60); }); await shot(`z/b_${gun}_play`);
    for (const [n, a] of [['s', 1.6], ['b', 2.6]]) { await ev((a) => { const g = game, P = g.player, k = g.camera; g.freeCam = true; const y = P.pos.y, b = (P.bodyYaw ?? P.yaw) + a; k.up.set(0, 1, 0); k.position.set(P.pos.x + Math.sin(b) * 2.1, y + 1.35, P.pos.z + Math.cos(b) * 2.1); k.lookAt(P.pos.x, y + 1.15, P.pos.z); k.fov = 45; k.updateProjectionMatrix(); k.updateMatrixWorld(true); for (let i = 0; i < 3; i++) g.draw(1 / 60); }, a); await shot(`z/b_${gun}_${n}`); }
    await ev(() => { const g = game; g.freeCam = false; g.input.clicked.add(2); g.advance(1.2); for (let i = 0; i < 3; i++) g.draw(1 / 60); }); await shot(`z/b_${gun}_aim`); await ev(() => { game.input.clicked.add(2); game.advance(0.8); });
  }
};
export const mode = 'zombies'; // opened with ?mode=zombies (tools/shot.mjs)
