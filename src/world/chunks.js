// Global shader patches. After patchChunks() every built-in three material automatically gets: cascaded sun shadows whose edge widens with
// the distance to whatever casts them (sharp at the foot, soft far out), terrain (dune) shadow, and aerial haze. Uniforms are injected through a prototype accessor, so materials that set
// their own onBeforeCompile (chained or not) keep working.
import * as THREE from 'three';
import { mode } from '../core/mode.js';
import { atmosUniforms, ATMOS_GLSL } from './atmos.js';
import { CITY, DESERT, JUNGLE } from '../core/map.js';

export const shadowUniforms = {
  lrShadowM: { value: [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Matrix4()] },
  lrShadowP: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, // 1/size, world metres per texel, softness multiplier, enabled
  lrShadowQ: { value: [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()] }, // map uv per metre (x, y), map depth per metre
};
export const sunMapUniforms = { lrSunMap: { value: null }, lrSunMapR: { value: new THREE.Vector4(0, 0, 1, 1) }, lrFarMap: { value: null }, lrFarR: { value: new THREE.Vector4(0, 0, 1, 1) } }; // baked: how high the sun must stand to reach the terrain (read in the vertex stage); the same for the shade of houses where the cascades end
/** GLSL: is the sun above the height h (0..1 = 0..60 degrees, sunpath.js) that a baked picture gives? The edge is as soft as crowns, roofs and dunes make it. */
const SUN_OVER = `float lrOver(float h) { return smoothstep(-${JUNGLE ? '0.10, 0.10' : CITY ? '0.045, 0.045' : '0.022, 0.022'}, (atDay.x - tan(h * 1.0471976)) / (1.0 + atDay.x * atDay.x)${JUNGLE ? ') * 0.86 + 0.14' : ')'}; }`;
/* The nearest rooms, as turned boxes. Sky light does not reach into them, so people, guns, props and drifted sand inside must lose most of it (buildings have theirs baked). */
export const ROOMS = 6;
export const roomUniforms = { lrRoomA: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4(0, -1e4, 0, 0)) }, lrRoomB: { value: Array.from({ length: ROOMS }, () => new THREE.Vector4(1, 0, 0, 0)) } }; // A: centre, half height   B: cos, sin, half x, half z
const LIGHTS = mode.look.lights; // lamps of a mode that plays at night: { uniforms, decl, loop } (GLSL)
export const shared = { ...LIGHTS?.uniforms, ...atmosUniforms, ...shadowUniforms, ...sunMapUniforms, ...roomUniforms };

