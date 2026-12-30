// Records what a build shows and does, so that two builds can be compared: every shader handed to the graphics card, pictures from fixed places, and a scripted fight.
// node tools/tests/modes/record.mjs <address of the build> <folder for the results> [mission|waves|zombies|-] [desert|city|jungle] [phone|pc] [seconds of fight]
// "-" leaves ?mode= out (the builds from before the modes). Clock and chance are replaced by fixed ones, so the same build gives the same recording.
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import { launch } from '../lib/browser.mjs';
const [url, out, mode = '-', map = 'desert', dev = 'phone', secs = '40'] = process.argv.slice(2), phone = dev === 'phone'; fs.mkdirSync(out, { recursive: true });
const b = await launch(), p = await (await b.newContext({ viewport: phone ? { width: 420, height: 760 } : { width: 960, height: 540 }, hasTouch: phone })).newPage(); p.setDefaultTimeout(900000); const said = []; p.on('pageerror', (e) => said.push(String(e.message)));
await p.addInitScript(() => {
  let a = 12345; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  Date.now = () => 1767000000000; window.__sh = new Set(); const P = WebGL2RenderingContext.prototype, s = P.shaderSource; P.shaderSource = function (x, t) { window.__sh.add(t); return s.call(this, x, t); };
});
const q = new URLSearchParams({ auto: '0', seed: '7', q: phone ? 'low' : 'high', ...(phone && { phone: '1' }), map, bot: '1', god: '1', guide: '0', ...(mode !== '-' && { mode }) });
await p.goto(`${url.replace(/\/$/, '')}/?${q}`, { timeout: 900000 }); await p.waitForFunction(() => window.game?.ready || window.game?.failed, null, { polling: 500 });
const start = await p.evaluate(() => { let t = 1e6; performance.now = () => t; window.__tick = (ms) => { t += ms; }; return { title: document.title, errors: game.errors.slice(0, 4), tris: 0 }; });
const save = (n, d) => fs.writeFileSync(path.join(out, n + '.png'), Buffer.from(d.split(',')[1], 'base64'));
// raindrops fall where chance puts them: none in the pictures
save('0_start', await p.evaluate(() => { const g = game; if (g.world.rain) g.world.rain.amount = 0; for (let i = 0; i < 30; i++) { __tick(1000 / 60); g.update(1 / 60); } for (let i = 0; i < 3; i++) g.draw(1 / 60); return g.canvas.toDataURL('image/png'); })); await p.screenshot({ path: path.join(out, '0_screen.png') });
// the fight first (it must not depend on where the camera has been), then the pictures
const fight = await p.evaluate(async (secs) => {
  const g = game, log = [], r2 = (v) => (typeof v === 'number' ? +v.toFixed(2) : v), vec = (v) => (v && typeof v.x === 'number' ? [r2(v.x), r2(v.y), r2(v.z)] : undefined), who = (e) => (e == null ? undefined : typeof e === 'string' ? e : e.id ?? e.kind ?? e.constructor?.name), emit = g.events.emit.bind(g.events);
  g.events.emit = (n, e, ...x) => { if (n !== 'boot:progress') log.push([r2(g.time), n, vec(e?.pos), who(e?.shooter), who(e?.enemy), e?.n, r2(e?.dmg ?? e?.hp), e?.weapon ?? e?.ammo, e?.part ?? e?.cause].map((v) => (v === undefined ? null : v))); return emit(n, e, ...x); };
  const track = []; for (let k = 0; k < secs * 60; k++) { __tick(1000 / 60); g.update(1 / 60); if (k % 60 === 0) { const P = g.player, L = g.enemies?.list || []; track.push({ t: r2(g.time), me: vec(P.pos), hp: r2(P.health), ammo: [g.combat.weapon.rounds, g.combat.weapon.reserve], left: g.enemies?.remaining, up: L.filter((f) => f.alive).length, sum: r2(L.reduce((a, f) => a + f.pos.x * 1.3 + f.pos.z, 0)), trucks: (g.trucks?.list || []).map((t) => vec(t.root?.position)), wave: g.waves ? [g.waves.n, g.waves.phase] : null, points: r2(g.score?.points) }); } if (k % 600 === 599) await new Promise((f) => setTimeout(f)); }
  g.events.emit = emit; return { log, track, errors: g.errors.slice(0, 6) };
}, +secs);
fs.writeFileSync(path.join(out, 'fight.json'), JSON.stringify(fight).replace(/\],\[/g, '],\n['));
save('1_after', await p.evaluate(() => { const g = game; for (let i = 0; i < 3; i++) g.draw(1 / 60); return g.canvas.toDataURL('image/png'); }));
const places = await p.evaluate(() => { const L = game.sites.plan.filter((c) => c.props.length || c.solids.length), n = 5; return Array.from({ length: n }, (_, i) => L[Math.floor((i + .5) * L.length / n)]).map((c) => [c.id, c.x, c.z]); }); let k = 2;
for (const [id, x, z] of places) { const d = await p.evaluate(([x, z]) => { const g = game; g.freeCam = true; const at = (x, z) => { const y = g.solids.floorAt ? g.solids.floorAt(x, z, 1e8) : 0; return Number.isFinite(y) ? y : 0; }, X = x + 17, Z = z + 21; g.camera.position.set(X, Math.max(at(X, Z) + 2.2, at(x, z) + 4), Z); g.camera.fov = 55; g.camera.updateProjectionMatrix(); g.camera.lookAt(x, at(x, z) + 1.6, z); g.camera.updateMatrixWorld(true); for (let i = 0; i < 4; i++) g.draw(1 / 60); return g.canvas.toDataURL('image/png'); }, [x, z]); save(`${k++}_${String(id).replace(/[^\w.-]/g, '_')}`, d); }
const sh = await p.evaluate(() => [...window.__sh]), ids = sh.map((t) => crypto.createHash('sha1').update(t).digest('hex').slice(0, 12)); fs.mkdirSync(path.join(out, 'shaders'), { recursive: true }); sh.forEach((t, i) => fs.writeFileSync(path.join(out, 'shaders', ids[i] + '.glsl'), t));
const end = await p.evaluate(() => ({ errors: [...game.errors.slice(0, 6), ...(game.lost || game.renderer.getContext().isContextLost() ? ['the graphics card was taken away: record again'] : [])], ui: document.querySelector('#ui')?.innerText?.slice(0, 600), keys: Object.keys(localStorage).sort() })); fs.writeFileSync(path.join(out, 'info.json'), JSON.stringify({ url, mode, map, dev, start, end, said, shaders: ids.sort(), places }, null, 1));
console.log(out, 'shaders', sh.length, 'events', fight.log.length, 'errors', JSON.stringify(end.errors).slice(0, 300), said.length); await b.close();
