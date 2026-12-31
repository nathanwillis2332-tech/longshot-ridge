/*
 Fire teams: two to four men of a squad with a leader, in two pairs. This file holds only the rules of taking turns, on plain fields of the men, so that they can be checked without a world
 (tools/tests/enemies/teams.test.mjs). What a team is sent to do is decided in command.js.

   set     everybody at his place. Somebody wants another place (want) or the whole team is to move up (push): when the pause is over, the pair that did not move last is next
   cover   the other pair opens fire on the place where he is believed to be; as soon as one of them shoots, or after how.wait seconds, the pair goes
   move    the pair runs, each to a place of his own, and the others keep firing until both have arrived; then `set` again
 A team that has lost its leader does nothing of the kind for a few seconds (lost); then the next one leads.
*/
/** How n men are split: teams of two to four, as even as possible. */
export function sizes(n, max = 4) { if (n < 1) return []; if (max < 2) return Array(n).fill(1); const k = Math.max(1, Math.ceil(n / max)), out = Array(k).fill(Math.floor(n / k)); for (let i = 0; i < n % k; i++) out[i]++; return out; }
const apart = (a, b) => Math.hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
/** Men who stand near each other belong together: [[team], [team]]. */
export function split(men, max = 4) {
  const left = [...men], out = []; for (const n of sizes(men.length, max)) { const t = [left.shift()]; while (t.length < n) { let b = 0, s = 1e9; left.forEach((m, i) => { const d = Math.min(...t.map((q) => apart(q, m))); if (d < s) { s = d; b = i; } }); t.push(left.splice(b, 1)[0]); } out.push(t); } return out;
}
/** Somebody who is able to change his place now: not one who is on his way round (role flank) or fires from there (there). */
const able = (f) => f.alive && !f.seat && !f.rising && !f.crawl && !(f.kneeT > 0) && !f.holds?.() && !f.role && !f.rush;
const settled = (f) => f.mode === 'hide' || f.mode === 'peek' || f.mode === 'open';
export const moving = (f) => f.alive && (f.mode === 'run' || f.mode === 'think');
/** On his feet with the gun up, or a shot fired a moment ago. */
export const firing = (f, now) => f.alive && !f.path && ((f.S.aim > 0.5 && settled(f) && f.mode !== 'hide') || now - (f.shotT ?? -9) < 0.8);

export class Team {
  /** men: 1 to 4; how: the level (doctrine.js); rng: dir.rng */
  constructor(squad, men, how, rng) { this.squad = squad; this.men = [...men]; this.size = men.length; this.how = how; this.rng = rng; this.lost = 0; this.push = false; this.back = false; this.st = 'set'; this.t = 0; this.pause = 0; this.last = 1; this.mover = 0; this.want = [-99, -99]; this.from = [-99, -99]; this.confused = 0; this.bounds = 0; for (const f of men) f.team = this; this.lead = this._next(); this.pairUp(); }
  /** Who leads: the boldest who can still walk, not the marksman on his roof. */
  _next() { let b = null, s = -1; for (const f of this.men) { if (!f.alive) continue; const w = f.traits.courage + 0.5 * f.traits.talk - (f.arm === 'dmr' || f.arm === 'rpg' ? 0.8 : 0) - (f.crawl || f.unarmed ? 2 : 0) + 3; if (w > s) { s = w; b = f; } } return b; }
  /** The leader and the man nearest to him, and the others. Two men are two pairs of one: one covers the other. */
  pairUp() { const L = this.men.filter((f) => f.alive), a = this.lead; this.pairs = [[], []]; if (!a) return; const o = L.filter((f) => f !== a).sort((p, q) => apart(p, a) - apart(q, a)); if (o.length > 1) this.pairs[0] = [a, o.shift()]; else this.pairs[0] = [a]; this.pairs[1] = o; this.pairs.forEach((p, i) => { for (const f of p) f.pair = i; }); }
  alive() { return this.men.reduce((n, f) => n + (f.alive ? 1 : 0), 0); }
  mate(f) { return this.pairs[f.pair]?.find((m) => m !== f && m.alive) || null; }
  /** One of them fell. True when it was the leader. */
  fell(f, now) { const i = this.men.indexOf(f); if (i < 0) return false; this.men.splice(i, 1); this.lost++; const led = f === this.lead; if (led) { this.lead = this._next(); this.confused = this.lead ? now + this.rng.range(...this.how.lost) : 0; if (this.lead && this.st !== 'move') this.st = 'set'; } this.pairUp(); return led; }
  /** May he leave his place now? If not, his wish is remembered and his pair gets its turn. */
  may(f, now) { if (this.how.team < 2 || this.alive() < 2) return true; if (now < this.confused) return false; if (this.turn(f)) return true; if (now - this.want[f.pair] > 6) this.from[f.pair] = now; this.want[f.pair] = now; return this.st === 'set' && now - this.from[f.pair] > 10; /* the others are busy elsewhere: he does not wait for ever */ }
  /** Is it his turn, and has he not used it yet? One move each. */
  turn(f) { return this.st === 'move' && f.pair === this.mover && f.turnT !== this.t; }
  /** Is it his part to keep firing so that others can move? */
  covers(f) { return this.st !== 'set' && f.pair !== this.mover && this.pairs[this.mover].some((m) => m.alive); }
  _ready(p, now) { const L = this.pairs[p]; return L.some((f) => able(f) && settled(f) && !f.reloading) && (this.push || this.back || now - this.want[p] < 6); }
  /** -> 'cover' when the others are to open fire, 'go' when the pair is to run, 'done' when it has arrived, else null */
  step(now) {
    if (this.how.team < 2) return null; if (now < this.confused) { return null; } const others = this.pairs[1 - this.mover];
    switch (this.st) {
      case 'set': { if (now < this.pause || this.alive() < 2) return null; const a = 1 - this.last, p = this._ready(a, now) ? a : this._ready(this.last, now) ? this.last : -1; if (p < 0) return null; if (!this.pairs[1 - p].some((f) => f.alive && settled(f))) return null; /* nobody there to cover them */ this.mover = p; this.st = 'cover'; this.t = now; return 'cover'; }
      case 'cover': { const w = now - this.t; if (w < 0.25) return null; if (!this._ready(this.mover, now)) { this.st = 'set'; this.pause = now + 0.6; return null; } if (others.some((f) => firing(f, now)) || w > this.how.wait) { this.st = 'move'; this.t = now; this.bounds++; return 'go'; } return null; }
      default: { const w = now - this.t; if (w < 0.4 || (w < 12 && this.pairs[this.mover].some((f) => moving(f) && f.role !== 'flank'))) return null; this.st = 'set'; this.last = this.mover; this.want[this.mover] = -99; const [a, b] = this.how.pause; this.pause = now + a + (b - a) * this.rng(); return 'done'; }
    }
  }
  movers() { return this.pairs[this.mover].filter((f) => able(f) && settled(f)); }
}
