// WAVES: what stands on the page at the end of a run.
import { WaveSheet } from '../../waves/sheet.js';
import { clock, big } from '../../hud/summary.js';
import { DIFFICULTY } from '../../core/settings.js';
export class SoldierWavesSheet extends WaveSheet {
  where(W) { return `Wave ${W.n} of ${W.total}`; }
  title({ s, W, lost, wave }) { return lost ? `Down in wave ${wave}` : `All ${W.total} waves clear, ${DIFFICULTY[s.diff].label}`; }
  fillRows({ s, W, lost, wave, rows, old, put, more, less }) {
    const S = this.ctx.score; rows.push(['Points', big(S.points), big(Math.max(S.best, S.points)), S.beaten]); put('Wave', wave, 'wave', more, (v) => `${v} of ${W.total}`); put('Hostiles down', s.down, 'down', more);
    if (!lost && s.from === 1) put('Time', Math.round(s.time), 'time', less, clock); else rows.push(['Time', clock(s.time), old.time != null ? clock(old.time) : '', false]);
    rows.push(['Shots', String(s.shots), '', false]); if (s.shots >= 10) put('Accuracy', this.acc, 'acc', more, (v) => v + ' %'); put('Longest hit', Math.round(s.far), 'far', more, (v) => v + ' m'); if (s.civ) rows.push(['Civilians killed', String(s.civ), '', false]);
  }
}
