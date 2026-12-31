#!/usr/bin/env node
/* Headless screenshot / test driver.
   node tools/shot.mjs <script.mjs> [--w 1280 --h 720 --dpr 1 --q high --mode mission|waves|zombies --url "?mods=world&auto=0" --touch --log]
   Without --base it uses the development server on --port 5173 (and starts one when nothing answers there); --base http://127.0.0.1:8080/ plays a finished build that is being served there.
   The script exports default async ({page, shot, ev, log, root}) => {...}; shot('name') writes shots/name.png of the CURRENT page after a ctx.draw().
   ev(fn, arg) runs in the page. Only 2 instances may run at once on a machine (see tests/lib/slot.mjs), so keep runs short.
   --mode picks the game; a check that belongs to one mode says so itself (export const mode).
   Ends with 1 when the script throws, logs a line that starts with FAIL or BAD, or when the game notes an error. CHECK_WAIT = seconds the page may take for one step (240). */
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net'; import { pathToFileURL } from 'node:url'; import { launch } from './tests/lib/browser.mjs'; import { takeSlot } from './tests/lib/slot.mjs';
const root = path.resolve(import.meta.dirname, '..'); const a = process.argv.slice(2); const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const w = +opt('w', 1280), h = +opt('h', 720), port = +opt('port', 5173), base = opt('base', `http://127.0.0.1:${port}/`).replace(/\/*$/, '/'), wait = +(process.env.CHECK_WAIT || 240) * 1000; let url = opt('url', '?auto=0&seed=7'); if (!url.includes('auto=')) url += (url.includes('?') ? '&' : '?') + 'auto=0'; if (!url.includes('seed=')) url += '&seed=7'; if (opt('q')) url += '&q=' + opt('q'); const file = a[0] && !a[0].startsWith('--') ? await import(pathToFileURL(path.resolve(a[0])).href) : null, mode = opt('mode', file?.mode); if (mode && !/[?&]mode=/.test(url)) url += '&mode=' + mode;
const alive = () => new Promise((r) => { const s = net.connect(port, '127.0.0.1', () => { s.end(); r(true); }); s.on('error', () => r(false)); });
const free = await takeSlot();
if (!opt('base') && !(await alive())) { spawn(process.execPath, [path.join(root, 'node_modules/vite/bin/vite.js'), '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, detached: true, stdio: 'ignore' }).unref(); for (let i = 0; i < 60 && !(await alive()); i++) await new Promise((r) => setTimeout(r, 250)); }
const b = await launch(); let code = 0; const say = (...x) => { console.log(...x); if (/^\s*(FAIL|BAD)\b|^\s*TOTAL [1-9]\d* /m.test(x.map(String).join(' '))) code = 1; };
const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +opt('dpr', 1), hasTouch: a.includes('--touch') }); page.setDefaultTimeout(wait); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' || a.includes('--log')) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); }); page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 1500)));
// chance is the same in every run, so that a check that fails can be looked at again
await page.addInitScript(() => { let a = 12345; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; });
const ev = (f, x) => page.evaluate(f, x); fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
const shot = async (name, o = {}) => { if (o.draw !== false) await ev(() => { window.game?.draw?.(1 / 60); }); const p = path.join(root, 'shots', name + '.png'); fs.mkdirSync(path.dirname(p), { recursive: true });
  const d = await ev(() => { if (!window.game?.draw) return null; window.game.draw(1 / 60); return document.getElementById('view').toDataURL('image/png'); }); if (o.canvas && d) fs.writeFileSync(p, Buffer.from(d.split(',')[1], 'base64')); else await page.screenshot({ path: p, timeout: wait }); console.log('shot', path.relative(root, p)); return p; };
try {
  await page.goto(base + url, { timeout: wait }); if (!a.includes('--nowait')) await page.waitForFunction(() => window.game?.ready || window.game?.failed, null, { timeout: wait, polling: 200 });
  const errs = await ev(() => window.game?.errors); if (errs?.length) { console.log('BOOT ERRORS', errs); code = 1; }
  if (file) { await file.default({ page, shot, ev, log: say, root }); } else await shot('boot');
  const e2 = await ev(() => window.game?.errors); if (e2?.length > (errs?.length || 0)) { console.log('RUNTIME ERRORS', e2); code = 1; }
} catch (e) { console.log('FAILED', e); code = 1; } await b.close().catch(() => {}); free(); process.exit(code);
