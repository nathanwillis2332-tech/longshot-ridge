// One gun's mechanics: chamber, magazine, reserve, fire modes and the timing of the hands. No rendering in here.
import { T } from './tuning.js';
import { AMMO, WEAPONS } from '../core/ammo.js';
import { smoothstep } from '../core/noise.js';
const B = T.bolt, M = T.reload, F = T.boxReload, R = T.rpgReload;
export class Weapon {
  /** what the player has picked up on the way (ctx.perks of a mode that has them) */
  static mods = { reload: 1, mag: 1 };
  get magSize() { return this.isTube || this.def.cls === 'gl' ? this.def.mag : Math.round(this.def.mag * Weapon.mods.mag); }
  constructor(id = 'bolt', on = {}) { this.id = id; this.def = WEAPONS[id]; this.ammo = AMMO[this.def.ammo]; this.on = on; this.isBolt = this.def.mode === 'bolt'; this.isTube = this.def.cls === 'launcher'; this.sniper = this.def.cls === 'sniper'; this.auto = true; this.modes = this.def.mode === 'auto' && this.def.cls !== 'mg' ? ['auto', 'semi'] : [this.def.mode]; this.reset(); }
  reset() { this.state = 'ready'; this.t = 0; this.prev = 0; this.mag = this.isTube ? 0 : this.magSize - 1; this.chamber = 'live'; this.reserve = Math.ceil(this.def.reserve * (this.isBolt ? T.startReserveBolt : T.startReserve)); this.wantReload = false; this.magIn = true; this.lift = this.slide = this.charge = 0; this.needBolt = false; this.mode = this.modes[0]; this.cool = 0; this.pulse = 9; this.count = 0; }
  get rounds() { return this.mag + (this.chamber === 'live' ? 1 : 0); }
  get chambered() { return this.chamber === 'live'; }
  get busy() { return this.state !== 'ready'; }
  get interval() { return this.def.rpm ? 60 / this.def.rpm : this.def.cycle || 0.5; }
  toggleMode() { if (this.modes.length < 2) return false; this.mode = this.modes[(this.modes.indexOf(this.mode) + 1) % this.modes.length]; return true; }
  /** From an ammunition crate: the spare ammunition and what is in the gun, an empty one included. Busy hands finish first. */
  refill() { this.reserve = this.def.reserve; if (this.state === 'ready') { if (!this.isTube) this.mag = Math.max(this.mag, this.magSize - 1); this.chamber = 'live'; this.recock = false; } return true; }
  /** Is there anything a crate could put in? */
  get short() { return !this.full || (this.state === 'ready' && this.rounds < this.magSize); }
  get full() { return this.reserve >= this.def.reserve; }
  /** Trigger pulled. Returns 'fire', 'dry' or null (hands are busy or the action is still cycling). */
  trigger() {
    if (this.state !== 'ready' || this.cool > 1e-6) return null;
    if (this.chamber !== 'live') { this.on.dry?.(); if (this.isBolt && this.chamber === 'empty' && this.mag > 0) this.cycle(0.05); return 'dry'; }
    this.count++;
    if (this.isBolt) { this.chamber = 'spent'; this.state = 'fired'; this.t = 0; this.prev = 0; if (!this.auto) this.state = 'ready'; return 'fire'; }
    this.cool += this.interval; this.pulse = 0; if (this.isTube) { this.chamber = 'empty'; return 'fire'; }
    this.on.eject?.('spent'); if (this.mag > 0) { this.mag--; this.chamber = 'live'; } else this.chamber = 'empty'; return 'fire'; // self-loading
  }
  cycle(delay = 0) { if (this.state === 'ready' || this.state === 'fired') { this.state = 'bolt'; this.t = -delay; this.prev = -delay - 1e-6; } }
  /** A drum or a belt holds what it holds: no extra round in the chamber. */
  get cap() { return this.magSize - (this.chamber === 'live' && (this.def.cls === 'gl' || this.def.cls === 'mg') ? 1 : 0); }
  get canReload() { return this.reserve > 0 && (this.isTube ? this.chamber !== 'live' : this.mag < this.cap); }
  reload() {
    if (this.state === 'fired' || this.state === 'bolt') { this.wantReload = true; return false; }
    if (this.state !== 'ready' || !this.canReload) return false;
    this.state = 'reload'; this.t = 0; this.prev = -1e-6; this.wantReload = false; this.needBolt = this.chamber !== 'live'; this.on.reloadStart?.(); return true;
  }
  /** Drop whatever the hands were doing (weapon switched away). A magazine that was already out stays out until the next reload. */
  abort() { if (this.state === 'reload' || this.state === 'bolt' || this.state === 'fired') { const out = this.state === 'reload' && !this.magIn; if (this.state === 'fired' || (this.state === 'bolt' && this.chamber !== 'live' && this.t < B.eject)) this.chamber = this.chamber === 'spent' ? 'spent' : this.chamber; this.state = 'ready'; if (out) this.magIn = true; if (!this.isBolt && !this.isTube && this.chamber !== 'live' && this.mag > 0) { this.mag--; this.chamber = 'live'; } /* the magazine was in, only the handle was still to pull: the next shot must come */ } this.lift = this.slide = this.charge = 0; this.wantReload = false; if (this.isBolt && this.chamber === 'spent') this.recock = true; }
  get reloadTime() { return this.isBolt ? M.end + (this.needBolt ? B.end - B.reach * 0.5 : 0.12) : this.def.reload * (this.isTube ? R.end : this.needBolt ? F.end : F.warmEnd); }
  _x(t, f) { if (this.prev < t && this.t >= t) f(); }
  _load() { const pool = this.reserve + this.mag, n = Math.min(this.cap, pool); this.reserve = pool - n; this.mag = n; this.magIn = true; }
  _bolt(o) { // o = time offset of the bolt cycle inside the current state
    const on = this.on, x = (t, f) => this._x(o + t, f);
    x(B.reach, () => on.sound?.('boltUp')); x(B.lift, () => on.sound?.('boltBack'));
    x(B.eject, () => { if (this.chamber !== 'empty') on.eject?.(this.chamber); this.chamber = 'empty'; });
    x(B.hold, () => on.sound?.('boltForward')); x(B.fwd - 0.06, () => { if (this.mag > 0 && this.magIn) { this.mag--; this.chamber = 'live'; } }); x(B.fwd, () => on.sound?.('boltDown')); x(B.down, () => on.locked?.());
    const t = this.t - o; this.lift = smoothstep(B.reach, B.lift, t) * (1 - smoothstep(B.fwd, B.down, t)); this.slide = smoothstep(B.lift, B.back, t) * (1 - smoothstep(B.hold, B.fwd, t));
  }
  update(dt, held = false) {
    const dt0 = dt; if (this.state === 'reload') dt *= Weapon.mods.reload;
    if (this.cool > 0) this.cool = Math.max(held && this.mode === 'auto' ? -dt0 : 0, this.cool - dt0); this.pulse += dt0; const on = this.on;
    if (!this.isBolt && !this.isTube && this.state !== 'reload') { const locked = this.chamber === 'empty' && this.mag === 0 && this.id !== 'ak' && this.def.cls !== 'gl' ? 1 : 0, k = this.pulse < 0.07 ? Math.sin(Math.PI * Math.min(1, this.pulse / 0.07)) : 0; this.slide = Math.max(locked, k); }
    if (this.state === 'ready') { if (this.recock) { this.recock = false; this.cycle(0.05); } return; }
    this.prev = this.t; this.t += dt;
    if (this.state === 'fired') { if (this.t >= T.boltDelay) { const over = this.t - T.boltDelay; this.state = 'bolt'; this.t = over; this.prev = -1e-6; this._bolt(0); } return; }
    if (this.state === 'bolt') { this._bolt(0); if (this.t >= B.end) { this.state = 'ready'; this.lift = this.slide = 0; if (this.wantReload) this.reload(); } return; }
    if (this.state !== 'reload') return; const L = this.isBolt ? 1 : this.def.reload, K = this.isBolt ? M : this.isTube ? R : F, x = (t, f) => this._x(t * L, f);
    if (this.isTube) {
      x(K.pouch, () => on.rocketTaken?.()); x(K.slide, () => on.sound?.('magIn')); x(K.seat, () => { this.reserve--; this.chamber = 'live'; on.rocketSeated?.(); on.sound?.('tap'); });
    } else {
      x(K.reach, () => on.sound?.('magOut')); x(K.reach + 0.05 / L, () => { this.magIn = false; on.magOut?.(this.mag); }); x(K.stow, () => on.magStowed?.()); x(K.pouch, () => on.magTaken?.());
      x(K.seat, () => { on.sound?.('magIn'); this._load(); on.magSeated?.(); }); x(K.tap, () => on.sound?.('tap'));
      if (this.isBolt) { if (this.needBolt) this._bolt(M.end - B.reach * 0.5); }
      else if (this.needBolt) { x(K.grab, () => on.sound?.('chargeBack')); x(K.rel, () => { on.sound?.('chargeForward'); if (this.chamber === 'empty' && this.mag > 0) { this.mag--; this.chamber = 'live'; } }); const t = this.t / L; this.charge = smoothstep(K.grab, K.pull, t) * (1 - smoothstep(K.rel - 0.012, K.rel + 0.012, t)); this.slide = t < K.rel ? Math.max(this.charge, this.id === 'ak' ? 0 : 1) : 0; }
    }
    if (this.t >= this.reloadTime) { this.state = 'ready'; this.lift = this.slide = this.charge = 0; on.reloadEnd?.(); }
  }
}
