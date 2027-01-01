// The bodies of this mode: the dead, and the two survivors you can be. What they wear, how dead they look, and which arms, legs and heads are still on (text for the surface shader in human/outfits/scans.js).
// Nothing here may import a file of the shared game: it is read before the game is loaded.
import * as THREE from 'three';
import { deadOf } from '../../human/cast.js';   // names only, no code of the game
const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
/** share of every vertex that belongs to the left arm, right arm, left leg, right leg: what can be torn off */
const limbOf = (n) => (/^(upperArm|foreArm|hand|thumb|index|middle|ring|pinky)/.test(n) ? 0 : /^(thigh|shin|foot|toes)/.test(n) ? 2 : -9) + (/R$/.test(n) ? 1 : 0);
function limbs(e, bones) { const J = e.attributes.skinIndex, W = e.attributes.skinWeight, n = J.count, a = new Uint8Array(n * 4), map = bones.map((b) => limbOf(b.name)); for (let i = 0; i < n; i++) { const w = [0, 0, 0, 0]; for (let k = 0; k < 4; k++) { const l = map[J.getComponent(i, k)]; if (l >= 0) w[l] += W.getComponent(i, k); } for (let k = 0; k < 4; k++) a[i * 4 + k] = Math.min(255, w[k] * 255); } e.setAttribute('aLimb', new THREE.BufferAttribute(a, 4, true)); }
/** where the eyes are on each head: half distance, height, depth */
const EYES = { nurse: [.031, 1.664, .10], hoodie: [.031, 1.664, .10], office: [.031, 1.664, .10], fat: [.031, 1.664, .10], riot: [.031, 1.64, .10], brute: [.031, 1.64, .12] };
const DYES = [[.030, .034, .042], [.060, .055, .046], [.042, .052, .038], [.085, .080, .070], [.075, .030, .028], [.034, .040, .060], [.100, .088, .066], [.052, .044, .040], [.115, .112, .105], [.045, .060, .062]];
/** The newer bodies have the eyes of the kind they stand for */
Object.assign(EYES, { granny: [.031, 1.655, .10], gaunt: [.031, 1.664, .10], worker: [.031, 1.664, .10], fireman: [.031, 1.655, .11] });
export const KINDS = ['nurse', 'hoodie', 'office', 'fat', 'riot', 'brute'];
export const SURVIVORS = { mara: 'woman', dex: 'man' };
const cutU = () => ({ uCutA: { value: new THREE.Vector4(9, 9, -9, -9) }, uCutB: { value: new THREE.Vector4(9, 0, 0, 0) } });
export const people = {
  bases: KINDS,
  /** Which bodies are loaded for a match, and which one this dead man has (human/cast.js). */
  cast(ctx, word, small) { this.has = deadOf(word, small); return [...new Set(KINDS.flatMap((k) => this.has[k]))]; },
  bodyOf(kind, id) { const l = this.has?.[kind] || [kind]; return l[id % l.length]; },
  /** Who plays, and with a friend who the friend is: [name, body]. */
  heroes(ctx) { const me = ctx.settings.survivor === 'dex' ? 'dex' : 'mara', o = me === 'dex' ? 'mara' : 'dex'; return { me: [me, SURVIVORS[me]], other: [o, SURVIVORS[o]] }; },
  heroUniforms: () => ({ uRot: { value: new THREE.Vector4(0, 0, 0, 0) }, uEye: { value: new THREE.Vector4(0, 0, 0, 0) }, uEyeC: { value: V3(0, 0, 0) }, ...cutU() }),
  geometry: limbs,
  /** What one of the dead has on. R, pick: his own chance. */
  outfit(base, R, pick) {
    const dye = (k) => { const c = pick(DYES); return new THREE.Vector4(c[0] * (.8 + .4 * R()), c[1] * (.8 + .4 * R()), c[2] * (.8 + .4 * R()), k); };
    const own = R() < .34 || ['brute', 'riot', 'fat', 'worker', 'fireman', 'gaunt'].includes(base.name), E = EYES[base.name]; // some keep the clothes they came with
    return { uTop: { value: dye(own ? 0 : .78) }, uLeg: { value: dye(own ? 0 : .82) }, uScarf: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkinT: { value: V3(1, 1, 1) }, uDusty: { value: new THREE.Vector2(.35 + .4 * R(), 0) },
      uRot: { value: new THREE.Vector4(.72 + .50 * R(), .55 + .45 * R(), R() * 40, 1) }, uEye: { value: new THREE.Vector4(E[0], E[1], E[2], .55) }, uEyeC: { value: V3(.95, .98, .72) }, ...cutU() };
  },
  shader: {
    key: 'dr-person-1', skinned: true,
    vertex: '\nvarying vec3 vRestP; varying vec4 vLimb; attribute vec4 aLoose, aLimb; uniform vec4 uSway, uFlut;\n#ifndef USE_SKINNING\nattribute vec3 aRest;\n#endif', begin: '\n#ifdef USE_SKINNING\nvRestP = position;\n#else\nvRestP = aRest;\n#endif\nvLimb = aLimb;', clip: '\nif (uCutB.z > .5) { float e = lrCut(.018 * (sin(dot(vRestP, vec3(161., 123., 147.))) + sin(dot(vRestP, vec3(-137., 71., 229.))))); if (uCutB.y > .5) { float m = uCutB.y < 1.5 ? vLimb.x : uCutB.y < 2.5 ? vLimb.y : uCutB.y < 3.5 ? vLimb.z : uCutB.y < 4.5 ? vLimb.w : 1. - min(1., dot(vLimb, vec4(1.))); if (m < .5 || e < 0.) discard; } else if (e > 0.) discard; }\n',
    rough: 'mix(mix(.40 + .42 * gRough, .30 + .30 * gRough, gSkin), .20, gBlood * .85)', spec: 'reflectedLight.directSpecular *= mix(mix(.45, .9, gSkin), 1.5, gBlood); reflectedLight.indirectSpecular *= mix(.6, 1., max(gSkin, gBlood));', glow: '\nif (uRot.w > .5) { vec3 e = vRestP; e.x = abs(e.x) - uEye.x; float k = 1. - smoothstep(.45, 1., length((e - vec3(0., uEye.yz)) * vec3(1., 1.25, .5)) / (.0135 + .009 * step(1., uEye.w))); totalEmissiveRadiance += uEyeC * k * uEye.w; }',
    pars: /* glsl */`
uniform vec4 uTop, uLeg, uScarf; uniform vec3 uSkinT; uniform vec2 uDusty; uniform float uChar, uGore; uniform vec4 uWound[4]; uniform vec4 uRot, uCutA, uCutB, uEye; uniform vec3 uEyeC; varying vec3 vRestP; varying vec4 vLimb; float gRgn, gSkin, gRough, gBlood, gEye;
vec3 lrDye(vec3 c, vec4 d, float k) { float l = dot(c, vec3(.30, .59, .11)); vec3 t = mix(vec3(dot(d.rgb, vec3(.30, .59, .11))), d.rgb, .85); return mix(c, t * min(l / .060, 2.2) * mix(vec3(1.), c / max(l, 1e-3), .35), d.a * k); }
float lrH(vec3 p) { p = fract(p * .1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float lrN(vec3 x) { vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(lrH(i), lrH(i + vec3(1, 0, 0)), f.x), mix(lrH(i + vec3(0, 1, 0)), lrH(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(lrH(i + vec3(0, 0, 1)), lrH(i + vec3(1, 0, 1)), f.x), mix(lrH(i + vec3(0, 1, 1)), lrH(i + vec3(1, 1, 1)), f.x), f.y), f.z); }
// how far a point lies outside what is still attached: > 0 is gone. uCutA: arm L, arm R (metres along the arm from the shoulder), leg L, leg R (height). uCutB: x = neck height, y = 1 + index of the only limb to show (a torn off piece), z = 1 when anything is cut
float lrCut(float rag) {
  float al = (abs(vRestP.x) - .178) * .7071 - (vRestP.y - 1.43) * .7071, d = -1.;
  if (vLimb.x > .5) d = max(d, al - uCutA.x); if (vLimb.y > .5) d = max(d, al - uCutA.y); if (vLimb.z > .5) d = max(d, uCutA.z - vRestP.y); if (vLimb.w > .5) d = max(d, uCutA.w - vRestP.y);
  if (vLimb.x + vLimb.y < .5 && vRestP.y > 1.40) d = max(d, vRestP.y - uCutB.x - .25 * (abs(vRestP.x) - .05) * step(.05, abs(vRestP.x)));
  return d + rag; }
vec3 lrPerson(vec3 c, float scarf, float top, float leg, float skin) {
  c = lrDye(c, uTop, top); c = lrDye(c, uLeg, leg); c = lrDye(c, uScarf, scarf); gBlood = 0.; gEye = 0.;
  if (uRot.w > .5) {                                                                                 // the dead: grey green pallor, livid blotches, old and fresh blood
    vec3 q = vRestP + uRot.z; float l = dot(c, vec3(.3, .59, .11)), n1 = lrN(q * 7.), n2 = lrN(q * 23.), n3 = lrN(q * 71.); float red = clamp((c.r - max(c.g, c.b) * 1.45) / .10, 0., 1.);
    vec3 dead = mix(vec3(l) * vec3(.80, .92, .78), c * .86, .40); dead = mix(dead, dead * vec3(.62, .60, .72), smoothstep(.55, .78, n1) * .6); dead *= 1. - .35 * smoothstep(.62, .80, n2 * .6 + n1 * .4); c = mix(c, mix(dead, c, red), skin * uRot.y);
    float mouth = 1. - smoothstep(.030, .085, length((vRestP - vec3(.0, 1.585, .095)) * vec3(1., .75, .8))), chin = (1. - smoothstep(.02, .10, abs(vRestP.x + .03 * (n1 - .5)))) * smoothstep(1.12, 1.52, vRestP.y) * step(vRestP.y, 1.60) * smoothstep(-.01, .05, vRestP.z);
    float al = (abs(vRestP.x) - .178) * .7071 - (vRestP.y - 1.43) * .7071, hands = smoothstep(.40, .62, al) * step(.30, abs(vRestP.x)); float run = lrN(vec3(q.x * 42., q.y * 5., q.z * 42.));
    float b = max(max(mouth * 1.05, chin * .80 * (.55 + .6 * run)), hands * (.34 + .52 * n1 + .25 * (n2 - .5))); b = max(b, smoothstep(.60, .92, n1 * .75 + run * .35) * .85); b *= uRot.x; b = smoothstep(.40, .74, b + (n2 - .5) * .42 + (n3 - .5) * .22);
    vec3 bc = mix(vec3(.048, .0045, .0035), vec3(.115, .006, .005), n2); c = mix(c, bc * (.6 + .9 * l), b * .90); gBlood = max(b, red * .7);
  }
  float d = uDusty.x * smoothstep(.62, .02, vRestP.y) * (1. - skin); c = mix(c, vec3(.050, .040, .030) * (.55 + dot(c, vec3(1.6))), d); c = mix(c, vec3(dot(c, vec3(.3, .59, .11))) * (gl_FrontFacing ? .30 : .02), uChar);
  float bn = sin(dot(vRestP, vec3(61., 23., 47.))) * sin(dot(vRestP, vec3(-37., 71., 29.))) + .5 * sin(dot(vRestP, vec3(131., -97., 113.))); float bl = 0., hole = 0.;
  for (int i = 0; i < 4; i++) if (uWound[i].w > .001) { vec3 e = vRestP - uWound[i].xyz; float el = length(e); e.y *= e.y < 0. ? .50 : 1.15; bl = max(bl, 1. - smoothstep(.62, 1., length(e) / uWound[i].w + bn * .13)); hole = max(hole, 1. - smoothstep(.010, .021, el + bn * .003)); }
  if (uGore > 0.) bl = max(bl, gl_FrontFacing ? smoothstep(.15, .75, bn + uGore - .55) * .92 : 1.);
  if (uCutB.z > .5) { float e = lrCut(0.) + .030 * bn; if (uCutB.y > .5) e = -e; bl = max(bl, gl_FrontFacing ? smoothstep(-.14, -.02, e) : 1.); }
  c = mix(c, vec3(.120, .007, .006) * (gl_FrontFacing ? .75 + dot(c, vec3(.9)) : .55 + .5 * bn), bl * .94); c = mix(c, vec3(.018, .002, .002), hole); gBlood = max(gBlood, bl); return c; }
`,
  },
};
