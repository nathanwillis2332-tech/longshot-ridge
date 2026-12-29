// Eroded ranges 9..17 km out: real displaced geometry with a baked world-space normal map; the global haze makes them pale and blue-grey.
import * as THREE from 'three';
import { assetUrl } from '../core/assets.js';
const N = 1025, M = 49, R0 = 9000, R1 = 17500;
export async function createMountains(ctx, tex) {
  const res = await fetch(assetUrl('world/mountains.dat')), H = new Uint16Array(await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 }); mat.name = 'mountains'; mat.customProgramCacheKey = () => 'mountains'; const U = { tMt: { value: tex.mountains }, tNoise: { value: tex.noise } };
  mat.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vMt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvMt = uv;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vMt; uniform sampler2D tMt, tNoise; vec3 mtN; float mtA;').replace('#include <map_fragment>', `vec4 mt = texture2D(tMt, vMt); vec4 q = texture2D(tNoise, vLrWp.xz / 1900.0), q2 = texture2D(tNoise, vec2(vLrWp.x + vLrWp.z, vLrWp.y * 2.0) / 420.0); mtN = normalize(mt.xyz * 2.0 - 1.0 + vec3(q2.r + q.b - 1.0, 0.0, q2.g + q.a - 1.0) * 0.38); mtA = mt.a;
      float st = 1.0 - smoothstep(0.62, 0.92, mtN.y); diffuseColor.rgb = mix(vec3(0.165, 0.128, 0.095), mix(vec3(0.070, 0.056, 0.050), vec3(0.108, 0.085, 0.068), q2.b), st) * (0.6 + 0.7 * mtA);`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(mtN, 0.0)).xyz);').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= 0.5 + 0.6 * mtA;'); };
  const g = new THREE.Group(); g.name = 'mountains';
  for (let h = 0; h < 2; h++) {
    const c0 = h * (N - 1) / 2, C = (N - 1) / 2 + 1, pos = new Float32Array(C * M * 3), uv = new Float32Array(C * M * 2), idx = [];
    for (let j = 0; j < M; j++) for (let i = 0; i < C; i++) { const k = j * C + i, a = -Math.PI + 2 * Math.PI * (c0 + i) / (N - 1), r = R0 + (R1 - R0) * j / (M - 1); pos[k * 3] = Math.sin(a) * r; pos[k * 3 + 1] = H[j * N + c0 + i] / 40 - 60; pos[k * 3 + 2] = -Math.cos(a) * r; uv[k * 2] = i / (C - 1) * 0.9995 + 0.00025; const v = (h + Math.min(0.997, Math.max(0.003, j / (M - 1)))) / 2; uv[k * 2 + 1] = 1 - v; if (i < C - 1 && j < M - 1) idx.push(k, k + 1, k + C, k + 1, k + C + 1, k + C); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals(); const n = geo.attributes.normal; if (n.getY(C * 20 + 100) < 0) { const I = geo.index.array; for (let q = 0; q < I.length; q += 3) { const t = I[q + 1]; I[q + 1] = I[q + 2]; I[q + 2] = t; } geo.computeVertexNormals(); }
    const m = new THREE.Mesh(geo, mat); m.renderOrder = 60; m.matrixAutoUpdate = false; m.name = 'mountains' + h; g.add(m);
  }
  ctx.scene.add(g); return g;
}
