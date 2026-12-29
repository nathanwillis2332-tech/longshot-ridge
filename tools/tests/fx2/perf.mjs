// Cost and leaks: draw time with nothing, with 6 blasts inside two seconds (near and through the scope), then 40 more blasts, then reset. Prints counts of everything that could pile up.
export default async ({ ev, log }) => {
  log(JSON.stringify(await ev(() => {
    const V = game.THREE.Vector3, H = game.fx.groundY, P = (x, z) => new V(x, H(x, z) + 0.6, z), out = {}, gl = game.renderer.getContext(), px = new Uint8Array(4);
    const time = (n = 3) => { const a = []; for (let i = 0; i < n; i++) { const t = performance.now(); game.draw(1 / 60); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); a.push(performance.now() - t); } return Math.round(Math.min(...a)); };
    const sim = (s) => { const t = performance.now(), n = Math.round(s * 60); let mx = 0; for (let i = 0; i < n; i++) { const q = performance.now(); game.update(1 / 60); mx = Math.max(mx, performance.now() - q); } return `${((performance.now() - t) / n).toFixed(2)} avg ${mx.toFixed(1)} max ms`; };
    const cam = (d) => { game.freeCam = true; const c = game.camera; if (d === 'scope') { c.position.set(0, H(0, -0.5) + 0.4, -0.5); c.lookAt(0, H(0, -430) + 5, -430); c.fov = 9; } else { c.position.set(4, H(4, -430 + d) + 1.8, -430 + d); c.lookAt(0, H(0, -430) + 5, -430); c.fov = 60; } c.updateProjectionMatrix(); c.updateMatrixWorld(); };
    const mem = () => { const m = game.renderer.info.memory, s = game.fx.stats(); return { geo: m.geometries, tex: m.textures, prog: game.renderer.info.programs.length, scene: game.scene.children.length, fxScene: game.fxScene.children.length, puffs: s.puffs, chips: s.chips, streaks: s.streaks, fires: s.fires, smokes: s.smokes }; };
    game.fx.reset(); game.advance(0.5); for (const d of [28, 'scope']) { cam(d); out['empty_' + d] = time(); }
    const six = () => { for (let i = 0; i < 6; i++) { game.fx.explosion({ pos: P(-14 + i * 6, -430 + (i % 2) * 7), kind: ['fuel', 'he', 'fuel', 'frag', 'fuel', 'ammo'][i], size: i === 2 ? 0.5 : 1, seed: i + 3 }); game.advance(0.33); } };
    out.mem0 = mem(); six(); for (const d of [28, 'scope']) { cam(d); out['six_2s_' + d] = time(); } out.sim_at_2s = sim(1); cam(28); out.six_3s_28 = time(); out.s3 = game.fx.stats(); out.half = game.fx.puffs.half; out.sim_at_3s = sim(3); out.six_6s_28 = time();
    for (let k = 0; k < 7; k++) { six(); game.advance(1); } game.draw(1 / 60); out.mem48 = mem(); out.sim_many = sim(1); game.advance(70); game.draw(1 / 60); out.mem_after70s = mem(); six(); game.events.emit('mission:reset', {}); game.fx.update(1 / 60); out.mem_reset = mem(); out.balls = game.fx.balls.list.filter((f) => f.on).length; out.err = game.errors.slice(0, 3); return out;
  }), null, 1));
};
