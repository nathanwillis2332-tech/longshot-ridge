// Start and pause sheet. The paused scene stays visible behind it.
import { FONT } from './font.js';
import { DuoMenu } from './duo.js';
import { prefs, DIFFICULTY, STARTS, setDifficulty, setStart } from '../core/settings.js';
import { MAP_ID, MAPS, CITY, JUNGLE, chooseMap } from '../core/map.js';
import { mode, SAVE, MODES, MODE_ID, chooseMode } from '../core/mode.js';
const CSS = `
#ui .sheet{position:absolute;inset:0;z-index:6;pointer-events:auto;color:#fbfaf6;font-family:${FONT};cursor:pointer;display:flex;flex-direction:column;justify-content:space-between;gap:18px;padding:calc(clamp(14px,5.6vh,70px) + env(safe-area-inset-top)) calc(clamp(20px,5vw,100px) + env(safe-area-inset-right)) calc(clamp(12px,5vh,64px) + env(safe-area-inset-bottom)*.6) calc(clamp(20px,5vw,100px) + env(safe-area-inset-left));box-sizing:border-box;background:linear-gradient(0deg,rgba(14,14,16,.70) 0,rgba(14,14,16,.12) 60%),linear-gradient(90deg,rgba(14,14,16,.74) 0,rgba(14,14,16,.50) 45%,rgba(14,14,16,.22) 100%);transition:opacity .35s,visibility .35s;overflow:auto;-webkit-overflow-scrolling:touch;-webkit-tap-highlight-color:transparent}
#ui .sheet.off{opacity:0;pointer-events:none;visibility:hidden}
#ui .sheet h1{font-weight:400;font-size:clamp(25px,7vh,80px);line-height:1;letter-spacing:.13em;margin:0;text-shadow:0 2px 30px rgba(20,12,5,.45)}
#ui .sheet .obj{font-size:clamp(14px,2.3vh,23px);line-height:1.4;letter-spacing:.03em;text-transform:none;max-width:36em;color:#fff;text-shadow:0 1px 14px rgba(20,12,5,.6)}#ui .sheet .obj b{display:block;font-weight:400;font-size:.78em;letter-spacing:.2em;text-transform:uppercase;color:rgba(251,250,246,.74);margin-bottom:.25em}
#ui .sheet .more{display:none}#ui .sheet.set{justify-content:flex-start;background:rgba(14,14,16,.80)}#ui .sheet.set .top,#ui .sheet.set .low{display:none}#ui .sheet.set .more{display:flex;flex-direction:column;gap:clamp(10px,3vh,30px)}#ui .sheet .more .head{display:flex;justify-content:space-between;align-items:center;font-size:clamp(16px,2.8vh,28px);letter-spacing:.13em}
#ui .sheet .core{grid-template-columns:auto auto!important;justify-content:end}
#ui .sheet .top{display:flex;flex-direction:column;gap:clamp(6px,2vh,22px)}
#ui .sheet .row{display:flex;flex-wrap:wrap;gap:4px 34px;align-items:center}
#ui .sheet .go,#ui .sheet .alt{font-size:clamp(13px,2.05vh,22px);letter-spacing:.2em;background:none;border:0;color:inherit;font-family:inherit;text-transform:inherit;min-height:44px;padding:0;cursor:pointer;text-align:left}
#ui .sheet .alt{font-size:clamp(12px,1.75vh,18px);letter-spacing:.12em;color:rgba(251,250,246,.8)}#ui .sheet .alt:hover{color:#fff}
#ui .sheet .go i{display:inline-block;width:2.4em;height:1px;background:currentColor;vertical-align:.32em;margin-right:1em;transition:width .25s}
#ui .sheet:hover .go i{width:3.2em}
#ui .sheet .stat{font-size:clamp(12px,1.72vh,17px);letter-spacing:.07em;text-transform:none;color:rgba(251,250,246,.82);min-height:1.2em}
#ui .sheet .turn{display:none;font-size:13px;letter-spacing:.04em;text-transform:none;color:rgba(251,250,246,.82)}
#ui .sheet .low{display:flex;gap:clamp(24px,5vw,96px);align-items:flex-end;justify-content:space-between}
#ui .sheet dl{margin:0;display:grid;grid-template-columns:auto auto;gap:.62em 2em;font-size:clamp(11.5px,1.62vh,17px);letter-spacing:.11em;line-height:1}
#ui .sheet dt{color:rgba(251,250,246,.98)}#ui .sheet dd{margin:0;color:rgba(251,250,246,.76)}
#ui .sheet .opt{font-size:clamp(12px,1.72vh,17px);letter-spacing:.09em;cursor:default;display:grid;grid-template-columns:repeat(3,minmax(0,auto));gap:clamp(4px,1.6vh,20px) clamp(20px,3vw,52px);text-transform:none}
#ui .sheet .opt span{display:block;color:rgba(251,250,246,.70);margin-bottom:.1em;font-size:.94em}
#ui .sheet .opt button{font:inherit;letter-spacing:inherit;color:rgba(251,250,246,.76);background:none;border:0;padding:0;margin-right:1.5em;min-height:36px;cursor:pointer;white-space:nowrap}#ui .sheet .opt button u{text-decoration:none;border-bottom:1px solid transparent;padding-bottom:.32em}
#ui .sheet .opt button:hover{color:#fff}#ui .sheet .opt button[aria-pressed=true]{color:#fff}#ui .sheet .opt button[aria-pressed=true] u{border-color:#fff}
#ui .sheet .opt .test span{max-width:19em}
#ui .sheet button:focus-visible,#ui .sheet input:focus-visible{outline:1px solid #fff;outline-offset:3px}
#ui .sheet input[type=range]{-webkit-appearance:none;appearance:none;width:min(14em,24vw);height:36px;background:linear-gradient(#fbfaf6,#fbfaf6) center/100% 1px no-repeat;margin:0;cursor:pointer;touch-action:none}
#ui .sheet input::-webkit-slider-thumb{-webkit-appearance:none;width:5px;height:22px;background:#fff;border-radius:3px}#ui .sheet input::-moz-range-thumb{width:5px;height:22px;background:#fff;border:0;border-radius:3px}
@media (pointer:coarse){#ui .sheet .opt button{min-height:44px;min-width:44px;text-align:left}#ui .sheet input[type=range]{height:44px}#ui .sheet input::-webkit-slider-thumb{width:22px;height:22px;border-radius:50%}}
@media (max-width:900px),(max-height:520px){#ui .sheet dl.keys{display:none}}
@media (max-width:900px){#ui .sheet .core{justify-content:start}#ui .sheet .low{align-items:flex-start}}
@media (orientation:portrait) and (max-width:620px){#ui .sheet .core{grid-template-columns:1fr!important}#ui .sheet .opt{grid-template-columns:1fr}#ui .sheet h1{font-size:34px}#ui .sheet .touchy.turn{display:block}#ui .sheet .low{align-items:flex-start}#ui .sheet input[type=range]{width:min(20em,78vw)}}
#ui.sheeted .count,#ui.sheeted canvas.ret,#ui.sheeted canvas.cmp,#ui.sheeted .hp,#ui.sheeted .gun,#ui.sheeted .prompt,#ui.sheeted .dot,#ui.sheeted .marks,#ui.sheeted .pow,#ui.sheeted .tc{opacity:0!important}
#ui.sheeted .tc{pointer-events:none}
`;
const KEYS = [['W A S D', 'Move'], ['Shift', 'Sprint, or hold breath in the scope'], ['Space', 'Hop, climb over low walls'], ['X  C', 'Crouch, prone'], ['Right mouse', 'Scope or sights'], ['Left mouse', 'Fire'], ['Wheel', 'Scope zoom'], ['T', 'Set the scope to the range you see'], ['Q  E', 'Scope elevation down, up'], ['Tab', 'Choose a gun, or 1 to 0 and minus'], ['R  B', 'Reload, auto or single shots'], ['G', 'Grenade, hold for distance'], ['E', 'Pick up, refill, patch up'], ['F', 'Shoulder without the sight'], ...(mode.keys || []), ['Enter', mode.texts.enter], ['Esc', 'Pause']];
const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
export class Overlay {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.hud = hud; const q = ctx.params, T = hud.touch.on, S = ctx.settings, s = document.createElement('style'); s.textContent = CSS; document.head.appendChild(s); setDifficulty(ctx, S.difficulty, false);
    ctx.player.hands.lookScale = clampN(prefs.get('sens', 1), 0.25, 3); ctx.player.hands.scopeScale = clampN(prefs.get('scopesens', 1), 0.25, 3); this.started = false; this.open = false; const btn = (c, x, f) => { const b = el('button', c, x); b.type = 'button'; if (f) b.onclick = (e) => { e.stopPropagation(); f(); }; return b; };
    const r = (this.el = el('div', 'sheet off')), top = el('div', 'top'), row = el('div', 'row'); this.go = btn('go'); this.go.append(el('i'), (this.goText = document.createTextNode(''))); this.re = btn('alt', mode.texts.over, () => { hud.restart(mode.rules.overAt); this.begin(); }); this.help = btn('alt', 'Show the guide', () => { hud.guide.start(); this.begin(); }); row.append(this.go, this.re, this.help); this.stat = el('div', 'stat'); this.obj = el('div', 'obj'); this.obj.append(el('b', '', 'Objective'), (this.objText = document.createTextNode(''))); top.append(this.obj, el('h1', '', mode.heading), row, this.stat, el('div', 'turn' + (T ? ' touchy' : ''), 'Turn the phone sideways for a wider view'));
    const low = el('div', 'low'), dl = el('dl', 'keys'); if (!T) for (const [k, v] of KEYS) dl.append(el('dt', '', k), el('dd', '', v)); const core = el('div', 'opt core'), extra = el('div', 'opt'); let opt = core;   // core: what decides the next game, on the first page; everything else is behind Settings
    const pick = (name, list, now, f) => { const d = el('div'), sp = el('span', '', name), bs = list.map(([k, t]) => { const b = btn('', null, () => { if (f(k) === false) return; for (const x of bs) x.setAttribute('aria-pressed', String(x.k === k)); }); b.append(el('u', '', t)); b.k = k; b.setAttribute('aria-pressed', String(k === now)); return b; }); d.append(sp, ...bs); opt.append(d); return sp; };
    const slide = (name, min, max, step, v, f) => { const d = el('div'), i = el('input'); i.type = 'range'; i.min = min; i.max = max; i.step = step; i.value = v; i.setAttribute('aria-label', name); i.oninput = () => f(+i.value); d.append(el('span', '', name), i); opt.append(d); };
    this.how = pick('Mode', MODES, MODE_ID, (k) => { if (k === MODE_ID) return; this.how.textContent = 'Loading'; chooseMode(k); });
    this.ml = pick('Map', mode.maps ? MAPS.map(([k, n]) => [k, mode.maps[k] || n]) : MAPS, MAP_ID, (k) => { if (k === MAP_ID) return; this.ml.textContent = 'Loading'; chooseMap(k); }); pick('Difficulty', Object.entries(DIFFICULTY).map(([k, d]) => [k, d.label]), S.difficulty, (k) => { setDifficulty(ctx, k); this.aim(combat.help.on); }); if (Object.keys(STARTS).length > 1) this.sl = pick('Start', Object.entries(STARTS).map(([k, d]) => [k, d.label]), S.start, (k) => { setStart(ctx, k); if (!this.started) { hud.restart(ctx.waves?.n); for (let i = 0; i < 3; i++) ctx.update(1 / 60); } });
    const tools = { pick, core, extra, into: (b) => { opt = b; }, last: () => opt.lastChild }; mode.sheetPicks?.(ctx, hud, this, tools); this.setB = btn('alt', 'Settings', () => this.settings(true)); if (!mode.settingsLast) core.append(this.setB); opt = extra;
    slide('Sound', 0, 1, 0.05, ctx.audio?.volume ?? 1, (v) => ctx.audio?.setVolume?.(v)); slide('Scope speed', 0.25, 3, 0.05, ctx.player.hands.scopeScale, (v) => { ctx.player.hands.scopeScale = v; prefs.set('scopesens', v); }); slide(T ? 'Look speed' : 'Mouse speed', 0.25, 3, 0.05, ctx.player.hands.lookScale, (v) => { ctx.player.hands.lookScale = v; prefs.set('sens', v); });
    { const n = opt.children.length, sl = pick('Hear nothing?', [['test', 'Test sound']], '', () => { sl.textContent = 'Listen'; Promise.resolve(ctx.audio?.test?.()).then((t) => { sl.textContent = t || 'No sound engine'; }); return false; }); opt.children[n].classList.add('test'); } { const v = document.createElement('div'); v.textContent = mode.version; v.style.cssText = 'opacity:.6;font-size:.86em'; this.ver = v; if (mode.settingsLast) core.append(v); } mode.sheetPicks2?.(ctx, hud, this, tools); opt = extra;
    this.gl = pick('Graphics', [['high', 'High'], ['medium', 'Medium'], ['low', 'Low']], S.quality, (k) => { if (S.quality === k) return; try { localStorage.setItem(SAVE + 'quality', k); } catch {} const u = new URL(location.href); u.searchParams.delete('q'); this.gl.textContent = 'Loading'; location.href = u.href; });
    pick('Blood', [['on', 'On'], ['off', 'Off']], S.blood ? 'on' : 'off', (k) => { S.blood = k === 'on'; prefs.set('blood', S.blood); });
    pick('Camera shake', [['1', 'Full'], ['0.4', 'Less'], ['0', 'Off']], String(S.shake), (k) => { S.shake = +k; prefs.set('shake', +k); });
    { const n = opt.children.length; pick('Aim help', [['on', 'On'], ['off', 'Off']], combat.help.on ? 'on' : 'off', (k) => { combat.help.set(k === 'on'); this.aim(combat.help.on); }); const d = opt.children[n]; this.aim = (on) => { for (const b of d.querySelectorAll('button')) b.setAttribute('aria-pressed', String((b.k === 'on') === on)); if (this.dl) this.dl.data = NOTE[S.difficulty] + (on ? '. The round lands on the dot' : '. You set range and wind yourself'); }; }
    if (T) pick('Slower near a target', [['on', 'On'], ['off', 'Off']], S.aimHelp ? 'on' : 'off', (k) => { S.aimHelp = k === 'on'; prefs.set('aimhelp', S.aimHelp); });
    { const z = prefs.get('stop', null); if (z?.ms) { const d = el('div'); d.append(el('span', '', 'Longest stop so far'), el('u', '', `${(z.ms / 1000).toFixed(1)} s after ${z.at} s, ${z.fires} fires, ${z.q}, ${z.size}`)); d.querySelector('u').style.textDecoration = 'none'; extra.append(d); } }   // tells whoever looks into it what the game was doing
    this.dl = document.createTextNode(''); this.aim(combat.help.on); const dn = el('span'); dn.style.cssText = 'grid-column:1/-1;margin:0'; dn.append(this.dl); core.insertBefore(dn, core.firstChild); core.append(mode.settingsLast ? this.setB : this.ver); const more = el('div', 'more'), head = el('div', 'head', 'Settings'); head.append(btn('alt', 'Done', () => this.settings(false))); more.append(head, extra); for (const b of [core, more]) b.addEventListener('click', (e) => e.stopPropagation()); low.append(dl, core); this.duo = new DuoMenu(ctx, hud); top.insertBefore(this.duo.el, this.stat); top.append(hud.score.badge('sheet')); r.append(top, low, more); hud.root.append(r); r.addEventListener('pointerdown', () => { this.armed = true; }, true); r.addEventListener('click', (e) => { if (!this.armed && e.detail) { e.stopPropagation(); e.preventDefault(); } }, true); r.addEventListener('click', () => this.begin());   // the tap on the pause button ends on this sheet and must not close it
    addEventListener('keydown', (e) => { if (!this.open) return; if (e.code === 'Enter' && document.activeElement?.tagName !== 'BUTTON') { if (this.started && mode.rules.enterRestarts) hud.restart(); this.begin(); } });
    document.addEventListener('pointerlockchange', () => { const on = document.pointerLockElement === ctx.canvas; if (on) { this.locked = true; if (this.open) this.hide(); } else if (this.locked) { this.locked = false; if (this.started && !this.soft) this.show(true); } });
    ctx.canvas.addEventListener('mousedown', () => { if (this.started && !this.open && !this.soft && !T && document.pointerLockElement !== ctx.canvas) ctx.input.lock(); });
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && this.soft && this.started && !this.open && !hud.guns.open) this.show(true); });
    const auto = q.get('auto') === '0' || q.get('bot') === '1', skip = auto && !q.has('overlay'); // another app, another tab, a call: hold the game
    const away = () => { if (this.started && !this.open && !auto) this.show(true); }; document.addEventListener('visibilitychange', () => { if (document.hidden) away(); }); addEventListener('pagehide', away); addEventListener('blur', () => { if (this.soft) away(); });
    if (skip) { this.started = true; if (q.get('bot') === '1' && q.get('auto') !== '0') this.soft = true; } else { this.show(false); ctx.events.on('boot:done', () => { if (this.open) for (let i = 0; i < 3; i++) ctx.update(1 / 60); }); }
  }
  objective(paused) { return mode.texts.objective(this.ctx, paused); }
  /** The page with everything that is set once and left alone. */
  settings(on) { this.el.classList.toggle('set', on); this.el.scrollTop = 0; }
  show(paused) { this.hud.score.fill();
    this.settings(false); this.objText.data = this.objective(paused);
    const { ctx, hud } = this, T = hud.touch.on; this.open = true; this.armed = false; hud.guns?.close(); hud.touch.release?.(); ctx.input.buttons.clear(); ctx.paused = true; this.goText.data = (T ? 'Tap to ' : 'Click to ') + (paused ? 'continue' : 'begin'); this.re.style.display = paused ? '' : 'none'; this.help.style.display = paused || prefs.get('guided', false) ? '' : 'none'; this.gl.textContent = paused ? 'Graphics, starts over' : 'Graphics'; this.ml.textContent = paused ? 'Map, starts over' : 'Map'; this.how.textContent = paused ? 'Mode, starts over' : 'Mode'; mode.sheetShown?.(this.ctx, this, paused); if (this.sl) this.sl.textContent = paused ? 'Start, from the next restart' : 'Start';
    this.stat.textContent = paused ? [hud.sum.line(), ctx.dyn?.fps ? ctx.dyn.text() : ''].filter(Boolean).join(',  ') : mode.texts.stat?.(this.ctx) || ''; this.el.classList.remove('off'); this.el.scrollTop = 0; hud.root.classList.add('sheeted'); ctx.events.emit('game:pause', { paused: true });
  }
  hide() { clearTimeout(this.t1); this.open = false; this.started = true; this.ctx.paused = false; this.ctx.input.endFrame(); this.ctx.input.keys.clear(); this.el.classList.add('off'); this.hud.root.classList.remove('sheeted'); document.activeElement?.blur?.(); this.ctx.events.emit('game:pause', { paused: false }); }
  begin() {
    if (this.el.classList.contains('set')) return this.settings(false);
    const { ctx } = this; ctx.audio?.resume?.(); ctx.duo?.enter(); if (ctx.duo) this.duo.on(ctx.duo.live ? 'live' : ctx.duo.up ? 'joined' : this.duo.state); if (this.hud.touch.on) { this._full(); this.hide(); return; } if (this.soft) { this.hide(); return; } ctx.input.lock();
    // Browsers refuse a new lock for about a second after Esc; try again, and if the page is not allowed to lock at all, play with plain mouse movement.
    clearTimeout(this.t1); this.t1 = setTimeout(() => { if (!this.open || document.pointerLockElement) return; ctx.input.lock(); this.t1 = setTimeout(() => { if (!this.open || document.pointerLockElement) return; this.soft = true; ctx.input.locked = true; this.hide(); }, 900); }, 1300);
  }
  /** Whole screen and sideways where the browser allows it (Android, iPad). An iPhone gets this by adding the page to its Home Screen. */
  _full() { try { const d = document.documentElement; if (document.fullscreenElement || !d.requestFullscreen || matchMedia('(display-mode: standalone)').matches) return; d.requestFullscreen({ navigationUI: 'hide' })?.then?.(() => screen.orientation?.lock?.('landscape')?.catch?.(() => {}))?.catch?.(() => {}); } catch {} }
}
const NOTE = mode.texts.levels;
const clampN = (v, a, b) => (Number.isFinite(+v) ? Math.min(b, Math.max(a, +v)) : 1);
