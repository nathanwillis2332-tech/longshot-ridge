export default async ({ page, shot, ev }) => {
  const a = process.argv.slice(3).find((x) => x.startsWith('what='))?.slice(5) || 'row,p,f';
  await ev(() => { game.freeCam = true; game.advance(.5); window.look = (h, d, y, ang, fov) => { const p = h.root.position, r = ang * Math.PI / 180; game.camera.position.set(p.x + Math.sin(r) * d, p.y + y + .02, p.z + Math.cos(r) * d); game.camera.fov = fov; game.camera.updateProjectionMatrix(); game.camera.lookAt(p.x, p.y + y, p.z); for (const o of game.lineup) o.root.visible = o === h || window.showAll; }; });
  for (const w of a.split(',')) {
    if (w === 'row') { await ev(() => { window.showAll = true; for (const h of game.lineup) h.root.visible = true; game.camera.position.set(0, game.lineup[5].root.position.y + 1.5, 36); game.camera.fov = 40; game.camera.updateProjectionMatrix(); game.camera.lookAt(0, game.lineup[5].root.position.y + .9, 26); }); await shot('humans/l_row'); await ev(() => { window.showAll = false; }); continue; }
    const m = /^([a-z]+)(\d+)(?:@(\d+))?$/.exec(w), i = +m[2]; const V = { full: [3.4, .92, 34], face: [1.0, 1.63, 18], hand: [1.0, .82, 20], back: [3.4, .92, 34], up: [2.0, 1.25, 30], feet: [1.4, .2, 26], face3: [1, 1.63, 18] }[m[1]]; const ang = m[3] != null ? +m[3] : m[1] === 'back' ? 180 : 0;
    await ev(([i, d, y, f, ang]) => look(game.lineup[i], d, y, ang, f), [i, V[0], V[1], V[2], ang]); await shot(`humans/l_${w.replace('@', '_')}`);
  }
};
