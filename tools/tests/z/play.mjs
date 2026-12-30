// as the player sees it: start sheet, the main street, a fight, being eaten.  W = wave
export default async ({ shot, ev, log, page }) => {
  const show = async (n) => { await ev(() => { for (let i = 0; i < 8; i++) game.draw(1 / 20); }); await page.waitForTimeout(400); await shot(n); };
  await ev(() => { game.advance(0.5); game.combat.hud.overlay.show?.(); }); await show('z/p0');
  await ev((w) => { const g = game; g.combat.hud.overlay.hide?.(); g.events.emit('mission:reset', { wave: w }); g.input.pressed.add('Digit4'); g.advance(6); }, +(process.env.W || 5)); await show('z/p1');
  await ev(() => { const g = game, P = g.player, E = g.enemies; let i = 0; for (const f of E.list) if (f.alive && i < 11) { const a = P.yaw + (i % 5 - 2) * 0.2, d = 5 + Math.floor(i / 4) * 3 + (i % 3); const q = g.nav.nearestFree(P.pos.x + Math.sin(a) * d, P.pos.z + Math.cos(a) * d, 2); if (q) { f.rise({ pos: { x: q.x, y: P.pos.y + 1, z: q.z }, yaw: a + Math.PI, mode: 'hunt' }); i++; } } g.advance(1.2); }); await show('z/p2');
  await ev(() => { const g = game; g.input.buttons?.add?.(0); const P = g.player; for (let k = 0; k < 26; k++) { const f = g.enemies.list.filter((q) => q.alive && q.mode !== 'dig').sort((a, b) => a.dist - b.dist)[k % 4]; if (!f) break; const p = P.eye.clone(); f.rig.bones[k % 3 ? 'upperChest' : 'head'].getWorldPosition(p); const d = p.sub(P.eye).normalize(); P.yaw = Math.atan2(d.x, d.z); P.pitch = Math.asin(d.y); g.input.clicked.add(0); g.advance(0.11); } g.input.buttons?.delete?.(0); }); await show('z/p3');
  await ev(() => { game.advance(1.5); }); await show('z/p4'); await ev(() => { const P = game.player; P.health = 30; let t = 0; while (!P.dead && t++ < 40) game.advance(0.5); game.advance(1.3); }); await show('z/p5'); await ev(() => game.advance(5)); await show('z/p6');
  log(await ev(() => JSON.stringify({ dead: !!game.player.dead, h: game.player.health, c: game.enemies.census(), gun: game.combat.weaponId, r: game.combat.weapon.rounds, err: game.errors })));
};
export const mode = 'zombies'; // opened with ?mode=zombies (tools/shot.mjs)
