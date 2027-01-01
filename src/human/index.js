import * as THREE from 'three';
import { Rig, BONES, BONE_INDEX as BI } from './rig.js';
import { makeStubMesh } from './stubHuman.js';
import { loadWeapons } from './outfits/weapons.js';
import { loadParts, Builder, strapPart, fromGeometry, surfaceMatrix, torsoW } from './outfits/geo.js';
import { aerialMaterial, clothMaterial, skinMaterial, foliageMaterial, depthMaterial } from './outfits/materials.js';
import { variant, makeWarp, PLAYER, COUNT } from './outfits/variants.js';
import { growGhillie } from './outfits/ghillie.js';
import { loadScans, scanFactory, scanPlayer, PLAYER_BASE } from './outfits/scans.js';
import { DONOR } from './cast.js';
import { makeRng } from '../core/noise.js';
import { mode } from '../core/mode.js';
/* ctx.humans: every visible person. Parts are baked in tools/blender/human, merged here per character into 2 skinned meshes per LOD (cloth + skin). */
const TOP = 0, LEGS = 1, HEADC = 2, SECOND = 3, WEB = 4, LEATHER = 5, SOLE = 6, HARD = 7, LACE = 8, HAIR = 11;
const MIR = BONES.map((b) => BI[/L$/.test(b.name) && BI[b.name.slice(0, -1) + 'R'] != null ? b.name.slice(0, -1) + 'R' : /R$/.test(b.name) && BI[b.name.slice(0, -1) + 'L'] != null ? b.name.slice(0, -1) + 'L' : b.name]);
const V3 = (x, y, z) => new THREE.Vector3(x, y, z), D45 = V3(.7071, -.7071, 0), A0 = V3(.178, 1.43, -.016);
const onArm = (x, y, z) => (Math.abs(x) - A0.x) * D45.x + (y - A0.y) * D45.y;

export default async function init(ctx) {
  const weapons = await loadWeapons(ctx).catch((e) => { console.warn('weapons failed', e); return null; }); let lib = null, tex = null;
  const all = new Set(); let person = null, hero = null; const friends = {}, own = mode.people?.heroes(ctx); if (!ctx.params?.has('oldpeople')) try { const b = await loadScans(ctx); person = scanFactory(ctx, b); const [s] = await loadScans(ctx, own ? [{ name: own.me[1] }] : PLAYER_BASE); hero = scanPlayer(ctx, s); if (own && ctx.params.has('duo')) { /* the other player may be either of the two, and has wounds of his own */ const [b2] = await loadScans(ctx, [{ name: own.other[1] }]); friends[own.me[0]] = scanPlayer(ctx, s); friends[own.other[0]] = scanPlayer(ctx, b2); } } catch (e) { console.warn('people missing, using the older bodies:', String(e.stack || e).slice(0, 300)); }
  try {
    const t = (f, srgb, rep = false, an = 8) => ctx.assets.texture('human/' + f, { srgb, repeat: rep, aniso: an });
    if (hero) { tex = hero.grow ? { foliage: await ctx.assets.texture('human/foliage.webp', { srgb: true, repeat: false, aniso: 8, max: ctx.settings?.phone ? 1024 : 0 }) } : {}; lib = { parts: {}, outer: null }; } // the older bodies and their 150 MB of textures stay on the server
    else {
      const [l, n0, n1, m0, m1, weave, crumple, camo, check, foliage, hair, sa, sn, sm] = await Promise.all([loadParts(ctx), t('cloth0_normal.jpg'), t('cloth1_normal.jpg'), t('cloth0_mask.jpg'), t('cloth1_mask.jpg'), t('weave.webp', false, true), t('crumple.webp', false, true), t('camo.webp', false, true), t('check.webp', false, true), t('foliage.webp', true), t('hair.webp', false, true), t('skin_albedo.jpg', true), t('skin_normal.jpg'), t('skin_mask.jpg')]);
      lib = l; tex = { n0, n1, m0, m1, weave, crumple, camo, check, foliage, hair, sa, sn, sm }; }
  } catch (e) { console.warn('human assets missing, using stand-ins:', String(e).slice(0, 200)); }
  const make = lib ? factory(ctx, lib, tex, hero) : null;
  const humans = {
    count: COUNT, list: all, playerBody: own ? own.me[1] : PLAYER_BASE[0].name, lib, weaponMaterials: weapons,
    weapon: (k) => weapons?.create(k) || new THREE.Group(),
    /** 0 folded .. 1 deployed bipod legs of any weapon that has them */
    setBipod: (w, k) => w?.userData?.setBipod?.(k),
    create({ role = 'fighter', variant: v = 0, civil = false, kind = null, who = null } = {}) {
      if (person && role !== 'player') { const h = person(v, kind ?? civil); all.add(h); const d = h.dispose; h.dispose = () => { all.delete(h); d(); }; return h; }
      if (make) { const h = make(role, v, friends[who] || undefined); all.add(h); const d = h.dispose; h.dispose = () => { all.delete(h); d(); }; return h; }
      const rig = new Rig(); makeStubMesh(rig, role === 'player' ? 0x5c5a3c : 0x8a7a5c); return { rig, root: rig.root, role, variant: v, height: 1.78, setLod() {}, setQuality() {}, meshes: rig.meshes, gear: {}, headMesh: null, stub: true, dispose() { rig.root.removeFromParent(); }, update() {} };
    },
  };
  ctx.humans = humans;
  // the level of detail follows the size on the screen at the moment of drawing
  humans.preRender = () => { const c = ctx.camera, e = c.matrixWorld.elements, k = (ctx.pipeline?.size.y || innerHeight) / (2 * Math.tan(c.fov * Math.PI / 360)) * (ctx.shed >= 2 ? .75 : 1); for (const h of all) h.pick?.(e[12], e[13], e[14], k); };
  if (ctx.params?.has('lineup')) return Object.assign(humans, await lineup(ctx, humans));
  return humans;
}

