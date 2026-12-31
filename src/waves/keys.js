// The keys of a mode with waves: Enter goes on, N starts from the first wave, and the seconds of the break tick at the foot of the screen.
export class WaveKeys {
  constructor(ctx, hud) { this.ctx = ctx; this.hud = hud; this.sec = -1; }
  update(I) {
    const { hud } = this, WV = this.ctx.waves; if (I.hit('Enter') || I.hit('NumpadEnter')) { if (hud.sum.open) hud.sum.again.onclick(); else if (WV.phase === 'break') WV.skip(); } else if (hud.sum.open && hud.sum.lost && I.hit('KeyN')) hud.restart(1);
    if (WV.phase === 'break' && !hud.pending) { const s = Math.ceil(WV.t); if (s !== this.sec) { this.sec = s; hud.set(0, true); } } else this.sec = -1;
  }
}
/** Before the new ones come: nothing may still be in the air for them. */
export function freshWave(ctx, combat, hud) { for (const m of [hud.marks, hud.compass]) m.reset(); hud.guide.idle = hud.guide.hintT = hud.guide.noteT = 0; hud.set(ctx.enemies?.remaining ?? 0, true); combat.bullets?.clear(); combat.explosives?.clear(); hud.checkT = 0; }
