// Counts what happens in a mission and shows it once the area is clear, next to the best results kept on this device.
import { FONT } from './font.js';
import { prefs, DIFFICULTY } from '../core/settings.js';
const CSS = `
#ui .sum{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(520px,84vw);box-sizing:border-box;padding:20px 26px 16px;background:rgba(12,14,17,.84);color:#f4f6f8;border-radius:6px;font-family:${FONT};letter-spacing:.08em;opacity:0;visibility:hidden;transition:opacity .5s,visibility .5s;pointer-events:none}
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
#ui.sheeted .sum{opacity:0!important;pointer-events:none}
`;
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const hud_badge = (hud) => (hud.sumBadge = document.createElement('div'));   // filled by hud/score.js
export class Summary {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; }; this.mk = mk;
    this.el = mk('div', 'sum'); this.head = mk('h3', '', 'Area clear'); this.tab = mk('table'); const act = mk('div', 'act'); this.again = mk('button', '', 'Play again'); this.stay = mk('button', '', 'Look around'); for (const b of [this.again, this.stay]) b.type = 'button'; this.again.onclick = () => hud.restart(); this.stay.onclick = () => this.hide(); this.keys = mk('span', '', 'Enter plays again, Tab closes'); act.append(this.again, this.stay, this.keys); this.el.append(this.head, this.tab, hud_badge(hud), act); hud.root.append(this.el); for (const n of ['pointerdown', 'pointerup', 'mousedown']) this.el.addEventListener(n, (e) => e.stopPropagation());
    this.reset(); const E = ctx.events, me = (e) => e.shooter === 'player';
    E.on('weapon:fired', (e) => { if (me(e) && e.ammo !== 'rocket' && e.ammo !== '40mm') this.s.shots++; }); E.on('enemy:hit', (e) => { if (!me(e) || e.dud) return; const S = this.s; if (this.tick !== ctx.time || e.ammo !== this.tickAmmo) S.hits++; this.tick = ctx.time; this.tickAmmo = e.ammo; const d = e.point ? e.point.distanceTo(ctx.player.eye) : 0; if (d > S.far) S.far = d; });
    E.on('civilian:down', (e) => { if (e.byPlayer) this.s.civ++; }); E.on('player:hit', (e) => { this.s.hurt += e.amount || 0; }); E.on('settings:difficulty', ({ id }) => { const o = Object.keys(DIFFICULTY); if (this.s && o.indexOf(id) < o.indexOf(this.s.diff)) this.s.diff = id; });
  }
  reset() { const g = this.ctx.settings.difficulty || 'normal'; this.s = { time: 0, shots: 0, hits: 0, far: 0, hurt: 0, civ: 0, diff: g, start: this.ctx.settings.start }; this.wait = -1; this.hide(); this.over = false; }
  hide() { if (this.open) { this.open = false; this.el.classList.remove('on'); this.hud.root.classList.remove('summed'); } }
  get acc() { const s = this.s; return s.shots ? Math.min(100, Math.round(s.hits / s.shots * 100)) : 0; }
  line() { const s = this.s; return `${clock(s.time)}, ${s.shots} shots, ${this.acc} % on target`; }
  show() { this.hud.score.fill(this.ctx.score.career.run);
    const s = this.s, key = 'best.' + s.diff, old = prefs.get(key, null) || {}, acc = this.acc, B = { ...old }, rows = [], put = (name, val, k, better, fmt) => { const had = old[k] != null, nu = !s.civ && (!had || better(val, old[k])); if (nu) B[k] = val; rows.push([name, fmt(val), nu ? fmt(val) : had ? fmt(old[k]) : '', nu && had]); };
    put('Time', Math.round(s.time), 'time', (a, b) => a < b, clock); put('Accuracy', acc, 'acc', (a, b) => a > b, (v) => v + ' %'); put('Longest hit', Math.round(s.far), 'far', (a, b) => a > b, (v) => v + ' m'); put('Damage taken', Math.round(s.hurt), 'hurt', (a, b) => a < b, String); { const S = this.ctx.score; rows.unshift(['Points', Math.round(S.points).toLocaleString('en-US'), Math.round(Math.max(S.best, S.points)).toLocaleString('en-US'), S.beaten]); } rows.splice(2, 0, ['Shots', String(s.shots), '', false]); if (s.civ) rows.push(['Civilians killed', String(s.civ), 'No best counted', false]); prefs.set(key, B); this.best = B;
    this.head.textContent = `Area clear, ${DIFFICULTY[s.diff].label}`; this.tab.textContent = ''; const row = (c, t, cls) => { const r = this.mk('tr', cls); for (const x of c) r.append(this.mk(t, '', x)); this.tab.append(r); }; row(['', 'This time', 'Best'], 'th'); for (const [a, b, c, nu] of rows) row([a, b, c], 'td', nu ? 'new' : '');
    const T = this.hud.touch.on, free = T || !document.pointerLockElement; this.again.style.display = this.stay.style.display = free ? '' : 'none'; this.keys.style.display = T ? 'none' : ''; this.open = true; this.el.classList.add('on'); this.hud.root.classList.add('summed');
  }
  update(dt) {
    if (this.over) { if (this.wait > 0 && (this.wait -= dt) <= 0) this.show(); if (this.open && this.ctx.input.hit('Tab')) this.hide(); return; } this.s.time += dt; if (this.hud.n <= 0) { this.over = true; this.wait = 3.2; }
  }
}
