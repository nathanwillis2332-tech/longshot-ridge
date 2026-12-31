// The time of day over a long game. ctx.world.day
//   k            0 at the start of a game, 1 at its end (daylight.js: what everything looks like then)
//   set(k)       jump there at once (a new run, tests)          want   where the clock of the game says it should be
//   sun, sh      colour of the sun and light of the sky at this moment, before lightning
//   say(), hear  two players: the host says k with every heartbeat of the line, the guest's day follows it
// Sun or moon, shadows, sky, clouds, haze, the light of the sky, reflections and exposure all come from one k and move together: uniforms only, never a new shader.
// How the time passes is a value of the mode, `day`: {minutes} by playing time, {waves} by the wave: k = 1 in the middle of this wave. Without it the day stands still.
import * as THREE from 'three';
import { SUN_DIR } from './sun.js';
import { sunAt } from './sunpath.js';
import { mixKeys, KEYS } from './daylight.js';
import { atmosUniforms as A, integrateAmbient } from './atmos.js';
import { mode } from '../core/mode.js';
const STEP = 1 / 4096, KNOTS = 12, RATE = 1 / 420, LUM = [0.2126, 0.7152, 0.0722], RAD = Math.PI / 180;   // STEP: the sun turns by about 0.004 degrees; RATE: the fastest the light may change on its own
const clamp = (v) => Math.min(1, Math.max(0, v)), lum = (k) => (k.sun[0] * LUM[0] + k.sun[1] * LUM[1] + k.sun[2] * LUM[2]) * k.radiance;
export class Day {
  constructor(ctx, shadows) {
    this.ctx = ctx; this.shadows = shadows; this.how = mode.day || null; this.t = this.tw = 0; this.n = 0; this.at = -1; this.k = 0; this.drift = 0; this.look = {}; this.keys = KEYS; this.sun = new THREE.Vector3(); this.sh = [0, 1, 2, 3].map(() => new THREE.Vector3()); this.ground = [0, 0, 0]; this.sky = null; this.envAt = 0; this.heard = null; this.shaft = 0;
    // the light of the sky at some moments, worked out once behind the loading screen
    const d = new THREE.Vector3(), c = new THREE.Vector3(), key = {}; this.amb = Array.from({ length: KNOTS + 1 }, (_, i) => { mixKeys(i / KNOTS, key); return integrateAmbient(key, sunAt(key.el, d), c.fromArray(key.sun).multiplyScalar(key.radiance)); });
    this.lum0 = lum(mixKeys(0, key)); this.side = (ctx.wind?.dir.x ?? 1) < 0 ? 1 : -1;
    ctx.events.on('mission:reset', () => { this.t = this.tw = 0; this.heard = null; this.n = ctx.waves?.n || 0; this.set(this.want); }); ctx.events.on('wave:start', () => { this.tw = 0; });
    const q = ctx.params?.get('day'); this.fixed = q != null && q !== '' && Number.isFinite(+q); this.set(this.fixed ? clamp(+q) : this.want);
  }
  /** Where the clock of the game stands. */
  get want() {
    const H = this.how, W = this.ctx.waves; if (!H) return 0; if (H.waves && W) { const done = W.phase === 'break' || W.phase === 'done' ? 1 : 0.8 * (1 - Math.exp(-this.tw / 90)); return clamp((W.n - 1 + done) / (H.waves - 0.5)); }
    return clamp(this.t / (60 * (H.minutes || 20)));
  }
  say() { return Math.round(this.k * 1e4) / 1e4; }
  hear(v) { if (typeof v === 'number' && v >= 0 && v <= 1) this.heard = v; }
  set(k) { this.k = clamp(k); this._paint(true); }
  update(dt) {
    this.t += dt; this.tw += dt; if (this.ctx.waves && this.ctx.waves.n !== this.n) { this.n = this.ctx.waves.n; this.tw = 0; } this.drift += dt * 0.00014 * this.side * (this.ctx.wind ? 0.6 + 0.12 * this.ctx.wind.base : 1); A.atDay.value.z = this.drift % 1; if (this.fixed) return;
    const w = this.ctx.duo?.guest && this.heard != null ? this.heard : this.want, d = w - this.k; if (d < -0.02 || d > 0.35) return this.set(w); if (d > 0) { this.k = Math.min(w, this.k + dt * Math.min(RATE * 2.5, Math.max(RATE, d / 40))); this._paint(false); }
  }
  /** Before every picture: one step of the reflections, if the sky has changed enough. */
  draw() { const S = this.sky; if (!S) return; if (Math.abs(this.k - this.envAt) > 0.012 && !S.busy) { this.envAt = this.k; S.renew(this.ground, this.look.amb); } S.step(); }
  /** All of it from k. */
  _paint(jump) {
    if (!jump && Math.abs(this.k - this.at) < STEP) return; this.at = this.k; const L = mixKeys(this.k, this.look), i = Math.min(KNOTS - 1, (this.k * KNOTS) | 0), f = this.k * KNOTS - i, a = this.amb[i], b = this.amb[i + 1];
    sunAt(L.el, SUN_DIR); A.atSunDir.value.copy(SUN_DIR); this.shadows.turn(); this.sun.fromArray(L.sun).multiplyScalar(L.radiance); A.atSunCol.value.copy(this.sun); for (const l of this.shadows.lights) { l.color.setRGB(L.sun[0], L.sun[1], L.sun[2]); if (l.intensity) l.intensity = L.radiance * Math.PI; }
    A.atBeta.value.fromArray(L.beta); A.atZen.value.fromArray(L.Z); A.atMid.value.fromArray(L.M); A.atHor.value.fromArray(L.H); A.atGlow.value.fromArray(L.S); A.atBand.value.fromArray(L.band); A.atCloud.value.fromArray(L.cloud); A.atCloudS.value.fromArray(L.shade); A.atAir.value.set(L.dust, L.mist, L.mistH, L.mistY);
    A.atRoom.value.w = L.room; A.atLamp.value = L.lit ?? 1; const D = A.atDay.value; D.x = Math.tan(L.el * RAD); D.y = lum(L) / this.lum0; D.w = this.k;
    for (let q = 0; q < 4; q++) { const v = this.sh[q], x = a.sh[q], y = b.sh[q]; v.set(x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f).multiplyScalar(L.amb); A.atSH.value[q].copy(v); } for (let q = 0; q < 3; q++) this.ground[q] = a.ground[q] + (b.ground[q] - a.ground[q]) * f;
    this.expo = L.expo; if (this.ctx.pipeline) this.ctx.pipeline.light(L); if (jump && this.sky) { this.envAt = this.k; this.sky.renew(this.ground, L.amb); }
  }
}

