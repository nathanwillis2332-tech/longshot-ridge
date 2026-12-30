// Counts what happens in a run and shows it at the end next to the best results kept on this device. This is what the pages of all modes have in common; what stands on the page, and when it opens, is a class of the mode (mode.Summary: modes/mission/sheet.js, waves/sheet.js).
import { FONT } from './font.js';
import { prefs, DIFFICULTY } from '../core/settings.js';
import { mode } from '../core/mode.js';
const CSS = `
#ui .sum{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:${mode.rules.sheetWidth || 'min(520px,84vw)'};box-sizing:border-box;padding:20px 26px 16px;background:rgba(12,14,17,.84);color:#f4f6f8;border-radius:6px;font-family:${FONT};letter-spacing:.08em;opacity:0;visibility:hidden;transition:opacity .5s,visibility .5s;pointer-events:none}
#ui .sum.on{opacity:1;visibility:visible;pointer-events:auto}
#ui .sum h3{margin:0 0 14px;font-weight:400;font-size:clamp(14px,2.3vh,20px);letter-spacing:.2em}
#ui .sum table{width:100%;border-collapse:collapse;font-size:clamp(11.5px,1.75vh,15px);text-transform:none;letter-spacing:.05em}
#ui .sum td,#ui .sum th{padding:.36em 0;text-align:right;font-weight:400;font-variant-numeric:tabular-nums}
#ui .sum td:first-child,#ui .sum th:first-child{text-align:left;color:rgba(244,246,248,.78)}#ui .sum th{color:rgba(244,246,248,.62);font-size:.88em}#ui .sum td:last-child{color:rgba(244,246,248,.7)}#ui .sum tr.new td:last-child{color:#9fd4ff}
#ui .sum .act{display:flex;gap:10px;margin-top:14px;align-items:center;flex-wrap:wrap}
#ui .sum button{font:inherit;font-size:clamp(11.5px,1.75vh,15px);text-transform:none;color:inherit;background:none;border:1px solid rgba(244,246,248,.45);border-radius:99px;min-height:44px;padding:0 1.5em;white-space:nowrap;cursor:pointer;touch-action:manipulation}
#ui .sum .act span{font-size:12px;opacity:.75;text-transform:none}
#ui.summed .tc{opacity:0!important;pointer-events:none!important}#ui.summed .tc *{pointer-events:none!important}
#ui.summed .say,#ui.summed .prompt,#ui.summed .slots{opacity:0!important;pointer-events:none!important}
#ui.fallen .tc{display:none!important}
#ui.summed .end,#ui.summed .why{opacity:0!important}
#ui.sheeted .sum{opacity:0!important;pointer-events:none}
`;
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const big = (v) => Math.round(v).toLocaleString('en-US');
const LOOSE = mode.rules.countAll;   // grenades from the launcher count as shots, and duds as hits
export class Summary {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }; this.mk = mk;
    this.el = mk('div', 'sum'); this.head = mk('h3'); this.tab = mk('table'); const act = mk('div', 'act'); this.again = mk('button', '', 'Play again'); this.stay = mk('button', '', 'Look around'); for (const b of [this.again, this.stay]) b.type = 'button'; this.again.onclick = () => hud.restart(); this.stay.onclick = () => this.hide(); this.keys = mk('span', '', 'Enter plays again, Tab closes'); act.append(this.again, this.stay, this.keys); this.el.append(this.head, this.tab, (this.rankAt = hud.sumBadge = mk('div')), act); hud.root.append(this.el); for (const n of ['pointerdown', 'pointerup', 'mousedown']) this.el.addEventListener(n, (e) => e.stopPropagation());
    this.reset(); const E = ctx.events, me = (e) => e.shooter === 'player';
    E.on('weapon:fired', (e) => { if (me(e) && e.ammo !== 'rocket' && (LOOSE || e.ammo !== '40mm')) this.s.shots++; }); E.on('enemy:hit', (e) => { if (!me(e) || (e.dud && !LOOSE)) return; const S = this.s; if (this.tick !== ctx.time || e.ammo !== this.tickAmmo) S.hits++; this.tick = ctx.time; this.tickAmmo = e.ammo; const d = e.point ? e.point.distanceTo(ctx.player.eye) : 0; if (d > S.far) S.far = d; });
    E.on('enemy:down', () => { this.s.down++; }); E.on('civilian:down', (e) => { if (e.byPlayer) this.s.civ++; }); E.on('player:hit', (e) => { this.s.hurt += e.amount || 0; }); E.on('settings:difficulty', ({ id }) => { const o = Object.keys(DIFFICULTY); if (this.s && o.indexOf(id) < o.indexOf(this.s.diff)) this.s.diff = id; });
  }
  reset() { this.s = { time: 0, shots: 0, hits: 0, far: 0, hurt: 0, down: 0, civ: 0, from: this.ctx.waves?.n, diff: this.ctx.settings.difficulty || 'normal', start: this.ctx.settings.start }; this.wait = -1; this.hide(); this.over = this.lost = false; }
  hide() { if (this.open) { this.open = false; this.el.classList.remove('on'); this.hud.root.classList.remove('summed', 'fallen'); } }
  get acc() { const s = this.s; return s.shots ? Math.min(100, Math.round(s.hits / s.shots * 100)) : 0; }
  /** What is known of earlier runs: old = the best so far, B = the best from now on. */
  _best(key) { this.key = key; this.old = prefs.get(key, null) || {}; this.B = { ...this.old }; this.rows = []; }
  /** Rank and tasks with what this run brought. */
  _rank() { this.hud.score.fill(this.ctx.score.career.run); }
  /** first: the heading of the middle column. rows: [name, now, best, new?] */
  _table(first) { prefs.set(this.key, this.B); this.best = this.B; this.tab.textContent = ''; const row = (c, t, cls) => { const r = this.mk('tr', cls); for (const x of c) r.append(this.mk(t, '', x)); this.tab.append(r); }; row(['', first, 'Best'], 'th'); for (const [a, b, c, nu] of this.rows) row([a, b, c], 'td', nu ? 'new' : ''); }
  _open() { this.open = true; this.el.classList.add('on'); this.hud.root.classList.add('summed'); }
}
