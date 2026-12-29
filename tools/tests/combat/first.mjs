export default async ({ page, shot, ev, log }) => {
  await ev(() => game.combat.hud.ready); await ev(() => { game.advance(1); }); await shot('combat/tp_idle');
  await ev(() => { game.input.keys.add('KeyW'); game.advance(2.2); }); await shot('combat/tp_jog');
  await ev(() => { game.input.keys.clear(); game.player.debugSet({ x: 0, z: 1.5, stance: 'prone' }); game.advance(1.5); }); await shot('combat/tp_prone');
  await ev(() => { game.combat.debugAim({ x: -20, y: 1, z: -430 }); game.combat.setScope(true, true); game.combat.setZoom(9); game.advance(0.3); }); await shot('combat/scope9');
  await ev(() => { game.combat.setZoom(4); game.advance(0.3); }); await shot('combat/scope4'); await ev(() => { game.combat.setZoom(1.5); game.advance(0.3); }); await shot('combat/scope15');
  log(await ev(() => JSON.stringify({ r: game.combat.range, fov: game.combat.view.fov, eye: game.player.eye, sc: game.combat.scoped, st: game.player.stance, e: game.errors })));
};
