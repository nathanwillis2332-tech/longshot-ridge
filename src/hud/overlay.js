// Start and pause sheet. The paused scene stays visible behind it.
import { FONT } from './font.js';
const CSS = `
#ui .sheet{position:absolute;inset:0;pointer-events:auto;color:#fbf6ec;font-family:${FONT};cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;padding:clamp(20px,6.2vh,76px) clamp(20px,5.4vw,104px);box-sizing:border-box;background:linear-gradient(0deg,rgba(17,13,10,.62) 0,rgba(17,13,10,0) 46%),linear-gradient(90deg,rgba(17,13,10,.80) 0,rgba(17,13,10,.52) 38%,rgba(17,13,10,.12) 72%,rgba(17,13,10,.2) 100%);transition:opacity .35s;overflow:auto;-webkit-tap-highlight-color:transparent}
#ui .sheet.off{opacity:0;pointer-events:none}
#ui .sheet h1{font-weight:400;font-size:clamp(30px,7.4vh,84px);line-height:.98;letter-spacing:.13em;margin:0;text-shadow:0 2px 30px rgba(20,12,5,.45)}
#ui .sheet .go{margin-top:clamp(14px,3.2vh,34px);font-size:clamp(13px,2.05vh,22px);letter-spacing:.24em;background:none;border:0;color:inherit;font-family:inherit;text-transform:inherit;padding:10px 0;cursor:pointer;display:block;text-align:left}
#ui .sheet .go i{display:inline-block;width:2.4em;height:1px;background:currentColor;vertical-align:.32em;margin-right:1em;transition:width .25s}
#ui .sheet:hover .go i{width:3.6em}
#ui .sheet .low{display:flex;gap:clamp(24px,6vw,110px);align-items:flex-end;flex-wrap:wrap}
#ui .sheet dl{margin:0;display:grid;grid-template-columns:auto auto;gap:.66em 2.2em;font-size:clamp(12px,1.72vh,18px);letter-spacing:.13em;line-height:1}
#ui .sheet dt{color:rgba(251,246,236,.98)}#ui .sheet dd{margin:0;color:rgba(251,246,236,.74)}
#ui .sheet .opt{font-size:clamp(12px,1.72vh,18px);letter-spacing:.13em;cursor:default;min-width:15em;margin-left:auto}
#ui .sheet .opt>div{margin-top:1.7em}#ui .sheet .opt span{display:block;color:rgba(251,246,236,.74);margin-bottom:.9em}
#ui .sheet .opt button{font:inherit;letter-spacing:inherit;text-transform:inherit;color:rgba(251,246,236,.74);background:none;border:0;border-bottom:1px solid transparent;padding:.55em 0 .5em;margin-right:1.7em;cursor:pointer}
#ui .sheet .opt button:hover{color:#fff}#ui .sheet .opt button[aria-pressed=true]{color:#fff;border-color:#fff}
#ui .sheet .perf{color:rgba(251,246,236,.74)}
#ui .sheet button:focus-visible,#ui .sheet input:focus-visible{outline:1px solid #fff;outline-offset:5px}
#ui .sheet input[type=range]{-webkit-appearance:none;appearance:none;width:15em;height:22px;background:linear-gradient(#fbf6ec,#fbf6ec) center/100% 1px no-repeat;margin:0;cursor:pointer}
#ui .sheet input::-webkit-slider-thumb{-webkit-appearance:none;width:3px;height:18px;background:#fff}#ui .sheet input::-moz-range-thumb{width:3px;height:18px;background:#fff;border:0;border-radius:0}
@media (max-width:720px),(max-height:520px){#ui .sheet dl.keys{display:none}#ui .sheet .opt{margin-left:0}}
#ui.sheeted .count,#ui.sheeted canvas,#ui.sheeted .hp,#ui.sheeted .gun,#ui.sheeted .prompt,#ui.sheeted .dot,#ui.sheeted .tc{opacity:0!important}
#ui.sheeted .tc{pointer-events:none}
`;
const KEYS = [['W A S D', 'Move'], ['Shift', 'Sprint, or hold breath in the scope'], ['Space', 'Hop, climb over low walls'], ['X', 'Crouch'], ['C', 'Go prone, stand up'], ['Right mouse', 'Scope or sights'], ['Left mouse', 'Fire'], ['F', 'Shoulder without the sight'], ['Tab', 'Choose a gun'], ['1 to 7', 'Gun by number, or the wheel'], ['Wheel', 'Scope zoom'], ['Q  E', 'Scope elevation down, up'], ['R', 'Reload'], ['B', 'Auto or single shots'], ['G', 'Grenade, hold for distance'], ['E', 'Pick up, refill, patch up'], ['Enter', 'Restart mission'], ['Esc', 'Pause']];
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export class Overlay {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.hud = hud; const q = ctx.params, s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s);
    let sens = 1; try { sens = +(localStorage.getItem('lr.sens') || 1) || 1; } catch {} ctx.player.hands.lookScale = sens; this.started = false; this.open = false;
    const r = (this.el = el('div', 'sheet off')); const top = el('div'); top.append((this.title = el('h1', '', 'Longshot Ridge')), (this.go = el('button', 'go'))); this.go.type = 'button'; this.go.append(el('i'), (this.goText = document.createTextNode('Click to begin')));
    const low = el('div', 'low'), dl = el('dl', 'keys'); for (const [k, v] of KEYS) dl.append(el('dt', '', k), el('dd', '', v)); const opt = el('div', 'opt');
    this.sensRow = el('div'); const lab = el('span', '', ctx.hud?.touch?.on || matchMedia('(pointer: coarse)').matches ? 'Look sensitivity' : 'Mouse sensitivity'), inp = el('input'); inp.type = 'range'; inp.min = 0.25; inp.max = 3; inp.step = 0.05; inp.value = sens; inp.setAttribute('aria-label', 'Mouse sensitivity'); inp.oninput = () => { ctx.player.hands.lookScale = +inp.value; try { localStorage.setItem('lr.sens', inp.value); } catch {} }; this.sensRow.append(lab, inp);
    const ah = el('div'); ah.append(el('span', '', 'Aim help')); for (const [k, v] of [['on', true], ['off', false]]) { const b = el('button', '', k); b.type = 'button'; b.setAttribute('aria-pressed', String(combat.help.on === v)); b.onclick = () => { combat.help.set(v); for (const x of ah.querySelectorAll('button')) x.setAttribute('aria-pressed', String(x === b)); }; ah.append(b); } this.aimRow = ah;
    const sn = el('div'), st = el('button', '', 'test sound'), sl = el('span', '', 'Sound'); st.type = 'button'; st.onclick = async () => { sl.textContent = 'Listen'; sl.textContent = (await ctx.audio?.test?.()) || 'No sound engine'; }; sn.append(sl, st); this.ver = el('div', 'perf', 'Version 10'); 
    const gr = el('div'); gr.append((this.gl = el('span', '', 'Graphics'))); for (const k of ['high', 'medium', 'low']) { const b = el('button', '', k); b.type = 'button'; b.setAttribute('aria-pressed', String(ctx.settings.quality === k)); b.onclick = () => { if (ctx.settings.quality === k) return; try { localStorage.setItem('lr.quality', k); } catch {} const u = new URL(location.href); u.searchParams.delete('q'); this.gl.textContent = 'Loading'; location.href = u.href; }; gr.append(b); }
    this.perf = el('div', 'perf'); opt.append(this.sensRow, ah, sn, gr, this.perf, this.ver); opt.addEventListener('click', (e) => e.stopPropagation()); low.append(dl, opt); r.append(top, low); hud.root.append(r); r.addEventListener('click', () => { if (performance.now() - (this.at || -1e4) > 350) this.begin(); });
    addEventListener('keydown', (e) => { if (!this.open) return; if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { if (this.started) hud.restart(); this.begin(); } });
    document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === ctx.canvas; if (on) { this.locked = true; if (this.open) this.hide(); } else if (this.locked) { this.locked = false; if (this.started && !this.soft) this.show(true); } });
    ctx.canvas.addEventListener('mousedown', () => { if (this.started && !this.open && !this.soft && !hud.touch.on && document.pointerLockElement !== ctx.canvas) ctx.input.lock(); });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.soft && this.started && !this.open) this.show(true); });
    const skip = (q.get('auto') === '0' || q.get('bot') === '1') && !q.has('overlay'); if (skip) { this.started = true; if (q.get('bot') === '1' && q.get('auto') !== '0') this.soft = true; } else { this.show(false); ctx.events.on('boot:done', () => { if (this.open) for (let i = 0; i < 3; i++) ctx.update(1 / 60); }); }
  }
  show(paused) { this.at = paused ? performance.now() : -1e4; this.open = true; this.hud.guns?.close(); this.ctx.paused = true; this.goText.data = paused ? (this.hud.touch.on ? 'Tap to continue' : 'Click to continue') : this.hud.touch.on ? 'Tap to begin' : 'Click to begin'; this.gl.textContent = paused ? 'Graphics, restarts the mission' : 'Graphics'; this.perf.textContent = paused && this.ctx.dyn?.fps ? this.ctx.dyn.text() : ''; this.sensRow.style.display = paused || this.hud.touch.on ? '' : 'none'; this.el.classList.remove('off'); this.hud.root.classList.add('sheeted'); this.ctx.events.emit('game:pause', { paused: true }); this.ctx.audio?.setPaused?.(true); }
  hide() { clearTimeout(this.t1); this.open = false; this.started = true; this.ctx.paused = false; this.ctx.input.endFrame(); this.ctx.input.keys.clear(); this.el.classList.add('off'); this.hud.root.classList.remove('sheeted'); document.activeElement?.blur?.(); this.ctx.events.emit('game:pause', { paused: false }); this.ctx.audio?.setPaused?.(false); }
  begin() {
    const { ctx } = this; ctx.audio?.resume?.(); if (this.hud.touch.on || this.soft) { this.hide(); return; } ctx.input.lock();
    // Browsers refuse a new lock for about a second after Esc; try again, and if the page is not allowed to lock at all, play with plain mouse movement.
    clearTimeout(this.t1); this.t1 = setTimeout(() => { if (!this.open || document.pointerLockElement) return; ctx.input.lock(); this.t1 = setTimeout(() => { if (!this.open || document.pointerLockElement) return; this.soft = true; ctx.input.locked = true; this.hide(); }, 900); }, 1300);
  }
}
