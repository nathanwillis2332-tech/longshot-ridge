// VIEWS=group,group DIR=before node tools/shot.mjs tools/tests/quality/tour.mjs --q high --w 1100 --h 620
import { setup, maker } from './lib.mjs';
export default async (T) => {
  const { ev, log } = T, on = (process.env.VIEWS || 'ridge,scope,town,men,guns,trucks,far').split(','), only = process.env.ONLY?.split(','), s0 = maker(T, process.env.DIR || 'tour'), s = async (n, f, a, o) => { if (only && !only.includes(n)) { if (/^[rsg]_/.test(n) === false) return; if (f && process.env.CHAIN) await ev(f, a); return; } return s0(n, f, a, o); }; await setup(T); if (process.env.RES) await ev((r) => { game.resScale = +r; game.pipeline.resize(innerWidth, innerHeight); }, process.env.RES); if (process.env.SHED) await ev((r) => { game.shed = +r; }, process.env.SHED); log(await ev(() => ({ size: game.pipeline.size, canvas: [game.pipeline.w, game.pipeline.h], warm: game.pipeline.warmed, prog: game.renderer.info.programs.length })));
  const PI = Math.PI;
  if (on.includes('ridge')) {
    await s('r_spawn', () => { P({}, 1.0); });
    await s('r_jog', () => { P({ x: 0, z: 20, yaw: Math.PI, stance: 'stand' }, 0.3); const I = game.input; game.player.controls = true; I.keys.add('KeyW'); game.advance(1.6); I.keys.delete('KeyW'); });
    await s('r_sun', () => { P({ x: 0, z: 16, yaw: Math.atan2(-0.82, 0.44), pitch: 0.1, stance: 'stand' }); });
    await s('r_side', () => { P({ x: 0, z: 16, yaw: Math.atan2(0.82, -0.44), pitch: -0.1, stance: 'stand' }); });
    await s('r_back', () => { P({ x: 0, z: 6, yaw: 0, pitch: -0.05, stance: 'stand' }); });
    await s('r_prone', () => { P({ x: 0, z: 3, yaw: Math.PI, pitch: -0.12, stance: 'prone' }, 1.5); });
  }
  if (on.includes('scope')) {
    await ev(() => { game.freeCam = true; game.advance(26); window.T1 = () => { const t = game.trucks.list[2].root.position; return V(t.x - 1, t.y + 1, t.z); }; P({ x: 0, z: 0, yaw: Math.PI, pitch: -0.12, stance: 'prone' }, 1.5); });
    for (const f of [9, 5, 3, 1.8]) await s('s_' + f, (f) => scope(f, T1()), f);
    await ev(() => { game.freeCam = true; game.advance(30); });
    await s('s_halt5', () => scope(5, T1())); await s('s_halt2', () => scope(1.8, T1()));
    await s('s_town', () => scope(6, V(30, H(30, -484) + 2, -484)));
  }
  if (on.includes('town')) {
    const c = (n, a) => s(n, (a) => free(...a), a);
    await c('t_air', [30, 26, -418, 30, 0, -490, 50]); await c('t_street', [29, 1.7, -454, 30, 1.6, -484, 62]); await c('t_street2', [30.5, 1.7, -478, 33, 2.2, -504, 66]); await c('t_shade', [13, 1.7, -466, 13, 1.5, -490, 66]);
    await s('t_in1', () => { P({ x: 20, z: -464.5, yaw: 2.6, pitch: -0.05, stance: 'stand' }, 1.5); }); await c('t_in2', [28.5, 1.65, -510.6, 24, 1, -513, 78]); await c('t_hamlet', [-128, 1.7, -436, -128, 2, -474, 60]);
  }
  if (on.includes('men')) {
    await ev(() => { game.freeCam = true; if (game.time < 60) game.advance(62 - game.time); });
    for (const [n, id, d, f, dy] of [['m_f1', 1, .95, 30, 0], ['m_f2', 2, .95, 30, 0], ['m_f9', 9, .95, 30, 0], ['m_b22', 22, 1.7, 50, -.3], ['m_b26', 26, 3.4, 40, -.75]]) await s(n, ([id, d, f, dy]) => near(game.enemies.list[id], d, f, -.45, dy), [id, d, f, dy]);
    for (const [n, d] of [['m_100', 100], ['m_250', 250], ['m_430', 430]]) await s(n, (d) => { near(game.enemies.list[26], d, 50); const c = game.camera; const p = game.enemies.list[26].pos; c.position.y = Math.max(c.position.y, game.solids.floorAt(c.position.x, c.position.z, 1e9) + 1.6, p.y + d * 0.09); c.lookAt(p.x, p.y + 1, p.z); c.fov = 1.8 * 0 + 1.8 * (d < 200 ? 1.6 : 1); c.updateProjectionMatrix(); c.updateMatrixWorld(true); game.advance(0.5); }, d);
  }
  if (on.includes('guns')) for (const g of ['bolt', 'dmr', 'amr', 'ar', 'ak', 'smg', 'rpg']) {
    await s('g_' + g, (g) => { P({ x: 0, z: 14, yaw: Math.PI, pitch: -0.05, stance: 'stand' }, 0.2); game.combat.debugWeapon(g); game.advance(0.8); const p = game.player.pos; const y = p.y + 1.25; free(p.x - 1.35, y + 0.1, p.z - 1.0, p.x - 0.1, y - 0.12, p.z - 0.15, 48, false); }, g);
    if (!['bolt', 'dmr', 'amr'].includes(g)) await s('g_' + g + '_ads', (g) => { game.freeCam = false; game.combat.setScope(true, true); game.combat.debugAim(V(-20, H(-20, -120) + 1, -120), true); game.advance(0.5); }, g);
  }
  if (on.includes('trucks')) { await ev(() => { game.freeCam = true; if (game.time < 60) game.advance(62 - game.time); });
    for (let i = 0; i < 5; i++) await s('k_' + i, (i) => { const t = game.trucks.list[i].root, m = t.matrixWorld, a = V(-3.6, 1.65, 4.2).applyMatrix4(m), b = V(0, 0.85, 0).applyMatrix4(m); free(a.x, a.y, a.z, b.x, b.y, b.z, 50, false); }, i); }
  if (on.includes('far')) {
    const c = (n, a) => s(n, (a) => free(...a), a); await c('f_wreck', [92, 2.2, -540, 92, 1.5, -566, 60]); await c('f_oasis', [262, 1.8, -578, 268, 2, -610, 60]); await c('f_haze', [120, 14, -330, -400, 0, -700, 50]); await c('f_ridge', [-52, 1.7, -104, -30, 8, -20, 60]); await c('f_bank', [66, 1.7, -300, 80, 0, -290, 60]); await c('f_ground', [40, 1.7, -200, 44, 0, -206, 60]); await s('f_haze0', () => { const u = game.pipeline.mComp.uniforms.heatK; Object.defineProperty(u, 'value', { get: () => 0, set() {}, configurable: true }); free(120, 2, -330, -300, 1, -520, 14); }); await s('f_haze1', () => { const u = game.pipeline.mComp.uniforms.heatK; delete u.value; u.value = 1; free(120, 2, -330, -300, 1, -520, 14); });
    await s('m_sway0', () => { const e = game.enemies.list[2]; near(e, 2.6, 42, 1.2, -.75); e.human.driver = (d, st, w, f) => { w.set(0, 0, 0, 0); f.set(0, 0, 0, 0); }; }); await s('m_sway1', () => { const e = game.enemies.list[2]; e.human.driver = null; for (let i = 0; i < 40; i++) e.human.update(1 / 60, { wind: V(7, 0, 0), vel: V(0, 0, 0) }); const q = e.human.update; e.human.update = () => {}; game.draw(); setTimeout(() => { e.human.update = q; }, 4000); }, null, { settle: 0 }); await c('f_farm', [122, 1.8, -228, 122, 1.8, -256, 60]); await c('f_rocks', [232, 1.8, -190, 232, 5, -232, 60]);
  }
  log(await ev(() => game.errors));
};
