// E: ammunition crates, guns on the ground, field dressings. Finds the nearest useful thing and says what E would do.
import { WEAPONS } from '../core/ammo.js';
const R = 2.1;
export class Interact {
  constructor(ctx, combat) { this.ctx = ctx; this.c = combat; this.t = 0; this.item = null; this.text = ''; }
  _kind(it) { const k = it.kind || it.type || (it.weapon ? 'weapon' : 'cache'); return /weapon|gun/.test(k) ? 'weapon' : 'cache'; }
  _find() {
    const { ctx, c } = this, P = ctx.player, H = P.healthSys, A = c.arsenal; this.item = null; this.text = ''; if (H?.near) { this.item = { dressing: true }; this.text = 'Field dressing'; return; } const L = ctx.items; if (!L?.nearest) return; const it = L.nearest(P.pos, R); if (!it) return;
    if (this._kind(it) === 'weapon') { const id = it.weapon || it.id; if (!WEAPONS[id]) return; if (A.own(id).full) return; this.item = it; this.text = `${WEAPONS[id].name} ammo`; } else { this.item = it; this.text = A.needsAmmo ? 'Ammo' : ''; if (!A.needsAmmo) this.item = null; }
  }
  update(dt, live) { this.t -= dt; if (!live) { this.item = null; this.text = ''; return; } if (this.t <= 0) { this.t = 0.1; this._find(); } if (this.item && this.ctx.input.hit('KeyE')) this.use(); }
  use() {
    const { ctx, c } = this, it = this.item, A = c.arsenal, P = ctx.player, pos = P.pos.clone(); if (!it || c.grenadier.busy) return false; this.item = null; this.t = 0.25; if (it.dressing) return P.healthSys.use();
    if (this._kind(it) === 'weapon') { const id = it.weapon || it.id, r = A.give(id, it.rounds); if (!r.ok) return false; ctx.items.take?.(it); if (r.dropped) { const f = { x: pos.x + Math.sin(P.bodyYaw) * 0.55, y: pos.y, z: pos.z + Math.cos(P.bodyYaw) * 0.55 }; ctx.items.drop?.({ weapon: r.dropped, id: r.dropped, pos: f, yaw: P.bodyYaw, rounds: r.old ? r.old.reserve + r.old.rounds : 0 }); } ctx.audio?.play?.(r.ammo ? 'ammoRefill' : 'weaponSwap', { pos, gain: 0.9 }); ctx.events.emit('player:pickup', { weapon: id, dropped: r.dropped }); return true; }
    if (!A.refill()) return false; ctx.items.openCache?.(it); ctx.audio?.play?.('cacheOpen', { pos, gain: 0.8 }); ctx.audio?.play?.('ammoRefill', { pos, gain: 0.8, delay: 0.35 }); ctx.events.emit('player:ammo', { cache: it.id }); return true;
  }
}
