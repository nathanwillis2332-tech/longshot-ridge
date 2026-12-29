// Global shader patches. After patchChunks() every built-in three material automatically gets: cascaded sun shadows with a smooth
// 5x5 filter, terrain (dune) shadow, and aerial haze. Uniforms are injected through a prototype accessor, so materials that set
// their own onBeforeCompile (chained or not) keep working.
import * as THREE from 'three';
import { atmosUniforms, ATMOS_GLSL } from './atmos.js';

export const shadowUniforms = {
  lrShadowM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] },
  lrShadowP: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, // 1/size, world metres per texel, softness multiplier, enabled
};
export const sunMapUniforms = { lrSunMap: { value: null }, lrSunMapR: { value: new THREE.Vector4(0, 0, 1, 1) } }; // baked terrain shadow, read in the vertex stage
export const shared = { ...atmosUniforms, ...shadowUniforms, ...sunMapUniforms };

const SHADOW_GLSL = /* glsl */`
uniform highp mat4 lrShadowM[3]; uniform highp vec4 lrShadowP[3];
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
float lrPcf(highp sampler2DShadow m, highp vec3 c, highp float ts) {
  highp vec2 uv = c.xy / ts; highp vec2 b = floor(uv + 0.5); highp vec2 st = uv + 0.5 - b; b = (b - 0.5) * ts;
  vec2 w0 = 4.0 - 3.0 * st, w2 = 1.0 + 3.0 * st; const float w1 = 7.0;
  highp vec2 o0 = ((3.0 - 2.0 * st) / w0 - 2.0) * ts, o1 = ((3.0 + st) / w1) * ts, o2 = (st / w2 + 2.0) * ts; highp float z = c.z;
  float s = w0.x * w0.y * textureLod(m, vec3(b + o0, z), 0.0);
  s += w1 * w0.y * textureLod(m, vec3(b + vec2(o1.x, o0.y), z), 0.0) + w2.x * w0.y * textureLod(m, vec3(b + vec2(o2.x, o0.y), z), 0.0);
  s += w0.x * w1 * textureLod(m, vec3(b + vec2(o0.x, o1.y), z), 0.0) + w1 * w1 * textureLod(m, vec3(b + o1, z), 0.0) + w2.x * w1 * textureLod(m, vec3(b + vec2(o2.x, o1.y), z), 0.0);
  s += w0.x * w2.y * textureLod(m, vec3(b + vec2(o0.x, o2.y), z), 0.0) + w1 * w2.y * textureLod(m, vec3(b + vec2(o1.x, o2.y), z), 0.0) + w2.x * w2.y * textureLod(m, vec3(b + o2, z), 0.0);
  return s / 144.0;
}
float lrEdge(highp vec3 c) { highp vec2 e = abs(c.xy - 0.5); float k = max(e.x, e.y); return c.z > 0.0 && c.z < 1.0 ? 1.0 - smoothstep(0.455, 0.492, k) : 0.0; }
// wp: world position, n: geometric world normal
float lrSunShadow(highp vec3 wp, vec3 n) {
  float s = 1.0, left = 1.0, nl = clamp(dot(n, atSunDir), 0.0, 1.0); 
  #ifdef LR_SHADOW_NO_OFFSET
    vec3 off = vec3(0.0); // the ground casts nothing into the cascades, so contact stays exact
  #else
    vec3 off = n * (1.0 + 1.6 * (1.0 - nl));
  #endif
  highp vec3 c; float w;
  c = (lrShadowM[0] * vec4(wp + off * lrShadowP[0].y, 1.0)).xyz; w = lrEdge(c) * lrShadowP[0].w;
  if (w > 0.0) { s -= w * (1.0 - lrPcf(directionalShadowMap[0], c, lrShadowP[0].x)); left -= w; }
  #if NUM_DIR_LIGHT_SHADOWS > 1
  if (left > 0.002) { c = (lrShadowM[1] * vec4(wp + off * lrShadowP[1].y, 1.0)).xyz; w = lrEdge(c) * left * lrShadowP[1].w;
    if (w > 0.0) { s -= w * (1.0 - lrPcf(directionalShadowMap[1], c, lrShadowP[1].x)); left -= w; } }
  #endif
  #if NUM_DIR_LIGHT_SHADOWS > 2
  if (left > 0.002) { c = (lrShadowM[2] * vec4(wp + off * lrShadowP[2].y, 1.0)).xyz; w = lrEdge(c) * left * lrShadowP[2].w;
    if (w > 0.0) { s -= w * (1.0 - lrPcf(directionalShadowMap[2], c, lrShadowP[2].x)); } }
  #endif
  return clamp(s, 0.0, 1.0);
}
#else
float lrSunShadow(highp vec3 wp, vec3 n) { return 1.0; }
#endif
`;

