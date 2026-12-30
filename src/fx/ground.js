// Screen-space ground effects that read the depth buffer: scorch and strike marks, soft smoke shadows, and wind-blown sand streamers over the whole valley.
import { JUNGLE } from '../core/map.js';
import * as THREE from 'three';
import { FX_GLSL, fxMaterial, instanced } from './common.js';
import { mode } from '../core/mode.js';
export const SCORCH = 0, SHADOW = 1, STRIKE = 2, CRATER = 3, BLOOD = 4;
export class Ground {
  constructor(ctx, rng, space) {
    this.ctx = ctx; this.rng = rng; this.big = 28; this.keep = 188; this.extra = 64; this.d = new Float32Array(this.keep * 8); this.nb = 0; this.ns = 0; this.hb = 0; this.hs = 0; this.tr = new Float32Array(this.extra * 8); this.tn = 0;
    const box = new THREE.BoxGeometry(2, 2, 2), B = instanced(this.keep + this.extra, [['iA', 4], ['iB', 4]]); B.g.setAttribute('position', box.getAttribute('position')); B.g.setIndex(box.index); this.B = B;
    this.mat = fxMaterial({ vertexShader: DV, fragmentShader: DF, side: THREE.BackSide }); this.mesh = new THREE.Mesh(B.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.matrixAutoUpdate = false; ctx.fxScene.add(this.mesh);
    this.sand = fxMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SF, uniforms: { uK: { value: 1 }, uBase: { value: 4 }, uDir: { value: new THREE.Vector2(1, 0) }, uAdv: { value: 0 }, uH: { value: space.height }, uR: { value: space.tex } } });
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.sand); tri.frustumCulled = false; tri.renderOrder = 10; tri.matrixAutoUpdate = false; if (!JUNGLE) ctx.fxScene.add(tri); this.sandMesh = tri;
    this.adv = 0;
  }
  /** kind + 10 = on a wall whose outward normal has yaw `yaw` */
  mark(kind, x, y, z, r, a, yaw = null) { const big = r > 0.8, sm = this.keep - this.big; let o; if (big) { o = this.hb; this.hb = (this.hb + 1) % this.big; this.nb = Math.min(this.big, this.nb + 1); } else { o = this.big + this.hs; this.hs = (this.hs + 1) % sm; this.ns = Math.min(sm, this.ns + 1); } o *= 8; if (yaw !== null) kind += 10; const d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = kind; d[o + 5] = a; d[o + 6] = this.rng(); d[o + 7] = yaw !== null ? yaw : this.rng() * 6.283; return o; }
  now(kind, x, y, z, r, a) { if (this.tn >= this.extra || !this.ctx.settings.secondary) return; const d = this.tr, o = this.tn++ * 8; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = kind; d[o + 5] = a; d[o + 6] = 0; d[o + 7] = 0; }
  update(dt) { this.adv += dt * this.ctx.wind.speed * 1.35; }
  build() { const a = this.B.arr; const n0 = this.nb, n1 = this.ns, n = n0 + n1 + this.tn; a.set(this.d.subarray(0, n0 * 8)); a.set(this.d.subarray(this.big * 8, (this.big + n1) * 8), n0 * 8); a.set(this.tr.subarray(0, this.tn * 8), (n0 + n1) * 8); this.B.commit(n); this.mesh.visible = n > 0; this.tn = 0; const u = this.sand.uniforms, w = this.ctx.wind; u.uDir.value.set(w.dir.x, w.dir.z); u.uAdv.value = this.adv; u.uK.value = w.speed; }
  clear() { this.nb = this.ns = this.hb = this.hs = 0; }
}
const REC = /* glsl */`
highp vec3 fxWorld(vec2 uv, out highp float z) { z = atmosViewZ(texture2D(fxDepth, uv).r); highp vec3 v = vec3((uv * 2.0 - 1.0) * vec2(atNearFar.z * atNearFar.w, atNearFar.z) * z, -z); return (atCamWorld * vec4(v, 1.0)).xyz; }`;
const DV = FX_GLSL + /* glsl */`attribute vec4 iA, iB; flat varying highp vec4 vA; flat varying vec4 vB; void main(){ vA = iA; vB = iB; vec3 e = iB.x > 9.0 ? vec3(iA.w) : vec3(iA.w, max(iA.w < 0.6 ? 0.25 : 0.6, iA.w * 0.45), iA.w); gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + position * e, 1.0); if (gl_Position.w > 0.0) gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999); }`;
const DF = 'uniform highp mat4 atCamWorld;\n' + FX_GLSL + REC + /* glsl */`
flat varying highp vec4 vA; flat varying vec4 vB;
void main() {
  if (fxHasDepth < 0.5) discard; highp float z; highp vec3 w = fxWorld(gl_FragCoord.xy / atRes, z); vec3 d = (w - vA.xyz) / vA.w; float kd = vB.x; vec2 q; float c = cos(vB.w), s = sin(vB.w); if (kd > 9.0) { kd -= 10.0; if (abs(d.x * s + d.z * c) > min(0.35, 0.22 / vA.w)) discard; q = vec2(d.x * c - d.z * s, d.y); } else { if (abs(d.y) > 0.5 && kd < 0.5) discard; q = vec2(d.x * c - d.z * s, d.x * s + d.z * c); } float r = length(q); if (r > 1.0) discard;
  vec3 col = vec3(0.0); float a;
  if (kd < 0.5) { // scorch: irregular soot with radial streaks and pale blown-out centre edge
    float an = atan(q.y, q.x); vec4 n = texture(fxNoise, vec3(q * 0.55, vB.z)); float st = texture(fxNoise, vec3(cos(an) * 0.9, sin(an) * 0.9, vB.z + r * 0.12)).r; float e = 0.62 + 0.30 * (st - 0.5); a = 1.0 - smoothstep(e * 0.45, e + 0.12, r + (n.r - 0.6) * 0.75 + (texture(fxNoise, vec3(q * 1.9, vB.z + 0.4)).r - 0.6) * 0.35); a *= 0.62 + 0.45 * n.g; a = clamp(a, 0.0, 0.93); col = vec3(0.012, 0.010, 0.009) * a; }
  else if (kd < 1.5) { a = 1.0 - smoothstep(0.0, 1.0, r); a *= a * (3.0 - 2.0 * a); col = vec3(0.006, 0.009, 0.016) * a; } // smoke shadow: lets blue sky fill through
  else if (kd < 2.5) { float n = texture(fxNoise, vec3(q * 0.7, vB.z)).r; a = (1.0 - smoothstep(0.10, 0.45 + 0.4 * n, r)) * 0.75; } // bullet strike: small dark dent
  else if (kd > 3.5) { // blood: a wet middle with ragged fingers and thrown drops, sinking into the sand at the rim
    float an = atan(q.y, q.x), n = texture(fxNoise, vec3(q * 0.75, vB.z)).r, ry = texture(fxNoise, vec3(cos(an) * 0.7, sin(an) * 0.7, vB.z + r * 0.10)).r, sp = texture(fxNoise, vec3(q * 2.6, vB.z + 0.5)).g;
    a = 1.0 - smoothstep(0.30, 0.42, r - (n - 0.5) * 0.75 - (ry - 0.5) * 0.55); a = max(a, smoothstep(0.66, 0.72, sp + (ry - 0.5) * 0.3) * (1.0 - smoothstep(0.55, 0.98, r))); a *= 0.93; float wet = 1.0 - smoothstep(0.10, 0.34, r);
    vec3 L = atSunCol * 0.33 * fxGroundLit() + atmosAmbient(vec3(0.0, 1.0, 0.0)) * 0.85; col = ${mode.look.blood || 'mix(vec3(0.070, 0.0055, 0.004), vec3(0.036, 0.002, 0.0015), wet) * L'} * a; }
  else { // crater of a high explosive charge: burnt pit, thrown-out rays of darker soil
    float an = atan(q.y, q.x); float n = texture(fxNoise, vec3(q * 0.8, vB.z)).r, ry = texture(fxNoise, vec3(cos(an) * 0.55, sin(an) * 0.55, vB.z + r * 0.16)).r, bk = texture(fxNoise, vec3(q * 1.7, vB.z + 0.6)).g; a = (1.0 - smoothstep(0.08, 0.30 + 0.30 * n, r + (bk - 0.5) * 0.25)) * (0.62 + 0.30 * n); a = max(a, (1.0 - smoothstep(0.22, 0.95, r + (bk - 0.5) * 0.5)) * smoothstep(0.46, 0.92, ry) * smoothstep(0.30, 0.66, bk) * 0.50); col = vec3(0.020, 0.015, 0.011) * a; }
  a *= vB.y; vec3 T = atmosTransmit(w); float t = (T.r + T.g + T.b) / 3.0; if (a < 0.003) discard; gl_FragColor = vec4(col * vB.y, a * t);
}`;
const SF = 'uniform highp mat4 atCamWorld;\n' + FX_GLSL + REC + /* glsl */`
varying vec2 vUv; uniform float uK; uniform vec2 uDir; uniform highp float uAdv; uniform highp sampler2D uH; uniform sampler2D uR;
float streak(highp float a, highp float v, float sc) { float i = 1.0 / sc; float r1 = textureLod(fxNoise, vec3(a * 0.034 * i, v * 0.23 * i, 0.13 + fxTime * 0.05), 0.0).g, r2 = textureLod(fxNoise, vec3((a - uAdv * 0.22) * 0.080 * i, v * 0.60 * i, 0.57 + fxTime * 0.08), 0.0).g; return smoothstep(0.50, 0.74, r1 * 0.66 + r2 * 0.34); }
void main() {
  if (fxHasDepth < 0.5) discard; highp float z; highp vec3 w = fxWorld(vUv, z); if (z > 720.0 || z < 0.8) discard; vec2 hu = vec2((w.x + 480.0) / 960.0, (90.0 - w.z) / 960.0); if (hu.x < 0.0 || hu.x > 1.0 || hu.y < 0.0 || hu.y > 1.0) discard;
  if (texture2D(uR, hu).r > 0.004) discard; float above = w.y - texture2D(uH, hu).r; float k = uK < 0.8 ? 0.0 : 0.22 + 0.78 * smoothstep(1.4, 4.4, uK); if (k <= 0.0) discard;
  // snaking ribbons of saltating sand: noise stretched along the wind, advected with it, gated by travelling gust fronts
  highp vec2 q = vec2(dot(w.xz, uDir), dot(w.xz, vec2(-uDir.y, uDir.x))); highp float a1 = q.x - uAdv; float sn = texture(fxNoise, vec3(a1 * 0.013, q.y * 0.02, fxTime * 0.02)).g - 0.5; highp float v = q.y + sn * 7.0;
  // streak width follows the pixel footprint on the grazing ground so the pattern stays a few pixels wide at any distance and zoom
  float foot = z * atNearFar.z * 2.0 / atRes.y, graze = max(0.06, abs(normalize(w - atCamPos).y)), lv = max(0.0, log2(max(1.0, foot / graze * 3.2 / 1.1))), l0 = floor(lv), lf = lv - l0;
  float s0 = streak(a1, v, exp2(l0)), s1 = streak(a1, v, exp2(l0 + 1.0)); float gust = textureLod(fxNoise, vec3((q.x - uAdv * 0.8) * 0.0052, q.y * 0.0066, 0.31), 1.0).g;
  float s = mix(s0, s1, lf) * smoothstep(0.30, 0.62, gust + 0.10 * k) * k;
  float al = s * 0.62 * exp(-max(above, 0.0) * 2.2) * smoothstep(720.0, 420.0, z) * smoothstep(0.8, 5.0, z); al *= 1.0 - 0.5 * smoothstep(40.0, 5.0, z); if (al < 0.004) discard;
  vec3 T = atmosTransmit(w); vec3 c = vec3(0.60, 0.475, 0.335) * (atSunCol * 0.33 * fxGroundLit() + atmosAmbient(vec3(0.0, 1.0, 0.0)) * 0.85); gl_FragColor = vec4((c * T + atmosHazeCol(normalize(w - atCamPos)) * (1.0 - T)) * al, al);
}`;
