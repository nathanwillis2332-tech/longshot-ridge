// Start sheet of a mode with waves: begin at the first wave or at the furthest one ever reached. fallen: what follows when he goes down.
export function beginAt(ctx, hud, sheet, { pick, last }) {
  const W = ctx.waves, far = W.reached; if (!(far > 1 && W.n === 1 && ctx.params.get('auto') !== '0')) return;
  pick('Begin at', [[1, 'Wave 1'], [far, `Wave ${far}`]], 1, (k) => { W.first = k; hud.restart(k); for (let i = 0; i < 3; i++) ctx.update(1 / 60); }); sheet.from = last();
}
/** Once the run is on, the choice is gone. */
export function beginShown(ctx, sheet, paused) { if (paused && sheet.from) { sheet.from.remove(); sheet.from = null; ctx.waves.first = 1; } }
export function fallen(ctx) { const h = ctx.combat?.hud; if (h?.sum && ctx.params.get('again') !== '1') h.sum.fallen(); else h?.restart(ctx.waves?.again); }
