// What two players do for each other, the same in every mode: help the other one up, hand over ammunition, mark hostiles, and count together.
// Each machine decides about its own player: the one who is down watches the clock and the hand on his shoulder, the one who gets ammunition puts it away. What the picture shows is in hud/team.js.
// Messages: up 1|0 (I am helping you: yes, no), thx (I stand again), am gun n (take these), back gun n (no room for so many), sp id (look at him), sh id (your mark was hit), my ... (my points and kills), ask again|skip (a wish for the host).
import { WEAPONS } from '../core/ammo.js';
import { mode } from '../core/mode.js';
const clock = () => performance.now() / 1000, NONE = () => ({ points: 0, kills: 0, heads: 0, shots: 0, hits: 0, ups: 0 });
export const HELP = 4, REACH = 2.2, HAND = 2.8, MARK = 8, LOW = 45, PAY = { hit: 50, spot: 30, up: 150 };
/** Seconds until he has bled out, and seconds until he is back by himself after that. A mode may set its own (rules.bleed, rules.out). */
const bleedOf = (ctx) => mode.rules.bleed ?? ({ easy: 40, normal: 30, hard: 22 }[ctx.settings.difficulty] || 30), outOf = () => mode.rules.out ?? 20;
/** How much one hand holds: a magazine, or a seventh of all he could carry. */
export const handful = (gun) => { const W = WEAPONS[gun]; return Math.max(W.mag, Math.round(W.reserve * 0.15)); };
export class Team {
  constructor(duo) {
    this.duo = duo; this.ctx = duo.ctx; this.spots = new Map(); this.act = null; this.A = { k: '', gun: '', n: 0, f: null }; this.held = false; this.sore = false; this.helping = false; this.clear(); const E = this.ctx.events, on = (n, f) => E.on(n, (e) => { if (this.ctx.duo === duo && duo.up) f(e || {}); });
    on('mission:reset', () => this.clear()); on('wave:start', () => this.spots.clear()); on('wave:clear', () => { this.freeAt = clock(); if (duo.me.dead && !duo.me.dead.over && duo.live) duo._rise('wave'); });
    on('player:hit', () => { if (this.helping) { this.stop(); this.sore = true; } }); on('player:down', () => { this.stop(); this.left = bleedOf(this.ctx); this.out = 0; this.k = 0; this.handAt = 0; });
    on('weapon:fired', (e) => { if (e.shooter === 'player' && e.ammo !== 'rocket' && e.ammo !== '40mm') this.mine.shots++; this.shotT = e.shooter === 'player' ? this.ctx.time : this.shotT; });
    on('enemy:hit', (e) => { if (e.shooter !== 'player' || e.dud) return; if (this.hitT !== this.ctx.time) { this.hitT = this.ctx.time; this.mine.hits++; } this._paid(e.enemy); }); on('enemy:down', (e) => { const x = this.ctx.combat.explosives.log.at(-1); if (e.cause === 'explosion' && x?.shooter === 'player') this._paid(e.enemy); });
  }
  clear() { this.due = []; this.mine = NONE(); this.his = NONE(); this.sent = ''; this.left = this.out = this.k = this.handAt = 0; this.giveK = 0; this.lifted = -99; this.thanked = true; this.gave = null; this.wish = null; this.spots?.clear(); this.freeAt = clock(); if (this.ctx.score) this.ctx.score.friend = 0; if (this.helping) this.stop(); }
  get bleed() { return bleedOf(this.ctx); }
  /** Down, and he can still be helped. */
  get bleeding() { const P = this.duo.me; return !!P.dead && !P.dead.over && this.duo.live && !this.duo.mate?.dead && this.out <= 0; }
  near(r) { const P = this.duo.me.pos, M = this.duo.mate; return !!M?.here && Math.hypot(P.x - M.pos.x, P.z - M.pos.z) < r && Math.abs(P.y - M.pos.y) < 1.7; }

