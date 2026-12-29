// Blowing sand must take the shadow of whatever stands over it: spawn (player shadow), beside a truck, town street.
export default async ({ ev, shot }) => {
  const cam = (p, t, f = 50) => ev(([p, t, f]) => { game.freeCam = true; const c = game.camera, H = game.fx.groundY; c.position.set(p[0], H(p[0], p[2]) + p[1], p[2]); c.lookAt(t[0], H(t[0], t[2]) + t[1], t[2]); c.fov = f; c.updateProjectionMatrix(); c.updateMatrixWorld(); }, [p, t, f]);
  await ev(() => { game.wind.base = 5; game.advance(1); }); await shot('fx2/st_spawn', { canvas: true });
  await ev(() => { game.trucks.halt?.(); game.advance(6); const g = game.trucks.list[0].root.position; window.G = [g.x, g.z]; }); const g = await ev(() => G); await cam([g[0] + 5, 1.3, g[1] + 7], [g[0], 0.4, g[1]]); await ev(() => game.advance(0.8)); await shot('fx2/st_truck', { canvas: true });
  await cam([30, 1.7, -470], [30, 0.8, -500], 60); await ev(() => game.advance(1.5)); await shot('fx2/st_town', { canvas: true });
  await ev(() => { const V = game.THREE.Vector3; if (game.player) game.player.damage = () => {}; game.combat.explode({ pos: new V(31, game.fx.groundY(31, -492) + 0.45, -492), ammo: 'fuel', size: 0.5 }); game.advance(0.5); }); await shot('fx2/st_town_drum1', { canvas: true }); await ev(() => game.advance(1.6)); await shot('fx2/st_town_drum2', { canvas: true });
  await ev(() => { const V = game.THREE.Vector3; game.advance(12); game.combat.explode({ pos: new V(31, game.fx.groundY(31, -492) + 0.1, -492), ammo: 'frag' }); game.advance(0.5); }); await shot('fx2/st_town_frag', { canvas: true });
};