const LR_FAR = /* glsl */`uniform sampler2D lrFarMap; uniform highp vec4 lrFarR;
float lrFar(highp vec3 wp, float up) { highp vec2 u = (wp.xz - lrFarR.xy) * lrFarR.zw; if (any(lessThan(u, vec2(0.0))) || any(greaterThan(u, vec2(1.0)))) return 1.0; vec3 q = textureLod(lrFarMap, u, 0.0).rgb; float t = tan(q.r * 1.0471976) - max(up, 0.0) / max(q.b * 255.0, 1.5); float w = 0.045 + 0.05 * clamp(up, 0.0, 1.0); return smoothstep(-w, w, atDay.x - t); }`;
const SHADOW_GLSL = /* glsl */`
uniform highp mat4 lrShadowM[3]; uniform highp vec4 lrShadowP[3]; uniform highp vec4 lrShadowQ[3];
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
/* Penumbra. The map only answers "is anything in front of this depth?", so ask it twice with the depth moved 1 m and 6 m toward the sun: a yes means the
   caster is at least that far away and its edge must be blurred over a wider disc. */
float lrSoft(highp sampler2DShadow m, highp vec3 c, highp float ts, highp vec3 q, float slope) {
  float a = 6.2831853 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); vec2 r = vec2(cos(a), sin(a));
  #if LR_SOFT == 0
    float f = 0.0; for (int i = 0; i < 3; i++) { r = vec2(-0.5 * r.x - 0.866 * r.y, 0.866 * r.x - 0.5 * r.y); f += 1.0 - textureLod(m, vec3(c.xy + r * q.xy * 0.09, c.z - q.z), 0.0); }
    return f > 2.99 ? 0.0 : lrPcf(m, c, ts * (1.0 + 1.1 * smoothstep(0.0, 1.6, f)));
  #else
    float f = 0.0, g = 0.0; for (int i = 0; i < 5; i++) { r = vec2(0.309017 * r.x - 0.951057 * r.y, 0.951057 * r.x + 0.309017 * r.y); f += 1.0 - textureLod(m, vec3(c.xy + r * q.xy * 0.12, c.z - q.z), 0.0); g += 1.0 - textureLod(m, vec3(c.xy + (r + r.yx * vec2(0.35, -0.35)) * q.xy * 0.32, c.z - 6.0 * q.z), 0.0); }
    if (f > 4.99) return 0.0; float w = 0.012 + 0.055 * smoothstep(0.0, 1.8, f) + 0.115 * smoothstep(0.0, 1.8, g);                   // metres; the search reaches well past the blur, so no pixel at the rim misses the caster
    w = mix(w, 0.022, clamp(vLrIn * 1.5, 0.0, 1.0)); // in a room a wide blur would look past the thin roof and let the sun in along the ceiling
    highp vec2 e = w * q.xy; if (max(e.x, e.y) < 1.6 * ts) return lrPcf(m, c, ts);
    highp float z = c.z - q.z * min(w * slope, 0.08); float s = 0.0; for (int i = 0; i < LR_SOFT; i++) { float k = float(i) + 0.5; r = vec2(-0.7373688 * r.x - 0.6754903 * r.y, 0.6754903 * r.x - 0.7373688 * r.y); s += textureLod(m, vec3(c.xy + r * sqrt(k / float(LR_SOFT)) * e, z), 0.0); }
    return s / float(LR_SOFT);
  #endif
}
float lrBaked = 1.0, lrUp = -1.0; // shade where the cascades do not reach: of the crowns in the jungle, of houses elsewhere. lrUp: metres above the ground beside the house, set by walls and ground, below 0 = do not ask
${JUNGLE ? '' : LR_FAR}
float lrEdge(highp vec3 c) { highp vec2 e = abs(c.xy - 0.5); float k = max(e.x, e.y); return c.z > 0.0 && c.z < 1.0 ? 1.0 - smoothstep(0.455, 0.492, k) : 0.0; }
// wp: world position, n: geometric world normal
float lrSunShadow(highp vec3 wp, vec3 n) {
  float s = 1.0, left = 1.0, nl = clamp(dot(n, atSunDir), 0.0, 1.0); 
  #ifdef LR_SHADOW_NO_OFFSET
    float sl = 0.0; vec3 off = vec3(0.0); // the ground casts nothing into the cascades, so contact stays exact
  #else
    float sl = 1.3 * sqrt(1.0 - nl * nl) / max(nl, 0.25); vec3 off = n * (1.0 + 1.6 * (1.0 - nl));
  #endif
  highp vec3 c; float w;
  c = (lrShadowM[0] * vec4(wp + off * lrShadowP[0].y, 1.0)).xyz; w = lrEdge(c) * lrShadowP[0].w;
  if (w > 0.0) { s -= w * (1.0 - lrSoft(directionalShadowMap[0], c, lrShadowP[0].x, lrShadowQ[0].xyz, sl)); left -= w; }
  #if NUM_DIR_LIGHT_SHADOWS > 1
  if (left > 0.002) { c = (lrShadowM[1] * vec4(wp + off * lrShadowP[1].y, 1.0)).xyz; w = lrEdge(c) * left * lrShadowP[1].w;
    if (w > 0.0) { s -= w * (1.0 - lrSoft(directionalShadowMap[1], c, lrShadowP[1].x, lrShadowQ[1].xyz, sl)); left -= w; } }
  #endif
  #if NUM_DIR_LIGHT_SHADOWS > 2
  if (left > 0.002) { c = (lrShadowM[2] * vec4(wp + off * lrShadowP[2].y, 1.0)).xyz; w = lrEdge(c) * left * lrShadowP[2].w;
    if (w > 0.0) { s -= w * (1.0 - lrSoft(directionalShadowMap[2], c, lrShadowP[2].x, lrShadowQ[2].xyz, sl)); left -= w; } }
  #endif
  ${JUNGLE ? '' : 'if (left > 0.002 && lrUp > -0.5) lrBaked = lrFar(wp + n * 1.1, lrUp);'}
  s -= max(left, 0.0) * (1.0 - lrBaked);
  return clamp(s, 0.0, 1.0);
}
#else
float lrBaked = 1.0, lrUp = -1.0; float lrSunShadow(highp vec3 wp, vec3 n) { return lrBaked; }
#endif
`;

