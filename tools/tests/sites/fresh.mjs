// Shared by the level tests: serve a private terrain bake (LEVEL_WORLD, default level/world in the system's temp folder) in place of public/assets/world, then reload.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
export async function fresh(page, dir = process.env.LEVEL_WORLD || path.join(os.tmpdir(), 'level/world')) {
  if (!fs.existsSync(dir + '/terrain.dat')) return console.log('fresh: no private bake, using public assets');
  for (const f of ['terrain.dat', 'mask_near.webp', 'mask_far.webp', 'zones.webp']) await page.route('**/assets/world/' + f + '*', (r) => r.fulfill({ path: path.join(dir, f) }));
  await page.reload({ timeout: 240000 }); await page.waitForFunction(() => window.game?.ready || window.game?.failed, null, { timeout: 240000, polling: 200 });
}
/** Freeze the fighters' effect on us, free the camera, add window.at(chunk|null, eye, target, fov): chunk-local metres, or world when null (y above ground). */
export const setup = (ev) => ev(async () => { const g = game; if (g.player) g.player.health = 100; if (g.player?.healthSys) g.player.healthSys.god = true; g.advance(.5); g.freeCam = true; const { heightAt } = await import('/src/world/height.js'); window.H = heightAt;
  window.at = (id, e, t, fov) => { const c = id && g.sites.plan.find((v) => v.id === id), W = (p) => (c ? [c.wx(p[0], p[2]), c.y + p[1], c.wz(p[0], p[2])] : [p[0], heightAt(p[0], p[2]) + p[1], p[2]]), k = g.camera; k.position.set(...W(e)); k.lookAt(...W(t)); k.fov = fov || 70; k.updateProjectionMatrix(); k.updateMatrixWorld(true); }; });