  // ------------------------------------------------------------------ this player is down
  /** Called every step while he lies there and the other one stands. */
  fallen(dt) {
    if (this.out > 0) { if ((this.out -= dt) <= 0) this.duo._rise('back'); return; } const M = this.duo.mate, hand = this.handAt && clock() - this.handAt < 1.4 && !M.dead && this.near(REACH + 1.2);
    if (hand) { this.k += dt / HELP; if (this.k >= 1) { this.k = 0; this.duo.say('thx'); this.duo._rise('help'); } return; } this.k = 0; if ((this.left -= dt) <= 0) this.out = outOf();
  }
  // ------------------------------------------------------------------ this player stands
  stop() { if (!this.helping) return; this.helping = false; this.duo.say('up', 0); const c = this.duo.me.controller; if (c.want === 'kneel') c.want = 'stand'; }
  update(dt) {
    const { ctx, duo } = this, P = duo.me, M = duo.mate, C = ctx.combat, H = C.hud, I = ctx.input, t = clock(); this._tell(t); while (this.due.length) duo.say('sh', this.due.pop());   // a step later: the host has to know of the hit first
    for (const [id, s] of this.spots) if (t > s.until + 1.5) this.spots.delete(id);
    this.act = null; if (!duo.live || !M?.here || P.dead || P.hold?.by || H.overlay.open || H.sum.open || H.guns?.open || H.picker?.open) { if (this.helping) this.stop(); return; }
    const e = I.down('KeyE') || this.held; if (!e) this.sore = false;
    if (M.dead && !M.out && this.near(REACH) && !P.vaulting && P.grounded !== false && !C.grenadier.busy) {
      this.act = this.A; this.A.k = 'up'; I.pressed.delete('KeyE'); if (e && !this.sore) {
        if (!this.helping) { this.helping = true; this.giveK = 0; this.upT = 0; C.lower(); C.weapon?.abort?.(); ctx.audio?.play?.('cloth', { pos: P.pos.clone(), gain: 0.8 }); } if ((this.upT -= dt) <= 0) { this.upT = 0.4; duo.say('up', 1); }
        this.giveK = Math.min(1, this.giveK + dt / HELP); if (this.giveK > 0.85) { this.lifted = t; this.thanked = false; } for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyF']) { I.keys.delete(k); I.pressed.delete(k); } I.buttons.clear(); I.clicked.clear(); P.touchMove.x = P.touchMove.z = 0; H.touch.run = false; P.controller.want = 'kneel'; P.controller.autoKnelt = null;   // both hands are busy
      } else if (this.helping) this.stop(); return;
    }
    if (this.helping) this.stop(); const gun = M.weaponId, w = gun && C.arsenal.own(gun);
    if (!M.dead && M.share < LOW && w?.reserve > 0 && this.near(HAND) && !C.wantAim && ctx.time - (this.shotT ?? -9) > 1 && t - (this.gave?.t ?? -9) > 0.8) { const A = (this.act = this.A); A.k = 'give'; A.gun = gun; A.n = Math.min(handful(gun), w.reserve); if (I.hit('KeyH')) this.give(); return; }
    const f = H.marks?.aimed; if (f?.alive && !(this.spots.get(f.id)?.until > t + 1)) { this.act = this.A; this.A.k = 'mark'; this.A.f = f; if (I.hit('KeyV')) this.mark(); }
  }
  /** One tap on the button or the key. */
  give() { const a = this.act; if (a?.k !== 'give') return false; const w = this.ctx.combat.arsenal.own(a.gun); if (w.reserve < a.n) return false; w.reserve -= a.n; this.gave = { gun: a.gun, n: a.n, t: clock() }; this.duo.say('am', a.gun, a.n); this.act = null; this.ctx.audio?.play?.('ammoRefill', { pos: this.duo.me.pos.clone(), gain: 0.7 }); this.line(`-${a.n}`, `${WEAPONS[a.gun].name}, for your friend`); return true; }
  mark() { const a = this.act; if (a?.k !== 'mark' || !a.f.alive) return false; this.spots.set(a.f.id, { until: clock() + MARK, by: 'me' }); this.duo.say('sp', a.f.id); this.act = null; this.ctx.audio?.ui?.('uiTap', 0.8); this.line('', 'Marked for your friend'); return true; }
  line(n, t) { const S = this.ctx.combat.hud.score; if (S?.pops) mode.ownScore ? S.line(n ? `${n} ${t}` : t) : S.line(n, t, ''); }
  /** A wish: only the host starts a new game or cuts a break short. */
  ask(what) { if (this.asked === what && clock() - this.askT < 2.5) return; this.asked = what; this.askT = clock(); this.duo.say('ask', what); }
  /** Bonus for hitting somebody the other one has marked, once per mark. */
  _paid(f) { const s = f && this.spots.get(f.id); if (!s || s.by !== 'mate' || s.paid) return; s.paid = true; this.ctx.score.add(PAY.hit, 'Marked by your friend'); this.due.push(f.id); }
  _tell(t) { if (t - (this.tellT || 0) < 1.5) return; this.tellT = t; const S = this.ctx.score, m = this.mine; m.points = Math.round(S.points); m.kills = S.kills || 0; m.heads = S.heads || 0; const l = [m.points, m.kills, m.heads, m.shots, m.hits, m.ups], k = l.join(); if (k !== this.sent && this.duo.live) { this.sent = k; this.duo.say('my', ...l); } }

