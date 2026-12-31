// After the last wave made by hand: "You held the night", what he did, and the choice to go on without end or to stop while he is ahead. The clock of the break stands still until he has decided.
// Keep going leads on to the upgrade and the break as after any wave, Finish to the page of a won run. With two players the host decides; the guest sees the card (events night:on and night:won, zombies/duo.js).
import { FONT } from '../../../hud/font.js';
import { clock, big } from '../../../hud/summary.js';
const CSS = `
#ui .night{position:absolute;inset:0;z-index:5;pointer-events:auto;display:none;flex-direction:column;justify-content:center;align-items:center;gap:clamp(12px,4.4vh,40px);padding:max(10px,env(safe-area-inset-top)) calc(18px + env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) calc(18px + env(safe-area-inset-left));box-sizing:border-box;background:radial-gradient(ellipse 90% 80% at 50% 46%,rgba(8,11,15,.80),rgba(8,11,15,.62));color:#f4f8fb;font-family:${FONT};text-transform:none;text-align:center;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#ui .night.on{display:flex;animation:nightin .7s ease-out}@keyframes nightin{from{opacity:0}}
#ui .night h2{margin:0;font-weight:400;font-size:clamp(27px,7.4vh,68px);line-height:1.08;letter-spacing:.12em;text-indent:.12em;text-transform:uppercase}
#ui .night p{margin:.5em 0 0;font-size:clamp(12.5px,2.1vh,19px);letter-spacing:.06em;color:rgba(244,248,251,.78)}
#ui .night ul{list-style:none;margin:0;padding:0;display:flex;justify-content:center;gap:clamp(22px,4.6vw,66px)}
#ui .night li b{display:block;font-weight:400;font-size:clamp(23px,5vh,44px);line-height:1.1;letter-spacing:.03em;font-variant-numeric:tabular-nums}#ui .night li span{display:block;margin-top:.35em;font-size:clamp(11.5px,1.8vh,16px);letter-spacing:.05em;color:rgba(244,248,251,.7)}
#ui .night .act{display:flex;gap:clamp(10px,1.6vw,18px);justify-content:center}
#ui .night button{font:inherit;color:inherit;min-width:min(230px,42vw);min-height:clamp(50px,8.4vh,66px);padding:0 1.5em;font-size:clamp(14px,2.3vh,20px);letter-spacing:.05em;background:rgba(18,24,31,.92);border:1.5px solid rgba(155,232,255,.34);border-radius:12px;cursor:pointer;transition:border-color .12s,background .12s}
#ui .night button small{font-size:.86em;color:rgba(244,248,251,.7)}#ui .night button.hot,#ui .night button:active{border-color:#9be8ff;background:rgba(30,46,58,.96)}
#ui .night .keys{margin:0;font-size:clamp(11.5px,1.7vh,15px);color:rgba(244,248,251,.62)}#ui .night .foot{display:grid;gap:clamp(8px,1.8vh,16px);justify-items:center}
#ui.picking .count,#ui.picking .gun,#ui.picking .hp,#ui.nighted .pts,#ui.nighted canvas.cmp,#ui.nighted .pops,#ui.nighted .runs{opacity:0!important}
@media (orientation:portrait) and (max-width:620px){#ui .night{gap:clamp(20px,5vh,44px)}#ui .night h2{font-size:clamp(27px,8.6vw,40px)}#ui .night ul{display:grid;grid-template-columns:1fr 1fr 1fr;gap:clamp(18px,3.6vh,32px) 8px;width:min(360px,100%)}#ui .night li:nth-child(1){grid-column:1/4}#ui .night li:nth-child(1) b{font-size:clamp(40px,12vw,58px)}#ui .night li:nth-child(5){grid-column:1/4;grid-row:3}#ui .night .foot{width:min(360px,100%)}#ui .night .act{flex-direction:column;width:100%}#ui .night button{min-width:0;width:100%}}
`;
const SURE = 0.8;   // seconds in which the last shots of the wave cannot press anything
export class Victory {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.hud = hud; this.open = false; this.wait = -1; this.off = ctx.params.get('auto') === '0' && ctx.params.get('perks') !== '1'; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, p, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; p?.append(e); return e; }; this.mk = mk;
    const r = (this.el = mk('div', 'night', hud.root)), head = mk('div', '', r); this.h = mk('h2', '', head, 'You held the night'); this.p = mk('p', '', head); this.list = mk('ul', '', r); const foot = mk('div', 'foot', r); this.act = mk('div', 'act', foot); this.b = [mk('button', '', this.act, 'Keep going'), mk('button', '', this.act, 'Finish')]; mk('small', '', this.b[0], ', endless'); this.keys = mk('p', 'keys', foot); r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'You held the night');
    this.b.forEach((b, i) => { b.type = 'button'; b.addEventListener('click', () => this.choose(i)); }); r.addEventListener('pointerdown', () => { this.armed = true; }, true); r.addEventListener('click', (e) => { if (!this.armed) { e.stopPropagation(); e.preventDefault(); } }, true); for (const n of ['pointerdown', 'pointerup', 'pointermove', 'click']) r.addEventListener(n, (e) => e.stopPropagation());
    const E = ctx.events; E.on('mission:reset', () => this._drop()); E.on('player:down', () => { if (ctx.duo?.live) { if (this.open) { this._close(); this.wait = 0.5; } } else this._drop(); }); E.on('night:on', () => { if (ctx.duo?.guest) this.go(); }); E.on('night:won', () => { if (ctx.duo?.guest) this.finish(); });
    const on = (n, f) => addEventListener(n, (e) => { if (!this.open || hud.overlay?.open) return; if (f(e) !== false) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true, passive: false }); this.mx = 0;
    on('keydown', (e) => { const k = e.code; if (k === 'Escape') return false; if (e.repeat) return; if (['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'KeyA', 'KeyD'].includes(k)) this._turn(); else if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') this.choose(this.hot); else if (k === 'KeyF') this.choose(1); });
    on('mousemove', (e) => { if (!document.pointerLockElement && !ctx.input.locked) return false; this.mx += e.movementX; if (Math.abs(this.mx) > 90) { if ((this.mx > 0) !== !!this.hot) this._turn(); this.mx = 0; } }); on('mousedown', (e) => { if (!document.pointerLockElement) return false; if (e.button === 0) this.choose(this.hot); });
  }
  /** The wave that is just over was the last one made by hand: true, and then() goes on where the card leaves off. */
  due(n, then) { if (this.off || n !== this.ctx.waves.made) return false; this.then = then; this.ctx.waves.hold = true; this.wait = 1.7; return true; }
  _turn() { this.hot = this.hot ? 0 : 1; this.ctx.audio?.ui?.('uiTap', 0.6); this._paint(); }
  _paint() { const T = this.hud.touch?.on || this.guest; this.b.forEach((b, i) => b.classList.toggle('hot', !T && i === this.hot)); }
  show() {
    const { ctx, hud, mk } = this, S = ctx.score, s = hud.sum.s, T = hud.touch?.on; this.guest = !!ctx.duo?.guest; this.open = true; this.armed = false; this.age = 0; this.hot = 0; hud.guns?.close(); hud.touch?.release?.(); ctx.input.buttons.clear(); ctx.input.keys.clear();
    this.p.textContent = 'Ten waves, and you are still standing'; this.list.textContent = ''; for (const [n, v] of [['Kills', big(s.down)], ['Head shots', big(S.heads)], ['Best streak', big(S.top)], ['Time', clock(s.time)], ['Points', big(S.points)]]) { const l = mk('li', '', this.list); mk('b', '', l, v); mk('span', '', l, n); }
    this.act.style.display = this.guest ? 'none' : ''; this.keys.textContent = this.guest ? `${ctx.duo.mateAt(0)?.name || 'Your friend'} decides whether you go on` : 'Enter keeps going, F finishes'; this.keys.style.display = this.guest || !T ? '' : 'none'; this._paint(); this.el.classList.add('on'); hud.root.classList.add('picking', 'nighted'); ctx.audio?.ui?.('missionClear', 0.6);
  }
  choose(i) { if (!this.open || this.guest || this.age < SURE) return; this.ctx.audio?.ui?.('uiPick', 1); this.ctx.events.emit(i ? 'night:won' : 'night:on', {}); if (i) this.finish(); else this.go(); }
  /** On without end: first the upgrade, then the rest of the break. */
  go() { this._drop(); this.then?.(); }
  /** It counts as won. */
  finish() { this._drop(); if (!this.ctx.waves.finish()) return; this.hud.sum.won(); }
  _drop() { this.wait = -1; this.ctx.waves.hold = false; this._close(); }
  _close() { if (!this.open) return; this.open = false; this.el.classList.remove('on'); this.hud.root.classList.remove('picking', 'nighted'); const I = this.ctx.input; I.endFrame(); I.keys.clear(); I.buttons.clear(); document.activeElement?.blur?.(); }
  update(dt) { if (this.open || this.wait > 0) this.ctx.waves.hold = true; /* also when the host has fallen and is not up again yet */ if (this.open) { this.age += dt; return; } if (this.wait > 0 && !this.ctx.player.dead && (this.wait -= dt) <= 0) this.show(); }
}
