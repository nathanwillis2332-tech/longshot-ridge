// Light of street lamps, fires and the torch, as text for the shared surface shaders (world/chunks.js puts it in).
import * as THREE from 'three';
/* Street lamps, fires and the torch: few lights that matter, worked out per pixel for every lit surface (lamps.js keeps the nearest ones here). */
export const LAMPS = typeof navigator !== 'undefined' && /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) ? 4 : 7;
export const lampUniforms = { lrLampP: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, -1e4, 0, 1)) }, lrLampC: { value: Array.from({ length: LAMPS }, () => new THREE.Vector4(0, 0, 0, 0)) }, lrTorchP: { value: new THREE.Vector4(0, 0, 0, 0) }, lrTorchD: { value: new THREE.Vector3(0, 0, -1) } }; // P: place, reach   C: colour, 1 = shines downward only   torch P.w: brightness
export const LAMP_LOOP = /* glsl */`
#if ( defined( STANDARD ) || defined( LAMBERT ) ) && defined( RE_Direct )
  for ( int i = 0; i < ${LAMPS}; i ++ ) { highp vec3 q = lrLampP[ i ].xyz - vLrWp; float l2 = dot( q, q ), R = lrLampP[ i ].w; if ( l2 < R * R ) { float l = sqrt( l2 ); vec3 d = q / l; float f = 1.0 - l2 / ( R * R );
    directLight.color = lrLampC[ i ].rgb * ( f * f / ( 1.0 + l2 * 0.10 ) * mix( 1.0, smoothstep( 0.28, 0.72, d.y ), lrLampC[ i ].w ) * 3.14159 ); directLight.direction = normalize( ( viewMatrix * vec4( d, 0.0 ) ).xyz ); directLight.visible = true; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } }
  if ( lrTorchP.w > 0.0 ) { highp vec3 q = lrTorchP.xyz - vLrWp; float l2 = dot( q, q ); if ( l2 < 4900.0 ) { float l = sqrt( l2 ); vec3 d = q / l; float c = dot( - d, lrTorchD ), sp = smoothstep( 0.45, 0.95, c ) * 0.085 + smoothstep( 0.880, 0.968, c ) * 0.42 + smoothstep( 0.968, 0.9925, c ) * 0.75;
    if ( sp > 0.0 ) { float f = 1.0 - l2 / 4900.0; directLight.color = vec3( 1.0, 0.95, 0.84 ) * ( lrTorchP.w * sp * f * f * min( 1.0, 0.16 + l * 0.075 ) / ( 1.0 + l2 * 0.012 ) * 3.14159 ); directLight.direction = normalize( ( viewMatrix * vec4( d, 0.0 ) ).xyz ); directLight.visible = true; RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight ); } } }
#endif
`;
export const LAMP_DECL = `\nuniform highp vec4 lrLampP[${LAMPS}], lrLampC[${LAMPS}]; uniform highp vec4 lrTorchP; uniform highp vec3 lrTorchD;\n`;
