// ZOMBIES: what stands on the page when the run is over.
import { WaveSheet } from '../../waves/sheet.js';
import { clock } from '../../hud/summary.js';
export class DeadSheet extends WaveSheet {
  where(W) { return `Wave ${W.n}`; }
  title({ rows, wave }) { return rows[0][3] ? `New best, eaten in wave ${wave}` : `Eaten in wave ${wave}`; }
  _rank() { const S = this.hud.score; this.rankAt.append(S.badge('sum')); S.fill(this.ctx.score.career.run); }
  fillRows({ s, wave, rows, put, more }) {
    const SC = this.ctx.score, big = (v) => v.toLocaleString('en-US'); SC.keep(); put('Score', SC.points, 'score', more, big); put('Wave', wave, 'wave', more); put('Dead put down', s.down, 'down', more); put('Head shots', SC.heads, 'heads', more); put('Longest streak', SC.top, 'streak', more);
    rows.push(['Time', clock(s.time), '', false]); if (s.shots >= 10) put('Accuracy', this.acc, 'acc', more, (v) => v + ' %'); put('Longest hit', Math.round(s.far), 'far', more, (v) => v + ' m');
  }
}
