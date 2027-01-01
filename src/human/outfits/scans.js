import * as THREE from 'three';
import { Rig } from '../rig.js';
import { packTexture } from '../../trucks/texpack.js';
import { assetUrl } from '../../core/assets.js';
import { makeRng } from '../../core/noise.js';
import { SHADOW_LAYER0 } from '../../world/shadows.js';
import { mode } from '../../core/mode.js';
import { castOf, DONOR } from '../cast.js';
const OWN = mode.people, SH = OWN?.shader;   // a mode may bring other bodies (modes/zombies/people.js)
/* Realistic people. Each base (public/assets/human/<name>.glb + _c/_n/_m textures) is one skinned mesh in skeleton.json's rest pose, built by tools/blender/scan.
   lod0 is textured (38k), lod1/2 are welded meshes with vertex colours (alpha = region code). lods.dat adds cheaper index lists over the same vertices: 16k textured,
   4.5k coloured, and two shadow casters (4k, 1k). The level drawn follows the size on the screen (pick), not a fixed distance. Region masks let one base be re-dyed. */
const U = new URLSearchParams(typeof location === 'undefined' ? '' : location.search);
/** What the choice of bodies hangs on: with friends the room, mode and map, which all of them know; alone the seed, or chance. */
export const castWord = (ctx) => (U.get('duo') ? `${U.get('duo').slice(0, 6).toUpperCase()}/${ctx.settings?.map || U.get('map') || ''}` : U.get('seed') || String(Date.now()));
export const castSmall = (ctx) => !!ctx.settings.phone || ctx.settings.quality === 'low' || U.has('duo');
/** The bodies of this match: fighters and the people of the town (human/cast.js); a mode may bring its own. Afterwards bases.town says how many of them, at the end of the list, live in the town. */
export function bodies(ctx) { if (OWN) { const l = OWN.cast(ctx, castWord(ctx), castSmall(ctx)).map((name) => ({ name })); l.town = 0; return l; } const c = U.get('cast') ? { fighters: [DONOR, ...U.get('cast').split(',').filter((n) => n !== DONOR)], town: U.get('cast').split(',') } : castOf(castWord(ctx), castSmall(ctx)), l = [...new Set([...c.fighters, ...c.town])].map((name) => ({ name })); l.fighters = c.fighters; l.people = c.town; return l; }
export const PLAYER_BASE = [{ name: 'sniper' }];
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false });
/** Show an object to the shadow cascades a..b only: neither the camera nor the other cascades draw it. */
const castOnly = (m, a, b = a) => { m.castShadow = true; m.receiveShadow = false; m.layers.disableAll(); for (let i = a; i <= b; i++) m.layers.enable(SHADOW_LAYER0 + i); return m; };
let loose = null; // how freely each vertex moves, see tools/blender/scan/loose.py
const unzip = async (f) => { const r = await fetch(assetUrl(f)); if (!r.ok) throw new Error(f + ' ' + r.status); const u = new Uint8Array(await r.arrayBuffer()), raw = u[0] === 0x1f && u[1] === 0x8b ? await new Response(new Blob([u]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : u.buffer, n = new DataView(raw).getUint32(0, true); return [JSON.parse(new TextDecoder().decode(new Uint8Array(raw, 4, n))), raw, 4 + n]; };
async function loadLoose() { const [h, raw, at0] = await unzip('human/' + 'loose.dat'), o = {}; let at = at0; for (const k in h) o[k] = h[k].map((n) => { const a = new Uint8Array(raw, at, n * 2), q = new Uint8Array(n * 4); at += n * 2; for (let i = 0; i < n; i++) { q[i * 4] = a[i * 2]; q[i * 4 + 1] = a[i * 2 + 1]; } return q; }); return o; }
let lists = null; // index lists, see tools/blender/scan/lods.mjs
async function loadLists() { const [h, raw, at0] = await unzip('human/' + 'lods.dat'), o = {}; for (const k in h) o[k] = h[k].map(([c, at]) => new Uint16Array(raw, at0 + at * 2, c)); return o; }
const relist = (g, ix) => { const o = new THREE.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(new THREE.BufferAttribute(ix, 1)); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; };
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// dye = [r,g,b (linear), strength]; skin = rgb multiplier
const DYES = [[.30, .235, .150], [.215, .195, .120], [.150, .150, .085], [.245, .175, .105], [.34, .30, .225], [.130, .115, .080], [.20, .165, .125], [.265, .245, .185], [.175, .130, .080], [.120, .135, .095]];
// people of the town: washed white, sky blue, saffron, brick, sage, sand, wine
const PALE = [[.46, .43, .37], [.37, .315, .225], [.235, .21, .175], [.175, .20, .235], [.41, .37, .30]];
const BRIGHT = [[.47, .44, .385], [.165, .215, .275], [.36, .265, .135], [.26, .130, .090], [.205, .240, .175], [.41, .345, .245], [.185, .095, .090], [.52, .50, .455], [.125, .185, .200], [.30, .27, .22]];
const SKINS = [[1.0, .98, .93], [.82, .76, .69], [.66, .58, .50], [.92, .87, .80], [.74, .67, .58], [.54, .46, .39]];
const FRAG_PARS = SH?.pars || /* glsl */`
uniform vec4 uTop, uLeg, uScarf; uniform vec3 uSkinT; uniform vec2 uDusty; uniform float uChar, uGore; uniform vec4 uWound[4]; varying vec3 vRestP; float gRgn, gSkin, gRough;
vec3 lrDye(vec3 c, vec4 d, float k) { float l = dot(c, vec3(.30, .59, .11)); vec3 t = mix(vec3(dot(d.rgb, vec3(.30, .59, .11))), d.rgb, .72); float q = l / .150; q = q < .9 ? q : .9 + .42 * (1. - exp(-(q - .9) / .42)); return mix(c, t * q * mix(vec3(1.), c / max(l, 1e-3), .38), d.a * k); } /* folds keep their light and dark, nothing burns out */
vec3 lrPerson(vec3 c, float scarf, float top, float leg, float skin) {
  c = lrDye(c, uTop, top); c = lrDye(c, uLeg, leg); c = lrDye(c, uScarf, scarf); vec3 s = c * vec3(.98, 1.05, .95); s.g = max(s.g, s.r * .50); s.b = max(s.b, s.r * .30); s.r = min(s.r, s.g * 1.95); s *= uSkinT; c = mix(c, s, skin);
  float d = uDusty.x * smoothstep(.75, .02, vRestP.y) * (1. - skin); c = mix(c, vec3(.36, .27, .175) * (.55 + dot(c, vec3(1.6))), d); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * (gl_FrontFacing ? .30 : .02), uChar);
  float bn = sin(dot(vRestP, vec3(61., 23., 47.))) * sin(dot(vRestP, vec3(-37., 71., 29.))) + .5 * sin(dot(vRestP, vec3(131., -97., 113.))); float bl = 0.;
  for (int i = 0; i < 4; i++) if (uWound[i].w > .001) { vec3 e = vRestP - uWound[i].xyz; e.y *= e.y < 0. ? .62 : 1.15; bl = max(bl, 1. - smoothstep(.62, 1., length(e) / uWound[i].w + bn * .13)); }
  if (uGore > 0.) bl = max(bl, gl_FrontFacing ? smoothstep(.15, .75, bn + uGore - .55) * .92 : 1.); return mix(c, vec3(.105, .009, .007) * (gl_FrontFacing ? .75 + dot(c, vec3(.9)) : .8 + .5 * bn), bl * .94); }
`;
function material(tex, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, side: THREE.DoubleSide, ...(tex ? { map: tex.c, normalMap: tex.n } : { vertexColors: true }) }); m.name = tex ? 'person' : 'personFar'; if (tex) m.normalScale.set(1.1, 1.1);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); if (tex) s.uniforms.tMask = { value: tex.m };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>' + (SH?.vertex || '\nvarying vec3 vRestP; attribute vec4 aLoose; uniform vec4 uSway, uFlut;')).replace('#include <begin_vertex>', '#include <begin_vertex>' + (SH?.begin || '\nvRestP = position;'))
      // loose cloth: hems, scarf ends and sleeves follow the spring in uSway (never further than 18 cm) and ripple in the wind
      .replace('#include <skinning_vertex>', `#include <skinning_vertex>
${SH?.skinned ? '#ifdef USE_SKINNING\n' : ''}{ vec3 sw = uSway.xyz; float sl = length(sw); if (sl > .18) sw *= .18 / sl; float rip = .6 * sin(dot(position, vec3(23., 31., 19.)) + uFlut.w) + .4 * sin(dot(position, vec3(-41., 17., 37.)) + uFlut.w * 1.7);
  transformed += sw * aLoose.x * (1. + .3 * rip) + objectNormal * (rip * min(uFlut.x, .025) * aLoose.y); }${SH?.skinned ? '\n#endif' : ''}`);
    if (!tex) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;');
    const pars = (tex ? 'uniform sampler2D tMask;\n' : '') + FRAG_PARS;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + pars); if (SH) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>' + SH.clip).replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>' + SH.glow);
    if (tex) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 k = texture2D(tMask, vMapUv).rgb; float scarf = smoothstep(.2, .35, k.g) * (1. - smoothstep(.65, .8, k.g)), top = smoothstep(.65, .8, k.g), leg = smoothstep(.65, .8, k.b); gSkin = smoothstep(.2, .35, k.b) * (1. - leg); gRough = k.r; diffuseColor.rgb = lrPerson(diffuseColor.rgb, scarf, top, leg, gSkin); }`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = [^;]+;/, 'vec3 mapN; mapN.xy = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));'));
    else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `{ vec3 c = vColor.rgb; c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); float a = vColor.a * 4.; float skin = 1. - step(.5, abs(a - 1.)), scarf = 1. - step(.5, abs(a - 2.)), leg = 1. - step(.5, abs(a - 3.)), top = step(3.5, a); gSkin = skin; gRough = .72; diffuseColor.rgb = lrPerson(c, scarf, top, leg, skin); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', `float roughnessFactor = clamp(${SH?.rough || 'mix(.62 + .38 * gRough, .50 + .22 * gRough, gSkin)'}, .05, 1.);`)
      .replace('#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= 1.28; ' + (SH?.spec || 'reflectedLight.directSpecular *= mix(.28, .7, gSkin); reflectedLight.indirectSpecular *= mix(.5, 1., gSkin); // woven cloth has no silver rim against the sun; sunlit sand all around throws light up into shaded cloth and faces'))
      .replace('#include <lights_physical_pars_fragment>', () => { const a = THREE.ShaderChunk.lights_physical_pars_fragment, i = a.indexOf('void RE_Direct_Physical'); return a.slice(0, i) + a.slice(i).replace(/vec3 irradiance = dotNL \* directLight\.color;/, 'float wNL = dot(geometryNormal, directLight.direction); vec3 wr = vec3(.09, .050, .036) * gSkin; vec3 irradiance = mix(vec3(dotNL), saturate((vec3(wNL) + wr) / ((1. + wr) * (1. + wr * .6))), gSkin) * directLight.color;'); });
  };
  m.customProgramCacheKey = () => (SH?.key || 'lr-person-8') + (tex ? 't' : 'v'); return m;
}
export async function loadScans(ctx, list = bodies(ctx)) {
  const q = ctx.settings.quality, out = []; const [c, n, k] = ctx.settings.phone ? (q === 'low' ? [768, 512, 256] : [1024, 768, 512]) : q === 'high' ? [0, 0, 0] : q === 'medium' ? [0, 1024, 512] : [1024, 512, 512];
  lists ||= await loadLists(); loose ||= await loadLoose(); for (const b of list) {
    const g = await ctx.assets.glb('human/' + b.name + '.glb'), geo = [0, 1, 2].map((l) => { const s = g.scene.getObjectByName('lod' + l), e = s.geometry; e.boundingSphere = new THREE.Sphere(V3(0, .9, 0), 1.7); e.boundingBox = new THREE.Box3(V3(-1, 0, -1), V3(1, 1.9, 1)); e.setAttribute('aLoose', new THREE.BufferAttribute(loose[b.name][l], 4, true)); OWN?.geometry(e, s.skeleton.bones); return e; });
    const P = (f, mode, srgb, max) => packTexture(ctx.renderer, assetUrl('human/' + b.name + f), { mode, srgb, max, fallbackMax: ctx.settings.phone ? 512 : Math.min(max || 1024, 1024), aniso: q === 'low' ? 2 : 6 });
    const L = lists[b.name], draw = [geo[0], relist(geo[0], L[0]), relist(geo[1], L[3]), geo[2]], cast = [relist(geo[0], L[1]), relist(geo[0], L[2])];
    out.push({ ...b, geo, draw, cast, tex: { c: await P('_c.webp', 'bc1', true, c), n: await P('_n.webp', 'bc5', false, n), m: await P('_m.webp', 'bc1', false, k) } });
  }
  const of = (l) => l?.map((n) => out.find((b) => b.name === n)); out.fighters = of(list.fighters) || out; out.people = of(list.people) || out; return out;
}
const swayUniforms = () => ({ uSway: { value: new THREE.Vector4() }, uFlut: { value: new THREE.Vector4(.002, 0, 0, 0) } });
/** One damped spring in world space pulls every loose edge: wind against the body's own speed, and the kick of starting and stopping. */
function spring(ctx, u, t) {
  const x = V3(), v = V3(), f = V3(), w = V3(), p = V3(), a = V3(), q = new THREE.Quaternion(); let first = true, ph = t;
  return (dt, s, root) => { if (!(dt > 0)) return; dt = Math.min(dt, .05); t += dt; const wind = s?.wind?.isVector3 ? s.wind : ctx.wind?.vec, vel = s?.vel; w.set(0, 0, 0); if (wind) w.copy(wind); a.set(0, 0, 0); if (vel) { w.sub(vel); if (!first) a.subVectors(vel, p).divideScalar(dt).clampLength(0, 30); p.copy(vel); first = false; }
    f.copy(w).multiplyScalar(.017 * (1 + .35 * Math.sin(t * 1.9) + .2 * Math.sin(t * 4.3 + 1))).addScaledVector(a, -.0045); v.addScaledVector(x, -55 * dt).addScaledVector(f, 55 * dt).multiplyScalar(Math.exp(-5.5 * dt)); x.addScaledVector(v, dt).clampLength(0, .17);
    root.getWorldQuaternion(q).invert(); a.copy(x).applyQuaternion(q); u.uSway.value.set(a.x, a.y, a.z, 0); const sp = w.length(); ph += dt * (2.2 + sp * .9); u.uFlut.value.set(Math.min(.022, .0018 * sp + .0012), 0, 0, ph % 6283.185); };
}
export function scanFactory(ctx, bases) {
  return function create(variant = 0, kind = false) {   // kind: true = one of the town's people, a name = that body
    const civil = kind === true, set = civil ? bases.people : bases.fighters, base = bases.find((b) => b.name === kind) || set[variant % set.length], turn = Math.floor(variant / set.length), R = makeRng(977 + variant * 131), pick = (a) => a[Math.floor(R() * a.length)], scale = .965 + R() * .075;
    const dye = (k, set = civil ? BRIGHT : DYES) => { const c = pick(set); return new THREE.Vector4(c[0] * (.85 + .3 * R()), c[1] * (.85 + .3 * R()), c[2] * (.85 + .3 * R()), k); };
    const own = turn === 0; // the first of each base keeps the clothes it came with
    const u = { ...(OWN ? OWN.outfit(base, R, pick) : { uTop: { value: dye(own ? 0 : .80) }, uLeg: { value: dye(own ? 0 : .85, civil ? PALE : DYES) }, uScarf: { value: dye(own ? 0 : .9) }, uSkinT: { value: V3(...(own ? SKINS[0] : pick(SKINS))) }, uDusty: { value: new THREE.Vector2(.35 + .35 * R(), 0) } }), uChar: { value: 0 }, uGore: { value: 0 }, uWound: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, ...swayUniforms() }, sway = spring(ctx, u, variant * 1.7);
    const rig = new Rig(), near = material(base.tex, u), far = material(null, u), tris = base.draw.map((g) => g.index.count / 3), sphere = new THREE.Sphere(V3(0, .9, 0), 1.7); rig.root.name = 'person-' + variant; let cur = -1, want = 1;
    const mk = (g, m, n) => { const s = new THREE.SkinnedMesh(g, m); s.name = `person${variant}-${n}`; s.castShadow = false; s.receiveShadow = true; rig.root.add(s); s.bind(rig.skeleton, new THREE.Matrix4()); s.boundingSphere = sphere; s.computeBoundingSphere = () => {}; return s; };
    const A = mk(base.draw[1], near, 'near'), B = mk(base.draw[2], far, 'far'); rig.meshes.push(A, B); const last = ctx.settings.shadowCascades - 1; castOnly(mk(base.cast[0], SHADOW_ONLY, 'castNear'), 0); castOnly(mk(base.cast[1], SHADOW_ONLY, 'castFar'), 1, last);
    rig.root.scale.setScalar(scale); const hips = rig.bones.hips, low = ctx.settings.quality === 'low';
    /** exact level: 0 38k, 1 16k (textured), 2 4.5k, 3 2.4k (coloured) */
    const show = (l) => { if (l === cur) return; cur = l; const m = l < 2 ? A : B; m.geometry = base.draw[l]; A.visible = l < 2; B.visible = l > 1; };
    const MIN = low ? [760, 120, 44] : [520, 84, 34];
    const h = { rig, root: rig.root, role: 'fighter', variant, kind: base.name, pieceMaterial: (limb) => material(base.tex, { ...u, uCutB: { value: new THREE.Vector4(u.uCutB.value.x, limb, 1, 0) } }), spec: { id: variant, scale, base: base.name }, height: 1.78 * scale, meshes: rig.meshes, materials: { near, far }, uniforms: u, gear: {}, tris, draw: base.draw, scan: true, auto: true, show,
      get headMesh() { return cur >= 0 && cur < 2 ? A : B; }, get lod() { return want; }, get level() { return cur; },
      setLod(l) { want = Math.max(0, Math.min(2, l | 0)); if (cur < 0 || !h.auto) show([1, 2, 3][want]); }, setQuality() {}, driver: null,
      /** loose cloth: driver(dt, state, uSway, uFlut) replaces the simple spring */
      update(dt, s) { if (cur > 2 || cur < 0) return; if (h.driver) h.driver(dt, s, u.uSway.value, u.uFlut.value); else sway(dt, s, rig.root); },
      /** k = pixels per metre at one metre distance */
      pick(x, y, z, k) { if (!h.auto) return; const e = hips.matrixWorld.elements, px = 1.8 * k / Math.max(.3, Math.hypot(e[12] - x, e[13] - y, e[14] - z)); let l = 0; if (cur === 9) cur = -1; while (l < 3 && px < MIN[l] * (cur === l ? .9 : cur === l + 1 ? 1.06 : 1)) l++; show(l); for (const c of rig.root.children) if (c.userData.isWeapon) { c.userData.setLod(px > (low ? 420 : 300) ? 0 : px > 60 ? 1 : px > 9 ? 2 : 3); } if (px < 2.2) { A.visible = B.visible = false; cur = 9; } },
      dispose() { rig.root.removeFromParent(); near.dispose(); far.dispose(); rig.skeleton.dispose(); } };
    h.setLod(1); return h;
  };
}

