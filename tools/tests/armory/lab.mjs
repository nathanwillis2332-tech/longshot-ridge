// node tools/shot.mjs tools/tests/armory/lab.mjs --w 960 --h 540 --url "?mods=world" what=ar_R,ar_fp
const V = {
  ar_R: ['ar', [-.62, .22, -.18], [0, .03, .06], 42], ar_L: ['ar', [.70, .12, .30], [0, .02, .05], 46], ar_fp: ['ar', [.0, .1285, -.33], [0, .1285, 1], 24], ar_ots: ['ar', [-.34, .30, -.62], [-.02, .05, .3], 42], ar_mac: ['ar', [-.24, .13, -.03], [0, .055, .05], 38],
  ak_R: ['ak', [-.62, .22, -.18], [0, .02, .06], 46], ak_L: ['ak', [.70, .15, .30], [0, .0, .05], 48], ak_fp: ['ak', [0, .1045, -.36], [0, .1005, .47], 30], ak_mac: ['ak', [-.26, .12, .06], [0, .05, .06], 40],
  smg_R: ['smg', [-.52, .2, -.12], [0, .0, .0], 44], smg_L: ['smg', [.52, .16, .30], [0, .0, .0], 46], smg_fp: ['smg', [0, .0905, -.36], [0, .0905, .29], 34],
  dmr_R: ['dmr', [-.70, .26, -.20], [0, .04, .08], 46], dmr_L: ['dmr', [.80, .22, .50], [0, .02, .12], 48], dmr_mac: ['dmr', [-.26, .20, -.10], [0, .07, .06], 42],
  amr_R: ['amr', [-.95, .32, -.25], [0, .03, .14], 48], amr_L: ['amr', [.90, .25, .80], [0, .02, .25], 50], amr_mac: ['amr', [-.32, .20, -.02], [0, .06, .10], 46], amr_brk: ['amr', [-.25, .22, 1.25], [0, .07, .9], 40],
  rpg_R: ['rpg', [-.80, .24, -.10], [0, .05, .08], 50], rpg_L: ['rpg', [.75, .25, .55], [0, .05, .08], 52], rpg_fp: ['rpg', [.048, .142, -.36], [.048, .142, 1], 36], rpg_bell: ['rpg', [-.35, .25, -.85], [0, .06, -.3], 44],
  rocket: ['rocket', [-.42, .2, -.30], [0, 0, -.02], 50], frag: ['frag', [-.11, .06, .16], [0, .005, 0], 38],
  ammoCrate: ['ammoCrate', [-.55, .62, .85], [0, .16, 0], 44], ammoCrateTop: ['ammoCrate', [.10, .75, .42], [0, .16, 0], 42], ammoTin: ['ammoTin', [-.3, .32, .4], [0, .09, 0], 40], weaponRack: ['weaponRack', [-.8, .6, .8], [0, .18, 0], 46], casings: ['casings', [-.06, .10, .14], [0, .0, 0], 34],
};
export default async ({ shot, ev }) => {
  const a = process.argv.find((x) => x.startsWith('what='))?.slice(5).split(',') || Object.keys(V);
  await ev(async () => { const T = game.THREE; game.freeCam = true; if (!game.humans) { const { loadWeapons } = await import('/src/human/outfits/weapons.js'); const w = await loadWeapons(game); game.humans = { weapon: w.create }; }
    for (const h of game.lineup || []) h.root.visible = false; const y = (await import('/src/world/height.js')).heightAt(0, 20); const M = {}; window.M = M;
    window.look = ([k, p, t, f], lod = 0) => { for (const n in M) M[n].visible = false; if (!M[k]) { const g = new T.Group(); M[k] = g; game.scene.add(g); if (k === 'casings') ['casing9', 'casing556', 'casing762r', 'casing762', 'casing', 'casing50'].forEach((c, i) => { const o = game.humans.weapon(c); if (o) { o.position.set(-.05 + i * .02, 0, 0); g.add(o); } }); else g.add(game.humans.weapon(k)); } const g = M[k]; g.visible = true; const prop = /Crate|Tin|Rack/.test(k); g.position.set(0, y + (prop ? 0 : 1.1), 20); g.children[0]?.userData.setLod?.(lod); g.children[0]?.userData.setBipod?.(1);
      const c = game.camera, Y = g.position.y; c.position.set(p[0], Y + p[1], 20 + p[2]); c.fov = f; c.near = .02; c.updateProjectionMatrix(); c.lookAt(t[0], Y + t[1], 20 + t[2]); c.updateMatrixWorld(); }; });
  for (const n of a) { const m = /^(.*?)@(\d)$/.exec(n), k = m ? m[1] : n; if (!V[k]) { console.log('no view', k); continue; } await ev(([v, l]) => look(v, l), [V[k], m ? +m[2] : 0]); await shot('armory/' + n.replace('@', '_lod')); }
};
