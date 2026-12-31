// Three stabilised sun cascades rendered through three's own shadow pass (so castShadow, skinning, customDepthMaterial all work).
//  0: tight (player / aim point)   1: medium   2: wide (valley when unscoped, whole frustum footprint when scoped)
import * as THREE from 'three';
import { SUN_DIR } from './sun.js';
import { shadowUniforms } from './chunks.js';
import { heightAt } from './height.js';

export const SHADOW_LAYER0 = 20; // cascade i also renders objects on layer 20+i (scatter shadow proxies)
const _c = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector3(), _m = new THREE.Matrix4(), _f = new THREE.Vector3(), _r = new THREE.Vector3();

export class SunShadows {
  constructor(ctx) {
    this.ctx = ctx; const st = ctx.settings, n = this.n = st.shadowCascades; this.size = st.shadowSize;
    const r = ctx.renderer; r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFShadowMap; r.shadowMap.autoUpdate = true;
    this.zAxis = new THREE.Vector3(); this.xAxis = new THREE.Vector3(); this.yAxis = new THREE.Vector3(); this.turn();
    this.lights = []; this.boxes = []; this.due = []; this.limited = [];
    for (let i = 0; i < n; i++) {
      const l = new THREE.DirectionalLight(0xffffff, i ? 0 : 1); l.castShadow = true; l.name = 'sun' + i; l.shadow.mapSize.set(this.size, this.size);
      l.shadow.bias = 0; l.shadow.normalBias = 0; l.shadow.camera.layers.enable(SHADOW_LAYER0 + i);
      const um = l.shadow.updateMatrices; l.shadow.updateMatrices = (...a) => { this._gate(i); return um.apply(l.shadow, a); }; // three calls this right before it draws the cascade
      ctx.scene.add(l, l.target); this.lights.push(l); this.boxes.push({ x: 0, y: 0, z: 0, hx: 1, hy: 1, hz: 100 });
    }
  }
  /** The sun has moved (day.js, in steps far too small to see): new light axes. */
  turn() { this.zAxis.copy(SUN_DIR); this.xAxis.set(0, 1, 0).cross(this.zAxis).normalize(); this.yAxis.copy(this.zAxis).cross(this.xAxis); }
  /** Small things: cast only into the cascades up to `max`. */
  castUpTo(m, max) { this.limited.push([m, max]); }
  _gate(i) { if (this._gated === i || this._fitting) return; this._gated = i; for (const [m, k] of this.limited) m.castShadow = i <= k; }
  /** Fit cascade i to a light-space box given by world centre + half extents. */
  _fit(i, c, hx, hy, hz) {
    if (this.due[i] === false) return; if (i) hz *= 1 - 0.28 * (this.ctx.world?.day?.k || 0); /* a low sun looks along the ground and would draw everything on its way: only as far as a shadow can still come from */ const l = this.lights[i], q = (v) => Math.pow(1.12, Math.ceil(Math.log(Math.max(v, 0.5)) / Math.log(1.12))); hx = q(hx); hy = q(hy);
    let x = c.dot(this.xAxis), y = c.dot(this.yAxis); const z = c.dot(this.zAxis), sx = 2 * hx / this.size, sy = 2 * hy / this.size;
    // whole texels, counted from a point near by: counted from the middle of the world, the grid would slide over the ground whenever the sun moves a little
    _r.set(Math.round(c.x / 128) * 128, 0, Math.round(c.z / 128) * 128); const rx = _r.dot(this.xAxis), ry = _r.dot(this.yAxis); x = rx + Math.round((x - rx) / sx) * sx; y = ry + Math.round((y - ry) / sy) * sy;
    _p.copy(this.xAxis).multiplyScalar(x).addScaledVector(this.yAxis, y).addScaledVector(this.zAxis, z);
    l.target.position.copy(_p); l.position.copy(_p).addScaledVector(this.zAxis, hz); l.updateMatrixWorld(); l.target.updateMatrixWorld();
    const cam = l.shadow.camera; cam.left = -hx; cam.right = hx; cam.bottom = -hy; cam.top = hy; cam.near = 0; cam.far = 2 * hz; cam.updateProjectionMatrix();
    this._fitting = true; l.shadow.updateMatrices(l); this._fitting = false; shadowUniforms.lrShadowM.value[i].copy(l.shadow.matrix);
    shadowUniforms.lrShadowP.value[i].set(1 / this.size, Math.max(sx, sy), 1, 1); shadowUniforms.lrShadowQ.value[i].set(0.5 / hx, 0.5 / hy, 0.5 / hz, 0);
    const b = this.boxes[i]; b.x = x; b.y = y; b.z = z; b.hx = hx; b.hy = hy; b.hz = hz;
  }
  /** Is a world sphere inside cascade i's box? (cast distance included because boxes are deep along the light) */
  sees(i, x, y, z, r) { const b = this.boxes[i], X = this.xAxis, Y = this.yAxis; return Math.abs(x * X.x + y * X.y + z * X.z - b.x) < b.hx + r && Math.abs(x * Y.x + y * Y.y + z * Y.z - b.y) < b.hy + r; }
  /** When frames are short (ctx.shed), the wider cascades are redrawn every second or fourth frame and keep their old fit in between. */
  _due(cam) {
    const sh = Math.max(this.ctx.shed || 0, this.ctx.settings.phone ? 1 : 0), n = this.n, jump = !this._ld || cam.fov !== this._lf || _d.dot(this._ld) < Math.cos(Math.min(0.04, cam.fov * 0.0021)) || _c.distanceToSquared(this._lc) > 1; this._k = (this._k || 0) + 1; (this._ld ||= new THREE.Vector3()).copy(_d); (this._lc ||= new THREE.Vector3()).copy(_c); this._lf = cam.fov;
    for (let i = 0; i < n; i++) { const every = !i || !sh ? 1 : cam.fov < 16 ? 2 : i === n - 1 && n > 2 ? (sh > 2 ? 6 : 4) : 2, // through the scope a driving truck would visibly run away from a shadow that is four frames old
      due = every === 1 || (this._k + i) % every === 0 || (cam.fov < 16 && jump) || (this._k < 4); const s = this.lights[i].shadow; s.autoUpdate = false; s.needsUpdate = due; this.due[i] = due; }
  }
  update(cam, focus) {
    const n = this.n, t = Math.tan(cam.fov * Math.PI / 360), P = this.ctx.player, e = cam.matrixWorld.elements; _d.set(-e[8], -e[9], -e[10]); _c.set(e[12], e[13], e[14]); this._due(cam);
    if (cam.fov < 16) { // ---- scope: fit the narrow footprint on the ground
      let dist = 430; if (focus && focus.radius > 0) dist = _c.distanceTo(_p.set(focus.x, focus.y, focus.z)); else if (_d.y < -0.002) dist = Math.min(1600, Math.max(20, (heightAt(_c.x + _d.x * 430, _c.z + _d.z * 430) + 0.5 - _c.y) / _d.y));
      const hw = dist * t * cam.aspect, hv = dist * t; _p.copy(_c).addScaledVector(_d, dist);
      const tight = THREE.MathUtils.clamp(hv * 0.9 + 2.5, 5, 26); this._fit(0, _p, tight, tight * 0.62, 90);
      // ground range covered vertically
      const dep = Math.max(0.03, -_d.y), near = Math.max(15, dist * dep / (dep + t)), far = Math.min(dist + 420, dep > t * 1.05 ? dist * dep / (dep - t) : 1e9);
      this._ground(n > 2 ? 1 : 1, _c, _d, Math.max(near, dist - 70), Math.min(far, dist + 90), t * cam.aspect);
      if (n > 2) this._ground(2, _c, _d, near, far, t * cam.aspect);
    } else {
      // ---- free view: around the player, around the camera, and the valley
      const px = P?.pos && !this.ctx.freeCam ? P.pos.x : _c.x + _d.x * 3, pz = P?.pos && !this.ctx.freeCam ? P.pos.z : _c.z + _d.z * 3;
      _f.set(px + _d.x * 2, heightAt(px, pz) + 0.8, pz + _d.z * 2); this._fit(0, _f, 9, 9, 60);
      if (n > 2) { const k = 38, x = _c.x + _d.x * k * 0.75, z = _c.z + _d.z * k * 0.75; _f.set(x, heightAt(x, z), z); this._fit(1, _f, 52, 30, 160); const kk = 215, x2 = _c.x + _d.x * kk, z2 = _c.z + _d.z * kk; _f.set(x2, heightAt(x2, z2) + 10, z2); this._fit(2, _f, 250, 125, 420); }
      else { const k = 55, x = _c.x + _d.x * k, z = _c.z + _d.z * k; _f.set(x, heightAt(x, z), z); this._fit(1, _f, 80, 50, 200); }
    }
  }
  _ground(i, c, d, near, far, tw) { // light-space bounds of the ground trapezoid between two distances
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z = 0; const l = Math.hypot(d.x, d.z) || 1, rx = -d.z / l, rz = d.x / l;
    for (let k = 0; k < 4; k++) { const D = k & 1 ? far : near, s = (k & 2 ? 1 : -1) * tw * D * 1.05, x = c.x + d.x * D + rx * s, zz = c.z + d.z * D + rz * s; _f.set(x, heightAt(x, zz), zz); const X = _f.dot(this.xAxis), Y = _f.dot(this.yAxis); x0 = Math.min(x0, X); x1 = Math.max(x1, X); y0 = Math.min(y0, Y); y1 = Math.max(y1, Y); z += _f.dot(this.zAxis) / 4; }
    y1 += 3; y0 -= 1.5; _f.copy(this.xAxis).multiplyScalar((x0 + x1) / 2).addScaledVector(this.yAxis, (y0 + y1) / 2).addScaledVector(this.zAxis, z);
    this._fit(i, _f, Math.min(260, (x1 - x0) / 2 + 2), Math.min(160, (y1 - y0) / 2 + 1), 400);
  }
}
