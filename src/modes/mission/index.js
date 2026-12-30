// MISSION: one convoy, a garrison, 40 hostiles. Clear the area once.
// Light values only: this file is read before the game is loaded, so it may import nothing of the shared game except core/map.js. The rest is in parts.js.
import { CITY, JUNGLE } from '../../core/map.js';
import page from './page.json';
export default {
  page,
  line: 'ridge', heading: 'Longshot Ridge', version: 'Version 30', soldiers: true,
  rules: { enterRestarts: true },
  day: { minutes: 15 },   // from the late afternoon to dusk
  texts: {
    enter: 'Restart mission', over: 'Restart mission', killed: 'Killed in action', civil: 'Civilian killed: this run counts for no best', done: ['Stop the convoy and clear the valley', 'Enter restarts, Esc shows every control'],
    levels: { easy: 'Single men, slow, poor aim. Hits hurt less', normal: 'Teams that cover each other. A fair fight', hard: 'Teams from both sides, rushes, grenades. Hits hurt more, no hit marks' },
    label: (ctx, n) => (n <= 0 ? 'Area clear' : n === 1 ? '1 hostile remaining' : `${n} hostiles remaining`),
    objective(ctx, paused) { const n = ctx.enemies?.remaining ?? 40; return paused ? (n ? `${n} hostile${n === 1 ? '' : 's'} left. Keep civilians out of your line of fire.` : 'The area is clear.') : JUNGLE ? `Stop the convoy on the river road and clear the valley of all ${n} hostiles. Plants hide them, and they hide you. Keep civilians out of your line of fire.` : CITY ? `Stop the convoy on Long Street and clear the town of all ${n} hostiles, house by house. Keep civilians out of your line of fire.` : `Stop the convoy on the road below and clear the area of all ${n} hostiles. Keep civilians out of your line of fire.`; },
  },
  parts: () => import('./parts.js'),
};
