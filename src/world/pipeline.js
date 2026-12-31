// HDR frame: shadows + opaque (MSAA) -> AO resolve -> soft particles -> distortion -> bloom -> filmic composite with scope optics -> AA.
import * as THREE from 'three';
import { atmosUniforms, ATMOS_GLSL, applyAtmos } from './atmos.js';
import { mode } from '../core/mode.js';
import { Shafts } from './shafts.js';

const VS = 'varying vec2 vUv; void main(){ vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const mat = (fs, uniforms, extra = {}) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'precision highp float; varying vec2 vUv;\n' + fs, uniforms, depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending, ...extra });

export class Pipeline {
  constructor(ctx, noiseTex) {
    this.ctx = ctx; this.r = ctx.renderer; const st = this.st = ctx.settings; const r = this.r;
    r.autoClear = false; r.toneMapping = THREE.NoToneMapping; r.info.autoReset = false; r.setClearColor(0x000000, 1);
    this.size = new THREE.Vector2(2, 2); this.exposure = 0.70; this.lamp = 1; if (ctx.world?.day) this.light(ctx.world.day.look); this.w = this.h = 2;
    this.scope = { active: 0, haze: 0, blurEdge: 0, radial: 1 };
    this.stats = { calls: 0, triangles: 0 };
    this.beforeRender = []; // world hooks (culling, shadows)
    const half = { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false, generateMipmaps: false };
    this.depthTexture = new THREE.DepthTexture(2, 2, THREE.UnsignedIntType); this.depthTexture.minFilter = this.depthTexture.magFilter = THREE.NearestFilter;
    this.hdr = new THREE.WebGLRenderTarget(2, 2, { ...half, depthBuffer: true, samples: st.msaa, depthTexture: this.depthTexture });
    this.lit = new THREE.WebGLRenderTarget(2, 2, half);
    this.low = st.quality === 'low' || !!st.phone; this.aoDiv = this.low ? 3 : 2; this.ao = new THREE.WebGLRenderTarget(2, 2, { ...half, type: THREE.UnsignedByteType });
    this.dist = new THREE.WebGLRenderTarget(2, 2, half);
    this.ldr = new THREE.WebGLRenderTarget(2, 2, { ...half, type: THREE.UnsignedByteType });
    this.ldr2 = new THREE.WebGLRenderTarget(2, 2, { ...half, type: THREE.UnsignedByteType });
    this.bloom = []; if (st.bloom) for (let i = 0; i < 6; i++) this.bloom.push(new THREE.WebGLRenderTarget(2, 2, half));
    this._shafts(noiseTex); const black = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); black.needsUpdate = true; const white = new THREE.DataTexture(new Uint8Array([255, 255, 255, 255]), 1, 1); white.needsUpdate = true; this.black = black; this.white = white;
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))); this.tri.frustumCulled = false;
    this.qs = new THREE.Scene(); this.qs.add(this.tri); this.qs.matrixWorldAutoUpdate = false; this.qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.mAO = applyAtmos(mat(ATMOS_GLSL + `#define AO_N ${this.low ? 7 : 12}` + /* glsl */`
      uniform highp sampler2D tDepth; uniform vec2 px;
      vec3 vp(highp vec2 uv){ uv = (floor(uv / px - 0.25) + 0.5) * px; highp float z = atmosViewZ(textureLod(tDepth, uv, 0.0).r); return vec3((uv * 2.0 - 1.0) * vec2(atNearFar.z * atNearFar.w, atNearFar.z) * z, z); }
      void main(){
        highp vec3 p = vp(vUv); if (p.z > 2500.0) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
        vec3 dx1 = vp(vUv + vec2(px.x, 0.0)) - p, dx0 = p - vp(vUv - vec2(px.x, 0.0)), dy1 = vp(vUv + vec2(0.0, px.y)) - p, dy0 = p - vp(vUv - vec2(0.0, px.y));
        vec3 dx = abs(dx1.z) < abs(dx0.z) ? dx1 : dx0, dy = abs(dy1.z) < abs(dy0.z) ? dy1 : dy0; vec3 n = normalize(cross(dy, dx) + vec3(0.0, 0.0, -1e-9));
        float R = 0.55; vec2 rad = vec2(R / (p.z * atNearFar.z * atNearFar.w), R / (p.z * atNearFar.z)) * 0.5; float rp = rad.y / px.y; float sc = min(1.0, 70.0 / max(rp, 1e-3)); rad *= sc; float RR = R * sc;
        float fade = smoothstep(1.2, 4.0, rp); if (fade <= 0.0) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }
        float phi = 6.2831853 * fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715)))), occ = 0.0;
        for (int i = 0; i < AO_N; i++) { float f = (float(i) + 0.5) / float(AO_N), a = phi + float(i) * 2.3999632; vec2 o = vec2(cos(a), sin(a)) * sqrt(f); vec3 v = vp(vUv + o * rad) - p; float l = length(v); float c = dot(v / max(l, 1e-4), n); occ += clamp(c - 0.10, 0.0, 1.0) * smoothstep(RR * 1.6, RR * 0.4, l); }
        gl_FragColor = vec4(1.0 - fade * clamp(occ / float(AO_N) * 1.9, 0.0, 0.85), 0.0, 0.0, 1.0);
      }`, { tDepth: { value: this.depthTexture }, px: { value: new THREE.Vector2() } }));
    // resolve: apply AO to the opaque image, drop NaNs
    this.mRes = applyAtmos(mat(ATMOS_GLSL + `#define A0 ${this.low ? 0 : -1}\n#define A1 ${this.low ? 2 : 3}` + /* glsl */`
      uniform sampler2D tCol, tAO; uniform highp sampler2D tDepth; uniform vec2 apx, dpx; // dpx: a quarter pixel, so half-size texels never sample exactly on a pixel border
      uniform float useAO;
      void main(){ vec4 c = texture2D(tCol, vUv); if (!(c.r >= 0.0 && c.g >= 0.0 && c.b >= 0.0)) c = vec4(0.0); c = min(c, vec4(200.0));
        if (useAO > 0.5) { float z = atmosViewZ(texture2D(tDepth, vUv).r), s = 0.0, w = 0.0; vec2 b = floor(vUv / apx - 0.5) ;
          for (int y = A0; y < A1; y++) for (int x = A0; x < A1; x++) { vec2 u = (b + vec2(float(x), float(y)) + 0.5) * apx; float zz = atmosViewZ(textureLod(tDepth, u - dpx, 0.0).r), k = exp(-abs(zz - z) / (0.02 * z * atNearFar.z + 0.12) ) + 1e-4; s += k * textureLod(tAO, u, 0.0).r; w += k; }
          float a = s / w; c.rgb *= mix(vec3(a), vec3(1.0), 0.55 * clamp(c.rgb * 0.8, 0.0, 1.0) * a); }
        gl_FragColor = c; }`, { tCol: { value: this.hdr.texture }, tAO: { value: white }, tDepth: { value: this.depthTexture }, apx: { value: new THREE.Vector2() }, dpx: { value: new THREE.Vector2() }, useAO: { value: 0 } }));
    this.mDown = mat(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float first;
      vec3 S(vec2 o){ vec3 c = texture2D(t, vUv + o * px).rgb; return first > 0.5 ? c / (1.0 + max(c.r, max(c.g, c.b)) * 0.25) : c; }
      void main(){ vec3 c = S(vec2(0.0)) * 0.125 + (S(vec2(-2.0,-2.0)) + S(vec2(2.0,-2.0)) + S(vec2(-2.0,2.0)) + S(vec2(2.0,2.0))) * 0.03125 + (S(vec2(0.0,-2.0)) + S(vec2(0.0,2.0)) + S(vec2(-2.0,0.0)) + S(vec2(2.0,0.0))) * 0.0625 + (S(vec2(-1.0,-1.0)) + S(vec2(1.0,-1.0)) + S(vec2(-1.0,1.0)) + S(vec2(1.0,1.0))) * 0.125; gl_FragColor = vec4(c, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.mUp = mat(/* glsl */`uniform sampler2D t; uniform vec2 px; uniform float k;
      vec3 S(float x, float y){ return texture2D(t, vUv + vec2(x, y) * px).rgb; }
      void main(){ gl_FragColor = vec4((S(0.0,0.0) * 4.0 + (S(-1.0,0.0) + S(1.0,0.0) + S(0.0,-1.0) + S(0.0,1.0)) * 2.0 + S(-1.0,-1.0) + S(1.0,-1.0) + S(-1.0,1.0) + S(1.0,1.0)) / 16.0 * k, 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() }, k: { value: 1 } }, { blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendEquation: THREE.AddEquation, transparent: true });
    this.mComp = applyAtmos(mat(ATMOS_GLSL + /* glsl */`
      uniform sampler2D tCol, tBloom, tDist, tNoise; uniform highp sampler2D tDepth; uniform highp mat4 atCamWorld; uniform float expo, bloomK, scope, hazeK, heatK, edge, useDist, seed, toLdr; uniform vec2 px;
      vec2 mirage(vec2 uv){
        highp float d = texture2D(tDepth, uv).r; highp float z = min(atmosViewZ(d), 4000.0);
        // turbulence grows with the length of air near the hot ground: strongest on the valley floor and just above the horizon
        float k = hazeK * smoothstep(60.0, 620.0, z);
        vec2 ang = (uv - 0.5) * vec2(atNearFar.z * atNearFar.w, atNearFar.z);                   // view angles, so the cells keep their real size at any zoom
        highp vec2 q = ang * vec2(16.0, 34.0) + vec2(-dot(atWind, vec3(1.0, 0.0, 0.0)) * 0.020, -0.11) * atTime;
        vec2 a = texture2D(tNoise, q).rg - 0.5, b = texture2D(tNoise, q * 2.3 + vec2(0.37 + atTime * 0.031, -0.19 * atTime)).ba - 0.5;
        vec2 o = a * vec2(0.55, 1.0) + b * vec2(0.4, 0.6);
        return o * k * 0.00016 / (vec2(atNearFar.w, 1.0) * atNearFar.z) * 0.5;                   // about 0.1 mrad peak to peak
      }
      // the same shimmer to the naked eye: a slow boil of a pixel or so in the hot layer just above the far ground
      vec2 heat(vec2 uv){
        highp float z = atmosViewZ(texture2D(tDepth, uv).r); if (z < 90.0 || z > 9000.0) return vec2(0.0); vec2 v = (uv * 2.0 - 1.0) * vec2(atNearFar.z * atNearFar.w, atNearFar.z);
        highp vec3 w = (atCamWorld * vec4(v * z, -z, 1.0)).xyz; float k = smoothstep(90.0, 480.0, z) * exp(-max(w.y, 0.0) / 14.0);
        highp vec2 q = v * vec2(3.1, 9.0) + vec2(0.012, -0.055) * atTime; vec2 a = texture2D(tNoise, q).rg - 0.5, b = texture2D(tNoise, q * 2.7 + vec2(0.4, -0.09 * atTime)).ba - 0.5;
        return (a * vec2(0.7, 1.4) + b * vec2(0.5, 0.8)) * k * heatK * px * 2.6;
      }
      // ACES filmic: the RRT + ODT fit by S. Hill (sRGB in and out). 1.80 sets middle sand where the reference frames have it.
      vec3 aces(vec3 c){
        c = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777) * c * 1.80;
        c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
        return clamp(mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602) * c, 0.0, 1.0); }
      void main(){
        vec2 uv = vUv, c = vUv - 0.5;
        if (useDist > 0.5) uv += texture2D(tDist, vUv).rg;
        if (hazeK > 0.001) uv += mirage(vUv); else if (heatK > 0.001) uv += heat(vUv);
        uv = 1.0 - abs(1.0 - abs(uv)); uv = clamp(uv, px * 0.5, 1.0 - px * 0.5);
        float rr = dot(c * vec2(1.0, 0.92), c * vec2(1.0, 0.92)) * 2.17;                            // 1 at the corners
        vec3 col;
        float eb = scope * edge * smoothstep(0.70, 1.08, rr);
        if (scope > 0.001) {                                                                      // eyepiece: soft edge and a trace of lateral colour
          vec2 dir = c * (0.0014 + 0.006 * eb) * scope * smoothstep(0.25, 1.0, rr);
          col = vec3(texture2D(tCol, uv + dir * 0.35).r, texture2D(tCol, uv).g, texture2D(tCol, uv - dir * 0.35).b);
          if (eb > 0.004) { vec3 s = col; s += texture2D(tCol, uv + dir).rgb + texture2D(tCol, uv - dir).rgb + texture2D(tCol, uv + dir.yx * vec2(1.0, -1.0)).rgb + texture2D(tCol, uv - dir.yx * vec2(1.0, -1.0)).rgb; col = mix(col, s / 5.0, min(1.0, eb * 3.0)); }
        } else col = texture2D(tCol, uv).rgb;
        if (bloomK > 0.0) col = mix(col, texture2D(tBloom, uv).rgb, bloomK);
        col *= expo;
        col = max(mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, 1.14), vec3(0.0));                                         // the ACES matrices mute colour a little; give it back before, not after, the curve
        vec3 m = aces(col); float l = dot(m, vec3(0.2126, 0.7152, 0.0722)); m = mix(m, m * m * (3.0 - 2.0 * m), 0.20);
        m += vec3(0.0070, 0.0068, 0.0085) * (1.0 - smoothstep(0.0, 0.28, l));                      // lifted bluish shadows
        m *= mix(vec3(1.0), vec3(1.025, 1.0, 0.965), smoothstep(0.12, 0.5, l));
        m *= 1.0 - 0.16 * smoothstep(0.25, 1.05, rr) * (1.0 - scope);
        float v = smoothstep(0.50, 1.06, rr), v2 = smoothstep(0.82, 1.10, rr); m *= mix(vec3(1.0), vec3(0.30, 0.27, 0.27), scope * (0.62 * v * v + 0.38 * v2));
        vec3 g = mix(m * 12.92, 1.055 * pow(max(m, vec3(1e-5)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), m));
        float n = fract(52.9829189 * fract(dot(gl_FragCoord.xy + seed * 5.588238, vec2(0.06711056, 0.00583715)))) + fract(52.9829189 * fract(dot(gl_FragCoord.yx + seed * 3.17, vec2(0.0583715, 0.0671056)))) - 1.0;
        g += n * (0.011 - 0.006 * l);
        gl_FragColor = vec4(g, toLdr > 0.5 ? dot(g, vec3(0.299, 0.587, 0.114)) : 1.0);
      }`, { tCol: { value: this.lit.texture }, tBloom: { value: black }, tDist: { value: this.dist.texture }, tNoise: { value: noiseTex }, tDepth: { value: this.depthTexture }, expo: { value: 1 }, bloomK: { value: 0 }, scope: { value: 0 }, hazeK: { value: 0 }, heatK: { value: 1 }, edge: { value: 1 }, useDist: { value: 0 }, seed: { value: 0 }, toLdr: { value: 0 }, px: { value: new THREE.Vector2() } }));
    // second step when the picture is smaller than the canvas: Catmull-Rom rebuild in five taps, held inside the range of the four nearest pixels so edges stay crisp without halos
    this.mFit = mat(/* glsl */`uniform sampler2D t; uniform vec2 px;
      void main(){ vec2 sp = vUv / px, t1 = floor(sp - 0.5) + 0.5, f = sp - t1, w0 = f * (-0.5 + f * (1.0 - 0.5 * f)), w1 = 1.0 + f * f * (-2.5 + 1.5 * f), w2 = f * (0.5 + f * (2.0 - 1.5 * f)), w3 = f * f * (-0.5 + 0.5 * f), w12 = w1 + w2, p0 = (t1 - 1.0) * px, p3 = (t1 + 2.0) * px, p12 = (t1 + w2 / w12) * px;
        vec3 m = textureLod(t, p12, 0.0).rgb; vec4 q = vec4(textureLod(t, vec2(p12.x, p0.y), 0.0).rgb, 1.0) * (w12.x * w0.y) + vec4(textureLod(t, vec2(p0.x, p12.y), 0.0).rgb, 1.0) * (w0.x * w12.y) + vec4(m, 1.0) * (w12.x * w12.y) + vec4(textureLod(t, vec2(p3.x, p12.y), 0.0).rgb, 1.0) * (w3.x * w12.y) + vec4(textureLod(t, vec2(p12.x, p3.y), 0.0).rgb, 1.0) * (w12.x * w3.y); vec3 c = q.rgb / q.a;
        vec3 a = textureLod(t, t1 * px, 0.0).rgb, b = textureLod(t, (t1 + vec2(1.0, 0.0)) * px, 0.0).rgb, d = textureLod(t, (t1 + vec2(0.0, 1.0)) * px, 0.0).rgb, e = textureLod(t, (t1 + 1.0) * px, 0.0).rgb, lo = min(min(a, b), min(d, e)), hi = max(max(a, b), max(d, e));
        c = c + (c - m) * 0.35; gl_FragColor = vec4(clamp(c, lo, hi), 1.0); }`, { t: { value: null }, px: { value: new THREE.Vector2() } });
    // FXAA 3.11 style edge search (compact)
    this.mAA = mat(/* glsl */`uniform sampler2D t; uniform vec2 px;
      float L(vec2 u){ return textureLod(t, u, 0.0).a; }
      void main(){ vec2 u = vUv; vec4 cM = textureLod(t, u, 0.0); float m = cM.a, nw = L(u + px * vec2(-1.0, 1.0)), ne = L(u + px), sw = L(u - px), se = L(u + px * vec2(1.0, -1.0));
        float lo = min(m, min(min(nw, ne), min(sw, se))), hi = max(m, max(max(nw, ne), max(sw, se))); vec3 c = cM.rgb;
        if (hi - lo > max(0.045, hi * 0.11)) {
          vec2 d = vec2(-((nw + ne) - (sw + se)), (nw + sw) - (ne + se)); float r = max((nw + ne + sw + se) * 0.03125, 0.0078125), k = 1.0 / (min(abs(d.x), abs(d.y)) + r); d = clamp(d * k, -8.0, 8.0) * px;
          vec3 a = 0.5 * (textureLod(t, u + d * (1.0 / 3.0 - 0.5), 0.0).rgb + textureLod(t, u + d * (2.0 / 3.0 - 0.5), 0.0).rgb), b = a * 0.5 + 0.25 * (textureLod(t, u - d * 0.5, 0.0).rgb + textureLod(t, u + d * 0.5, 0.0).rgb);
          float lb = dot(b, vec3(0.299, 0.587, 0.114)); c = (lb < lo || lb > hi) ? a : b;
        }
        gl_FragColor = vec4(c, 1.0); }`, { t: { value: this.ldr.texture }, px: { value: new THREE.Vector2() } });
  }
  /** Light shafts belong to High and Medium on a computer. */
  _shafts(noise) { this.shafts = !this.low ? new Shafts(this.ctx, this, noise) : null; }
  /** w, h in CSS pixels. The canvas gets the screen's real pixels (within reason); the 3D picture is rendered at up to maxPx of them and rebuilt sharply on the canvas. */
  resize(w, h) {
    const dpr = Math.min(3, window.devicePixelRatio || 1), area = Math.max(1, w * h), cap = (mp) => Math.sqrt(mp * 1e6 / area), out = Math.min(dpr, cap(4.2)), top = Math.min(dpr, cap(this.st.maxPx)); this.floorScale = Math.min(1, cap(this.st.minPx) / top);
    const s = this.ctx.params?.has('px') ? +this.ctx.params.get('px') : top * Math.max(this.floorScale, this.ctx.resScale || 1), ow = Math.max(2, Math.round(w * out)), oh = Math.max(2, Math.round(h * out)); if (this.w !== ow || this.h !== oh) this.r.setSize(ow, oh, false); this.w = ow; this.h = oh;
    const W = Math.max(2, Math.round(w * s)), H = Math.max(2, Math.round(h * s)); this.size.set(W, H); this.scaled = W !== ow;
    this.hdr.setSize(W, H); this.lit.setSize(W, H); this.shafts?.resize(W, H); this.ldr.setSize(W, H); this.ldr2.setSize(this.scaled ? W : 2, this.scaled ? H : 2); const hw = W >> 1, hh = H >> 1; if (this.st.haze) this.dist.setSize(hw, hh); this.ao.setSize(Math.ceil(W / this.aoDiv), Math.ceil(H / this.aoDiv));
    let bw = W, bh = H; for (const b of this.bloom) { bw = Math.max(2, bw >> 1); bh = Math.max(2, bh >> 1); b.setSize(bw, bh); }
  }
  /** The light of the moment (day.js): exposure, and how far the eye opens in rooms. */
  light(L) { this.exposure = L.expo * (mode.look.exposure ? mode.look.exposure(this.st) : 1); this.lamp = L.lamp ?? 1; this.look = L; }
  _q(m, target) { this.tri.material = m; this.r.setRenderTarget(target); this.r.render(this.qs, this.qc); }
  syncCamera(cam) { // keep depth precision usable for the zoom level, then publish camera uniforms
    const t = Math.tan(cam.fov * Math.PI / 360), k = Math.tan(25 * Math.PI / 180) / t; const near = this.ctx.freeCam && cam.userData.keepNear ? cam.near : Math.max(0.08, Math.min(8, 0.09 * Math.pow(Math.max(1, k), 1.35)));
    if (Math.abs(near - cam.near) > 0.001 || cam.far !== 32000) { cam.near = near; cam.far = 32000; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
    const U = atmosUniforms; U.atCamPos.value.setFromMatrixPosition(cam.matrixWorld); U.atCamWorld.value.copy(cam.matrixWorld); U.atNearFar.value.set(cam.near, cam.far, t, cam.aspect); U.atRes.value.copy(this.size); U.atLod.value = k; U.atTime.value = this.ctx.time % 3600; if (this.ctx.wind) U.atWind.value.copy(this.ctx.wind.vec);
  }
  render(dt) {
    const { r, ctx, st } = this, cam = ctx.camera, W = this.size.x, H = this.size.y, sc = this.scope; r.info.reset();
    this.syncCamera(cam); for (const f of this.beforeRender) f(cam, dt);
    // 1 opaque (three renders the cascades inside this call)
    r.setRenderTarget(this.hdr); r.clear(true, true, false); r.render(ctx.scene, cam);
    this.stats.calls = r.info.render.calls; this.stats.triangles = r.info.render.triangles;
    // 2 AO + resolve
    const ao = !(ctx.shed >= 2); if (!ao) this.mRes.uniforms.useAO.value = 0; if (ao) { this.mAO.uniforms.px.value.set(1 / W, 1 / H); this._q(this.mAO, this.ao); this.mRes.uniforms.tAO.value = this.ao.texture; this.mRes.uniforms.useAO.value = 1; this.mRes.uniforms.apx.value.set(1 / this.ao.width, 1 / this.ao.height); this.mRes.uniforms.dpx.value.set(0.25 / W, 0.25 / H); }
    this._q(this.mRes, this.lit);
    // 2b light shafts
    this.shafts?.draw(this.lit, this.look, this.indoor || 0);
    // 3 particles
    if (ctx.fxScene.children.length) { r.setRenderTarget(this.lit); r.shadowMap.autoUpdate = false; r.render(ctx.fxScene, cam); r.shadowMap.autoUpdate = true; }
    // 4 distortion
    const useD = st.haze && ctx.distortScene.children.length > 0; if (useD) { r.setClearColor(0x000000, 0); r.setRenderTarget(this.dist); r.clear(true, false, false); r.render(ctx.distortScene, cam); r.setClearColor(0x000000, 1); }
    // 5 bloom
    if (this.bloom.length) {
      let src = this.lit; const D = this.mDown.uniforms; D.first.value = 1; for (const b of this.bloom) { D.t.value = src.texture; D.px.value.set(1 / src.width, 1 / src.height); this._q(this.mDown, b); src = b; D.first.value = 0; }
      const U = this.mUp.uniforms; for (let i = this.bloom.length - 1; i > 0; i--) { const s = this.bloom[i]; U.t.value = s.texture; U.px.value.set(1 / s.width, 1 / s.height); U.k.value = 0.85; this._q(this.mUp, this.bloom[i - 1]); }
    }
    // 6 composite. The eye adapts when the camera is inside a building.
    const want = (ctx.sites?.interiorAt ? ctx.sites.interiorAt(cam.position) : ctx.fx?.indoors?.(cam.position) ? 1 : 0) * (1 - sc.active) || ctx.world?.gloom?.(cam.position) || 0; this.indoor = ctx.freeCam ? want : (this.indoor || 0) + (want - (this.indoor || 0)) * (1 - Math.exp(-dt * (want > (this.indoor || 0) ? 1.4 : 2.6)));
    const C = this.mComp.uniforms; C.expo.value = this.exposure * (1 + (this.low ? 2.8 : 1.9) * this.lamp * this.indoor); C.tBloom.value = this.bloom[0]?.texture || this.black; C.bloomK.value = 0; if (this.bloom.length) C.bloomK.value = 0.020; C.scope.value = sc.active; C.hazeK.value = sc.haze * sc.active; C.heatK.value = 1 - sc.active; C.edge.value = sc.blurEdge; C.useDist.value = useD ? 1 : 0; C.seed.value = ctx.frame % 61; C.px.value.set(1 / W, 1 / H);
    C.toLdr.value = 1; { this._q(this.mComp, this.ldr); // edge smoothing also on top of MSAA: that one is resolved in HDR, so bright sky behind a dark edge still steps
      const A = this.mAA.uniforms; A.px.value.set(1 / W, 1 / H); if (this.scaled) { this._q(this.mAA, this.ldr2); const F = this.mFit.uniforms; F.t.value = this.ldr2.texture; F.px.value.set(1 / W, 1 / H); this._q(this.mFit, null); } else this._q(this.mAA, null); }
    this.stats.allCalls = r.info.render.calls; this.stats.allTriangles = r.info.render.triangles;
  }
}
