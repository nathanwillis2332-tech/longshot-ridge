// Depth-sorted lit volumetric sprites: one instanced draw for all smoke, dust, jets and flames.
// Simulated on the CPU in one flat Float32Array (no per-frame garbage), drawn from six-way light flipbooks with motion-vector blending.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { FX_GLSL, fxMaterial, instanced } from './common.js';
import { L_BILLOW, L_DUST, L_JET, L_FLAME } from './atlas.js';
/* Particle kinds. fr: flipbook range, fp: frame progress power, gp: size growth power, fi/fo: fade in/out as life fractions, drag 1/s, wind coupling, buoy m/s2-ish target rise,
   er: alpha erosion start/end, soft: depth fade metres per metre size, hug: keep centre above ground by hug*size, em: emission mode. */
export const KIND = {
  dust:     { l: L_DUST,   fr: [0, 46], fp: 0.75, gp: 0.55, fi: 0.05, fo: 0.45, drag: 2.2, wind: 1.0, rise: 0.10, er: [0.02, 0.45], soft: 0.30, hug: 0.18, turb: 0.35 },
  dustThin: { l: L_DUST,   fr: [14, 48], fp: 0.8, gp: 0.6, fi: 0.12, fo: 0.5, drag: 1.6, wind: 1.0, rise: 0.05, er: [0.05, 0.40], soft: 0.40, hug: 0.15, turb: 0.3 },
  dustBall: { l: L_BILLOW, fr: [2, 58], fp: 0.55, gp: 0.42, fi: 0.02, fo: 0.55, drag: 2.6, wind: 0.9, rise: 0.25, er: [0.0, 0.42], soft: 0.25, hug: 0.22, turb: 0.4 },
  jet:      { l: L_JET,    fr: [2, 63], fp: 0.37, gp: 0.16, fi: 0.0, fo: 0.45, drag: 3.0, wind: 0.30, rise: 0.0, er: [0.0, 0.30], soft: 0.03, hug: -9, turb: 0, axis: 1 },
  smoke:    { l: L_BILLOW, fr: [0, 63], fp: 0.45, gp: 0.62, fi: 0.012, fo: 0.62, drag: 0.55, wind: 1.0, rise: 1, er: [0.0, 0.14], soft: 0.30, hug: 0.05, turb: 0.5 },
  wisp:     { l: L_DUST,   fr: [4, 46], fp: 0.7, gp: 0.6, fi: 0.08, fo: 0.6, drag: 1.4, wind: 1.0, rise: 0.5, er: [0.03, 0.45], soft: 0.35, hug: 0.02, turb: 0.4 },
  flame:    { l: L_FLAME,  fr: [0, 63], fp: 1, gp: 0.5, fi: 0.15, fo: 0.4, drag: 1.2, wind: 0.7, rise: 2.4, er: [0.0, 0.35], soft: 0.12, hug: -9, turb: 0.2, axis: 1, em: 1 },
  flash:    { l: L_FLAME,  fr: [0, 5], fp: 1, gp: 0.5, fi: 0.0, fo: 0.35, drag: 0.5, wind: 0, rise: 0, er: [0.0, 0.2], soft: 0.02, hug: -9, turb: 0, axis: 1, em: 2 },
  fireball: { l: L_BILLOW, fr: [0, 40], fp: 0.8, gp: 0.35, fi: 0.01, fo: 0.5, drag: 1.5, wind: 0.5, rise: 2.2, er: [0.0, 0.4], soft: 0.25, hug: 0.1, turb: 0.4, em: 3 },
  streamer: { l: L_DUST,   fr: [10, 46], fp: 0.9, gp: 0.8, fi: 0.25, fo: 0.45, drag: 3.0, wind: 1.15, rise: 0.0, er: [0.12, 0.42], soft: 0.5, hug: 0.10, turb: 0.15, axis: 2 },
};
const KN = Object.keys(KIND); KN.forEach((k, i) => (KIND[k].id = i)); const KL = KN.map((k) => KIND[k]);
const LARGE = 0.12; // screens: from this size on a puff counts as a sheet of smoke
const ST = 38; // floats per particle
const X = 0, Y = 1, Z = 2, VX = 3, VY = 4, VZ = 5, AGE = 6, LIFE = 7, S0 = 8, S1 = 9, ROT = 10, RV = 11, AL = 12, CR = 13, CG = 14, CB = 15, KD = 16, SEED = 17, GY = 18, RISE = 19, AX = 20, AY = 21, AZ = 22, STR = 23, EM = 24, WK = 25, FOFF = 26, FLIP = 27, SD = 28, DRAG = 29, SZ = 30, DEP = 31, PRI = 32, ERO = 33, IN = 34, SUN = 35, GST = 36;
export class Puffs {
  constructor(ctx, atlas, rng, space) {
    this.space = space;
    this.ctx = ctx; this.rng = rng; this.max = Math.round(4200 * ctx.settings.particles) + 300; this.p = new Float32Array(this.max * ST); this.n = 0; this.extra = 420; const cap = this.max + this.extra;
    this.keys = new Float32Array(cap); this.idx = new Uint32Array(cap); this.tmpI = new Uint32Array(cap); this.cnt = new Uint32Array(1024); this.tr = new Float32Array(this.extra * 20); this.tn = 0; this.wind = new THREE.Vector3(); this.wat = new THREE.Vector3(); this.pp = new THREE.Vector3(); this.tick = 0; this.ut = -1; this.ux = this.uz = this.uy = 0;
    this.B = instanced(cap, [['iPos', 4], ['iAxis', 4], ['iTex', 4], ['iCol', 4], ['iMisc', 4]]);
    const matO = { uniforms: { tA: { value: atlas.A }, tB: { value: atlas.B }, tM: { value: atlas.M }, mvS: { value: [...atlas.mvScale] }, uScope: { value: 0 } }, vertexShader: VS, fragmentShader: FS }; this.mat = fxMaterial(matO); this.matLow = fxMaterial({ ...matO, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    this.mesh = new THREE.Mesh(this.B.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 20; this.mesh.matrixAutoUpdate = false; ctx.fxScene.add(this.mesh); this.pxArea = 0;
    // everything farther than an active raymarched fireball goes into a second small draw underneath it
    this.B2 = instanced(1400, [['iPos', 4], ['iAxis', 4], ['iTex', 4], ['iCol', 4], ['iMisc', 4]]); this.mesh2 = new THREE.Mesh(this.B2.g, this.mat); this.mesh2.frustumCulled = false; this.mesh2.renderOrder = 14; this.mesh2.matrixAutoUpdate = false; this.mesh2.visible = false; ctx.fxScene.add(this.mesh2); this.splitAt = null;
    // when a lot of smoke is on screen it is drawn at half resolution into its own target and laid over the picture with a depth aware filter: a quarter of the cost, no halos around trucks and people
    this.rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthBuffer: false }); this.half = false; this.halfAt = (ctx.settings.phone ? { high: 2.4, medium: 2, low: 1.4 } : { high: 6, medium: 4, low: 1.6 })[ctx.settings.quality] || 6;
    this.quads = [[this.mesh, 20], [this.mesh2, 14]].map(([m, order]) => { const sc = new THREE.Scene(); sc.matrixWorldAutoUpdate = false; const c = new THREE.Mesh(m.geometry, this.matLow); c.frustumCulled = false; c.matrixAutoUpdate = false; sc.add(c); const q = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), fxMaterial({ uniforms: { tLow: { value: this.rt.texture }, uLow: { value: new THREE.Vector2(4, 4) } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: LOWF }));
      q.frustumCulled = false; q.matrixAutoUpdate = false; q.renderOrder = order; q.visible = false; q.onBeforeRender = (r, _s, cam) => this.lowPass(r, cam, sc, q); ctx.fxScene.add(q); return q; });
  }
  lowPass(r, cam, sc, q) {
    const S = this.ctx.pipeline.size, w = Math.max(2, Math.ceil(S.x / 2)), h = Math.max(2, Math.ceil(S.y / 2)), A = this.mat.uniforms.atRes.value, ax = A.x, ay = A.y, old = r.getRenderTarget(), ca = r.getClearAlpha(); if (this.rt.width !== w || this.rt.height !== h) this.rt.setSize(w, h);
    A.set(w, h); r.setRenderTarget(this.rt); r.setClearAlpha(0); r.clear(true, false, false); r.render(sc, cam); r.setClearAlpha(ca); r.setRenderTarget(old); A.set(ax, ay); q.material.uniforms.uLow.value.set(w, h);
  }
  /** Spawn one particle; returns its base offset in this.p (or -1 when full). Colours are linear albedo. pri 0 = ambient (dropped first), 1 = normal, 2 = important. */
  add(kind, x, y, z, vx, vy, vz, s0, s1, life, alpha, r, g, b, pri = 1) {
    const lim = pri === 0 ? this.max * 0.72 : pri === 1 ? this.max * 0.94 : this.max; if (this.n >= lim) { if (pri < 2) return -1; if (this.n >= this.max) return -1; }
    const p = this.p, o = this.n++ * ST, R = this.rng, K = KIND[kind];
    p[o + X] = x; p[o + Y] = y; p[o + Z] = z; p[o + VX] = vx; p[o + VY] = vy; p[o + VZ] = vz; p[o + AGE] = 0; p[o + LIFE] = life; p[o + S0] = s0; p[o + S1] = s1; p[o + ROT] = K.axis ? 0 : R() * 6.2832; p[o + RV] = (R() - 0.5) * 0.22; p[o + AL] = alpha; p[o + CR] = r; p[o + CG] = g; p[o + CB] = b;
    p[o + KD] = K.id; p[o + SEED] = R(); p[o + GY] = this.under(x, z); p[o + RISE] = K.rise; p[o + AX] = 0; p[o + AY] = K.axis ? 1 : 0; p[o + AZ] = 0; p[o + STR] = 1; p[o + EM] = 0; p[o + WK] = K.wind; p[o + FOFF] = 0; p[o + FLIP] = R() < 0.5 ? -1 : 1; p[o + SD] = 0; p[o + DRAG] = K.drag; p[o + SZ] = s0; p[o + PRI] = pri; p[o + ERO] = 0; p[o + GST] = -1; p[o + SUN] = this.space.sun(x, y, z); p[o + IN] = this.space.indoors(x, y, z, p[o + GY]) ? this.space.roofAt(x, z) : 0; if (p[o + IN]) { p[o + GY] = this.floor(x, y, z); p[o + LIFE] = Math.min(life, 9); } return o;
  }
  /** Height of the ground, worked out once for all the puffs of one hit. */
  under(x, z) { if (this.ut !== this.tick || Math.abs(x - this.ux) > 0.3 || Math.abs(z - this.uz) > 0.3) { this.ux = x; this.uz = z; this.ut = this.tick; this.uy = heightAt(x, z); } return this.uy; }
  floor(x, y, z) { return this.ctx.solids ? this.ctx.solids.floorAt(x, z, y, 0.3) : heightAt(x, z); }
  axis(o, x, y, z, stretch = 1) { if (o >= 0) { const p = this.p; p[o + AX] = x; p[o + AY] = y; p[o + AZ] = z; p[o + STR] = stretch; } return o; }
  set(o, k, v) { if (o >= 0) this.p[o + k] = v; return o; }
  /** Immediate sprite for one frame (attached flames). size = width, stretch = height/width, anchored at its base when anchor=1. */
  now(layer, frame, x, y, z, size, ax, ay, az, stretch, alpha, r, g, b, em, soft, seed, flip, anchor, erode = 0) {
    if (this.tn >= this.extra) return; const t = this.tr, o = this.tn++ * 20; t[o] = x; t[o + 1] = y; t[o + 2] = z; t[o + 3] = size; t[o + 4] = ax; t[o + 5] = ay; t[o + 6] = az; t[o + 7] = stretch; t[o + 8] = frame; t[o + 9] = layer; t[o + 10] = flip * 1.7; t[o + 11] = erode; t[o + 12] = r; t[o + 13] = g; t[o + 14] = b; t[o + 15] = alpha; t[o + 16] = em; t[o + 17] = soft; t[o + 18] = seed; t[o + 19] = anchor;
  }
  update(dt) {
    const p = this.p, W = this.ctx.wind, wd = W.dir, base = W.base, t = W.t; this.tick++; const slice = this.tick & 15;
    for (let i = 0; i < this.n; i++) {
      let o = i * ST; p[o + AGE] += dt; const life = p[o + LIFE];
      if (p[o + AGE] >= life) { const l = --this.n * ST; if (l !== o) p.copyWithin(o, l, l + ST); i--; continue; }
      const K = KL[p[o + KD]], u = p[o + AGE] / life, s = p[o + S0] + (p[o + S1] - p[o + S0]) * Math.pow(u, K.gp); p[o + SZ] = s;
      if (((i + 5) & 15) === slice) p[o + SUN] += (this.space.sun(p[o + X], p[o + Y], p[o + Z]) - p[o + SUN]) * 0.6;
      if ((i & 15) === slice && K.hug > -1) { const g = heightAt(p[o + X], p[o + Z]), r = this.space.roofAt(p[o + X], p[o + Z]); p[o + IN] = r && p[o + Y] - g < r ? r : 0; p[o + GY] = r ? this.floor(p[o + X], p[o + Y], p[o + Z]) : g; }
      const inn = p[o + IN], ab = Math.max(0, p[o + Y] - p[o + GY]), gust = p[o + GST] < 0 || (i & 7) === (slice & 7) ? (p[o + GST] = W.gustAt(t, p[o + X], p[o + Z])) : p[o + GST], wk = (inn ? 0.06 : 1) * p[o + WK] * base * gust * Math.min(1.35, 0.42 + 0.21 * Math.log(1 + ab * 2)), sd = p[o + SEED] * 40, a = p[o + AGE], tb = K.turb * (0.4 + 0.12 * wk);
      const tx = wd.x * wk + tb * Math.sin(a * 1.1 + sd * 3.1), tz = wd.z * wk + tb * Math.cos(a * 0.9 + sd * 5.3), ty = p[o + RISE] * (K.id === KIND.smoke.id ? 1 / (1 + a * 0.028) : 1 - u * 0.7) + tb * 0.45 * Math.sin(a * 1.4 + sd * 7.7), e = 1 - Math.exp(-p[o + DRAG] * dt);
      p[o + VX] += (tx - p[o + VX]) * e; p[o + VY] += (ty - p[o + VY]) * e; p[o + VZ] += (tz - p[o + VZ]) * e; p[o + X] += p[o + VX] * dt; p[o + Y] += p[o + VY] * dt; p[o + Z] += p[o + VZ] * dt; p[o + ROT] += p[o + RV] * dt * (1 - u);
      if (K.hug > -1) { const lo = p[o + GY] + s * K.hug; if (p[o + Y] < lo) { p[o + Y] = lo; if (p[o + VY] < 0) p[o + VY] = 0; } }
      if (inn) { const hi = p[o + GY] + inn - s * 0.22; if (p[o + Y] > hi && hi > p[o + GY]) { p[o + Y] = hi; if (p[o + VY] > 0) { p[o + VX] *= 1.02; p[o + VY] = 0; } } } // pools under the ceiling
    }
  }
  /** Fill the instance buffer back to front. Drops particles that are off screen, sub-pixel or beyond the fill budget. */
  build(cam) {
    const p = this.p, e = cam.matrixWorldInverse.elements, a0 = e[2], a1 = e[6], a2 = e[10], a3 = e[14], pr = cam.projectionMatrix.elements, px = pr[0], py = pr[5], H = this.ctx.pipeline?.size?.y || innerHeight, keys = this.keys, idx = this.idx, ai = (this.ai ||= new Float32Array(this.keys.length)); let m = 0, area = 0, big = 0, small = 0, main = 0; const total = this.n + this.tn, tr = this.tr;
    for (let i = 0; i < total; i++) {
      const T = i >= this.n, b = T ? tr : p, o = T ? (i - this.n) * 20 : i * ST, x = b[o], y = b[o + 1], z = b[o + 2], s = T ? b[o + 3] * Math.max(1, b[o + 7]) : p[o + SZ] * Math.max(1, p[o + STR]), d = -(a0 * x + a1 * y + a2 * z + a3);
      if (d < 0.12 - s * 0.35) continue; const w = Math.max(d, 0.1), cx = (e[0] * x + e[4] * y + e[8] * z + e[12]) * px / w, cy = (e[1] * x + e[5] * y + e[9] * z + e[13]) * py / w, rx = s * px / w, ry = s * py / w;
      if (Math.abs(cx) > 1 + rx || Math.abs(cy) > 1 + ry) continue; const pix = s * py / w * H * 0.5; if (pix < 0.7) continue; const A = Math.min(4, rx * ry); area += A; ai[i] = A; if (!T) { if (p[o + PRI] > 1) main += A; else if (A > LARGE) big += A; else small += A; } keys[m] = d; idx[m++] = i;
    }
    this.pxArea = area; this.sort(m); let out = this.B.arr, spent = 0;
    // Over the budget the large sheets of smoke are thinned out first, and the ones that stay grow denser instead: a column keeps its body with a fraction of the layers. The small ones at its foot stay as long as there is room.
    let room = this.budget ? Math.max(this.budget * 0.35, this.budget - (area - big - small)) : 1e9, keepM = this.budget ? Math.min(1, this.budget * 0.9 / Math.max(main, 1e-6)) : 1, keepS = Math.min(1, room * 0.6 / Math.max(small, 1e-6)), keepB = Math.min(1, Math.max(room * 0.4, room - small * keepS) / Math.max(big, 1e-6)); const id = this.idx, most = this.budget ? this.budget * 1.55 : 1e9;
    // Which sheets stay is decided by a number each got by chance, so the sum can come out too high: then all shares go down a little, at most twice.
    if (area > most) for (let t = 0; t < 2; t++) { let w = 0; for (let j = 0; j < m; j++) { const i = id[j]; if (i >= this.n) continue; const o = i * ST; if (p[o + SEED] <= (p[o + PRI] < 2 ? (ai[i] > LARGE ? keepB : keepS) : keepM)) w += ai[i]; } if (w <= most) break; const f = Math.max(0.7, most * 0.95 / w); keepS *= f; keepB *= f; keepM *= f; }
    let k = 0; let far = 0, sd = -1; if (this.splitAt) { const c = this.splitAt; sd = -(a0 * c.x + a1 * c.y + a2 * c.z + a3); if (sd >= 0) out = this.B2.arr; /* a blast behind the eye splits nothing */ }
    for (let j = m - 1; j >= 0; j--) { // far to near
      const i = id[j]; if (sd >= 0) { const o = i >= this.n ? (i - this.n) * 20 : i * ST, b = i >= this.n ? tr : p; if (k >= 1400 || -(a0 * b[o] + a1 * b[o + 1] + a2 * b[o + 2] + a3) < sd) { far = k; k = 0; sd = -1; out = this.B.arr; } } const q = k * 20; if (i >= this.n) { const o = (i - this.n) * 20; for (let c = 0; c < 20; c++) out[q + c] = tr[o + c]; k++; continue; }
      const o = i * ST, K = KL[p[o + KD]], u = p[o + AGE] / p[o + LIFE]; let al = p[o + AL];
      const kp = p[o + PRI] < 2 ? (ai[i] > LARGE ? keepB : keepS) : keepM; if ((kp < 1 && p[o + SEED] > kp) || spent + ai[i] > most) continue; spent += ai[i];
      const fi = K.fi > 0 ? Math.min(1, u / K.fi) : 1, fo = u > 1 - K.fo ? (1 - u) / K.fo : 1; al *= fi * fo * fo * (3 - 2 * fo); if (al < 0.003) continue; if (kp < 0.95) al = Math.min(0.94, 1 - Math.pow(1 - Math.min(0.97, al), Math.min(4, 1 / kp)));
      const s = p[o + SZ]; out[q] = p[o + X]; out[q + 1] = p[o + Y]; out[q + 2] = p[o + Z]; out[q + 3] = s; let ax = p[o + AX], ay = p[o + AY], az = p[o + AZ];
      if (K.axis) { out[q + 4] = ax; out[q + 5] = ay; out[q + 6] = az; out[q + 7] = p[o + STR]; } else { out[q + 4] = 0; out[q + 5] = 0; out[q + 6] = 0; out[q + 7] = p[o + ROT]; }
      out[q + 8] = Math.min(62.99, K.fr[0] + (K.fr[1] - K.fr[0]) * Math.pow(u, K.fp) + p[o + FOFF]); if (K.em === 1) out[q + 8] = (p[o + SEED] * 64 + p[o + AGE] * 26) % 64; out[q + 9] = K.l; out[q + 10] = p[o + FLIP] * (1 + p[o + SUN]); out[q + 11] = K.er[0] + (K.er[1] - K.er[0]) * u + p[o + ERO]; out[q + 12] = p[o + CR]; out[q + 13] = p[o + CG]; out[q + 14] = p[o + CB]; out[q + 15] = al;
      out[q + 16] = K.em ? p[o + EM] * (K.em === 1 ? fo : (1 - u) * (1 - u)) : p[o + EM]; if (K.em === 2) out[q + 15] *= 1 - u; out[q + 17] = p[o + SD] > 0 ? p[o + SD] : Math.max(0.02, K.soft * s); out[q + 18] = p[o + SEED]; out[q + 19] = K.em === 1 ? 2 : K.axis === 1 ? 1 : 0; k++;
    }
    if (sd >= 0) { far = k; k = 0; } this.drawn = k + far; this.spent = spent; this.B.commit(k); this.B2.commit(far); this.tn = 0; const hf = (this.half = !!this.ctx.pipeline?.size && area > this.halfAt * (this.half ? 0.7 : 1)); this.mesh.visible = !hf && k > 0; this.mesh2.visible = !hf && far > 0; this.quads[0].visible = hf && k > 0; this.quads[1].visible = hf && far > 0;
  }
  sort(m) { // radix (2 passes of 10 bits) on log depth; stable, allocation free
    const K = this.keys, I = this.idx, T = this.tmpI, C = this.cnt, q = this.q ||= new Uint32Array(K.length), n = this.n + this.tn; for (let i = 0; i < m; i++) q[I[i] < n ? i : i] = Math.min(1048575, Math.max(0, Math.log2(Math.max(0.05, K[i]) * 20) * 65000)) | 0; const S = this.s1 ||= new Uint32Array(K.length), Q2 = this.q2 ||= new Uint32Array(K.length);
    C.fill(0); for (let i = 0; i < m; i++) C[q[i] & 1023]++; let s = 0; for (let i = 0; i < 1024; i++) { const c = C[i]; C[i] = s; s += c; } for (let i = 0; i < m; i++) { const j = C[q[i] & 1023]++; T[j] = I[i]; Q2[j] = q[i]; }
    C.fill(0); for (let i = 0; i < m; i++) C[Q2[i] >>> 10]++; s = 0; for (let i = 0; i < 1024; i++) { const c = C[i]; C[i] = s; s += c; } for (let i = 0; i < m; i++) { const j = C[Q2[i] >>> 10]++; S[j] = T[i]; } I.set(S.subarray(0, m));
  }
  clear() { this.n = 0; this.tn = 0; }
}
export const STRIDE = ST;
export const F = { RISE, AXX: AX, STR, EM, WK, FOFF, FLIP, SD, DRAG, SEED, RV, ERO, GY, AL };

