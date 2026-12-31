// Anti-aliased capsules: falling grains, sparks, embers, glitter, tracers, vapour trail segments, drifting motes. One unsorted instanced draw.
import * as THREE from 'three';
import { heightAt } from '../world/height.js';
let floorOf = (x, y, z) => heightAt(x, z);
import { FX_GLSL, fxMaterial, instanced } from './common.js';
const ST = 26; export const GRAIN = 0, SPARK = 1, EMBER = 2, GLITTER = 3, MOTE = 4, SEG = 5, FLARE = 6;
export class Streaks {
  constructor(ctx, rng) {
    if (ctx.solids) floorOf = (x, y, z) => ctx.solids.floorAt(x, z, y, 0.35); this.ctx = ctx; this.rng = rng; this.max = Math.round(2600 * ctx.settings.particles) + 400; this.p = new Float32Array(this.max * ST); this.n = 0; this.extra = 64; this.tr = new Float32Array(this.extra * 16); this.tn = 0;
    this.B = instanced(this.max + this.extra, [['iA', 4], ['iB', 4], ['iC', 4], ['iD', 4]]); this.mat = fxMaterial({ vertexShader: VS, fragmentShader: FS });
    this.mesh = new THREE.Mesh(this.B.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 30; this.mesh.matrixAutoUpdate = false; ctx.fxScene.add(this.mesh);
  }
  /** kind, position, velocity, width m, life s, alpha, albedo rgb, emission, gravity scale, drag, bounce, shutter time */
  add(kind, x, y, z, vx, vy, vz, w, life, al, r, g, b, em = 0, grav = 1, drag = 0.3, bounce = 0, sh = 0.012) {
    if (this.n >= this.max) return -1; const p = this.p, o = this.n++ * ST; p[o] = x; p[o + 1] = y; p[o + 2] = z; p[o + 3] = vx; p[o + 4] = vy; p[o + 5] = vz; p[o + 6] = 0; p[o + 7] = life; p[o + 8] = w; p[o + 9] = al; p[o + 10] = r; p[o + 11] = g; p[o + 12] = b; p[o + 13] = em; p[o + 14] = grav * 9.81; p[o + 15] = drag; p[o + 16] = bounce; p[o + 17] = kind; p[o + 18] = this.rng(); p[o + 19] = -1e9; p[o + 20] = sh; p[o + 21] = 0; p[o + 22] = 0; p[o + 23] = 0; p[o + 24] = 0; p[o + 25] = 1; return o;
  }
  /** fixed world segment that widens and drifts with the wind (vapour trail) */
  seg(x0, y0, z0, x1, y1, z1, w0, w1, life, al, r, g, b, em = 0) { const o = this.add(SEG, x0, y0, z0, 0, 0, 0, w0, life, al, r, g, b, em, 0, 0, 0, 0); if (o >= 0) { const p = this.p; p[o + 21] = x1 - x0; p[o + 22] = y1 - y0; p[o + 23] = z1 - z0; p[o + 24] = w1; } return o; }
  now(x0, y0, z0, x1, y1, z1, w, al, r, g, b, em, soft = 0) { if (this.tn >= this.extra) return; const t = this.tr, o = this.tn++ * 16; t[o] = x0; t[o + 1] = y0; t[o + 2] = z0; t[o + 3] = w; t[o + 4] = x1; t[o + 5] = y1; t[o + 6] = z1; t[o + 7] = al; t[o + 8] = r; t[o + 9] = g; t[o + 10] = b; t[o + 11] = em; t[o + 12] = soft; t[o + 13] = 0; t[o + 14] = 0; t[o + 15] = 0; }
  update(dt) {
    const p = this.p, W = this.ctx.wind, wx = W.vec.x, wz = W.vec.z;
    for (let i = 0; i < this.n; i++) {
      const o = i * ST; p[o + 6] += dt; if (p[o + 6] >= p[o + 7]) { const l = --this.n * ST; if (l !== o) p.copyWithin(o, l, l + ST); i--; continue; }
      const k = p[o + 17]; if (k === SEG) { const g = 0.55 * dt; p[o] += wx * g; p[o + 2] += wz * g; p[o + 1] += 0.12 * dt; continue; }
      const e = 1 - Math.exp(-p[o + 15] * dt), a = p[o + 6], s = p[o + 18] * 50, tb = k === EMBER ? 1.6 : k === MOTE ? 0.25 : 0;
      p[o + 3] += ((wx * 0.8 + (tb ? tb * Math.sin(a * 2.3 + s) : 0)) - p[o + 3]) * e; p[o + 5] += ((wz * 0.8 + (tb ? tb * Math.cos(a * 1.9 + s * 1.7) : 0)) - p[o + 5]) * e; p[o + 4] += ((tb ? tb * 0.8 * Math.sin(a * 2.9 + s * 2.3) : 0) - p[o + 4]) * e - p[o + 14] * dt;
      p[o] += p[o + 3] * dt; p[o + 1] += p[o + 4] * dt; p[o + 2] += p[o + 5] * dt;
      if (k !== MOTE && k !== FLARE && p[o + 4] < 0) { // ground contact: the height is asked for once, and again only when it has flown on by half a metre or is about to land
        if (p[o + 19] < -1e8 || p[o + 1] < p[o + 19] + 0.6) { let h = p[o + 19]; const land = p[o + 1] <= h; if (h < -1e8 || Math.abs(p[o] - p[o + 21]) + Math.abs(p[o + 2] - p[o + 22]) > (land ? 0.15 : 0.5)) { h = floorOf(p[o], p[o + 1] - p[o + 4] * dt, p[o + 2]); p[o + 19] = h; p[o + 21] = p[o]; p[o + 22] = p[o + 2]; } if (p[o + 1] <= h) { if (p[o + 16] > 0.02) { p[o + 1] = h + 0.004; p[o + 4] = -p[o + 4] * p[o + 16]; p[o + 3] *= 0.55; p[o + 5] *= 0.55; p[o + 16] *= 0.55; } else p[o + 6] = p[o + 7]; } }
      }
    }
  }
  build() {
    const p = this.p, out = this.B.arr; let k = 0;
    for (let i = 0; i < this.n; i++) {
      const o = i * ST, q = k * 16, u = p[o + 6] / p[o + 7], kd = p[o + 17]; let al = p[o + 9], em = p[o + 13], w = p[o + 8];
      if (kd === SEG) { w += (p[o + 24] - w) * Math.sqrt(u); al *= (1 - u) * (1 - u) * Math.min(1, u * 12 + 0.25); out[q] = p[o]; out[q + 1] = p[o + 1]; out[q + 2] = p[o + 2]; out[q + 4] = p[o] + p[o + 21]; out[q + 5] = p[o + 1] + p[o + 22]; out[q + 6] = p[o + 2] + p[o + 23]; out[q + 12] = 1; }
      else {
        const sh = Math.min(p[o + 20], p[o + 6]); out[q] = p[o] - p[o + 3] * sh; out[q + 1] = p[o + 1] - p[o + 4] * sh; out[q + 2] = p[o + 2] - p[o + 5] * sh; out[q + 4] = p[o]; out[q + 5] = p[o + 1]; out[q + 6] = p[o + 2]; out[q + 12] = 0;
        if (kd === FLARE) { out[q + 12] = 1; em *= (1 - u) * (1 - u); } else if (kd === SPARK) em *= (1 - u) * (1 - u); else if (kd === EMBER) { em *= (1 - u) * (0.6 + 0.4 * Math.sin(p[o + 6] * 13 + p[o + 18] * 60)); al *= 1 - u * u; } else if (kd === GLITTER) { const f = Math.sin(p[o + 6] * (30 + 40 * p[o + 18]) + p[o + 18] * 90); em *= f > 0.86 ? 1 : 0.02; al *= 1 - u * u; } else if (kd === MOTE) { al *= Math.sin(Math.PI * u); } else al *= u > 0.8 ? (1 - u) * 5 : 1;
      }
      out[q + 3] = w; out[q + 7] = al; out[q + 8] = p[o + 10]; out[q + 9] = p[o + 11]; out[q + 10] = p[o + 12]; out[q + 11] = em; out[q + 13] = kd; out[q + 14] = p[o + 18]; out[q + 15] = 0; k++;
    }
    for (let i = 0; i < this.tn; i++) { const o = i * 16, q = k++ * 16; for (let c = 0; c < 16; c++) out[q + c] = this.tr[o + c]; } this.tn = 0; this.B.commit(k); this.drawn = k; this.mesh.visible = k > 0;
  }
  clear() { this.n = 0; }
}
const VS = FX_GLSL + /* glsl */`
attribute vec4 iA, iB, iC, iD; varying vec2 vP; flat varying vec4 vC; flat varying vec4 vD; varying highp float vZ; flat varying vec3 vTr, vHz, vLit;
void main() {
  highp vec3 a = (viewMatrix * vec4(iA.xyz, 1.0)).xyz, b = (viewMatrix * vec4(iB.xyz, 1.0)).xyz; float nz = -0.06; if (a.z > nz && b.z > nz) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
  if (a.z > nz) a = mix(b, a, (nz - b.z) / (a.z - b.z)); if (b.z > nz) b = mix(a, b, (nz - a.z) / (b.z - a.z));
  vec2 P = vec2(projectionMatrix[0][0], projectionMatrix[1][1]) * atRes * 0.5; vec2 pa = a.xy / -a.z * P, pb = b.xy / -b.z * P; float ra = iA.w * 0.5 * P.y / -a.z, rb = iA.w * 0.5 * P.y / -b.z;
  float minR = iD.x > 0.5 ? 1.1 : 0.62; float fa = clamp(ra / minR, 0.0, 1.0); ra = max(ra, minR); rb = max(rb, minR); float thin = iD.x > 0.5 ? fa : fa * fa * 0.6 + fa * 0.4;
  vec2 d = pb - pa; float L = length(d); vec2 t = L > 1e-3 ? d / L : vec2(1.0, 0.0), n = vec2(-t.y, t.x); float e = position.x > 0.0 ? 1.0 : 0.0; float r = mix(ra, rb, e), pad = iD.x > 0.5 ? 2.2 : 1.0; float rr = r * pad + 1.0;
  vec2 q = mix(pa, pb, e) + t * position.x * rr + n * position.y * rr; vP = vec2(dot(q - pa, t), dot(q - pa, n)); if (iC.w > 0.0) thin = mix(abs(iD.y - 2.0) < 0.5 ? 0.10 : 0.5, 1.0, fa); vC = iC; vD = vec4(L, max(ra, rb), iD.x, iB.w * thin);
  highp float z = mix(a.z, b.z, e); vZ = -z; gl_Position = vec4(q / (atRes * 0.5), 0.0, 1.0);
  vec3 wp = (iA.xyz + iB.xyz) * 0.5; vec3 T = atmosTransmit(wp); vTr = T; vHz = atmosHazeCol(normalize(wp - atCamPos)) * (1.0 - T); vLit = atSunCol * 0.33 + atmosAmbient(vec3(0.0, 1.0, 0.0)) * 0.7;
}`;
const FS = FX_GLSL + /* glsl */`
varying vec2 vP; flat varying vec4 vC; flat varying vec4 vD; varying highp float vZ; flat varying vec3 vTr, vHz, vLit;
void main() {
  float r = vD.y, al; if (vD.z > 0.5) { float v = vP.y / r, end = vD.x > r * 2.5 && vC.w <= 0.0 ? step(0.0, vP.x) * step(vP.x, vD.x) : exp(-pow(max(max(-vP.x, vP.x - vD.x), 0.0) / r, 2.0) * 1.6); al = exp(-v * v * 1.6) * end; if (vD.z > 1.5) { float u = vP.x / max(vD.x, 1.0); al *= (1.0 - smoothstep(0.25, 1.0, u)) * smoothstep(-0.02, 0.08, u); } }
  else { vec2 q = vec2(vP.x - clamp(vP.x, 0.0, vD.x), vP.y); al = clamp(r - length(q) + 0.5, 0.0, 1.0); }
  if (vC.w > 0.0 && vD.z < 0.5) al *= mix(0.12, 1.0, smoothstep(-r, vD.x + r, vP.x)); al *= vD.w * clamp((fxSceneZ() - vZ) / (0.02 + vZ * 0.0006) + 1.0, 0.0, 1.0) * smoothstep(0.06, 0.35, vZ); if (al < 0.002) discard;
  vec3 em = vC.w > 0.0 ? vC.rgb * vC.w : vec3(0.0); gl_FragColor = vec4((vC.rgb * vLit * vTr + vHz) * al * (vC.w > 0.0 ? 0.0 : 1.0) + em * al * vTr, vC.w > 0.0 ? 0.0 : al);
}`;
