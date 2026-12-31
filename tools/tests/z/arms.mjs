// the player's body from the front and the side in every pose, with each gun.  G=ar,bolt  WHO=mara
export default async ({ shot, ev, log }) => {
  await ev(() => { const g = game, P = g.player; P.healthSys.god = true; g.enemies.remaining -= g.enemies.toCome.length; g.enemies.toCome.length = 0; for (const f of g.enemies.pool) f.bench(); g.world.lamps.torchOv = 3.2; g.pipeline.exposure = 1.8; window.at = [P.pos.x, P.pos.z];
    window.look = (a, d = 2.3) => { g.freeCam = true; const k = g.camera, y = P.pos.y; const b = (P.bodyYaw ?? P.yaw) + a; k.up.set(0, 1, 0); k.position.set(P.pos.x + Math.sin(b) * d, y + 1.35, P.pos.z + Math.cos(b) * d); k.lookAt(P.pos.x, y + 1.1, P.pos.z); k.fov = 45; k.updateProjectionMatrix(); k.updateMatrixWorld(true); }; });
  const show = async (n, a) => { await ev((a) => { look(a); for (let i = 0; i < 3; i++) game.draw(1 / 60); }, a); await shot(n); };
  for (const gun of (process.env.G || 'ar').split(',')) for (const m of (process.env.M || 'start,idle,walk,run').split(',')) {
    log(gun, m, await ev(([gun, m]) => { const g = game, P = g.player; g.freeCam = false; g.input.keys.clear(); if (m !== 'start') g.combat.debugWeapon(gun); P.pos.x = at[0]; P.pos.z = at[1]; g.advance(1.2); if (m === 'walk' || m === 'run') { g.input.keys.add('KeyW'); if (m === 'run') g.input.keys.add('ShiftLeft'); g.advance(1.1); } if (m === 'aim') { g.input.clicked.add(2); g.advance(1.2); } const S = P.animState, w = S.weapon; return JSON.stringify({ gun: g.combat.weaponId, hold: S.weaponHold, w: w?.name, vis: w?.visible, parent: w?.parent?.name, z: !!S.z, yaw: +P.yaw.toFixed(2), body: +(P.bodyYaw ?? 9).toFixed(2), grips: !!S.grips }); }, [gun, m]));
    await show(`z/a_${gun}_${m}_f`, 0.35); await show(`z/a_${gun}_${m}_s`, 1.6);
  }
};
export const mode = 'zombies'; // opened with ?mode=zombies (tools/shot.mjs)
