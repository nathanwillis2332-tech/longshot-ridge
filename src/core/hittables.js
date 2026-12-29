import * as THREE from 'three';
import { raycastTerrain, normalAt, surfaceAt } from '../world/height.js';
/*
 Registry of things a bullet / range-finder / camera ray can hit.
 A hittable: { name, raycast(origin:Vector3, dir:Vector3 unit, maxDist, mode:'bullet'|'range'|'camera') -> hit | hit[] | null }
 hit = { t, point:Vector3, normal:Vector3, surface:'sand'|'gravel'|'road'|'rock'|'metal'|'glass'|'wood'|'rubber'|'cloth'|'body',
         owner, part, pass?:0..1 (energy kept if the bullet carries on), onHit?(info) }
 onHit info = { hit, dir, velocity:Vector3, speed, energy, shooter:'player'|enemy, bullet }
*/
export class Hittables {
  constructor() {
    this.list = [];
    this.add({ name: 'terrain', raycast: (o, d, max) => {
      const t = raycastTerrain(o, d, max); if (t < 0) return null;
      const p = new THREE.Vector3().copy(d).multiplyScalar(t).add(o); const n = normalAt(p.x, p.z);
      return { t, point: p, normal: new THREE.Vector3(n.x, n.y, n.z), surface: surfaceAt(p.x, p.z), owner: 'terrain', part: 'ground' };
    } });
  }
  add(h) { this.list.push(h); return () => this.remove(h); }
  remove(h) { const i = this.list.indexOf(h); if (i >= 0) this.list.splice(i, 1); }
  /** All hits sorted near to far. */
  castAll(o, d, max, mode = 'bullet', ignore) {
    const r = []; for (const h of this.list) { if (h === ignore) continue; const x = h.raycast(o, d, max, mode); if (!x) continue; if (Array.isArray(x)) r.push(...x); else r.push(x); }
    return r.filter((h) => h.t >= 0 && h.t <= max).sort((a, b) => a.t - b.t);
  }
  cast(o, d, max, mode = 'bullet', ignore) { return this.castAll(o, d, max, mode, ignore)[0] || null; }
}
