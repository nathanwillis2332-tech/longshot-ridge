// Points for the soldiers' game. A kill is worth more far away, in the head, on the run and in quick succession; hitting civilians costs. What it adds up to also counts for rank and tasks (career.js).
// Events: score {n, why, big, mult}   score:best {points}
import { prefs } from './settings.js';
import { Career } from './career.js';
export const RANKS = [['Private', 0], ['Private First Class', 4000], ['Lance Corporal', 10000], ['Corporal', 20000], ['Sergeant', 36000], ['Staff Sergeant', 60000], ['Gunnery Sergeant', 95000], ['Master Sergeant', 140000], ['Master Gunnery Sergeant', 200000], ['Warrant Officer', 280000], ['Chief Warrant Officer 2', 370000], ['Chief Warrant Officer 3', 480000], ['Chief Warrant Officer 4', 620000], ['Chief Warrant Officer 5', 800000]];
const many = (n, one, more = one + 's') => `${n} ${n === 1 ? one : more}`;
const W = (id, name, n) => ({ n, xp: 900, text: (k) => `${many(k, 'kill')} with the ${name}` });
export const TASKS = {
  head: { n: 10, xp: 1000, text: (n) => many(n, 'head shot') }, far3: { n: 6, xp: 1000, text: (n) => `${many(n, 'kill')} from beyond 300 m` }, far5: { n: 2, xp: 1200, text: (n) => `${many(n, 'kill')} from beyond 450 m` }, near: { n: 5, xp: 900, text: (n) => `${many(n, 'kill')} from within 15 m` },
  run: { n: 6, xp: 1000, text: (n) => `Hit ${many(n, 'man', 'men')} on the run` }, truck: { n: 3, xp: 1000, text: (n) => `Destroy ${many(n, 'truck')}` }, two: { n: 1, xp: 1200, text: (n) => (n === 1 ? 'Take out two with one explosion' : `Take out two with one explosion, ${n} times`) }, row: { n: 5, fix: true, xp: 1200, text: (n) => `${n} kills in a row without being hit` },
  heavy: { n: 3, xp: 1100, text: (n) => `Bring down ${many(n, 'heavy gunner')}` }, radio: { n: 2, xp: 1100, text: (n) => `Silence ${many(n, 'radio man', 'radio men')}` }, dmr1: { n: 2, xp: 1100, text: (n) => `Take out ${many(n, 'enemy marksman', 'enemy marksmen')}` }, down: { n: 40, xp: 1500, text: (n) => `${n} hostiles down` }, house: { n: 1, xp: 1000, text: (n) => `Bring down ${many(n, 'building')}` },
  shotgun: W('shotgun', '12-gauge', 5), smg: W('smg', 'SMG', 6), ak: W('ak', 'AK-47', 6), ar: W('ar', 'AR', 8), amr: W('amr', 'anti-materiel rifle', 5), dmr: W('dmr', 'marksman rifle', 8), bolt: W('bolt', 'bolt rifle', 8), lmg: W('lmg', 'light machine gun', 8), mmg: W('mmg', 'medium machine gun', 8), gl: W('gl', '40 mm launcher', 4), rpg: W('rpg', 'RPG', 4), frag: { n: 3, xp: 1000, text: (n) => `${many(n, 'kill')} with hand grenades` },
};
const STEP = [0, 3, 6, 10, 15, 22], WINDOW = 14, WORTH = { ak: 100, ar: 100, smg: 100, dmr: 200, rpg: 200, gl: 200, lmg: 200, shotgun: 120 }, ROLE = { heavy: 350, radio: 300, grenadier: 220 }, NAME = { heavy: 'Heavy gunner', radio: 'Radio man', grenadier: 'Grenadier' };
export class Score {
  constructor(ctx) {
    this.ctx = ctx; this.window = WINDOW; this.reset(); this.career = ctx.career = new Career(ctx, { ranks: RANKS, tasks: TASKS }); const E = ctx.events, hit = new WeakMap(), C = this.career;
    E.on('mission:reset', () => this.reset()); E.on('settings:difficulty', () => { this.best = prefs.get(this.key, 0); });
    E.on('enemy:hit', (e) => { if (e.shooter === 'player' && !e.dud) hit.set(e.enemy, { part: e.part, t: ctx.time, ammo: e.ammo, moving: e.enemy.vel ? Math.hypot(e.enemy.vel.x, e.enemy.vel.z) > 1.6 : false, gun: ctx.combat?.weaponId }); });
    E.on('enemy:down', (e) => this.kill(e, hit.get(e.enemy)));
    E.on('player:hit', () => { this.clean = 0; const m = this.mult; if (m > 1) { this.streak = STEP[m - 2]; this.left = Math.max(this.left, 3); } });
    E.on('truck:explode', (e) => { if (e.shooter && e.shooter !== 'player') return; if (ctx.time < 1 || e.truck?.killer === 'friend') return; this.add(250, 'Truck destroyed', true); C.count('truck'); }); E.on('site:collapse', () => { this.add(150, 'Building down'); C.count('house'); });
    E.on('civilian:down', (e) => { if (!e.byPlayer) return; this.streak = 0; this.left = 0; this.points = Math.max(0, this.points - 500); this.civ++; E.emit('score:lost', { n: 500, why: 'Civilian killed' }); });
    E.on('wave:clear', (e) => this.add(400 + 100 * (e.n || 1), `Wave ${e.n} clear`, true)); E.on('mission:clear', () => { this.add(this.civ ? 1000 : 2500, this.civ ? 'Area clear' : 'Area clear, no civilian harmed', true); this.keep(); }); E.on('player:down', () => this.keep());
  }
  /** Two players: what both have together (net/team.js fills in the friend's). */
  get total() { return this.points + (this.friend || 0); }
  get key() { return 'points.' + (this.ctx.settings.difficulty || 'normal'); }
  get mult() { let m = 1; while (m < STEP.length && this.streak >= STEP[m]) m++; return m; }
  reset() { this.points = 0; this.streak = 0; this.left = 0; this.kills = 0; this.heads = 0; this.top = 0; this.clean = 0; this.civ = 0; this.beaten = false; this.best = prefs.get(this.key, 0); }
  keep() { if (this.points > prefs.get(this.key, 0)) prefs.set(this.key, Math.round(this.points)); }
  add(n, why = '', big = false) { n = Math.round(n); if (n <= 0) return; const was = this.points; this.points += n; this.ctx.events.emit('score', { n, why, big, mult: this.mult }); if (this.best > 0 && was <= this.best && this.points > this.best && !this.beaten) { this.beaten = true; this.ctx.events.emit('score:best', { points: this.points }); } }
  kill({ enemy: f, cause }, h) {
    const { ctx, career: C } = this, now = ctx.time, boom = cause === 'explosion' ? ctx.combat?.explosives?.log.findLast((x) => x.shooter === 'player') : null /* people fall before the event 'explosion' goes round, so the list of explosions is asked */, blast = !!boom && now - boom.t < 2.5; if (!blast && !(h && now - h.t < 45)) return;   /* his own doing, or a comrade's */
    const P = ctx.player, d = P ? f.pos.distanceTo(P.pos) : 0, shot = !blast, head = shot && h?.part === 'head', far = shot && d > 180, run = shot && h?.moving, role = f.trade || '', gun = blast ? { rocket: 'rpg', '40mm': 'gl', frag: 'frag' }[boom.ammo] : h?.gun; let pair = false; if (blast && ++boom.n === 2) pair = true;
    this.kills++; this.streak++; this.clean++; this.left = this.window; this.top = Math.max(this.top, this.streak); if (head) this.heads++;
    const n = ((ROLE[role] || WORTH[f.arm] || 100) * (head ? 1.75 : 1) + (shot ? Math.min(500, Math.max(0, d - 60) * 0.8) : 0) + (run ? 50 : 0) + (pair ? 150 : 0)) * (1 + 0.25 * (this.mult - 1)), m = Math.round(d) + ' m';
    this.add(n, NAME[role] ? NAME[role] + (head ? ', head shot' : '') : pair ? 'Two at once' : head ? (far ? `Head shot, ${m}` : 'Head shot') : far ? `Hit at ${m}` : run ? 'On the run' : blast ? 'Blown up' : '', !!NAME[role] || pair || (head && far) || d > 400);
    C.count('down'); C.count('row', this.clean, true); if (head) C.count('head'); if (shot && d > 300) C.count('far3'); if (shot && d > 450) C.count('far5'); if (d < 15) C.count('near'); if (run) C.count('run'); if (pair) C.count('two'); if (role === 'heavy' || role === 'radio') C.count(role); if (f.arm === 'dmr') C.count('dmr1'); if (gun) C.count(gun);
  }
  update(dt) { if (this.left > 0 && (this.ctx.waves?.phase ?? 'fight') === 'fight') { this.left -= dt; if (this.left <= 0) { this.left = 0; this.streak = 0; } } }
}
