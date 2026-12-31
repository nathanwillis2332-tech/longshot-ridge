/*
 ctx.trucks: the convoy, or pick-ups left standing (mode.convoy decides). list[i] = Truck {id, name, root, body, v (Vehicle), seats, speed, state, cover(threat), gun?, onDriverDown(), steerAngle, wheels,
 openDoor(seatId, 0..1), wheelGrips, popTyre(i), ignite(cause), explode(), resolve(p, r, h)}; alarm(pos), halt(), resolve(p, r, h), reset().
 ?truckshow=1 parks all five side by side near the spawn.
*/
import * as THREE from 'three';
import { makeRng } from '../core/noise.js';
import { heightAt, roadPoint, roadU } from '../world/height.js';
import { CITY, JUNGLE } from '../core/map.js';
import { SPECS } from './specs.js';
import { Convoy, START_X, SPACING, CRUISE } from './convoy.js';
import { loadTrucks } from './model.js';
import { Truck } from './truck.js';
import { mode } from '../core/mode.js';

export default async function init(ctx) {
  const show = ctx.params?.has('truckshow'), P = ctx.physics, seed = (ctx.rng() * 1e9) | 0; const { kits, shared } = await loadTrucks(ctx);
  const all = SPECS.map((s) => new Truck(ctx, s, kits[s.name], shared, seed + s.id * 101, show)), list = [...all]; const convoy = new Convoy(ctx, list, makeRng(seed)); const rp = {}, q = new THREE.Quaternion(), pos = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0); let parked = false, turn = 0;
  const layout = () => {
    const C = (!show && mode.convoy?.(ctx)) || {}; /* { only: ids that come, seed, stops: where each halts, soon: seconds until they should be there, parked: [[x along the road, metres beside it, turned by]] } */ list.length = 0; for (const t of all) if (!C.only || C.only.includes(t.id)) list.push(t); else t.bench();   // the same array for everybody who holds it
    parked = !!C.parked; convoy.stops = C.stops; const vary = makeRng(seed + (C.seed || 0) + 7177 * turn++); /* every run a little different: how far they have come when it begins, and where they halt; a wave says where (stops), within a truck's length */ convoy.rng = vary; const back = show ? 0 : C.stops ? 0 : 30 * vary(), sh = show ? 0 : C.stops ? (vary() - 0.5) * 9 : (vary() - 0.5) * 40; convoy.shift = sh; convoy.reset();
    if (parked) { list.forEach((t, i) => { const [x, off, turn] = C.parked[i]; roadPoint(x, rp); q.setFromAxisAngle(Y, Math.atan2(-rp.tx, -rp.tz) + turn); const X = rp.x - rp.tz * off, Z = rp.z + rp.tx * off; pos.set(X, heightAt(X, Z) + 0.06, Z); t.reset(pos, q, 0); t.engineOn = false; t.v.hand = 1; t.setState('stopped'); }); return; }
    const P0 = ctx.player?.pos, last = SPACING * (list.length - 1); let xs = list.map((_, i) => START_X - back + SPACING * i); const S = C.stops;
    if (S) { /* near enough that they are at their places before the men on foot give the alarm */ const run = Math.min(START_X - S[0], CRUISE * C.soon, CITY || JUNGLE ? 105 : 1e9); let p = -1e9; xs = list.map((_, i) => (p = Math.max(S[i] + run, p + SPACING))); const over = Math.max(0, p - (CITY || JUNGLE ? 330 : 434)); xs = xs.map((x) => x - over); }
    if (P0) for (const x of xs) { roadPoint(x, rp); if (Math.hypot(rp.x - P0.x, rp.z - P0.z) < 130) { const x0 = Math.max(-15, Math.min(START_X, roadU(P0) - 135 - last)); xs = list.map((_, i) => x0 + SPACING * i); break; } }   // never roll in on top of him
    if (show) list.forEach((t, i) => { const x = (i - 2) * 3.7, z = 20; pos.set(x, heightAt(x, z) + 0.02, z); q.setFromAxisAngle(Y, 0); let y = -1e9; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) y = Math.max(y, heightAt(x + a * 0.7, z + b * t.spec.zf)); pos.y = y; t.reset(pos, q, 0); t.engineOn = false; });
    else list.forEach((t, i) => { const x = xs[i]; roadPoint(x, rp); q.setFromAxisAngle(Y, Math.atan2(-rp.tx, -rp.tz)); pos.set(rp.x, rp.y + 0.03, rp.z); t.reset(pos, q, CRUISE); });
  };
  layout();
  P.preStep.add((dt) => { if (ctx.duo?.guest && ctx.duo.up) ctx.duo.pull(dt); else convoy.step(dt); for (const t of list) t.pre(dt); }); P.postStep.add((dt) => { for (const t of list) t.post(dt); });
  const api = {
    list, all, convoy, show, memory: shared.memory, alarm(p) { if (!show && !parked) convoy.alarm(p); }, halt() { convoy.halt(); }, reset: layout,
    /** keep a walking person (feet position, mutated) outside every truck */
    resolve(p, r = 0.32, h = 1.7) { let any = false; for (const t of list) if (t.resolve(p, r, h)) any = true; return any; },
    update(dt) { for (const t of list) t.update(dt); }, lateUpdate(dt) { for (const t of list) t.lateUpdate(dt); }, preRender(dt) { for (const t of list) t.preRender(dt); },
  };
  ctx.trucks = api; ctx.events.on('alarm', (e) => api.alarm(e?.pos)); ctx.events.on('mission:reset', layout); ctx.events.on('wave:start', layout);
  // COMBAT.explode() calls truck.blast() itself; bare blasts from elsewhere (no ammo field) are translated here
  ctx.events.on('physics:blast', (b) => { if (b.ammo) return; const c = b.center || b.pos; for (const t of list) { const d = Math.max(0, t.root.position.distanceTo(c) - 1.8), R = b.radius || 9; if (d < R) t.blast({ pos: c, ammo: 'fuel', k: (1 - d / R) ** 1.5 * Math.min(1, (b.strength || 9) / 9) }); } });
  return api;
}
