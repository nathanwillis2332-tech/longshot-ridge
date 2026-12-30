// Points and streak top left, what a kill was worth beside the sight, news of rank and tasks, and the rank block of the sheets.
import { FONT } from './font.js';
import { rankBlock, fillRank, insignia } from './rank.js';
import { clamp } from '../core/noise.js';
const SH = 'text-shadow:0 0 .35em rgba(30,20,10,.75),0 .06em .14em rgba(20,12,6,.7)', CSS = `
#ui .pts{position:absolute;left:calc(clamp(14px,3.4vw,64px) + env(safe-area-inset-left));top:calc(max(8px,1.6vh) + env(safe-area-inset-top));font-family:${FONT};color:#fffdf8;${SH};transition:opacity .25s;white-space:nowrap}
#ui .pts b{font-weight:400;font-size:clamp(17px,3vh,30px);letter-spacing:.06em;font-variant-numeric:tabular-nums;line-height:1;display:inline-block}
#ui .pts em{font-style:normal;font-size:clamp(14px,2.4vh,23px);margin-left:.5em;color:#ffd98a;display:inline-block;line-height:1;transform-origin:0 80%}
#ui .pts i{display:block;width:92px;height:2px;margin-top:5px;background:rgba(255,217,138,.28);opacity:0;border-radius:2px;overflow:hidden}#ui .pts i u{display:block;height:100%;background:#ffd98a;transform-origin:0 50%}
#ui .pops{position:absolute;left:calc(50% + clamp(64px,10vw,130px));top:calc(50% - 58px);font-family:${FONT};color:#fff;${SH};font-size:clamp(12px,1.95vh,17px);letter-spacing:.05em;text-transform:none;line-height:1.35}
#ui .pops div{white-space:nowrap;animation:popin .14s ease-out}#ui .pops div.big{color:#ffd98a}#ui .pops div.bad{color:#ff8a78}#ui .pops b{font-weight:400;margin-right:.5em;font-size:1.15em}@keyframes popin{from{transform:translateX(-10px) scale(.85);opacity:0}}
#ui .news{position:absolute;left:0;right:0;top:19%;display:flex;flex-direction:column;align-items:center;text-align:center;font-family:${FONT};color:#fff;${SH};opacity:0;transition:opacity .3s}
#ui .news svg{width:clamp(34px,6vh,56px);height:clamp(34px,6vh,56px);fill:none;stroke:#ffd98a;stroke-width:1.7;stroke-linejoin:round;stroke-linecap:round;margin-bottom:4px;filter:drop-shadow(0 1px 4px rgba(20,12,6,.7))}
#ui .news b{display:block;font-weight:400;font-size:clamp(17px,3.5vh,34px);letter-spacing:.13em;text-indent:.13em;line-height:1.15;color:#ffd98a}#ui .news span{display:block;margin-top:5px;font-size:clamp(12px,1.9vh,17px);letter-spacing:.05em;text-transform:none}
#ui.sheeted .pts,#ui.sheeted .pops,#ui.sheeted .news,#ui.summed .news,#ui.summed .pops,#ui.summed .pts,#ui.downed .pts,#ui.downed .pops{opacity:0!important}
#ui .sheet .rank{margin-top:clamp(2px,1vh,12px)}
@media (max-height:560px){#ui .news{top:30%}}
@media (orientation:portrait){#ui .pops{left:auto;right:14px;top:calc(50% - 128px);text-align:right}#ui .pts{top:calc(max(8px,1.6vh) + 6px + env(safe-area-inset-top))}#ui .news{top:22%}#ui .pts em{position:absolute;left:0;top:calc(100% + 6px);margin:0;font-size:15px}}
`;
const num = (n) => Math.round(n).toLocaleString('en-US');
export class ScoreHud {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p.append(e); return e; }, R = hud.root;
    this.pts = mk('div', 'pts', R); this.n = mk('b', '', this.pts); this.m = mk('em', '', this.pts); this.barU = mk('u', '', (this.bar = mk('i', '', this.pts))); this.pops = mk('div', 'pops', R); this.news = mk('div', 'news', R); this.show = 0; this.newsT = 0; this.kick = 0; this.live = []; this.wait = []; this.blocks = {};
    const E = ctx.events; E.on('score', (e) => { if (e.why || e.n >= 30) this.line('+' + num(e.n), e.why, e.big ? 'big' : ''); this.kick = 1; }); E.on('score:lost', (e) => this.line('-' + num(e.n), e.why, 'bad')); E.on('score:best', () => this.say('', 'New best', num(ctx.score.points) + ' points and counting', 2.2));
    E.on('career:rank', (e) => { this.say(insignia(e.i), e.name, 'New rank', 4); ctx.audio?.ui?.('missionClear', 0.7); }); E.on('career:task', (e) => { this.say('', 'Task done', `${e.text}, +${num(e.xp)}`, 3.2); ctx.audio?.ui?.('uiOpen', 0.9); });
    E.on('mission:reset', () => { this.show = 0; this.newsT = 0; this.wait.length = 0; this.pops.textContent = ''; this.live.length = 0; });
  }
  badge(k) { return (this.blocks[k] ||= rankBlock()); }
  fill(run = null) { const C = this.ctx.score?.career; if (!C) return; if (this.blocks.sheet) fillRank(this.blocks.sheet, C); if (run != null && this.hud.sumBadge) { if (!this.blocks.sum) this.hud.sumBadge.append(this.badge('sum')); fillRank(this.blocks.sum, C, run); } }
  say(icon, t, sub = '', sec = 3) { this.wait.push([icon, t, sub, sec]); if (this.wait.length > 4) this.wait.shift(); }
  line(n, why, cls) { const d = document.createElement('div'), b = document.createElement('b'); if (cls) d.className = cls; b.textContent = n; d.append(b, why || ''); this.pops.append(d); this.live.push({ d, t: 2 }); while (this.live.length > 4) this.live.shift().d.remove(); }
  _css(e, k, v) { if (e['_' + k] !== v) { e['_' + k] = v; e.style[k] = v; } }
  _txt(e, t) { if (e._t !== t) { e._t = t; e.textContent = t; } }
  update(dt, hide) {
    const S = this.ctx.score, css = this._css; if (!S) return; hide ||= !!this.ctx.player?.dead; css(this.pts, 'opacity', hide || this.c.view.inScope || S.points <= 0 ? '0' : '1'); this.show += (S.points - this.show) * (1 - Math.exp(-9 * dt)); if (Math.abs(S.points - this.show) < 1) this.show = S.points; this._txt(this.n, num(this.show)); const m = S.mult; this._txt(this.m, m > 1 ? 'x' + (1 + 0.25 * (m - 1)) : ''); this.kick = Math.max(0, this.kick - dt * 5); css(this.m, 'transform', this.kick > 0 ? `scale(${(1 + 0.35 * this.kick).toFixed(2)})` : ''); css(this.bar, 'opacity', S.left > 0 && S.streak > 1 ? '1' : '0'); css(this.barU, 'transform', `scaleX(${clamp(S.left / S.window).toFixed(3)})`);
    for (let i = this.live.length - 1; i >= 0; i--) { const l = this.live[i]; l.t -= dt; l.d.style.opacity = hide ? 0 : clamp(l.t * 3); if (l.t <= 0) { l.d.remove(); this.live.splice(i, 1); } }
    this.newsT -= dt; if (this.newsT < -0.35 && this.wait.length && !hide) { const [icon, t, sub, sec] = this.wait.shift(); this.news.innerHTML = icon; const b = document.createElement('b'), s = document.createElement('span'); b.textContent = t; s.textContent = sub; this.news.append(b, s); this.newsT = sec; } css(this.news, 'top', this.hud.wave?.on ? (innerHeight < 560 ? '46%' : '36%') : ''); css(this.news, 'opacity', this.newsT > 0 && !hide ? '1' : '0');
  }
}
