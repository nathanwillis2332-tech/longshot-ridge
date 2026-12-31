#!/usr/bin/env node
// Does the finished build start in this mode? Opens it like a phone at the lowest quality, plays three seconds, draws one picture; any error, missing file, wrong mode or empty picture fails.
//   node tools/tests/start.mjs mission|waves|zombies [--base http://127.0.0.1:8080/]     without --base: dist/ of this repo. "{mode}" in the address stands for the mode. Picture: shots/start_<mode>.png
import fs from 'node:fs'; import path from 'node:path'; import { launch } from './lib/browser.mjs'; import { serve } from './lib/serve.mjs'; import { takeSlot } from './lib/slot.mjs';
const mode = process.argv[2], root = path.resolve(import.meta.dirname, '../..'), at = process.argv.indexOf('--base'), wait = +(process.env.CHECK_WAIT || 600) * 1000; if (!['mission', 'waves', 'zombies'].includes(mode)) { console.log('usage: node tools/tests/start.mjs mission|waves|zombies [--base <address>]'); process.exit(2); }
if (at < 0 && !fs.existsSync(path.join(root, 'dist/index.html'))) { console.log('FAIL no dist/index.html: run "npm run build" first'); process.exit(1); }
await takeSlot(); const site = at < 0 ? await serve(path.join(root, 'dist')) : { url: process.argv[at + 1].replace('{mode}', mode).replace(/\/*$/, '/'), close() {} }; const b = await launch(), said = []; let r, t0 = Date.now();
try {
  const p = await (await b.newContext({ viewport: { width: 420, height: 760 }, hasTouch: true })).newPage(); p.setDefaultTimeout(wait);
  p.on('pageerror', (e) => said.push('page: ' + String(e.message).slice(0, 300))); p.on('response', (q) => { if (q.status() >= 400 && !/favicon/.test(q.url())) said.push(q.status() + ' ' + q.url()); });
  await p.goto(`${site.url}?mode=${mode}&q=low&auto=0&phone=1&seed=7`, { timeout: wait }); await p.waitForFunction(() => window.game?.ready || window.game?.failed, null, { polling: 300 }); console.log(`${mode} ready after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  r = await p.evaluate(() => { const g = game; g.advance(3); g.draw(1 / 60); const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'); x.drawImage(document.getElementById('view'), 0, 0, 32, 32); const d = x.getImageData(0, 0, 32, 32).data; let a = 255, z = 0; for (let i = 0; i < d.length; i += 4) { const v = (d[i] + d[i + 1] + d[i + 2]) / 3; a = Math.min(a, v); z = Math.max(z, v); }
    return { errors: g.errors.slice(0, 5), failed: !!g.failed, time: g.time, range: Math.round(z - a), is: g.perks ? 'zombies' : g.waves ? 'waves' : 'mission', left: g.enemies?.remaining, png: document.getElementById('view').toDataURL('image/png') }; });
  fs.mkdirSync(path.join(root, 'shots'), { recursive: true }); fs.writeFileSync(path.join(root, 'shots', `start_${mode}.png`), Buffer.from(r.png.split(',')[1], 'base64')); delete r.png;
} catch (e) { said.push(String(e.message).slice(0, 400)); } await b.close().catch(() => {}); site.close();
let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + ' ' + JSON.stringify(x ?? '')); };
ok('no error on the page, every file there', !said.length, said.slice(0, 6)); if (r) { ok('no error in the game', !r.errors.length && !r.failed, r.errors); ok('three seconds played', r.time > 2.9, r.time); ok('it is ' + mode, r.is === mode, r.is); ok('there is something to see', r.range > 20, r.range); ok('somebody to fight', r.left > 0, r.left); }
console.log(bad ? 'BAD ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
