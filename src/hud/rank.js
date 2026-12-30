// Rank, the way to the next one and the open tasks, as a block for the start sheet and the page at the end of a game.
import { FONT } from './font.js';
const CSS = `
#ui .rank{font-family:${FONT};text-transform:none;letter-spacing:.05em;color:#f6f7f8;max-width:30em;font-size:clamp(12px,1.8vh,17px);line-height:1.35}
#ui .rank .r{display:flex;align-items:center;gap:.7em}#ui .rank svg{width:2.1em;height:2.1em;flex:none;fill:none;stroke:#ffd98a;stroke-width:2;stroke-linejoin:round;stroke-linecap:round}
#ui .rank b{font-weight:400;font-size:1.16em;letter-spacing:.07em;display:block}#ui .rank .r div{flex:1;min-width:0}
#ui .rank i{display:block;height:3px;border-radius:2px;margin:.38em 0 .3em;background:rgba(255,255,255,.22);overflow:hidden}#ui .rank i u{display:block;height:100%;background:#ffd98a;transform-origin:0 50%}
#ui .rank small{font-size:.86em;color:rgba(246,247,248,.78)}
#ui .rank ul{list-style:none;margin:.7em 0 0;padding:0;display:grid;gap:.34em}#ui .rank li{display:grid;grid-template-columns:1fr auto;gap:0 1em;color:rgba(246,247,248,.86)}#ui .rank li em{font-style:normal;color:#ffd98a;font-variant-numeric:tabular-nums;white-space:nowrap}
#ui .sum .rank{margin-top:12px;padding-top:12px;border-top:1px solid rgba(244,246,248,.18);max-width:none;font-size:clamp(11.5px,1.7vh,15px)}
@media (max-height:520px){#ui .sheet .rank ul,#ui .sum .rank ul{display:none}#ui .sheet .rank{margin-top:0}#ui .sheet .rank small{position:absolute;margin:-3.2em 0 0 13em}}
@media (orientation:portrait) and (max-height:780px){#ui .sheet .rank ul{display:none}}
`;
const num = (n) => Math.round(n).toLocaleString('en-US'); let styled = false;
/** Bars and chevrons that grow with the rank: up to four chevrons, then arcs below them, then bars. */
export function insignia(i, n) { const o = [], k = Math.min(4, i), arcs = Math.max(0, Math.min(3, i - 4)), bars = Math.max(0, i - 8), y0 = 8 + arcs * 0; if (bars) { for (let b = 0; b < Math.min(5, bars); b++) o.push(`M7 ${19 - b * 3.4}h10`); o.push('M4 3h16v18H4z'); } else { if (!k) o.push('M12 5v14M8 9l4-4 4 4'); for (let c = 0; c < k; c++) o.push(`M5 ${y0 + c * 3.1}l7-5 7 5`); for (let a = 0; a < arcs; a++) o.push(`M5 ${y0 + k * 3.1 - 1 + a * 2.6}q7 4.6 14 0`); } void n; return `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${o.join('')}"/></svg>`; }
export function rankBlock() { if (!styled) { styled = true; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); } const e = document.createElement('div'); e.className = 'rank'; return e; }
/** run: experience of the game that just ended, or null. */
export function fillRank(el, C, run = null) {
  const w = C.way, mk = (t, x, p) => { const e = document.createElement(t); if (x != null) e.textContent = x; p.append(e); return e; }; el.textContent = ''; const r = mk('div', null, el); r.className = 'r'; r.insertAdjacentHTML('beforeend', insignia(C.i, C.ranks.length)); const d = mk('div', null, r); mk('b', C.name, d); const bar = mk('u', null, mk('i', null, d)); bar.style.transform = `scaleX(${w.k.toFixed(4)})`; mk('small', (run > 0 ? `+${num(run)} this game. ` : '') + (w.next ? `${num(w.left)} points to ${w.next}` : 'Highest rank'), d);
  const u = mk('ul', null, el); for (const t of C.open) { const li = mk('li', null, u); mk('span', C.text(t), li); mk('em', `${Math.min(t.n, Math.floor(t.have))} / ${t.n}`, li); }
}
