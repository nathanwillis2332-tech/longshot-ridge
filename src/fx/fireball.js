// Raymarched volumetric fireball: a cluster of growing lobes displaced by cauliflower noise. Sphere-traced to the surface, then integrated.
// Rendered into one shared target only over its screen rectangle (never more pixels than the cap), right before its quad is composited in fxScene.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
import { makeRng } from '../core/noise.js';
import { FX_GLSL, fxMaterial, fxU } from './common.js';
const _up = new THREE.Vector3(0, 1, 0), NB = 11, Q = { high: [720, 512, 46], medium: [512, 384, 36], low: [336, 256, 26] },
  // Phones: the same fire for a fraction of the work. Several big ones at once, seen large through the scope, kept the graphics chip busy for so long that the game stood still. PX: pixels all fires together may take.
  POCKET = { high: [320, 240, 26], medium: [288, 216, 26], low: [256, 192, 24] }, PX = { one: 64000, many: 44000 };
const sst = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// what burns decides the look: hot(t) temperature, fl(t) white flash, so(t) how much of the skin is smoke or dust, cr(t) crust, colours of that skin (young, old), k expansion time, light candela
const PROFILE = {
  fuel: { life: 9, fade: 4.2, k: 0.16, hot: (t) => 1.04 * Math.exp(-t * 0.30 - 0.030 * t * t) + 0.55 * Math.exp(-t * 7), fl: (t) => 9 * Math.exp(-t * 26), so: (t) => sst(0.35, 2.5, t), cr: (t) => [sst(0.35, 1.2, t), sst(0.2, 0.6, t)], a: [0.105, 0.078, 0.058], b: [0.050, 0.046, 0.044], light: (t) => 5200 * Math.exp(-t * 11) + 1500 * Math.exp(-t * 1.7) + 260 * Math.exp(-t * 0.5) },
  he:   { life: 3.6, fade: 2.4, k: 0.060, hot: (t) => 1.25 * Math.exp(-t * 15), fl: (t) => 16 * Math.exp(-t * 34), so: (t) => sst(0.02, 0.09, t), cr: (t) => [sst(0.02, 0.10, t), sst(0.03, 0.12, t)], a: [0.130, 0.096, 0.066], b: [0.225, 0.166, 0.114], light: (t) => 8500 * Math.exp(-t * 36) },
  frag: { life: 2.8, fade: 2.0, k: 0.038, hot: (t) => 1.15 * Math.exp(-t * 24), fl: (t) => 14 * Math.exp(-t * 45), so: (t) => sst(0.01, 0.06, t), cr: (t) => [sst(0.01, 0.07, t), sst(0.02, 0.09, t)], a: [0.115, 0.098, 0.080], b: [0.210, 0.175, 0.140], light: (t) => 15000 * Math.exp(-t * 48) },
  ammo: { life: 3.2, fade: 2.0, k: 0.090, hot: (t) => 1.15 * Math.exp(-t * 1.3 - 1.2 * t * t), fl: (t) => 9 * Math.exp(-t * 26), so: (t) => sst(0.15, 1.1, t), cr: (t) => [sst(0.1, 0.6, t), sst(0.1, 0.5, t)], a: [0.140, 0.122, 0.106], b: [0.225, 0.210, 0.193], light: (t) => 6500 * Math.exp(-t * 11) },
};
export class Fireballs {
  constructor(ctx) {
    this.ctx = ctx; const pocket = (this.pocket = !!ctx.settings.phone), q = (pocket ? POCKET : Q)[ctx.settings.quality] || Q.high; this.cap = q; this.rt = new THREE.WebGLRenderTarget(q[0], q[1], { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
    this.march = fxMaterial({ transparent: false, blending: THREE.NoBlending, defines: { STEPS: q[2], NB }, uniforms: { uRect: { value: new THREE.Vector4() }, uB: { value: Array.from({ length: NB }, () => new THREE.Vector4()) }, uC: { value: new THREE.Vector4() }, uState: { value: new THREE.Vector4() }, uLo: { value: new THREE.Vector3() }, uHi: { value: new THREE.Vector3() }, uSeed: { value: 0 }, uTemp: { value: new THREE.Vector4() }, uCr: { value: 0 }, uDirt: { value: 0 }, uSun: { value: 1 }, uAlbA: { value: new THREE.Vector3() }, uAlbB: { value: new THREE.Vector3() }, uVc: { value: new THREE.Vector4() }, uVr: { value: new THREE.Vector4() } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: MF });
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.march); this.tri.frustumCulled = false; this.sc = new THREE.Scene(); this.sc.add(this.tri); this.oc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.onEvict = null; this.list = Array.from({ length: (!pocket && { high: 5, medium: 4 }[ctx.settings.quality]) || 3 }, (_, i) => this.slot(i)); this.v = new THREE.Vector3();
  }
  slot(i) {
    const m = fxMaterial({ uniforms: { t: { value: this.rt.texture }, uUV: { value: new THREE.Vector2(1, 1) }, uRect: { value: new THREE.Vector4() }, uTx: { value: new THREE.Vector2(1 / this.cap[0], 1 / this.cap[1]) } }, vertexShader: 'uniform vec4 uRect; varying vec2 vQ; void main(){ vQ = position.xy * 0.5 + 0.5; gl_Position = vec4(mix(uRect.xy, uRect.zw, vQ), 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; uniform vec2 uUV, uTx; varying vec2 vQ; void main(){ vec2 u = clamp(vQ * uUV, uTx * 0.5, uUV - uTx * 0.5); vec4 c = texture2D(t, u); if (c.a < 0.002 && c.r < 0.002) discard; gl_FragColor = c; }' });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); mesh.frustumCulled = false; mesh.renderOrder = 15 + i * 0.1; mesh.visible = false; this.ctx.fxScene.add(mesh);
    const f = { on: false, mesh, m, t: 0, size: 1, pos: new THREE.Vector3(), b: [], blobs: Array.from({ length: NB }, () => new THREE.Vector4()), rect: new THREE.Vector4(), lo: new THREE.Vector3(), hi: new THREE.Vector3(), drift: new THREE.Vector3(), seed: 0, exp: 0, life: 9, vr: new THREE.Vector4(), vc: new THREE.Vector4() };
    mesh.onBeforeRender = (r) => this.render(r, f); return f;
  }
  spawn(pos, size, seed, vel, kind = 'fuel', normal = null, k = 1) {
    let f = this.list.find((x) => !x.on); if (!f) { f = this.list.reduce((a, b) => (a.t / a.life > b.t / b.life ? a : b)); this.onEvict?.(f); } f.gen = (f.gen || 0) + 1; const R = makeRng(seed); f.on = true; f.t = 0; f.size = size; f.pos.copy(pos); f.seed = R() * 8; f.drift.set(0, 0, 0); f.vx = (vel?.x || 0) * 0.35; f.vz = (vel?.z || 0) * 0.35; f.b.length = 0; f.kind = kind; f.pf = PROFILE[kind] || PROFILE.fuel; f.life = f.pf.life; f.n = f.n || new THREE.Vector3(); f.n.copy(normal || _up).normalize(); f.wall = f.n.y < 0.6; f.ta = f.ta || new THREE.Vector3(); f.tb = f.tb || new THREE.Vector3(); if (f.wall) { f.ta.crossVectors(_up, f.n).normalize(); f.tb.crossVectors(f.n, f.ta); } else { f.n.copy(_up); f.ta.set(1, 0, 0); f.tb.set(0, 0, 1); }
    if (kind !== 'fuel') { this.dust(f, R); return f; } const a0 = R() * 6.28, sgn = R() < 0.5 ? -1 : 1;
    // one big cap that climbs, a second shoulder, a stem and a core under them, and a skirt of low lobes that rolls outward along the ground
    for (let i = 0; i < NB; i++) { const tall = i < 3, mid = i === 4 || i === 5, core = i === 3, a = a0 + i * 2.39996, d = core ? 0.5 : mid ? R.range(2.8, 4.6) : R.range(5.4, 8.4); const tx = i === 0 ? sgn * R.range(1.6, 3.4) : i === 1 ? -sgn * R.range(3.6, 5.6) : R.range(-1.2, 1.2);
      f.b.push({ x: tall ? tx : Math.cos(a) * d * 1.2, z: tall ? R.range(-2.2, 2.2) : Math.sin(a) * d * 0.85, y: core ? 3.2 : i === 0 ? R.range(8.0, 9.2) : i === 1 ? R.range(5.2, 7.2) : tall ? R.range(4.8, 6.0) : mid ? R.range(3.6, 5.2) : R.range(1.4, 3.0), r: core ? 4.3 : i === 0 ? R.range(4.5, 5.2) : tall ? R.range(3.2, 4.1) : mid ? R.range(2.8, 3.6) : R.range(2.4, 3.6), up: i === 0 ? R.range(1.75, 2.05) : i === 1 ? R.range(1.25, 1.65) : i === 2 ? R.range(1.45, 1.65) : core ? 0.95 : mid ? R.range(0.7, 1.15) : R.range(0.25, 0.6), d: R.range(0, 0.05) * (tall ? 1 : 0.6), k: R.range(0.12, 0.2) * (tall ? 1.15 : 1), g: R.range(0.9, 1.3) * (i === 0 ? 1.9 : tall || mid ? 1.5 : 1.1) }); }
    return f;
  }
  dust(f, R) { // high explosive: a squat dome with a low skirt and a few fast fingers of dirt; frag and ammo are rounder and smaller
    const he = f.kind === 'he', a0 = R() * 6.28; for (let i = 0; i < NB; i++) { const core = i === 0, fing = i > 0 && i < (he ? 6 : 4), a = a0 + i * 2.39996, d = core ? 0 : fing ? (i === 1 ? 0.6 : he ? R.range(1.8, 5.2) : R.range(0.5, 2.9)) : R.range(2.6, he ? 4.6 : 4.2);
      f.b.push({ x: Math.cos(a) * d, z: Math.sin(a) * d, y: core ? 3.0 : fing ? (he ? (i === 1 ? R.range(9.0, 10.5) : R.range(5.0, 8.6)) : R.range(4.4, 7.0)) : R.range(0.8, 2.2), r: core ? 3.1 : fing ? (i === 1 ? R.range(1.7, 2.2) : R.range(1.5, 2.5)) : R.range(1.7, 2.8), up: fing ? R.range(0.5, 1.2) : R.range(0.2, 0.6), d: core ? 0 : R.range(0, 0.02), k: f.pf.k * R.range(0.8, 1.5) * (fing ? 2.2 : 1), g: R.range(0.8, 1.4) * 1.5 }); }
  }
  update(dt) {
    let L = null; for (const f of this.list) {
      if (!f.on) continue; f.t += dt; const t = f.t, s = f.size, w = this.ctx.wind; if (t > f.life) { f.on = false; f.mesh.visible = false; continue; } const wk = w.speed * 0.45 * (1 - Math.exp(-t * 0.8)); f.drift.x += (w.dir.x * wk + f.vx * Math.exp(-t * 2)) * dt; f.drift.z += (w.dir.z * wk + f.vz * Math.exp(-t * 2)) * dt;
      f.lo.set(1e9, 1e9, 1e9); f.hi.set(-1e9, -1e9, -1e9); const amp = 2.7 * s;
      for (let i = 0; i < NB; i++) { const b = f.b[i], u = Math.max(0, t - b.d), e = 1 - Math.exp(-u / b.k), lift = f.kind === 'fuel' ? b.up * 1.75 * Math.pow(u, 0.94) * Math.min(1, 0.25 + u) : b.up * 1.05 * Math.pow(u, 1.12) * (0.4 + 0.6 * Math.min(1, u)), sp = 1 + 0.10 * u, r = s * b.r * (0.12 + 0.88 * e) * (1 + 0.16 * b.g * Math.sqrt(u)), B = f.blobs[i], hx = b.x * s * e * sp, hz = b.z * s * e * sp, hy = s * ((f.wall ? 0 : 0.6) + (b.y - 0.6) * e); B.set(f.pos.x + f.drift.x + f.ta.x * hx + f.tb.x * hz + f.n.x * hy, f.pos.y + f.ta.y * hx + f.tb.y * hz + f.n.y * hy + s * lift, f.pos.z + f.drift.z + f.ta.z * hx + f.tb.z * hz + f.n.z * hy, r); f.lo.x = Math.min(f.lo.x, B.x - r - amp); f.lo.y = Math.min(f.lo.y, B.y - r - amp); f.lo.z = Math.min(f.lo.z, B.z - r - amp); f.hi.x = Math.max(f.hi.x, B.x + r + amp); f.hi.y = Math.max(f.hi.y, B.y + r + amp); f.hi.z = Math.max(f.hi.z, B.z + r + amp); }
      { const c = f.blobs[0]; f.vc.set(c.x, c.y - c.w * 0.25, c.z, c.w * 0.85); f.vr.set(c.w * 1.6, f.kind === 'fuel' ? 0.5 * (1 - Math.exp(-t * 0.8)) : 0.4 * (1 - Math.exp(-t * 1.5)), 0, 0); } f.lo.y = Math.max(f.lo.y, f.gy ?? (f.gy = heightAt(f.pos.x, f.pos.z) - 3)); f.exp = s * (0.16 + 0.84 * (1 - Math.exp(-t / f.pf.k))) * (1 + 0.10 * t); if (!L || f.t < L.t) L = f;
    } this.lead = L;
  }
  build(cam) { // screen rectangles
    const v = this.v; for (const f of this.list) { if (!f.on) continue; let x0 = 9, y0 = 9, x1 = -9, y1 = -9, near = false; for (let i = 0; i < 8; i++) { v.set(i & 1 ? f.hi.x : f.lo.x, i & 2 ? f.hi.y : f.lo.y, i & 4 ? f.hi.z : f.lo.z).applyMatrix4(cam.matrixWorldInverse); if (v.z > -0.5) { near = true; break; } v.applyMatrix4(cam.projectionMatrix); x0 = Math.min(x0, v.x); y0 = Math.min(y0, v.y); x1 = Math.max(x1, v.x); y1 = Math.max(y1, v.y); }
      if (near) { x0 = y0 = -1; x1 = y1 = 1; } x0 = Math.max(-1, x0); y0 = Math.max(-1, y0); x1 = Math.min(1, x1); y1 = Math.min(1, y1); f.mesh.visible = x1 > x0 && y1 > y0; f.rect.set(x0, y0, x1, y1); f.m.uniforms.uRect.value.copy(f.rect); }
  }
  render(r, f) {
    let on = 0; for (const q of this.list) if (q.on && q.mesh.visible) on++; const share = on > 1 ? Math.max(0.42, 1.08 / Math.sqrt(on)) : 1, S = this.ctx.pipeline?.size || { x: innerWidth, y: innerHeight }, pw = (f.rect.z - f.rect.x) * 0.5 * S.x, ph = (f.rect.w - f.rect.y) * 0.5 * S.y, k = Math.min(1, this.cap[0] / pw * share, this.cap[1] / ph * share, this.pocket ? Math.sqrt((on > 1 ? PX.many / on : PX.one) / (pw * ph)) : 1), w = Math.max(4, Math.round(pw * k)), h = Math.max(4, Math.round(ph * k)); const U = this.march.uniforms, t = f.t;
    U.uRect.value.copy(f.rect); for (let i = 0; i < NB; i++) U.uB.value[i].copy(f.blobs[i]); U.uC.value.set(f.pos.x + f.drift.x, f.pos.y, f.pos.z + f.drift.z, f.exp); U.uState.value.set(t, f.size, Math.min(1, Math.max(0, (f.life - t) / f.pf.fade)), 1); U.uLo.value.copy(f.lo); U.uHi.value.copy(f.hi); U.uSeed.value = f.seed; U.uVc.value.copy(f.vc); U.uVr.value.copy(f.vr); { const p = f.pf, c = p.cr(t); U.uTemp.value.set(p.hot(t), p.so(t), p.fl(t), c[0]); U.uCr.value = c[1]; U.uSun.value = f.sun ?? 1; U.uDirt.value = f.kind === 'fuel' ? 0 : 1; U.uAlbA.value.fromArray(p.a); U.uAlbB.value.fromArray(p.b); }
    const old = r.getRenderTarget(), ac = r.autoClear; r.autoClear = false; this.rt.viewport.set(0, 0, w, h); this.rt.scissor.set(0, 0, w, h); this.rt.scissorTest = true; r.setRenderTarget(this.rt); r.render(this.sc, this.oc); r.setRenderTarget(old); r.autoClear = ac; f.m.uniforms.uUV.value.set(w / this.cap[0], h / this.cap[1]);
  }
  /** Build the shader behind the loading screen: core/warm.js draws every mesh with its hooks off, and this one is only drawn from a hook. */
  warm(r) { const old = r.getRenderTarget(); this.rt.viewport.set(0, 0, 4, 4); this.rt.scissor.set(0, 0, 4, 4); this.rt.scissorTest = true; r.setRenderTarget(this.rt); r.render(this.sc, this.oc); r.setRenderTarget(old); }
  clear() { for (const f of this.list) { f.on = false; f.mesh.visible = false; } }
}
const MF = 'uniform highp mat4 atCamWorld;\n' + FX_GLSL + /* glsl */`
varying vec2 vUv; uniform vec4 uRect, uC, uState; uniform highp vec4 uB[NB]; uniform highp vec3 uLo, uHi; uniform float uSeed, uCr, uDirt, uSun; uniform vec4 uTemp; uniform highp vec4 uVc, uVr; uniform vec3 uAlbA, uAlbB;
float gLod, gV; highp vec3 gQ;
float lobes(highp vec3 p) { float k = 0.95 * uState.y, s = 0.0; for (int i = 0; i < NB; i++) { float d = length(p - uB[i].xyz) - uB[i].w; s += exp2(-d / k * 1.6); } return -log2(s + 1e-12) * k / 1.6; }
float lobesN(highp vec3 p, out vec3 N) { float k = 0.95 * uState.y, s = 0.0; N = vec3(0.0); for (int i = 0; i < NB; i++) { vec3 e = p - uB[i].xyz; float l = length(e), w = exp2(-(l - uB[i].w) / k * 1.6); s += w; N += e / max(l, 0.01) * w; } N = normalize(N + vec3(0.0, 1e-4, 0.0)); return -log2(s + 1e-12) * k / 1.6; }
// the cap turns over like a smoke ring: up through the middle, down the outside. Carrying the noise with it is what makes the fire roll.
highp vec3 roll(highp vec3 p) { highp vec3 c = p - uVc.xyz; float rho = length(c.xz) + 1e-3; vec2 d = vec2(rho - uVc.w, c.y); float g = uVr.y * exp(-dot(d, d) / (uVr.x * uVr.x)), cs = cos(g), sn = sin(g); d = vec2(d.x * cs - d.y * sn, d.x * sn + d.y * cs); return uVc.xyz + vec3(c.x / rho * (d.x + uVc.w), d.y, c.z / rho * (d.x + uVc.w)); }
// returns signed distance; n.x = big billow, n.y = small billow, n.z = roll noise
float map(highp vec3 p, out vec3 n, bool fine) {
  float d = lobes(p), S = uState.y; n = vec3(0.6); if (d > 2.6 * S) return d - 1.9 * S;
  highp vec3 q = (roll(p) - uC.xyz) / max(uC.w, 0.05); float t = uState.x; q.y -= t * 0.75 / (1.0 + 0.10 * t); vec3 w = textureLod(fxNoise, q * 0.045 + vec3(uSeed, t * 0.018, 0.3), 0.0).gbr - 0.5; gV = w.x + w.y * 0.6; q += w * (0.8 + 0.4 * min(t, 3.0)); gQ = q;
  vec4 a = textureLod(fxNoise, q / 12.5 + uSeed, max(gLod, 0.0)); n.x = a.r; n.z = a.g; n.y = 0.6;
  if (fine) { vec4 b = textureLod(fxNoise, q / 5.1 + uSeed * 1.7 + vec3(0.03, -0.11, 0.02) * t, max(gLod + 1.3, 0.0)); vec4 c = textureLod(fxNoise, q / 1.45 + 0.37, max(gLod + 3.1, 0.0)); n.y = b.b * 0.56 + c.b * 0.44; }
  return d - (n.x - 0.42) * 2.5 * S * min(1.0, uC.w / S + 0.25) - (n.y - 0.6) * (0.85 + 0.75 * uTemp.y * (1.0 - uDirt)) * S + (1.0 - uState.z) * S * (3.4 - 3.6 * n.x);
}
void main() {
  vec2 ndc = mix(uRect.xy, uRect.zw, vUv); highp vec3 rd = normalize((atCamWorld * vec4(ndc * vec2(atNearFar.z * atNearFar.w, atNearFar.z), -1.0, 0.0)).xyz), ro = atCamPos; vec3 fw = -atCamWorld[2].xyz;
  highp vec3 a = (uLo - ro) / rd, b = (uHi - ro) / rd, lo = min(a, b), hi = max(a, b); highp float t0 = max(max(lo.x, lo.y), max(lo.z, 0.3)), t1 = min(hi.x, min(hi.y, hi.z)); if (fxHasDepth > 0.5) t1 = min(t1, atmosViewZ(texture2D(fxDepth, ndc * 0.5 + 0.5).r) / dot(rd, fw)); if (t1 <= t0) { gl_FragColor = vec4(0.0); return; }
  float T = 1.0, S = uState.y, tm = uState.x, j = fxIGN(gl_FragCoord.xy + fract(fxTime * 7.0) * 61.0); vec3 col = vec3(0.0); highp float t = t0; float px = t0 * atNearFar.z * 2.0 / atRes.y; gLod = log2(max(px / max(uC.w, 0.1) / 12.5 * 64.0, 1e-3)); vec3 n; bool first = true; float hz = t0;
  float hot = uTemp.x, soot = uTemp.y; float stepIn = 0.42 * S, sig = 3.2 / S * mix(0.06, 1.0, smoothstep(0.05, 0.75, uState.z)); // old smoke thins out through its whole depth, so it never leaves a hard-edged ghost
  for (int i = 0; i < STEPS; i++) {
    highp vec3 p = ro + rd * t; float d = map(p, n, true);
    if (d > 0.04 * S) { t += max(d * 0.62, 0.06 * S); if (t > t1) break; continue; }
    if (first) { first = false; hz = t; t += 0.0; }
    float reg = smoothstep(0.12, 0.9, tm) * (1.0 - uDirt), hotL = hot * exp2(clamp(gV * 5.0 - 0.25, -1.7, 0.35) * reg), sootL = clamp(soot - gV * 3.0 * reg * (1.0 - 0.6 * soot), 0.0, 1.0); // patches burn out at different times: black smoke breaks through while the next cell still flames
    float den = clamp(-d / (mix(0.45, 0.95, soot) * S), 0.03, 1.0), dt = stepIn * (0.55 + 0.6 * j); float al = 1.0 - exp(-den * sig * dt * 2.2);
    // temperature: bright bulging cells, dark red filaments in the creases while it burns; later the skin cools first and only creases glow
    float fdet = 1.0 - smoothstep(0.0, 2.0, gLod + 4.4); if (fdet > 0.0) { vec4 e = texture(fxNoise, gQ / 0.62 + uSeed * 0.3); n.y += (e.b * 0.6 + e.r * 0.4 - 0.58) * 0.75 * fdet; } // close up: finer flame tongues than the shape itself carries
    float cells = n.x * 0.62 + n.y * 0.55, early = smoothstep(0.34, 0.98, cells); float dep = clamp(-d / (1.3 * S), 0.0, 1.0);
    float h = hotL * (0.10 + 0.66 * early * early + 0.10 * dep) * (0.62 + 0.66 * n.z); float crust = smoothstep(0.30, 0.62, n.z * 0.75 + n.x * 0.35 - 0.28 + 0.42 * sootL * 1.6 - 0.30), late = hotL * (1.05 - 1.05 * smoothstep(0.42, 0.80, cells) + 0.45 * dep) * (0.35 + 1.15 * n.z); h = mix(h, late, crust * uTemp.w); h *= 1.0 - 0.75 * crust * uCr * smoothstep(0.40, 0.75, cells); h *= 1.0 - 0.30 * smoothstep(2.0, 13.0, (p.y - uC.y) / S) * sootL;
    vec3 em = fxFire(h) * (0.30 + 0.5 * smoothstep(0.12, 0.7, h)) * (1.0 + uTemp.z) * mix(1.0, smoothstep(0.14, 0.40, h), uDirt);
    // soot skin lit by the sun and the sky, self shadowed with one long tap
    vec3 n2, N; float dl = map(p + atSunDir * 1.5 * S, n2, false); lobesN(p, N); float df = lobes(p + atSunDir * 5.5 * S);
    float sh = clamp(0.5 + dl / (2.4 * S), 0.03, 1.0) * clamp(0.62 + df / (6.5 * S), 0.14, 1.0) * clamp(dot(N, atSunDir) * 0.62 + 0.46, 0.0, 1.0) * (0.35 + 0.65 * smoothstep(0.35, 0.8, cells)); vec3 alb = mix(uAlbA, uAlbB, sootL) * mix(1.0, 0.45 + 1.15 * n.z * (0.55 + 0.55 * n.y), uDirt);
    float fwd = pow(max(dot(rd, atSunDir), 0.0), 5.0) * (1.0 - den) * 0.9; // thin edges glow when the sun is behind them
    vec3 sm = alb * (atSunCol * (sh * mix(1.15, 1.5, uDirt) + fwd) * uSun + atmosAmbient(normalize(N + vec3(0.0, 0.35, 0.0))) * (0.08 + 0.56 * n.x) * (0.45 + 0.55 * smoothstep(0.35, 0.75, cells))); sm += fxFire(hotL * 0.5) * 0.05 * (1.0 - n.x) * (1.0 - uDirt);
    float c = clamp(1.0 - h * 1.7, 0.0, 1.0); vec3 src = em + sm * mix(0.6, 1.0, c); col += T * al * src; T *= 1.0 - al; t += dt; if (T < 0.02 || t > t1) break;
  }
  float al = 1.0 - T; if (T < 0.025) al = 1.0; float fade = smoothstep(0.0, 0.25, uState.z); vec3 wp = ro + rd * hz, Tr = atmosTransmit(wp); gl_FragColor = vec4((col * Tr + atmosHazeCol(rd) * (1.0 - Tr) * al) * fade, al * fade); if (!(gl_FragColor.r >= 0.0)) gl_FragColor = vec4(0.0);
}`;
