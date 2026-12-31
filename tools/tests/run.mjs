#!/usr/bin/env node
/* Runs the checks that end in a clear yes or no; one line per check, then the total. Ends with 1 when one fails.
   node tools/tests/run.mjs                 plain node checks, then the finished build in dist/ in a browser ("npm run build" first)
   node tools/tests/run.mjs --unit          only the plain node checks (seconds, no browser, no build)
   ... --only touch,zombies                 only checks whose name or mode contains one of the words
   ... --base http://127.0.0.1:8080/        a build that is being served elsewhere; "{mode}" in the address stands for the mode
   ... --list                               shows what would run        ... --verbose   shows everything the checks say
   One browser at a time. CHECK_SLOW=2 doubles every time limit (slow machines). What each check looks at stands at the top of its file; README.md lists the rest, which only makes pictures or prints numbers. */
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import path from 'node:path'; import { serve } from './lib/serve.mjs';
const HERE = import.meta.dirname, ROOT = path.resolve(HERE, '../..'), a = process.argv.slice(2), opt = (k) => { const i = a.indexOf('--' + k); return i >= 0 ? a[i + 1] : null; }, SLOW = +(process.env.CHECK_SLOW || 1);
const NODE = ['combat/arsenal.test', 'combat/ballistics.test', 'combat/hits.test', 'combat/pure.test', 'core/dynres.test', 'net/rules.test', 'net/flow.test', 'fx/caps.test', 'sites/check', 'sites/light', 'motion/sway', 'motion/deaths', 'motion/treads'].map((f) => ({ f, limit: 120 })).concat(['desert', 'city', 'jungle'].flatMap((map) => [{ f: 'world/litter', map, limit: 180 }, ...(map === 'city' ? [{ f: 'sites/check', map, limit: 180 }, { f: 'sites/open', map, limit: 120 }, { f: 'sites/kit', map, limit: 240 }] : []), { f: 'enemies/deploy.test', map, limit: 240 }]), [{ f: 'net/relay.test', limit: 180 }, { f: 'net/link.test', limit: 300 }, { f: 'enemies/teams.test', limit: 60 }, { f: 'enemies/tactics.test', map: 'city', limit: 600 }, { f: 'enemies/pack.test', map: 'desert', game: 'zombies', limit: 400 }], ['mission', 'waves', 'zombies'].map((game) => ({ f: 'enemies/same.test', map: 'city', game, limit: 240 })));   // map, game: which map and which mode a check without a browser looks at
// f: file, m: modes it is played in, own: a program that opens its own pages (two players: lib/pair.mjs), args: what it is told, u: address, w h dpr: screen, q: quality, touch: a touch screen, limit: seconds, tries: 2 = measured while the clock runs, so a busy machine may spoil it once, show: lines of the check that are printed also when it passes
const M = ['mission'], W = ['waves'], Z = ['zombies'], ALL = ['mission', 'waves', 'zombies'], G = '?god=1&seed=5';
const PAGE = [
  { f: 'start', m: ALL, limit: 300 }, { f: 'enemies/first', m: ALL }, { f: 'enemies/first', m: Z, u: '?map=city&seed=1' }, { f: 'enemies/first', m: Z, u: '?map=jungle&seed=1' },
  { f: 'world/day', m: ALL }, { f: 'world/day', m: M, u: '?map=city&seed=7' }, { f: 'world/day', m: W, u: '?map=jungle&seed=7' },
  { f: 'animals/all', m: M }, { f: 'enemies/rocketview', m: M, show: /^ +place \d/ }, { f: 'enemies/pressure', m: M }, { f: 'civilians/town', m: M }, { f: 'sites/route', m: M }, { f: 'weapons/crate', m: M }, { f: 'weapons/heavy', m: M },
  { f: 'audio/cover', m: M, u: G }, { f: 'audio/mix', m: M, u: G, tries: 2 }, { f: 'audio/noworker', m: M, u: G },
  { f: 'combat/aim', m: M, u: G + '&aim=1', w: 640, h: 360 }, { f: 'combat/guns', m: M }, { f: 'combat/items', m: M }, { f: 'combat/recoil', m: M, u: G }, { f: 'combat/pc', m: M, u: G + '&overlay=1', w: 1280, h: 720 },
  { f: 'combat/scope', m: M, u: '?touch=1&god=1&seed=5&help=0&aim=0', w: 844, h: 390 }, { f: 'combat/touch', m: M, u: '?touch=1&god=1&seed=5&overlay=1', w: 844, h: 390 }, { f: 'touch/layout', m: ALL, u: '?touch=1&god=1&seed=5', w: 844, h: 340 },
  { f: 'fx/freeze', m: ALL, q: 'high', u: '?phone=1&seed=3', w: 393, h: 760, touch: true },
  { f: 'fx/fight', m: ALL, q: 'high', u: '?phone=1&seed=3', w: 393, h: 760, touch: true, limit: 900 },
  { f: 'trucks/unit', m: M }, { f: 'trucks/bump', m: M },
  ...['desert', 'city', 'jungle'].map((map) => ({ f: 'enemies/places', m: ALL, u: `?map=${map}&seed=7`, limit: 900 })),
  { f: 'sites/near', m: [...M, ...Z], u: '?map=city&seed=7' },
  { f: 'waves/edge', m: W }, { f: 'waves/civil', m: W }, { f: 'waves/stops', m: W },
  { f: 'net/line', m: W, own: 1, limit: 1200, show: /^the service gets/ }, { f: 'net/line', m: M, own: 1, limit: 900, args: ['--rtc', 'free'], show: /^the service gets/ }, { f: 'net/room', m: M, own: 1, limit: 1500 },
  { f: 'net/revive', m: ['mission', 'zombies'], own: 1, limit: 900 }, { f: 'net/share', m: W, own: 1, limit: 900 }, { f: 'net/hostile', m: ['mission', 'zombies'], own: 1, limit: 900 }, { f: 'net/honest', m: W, own: 1, limit: 900, args: ['--lag', '150', '--sec', '60'] }, { f: 'net/honest', m: Z, own: 1, limit: 900 }, { f: 'net/again', m: [...W, ...Z], own: 1, limit: 900 },
  // the two pictures side by side over a line with delay: every mode, every map, another line each
  ...[['mission', 'mobile', 'city'], ['waves', 'relay', 'desert'], ['waves', 'mobile', 'jungle', '--pace', 'both30', '--pause', '1'], ['zombies', 'bad', 'desert']].map(([mode, line, map, ...more]) => ({ f: 'net/sync', m: [mode], own: 1, limit: 900, show: /^( {3}(men|friend|shots)|numbers)/, args: ['--line', line, '--url', '&map=' + map, ...more] })),
  { f: 'end/last', m: M, u: '?seed=7&map=desert&touch=1', w: 393, h: 760, touch: true, limit: 600 }, { f: 'end/last', m: W, u: '?seed=7&map=desert', w: 1280, h: 720, limit: 600 }, { f: 'end/last', m: Z, u: '?seed=7&map=desert&touch=1', w: 393, h: 760, touch: true, limit: 600 },
  { f: 'end/summary', m: M, u: '?seed=7&map=desert' }, { f: 'end/summary', m: [...W, ...Z], u: '?seed=7&map=desert&wave=10&perks=1&touch=1' }, { f: 'end/night', m: Z, u: '?seed=7&map=desert&wave=10&perks=1&touch=1', w: 393, h: 760, touch: true },
  { f: 'end/duo', m: W, u: '?seed=7&map=desert&wave=2&duo=CHECK2&host=1&relay=127.0.0.1:9', limit: 600 }, { f: 'end/duo', m: Z, u: '?seed=7&map=desert&wave=10&perks=1&duo=CHECK1&host=1&relay=127.0.0.1:9', limit: 600 },
  { f: 'z/hard', m: Z }, { f: 'z/guns', m: Z }, { f: 'z/waves_edge', m: Z },
].flatMap((c) => c.m.map((mode) => ({ w: 480, h: 270, limit: 420, q: 'low', u: '?seed=7', ...c, mode })));
const words = opt('only')?.split(','), want = (c) => !words || words.some((q) => c.f.includes(q) || c.mode === q);
const unit = NODE.filter(want), pages = a.includes('--unit') ? [] : PAGE.filter(want), all = [...unit, ...pages]; if (a.includes('--list')) { for (const c of all) console.log((c.mode || 'node').padEnd(8), c.f + (c.map || /map=(\w+)/.exec(c.u || '')?.[1] ? ' ' + (c.map || /map=(\w+)/.exec(c.u)[1]) + (c.game ? ' ' + c.game : '') : ''), `(at most ${c.limit * SLOW} s)`); process.exit(0); }
let site = null, base = opt('base'); if (pages.length && !base) { if (!fs.existsSync(path.join(ROOT, 'dist/index.html'))) { console.log('No finished build in dist/. Run "npm run build" first, or "npm run test:unit" for the checks without a browser.'); process.exit(1); } site = await serve(path.join(ROOT, 'dist')); base = site.url; }
const run = (args, limit, wait, map, game) => new Promise((done) => {
  const p = spawn(process.execPath, args, { cwd: ROOT, env: { ...process.env, CHECK_WAIT: String(wait), ...(map && { MAP: map }), ...(game && { GAME_MODE: game }) }, detached: process.platform !== 'win32' }), t0 = Date.now(); let out = '', late = false; const kill = (s) => { try { process.platform === 'win32' ? p.kill(s) : process.kill(-p.pid, s); } catch {} };
  const add = (d) => { out += d; if (a.includes('--verbose')) process.stdout.write(d); }; p.stdout.on('data', add); p.stderr.on('data', add); const T = setTimeout(() => { late = true; kill('SIGTERM'); setTimeout(() => kill('SIGKILL'), 5000).unref(); }, limit * 1000); live = kill;
  p.on('close', (code) => { clearTimeout(T); live = null; done({ code, out, late, s: Math.round((Date.now() - t0) / 1000) }); });
}); let live = null; for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { live?.('SIGTERM'); process.exit(130); });
const WRONG = /^\s*(FAIL|BAD|FAILED|BOOT ERRORS|RUNTIME ERRORS)\b|^\[pageerror\]|^\s*TOTAL [1-9]\d* /, BROWSER = /Unable to capture screenshot|Target (page|crashed)|browser has been closed|Page crashed/; let bad = 0; const t0 = Date.now();
for (const c of all) {
  const limit = c.limit * SLOW, file = path.join(HERE, c.f + '.mjs'), at = base?.replace('{mode}', c.mode), args = !c.mode ? [file] : c.f === 'start' || c.own ? [file, c.mode, '--base', at, ...(c.args || [])] : [path.join(ROOT, 'tools/shot.mjs'), file, '--base', at, '--mode', c.mode, '--q', c.q, '--w', c.w, '--h', c.h, '--dpr', c.dpr || 1, '--url', c.u, ...(c.touch ? ['--touch'] : [])].map(String);
  let r = await run(args, limit, limit, c.map, c.game), again = ''; const spoilt = r.code && c.tries > 1; if (spoilt || (!r.late && r.code && !r.out.split('\n').some((l) => /^\s*(FAIL|BAD)\b|^\s*TOTAL [1-9]/.test(l)) && BROWSER.test(r.out))) { again = spoilt ? '  second try' : '  second try, the browser itself gave up at first'; r = await run(args, limit, limit, c.map, c.game); }
  const lines = r.out.split('\n'), wrong = lines.filter((l) => WRONG.test(l)), ok = r.code === 0 && !wrong.length && !r.late; if (!ok) bad++;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${(c.mode || 'node').padEnd(8)} ${(c.f + (c.map || /map=(\w+)/.exec(c.u || '')?.[1] ? ' ' + (c.map || /map=(\w+)/.exec(c.u)[1]) + (c.game ? ' ' + c.game : '') : '')).padEnd(28)} ${String(r.s).padStart(4)} s${again}${r.late ? '  stopped: longer than ' + limit + ' s' : ''}`); if (c.show) for (const l of lines.filter((l) => c.show.test(l))) console.log('       ' + l.trim().slice(0, 500)); if (!ok) for (const l of (wrong.length ? wrong : lines.filter(Boolean).slice(-6)).slice(0, 12)) console.log('       ' + l.trim().slice(0, 500));
}
site?.close(); console.log(`${all.length - bad} of ${all.length} checks passed, ${Math.round((Date.now() - t0) / 1000)} s`); process.exit(bad || !all.length ? 1 : 0);
