// node tools/tests/audio/render.mjs  -> shots/fx-audio/wav/*.wav + timing
import fs from 'node:fs'; import { BANK, render } from '../../../src/audio/synth.js'; import { SR } from '../../../src/audio/dsp.js';
const dir = new URL('../../../shots/fx-audio/wav/', import.meta.url); fs.mkdirSync(dir, { recursive: true }); const only = process.argv.slice(2); let tot = 0, bytes = 0;
for (const [n, [, k]] of Object.entries(BANK)) { if (only.length && !only.includes(n)) continue; const t0 = performance.now(); for (let v = 0; v < k; v++) { const ch = render(n, v), N = ch[0].length, b = Buffer.alloc(44 + N * 2 * ch.length); let bad = 0; bytes += N * ch.length * 4;
    b.write('RIFF', 0); b.writeUInt32LE(36 + N * 2 * ch.length, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(ch.length, 22); b.writeUInt32LE(SR, 24); b.writeUInt32LE(SR * 2 * ch.length, 28); b.writeUInt16LE(2 * ch.length, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(N * 2 * ch.length, 40);
    for (let i = 0; i < N; i++) for (let c = 0; c < ch.length; c++) { let x = ch[c][i]; if (!Number.isFinite(x)) { bad++; x = 0; } b.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x * 32767))), 44 + (i * ch.length + c) * 2); } if (bad) console.log('NON FINITE', n, v, bad); fs.writeFileSync(new URL(`${n}_${v}.wav`, dir), b); }
  const dt = performance.now() - t0; tot += dt; console.log(n.padEnd(14), k, dt.toFixed(0) + ' ms'); }
console.log('total', tot.toFixed(0), 'ms', (bytes / 1e6).toFixed(1), 'MB');
