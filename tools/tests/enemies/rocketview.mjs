// A rocket man whose cover hides the enemy from him: he must look for a place that sees him and fire. The yard at -122,-452 of the desert town did that: he hopped from one blind place to the next.
export default async ({ ev, log }) => {
  const out = await ev(() => {
    const g = game, E = g.enemies, P = g.player, V = g.THREE.Vector3, out = [], px = -122, pz = -342, blind = [[-118, -453], [-117, -456], [-119, -453], [-119, -456], [-117, -454], [-119, -451], [-119, -454], [-116, -453]]; P.healthSys.god = true;
    for (let r = 0; r < blind.length; r++) {
      g.events.emit('mission:reset', {}); g.advance(1); const f = E.list.find((f) => f.arm === 'rpg' && !f.seat); for (const x of E.list) if (x !== f) x.alive = false;
      const py = g.solids.floorAt(px, pz, 1e8); f.pos.set(blind[r][0], g.solids.floorAt(-122, -452, 1e8), blind[r][1]); P.pos.set(px, py, pz); f.squad.report(P.pos, 4, true); f.alarm(1);
      const s0 = f.shots; let first = null, peek = 0, see = 0;
      for (let i = 0; i < 90 * 30 && f.shots - s0 < 1; i++) { P.pos.set(px, py, pz); if (i % 60 === 0) f.squad.report(P.pos, 4, true); if (i % 30 === 0 && f.mode === 'peek') { peek++; if (g.solids.clear(new V(f.pos.x, f.pos.y + 1.4, f.pos.z), new V(px, py + 1.5, pz))) see++; } g.update(1 / 30); if (first == null && f.shots > s0) first = Math.round(i / 30); }
      out.push({ shots: f.shots - s0, first, peek, see });
    }
    return { out, err: g.errors.slice(0, 3) };
  });
  const ok = !out.err.length && out.out.every((o) => o.shots >= 1); out.out.forEach((o, i) => log(`     place ${i}: ${o.shots ? 'fired after ' + o.first + ' s' : 'never fired in 90 s'}`)); log((ok ? 'ok   ' : 'FAIL ') + 'a rocket man in a blind yard finds a place to fire from ' + JSON.stringify(out)); log(ok ? 'ALL OK' : 'BAD 1');
};
