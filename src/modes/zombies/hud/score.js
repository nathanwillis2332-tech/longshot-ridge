// Points and streak top left, what a kill was worth beside the sight, short big news, the clock and the way to the flare, what is running, and the bar while one of them has got you.
import * as THREE from 'three';
import { FONT } from '../../../hud/font.js';
import { DROPS } from '../combat/drops.js';
import { clamp } from '../../../core/noise.js';
import { rankBlock, fillRank } from '../../../hud/rank.js';
const SH = 'text-shadow:0 0 .35em rgba(10,14,20,.8),0 .06em .14em rgba(8,10,14,.8)', CSS = `
#ui .pts{position:absolute;left:calc(clamp(14px,3.4vw,64px) + env(safe-area-inset-left));top:calc(max(8px,1.6vh) + env(safe-area-inset-top));font-family:${FONT};color:#f4f8fb;${SH};transition:opacity .25s;white-space:nowrap}
#ui .pts b{font-weight:400;font-size:clamp(19px,3.5vh,34px);letter-spacing:.06em;font-variant-numeric:tabular-nums;line-height:1;display:inline-block}
#ui .pts em{font-style:normal;font-size:clamp(17px,3vh,28px);margin-left:.45em;color:#ff5a4a;display:inline-block;line-height:1;transform-origin:0 80%}
#ui .pts small{display:block;font-size:clamp(10.5px,1.5vh,13px);letter-spacing:.09em;margin-top:5px;color:rgba(244,248,251,.76);text-transform:none}
#ui .pts i{display:block;width:104px;height:2px;margin-top:4px;background:rgba(255,90,74,.25);opacity:0}#ui .pts i u{display:block;height:100%;background:#ff5a4a;transform-origin:0 50%}
#ui .pops{position:absolute;left:calc(50% + clamp(54px,9vw,120px));top:calc(50% - 46px);font-family:${FONT};color:#fff;${SH};font-size:clamp(12px,2vh,18px);letter-spacing:.06em;text-transform:none;line-height:1.3}
#ui .pops div{white-space:nowrap;animation:popin .14s ease-out}#ui .pops div.big{color:#ffe27a}#ui .pops b{font-weight:400;margin-right:.5em;font-size:1.15em}@keyframes popin{from{transform:translateX(-10px) scale(.8);opacity:0}}
#ui .news{position:absolute;left:0;right:0;top:27%;text-align:center;font-family:${FONT};color:#fff;${SH};opacity:0;transition:opacity .25s}
#ui .news b{display:block;font-weight:400;font-size:clamp(21px,5vh,46px);letter-spacing:.14em;text-indent:.14em;line-height:1.1}#ui .news span{display:block;margin-top:6px;font-size:clamp(12px,2vh,18px);letter-spacing:.05em;text-transform:none}
#ui .news.bad b{color:#ff4b3a}#ui .news.good b{color:#9be8ff}
#ui .rush{position:absolute;left:50%;transform:translateX(-50%);top:calc(max(8px,1.6vh) + 56px + env(safe-area-inset-top));font-family:${FONT};color:#fff;${SH};text-align:center;display:none;white-space:nowrap}
#ui .rush span{font-size:clamp(12px,1.9vh,17px);letter-spacing:.07em;text-transform:none;display:block}#ui .rush b{font-weight:400;font-size:clamp(24px,4.8vh,44px);letter-spacing:.05em;font-variant-numeric:tabular-nums;line-height:1.1;display:block}#ui .rush.hot b{color:#ff4b3a}
#ui .way{position:absolute;left:0;top:0;width:0;height:0;display:none;font-family:${FONT};color:#fff;${SH};font-size:clamp(11px,1.7vh,15px);text-transform:none}
#ui .way i{position:absolute;width:14px;height:14px;margin:-7px;background:#ff3a2a;border:1.5px solid #fff;box-sizing:border-box;transform:rotate(45deg);box-shadow:0 0 10px rgba(255,50,30,.9)}#ui .way span{position:absolute;top:13px;left:-40px;width:80px;text-align:center}
#ui .runs{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(10px,3.05vh) + 5.4vh + env(safe-area-inset-bottom)*.6);display:flex;gap:10px;font-family:${FONT};font-size:clamp(11.5px,1.8vh,16px);text-transform:none;letter-spacing:.05em;color:#fff;${SH}}
#ui.touchui .runs{bottom:calc(max(10px,3.05vh) + 122px + env(safe-area-inset-bottom)*.6)}
#ui .runs div{white-space:nowrap}#ui .runs u{display:block;height:3px;margin-top:4px;transform-origin:0 50%;text-decoration:none}
#ui .grab{position:absolute;left:50%;top:27%;transform:translate(-50%,-50%);text-align:center;font-family:${FONT};color:#fff;${SH};display:none}
#ui .grab b{display:block;font-weight:400;font-size:clamp(21px,4.6vh,42px);letter-spacing:.12em;text-indent:.12em;animation:thump .28s infinite alternate}#ui .grab span{display:block;font-size:clamp(12.5px,2vh,18px);text-transform:none;letter-spacing:.05em;margin-top:4px}@keyframes thump{to{transform:scale(1.07)}}
#ui .grab i{display:block;height:9px;width:min(280px,60vw);margin:10px auto 0;border:1.5px solid rgba(255,255,255,.85);border-radius:5px;overflow:hidden;box-sizing:border-box}#ui .grab u{display:block;height:100%;background:#fff;transform-origin:0 50%}
#ui.sheeted .pts,#ui.sheeted .pops,#ui.sheeted .news,#ui.sheeted .rush,#ui.sheeted .way,#ui.sheeted .runs,#ui.sheeted .grab,#ui.summed .news,#ui.summed .rush,#ui.summed .way,#ui.summed .runs,#ui.summed .pts,#ui.picking .news,#ui.picking .runs{opacity:0!important}
#ui.rushing .news{top:39%}#ui.rushing .say{top:calc(max(8px,1.6vh) + 126px + env(safe-area-inset-top))}
#ui.held .tc,#ui.held .wave,#ui.held .say,#ui.held .rush,#ui.held .news{opacity:.12!important}
@media (orientation:portrait){#ui .pops{left:auto;right:12px;top:calc(50% - 96px);text-align:right}#ui .pts{top:calc(max(8px,1.6vh) + 50px + env(safe-area-inset-top))}#ui .rush{top:calc(max(8px,1.6vh) + 104px + env(safe-area-inset-top))}#ui .wave{top:calc(max(8px,1.6vh) + 118px + env(safe-area-inset-top))}#ui .say{top:calc(max(8px,1.6vh) + 112px + env(safe-area-inset-top))}#ui.rushing .say{top:calc(max(8px,1.6vh) + 176px + env(safe-area-inset-top))}}
`, _v = new THREE.Vector3();
const num = (n) => Math.round(n).toLocaleString('en-US'), clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
export class ScoreHud {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p.append(e); return e; }, R = hud.root;
    this.pts = mk('div', 'pts', R); this.n = mk('b', '', this.pts); this.m = mk('em', '', this.pts); this.bar = mk('i', '', this.pts); this.barU = mk('u', '', this.bar); this.b = mk('small', '', this.pts); this.pops = mk('div', 'pops', R); this.news = mk('div', 'news', R); this.nb = mk('b', '', this.news); this.ns = mk('span', '', this.news); this.rush = mk('div', 'rush', R); this.rs = mk('span', '', this.rush); this.rb = mk('b', '', this.rush); this.rs.textContent = 'Reach the flare'; this.way = mk('div', 'way', R); mk('i', '', this.way); this.wd = mk('span', '', this.way); this.runs = mk('div', 'runs', R); this.pill = {}; for (const k of ['one', 'slow', 'double']) { const d = mk('div', '', this.runs); d.style.display = 'none'; d.append(DROPS[k].name); const u = mk('u', '', d); u.style.background = '#' + DROPS[k].hex.toString(16).padStart(6, '0'); this.pill[k] = { d, u }; }
    this.grab = mk('div', 'grab', R); mk('b', '', this.grab).textContent = 'Tear loose'; mk('span', '', this.grab).textContent = hud.touch?.on ? 'Tap anywhere, fast' : 'Any key or click, fast'; this.gu = mk('u', '', mk('i', '', this.grab)); this.show = 0; this.newsT = 0; this.live = [];
    const E = ctx.events, brute = ' and a brute with them'; E.on('score', (e) => this.pop(e)); E.on('career:rank', (e) => { this.say(e.name, 'New rank', 'good', 3.6); ctx.audio?.ui?.('missionClear', 0.7); }); E.on('career:task', (e) => { this.say('Task done', `${e.text}, +${num(e.xp)}`, 'good', 3); }); E.on('score:best', () => this.say('New best', '', 'good')); E.on('drop:taken', (e) => (e.power ? this.say(e.text, '', 'good') : this.line(e.text))); E.on('rush:start', () => { this.newT = 6; }); E.on('rush:won', () => this.say('You made it', 'Supplies at the flare', 'good')); E.on('rush:lost', (e) => this.say('Too late', `They have gone wild, more are coming${e.brute ? brute : ''}`, 'bad')); E.on('enemy:scream', () => this.say('A screamer', 'It is calling the others. Kill it', 'bad', 2)); E.on('enemy:spitter', () => this.say('A spitter', 'Its bile burns. Keep moving and shoot it first', 'bad', 2.6)); E.on('player:stand', () => this.say('Last stand', '', 'good'));
    E.on('mission:reset', () => { this.show = 0; this.newsT = 0; this.pops.textContent = ''; this.live.length = 0; });
  }
  badge(k) { return ((this.blocks ||= {})[k] ||= rankBlock()); }
  /** Rank and tasks on the start sheet, and on the page at the end with what this run brought. */
  fill(run = null) { const C = this.ctx.score?.career, b = this.blocks || {}; if (!C) return; if (b.sheet) fillRank(b.sheet, C); if (run != null && b.sum) fillRank(b.sum, C, run); }
  say(t, sub = '', cls = '', sec = 2.8) { this.nb.textContent = t; this.ns.textContent = sub; this.news.className = 'news ' + cls; this.newsT = sec; }
  line(html, big) { const d = document.createElement('div'); if (big) d.className = 'big'; if (typeof html === 'string') d.textContent = html; else d.append(...html); this.pops.append(d); this.live.push({ d, t: 1.5 }); while (this.live.length > 4) this.live.shift().d.remove(); }
  pop({ n, why, big }) { const b = document.createElement('b'); b.textContent = '+' + num(n); this.line([b, why], big); this.kick = 1; }
  _css(e, k, v) { if (e['_' + k] !== v) { e['_' + k] = v; e.style[k] = v; } }
  _txt(e, t) { if (e._t !== t) { e._t = t; e.textContent = t; } }
  update(dt, hide, W, H) {
    const { ctx, c } = this, S = ctx.score, P = ctx.player, css = this._css; hide ||= !!P.dead; css(this.pts, 'opacity', hide || c.view.inScope ? '0' : '1'); this.show += (S.points - this.show) * (1 - Math.exp(-9 * dt)); if (Math.abs(S.points - this.show) < 1) this.show = S.points; this._txt(this.n, num(this.show)); const m = S.mult; this._txt(this.m, m > 1 ? 'x' + m : ''); this.kick = Math.max(0, (this.kick || 0) - dt * 5); css(this.m, 'transform', this.kick > 0 ? `scale(${(1 + 0.35 * this.kick).toFixed(2)})` : ''); css(this.bar, 'opacity', S.left > 0 && S.streak > 1 ? '1' : '0'); css(this.barU, 'transform', `scaleX(${clamp(S.left / S.window).toFixed(3)})`); this._txt(this.b, S.best ? (S.beaten ? 'New best' : `Best ${num(S.best)}`) : '');
    for (let i = this.live.length - 1; i >= 0; i--) { const l = this.live[i]; l.t -= dt; l.d.style.opacity = hide ? 0 : clamp(l.t * 3); if (l.t <= 0) { l.d.remove(); this.live.splice(i, 1); } } this.newsT -= dt; css(this.news, 'opacity', this.newsT > 0 && !hide ? '1' : '0');
    for (const k in this.pill) { const t = ctx.power.left[k] || 0, q = this.pill[k]; css(q.d, 'display', t > 0 && !hide ? 'block' : 'none'); if (t > 0) css(q.u, 'transform', `scaleX(${clamp(t / DROPS[k].t).toFixed(3)})`); }
    const h = P.hold, on = !!h?.by && !hide; css(this.grab, 'display', on ? 'block' : 'none'); if (on !== this.held) { this.held = on; this.hud.root.classList.toggle('held', on); } if (on) css(this.gu, 'transform', `scaleX(${clamp(h.k).toFixed(3)})`);
    const o = hide ? null : c.rush.on, ro = !!o; css(this.rush, 'display', ro ? 'block' : 'none'); css(this.way, 'display', ro ? 'block' : 'none'); if (ro !== this.ro) { this.ro = ro; this.hud.root.classList.toggle('rushing', ro); } if (!o) return;
    this.newT -= dt; this._txt(this.rs, this.newT > 0 ? 'Reach the flare, or they all go wild' : 'Reach the flare'); this._txt(this.rb, clock(Math.max(0, Math.ceil(o.left)))); const hot = o.left < 15; if (hot !== this.hot) { this.hot = hot; this.rush.classList.toggle('hot', hot); }
    _v.set(o.pos.x, o.pos.y + 2.2, o.pos.z).project(ctx.camera); let x = _v.x, y = _v.y; if (_v.z > 1) { x = -x; y = -Math.abs(y) - 0.2; const l = Math.max(Math.abs(x), Math.abs(y), 0.01); x /= l; y /= l; } const mx = 1 - 2 * 46 / W, my = 1 - 2 * 74 / H; x = clamp(x, -mx, mx); y = clamp(y, -my * 0.45, my * 0.7); css(this.way, 'transform', `translate(${((x * 0.5 + 0.5) * W).toFixed(0)}px,${((0.5 - y * 0.5) * H).toFixed(0)}px)`); this._txt(this.wd, `${Math.round(o.d || 0)} m`);
  }
}
