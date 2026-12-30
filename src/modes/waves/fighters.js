// Waves: who comes in the wave that is on, with which weapons, and what the last ones do when nobody finds them.
import * as THREE from 'three';
import { clamp } from '../../core/noise.js';
import { heightAt } from '../../world/height.js';
import { SITES, ROCKS, MAP } from '../../world/layout.js';
import { CITY, JUNGLE } from '../../core/map.js';
const V3 = THREE.Vector3, _v = new V3(), _w = new V3();
export function fighters(ctx, dir, { wake }) {
  const E = ctx.events; dir.pressT = dir.quietT = 0;
  // ------------------------------------------------------------------ who comes in this wave
  /** A place on foot for a man whose post is too close to the player: far enough, dry, and out of his sight if there is one. */
  function outpost(P, k) {
    const S = ctx.solids, r = dir.rng, eye = _w.copy(P).setY(P.y + 1.6), all = [...SITES, ...ROCKS]; let best = null, bs = 1e9;
    for (let i = 0; i < 40; i++) { const s = all[Math.floor(r() * all.length)], a = r() * 6.283, d = s.r * (0.3 + 0.8 * r()), q = ctx.nav?.nearestFree?.(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, 8); if (!q || q.x < MAP.x0 + 15 || q.x > MAP.x1 - 15 || q.z < MAP.z0 + 15 || q.z > (CITY ? -60 : JUNGLE ? -110 : -170)) continue; const D = Math.hypot(q.x - P.x, q.z - P.z); if (D < 120) continue; const y = heightAt(q.x, q.z), seen = S?.clear?.(eye, _v.set(q.x, y + 1.3, q.z)) ? 1 : 0, sc = seen * 260 + Math.abs(D - 190) + r() * 60; if (sc < bs) { bs = sc; best = { x: q.x, z: q.z }; } if (i > 14 && best && bs < 200) break; }
    best ||= { x: dir.squads.at(-1).anchor.x, z: dir.squads.at(-1).anchor.z }; return { pos: new V3(best.x, 1e8, best.z), yaw: Math.atan2(P.x - best.x, P.z - best.z), post: { kind: k % 2 ? 'wall' : 'patrol' } };
  }
  /** Fill dir.list for the wave that is on: the men of its trucks, then villages and posts in turn; the rest sit this one out. */
  function muster() {
    const W = ctx.waves, R = W?.rule || { men: dir.pool.length, trucks: null, spread: 1, react: 1, eyes: 1, rpg: 9, dmr: 9, press: 1e9 }, P = ctx.player?.pos, riders = dir.pool.filter((f) => f.o0.truck?.isBeast), inTruck = [...dir.pool.filter((f) => f.o0.truck && !f.o0.truck.isBeast && (!R.trucks || R.trucks.includes(f.o0.truck.id))), ...riders.slice(0, R.riders ?? 4)], foot = []; dir.rule = R; dir.skill = { react: R.react, eyes: R.eyes }; dir.difficulty = (ctx.settings?.rule?.spread ?? 1) * R.spread;
    const posts = dir.squads.map((s) => s.all.filter((f) => !f.o0.truck && !/^truck/.test(s.id))).filter((l) => l.length), turn = (W?.n || 1) - 1; for (let k = 0; foot.length < 40 && k < 8; k++) for (let i = 0; i < posts.length; i++) { const f = posts[(i + turn) % posts.length][k]; if (f) foot.push(f); }
    const close = (f) => !!P && Math.hypot(f.o0.pos.x - P.x, f.o0.pos.z - P.z) < 95, on = [...inTruck, ...foot.filter((f) => !close(f)), ...foot.filter(close)].slice(0, R.men), set = new Set(on);
    // who carries what: launchers and marksmen up to the numbers of the wave, never a driver or the man at the mounted gun
    for (const f of dir.pool) { f.setRole(null); f.setArm(f.arm0); } const free = (f) => !f.o0.truck?.isBeast && (!f.o0.seat || !['drive', 'gunner'].includes(f.o0.seat.pose)); for (const [arm, max] of [['rpg', R.rpg], ['dmr', R.dmr]]) { let have = on.filter((f) => f.arm === arm); for (const f of have.slice(max)) f.setArm('ak'); const L = on.filter((f) => free(f) && (f.arm === 'ak' || f.arm === 'ar') && !f.o0.post?.indoor); for (let n = Math.min(have.length, max); n < max && L.length; n++) L.splice(Math.floor(dir.rng() * L.length), 1)[0].setArm(arm); }
    { const L = on.filter((f) => free(f) && (f.arm === 'ak' || f.arm === 'ar') && !f.o0.post?.indoor); for (const role of ['radio', 'heavy', 'grenadier']) for (let n = Math.ceil((R[role] || 0) * (ctx.settings.difficulty === 'easy' ? 0.5 : 1)); n > 0 && L.length; n--) L.splice(Math.floor(dir.rng() * L.length), 1)[0].setRole(role); }   // and the men with a trade of their own (roles.js)
    dir.list.length = 0; for (const s of dir.squads) s.members.length = 0; let k = 0;
    for (const f of dir.pool) { f.o = f.o0; if (!set.has(f)) { f.bench(); continue; } if (!f.o0.truck && close(f)) f.o = { ...f.o0, ...outpost(P, k++), site: null }; dir.list.push(f); f.squad.members.push(f); }
    dir.total = dir.list.length;
  }

  /** A wave does not sit and wait: after a while those who have not found him get a rough idea where he is and go looking. */
  function press(dt) {
    if (!ctx.waves || !ctx.player || dir.playerDown || !dir.remaining || dir.time < dir.rule.press || (dir.pressT -= dt) > 0) return; dir.pressT = 24; const P = ctx.player.pos;
    for (const s of dir.squads) { const f = s.members.find((m) => m.alive); if (!f) continue; const k = s.known, d = f.pos.distanceTo(P); if (k && dir.time - k.t < 20) continue; s.report(P, clamp(d * 0.16, 14, 60), false); for (const m of s.members) if (wake(m)) dir.later(dir.rng() * 6, () => wake(m) && m.alarm(0.6)); }
  }
  /** Nobody fired, nobody was hit and nobody saw anybody for a long time with a man or two left somewhere: they have run. A run must never hang on somebody nobody can find. */
  function lost(dt) {
    if (!ctx.waves || dir.remaining > 3 || !dir.remaining || dir.playerDown || dir.list.some((f) => f.alive && f.sees)) { dir.quietT = 0; return; } if ((dir.quietT += dt) < 150) return; const P = ctx.player?.pos, L = dir.list.filter((f) => f.alive); if (L.some((f) => !P || f.pos.distanceTo(P) < 60 || dir.tac.sees(ctx.player.eye, f.eye))) { dir.quietT = 140; return; }
    for (const f of L) f.bench(); dir.remaining = 0; ctx.events.emit('enemies:remaining', { n: 0 }); if (!dir.cleared) { dir.cleared = true; ctx.waves.clear(); } ctx.events.emit('wave:fled', { n: L.length });
  }
  for (const n of ['enemy:hit', 'enemy:down', 'player:hit', 'weapon:fired']) E.on(n, () => { dir.quietT = 0; });

  return { atOnce: true, muster() { dir.pressT = dir.quietT = 0; muster(); }, update(dt) { press(dt); lost(dt); } };
}