function factory(ctx, { parts, outer }, tex, main = null) {
  const cache = new Map(), q = ctx.settings?.quality || 'high'; const row = (c, w) => new THREE.Vector4(c[0], c[1], c[2], w);
  const part = (n, l) => { const p = parts[n]; if (!p) return null; const g = p[Math.min(l, p.length - 1)]; return g && g.I.length ? g : null; };
  /** pouch-like piece sitting on the outfit */
  function mount(B, name, l, top, angDeg, y, { off = 0, roll = 0, scale = 1, flip = false, bones = null, row: r = WEB, sway = 0, tilt = 0 } = {}) {
    const src = part(name, l); if (!src) return; const a = angDeg * Math.PI / 180, p = outer.p(top, a, y, off), n = outer.n(top, a, y); n.y *= .3; n.normalize(); if (tilt) { n.y += tilt; n.normalize(); } const m = surfaceMatrix(p, n, { roll, scale }); if (flip) m.multiply(new THREE.Matrix4().makeRotationZ(Math.PI)); const w = bones || torsoW(y, BI); B.add(src, { matrix: m, bones: w, row: r, sway });
  }
  function cloth(v, l, player) {
    const B = new Builder(), top = v.top === 'rolled' ? 'rolled' : v.top, long = v.top === 'tunic', L0 = l === 0, st = { BI, n: L0 ? 56 : l === 1 ? 24 : 12 }, sp = (pts, o = {}) => { const g = strapPart(outer, top, pts, { ...st, ...o }); B.add(g, { row: o.row ?? WEB, noAtlas: true }); return g; };
    B.add(part(v.top, l), { row: TOP }); if (v.over.includes('vest')) B.add(part('vest', l), { row: SECOND }); st.roof = roofOf(B); if (v.top !== 'rolled' || l < 2) B.add(part(long ? 'collar_band' : v.top === 'jacket' ? 'collar_jacket' : 'collar_shirt', l), { row: TOP });
    if (v.over.includes('sash') || v.gear.includes('sash')) B.add(part('sash', l), { row: SECOND });
    const cut = long ? .80 : v.top === 'jacket' ? .885 : v.top === 'rolled' ? .90 : 9; B.add(part(v.legs, l), { row: LEGS, keep: (x, y) => y < cut });
    if (v.feet === 'boot') for (const mirror of [false, true]) for (const [n, r] of [['boot', LEATHER], ['sole', SOLE], ['laces', LACE]]) { const s = part(n, l); if (s) B.add(s, { row: r, mirror, mir: MIR }); }
    else for (const mirror of [false, true]) B.add(part('sandal', l), { row: LEATHER, mirror, mir: MIR });
    for (const h of v.head) B.add(part(h, l), { row: HEADC, ...(h === 'tail' ? {} : h === 'cap' || h === 'boonie' ? {} : { offset: .0015, fn: h === 'neckscarf' ? (P, N) => { P.x += N.x * .004; P.z += N.z * .004; P.y += .004; } : (P) => { const k = THREE.MathUtils.smoothstep(P.y, 1.56, 1.66); P.x *= 1 + .045 * k; if (P.y > 1.70) P.y = 1.70 + (P.y - 1.70) * .93; } }) });
    const G = new Set(v.gear), hip = [BI.hips, BI.spine, .85, .15], thick = v.over.includes('vest') || v.over.includes('sash') ? .010 : 0;
    if (G.has('belt') || G.has('rig') && !long) { sp([0, 1, 2, 3, 4, 5, 6, 7].map((i) => [i * 45, 1.022]).concat([[360, 1.022]]), { w: .044, t: .0035, off: .004 + thick, bones: hip, row: LEATHER, closed: false, n: L0 ? 44 : l === 1 ? 22 : 12 }); if (L0) { const g = new THREE.TorusGeometry(.022, .0032, 6, 4, Math.PI * 2); g.rotateZ(Math.PI / 4); g.scale(1.15, .95, 1); const p = outer.p(top, 0, 1.022, .011 + thick); g.translate(p.x, p.y, p.z); B.add(fromGeometry(g, { row: HARD, bones: hip }), { row: HARD, noAtlas: true }); } }
    const yb = .985; // things hanging on the belt
    if (G.has('pouches')) { mount(B, 'pouch', l, top, 62, yb, { off: thick, bones: hip }); mount(B, 'pouch', l, top, -128, yb, { off: thick, bones: hip, scale: .92 }); if (v.id % 2) mount(B, 'magpouch', l, top, -58, yb - .02, { off: thick, bones: hip }); }
    if (G.has('canteen')) mount(B, 'canteen', l, top, v.id % 2 ? -98 : 118, yb - .01, { off: .002 + thick, bones: hip });
    if (G.has('rig')) {
      const y0 = 1.175, w = .125, o = .003 + thick; sp([[-115, y0 + .01], [-80, y0], [-40, y0 - .004], [0, y0 - .006], [40, y0 - .004], [80, y0], [115, y0 + .01]], { w, t: .004, off: o, n: L0 ? 36 : 14 }); sp([[115, y0 + .02], [150, y0 + .02], [180, y0 + .02], [210, y0 + .02], [245, y0 + .02]], { w: .036, off: o, n: L0 ? 22 : 8 });
      const four = v.id % 3 !== 1; for (const a of four ? [-48, -17, 17, 48] : [-34, 0, 34]) mount(B, 'magpouch', l, top, a, y0 - .004, { off: o + .003, scale: four ? .93 : 1 }); if (v.id % 2) mount(B, 'pouch', l, top, 88, y0 - .005, { off: o + .003, scale: .85 }); else mount(B, 'pouch', l, top, -86, y0 - .005, { off: o + .003, scale: .85 });
      for (const s of [-1, 1]) sp([[s * 34, y0 + .055], [s * 30, 1.31], V3(s * .104, 1.468, .045), V3(s * .112, 1.490, -.02), V3(s * .100, 1.455, -.105), [180 - s * 18, 1.33], [180 + s * 12, 1.24], [180 + s * 34, y0 + .02]], { w: .036, off: .003 + thick });
    }
    if (G.has('satchel')) { const s = v.id % 2 ? 1 : -1; mount(B, 'satchel', l, top, s * 100, .93, { off: .006 + thick, bones: [BI.hips, BI[s > 0 ? 'thighL' : 'thighR'], .82, .18], sway: .10, tilt: .03 }); sp([[s * 92, 1.02], [s * 55, 1.13], [s * 10, 1.29], [-s * 24, 1.40], V3(-s * .088, 1.480, .035), V3(-s * .096, 1.502, -.02), V3(-s * .100, 1.455, -.105), [180 + s * 12, 1.33], [180 - s * 25, 1.19], [180 - s * 60, 1.08], [180 - s * 82, 1.01]], { w: .042, off: .009 + thick, n: L0 ? 76 : l === 1 ? 32 : 16, sway: .02 }); }
    if (G.has('bando')) { const s = v.id % 2 ? -1 : 1, c = sp([[s * 95, 1.05], [s * 60, 1.10], [s * 18, 1.24], [-s * 12, 1.36], V3(-s * .080, 1.476, .045), V3(-s * .090, 1.498, -.02), V3(-s * .075, 1.450, -.108), [180 + s * 8, 1.32], [180 - s * 30, 1.17], [180 - s * 66, 1.07], [180 - s * 86, 1.045]], { w: .062, t: .004, off: .005 + thick, row: LEATHER, n: L0 ? 72 : l === 1 ? 32 : 16 });
      if (l < 2) { const m = c.curve.length, step = L0 ? .0145 : .030, cg = new THREE.CylinderGeometry(.0058, .0050, .050, L0 ? 6 : 3, 1); let acc = 0; const T = V3(), X = V3(), N = V3(); for (let i = 2; i < m - 2; i++) { const a = c.curve[i], b = c.curve[i + 1], len = a.distanceTo(b); while (acc < len) { const p = a.clone().lerp(b, acc / len); acc += step; T.subVectors(b, a).normalize(); N.set(p.x, 0, p.z - outer.z0); if (p.y > 1.38) N.y = (p.y - 1.38) * 2.2; N.addScaledVector(T, -N.dot(T)).normalize(); X.crossVectors(T, N); const M = new THREE.Matrix4().makeBasis(T, X, N).setPosition(p.addScaledVector(N, .0075)); B.add(fromGeometry(cg.clone().applyMatrix4(M), { row: HARD, bones: torsoW(p.y, BI) }), { row: v.id % 3 ? LEATHER : HARD, noAtlas: true }); } acc -= len; } } }
    if (G.has('bedroll')) { const src = part('bedroll', l), a = Math.PI, p = outer.p(top, a, 1.13, .060); B.add(src, { matrix: new THREE.Matrix4().makeRotationZ(.10).setPosition(p.x, p.y, p.z), bones: torsoW(1.13, BI), row: SECOND }); for (const s of [-1, 1]) sp([[180 - s * 45, 1.09], [s * 75, 1.18], [s * 34, 1.33], V3(s * .086, 1.478, .04), V3(s * .094, 1.500, -.02), V3(s * .085, 1.445, -.11), [180 - s * 24, 1.28], [180 - s * 32, 1.18]], { w: .030, off: .006 + thick, row: LEATHER }); }
    if (G.has('pack')) { const p = outer.p(top, Math.PI, 1.235, .004); B.add(part('pack', l), { matrix: surfaceMatrix(V3(0, 1.235, p.z), V3(0, -.03, -1), { scale: .92 }), bones: [BI.chest, BI.upperChest, .5, .5], row: WEB }); for (const s of [-1, 1]) sp([[180 - s * 42, 1.10], [s * 98, 1.16], [s * 52, 1.26], [s * 34, 1.37], V3(s * .090, 1.480, .035), V3(s * .096, 1.500, -.02), V3(s * .085, 1.450, -.108), [180 - s * 20, 1.38]], { w: .048, t: .006, off: .004 + thick }); }
    if (player) {
      const z = outer.p(top, Math.PI, 1.24).z - .004, M = surfaceMatrix(V3(0, 1.235, z), V3(0, -.05, -1), { scale: .98 }), bw = [BI.chest, BI.upperChest, .5, .5]; B.add(part('ruck', l), { matrix: M, bones: bw, row: WEB }); B.add(part('bedroll', l), { matrix: new THREE.Matrix4().makeRotationZ(.02).setPosition(0, .965, z - .085).multiply(new THREE.Matrix4().makeScale(.98, 1.05, 1.05)), bones: [BI.spine, BI.chest, .35, .65], row: SECOND });
      for (const s of [-1, 1]) { sp([[180 - s * 44, 1.08], [s * 100, 1.13], [s * 56, 1.24], [s * 36, 1.36], V3(s * .092, 1.484, .035), V3(s * .098, 1.504, -.02), V3(s * .088, 1.455, -.110), [180 - s * 22, 1.40]], { w: .056, t: .008, off: .004 }); sp([V3(s * .10, 1.03, z - .06), V3(s * .10, .895, z - .055), V3(s * .10, .885, z - .11), V3(s * .10, .93, z - .155), V3(s * .10, 1.04, z - .15)], { w: .026, bones: [BI.spine, BI.chest, .35, .65], n: L0 ? 24 : 10 }); mount(B, 'magpouch', l, top, s * 60, 1.0, { bones: hip }); }
      mount(B, 'pouch', l, top, -98, .985, { bones: hip }); mount(B, 'canteen', l, top, 100, .985, { bones: hip });
      // whip aerial on the left of the ruck
      const ax = .150, y0 = 1.33, z0 = z - .115, len = .92; if (l < 2) { const c = new THREE.CatmullRomCurve3([V3(ax, y0, z0), V3(ax + .012, y0 + .3, z0 - .012), V3(ax + .040, y0 + .6, z0 - .045), V3(ax + .085, y0 + len, z0 - .115)]), g = new THREE.TubeGeometry(c, L0 ? 22 : 8, .0022, L0 ? 6 : 3); B.add(fromGeometry(g, { row: HARD, bones: bw, sway: (x, y) => Math.max(0, (y - y0) / len) ** 2 * .9 }), { row: HARD, noAtlas: true }); const b = new THREE.CylinderGeometry(.0075, .010, .10, 10); b.translate(ax, y0 + .01, z0); B.add(fromGeometry(b, { row: HARD, bones: bw }), { row: HARD, noAtlas: true }); }
      for (const s of [-1, 1]) if (l < 2) { const M2 = knee(s); B.add(M2, { row: HARD, noAtlas: true }); for (const y of [.545, .455]) sp([V3(s * .040, y, .02), V3(s * .055, y, .072), V3(s * .106, y, .088), V3(s * .160, y, .070), V3(s * .172, y, .0), V3(s * .150, y, -.065), V3(s * .106, y, -.080), V3(s * .055, y, -.060), V3(s * .040, y, .02)], { w: .026, bones: [BI[s > 0 ? 'thighL' : 'thighR'], BI[s > 0 ? 'shinL' : 'shinR'], y > .5 ? .8 : .1, y > .5 ? .2 : .9], n: L0 ? 26 : 12, row: WEB }); }
    }
    const warp = makeWarp(v); B.warp((P, N, b) => warp(P, N, b)); return B;
  }
  /** height of the shoulders under a strap: max y per 1.5 cm cell of what is worn */
  function roofOf(B) { const n = 34, c = .015, t = new Float32Array(n * n).fill(-9); for (let i = 0; i < B.n; i++) { const y = B.P[i * 3 + 1]; if (y < 1.38) continue; const a = Math.floor(B.P[i * 3] / c + n / 2), b = Math.floor(B.P[i * 3 + 2] / c + n / 2); for (let u = 0; u < 2; u++) for (let w = 0; w < 2; w++) { const x = a + u, z = b + w; if (x >= 0 && z >= 0 && x < n && z < n) t[x * n + z] = Math.max(t[x * n + z], y); } } return (x, z) => { const a = Math.round(x / c + n / 2), b = Math.round(z / c + n / 2); return a >= 0 && b >= 0 && a < n && b < n ? t[a * n + b] : -9; }; }
  function knee(s) { const g = new THREE.SphereGeometry(1, 16, 10, 0, Math.PI * 2, 0, 1.15); g.rotateX(Math.PI / 2); g.scale(.060, .078, .036); g.translate(s * .106, .500, .060); return fromGeometry(g, { row: HARD, bones: [BI[s > 0 ? 'shinL' : 'shinR'], BI[s > 0 ? 'thighL' : 'thighR'], .5, .5] }); }
  /** split the lips: triangles that bridge head and jaw at the mouth line go, a dark mouth with a row of teeth sits behind */
  function openMouth(src) {
    if (src.open) return src.open; const o = { P: Array.from(src.P), N: Array.from(src.N), U: Array.from(src.U), J: Array.from(src.J), W: Array.from(src.W), C: Array.from(src.C), I: [], n: src.n }, line = (x) => 1.5999 - 2.2 * x * x * .9, inM = (i) => Math.abs(o.P[i * 3]) < .0262 && Math.abs(o.P[i * 3 + 1] - 1.6) < .012 && o.P[i * 3 + 2] > .080, side = (i) => o.P[i * 3 + 1] - line(o.P[i * 3]);
    // k: jaw share of a vertex on the lower lip, fading into the corners
    const setJ = (i, low) => { const k = low ? Math.round(255 * Math.min(1, Math.max(0, (.0268 - Math.abs(o.P[i * 3])) / .0135)) ** .7) : 0; o.J.splice(i * 4, 4, BI.head, BI.jaw, 0, 0); o.W.splice(i * 4, 4, 255 - k, k, 0, 0); };
    const cut = (a, b, low) => { const t = side(a) / (side(a) - side(b)); for (const [A, m] of [[o.P, 3], [o.N, 3], [o.U, 2], [o.C, 4], [o.J, 4], [o.W, 4]]) for (let k = 0; k < m; k++) A.push(A[a * m + k] + (A[b * m + k] - A[a * m + k]) * (A === o.J || A === o.W ? 0 : t)); const n = o.n++; setJ(n, low); return n; };
    for (let t = 0; t < src.I.length; t += 3) { let q = [src.I[t], src.I[t + 1], src.I[t + 2]]; if (!q.every(inM)) { o.I.push(...q); continue; } const up = q.filter((i) => side(i) >= 0).length; if (up === 0 || up === 3) { o.I.push(...q); continue; }
      const lone = up === 1; while (side(q[0]) >= 0 !== lone || side(q[1]) >= 0 === lone || side(q[2]) >= 0 === lone) q = [q[1], q[2], q[0]]; const [a, b, c] = q, l = !lone, x = cut(a, b, l), y = cut(a, c, l), x2 = cut(a, b, !l), y2 = cut(a, c, !l); o.I.push(a, x, y, x2, b, c, x2, c, y2); }
    for (let i = 0; i < src.n; i++) if (inM(i) && Math.abs(o.P[i * 3 + 1] - 1.6) < .006) setJ(i, side(i) < 0);
    return (src.open = o);
  }
  const bags = []; function mouthBag(l) {
    if (bags[l]) return bags[l]; const o = { P: [], N: [], U: [], J: [], W: [], C: [], I: [], n: 0 }, put = (x, y, z, nx, ny, nz, jaw, tooth, ao) => { o.P.push(x, y, z); const k = Math.hypot(nx, ny, nz) || 1; o.N.push(nx / k, ny / k, nz / k); o.U.push(0, 0); const w = Math.round(jaw * 255); o.J.push(BI.jaw, BI.head, 0, 0); o.W.push(w, 255 - w, 0, 0); o.C.push(96, 0, ao * 255, tooth * 255); return o.n++; }, grid = (nu, nv) => { const b = o.n - nu * nv; for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = b + j * nu + i; o.I.push(a, a + nu, a + 1, a + 1, a + nu, a + nu + 1, a, a + 1, a + nu, a + 1, a + nu + 1, a + nu); } };
    const U = l ? 7 : 13, Q = l ? 5 : 9; for (let j = 0; j < Q; j++) { const v = j / (Q - 1), a = (v - .5) * Math.PI; for (let i = 0; i < U; i++) { const u = i / (U - 1) * 2 - 1, r = Math.sqrt(Math.max(0, 1 - u * u * .92)), x = u * .0262, front = .0945 - .30 * Math.abs(u) ** 2.2 * .026 - 5 * x * x; put(x, 1.600 - Math.sin(a) * .0054 * r, front - Math.cos(a) * .030 * r, 0, -Math.sin(a), 1, j > (Q - 1) / 2 ? 1 : j === (Q - 1) / 2 ? .5 : 0, 0, .25 + .5 * Math.abs(Math.sin(a))); } } grid(U, Q);
    if (!l) for (const [y0, y1, jaw, zo] of [[1.6062, 1.6008, 0, 0], [1.5990, 1.5945, 1, -.0018]]) { const T = 41; for (let j = 0; j < 3; j++) for (let i = 0; i < T; i++) { const u = i / (T - 1) * 2 - 1, x = u * .0205, tp = Math.abs(((u * 5.5) % 1 + 1) % 1 - .5) * 2, gap = tp > .82 ? 1 : 0; put(x, y0 + (y1 - y0) * j / 2, .0905 + zo - x * x * 26 - gap * .0006, u * .6, 0, 1, jaw, gap ? .35 : .85, (gap ? .4 : .8) * (1 - .55 * Math.abs(u))); } grid(T, 3); }
    return (bags[l] = o);
  }
  function skin(v, l) {
    const B = new Builder(), covered = v.head.some((h) => /turban|veil/.test(h)), veil = v.head.includes('veil'), hat = v.head.some((h) => /cap|boonie/.test(h));
    // hidden skin is dropped: scalp and neck under a wrap, everything below the collar
    const keep = veil ? (x, y, z) => z > .015 && y > 1.60 && y < 1.725 : covered ? (x, y, z) => z > .0 && y > 1.535 && y < 1.725 : hat ? (x, y) => y < 1.735 && y > 1.425 : (x, y) => y > 1.425; B.add(l < 2 ? openMouth(part('head', l)) : part('head', l), { keep }); if (l < 2) B.add(mouthBag(l), { row: 12 });
    for (const mirror of [false, true]) B.add(part('eye', Math.min(l, 2)), { mirror, mir: MIR });
    // hair and beard: short shells following the head surface
    const HL = l === 0 ? (q === 'low' ? 3 : 5) : l === 1 ? 2 : 0; const shells = (ch, len, sel, up) => { const src = part('head', 1); for (let k = 0; k < HL; k++) { const t = HL > 1 ? k / (HL - 1) : 1; const b0 = B.n; const s2 = { ...src, C: src.C.slice() }; const I = []; for (let i = 0; i < src.I.length; i += 3) { const m = Math.max(src.C[src.I[i] * 4 + ch], src.C[src.I[i + 1] * 4 + ch], src.C[src.I[i + 2] * 4 + ch]); if (m > 24 && sel(src.P[src.I[i] * 3], src.P[src.I[i] * 3 + 1], src.P[src.I[i] * 3 + 2])) I.push(src.I[i], src.I[i + 1], src.I[i + 2]); } s2.I = I; for (let i = 0; i < src.n; i++) s2.C[i * 4 + 1] = src.C[i * 4 + ch]; B.add(s2, { row: HAIR, aux: t, keep: () => true, fn: (P, N) => { const m = 1; P.addScaledVector(N, .0006 + len * t * m); P.addScaledVector(up, len * t * t * .55); } }); } };
    const S = Math.min(covered ? .011 : 1, { stubble: 0, moustache: .006, beard: .009, full: .017, long: .034 }[v.beard] || 0);
    if (S && l < 2 && !veil) shells(1, S, v.beard === 'moustache' ? (x, y, z) => y > 1.597 && z > .082 && Math.abs(x) < .034 : covered ? (x, y, z) => z > .058 && y > 1.552 : () => true, V3(0, -.8, .35));
    if (!covered && l < 2) shells(3, (hat ? .004 : .010) * (.5 + .8 * v.hairLen), hat ? (x, y) => y < 1.712 : () => true, V3(0, .1, -.6));
    const w = makeWarp(v); B.warp((P, N, b) => w(P, N, b));
    const roll = v.top === 'rolled'; for (const mirror of [false, true]) { B.add(part('hand', l), { mirror, mir: MIR, keep: roll ? null : (x, y, z) => onArm(x, y, z) > (v.top === 'tunic' ? .415 : .447) }); if (v.feet === 'sandal') B.add(part('foot', l), { mirror, mir: MIR }); } return B;
  }
  const depth = {};
  return function create(role, vi, hero = main) {
    const player = role === 'player', v = player ? PLAYER : variant(vi), key = player ? 'player' : v.id, rig = new Rig(); rig.root.name = 'human-' + key;
    if (!cache.has(key)) cache.set(key, {}); const geos = cache.get(key), P = v.pal, blank = [.1, .1, .1];
    const u = { ...(player && hero ? hero.sway : { uSway: { value: new THREE.Vector4() }, uFlut: { value: new THREE.Vector4(.01, 0, 0, 0) } }), uDust: { value: new THREE.Vector4(.30, .225, .140, player ? .34 : .50) }, uWear: { value: new THREE.Vector4(v.fade, v.sweat, v.dirt, 1) }, uA: { value: [] }, uB: { value: [] }, uC: { value: [] }, uTone: { value: new THREE.Vector4(...v.tone) }, uHairC: { value: new THREE.Vector4(...v.hair, 1) }, uHairK: { value: new THREE.Vector4(v.beard === 'stubble' ? .55 : v.beard === 'moustache' ? .42 : .86, .95, 1.4, 15) }, uPaint: { value: new THREE.Vector4(v.paint || 0, 0, 0, 0) } };
    const set = (i, p, scale, rough) => { u.uA.value[i] = row(p.a, p.m); u.uB.value[i] = row(p.b, scale); u.uC.value[i] = row(p.c, rough); }, one = (c) => ({ m: 0, a: c, b: c, c }); for (let i = 0; i < 12; i++) set(i, one(blank), 32, .9);
    set(TOP, P.top, 40, .93); set(LEGS, P.legs, 40, .94); set(HEADC, P.head, 32, .95); set(SECOND, P.second, 30, .95); set(WEB, one(P.web), 22, .92); set(LEATHER, one(P.boots), 60, .70); set(SOLE, one([.035, .032, .028]), 60, .82); set(HARD, one(player ? [.030, .030, .026] : [.20, .125, .045]), 60, player ? .55 : .42); set(LACE, one(P.boots.map((c) => c * 1.25 + .02)), 60, .92);
    const mats = { cloth: tex.n0 ? clothMaterial(tex, u) : aerialMaterial(u), skin: tex.sa ? skinMaterial(tex, u) : null, leaf: player && (!hero || hero.grow) ? foliageMaterial(tex, u) : null }, dm = { cloth: depthMaterial(tex, u, 'cloth'), skin: depthMaterial(tex, u, 'skin'), leaf: player && (!hero || hero.grow) ? depthMaterial(tex, u, 'leaf') : null };
    const lods = [null, null, null]; let cur = -1, leafMesh = null, tris = [0, 0, 0];
    const mk = (geo, kind, l) => { const m = new THREE.SkinnedMesh(geo, mats[kind]); m.name = `${key}-${kind}${l}`; m.castShadow = m.receiveShadow = true; m.frustumCulled = true; m.customDepthMaterial = dm[kind]; rig.root.add(m); m.bind(rig.skeleton, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(V3(0, .9, 0), 1.7); m.computeBoundingSphere = () => {}; rig.meshes.push(m); m.visible = false; tris[l] += geo.index.count / 3; return m; };
    const ensure = (l) => { if (lods[l]) return lods[l]; if (player && hero) return (lods[l] = heroParts(l)); let g = geos[l]; if (!g) { const cb = cloth(v, l, player); g = geos[l] = { cloth: cb.build(), skin: skin(v, l).build() }; if (player) g.leaf = ghillie(cb, l).build(); } const r = [mk(g.cloth, 'cloth', l), mk(g.skin, 'skin', l)]; if (g.leaf) { leafMesh = mk(g.leaf, 'leaf', l); r.push(leafMesh); } lods[l] = r; return r; };
    function heroParts(l) {
      const r = hero.make(rig, l); for (const m of r) { rig.meshes.push(m); m.visible = false; } if (!hero.grow) return r; const n = [q === 'low' ? 2000 : q === 'medium' ? 3200 : 4300, 1400, 400][l]; let g = geos[l];
      if (!g) { const G = growGhillie(hero.host(l), hero.grow, 5, n), A = new Builder(), bw = [BI.chest, BI.upperChest, .5, .5], ax = .135, y0 = 1.36, z0 = -.235, len = .92; if (l < 2) { const c = new THREE.CatmullRomCurve3([V3(ax, y0, z0), V3(ax + .012, y0 + .3, z0 - .012), V3(ax + .040, y0 + .6, z0 - .045), V3(ax + .085, y0 + len, z0 - .115)]); A.add(fromGeometry(new THREE.TubeGeometry(c, l ? 8 : 22, q === 'high' ? .0022 : .0036, l ? 3 : 6), { row: HARD, bones: bw, sway: (x, y) => Math.max(0, (y - y0) / len) ** 2 * .9 }), { row: HARD, noAtlas: true }); const b = new THREE.CylinderGeometry(.0075, .010, .14, 10); b.translate(ax, y0 - .02, z0); A.add(fromGeometry(b, { row: HARD, bones: bw }), { row: HARD, noAtlas: true }); } g = geos[l] = { leaf: new Builder().add(G, {}).build(), aerial: l < 2 ? A.build() : null }; }
      leafMesh = mk(g.leaf, 'leaf', l); r.push(leafMesh); if (g.aerial) r.push(mk(g.aerial, 'cloth', l)); return r;
    }
    function ghillie(cb, l) { const B = new Builder(), reg = (p, r) => { const y = p.y, ax = Math.abs(p.x); if (r === HARD || r === SOLE || r === LEATHER || r === LACE || r === LEGS) return 0; if (r === HEADC) return y > 1.50 ? (p.z > .05 && y < 1.60 ? .5 : 2.0) : .4; if (r === TOP) { const arm = onArm(p.x, y, p.z); if (ax > .16) return arm < .27 ? 1.15 * (1 - Math.max(0, arm - .15) / .12) : 0; return p.z < .02 ? (y > 1.36 ? 1.2 : 0) : (y > 1.37 ? .9 : 0); } if (r === WEB) return p.z < -.16 && y > 1.33 ? 1.35 * Math.min(1, (y - 1.33) / .08) : 0; return 0; }; const n = [q === 'low' ? 3000 : q === 'medium' ? 5200 : 7500, 2200, 600][l]; return B.add(growGhillie(cb, reg, 5, n), {}); }
    rig.root.scale.setScalar(v.scale);
    const h = {
      rig, root: rig.root, role, variant: player ? 0 : v.id, spec: v, height: 1.78 * v.scale, meshes: rig.meshes, materials: mats, uniforms: u, gear: { top: v.top, items: v.gear, head: v.head }, tris,
      get headMesh() { return ensure(Math.max(0, cur))[1]; }, get lod() { return cur; },
      setLod(l) { l = Math.max(0, Math.min(2, l | 0)); if (l === cur) return; const next = ensure(l); if (cur >= 0) for (const m of lods[cur]) m.visible = false; for (const m of next) m.visible = true; cur = l; },
      setQuality(k) { if (player && leafMesh) leafMesh.castShadow = k !== 'low'; },
      update, dispose() { rig.root.removeFromParent(); for (const k of ['cloth', 'skin', 'leaf']) { mats[k]?.dispose(); dm[k]?.dispose(); } rig.skeleton.dispose(); },
    };
    // one damped spring in world space drives every loose edge
    const x = V3(), xv = V3(), f = V3(), inv = new THREE.Quaternion(), prev = V3(), acc = V3(), w = V3(); let t = (typeof key === 'number' ? key : 40) * 1.7, first = true, wx = 0;
    function update(dt, s = {}) {
      if (!(dt > 0)) return; dt = Math.min(dt, .05); t += dt; const wind = s.wind?.isVector3 ? s.wind : ctx.wind?.vec, vel = s.vel; w.set(0, 0, 0); if (wind) w.copy(wind); if (vel) { w.sub(vel); if (first) prev.copy(vel); acc.subVectors(vel, prev).divideScalar(dt).clampLength(0, 30); prev.copy(vel); } else acc.set(0, 0, 0); first = false;
      f.copy(w).multiplyScalar(.0165 * (1 + .35 * Math.sin(t * 1.9) + .2 * Math.sin(t * 4.3 + 1))); f.addScaledVector(acc, -.0035); const k = 62, c = 6.5; xv.addScaledVector(x, -k * dt).addScaledVector(f, k * dt).multiplyScalar(Math.exp(-c * dt)); x.addScaledVector(xv, dt).clampLength(0, player ? .16 : .22);
      rig.root.getWorldQuaternion(inv).invert(); acc.copy(x).applyQuaternion(inv); u.uSway.value.set(acc.x, acc.y, acc.z, 0); const sp = w.length(); wx += dt * (2.2 + sp * .9); u.uFlut.value.set(Math.min(.022, .0018 * sp + .0012), 0, 0, wx % 6283.185);
    }
    for (const l of player ? [0] : [2, 1, 0]) ensure(l); h.setLod(player ? 0 : 1); return h;
  };
}

