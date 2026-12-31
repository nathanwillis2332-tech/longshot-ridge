// Where is there a roof? Rasterised from ctx.solids (roof slabs) into a 1 m grid for the whole walkable map: keeps wind, blowing sand and dust plumes out of rooms.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { SUN_DIR } from '../world/sun.js';
const NT = 8192, _o = new THREE.Vector3();
const X0 = -480, Z1 = 90, W = 960, H = 960, S = 1; // covers x -480..480, z 90..-870
export class Space {
  constructor(ctx) {
    this.ctx = ctx; this.roof = new Uint8Array(W * H); this.ver = -1; this.t = 0; this.tex = new THREE.DataTexture(this.roof, W, H, THREE.RedFormat, THREE.UnsignedByteType); this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
    const nx = 384, nz = 384, h = new Uint16Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) h[j * nx + i] = THREE.DataUtils.toHalfFloat(heightAt(X0 + W * i / (nx - 1), Z1 - H * j / (nz - 1)));
    this.height = new THREE.DataTexture(h, nx, nz, THREE.RedFormat, THREE.HalfFloatType); this.height.minFilter = this.height.magFilter = THREE.LinearFilter; this.height.unpackAlignment = 2; this.height.needsUpdate = true;
  }
  update(dt) { this.t -= dt; const S_ = this.ctx.solids; if (!S_ || this.t > 0 || S_.version === this.ver) return; this.t = 1.5; const n = S_.items.size; if (n === this.items && this.ver >= 0) { this.ver = S_.version; return; } this.items = n; this.ver = S_.version; this.scan(S_); }
  scan(S_) {
    this.roof.fill(0); for (const s of S_.items) {
      if (s.kind !== 'box' || s.hx < 0.7 || s.hz < 0.7 || s.hy > 0.9 || s.hx * s.hz < 1.2) continue; const g = heightAt(s.x, s.z), b = s.y - s.hy - g; if (b < 1.7 || b > 7) continue; const r = Math.hypot(s.hx, s.hz);
      for (let z = Math.floor(s.z - r); z <= s.z + r; z++) for (let x = Math.floor(s.x - r); x <= s.x + r; x++) { const dx = x + 0.5 - s.x, dz = z + 0.5 - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; if (Math.abs(lx) > s.hx || Math.abs(lz) > s.hz) continue; const i = Math.floor((x + 0.5 - X0) / S), j = Math.floor((Z1 - z - 0.5) / S); if (i >= 0 && i < W && j >= 0 && j < H) { const k = j * W + i, v = Math.max(1, Math.min(255, Math.round(b * 30))); if (!this.roof[k] || v < this.roof[k]) this.roof[k] = v; } }
    } this.tex.needsUpdate = true;
  }
  /** height of the lowest roof underside above ground here, 0 when open to the sky */
  roofAt(x, z) { const i = Math.floor(x - X0), j = Math.floor(Z1 - z); return i < 0 || j < 0 || i >= W || j >= H ? 0 : this.roof[j * W + i] / 30; }
  /** 0..1 direct sun at a point: walls, roofs, rocks and terrain cast onto smoke. Cached per 1 m cell for four seconds. */
  sun(x, y, z) {
    const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), key = (Math.imul(i, 73856093) ^ Math.imul(j, 19349663) ^ Math.imul(k, 83492791)) | 0, s = (key >>> 0) % NT, t = this.ctx.time; this.ck ||= new Int32Array(NT); this.ct ||= new Float64Array(NT).fill(-9); this.cv ||= new Float32Array(NT);
    if (this.ck[s] === key && t - this.ct[s] < 4) return this.cv[s]; let v = 1; _o.set(x, Math.max(y, heightAt(x, z) + 0.15), z); /* from where it is asked, not from the middle of the cell, which may lie on the far side of a wall */ const S_ = this.ctx.solids; if (S_ && S_.raycast(_o, SUN_DIR, 45, false).length) v = 0;
    if (v) for (let d = 6; d < 90; d *= 1.7) if (heightAt(_o.x + SUN_DIR.x * d, _o.z + SUN_DIR.z * d) > _o.y + SUN_DIR.y * d) { v = 0; break; } this.ck[s] = key; this.ct[s] = t; this.cv[s] = v; return v;
  }
  indoors(x, y, z, g) { const r = this.roofAt(x, z); return r > 0 && y - (g ?? heightAt(x, z)) < r + 0.1; }
}
