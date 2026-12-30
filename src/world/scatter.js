// Vegetation, stones and sculpted rocks: types, placement rules, distant plant cards, colliders.
import * as THREE from 'three';
import { Field } from './instancing.js';
import { stoneGeometry, plantGeometry } from './scatterGeo.js';
import { stoneMaterial, rockMaterial, solidDepth, plantMaterial, cardMaterial } from './scatterMaterials.js';
import { layoutRocks, HALF } from './formations.js';
import { groundAt } from './ground.js';
import { gravelAt, roadDist } from './height.js';
import { SITES, OUTPOSTS, ROCKS, wadiMask, wadiDist, trailAt } from './layout.js';
import { makeRng, hash2, noise2, smoothstep } from '../core/noise.js';
import { assetUrl } from '../core/assets.js';
import { mode } from '../core/mode.js';
const TREES = mode.look.trees; // dead trees: how many and where

async function loadRocks() {
  const res = await fetch(assetUrl('world/rocks.dat')), raw = await new Response(res.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer(), jl = new DataView(raw).getUint32(0, true), head = JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, jl))); let o = 4 + jl;
  return head.map((h) => h.lods.map(([nv, ni]) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(raw, o, nv * 3), 3)); o += nv * 12; g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(raw, o, nv * 2), 2)); o += nv * 8; g.setIndex(new THREE.BufferAttribute(new Uint16Array(raw, o, ni), 1)); o += (ni * 2 + 3) & ~3; g.computeVertexNormals(); return g; }));
}
// plant variants: [kind, seed, half width, height]
export const PLANTS = [['mound', 11, 0.74, 0.74], ['mound', 23, 0.74, 0.74], ['mound', 37, 0.74, 0.74], ['open', 5, 0.95, 1.45], ['open', 19, 0.95, 1.45], ['low', 8, 0.85, 0.42], ['grass', 3, 0.46, 0.50], ['grass', 14, 0.46, 0.50], ['tree', 7, 1.30, 1.50], ['tree', 31, 1.30, 1.50]];

function bakeCards(ctx, geos, size) {
  const r = ctx.renderer, cols = PLANTS.length, rows = 2, rt = new THREE.WebGLRenderTarget(cols * size, rows * size, { minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: true, depthBuffer: true, samples: ctx.settings.phone ? 0 : 4, type: THREE.HalfFloatType });
  const sc = new THREE.Scene(), mat = plantMaterial('bake', false), cam = new THREE.OrthographicCamera(-1, 1, 1, 0, 0.1, 40); const prev = r.getRenderTarget(), col = new THREE.Color(), al = r.getClearAlpha(); r.getClearColor(col); r.setClearColor(0x000000, 0); r.setRenderTarget(rt); r.clear();
  const g0 = new THREE.InstancedBufferGeometry(); const one = (a) => new THREE.InstancedBufferAttribute(new Float32Array(a), 4); g0.setAttribute('iA', one([0, 0, 0, 0])); g0.setAttribute('iB', one([0, 0, 0, 1])); g0.setAttribute('iC', one([1, 1, 1, 0.5])); g0.instanceCount = 1;
  const mesh = new THREE.Mesh(g0, mat); mesh.frustumCulled = false; sc.add(mesh); rt.scissorTest = true;
  PLANTS.forEach(([, , W, H], i) => { const g = new THREE.InstancedBufferGeometry(); g.index = geos[i].index; for (const k in geos[i].attributes) g.setAttribute(k, geos[i].attributes[k]); for (const k of ['iA', 'iB', 'iC']) g.setAttribute(k, g0.attributes[k]); g.instanceCount = 1; mesh.geometry = g;
    for (let j = 0; j < rows; j++) { cam.left = -W; cam.right = W; cam.bottom = 0; cam.top = H; cam.updateProjectionMatrix(); const a = j * 1.9 + 0.4; cam.position.set(Math.sin(a) * 12, 0, Math.cos(a) * 12); cam.lookAt(0, 0, 0); const m = 2; rt.viewport.set(i * size + m, j * size + m, size - 2 * m, size - 2 * m); rt.scissor.set(i * size, j * size, size, size); r.setRenderTarget(rt); r.render(sc, cam); } });
  rt.scissorTest = false; rt.viewport.set(0, 0, rt.width, rt.height); rt.scissor.set(0, 0, rt.width, rt.height); r.setRenderTarget(prev); r.setClearColor(col, al); return { tex: rt.texture, rows };
}

