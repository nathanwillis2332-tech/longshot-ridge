// WAVES: the parts that are built on the shared game.
import { crew } from '../../soldiers/crew.js';
import { Waves } from '../../waves/clock.js';
import { WaveCard } from '../../waves/card.js';
import { WaveKeys, freshWave } from '../../waves/keys.js';
import { beginAt, beginShown, fallen } from '../../waves/begin.js';
import { PLAN } from './plan.js';
import { fighters } from './fighters.js';
import { SoldierWavesSheet } from './sheet.js';
export default {
  crew, fighters, fallen, Summary: SoldierWavesSheet, duo: async () => (await import('../../soldiers/duo.js')).SoldierDuo,
  setup(ctx) { ctx.waves = new Waves(ctx, { rule: (n) => PLAN[n - 1] || null, total: PLAN.length, rest: 30 }); },
  cleared(ctx) { ctx.waves.clear(); },
  /** The trucks of this wave: which come, where each of them halts, and when. */
  convoy(ctx) { const W = ctx.waves; return { only: W.rule.trucks, seed: W.n * 7919, stops: W.rule.stops, soon: W.rule.press - 16 }; },
  /** Between two waves everything is filled up, unless civilians were killed. */
  hudEvents(ctx, combat, hud) {
    const E = ctx.events, fill = () => { if (hud.harmed) return; combat.arsenal.refill(); const P = ctx.player; if (P && !P.dead) P.health = 100; }; hud.harmed = false;
    E.on('civilian:down', (e) => { if (e.byPlayer) hud.harmed = true; }); E.on('mission:reset', () => { hud.harmed = false; }); E.on('wave:clear', () => { hud.unsupplied = hud.harmed; fill(); }); E.on('wave:start', () => { freshWave(ctx, combat, hud); fill(); hud.harmed = false; });
  },
  hudParts(ctx, combat, hud) {
    const card = (hud.wave = new WaveCard(ctx, combat, hud, {
      clear: (W, c) => `${c.fled ? 'The last of them ran. ' : ''}${hud.unsupplied ? 'No resupply: civilians were killed.' : 'Health and ammunition are full.'} Next: ${W.next.men} hostiles`,
      next: (W) => [W.n === W.total ? 'Last wave' : `Wave ${W.n}`, `${W.rule.men} hostiles, ${W.rule.trucks.length} trucks on the road`],
    })), keys = new WaveKeys(ctx, hud);
    return { keys: (I) => keys.update(I), update: (dt, hide) => card.update(dt, hide) };
  },
  sheetPicks(ctx, hud, sheet, tools) { beginAt(ctx, hud, sheet, tools); }, sheetShown: beginShown,
};
