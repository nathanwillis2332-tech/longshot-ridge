// Some pages that embed the game refuse workers. The sounds must then be made in the page. node tools/shot.mjs tools/tests/audio/noworker.mjs --q low --w 320 --h 180 --url "?god=1&seed=5"
export default async ({ page, ev, log }) => {
  for (const [name, f] of [['worker constructor throws', () => { window.Worker = class { constructor() { throw new Error('refused'); } }; }], ['worker never answers', () => { window.Worker = class { postMessage() {} terminate() {} }; }]]) {
    await page.addInitScript(f); await page.reload({ timeout: 240000 }); await page.waitForFunction(() => window.game?.ready, null, { timeout: 240000, polling: 200 }); const t = Date.now(); await ev(() => { game.enemies.update = () => {}; game.audio.resume(); }); let first = 0, s; for (let i = 0; i < 240; i++) { s = await ev(() => { game.time += 1; const v = game.audio.play('arShot', { gain: 0.2 }); return { ...game.audio.stats(), plays: !!v }; }); if (s.plays && !first) first = Date.now() - t; if (s.ready) break; await page.waitForTimeout(250); }
    log(s.how === 'page' && s.plays && s.buffers > 100 ? 'ok  ' : 'FAIL', name, `first shot heard after ${(first / 1000).toFixed(1)} s, all ${s.buffers} sounds after ${((Date.now() - t) / 1000).toFixed(0)} s, made in the ${s.how}`);
  }
};
