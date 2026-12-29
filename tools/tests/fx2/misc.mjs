// Bullet strikes by surface, wall blasts in the town (sun and shade), smoke fade-out, occlusion test, streamers under a truck.
import fs from 'node:fs';
export default async ({ ev, log, root }) => {
  const P = 'shots/fx2/' + (process.env.OUT || 'misc').replace('fx2/', ''); fs.mkdirSync(root + '/' + P, { recursive: true });
  const snap = async (n, src) => { const d = await ev((s) => { const r = (0, eval)(s); game.draw(1 / 60); return [document.getElementById('view').toDataURL('image/jpeg', 0.93), r]; }, src); fs.writeFileSync(`${root}/${P}/${n}.jpg`, Buffer.from(d[0].split(',')[1], 'base64')); log(n, d[1] ?? ''); };
  await ev(() => { game.freeCam = true; game.wind.base = 4; if (game.player) game.player.damage = () => {}; window.V = game.THREE.Vector3; window.H = game.fx.groundY; window.cam = (p, t, f = 50) => { const c = game.camera; c.position.set(p[0], H(p[0], p[2]) + p[1], p[2]); c.lookAt(t[0], H(t[0], t[2]) + t[1], t[2]); c.fov = f; c.updateProjectionMatrix(); c.updateMatrixWorld(); }; game.advance(1); });
  await snap('a_impacts', `cam([12, 1.6, 26.5], [12, 0.6, 22]); ['sand', 'gravel', 'rock', 'metal', 'wood', 'mud', 'cloth'].forEach((s, i) => { const x = 9 + i; game.fx.impact({ point: new V(x, H(x, 22) + 0.02 + (i > 1 ? 0.8 : 0), 22), normal: i > 1 ? new V(0, 0.2, 1).normalize() : new V(0, 1, 0), dir: new V(0, -0.1, -1), surface: s, ammo: '7.62x51' }); }); game.advance(0.1); 0`);
  await snap('b_impacts', `game.advance(0.4); 0`);
  await snap('c_townwall0', `cam([34, 1.7, -476], [40, 2.2, -490], 60); { const c = game.camera, d = new V(0, 0, -1).applyQuaternion(c.quaternion), h = game.hit.cast(c.position, d, 40); window.WH = h; const n = h.normal, e = h.point.clone().addScaledVector(n, 0.3).setY(h.point.y - 0.3), b = new V(n.x + n.z * 0.45, 0.05, n.z - n.x * 0.45).normalize(), q = game.hit.cast(e, b, 16), L = Math.min(15, (q?.t ?? 16) - 0.7); c.position.copy(e).addScaledVector(b, L); c.lookAt(h.point.x, h.point.y + 1.2, h.point.z); c.fov = 65; c.updateProjectionMatrix(); c.updateMatrixWorld(); } if (WH) game.fx.explosion({ pos: WH.point, kind: 'he', normal: WH.normal, surface: 'mud', seed: 4 }); game.advance(0.4); WH && WH.point.toArray().map((x) => x.toFixed(1)).join()`);
  await snap('d_townwall1', `game.advance(2.2); 0`);
  await snap('e_towndrum0', `game.fx.reset(); game.fx.explosion({ pos: new V(WH.point.x + WH.normal.x * 2, H(WH.point.x, WH.point.z) + 0.4, WH.point.z + WH.normal.z * 2), kind: 'fuel', size: 0.5, seed: 6 }); game.advance(0.6); 0`);
  await snap('f_towndrum1', `game.advance(3); 0`);
  if (process.env.SHORT) return;
  await snap('g_he35', `game.fx.reset(); cam([-13, 1.8, -400], [-20, 4, -416], 60); game.fx.explosion({ pos: new V(-20, H(-20, -416) + 0.15, -416), kind: 'he', normal: new V(0, 1, 0), seed: 7 }); game.advance(2.6); 0`);
  await snap('h_he35', `game.advance(0.5); 0`);
  await snap('i_burn', `game.trucks?.halt?.(); game.advance(5); { const t = (window.T0 = game.trucks.list[2]); t.ignite('tank'); t.fuse = 9; game.advance(6); const g = t.root.position; cam([g.x + 5, 1.6, g.z + 7], [g.x, 1.3, g.z], 55); } JSON.stringify(game.fx.stats())`);
  await snap('j_wreck', `game.advance(3 + 14); { const g = T0.root.position; cam([g.x + 5, 1.6, g.z + 7], [g.x, 1.3, g.z], 55); } T0.state + ' ' + JSON.stringify(game.fx.stats())`);
  await snap('k_wreckfar', `{ const g = T0.root.position; cam([g.x + 60, 2, g.z + 90], [g.x, 22, g.z], 55); const a = new V(g.x + 60, H(g.x + 60, g.z) + 12, g.z), b = new V(g.x - 60, H(g.x - 60, g.z) + 12, g.z); 'occlusion through column ' + game.fx.occlusion(a, b).toFixed(2) + ', clear air ' + game.fx.occlusion(new V(300, 5, 0), new V(300, 5, 40)).toFixed(2); }`);
  await snap('l_wreck60', `game.advance(40); JSON.stringify(game.fx.stats())`);
};
