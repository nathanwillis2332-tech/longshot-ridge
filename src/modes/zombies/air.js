// ZOMBIES: what is always in the air: wind, rain, creaking sheets and the dead far off.
import { SITES } from '../../world/layout.js';
import { clamp } from '../../core/noise.js';
let horde = 0;
export const air = {
  ambience(loop) {
    const amb = { a: loop('wind', { gain: 0, variant: 0 }), b: loop('wind', { gain: 0, variant: 1 }), near: [], horde: loop('horde', { gain: 0 }), rain: loop('rain', { gain: 0 }) }, f = (id, n, dx, dz, h) => { const s = SITES.find((q) => q.id === id); if (s) amb.near.push(loop(n, { pos: { x: s.x + dx, y: s.h + h, z: s.z + dz }, gain: 0 })); };
    f('oasis', 'palmRustle', -4, 2, 6); f('oasis', 'palmRustle', 9, -7, 6); f('hamlet', 'palmRustle', 14, 10, 5); f('checkpoint', 'sheetCreak', 3, -2, 3); f('hamlet', 'sheetCreak', -16, 6, 3); f('wreck', 'sheetCreak', 0, 0, 2.5); return amb;
  },
  tick(amb, ctx, dt, indoor) { amb.rain.set({ gain: (ctx.world?.rain?.amount ?? 1) * (1 - 0.35 * indoor) }); const up = ctx.enemies?.standing?.() || 0; horde += ((ctx.waves?.phase === 'fight' ? clamp(up / 16) : 0) - horde) * Math.min(1, dt * 0.5); amb.horde.set({ gain: 0.75 * horde, pitch: 0.95 }); },
};
