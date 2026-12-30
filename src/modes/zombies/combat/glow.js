// Light in the wet air that things on the ground send up: what the dead drop, and the flare you have to reach. Cards in the particle scene, all in one draw.
import * as THREE from 'three';
import { applyAtmos, ATMOS_GLSL } from '../../../world/atmos.js';
const N = 16, VS = `attribute vec4 iP; attribute vec4 iC; varying vec2 vQ; varying vec4 vC; varying float vZ; uniform highp mat4 atCamWorld;
void main(){ highp vec3 right = normalize(vec3(atCamWorld[0].x, 0.0, atCamWorld[0].z)); vQ = position.xy; vC = iC; float h = iC.w; vec3 wp = iP.xyz + right * position.x * iP.w + vec3(0.0, (position.y * 0.5 + 0.5) * h, 0.0); vec4 mv = viewMatrix * vec4(wp, 1.0); vZ = -mv.z; gl_Position = projectionMatrix * mv; }`;
const FS = ATMOS_GLSL + `varying vec2 vQ; varying vec4 vC; varying float vZ; uniform highp sampler2D tDepth;
void main(){ if (vZ < 0.2) discard; float z = atmosViewZ(texture2D(tDepth, gl_FragCoord.xy / atRes).r), vis = smoothstep(-0.2, 0.7, z - vZ), y = vQ.y * 0.5 + 0.5, x = abs(vQ.x), g = (exp(-x * x * 38.0) * 1.5 + exp(-x * x * 7.0) * 0.35) * pow(1.0 - y, 1.6) * smoothstep(0.0, 0.03, y) * smoothstep(1.0, 0.8, x);
  gl_FragColor = vec4(min(vC.rgb * g * vis, vec3(4.0)) * exp(-vZ * atBeta * 0.45), 1.0); }`;
export class Glow {
  constructor(ctx) {
    this.list = new Set(); const g = (this.g = new THREE.InstancedBufferGeometry()); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3)); g.setIndex([0, 1, 2, 0, 2, 3]); for (const n of ['iP', 'iC']) g.setAttribute(n, new THREE.InstancedBufferAttribute(new Float32Array(N * 4), 4).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    const m = (this.mesh = new THREE.Mesh(g, applyAtmos(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { tDepth: { value: ctx.pipeline?.depthTexture || null } }, transparent: true, depthTest: false, depthWrite: false, toneMapped: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor })))); m.frustumCulled = false; m.renderOrder = -4; m.name = 'beams'; if (ctx.pipeline) ctx.fxScene.add(m);
  }
  /** {pos, w: half width, h: height, c: [r, g, b], k: strength} */
  add(o) { this.list.add(o); return o; }
  remove(o) { this.list.delete(o); }
  update() { let i = 0; const P = this.g.attributes.iP, C = this.g.attributes.iC; for (const o of this.list) { if (i >= N) break; P.setXYZW(i, o.pos.x, o.pos.y, o.pos.z, o.w); C.setXYZW(i, o.c[0] * o.k, o.c[1] * o.k, o.c[2] * o.k, o.h); i++; } this.g.instanceCount = i; this.mesh.visible = i > 0; P.needsUpdate = C.needsUpdate = true; }
}