export async function createScatter(ctx, world, tex) {
  const st = ctx.settings, ms = st.msaa > 0, low = st.quality === 'low', field = new Field(ctx), F = {}; const dens = st.grass, q = new THREE.Quaternion(), e = new THREE.Euler();
  // ---- types
  const sMat = stoneMaterial(tex, true), sMat1 = stoneMaterial(tex, false), sDep = solidDepth(); const stones = [0, 1, 2, 3, 4].map((i) => { const o = { cuts: 7 + i * 2, flat: 0.62 + 0.07 * i, rough: 0.04 + 0.012 * i }, hi = stoneGeometry(50 + i * 7, 3, o), lo = stoneGeometry(50 + i * 7, 1, o), xs = stoneGeometry(50 + i * 7, 0, o); return field.addType({ name: 'stone' + i, radius: 1, minPx: 2.0 / st.lodBias, lods: [{ geo: hi, mat: sMat, px: 44 }, { geo: lo, mat: sMat1, px: 13 }, { geo: xs, mat: sMat1, px: 0, share: 'stoneFar' }], shadow: { share: 'stone', geo: xs, geo0: lo, mat: sMat1, depth: sDep, minTexels: 1.6 } }); });
  const rg = await loadRocks(), rMat = rockMaterial(tex); const rocks = rg.map((l, i) => field.addType({ name: 'rock' + i, radius: Math.hypot(...HALF[i]), minPx: 3.2 / st.lodBias, lods: [{ geo: l[0], mat: rMat, px: 230 / st.lodBias }, { geo: l[1], mat: rMat, px: 34 / st.lodBias }, { geo: l[2], mat: rMat, px: 0 }], shadow: { geo: l[2], geo0: l[1], mat: rMat, depth: sDep, minTexels: 1.6 } }));
  const pMat = plantMaterial('lit', ms), pDep = plantMaterial('depth'); const g0 = PLANTS.map(([k, s]) => plantGeometry(k, s, 0)), g1 = PLANTS.map(([k, s]) => plantGeometry(k, s, 1)), g2 = PLANTS.map(([k, s]) => plantGeometry(k, s, 2));
  const atlas = bakeCards(ctx, g0, low ? 192 : 256); const quad = new THREE.BufferGeometry(); quad.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-1, 0, 0, 1, 0, 0, 1, 1, 0, -1, 1, 0]), 3)); quad.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(12), 3)); quad.setIndex([0, 1, 2, 0, 2, 3]);
  const cMat = cardMaterial(atlas.tex, PLANTS.map((p) => new THREE.Vector2(p[2], p[3])), atlas.rows, ms);
  const blob = (W, H, k) => { const b = new THREE.IcosahedronGeometry(1, 0), n = b.attributes.position.count; const q = k === 'open' || k === 'tree' ? 0.42 : 0.62; b.scale(W * q, H * 0.42, W * q); b.translate(0, H * 0.45, 0); b.setIndex([...Array(n).keys()]); return b; }; // enough for the 25 cm texels of the wide cascade
  const pb = Math.max(st.lodBias, 0.75); // flat cards only where they are small enough not to look flat
  const plants = PLANTS.map(([k, , W, H], i) => field.addType({ name: k + i, radius: Math.hypot(W, H) * 0.62, minPx: 2.2 / st.lodBias, lods: [{ geo: g0[i], mat: pMat, px: (k === 'tree' ? 240 : 165) / pb }, { geo: g1[i], mat: pMat, px: (k === 'tree' ? 90 : 46) / pb }, { geo: quad, mat: cMat, px: 0, share: 'plantCards' }], shadow: { share: k, geo2: blob(W, H, k), depth2: sDep, mat2: sMat1, geo: g2[i], geo0: g1[i], mat: pMat, depth: pDep, minTexels: 2.2 } }));

  // ---- sculpted rocks
  const L = layoutRocks(), byCell = new Map(), CA = 32; for (const r of L.rocks) { const k = Math.floor(r.x / CA) + ',' + Math.floor(r.z / CA); if (!byCell.has(k)) byCell.set(k, []); byCell.get(k).push(r); }
  const blocked = (x, z, m) => { const l = byCell.get(Math.floor(x / CA) + ',' + Math.floor(z / CA)); if (l) for (const r of l) { const R = Math.max(r.s[0] * HALF[r.m][0], r.s[2] * HALF[r.m][2]); if ((r.x - x) ** 2 + (r.z - z) ** 2 < (R * 0.8 + m) ** 2) return true; } return false; };
  const keep = (x, z, m) => { if (Math.abs(roadDist(x, z)) < 4.2 + m) return false; for (const s of SITES) { const dx = x - s.x, dz = z - s.z; if (dx * dx + dz * dz < (s.r * 0.72 + m) ** 2) return false; } for (const s of OUTPOSTS) if ((x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + 12) ** 2) for (const q of s.spots) if ((x - q[0]) ** 2 + (z - q[1]) ** 2 < (q[2] * 0.8 + m) ** 2) return false; const t = trailAt(x, z); return !(t && t.d < 1.5 + m); };
  field.addLayer({ cell: CA, x0: -56, x1: 56, z0: -72, z1: 3, maxDist: 2200, reach: 3.4, budget: 5, yAt: groundAt, gen(ix, iz, push) {
    const r = makeRng((hash2(ix, iz, 6001) * 4294967296) >>> 0), x0 = ix * CA, z0 = iz * CA; for (const k of byCell.get(ix + ',' + iz) || []) { e.set(k.tilt[0], k.yaw, k.tilt[1], 'YXZ'); q.setFromEuler(e); push(rocks[k.m], k.x, k.y, k.z, q.x, q.y, q.z, q.w, k.s[0], k.s[1], k.s[2], r(), k.gy); }
    const n = 46; for (let i = 0; i < n; i++) { const x = x0 + r() * CA, z = z0 + r() * CA, a = r(), sp = r(), sz = r(), yaw = r() * 6.283, w = r(); if (w > dens + 0.08) continue; const wm = wadiMask(x, z), wd = Math.abs(wadiDist(x, z)); if (wm > 0.75 && a > 0.12) continue;
      const clump = smoothstep(-0.45, 0.65, noise2(x * 0.021, z * 0.021, 301) + 0.5 * noise2(x * 0.085, z * 0.085, 302)), far = 1 - 0.55 * smoothstep(-500, -1000, z); let D = (0.10 + 0.62 * clump) * far; if (wd < 26 && z < -140 && z > -860) D += 0.75 * (1 - smoothstep(10, 26, wd)); if (z > -14) D *= 0.55; if (a > D) continue;
      let v, s; const nearW = wd < 24 && z < -140; if (sp < 0.46) { v = r.int(0, 2); s = 0.42 + 0.85 * sz * sz + 0.15 * sz; } else if (sp < 0.60) { v = r.int(3, 4); s = 0.55 + 0.75 * sz; } else if (sp < 0.74) { v = 5; s = 0.5 + 0.7 * sz; } else { v = r.int(6, 7); s = 0.5 + 0.9 * sz; }
      if (Math.abs(x) < 9 && z > -4 && z < 36 && v < 6 && Math.abs(x) < 4) continue; if (nearW && sp > 0.93 && r() < 0.5) { v = r.int(8, 9); s = 1.6 + 1.5 * sz; } if (!keep(x, z, PLANTS[v][2] * s * 0.7) || blocked(x, z, PLANTS[v][2] * s * 0.5)) continue; const y = groundAt(x, z); e.set((r() - 0.5) * 0.16, yaw, (r() - 0.5) * 0.16, 'YXZ'); q.setFromEuler(e); push(plants[v], x, y - 0.015, z, q.x, q.y, q.z, q.w, s, s * (0.85 + 0.3 * r()), s, v + 0.001 + w * 0.99, y); }
    // lone dead trees away from the river bed
    if (TREES ? z0 < TREES.z1 && z0 > TREES.z0 : r() < 0.055 && z0 < -230 && z0 > -1200) for (let q0 = 0, nt = TREES ? TREES.count(r) : 1; q0 < nt; q0++) { const x = x0 + r() * CA, z = z0 + r() * CA; if (keep(x, z, TREES?.keep ?? 3) && Math.abs(roadDist(x, z)) > (TREES?.road ?? 14) && !blocked(x, z, 2) && !TREES?.free(x, z)) { const v = r.int(8, 9), s = r.range(...(TREES?.size ?? [1.7, 2.9])), y = groundAt(x, z); e.set(0, r() * 6.283, 0); q.setFromEuler(e); push(plants[v], x, y - 0.04, z, q.x, q.y, q.z, q.w, s, s, s, v + 0.001 + r() * 0.99, y); } }
  } });
  // ---- loose stones: 3..25 cm, denser on gravel, in the wadi and around rocks; larger ones line the footpath
  const stone = (push, r, x, z, s, y = groundAt(x, z)) => { e.set((r() - 0.5) * 0.7, r() * 6.283, (r() - 0.5) * 0.7, 'YXZ'); q.setFromEuler(e); push(stones[r.int(0, 4)], x, y + s * (0.10 + 0.22 * r()), z, q.x, q.y, q.z, q.w, s * r.range(0.85, 1.2), s * r.range(0.8, 1.1), s * r.range(0.8, 1.15), r(), y); };
  const CB = 16, layB = field.addLayer({ cell: CB, x0: -60, x1: 60, z0: -70, z1: 6, maxDist: 1100, reach: 0.20, budget: 4, yAt: groundAt, gen(ix, iz, push) {
    const r = makeRng((hash2(ix, iz, 6002) * 4294967296) >>> 0), x0 = ix * CB, z0 = iz * CB; const n = Math.round(150 * Math.min(1, dens + 0.15)); const g0 = gravelAt(x0 + 8, z0 + 8);
    for (let i = 0; i < n; i++) { const x = x0 + r() * CB, z = z0 + r() * CB, a = r(), b = r(); const wm = wadiMask(x, z), c = noise2(x * 0.16, z * 0.16, 311); let D = 0.24 + 0.42 * g0 + 0.36 * c + (wm > 0.1 ? 0.75 : 0); if (a > D) continue; if (Math.abs(roadDist(x, z)) < 2.9 && a > 0.03) continue; const t = trailAt(x, z); if (t && t.d < 1.3) continue; let s = 0.018 + 0.036 * b + 0.12 * Math.pow(b, 8) + (wm > 0.3 ? 0.07 * b * b * b : 0); if (Math.abs(roadDist(x, z)) < 3.2) s = Math.min(s, 0.03); let pad = false; for (const k of SITES) if ((x - k.x) ** 2 + (z - k.z) ** 2 < (k.r * 0.7) ** 2) pad = true; if (pad && (a > 0.12 || s > 0.05)) continue; stone(push, r, x, z, s); }
    for (const k of byCell.get(Math.floor((x0 + 8) / CA) + ',' + Math.floor((z0 + 8) / CA)) || []) { if (k.x < x0 || k.x >= x0 + CB || k.z < z0 || k.z >= z0 + CB) continue; const R = Math.max(k.s[0] * HALF[k.m][0], k.s[2] * HALF[k.m][2]), m = Math.min(16, Math.round(5 * R + 2)); for (let i = 0; i < m; i++) { const a = r() * 6.283, d = R * r.range(0.8, 1.6); const x = k.x + Math.cos(a) * d, z = k.z + Math.sin(a) * d; const t = trailAt(x, z); if (t && t.d < 1.4) continue; stone(push, r, x, z, 0.03 + 0.17 * Math.pow(r(), 3)); } }
    if (x0 < 0 && x0 > -110 && z0 > -216 && z0 < 24) for (let i = 0; i < 260; i++) { const x = x0 + r() * CB, z = z0 + r() * CB, t = trailAt(x, z); if (!t || t.d < 1.45 || t.d > 2.1) continue; stone(push, r, x, z, 0.05 + 0.11 * Math.pow(r(), 2.2)); }
  } });
  // ---- pebbles right around the camera
  if (!low) field.addLayer({ cell: 4, x0: -240, x1: 240, z0: -260, z1: 24, maxDist: 15, reach: 0.05, budget: 2, yAt: groundAt, gen(ix, iz, push) {
    const r = makeRng((hash2(ix, iz, 6003) * 4294967296) >>> 0), x0 = ix * 4, z0 = iz * 4, g = gravelAt(x0 + 2, z0 + 2), n = Math.round(170 * dens * (0.25 + 0.9 * g)); for (let i = 0; i < n; i++) { const x = x0 + r() * 4, z = z0 + r() * 4; if (noise2(x * 0.5, z * 0.5, 312) + r() * 0.8 < 0.1) continue; stone(push, r, x, z, 0.005 + 0.016 * r() * r()); } } });

  // ---- colliders and cover
  const tris = rg.map((l) => { const g = l[1], p = g.attributes.position.array, ix = g.index.array, T = new Float32Array(ix.length * 3), half = [0, 0, 0]; for (let i = 0; i < ix.length; i++) for (let a = 0; a < 3; a++) { const v = p[ix[i] * 3 + a]; T[i * 3 + a] = v; half[a] = Math.max(half[a], Math.abs(v) + 0.01); } return { T, half }; }), m4 = new THREE.Matrix4(), mp = new THREE.Vector3(), mv = new THREE.Vector3();
  const meshOf = (k) => { e.set(k.tilt[0], k.yaw, k.tilt[1], 'YXZ'); q.setFromEuler(e); m4.compose(mp.set(k.x, k.y, k.z), q, mv.fromArray(k.s)).invert(); return { tri: tris[k.m].T, half: tris[k.m].half, inv: Float64Array.from(m4.elements) }; };
  const handles = []; if (ctx.solids) for (const b of L.boxes) handles.push(ctx.solids.addBox({ mesh: b.rk ? meshOf(b.rk) : null, x: b.x, y: (b.y0 + b.y1) / 2, z: b.z, hx: b.hx, hy: (b.y1 - b.y0) / 2, hz: b.hz, yaw: b.yaw, surface: 'rock', owner: 'rock', part: 'boulder', body: b.x > -400 && b.x < 400 && Math.abs(roadDist(b.x, b.z)) < 90 }));
  const cg = new Map(); for (const b of L.cover) { const k = Math.floor(b.x / 16) + ',' + Math.floor(b.z / 16); if (!cg.has(k)) cg.set(k, []); cg.get(k).push(b); }
  /** Rock cover near pos: [{pos, normal (from the rock toward the standing spot), height:'low'|'high', h, dist}] sorted by distance. With threatPos only the sheltered side is returned. */
  world.coverNear = (pos, r = 30, threat = null) => {
    const res = [], n = Math.ceil(r / 16), cx = Math.floor(pos.x / 16), cz = Math.floor(pos.z / 16);
    for (let i = -n; i <= n; i++) for (let j = -n; j <= n; j++) for (const b of cg.get((cx + i) + ',' + (cz + j)) || []) { if (Math.hypot(b.x - pos.x, b.z - pos.z) > r) continue;
      for (const [lx, lz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const nx = lx * b.c + lz * b.s, nz = -lx * b.s + lz * b.c; if (threat) { const tx = threat.x - b.x, tz = threat.z - b.z; if ((nx * tx + nz * tz) / (Math.hypot(tx, tz) || 1) > -0.6) continue; } const d = (lx ? b.hx : b.hz) + 0.55, x = b.x + nx * d, z = b.z + nz * d; res.push({ pos: new THREE.Vector3(x, groundAt(x, z), z), normal: new THREE.Vector3(nx, 0, nz), height: b.h > 1.45 ? 'high' : 'low', h: b.h, dist: Math.hypot(x - pos.x, z - pos.z), width: 2 * (lx ? b.hz : b.hx) }); } }
    return res.sort((a, b) => a.dist - b.dist);
  };
  // warm the caches so neither the first frame nor the first zoom has to build cells
  const la = field.layers[0]; for (let i = -16; i <= 16; i++) for (let j = -30; j <= 2; j++) field.getCell(la, i, j); if (st.quality !== 'low') for (let i = -19; i <= 21; i++) for (let j = -32; j <= -22; j++) field.getCell(layB, i, j);
  return { field, layout: L, atlas, handles, types: { stones, rocks, plants }, blocked };
}