const DIR_LOOP = /* glsl */`
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
  getDirectionalLightInfo( directionalLights[ 0 ], directLight );
  #ifndef LR_SUN_VIS
    #define LR_SUN_VIS vLrSun
  #endif
  ${JUNGLE ? 'lrBaked = LR_SUN_VIS; directLight.color *= ' : 'directLight.color *= LR_SUN_VIS * '}lrSunShadow( vLrWp, transformNormalByInverseViewMatrix( LR_GEO_NORMAL, viewMatrix ) );
  RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
`;
let done = false;
export function patchChunks(soft = 12, rich = false) { // soft: taps of the soft shadow edge, 0 = the cheap version. rich: banks of mist and smog over the ground (High and Medium on a computer)
  if (done) return; done = true;
  const C = THREE.ShaderChunk;
  const must = (name, re, to) => { const a = C[name], b = a.replace(re, to); if (a === b) console.error('chunk patch failed: ' + name); C[name] = b; };
  C.fog_pars_vertex = `uniform highp vec4 lrRoomA[${ROOMS}], lrRoomB[${ROOMS}]; varying float vLrIn; varying highp vec3 vLrWp; varying highp float vLrSun; ${JUNGLE ? 'varying float vLrCan;' : ''} uniform highp mat4 atCamWorld; uniform highp sampler2D lrSunMap; uniform highp vec4 lrSunMapR, atDay; ${SUN_OVER}`;
  C.fog_vertex = `vLrWp = ( atCamWorld * mvPosition ).xyz; vLrSun = 1.0; vLrIn = 0.0; ${JUNGLE ? 'vLrCan = 0.0;' : ''}
#if defined( STANDARD ) || defined( LAMBERT )
  for ( int i = 0; i < ${ROOMS}; i ++ ) { highp vec3 q = vLrWp - lrRoomA[ i ].xyz; vec4 b = lrRoomB[ i ]; vec3 e = vec3( b.z, lrRoomA[ i ].w, b.w ) - abs( vec3( q.x * b.x - q.z * b.y, q.y, q.x * b.y + q.z * b.x ) ); 
    #ifdef LR_SITE
    vLrIn = max( vLrIn, smoothstep( -0.16, -0.06, min( e.x, min( e.y, e.z ) ) ) ); // the inner faces of the walls count as inside
    #else
    vLrIn = max( vLrIn, smoothstep( -0.05, 0.45, min( e.x, min( e.y + 0.4, e.z ) ) ) );
    #endif
  }
#endif
#if defined( STANDARD ) || defined( LAMBERT ) || defined( PHONG ) || defined( TOON )
  { highp vec2 lru = ( vLrWp.xz - lrSunMapR.xy ) * lrSunMapR.zw;
    if ( all( greaterThan( lru, vec2( 0.0 ) ) ) && all( lessThan( lru, vec2( 1.0 ) ) ) ) ${JUNGLE ? '{ highp vec3 lrq = textureLod( lrSunMap, lru, 0.0 ).rgb; highp float lra = vLrWp.y - lrq.b * 64.0; vLrSun = mix( lrOver( lrq.r ), 1.0, smoothstep( 8.0, 16.0, lra ) ); vLrCan = ( 1.0 - lrq.g ) * ( 1.0 - smoothstep( 4.0, 15.0, lra ) ); }' : 'vLrSun = lrOver( textureLod( lrSunMap, lru, 0.0 ).r );'} }
#endif`;
  C.fog_pars_fragment = `${JUNGLE ? 'varying float vLrCan;' : ''} varying float vLrIn; varying highp vec3 vLrWp; varying highp float vLrSun;\n` + ATMOS_GLSL + SUN_OVER + '\n' + (LIGHTS?.decl || '');
  C.fog_fragment = `
#ifndef LR_NO_HAZE
  #ifdef LR_HAZE_MUL
    gl_FragColor.rgb = min( gl_FragColor.rgb, vec3( 60.0 ) ) * atmosTransmit( vLrWp );
  #else
    gl_FragColor.rgb = atmosHaze( min( gl_FragColor.rgb, vec3( 60.0 ) ), vLrWp );
  #endif
#endif`;
  C.lights_fragment_end += '\n#if ( defined( STANDARD ) || defined( LAMBERT ) ) && ! defined( LR_SITE )\n{ vec3 lrI = mix( vec3( 1.0 ), vec3( ' + (mode.look.indoor || '0.52, 0.43, 0.34') + ' ), vLrIn ); reflectedLight.indirectDiffuse *= lrI; reflectedLight.indirectSpecular *= lrI * mix( 1.0, 0.5, vLrIn ); }\n#endif\n';
  if (JUNGLE) C.lights_fragment_end += '\n#if defined( STANDARD ) || defined( LAMBERT )\n{ vec3 lrc = mix( vec3( 1.0 ), vec3( 0.98, 0.90, 0.52 ), vLrCan ); reflectedLight.indirectDiffuse *= lrc; reflectedLight.indirectSpecular *= lrc * mix( 1.0, 0.7, vLrCan ); }\n#endif\n'; // under the crowns little and green sky light
  must('shadowmap_pars_vertex', /#if NUM_DIR_LIGHT_SHADOWS > 0/, '#if 0');
  must('shadowmap_vertex', /(#if NUM_DIR_LIGHT_SHADOWS > 0)(\s+#pragma)/, '#if 0$2');
  must('shadowmap_pars_fragment', /varying vec4 vDirectionalShadowCoord\[ NUM_DIR_LIGHT_SHADOWS \];/, '');
  must('shadowmap_pars_fragment', /uniform sampler2DShadow directionalShadowMap/, 'uniform highp sampler2DShadow directionalShadowMap');
  C.shadowmap_pars_fragment += `\n#define LR_SOFT ${soft}\n` + SHADOW_GLSL;
  must('shadowmask_pars_fragment', /#if NUM_DIR_LIGHT_SHADOWS > 0/, '#if 0');
  must('lights_fragment_begin', /#if \( NUM_DIR_LIGHTS > 0 \) && defined\( RE_Direct \)[\s\S]*?#pragma unroll_loop_end\s*#endif/, DIR_LOOP + (LIGHTS?.loop || ''));
  C.normal_fragment_begin += '\n#define LR_GEO_NORMAL nonPerturbedNormal\n';
  if (!/nonPerturbedNormal/.test(C.normal_fragment_begin)) console.error('normal chunk changed');

  // ---- uniform injection for every material
  const P = THREE.Material.prototype, inject = (m, s) => {
    for (const k in shared) s.uniforms[k] = shared[k];
    if (rich) { if (!s.fragmentShader.startsWith('#define LR_RICH')) s.fragmentShader = '#define LR_RICH\n' + s.fragmentShader; if (!s.vertexShader.startsWith('#define LR_RICH')) s.vertexShader = '#define LR_RICH\n' + s.vertexShader; }
    if (m.isShaderMaterial) return; let d = ''; if (m.name === 'site') { d += '#define LR_SITE\n'; if (!s.vertexShader.includes('#define LR_SITE\n')) s.vertexShader = '#define LR_SITE\n' + s.vertexShader; }
    if (m.fog === false) d += '#define LR_NO_HAZE\n'; if (m.blending === THREE.AdditiveBlending) d += '#define LR_HAZE_MUL\n';
    if (d && !s.fragmentShader.includes(d)) s.fragmentShader = d + s.fragmentShader;
  };
  Object.defineProperty(P, 'onBeforeCompile', { configurable: true,
    get() { const f = this.__obc; return function (s, r) { inject(this || {}, s); f?.call(this, s, r); }; },
    set(f) { this.__obc = f; } });
  P.customProgramCacheKey = function () { return (this.__obc ? this.__obc.toString() : '') + (this.fog === false ? '|nf' : '') + (this.blending === THREE.AdditiveBlending ? '|add' : ''); };
}
