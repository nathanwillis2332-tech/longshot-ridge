import { makeRng } from '../../core/noise.js';
/* 32 fighters: every row is a different person (face, build, tone, hair) in a different outfit. Colours are linear albedo. */
const C = { sand: [.245, .188, .115], khaki: [.178, .145, .086], olive: [.082, .083, .045], drab: [.112, .098, .062], brown: [.112, .070, .041], umber: [.066, .042, .027], greygreen: [.128, .134, .096], bone: [.350, .305, .230], char: [.040, .038, .035], rust: [.150, .064, .034], slate: [.086, .098, .110], wheat: [.285, .222, .138], moss: [.070, .084, .045], clay: [.190, .112, .066], ash: [.190, .178, .154], indigo: [.050, .062, .098], wine: [.13, .040, .038] };
const camo = (a, b, c) => ({ m: 1, a, b, c }), pl = (a) => ({ m: 0, a, b: a, c: a }), chk = (a, b) => ({ m: 2, a, b, c: b });
const CAM = { desert: camo(C.sand, C.clay, C.drab), dry: camo(C.wheat, C.khaki, C.brown), scrub: camo(C.khaki, C.olive, C.umber), pale: camo(C.bone, C.khaki, C.clay), wood: camo(C.drab, C.moss, C.umber), dusk: camo(C.greygreen, C.drab, C.char) };
//  top, legs, feet, headgear, face hair, gear, topColour, legColour, headColour, secondColour, webbing
const T = [
  ['shirt', 'trousers', 'boot', 'turban', 'beard', 'rig belt canteen', CAM.desert, CAM.desert, pl(C.wheat), pl(C.brown), C.khaki],
  ['tunic', 'loose', 'sandal', 'turbanB tail', 'full', 'satchel sash bando', pl(C.greygreen), pl(C.drab), chk(C.bone, C.char), pl(C.umber), C.drab],
  ['jacket', 'trousers', 'boot', 'cap', 'stubble', 'rig belt pouches', CAM.scrub, CAM.scrub, CAM.scrub, pl(C.olive), C.olive],
  ['tunic vest', 'loose', 'sandal', 'turban tail', 'long', 'satchel belt', pl(C.bone), pl(C.ash), pl(C.umber), pl(C.brown), C.brown],
  ['rolled', 'trousers', 'boot', 'neckscarf', 'stubble', 'rig belt', pl(C.olive), CAM.desert, chk(C.bone, C.wine), pl(C.brown), C.drab],
  ['shirt', 'trousers', 'boot', 'veil tail', 'stubble', 'rig belt pouches', CAM.dry, pl(C.khaki), pl(C.drab), pl(C.olive), C.olive],
  ['jacket', 'loose', 'boot', 'boonie neckscarf', 'beard', 'belt satchel canteen', pl(C.khaki), pl(C.brown), pl(C.olive), pl(C.umber), C.khaki],
  ['tunic', 'loose', 'sandal', 'veil', 'full', 'bando belt pouches', pl(C.wheat), pl(C.wheat), pl(C.char), pl(C.char), C.umber],
  ['rolled', 'trousers', 'boot', 'boonie', 'moustache', 'rig canteen belt', CAM.wood, CAM.wood, CAM.wood, pl(C.drab), C.olive],
  ['shirt', 'loose', 'boot', 'turbanB', 'beard', 'bedroll belt pouches bando', pl(C.drab), CAM.dry, chk(C.wheat, C.brown), pl(C.brown), C.brown],
  ['tunic sash', 'trousers', 'boot', 'neckscarf', 'full', 'rig', pl(C.slate), CAM.dusk, pl(C.sand), pl(C.rust), C.drab],
  ['jacket', 'trousers', 'boot', 'turban', 'long', 'belt pouches satchel', CAM.desert, pl(C.drab), pl(C.olive), pl(C.brown), C.khaki],
  ['shirt', 'trousers', 'boot', 'cap neckscarf', 'stubble', 'pack belt canteen', CAM.pale, CAM.pale, CAM.pale, pl(C.drab), C.khaki],
  ['tunic vest', 'loose', 'boot', 'turbanB', 'beard', 'rig belt', pl(C.clay), pl(C.drab), pl(C.bone), pl(C.char), C.olive],
  ['rolled', 'loose', 'sandal', 'turban', 'moustache', 'belt bando canteen', pl(C.ash), pl(C.umber), pl(C.rust), pl(C.brown), C.brown],
  ['jacket', 'trousers', 'boot', 'veil', 'beard', 'rig belt pack', CAM.dusk, CAM.dusk, pl(C.greygreen), pl(C.olive), C.drab],
  ['tunic', 'trousers', 'boot', 'boonie', 'beard', 'rig belt pouches', pl(C.khaki), CAM.scrub, pl(C.khaki), pl(C.olive), C.umber],
  ['shirt', 'trousers', 'boot', 'neckscarf', 'full', 'belt satchel pouches', pl(C.moss), pl(C.khaki), chk(C.sand, C.olive), pl(C.olive), C.khaki],
  ['tunic sash', 'loose', 'sandal', 'turban tail', 'long', 'bando satchel', pl(C.char), pl(C.char), pl(C.ash), pl(C.bone), C.brown],
  ['rolled', 'trousers', 'boot', 'cap', 'beard', 'rig belt', pl(C.sand), pl(C.olive), pl(C.olive), pl(C.brown), C.olive],
  ['jacket', 'loose', 'boot', 'turbanB tail', 'full', 'rig belt canteen', pl(C.brown), pl(C.sand), pl(C.greygreen), pl(C.brown), C.drab],
  ['shirt', 'loose', 'sandal', 'neckscarf', 'moustache', 'belt bando', pl(C.bone), pl(C.brown), chk(C.bone, C.indigo), pl(C.drab), C.umber],
  ['tunic vest', 'trousers', 'boot', 'cap', 'beard', 'belt pouches', pl(C.olive), CAM.dry, pl(C.char), pl(C.umber), C.brown],
  ['rolled', 'trousers', 'boot', 'veil tail', 'stubble', 'rig belt pouches canteen', CAM.dry, CAM.dry, chk(C.bone, C.char), pl(C.drab), C.khaki],
  ['jacket', 'trousers', 'boot', 'neckscarf', 'moustache', 'belt satchel', pl(C.slate), pl(C.drab), pl(C.rust), pl(C.brown), C.drab],
  ['tunic', 'loose', 'boot', 'turbanB', 'full', 'rig belt pack', pl(C.sand), pl(C.greygreen), pl(C.sand), pl(C.brown), C.olive],
  ['shirt', 'trousers', 'boot', 'boonie', 'long', 'rig pouches belt', CAM.scrub, pl(C.sand), CAM.desert, pl(C.drab), C.drab],
  ['tunic sash', 'loose', 'sandal', 'neckscarf', 'beard', 'satchel bando', pl(C.umber), pl(C.bone), chk(C.wheat, C.umber), pl(C.olive), C.umber],
  ['jacket', 'loose', 'boot', 'veil', 'full', 'bedroll belt pouches', CAM.pale, pl(C.umber), pl(C.brown), pl(C.brown), C.khaki],
  ['rolled', 'loose', 'boot', 'turban', 'stubble', 'rig canteen belt', pl(C.clay), CAM.scrub, chk(C.sand, C.brown), pl(C.drab), C.olive],
  ['shirt', 'trousers', 'boot', 'cap', 'full', 'belt pouches bando', CAM.dusk, pl(C.char), CAM.dusk, pl(C.drab), C.umber],
  ['tunic vest', 'loose', 'sandal', 'neckscarf', 'long', 'rig belt', pl(C.ash), pl(C.khaki), pl(C.wine), pl(C.olive), C.brown],
];
// eight very different skulls (metres of push on the base sculpt); every fighter is one of them plus his own jitter
const Z = { faceW: 0, jawW: 0, jawL: 0, chinP: 0, chinW: 0, noseW: 0, noseL: 0, noseP: 0, bump: 0, noseX: 0, brow: 0, browY: 0, cheekW: 0, cheekF: 0, fat: 0, mouthW: 0, lipT: 0, mouthY: 0, ears: 0, eyeT: 0, eyeO: 0, hollow: 0, jowl: 0, headH: 0, bags: 0, asym: 0 };
const SKULL = [
  { faceW: -.075, jawW: -.006, hollow: .0065, noseL: .005, noseP: .0055, bump: .0045, noseW: -.0022, cheekW: .002, jawL: .004, brow: .002, eyeO: -.0010, lipT: -.0010 },            // gaunt, aquiline
  { faceW: .070, jawW: .0095, fat: .0085, jowl: .0060, noseW: .0044, noseP: -.001, brow: .001, chinW: .004, jawL: -.002, lipT: .0005, eyeO: -.0012, headH: -.003 },              // broad, heavy
  { faceW: .020, jawW: .0100, chinW: .0065, chinP: .0045, brow: .0060, browY: -.0032, noseW: .0014, bump: .002, cheekW: .002, eyeO: -.0008, lipT: -.0014, jawL: .001 },          // square jaw, deep brow
  { faceW: .030, fat: .0050, jawL: -.0065, chinP: -.002, noseL: -.0040, noseP: -.0030, noseW: .0008, brow: -.0042, browY: .0022, eyeO: .0012, lipT: .0009, cheekF: .002 },        // young, round
  { faceW: -.040, headH: .005, jawL: .0100, noseL: .0065, bump: .0068, noseP: .003, noseW: -.0008, cheekW: .003, hollow: .003, brow: .003, browY: -.001, chinP: .002, mouthW: .002 }, // long, hooked nose
  { faceW: .035, noseW: .0060, noseP: -.0036, noseL: -.001, lipT: .0022, mouthW: .0035, cheekW: .0045, brow: .003, jawW: .003, bump: -.001, eyeT: .0010 },                         // wide nose, full lips
  { faceW: .000, jowl: .0095, hollow: .0045, noseL: .0068, noseW: .0032, ears: .006, bags: .0026, browY: -.0030, brow: .0025, lipT: -.0018, eyeO: -.0015, eyeT: -.0016, jawL: .001 }, // old
  { faceW: .010, cheekW: .0085, jawW: -.0085, chinW: -.0035, chinP: -.0035, cheekF: .0030, eyeT: .0022, noseP: -.0012, hollow: .002, mouthW: -.002, jawL: -.001, brow: -.001 }]; // high cheekbones, narrow chin
