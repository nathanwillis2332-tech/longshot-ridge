// who= lists variants (0-based); lineup index = variant + 1
export default async ({ page, shot, ev, log }) => {
  log(await ev(() => JSON.stringify(game.lineup.map((h, i) => h && [i - 1, h.tris.map((x) => x | 0)]).filter(Boolean)))); await ev(() => { game.freeCam = true; game.advance(.5); });
  const L = await ev(() => game.lineup.map((h, i) => h ? i : -1).filter((i) => i >= 0)); const n = 5;
  for (let q = 0; q < L.length; q += n) { const set = L.slice(q, q + n); await ev((set) => { for (const h of game.lineup) if (h) h.root.visible = false; const y0 = game.world?.heightAt?.(0, 26) ?? game.lineup[set[0]].root.position.y; window.Y0 ??= y0; set.forEach((i, k) => { const h = game.lineup[i]; h.root.visible = true; h.setLod(0); h.rig.bones.head.rotation.set(0, (k - 2) * .22, 0); h.root.position.set((k - 2) * .40, Y0 + 1.63 - 1.63 * h.root.scale.x, 26); h.root.rotation.y = 0; }); game.camera.position.set(-.1, Y0 + 1.68, 28.0); game.camera.fov = 14.5; game.camera.updateProjectionMatrix(); game.camera.lookAt(0, Y0 + 1.63, 26); }, set); await shot('humans/f' + (q / n)); }
};
