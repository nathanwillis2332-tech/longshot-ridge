// Counts what happens in a run and shows it at the end next to the best results kept on this device. This is what the pages of all modes have in common; what stands on the page, and when it opens, is a class of the mode (mode.Summary: modes/mission/sheet.js, waves/sheet.js).
import { FONT } from './font.js';
import { Tally } from './tally.js';
import { prefs, DIFFICULTY } from '../core/settings.js';
const CSS = `
#ui .sum{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(760px,calc(100vw - 32px - env(safe-area-inset-left) - env(safe-area-inset-right)));max-height:calc(100% - 12px);box-sizing:border-box;padding:clamp(12px,3vh,26px) clamp(20px,3vw,34px) clamp(10px,2.4vh,22px);background:rgba(12,14,17,.86);color:#f4f6f8;border-radius:6px;font-family:${FONT};letter-spacing:.05em;text-transform:none;font-size:clamp(11.5px,1.75vh,15px);display:flex;flex-direction:column;opacity:0;visibility:hidden;transition:opacity .5s,visibility .5s;pointer-events:none}
#ui .sum.on{opacity:1;visibility:visible;pointer-events:auto}
#ui .sum h3{margin:0 0 clamp(5px,1.7vh,16px);font-weight:400;font-size:clamp(15px,2.6vh,23px);letter-spacing:.16em;line-height:1.15;text-transform:uppercase}
#ui .sum .body{flex:0 1 auto;min-height:0;overflow:auto;display:grid;grid-template:"tab best" auto "tab rank" auto "arms rank" 1fr/minmax(0,1fr) minmax(0,1fr);gap:clamp(8px,2.1vh,20px) clamp(26px,5vw,56px);align-items:start}
#ui .sum .body>table{grid-area:tab}#ui .sum .best{grid-area:best}#ui .sum .arms{grid-area:arms}#ui .sum .stand{grid-area:rank}#ui .sum .stand .rank{margin-top:0}
@media (max-height:520px){#ui .sum .body{grid-template-areas:"tab best" "tab arms" "tab rank"}}
#ui .sum h4{margin:0 0 .3em;font-weight:400;font-size:.88em;line-height:1.3;letter-spacing:.05em;color:rgba(244,246,248,.62)}
#ui .sum .best b{display:block;font-weight:400;font-size:1.55em;line-height:1.15;letter-spacing:.03em;color:#ffd98a}#ui .sum .best span{display:block;margin-top:.25em;color:rgba(244,246,248,.7)}
#ui .sum .arms ul{list-style:none;margin:0;padding:0}#ui .sum .arms li{display:flex;justify-content:space-between;gap:1em;padding:.2em 0;color:rgba(244,246,248,.78)}#ui .sum .arms li b{font-weight:400;color:#f4f6f8;font-variant-numeric:tabular-nums}
#ui .sum table{width:100%;border-collapse:collapse}
#ui .sum td,#ui .sum th{padding:clamp(.2em,.55vh,.42em) 0;text-align:right;font-weight:400;font-variant-numeric:tabular-nums;white-space:nowrap}
#ui .sum td:first-child,#ui .sum th:first-child{text-align:left;color:rgba(244,246,248,.78);white-space:normal}#ui .sum th{color:rgba(244,246,248,.62);font-size:.88em;padding-top:0;line-height:1.3}#ui .sum td:last-child{color:rgba(244,246,248,.7)}#ui .sum tr.new td:last-child{color:#9fd4ff}#ui .sum td small{font-size:1em;color:rgba(244,246,248,.5)}
#ui .sum .act{flex:none;display:flex;gap:10px;margin-top:clamp(8px,2vh,20px);align-items:center;flex-wrap:wrap}
#ui .sum button{font:inherit;color:inherit;background:none;border:1px solid rgba(244,246,248,.45);border-radius:99px;min-height:44px;padding:0 1.5em;white-space:nowrap;cursor:pointer;touch-action:manipulation}
#ui .sum .act span{font-size:12px;opacity:.75}
@media (orientation:portrait) and (max-width:700px){#ui .sum .body{grid-template:"best" auto "tab" auto "arms" auto "rank" auto/minmax(0,1fr);row-gap:clamp(8px,1.9vh,16px)}#ui .sum .act button{flex:1 1 auto;padding:0 .8em}}
@media (orientation:portrait) and (max-height:640px){#ui .sum .rank ul{display:none}}
#ui.summed .tc{opacity:0!important;pointer-events:none!important}#ui.summed .tc *{pointer-events:none!important}
#ui.summed .say,#ui.summed .prompt,#ui.summed .slots{opacity:0!important;pointer-events:none!important}
#ui.fallen .tc{display:none!important}
#ui.summed .count,#ui.summed .gun,#ui.summed .hp,#ui.summed canvas.cmp{opacity:0!important}
#ui.summed .end,#ui.summed .why{opacity:0!important}
#ui.sheeted .sum{opacity:0!important;pointer-events:none}
`;
export const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export const big = (v) => Math.round(v).toLocaleString('en-US');
export class Summary {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }; this.mk = mk;
    this.el = mk('div', 'sum'); this.head = mk('h3'); this.tab = mk('table'); const body = mk('div', 'body'), act = mk('div', 'act'); this.bestAt = mk('div', 'best'); this.gunsAt = mk('div', 'arms'); this.rankAt = hud.sumBadge = mk('div', 'stand'); this.again = mk('button', '', 'Play again'); this.stay = mk('button', '', 'Look around'); this.other = mk('button', '', 'Another mode or map'); this.other.onclick = () => hud.overlay.show(true); for (const b of [this.again, this.stay, this.other]) b.type = 'button'; this.again.onclick = () => hud.restart(); this.stay.onclick = () => this.hide(); this.keys = mk('span', '', 'Enter plays again, Tab closes');
    body.append(this.bestAt, this.tab, this.gunsAt, this.rankAt); act.append(this.again, this.stay, this.other, this.keys); this.el.append(this.head, body, act); hud.root.append(this.el); for (const n of ['pointerdown', 'pointerup', 'mousedown']) this.el.addEventListener(n, (e) => e.stopPropagation());
    this.tally = new Tally(ctx, combat); this.tally.time = () => this.s.time; this.reset(); const E = ctx.events;
    E.on('enemy:down', () => { this.s.down++; }); E.on('civilian:down', (e) => { if (e.byPlayer) this.s.civ++; }); E.on('player:hit', (e) => { this.s.hurt += e.amount || 0; }); E.on('settings:difficulty', ({ id }) => { const o = Object.keys(DIFFICULTY); if (this.s && o.indexOf(id) < o.indexOf(this.s.diff)) this.s.diff = id; });
  }
  reset() { this.tally.reset(); this.s = { time: 0, hurt: 0, down: 0, civ: 0, from: this.ctx.waves?.n, diff: this.ctx.settings.difficulty || 'normal', start: this.ctx.settings.start }; this.wait = -1; this.hide(); this.over = this.lost = false; }
  hide() { if (this.open) { this.open = false; this.el.classList.remove('on'); this.hud.root.classList.remove('summed', 'fallen'); } }
  get acc() { const t = this.tally; return t.shots ? Math.min(100, Math.round(t.hits / t.shots * 100)) : 0; }
  /** The two rows every mode has. put: see waves/sheet.js; few rounds make no record. */
  _shooting(put, more, least = 0) { const t = this.tally, pc = (v) => v + ' %', n = `Accuracy, ${t.shots} shot${t.shots === 1 ? '' : 's'}`; if (t.shots >= Math.max(1, least)) put(n, this.acc, 'acc', more, pc); else if (t.shots) this.rows.push([n, pc(this.acc), '', false]); if (t.far) put('Longest shot', Math.round(t.far), 'far', more, (v) => v + ' m'); }
  /** What is known of earlier runs: old = the best so far, B = the best from now on. */
  _best(key) { this.key = key; this.old = prefs.get(key, null) || {}; this.B = { ...this.old }; this.rows = []; }
  /** Rank and tasks with what this run brought, the best moment and the guns. */
  _rank() { this._more(); this.hud.score.fill(this.ctx.score.career.run); }
  _more() {
    const { mk, bestAt: B, gunsAt: G, tally: t } = this, m = t.moment, top = t.top; B.textContent = G.textContent = ''; B.style.display = m ? '' : 'none'; G.style.display = top.length ? '' : 'none'; if (m) B.append(mk('h4', '', 'Best moment'), mk('b', '', m.text), mk('span', '', m.sub)); if (!top.length) return;
    const ul = mk('ul'); for (const [name, n] of top) { const li = mk('li'); li.append(mk('span', '', name), mk('b', '', String(n))); ul.append(li); } G.append(mk('h4', '', 'Kills by weapon'), ul);
  }
  /** first: the heading of the middle column. rows: [name, now, best, new?] */
  _table(first) { prefs.set(this.key, this.B); this.best = this.B; this.tab.textContent = ''; const row = (c, t, cls) => { const r = this.mk('tr', cls); for (const x of c) r.append(this.mk(t, '', x)); const [a, b] = c[0].split(/, (?=\d)/); /* 'Accuracy, 84 shots': the second half steps back */ if (b) { r.firstChild.textContent = a; r.firstChild.append(this.mk('small', '', `, ${b}`)); } this.tab.append(r); }; row(['', first, 'Best'], 'th'); for (const [a, b, c, nu] of this.rows) row([a, b, c], 'td', nu ? 'new' : ''); }
  _open() { const D = this.ctx.duo; this.other.style.display = D?.host && D.up && this.again.style.display !== 'none' ? '' : 'none'; /* two players stay together, whatever comes next */ this.open = true; this.el.classList.add('on'); this.hud.root.classList.add('summed'); }
}
