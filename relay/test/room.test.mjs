// The rooms on Cloudflare's own runtime (workerd), started by "wrangler dev" with the settings of wrangler.jsonc: npm test in this folder. Takes about a minute.
import { spawn } from 'node:child_process'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import net from 'node:net'; import { cases } from './cases.mjs';
const here = path.resolve(import.meta.dirname, '..'), keep = 3, store = fs.mkdtempSync(path.join(os.tmpdir(), 'rooms-')), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const port = await new Promise((r) => { const s = net.createServer().listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); }); let p = null, out = '';
const start = async () => {
  p = spawn(process.execPath, [path.join(here, 'node_modules/wrangler/bin/wrangler.js'), 'dev', '--ip', '127.0.0.1', '--port', String(port), '--persist-to', store, '--var', `KEEP_SECONDS:${keep}`, '--show-interactive-dev-session=false'], { cwd: here, env: { ...process.env, WRANGLER_SEND_METRICS: 'false', CI: '1' }, detached: true }); p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { out += d; });
  for (let i = 0; i < 240; i++) { try { if ((await fetch(`http://127.0.0.1:${port}/health`)).ok) return; } catch {} await wait(250); } console.log(out.slice(-3000)); console.log('BAD 1: the service did not start'); stop(); process.exit(1);
}, stop = () => { try { process.kill(-p.pid, 'SIGKILL'); } catch {} };
for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => { stop(); process.exit(1); }); await start();
const bad = await cases({ at: `127.0.0.1:${port}`, keep, restart: async () => { stop(); await wait(500); await start(); } }).catch((e) => { console.log('FAIL', e); return 1; }); stop(); if (bad) console.log(out.slice(-3000)); fs.rmSync(store, { recursive: true, force: true }); process.exit(bad ? 1 : 0);
