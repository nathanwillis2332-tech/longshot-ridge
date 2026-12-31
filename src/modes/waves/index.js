// WAVES: ten waves of soldiers with a break between them.
// Light values only: this file is read before the game is loaded, so it may import nothing of the shared game except core/map.js. The rest is in parts.js.
import page from './page.json';
export default {
  page,
  line: 'waves', heading: 'Longshot Ridge: Waves', version: 'Waves, version 21', soldiers: true,
  rules: { overAt: 1, towerMarksmen: 1 },
  day: { waves: 10 },   // dusk falls with the last wave
  texts: {
    enter: 'Start the next wave now', over: 'Start over from wave 1', killed: 'Killed in action', civil: 'Civilian killed: no resupply after this wave', done: ['Hold out for ten waves', 'Hold out for ten waves. Esc shows every control'],
    levels: { easy: 'Single men, slow, poor aim. Hits hurt less', normal: 'Teams that cover each other. A fair fight', hard: 'Teams from both sides, rushes, grenades. Hits hurt more, no hit marks' },
    label: ({ waves: W }, n) => (W.phase === 'done' ? 'All waves cleared' : W.phase === 'break' ? `Wave ${W.n + 1} of ${W.total} in ${Math.max(0, Math.ceil(W.t))}` : `Wave ${W.n} of ${W.total}, ${n} left`),
    objective(ctx, paused) { const w = ctx.waves, n = ctx.enemies?.remaining ?? w.rule.men, where = w.rule.where; if (w.phase === 'done') return 'All ten waves are clear.'; if (w.phase === 'break') return `Wave ${w.n + 1} of ${w.total} is on its way: ${w.next.men} hostiles, convoy ${w.next.where}.`; return paused ? `Wave ${w.n} of ${w.total}: ${n} hostile${n === 1 ? '' : 's'} left. Keep civilians out of your line of fire.` : `Hold out for ten waves. Wave ${w.n}: take out ${w.rule.men} hostiles, convoy ${where}. Keep civilians out of your line of fire.`; },
  },
  parts: () => import('./parts.js'),
};
