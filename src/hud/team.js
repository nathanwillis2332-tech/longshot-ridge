// Two to four players on the glass: the one button that appears when you can do something for a friend (help him up, hand over ammunition, mark a hostile), the ring while one lies and another helps, the marks they have set, and everybody's results on the page at the end.
// What it all means is decided in net/team.js; net/duo.js makes it and calls update(). Built the first time a friend is really there; alone, nothing of this is on the page.
import * as THREE from 'three';
import { FONT } from './font.js';
import { WEAPONS } from '../core/ammo.js';
import { clamp } from '../core/noise.js';
import { bearing, compassWord } from './compass.js';
import { mode } from '../core/mode.js';
const SH = 'text-shadow:0 0 .35em rgba(10,20,30,.85),0 .06em .14em rgba(8,12,18,.8)', CSS = `
#ui .tm{font-family:${FONT};text-transform:none;letter-spacing:.05em;color:#d6efff;${SH};pointer-events:none}
#ui .tmring{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);width:92px;text-align:center;display:none}
#ui .tmring svg{display:block;width:92px;height:92px;fill:none;stroke-width:5;stroke-linecap:round;transform:rotate(-90deg);filter:drop-shadow(0 0 3px rgba(8,12,18,.8))}
#ui .tmring b{position:absolute;left:0;right:0;top:46px;transform:translateY(-50%);font-weight:400;font-size:30px;line-height:1;letter-spacing:0;font-variant-numeric:tabular-nums}
#ui .tmring p{position:absolute;left:50%;top:102px;transform:translateX(-50%);width:max-content;max-width:min(24em,78vw);margin:0;font-size:clamp(13.5px,2.2vh,20px);line-height:1.35;padding:.3em 1em;border-radius:99px;background:rgba(12,16,22,.5)}
#ui .tmhint{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(10px,3.05vh) + 8.4vh + env(safe-area-inset-bottom)*.6);font-size:clamp(12.5px,2vh,18px);line-height:1.2;white-space:nowrap;padding:.5em 1.1em;border-radius:99px;background:rgba(12,16,22,.5);display:none}#ui .tmhint i{font-style:normal;display:inline-block;border:1px solid currentColor;border-radius:4px;padding:.1em .5em;margin-right:.6em}
#ui.touchui .tmhint{bottom:calc(max(10px,3.05vh) + 122px + env(safe-area-inset-bottom)*.6)}
@media (orientation:portrait){#ui .tmring{top:37%}#ui.touchui .tmhint{bottom:auto;top:calc(max(8px,1.6vh) + 150px + env(safe-area-inset-top))}}   /* upright the buttons reach across the whole width */
#ui .tc b.tmb{color:#bfe6ff;border-color:rgba(150,215,255,.85);background:rgba(16,34,48,.5)}#ui .tc b.tmb.on{background:rgba(120,200,255,.45)}#ui .tc b.tmb.call{animation:tmc .7s infinite alternate}@keyframes tmc{to{background:rgba(90,170,220,.6)}}
#ui .tmk{position:absolute;left:0;top:0;width:0;height:0;display:none;font-size:clamp(11.5px,1.7vh,15px);will-change:transform}
#ui .tmk i{position:absolute;width:13px;height:13px;margin:-6.5px;border:2px solid var(--c,#96d7ff);box-sizing:border-box;transform:rotate(45deg);box-shadow:0 0 0 1px rgba(8,16,24,.6),inset 0 0 0 1px rgba(8,16,24,.4)}#ui .tmk span{position:absolute;top:-26px;left:-50px;width:100px;text-align:center;color:var(--c,#bfe6ff)}
#ui.sheeted .tm,#ui.summed .tm{display:none!important}
#ui .sum .tmend{margin-top:.5em;border-top:1px solid rgba(244,246,248,.22);padding-top:.35em}#ui .sum .body .tmend{grid-column:1/-1;margin-top:0}
@media (max-height:520px){#ui .sum.two{max-height:calc(100% - 8px);overflow:auto}#ui .sum.two .body .arms{display:none!important}#ui .sum.two .body .tmend{grid-column:auto;grid-area:arms;border-top:0;padding-top:0}#ui .sum.two:not(:has(.body)) .rank ul,#ui .sum.two:not(:has(.body)) .tmend tr:last-child{display:none}}
#ui .sum .tmend td:last-child{color:#d6efff}#ui .sum .tmend.many{overflow-x:auto}#ui .sum .tmend.many table{font-size:.86em}#ui .sum .tmend.many td,#ui .sum .tmend.many th{padding-left:.55em;white-space:nowrap}#ui .sum .tmsay{margin:0;font-size:clamp(12px,1.75vh,15px);text-transform:none;letter-spacing:.05em;color:#bfe6ff}
`;
const ICON = {
  up: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="23" cy="8" r="2.7" fill="currentColor" stroke="none"/><path d="M22 13l-5 6 4 3-2 5.5M17 19l-6 2.5M4 26h9"/><path d="M8 17V6M4.5 9.5L8 6l3.5 3.5"/></svg>',
  give: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M6 12.5h8v14H6zM6 17h8M6 21.5h8M8 12.5V9l2-3 2 3v3.5"/><path d="M18 17h9M23.5 13l4 4-4 4"/></svg>',
  mark: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M16 4.5L24 13l-8 8.5L8 13z"/><circle cx="16" cy="13" r="1.9" fill="currentColor" stroke="none"/><path d="M16 25v3.5M11 28.5h10"/></svg>',
};
const _v = new THREE.Vector3(), num = (n) => Math.round(n).toLocaleString('en-US');
export class TeamHud {
  constructor(ctx, combat, hud) { this.ctx = ctx; this.c = combat; this.hud = hud; this.shown = []; this.places = Array.from({ length: 8 }, () => ({ f: null, s: null })); this.built = false; }
  _build() {
    this.built = true; const R = this.hud.root, el = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p?.append(e); return e; }; el('style', '', document.head).textContent = CSS;
    this.ring = el('div', 'tm tmring', R); const N = 'http://www.w3.org/2000/svg', s = document.createElementNS(N, 'svg'); s.setAttribute('viewBox', '0 0 92 92'); this.arcs = [['rgba(8,14,20,.55)', 1], ['#ff8d79', 0], ['#96d7ff', 0]].map(([c]) => { const a = document.createElementNS(N, 'circle'); for (const [k, v] of [['cx', 46], ['cy', 46], ['r', 41], ['stroke', c], ['pathLength', 100], ['stroke-dasharray', '100 100']]) a.setAttribute(k, v); s.append(a); return a; }); this.ring.append(s); this.sec = el('b', '', this.ring); this.txt = el('p', '', this.ring);
    this.hint = el('div', 'tm tmhint', R); this.hintK = el('i', '', this.hint); this.hintT = document.createTextNode(''); this.hint.append(this.hintT); this.pins = Array.from({ length: 8 }, () => { const e = el('div', 'tm tmk', R); el('i', '', e); return { e, t: el('span', '', e) }; });
    const T = this.hud.touch; if (T.on) { /* the only new button on a phone, beside Reload; it is there only while there is something to do */
      const b = (this.b = el('b', 'r d tmb', T.el)); b.dataset.k = 'Friend'; b.style.cssText = 'display:none;--s:54px;--lx:232px;--ly:140px;--px:226px;--py:172px'; let id = null; const team = () => this.ctx.duo?.team, off = (e) => { if (e && e.pointerId !== id) return; id = null; b.classList.remove('on'); const m = team(); if (m) m.held = false; }; this.off = () => off();
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); const m = team(); if (id != null || !m) return; id = e.pointerId; try { b.setPointerCapture(id); } catch {} b.classList.add('on'); if (m.act?.k === 'up') m.held = true; else if (m.act?.k === 'give') m.give(); else m.mark(); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, off); b.addEventListener('pointermove', (e) => e.stopPropagation()); }
  }
  _set(e, k, v) { if (e['_' + k] !== v) { e['_' + k] = v; e.style[k] = v; } }
  _put(e, t) { if (e._t !== t) { e._t = t; e.textContent = t; } }
  _arc(i, k) { const v = `${(100 * clamp(k)).toFixed(1)} 100`, a = this.arcs[i]; if (a._d !== v) { a._d = v; a.setAttribute('stroke-dasharray', v); a.style.opacity = k > 0.002 ? 1 : 0; } }
  update(dt, hide, W, H) {
    const D = this.ctx.duo, on = !!D?.live && D.mates.length > 0; if (!on) { if (this.built && this.was) this._none(); this.was = false; return; } if (!this.built) this._build(); this.was = true;
    const T = D.team, P = D.me, touch = this.hud.touch.on, act = hide ? null : T.act; this._rings(hide, T, P, D);
    // --- what you can do for him now
    const k = act && !T.helping ? act.k : null; if (touch) { const kb = act?.k || null; if (kb !== this.k) { this.k = kb; if (kb) this.b.innerHTML = ICON[kb]; this._set(this.b, 'display', kb ? 'flex' : 'none'); this.b.classList.toggle('call', kb === 'up'); this.b.setAttribute('aria-label', { up: `Hold to help ${act?.m?.inText || 'your friend'} up`, give: 'Give ammunition', mark: 'Mark for your friends' }[kb] || ''); if (!kb) this.off(); } }
    const words = k === 'up' ? (touch ? `Hold the blue button to help ${act.m.inText} up` : `Hold to help ${act.m.inText} up`) : k === 'give' ? `Give ${act.m.inText} ${act.n} rounds, ${WEAPONS[act.gun].name}` : k === 'mark' && !touch ? (D.mates.length > 1 ? 'Mark for everybody' : 'Mark for your friend') : '', free = words && this.hud.pr.style.opacity !== '1'; this._set(this.hint, 'display', free ? 'block' : 'none'); if (free) { const key = touch ? '' : { up: 'E', give: 'H', mark: 'V' }[k]; this._put(this.hintK, key); this._set(this.hintK, 'display', key ? 'inline-block' : 'none'); if (this.hintT.data !== words) this.hintT.data = words; }
    this._marks(hide, T, W, H); this._end(D, T);
  }
  _none() { for (const e of [this.ring, this.hint, ...this.pins.map((p) => p.e)]) this._set(e, 'display', 'none'); if (this.b) { this._set(this.b, 'display', 'none'); this.k = null; this.off(); } this.shown.length = 0; }
  /** Red: the time he has left. Blue: how far he is up again. The same on both screens. */
  _rings(hide, T, P, D) {
    const M = T.helpee || D.mate, by = T.handBy?.name || 'Your friend', many = D.mates.length > 1, mine = !!P.dead && !P.dead.over && D.standing.length > 0, his = T.helping, show = !hide && (mine ? P.dead.t > 0.5 : his); this._set(this.ring, 'display', show ? 'block' : 'none'); if (!show) return; const out = mine && T.out > 0;
    if (mine) { this._arc(1, out ? 0 : T.k > 0 ? 0 : T.left / T.bleed); this._arc(2, out ? 1 - T.out / Math.max(1, (mode.rules.out ?? 20)) : T.k); this._put(this.sec, String(Math.ceil(out ? T.out : T.k > 0 ? (1 - T.k) * 4 : T.left))); this._put(this.txt, out ? `You bled out. Back beside ${many ? 'the others' : 'your friend'} in ${Math.ceil(T.out)}` : T.k > 0 ? `${by} is helping you up` : many ? 'You are down. Any of the others can help you up' : 'You are down. Your friend can help you up'); }
    else { const k = Math.max(T.giveK, M.k); this._arc(1, 0); this._arc(2, k); this._put(this.sec, String(Math.max(0, Math.ceil((1 - k) * 4)))); this._put(this.txt, this.hud.touch.on ? `Helping ${M.inText} up. Keep holding` : `Helping ${M.inText} up. Keep E pressed`); }
  }
  /** What he has marked: a blue diamond with the distance, for some seconds, also through walls. */
  _marks(hide, T, W, H) {
    const t = performance.now() / 1000, L = this.shown, cam = this.ctx.camera, me = this.ctx.duo.me.pos; L.length = 0; if (!hide) for (const [id, s] of T.spots) { if (s.by !== 'mate' || s.until < t || L.length >= this.pins.length) continue; const f = this.ctx.duo.man(id); if (!f?.alive) continue; const q = this.places[L.length]; q.f = f; q.s = s; L.push(q); }
    if ((L.length || this.had) && (this.cmpT = (this.cmpT || 0) - 1) <= 0) { this.cmpT = 12; this.hud.compass.sig = ''; } this.had = L.length;   // the strip is drawn anew while there is a mark on it: he may walk
    this.pins.forEach((p, i) => { const q = L[i]; if (!q) { this._set(p.e, 'display', 'none'); return; } _v.copy(q.f.pos); _v.y += q.f.seat ? 1.1 : 2.1; _v.project(cam); const x = (_v.x * 0.5 + 0.5) * W, y = (0.5 - _v.y * 0.5) * H, seen = _v.z < 1 && _v.z > -1 && x > 12 && x < W - 12 && y > 34 && y < H - 12; this._set(p.e, 'display', seen ? 'block' : 'none'); if (!seen) return; this._set(p.e, 'transform', `translate(${x.toFixed(0)}px,${y.toFixed(0)}px)`); this._set(p.e, 'opacity', clamp((q.s.until - t) * 1.2).toFixed(2)); this._put(p.t, `${Math.round(q.f.pos.distanceTo(me))} m`); const c = this.ctx.duo.mates.length > 1 ? this.ctx.duo.mateAt(q.s.n)?.colour || '' : ''; if (p.c !== c) { p.c = c; if (c) p.e.style.setProperty('--c', c); else p.e.style.removeProperty('--c'); } });
    const n = T.news; if (n) { T.news = null; const d = n.f.pos.distanceTo(me); this.hud.guide.note(`${n.m?.name || 'Your friend'} marks ${mode.soldiers ? 'a hostile' : 'one of them'}: ${Math.round(d / 5) * 5} m ${compassWord(bearing(n.f.pos.x - me.x, n.f.pos.z - me.z))}`, 3); }
  }
  /** The page at the end shows everybody, whatever page the mode has: a table under its own. */
  _end(D, T) {
    const S = this.hud.sum; if (!S.open) { if (this.tab) { this.tab.remove(); this.say.remove(); this.tab = null; S.el.classList.remove('two'); } return; } const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
    if (!this.tab) { this.tab = mk('div', 'tmend'); this.tab.append((this.rows = mk('table'))); this.say = mk('p', 'tmsay'); const act = S.el.querySelector('.act') || S.el, body = S.el.querySelector('.body'); S.el.classList.add('two'); if (body) body.append(this.tab); else if (act !== S.el) act.before(this.tab); else S.el.append(this.tab); act.append(this.say); this.key = ''; if (D.guest) S.again.textContent = 'Ask for another round'; }
    T.mine.points = Math.round(this.ctx.score.points); T.mine.kills = this.ctx.score.kills || 0; T.mine.heads = this.ctx.score.heads || 0; const all = [T.mine, ...D.mates.map((m) => m.res)], both = (k) => all.reduce((n, q) => n + q[k], 0), pc = (q) => (q.shots ? `${Math.min(100, Math.round(100 * q.hits / q.shots))} %` : '-'), line = (t, k) => [t, ...all.map((q) => num(q[k])), num(both(k))], rows = [line('Points', 'points'), line(mode.soldiers ? 'Hostiles down' : 'Put down', 'kills'), ['On target', ...all.map(pc), pc({ shots: both('shots'), hits: both('hits') })], line('Friend helped up', 'ups')]; this.tab.classList.toggle('many', all.length > 2);
    const words = D.guest ? (T.asked === 'again' && performance.now() / 1000 - T.askT < 30 ? `Asked. ${D.mateAt(0)?.name || 'Your friend'} starts the next round` : `${D.mateAt(0)?.name || 'Your friend'} starts the next round`) : T.wish?.what === 'again' ? `${T.wish.m?.name || 'Your friend'} wants to play again` : '', key = rows.join() + words; if (key === this.key) return; this.key = key; this.say.textContent = words; this.rows.textContent = ''; const row = (c, t) => { const r = mk('tr'); for (const x of c) r.append(mk(t, '', x)); this.rows.append(r); }; row(['Together', 'You', ...D.mates.map((m) => m.label), all.length > 2 ? 'All' : 'Both'], 'th'); for (const r of rows) row(r, 'td');
  }
}