const VS = FX_GLSL + /* glsl */`
attribute vec4 iPos, iAxis, iTex, iCol, iMisc; varying vec2 vUv; varying vec4 vCol; flat varying vec4 vT; varying highp float vZ; flat varying vec4 vM; varying vec3 vW1, vW2, vAmbA, vAmbB; varying vec3 vTr, vHz, vFl1, vFl2; varying vec2 vPx;
void six(vec3 l, out vec3 p, out vec3 n) { vec3 w = l * l; p = w * step(vec3(0.0), l); n = w - p; }
void main() {
  mat3 cam = mat3(atCamWorld2[0].xyz, atCamWorld2[1].xyz, atCamWorld2[2].xyz); highp vec3 c = iPos.xyz; vec3 toCam = normalize(atCamPos - c), rt, up; vec2 q = position.xy; float s = iPos.w * 0.5, hgt = s;
  bool ax = dot(iAxis.xyz, iAxis.xyz) > 0.01;
  if (ax) { vec3 a = normalize(iAxis.xyz); float k = dot(a, toCam); up = a - toCam * k; float l = length(up); up = l > 0.02 ? up / l : cam[1]; rt = cross(up, toCam); hgt = s * iAxis.w * mix(max(l, 0.0), 1.0, 0.12); }
  else { vec3 r0 = normalize(cross(cam[1], toCam)), u0 = cross(toCam, r0); float cs = cos(iAxis.w), sn = sin(iAxis.w); rt = r0 * cs + u0 * sn; up = u0 * cs - r0 * sn; }
  highp vec3 wp = c + rt * q.x * s + up * (iMisc.w > 0.5 ? (q.y + 1.0) : q.y) * hgt;
  vUv = q * 0.5 + 0.5; vUv.x = iTex.z > 0.0 ? vUv.x : 1.0 - vUv.x; float fl0 = sign(iTex.z), sunK = clamp(abs(iTex.z) - 1.0, 0.0, 1.0); vT = vec4(iTex.x, iTex.y, iTex.w, sunK); vM = iMisc;
  vec3 L = vec3(dot(atSunDir, rt), dot(atSunDir, up), dot(atSunDir, toCam)); L.x *= fl0; six(L, vW1, vW2);
  vec3 r2 = rt * fl0; vAmbA = vec3(1.0); 
  vec3 T = atmosTransmit(c); vTr = T; vHz = atmosHazeCol(-toCam) * (1.0 - T);
  highp vec3 fl = fxLightPos - c; float d2 = dot(fl, fl); fl /= sqrt(d2 + 0.01); vec3 F = vec3(dot(fl, r2), dot(fl, up), dot(fl, toCam)); six(F, vFl1, vFl2); float at = 1.0 / (d2 + s * s * 0.5 + 0.5); vFl1 *= at; vFl2 *= at;
  vAmbA = atmosAmbient(up) * 0.36 + atmosAmbient(toCam) * 0.20; vAmbB = (atmosAmbient(r2) + atmosAmbient(-r2)) * 0.17;
  vCol = iCol; highp vec4 mv = viewMatrix * vec4(wp, 1.0); vZ = -(viewMatrix * vec4(c, 1.0)).z; if (ax) vZ = -mv.z; gl_Position = projectionMatrix * mv; if (gl_Position.w > 0.0) gl_Position.z = 0.0;
  vPx = vec2(iPos.w * projectionMatrix[1][1] / max(vZ, 0.1) * atRes.y * 0.5, s);
}`.replace(/mat3\(atCamWorld2\[0\]\.xyz, atCamWorld2\[1\]\.xyz, atCamWorld2\[2\]\.xyz\)/, 'transpose(mat3(viewMatrix))');
const FS = FX_GLSL + /* glsl */`
uniform float uScope;
uniform sampler2DArray tA, tB, tM; uniform float mvS[4];
varying vec2 vUv; varying vec4 vCol; flat varying vec4 vT; varying highp float vZ; flat varying vec4 vM; varying vec3 vW1, vW2, vAmbA, vAmbB; varying vec3 vTr, vHz, vFl1, vFl2; varying vec2 vPx;
vec3 cell(float f, vec2 uv) { uv = clamp(uv, 0.008, 0.992); return vec3((vec2(mod(f, 8.0), 7.0 - floor(f / 8.0)) + uv) * 0.125, vT.y); }
void main() {
  float f = vT.x, f0 = floor(f), b = f - f0, f1 = vT.y > 2.5 ? mod(f0 + 1.0, 64.0) : min(f0 + 1.0, 63.0); vec2 uv = vUv; float k = mvS[int(vT.y + 0.5)];
  // fine turbulent warp + erosion from the 3D noise keeps magnified sprites from looking soft or repeated
  float px = vPx.x; float det = smoothstep(90.0, 420.0, px); highp vec3 np = vec3(uv * 2.1 + vM.z * 7.3, vM.z * 3.7 + f * 0.012); vec4 n = texture(fxNoise, np);
  uv += (n.gb - 0.5) * 0.020;
  vec2 g = dFdx(vUv), h = dFdy(vUv); g *= 0.125; h *= 0.125;
  vec2 m0 = (texture(tM, cell(f0, uv)).rg * 2.0 - 1.0) * k, m1 = (texture(tM, cell(f1, uv)).rg * 2.0 - 1.0) * k; vec3 c0 = cell(f0, uv - m0 * b), c1 = cell(f1, uv + m1 * (1.0 - b));
  vec4 A = mix(textureGrad(tA, c0, g, h), textureGrad(tA, c1, g, h), b), B = mix(textureGrad(tB, c0, g, h), textureGrad(tB, c1, g, h), b);
  float a = B.a; if (a < 0.004) discard;
  float n2 = 0.5; if (det > 0.0) { n2 = texture(fxNoise, np * 3.3 + 0.4).b * 0.6 + texture(fxNoise, np * 7.9 + 0.1).b * 0.4; a = clamp(a - det * (0.62 - n2) * 0.55 * (1.0 - a) , 0.0, 1.0); }
  float er = vT.z * (0.75 + 0.5 * n.r); a = clamp((a - er) / (1.0 - er), 0.0, 1.0);
  if (vM.w < 0.5) { float rr = length(uv * 2.0 - 1.0) + (n.g - 0.5) * 0.40 + (n2 - 0.5) * 0.10 * det; a *= 1.0 - smoothstep(vT.y > 0.5 ? 0.45 : 0.50, 1.0, rr); } else if (vT.y > 2.5 && vM.w < 1.5) { float lo = smoothstep(0.0, 0.10, uv.y + (n.g - 0.5) * 0.12); a *= lo; B.b *= lo; } else if (vM.w > 1.5) { float lo = smoothstep(0.02, 0.38, uv.y + (n.g - 0.5) * 0.25); a *= lo; B.b *= lo; } // never show the frame edge
  // depth fades
  highp float sz = fxSceneZ(); float soft = vM.y; a *= clamp((sz - vZ + (vM.w > 0.5 ? soft * 2.0 : soft * 0.35)) / soft, 0.0, 1.0) * smoothstep(0.18, 0.55 + 0.25 * vPx.y, vZ) * mix(1.0, 0.10 + 0.90 * smoothstep(14.0, 70.0, vZ), uScope); // an optic focused far away looks straight through dust at the muzzle
  float al = a * vCol.a; if (al < 0.002) discard;
  vec3 P = vec3(A.r, A.b, B.r), N = vec3(A.g, A.a, B.g);
  float lm = dot(vW1, P) + dot(vW2, N); lm *= 1.0 + det * (n2 - 0.6) * 0.5;
  vec3 lit = atSunCol * lm * 0.40 * (0.10 + 0.90 * vT.w) + vAmbA * (P.y * 0.8 + P.z * 0.5) + vAmbB * (P.x + N.x) + fxLightCol * (dot(vFl1, P) + dot(vFl2, N)) * 0.32;
  if (vM.x < -0.5) lit = mix(vAmbA * 0.9 + vAmbB, lit, fxGroundLit()); vec3 col = vCol.rgb * lit; vec3 em = vec3(0.0); float e = vM.x;
  if (e > 0.0) {
    if (vT.y > 2.5) { float hh = B.b; em = fxFire(clamp(hh * (0.66 + 0.56 * n2) , 0.0, 1.05)) * e * (vCol.a * clamp((sz - vZ + soft) / soft, 0.0, 1.0)); al *= 0.55; float cut = smoothstep(0.0, 0.10, hh - er * 0.4); em *= cut; al *= cut; }
    else { float hh = clamp(a * (0.35 + 0.75 * B.r) * (0.55 + 0.75 * n2), 0.0, 1.2); em = fxFire(hh * min(1.25, 0.55 + 0.45 * e)) * e * vCol.a; al *= 0.5; }
  }
  gl_FragColor = vec4((col * vTr + vHz) * al + em * vTr, al);
}`;

const LOWF = FX_GLSL + /* glsl */`
varying vec2 vUv; uniform highp sampler2D tLow; uniform vec2 uLow;
void main() {
  highp vec2 t = vUv * uLow - 0.5, b = floor(t), f = t - b; highp float z = fxHasDepth > 0.5 ? atmosViewZ(textureLod(fxDepth, vUv, 0.0).r) : 1.0, sw = 0.0; vec4 c = vec4(0.0);
  for (int i = 0; i < 4; i++) { vec2 o = vec2(float(i & 1), float(i >> 1)); highp vec2 u = (clamp(b + o, vec2(0.0), uLow - 1.0) + 0.5) / uLow; vec2 m = mix(1.0 - f, f, o); highp float zz = fxHasDepth > 0.5 ? atmosViewZ(textureLod(fxDepth, u, 0.0).r) : 1.0; float w = m.x * m.y * exp(-min(abs(zz - z) / (0.02 * z + 0.05), 30.0)) + 1e-5; c += textureLod(tLow, u, 0.0) * w; sw += w; }
  c /= sw; if (c.a < 0.002 && c.r < 0.002) discard; gl_FragColor = c;
}`;
