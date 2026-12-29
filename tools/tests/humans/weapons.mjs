export default async ({ page, shot, ev }) => {
  await ev(() => { const T = game.THREE; game.freeCam = true; const g = window.G = new T.Group(); game.scene.add(g); const y = 60; g.position.set(0, y, 26);
    window.cam = (p, t, f) => { game.camera.position.set(p[0], y + p[1], 26 + p[2]); game.camera.fov = f; game.camera.updateProjectionMatrix(); game.camera.lookAt(t[0], y + t[1], 26 + t[2]); };
    ['sniper', 'carbine', 'carbineB', 'lmg', 'mountedGun'].forEach((k, i) => { const o = game.humans.weapon(k); o.position.y = -i * .5; if (k === 'mountedGun') o.position.y -= .4; g.add(o); window['w_' + k] = o; }); });
  await ev(() => cam([-.55, .28, -.25], [0, .05, .06], 40)); await shot('humans/g_sniper_R');
  await ev(() => cam([.9, .15, .35], [0, .03, .25], 55)); await shot('humans/g_sniper_L');
  await ev(() => cam([1.3, -.8, .35], [0, -1.0, .15], 65)); await shot('humans/g_guns');
};