/** The player: the sniper body with the (better articulated) gloved hands of man3 let into the cuffs. Returns make(rig) -> meshes, plus the host surface the ghillie suit is sewn to. */
export function scanPlayer(ctx, body, donor) {
  if (!donor) return plainPlayer(ctx, body);
  const D = .70710678, on = (x, y) => (Math.abs(x) - .178) * D - (y - 1.43) * D, CUT = .515, IN = .500;
  const filter = (g, keep) => { const P = g.attributes.position, I = g.index.array, out = []; for (let i = 0; i < I.length; i += 3) { let k = 0; for (let j = 0; j < 3; j++) { const a = I[i + j]; if (keep(P.getX(a), P.getY(a), P.getZ(a))) k++; } if (k === 3) out.push(I[i], I[i + 1], I[i + 2]); } const o = new THREE.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(g.attributes.position.count > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1)); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; };
  const isArm = (x, y) => Math.abs(x) > .44 && y < 1.2, noHand = (x, y) => !(isArm(x, y) && on(x, y) > CUT), handOnly = (x, y) => isArm(x, y) && on(x, y) > IN;
  const g0 = filter(body.geo[0], noHand), g1 = filter(body.cast[0], noHand), g2 = filter(body.cast[1], noHand), h0 = filter(donor.geo[0], handOnly), hp = h0.attributes.position.clone(), h1 = filter(donor.cast[0], handOnly);
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), a = on(x, y); if (!isArm(x, y)) continue; const k = THREE.MathUtils.lerp(.76, 1, THREE.MathUtils.smoothstep(a, .47, .565)), s = Math.sign(x), p = (Math.abs(x) - .178) * D + (y - 1.43) * D, q = p * k, cz = .012; hp.setXYZ(i, s * (.178 + (a + q) * D), 1.43 + (q - a) * D, cz + (z - cz) * k); }
  h0.setAttribute('position', hp);
  const sway = swayUniforms(), u = (d) => ({ ...sway, uTop: { value: new THREE.Vector4(0, 0, 0, 0) }, uLeg: { value: new THREE.Vector4(0, 0, 0, 0) }, uScarf: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkinT: { value: V3(.98, .95, .90) }, uDusty: { value: new THREE.Vector2(d, 0) }, uChar: { value: 0 }, uGore: { value: 0 }, uWound: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) } });
  const near = material(body.tex, u(.42)), hands = material(donor.tex, u(.1)), far = material(null, u(.42)), S = new THREE.Sphere(V3(0, .9, 0), 1.7);
  const make = (rig, l) => {
    const mk = (g, m, cast, recv, n) => { const s = new THREE.SkinnedMesh(g, m); s.name = 'player-' + n + l; s.castShadow = cast; s.receiveShadow = recv; rig.root.add(s); s.bind(rig.skeleton, new THREE.Matrix4()); s.boundingSphere = S.clone(); s.computeBoundingSphere = () => {}; return s; };
    if (l) return [mk(body.geo[l], far, true, true, 'body')];
    return [mk(g0, near, false, true, 'body'), mk(h0, hands, false, true, 'hands'), castOnly(mk(g1, SHADOW_ONLY, true, false, 'shade'), 0), castOnly(mk(h1, SHADOW_ONLY, true, false, 'shadeh'), 0), castOnly(mk(g2, SHADOW_ONLY, true, false, 'shade2'), 1)];
  };
  /** ghillie host: 0 = nothing grows here */
  const grow = (p) => { const y = p.y, ax = Math.abs(p.x);
    if (y > 1.52 && ax < .17) return y > 1.695 ? 1.7 : p.z < .0 ? 2.0 : 0;
    if (p.z < -.165) return 1.25 * THREE.MathUtils.smoothstep(y, 1.35, 1.42);
    if (ax > .16) { const a = on(p.x, y); return a < .19 && y > 1.1 ? 1.15 * (1 - Math.max(0, a - .05) / .14) : 0; }
    return p.z < .02 ? (y > 1.38 ? 1.2 : 0) : y > 1.43 ? .7 : 0; };
  const host = (l) => { const g = body.geo[Math.min(l, 1)], n = g.attributes.normal, w = g.attributes.skinWeight, c = g.attributes.position.count, N = new Float32Array(c * 3); for (let i = 0; i < c; i++) { N[i * 3] = n.getX(i); N[i * 3 + 1] = n.getY(i); N[i * 3 + 2] = n.getZ(i); } const W = new Uint8Array(c * 4), J = new Uint8Array(c * 4), si = g.attributes.skinIndex; for (let i = 0; i < c; i++) for (let k = 0; k < 4; k++) { W[i * 4 + k] = Math.round(w.getComponent(i, k) * 255); J[i * 4 + k] = si.getComponent(i, k); } const P = new Float32Array(c * 3), gp = g.attributes.position; for (let i = 0; i < c; i++) { P[i * 3] = gp.getX(i); P[i * 3 + 1] = gp.getY(i); P[i * 3 + 2] = gp.getZ(i); } return { P, N, J, W, C: new Uint8Array(c * 4), I: g.index.array, n: c }; };
  return { make, host, grow, sway, materials: { near, hands, far }, dispose() { near.dispose(); hands.dispose(); far.dispose(); } };
}
/** A player's body that needs nothing let in or grown on. */
function plainPlayer(ctx, body) {
  const u = { ...swayUniforms(), uTop: { value: new THREE.Vector4(0, 0, 0, 0) }, uLeg: { value: new THREE.Vector4(0, 0, 0, 0) }, uScarf: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkinT: { value: V3(1, 1, 1) }, uDusty: { value: new THREE.Vector2(.3, 0) }, uChar: { value: 0 }, uGore: { value: 0 }, uWound: { value: [0, 1, 2, 3].map(() => new THREE.Vector4(0, 0, 0, 0)) }, ...OWN?.heroUniforms() };
  const near = material(body.tex, u), far = material(null, u), S = new THREE.Sphere(V3(0, .9, 0), 1.7);
  const make = (rig, l) => {
    const mk = (g, m, cast, recv, n) => { const s = new THREE.SkinnedMesh(g, m); s.name = 'player-' + n + l; s.castShadow = cast; s.receiveShadow = recv; rig.root.add(s); s.bind(rig.skeleton, new THREE.Matrix4()); s.boundingSphere = S.clone(); s.computeBoundingSphere = () => {}; return s; };
    if (l) return [mk(body.geo[l], far, true, true, 'body')];
    return [mk(body.geo[0], near, false, true, 'body'), castOnly(mk(body.cast[0], SHADOW_ONLY, true, false, 'shade'), 0), castOnly(mk(body.cast[1], SHADOW_ONLY, true, false, 'shade2'), 1)];
  };
  return { make, sway: { uSway: u.uSway, uFlut: u.uFlut }, uniforms: u, materials: { near, far }, dispose() { near.dispose(); far.dispose(); } };
}
