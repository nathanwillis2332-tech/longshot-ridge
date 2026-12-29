// Spent cases and dropped magazines: small rigid bodies that bounce, tinkle and stay on the sand for a while.
import * as THREE from 'three';
import { heightAt, surfaceAt } from '../world/height.js';
import { fallbackCasing } from '../player/fallback.js';
export class Props {
  constructor(ctx, rng) { this.ctx = ctx; this.rng = rng; this.list = []; try { this.caseModel = ctx.humans?.weapon?.('casing') || null; } catch {} this.caseModel ||= fallbackCasing(); this.caseModel.traverse?.((o) => { if (o.isMesh) o.castShadow = true; }); }
  clear() { for (const e of this.list) this._drop(e); this.list.length = 0; }
  _drop(e) { this.ctx.physics?.remove?.(e.body); if (e.mesh.parent === this.ctx.scene) e.mesh.parent.remove(e.mesh); }
  _add(mesh, shape, o) {
    const P = this.ctx.physics; this.ctx.scene.add(mesh); if (!P?.addBody) return; const body = P.addBody({ shape, layer: P.LAYER.SMALL, mesh, friction: 0.55, restitution: 0.32, linDamp: 0.05, angDamp: 0.18, ccd: true, ...o });
    const e = { body, mesh, v: o.vel.clone(), t: 0, tinks: 0, kind: o.kind, smoke: o.kind === 'case' ? 0.7 : 0 }; this.list.push(e); while (this.list.length > 26) this._drop(this.list.shift()); return e;
  }
  _case(kind) { this.cases ||= {}; if (kind in this.cases) return this.cases[kind]; let m = null; try { m = this.ctx.humans?.weapon?.(kind) || null; } catch {} let ok = false; m?.traverse?.((o) => { if (o.isMesh) { ok = true; o.castShadow = true; } }); return (this.cases[kind] = ok ? m : null); }
  casing(pos, quat, vel, angVel, size = 1, quick = false, kind = null) { const own = kind && this._case(kind), m = (own || this.caseModel).clone(true); if (!own) m.scale.setScalar(size); m.position.copy(pos); m.quaternion.copy(quat); const P = this.ctx.physics, e = this._add(m, P?.cylinder?.(0.0255 * size, 0.0065 * size), { pos, quat, vel, angVel, mass: 0.012 * size, kind: 'case' }); if (e && quick) { e.smoke = 0; e.tinks = this.list.length & 1 ? 3 : 5; } return e; }
  magazine(mesh, pos, quat, vel, angVel) { const P = this.ctx.physics; mesh.position.copy(pos); mesh.quaternion.copy(quat); return this._add(mesh, P?.box?.(0.013, 0.036, 0.04, 0.004), { pos, quat, vel, angVel, mass: 0.16, restitution: 0.12, kind: 'mag' }); }
  rocketDud(obj, pos, dir, n) { const P = this.ctx.physics, v = dir.clone().multiplyScalar(6); if (n) v.addScaledVector(n, 7); obj.removeFromParent(); return this._add(obj, P?.capsule?.(0.2, 0.035), { pos, quat: obj.quaternion.clone(), vel: v, angVel: new THREE.Vector3(6, 3, 9), mass: 2.2, kind: 'mag' }); }
  /** A gun let go of or swapped on the ground. */
  /** The rifle leaves the hands. */
  rifle(obj, vel) { const P = this.ctx.physics, pos = new THREE.Vector3(), q = new THREE.Quaternion(), s = new THREE.Vector3(); obj.updateWorldMatrix(true, true); obj.matrixWorld.decompose(pos, q, s); obj.removeFromParent(); obj.position.copy(pos); obj.quaternion.copy(q); obj.scale.copy(s); return this._add(obj, P?.box?.(0.03, 0.07, 0.6, 0.01), { pos, quat: q, vel: vel.clone().add(new THREE.Vector3(0, 0.4, 0)), angVel: new THREE.Vector3(0.6, 0.4, 1.2), mass: 6, restitution: 0.05, kind: 'mag' }); }
  update(dt) {
    const bi = this.ctx.physics?.bi; if (!bi) return;
    for (const e of this.list) {
      e.t += dt; if (e.t > 12) continue; const v = bi.GetLinearVelocity(e.body.GetID()), vx = v.GetX(), vy = v.GetY(), vz = v.GetZ(), dv = Math.hypot(vx - e.v.x, vy - e.v.y + 9.81 * dt, vz - e.v.z); e.v.set(vx, vy, vz);
      if (dv > 0.55 && e.t > 0.05 && e.tinks < 5) { const p = e.mesh.position; e.tinks++; this.ctx.audio?.play?.('casing', { pos: p.clone(), gain: Math.min(1, dv / 3) * (e.kind === 'mag' ? 0.35 : 0.8), pitch: (e.kind === 'mag' ? 0.45 : 1) * this.rng.range(0.92, 1.1) }); if (e.tinks === 1) this.ctx.fx?.footPuff?.({ pos: p.clone(), speed: 0.35, surface: surfaceAt(p.x, p.z) }); }
      if (e.smoke > 0) { e.smoke -= dt; if ((e.puff = (e.puff || 0) - dt) <= 0) { e.puff = 0.34; this.ctx.fx?.casingSmoke?.({ pos: e.mesh.position, vel: e.v }); } }
      const g = heightAt(e.mesh.position.x, e.mesh.position.z); if (e.mesh.position.y < g - 0.4) { e.t = 99; }
    }
  }
}
