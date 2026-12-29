#!/usr/bin/env node
/* Headless screenshot / test driver.
   node tools/shot.mjs <script.mjs> [--w 1280 --h 720 --q high --url "?mods=world&auto=0" --port 5173]
   The script exports default async ({page, shot, ev, log}) => {...}; shot('name') writes shots/name.png of the CURRENT page after a ctx.draw().
   ev(fn, arg) runs in the page. Only 2 instances may run at once across all agents (slot lock), so keep runs short. */
import { chromium } from 'playwright-core'; import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import net from 'node:net';
const root = path.resolve(import.meta.dirname, '..'); const a = process.argv.slice(2); const opt = (k, d) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : d; };
const w = +opt('w', 1280), h = +opt('h', 720), port = +opt('port', 5173); let url = opt('url', '?auto=0&seed=7'); if (!url.includes('auto=')) url += (url.includes('?') ? '&' : '?') + 'auto=0'; if (!url.includes('seed=')) url += '&seed=7'; if (opt('q')) url += '&q=' + opt('q');
const alive = () => new Promise((r) => { const s = net.connect(port, '127.0.0.1', () => { s.end(); r(true); }); s.on('error', () => r(false)); });
const SLOTS = 2; let slot = null; const take = () => { for (let i = 0; i < SLOTS; i++) { const f = `/tmp/lr-slot-${i}`; try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); return (slot = f); } catch { try { const pid = +fs.readFileSync(f, 'utf8'); if (pid && !fs.existsSync('/proc/' + pid)) fs.unlinkSync(f); } catch {} } } return null; };
while (!take()) await new Promise((r) => setTimeout(r, 400)); const free = () => { try { if (slot) fs.unlinkSync(slot); } catch {} slot = null; }; process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1));
if (!(await alive())) { spawn('npx', ['vite', '--host', '127.0.0.1', '--port', String(port), '--strictPort'], { cwd: root, detached: true, stdio: 'ignore' }).unref(); for (let i = 0; i < 60 && !(await alive()); i++) await new Promise((r) => setTimeout(r, 250)); }
const exe = fs.readdirSync('/opt/pw-browsers').filter((d) => /^chromium-\d+$/.test(d)).map((d) => `/opt/pw-browsers/${d}/chrome-linux64/chrome`)[0];
const b = await chromium.launch({ executablePath: exe, headless: true, args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--autoplay-policy=no-user-gesture-required'] });
const page = await b.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: +opt('dpr', 1) }); page.setDefaultTimeout(240000); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning' || a.includes('--log')) console.log(`[${m.type()}]`, m.text().slice(0, 1500)); }); page.on('pageerror', (e) => console.log('[pageerror]', String(e.stack || e).slice(0, 1500)));
const ev = (f, x) => page.evaluate(f, x); fs.mkdirSync(path.join(root, 'shots'), { recursive: true });
const shot = async (name, o = {}) => { if (o.draw !== false) await ev(() => { window.game?.draw?.(1 / 60); }); const p = path.join(root, 'shots', name + '.png'); fs.mkdirSync(path.dirname(p), { recursive: true });
  const d = await ev(() => { if (!window.game?.draw) return null; window.game.draw(1 / 60); return document.getElementById('view').toDataURL('image/png'); }); if (o.canvas && d) fs.writeFileSync(p, Buffer.from(d.split(',')[1], 'base64')); else await page.screenshot({ path: p, timeout: 240000 }); console.log('shot', path.relative(root, p)); return p; };
let code = 0; try {
  await page.goto(`http://127.0.0.1:${port}/${url}`, { timeout: 240000 }); if (!a.includes('--nowait')) await page.waitForFunction(() => window.game?.ready || window.game?.failed, null, { timeout: 240000, polling: 200 });
  const errs = await ev(() => window.game?.errors); if (errs?.length) { console.log('BOOT ERRORS', errs); }
  if (a[0] && !a[0].startsWith('--')) { const m = await import(path.resolve(a[0])); await m.default({ page, shot, ev, log: console.log, root }); } else await shot('boot');
  const e2 = await ev(() => window.game?.errors); if (e2?.length > (errs?.length || 0)) console.log('RUNTIME ERRORS', e2);
} catch (e) { console.log('FAILED', e); code = 1; } await b.close().catch(() => {}); free(); process.exit(code);
