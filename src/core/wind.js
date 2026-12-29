import * as THREE from 'three';
import { noise2 } from './noise.js';
// Steady wind plus gusts. Vector points where the air is GOING. x=+right (east) when facing the valley.
export class Wind {
  constructor(rng) {
    const side = rng() < 0.5 ? -1 : 1;
    this.base = rng.range(2.2, 5.2);
    const a = side * rng.range(0.9, 1.35);           // mostly crosswind, 0 = away from the player (-Z)
    this.dir = new THREE.Vector3(Math.sin(a), 0, -Math.cos(a));
    this.t = 0; this.speed = this.base; this.vec = new THREE.Vector3(); this.update(0);
  }
  gustAt(t, x = 0, z = 0) { return 1 + 0.32 * noise2(t * 0.11 - (x * this.dir.x + z * this.dir.z) * 0.004, 3.3, 91) + 0.14 * noise2(t * 0.6, 8.1, 92); }
  update(dt) { this.t += dt; this.speed = this.base * this.gustAt(this.t); this.vec.copy(this.dir).multiplyScalar(this.speed); }
  /** wind velocity (m/s) at a world position, slower near the ground */
  at(p, out = new THREE.Vector3(), above = 2) { const k = this.base * this.gustAt(this.t, p.x, p.z) * Math.min(1.25, 0.55 + 0.2 * Math.log(1 + Math.max(0, above) * 3)); return out.copy(this.dir).multiplyScalar(k); }
}
