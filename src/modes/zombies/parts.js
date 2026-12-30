// ZOMBIES: the parts that are built on the shared game.
import { prefs } from '../../core/settings.js';
import { Waves } from '../../waves/clock.js';
import { WaveCard } from '../../waves/card.js';
import { WaveKeys, freshWave } from '../../waves/keys.js';
import { beginAt, beginShown, fallen } from '../../waves/begin.js';
import { ruleOf, PLAN } from './plan.js';
import { Perks } from './perks.js';
import { Score } from './score.js';
import { air } from './air.js';
import { groundMaterial } from './world/ground.js';
import { createLamps } from './world/lamps.js';
import { createRain } from './world/rain.js';
import { Ruins } from './ruins.js';
import { Glow } from './combat/glow.js';
import { Drops } from './combat/drops.js';
import { Rush } from './combat/rush.js';
import { Hold } from './player/hold.js';
import { Splat } from './hud/splat.js';
import { ScoreHud } from './hud/score.js';
import { Picker } from './hud/picker.js';
import { Victory } from './hud/victory.js';
import { DeadSheet } from './sheet.js';
import light from './index.js';
export default {
  crew: [['enemies', () => import('./enemies/index.js')]], air, fallen, Summary: DeadSheet, duo: async () => (await import('./duo.js')).DeadDuo,
  setup(ctx) { ctx.waves = new Waves(ctx, { rule: ruleOf, made: PLAN.length, rest: 20 }); ctx.perks = new Perks(ctx); ctx.score = new Score(ctx); },
  sites: { ...light.sites, Ruins },
  world: {
    ground: groundMaterial,
    textures: (T) => ({ grassC: T('grass_c.webp', { srgb: true }), grassN: T('grass_n.webp'), aspC: T('asphalt_c.webp', { srgb: true }), aspN: T('asphalt_n.webp'), gravelC: T('asphalt_c.webp', { srgb: true }), gravelN: T('grass_n.webp'), sky: T('storm.webp', { aniso: 4, srgb: true, repeat: false }) }),
    setup(ctx, world, tex) { const lamps = (world.lamps = createLamps(ctx, world, tex)), rain = (world.rain = createRain(ctx)); return { update(dt) { lamps.update(dt); rain.update(dt); }, preRender(cam) { rain.preRender(cam); lamps.preRender(cam); } }; },
  },
  player(ctx, player) { return (player.hold = new Hold(ctx, player)); },
  combat(ctx, C) { const glow = (C.glow = new Glow(ctx)), drops = (C.drops = new Drops(ctx, C, glow)), rush = (C.rush = new Rush(ctx, C, glow)); return { update(dt) { drops.update(dt); rush.update(dt); glow.update(); } }; },
  /** Compass: the flare on it, and where the dead that have not noticed him stand. */
  flag: (C) => C.rush?.on, group: (e) => ((e.state === 'unaware' || e.state === 'feeding') && e.o?.site) || 'foot',
  badStart: (E) => E && !(E.total > 0),
  hudBelow: (ctx, hud) => (hud.splat = new Splat(ctx, hud.root)),
  hudEvents(ctx, combat, hud) {
    ctx.events.on('wave:clear', () => { combat.arsenal.resupply(0.3); const P = ctx.player; if (P && !P.dead) P.health = Math.min(ctx.perks.v.hp, P.health + 40); }); ctx.events.on('wave:start', () => freshWave(ctx, combat, hud));
  },
  hudParts(ctx, combat, hud) {
    const card = (hud.wave = new WaveCard(ctx, combat, hud, {
      clear: (W) => { const R = W.next; return `${W.n === W.made ? 'From here on it never ends. ' : ''}Crates have ammunition. Next: ${R.name ? R.name + ', ' : ''}${R.n} of them`; },
      next: (W) => { const R = W.rule; return [`Wave ${W.n}`, R.name ? `${R.name}, ${R.n} of the dead` : `${R.n} of the dead are coming`]; },
    })), points = (hud.score = new ScoreHud(ctx, combat, hud)), night = (hud.victory = new Victory(ctx, combat, hud)), picker = (hud.picker = new Picker(ctx, combat, hud)), keys = new WaveKeys(ctx, hud);
    return {
      keys(I) { const L = ctx.world?.lamps; if (I.hit('KeyL') && L) { L.torch = !L.torch; ctx.audio?.ui?.('uiTap', 0.7); } if (ctx.player) ctx.player.torch = !!L?.torch; keys.update(I); },
      update(dt, hide, W, H) { card.update(dt, hide || picker.wait > 0 || night.wait > 0 || night.open || points.newsT > 0 || !!combat.rush.on); points.update(dt, hide, W, H); night.update(dt); picker.update(dt); },
    };
  },
  sheetPicks(ctx, hud, sheet, tools) { beginAt(ctx, hud, sheet, tools); }, sheetShown: beginShown,
  /** Who you are, on the first page. */
  sheetPicks2(ctx, hud, sheet, { pick, into, core }) { const S = ctx.settings; into(core); sheet.who = pick('You are', Object.entries(light.choices.survivor).map(([k, d]) => [k, d.label]), S.survivor, (k) => { if (S.survivor === k) return; prefs.set('survivor', k); sheet.who.textContent = 'Loading'; location.reload(); }); },
};