const DIR_LOOP = /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #ifndef LR_SUN_VIS
    #define LR_SUN_VIS vLrSun
  #endif
  directLight.color *= LR_SUN_VIS * lrSunShadow( vLrWp, transformNormalByInverseViewMatrix( LR_GEO_NORMAL, viewMatrix ) );
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;
let done = false;
export function patchChunks() {
  if (done) return; done = true;
  const C = THREE.ShaderChunk;
  const must = (name, re, to) => { const a = C[name], b = a.replace(re, to); if (a === b) console.error('chunk patch failed: ' + name); C[name] = b; };
  C.fog_pars_vertex = `varying highp vec3 vLrWp; varying highp float vLrSun; uniform highp mat4 atCamWorld; uniform highp sampler2D lrSunMap; uniform highp vec4 lrSunMapR;`;
  C.fog_vertex = `vLrWp = ( atCamWorld * mvPosition ).xyz; vLrSun = 1.0;
#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON )
  { highp vec2 lru = ( vLrWp.xz - lrSunMapR.xy ) * lrSunMapR.zw;
    if ( all( greaterThan( lru, vec2( 0.0 ) ) ) && all( lessThan( lru, vec2( 1.0 ) ) ) ) vLrSun = textureLod( lrSunMap, lru, 0.0 ).r; }
#endif`;
  C.fog_pars_fragment = `varying highp vec3 vLrWp; varying highp float vLrSun;\n` + ATMOS_GLSL;
  C.fog_fragment = `
#ifndef LR_NO_HAZE
  #ifdef LR_HAZE_MUL
    gl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 60.0 ) ) * atmosTransmit( vLrWp );
  #else
    gl_FragColor.rgb = atmosHaze( min( gl_FragColor.rgb, vec3( 60.0 ) ), vLrWp );
  #endif
#endif`;
  must('shadowmap_pars_vertex', /#if NUM_DIR_LIGHT_SHADOWS > 0/, '#if 0');
  must('shadowmap_vertex', /(#if NUM_DIR_LIGHT_SHADOWS > 0)(\s+#pragma)/, '#if 0$2');
  must('shadowmap_pars_fragment', /varying vec4 vDirectionalShadowCoord\[ NUM_DIR_LIGHT_SHADOWS \];/, '');
  must('shadowmap_pars_fragment', /uniform sampler2DShadow directionalShadowMap/, 'uniform highp sampler2DShadow directionalShadowMap');
  C.shadowmap_pars_fragment += SHADOW_GLSL;
  must('shadowmask_pars_fragment', /#if NUM_DIR_LIGHT_SHADOWS > 0/, '#if 0');
  must('lights_fragment_begin', /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/, DIR_LOOP);
  C.normal_fragment_begin += '\n#define LR_GEO_NORMAL nonPerturbedNormal\n';
  if (!/nonPerturbedNormal/.test(C.normal_fragment_begin)) console.error('normal chunk changed');

  // ---- uniform injection for every material
  const P = THREE.Material.prototype, inject = (m, s) => {
    for (const k in shared) s.uniforms[k] = shared[k];
    if (m.isShaderMaterial) return; let d = '';
    if (m.fog === false) d += '#define LR_NO_HAZE\n'; if (m.blending === THREE.AdditiveBlending) d += '#define LR_HAZE_MUL\n';
    if (d && !s.fragmentShader.startsWith('#define LR_')) s.fragmentShader = d + s.fragmentShader;
  };
  Object.defineProperty(P, 'onBeforeCompile', { configurable: true,
    get() { const f = this.__obc; return function (s, r) { inject(this || {}, s); f?.call(this, s, r); }; },
    set(f) { this.__obc = f; } });
  P.customProgramCacheKey = function () { return (this.__obc ? this.__obc.toString() : '') + (this.fog === false ? '|nf' : '') + (this.blending === THREE.AdditiveBlending ? '|add' : ''); };
}
