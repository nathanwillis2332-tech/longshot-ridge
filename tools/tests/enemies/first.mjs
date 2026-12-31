// Three things that went wrong at the start of a game. Mission and Waves: men with a trade of their own (heavy, grenadier, radio) are there in the very first game, and keep their trade when they are sent round the flank.
// Everybody: the first enemies are placed when the player already stands where he begins. Zombies: some of the dead are near him.
export default async ({ ev, log }) => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; log((c ? 'ok   ' : 'FAIL ') + n + ' ' + JSON.stringify(x ?? '')); };
  const s = await ev(() => { const P = game.player.pos, L = game.enemies.list.filter((f) => f.alive), d = L.map((f) => Math.hypot(f.pos.x - P.x, f.pos.z - P.z)).sort((a, b) => a - b); return { waves: game.waves?.n, dead: !!game.perks, trades: L.reduce((o, f) => { if (f.trade) o[f.trade] = (o[f.trade] || 0) + 1; return o; }, {}), near: d.slice(0, 5).map(Math.round), foot: L.filter((f) => !f.seat).map((f) => Math.round(Math.hypot(f.pos.x - P.x, f.pos.z - P.z))).sort((a, b) => a - b).slice(0, 3), me: [P.x, P.z].map(Math.round) }; });
  if (s.dead) { ok('the nearest of the dead is within 70 m', s.near[0] <= 70, s); ok('nobody rises closer than 30 m', s.near[0] >= 30, s.near[0]); return; }
  if (s.waves) ok('nobody on foot within 95 m at the start', s.foot[0] >= 95, s);
  else ok('the first game has men with a trade', Object.values(s.trades).reduce((a, b) => a + b, 0) >= 3, s.trades);
  const f = await ev(() => {
    const E = game.enemies, f = E.list.find((f) => f.alive && !f.seat && !f.o.post?.indoor && f.squad); f.setRole('heavy'); f.reset(); const hp = f.hp, S = f.squad, V = game.THREE.Vector3; for (const m of S.members) if (m.alive) S.report(game.player.pos, 5, true); f.alarm?.(1); f.state = 'cover';
    S.op = { st: 'called', men: [f], t: E.time, way: [{ x: f.pos.x + 4, z: f.pos.z }], goal: new V(f.pos.x + 8, f.pos.y, f.pos.z), info: {} }; f.role = 'flank'; f.P ||= {}; f.P.threat ||= game.player.pos.clone(); f._doFlank(); const r = { hp, trade: f.trade, role: f.role, op: S.op?.st }; S.update(1 / 60); r.still = !!S.op; return r;
  });
  ok('a heavy who goes round the flank is still a heavy', f.trade === 'heavy', f); ok('his squad knows that he is on his way', f.role === 'flank' && f.still, f);
  const a = await ev(() => { const f = game.enemies.list.find((q) => q.trade === 'heavy' || q.role === 'flank'), p = f.pos.clone(); p.y += 1.3; const hp = f.hp; f.onHit({ shooter: 'player', ammo: '9mm', speed: 380, energy: 480, dir: new game.THREE.Vector3(0, 0, -1) }, { part: 'torso', bone: 'chest', point: p, normal: new game.THREE.Vector3(0, 0, 1), t: 1 }); return { before: hp, after: f.hp, alive: f.alive }; });
  ok('his plate still stops a pistol round', a.alive && a.before - a.after < 30, a);
};
