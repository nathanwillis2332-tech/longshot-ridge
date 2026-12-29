export default async ({ ev, shot, log }) => {
  await ev(() => { game.advance(0.5); fxlab.scope(9, 0); }); await shot('fx/w9'); log(JSON.stringify(await ev(() => fx = game.fx.stats())));
  await ev(() => { fxlab.scope(3, 0); fxlab.run('sand', -1.5, 3); fxlab.run('cloth', 2, 3, { h: 1.3 }); game.advance(0.12); }); await shot('fx/i3_012'); await ev(() => game.advance(0.4)); await shot('fx/i3_05');
  await ev(() => { fxlab.scope(9, 0, 6); fxlab.run('explosion'); game.advance(0.5); }); await shot('fx/ex_05');
};
