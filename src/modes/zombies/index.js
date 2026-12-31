// ZOMBIES (Dead Waves): a wet night in a dead town, waves without end, a different way to fight.
// Light values only: this file is read before the game is loaded, so it may import nothing of the shared game except core/map.js. The rest is in parts.js.
import { CITY, JUNGLE } from '../../core/map.js';
import page from './page.json';
import { look } from './look.js';
import { people } from './people.js';
import { sounds } from './loud.js';
import files from './files.json';
/** Where the pick-ups were left when everybody ran: x along the road, metres beside its middle, turned by. */
const LEFT = JUNGLE ? [[-94, 1.1, 0.5], [-34, -1.6, -0.9], [14, 0.6, 1.9], [62, -1.8, 0.2], [122, 1.2, 2.7]] : CITY ? [[-112, 1.1, 0.5], [-28, -1.6, -0.9], [44, 0.6, 1.9], [104, -2.2, 0.2], [196, 1.4, 2.7]] : [[-58, 1.1, 0.5], [-6, -1.6, -0.9], [34, 0.6, 1.9], [92, -2.2, 0.2], [171, 1.4, 2.7]];
export default {
  page,
  line: 'dead', heading: 'Longshot Ridge: Dead Waves', version: 'Dead Waves, version 21', look, people, sounds, files: new Set(files.own),
  difficulty: {
    easy: { label: 'Easy', hurt: 0.6, pace: 0.86, solve: true, mark: true },
    normal: { label: 'Normal', hurt: 1, pace: 1, solve: true, mark: true },
    hard: { label: 'Hard', hurt: 1.3, pace: 1.1, solve: false, mark: false },
  },   // hurt: share of a hit you take. pace: how fast the dead are
  /** Where a night begins: in the street, always. Up on the ridge it was too easy. */
  starts: { town: JUNGLE ? { label: 'Lowbank', x: -72, z: -368, yaw: -2.0, street: 'village' } : CITY ? { label: 'Bell Square', x: 2, z: -455, yaw: Math.PI, street: 'square' } : { label: 'Main street', x: 30, z: -470, yaw: Math.PI, street: 'town' } },
  start: 'town',
  /** Who you are. Changing it loads the page again. */
  choices: { survivor: { mara: { label: 'Mara' }, dex: { label: 'Dex' } } },
  arms: {
    ammo: { '40mm': { arm: 9 } },
    weapons: {   // half the reserve of the other modes
      bolt: { reserve: 40 }, dmr: { reserve: 90 }, amr: { reserve: 25 }, ar: { reserve: 210 }, ak: { reserve: 180 }, smg: { reserve: 224 }, lmg: { reserve: 400 }, mmg: { reserve: 300, use: 'Heavy belt, cuts them in half' }, shotgun: { reserve: 56 }, gl: { reserve: 18, use: 'Six grenades, not too close' }, rpg: { reserve: 5 },
    },
    grenades: { max: 5 }, start: { slots: ['ar', 'shotgun', null, null] },   // in hand first: rifle, shotgun, launcher, long gun
  },
  spots: [   // guns lying about in the desert town, best places first
    { weapon: 'lmg', site: 'town' }, { weapon: 'mmg', site: 'checkpoint' }, { weapon: 'shotgun', site: 'town' }, { weapon: 'gl', site: 'hamlet' }, { weapon: 'shotgun', site: 'roadhouse' }, { weapon: 'gl', site: 'watchpost' },
    { weapon: 'dmr', site: 'camp' }, { weapon: 'amr', site: 'watchpost' }, { weapon: 'rpg', site: 'checkpoint' }, { weapon: 'smg', site: 'roadhouse' },
    { weapon: 'rpg', site: 'hamlet' }, { weapon: 'ak', site: 'hamlet' }, { weapon: 'smg', site: 'wreck' }, { weapon: 'dmr', site: 'oasis' }, { weapon: 'rpg', site: 'town' }, { weapon: 'smg', site: 'town' }, { weapon: 'ak', site: 'farm' },
  ],
  day: { waves: 10 },   // the night goes by with the waves
  sites: { hollow: true, lamps: true, deserted: true, roundJungle: true, rubble: true, solid: ['stall', 'shelf', 'bed', 'chest', 'cart', 'desk', 'cabinet', 'firewood', 'trough', 'bucket', 'stoolHigh', 'fruit', 'spices', 'bread', 'pans', 'scarves', 'rug', 'rugRolled', 'blanketHeap', 'bedroll', 'bundle', 'stove', 'plant'] },
  rules: {
    hostiles: 0, overAt: 1, crateWait: 75, first: { x: 0, z: 26 }, anySecond: true, anyGun: true, plainTap: true, wander: true,
    moment: { far: 70, row: 30, bang: 8 },   // hud/tally.js: here they come close and in crowds
    slots: { rifle: 0, smg: 0, mg: 0, shotgun: 1, launcher: 2, gl: 2, sniper: 3 },   // automatics, shotgun, launchers, long guns
    back: [[-0.10, 0.02, -0.235, 0.20], [0.11, 0.02, -0.235, -0.22], [0.02, 0.05, -0.295, 0.05], [0.16, -0.02, -0.255, -0.42]],   // the survivors carry no big pack, so the guns lie close to the jacket
    tuning: { jog: 4.7, sprint: 7.7, health: { trickle: 4, trickleAfter: 6, back: 0.5 } },   // the quickest of the dead come at 7.3
    trucks: { hit: 1, cap: false, leak: .5, ammo: [.08, .26], smoke: false, fuse: [4, 5], cook: 2.6, blast: { he: 125, fuel: 78, ammo: 62, frag: 36, nade: 36 } },
  },
  maps: { desert: 'Town' }, keys: [['L', 'Torch on, off']], settingsLast: true, ownScore: true,
  texts: {
    enter: 'Start the next wave now', over: 'Start over from wave 1', killed: 'You were eaten', killer: 'They will be busy with you for a while', tip: 'Aim for the head. Arms and legs only slow them', he: 'It', them: 'of them', one: 'One of them', camp: 'Camp', groups: { foot: 'The dead' },
    done: ['Hold out for ten waves', 'Hold out for ten waves. Esc shows every control'],
    levels: { easy: 'From few sides, slower. Bites hurt less', normal: 'They mean to eat you', hard: 'From all sides, faster. Bites hurt more, no hit marks' },
    label: ({ waves: W }, n) => (W.phase === 'done' ? 'You held the night' : W.phase === 'break' ? `Wave ${W.n + 1} in ${Math.max(0, Math.ceil(W.t))}` : `Wave ${W.n}, ${n} left`),
    objective(ctx, paused) { const w = ctx.waves, n = ctx.enemies?.remaining ?? w.rule.n, name = w.rule.name ? `, ${w.rule.name.toLowerCase()}` : ''; if (w.phase === 'done') return 'You held the night. Nobody comes any more.'; if (w.phase === 'break') return `Wave ${w.n + 1} is coming: ${w.next.n} of the dead. Fill up and find a good place.`; return paused ? `Wave ${w.n}${name}: ${n} of the dead left.` : `Stay alive. Wave ${w.n}${name}: put down ${w.rule.n} of the dead, and reach every flare before it burns out.`; },
    stat: (ctx) => { const best = ctx.score?.best; return best ? `Best score ${best.toLocaleString('en-US')}` : ''; },
  },
  convoy: () => ({ parked: LEFT }),
  parts: () => import('./parts.js'),
};
