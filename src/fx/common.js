// Shared GLSL and uniforms for every FX material: atmosphere from the world module, scene depth, fireball light, 3D noise.
import * as THREE from 'three';
import { ATMOS_GLSL, applyAtmos } from '../world/atmos.js';
export const fxU = { fxDepth: { value: null }, fxHasDepth: { value: 0 }, fxOpaque: { value: null }, fxNoise: { value: null }, fxTime: { value: 0 }, fxLightPos: { value: new THREE.Vector3(0, -1e4, 0) }, fxLightCol: { value: new THREE.Vector3() } };
export const FX_GLSL = 'precision highp sampler3D; precision highp sampler2DArray;\n' + ATMOS_GLSL + /* glsl */`
uniform highp sampler2D fxDepth; uniform sampler2D fxOpaque; uniform float fxHasDepth; uniform highp sampler3D fxNoise; uniform highp float fxTime; uniform highp vec3 fxLightPos; uniform vec3 fxLightCol;
#ifdef FX_FRAG
highp float fxSceneZ() { return fxHasDepth > 0.5 ? atmosViewZ(texture2D(fxDepth, gl_FragCoord.xy / atRes).r) : 1e6; }
// is the ground behind this pixel in the sun? Read from the finished opaque picture (never the target being drawn), so thin sand near the ground gets every shadow the ground has
float fxGroundLit() { return fxHasDepth > 0.5 ? smoothstep(0.10 * atDay.y, 0.34 * atDay.y, dot(texture2D(fxOpaque, gl_FragCoord.xy / atRes).rgb, vec3(0.2126, 0.7152, 0.0722))) : 1.0; }
#endif
// tempered black-body ramp: deep red -> orange -> yellow-white, linear radiance
vec3 fxFire(float h) { h = clamp(h, 0.0, 1.35); return vec3(5.2 * pow(h, 1.6), 2.45 * pow(h, 2.75), 0.62 * pow(h, 5.3)); }
float fxIGN(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
`;
export const PREMUL = { transparent: true, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
export function fxMaterial(o) { const m = new THREE.ShaderMaterial({ ...PREMUL, ...o, fragmentShader: '#define FX_FRAG\n' + o.fragmentShader, uniforms: { ...(o.uniforms || {}) } }); applyAtmos(m); for (const k in fxU) m.uniforms[k] = fxU[k]; return m; }
export function instanced(count, layout, dynamic = true) { // quad geometry + one interleaved instance buffer. layout: [[name, size],...]
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const stride = layout.reduce((a, l) => a + l[1], 0), arr = new Float32Array(count * stride), ib = new THREE.InstancedInterleavedBuffer(arr, stride, 1); if (dynamic) ib.setUsage(THREE.DynamicDrawUsage); let o = 0; for (const [n, s] of layout) { g.setAttribute(n, new THREE.InterleavedBufferAttribute(ib, s, o)); o += s; }
  g.instanceCount = 0; return { g, arr, ib, stride, commit(n) { g.instanceCount = n; if (n) { ib.clearUpdateRanges(); ib.addUpdateRange(0, n * stride); ib.needsUpdate = true; } } };
}
