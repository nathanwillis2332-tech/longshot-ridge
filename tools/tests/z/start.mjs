// A choice saved as "ridge" by an older version must still begin in the main street, also after a restart.   Any url.
export default async ({ ev, page, shot, log }) => {
  await ev(() => import('/src/core/settings.js').then((m) => m.prefs.set('start', 'ridge'))); await page.reload(); await page.waitForFunction(() => window.game?.combat?.hud?.ready, null, { timeout: 90000 });
  const at = () => ev(() => { const g = game, p = g.player.pos; return JSON.stringify({ start: g.settings.start, x: +p.x.toFixed(1), y: +p.y.toFixed(1), z: +p.z.toFixed(1), guns: g.combat.arsenal.slots.map((s) => s?.id ?? null), err: g.errors }); });
  await ev(async () => { await game.combat.hud.ready; for (let i = 0; i < 5; i++) game.update(1 / 60); }); log('saved ridge, loaded', await at());
  await shot('start_menu'); log('menu rows', await ev(() => [...document.querySelectorAll('.lrz-menu, body')].pop().innerText.split('\n').filter(Boolean).slice(0, 60).join(' | ')));
  await ev(() => { game.player.pos.set(0, 60, 26); game.combat.hud.restart?.(1); game.advance(0.5); }); log('after a restart', await at());
  log('snipers to find', await ev(() => { const L = []; const it = game.items?.list || game.items?.all || []; for (const i of it) { const id = i.weaponId || i.gun || i.name; if (/bolt|dmr|amr|sniper/.test(String(id))) L.push([id, Math.round((i.pos || i.position)?.x), Math.round((i.pos || i.position)?.z)]); } return JSON.stringify({ n: it.length, L }); }));
};
export const mode = 'zombies'; // opened with ?mode=zombies (tools/shot.mjs)
