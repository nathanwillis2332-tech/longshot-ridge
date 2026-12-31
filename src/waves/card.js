// Between two waves: what is over, what is coming, how long is left, and a way not to wait. At the start of one: its number. Also the short dip to black that hides the clearing up.
import { FONT } from '../hud/font.js';
import { press } from '../hud/tap.js';
const CSS = `
#ui .wave{position:absolute;left:0;right:0;top:calc(max(8px,1.6vh) + 64px + env(safe-area-inset-top));display:flex;flex-direction:column;align-items:center;gap:5px;font-family:${FONT};color:rgba(255,251,243,.96);text-shadow:0 0 .35em rgba(42,28,14,.75),0 .06em .14em rgba(30,18,8,.7);text-align:center;opacity:0;visibility:hidden;transition:opacity .35s,visibility .35s;pointer-events:none}
#ui .wave.on{opacity:1;visibility:visible}
#ui .wave h2{margin:0;font-weight:400;font-size:clamp(21px,4.2vh,40px);line-height:1.1;letter-spacing:.2em;text-indent:.2em}
#ui .wave p{margin:0;font-size:clamp(12.5px,2vh,19px);line-height:1.35;letter-spacing:.07em;text-transform:none;max-width:min(32em,84vw)}
#ui .wave button{font:inherit;font-size:clamp(12.5px,1.9vh,17px);letter-spacing:.08em;text-transform:none;color:#fff;background:rgba(12,14,17,.55);border:1px solid rgba(244,246,248,.6);border-radius:99px;min-height:44px;padding:0 1.6em;margin-top:6px;pointer-events:auto;cursor:pointer;touch-action:manipulation;display:none}
#ui .wave.wait button{display:block}
#ui .wave.side{right:52%;left:calc(4vw + env(safe-area-inset-left));top:22%;align-items:flex-start;text-align:left}@media (orientation:landscape){#ui.touchui .wave.side{left:calc(182px + env(safe-area-inset-left))}}
#ui .wave.side p{display:none}#ui .wave.side h2{font-size:clamp(15px,2.6vh,24px);text-indent:0}
#ui.sheeted .wave,#ui.summed .wave{opacity:0!important;visibility:hidden}
#ui .dip{position:absolute;inset:0;background:#050403;opacity:0;display:none}
`;
export class WaveCard {
  /** words: { clear(W, card), next(W): [heading, line], label(W, n) } */
  constructor(ctx, combat, hud, words) {
    this.words = words;
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p.append(e); return e; };
    this.dip = mk('div', 'dip', hud.root); this.el = mk('div', 'wave', hud.root); this.h = mk('h2', '', this.el); this.p = mk('p', '', this.el); this.b = mk('button', '', this.el); this.b.type = 'button'; this.showT = 0; this.text = {};
    for (const n of ['pointerdown', 'mousedown', 'touchstart']) this.b.addEventListener(n, (e) => e.stopPropagation()); press(this.b, () => ctx.waves.skip());
    const E = ctx.events; E.on('wave:start', () => this.open()); E.on('wave:clear', () => { this.fled = 0; }); E.on('mission:reset', () => this.open()); E.on('wave:fled', (e) => { this.fled = e.n; }); this.open();
  }
  open() { this.showT = 4.5; this.fled = 0; }
  _put(e, t) { if (this.text[e] !== t) { this.text[e] = t; this[e].textContent = t; } }
  update(dt, hide) {
    const { ctx, c } = this, W = ctx.waves, P = ctx.player, T = this.hud.touch.on; const k = Math.min(1, W.dip); if (k !== this.k) { this.k = k; this.dip.style.display = k > 0 ? 'block' : 'none'; this.dip.style.opacity = k; }
    const wait = W.phase === 'break'; if (!wait && this.showT > 0) this.showT -= dt; const on = !hide && !P?.dead && (wait || (W.phase === 'fight' && this.showT > 0)), side = c.view.k > 0.5;
    if (on) {
      if (wait) { this._put('h', `Wave ${W.n} clear`); const D = ctx.duo?.up ? ctx.duo.team : null, sec = Math.max(0, Math.ceil(W.t)), key = !T && document.pointerLockElement; this._put('p', this.words.clear(W, this) + (D?.wish?.what === 'skip' ? `. ${D.wish.m?.name || 'Your friend'} is ready` : '')); this._put('b', ctx.duo?.guest && D ? (D.asked === 'skip' ? `${ctx.duo.mateAt(0)?.name || 'Your friend'} starts it, ${sec}` : `${key ? 'Enter: say' : 'Say'} you are ready, ${sec}`) : `${key ? 'Enter starts it now' : 'Start now'}, ${sec}`); }
      else { const [h, p] = this.words.next(W); this._put('h', h); this._put('p', p); }
    }
    if (on !== this.on) { this.on = on; this.el.classList.toggle('on', on); } if (wait !== this.w) { this.w = wait; this.el.classList.toggle('wait', wait); } if (side !== this.side) { this.side = side; this.el.classList.toggle('side', side); }
  }
}
