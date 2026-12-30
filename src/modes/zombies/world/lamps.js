// Light in the dead town: the few street lamps that still work, burning drums, the torch on the gun, and lightning.
// Lamps and drums stand where people used to walk (patrol points of the sites and the road). Only the nearest ones light surfaces (chunks.js, lampUniforms);
// all of them have a glow in the wet air, drawn as cards in the particle scene.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { lampUniforms, LAMPS } from './lamplight.js';
import { atmosUniforms, applyAtmos, ATMOS_GLSL, SUN_RADIANCE } from '../../../world/atmos.js';
import { roadZ, roadDist } from '../../../world/height.js';
import { SITES } from '../../../world/layout.js';
import { makeRng } from '../../../core/noise.js';
import { CITY, JUNGLE } from '../../../core/map.js';
const SODIUM = [1.0, 0.56, 0.20], COLD = [0.62, 0.82, 1.0], FIRE = [1.0, 0.40, 0.10], V3 = THREE.Vector3, _d = new V3(), _f = new V3();

function geometry(list) { // posts and drums in one mesh, lamp heads in another
  const body = [], head = [], paint = (g, r, gg, b) => { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set([r, gg, b], i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g; }, M = new THREE.Matrix4(), place = (g, l) => g.applyMatrix4(M.makeRotationY(l.yaw).setPosition(l.x, l.y, l.z));
  for (const l of list) if (l.kind === 'lamp') {
    const p = new THREE.CylinderGeometry(0.055, 0.095, 6.2, 8).translate(0, 3.1, 0), foot = new THREE.CylinderGeometry(0.15, 0.17, 0.5, 8).translate(0, 0.25, 0), arm = new THREE.CylinderGeometry(0.035, 0.045, 1.5, 6).rotateX(Math.PI / 2 - 0.16).translate(0, 6.28, 0.70), cap = new THREE.BoxGeometry(0.26, 0.10, 0.62).translate(0, 6.40, 1.52);
    for (const g of [p, foot, arm, cap]) body.push(place(paint(g, 0.055, 0.060, 0.062), l)); if (l.on) head.push(place(paint(new THREE.BoxGeometry(0.18, 0.03, 0.44).translate(0, 6.34, 1.52), ...l.c), l));
  } else { const g = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 16, 5, true), q = g.attributes.position; for (let i = 0; i < q.count; i++) { const y = q.getY(i), k = Math.abs(y) > 0.43 || Math.abs(Math.abs(y) - 0.18) < 0.05 ? 1.05 : 1; q.setX(i, q.getX(i) * k); q.setZ(i, q.getZ(i) * k); } g.translate(0, 0.44, 0); body.push(place(paint(g, 0.085, 0.036, 0.018), l)); const in_ = new THREE.CircleGeometry(0.27, 14).rotateX(-Math.PI / 2).translate(0, 0.62, 0); body.push(place(paint(in_, 0.02, 0.012, 0.01), l)); }
  return [mergeGeometries(body), head.length ? mergeGeometries(head) : null];
}
const GLOW_VS = `attribute vec4 iP; attribute vec4 iC; varying vec2 vQ; varying vec4 vC; varying float vZ; uniform highp mat4 atCamWorld;
void main(){ highp vec3 right = vec3(atCamWorld[0]), up = vec3(atCamWorld[1]); bool lamp = iC.w > 0.5; float s = iP.w; vec2 q = position.xy; vQ = q; vC = iC; if (lamp) up = vec3(0.0, 1.0, 0.0); vec3 wp = iP.xyz + right * q.x * s + up * (q.y - (lamp ? 0.45 : 0.0)) * s; vec4 mv = viewMatrix * vec4(wp, 1.0); vZ = -(viewMatrix * vec4(iP.xyz, 1.0)).z; gl_Position = projectionMatrix * mv; }`;
const GLOW_FS = ATMOS_GLSL + `varying vec2 vQ; varying vec4 vC; varying float vZ; uniform highp sampler2D tDepth;
void main(){ if (vZ < 0.2) discard; float z = atmosViewZ(texture2D(tDepth, gl_FragCoord.xy / atRes).r), vis = smoothstep(-0.6, 0.9, z - vZ); vec2 q = vQ; float g;
  if (vC.w > 0.5) { q.y -= 0.45; float r = length(q); g = 0.030 / (0.012 + r * r * 3.2) * smoothstep(1.0, 0.25, r); float d = -q.y; if (d > 0.0) { float w = 0.02 + d * 0.62; g += 0.30 * smoothstep(w, w * 0.25, abs(q.x)) * exp(-d * 2.1) * smoothstep(0.0, 0.05, d) * smoothstep(1.35, 0.8, d); } g *= smoothstep(1.0, 0.7, abs(vQ.x)); }
  else { float r = length(q); g = 0.05 / (0.04 + r * r * 3.0) * smoothstep(1.0, 0.2, r); }
  gl_FragColor = vec4(min(vC.rgb * g * vis * 0.16, vec3(3.0)) * exp(-vZ * atBeta * 1.1), 1.0); }`;

