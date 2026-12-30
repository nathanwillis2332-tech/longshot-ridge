// The game must not stand still when something blows up: (1) nothing has to be built for the first blast, (2) several fires in the scope stay cheap on a phone, (3) an error in one step does not stop the picture. (A picture that takes for ever makes the game lighter: core/dynres.test.mjs.)
export default async ({ ev, log }) => {
  let bad = 0; const ok = (n, c, x) => { if (!c) bad++; log((c ? 'ok   ' : 'FAIL ') + n + ' ' + JSON.stringify(x ?? '')); };
  const first = await ev(() => {
    const g = game, V = g.THREE.Vector3, ids = () => g.renderer.info.programs.map((p) => p.id), run = (s) => { for (let i = 0; i < s * 30; i++) { g.update(1 / 30); if (i % 3 === 0) g.draw(1 / 30); } }; g.player.healthSys.god = true; run(1); const had = new Set(ids()), at = (d) => g.player.eye.clone().addScaledVector(new V(Math.sin(g.player.yaw), 0, Math.cos(g.player.yaw)), d).setY(g.player.pos.y), fresh = {};
    for (const [ammo, d] of [['rocket', 30], ['fuel', 34], ['frag', 26], ['40mm', 38]]) { g.combat.explode({ pos: at(d), ammo, shooter: 'player', normal: new V(0, 1, 0) }); run(0.6); const n = ids().filter((i) => !had.has(i)); n.forEach((i) => had.add(i)); fresh[ammo] = n.length; } return fresh;
  });
  ok('no shader is built when something blows up', Object.values(first).every((n) => !n), first);
  const cost = await ev(() => {
    const g = game, V = g.THREE.Vector3, B = g.fx.balls; if (!B) return null; g.events.emit('mission:reset', {}); g.player.healthSys.god = true; for (let i = 0; i < 10; i++) g.update(1 / 30); const p = g.player.eye.clone().addScaledVector(new V(Math.sin(g.player.yaw), 0, Math.cos(g.player.yaw)), 22).setY(g.player.pos.y); let px = 0, n = 0; const set = B.rt.viewport.set; B.rt.viewport.set = function (x, y, w, h) { px += w * h; n++; return set.call(this, x, y, w, h); };
    for (let i = 0; i < 6; i++) g.combat.explode({ pos: p.clone().add(new V(i - 3, 0, i % 2)), ammo: 'fuel', shooter: 'player', normal: new V(0, 1, 0) }); for (let i = 0; i < 20; i++) g.update(1 / 30); px = n = 0; g.draw(1 / 60); B.rt.viewport.set = set; return { fires: n, pixels: px, steps: B.march.defines.STEPS, million: +(px * B.march.defines.STEPS / 1e6).toFixed(2), phone: g.settings.phone };
  });
  if (cost?.phone) ok('six fires in the picture stay under 1.2 million steps on a phone', cost.million <= 1.2, cost); else log('     steps of the fires ' + JSON.stringify(cost));
  const live = await ev(async () => {
    const g = game; if (!g.frameOnce) return null; const f0 = g.frame, bang = { update() { throw new Error('test error'); } }; g.mods.combat.update_ = g.mods.combat.update; g.mods.combat.update = bang.update; for (let i = 0; i < 5; i++) g.frameOnce(16.7); const drawn = g.frame - f0; g.mods.combat.update = g.mods.combat.update_; const n = g.errors.length; g.errors.length = 0; return { drawn, noted: n };
  });
  ok('an error in one step does not stop the picture', live?.drawn === 5 && live.noted > 0 && live.noted < 5, live);
};
