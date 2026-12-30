// One of them has got hold of you. You cannot walk, turn or shoot; it bites until you tear loose (tap, click or any key, quickly) or it is killed.
import { angDiff } from '../../../player/controller.js';
import { damp } from '../../../core/noise.js';
export class Hold {
  constructor(ctx, p) { this.ctx = ctx; this.p = p; this.by = null; this.k = 0; this.t = 0; this.rest = 0; const m = () => this.mash(); addEventListener('pointerdown', m, true); addEventListener('keydown', (e) => { if (!e.repeat) m(); }, true); for (const n of ['mission:reset', 'wave:start', 'player:down']) ctx.events.on(n, () => { this.end(); this.rest = 0; }); }
  get ready() { const p = this.p; return !this.by && this.rest <= 0 && !p.dead && !p.vaulting && p.stance !== 'prone' && p.grounded !== false; }
  start(f) { if (!this.ready || !f.alive) return false; this.by = f; this.k = 0; this.t = 0; this.bite = 0.35; if (!f.puppet) { f.mode = 'hold'; f.path = null; f.acting = 0; f.direct = false; } this.ctx.combat?.lower?.(); this.p.camera.shake = Math.max(this.p.camera.shake, 0.7); this.ctx.enemies.say(f, 'zSnarl', 0, 1.2); this.ctx.events.emit('player:held', { on: true, by: f }); return true; }
  mash() { if (!this.by || this.ctx.paused || this.t < 0.12) return; this.k += 0.135 * (1 + 0.5 * this.ctx.perks.v.shove); this.p.camera.shake = Math.max(this.p.camera.shake, 0.34); if (this.k >= 1) this.free(); }
  /** Torn loose: it reels, and with it whoever stands close. */
  free() { const f = this.by, P = this.p, k = this.ctx.perks.v.shove; this.end(); this.rest = 4; this.push(k ? 3.4 : 1.7, !!k, f); this.ctx.audio?.play?.('cloth', { pos: P.pos.clone(), gain: 1.2 }); }
  push(r, floor, first, P = this.p) { if (this.ctx.duo?.guest && this.ctx.duo.up) { this.ctx.duo.say('G', r, floor ? 1 : 0, first ? first.id : -1); return; } for (const f of this.ctx.enemies.list) { if (!f.alive || f.kind === 'brute') continue; const d = f.pos.clone().sub(P.pos).setY(0), l = d.length(); if (f !== first && l > r) continue; d.normalize(); if (floor && !f.crawl) f._knock({ bl: { center: P.pos.clone().setY(P.pos.y + 0.5), radius: 5, strength: 5 } }); else { f.vel.copy(d).multiplyScalar(3.2); f.busy = 0; f.reel = f.t + 0.35; f.cool = 1.3; f.animator.play('hit', { bone: 'upperChest', part: 'torso', dir: d, force: 1.2 }); } } }
  end() { const f = this.by; if (!f) return; this.by = null; if (f.puppet) this.ctx.duo.say('o'); else if (f.mode === 'hold') { f.mode = 'hunt'; f.state = 'hunting'; f.cool = 1.2; f.pathT = 0; } this.ctx.events.emit('player:held', { on: false }); }
  update(dt) {
    const p = this.p, f = this.by; if (this.rest > 0) this.rest -= dt; if (!f) return; if (!f.alive || (!f.puppet && f.mode !== 'hold') || p.dead) { this.end(); this.rest = 2; return; } this.t += dt; this.k = Math.max(0, this.k - 0.16 * dt);
    const dx = f.pos.x - p.pos.x, dz = f.pos.z - p.pos.z, to = Math.atan2(dx, dz), c = p.controller; p.yaw += angDiff(to - 1.05 * (p.camera.side || 1), p.yaw) * (1 - Math.exp(-6 * dt)); /* seen from the side, so that you see its face */ c.bodyYaw += angDiff(to, c.bodyYaw) * (1 - Math.exp(-9 * dt)); p.bodyYaw = c.bodyYaw; p.pitch = damp(p.pitch, -0.06, 5, dt); p.vel.x *= Math.exp(-14 * dt); p.vel.z *= Math.exp(-14 * dt);
    if ((this.bite -= dt) <= 0) { this.bite = 0.85; f.animator.play('zBite', { dur: 0.95 }); f.dir.later(0.32, () => { if (this.by !== f || p.dead) return; f.chew(); }); }
  }
}
