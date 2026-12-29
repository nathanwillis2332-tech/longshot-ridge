// ?fxlab=1 : window.fxlab.run('name') triggers one effect at the spawn or on the road, window.fxlab.scope(fov, x, dy) points the scope camera at the road.
import * as THREE from 'three';
import { heightAt, roadZ, normalAt } from '../world/height.js';
export default function lab(ctx, fx) {
  const V = (x, y, z) => new THREE.Vector3(x, y, z), at = (x, dz = 0) => V(x, heightAt(x, roadZ(x) + dz), roadZ(x) + dz); const L = (window.fxlab = { at, handles: [],
    scope(fov = 9, x = 0, up = 1.2, dz = 0) { ctx.freeCam = true; const c = ctx.camera; c.position.set(0, heightAt(0, -0.5) + 0.4, -0.5); const p = at(x, dz); c.lookAt(p.x, p.y + up, p.z); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); if (ctx.pipeline?.scope) Object.assign(ctx.pipeline.scope, { active: 1, haze: 0.6, blurEdge: 1 }); },
    near(x = 1.6, y = 1.5, z = 29, tx = 0, ty = 0.5, tz = 22, fov = 50) { ctx.freeCam = true; const c = ctx.camera; c.position.set(x, heightAt(x, z) + y, z); c.lookAt(tx, heightAt(tx, tz) + ty, tz); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(); if (ctx.pipeline?.scope) ctx.pipeline.scope.active = 0; },
    run(n, x = 0, dz = 0, o = {}) { const p = at(x, dz), d = V(0, -0.1, -1); switch (n) {
      case 'explosion': return void fx.explosion({ pos: p.clone().add(V(0, 0.8, 0)), size: o.size ?? 1, seed: o.seed ?? 5, vel: V(-6, 0, 0) });
      case 'fire': { L.handles.push(fx.fire({ pos: p.clone().add(V(0, 0.3, 0)), size: o.size ?? 1.4 })); return; } case 'smoke': { L.handles.push(fx.smoke({ pos: p.clone().add(V(0, 0.8, 0)), intensity: o.size ?? 1 })); return; }
      case 'he': case 'frag': case 'ammo': return void fx.explosion({ pos: p.clone().add(V(0, 0.15, 0)), kind: n, size: o.size ?? 1, seed: o.seed ?? 5 });
      case 'muzzle': return void fx.muzzle({ pos: V(0, heightAt(0, 24) + (o.h ?? 0.3), 24), dir: V(0, -0.05, -1), kind: o.kind ?? 'sniper' });
      default: return void fx.impact({ point: p.add(V(0, o.h ?? 0, 0)), normal: o.h ? V(0, 0.2, 1) : V(0, 1, 0), dir: d, surface: n, energy: 1 }); } } });
  void normalAt; }
