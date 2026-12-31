// What lies on a surface, drawn by reading the depth of the finished picture: bullet holes, scorch marks, craters, blood, soft smoke shadows, the light of fires on what stands around them;
// and wind-blown sand streamers over the whole valley. All marks together are one draw call. Nothing floats or flickers: a mark is painted onto whatever the picture shows at its place,
// so it can never stand off a wall; when the wall it was on is gone it goes too. Both pools are rings of fixed size, and the oldest marks fade before their place is used again.
import { CITY, JUNGLE } from '../core/map.js';
import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
import { FX_GLSL, fxMaterial, instanced } from './common.js';
import { mode } from '../core/mode.js';
export const SCORCH = 0, SHADOW = 1, CRATER = 3, BLOOD = 4, HOLE = 5, GLOW = 6;
/** Pictures of assets/fx/marks.webp (tools/textures/marks.py) by what was hit. */
export const CELL = { plaster: [0, 1], brick: [2, 2], glass: [3, 3], concrete: [4, 5], stone: [6, 6], wood: [7, 8], tin: [9, 10], steel: [11, 11], sand: [12, 12], cloth: [13, 13], bark: [14, 14], earth: [15, 15] };
/** [large marks, small marks, screens full of pixels all small marks together may cover] */
export const MARKS = { high: [28, 320, 2.5], medium: [22, 220, 1.8], low: [14, 120, 1.1] }, MARKS_PHONE = { high: [16, 160, 1.3], medium: [14, 120, 1.1], low: [12, 96, 0.9] };
const ST = 12, FADE = [6, 28]; // floats per mark: place, radius | kind, strength, chance, turn | direction the surface looks, picture
export class Ground {
  constructor(ctx, rng, space) {
    const S = ctx.settings, cap = (S.phone ? MARKS_PHONE : MARKS)[S.quality] || MARKS.high; this.ctx = ctx; this.rng = rng; this.big = cap[0]; this.small = cap[1]; this.area = cap[2]; this.keep = cap[0] + cap[1]; this.extra = 72; this.d = new Float32Array(this.keep * ST); this.f = new Float32Array(this.keep); this.dead = new Uint8Array(this.keep); this.vis = new Uint8Array(this.keep); this.on = new Array(this.keep).fill(null); this.nb = 0; this.ns = 0; this.hb = 0; this.hs = 0; this.tr = new Float32Array(this.extra * ST); this.tn = 0; this.look = 0; this.drawn = 0;
    const box = new THREE.BoxGeometry(2, 2, 2), B = instanced(this.keep + this.extra, [['iA', 4], ['iB', 4], ['iC', 4]]); B.g.setAttribute('position', box.getAttribute('position')); B.g.setIndex(box.index); this.B = B; const none = new THREE.DataTexture(new Uint8Array([128, 0, 0, 255]), 1, 1); none.needsUpdate = true;
    this.mat = fxMaterial({ vertexShader: DV, fragmentShader: DF, side: THREE.BackSide, uniforms: { tMarks: { value: none }, uCell: { value: 256 } } }); this.mesh = new THREE.Mesh(B.g, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.matrixAutoUpdate = false; ctx.fxScene.add(this.mesh);
    this.sand = fxMaterial({ vertexShader: 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: SF, uniforms: { uK: { value: 1 }, uBase: { value: 4 }, uDir: { value: new THREE.Vector2(1, 0) }, uAdv: { value: 0 }, uH: { value: space.height }, uR: { value: space.tex } } });
    const tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3)), this.sand); tri.frustumCulled = false; tri.renderOrder = 10; tri.matrixAutoUpdate = false; if (!JUNGLE) ctx.fxScene.add(tri); this.sandMesh = tri;
    this.adv = 0;
  }
  /** The sheet of pictures, on the graphics chip before the game begins. Half size on phones and on Low. */
  async load() {
    const S = this.ctx.settings, half = S.phone || S.quality === 'low'; try { const q = await fetch(assetUrl('fx/marks.webp')); if (!q.ok) return; const b = await createImageBitmap(await q.blob(), { colorSpaceConversion: 'none', premultiplyAlpha: 'none', ...(half && { resizeWidth: 1024, resizeHeight: 512, resizeQuality: 'high' }) }), t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; this.mat.uniforms.tMarks.value = t; this.mat.uniforms.uCell.value = b.height / 4; this.ctx.renderer.initTexture?.(t); } catch (e) { console.warn('fx: no marks', e?.message || e); }
  }
  /** A place in the ring: large marks and small ones each have their own. Returns the number of the mark. */
  _slot(big) { let i; if (big) { i = this.hb; this.hb = (i + 1) % this.big; this.nb = Math.min(this.big, this.nb + 1); } else { i = this.big + this.hs; this.hs = (this.hs + 1) % this.small; this.ns = Math.min(this.small, this.ns + 1); } this.f[i] = 1; this.dead[i] = 0; this.on[i] = null; return i; }
  /** Soot, crater or blood. yaw = it is on a wall that looks that way; N = the way the ground looks there. Returns where its numbers begin in d. */
  mark(kind, x, y, z, r, a, yaw = null, N = null) {
    if (r > 0.8 && (kind === SCORCH || kind === CRATER)) for (let k = 0; k < this.nb; k++) { const o = k * ST, d = this.d; if (d[o + 4] === kind && !this.dead[k] && d[o + 3] < r * 1.3 && (d[o] - x) ** 2 + (d[o + 1] - y) ** 2 + (d[o + 2] - z) ** 2 < (0.4 * r) ** 2) this.dead[k] = 1; } // burnt over: the new one takes the place of the one under it
    const i = this._slot(r > 0.8), o = i * ST, d = this.d; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = kind; d[o + 5] = a; d[o + 6] = this.rng(); d[o + 7] = this.rng() * 6.283; if (yaw !== null) { d[o + 8] = Math.sin(yaw); d[o + 9] = 0; d[o + 10] = Math.cos(yaw); d[o + 7] = 0; } else { d[o + 8] = N ? N.x : 0; d[o + 9] = N ? N.y : 1; d[o + 10] = N ? N.z : 0; } d[o + 11] = 0; return o; }
  /** What a round leaves. what = key of CELL, solid = what it is on (null: the ground). Rounds that keep striking one place widen the mark that is there. */
  hole(what, P, N, r, a = 1, solid = null, spin = this.rng() * 6.283) {
    const C = CELL[what]; if (!C) return -1; const d = this.d; for (let k = 1, i = this.hs - 1; k <= 14 && k <= this.ns; k++, i--) { if (i < 0) i += this.small; const o = (this.big + i) * ST; if (d[o + 4] !== HOLE || this.dead[this.big + i]) continue; const e = (d[o] - P.x) ** 2 + (d[o + 1] - P.y) ** 2 + (d[o + 2] - P.z) ** 2; if (e < (0.32 * r) ** 2 && d[o + 11] >= C[0] && d[o + 11] <= C[1]) { d[o + 3] = Math.min(Math.max(d[o + 3], r) * 1.06, r * 1.7); return o; } }
    const i = this._slot(false), o = i * ST; d[o] = P.x; d[o + 1] = P.y; d[o + 2] = P.z; d[o + 3] = r; d[o + 4] = HOLE; d[o + 5] = a; d[o + 6] = this.rng(); d[o + 7] = spin; d[o + 8] = N.x; d[o + 9] = N.y; d[o + 10] = N.z; d[o + 11] = d[o + 6] < 0.5 ? C[0] : C[1]; this.on[i] = solid; return o;
  }
  _now(kind, x, y, z, r, a) { if (this.tn >= this.extra) return; const d = this.tr, o = this.tn++ * ST; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = r; d[o + 4] = kind; d[o + 5] = a; d[o + 6] = d[o + 7] = d[o + 8] = d[o + 10] = d[o + 11] = 0; d[o + 9] = 1; }
  now(kind, x, y, z, r, a) { if (this.ctx.settings.secondary) this._now(kind, x, y, z, r, a); }
  /** Light of a fire for one frame: reach r in metres, a = candela. Falls on ground, walls and people alike and costs no lamp in the shaders. */
  glow(x, y, z, r, a) { this._now(GLOW, x, y, z, r, a); }
  update(dt) {
    this.adv += dt * this.ctx.wind.speed * 1.35;
    for (let i = 0; i < this.nb; i++) this._age(i, (this.nb < this.big ? this.big : ((i - this.hb + this.big) % this.big) + 1) / FADE[0], dt, 0.8); for (let i = 0; i < this.ns; i++) this._age(this.big + i, (this.ns < this.small ? this.small : ((i - this.hs + this.small) % this.small) + 1) / FADE[1], dt, 9);
    const n = Math.min(this.ns, 12); for (let k = 0; k < n; k++) { this.look = (this.look + 1) % this.ns; const i = this.big + this.look, s = this.on[i]; if (s && !this.dead[i] && (s.alive !== undefined ? !s.alive : s.enabled === false || !this.ctx.solids?.items.has(s))) { const q = this._under(this.d, i * ST); if (q) this.on[i] = q; else this.dead[i] = 1; } } // the wall has a hole there now, the crate is in pieces
  }
  /** k: how many more marks may come before this one is overwritten, as a share of the last ones that fade */
  _age(i, k, dt, v) { const to = this.dead[i] ? 0 : Math.min(1, k), f = this.f[i]; if (f > to) this.f[i] = Math.max(to, f - dt * (this.dead[i] ? 7 : v)); else if (f < to) this.f[i] = Math.min(to, f + dt * v); }
  /** Another solid that still holds this place (a wall with a hole in it is put together anew from pieces). */
  _under(d, o) { const x = d[o], y = d[o + 1], z = d[o + 2], S = this.ctx.solids; if (!S) return null; for (const s of S.near(x, z, 0.1)) { if (s.kind === 'ramp' || s.hit === false) continue; if (s.kind === 'cyl') { if (Math.hypot(x - s.x, z - s.z) < s.r + 0.05 && y > s.y - 0.05 && y < s.y + s.h + 0.05) return s; continue; } const dx = x - s.x, dz = z - s.z; if (Math.abs(y - s.y) < s.hy + 0.04 && Math.abs(dx * s.c - dz * s.s) < s.hx + 0.04 && Math.abs(dx * s.s + dz * s.c) < s.hz + 0.04) return s; } return null; }
  build(cam) {
    const a = this.B.arr, d = this.d, e = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements, H = this.ctx.pipeline?.size?.y || 720, V = this.vis; let n = 0, area = 0; const put = (o, src, k) => { const q = n++ * ST; for (let c = 0; c < ST; c++) a[q + c] = src[o + c]; if (k < 1) a[q + 5] *= k * k * (3 - 2 * k); };
    // newest first to find out which ones there is room for, then drawn oldest first
    for (let k = 0; k < this.ns; k++) { let i = this.hs - 1 - k; if (i < 0) i += this.small; const j = this.big + i, o = j * ST; V[j] = 0; if (this.f[j] < 0.01) continue; const r = d[o + 3], x = d[o], y = d[o + 1], z = d[o + 2], w = -(e[2] * x + e[6] * y + e[10] * z + e[14]); if (w < -r) continue; const q = Math.max(w, 0.15), s = r * P[5] / q; if (s * H < 1.2) continue; if (Math.abs((e[0] * x + e[4] * y + e[8] * z + e[12]) * P[0] / q) > 1 + r * P[0] / q + 0.02 || Math.abs((e[1] * x + e[5] * y + e[9] * z + e[13]) * P[5] / q) > 1 + s + 0.02) continue; const A = Math.min(1, s * s * P[0] / P[5]); if (area + A > this.area) continue; area += A; V[j] = 1; }
    for (let i = 0; i < this.nb; i++) { const j = (this.nb < this.big ? i : (this.hb + i) % this.big); if (this.f[j] > 0.01) put(j * ST, d, this.f[j]); } for (let k = this.ns - 1; k >= 0; k--) { let i = this.hs - 1 - k; if (i < 0) i += this.small; const j = this.big + i; if (V[j]) put(j * ST, d, this.f[j]); }
    let room = this.area * 1.1; for (let i = 0; i < this.tn; i++) { // light of fires first, then the shadows of the smoke, as far as there is room
      const o = i * ST, t = this.tr, r = t[o + 3], w = -(e[2] * t[o] + e[6] * t[o + 1] + e[10] * t[o + 2] + e[14]); if (w < -r) continue; const q = Math.max(w, r * 0.4, 0.2), sx = r * P[0] / q, sy = r * P[5] / q, cx = (e[0] * t[o] + e[4] * t[o + 1] + e[8] * t[o + 2] + e[12]) * P[0] / q, cy = (e[1] * t[o] + e[5] * t[o + 1] + e[9] * t[o + 2] + e[13]) * P[5] / q, A = Math.max(0, Math.min(1, cx + sx) - Math.max(-1, cx - sx)) * Math.max(0, Math.min(1, cy + sy) - Math.max(-1, cy - sy)) / 4 * (t[o + 4] === SHADOW ? 0.5 : 1); if (A <= 0) continue; if (t[o + 4] === SHADOW) { if (A > room) continue; room -= A; } put(o, t, 1); } this.B.commit(n); this.mesh.visible = n > 0; this.drawn = n; this.pxArea = area; this.tn = 0; const u = this.sand.uniforms, w = this.ctx.wind; u.uDir.value.set(w.dir.x, w.dir.z); u.uAdv.value = this.adv; u.uK.value = w.speed;
  }
  clear() { this.nb = this.ns = this.hb = this.hs = this.tn = 0; this.on.fill(null); }
}
const REC = /* glsl */`
highp vec3 fxWorld(vec2 uv, out highp float z) { z = atmosViewZ(texture2D(fxDepth, uv).r); highp vec3 v = vec3((uv * 2.0 - 1.0) * vec2(atNearFar.z * atNearFar.w, atNearFar.z) * z, -z); return (atCamWorld * vec4(v, 1.0)).xyz; }`;
// a box round each mark: wide as the mark, only as thick as the ground may be uneven, turned the way the surface looks
const DV = FX_GLSL + /* glsl */`attribute vec4 iA, iB, iC; flat varying highp vec4 vA; flat varying vec4 vB, vT, vK;
void main(){
  vec3 N = normalize(iC.xyz), ref = abs(N.y) > 0.9 ? vec3(0.0, 0.0, -1.0) : vec3(0.0, 1.0, 0.0), T0 = normalize(cross(ref, N)), B0 = cross(N, T0); float c = cos(iB.w), s = sin(iB.w), kd = iB.x, r = iA.w; vec3 T = T0 * c + B0 * s, B = B0 * c - T0 * s;
  float lim = kd > 5.5 ? r : kd == 1.0 ? max(0.6, r * 0.45) : kd == 0.0 || kd == 3.0 ? 0.16 + 0.14 * r : abs(N.y) < 0.6 ? (kd > 4.5 && iC.w == 3.0 ? 0.45 : kd > 4.5 && iC.w == 14.0 ? 0.45 : kd > 4.5 ? 0.32 : 0.21) /* the round is stopped by a plain box: panes lie deep behind its face, ledges, frames and doors stand out of it, sacks and trunks are rounder */ : 0.10 + 0.30 * r + 0.0012 * distance(iA.xyz, atCamPos);
  float far = 0.0; if (kd > 4.5 && kd < 5.5) { float px = r * atRes.y * 0.5 / (max(1.0, distance(iA.xyz, atCamPos)) * atNearFar.z); far = clamp((9.0 - px) / 6.0, 0.0, 1.0); r *= clamp(8.0 / max(px, 0.1), 1.0, 2.2); } // far away in the scope a hole is drawn up to twice its size, or nobody could say where he hit
  vA = vec4(iA.xyz, r); vB = vec4(iB.xy, kd > 4.5 && kd < 5.5 ? far : iB.z, lim); vT = vec4(T, iC.w); vK = vec4(B, abs(N.y)); highp vec3 p = iA.xyz + (T * position.x + B * position.y) * r + N * position.z * lim; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); if (gl_Position.w > 0.0) gl_Position.z = min(gl_Position.z, gl_Position.w * 0.999); }`;
