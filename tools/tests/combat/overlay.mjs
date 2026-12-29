import { env } from './env.mjs';
export default async ({ page, shot, ev, log }) => {
  await env(ev); await ev(() => game.combat.hud.ready); await page.waitForTimeout(500); await shot('combat/ov_start'); log(await ev(() => JSON.stringify([game.paused, game.combat.hud.overlay.open])));
  await page.mouse.click(700, 200); await page.waitForTimeout(700); log('after click', await ev(() => JSON.stringify([game.paused, game.combat.hud.overlay.open, !!document.pointerLockElement, game.input.locked])));
  await page.mouse.move(720, 220); await page.mouse.move(760, 230); log('dx', await ev(() => game.input.dx)); await page.mouse.down({ button: 'right' }); await ev(() => game.update(1 / 60)); await page.mouse.up({ button: 'right' }); await ev(() => game.advance(1.2)); log('scoped', await ev(() => game.combat.scoped + ' ' + game.player.stance)); await page.mouse.wheel(0, -100); await ev(() => game.advance(0.5)); log('zoom', await ev(() => game.combat.zoom));
  await ev(() => document.exitPointerLock()); await page.waitForTimeout(600); await shot('combat/ov_pause'); log('paused', await ev(() => JSON.stringify([game.paused, game.combat.hud.overlay.open])));
  await page.keyboard.press('Enter'); await page.waitForTimeout(1500); log('enter', await ev(() => JSON.stringify([game.paused, game.combat.hud.overlay.open, game.input.locked])));
};
