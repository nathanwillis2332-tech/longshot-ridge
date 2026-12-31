// Light shafts: dust, smog and mist that catch the sun (or the moon) between what throws a shadow. High and Medium on a computer only; phones and Low never load it.
// A small picture (a third of the size each way) walks from the eye to what is seen, asks the shadow cascades at a few places whether the sun gets there, and is laid over the picture with a filter that
// respects edges. Not drawn through the scope. In rooms the dust is thicker, so the beams of the windows show. The strength follows the day (shaft, shaftIn in daylight.js).
import * as THREE from 'three';
import { atmosUniforms, ATMOS_GLSL, applyAtmos } from './atmos.js';
import { shadowUniforms } from './chunks.js';
const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
export class Shafts {
  constructor(ctx, P, noise) {
    this.ctx = ctx; this.P = P; const st = ctx.settings, n = st.quality === 'high' ? 16 : 10, half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.rt = new THREE.WebGLRenderTarget(2, 2, half); this.k = 1; const mat = (fs, uniforms, o) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...o });
    this.m = applyAtmos(mat(ATMOS_GLSL + /* glsl */`#define STEPS ${n}
      uniform highp sampler2D tDepth; uniform sampler2D tNoise; uniform highp mat4 atCamWorld; uniform highp mat4 lrShadowM[3]; uniform highp sampler2DShadow tS0, tS1, tS2; uniform vec4 uK; // uK: strength outside, strength in rooms, how much the eye is in a room, reach
      float inside(highp vec3 c) { highp vec3 e = abs(c - 0.5); return max(e.x, max(e.y, e.z)); }
      float sunAt(highp vec3 p) {
        highp vec3 c = (lrShadowM[0] * vec4(p, 1.0)).xyz; if (inside(c) < 0.49) return textureLod(tS0, c, 0.0);
        c = (lrShadowM[1] * vec4(p, 1.0)).xyz; if (inside(c) < 0.49) return textureLod(tS1, c, 0.0);
        c = (lrShadowM[2] * vec4(p, 1.0)).xyz; return inside(c) < 0.49 ? textureLod(tS2, c, 0.0) : 1.0; }
      void main() {
        highp float z = min(atmosViewZ(textureLod(tDepth, vUv, 0.0).r), 4000.0); vec2 q = (vUv * 2.0 - 1.0) * vec2(atNearFar.z * atNearFar.w, atNearFar.z); highp vec3 dir = mat3(atCamWorld) * vec3(q, -1.0); float l = length(dir); dir /= l; highp float D = min(z * l, uK.w);
        float c = dot(dir, atSunDir), g = 0.62, hg = (1.0 - g * g) / pow(1.0 + g * g - 2.0 * g * c, 1.5) * 0.16 + 0.10;                       // dust throws the light mostly onwards
        ivec2 px = ivec2(gl_FragCoord.xy) & 3; float j = (float((px.x * 4 + px.y * 7 + ((px.x ^ px.y) & 1) * 9) & 15) + 0.5) / 16.0, sum = 0.0, all = 1e-6, tau = 0.0;
        for (int i = 0; i < STEPS; i++) {
          float a = (float(i) + j) / float(STEPS), t = D * a * sqrt(a), dt = D * 1.5 * sqrt(a) / float(STEPS); highp vec3 p = atCamPos + dir * t;
          float near = uK.z * smoothstep(16.0, 9.0, t), low = exp(-max(p.y - atAir.w, 0.0) / (atAir.z * 2.5)); vec2 w = p.xz * 0.021 - atWind.xz * atTime * 0.010; float nz = textureLod(tNoise, w + p.y * 0.013, 1.0).g;
          float rho = mix(uK.x * (0.0004 + 0.0014 * low) * (0.35 + 1.3 * smoothstep(0.30, 0.70, nz)), uK.y * 0.045 * (0.75 + 0.5 * nz), near); tau += rho * dt * 0.6;
          float e = rho * dt * exp(-tau); all += e; sum += e * sunAt(p); }
        float f = sum / all; f *= f; float x = sum * hg * (1.0 - 0.75 * f * f * (1.0 - uK.z));                       // beams need shade beside them: in the open, where the sun is everywhere, they would only lay a grey veil over the picture
        gl_FragColor = vec4(atSunCol * (x / (1.0 + 2.4 * x)), z); }`   // a veil may never swallow what stands behind it
     , { tDepth: { value: P.depthTexture }, tNoise: { value: noise }, atCamWorld: atmosUniforms.atCamWorld, lrShadowM: shadowUniforms.lrShadowM, tS0: { value: null }, tS1: { value: null }, tS2: { value: null }, uK: { value: new THREE.Vector4(1, 1, 0, 90) } }));
    this.over = applyAtmos(mat(ATMOS_GLSL + /* glsl */`
      uniform sampler2D tL; uniform highp sampler2D tDepth; uniform vec2 px;
      void main() { highp float z = min(atmosViewZ(textureLod(tDepth, vUv, 0.0).r), 4000.0); vec2 b = floor(vUv / px - 0.5) + 0.5; vec3 s = vec3(0.0); float w = 1e-4;
        for (int y = -1; y < 3; y++) for (int x = -1; x < 3; x++) { vec4 c = textureLod(tL, (b + vec2(float(x), float(y))) * px, 0.0); float k = exp(-abs(c.a - z) / (0.03 * z + 0.25)) + 0.002; s += c.rgb * k; w += k; }
        gl_FragColor = vec4(min(s / w, vec3(4.0)), 1.0); }`, { tL: { value: this.rt.texture }, tDepth: { value: P.depthTexture }, px: { value: new THREE.Vector2() } }, { transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }));
  }
  resize(w, h) { const d = this.ctx.settings.quality === 'high' ? 3 : 4; this.rt.setSize(Math.ceil(w / d), Math.ceil(h / d)); this.over.uniforms.px.value.set(1 / this.rt.width, 1 / this.rt.height); }
  /** After the opaque picture is resolved, before particles. L: the light of the moment. */
  draw(target, L, indoor) {
    const { ctx, P } = this, S = ctx.world?.shadows?.lights, sc = P.scope.active || 0; if (!S?.[2]?.shadow.map || ((sc > 0.5 || ctx.shed >= 1) && this.drawn)) return; this.drawn = true;   // the first picture always has it, so its shaders exist before the game begins
    const u = this.m.uniforms; for (let i = 0; i < 3; i++) u['tS' + i].value = S[i].shadow.map.depthTexture; const k = this.k * (1 - 2 * Math.min(0.5, sc)); u.uK.value.set((L?.shaft ?? 1) * k, (L?.shaftIn ?? 1) * k, Math.min(1, indoor * 1.4), 95); P._q(this.m, this.rt); P._q(this.over, target);
  }
}
