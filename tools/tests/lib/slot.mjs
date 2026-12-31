// At most LR_SLOTS (2) browsers at once on this machine, over all runs of the checks: takes a place, waits when all are taken, gives it back at the end.
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch (e) { return e.code === 'EPERM'; } };
export async function takeSlot(n = +(process.env.LR_SLOTS || 2)) {
  let mine = null; const free = () => { try { if (mine) fs.unlinkSync(mine); } catch {} mine = null; };
  const take = () => { for (let i = 0; i < n; i++) { const f = path.join(os.tmpdir(), `lr-slot-${i}`); try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); return (mine = f); } catch { try { const pid = +fs.readFileSync(f, 'utf8'); if (pid && !alive(pid)) fs.unlinkSync(f); } catch {} } } return null; };
  while (!take()) await new Promise((r) => setTimeout(r, 400)); process.on('exit', free); for (const s of ['SIGINT', 'SIGTERM']) process.on(s, () => process.exit(1)); return free;
}
