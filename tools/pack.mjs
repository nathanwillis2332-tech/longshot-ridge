// After `vite build`: folds dist/assets/<folders> into a few pack files. JS stays separate.
// What only one map or only some modes need goes into packs of its own (map: 'desert' | 'city' | 'jungle', modes: ['zombies']), so nobody downloads what he does not play.
// Which files belong to a mode: src/modes/<mode>/files.json (own: its versions of files, or files of its own; unused: shared files it never loads).
import fs from 'node:fs'; import path from 'node:path';
const ROOT = path.resolve(import.meta.dirname, '..'), D = path.join(ROOT, 'dist/assets'), MAX = 14e6, HEAD = Buffer.from('LONGSHOTPACK0001'), files = {}, packs = [];
const MODES = fs.readdirSync(path.join(ROOT, 'src/modes'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort(), skip = {};
for (const m of MODES) { const f = path.join(ROOT, 'src/modes', m, 'files.json'), l = fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, 'utf8')) : { own: [], unused: [] }; skip[m] = new Set([...l.own, ...l.unused]); }
const { isSingle } = await import('../src/human/cast.js');   // bodies of which a match needs only some: files of their own, downloaded when they are in it
const DESERT = /^(animals\/|sites\/sites\.dat|world\/(cirrus|mask_far|mask_near|zones)\.webp|world\/(mountains|rocks|terrain)\.dat)/, mapOf = (f) => (f.startsWith('city/') ? 'city' : f.startsWith('jungle/') ? 'jungle' : DESERT.test(f) ? 'desert' : null);
/** 'map|mode,mode', empty = everybody */
const groupOf = (f) => { const m = /^modes\/([^/]+)\/(.*)/.exec(f), who = m ? [m[1]] : MODES.filter((k) => !skip[k].has(f)); return `${mapOf(m ? m[2] : f) || ''}|${who.length === MODES.length ? '' : who.join()}`; };
const walk = (d, p = '') => fs.readdirSync(d, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name), p + e.name + '/') : p ? [p + e.name] : []));
const groups = new Map(), single = []; for (const f of walk(D)) { if (isSingle(f)) { single.push(f); continue; } const g = groupOf(f); if (g.endsWith('|') || g.split('|')[1]) (groups.get(g) || groups.set(g, []).get(g)).push(f); }
for (const g of [...groups.keys()].sort()) {
  const [map, modes] = g.split('|'); let cur = [HEAD], size = HEAD.length; const flush = () => { if (cur.length < 2) return; const file = `pack${packs.length}.bin`; fs.writeFileSync(path.join(D, file), Buffer.concat(cur)); packs.push({ file, size, ...(map && { map }), ...(modes && { modes: modes.split(',') }) }); cur = [HEAD]; size = HEAD.length; };
  for (const f of groups.get(g)) { const b = fs.readFileSync(path.join(D, f)); if (size + b.length > MAX) flush(); files[f] = [packs.length, size, b.length]; cur.push(b); size += b.length; } flush();
}
const keep = new Map(single.map((f) => [f, fs.readFileSync(path.join(D, f))]));
for (const e of fs.readdirSync(D, { withFileTypes: true })) if (e.isDirectory()) fs.rmSync(path.join(D, e.name), { recursive: true });
for (const [f, b] of keep) { fs.mkdirSync(path.dirname(path.join(D, f)), { recursive: true }); fs.writeFileSync(path.join(D, f), b); }
fs.writeFileSync(path.join(D, 'pack.json'), JSON.stringify({ packs, files })); const mb = (l) => (l.reduce((a, p) => a + p.size, 0) / 1e6).toFixed(1);
console.log(packs.length, 'packs', mb(packs), 'MB'); for (const m of MODES) console.log(' ', m, ['desert', 'city', 'jungle'].map((k) => `${k} ${mb(packs.filter((p) => (!p.map || p.map === k) && (!p.modes || p.modes.includes(m))))} MB`).join(', '));
