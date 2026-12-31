// Who is on the map in the modes with soldiers, in the order they are set up (game.js).
export const crew = [
  ['animals', () => import('./animals/index.js')],     // camels and donkeys (ctx.animals), some of them ridden by hostiles
  ['enemies', () => import('./index.js')],             // ctx.enemies
  ['civilians', () => import('./civilians/index.js')], // people of the town (ctx.civilians), not hostile
];
