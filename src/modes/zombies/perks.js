// What the player picks between two waves. ctx.perks.v holds the sums of it, read wherever it matters (damage, reloading, running ...). Kept until a run begins again at wave 1.
import { Weapon } from '../../combat/weapon.js';
/** text: what one more of it does. max: how often it can be taken. icon: 24 x 24 line drawing. */
export const PERKS = {
  hollow: { name: 'Hollow points', text: '20 % more damage', max: 5, icon: 'M12 3c2 2 3 5 3 8v9H9v-9c0-3 1-6 3-8zM9 16h6' },
  hands: { name: 'Fast hands', text: 'Reload 30 % faster', max: 3, icon: 'M19 12a7 7 0 1 1-2.5-5.4M17 2v5h-5' },
  mags: { name: 'Big magazines', text: '35 % more rounds per magazine', max: 3, icon: 'M8 3h8v5l2 12H8L6 8zM9 12h6M10 16h6' },
  skin: { name: 'Thick skin', text: 'Bites and blows hurt 15 % less', max: 4, icon: 'M12 3l7 3v6c0 4-3 7-7 9-4-2-7-5-7-9V6z' },
  heart: { name: 'Strong heart', text: '25 more health', max: 4, icon: 'M12 20C5 15 3 11 4 8c1-4 6-4 8 0 2-4 7-4 8 0 1 3-1 7-8 12z' },
  blood: { name: 'Bloodthirst', text: 'Every kill heals 2', max: 3, icon: 'M12 3c4 5 6 8 6 11a6 6 0 0 1-12 0c0-3 2-6 6-11zM12 11v6M9 14h6' },
  legs: { name: 'Quick feet', text: 'Run 8 % faster and for longer', max: 3, icon: 'M4 17h9l7 2v-3l-6-3-2-7H7v7zM2 8h3M1 11h3' },
  loot: { name: 'Scavenger', text: 'The dead drop far more', max: 3, icon: 'M4 9h16v11H4zM4 9l3-5h10l3 5M12 9v5M9 14h6' },
  pop: { name: 'Head popper', text: 'A burst head tears into those beside it', max: 3, icon: 'M12 7a5 5 0 1 1 0 10 5 5 0 0 1 0-10zM12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2' },
  nades: { name: 'Demolition', text: 'Carry 2 more grenades, one back every 12 kills', max: 2, icon: 'M7 14a5 6 0 0 1 10 0 5 6 0 0 1-10 0zM10 8V4h4v4M14 4l5 3v5' },
  shove: { name: 'Shake off', text: 'Break free sooner and floor everybody near', max: 2, icon: 'M12 12L4 4M12 12l8-8M12 12l-8 8M12 12l8 8M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5' },
  stand: { name: 'Last stand', text: 'Once a wave, a deadly blow leaves you standing', max: 1, icon: 'M12 2v20M6 8h12M8 22h8' },
  combo: { name: 'Long streak', text: 'Streaks last 50 % longer', max: 2, icon: 'M3 17l5-6 4 4 8-10M15 5h5v5' },
  eye: { name: 'Dead eye', text: 'A head shot kill gives 2 rounds back', max: 2, icon: 'M12 5a7 7 0 1 1 0 14 7 7 0 0 1 0-14zM12 2v5M12 17v5M2 12h5M17 12h5' },
};
export class Perks {
  constructor(ctx) {
    this.ctx = ctx; this.have = {}; this.sum();
    ctx.events.on('mission:reset', (e) => { const w = ctx.waves?.n || 1; void e; if (w <= 1) this.have = {}; else if (ctx.params.get('auto') !== '0') for (let i = this.count; i < Math.min(6, w - 1); i++) { const [k] = this.offer(1); if (k) this.have[k] = (this.have[k] || 0) + 1; } this.sum(); });   // starting further on: what you would have picked on the way
  }
  get count() { return Object.values(this.have).reduce((a, b) => a + b, 0); }
  /** n different ones that can still be taken. */
  offer(n = 3) { const L = Object.keys(PERKS).filter((k) => (this.have[k] || 0) < PERKS[k].max), out = []; while (L.length && out.length < n) out.push(L.splice(Math.floor(Math.random() * L.length), 1)[0]); return out; }
  take(k) { if (!PERKS[k]) return; this.have[k] = (this.have[k] || 0) + 1; const hp = this.v.hp; this.sum(); const P = this.ctx.player; if (P && !P.dead) P.health = Math.min(this.v.hp, P.health + this.v.hp - hp); this.ctx.events.emit('perk:taken', { id: k }); }
  /** Last stand: once a wave a deadly blow leaves him on his feet (player/health.js asks). */
  save(H) { const { ctx } = this, p = H.p; if (!this.v.stand || H.stood === ctx.waves.n) return; H.stood = ctx.waves.n; p.health = 35; H.safe = 1.6; p.hold?.end(); p.hold?.push(5, true, null); ctx.events.emit('player:stand', {}); }
  sum() {
    const n = (k) => this.have[k] || 0; this.v = { dmg: 1 + 0.2 * n('hollow'), armor: 0.85 ** n('skin'), hp: 100 + 25 * n('heart'), leech: 2 * n('blood'), run: 1 + 0.08 * n('legs'), loot: 1 + 0.7 * n('loot'), pop: n('pop'), nades: 2 * n('nades'), shove: n('shove'), stand: n('stand'), combo: 1 + 0.5 * n('combo'), refund: 2 * n('eye') };
    Weapon.mods.reload = 1 + 0.3 * n('hands'); Weapon.mods.mag = 1 + 0.35 * n('mags');
  }
}
