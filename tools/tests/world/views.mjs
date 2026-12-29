// VIEWS=a,b,.. OUT=prefix node tools/shot.mjs tools/tests/world/views.mjs --w 960 --h 540 --url "?mods=world"
const V = {
  a: { p: [0.6, 'g2.1', 30], t: [0.6, 'g1.2', -10], fov: 55, y0: 1 },
  b: { p: [0, 'g0.35', -0.5], t: [-6, 'g0.8', -432], fov: 9, s: 1 },
  c: { p: [0, 'g0.35', -0.5], t: [-30, 'g0.8', -411], fov: 2.2, s: 1 },
  c2: { p: [0, 'g0.35', -0.5], t: [24, 'g0.8', -409], fov: 2.2, s: 1 },
  d: { p: [2, 'g1.0', 12], t: [-0.5, 'g0', 9.4], fov: 50 },
  d2: { p: [-20, 'g1.0', -455], t: [-26, 'g0.2', -470], fov: 50 },
  e: { p: [-12, 'g2.0', 14], t: [-30, 'g1.5', 2], fov: 50 },
  f: { p: [-30, 'g1.2', -440], t: [-36, 'g0.5', -452], fov: 40 },
  g: { p: [0, 'g0.35', -0.5], t: [-88, 'g1.5', -440], fov: 5, s: 1 },
  z: { p: [0, 'g0.35', -0.5], t: [-32, 'g0.5', -414], fov: 1.2, s: 1 },
  z2: { p: [0, 'g0.35', -0.5], t: [44, 'g0.5', -424], fov: 1.5, s: 1 },
  q: { p: [55, 'g1.7', -416], t: [80, 'g0', -422], fov: 50 },
  n: { p: [20, 'g1.2', -300], t: [22, 'g0', -303], fov: 50 },
  p: { p: [0, 'g0.35', -0.5], t: [60, 'g2', -420], fov: 4, s: 1 },
  h: { p: [2, 'g1.7', -401], t: [-30, 'g0.4', -413], fov: 50 },
  r: { p: [0.6, 'g2.1', 18], t: [30, 'g1.2', -20], fov: 55 },
  w: { p: [150, 'g1.7', -300], t: [118, 'g-0.5', -330], fov: 55 }, k: { p: [205, 'g1.7', -205], t: [232, 'g2.5', -232], fov: 60 }, k2: { p: [-20, 'g1.7', -598], t: [-20, 'g3', -634], fov: 60 },
  l: { p: [0.6, 'g2.1', 18], t: [-30, 'g1.2', -20], fov: 55 },
};
Object.assign(V, { tr: { find: 'tree', d: 7, h: 1.6, fov: 50 }, mo: { find: 'mound', d: 2.2, h: 1.0, fov: 45 }, op: { find: 'open', d: 3, h: 1.1, fov: 45 }, st: { find: 'stone', d: 0.9, h: 0.45, fov: 45 }, tk: { truck: 0, fov: 1.6 }, tk2: { truck: 1, fov: 3.2 }, ins: { inside: 1, fov: 65 }, hm: { p: [-100, 'g1.7', -418], t: [-140, 'g1.5', -470], fov: 60 }, hs: { p: [0, 'g0.35', -0.5], t: [-105, 'g1.5', -440], fov: 5, s: 1 }, cv: { p: [0, 'g0.35', -0.5], t: [10, 'g1', -410], fov: 5, s: 1 }, wd: { p: ['w', 'g1.7', -255], t: ['w', 'g0.3', -268], fov: 60 }, wd2: { p: ['w', 'g1.2', -520], t: ['w', 'g0', -526], fov: 60 }, tl: { p: [-30, 'g1.7', 0], t: [-54, 'g0', -24], fov: 60 }, vv: { p: [40, 'g1.7', -520], t: [-20, 'g2', -634], fov: 55 }, ea: { p: [-150, 'g1.7', -170], t: [-196, 'g3', -196], fov: 55 } });
export default async ({ shot, ev, log }) => {
  const names = (process.env.VIEWS || 'a,b,c,d').split(','), out = process.env.OUT || 'v';
  if (process.env.T) await ev((t) => { game.advance(t, 0.05); }, +process.env.T);
  for (const n of names) {
    const t0 = Date.now(); const info = await ev(async (v) => {
      const { heightAt } = await import('/src/world/height.js'); const { groundAt } = await import('/src/world/ground.js'); const g = game, c = g.camera; g.freeCam = true;
      if (v.truck !== undefined) { const t = g.trucks.list[v.truck].root.position; v.p = [0, 'g0.35', -0.5]; v.t = [t.x, t.y + 0.6, t.z]; v.s = 1; }
      if (v.inside) { const it = g.sites.interiors[v.inside], a = it.min, b = it.max; v.p = [a.x * 0.75 + b.x * 0.25, 'g1.6', a.z * 0.75 + b.z * 0.25]; v.t = [b.x, 'g1.1', b.z * 0.8 + a.z * 0.2]; }
      if (v.find) { const f = g.world.scatter.field; let best = null, bd = 1e9; for (const c of f.layers[v.find === 'stone' ? 1 : 0].cells.values()) if (c) for (const s of c.sets) if (s.t.name.startsWith(v.find)) for (let i = 0; i < s.n; i++) { const X = s.d[i * 12], Z = s.d[i * 12 + 2], D = Math.abs(X - 10) + Math.abs(Z + 450) - s.r[i] * (v.find === 'stone' ? 400 : 60); if (D < bd) { bd = D; best = [X, Z, s.r[i]]; } } v.p = [best[0] + v.d * 0.75, 'g' + v.h, best[1] + v.d * 0.66]; v.t = [best[0], 'g' + best[2] * 0.6, best[1]]; }
      const { wadiX } = await import('/src/world/layout.js'); for (const q of [v.p, v.t]) if (q[0] === 'w') q[0] = wadiX(q[2]);
      const y = (p) => typeof p[1] === 'string' ? groundAt(p[0], p[2]) + parseFloat(p[1].slice(1)) : p[1];
      c.position.set(v.p[0], y(v.p), v.p[2]); c.fov = v.fov; c.up.set(0, 1, 0); c.lookAt(v.t[0], y(v.t), v.t[2]); if (v.y0) { c.rotation.order = 'YXZ'; c.rotation.x = -0.075; } c.updateProjectionMatrix(); const s = g.pipeline.scope; s.active = v.s || 0; s.haze = v.s ? 0.6 : 0; s.blurEdge = v.s || 0;
      g.draw(); const i = g.renderer.info; return { ...g.pipeline.stats, geos: i.memory.geometries, tex: i.memory.textures };
    }, V[n]); await shot(`world/${out}_${n}`, { draw: false, canvas: true }); log(n, JSON.stringify(info), Date.now() - t0 + 'ms');
  }
};
