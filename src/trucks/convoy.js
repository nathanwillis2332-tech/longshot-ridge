import { roadPoint, roadU as U, roadLat as LAT } from '../world/height.js';
import { CITY, JUNGLE } from '../core/map.js';
import { clamp, damp, noise2, smoothstep } from '../core/noise.js';
/*
 Drives the five trucks along the road toward -X. `u` below is progress = -x.
 cruise: 26 m spacing at ~8.5 m/s, closing to 15 m and stopping with the lead at x = -62.
 alarm : everybody floors it 2-3 s, then a hard staggered halt. Dead trucks are steered around or stopped behind.
*/
export const START_X = JUNGLE ? 232 : CITY ? 268 : 330, HALT_X = -62, SPACING = CITY || JUNGLE ? 15.5 : 26, /* the street is shorter than the desert road */ HALT_GAP = 15, CRUISE = 8.5, FIELD = 374, MAX_ALARM_T = 21;
const rp = {}, G = 9.81;
export class Convoy {
  constructor(ctx, trucks, rng) { this.ctx = ctx; this.trucks = trucks; this.rng = rng; this.reset(); }
  reset() {
    this.t = 0; this.mode = 'cruise'; this.alarmT = 0;
    const S = this.stops; /* a mode may let them halt somewhere else (trucks/index.js) */ this.trucks.forEach((t, i) => { t.ai = { stopX: (this.shift || 0) + (S?.[i] ?? (S ? S[S.length - 1] + HALT_GAP * (i - S.length + 1) : HALT_X + HALT_GAP * i)), lat: 0, latCmd: 0, latGoal: 0, passing: null, decided: new Set(), surge: 0, seed: 11.3 + i * 7.7, coast: 0, drift: 0, stuck: 0, hold: false, brakeA: 1.45, vt: CRUISE, startDelay: 0 }; });
  }
  active(t) { return t.state === 'driving' || t.state === 'braking'; }
  /** alarm while rolling: short sprint, then stop */
  alarm() {
    if (this.mode !== 'cruise') return; const T = this.trucks, r = this.rng; this.mode = 'alarm'; this.alarmT = 0;
    let prev = -1e9; const v1 = 12;
    T.forEach((t, i) => {
      const a = t.ai, x = U(t.v.pos); if (!this.active(t)) { prev = Math.max(prev, x); return; }
      if (t.v.speed < 1.2 && x - a.stopX < 3) { a.stopX = Math.max(a.stopX, prev + 7); prev = a.stopX; return; }
      a.surge = r.range(2.0, 3.0); a.startDelay = r.range(0.15, 0.6) + i * 0.08; a.brakeA = r.range(3.6, 4.8); a.latGoal = (i % 2 ? -1 : 1) * r.range(0.9, 1.9);
      const v = Math.max(t.v.speed, 2), run = v * a.startDelay + (v + v1) / 2 * a.surge + v1 * v1 / (2 * a.brakeA);
      let sx = Math.min(x - run, FIELD - 11 * (T.length - 1 - i)); if (sx < prev + 9.5) sx = prev + r.range(9.5, 12); sx = Math.max(sx, -FIELD + 11 * i); a.stopX = sx; prev = sx;
    });
  }
  halt() { this.trucks.forEach((t) => { if (this.active(t)) { const a = t.ai, v = Math.max(t.v.speed, 0); a.brakeA = 2.6; a.stopX = Math.max(a.stopX, U(t.v.pos) - v * v / (2 * a.brakeA) - 0.5); a.surge = 0; } }); this.fixOrder(); }
  fixOrder() { let prev = -1e9; for (const t of this.trucks) { const a = t.ai; if (!this.active(t)) { continue; } if (a.stopX < prev + 7 && t.v.speed > 0.5) a.stopX = prev + 7; prev = a.stopX; } }
  step(dt) {
    this.t += dt; if (this.mode === 'alarm') this.alarmT += dt;
    for (let i = 0; i < this.trucks.length; i++) this.drive(this.trucks[i], i, dt);
  }
  drive(t, i, dt) {
    const v = t.v, a = t.ai, x = U(v.pos), sp = v.speed, T = this.trucks;
    if (t.state === 'wreck') { v.throttle = 0; v.brake = 0.12; v.hand = 0.35; return; }
    if (t.state === 'disabled' || t.state === 'burning') { this.dead(t, dt); return; }
    if (t.state === 'stopped') { v.throttle = 0; v.brake = 0.7; v.hand = 1; v.steerCmd = damp(v.steerCmd, a.parkSteer || 0, 3, dt); return; }
    // --- obstacles ahead
    let stopX = a.stopX, lat = a.latGoal, gapV = 1e9;
    for (let j = 0; j < T.length; j++) {
      const o = T[j]; if (o === t) continue; const dx = x - U(o.v.pos); if (dx < -7) continue; // it is behind us
      const olat = LAT(o.v.pos), slow = o.v.speed < 1.5 && !this.active(o);
      if (slow && dx < 45 && U(o.v.pos) > stopX - 9) {
        if (!a.decided.has(j)) { a.decided.add(j); const pass = this.mode === 'cruise' ? this.rng() < 0.85 : this.rng() < 0.45; if (!pass || o.state === 'burning') a.stopX = stopX = Math.max(stopX, U(o.v.pos) + this.rng.range(9.5, 13)); else a.pass = { o, side: olat > 0 ? -1 : 1 }; }
      }
      if (this.active(o) && j < i && dx > 0) { // follow the leader
        const lead = U(T[0].v.pos) - T[0].ai.stopX, want = this.mode === 'alarm' ? 9 : HALT_GAP + (SPACING - HALT_GAP) * smoothstep(0, 90, lead);
        const same = Math.abs(olat - (LAT(v.pos))) < 2.4;
        if (this.mode === 'cruise') gapV = Math.min(gapV, Math.max(o.v.speed, 1.5) + 0.32 * (dx - want));
        else if (same) gapV = Math.min(gapV, Math.max(0, o.v.speed) + 0.8 * (dx - 8));
      }
      // hard safety: never drive into something in our lane
      if (dx > 0 && dx < 40) { const myLat = LAT(v.pos), lanes = Math.abs(olat - myLat); if (lanes < 2.3) { const vs = Math.sqrt(Math.max(0, 2 * 4.0 * (dx - 6.3))) + Math.max(0, o.v.speed); if (vs < sp + 0.5) gapV = Math.min(gapV, vs); } }
    }
    if (a.pass) { const o = a.pass.o, dx = x - U(o.v.pos), olat = LAT(o.v.pos); if (dx < -8.5) a.pass = null; else if (dx < 30) lat = olat + a.pass.side * 4.5; }
    // --- speed
    const left = x - stopX, far = a.brakeA;
    let vt;
    if (this.mode === 'alarm') {
      a.startDelay -= dt; if (a.startDelay <= 0) a.surge -= dt;
      const goal = a.startDelay > 0 ? Math.max(sp, 4) : 13; vt = Math.min(goal, Math.sqrt(Math.max(0, 2 * far * (left - 0.3)))); if (a.pass) vt = Math.min(vt, 7.5);
    } else { vt = i === 0 ? CRUISE + 0.5 * noise2(this.t * 0.13, a.seed, 5) : Math.min(CRUISE + 3, gapV); vt = Math.min(vt, Math.sqrt(Math.max(0, 2 * far * (left - 0.15)))); if (a.pass) vt = Math.min(vt, 6); }
    vt = Math.min(vt, gapV); if (vt < 0) vt = 0; if (this.mode === 'alarm' && this.alarmT > MAX_ALARM_T) { vt = 0; }
    a.vt = vt; const err = vt - sp;
    let th = 0, br = 0;
    const slowing = vt < sp + 0.05 && vt * vt > 2 * far * (left - 0.6); // on the braking curve
    if (left < 0.5 || vt <= 0.01) br = clamp(0.3 + sp * 0.1, 0, 0.6);
    else if (slowing || err < -0.25) br = clamp((slowing ? far * 0.085 : 0) - err * 0.3 + (sp < 3 ? 0.08 : 0), 0, 0.85);
    else th = clamp(err * 0.55 + 0.10 + 0.012 * vt, 0, 1);
    v.throttle = damp(v.throttle, th, th > v.throttle ? 5 : 14, dt); v.brake = damp(v.brake, br, br > v.brake ? 9 : 14, dt); v.hand = 0;
    // --- steering: pure pursuit on the road line shifted sideways
    lat += 0.35 * noise2(this.t * 0.16, a.seed, 9); const rate = clamp(sp * 0.3, 0.2, 3.0) * dt; a.lat += clamp(lat - a.lat, -rate, rate);
    this.pursue(t, dt);
    // --- end state
    if (sp < 0.35 && (left < 1.6 || vt < 0.5)) { a.still = (a.still || 0) + dt; if (a.still > 0.45) this.park(t); } else a.still = 0;
    if (sp < 0.4 && vt > 1) { a.stuck += dt; if (a.stuck > 4) this.park(t); } else a.stuck = 0;
    if (t.state === 'driving' && v.brake > 0.12 && left < 60) t.setState('braking'); else if (t.state === 'braking' && v.throttle > 0.15 && sp > 2) t.setState('driving');
  }
  pursue(t, dt) {
    const v = t.v, a = t.ai, sp = Math.max(0, v.speed), L = clamp(3.6 + sp * 0.62, 4.5, 11); const wx = v.pos.x + v.fwd.x * t.spec.zr, wz = v.pos.z + v.fwd.z * t.spec.zr; // rear axle
    roadPoint(U(v.pos) - L, rp); const nx = -rp.tz, nz = rp.tx; const tx = rp.x + nx * a.lat, tz = rp.z + nz * a.lat;
    const dx = tx - wx, dz = tz - wz, fx = v.fwd.x, fz = v.fwd.z, l2 = dx * dx + dz * dz, lx = dx * fz - dz * fx; // lateral, + = left (+X local)
    const k = 2 * lx / l2; let ang = Math.atan(k * (t.spec.zf - t.spec.zr)); // left positive
    ang += a.pull || 0; const cmd = clamp(-ang / 0.58, -1, 1); v.steerCmd += clamp(cmd - v.steerCmd, -3.2 * dt, 3.2 * dt);
  }
  dead(t, dt) { // nobody in control or no power: rolls out, wanders, scrubs to a halt
    const v = t.v, a = t.ai; a.coast += dt; v.throttle = 0; const c = t.deadCause;
    if (c === 'driver') { v.steerCmd = damp(v.steerCmd, a.drift, 0.8, dt); v.brake = a.coast > 1.2 ? clamp((a.coast - 1.2) * 0.12, 0, 0.32) : 0.02; }
    else { a.lat = damp(a.lat, a.lat + a.drift * 2, 0.4, dt); this.pursue(t, dt); v.brake = clamp(0.07 + a.coast * 0.07, 0, 0.4); }
    if (Math.abs(U(v.pos)) > FIELD) v.brake = 0.6; if (Math.abs(v.speed) < 0.25) { v.hand = 1; v.brake = 0.5; t.atRest = true; }
  }
  park(t) { const a = t.ai; t.v.hand = 1; a.parkSteer = clamp(t.v.steerCmd + (this.rng() - 0.5) * 0.5, -0.7, 0.7); t.setState('stopped'); }
  get allStopped() { return this.trucks.every((t) => t.state === 'stopped' || Math.abs(t.v.speed) < 0.3); }
}
