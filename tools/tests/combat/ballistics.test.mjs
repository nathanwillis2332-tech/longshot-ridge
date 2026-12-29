// node tools/tests/combat/ballistics.test.mjs
import { flyTo, solve, RangeCard } from '../../../src/combat/ballistics.js';
const card = new RangeCard(); let bad = 0; const f = (x, n = 2) => x.toFixed(n).padStart(8);
console.log('zero angle', (card.zeroAngle * 1000).toFixed(3), 'mrad');
console.log('   range  dial mr   time s  speed   miss cm (exact dial)  miss cm (nearest click)  downhill 7deg cm  drift cm @4 m/s');
for (let r = 100; r <= 900; r += r === 400 ? 30 : r === 430 ? 70 : 100) {
  const m = card.mils(r), e = flyTo(r, card.zeroAngle + m / 1000), q = flyTo(r, card.zeroAngle + Math.round(m * 10) / 1e4), s = flyTo(r, card.zeroAngle + m / 1000, { slope: -0.122 }), w = flyTo(r, card.zeroAngle + m / 1000, { wind: 4 });
  console.log(f(r, 0), f(m), f(e.t, 3), f(e.v, 0), f(e.y * 100, 3), '            ', f(q.y * 100), '             ', f(s.y * 100), '       ', f(w.z * 100, 1));
  if (r >= 200 && r <= 700 && Math.abs(e.y) > 0.03) bad++; if (Math.abs(card.rangeFor(m) - r) > 1.5 ) { bad++; console.log('rangeFor mismatch', r, card.rangeFor(m)); }
}
console.log(bad ? 'FAIL ' + bad : 'PASS'); process.exit(bad ? 1 : 0);
