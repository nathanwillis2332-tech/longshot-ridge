// Points. Every kill counts, head shots double, and kills in quick succession raise what each is worth; a blow you take costs one step of it. The best is kept on this device.
import { prefs } from '../../core/settings.js';
import { Career } from '../../core/career.js';
export const WORTH = { hoodie: 50, office: 50, nurse: 70, leaper: 120, screamer: 150, spitter: 130, fat: 90, riot: 130, brute: 1000 };
export const RANKS = [['Stray', 0], ['Survivor', 6000], ['Scavenger', 15000], ['Night Walker', 30000], ['Street Fighter', 55000], ['Barricader', 90000], ['Dead Shot', 140000], ['Hunter', 210000], ['Ghoul Hunter', 300000], ['Warden', 420000], ['Nightmare', 580000], ['Reaper', 800000], ['Last One Standing', 1100000], ['Legend', 1500000]];
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`, W = (name, n) => ({ n, xp: 2000, text: (k) => `${many(k, 'kill')} with the ${name}` });
export const TASKS = {
  head: { n: 20, xp: 2000, text: (n) => many(n, 'head shot') }, far: { n: 6, xp: 2000, text: (n) => `${many(n, 'kill')} from beyond 50 m` }, near: { n: 10, xp: 1800, text: (n) => `${many(n, 'kill')} within 5 m` }, down: { n: 80, xp: 2500, text: (n) => `Put down ${n} of the dead` }, streak: { n: 15, fix: true, xp: 2200, text: (n) => `A streak of ${n}` }, clean: { n: 20, fix: true, xp: 2400, text: (n) => `${n} kills in a row without a scratch` },
  leaper: { n: 5, xp: 2000, text: (n) => `Put down ${many(n, 'leaper')}` }, screamer: { n: 3, xp: 2000, text: (n) => `Silence ${many(n, 'screamer')}` }, spitter: { n: 4, xp: 2000, text: (n) => `Put down ${many(n, 'spitter')}` }, fat: { n: 4, xp: 2000, text: (n) => `Burst ${many(n, 'bloater')}` }, riot: { n: 4, xp: 2000, text: (n) => `Put down ${many(n, 'armoured one')}` }, brute: { n: 1, xp: 3000, text: (n) => `Bring down ${many(n, 'brute')}` },
  rush: { n: 2, xp: 2500, text: (n) => `Reach ${many(n, 'flare')} in time` }, wave: { n: 5, xp: 2500, text: (n) => `Clear ${many(n, 'wave')}` }, boom: { n: 10, xp: 2000, text: (n) => `Blow up ${n} of the dead` }, many: { n: 4, fix: true, xp: 2500, text: (n) => `${n} with one explosion` },
  shotgun: W('12-gauge', 12), smg: W('SMG', 12), ak: W('AK-47', 12), ar: W('AR', 12), dmr: W('marksman rifle', 10), bolt: W('bolt rifle', 8), amr: W('anti-materiel rifle', 8), lmg: W('light machine gun', 15), mmg: W('medium machine gun', 15),
};
const STEP = [0, 3, 6, 10, 15, 21, 28, 36], WINDOW = 4.5;
export class Score {
  constructor(ctx) {
    this.ctx = ctx; const E = ctx.events; this.reset(); const C = (this.career = ctx.career = new Career(ctx, { ranks: RANKS, tasks: TASKS, share: 0.6 })); E.on('rush:won', () => C.count('rush')); E.on('wave:clear', () => C.count('wave')); E.on('explosion', (e) => { if (e.shooter === 'player') this.boom = { t: ctx.time, n: 0 }; }); E.on('player:hit', () => { this.clean = 0; }); E.on('mission:reset', () => { this.clean = 0; });
    E.on('mission:reset', () => this.reset()); E.on('settings:difficulty', () => { this.best = prefs.get(this.key, 0); });
    E.on('enemy:down', (e) => this.kill(e)); E.on('player:hit', () => { const m = this.mult; if (m > 1) { this.streak = STEP[m - 2]; this.left = Math.max(this.left, 1.2); } });
    E.on('wave:clear', (e) => this.add(250 * e.n, `Wave ${e.n} clear`)); E.on('player:down', () => this.keep());
  }
  /** Two players: what both have together (net/team.js fills in the friend's). */
  get total() { return this.points + (this.friend || 0); }
  get key() { return 'best.' + (this.ctx.settings.difficulty || 'normal'); }
  get mult() { let m = 1; while (m < STEP.length && this.streak >= STEP[m]) m++; return m; }
  get window() { return WINDOW * (this.ctx.perks?.v.combo || 1); }
  reset() { this.points = 0; this.streak = 0; this.left = 0; this.heads = 0; this.top = 0; this.kills = 0; this.beaten = false; this.best = prefs.get(this.key, 0); }
  keep() { if (this.points > prefs.get(this.key, 0)) prefs.set(this.key, this.points); }
  add(n, why = '', big = false) { n = Math.round(n); if (n <= 0) return; const was = this.points; this.points += n; this.ctx.events.emit('score', { n, why, big, mult: this.mult }); if (this.best > 0 && was <= this.best && this.points > this.best && !this.beaten) { this.beaten = true; this.ctx.events.emit('score:best', { points: this.points }); } }
  kill({ enemy: f, cause, part, own, by }) {
    if (own) return; this.kills++; this.streak++; this.left = this.window; this.top = Math.max(this.top, this.streak); const P = this.ctx.player, d = P ? f.pos.distanceTo(P.pos) : 0, head = part === 'head' && cause === 'shot', far = d > 70 && cause === 'shot', two = this.ctx.power?.on('double') ? 2 : 1; if (head) this.heads++;
    if (by !== 'friend') { const C = this.career, bl = cause === 'explosion'; this.clean = (this.clean || 0) + 1; C.count('down'); C.count('streak', this.streak, true); C.count('clean', this.clean, true); if (head) C.count('head'); if (d > 50 && cause === 'shot') C.count('far'); if (d < 5) C.count('near'); if (['leaper', 'screamer', 'spitter', 'fat', 'riot', 'brute'].includes(f.kind)) C.count(f.kind); if (bl) { C.count('boom'); if (this.boom && this.ctx.time - this.boom.t < 1) C.count('many', ++this.boom.n, true); } else if (cause === 'shot') C.count(this.ctx.combat?.weaponId); }
    this.add((WORTH[f.kind] || 50) * (head ? 2 : cause === 'explosion' ? 1.5 : 1) * this.mult * two + (far ? Math.min(300, d) : 0), f.kind === 'brute' ? 'Brute down' : far ? (head ? 'Long head shot' : 'Long shot') : head ? 'Head shot' : cause === 'explosion' ? 'Blown up' : '', f.kind === 'brute' || far);
  }
  update(dt) { if (this.left > 0 && this.ctx.waves.phase === 'fight' && !this.ctx.player?.hold?.by) { this.left -= dt; if (this.left <= 0) { this.left = 0; this.streak = 0; } } }
}
