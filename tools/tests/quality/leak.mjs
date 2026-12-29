// Sun leaking into the shop at the top of the wall: with the coarse building casters, with the full meshes casting.
import { setup, maker } from './lib.mjs';
export default async (T) => { const { ev, log } = T, s = maker(T, 'leak'); await setup(T);
  await s('coarse', () => P({ x: 20, z: -464.5, yaw: 2.6, pitch: -0.05, stance: 'stand' }, 1.5));
  log(await ev(() => { const o = []; game.scene.traverse((m) => { if (/^(w1|e1|e2|be|bw)\b/.test(m.name || '')) o.push([m.name, m.castShadow, m.visible, m.layers.mask, m.geometry?.index?.count / 3 | 0]); }); return JSON.stringify(o); }));
  await s('full', () => { game.scene.traverse((m) => { if (!m.isMesh) return; if (/shadow/.test(m.name) && /:/.test(m.name)) { m.userData.k = 1; m.castShadow = false; } else if (/^[a-z]+\d*:\d$/.test(m.name)) m.castShadow = true; }); }, null, { settle: 0 });
};
