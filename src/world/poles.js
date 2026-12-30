// Weathered utility line along the far side of the road: leaning poles, some with crossarms, sagging wires, a few spans down.
import * as THREE from 'three';
import { roadZ, roadDzDx } from './height.js';
import { groundAt } from './ground.js';
import { wadiMask, SITES } from './layout.js';
import { atmosUniforms } from './atmos.js';
import { makeRng } from '../core/noise.js';
import { Ribbons } from './scatterGeo.js';
import { plantMaterial } from './scatterMaterials.js';
import { mode } from '../core/mode.js';

function woodMaterial(tex) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 }); m.name = 'poleWood'; m.transparent = true; m.depthWrite = true; m.customProgramCacheKey = () => (mode.look.wood ? 'dpoleWood' : 'poleWood2'); const U = { tNoise: { value: tex.noise }, tGrain: { value: tex.grain } };
  m.onBeforeCompile = (s) => { Object.assign(s.uniforms, U); for (const k of ['atCamPos', 'atNearFar', 'atRes']) s.uniforms[k] = atmosUniforms[k]; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aW; attribute float aR; varying vec4 vW; varying float vCov; uniform highp vec3 atCamPos; uniform highp vec4 atNearFar; uniform highp vec2 atRes;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvW = aW; { float w = max(aR, distance(position, atCamPos) * 1.2 * atNearFar.z / atRes.y); transformed += normal * (w - aR); vCov = clamp(aR / w, 0.0, 1.0); } // never thinner than a pixel: it fades instead of flickering');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vW; varying float vCov; uniform sampler2D tNoise, tGrain; float wA;').replace('#include <map_fragment>', `
      { vec4 a = texture2D(tNoise, vec2(vW.x * 1.9 + vW.z, vW.y * 0.075 + vW.z)), b = texture2D(tNoise, vec2(vW.x * 5.0, vW.y * 0.21 + vW.z * 3.0)); vec4 g = texture2D(tGrain, vec2(vW.x * 1.2, vW.y * 0.22));
        float cr = smoothstep(0.30, 0.22, b.b) * 0.8 + smoothstep(0.36, 0.30, a.a) * 0.4; vec3 w = mix(vec3(0.185, 0.140, 0.102), vec3(0.345, 0.285, 0.225), smoothstep(0.30, 0.70, a.r * 0.6 + b.g * 0.4)); w *= 0.75 + 0.5 * g.b; w *= 1.0 - 0.75 * cr; w = mix(w, w * vec3(0.55, 0.45, 0.38), smoothstep(1.3, 0.1, vW.y) * 0.6 * step(vW.w, 0.5));
        if (vW.w > 0.5) w = vW.w > 1.5 ? vec3(0.21, 0.12, 0.075) * (0.7 + 0.6 * a.r) : vec3(0.36, 0.38, 0.36); diffuseColor.rgb = w${mode.look.wood ? ` * ${mode.look.wood}` : ''}; diffuseColor.a = vCov; wA = (1.0 - 0.6 * cr); }`)
      .replace('#include <normal_fragment_maps>', '{ vec3 dn = vec3(texture2D(tNoise, vec2(vW.x * 5.0 + 0.02, vW.y * 0.21 + vW.z * 3.0)).b - texture2D(tNoise, vec2(vW.x * 5.0 - 0.02, vW.y * 0.21 + vW.z * 3.0)).b); normal = normalize(normal + normalize(cross(normal, vec3(0.0, 1.0, 0.0)) + 1e-4) * dn.x * 1.2); }')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= wA; reflectedLight.directSpecular *= 0.4;'); };
  return m;
}
export function createPoles(ctx, tex) {
  const r = makeRng(88), pos = [], nor = [], aw = [], ar = [], idx = [], poles = [], R = new Ribbons();
  const tube = (pts, rad, sides, kind, seed, cap = true) => { // pts: Vector3[], rad: number[]
    const base = pos.length / 3, T = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(); let len = 0;
    pts.forEach((p, k) => { T.subVectors(pts[Math.min(pts.length - 1, k + 1)], pts[Math.max(0, k - 1)]).normalize(); A.set(Math.abs(T.y) > 0.8 ? 1 : 0, Math.abs(T.y) > 0.8 ? 0 : 1, 0).cross(T).normalize(); B.crossVectors(T, A); if (k) len += p.distanceTo(pts[k - 1]);
      for (let i = 0; i <= sides; i++) { const a = i / sides * 6.28318, c = Math.cos(a), s = Math.sin(a), q = rad[k] * (kind === 0 ? 1 + 0.05 * Math.sin(a * 3 + seed * 20 + len) : 1); pos.push(p.x + (A.x * c + B.x * s) * q, p.y + (A.y * c + B.y * s) * q, p.z + (A.z * c + B.z * s) * q); nor.push(A.x * c + B.x * s, A.y * c + B.y * s, A.z * c + B.z * s); aw.push(i / sides, len, seed, kind); ar.push(q); } });
    const W = sides + 1; for (let k = 0; k < pts.length - 1; k++) for (let i = 0; i < sides; i++) { const o = base + k * W + i; idx.push(o, o + 1, o + W, o + 1, o + W + 1, o + W); }
    if (cap) { T.subVectors(pts[pts.length - 1], pts[pts.length - 2]).normalize(); const c = pos.length / 3, p = pts[pts.length - 1]; pos.push(p.x, p.y, p.z); nor.push(T.x, T.y, T.z); aw.push(0.5, len, seed, kind); ar.push(rad[pts.length - 1]); const l = c - W; for (let i = 0; i < sides; i++) { idx.push(l + i, l + i + 1, c); } }
  };
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  for (let i = -16; i <= 16; i++) {
    let x = i * 55 + 24 + r.range(-2.5, 2.5); const d = roadDzDx(x), l = Math.hypot(1, d); let off = 6.4 + r() * 0.8; for (const s of SITES) if (Math.hypot(s.x - x, s.z - (roadZ(x) - off)) < s.r * 0.66) off = 5.3; const z = roadZ(x) - off / l; x += off * d / l * 0; if (wadiMask(x, z) > 0.3) x += 14;
    const g = groundAt(x, z), H = r.range(6.6, 7.5), lx = r.gauss() * 0.032, lz = r.gauss() * 0.028, bx = r.gauss() * 0.05, top = V(x + lx * H, g + H, z + lz * H), pts = [], rad = []; for (let k = 0; k <= 6; k++) { const t = k / 6; pts.push(V(x + lx * H * t + bx * Math.sin(t * 3), g - 0.4 + (H + 0.4) * t, z + lz * H * t)); rad.push(0.135 - 0.045 * t); } tube(pts, rad, 10, 0, r());
    const tx = 1 / l, tz = d / l, nx = -tz, nz = tx, at = []; const arm = r() < 0.62;
    if (arm) { const w = 0.85, y = g + H - 0.35, c = V(x + lx * (H - 0.35), y, z + lz * (H - 0.35)), tl = r.gauss() * 0.06; const a = V(c.x + nx * w + tx * 0.13, y + tl, c.z + nz * w + tz * 0.13), b = V(c.x - nx * w + tx * 0.13, y - tl, c.z - nz * w + tz * 0.13); tube([a, b], [0.055, 0.055], 4, 0, r()); tube([b, a], [0.055, 0.055], 4, 0, r()); for (const k of [0.94, 0.08, -0.94]) { const q = V(c.x + nx * w * k + tx * 0.13, y + tl * k + 0.05, c.z + nz * w * k + tz * 0.13); tube([q, V(q.x, q.y + 0.07, q.z)], [0.012, 0.012], 5, 2, 0.1, false); tube([V(q.x, q.y + 0.05, q.z), V(q.x, q.y + 0.09, q.z), V(q.x, q.y + 0.12, q.z), V(q.x, q.y + 0.17, q.z)], [0.030, 0.046, 0.030, 0.022], 7, 1, 0.2); at.push(V(q.x, q.y + 0.13, q.z)); }
      const s1 = V(c.x + nx * 0.5 + tx * 0.12, y + tl * 0.5 - 0.03, c.z + nz * 0.5 + tz * 0.12), s2 = V(c.x + tx * 0.10, y - 0.55, c.z + tz * 0.10); tube([s2, s1], [0.014, 0.014], 4, 2, 0.4, false); }
    else for (const k of [0, 0.45, 0.9]) { const q = V(top.x - lx * k + nx * 0.13 * (k > 0.4 && k < 0.5 ? -1 : 1), top.y - k - 0.12, top.z - lz * k + nz * 0.13); tube([q, V(q.x, q.y + 0.05, q.z), V(q.x, q.y + 0.09, q.z), V(q.x, q.y + 0.13, q.z)], [0.028, 0.044, 0.028, 0.020], 7, 1, 0.2); at.push(V(q.x, q.y + 0.09, q.z)); }
    poles.push({ x, z, y: g, H, at }); ctx.solids?.addCylinder({ x: x + lx * 1, y: g - 0.3, z: z + lz * 1, r: 0.15, h: H, surface: 'wood', owner: 'pole', part: 'pole', walk: false, body: Math.abs(x) < 400 });
  }
  const c0 = [0.052, 0.047, 0.042]; for (let i = 0; i < poles.length - 1; i++) for (let k = 0; k < 3; k++) { const a = poles[i].at[k], b = poles[i + 1].at[k], L = a.distanceTo(b), sag = L * r.range(0.018, 0.036) + 0.15, n = 14, q = r(); const pt = (x, y, z) => ({ x, y, z, nx: 0, ny: 1, nz: 0 });
    if (q < 0.10) { const e = r() < 0.5 ? a : b, o = e === a ? b : a, pts = [], hl = r.range(4, 6); for (let j = 0; j <= 8; j++) { const t = j / 8, y = e.y - hl * t; pts.push(pt(e.x + (o.x - e.x) / L * (0.5 * Math.sin(t * 2.2)), Math.max(y, groundAt(e.x, e.z) + 0.03), e.z + (o.z - e.z) / L * 0.5 * Math.sin(t * 2.2))); } R.strip(pts, 0.012, 0.012, c0, c0, 0.05, 0.5, 1); continue; }
    const pts = []; for (let j = 0; j <= n; j++) { const t = j / n; pts.push(pt(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t - sag * 4 * t * (1 - t), a.z + (b.z - a.z) * t)); } R.strip(pts, 0.012, 0.012, c0, c0, 0.18, 0.18, 1); }
  const g = new THREE.BufferGeometry(), f = (n, a, s) => g.setAttribute(n, new THREE.BufferAttribute(new Float32Array(a), s)); f('position', pos, 3); f('normal', nor, 3); f('aW', aw, 4); f('aR', ar, 1); g.setIndex(idx); g.computeBoundingSphere();
  const mesh = new THREE.Mesh(g, woodMaterial(tex)); mesh.castShadow = true; mesh.receiveShadow = true; mesh.name = 'poles'; mesh.renderOrder = 60; mesh.matrixAutoUpdate = false; ctx.scene.add(mesh); mesh.material.side = THREE.DoubleSide; mesh.material.shadowSide = THREE.DoubleSide;
  const w0 = R.build(), wg = new THREE.InstancedBufferGeometry(); wg.index = w0.index; for (const k in w0.attributes) wg.setAttribute(k, w0.attributes[k]); for (const [k, v] of [['iA', [0, 0, 0, 0]], ['iB', [0, 0, 0, 1]], ['iC', [1, 1, 1, 0.5]]]) wg.setAttribute(k, new THREE.InstancedBufferAttribute(new Float32Array(v), 4)); wg.instanceCount = 1;
  const wires = new THREE.Mesh(wg, plantMaterial('lit', ctx.settings.msaa > 0, true)); wires.frustumCulled = false; wires.name = 'wires'; wires.matrixAutoUpdate = false; wires.renderOrder = 70; ctx.scene.add(wires);
  return { mesh, wires, poles };
}
