// The flare. Some way into a wave one goes up elsewhere in the dead town, with a clock on it. There in time: supplies and points. Too late: every one of the dead goes wild, more come, and from wave 3 a brute with them.
import * as THREE from 'three';
import { SITES } from '../../../world/layout.js';
const RED = [1.0, 0.13, 0.08], R = 4.5, V = THREE.Vector3;
export class Rush {
  constructor(ctx, combat, glow) { this.ctx = ctx; this.c = combat; this.glow = glow; this.on = null; this.next = 1e9; this.n = 0; const E = ctx.events; for (const n of ['mission:reset', 'wave:start']) E.on(n, () => this.plan()); E.on('wave:clear', () => this.drop()); E.on('player:down', () => { const D = ctx.duo; if (D?.guest || (D?.mate?.here && !D.mate.dead)) return; this.drop(); }); this.off = ctx.params.get('auto') === '0' && ctx.params.get('rush') !== '1'; this.plan(); }
  plan() { this.drop(); this.n = 0; this.next = this.ctx.waves.n === 1 ? 24 : 15; this.t = 0; }
  drop() { const o = this.on; if (!o) return; this.on = null; this.glow.remove(o.g); o.smoke?.stop?.(); }
  /** A place on foot from here, not round the corner and not a day's march. */
  _place() {
    const { ctx } = this, P = ctx.player.pos, E = ctx.enemies; let best = null; for (let i = 0; i < 14; i++) { let x, z; const a = Math.random() * 6.283; if (i < 6) { const s = SITES[Math.floor(Math.random() * SITES.length)], r = s.r * 0.8 * Math.sqrt(Math.random()); x = s.x + Math.cos(a) * r; z = s.z + Math.sin(a) * r; } else { const r = 60 + 45 * Math.random(); x = P.x + Math.cos(a) * r; z = P.z + Math.sin(a) * r; }
      const d = Math.hypot(x - P.x, z - P.z); if (d < 50 || d > 130) continue; const q = ctx.nav?.nearestFree?.(x, z, 6); if (!q) continue; const to = new V(q.x, E.tac.floor(q.x, q.z, 1e8), q.z), sky = ctx.solids.ceilingAt?.(q.x, q.z, to.y + 0.3) ?? 1e9; if (sky < to.y + 12) continue; const way = E.path(P, to); if (!way?.length) continue; let l = 0, u = P.x, w = P.z; for (const k of way) { l += Math.hypot(k.x - u, k.z - w); u = k.x; w = k.z; } if (l > 170 || l > d * 2.2) continue; const s = Math.abs(l - 95); if (!best || s < best.s) best = { s, to, l }; }
    return best;
  }
  start(o) {
    const { ctx } = this; o ||= this._place(); if (!o) return false; const w = ctx.waves.n, D = { easy: 1.35, normal: 1, hard: 0.88 }[ctx.settings.difficulty] || 1, T = o.T ?? Math.round((o.l / Math.min(5.6, 4.4 + 0.1 * w) + 14) * D); this.n++; ctx.duo?.told('r', o.to, null, 'start', T); const g = this.glow.add({ pos: o.to, w: 1.7, h: 46, c: RED, k: 0 }); this.on = { pos: o.to, T, left: T, g, t: 0, sec: T, smoke: ctx.fx?.smoke?.({ pos: o.to.clone(), intensity: 0.5, color: [0.42, 0.05, 0.04] }) }; ctx.audio?.play?.('rocketLaunch', { pos: o.to.clone().setY(o.to.y + 20), gain: 0.9, pitch: 1.3 }); ctx.audio?.ui?.('uiOpen', 1); ctx.events.emit('rush:start', { pos: o.to, T }); return true;
  }
  win(net) {
    const { ctx } = this, o = this.on; if (!o) return; if (!net) ctx.duo?.told('r', o.pos, null, 'won', o.left); this.drop(); ctx.score.add(400 + 60 * ctx.waves.n + Math.round(o.left) * 15, 'Made it', true); const D = this.c.drops, p = o.pos, a = Math.random() * 6; if (!net) ['ammo', 'med', ['one', 'slow', 'double', 'full'][Math.floor(Math.random() * 4)]].forEach((k, i) => D.put(k, { x: p.x + Math.cos(a + i * 2.1) * 2.6, y: p.y + 0.5, z: p.z + Math.sin(a + i * 2.1) * 2.6 })); ctx.audio?.ui?.('missionClear', 0.6); ctx.events.emit('rush:won', {});
  }
  lose(net) { const { ctx } = this; if (!net) ctx.duo?.told('r', null, null, 'lost', 0); this.drop(); const w = ctx.waves.n; ctx.audio?.ui?.('missionFail', 0.9); ctx.audio?.play?.('zRoar', { gain: 1.2, pitch: 0.8 }); ctx.player.camera.shake = Math.max(ctx.player.camera.shake, 0.9); if (!net) ctx.enemies.frenzy(28, Math.min(10, 4 + w), w >= 3 ? 1 : 0); ctx.events.emit('rush:lost', { brute: w >= 3 }); }
  update(dt) {
    const { ctx } = this, W = ctx.waves, P = ctx.player; if (this.off && !this.on) return; const D = ctx.duo?.live ? ctx.duo : null; if (W.phase !== 'fight' || (P.dead && !(D && !D.mate.dead))) return; this.t += dt; const o = this.on;
    if (!o) { if (D?.guest) return; if (this.n < (W.n >= 4 ? 2 : 1) && this.t > this.next && ctx.enemies.remaining > 3) this.next = this.start() ? 1e9 : this.t + 3; return; }
    o.t += dt; o.left -= dt; const s = Math.ceil(o.left); if (s !== o.sec) { o.sec = s; if (s <= 10 && s > 0) ctx.audio?.ui?.('uiTap', 0.5 + 0.05 * (10 - s)); } o.d = Math.hypot(o.pos.x - P.pos.x, o.pos.z - P.pos.z); o.g.w = Math.max(1.5, o.d * 0.028); o.g.h = 46 + o.d * 0.25; o.g.k = Math.min(1, o.t * 1.5) * (1.7 + 0.35 * Math.sin(o.t * (o.left < 15 ? 9 : 3)));
    if (D?.guest) return; if (D && !D.mate.dead && Math.hypot(o.pos.x - D.mate.pos.x, o.pos.z - D.mate.pos.z) < R && Math.abs(o.pos.y - D.mate.pos.y) < 3) { this.win(); this.next = this.t + 40; return; }
    if (!P.dead && o.d < R && Math.abs(o.pos.y - P.pos.y) < 3) { this.win(); this.next = this.t + 40; } else if (o.left <= 0) { this.lose(); this.next = this.t + 45; }
  }
}
