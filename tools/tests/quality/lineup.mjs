// The bodies of public/assets/human side by side in the game, standing, walking and close up.
//   node tools/shot.mjs tools/tests/quality/lineup.mjs --q high --w 1600 --h 800 --url "?cast=elder,baker,captain&seed=7"     OUT=name (shots/<name>_*.png)
export default async ({ ev, shot, log }) => {
  const names = await ev(async () => {
    const g = game, { Animator } = await import('/src/human/animator.js'); const list = new URLSearchParams(location.search).get('cast').split(','); window.LU = []; g.freeCam = true;
    for (const e of g.enemies?.list || []) if (e.human) e.human.root.visible = false;
    const ox = -30, oz = -455; list.forEach((k, i) => { const h = g.humans.create({ role: 'fighter', kind: k, variant: 0 }); if (!h.root.parent) g.scene.add(h.root); const x = ox + i * 1.25, y = g.solids.floorAt(x, oz, 1e9), a = new Animator(g, h.rig, { seed: 3 + i, scale: h.spec?.scale || 1, who: {} }), s = { pos: new g.THREE.Vector3(x, y, oz), yaw: 0, vel: new g.THREE.Vector3(), stance: 'stand', aim: 0, aimDir: new g.THREE.Vector3(0, 0, 1), look: null, fatigue: 0, breath: null, weapon: null, weaponHold: 'none', seat: null, platformVel: null, grounded: true }; h.auto = false; h.show(0); LU.push({ h, a, s, k }); }); return list.filter((k, i) => LU[i].h.kind !== k).map((k) => 'MISSING ' + k);
  }); if (names.length) log('FAIL', names.join());
  const run = (sec, v) => ev(([sec, v]) => { for (let t = 0; t < sec; t += 1 / 60) for (const o of LU) { o.s.vel.set(0, 0, v); o.a.update(1 / 60, o.s); } for (const o of LU) { o.h.update(1 / 60, o.s); o.h.root.updateMatrixWorld(true); } }, [sec, v]);
  const cam = (i, d, hh, side, fov) => ev(([i, d, hh, side, fov]) => { const c = game.camera, o = LU[Math.min(i, LU.length - 1)], m = i < 0 ? (LU[0].s.pos.x + LU.at(-1).s.pos.x) / 2 : o.s.pos.x, y = LU[0].s.pos.y; c.up.set(0, 1, 0); c.position.set(m + side, y + hh, LU[0].s.pos.z + d); c.lookAt(m, y + hh - (i < 0 ? .25 : 0), LU[0].s.pos.z); c.fov = fov; c.updateProjectionMatrix(); }, [i, d, hh, side, fov]);
  const O = process.env.OUT || 'lineup', n = await ev(() => LU.length);
  await run(1.5, 0); await cam(-1, 5.2, 1.25, 0, 12 + n * 7); await shot(O + '_stand'); await cam(-1, -5.2, 1.25, 0, 12 + n * 7); await shot(O + '_back'); await run(1.12, 1.4); await cam(-1, 5.2, 1.25, 1.5, 12 + n * 7); await shot(O + '_walk');
  await run(1.5, 0); for (let i = 0; i < n && process.env.FACES !== '0'; i++) { await cam(i, 1.5, 1.6, .5, 24); await shot(O + '_face' + i); }
};
