import * as THREE from 'three';
import { Rig } from '../rig.js';
import { packTexture } from '../../trucks/texpack.js';
import { assetUrl } from '../../core/assets.js';
import { makeRng } from '../../core/noise.js';
/* Realistic people. Each base (public/assets/human/<name>.glb + _c/_n/_m textures) is one skinned mesh in skeleton.json's rest pose, built by tools/blender/scan.
   LOD0 is textured; LOD1/2 are welded meshes with vertex colours (alpha = region code). Region masks let one base be re-dyed into several people. */
export const BASES = ['man0', 'man3', 'man1', 'man5', 'man4', 'man2'].map((name) => ({ name }));
export const PLAYER_BASE = [{ name: 'sniper' }];
const SHADOW_ONLY = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, fog: false });
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
// dye = [r,g,b (linear), strength]; skin = rgb multiplier
const DYES = [[.30, .235, .150], [.215, .195, .120], [.150, .150, .085], [.245, .175, .105], [.34, .30, .225], [.130, .115, .080], [.20, .165, .125], [.265, .245, .185], [.175, .130, .080], [.120, .135, .095]];
const SKINS = [[1.0, .98, .93], [.82, .76, .69], [.66, .58, .50], [.92, .87, .80], [.74, .67, .58], [.54, .46, .39]];
const FRAG_PARS = /* glsl */`
uniform vec4 uTop, uLeg, uScarf; uniform vec3 uSkinT; uniform vec2 uDusty; varying vec3 vRestP; float gRgn, gSkin, gRough;
vec3 lrDye(vec3 c, vec4 d, float k) { float l = dot(c, vec3(.30, .59, .11)); vec3 t = mix(vec3(dot(d.rgb, vec3(.30, .59, .11))), d.rgb, .72); return mix(c, t * min(l / .150, 1.45) * mix(vec3(1.), c / max(l, 1e-3), .30), d.a * k); }
vec3 lrPerson(vec3 c, float scarf, float top, float leg, float skin) {
  c = lrDye(c, uTop, top); c = lrDye(c, uLeg, leg); c = lrDye(c, uScarf, scarf); vec3 s = c * vec3(.98, 1.05, .95); s.g = max(s.g, s.r * .50); s.b = max(s.b, s.r * .30); s.r = min(s.r, s.g * 1.95); s *= uSkinT; c = mix(c, s, skin);
  float d = uDusty.x * smoothstep(.75, .02, vRestP.y) * (1. - skin); c = mix(c, vec3(.36, .27, .175) * (.55 + dot(c, vec3(1.6))), d); return c; }
`;
function material(tex, u) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, ...(tex ? { map: tex.c, normalMap: tex.n } : { vertexColors: true }) }); m.name = tex ? 'person' : 'personFar'; if (tex) m.normalScale.set(1.1, 1.1);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, u); if (tex) s.uniforms.tMask = { value: tex.m };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRestP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRestP = position;');
    if (!tex) s.vertexShader = s.vertexShader.replace('#include <color_vertex>', 'vColor = color;');
    const pars = (tex ? 'uniform sampler2D tMask;\n' : '') + FRAG_PARS;
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + pars);
    if (tex) s.fragmentShader = s.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
{ vec3 k = texture2D(tMask, vMapUv).rgb; float scarf = smoothstep(.2, .35, k.g) * (1. - smoothstep(.65, .8, k.g)), top = smoothstep(.65, .8, k.g), leg = smoothstep(.65, .8, k.b); gSkin = smoothstep(.2, .35, k.b) * (1. - leg); gRough = k.r; diffuseColor.rgb = lrPerson(diffuseColor.rgb, scarf, top, leg, gSkin); }`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace(/vec3 mapN = [^;]+;/, 'vec3 mapN; mapN.xy = texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0; mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));'));
    else s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `{ vec3 c = vColor.rgb; c = mix(c / 12.92, pow((c + .055) / 1.055, vec3(2.4)), step(.04045, c)); float a = vColor.a * 4.; float skin = 1. - step(.5, abs(a - 1.)), scarf = 1. - step(.5, abs(a - 2.)), leg = 1. - step(.5, abs(a - 3.)), top = step(3.5, a); gSkin = skin; gRough = .72; diffuseColor.rgb = lrPerson(c, scarf, top, leg, skin); }`);
    s.fragmentShader = s.fragmentShader.replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(mix(.62 + .38 * gRough, .50 + .22 * gRough, gSkin), .05, 1.);')
      .replace('#include <lights_physical_pars_fragment>', () => { const a = THREE.ShaderChunk.lights_physical_pars_fragment, i = a.indexOf('void RE_Direct_Physical'); return a.slice(0, i) + a.slice(i).replace(/vec3 irradiance = dotNL \* directLight\.color;/, 'float wNL = dot(geometryNormal, directLight.direction); vec3 wr = vec3(.09, .050, .036) * gSkin; vec3 irradiance = mix(vec3(dotNL), saturate((vec3(wNL) + wr) / ((1. + wr) * (1. + wr * .6))), gSkin) * directLight.color;'); });
  };
  m.customProgramCacheKey = () => 'lr-person-2' + (tex ? 't' : 'v'); return m;
}
export async function loadScans(ctx, list = BASES) {
  const q = ctx.settings.quality, out = []; const [c, n, k] = ctx.settings.phone ? (q === 'low' ? [768, 512, 256] : [1024, 768, 512]) : q === 'high' ? [0, 0, 0] : q === 'medium' ? [0, 1024, 512] : [1024, 512, 512];
  for (const b of list) {
    const g = await ctx.assets.glb('human/' + b.name + '.glb'), geo = [0, 1, 2].map((l) => { const s = g.scene.getObjectByName('lod' + l), e = s.geometry; e.boundingSphere = new THREE.Sphere(V3(0, .9, 0), 1.7); e.boundingBox = new THREE.Box3(V3(-1, 0, -1), V3(1, 1.9, 1)); return e; });
    const P = (f, mode, srgb, max) => packTexture(ctx.renderer, assetUrl('human/' + b.name + f), { mode, srgb, max, fallbackMax: ctx.settings.phone ? 512 : Math.min(max || 1024, 1024), aniso: q === 'low' ? 2 : 6 });
    out.push({ ...b, geo, tex: { c: await P('_c.webp', 'bc1', true, c), n: await P('_n.webp', 'bc5', false, n), m: await P('_m.webp', 'bc1', false, k) } });
  }
  return out;
}
export function scanFactory(ctx, bases) {
  return function create(variant = 0) {
    const base = bases[variant % bases.length], turn = Math.floor(variant / bases.length), R = makeRng(977 + variant * 131), pick = (a) => a[Math.floor(R() * a.length)], scale = .965 + R() * .075;
    const dye = (k) => { const c = pick(DYES); return new THREE.Vector4(c[0] * (.85 + .3 * R()), c[1] * (.85 + .3 * R()), c[2] * (.85 + .3 * R()), k); };
    const own = turn === 0; // the first of each base keeps the clothes it came with
    const u = { uTop: { value: dye(own ? 0 : .80) }, uLeg: { value: dye(own ? 0 : .85) }, uScarf: { value: dye(own ? 0 : .9) }, uSkinT: { value: V3(...(own ? SKINS[0] : pick(SKINS))) }, uDusty: { value: new THREE.Vector2(.35 + .35 * R(), 0) } };
    const rig = new Rig(), near = material(base.tex, u), far = material(null, u), tris = base.geo.map((g) => g.index.count / 3); rig.root.name = 'person-' + variant; let cur = -1;
    const lods = base.geo.map((g, l) => { const m = new THREE.SkinnedMesh(g, l ? far : near); m.name = `person${variant}-lod${l}`; m.castShadow = l > 0; m.receiveShadow = true; rig.root.add(m); m.bind(rig.skeleton, new THREE.Matrix4()); m.boundingSphere = new THREE.Sphere(V3(0, .9, 0), 1.7); m.computeBoundingSphere = () => {}; m.visible = false; rig.meshes.push(m); return m; });
    // close up, the 10k mesh casts the shadow for the 38k one
    const caster = new THREE.SkinnedMesh(base.geo[1], SHADOW_ONLY); caster.name = 'shadow'; caster.castShadow = true; caster.receiveShadow = false; rig.root.add(caster); caster.bind(rig.skeleton, new THREE.Matrix4()); caster.boundingSphere = new THREE.Sphere(V3(0, .9, 0), 1.7); caster.computeBoundingSphere = () => {}; caster.visible = false;
    rig.root.scale.setScalar(scale);
    const h = { rig, root: rig.root, role: 'fighter', variant, spec: { id: variant, scale, base: base.name }, height: 1.78 * scale, meshes: rig.meshes, materials: { near, far }, uniforms: u, gear: {}, tris, scan: true,
      get headMesh() { return lods[Math.max(0, cur)]; }, get lod() { return cur; },
      setLod(l) { l = Math.max(0, Math.min(2, l | 0)); if (l === cur) return; if (cur >= 0) lods[cur].visible = false; lods[l].visible = true; caster.visible = l === 0; cur = l; }, setQuality() {}, update() {},
      dispose() { rig.root.removeFromParent(); near.dispose(); far.dispose(); rig.skeleton.dispose(); } };
    h.setLod(1); return h;
  };
}

/** The player: the sniper body with the (better articulated) gloved hands of man3 let into the cuffs. Returns make(rig) -> meshes, plus the host surface the ghillie suit is sewn to. */
export function scanPlayer(ctx, body, donor) {
  const D = .70710678, on = (x, y) => (Math.abs(x) - .178) * D - (y - 1.43) * D, CUT = .515, IN = .500;
  const filter = (g, keep) => { const P = g.attributes.position, I = g.index.array, out = []; for (let i = 0; i < I.length; i += 3) { let k = 0; for (let j = 0; j < 3; j++) { const a = I[i + j]; if (keep(P.getX(a), P.getY(a), P.getZ(a))) k++; } if (k === 3) out.push(I[i], I[i + 1], I[i + 2]); } const o = new THREE.BufferGeometry(); for (const n in g.attributes) o.setAttribute(n, g.attributes[n]); o.setIndex(g.attributes.position.count > 65535 ? new THREE.Uint32BufferAttribute(out, 1) : new THREE.Uint16BufferAttribute(out, 1)); o.boundingSphere = g.boundingSphere; o.boundingBox = g.boundingBox; return o; };
  const isArm = (x, y) => Math.abs(x) > .44 && y < 1.2, noHand = (x, y) => !(isArm(x, y) && on(x, y) > CUT), handOnly = (x, y) => isArm(x, y) && on(x, y) > IN;
  const g0 = filter(body.geo[0], noHand), g1 = filter(body.geo[1], noHand), h0 = filter(donor.geo[0], handOnly), hp = h0.attributes.position.clone(), h1 = filter(donor.geo[1], handOnly);
  for (let i = 0; i < hp.count; i++) { const x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i), a = on(x, y); if (!isArm(x, y)) continue; const k = THREE.MathUtils.lerp(.76, 1, THREE.MathUtils.smoothstep(a, .47, .565)), s = Math.sign(x), p = (Math.abs(x) - .178) * D + (y - 1.43) * D, q = p * k, cz = .012; hp.setXYZ(i, s * (.178 + (a + q) * D), 1.43 + (q - a) * D, cz + (z - cz) * k); }
  h0.setAttribute('position', hp);
  const u = (d) => ({ uTop: { value: new THREE.Vector4(0, 0, 0, 0) }, uLeg: { value: new THREE.Vector4(0, 0, 0, 0) }, uScarf: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkinT: { value: V3(.98, .95, .90) }, uDusty: { value: new THREE.Vector2(d, 0) } });
  const near = material(body.tex, u(.42)), hands = material(donor.tex, u(.1)), far = material(null, u(.42)), S = new THREE.Sphere(V3(0, .9, 0), 1.7);
  const make = (rig, l) => {
    const mk = (g, m, cast, recv, n) => { const s = new THREE.SkinnedMesh(g, m); s.name = 'player-' + n + l; s.castShadow = cast; s.receiveShadow = recv; rig.root.add(s); s.bind(rig.skeleton, new THREE.Matrix4()); s.boundingSphere = S.clone(); s.computeBoundingSphere = () => {}; return s; };
    if (l) return [mk(body.geo[l], far, true, true, 'body')];
    return [mk(g0, near, false, true, 'body'), mk(h0, hands, false, true, 'hands'), mk(g1, SHADOW_ONLY, true, false, 'shade'), mk(h1, SHADOW_ONLY, true, false, 'shadeh')];
  };
  /** ghillie host: 0 = nothing grows here */
  const grow = (p) => { const y = p.y, ax = Math.abs(p.x);
    if (y > 1.52 && ax < .17) return y > 1.695 ? 1.7 : p.z < .0 ? 2.0 : 0;
    if (p.z < -.165) return 1.25 * THREE.MathUtils.smoothstep(y, 1.35, 1.42);
    if (ax > .16) { const a = on(p.x, y); return a < .19 && y > 1.1 ? 1.15 * (1 - Math.max(0, a - .05) / .14) : 0; }
    return p.z < .02 ? (y > 1.38 ? 1.2 : 0) : y > 1.43 ? .7 : 0; };
  const host = (l) => { const g = body.geo[Math.min(l, 1)], n = g.attributes.normal, w = g.attributes.skinWeight, c = g.attributes.position.count, N = new Float32Array(c * 3); for (let i = 0; i < c; i++) { N[i * 3] = n.getX(i); N[i * 3 + 1] = n.getY(i); N[i * 3 + 2] = n.getZ(i); } const W = new Uint8Array(c * 4), J = new Uint8Array(c * 4), si = g.attributes.skinIndex; for (let i = 0; i < c; i++) for (let k = 0; k < 4; k++) { W[i * 4 + k] = Math.round(w.getComponent(i, k) * 255); J[i * 4 + k] = si.getComponent(i, k); } const P = new Float32Array(c * 3), gp = g.attributes.position; for (let i = 0; i < c; i++) { P[i * 3] = gp.getX(i); P[i * 3 + 1] = gp.getY(i); P[i * 3 + 2] = gp.getZ(i); } return { P, N, J, W, C: new Uint8Array(c * 4), I: g.index.array, n: c }; };
  return { make, host, grow, materials: { near, hands, far }, dispose() { near.dispose(); hands.dispose(); far.dispose(); } };
}
