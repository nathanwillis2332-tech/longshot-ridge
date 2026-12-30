// Holds the frame rate. Order of sacrifice: hidden costs first (far shadows refresh less often, contact shading, far detail),
// then resolution, and resolution never below the floor in settings.minPx, so the picture stays readable. Runs only in the live loop.
export class DynRes {
  constructor(ctx) { this.ctx = ctx; ctx.resScale = 1; ctx.shed = 0; this.n = this.s = 0; this.wait = 3; this.good = 0; this.fps = 0; this.steps = 0; this.lift = 0; this.block = 0; this.hold = 30; this.stuck = 0; }
  floor() { const p = this.ctx.pipeline; return p ? p.floorScale : 0.75; }
  apply(k) { this.ctx.resScale = k; this.ctx.pipeline?.resize(innerWidth, innerHeight); this.steps++; this.wait = 1; }
  /** dtMs = time between displayed frames */
  frame(dtMs) {
    if (dtMs > 400 || document.hidden) { this.n = this.s = 0; if (document.hidden) this.stuck = 0; else if (++this.stuck >= 3) { this.stuck = 0; this.ctx.shed = 3; this.good = this.lift = 0; if (this.ctx.resScale > this.floor() + 0.01) this.apply(this.floor()); } return; } /* one long stop is a hiccup; three in a row mean the picture is far too heavy: everything off at once */ this.stuck = 0;
    this.s += dtMs; this.n++; if (this.s < 1000) return; const avg = this.s / this.n; this.s = this.n = 0; this.fps = 1000 / avg; if (this.block > 0) this.block--; if (this.wait > 0) { this.wait--; return; }
    const { ctx } = this, c = ctx.resScale, fl = this.floor(), mid = Math.max(fl, 0.80);
    if (avg > 18.9) {
      this.good = 0; if (this.lift) { this.block = this.hold = Math.min(900, this.hold * 2); this.lift = 0; } // the last step up was too much: leave it alone for a while
      if (ctx.shed < 1) { ctx.shed = 1; this.wait = 1; }
      else if (c > mid + 0.01) this.apply(Math.max(mid, c * Math.max(0.85, Math.sqrt(16.6 / avg))));
      else if (avg > 21 && ctx.shed < 2) { ctx.shed = 2; this.wait = 1; }
      else if (avg > 25 && c > fl + 0.01) this.apply(Math.max(fl, c * Math.max(0.82, Math.sqrt(20 / avg)))); // under 40 fps only
      else if (avg > 25 && ctx.shed < 3) { ctx.shed = 3; this.wait = 1; }
    } else { if (this.lift && ++this.lift > 4) this.lift = 0; if (avg < 17.4 && !this.block && ++this.good >= 8) { this.good = 0; if (c < 1) { this.apply(Math.min(1, c * 1.15)); this.lift = 1; } else if (ctx.shed > 0) { ctx.shed--; this.lift = 1; } } }
  }
  /** one line for the pause sheet */
  text() { const p = this.ctx.pipeline; return `${Math.round(this.fps) || '-'} fps, ${p?.size.x} x ${p?.size.y}`; }
}
