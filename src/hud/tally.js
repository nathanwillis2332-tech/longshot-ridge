// What this player did in a run, counted for the page at the end: rounds and hits, the longest shot, kills by weapon, and the one moment worth remembering.
// A hit is a round that struck at least one hostile: nine pellets or a bullet through two men are still one shot. Rockets and grenades are no shots; what they do counts as kills of theirs.
import { mode } from '../core/mode.js';
export const GUN = { bolt: 'Bolt rifle', dmr: 'Marksman rifle', amr: 'Anti-materiel rifle', ar: 'AR', ak: 'AK-47', smg: 'SMG', lmg: 'Light machine gun', mmg: 'Medium machine gun', shotgun: '12-gauge', gl: '40 mm launcher', rpg: 'RPG', frag: 'Hand grenades', blast: 'Explosions' };
const BY = { rocket: 'rpg', '40mm': 'gl', frag: 'frag' }, ONE = { rpg: 'rocket', gl: '40 mm round', frag: 'grenade', blast: 'explosion' };
/** What counts as remarkable in this mode: far = metres, row = kills in a row, bang = down with one explosion. */
const R = { far: 300, row: 8, bang: 4, ...mode.rules.moment };
export class Tally {
  constructor(ctx, combat) {
    this.ctx = ctx; this.c = combat; this.reset(); const E = ctx.events, me = (e) => e.shooter === 'player';
    E.on('weapon:fired', (e) => { if (me(e) && !BY[e.ammo]) this.shots++; });
    E.on('enemy:hit', (e) => {
      if (!me(e)) { this.by.delete(e.enemy); return; } const b = e.bullet, d = e.point ? e.point.distanceTo(b?.from || ctx.player.eye) : 0; this.by.set(e.enemy, { gun: b?.gun || combat.weaponId, head: e.part === 'head', d, shot: b?.at, t: ctx.time });
      if (b) { if (!this.struck.has(b.at)) { this.struck.add(b.at); this.hits++; } if (d > this.far) this.far = d; }
    });
    E.on('enemy:down', (e) => this.down(e));
  }
  reset() { this.shots = this.hits = this.far = this.kills = this.worth = 0; this.struck = new Set(); this.by = new WeakMap(); this.guns = {}; this.moment = null; this.bang = this.line = null; }
  _kill(gun) { this.kills++; this.guns[gun] = (this.guns[gun] || 0) + 1; }
  /** The three guns that did most: [name, kills]. */
  get top() { return Object.entries(this.guns).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([g, n]) => [GUN[g] || g, n]); }
  /** Keeps the most remarkable one of the run. */
  _moment(worth, text, gun) { if (worth <= this.worth) return; this.worth = worth; const W = this.ctx.waves, t = this.time?.() || 0; this.moment = { text, sub: [GUN[gun], W ? `wave ${W.n}` : `after ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`].filter(Boolean).join(', ') }; }
  down({ enemy: f, cause, part, own, by }) {
    if (own || by === 'friend') return; const now = this.ctx.time, h = this.by.get(f), row = this.ctx.score?.streak || 0; let mine = false;
    if (cause === 'explosion') {
      const x = this.c.explosives?.log.at(-1), last = x && now - x.t < 2.5 ? x : null; if (last?.shooter && last.shooter !== 'player') return; /* theirs, or the friend's */ const gun = (last && part !== 'head' && BY[last.ammo]) || 'blast'; this._kill(gun); mine = true;
      if (part !== 'head') { /* (a purge drop takes the heads: that was no explosion) */ const B = this.bang && now - this.bang.t < 0.6 ? this.bang : (this.bang = { t: now, n: 0, gun }); /* crates and tank go a heartbeat after the rocket */ if (++B.n > 1) this._moment(2.2 * B.n / R.bang, `${B.n} with one ${ONE[B.gun]}`); }
    } else if (h) {
      this._kill(h.gun); mine = true; const m = Math.round(h.d); if (now - h.t > 1.5) return; /* bled to death: a kill, but no moment */ this._moment(h.d / R.far * (h.head ? 1.5 : 1), `${h.head ? 'Head shot' : 'Hit'} at ${m} m`, h.gun);
      if (h.shot != null) { const L = this.line?.shot === h.shot ? this.line : (this.line = { shot: h.shot, n: 0 }); if (++L.n > 1) this._moment(4 * L.n / R.bang, `${L.n} with one shot`, h.gun); }
    }
    if (mine && row > 2) this._moment(row / R.row, `${row} in a row`);
  }
}
