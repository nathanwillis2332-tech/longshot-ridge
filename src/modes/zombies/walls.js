// Walls of a dead town at night: boards and shingle beside plaster and brick, rain runs, mould and blood, and holes shot out of them piece by piece (ruins.js keeps what is left in a small 3D picture).
// Text for the shared surface shader in sites/material.js. Nothing here may import a file of the shared game except core/map.js.
import * as THREE from 'three';
import { CITY, JUNGLE } from '../../core/map.js';
/** A house that falls in on itself: everything sinks to a low, uneven heap and spreads a little. */
const HOLE_V = 'uniform highp vec3 uHo, uHs, uMid; uniform float uFall;\nfloat hoH(vec2 p) { return fract(sin(dot(floor(p), vec2(12.9898, 78.233))) * 43758.5453); }\n';
const HOLE_FALL = 'if (uFall > 0.0) { float r0 = hoH(position.xz * 1.3 + position.y * 0.7), r1 = hoH(position.zx * 0.6 + 7.0); float k = clamp(uFall * (1.35 + 0.5 * r1) - 0.35 * r0, 0.0, 1.0); transformed.y = mix(transformed.y, min(transformed.y, 0.06 + transformed.y * (0.07 + 0.13 * r1) + 0.10 * r0), k); transformed.xz += ((transformed.xz - uMid.xz) * 0.10 + (vec2(r0, r1) - 0.5) * 0.7) * k; }';
export const walls = {
  key: 'dsite3', layers: ['siding', 'shingle'].map((n) => '../modes/zombies/sites/' + n), tile: [2.6, 1.9, 2, 2.4, 2, 1.7, 1.4], tileMore: [1.9, 2.4], big: [12, 13], index: 'L > 10 ? L - 3 : L',
  albedo: `0.34, 0.50, 0.20, 0.30, 0.30, 0.34, 0.42, 0.30, 0.30, 0.30, 0.30, 0.30, ${CITY ? '1.0, 1.0, 1.0, 1.0, 0.34, 0.42, 0.40, 0.36, 0.40, 0.42, 0.40, 0.40, 0.40, 1.0' : JUNGLE ? '1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0, 1.0' : '0.40, 0.50'}`,
  dust: 'vec3(0.046, 0.040, 0.029) * mix(0.70, 1.1, up) * (0.7 + 0.6 * h)', dustK: '0.80', most: '0.60',
  finish: `{ float g0 = dot(tint, vec3(0.3333)); alb = mix(alb, alb / max(clamp(tint, 0.3, 2.0), 0.3) * g0, 0.75); }                       // the sun-baked colours of the old walls are gone
      if (!inn) { highp vec3 wq = vLp; float gr = siV(vec3(wq.x * 3.1 + wq.z * 3.1, wq.y * 0.35, wq.x - wq.z)), g2 = siV(wq * 0.7); alb *= mix(1.0, 0.55, smoothstep(0.45, 0.80, gr) * 0.8) * (0.72 + 0.5 * g2); alb = mix(alb, vec3(0.018, 0.021, 0.013), (1.0 - smoothstep(0.0, 0.7, wq.y + (gr - 0.5) * 0.6)) * 0.65 * (1.0 - abs(n.y))); rough = min(rough, mix(rough, 0.42, 0.55 + 0.3 * n.y)); }   // rain runs, mould at the foot, wet
      { float bs = siV(vLp * 1.7 + 9.0) * 0.6 + siV(vLp * 6.3) * 0.4, bh = siV(vec3(vLp.x * 9.0, vLp.y * 1.4, vLp.z * 9.0)); float bf = siV(vLp * 31.0) - 0.5, bk = bs + 0.24 * (bh - 0.5) + 0.13 * bf + 0.10 * (siV(vLp * 13.0) - 0.5) + (inn ? 0.03 : 0.0); float bl = smoothstep(0.745, 0.80, bk), bo = smoothstep(0.66, 0.78, bk) * 0.5; alb = mix(alb, vec3(0.030, 0.006, 0.0045), bo); alb = mix(alb, mix(vec3(0.040, 0.0035, 0.003), vec3(0.016, 0.003, 0.0025), smoothstep(-0.2, 0.3, bf)), bl * 0.93); rough = mix(rough, 0.26, bl); }     // blood on walls and floors
      #ifdef SITE_HOLE
      { bool in_ = !gl_FrontFacing; if (L < 5 || L > 11) { if (in_) { Srf bk = siTri(1, vLp * 1.0, dx, dy, n, 0.0); alb = bk.c.rgb * vec3(0.30, 0.25, 0.22) * (0.55 + 0.6 * siV(vLp * 7.0)); N = n + bk.p; rough = 0.95; metal = 0.0; ao = 0.8; } else { Srf bk = siTri(1, vLp, dx, dy, n, 0.0); alb = mix(alb, bk.c.rgb * 0.24, smoothstep(0.25, 0.75, hEd)); } }
        alb = mix(alb, vec3(0.022, 0.020, 0.018), hEd * 0.55); alb = mix(alb, vec3(0.16, 0.15, 0.135) * (0.5 + 0.6 * siV(vLp * 5.0)), uFall * 0.75); if (in_) N = -N; }
      #endif
      `,
  hole: {
    vert: HOLE_V, fall: HOLE_FALL,
    frag: `
      #ifdef SITE_HOLE
      uniform highp sampler3D tHole; uniform highp vec3 uHo, uHs; uniform float uFall; uniform highp vec4 uGap[6];
      #endif`,
    cut: `float hEd = 0.0;
      #ifdef SITE_HOLE
      { float hd = texture(tHole, (vLp - uHo) / uHs).r; if (hd < 0.985) { float hk = hd - 0.5 + (siV(vLp * 3.7) - 0.5) * 0.44 + (siV(vLp * 11.0) - 0.5) * 0.30; if (hk < 0.0) discard; hEd = 1.0 - smoothstep(0.02, 0.30, hk); } }
      #endif
      `,
  },
  /** Shadows of these walls. hole: null for a whole one. */
  depth(SWAY, hole) { const m = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }); m.name = 'siteDepth'; m.side = THREE.DoubleSide; m.onBeforeCompile = (s) => { if (hole) Object.assign(s.uniforms, hole); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + SWAY).replace('#include <begin_vertex>', 'vec3 transformed = siteSway(position, modelMatrix); vCut = (aMat.x == 34.0 || aMat.x == 2.0) ? aMat.y : (aMat.x == 8.0 && aMat.y > 253.0) ? 255.0 : 0.0;' + (hole ? HOLE_FALL + 'vHo = (position - uHo) / uHs;' : '')).replace('void main() {', (hole ? HOLE_V + 'varying vec3 vHo;\n' : '') + 'varying float vCut;\nvoid main() {'); s.fragmentShader = s.fragmentShader.replace('void main() {', (hole ? 'varying vec3 vHo; uniform highp sampler3D tHole;\n' : '') + 'varying float vCut;\nvoid main() { if (vCut > 1.0) discard;' + (hole ? ' if (texture(tHole, vHo).r < 0.5) discard;' : '')); }; m.customProgramCacheKey = () => 'siteDepth5' + (hole ? 'H' : ''); return m; },
};