  // ------------------------------------------------------------------ what the other one says. True: it was for us
  heard(m) {
    const { ctx, duo } = this, P = duo.me, t = clock(); switch (m[0]) {
      case 'up': this.handAt = m[1] && P.dead ? t : 0; return true;
      case 'thx': if (this.thanked || t - this.lifted > 6) return true; this.thanked = true; this.mine.ups++; ctx.score.add(PAY.up, 'Your friend is on his feet', true); return true;
      case 'am': { const [, gun, n] = m, w = ctx.combat.arsenal.own(gun), take = P.dead || !this.near(HAND + 1.8) || n > handful(gun) ? 0 : Math.max(0, Math.min(n, w.def.reserve - w.reserve)); w.reserve += take; if (take < n) duo.say('back', gun, n - take); if (take) { ctx.audio?.play?.('ammoRefill', { pos: P.pos.clone(), gain: 0.9 }); this.line(`+${take}`, `${w.def.name}, from your friend`); } return true; }
      case 'back': { const g = this.gave; if (!g || g.gun !== m[1] || m[2] > g.n || t - g.t > 6) return true; g.n -= m[2]; const w = ctx.combat.arsenal.own(m[1]); w.reserve = Math.min(w.def.reserve, w.reserve + m[2]); return true; }
      case 'sp': { const f = duo.man(m[1]); if (!f?.alive || f.benched || duo.mate?.dead || f.pos.distanceTo(duo.mate.pos) > 1200) return true; let n = 0; for (const s of this.spots.values()) if (s.by === 'mate' && s.until > t) n++; if (n >= 5) return true; this.spots.set(f.id, { until: t + MARK, by: 'mate' }); this.news = { f, t }; ctx.audio?.ui?.('uiPick', 0.7); return true; }
      case 'sh': { const s = this.spots.get(m[1]); if (!s || s.by !== 'me' || s.paid || (duo.host && !(t - (duo.judge.struck.get(m[1]) ?? -99) < 4))) return true; s.paid = true; ctx.score.add(PAY.spot, 'Your mark was hit'); return true; }
      case 'my': { const h = this.his, was = h.points, all = this._down(); [, h.points, h.kills, h.heads, h.shots, h.hits, h.ups] = m; if (duo.host) { h.kills = Math.min(h.kills, all); h.heads = Math.min(h.heads, h.kills); h.points = Math.min(h.points, 4000 + 2500 * h.kills + 3000 * (ctx.waves?.n || 1)); } ctx.score.friend = h.points; if (h.points > was) ctx.events.emit('score:friend', { n: h.points - was }); return true; }
      case 'ask': if (duo.host) { this.wish = { what: m[1], t }; ctx.audio?.ui?.('uiOpen', 0.7); } return true;
    } return false;
  }
  /** How many have fallen in this game that this player has not put down himself. */
  _down() { return Math.max(0, (this.ctx.combat.hud.sum?.s?.down ?? 1e6) - (this.ctx.score.kills || 0)); }
  /** Host: is the guest allowed to stand up again? Helped by this player, after his time, or because a new game or a break has begun. */
  mayStand(since) { const t = clock(); return t - this.lifted < 5 || t - since > this.bleed + outOf() - 3 || this.freeAt >= since - 0.5; }
}
