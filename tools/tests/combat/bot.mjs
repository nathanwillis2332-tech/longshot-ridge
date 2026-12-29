// node tools/shot.mjs tools/tests/combat/bot.mjs --url "?bot=1" : plays the mission without drawing, prints every shot
export default async ({ page, shot, ev, log }) => {
  await ev(() => game.combat.hud.ready); const lim = +(process.env.LIM || 240), pics = process.env.PICS === '1'; let last = 0; await ev(() => { window.deaths = 0; window.dmg = []; game.events.on('player:down', () => window.deaths++); game.events.on('player:hit', (e) => window.dmg.push([Math.round(game.combat.bot.time), Math.round(e.amount), e.part])); }); if (process.env.HUNT) await ev(() => { game.combat.bot.go('hunt'); });
  for (let t = 0; t < lim; t += 5) {
    const t0 = Date.now(), s = await ev(() => { game.advance(5); return JSON.stringify({ ...game.combat.bot.summary(), log: game.combat.bot.log, st2: game.player.stance, k: game.combat.scoped, at: [game.player.pos.x | 0, game.player.pos.z | 0], hp: (game.player.health | 0) + '/d' + window.deaths + ' ' + JSON.stringify(window.dmg.splice(0)), txt: document.querySelector('#ui .count').textContent, err: game.errors.slice(0, 3) }); }); const o = JSON.parse(s);
    for (; last < o.log.length; last++) log(JSON.stringify(o.log[last])); if (t % 20 === 0) log('t', o.time, o.state, o.st2, 'k', o.k.toFixed(2), 'shots', o.shots, 'at', o.at, 'hp', o.hp, 'left', o.remaining, '| ' + o.txt, (Date.now() - t0) + 'ms/5s', o.err.length ? o.err : ''); if (pics && t % 30 === 0) await shot('combat/bot_' + t); if (o.done) { log('DONE', JSON.stringify({ time: o.time, shots: o.shots, onBody: o.onBody, txt: o.txt })); break; }
  }
};
