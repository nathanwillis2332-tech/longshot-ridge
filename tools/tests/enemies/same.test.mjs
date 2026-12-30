// node tools/tests/enemies/same.test.mjs   (GAME_MODE=mission|waves|zombies MAP=...) : two players see the same enemies. Two games with different seeds, so that each would put its men elsewhere; what the host says about who is there is handed to the guest as it would come over the line.
import { boot } from './world.mjs'; const { mode } = await import('../../../src/core/mode.js'), Duo = (await mode.duo()).prototype;
const host = await boot({ seed: 11 }), guest = await boot({ seed: 12 }); let bad = 0; const ok = (n, c, x) => { if (!c) bad++; console.log((c ? 'ok   ' : 'FAIL ') + n + ' ' + JSON.stringify(x ?? '')); };
const make = (ctx, o) => Object.assign(Object.create(Duo), { ctx, up: true, live: true, link: { say() {} }, inbox: [] }, o), show = (g) => g.enemies.list.filter((f) => f.alive).map((f) => [f.id, f.arm || f.kind || '', f.trade || '', f.seat ? 'seat' : '', Math.round(f.pos.x * 10) / 10, Math.round(f.pos.z * 10) / 10]).sort((a, b) => a[0] - b[0]);
const before = JSON.stringify(show(host)) !== JSON.stringify(show(guest)); ok('without each other the two games differ', before);
for (const why of ['mission:reset', 'mission:reset']) {
  host.events.emit(why, { wave: host.waves ? 3 : undefined }); let R = null; const h = make(host, { host: true, guest: false, say(k, o) { if (k === 'R') R = JSON.parse(JSON.stringify(o)); } }); h._muster(why); if (guest.waves) guest.waves.n = R.n;
  const u = make(guest, { host: false, guest: true, must: R.men, mustAll: R.all, mustLeft: R.left, say() {}, puppets() {}, aimPoint: () => null }); guest.duo = u; guest.enemies.reset(); delete guest.duo;
  const a = show(host), b = show(guest), off = a.filter((p, i) => !b[i] || p[0] !== b[i][0] || p[1] !== b[i][1] || p[2] !== b[i][2] || p[3] !== b[i][3] || (!p[3] && Math.hypot(p[4] - b[i][4], p[5] - b[i][5]) > 0.3)); ok('the guest sees everybody where the host has him', a.length === b.length && !off.length, { host: a.length, guest: b.length, off: off.slice(0, 3) }); ok('as many are left on both sides', host.enemies.remaining === guest.enemies.remaining, [host.enemies.remaining, guest.enemies.remaining]);
}
process.exit(bad ? 1 : 0);