const DF = 'uniform highp mat4 atCamWorld;\n' + FX_GLSL + REC + /* glsl */`
flat varying highp vec4 vA; flat varying vec4 vB, vT, vK; uniform sampler2D tMarks; uniform float uCell;
// colour of the inside against the brightness of the outside: under plaster there is brick and clay, under grey bark pale wood
const vec3 FRESH[16] = vec3[16](${CITY ? 'vec3(1.18, 1.00, 0.80), vec3(0.98, 0.80, 0.62)' : 'vec3(1.02, 0.76, 0.52), vec3(1.02, 0.76, 0.52)'}, vec3(1.46, 0.84, 0.60), vec3(3.4, 3.6, 3.6), vec3(1.34, 1.28, 1.20), vec3(1.34, 1.28, 1.20), vec3(1.42, 1.32, 1.16), vec3(1.95, 1.42, 0.88), vec3(1.95, 1.42, 0.88), vec3(1.45, 1.42, 1.38), vec3(1.45, 1.42, 1.38), vec3(1.65, 1.60, 1.55), vec3(0.98, 0.76, 0.54), vec3(1.2, 1.06, 0.84), vec3(2.5, 1.85, 1.10), vec3(0.62, 0.52, 0.40));
void main() {
  if (fxHasDepth < 0.5) discard; vec2 uv = gl_FragCoord.xy / atRes; highp float z; highp vec3 w = fxWorld(uv, z), dw = w - vA.xyz, gx = dFdx(w), gy = dFdy(w); float kd = vB.x; vec3 V = normalize(atCamPos - w);
  // along the outline of things the slope of the next four pixels lies: there it is taken from the nearer neighbour on each side
  if (kd != 1.0 && max(length(gx), length(gy)) > 3.0 * z * atNearFar.z * 2.0 / atRes.y) { highp vec2 px = 1.0 / atRes; highp float q; highp vec3 r = fxWorld(uv + vec2(px.x, 0.0), q) - w, l = w - fxWorld(uv - vec2(px.x, 0.0), q), u = fxWorld(uv + vec2(0.0, px.y), q) - w, d = w - fxWorld(uv - vec2(0.0, px.y), q); gx = dot(r, r) < dot(l, l) ? r : l; gy = dot(u, u) < dot(d, d) ? u : d; }
  vec3 n = cross(gx, gy); float nl = length(n); vec3 N = cross(vT.xyz, vK.xyz); n = nl > 0.0 ? n / nl : N; if (dot(n, V) < 0.0) n = -n;
  if (kd > 5.5) { // light of a fire on whatever stands around it: the colour of a thing is guessed from the picture
    float d2 = dot(dw, dw), R2 = vA.w * vA.w; if (d2 > R2) discard; float f = 1.0 - d2 / R2, nd = clamp(dot(n, -dw) / sqrt(d2 + 1e-3) * 0.70 + 0.30, 0.0, 1.0); vec3 op = texture2D(fxOpaque, uv).rgb; float m = max(op.r, max(op.g, op.b)); vec3 alb = (op + 0.010) / (m + 0.022) * mix(0.15, 0.42, smoothstep(0.01, 0.5, m));
    gl_FragColor = vec4(vec3(1.0, 0.47, 0.16) * alb * atmosTransmit(w) * (vB.y * 0.3183 * f * f * nd / (d2 + 0.7)), 0.0); return; }
  float dn = dot(dw, N), lim = vB.w; if (abs(dn) > lim) discard; vec2 q = vec2(dot(dw, vT.xyz), dot(dw, vK.xyz)) / vA.w; float r = length(q); if (kd < 4.5 ? r > 1.0 : max(abs(q.x), abs(q.y)) > 1.0) discard;
  float near = 1.0 - smoothstep(60.0, 160.0, z / max(1.0, atLod)), face = kd == 1.0 ? 1.0 : mix(1.0, smoothstep(vT.w > 12.5 && vT.w < 14.5 ? -0.1 : 0.18, 0.42, dot(n, N)), near) * (1.0 - smoothstep(lim * 0.72, lim, abs(dn))); if (face < 0.01) discard; // not on the shin of a man who stands there
  vec3 col = vec3(0.0); float a; vec3 T3 = atmosTransmit(w);
  if (kd > 4.5) { // hole: shade, cover and slope from the sheet, on top of the light that is there already
    float foot = z * atNearFar.z * 2.0 / atRes.y, lod = clamp(log2(max(foot * uCell * 0.5 / vA.w, 1e-3)) - 0.7 * vB.z, 0.0, 5.0); int ci = int(vT.w + 0.5); vec2 c = (vec2(float(ci & 3), float(ci >> 2)) + clamp(q * vec2(0.5, -0.5) + 0.5, 0.012, 0.988)) * vec2(0.125, 0.25);
    vec4 A = textureLod(tMarks, c, lod), B = textureLod(tMarks, c + vec2(0.5, 0.0), lod); a = A.g * vB.y * face; if (a < 0.004) discard; vec2 sl = B.rg * 2.0 - 1.0; vec3 nn = normalize(vT.xyz * sl.x + vK.xyz * sl.y + N * sqrt(max(0.05, 1.0 - dot(sl, sl)))); float sunK = 0.25 + 0.75 * fxGroundLit();
    float rel = (0.34 + 0.95 * sunK * max(dot(nn, atSunDir), 0.0) + 0.30 * max(dot(nn, V), 0.0)) / (0.34 + 0.95 * sunK * max(dot(N, atSunDir), 0.0) + 0.30 * max(dot(N, V), 0.0)); vec3 hz = atmosHazeCol(-V) * (1.0 - T3), op = max(texture2D(fxOpaque, uv).rgb - hz, vec3(0.0)); float lum = dot(op, vec3(0.30, 0.59, 0.11)); if (ci == 3) lum = max(lum, 0.10 * dot(atmosAmbient(N) + atSunCol * 0.25 * max(0.0, dot(N, atSunDir)), vec3(0.30, 0.59, 0.11))); vec3 Li = atSunCol * (sunK + 0.1) * 0.5 + atmosAmbient(N); Li = mix(vec3(1.0), Li / max(1e-4, dot(Li, vec3(0.30, 0.59, 0.11))), 0.75); // the light is warm in the sun and blue in the shade
    col = mix(op, lum * FRESH[ci] * Li, A.b) * (A.r * 2.0 * min(rel, 1.7) * (1.0 - 0.94 * min(1.0, B.b * (1.0 + 2.2 * vB.z)))) + hz; gl_FragColor = vec4(col * a, a); return; }
  if (kd < 0.5) { // scorch: irregular soot with radial streaks and pale blown-out centre edge
    float an = atan(q.y, q.x); vec4 n = texture(fxNoise, vec3(q * 0.55, vB.z)); float st = texture(fxNoise, vec3(cos(an) * 0.9, sin(an) * 0.9, vB.z + r * 0.12)).r; float e = 0.62 + 0.30 * (st - 0.5); a = 1.0 - smoothstep(e * 0.45, e + 0.12, r + (n.r - 0.6) * 0.75 + (texture(fxNoise, vec3(q * 1.9, vB.z + 0.4)).r - 0.6) * 0.35); a *= 0.62 + 0.45 * n.g; a = clamp(a, 0.0, 0.93); col = vec3(0.012, 0.010, 0.009) * a; }
  else if (kd < 1.5) { a = 1.0 - smoothstep(0.0, 1.0, r); a *= a * (3.0 - 2.0 * a); col = vec3(0.006, 0.009, 0.016) * a; } // smoke shadow: lets blue sky fill through
  else if (kd > 3.5) { // blood: a wet middle with ragged fingers and thrown drops, sinking into the sand at the rim
    float an = atan(q.y, q.x), n = texture(fxNoise, vec3(q * 0.75, vB.z)).r, ry = texture(fxNoise, vec3(cos(an) * 0.7, sin(an) * 0.7, vB.z + r * 0.10)).r, sp = texture(fxNoise, vec3(q * 2.6, vB.z + 0.5)).g;
    a = 1.0 - smoothstep(0.30, 0.42, r - (n - 0.5) * 0.75 - (ry - 0.5) * 0.55); a = max(a, smoothstep(0.66, 0.72, sp + (ry - 0.5) * 0.3) * (1.0 - smoothstep(0.55, 0.98, r))); a *= 0.93; float wet = 1.0 - smoothstep(0.10, 0.34, r);
    vec3 L = atSunCol * 0.33 * fxGroundLit() + atmosAmbient(vec3(0.0, 1.0, 0.0)) * 0.85; col = ${mode.look.blood || 'mix(vec3(0.070, 0.0055, 0.004), vec3(0.036, 0.002, 0.0015), wet) * L'} * a; }
  else { // crater of a high explosive charge: burnt pit, thrown-out rays of darker soil
    float an = atan(q.y, q.x); float n = texture(fxNoise, vec3(q * 0.8, vB.z)).r, ry = texture(fxNoise, vec3(cos(an) * 0.55, sin(an) * 0.55, vB.z + r * 0.16)).r, bk = texture(fxNoise, vec3(q * 1.7, vB.z + 0.6)).g; a = (1.0 - smoothstep(0.08, 0.30 + 0.30 * n, r + (bk - 0.5) * 0.25)) * (0.62 + 0.30 * n); a = max(a, (1.0 - smoothstep(0.22, 0.95, r + (bk - 0.5) * 0.5)) * smoothstep(0.46, 0.92, ry) * smoothstep(0.30, 0.66, bk) * 0.50); col = vec3(0.020, 0.015, 0.011) * a; }
  float ks = vB.y * face; a *= ks; float t = (T3.r + T3.g + T3.b) / 3.0; if (a < 0.003) discard; gl_FragColor = vec4(col * ks, a * t);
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
