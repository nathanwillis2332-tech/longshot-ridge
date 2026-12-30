// Sounds nobody else asks for: falling bodies and guns, voices under fire, brakes, debris coming down, landing, menus, signs of a hit, the end of a mission.
// Everything is taken from events or from watching the state, so the modules that cause it need not know about sound.
import { heightAt, surfaceAt } from '../world/height.js';
import { mode } from '../core/mode.js';
const HARDROCK = { wood: 'wood', metal: 'metal' };
/** What a foot or a body really lands on: the floor of a building if it stands there, else the ground. */
export function groundSurface(ctx, p, else_) { const S = ctx.solids; if (S?.near) { let top = heightAt(p.x, p.z) + 0.05, best = null; for (const s of S.near(p.x, p.z)) { let y; if (s.kind === 'ramp') { const dx = p.x - s.x, dz = p.z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; if (Math.abs(lx) > s.hw || lz < 0 || lz > s.len) continue; y = s.y0 + (s.y1 - s.y0) * lz / s.len; } else { const dx = p.x - s.x, dz = p.z - s.z; if (s.kind === 'box' ? Math.abs(dx * s.c - dz * s.s) > s.hx || Math.abs(dx * s.s + dz * s.c) > s.hz : dx * dx + dz * dz > s.r * s.r) continue; y = s.kind === 'box' ? s.y + s.hy : s.y + s.h; } if (y > top && y < p.y + 0.35) { top = y; best = s; } } if (best) return best.owner === 'rock' ? 'rock' : HARDROCK[best.surface] || 'concrete'; } return else_ || surfaceAt(p.x, p.z); }
export function attachCues(ctx, A) {
  const E = ctx.events, now = () => ctx.time, P = () => ctx.player, near = (p, d) => { const q = P()?.pos; return !q || Math.hypot(p.x - q.x, p.z - q.z) < d; }, rnd = Math.random, said = new WeakMap(); let lastCall = -9, hurtAt = -9, air = false, brakes = new WeakMap();
  const say = (f, name, gap, o = {}) => { if (!f?.pos || now() - (said.get(f) ?? -99) < gap) return false; said.set(f, now()); A.play(name, { pos: { x: f.pos.x, y: f.pos.y + 1.5, z: f.pos.z }, pitch: f.traits?.pitch || 1, gain: 0.85, ...o }); return true; };
  E.on('enemy:hit', () => { hurtAt = now(); });
  E.on('enemy:down', ({ enemy: f, cause }) => { const S = mode.soldiers; if (!f?.pos || (!S && f.pieces)) return; const p = { x: f.pos.x, y: f.pos.y, z: f.pos.z }; if (S && cause === 'shot') { said.delete(f); say(f, 'voiceDie', 0, { gain: 0.7 }); } if (f.seat || f.truck?.root?.position?.distanceTo?.(f.pos) < 1.2) return; const s = groundSurface(ctx, p), t = cause === 'explosion' ? 0.8 : 0.5 + 0.2 * rnd(); A.play('bodyFall', { pos: p, surface: s, delay: t }); if (S) A.play('gunDrop', { pos: { ...p, x: p.x + 0.6 }, delay: t * 0.75 + 0.1 * rnd(), gain: 0.9 }); });
  E.on('civilian:down', ({ who: f }) => { if (!f?.pos) return; said.delete(f); say(f, 'voiceDie', 0, { gain: 0.6 }); A.play('bodyFall', { pos: { x: f.pos.x, y: f.pos.y, z: f.pos.z }, surface: groundSurface(ctx, f.pos), delay: 0.6, gain: 0.7 }); });
  E.on('bullet:pass', (e) => { const f = e.enemy; if (!mode.soldiers || !f?.alive || e.dist > 3 || f.state === 'unaware' || now() - lastCall < 1.6) return; if (say(f, 'voiceCall', 6)) lastCall = now(); });
  E.on('truck:explode', (e) => debris(e.pos || e.truck?.root?.position, 7, 11)); E.on('physics:blast', (e) => { if (e.kind && e.kind !== 'frag') debris(e.pos || e.center, e.kind === 'he' ? 4 : 5, 8); else if (e.kind) debris(e.pos || e.center, 2, 5); });
  function debris(c, n, r) { if (!c || !near(c, 260)) return; for (let i = 0; i < n; i++) { const a = rnd() * 6.283, d = 1.5 + r * rnd(); A.play('debrisLand', { pos: { x: c.x + Math.cos(a) * d, y: c.y, z: c.z + Math.sin(a) * d }, delay: 0.7 + 1.9 * rnd(), gain: 0.35 + 0.65 * rnd(), pitch: 0.8 + 0.5 * rnd() }); } }
  E.on('mission:clear', () => A.ui('missionClear', 0.8, 1.2)); E.on('wave:clear', () => A.ui('missionClear', 0.6, 0.8)); E.on('player:down', () => A.ui('missionFail', 0.8, 1.3)); E.on('player:pickup', () => A.play('cloth', { gain: 0.6 }));
  if (typeof document !== 'undefined') document.addEventListener('click', (e) => { const b = e.target?.closest?.('#ui button'); if (b && !b.classList.contains('g7')) A.ui(b.classList.contains('x') ? 'uiClose' : 'uiTap'); }, true);
  return {
    /** A direct call may have a better name. */
    rename(name, o) { if (name === 'shout' && now() === hurtAt) return 'voiceHurt'; if (mode.soldiers && name === 'magOut' && o.pos && !near(o.pos, 3) && rnd() < 0.6) A.play('voiceReload', { pos: o.pos, delay: 0.25, gain: 0.7 }); return name; },
    update() {
      for (const t of ctx.trucks?.list || []) { const was = brakes.get(t); if (was === t.state) continue; brakes.set(t, t.state); if (was === 'driving' && t.state === 'braking') A.play('brake', { pos: t.root.position.clone(), gain: 0.9, pitch: 0.92 + 0.16 * rnd() }); }
      const p = P(); if (p) { const up = p.grounded === false; if (air && !up && !p.dead) { const h = Math.min(1, (p.controller?.air || 0) / 0.7); A.play('land', { pos: p.pos.clone(), gain: 0.35 + 0.65 * h }); } air = up; }
    },
  };
}
