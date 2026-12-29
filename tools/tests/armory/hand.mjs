// Every gun in the player's hands: third person and at the sights, plus reload. ONLY=ar,ak
export default async ({ shot, ev, log }) => { await ev(() => game.combat.hud.ready); await ev(() => { window.P = game.player; window.C = game.combat; P.healthSys.god = true; P.debugSet({ x: -45, z: -190, yaw: Math.PI, pitch: -0.02, stance: 'stand' }); game.advance(.5); });
  for (const id of (process.env.ONLY || 'ar,ak,smg,rpg,dmr,amr').split(',')) { await ev((id) => { C.setScope(false); C.debugWeapon(id); game.advance(.8); }, id); await shot('armory/h_' + id + '_tp'); await ev(() => { C.setScope(true); game.advance(C.weapon.sniper ? 1.4 : .6); }); await shot('armory/h_' + id + '_ads'); }
  log(JSON.stringify(await ev(() => game.errors))); };
