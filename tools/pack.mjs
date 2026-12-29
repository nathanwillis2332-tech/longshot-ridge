// After `vite build`: folds dist/assets/<folders> into a few pack files. JS stays separate.
import fs from 'node:fs'; import path from 'node:path';
const D = path.resolve(import.meta.dirname, '../dist/assets'), MAX = 14e6; const files = {}, packs = []; const HEAD = Buffer.from('LONGSHOTPACK0001'); let cur = [HEAD], size = HEAD.length;
const flush = () => { if (cur.length < 2) return; const file = `pack${packs.length}.bin`; fs.writeFileSync(path.join(D, file), Buffer.concat(cur)); packs.push({ file, size }); cur = [HEAD]; size = HEAD.length; };
for (const d of fs.readdirSync(D, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort()) {
  for (const f of fs.readdirSync(path.join(D, d)).sort()) { const b = fs.readFileSync(path.join(D, d, f)); if (size + b.length > MAX) flush(); files[`${d}/${f}`] = [packs.length, size, b.length]; cur.push(b); size += b.length; }
  fs.rmSync(path.join(D, d), { recursive: true });
}
flush(); fs.writeFileSync(path.join(D, 'pack.json'), JSON.stringify({ packs, files })); console.log(packs.length, 'packs', (packs.reduce((a, p) => a + p.size, 0) / 1e6).toFixed(1), 'MB');
