// Refraction: heat haze over fires and hot barrels, the bullet's wake, blast shock rings. Writes signed UV offsets into the pipeline's distortion target.
import * as THREE from 'three';
import { FX_GLSL, fxMaterial, instanced } from './common.js';
export const HAZE = 0, RING = 1, WAKE = 2;
export class Distort {
  constructor(ctx, rng) {
    this.ctx = ctx; this.rng = rng; this.max = 420; this.p = new Float32Array(this.max * 16); this.n = 0; this.extra = 40; this.tr = new Float32Array(this.extra * 12); this.tn = 0; this.on = !!ctx.settings.haze;
    this.B = instanced(this.max + this.extra, [['iA', 4], ['iB', 4], ['iC', 4]]); this.mat = fxMaterial({ vertexShader: VS, fragmentShader: FS, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.OneFactor });
    this.mesh = new THREE.Mesh(this.B.g, this.mat); this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; if (this.on) ctx.distortScene.add(this.mesh); this.mesh.visible = false;
  }
  /** x,y,z, velocity, radius start/end (m), life, strength (metres of apparent shift at the object) */
  add(kind, x, y, z, vx, vy, vz, r0, r1, life, str) { if (!this.on || this.n >= this.max) return; const p = this.p, o = this.n++ * 16; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = vx; p[o + 4] = vy; p[o + 5] = vz; p[o + 6] = r0; p[o + 7] = r1; p[o + 8] = 0; p[o + 9] = life; p[o + 10] = str; p[o + 11] = kind; p[o + 12] = this.rng(); p[o + 13] = 1; }
  now(kind, x, y, z, r, str, seed, tall = 1) { if (!this.on || this.tn >= this.extra) return; const t = this.tr, o = this.tn++ * 12; t[o] = x; t[o + 1] = y; t[o + 2] = z; t[o + 3] = r; t[o + 4] = str; t[o + 5] = kind; t[o + 6] = 0.5; t[o + 7] = seed; t[o + 8] = tall; }
  update(dt) { const p = this.p, w = this.ctx.wind.vec; for (let i = 0; i < this.n; i++) { const o = i * 16; p[o + 8] += dt; if (p[o + 8] >= p[o + 9]) { const l = --this.n * 16; if (l !== o) p.copyWithin(o, l, l + 16); i--; continue; } const k = p[o + 11] === WAKE ? 0.5 : p[o + 11] === HAZE ? 0.6 : 0; p[o] += (p[o + 3] + w.x * k) * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += (p[o + 5] + w.z * k) * dt; } }
  build() {
    if (!this.on) { this.tn = 0; return; } const p = this.p, out = this.B.arr; let k = 0;
    for (let i = 0; i < this.n; i++) { const o = i * 16, q = k++ * 12, u = p[o + 8] / p[o + 9], g = p[o + 11] === RING ? 1 - (1 - u) * (1 - u) : Math.sqrt(u); out[q] = p[o]; out[q + 1] = p[o + 1]; out[q + 2] = p[o + 2]; out[q + 3] = p[o + 6] + (p[o + 7] - p[o + 6]) * g; out[q + 4] = p[o + 10] * (1 - u) * (1 - u); out[q + 5] = p[o + 11]; out[q + 6] = u; out[q + 7] = p[o + 12]; out[q + 8] = 1; out[q + 9] = out[q + 10] = out[q + 11] = 0; }
    for (let i = 0; i < this.tn; i++) { const o = i * 12, q = k++ * 12; for (let c = 0; c < 12; c++) out[q + c] = this.tr[o + c]; } this.tn = 0; this.B.commit(k); this.mesh.visible = k > 0;
  }
  clear() { this.n = 0; }
}
const VS = FX_GLSL + /* glsl */`
attribute vec4 iA, iB, iC; varying vec2 vQ; flat varying vec4 vB; varying highp float vZ; flat varying vec2 vS; flat varying float vR;
void main() { highp vec3 c = (viewMatrix * vec4(iA.xyz, 1.0)).xyz; vQ = position.xy; c.xy += position.xy * iA.w * vec2(1.0, iC.x); vZ = -c.z; vB = iB; vR = iA.w; gl_Position = projectionMatrix * vec4(c, 1.0); if (gl_Position.w > 0.0) gl_Position.z = 0.0; vS = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * 0.5 / max(vZ, 0.2) * iB.x; }`;
const FS = FX_GLSL + /* glsl */`
varying vec2 vQ; flat varying vec4 vB; varying highp float vZ; flat varying vec2 vS; flat varying float vR;
void main() {
  float r = length(vQ); if (r > 1.0) discard; highp vec2 uv = gl_FragCoord.xy / (floor(atRes * 0.5)); highp float sz = fxHasDepth > 0.5 ? atmosViewZ(texture2D(fxDepth, uv).r) : 1e6; float vis = clamp((sz - vZ) / (0.3 + 0.15 * vR) , 0.0, 1.0) * smoothstep(0.1, 0.6, vZ); vec2 o;
  if (vB.y < 0.5) { highp vec3 p = vec3(vQ * vec2(0.42, 0.26) * clamp(vR, 0.4, 4.0) + vB.w * 5.0 - vec2(0.0, fxTime * 0.55), fxTime * 0.22 + vB.w); vec4 n = texture(fxNoise, p), m = texture(fxNoise, p * 2.3 + 0.3); float e = 1.0 - r; o = ((vec2(n.g, n.r) - vec2(0.52, 0.6)) + 0.6 * (vec2(m.r, m.g) - vec2(0.6, 0.52))) * e * e * (3.0 - 2.0 * e) * 2.0; }
  else if (vB.y < 1.5) { float w = (r - 0.86) / 0.10; o = normalize(vQ + 1e-5) * exp(-w * w) * -sign(w) * abs(w) * 1.6; }
  else { float a = atan(vQ.y, vQ.x), w = (r - 0.5) / 0.28; float n = texture(fxNoise, vec3(vQ * 0.3 + vB.w * 3.0, vB.z * 0.5)).g - 0.5; o = (normalize(vQ + 1e-5) * w + vec2(-vQ.y, vQ.x) * 0.6) * exp(-w * w) * (0.7 + 1.6 * n) ; }
  gl_FragColor = vec4(o * vS * vis, 0.0, 0.0);
}`;
