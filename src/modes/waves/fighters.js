// Waves: who comes in the wave that is on, with which weapons, and what the last ones do when nobody finds them.
import { clamp } from '../../core/noise.js';
export function fighters(ctx, dir, { wake }) {
  const E = ctx.events; dir.pressT = dir.quietT = 0;
  // ------------------------------------------------------------------ who comes in this wave
  /** Fill dir.list for the wave that is on: the men of its trucks, then men on foot in places drawn anew for every wave, never near him or in his sight (soldiers/deploy.js); the rest sit this one out. */
  function muster() {
    const W = ctx.waves, R = W?.rule || { men: dir.pool.length, trucks: null, spread: 1, react: 1, eyes: 1, rpg: 9, dmr: 9, press: 1e9 }, P = ctx.player?.pos, riders = dir.pool.filter((f) => f.o0.truck?.isBeast), inTruck = [...dir.pool.filter((f) => f.o0.truck && !f.o0.truck.isBeast && (!R.trucks || R.trucks.includes(f.o0.truck.id))), ...riders.slice(0, R.riders ?? 4)]; dir.rule = R; dir.skill = { react: R.react, eyes: R.eyes }; dir.difficulty = (ctx.settings?.rule?.spread ?? 1) * R.spread;
    const foot = dir.deploy.muster(dir.foot, Math.max(0, R.men - inTruck.length), P), on = [...inTruck, ...foot].slice(0, R.men), set = new Set(on);
    // who carries what: launchers and marksmen up to the numbers of the wave, never a driver or the man at the mounted gun
    for (const f of dir.pool) { f.setRole(null); f.setArm(f.arm0); } const free = (f) => !f.o0.truck?.isBeast && (!f.o0.seat || !['drive', 'gunner'].includes(f.o0.seat.pose)); for (const [arm, max] of [['rpg', R.rpg], ['dmr', R.dmr]]) { let have = on.filter((f) => f.arm === arm); for (const f of have.slice(max)) f.setArm('ak'); const L = on.filter((f) => free(f) && (f.arm === 'ak' || f.arm === 'ar') && !f.o0.post?.indoor); for (let n = Math.min(have.length, max); n < max && L.length; n++) L.splice(Math.floor(dir.rng() * L.length), 1)[0].setArm(arm); }
    { const L = on.filter((f) => free(f) && (f.arm === 'ak' || f.arm === 'ar') && !f.o0.post?.indoor); for (const role of ['radio', 'heavy', 'grenadier', 'runner']) for (let n = Math.ceil((R[role] || 0) * (ctx.settings.difficulty === 'easy' ? 0.5 : 1)); n > 0 && L.length; n--) L.splice(Math.floor(dir.rng() * L.length), 1)[0].setRole(role); }   // and the men with a trade of their own (roles.js)
    dir.list.length = 0; for (const s of dir.squads) s.members = [];
    for (const f of dir.pool) { f.o = f.o0; if (!set.has(f)) { f.bench(); continue; } dir.list.push(f); f.squad.members.push(f); }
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

  return { muster() { dir.pressT = dir.quietT = 0; muster(); }, update(dt) { press(dt); lost(dt); } };
}