export function createLamps(ctx, world) {
  const rng = makeRng(4242), U = lampUniforms, list = []; let ready = false, t = 0, glow = null, group = null, sel = 0, headMat = null; const fires = [];
  const base = { sun: null, sh: null }; let flash = 0, bolt = 6, seq = [];
  const out = { list, torch: true, torchK: 0, flash: () => flash, strike: () => { bolt = 0; }, update, preRender };
  function build() {
    ready = true; const S = ctx.solids, y = (x, z) => S?.floorAt?.(x, z, 1e9) ?? 0, far = (x, z, d) => list.every((l) => Math.hypot(l.x - x, l.z - z) > d);
    const free = (x, z) => { const p = new V3(x, 0, z); p.y = y(x, z); const q = p.clone(); S?.resolve?.(q, 0.55, 2); return Math.hypot(q.x - x, q.z - z) < 0.05 && !ctx.sites?.interiorAt?.(p.clone().setY(p.y + 1)) ? p.y : null; };
    const add = (kind, x, z, yaw, on, c) => { const h = free(x, z); if (h == null) return false; const l = { kind, x, y: h, z, yaw, on, c: on ? c : [0, 0, 0], k: 1, seed: rng() * 100, bad: kind === 'lamp' && rng() < 0.35 }; const ax = Math.sin(yaw), az = Math.cos(yaw); l.p = kind === 'lamp' ? new V3(x + ax * 1.52, h + 6.25, z + az * 1.52) : new V3(x, h + 1.25, z); l.r = kind === 'lamp' ? 21 : 13; l.b = kind === 'lamp' ? 5.2 : 3.4; list.push(l); return true; };
    if (CITY) for (const c of ctx.sites?.plan || []) for (const [x, z, yaw] of c.lamps || []) if (far(x, z, 12)) add('lamp', x, z, yaw, rng() < 0.62, rng() < 0.85 ? SODIUM : COLD);
    for (const s of ctx.sites?.list || []) { // streets first: lamps where nobody bumps into them, a drum on some corners
      const P = s.posts.filter((p) => p.kind === 'patrol' && !p.indoor), max = { town: 9, hamlet: 6, farm: 2, checkpoint: 3, roadhouse: 2, village: 6, sawmill: 4, ferry: 4 }[s.id] || 0, drums = { village: 4, temple: 3, terraces: 2, sawmill: 2, ferry: 2, walk: 1, mill: 1, gardens: 2, burnt: 2, dugout: 1, square: 3, south: 2, customs: 1, hotel: 2, oldtown: 2, schools: 1, station: 2, market: 3, hall: 1, depot: 1, harbour: 1, hospital: 1, town: 3, hamlet: 2, checkpoint: 1, camp: 1, wreck: 1, roadhouse: 1, farm: 1 }[s.id] || 0; let n = 0, d = 0;
      for (const p of P) for (const [a, r] of [[0.8, 2.4], [2.6, 2.6], [4.2, 2.8], [5.5, 3.2]]) { const x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r; if (n < max && far(x, z, 15) && Math.abs(roadDist(x, z)) > 4.4) { if (add('lamp', x, z, a + Math.PI, rng() < 0.80, rng() < 0.78 ? SODIUM : COLD)) n++; } else if (d < drums && far(x, z, 9) && Math.abs(roadDist(x, z)) > 4 && add('drum', x, z, 0, true, FIRE)) d++; }
      if (!P.length || (!d && drums)) for (let k = 0; k < 12 && d < drums; k++) { const a = rng() * 6.28, r = s.radius * (0.3 + 0.4 * rng()), x = s.center.x + Math.sin(a) * r, z = s.center.z + Math.cos(a) * r; if (add('drum', x, z, 0, true, FIRE)) d++; }
    }
    if (!CITY && !JUNGLE) for (let x = -210; x <= 250; x += 46) { const s = (x / 46 | 0) % 2 ? 1 : -1, z = roadZ(x) + s * 5.2; if (far(x, z, 14)) add('lamp', x, z, s > 0 ? Math.PI : 0, rng() < 0.55, rng() < 0.8 ? SODIUM : COLD); }
    if (!CITY && !JUNGLE) add('drum', -4.5, 19, 0, true, FIRE); // at the camp on the ridge
    const [b, h] = geometry(list); group = new THREE.Group(); const m = new THREE.Mesh(b, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.35, side: THREE.DoubleSide })); m.castShadow = m.receiveShadow = true; m.name = 'lampPosts'; group.add(m);
    if (h) { headMat = new THREE.MeshBasicMaterial({ vertexColors: true }); headMat.color.setScalar(9); const q = new THREE.Mesh(h, headMat); q.name = 'lampHeads'; group.add(q); } ctx.scene.add(group);
    const L = list.filter((l) => l.on), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); const P = new Float32Array(L.length * 4), C = new Float32Array(L.length * 4); L.forEach((l, i) => { l.i = i; P.set([l.p.x, l.p.y - (l.kind === 'drum' ? 0.1 : 0), l.p.z, l.kind === 'lamp' ? 5.4 : 3.6], i * 4); C.set([...l.c, l.kind === 'lamp' ? 1 : 0], i * 4); }); g.setAttribute('iP', new THREE.InstancedBufferAttribute(P, 4)); g.setAttribute('iC', new THREE.InstancedBufferAttribute(C, 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = L.length;
    glow = new THREE.Mesh(g, applyAtmos(new THREE.ShaderMaterial({ vertexShader: GLOW_VS, fragmentShader: GLOW_FS, uniforms: { tDepth: { value: ctx.pipeline.depthTexture } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }))); glow.frustumCulled = false; glow.renderOrder = -5; glow.name = 'lampGlow'; ctx.fxScene.add(glow); out.lit = L;
    light();
  }
  function light() { for (const f of fires) f.stop?.(); fires.length = 0; for (const l of list) if (l.kind === 'drum') { const f = ctx.fx?.fire?.({ pos: new V3(l.x, l.y + 0.70, l.z), size: 0.42, haze: false }); if (f) fires.push(f); } }
  ctx.events.on('mission:reset', () => { if (ready) relight = 2; }); let relight = 0;
  function update(dt) {
    t += dt; if (!ready) { if (!ctx.sites?.list || !ctx.fx || !ctx.player) return; build(); } if (relight && !--relight) light();
    for (const l of out.lit) { const n = Math.sin(t * 9.1 + l.seed) * Math.sin(t * 5.3 + l.seed * 3) + Math.sin(t * 17 + l.seed * 2) * 0.4; l.k = l.kind === 'drum' ? 0.86 + 0.16 * n : l.bad ? (Math.sin(t * 0.9 + l.seed) + 0.6 * Math.sin(t * 2.3 + l.seed * 5) > 1.0 ? (Math.sin(t * 13 + l.seed) > 0.1 ? 0.95 : 0.06) : 0.92) : 0.96 + 0.03 * n; glow.geometry.attributes.iC.array.set([l.c[0] * l.k, l.c[1] * l.k, l.c[2] * l.k], l.i * 4); } glow.geometry.attributes.iC.needsUpdate = true;
    lightning(dt);
  }
  /** One to four strokes close together, thunder behind. */
  function lightning(dt) {
    if ((bolt -= dt) <= 0) { bolt = 11 + rng() * 24; seq = []; let q = 0; const n = 1 + (rng() < 0.4 ? 1 : 0); /* never more than two strokes a second: easy on the eyes */ for (let i = 0; i < n; i++) { seq.push([q, 0.45 + rng() * 0.45]); q += 0.42 + rng() * 0.3; } seq.t = 0; const far = 0.7 + rng() * 3.4; ctx.audio?.play?.('thunder', { gain: 1.15 - far * 0.17, pitch: 0.82 + rng() * 0.3, delay: far }); }
    flash *= Math.exp(-dt * 9); if (seq.length) { seq.t += dt; while (seq.length && seq[0][0] <= seq.t) flash = Math.max(flash, seq.shift()[1]); } if (flash < 0.004) flash = 0;
    const A = atmosUniforms; if (!base.sun) { base.sun = A.atSunCol.value.clone(); base.sh = A.atSH.value.map((v) => v.clone()); } A.atFlash.value = flash; A.atSunCol.value.copy(base.sun).multiplyScalar(1 + 4 * flash); A.atSH.value.forEach((v, i) => v.copy(base.sh[i]).multiplyScalar(1 + 5 * flash)); world.shadows.lights[0].intensity = SUN_RADIANCE * Math.PI * (1 + 4 * flash);
  }
  /** Just before drawing: the nearest lamps to the eye (or to what the scope looks at) into the uniforms, and the torch. */
  function preRender(cam) {
    if (!ready) return; const e = cam.matrixWorld.elements, L = out.lit; _d.set(-e[8], -e[9], -e[10]); const x = e[12], y = e[13], z = e[14], sc = ctx.combat?.scoped > 0.3 || cam.fov < 16, D = sc ? Math.max(30, Math.min(900, ctx.combat?.range || 430)) : 9; _f.set(x, y, z).addScaledVector(_d, D);
    for (const l of L) l.s = Math.hypot(l.p.x - _f.x, l.p.y - _f.y, l.p.z - _f.z); L.sort((a, b) => a.s - b.s); const edge = L[LAMPS]?.s ?? 1e9; void sel;
    for (let i = 0; i < LAMPS; i++) { const l = L[i], P = U.lrLampP.value[i], C = U.lrLampC.value[i]; if (!l) { P.set(0, -1e4, 0, 1); continue; } const k = l.b * l.k * Math.max(0, Math.min(1, (edge - l.s) / (0.12 * edge))); P.set(l.p.x, l.p.y, l.p.z, l.r); C.set(l.c[0] * k, l.c[1] * k, l.c[2] * k, l.kind === 'lamp' ? 1 : 0); }
    const pl = ctx.player, on = out.torch && pl && !pl.dead && !ctx.freeCam ? 1 : 0; out.torchK += (on - out.torchK) * 0.25; const T = U.lrTorchP.value; if (on && pl.eye) { _f.set(pl.eye.x, pl.eye.y - 0.18, pl.eye.z).addScaledVector(_d, 0.35); T.set(_f.x, _f.y, _f.z, 0); U.lrTorchD.value.copy(_d); } T.w = out.torchOv ?? 3.6 * out.torchK * (0.97 + 0.03 * Math.sin(t * 23)); if (T.w < 0.01) T.w = 0;
  }
  return out;
}
