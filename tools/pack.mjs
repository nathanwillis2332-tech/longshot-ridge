// After `vite build`: folds dist/assets/<folders> into a few pack files. JS stays separate.
// What only one map needs goes into packs of its own (map: 'desert' | 'city'), so nobody downloads the other one.
import fs from 'node:fs'; import path from 'node:path';
const D = path.resolve(import.meta.dirname, '../dist/assets'), MAX = 14e6; const files = {}, packs = []; const HEAD = Buffer.from('LONGSHOTPACK0001'); let cur = [HEAD], size = HEAD.length, map = null;
const DESERT = /^(animals\/|sites\/sites\.dat|world\/(cirrus|mask_far|mask_near|zones)\.webp|world\/(mountains|rocks|terrain)\.dat)/, mapOf = (f) => (f.startsWith('city/') ? 'city' : f.startsWith('jungle/') ? 'jungle' : DESERT.test(f) ? 'desert' : null);
const flush = () => { if (cur.length < 2) return; const file = `pack${packs.length}.bin`; fs.writeFileSync(path.join(D, file), Buffer.concat(cur)); packs.push({ file, size, ...(map && { map }) }); cur = [HEAD]; size = HEAD.length; };
const dirs = fs.readdirSync(D, { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(), all = dirs.flatMap((d) => fs.readdirSync(path.join(D, d)).sort().map((f) => `${d}/${f}`));
for (const m of [null, 'desert', 'city', 'jungle']) { flush(); map = m; for (const f of all) { if (mapOf(f) !== m) continue; const b = fs.readFileSync(path.join(D, f)); if (size + b.length > MAX) flush(); files[f] = [packs.length, size, b.length]; cur.push(b); size += b.length; } }
for (const d of dirs) fs.rmSync(path.join(D, d), { recursive: true });
flush(); fs.writeFileSync(path.join(D, 'pack.json'), JSON.stringify({ packs, files })); console.log(packs.length, 'packs', (packs.reduce((a, p) => a + p.size, 0) / 1e6).toFixed(1), 'MB');
