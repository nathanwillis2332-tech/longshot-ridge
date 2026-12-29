// Time sequences of explosions at three distances. Env: SC=scene list, T=times, OUT=folder, SEED
// scenes: name = <view>_<kind>. view: scope (430 m), mid (80 m), near (15 m), sky (looking up against the sky), wide (true scope hip fov)
import fs from 'node:fs'; import path from 'node:path';
export default async ({ page, ev, log, root }) => {
  const out = process.env.OUT || 'fx2/base', T = (process.env.T || '0.03,0.1,0.25,0.5,1,2,4,8,20').split(',').map(Number), SC = (process.env.SC || 'scope_truck').split(',');
  await ev(() => { game.freeCam = true; game.advance(0.5); window.PD = game.player && (game.player.damage = () => {});
    window.setView = (v, p) => { const c = game.camera, S = game.pipeline.scope, V = game.THREE.Vector3, H = game.fx.groundY; let e, t = new V(p.x, p.y + 4, p.z), fov = 50; S.active = 0; if (game.combat) game.combat.scoped = 0;
      if (v === 'scope') { e = new V(0, H(0, -0.5) + 0.4, -0.5); fov = 9; t.y = p.y + 5; S.active = 1; S.haze = 0.6; S.blurEdge = 1; if (game.combat) game.combat.scoped = 1; }
      else if (v === 'tight') { e = new V(0, H(0, -0.5) + 0.4, -0.5); fov = 4; t.y = p.y + 3; S.active = 1; S.haze = 0.6; S.blurEdge = 1; }
      else { const d = { mid: 80, near: 15, close: 9, sky: 40, far: 180 }[v], a = +(window.AZ ?? 0.5); e = new V(p.x + Math.sin(a) * d, 0, p.z + Math.cos(a) * d); e.y = H(e.x, e.z) + (v === 'mid' ? 2.2 : v === 'sky' ? 1.2 : 1.8); fov = { mid: 40, near: 60, close: 60, sky: 55, far: 30 }[v]; t.y = p.y + { mid: 8, near: 3.6, close: 1.5, sky: 15, far: 12 }[v]; }
      c.position.copy(e); c.lookAt(t); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); };
    window.spot = (x, dz = 0) => { const V = game.THREE.Vector3; const z = -430 + dz; return new V(x, game.fx.groundY(x, z), z); };
    window.boom = (k, p, o = {}) => { const V = game.THREE.Vector3; p = p.clone();
      if (k === 'fx') return game.fx.explosion({ pos: p.setY(p.y + 0.8), kind: 'fuel', size: 1, seed: 5 }); if (k === 'barrel') return game.fx.explosion({ pos: p.setY(p.y + 0.5), kind: 'fuel', size: 0.5, seed: 9 });
      game.fx.explosion({ pos: p.setY(p.y + 0.15), kind: k, size: 1, seed: 7, normal: new V(0, 1, 0) }); }; });
  let n = 0; for (const s of SC) {
    const [view, kind, opt] = s.split('_'); await ev(([view, kind, opt, n]) => { game.fx.reset(); if (game.audio) game.audio.play = () => {}; window.AZ = opt ? +opt : 0.5; window.FOLLOW = kind === 'burn'; if (!/truck|burn/.test(kind)) window.TT = null;
      if (kind === 'truck' || kind === 'rtruck' || kind === 'burn') { const L = game.trucks.list, t = window.TT = L[(window.ti = (window.ti ?? -1) + 1) % L.length]; const g = t.root.position; window.P0 = g.clone(); P0.y = game.fx.groundY(g.x, g.z); }
      else window.P0 = spot(-20 + n * 0.001, 14);
      if (view === 'scope' || view === 'tight') { if (!window.TT || !/truck|burn/.test(kind)) P0.copy(spot(-20, 2)); }
      setView(view, P0); if (kind === 'truck') TT.explode(); else if (kind === 'burn') TT.ignite('tank'); else if (kind === 'rtruck') { const q = P0.clone(); q.y += 0.9; q.z += 1.2; game.combat.explode({ pos: q, ammo: 'rocket', shooter: 'player', hit: { owner: TT } }); } else boom(kind, P0); }, [view, kind, opt, n++]);
    let t = 0; for (const u of T) { const t0 = Date.now(); const d = await ev(([dt, view]) => { game.advance(dt); if (window.TT && window.FOLLOW && !/scope|tight/.test(view)) { const g = TT.root.position; P0.set(g.x, game.fx.groundY(g.x, g.z), g.z); setView(view, P0); } const a = performance.now(); game.draw(1 / 60); const url = document.getElementById('view').toDataURL('image/jpeg', 0.93); return [url, performance.now() - a, JSON.stringify(game.fx.stats())]; }, [u - t, view]); t = u;
      const f = path.join(root, 'shots', out, `${s}_${u.toFixed(2).padStart(6, '0')}.jpg`); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, Buffer.from(d[0].split(',')[1], 'base64')); log(s, u, 'draw', d[1] | 0, 'ms total', Date.now() - t0, d[2]); }
  }
};