const PICK = [0, 6, 2, 4, 3, 5, 1, 0, 7, 4, 5, 1, 2, 6, 7, 3, 1, 4, 0, 5, 6, 3, 2, 7, 5, 1, 4, 0, 6, 2, 3, 7];
function faceOf(n, g, age) { const a = SKULL[PICK[n % 32]], o = { ...Z }; const J = { faceW: .016, jawW: .0022, jawL: .0024, chinP: .0018, chinW: .0018, noseW: .0011, noseL: .0018, noseP: .0016, bump: .0012, noseX: .0016, brow: .0014, browY: .0014, cheekW: .0016, cheekF: .0014, fat: .0012, mouthW: .0016, lipT: .0006, mouthY: .0012, ears: .0035, eyeT: .0008, eyeO: .0004, headH: .003, asym: .0014 }; for (const k in Z) o[k] = (a[k] || 0) + (g() * 2 - 1) * (J[k] || 0); if (age > .6) { o.jowl += (age - .6) * .008; o.bags += (age - .6) * .004; } return o; }
// neutral spread of natural tones, relative to the painted base albedo; fourth value = age (line depth)
const TONES = [[.96, .97, .96], [.62, .58, .54], [.80, .80, .80], [.44, .40, .38], [1.0, 1.0, .98], [.72, .68, .62], [.88, .84, .76], [.33, .295, .28], [.92, .95, .97], [.54, .50, .47]];
function toneOf(n, g, age) { const t = TONES[(n * 7 + 2) % TONES.length], k = .95 + g() * .1; return [t[0] * k, t[1] * k * (.98 + g() * .04), t[2] * k * (.96 + g() * .08), age]; }
export function variant(i) {
  const n = ((i % T.length) + T.length) % T.length, r = T[n], g = makeRng(9001 + n * 131), R = (a, b) => a + (b - a) * g(), sgn = (k) => (g() * 2 - 1) * k, w = (s) => s.split(' ').filter(Boolean);
  const [top, ...over] = w(r[0]), tone = R(0, 1), age = Math.pow(R(0, 1), .9), grey = age > .74 ? (age - .74) * 3 : 0, black = [.012, .009, .007], brown = [.045, .026, .014], hb = R(0, .8), hair = black.map((c, k) => (c * (1 - hb) + brown[k] * hb) * (1 - grey) + [.22, .205, .19][k] * grey);
  return { id: n, top, over, legs: r[1], feet: r[2], head: w(r[3]), beard: r[4], gear: w(r[5]), pal: { top: r[6], legs: r[7], head: r[8], second: r[9], web: r[10], boots: [[.040, .025, .016], [.066, .040, .023], [.085, .052, .029], [.026, .024, .022], [.105, .072, .041]][(n * 3) % 5] },
    scale: R(.955, 1.045), girth: sgn(.055) + (age > .6 ? .025 : 0), belly: Math.max(0, R(-.02, .03) + (age - .5) * .03), fade: R(.15, .55), sweat: R(.1, .8), dirt: R(.12, .45),
    tone: toneOf(n, g, age), hair, hairLen: g() < .25 ? .35 : R(.6, 1), age,
    face: faceOf(n, g, age) };
}
export const COUNT = T.length;
export const PLAYER = { id: 'player', top: 'jacket', over: [], legs: 'trousers', feet: 'boot', head: ['veil'], beard: 'stubble', gear: ['belt'], pal: { top: camo([.112, .106, .062], [.068, .073, .037], [.075, .050, .030]), legs: camo([.140, .126, .075], [.080, .083, .043], [.084, .057, .034]), head: pl([.085, .088, .050]), second: pl(C.olive), web: [.072, .070, .038], boots: [.060, .040, .024] }, scale: 1, girth: .012, belly: 0, fade: .22, sweat: .35, dirt: .24, tone: [.95, .95, .95, .5], hair: [.02, .014, .01], hairLen: .6, age: .4, paint: .9, face: { ...Z, ...SKULL[2], asym: .0008 } };
/** Face + build as a smooth space warp: sum of gaussian pushes. Returns (V, N) => void; normals follow the exact Jacobian. */
export function makeWarp(v, build = true) {
  const f = v.face, G = [], add = (x, y, z, r, dx, dy, dz, m = true) => { const k = 1 / (2 * r * r); G.push([x, y, z, k, dx, dy, dz, 9 * r * r]); if (m && x) G.push([-x, y, z, k, -dx, dy, dz, 9 * r * r]); };
  // house style for the sculpt: heavier brow, narrower lids, thinner lips
  add(.030, 1.6835, .090, .012, 0, -.0022, .0020); add(.033, 1.6680, .096, .0052, 0, -.0006, 0); add(.033, 1.6560, .096, .0052, 0, .0006, 0); add(0, 1.6065, .108, .0055, 0, -.0011, -.0012, false); add(.012, 1.6065, .105, .0055, 0, -.0008, -.0009); add(0, 1.593, .106, .006, 0, .0008, -.0010, false); add(0, 1.640, .112, .013, 0, 0, .0016, false);
  add(.052, 1.600, .020, .024, -.0032, 0, 0); add(.040, 1.572, .045, .018, -.0022, .0006, 0);
  add(.050, 1.588, .018, .022, f.jawW, 0, 0); add(.030, 1.572, .055, .018, f.jawW * .7, -f.jawL * .5, 0); add(0, 1.560, .085, .016, 0, -f.jawL, f.chinP, false); add(.014, 1.565, .088, .010, f.chinW, 0, 0); add(.0135, 1.6255, .103, .0068, f.noseW, 0, 0); add(0, 1.6265, .118, .0095, f.noseX, -f.noseL * .75, f.noseP, false); add(.006, 1.655, .100, .010, 0, 0, f.noseP * .4 + f.bump); add(.028, 1.684, .088, .013, 0, f.browY, f.brow); add(.060, 1.642, .040, .020, f.cheekW, 0, 0); add(.042, 1.636, .076, .014, f.cheekW * .4, 0, f.cheekF); add(.040, 1.606, .062, .014, -f.hollow, 0, -f.hollow * .7); add(.0245, 1.600, .092, .0085, f.mouthW, 0, 0); add(0, 1.607, .108, .0060, 0, f.lipT * .5 + f.mouthY, f.lipT, false); add(0, 1.593, .106, .0060, 0, -f.lipT + f.mouthY, f.lipT, false); add(.084, 1.665, -.012, .017, f.ears, 0, 0); add(.0165, 1.662, .088, .0055, 0, f.eyeT * .5, 0); add(.0475, 1.662, .078, .0065, 0, f.eyeT, 0); add(.036, 1.570, .040, .017, f.jowl * .7, -f.jowl, 0); add(.044, 1.606, .052, .019, f.fat, 0, f.fat * .7); add(.030, 1.575, .062, .017, f.fat * .5, -f.fat * .3, f.fat * .2); add(.032, 1.6480, .094, .0075, 0, 0, f.bags); add(.033, 1.6685, .096, .0050, 0, f.eyeO, 0); add(.033, 1.6555, .096, .0050, 0, -f.eyeO * .6, 0); add(0, 1.775, -.004, .050, 0, f.headH - .0035, 0, false);
  G.push([.034, 1.640, .075, 1 / (2 * .02 * .02), f.asym, f.asym, 0, .0036]); G.push([-.028, 1.600, .085, 1 / (2 * .014 * .014), 0, f.asym, 0, .0018]);
  const fw = f.faceW + .028, J = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  return (P, N, bone) => {
    let { x, y, z } = P; if (y > 1.44) {
      let ox = 0, oy = 0, oz = 0; J[0] = J[4] = J[8] = 1; J[1] = J[2] = J[3] = J[5] = J[6] = J[7] = 0;
      for (const g of G) { const a = x - g[0], b = y - g[1], c = z - g[2], d = a * a + b * b + c * c; if (d > g[7]) continue; const e = Math.exp(-d * g[3]), k = -2 * g[3] * e; ox += g[4] * e; oy += g[5] * e; oz += g[6] * e; J[0] += g[4] * a * k; J[1] += g[4] * b * k; J[2] += g[4] * c * k; J[3] += g[5] * a * k; J[4] += g[5] * b * k; J[5] += g[5] * c * k; J[6] += g[6] * a * k; J[7] += g[6] * b * k; J[8] += g[6] * c * k; }
      const t = Math.min(1, Math.max(0, (y - 1.49) / .08)), s = 1 + fw * t * t * (3 - 2 * t); J[0] *= s; // whole head narrower / wider, eyes keep their spacing closely enough
      const [a, b, c, d, e, h, p, q, r] = J, nx = (e * r - h * q) * N.x + (h * p - d * r) * N.y + (d * q - e * p) * N.z, ny = (c * q - b * r) * N.x + (a * r - c * p) * N.y + (b * p - a * q) * N.z, nz = (b * h - c * e) * N.x + (c * d - a * h) * N.y + (a * e - b * d) * N.z; N.set(nx, ny, nz).normalize(); P.set((x + ox) * s, y + oy, z + oz);
    } else if (build) {
      const arm = bone >= 8 && (Math.abs(x) > .19 || y < 1.3) && Math.abs(x) > .17, sh = Math.min(1, Math.max(0, (1.46 - y) / .12)); if (!arm) { const k = 1 + v.girth * sh * Math.min(1, Math.max(0, (y - .15) / .35)); P.x = x * (y > .86 ? k : 1 + (k - 1) * .6); P.z = z * k + (z > -.02 ? v.belly * Math.exp(-(((y - 1.10) / .11) ** 2)) * Math.max(0, 1 - Math.abs(x) * 4.2) : 0); }
    }
  };
}
