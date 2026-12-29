export default async ({ ev, shot, log }) => {
  const run = (alarmAt, T, kill) => ev(([alarmAt, T, kill]) => {
    const g = window.game; g.events.emit('mission:reset'); const out = []; let minUp = 1, latMax = 0, bounce = 0, t = 0; const susp = [];
    const n = T * 60; let stopT = null;
    for (let i = 0; i < n; i++) { g.update(1 / 60); t += 1 / 60; if (Math.abs(t - alarmAt) < 1 / 120) g.events.emit('alarm', { pos: null }); if (kill && Math.abs(t - kill[0]) < 1 / 120) { const k = g.trucks.list[kill[1]]; k.deadCause = 'driver'; k.state = 'disabled'; k.ai.drift = 0.2; }
      for (const k of g.trucks.list) { minUp = Math.min(minUp, k.v.up.y); susp.push(k.v.w[0].len); }
      if (stopT == null && t > 5 && g.trucks.convoy.allStopped) stopT = +t.toFixed(1);
      if (i % 240 === 0 || i === n - 1) out.push(t.toFixed(1) + ' ' + g.trucks.list.map((k) => `${k.v.pos.x.toFixed(0)}/${k.v.speed.toFixed(1)}/${(k.v.pos.z - g.__roadZ(k.v.pos.x)).toFixed(1)}${k.state[0]}`).join('  '));
    }
    susp.sort((a, b) => a - b); return { out, minUp: minUp.toFixed(3), stopT, susp: [susp[0], susp[susp.length >> 2], susp[susp.length >> 1], susp[(susp.length * 3) >> 2], susp[susp.length - 1]].map((x) => x.toFixed(3)) };
  }, [alarmAt, T, kill]);
  await ev(async () => { const m = await import('/src/world/height.js'); window.game.__roadZ = m.roadZ; });
  log(JSON.stringify(await run(-1, 64), null, 1)); log(JSON.stringify(await run(1, 26), null, 1)); log(JSON.stringify(await run(20, 48, [12, 1]), null, 1));
};
