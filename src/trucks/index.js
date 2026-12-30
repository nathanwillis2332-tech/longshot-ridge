/*
 ctx.trucks: the convoy. list[i] = Truck {id, name, root, body, v (Vehicle), seats, speed, state, cover(threat), gun?, onDriverDown(), steerAngle, wheels,
 openDoor(seatId, 0..1), wheelGrips, popTyre(i), ignite(cause), explode(), resolve(p, r, h)}; alarm(pos), halt(), resolve(p, r, h), reset().
 ?truckshow=1 parks all five side by side near the spawn.
*/
import * as THREE from 'three';
import { makeRng } from '../core/noise.js';
import { heightAt, roadPoint } from '../world/height.js';
import { SPECS } from './specs.js';
import { Convoy, START_X, SPACING, CRUISE } from './convoy.js';
import { loadTrucks } from './model.js';
import { Truck } from './truck.js';

export default async function init(ctx) {
  const show = ctx.params?.has('truckshow'), P = ctx.physics, seed = (ctx.rng() * 1e9) | 0; const { kits, shared } = await loadTrucks(ctx);
  const list = SPECS.map((s) => new Truck(ctx, s, kits[s.name], shared, seed + s.id * 101, show)); const convoy = new Convoy(ctx, list, makeRng(seed)); const rp = {}, q = new THREE.Quaternion(), pos = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const layout = () => {
    convoy.rng = makeRng(seed); convoy.reset();
    if (show) list.forEach((t, i) => { const x = (i - 2) * 3.7, z = 20; pos.set(x, heightAt(x, z) + 0.02, z); q.setFromAxisAngle(Y, 0); let y = -1e9; for (const [a, b] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]) y = Math.max(y, heightAt(x + a * 0.7, z + b * t.spec.zf)); pos.y = y; t.reset(pos, q, 0); t.engineOn = false; });
    else list.forEach((t, i) => { const x = START_X + SPACING * i; roadPoint(x, rp); q.setFromAxisAngle(Y, Math.atan2(-rp.tx, -rp.tz)); pos.set(rp.x, rp.y + 0.03, rp.z); t.reset(pos, q, CRUISE); });
  };
  layout();
  P.preStep.add((dt) => { if (ctx.duo?.guest && ctx.duo.up) ctx.duo.pull(dt); else convoy.step(dt); for (const t of list) t.pre(dt); }); P.postStep.add((dt) => { for (const t of list) t.post(dt); });
  const api = {
    list, convoy, show, memory: shared.memory, alarm(p) { if (!show) convoy.alarm(p); }, halt() { convoy.halt(); }, reset: layout,
    /** keep a walking person (feet position, mutated) outside every truck */
    resolve(p, r = 0.32, h = 1.7) { let any = false; for (const t of list) if (t.resolve(p, r, h)) any = true; return any; },
    update(dt) { for (const t of list) t.update(dt); }, lateUpdate(dt) { for (const t of list) t.lateUpdate(dt); }, preRender(dt) { for (const t of list) t.preRender(dt); },
  };
  ctx.trucks = api; ctx.events.on('alarm', (e) => api.alarm(e?.pos)); ctx.events.on('mission:reset', layout);
  // COMBAT.explode() calls truck.blast() itself; bare blasts from elsewhere (no ammo field) are translated here
  ctx.events.on('physics:blast', (b) => { if (b.ammo) return; const c = b.center || b.pos; for (const t of list) { const d = Math.max(0, t.root.position.distanceTo(c) - 1.8), R = b.radius || 9; if (d < R) t.blast({ pos: c, ammo: 'fuel', k: (1 - d / R) ** 1.5 * Math.min(1, (b.strength || 9) / 9) }); } });
  return api;
}