/** ?lineup=1: everybody in a row for inspection. ?pose=a keeps the A pose. */
async function lineup(ctx, humans) {
  const g = new THREE.Group(); g.name = 'lineup'; ctx.scene.add(g); let H = () => 0; try { const m = await import('../world/height.js'); H = m.heightAt; } catch {} const list = [], apose = ctx.params.get('pose') === 'a';
  const relax = (r, k) => { if (apose) return; const R = makeRng(k + 3), b = r.bones; for (const s of ['L', 'R']) { const e = s === 'L' ? 1 : -1; b['upperArm' + s].rotation.set(R.range(-.12, .08), 0, -e * R.range(.55, .64)); b['foreArm' + s].rotation.set(-R.range(.12, .35), -e * .15, -e * .02); for (const f of ['index', 'middle', 'ring', 'pinky']) for (const n of [1, 2, 3]) b[f + n + s].rotation.set(0, 0, -e * R.range(.18, .36)); b['thigh' + s].rotation.z = e * .03; b['shin' + s].rotation.x = .04; b['foot' + s].rotation.z = -e * .03; } b.head.rotation.set(R.range(-.05, .05), R.range(-.2, .2), 0); b.hips.rotation.y = R.range(-.1, .1); };
  const who = ctx.params.get('who')?.split(',').map(Number); for (let i = -1; i < COUNT; i++) { if (who && !who.includes(i)) { list.push(null); continue; } const h = humans.create(i < 0 ? { role: 'player' } : { role: 'fighter', variant: i }); const r = i < 0 ? 0 : Math.floor(i / 16), k = i < 0 ? 0 : i % 16, x = i < 0 ? -8.6 : -7.2 + k * .95, z = 26 - r * 2.2; h.root.position.set(x, H(x, z), z); h.setLod(0); relax(h.rig, i + 1); g.add(h.root); list.push(h); }
  ctx.lineup = list; return { update(dt) { for (const h of list) h?.update(dt, { wind: ctx.wind.vec }); } };
}
