// Who is in a match (src/human/cast.js) and whether every body that can be chosen is complete. No browser.
import fs from 'node:fs'; import path from 'node:path'; import zlib from 'node:zlib';
import { castOf, deadOf, isSingle, DONOR, NEWER, FIGHTERS, TOWN, DEAD } from '../../../src/human/cast.js';
const ROOT = path.resolve(import.meta.dirname, '../../..'), A = path.join(ROOT, 'public/assets'); let bad = 0; const ok = (c, m) => { if (!c) bad++; console.log(c ? 'ok  ' : 'FAIL', m); }, J = JSON.stringify;
const list = (f) => { const u = zlib.gunzipSync(fs.readFileSync(f)); return JSON.parse(u.subarray(4, 4 + u.readUInt32LE(0))); };
for (const [dir, names] of [['human', [DONOR, 'operator', ...FIGHTERS, ...TOWN]], ['modes/zombies/human', [...new Set(Object.values(DEAD).flat()), 'woman']]]) {
  /* there is only one player, a friend at most three times: he may have more */ const D = path.join(A, dir), lods = list(path.join(D, 'lods.dat')), loose = list(path.join(D, 'loose.dat')), wrong = [];
  for (const n of names) {
    const miss = ['.glb', '_c.webp', '_n.webp', '_m.webp'].filter((e) => !fs.existsSync(path.join(D, n + e))); if (miss.length) { wrong.push(n + ' has no ' + miss); continue; }
    const b = fs.readFileSync(path.join(D, n + '.glb')), t = b.subarray(20, 20 + b.readUInt32LE(12)).toString(); if (t.includes('NaN')) { wrong.push(n + ' is broken (NaN)'); continue; }
    const j = JSON.parse(t), tri = [0, 1, 2].map((l) => { const m = j.meshes.find((q) => q.name === 'lod' + l); return m ? j.accessors[m.primitives[0].indices].count / 3 : 0; }), pos = j.accessors[j.meshes[0].primitives[0].attributes.POSITION];
    if (tri.some((v) => !v) || tri[0] > (n === 'operator' ? 60000 : 38100) || lods[n]?.length !== 4 || lods[n][0][0] / 3 > (n === 'operator' ? 30000 : 24000) || lods[n][3][0] / 3 > 7000 || tri[2] > 2600) wrong.push(`${n} detail levels ${tri} ${J(lods[n]?.map((q) => q[0] / 3))}`);
    if (loose[n]?.[0] !== pos.count) wrong.push(n + ' loose cloth list does not fit'); if (pos.max[1] < 1.6 || pos.max[1] > 2.05 || pos.min[1] < -0.06 || Math.abs(pos.max[0] + pos.min[0]) > 0.08) wrong.push(`${n} stands wrong ${J([pos.min, pos.max])}`);
  }
  ok(!wrong.length, `${dir}: ${names.length} bodies complete, three levels, in limits ${wrong.join('; ')}`);
}
const same = [], big = []; let fresh = 0; const seen = new Set();
for (let i = 0; i < 500; i++) { const w = 'ROOM' + i, a = castOf(w, true), b = castOf(w, true), all = new Set([...a.fighters, ...a.town]); if (J(a) !== J(b)) same.push(w); if (all.size > 6 || castOf(w, false).fighters.length + castOf(w, false).town.length > 8) big.push(w); if (a.fighters.some((n) => NEWER.includes(n))) fresh++; if (!a.fighters.includes(DONOR)) big.push(w + ' has no donor'); [...a.fighters, ...a.town].forEach((n) => seen.add(n)); }
ok(!same.length, 'the same room gives everybody the same people'); ok(!big.length, 'never more than 6 bodies on a phone and 8 on a computer ' + big.slice(0, 3)); ok(fresh === 500, 'one of the newer fighters is always there'); ok([DONOR, ...FIGHTERS, ...TOWN].every((n) => seen.has(n)), 'everybody gets his turn');
ok(Object.values(deadOf('x', true)).every((l) => l.length === 1) && J(deadOf('x', true)) === J(deadOf('x', true)), 'the dead: one body for each kind on a phone'); ok(isSingle('human/elder_c.webp') && isSingle('modes/zombies/human/granny.glb') && !isSingle('human/man3.glb') && !isSingle('human/lods.dat'), 'only bodies that are not always there stay outside the packs');
const own = JSON.parse(fs.readFileSync(path.join(ROOT, 'src/modes/zombies/files.json'), 'utf8')); ok(Object.values(DEAD).flat().every((n) => own.own.includes(`human/${n}.glb`) && own.own.includes(`human/${n}_m.webp`)), 'the mode of the dead knows its files');
console.log(bad ? 'BAD ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
