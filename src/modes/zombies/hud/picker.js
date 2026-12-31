// After every wave: three things to choose from, one to keep (core/perks.js). The clock of the break stands still until it is done.
import { FONT } from '../../../hud/font.js';
import { PERKS } from '../perks.js';
const CSS = `
#ui .pick{position:absolute;inset:0;z-index:5;pointer-events:auto;display:none;flex-direction:column;justify-content:center;align-items:center;gap:clamp(10px,2.6vh,26px);padding:max(10px,env(safe-area-inset-top)) calc(14px + env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) calc(14px + env(safe-area-inset-left));box-sizing:border-box;background:rgba(8,11,15,.62);color:#f4f8fb;font-family:${FONT};touch-action:manipulation;-webkit-tap-highlight-color:transparent}
#ui .pick.on{display:flex}
#ui .pick h2{margin:0;font-weight:400;font-size:clamp(17px,3.4vh,32px);letter-spacing:.14em;text-align:center}
#ui .pick .row{display:flex;gap:clamp(8px,1.6vw,20px);justify-content:center;width:min(860px,100%)}
#ui .pick button{font:inherit;color:inherit;flex:1 1 0;min-width:0;max-width:270px;background:rgba(18,24,31,.92);border:1.5px solid rgba(155,232,255,.34);border-radius:12px;padding:clamp(10px,2.4vh,24px) clamp(8px,1.4vw,20px);cursor:pointer;display:flex;flex-direction:column;align-items:center;gap:clamp(5px,1.2vh,12px);text-align:center;transition:transform .12s,border-color .12s,background .12s}
#ui .pick button.hot,#ui .pick button:active{border-color:#9be8ff;background:rgba(30,46,58,.96);transform:translateY(-3px)}
#ui .pick svg{width:clamp(38px,9.5vh,72px);height:clamp(38px,9.5vh,72px);fill:none;stroke:#9be8ff;stroke-width:1.5;stroke-linecap:round;stroke-linejoin:round}
#ui .pick b{font-weight:400;font-size:clamp(13px,2.4vh,21px);letter-spacing:.05em;text-transform:none;line-height:1.15}
#ui .pick small{font-size:clamp(11.5px,1.8vh,15px);letter-spacing:.02em;text-transform:none;line-height:1.3;color:rgba(244,248,251,.84)}
#ui .pick .lv{display:flex;gap:5px;margin-top:auto;padding-top:3px}#ui .pick .lv i{width:14px;height:4px;border-radius:2px;background:rgba(244,248,251,.24)}#ui .pick .lv i.y{background:#9be8ff}#ui .pick .lv i.n{background:#fff}
#ui.picking .tc,#ui.picking .wave,#ui.picking .say,#ui.picking .prompt{opacity:0!important;pointer-events:none!important}#ui.picking .tc *,#ui.picking .wave *{pointer-events:none!important}
@media (orientation:portrait) and (max-width:620px){#ui .pick .row{flex-direction:column;align-items:stretch;width:min(400px,100%)}#ui .pick button{max-width:none;display:grid;grid-template-columns:52px 1fr;column-gap:14px;row-gap:3px;text-align:left;justify-items:start;align-items:center;padding:14px 16px}#ui .pick svg{grid-row:1/4;width:46px;height:46px}#ui .pick .lv{margin:0}}
`;
export class Picker {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.hud = hud; this.open = false; this.wait = -1; this.off = ctx.params.get('auto') === '0' && ctx.params.get('perks') !== '1'; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, p, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; p?.append(e); return e; }; this.mk = mk;
    const r = (this.el = mk('div', 'pick', hud.root)); this.h = mk('h2', '', r, ''); this.row = mk('div', 'row', r); r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Choose one to keep'); r.addEventListener('pointerdown', () => { this.armed = true; }, true); r.addEventListener('click', (e) => { if (!this.armed) { e.stopPropagation(); e.preventDefault(); } }, true); for (const n of ['pointerdown', 'pointerup', 'pointermove', 'click']) r.addEventListener(n, (e) => e.stopPropagation());
    const E = ctx.events; E.on('wave:clear', (e) => { if (!hud.victory?.due(e.n, () => this.begin(0.25))) this.begin(1.7); }); for (const n of ['mission:reset', 'player:down']) E.on(n, () => { this.wait = -1; ctx.waves.hold = false; this.close(); });
    const on = (n, f) => addEventListener(n, (e) => { if (!this.open || hud.overlay?.open) return; if (f(e) !== false) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true, passive: false }), step = (d) => { this.hot = (this.hot + d + this.L.length) % this.L.length; ctx.audio?.ui?.('uiTap', 0.6); this.paint(); }; this.mx = 0;
    on('keydown', (e) => { const k = e.code, n = /^(?:Digit|Numpad)([1-3])$/.exec(k); if (k === 'Escape') return false; if (n && n[1] <= this.L.length) this.take(n[1] - 1); else if (k === 'ArrowRight' || k === 'KeyD') step(1); else if (k === 'ArrowLeft' || k === 'KeyA') step(-1); else if ((k === 'Enter' || k === 'Space') && !e.repeat) this.take(this.hot); });
    on('mousemove', (e) => { if (!document.pointerLockElement && !ctx.input.locked) return false; this.mx += e.movementX; if (Math.abs(this.mx) > 70) { step(Math.sign(this.mx)); this.mx = 0; } }); on('mousedown', (e) => { if (!document.pointerLockElement) return false; if (e.button === 0) this.take(this.hot); });
  }
  begin(sec) { if (this.off) return; this.ctx.waves.hold = true; this.wait = sec; }
  show() {
    const { ctx, mk } = this, L = (this.L = ctx.perks.offer(3)); if (!L.length || ctx.player.dead) { ctx.waves.hold = false; return; } this.open = true; this.armed = false; this.hot = Math.min(1, L.length - 1); this.hud.guns?.close(); this.hud.touch?.release?.(); ctx.input.buttons.clear(); this.h.textContent = 'Choose one to keep'; this.row.textContent = '';
    this.b = L.map((k, i) => { const p = PERKS[k], n = ctx.perks.have[k] || 0, b = mk('button', '', this.row); b.type = 'button'; b.innerHTML = `<svg viewBox="0 0 24 24"><path d="${p.icon}"/></svg>`; mk('b', '', b, p.name); mk('small', '', b, p.text); const lv = mk('div', 'lv', b); if (p.max > 1) for (let q = 0; q < p.max; q++) mk('i', q < n ? 'y' : q === n ? 'n' : '', lv); b.addEventListener('click', () => this.take(i)); return b; }); this.el.classList.add('on'); this.hud.root.classList.add('picking'); ctx.audio?.ui?.('uiOpen'); this.paint();
  }
  paint() { const T = this.hud.touch?.on; this.b.forEach((b, i) => b.classList.toggle('hot', !T && i === this.hot)); }
  take(i) { const k = this.L[i]; if (!this.open || !k) return; this.close(); this.ctx.perks.take(k); this.ctx.audio?.ui?.('uiPick', 1); this.hud.score.say(PERKS[k].name, PERKS[k].text, 'good', 2.2); }
  close() { if (!this.open) return; this.open = false; this.ctx.waves.hold = false; this.el.classList.remove('on'); this.hud.root.classList.remove('picking'); const I = this.ctx.input; I.endFrame(); I.keys.clear(); I.buttons.clear(); document.activeElement?.blur?.(); }
  update(dt) { if (this.wait > 0 && (this.wait -= dt) <= 0) this.show(); }
}
