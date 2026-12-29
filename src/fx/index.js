/* FX module: ctx.fx. Everything visual that is not a mesh somebody else owns.
 API (all positions are world Vector3-likes, everything optional unless noted):
  impact({point, normal, dir, surface, energy=1, ammo})          surface: sand gravel road rock metal glass wood rubber cloth body foliage concrete and mud (aliases: mudbrick brick adobe plaster stone sheet corrugated canvas tent ...) ; energy 0..1.5 relative to the player's rifle
  muzzle({pos, dir, kind:'sniper'|'dmr'|'amr'|'ar'|'ak'|'smg'|'rifle'|'mounted'|'rpg' (WEAPONS keys also work), groundPoint})   groundPoint omitted -> found under the muzzle when it is < 1.6 m up
  trail(bullet, {tracer=false}) -> {update(pos), end()}    vapour trail + refraction wake; tracer:true for glowing enemy rounds
  dust({pos, vel, size=1, amount=1, color:[r,g,b]})        generic puff (doors, landings, body falls)
  footPuff({pos, speed, surface}) ; proneDust({pos, dir})
  wheelDust(emitterId, {pos, vel, amount})                 call every frame per wheel contact; emission is by distance travelled
  glass({pos, normal, size, vel}) ; sparks({pos, normal, count, speed}) ; debris({pos, vel, count, kind, size, speed})
  fire({parent|pos, offset, size=1, haze=true}) -> {set(k), stop(), pos}      flames, embers, haze, light flicker. No smoke column: add smoke().
  smoke({parent|pos, offset, intensity=1, color}) -> {set(k), stop(), pos}    black oily column by default
  rocketTrail(rocket?) -> {update(pos, vel, boosting), end()}   motor flame, dense white smoke while boosting, thin afterwards
  backblast({pos, dir})                                    pos = rear venturi, dir = the way the blast goes (away from the target)
  explosion({pos, vel, kind='fuel'|'he'|'frag'|'ammo', size=1, normal, surface, seed})   normal of a struck wall throws rubble and dust off it
     size 1 = truck tank / rocket warhead / hand grenade / ammunition crate respectively. ammo keeps popping for ~6 s.
  fuel: fireball, flash, shock, dust ring, burning debris, embers, scorch, ~70 s of drifting smoke. Does NOT start a lasting fire: call fire()+smoke() on the wreck.
  motes({pos, size, count}) ; lightShaft({pos, width, height, length, intensity}) -> {set,stop} ; indoors(p) -> bool
  scorch({pos, radius}) ; tracer(from, to, k) ; hotBarrel({pos, k}) once per frame for mirage off a hot barrel
  reset(), stats(), quality hooks via ctx.settings.particles
 Listens to: mission:reset (reset), player:stance (dust on dropping prone), footstep (footPuff), truck:explode is NOT handled (trucks call explosion). */
import * as THREE from 'three';
import { heightAt, normalAt, surfaceAt } from '../world/height.js';
import { makeRng } from '../core/noise.js';
import { AMMO } from '../core/ammo.js';
import { atmosUniforms } from '../world/atmos.js';
import { loadAtlas, L_FLAME } from './atlas.js';
import { fxU } from './common.js';
import { Puffs, F, STRIDE } from './puffs.js';
import { Streaks, GRAIN, SPARK, EMBER, GLITTER, MOTE, FLARE } from './streaks.js';
import { Distort, HAZE, RING, WAKE } from './distort.js';
import { Ground, SCORCH, SHADOW, STRIKE, CRATER } from './ground.js';
import { Chips } from './chips.js';
import { Fireballs } from './fireball.js';
import { Space } from './space.js';
const HARDF = { rock: 1, wood: 1, concrete: 1, mud: 1, metal: 1, stone: 1, cloth: 1 }, WALLS = { mud: 1, concrete: 1, rock: 1 }, SAND = [0.62, 0.468, 0.312], PALE = [0.76, 0.575, 0.412], GRAVEL = [0.62, 0.505, 0.375], ROCK = [0.66, 0.56, 0.44], SOOT = [0.062, 0.056, 0.052], MUD = [0.63, 0.455, 0.285], CONC = [0.56, 0.53, 0.48], DIRT = [0.47, 0.36, 0.245], TAN = [0.40, 0.32, 0.235], GREY = [0.36, 0.34, 0.31], PALEG = [0.52, 0.51, 0.49], ALIAS = { mudbrick: 'mud', brick: 'mud', adobe: 'mud', plaster: 'mud', dirt: 'sand', concrete: 'concrete', cement: 'concrete', stone: 'rock', sheet: 'metal', corrugated: 'metal', tin: 'metal', fabric: 'cloth', canvas: 'cloth', tent: 'cloth', rope: 'cloth', leaves: 'foliage', palm: 'wood', flesh: 'body' }, v = new THREE.Vector3(), v2 = new THREE.Vector3(), t1 = new THREE.Vector3(), t2 = new THREE.Vector3(), nn = new THREE.Vector3(), md = new THREE.Vector3(), ma = new THREE.Vector3(), mb = new THREE.Vector3(), bn = new THREE.Vector3(), SIDES = [-1, 1], sv = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

// muzzle character per weapon: f flash size, n forward tongues, s brake jets per side, sl their length, em brightness, sm smoke, d ground dust, l light, vary = how much each shot differs
const MZ = { sniper: { f: 1, n: 3, s: 2, sl: 1, em: 1, sm: 1, d: 1, l: 1, vary: 0.2 }, amr: { f: 1.75, n: 4, s: 4, sl: 1.9, em: 1.25, sm: 1.7, d: 2.3, l: 2.6, vary: 0.2 }, dmr: { f: 0.72, n: 2, s: 1, sl: 0.7, em: 0.95, sm: 0.7, d: 0.6, l: 0.7, vary: 0.35 },
  ar: { f: 0.60, n: 2, s: 1, sl: 0.42, em: 1.7, sm: 0.35, d: 0.22, l: 0.45, vary: 0.8, auto: 1 }, ak: { f: 0.82, n: 2, s: 0, sl: 0, em: 2.0, sm: 0.45, d: 0.28, l: 0.6, vary: 0.8, auto: 1 }, smg: { f: 0.40, n: 1, s: 0, sl: 0, em: 1.6, sm: 0.25, d: 0.12, l: 0.3, vary: 0.95, auto: 1 }, rifle: { f: 0.70, n: 2, s: 0, sl: 0, em: 1.9, sm: 0.45, d: 0.3, l: 0.5, vary: 0.7, auto: 1 }, mounted: { f: 0.9, n: 3, s: 1, sl: 0.8, em: 1.1, sm: 0.7, d: 0.7, l: 0.9, vary: 0.5, auto: 1 } }; MZ.bolt = MZ.sniper;
// strike size follows AMMO.fx (0.25 pistol .. 1.6 heavy) and how much speed is left
const strike = (ammo, speed, energy) => { const a = AMMO[ammo]; if (a?.fx) return a.fx * (speed && a.v ? Math.max(0.25, Math.min(1, (speed / a.v) ** 1.5)) : 1); return Math.min(1.6, Math.max(0.12, energy > 20 ? energy / 4082 : energy)); };

export default async function init(ctx) {
  const rng = makeRng(((ctx.rng() * 1e9) | 0) ^ 0x51f1), R = (a, b) => a + (b - a) * rng(), Q = ctx.settings.particles;
  const atlas = await loadAtlas(ctx); fxU.fxNoise.value = atlas.noise;
  const space = new Space(ctx), puffs = new Puffs(ctx, atlas, rng, space), streaks = new Streaks(ctx, rng), distort = new Distort(ctx, rng), ground = new Ground(ctx, rng, space), chips = new Chips(ctx, rng), balls = new Fireballs(ctx); puffs.budget = { high: 26, medium: 16, low: 9 }[ctx.settings.quality] || 26;
  const lights = [new THREE.PointLight(0xffa04a, 0, 0, 2), new THREE.PointLight(0xffb060, 0, 14, 2)]; for (const l of lights) { l.position.set(0, -500, 0); l.castShadow = false; ctx.scene.add(l); } let flash = 0;
  const shafts = new Set(), fires = new Set(), smokes = new Set(), trails = [], wheels = new Map(), shocks = []; let ambT = 0, moteT = 0, camIn = false;
  const floorY = (x, y, z) => (ctx.solids ? ctx.solids.floorAt(x, z, y, 0.3) : heightAt(x, z));
  const frame = (n) => { nn.copy(n).normalize(); t1.set(Math.abs(nn.y) < 0.9 ? 0 : 1, Math.abs(nn.y) < 0.9 ? 1 : 0, 0).cross(nn).normalize(); t2.crossVectors(nn, t1); };
  const cone = (out, ang, sp) => { const a = R(0, 6.2832), s = Math.tan(ang) * Math.sqrt(rng()); return out.copy(nn).addScaledVector(t1, Math.cos(a) * s).addScaledVector(t2, Math.sin(a) * s).normalize().multiplyScalar(sp); };
  const flatten = (n) => { n.y = Math.abs(n.y) + 0.8; return n.normalize(); };

  const fx = {
    impact({ point, normal, dir, surface = 'sand', energy = 1, ammo, speed }) { surface = ALIAS[surface] || surface;
      const P = point, e = strike(ammo, speed, energy), k = Math.max(0.36, Math.pow(e, 0.62)), N = normal || UP; frame(N); const load = Math.min(1.7, 0.35 + 0.65 * e) * (puffs.n > puffs.max * 0.6 ? 0.5 : 1), cnt = (n) => Math.max(1, Math.round(n * (0.35 + 0.65 * Q) * load)); if (WALLS[surface] && Math.abs(N.y) < 0.6) ground.mark(STRIKE, P.x, P.y, P.z, R(0.10, 0.15) * k, 0.95, Math.atan2(N.x, N.z)); const wx = ctx.wind.vec.x, wz = ctx.wind.vec.z; let o;
      if (surface === 'sand' || surface === 'road' || surface === 'gravel' || surface === 'ground') {
        const gr = surface === 'gravel' ? 1 : surface === 'road' ? 0.6 : 0, C = gr ? GRAVEL : PALE, H = (gr ? 2.0 : 2.6) * k * R(0.85, 1.15);
        // tall narrow ejecta jet, tilted a little back along the bullet path
        v.copy(N).multiplyScalar(0.35).add(UP).normalize(); if (dir) { v.x -= dir.x * 0.10; v.z -= dir.z * 0.10; }
        for (let i = 0; i < (Q > 0.5 ? 2 : 1); i++) { o = puffs.add('jet', P.x, P.y - 0.03, P.z, wx * 0.03, 0, wz * 0.03, H * 0.80 * (1 - i * 0.25), H * 1.05 * (1 - i * 0.2), R(1.5, 1.9) * (0.8 + 0.2 * k), 0.92 - i * 0.2, C[0], C[1], C[2], 2); puffs.axis(o, v.x + R(-0.10, 0.10) * (1 + i), v.y, v.z + R(-0.08, 0.08), R(0.95, 1.2)); }
        for (let i = 0; i < cnt(5); i++) { cone(v2, 0.7, R(0.4, 1.7) * k); puffs.add('dust', P.x + v2.x * 0.04, P.y + 0.06, P.z + v2.z * 0.04, v2.x, v2.y * 0.6, v2.z, 0.10 * k, R(0.8, 1.4) * k, R(1.4, 2.6), 0.5, C[0], C[1], C[2], 2); }
        for (let i = 0; i < cnt(4); i++) puffs.add('wisp', P.x, P.y + R(0.2, 0.75) * H * 0.7, P.z, wx * 0.2 + R(-0.2, 0.2), R(0.1, 0.5), wz * 0.2 + R(-0.2, 0.2), 0.22 * k, R(1.1, 2.1) * k, R(3.2, 5.6), 0.30, C[0], C[1], C[2], 1); // lingering haze that shows the wind
        for (let i = 0; i < cnt(gr ? 44 : 34); i++) { cone(v2, rng() < 0.6 ? 0.28 : 0.85, R(1.5, 7.2) * k * Math.sqrt(rng())); streaks.add(GRAIN, P.x, P.y + 0.02, P.z, v2.x, v2.y, v2.z, R(0.004, gr && rng() < 0.4 ? 0.022 : 0.011), R(0.7, 1.6), 0.9, C[0] * 0.8, C[1] * 0.78, C[2] * 0.76, 0, 1, 0.8, gr ? 0.25 : 0, 0.014); }
        if (e > 1.15) { for (let i = 0; i < cnt(9); i++) { cone(v2, 0.9, R(1.5, 5.5)); puffs.add('dustBall', P.x, P.y + 0.08, P.z, v2.x, v2.y * 0.7, v2.z, 0.2, R(1.2, 2.4), R(1.6, 3.4), 0.5, C[0], C[1], C[2], 2); } for (let i = 0; i < cnt(14); i++) { cone(v2, 0.55, R(3, 11)); chips.add('sand', P.x, P.y + 0.05, P.z, v2.x, v2.y, v2.z, R(0.015, 0.06), R(3, 6)); } }
        if (gr) for (let i = 0; i < cnt(7); i++) { cone(v2, 0.8, R(1.5, 5) * k); chips.add('rock', P.x, P.y + 0.03, P.z, v2.x, v2.y, v2.z, R(0.008, 0.026), R(3, 6)); }
        ground.mark(STRIKE, P.x, P.y, P.z, R(0.13, 0.2) * k, 0.8);
      } else if (surface === 'mud' || surface === 'concrete') { // sun-dried brick or render: a hard ochre burst, crumbs and straw, dust that runs down the wall
        const C = surface === 'mud' ? MUD : CONC;
        for (let i = 0; i < cnt(6); i++) { cone(v2, 0.42, R(1.2, 3.4) * k); puffs.add('dustBall', P.x + nn.x * 0.02, P.y, P.z + nn.z * 0.02, v2.x, v2.y + 0.1, v2.z, 0.09 * k, R(0.6, 1.25) * k, R(0.9, 2.1), 0.78, C[0], C[1], C[2], 2); }
        for (let i = 0; i < cnt(5); i++) { cone(v2, 0.9, R(0.3, 1.1)); const o2 = puffs.add('dust', P.x + nn.x * 0.06, P.y - R(0, 0.12), P.z + nn.z * 0.06, v2.x, -R(0.1, 0.5), v2.z, 0.12, R(0.7, 1.35) * k, R(1.8, 3.6), 0.30, C[0], C[1], C[2], 1); puffs.set(o2, F.RISE, -0.18); }
        for (let i = 0; i < cnt(18); i++) { cone(v2, 0.95, R(1, 6.5) * k * (0.3 + 0.7 * rng())); chips.add(surface === 'mud' ? (rng() < 0.25 ? 'straw' : 'mud') : 'concrete', P.x + nn.x * 0.03, P.y + nn.y * 0.03, P.z + nn.z * 0.03, v2.x, v2.y + 0.3, v2.z, R(0.010, 0.048) * k, R(4, 9)); }
        for (let i = 0; i < cnt(30); i++) { cone(v2, 0.9, R(0.8, 7) * k * rng()); streaks.add(GRAIN, P.x, P.y, P.z, v2.x, v2.y, v2.z, R(0.002, 0.008), R(0.5, 1.4), 0.9, C[0] * 0.85, C[1] * 0.85, C[2] * 0.85, 0, 1, 0.8, 0.15); }
        for (let i = 0; i < cnt(7); i++) { const q = R(0, 0.25), a = R(0, 6.28); streaks.add(GRAIN, P.x + nn.x * 0.03 + t1.x * Math.cos(a) * q, P.y + Math.sin(a) * q, P.z + nn.z * 0.03 + t1.z * Math.cos(a) * q, nn.x * 0.15, 0, nn.z * 0.15, R(0.004, 0.010), R(0.8, 1.6), 0.9, C[0] * 0.8, C[1] * 0.8, C[2] * 0.8, 0, 1, 0.4, 0.15); }
      } else if (surface === 'foliage') { for (let i = 0; i < cnt(9); i++) { cone(v2, 1.1, R(0.5, 2.5)); chips.add('leaf', P.x, P.y, P.z, v2.x, v2.y, v2.z, R(0.01, 0.03), R(3, 6)); } puffs.add('dust', P.x, P.y, P.z, 0, 0.2, 0, 0.12, 0.7, 1.4, 0.22, SAND[0], SAND[1], SAND[2], 1);
      } else if (surface === 'rock') {
        for (let i = 0; i < cnt(4); i++) { cone(v2, 0.45, R(1.4, 3.4) * k); puffs.add('dustBall', P.x, P.y, P.z, v2.x, v2.y, v2.z, 0.09 * k, R(0.7, 1.35) * k, R(0.9, 1.9), 0.80, ROCK[0], ROCK[1], ROCK[2], 2); }
        for (let i = 0; i < cnt(3); i++) { cone(v2, 0.6, R(0.4, 1.2)); puffs.add('wisp', P.x, P.y, P.z, v2.x, v2.y + 0.2, v2.z, 0.14, R(1.0, 1.8) * k, R(2.4, 4), 0.30, ROCK[0], ROCK[1], ROCK[2], 1); }
        for (let i = 0; i < cnt(14); i++) { cone(v2, 0.95, R(2, 9) * k * (0.4 + 0.6 * rng())); chips.add('rock', P.x + nn.x * 0.03, P.y + nn.y * 0.03, P.z + nn.z * 0.03, v2.x, v2.y + 0.5, v2.z, R(0.010, 0.050) * k, R(3, 7)); }
        for (let i = 0; i < cnt(22); i++) { cone(v2, 0.9, R(2, 9) * k); streaks.add(GRAIN, P.x, P.y, P.z, v2.x, v2.y, v2.z, R(0.003, 0.010), R(0.6, 1.3), 0.9, ROCK[0] * 0.8, ROCK[1] * 0.8, ROCK[2] * 0.8, 0, 1, 0.6, 0.3); } this.sparks({ pos: P, normal: N, dir, count: cnt(7), speed: 9, life: 0.28 });
      } else if (surface === 'metal') {
        this.sparks({ pos: P, normal: N, dir, count: cnt(52) * k, speed: 13, life: 0.75 }); streaks.add(FLARE, P.x + nn.x * 0.03, P.y + nn.y * 0.03, P.z + nn.z * 0.03, 0, 0, 0, 0.26 * k, 0.05, 1, 3, 1.5, 0.5, 2.6, 0, 0, 0, 0);
        for (let i = 0; i < cnt(3); i++) { cone(v2, 0.7, R(0.8, 2.6) * k); puffs.add('dust', P.x + nn.x * 0.05, P.y, P.z + nn.z * 0.05, v2.x, v2.y + 0.1, v2.z, 0.12, R(0.6, 1.2) * k, R(0.9, 2.0), 0.45, 0.62, 0.50, 0.37, 2); }
        for (let i = 0; i < cnt(3); i++) { cone(v2, 0.4, R(0.8, 2.4)); puffs.add('wisp', P.x, P.y, P.z, v2.x, v2.y + 0.2, v2.z, 0.08, R(0.5, 1.0) * k, R(0.9, 1.9), 0.50, 0.42, 0.37, 0.32, 1); } // paint and rust dust
        for (let i = 0; i < cnt(6); i++) { cone(v2, 0.8, R(1.5, 5)); chips.add('metal', P.x, P.y, P.z, v2.x, v2.y, v2.z, R(0.004, 0.012), R(2, 4)); }
      } else if (surface === 'glass') this.glass({ pos: P, normal: N, size: 0.35 * k, vel: dir ? v2.copy(dir).multiplyScalar(2.2) : null });
      else if (surface === 'wood') { for (let i = 0; i < cnt(3); i++) { cone(v2, 0.5, R(0.7, 2)); puffs.add('dust', P.x, P.y, P.z, v2.x, v2.y, v2.z, 0.08, R(0.55, 1.0) * k, R(0.8, 1.7), 0.6, 0.56, 0.44, 0.31, 1); } for (let i = 0; i < cnt(15); i++) { cone(v2, 0.8, R(1.5, 6.5) * k); chips.add('wood', P.x, P.y, P.z, v2.x, v2.y + 0.4, v2.z, R(0.008, 0.026), R(3, 7)); } }
      else if (surface === 'rubber') { for (let i = 0; i < cnt(5); i++) { cone(v2, 0.6, R(0.8, 3.2)); puffs.add('dust', P.x, P.y, P.z, v2.x, v2.y, v2.z, 0.10, R(0.7, 1.3) * k, R(0.9, 2.0), 0.6, SAND[0], SAND[1], SAND[2], 1); } for (let i = 0; i < cnt(8); i++) { cone(v2, 0.8, R(1, 5)); chips.add('rubber', P.x, P.y, P.z, v2.x, v2.y, v2.z, R(0.006, 0.02), R(2, 5)); } }
      else { // cloth, body: only dust beaten out of the clothing, both sides
        for (let s = 0; s < 2; s++) for (let i = 0; i < cnt(s ? 4 : 5); i++) { cone(v2, 0.55, R(0.7, 2.6) * k); if (s && dir) v2.set(dir.x * R(0.8, 2.6) + R(-0.5, 0.5), dir.y + R(0, 0.7), dir.z * R(0.8, 2.6) + R(-0.5, 0.5)); puffs.add('dust', P.x + (s && dir ? dir.x * 0.25 : 0), P.y, P.z + (s && dir ? dir.z * 0.25 : 0), v2.x, v2.y + 0.25, v2.z, 0.12, R(0.65, 1.25) * k, R(1.0, 2.2), 0.68, 0.70, 0.57, 0.41, 2); }
        for (let i = 0; i < cnt(12); i++) { cone(v2, 0.8, R(0.5, 3)); streaks.add(MOTE, P.x, P.y, P.z, v2.x, v2.y, v2.z, R(0.004, 0.009), R(0.6, 1.2), 0.8, 0.5, 0.42, 0.32, 0, 0.5, 3); }
      }
    },
    sparks({ pos, normal = UP, dir, count = 16, speed = 9, life = 0.6 }) {
      frame(normal); if (dir) { const d = dir.x * nn.x + dir.y * nn.y + dir.z * nn.z; nn.set(nn.x * 0.8 + (dir.x - 2 * d * nn.x) * 0.55, nn.y * 0.8 + (dir.y - 2 * d * nn.y) * 0.55, nn.z * 0.8 + (dir.z - 2 * d * nn.z) * 0.55); frame(v.copy(nn)); }
      for (let i = 0; i < count; i++) { cone(v2, 0.95, speed * (0.15 + 0.85 * rng() ** 1.6)); streaks.add(SPARK, pos.x, pos.y, pos.z, v2.x, v2.y + 0.6, v2.z, R(0.0025, 0.006), life * (0.25 + 1.1 * rng() ** 2), 1, 1.0, R(0.38, 0.56), R(0.08, 0.18), R(4, 11), 1, 1.3, 0.42, 0.024); }
    },
    glass({ pos, normal = UP, size = 0.5, vel }) {
      frame(normal); const n = Math.round(26 * (0.4 + 0.6 * Q) * Math.min(3, 0.5 + size)); for (let i = 0; i < n; i++) { cone(v2, 1.0, R(0.6, 4.5)); if (rng() < 0.4) v2.negate(); if (vel) v2.add(vel); const x = pos.x + (t1.x * R(-1, 1) + t2.x * R(-1, 1)) * size * 0.5, y = pos.y + (t1.y * R(-1, 1) + t2.y * R(-1, 1)) * size * 0.5, z = pos.z + (t1.z * R(-1, 1) + t2.z * R(-1, 1)) * size * 0.5; if (i % 2) streaks.add(GLITTER, x, y, z, v2.x, v2.y + 0.5, v2.z, R(0.006, 0.014), R(0.7, 1.5), 1, 1.0, 0.96, 0.88, R(3, 9), 1, 0.5, 0.25, 0.006); else chips.add('glass', x, y, z, v2.x, v2.y + 0.4, v2.z, R(0.008, 0.032), R(2.5, 5)); }
      for (let i = 0; i < 3; i++) { cone(v2, 0.8, R(0.3, 1.2)); puffs.add('wisp', pos.x, pos.y, pos.z, v2.x, v2.y, v2.z, 0.15, R(0.5, 0.9), R(0.6, 1.1), 0.16, 0.7, 0.72, 0.72, 1); }
    },
    muzzle({ pos, dir, kind = 'sniper', groundPoint }) {
      if (kind === 'rpg' || kind === 'launcher') { this.launch({ pos, dir }); return; } const K = MZ[kind] || MZ.rifle, P = pos, sh = 1 - K.vary * 0.6 * rng(), big = K.f * sh, busy = puffs.n > puffs.max * 0.55 || (K.auto && Q < 0.5); frame(dir); const D = md.copy(nn), A = ma.copy(t1), B = mb.copy(t2); if (Math.abs(A.y) > Math.abs(B.y)) { A.copy(t2); B.copy(t1); } // A = horizontal side axis
      const jet = (dx, dy, dz, len, wid, em, life) => { const o = puffs.add('flash', P.x + D.x * 0.02, P.y + D.y * 0.02, P.z + D.z * 0.02, 0, 0, 0, wid, wid * 1.25, life, 0.95, 0.3, 0.25, 0.2, 2); puffs.axis(o, dx, dy, dz, len / wid); puffs.set(o, F.EM, em * K.em); puffs.set(o, F.FOFF, R(0, 56)); };
      const n = K.auto && rng() < 0.3 ? 1 : K.n; for (let i = 0; i < n; i++) { const w = i ? 0.34 : K.auto ? 0.14 : 0; jet(D.x + R(-w, w), D.y + R(-w, w), D.z + R(-w, w), R(0.55, 0.95) * big * (1 - i * 0.18), R(0.32, 0.46) * big, R(1.6, 2.6), K.auto ? 0.05 : R(0.030, 0.046)); }
      for (const s of SIDES) for (let i = 0; i < K.s; i++) { const b = 0.12 + i * (K.s > 2 ? 0.20 : 0.35); jet(A.x * s - D.x * b + R(-0.1, 0.1), A.y * s - D.y * b + R(-0.12, 0.2), A.z * s - D.z * b, R(0.4, 0.75) * K.sl * sh, R(0.22, 0.34) * Math.max(0.5, K.sl) * sh, R(1.3, 2.4), R(0.028, 0.042)); }
      streaks.add(FLARE, P.x + D.x * 0.08, P.y + D.y * 0.08, P.z + D.z * 0.08, 0, 0, 0, 0.17 * big, 0.034, 1, 3.4, 1.7, 0.6, 2.6 * K.em, 0, 0, 0, 0); streaks.add(FLARE, P.x + D.x * 0.05, P.y + D.y * 0.05, P.z + D.z * 0.05, 0, 0, 0, 0.75 * big + 0.12, 0.045, 1, 1.0, 0.42, 0.13, 0.42 * K.em, 0, 0, 0, 0);
      const sp = K.auto ? (rng() < 0.35 ? 2 : 0) : 7 * big; for (let i = 0; i < sp; i++) { frame(D); cone(v2, 0.35, R(8, 30)); streaks.add(SPARK, P.x, P.y, P.z, v2.x, v2.y, v2.z, 0.003, R(0.04, 0.12), 1, 1, 0.5, 0.18, 14, 0.5, 6, 0, 0.008); }
      lights[1].position.set(P.x + D.x * 0.3, P.y + 0.5, P.z + D.z * 0.3); flash = K.l * sh; flashAge = 0;
      const S = (dx, dy, dz, spd, s1, life, al) => puffs.add('wisp', P.x + dx * 0.10, P.y + dy * 0.10, P.z + dz * 0.10, dx * spd, dy * spd, dz * spd, 0.07 * Math.max(0.5, big), s1 * Math.max(0.45, big), life, al, 0.60, 0.59, 0.57, K.auto ? 1 : 2);
      if (K.auto) { if (!busy || rng() < 0.4) S(D.x + R(-0.15, 0.15), D.y + R(-0.05, 0.2), D.z + R(-0.15, 0.15), R(2, 7), R(0.6, 1.2), R(0.5, 1.3), 0.15); } else { for (let i = 0; i < Math.round(5 * K.sm); i++) S(D.x + R(-0.12, 0.12), D.y + R(-0.08, 0.12), D.z + R(-0.12, 0.12), R(3, 13), R(0.5, 1.1), R(0.6, 1.7), 0.17); for (const s of SIDES) for (let i = 0; i < Math.round(3 * K.sm); i++) S(A.x * s - D.x * 0.3 + R(-0.2, 0.2), A.y * s + R(-0.1, 0.25), A.z * s - D.z * 0.3 + R(-0.2, 0.2), R(3, 8) * K.sl, R(0.45, 0.9), R(0.6, 1.5), 0.20); }
      if (!K.auto) distort.add(RING, P.x, P.y, P.z, 0, 0, 0, 0.1, 2.6 * big, 0.09, 0.02 * big); if (!K.auto || rng() < 0.25) distort.add(HAZE, P.x + D.x * 0.2, P.y + 0.08, P.z + D.z * 0.2, D.x * 2, 0.5, D.z * 2, 0.12, 0.42, 0.8, 0.010 * Math.min(1, big));
      // dust sheet kicked up under the barrel: races out sideways and forward along the ground, then hangs
      const gy = groundPoint ? groundPoint.y : floorY(P.x, P.y, P.z), hgt = P.y - gy, reach = 1.1 + 0.6 * Math.min(2, K.d); if (hgt < reach && (!K.auto || rng() < 0.45)) {
        const near = Math.max(0.12, 1 - hgt / reach) * K.d * (space.roofAt(P.x, P.z) ? 0.35 : 1), sz = Math.min(1.7, 0.55 + 0.5 * near), gx = groundPoint?.x ?? P.x + D.x * 0.15, gz = groundPoint?.z ?? P.z + D.z * 0.15, C = PALE, al = Math.min(0.62, 0.55 * near + 0.05), nn_ = Math.round(Math.min(60, 30 * near) * (0.4 + 0.6 * Q) * (busy ? 0.5 : 1));
        for (let i = 0; i < nn_; i++) { const sd = i & 1 ? 1 : -1, spd = R(1.2, 5.2) * Math.min(1.8, near), fw = R(-0.45, 1.0); const ex = A.x * sd + D.x * fw, ez = A.z * sd + D.z * fw, o = R(0.05, 0.5); const x = gx + ex * o, z = gz + ez * o; puffs.add(i % 3 ? 'dust' : 'dustBall', x, Math.max(gy - 0.3, heightAt(x, z)) + 0.03, z, ex * spd, R(0.15, 0.8) * Math.min(1.8, near), ez * spd, 0.16, R(0.7, 1.7) * sz, R(1.0, 3.0), al, C[0], C[1], C[2], K.auto ? 1 : 2); }
        if (!K.auto) for (let i = 0; i < Math.round(5 * Math.min(2, K.d)); i++) { const sd = i & 1 ? 1 : -1; puffs.add('dustThin', gx + A.x * sd * R(0.3, 0.9), gy + 0.08, gz + A.z * sd * R(0.3, 0.9) + D.z * 0.4, A.x * sd * 0.8, 0.12, A.z * sd * 0.8 + D.z * 0.5, 0.4, R(1.6, 2.8) * sz, R(2.6, 5.0), Math.min(0.3, 0.22 * near), C[0], C[1], C[2], 1); }
        for (let i = 0; i < Math.min(50, 26 * near); i++) { const a = R(0, 6.28), spd = R(1, 5) * near; streaks.add(GRAIN, gx + R(-0.25, 0.25), gy + 0.02, gz + R(-0.25, 0.25), Math.cos(a) * spd, R(0.5, 2.4) * near, Math.sin(a) * spd, R(0.002, 0.006), R(0.4, 0.9), 0.9, C[0] * 0.8, C[1] * 0.8, C[2] * 0.8, 0, 1, 1.5, 0.1); }
      }
    },
    /** launcher: small ejection puff at the front; the back blast is a separate call because only the weapon knows where its rear end is */
    launch({ pos: P, dir }) { frame(dir); streaks.add(FLARE, P.x, P.y, P.z, 0, 0, 0, 0.55, 0.06, 1, 1.0, 0.5, 0.2, 1.2, 0, 0, 0, 0); for (let i = 0; i < 9; i++) { cone(v2, 0.35, R(2, 11)); puffs.add('dustBall', P.x, P.y, P.z, v2.x, v2.y, v2.z, 0.14, R(0.8, 1.7), R(1.0, 2.6), 0.34, 0.66, 0.65, 0.63, 2); } lights[1].position.set(P.x, P.y + 0.3, P.z); flash = 1.4; flashAge = 0; },
    backblast({ pos: P, dir }) {
      frame(dir); const D = md.copy(nn), n = 0.4 + 0.6 * Q, wall = ctx.hit?.cast?.(P, D, 7, 'camera'), max = wall ? Math.max(0.3, wall.t) : 9; void max;
      for (let i = 0; i < 4; i++) { const o = puffs.add('flash', P.x, P.y, P.z, 0, 0, 0, R(0.4, 0.6), 0.8, R(0.05, 0.09), 0.95, 0.3, 0.25, 0.2, 2); puffs.axis(o, D.x + R(-0.15, 0.15), D.y + R(-0.15, 0.15), D.z + R(-0.15, 0.15), R(2.2, 3.6)); puffs.set(o, F.EM, R(1.8, 2.8)); puffs.set(o, F.FOFF, R(0, 56)); }
      streaks.add(FLARE, P.x + D.x * 0.3, P.y, P.z + D.z * 0.3, 0, 0, 0, 1.5, 0.08, 1, 1.0, 0.5, 0.18, 1.1, 0, 0, 0, 0); lights[1].position.set(P.x + D.x * 0.5, P.y + 0.4, P.z + D.z * 0.5); flash = 2.2; flashAge = 0;
      for (let i = 0; i < Math.round(30 * n); i++) { frame(D); cone(v2, 0.24, R(4, 26)); const lim = wall ? Math.min(1, wall.t / 5) : 1; puffs.add(i % 2 ? 'dustBall' : 'wisp', P.x + D.x * 0.2, P.y, P.z + D.z * 0.2, v2.x * lim, v2.y * lim, v2.z * lim, 0.25, R(1.2, 2.9), R(1.3, 3.6), 0.38, 0.62, 0.60, 0.57, 2); }
      const g = floorY(P.x, P.y, P.z), h = P.y - g; if (h < 2.4) for (let i = 0; i < Math.round(26 * n); i++) { const d = R(0.6, 5) * (wall ? Math.min(1, wall.t / 5) : 1), sd = R(-1, 1), x = P.x + D.x * d - D.z * sd * d * 0.35, z = P.z + D.z * d + D.x * sd * d * 0.35; puffs.add(i % 3 ? 'dust' : 'dustBall', x, floorY(x, P.y, z) + 0.05, z, D.x * R(1, 7) - D.z * sd * 3, R(0.3, 1.6), D.z * R(1, 7) + D.x * sd * 3, 0.3, R(1.4, 3.2), R(1.6, 4.2), 0.42, PALE[0], PALE[1], PALE[2], 2); }
      for (let i = 0; i < 4; i++) distort.add(HAZE, P.x + D.x * i * 0.5, P.y + 0.1, P.z + D.z * i * 0.5, D.x * 3, 0.6, D.z * 3, 0.3, 1.1, 1.0, 0.03);
    },
    rocketTrail(rocket) {
      let t = rockets.find((q) => !q.on); if (!t) { t = { on: false, last: new THREE.Vector3(), acc: 0, update(p, vel, boosting = true) { if (t.on) rocketStep(t, p, vel, boosting); }, end() { t.on = false; } }; rockets.push(t); } t.on = true; t.first = true; t.acc = 0; t.age = 0; t.seed = rng(); const p = rocket?.pos || rocket?.position; if (p) { t.last.copy(p); t.first = false; } return t;
    },
    /** still dust hanging in a room (or anywhere): size = box in metres (number or {x,y,z}), n = how many */
    motes({ pos, size = 4, count = 40, life = 9 }) { const sx = size.x ?? size, sy = size.y ?? size * 0.6, sz = size.z ?? size; for (let i = 0; i < Math.round(count * (0.3 + 0.7 * Q)); i++) streaks.add(MOTE, pos.x + R(-0.5, 0.5) * sx, pos.y + R(-0.5, 0.5) * sy, pos.z + R(-0.5, 0.5) * sz, 0, 0, 0, R(0.0015, 0.0035), life * R(0.5, 1.2), 0.7, 0.8, 0.68, 0.5, 0, 0, 0.6, 0, 0.004); },
    /** faint sunbeam: from window/hole centre, along the sun, w x h opening. Returns {set(k), stop()} */
    lightShaft({ pos, width = 0.8, height = 0.9, length = 4, intensity = 1 }) { const s = { pos: new THREE.Vector3().copy(pos), width, height, length, k: intensity, seed: rng(), set(k) { s.k = k; }, stop() { shafts.delete(s); } }; shafts.add(s); return s; },
    groundY: (x, z) => heightAt(x, z),
    indoors(p) { return space.indoors(p.x, p.y, p.z); },
    /** thin smoke curling from an open chamber / ejected case */
    casingSmoke({ pos, vel }) { for (let i = 0; i < 3; i++) puffs.add('wisp', pos.x, pos.y, pos.z, (vel?.x || 0) * 0.15 + R(-0.05, 0.05), R(0.15, 0.4), (vel?.z || 0) * 0.15 + R(-0.05, 0.05), 0.015, R(0.10, 0.22), R(0.8, 1.8), 0.22, 0.62, 0.62, 0.62, 1); },
    trail(bullet, { tracer = bullet?.tracer ?? false } = {}) {
      let t = trails.find((q) => !q.on); if (!t) { t = { last: new THREE.Vector3(), on: false }; t.update = (p) => { if (t.on) step(t, p); }; t.end = () => { t.on = false; }; trails.push(t); } t.on = true; t.tracer = tracer; t.first = true; t.n = 0; const p0 = bullet?.pos || bullet?.position; if (p0) { t.last.copy(p0); t.first = false; } return t;
    },
    tracer(from, to, k = 1) { streaks.now(from.x, from.y, from.z, to.x, to.y, to.z, 0.05 * k, 1, 1, 0.42, 0.14, 9 * k); },
    dust({ pos, vel, size = 1, amount = 1, color }) { const C = color?.isColor ? [color.r, color.g, color.b] : color || SAND, n = Math.max(1, Math.round((2 + 5 * amount) * (0.4 + 0.6 * Q))); for (let i = 0; i < n; i++) puffs.add(i % 3 ? 'dust' : 'dustBall', pos.x + R(-0.25, 0.25) * size, pos.y + R(0, 0.15) * size, pos.z + R(-0.25, 0.25) * size, (vel?.x || 0) * R(0.3, 1) + R(-0.6, 0.6) * size, (vel?.y || 0) * R(0.3, 1) + R(0.05, 0.6) * size, (vel?.z || 0) * R(0.3, 1) + R(-0.6, 0.6) * size, 0.22 * size, R(0.8, 1.5) * size, R(1.2, 2.8), 0.36 * Math.min(1.4, amount), C[0], C[1], C[2], 1); },
    footPuff({ pos, speed = 2, surface = 'sand' }) {
      const k = Math.min(1.5, 0.25 + speed * 0.2) * (surface === 'sand' ? 1 : HARDF[surface] ? 0.2 : 0.75), C = surface === 'sand' ? PALE : GRAVEL; if (k < 0.3) return; const n = Math.max(2, Math.round(6 * k * (0.4 + 0.6 * Q))), pv = ctx.player?.vel;
      for (let i = 0; i < n; i++) { const a = R(0, 6.28); puffs.add(i % 3 ? 'dust' : 'dustBall', pos.x + Math.cos(a) * 0.05, pos.y + 0.06, pos.z + Math.sin(a) * 0.05, Math.cos(a) * R(0.2, 0.8) * k - (pv?.x || 0) * 0.10, R(0.15, 0.55) * k, Math.sin(a) * R(0.2, 0.8) * k - (pv?.z || 0) * 0.10, 0.12, R(0.5, 0.95) * k, R(0.9, 2.0), 0.62 * Math.min(1, k), C[0], C[1], C[2], 1); }
      if (speed > 2.5) for (let i = 0; i < 7 * k; i++) streaks.add(GRAIN, pos.x, pos.y + 0.02, pos.z, R(-0.8, 0.8) - (pv?.x || 0) * 0.25, R(0.5, 2.0), R(-0.8, 0.8) - (pv?.z || 0) * 0.25, R(0.002, 0.006), R(0.3, 0.7), 0.9, C[0] * 0.8, C[1] * 0.8, C[2] * 0.8, 0, 1, 1, 0.1);
    },
    proneDust({ pos, dir }) { const dx = dir?.x || 0, dz = dir?.z ?? -1; for (let i = 0; i < Math.round(24 * (0.4 + 0.6 * Q)); i++) { const s = i & 1 ? 1 : -1, l = R(-0.7, 0.8), x = pos.x + dx * l - dz * s * R(0.15, 0.35), z = pos.z + dz * l + dx * s * R(0.15, 0.35); puffs.add(i % 3 ? 'dust' : 'dustThin', x, floorY(x, pos.y, z) + 0.08, z, -dz * s * R(0.5, 1.9), R(0.15, 0.6), dx * s * R(0.5, 1.9), 0.22, R(0.8, 1.6), R(1.3, 3.2), 0.52, PALE[0], PALE[1], PALE[2], 1); } },
    wheelDust(id, { pos, vel, amount = 1 }) {
      let w = wheels.get(id); if (!w) { w = { x: pos.x, z: pos.z, acc: 0, t: 0 }; wheels.set(id, w); } const dx = pos.x - w.x, dz = pos.z - w.z, d = Math.hypot(dx, dz); w.x = pos.x; w.z = pos.z; if (d > 6 || amount <= 0) return; const sp = Math.hypot(vel?.x || 0, vel?.z || 0); if (sp < 0.4) return; w.acc += d * Math.min(1.3, 0.35 + sp * 0.09) * (0.45 + 0.55 * Q); const k = Math.min(1.35, sp / 8) * amount;
      const gap = amount < 0.7 ? 2.6 : 1.35; while (w.acc > gap) { w.acc -= gap; const f = rng(), x = pos.x - dx * f, z = pos.z - dz * f, y = pos.y ?? heightAt(x, z), C = PALE, vx = vel?.x || 0, vz = vel?.z || 0;
        puffs.add(rng() < 0.4 ? 'dustBall' : 'dust', x + R(-0.2, 0.2), y + 0.15, z + R(-0.2, 0.2), vx * R(0.12, 0.42) + R(-0.7, 0.7), R(0.9, 3.2) * k, vz * R(0.12, 0.42) + R(-0.7, 0.7), R(0.7, 1.2), R(3.2, 5.4) * (0.6 + 0.4 * k), R(2.6, 5.0), 0.62 * k, C[0], C[1], C[2], 1);        // dense curl right behind the tyre
        if ((w.t++ & 1) === 0) { const o = puffs.add('dustThin', x, y + R(0.5, 1.6), z, vx * R(0.08, 0.25) + R(-0.5, 0.5), R(0.5, 1.6), vz * 0.1 + R(-0.4, 0.4), R(1.2, 2.2), R(6, 10.5), R(8, 13), 0.36 * k, C[0], C[1], C[2], 0); puffs.set(o, F.RISE, R(0.06, 0.28)); }     // long hanging plume
        if (rng() < 0.6) streaks.add(GRAIN, x, y + 0.05, z, -vx * 0.15 + R(-1, 1), R(1, 3.2) * k, R(-1, 1), R(0.008, 0.022), R(0.5, 0.9), 0.9, 0.42, 0.33, 0.24, 0, 1, 0.4, 0.2);
      }
    },
    debris({ pos, vel, count = 10, kind = 'metal', size = 0.06, speed = 6 }) { for (let i = 0; i < Math.round(count * (0.5 + 0.5 * Q)); i++) { const a = R(0, 6.28), up = R(0.3, 1.1), s = speed * R(0.3, 1); chips.add(kind, pos.x, pos.y, pos.z, (vel?.x || 0) + Math.cos(a) * s, (vel?.y || 0) + up * s, (vel?.z || 0) + Math.sin(a) * s, size * R(0.35, 1.5), R(5, 11)); } },
    scorch({ pos, radius = 4 }) { ground.mark(SCORCH, pos.x, heightAt(pos.x, pos.z), pos.z, radius * 1.5, 1); },
    fire(o = {}) { const f = { o, k: 1, t: R(0, 9), acc: 0, em: 0, age: 0, stopT: -1, pos: new THREE.Vector3(), cards: Array.from({ length: 6 }, (_, i) => ({ a: R(0, 6.28), r: i ? R(0.15, 0.55) : 0, s: i ? R(0.45, 0.95) : 1.05, ph: R(0, 64), sp: R(24, 33), fl: rng() < 0.5 ? -1 : 1, seed: rng() })), set(k) { f.k = typeof k === 'number' ? k : (k?.size ?? k?.intensity ?? f.k); }, stop() { if (f.stopT < 0) f.stopT = 0; } }; fires.add(f); place(f); ctx.events.emit('fx:fire', { handle: f }); return f; },
    smoke(o = {}) { const s = { o, k: o.intensity ?? 1, acc: R(0, 1), pos: new THREE.Vector3(), age: 0, dead: false, col: o.color?.isColor ? [o.color.r, o.color.g, o.color.b] : Array.isArray(o.color) ? o.color : SOOT, set(k) { s.k = typeof k === 'number' ? k : (k?.intensity ?? s.k); }, stop() { s.dead = true; } }; smokes.add(s); place(s); return s; },
    explosion({ pos, vel, size = 1, seed, kind = 'fuel', normal, surface, kicks = true }) {
      if (kind !== 'fuel') return blast(kind, pos, vel, size, seed, normal, ALIAS[surface] || surface, kicks);
      const P = pos, S = size, gy = heightAt(P.x, P.z), sd = seed ?? (rng() * 1e9) | 0; const f = balls.spawn(v.set(P.x, Math.max(gy, P.y - 0.6), P.z), S, sd, vel); f.gy = gy - 1.5; f.sun = 1; shocks.push({ f, t: 0, x: P.x, y: gy, z: P.z, S, smoked: 0, vx: vel?.x || 0, vz: vel?.z || 0 });
      distort.add(RING, P.x, gy + 2 * S, P.z, 0, 0, 0, 1, 62 * S, 0.34, 0.34 * S); ground.mark(SCORCH, P.x, gy, P.z, 7.5 * S, 1);
      const wx = ctx.wind.vec.x, wz = ctx.wind.vec.z, q = 0.45 + 0.55 * Q;
      for (let i = 0; i < Math.round(38 * q); i++) { const a = i / 38 / q * 6.283 + R(-0.1, 0.1), sp = R(13, 25) * S, x = P.x + Math.cos(a) * 3 * S, z = P.z + Math.sin(a) * 3 * S; puffs.add(i % 2 ? 'dustBall' : 'dust', x, heightAt(x, z) + 0.5, z, Math.cos(a) * sp, R(0.3, 2.0), Math.sin(a) * sp, 1.2 * S, R(3.4, 6) * S, R(3.5, 7), 0.28, SAND[0], SAND[1], SAND[2], 2); } // ground hugging blast ring
      for (let i = 0; i < Math.round(16 * q); i++) { const a = R(0, 6.283), d = R(3, 12) * S; puffs.add('dustThin', P.x + Math.cos(a) * d, gy + R(0.5, 2), P.z + Math.sin(a) * d, Math.cos(a) * R(1, 4), R(0.3, 1.2), Math.sin(a) * R(1, 4), 3 * S, R(8, 13) * S, R(9, 17), 0.20, SAND[0], SAND[1], SAND[2], 1); }
      for (let i = 0; i < Math.round(15 * q); i++) { const a = R(0, 6.283), up = R(0.35, 1.5), s = R(8, 21) * Math.sqrt(S); chips.add('burning', P.x, P.y + 0.8, P.z, Math.cos(a) * s, up * s * 0.75, Math.sin(a) * s, R(0.09, 0.32), R(9, 18)); }
      for (let i = 0; i < Math.round(46 * q); i++) { const a = R(0, 6.283), s = R(5, 26) * Math.sqrt(S); chips.add(rng() < 0.7 ? 'metal' : 'rock', P.x, P.y + 0.6, P.z, Math.cos(a) * s, R(3, 16), Math.sin(a) * s, R(0.03, 0.16), R(6, 13)); }
      for (let i = 0; i < Math.round(110 * q); i++) { const a = R(0, 6.283), s = R(3, 24); streaks.add(i % 3 ? EMBER : SPARK, P.x + R(-1.5, 1.5), P.y + R(0, 3), P.z + R(-1.5, 1.5), Math.cos(a) * s, R(2, 18), Math.sin(a) * s, R(0.02, 0.055), R(0.8, 3.4), 1, 1, R(0.35, 0.5), R(0.08, 0.16), R(6, 16), 0.5, 0.9, 0.2, 0.02); }
      for (let i = 0; i < Math.round(80 * q); i++) { const a = R(0, 6.283), s = R(4, 22); streaks.add(GRAIN, P.x, gy + 0.3, P.z, Math.cos(a) * s, R(3, 17), Math.sin(a) * s, R(0.02, 0.09), R(1.2, 3), 1, 0.20, 0.15, 0.11, 0, 1, 0.35, 0.1, 0.02); } void wx; void wz; return f;
    },
    /** call once per frame while the barrel is hot: mirage rising off the steel */
    hotBarrel({ pos, k = 1 }) { distort.now(HAZE, pos.x, pos.y + 0.04, pos.z, 0.10, 0.006 * k, 0.3, 1); },
    reset() { puffs.clear(); streaks.clear(); distort.clear(); ground.clear(); chips.clear(); balls.clear(); fires.clear(); smokes.clear(); wheels.clear(); shocks.length = 0; cooks.length = 0; timers.length = 0; for (const t of trails) t.on = false; for (const t of rockets) t.on = false; flash = 0; prewarm(); },
    stats() { return { puffs: puffs.n, drawn: puffs.drawn, area: +puffs.pxArea.toFixed(2), streaks: streaks.n, chips: chips.n, distort: distort.n, fires: fires.size, smokes: smokes.size, calls: 6 }; },
    puffs, streaks, ground, balls, distort, chips, space,
  };
  /** high explosive, grenade and ammunition blasts */
  function blast(kind, P, vel, S, seed, normal, surface, kicks) {
    const he = kind === 'he', ammo = kind === 'ammo', gy = floorY(P.x, P.y + 0.5, P.z), hgt = P.y - gy, wall = !!normal && Math.abs(normal.y) < 0.6, N = bn.copy(normal || UP).normalize(), q = 0.45 + 0.55 * Q, air = !wall && hgt > 2.2, inn = space.roofAt(P.x, P.z) > 0, r0 = (he ? 0.62 : ammo ? 0.36 : 0.30) * S;
    const f = balls.spawn(v.set(P.x + N.x * 0.15, wall || air ? P.y : gy, P.z + N.z * 0.15), r0, seed ?? (rng() * 1e9) | 0, vel, kind, wall ? N : null); f.gy = gy - 1; f.sun = 0.2 + 0.8 * (space.sun(P.x + N.x * 2, P.y + 1.5, P.z + N.z * 2) + space.sun(P.x + N.x * 3, P.y + 4, P.z + N.z * 3) + space.sun(P.x + N.x * 2, P.y + 6.5, P.z + N.z * 2)) / 3; shocks.push({ f, t: 0, x: P.x + N.x * 0.6, y: gy, z: P.z + N.z * 0.6, S, smoked: 0, kind, wall, inn }); const D = wall ? (surface === 'rock' || surface === 'metal' ? ROCK : surface === 'concrete' ? CONC : MUD) : he ? DIRT : PALE;
    // two or three frames of hard light
    frame(N); streaks.add(FLARE, P.x + N.x * 0.4, P.y + N.y * 0.5, P.z + N.z * 0.4, 0, 0, 0, (he ? 6.5 : ammo ? 3.2 : 3.4) * S, 0.055, 1, 1, 0.78, 0.5, he ? 5 : 3.2, 0, 0, 0, 0); streaks.add(FLARE, P.x + N.x * 0.4, P.y + N.y * 0.6, P.z + N.z * 0.4, 0, 0, 0, (he ? 17 : 8) * S, 0.07, 1, 1, 0.5, 0.2, 0.35, 0, 0, 0, 0);
    for (let i = 0; i < (he ? 9 : 5); i++) { frame(N); cone(v2, 1.25, 1); const o = puffs.add('flash', P.x, P.y + 0.1, P.z, 0, 0, 0, R(0.7, 1.2) * S, R(1.0, 1.6) * S, R(0.035, 0.065), 0.95, 0.3, 0.25, 0.2, 2); puffs.axis(o, v2.x, v2.y, v2.z, (he ? R(2.4, 4.2) : R(1.4, 2.4))); puffs.set(o, F.EM, R(2, 3.4)); puffs.set(o, F.FOFF, R(0, 56)); }
    distort.add(RING, P.x, P.y + 0.5, P.z, 0, 0, 0, 0.6, (he ? 46 : 20) * S, he ? 0.20 : 0.12, (he ? 0.75 : 0.22) * S); distort.add(RING, P.x, P.y + 0.5, P.z, 0, 0, 0, 0.4, (he ? 30 : 13) * S, he ? 0.26 : 0.15, (he ? 0.4 : 0.12) * S);
    // red-hot fragments: very fast, gone in a tenth of a second, a few tumble on
    for (let i = 0; i < Math.round((he ? 70 : ammo ? 26 : 95) * q); i++) { frame(N); cone(v2, 1.35, R(18, he ? 120 : 85)); if (!wall) v2.y = Math.abs(v2.y); streaks.add(SPARK, P.x + N.x * 0.1, P.y + 0.15, P.z + N.z * 0.1, v2.x, v2.y, v2.z, R(0.008, 0.022), i % 5 ? R(0.05, 0.16) : R(0.4, 1.1), 1, 1, R(0.45, 0.66), R(0.14, 0.32), R(7, 16), 0.7, i % 5 ? 0.6 : 2.2, 0.3, 0.014); }
    if (!air) {
      if (!wall) { // dirt fountain: dark ejecta fingers thrown high, falling back within two seconds
        for (let i = 0; i < Math.round((he ? 7 : ammo ? 2 : 4) * q); i++) { const H = (he ? R(8, 12.5) : R(2.2, 4.0)) * S * (i ? R(0.5, 0.95) : 1), a = R(0, 6.28), tl = i ? R(0.12, 0.62) : 0.04, g = R(0.62, 0.95), o = puffs.add('jet', P.x + Math.cos(a) * 0.3 * S, gy - 0.05, P.z + Math.sin(a) * 0.3 * S, 0, 0, 0, H * 0.7, H * 0.95, R(1.5, 2.4), 0.9, DIRT[0] * g, DIRT[1] * g, DIRT[2] * g, 2); puffs.axis(o, Math.cos(a) * tl, 1, Math.sin(a) * tl, R(0.95, 1.3)); }
        for (let i = 0; i < Math.round((he ? 90 : 34) * q); i++) { frame(UP); cone(v2, 0.62, R(4, he ? 19 : 11) * Math.sqrt(S)); streaks.add(GRAIN, P.x, gy + 0.1, P.z, v2.x, v2.y, v2.z, R(0.012, he ? 0.06 : 0.025), R(1.2, 3.2), 1, 0.27, 0.205, 0.14, 0, 1, 0.35, 0.1, 0.018); }
        for (let i = 0; i < Math.round((he ? 34 : 9) * q); i++) { cone(v2, 0.7, R(4, 16) * Math.sqrt(S)); chips.add(i % 3 ? 'sand' : 'rock', P.x, gy + 0.15, P.z, v2.x, v2.y, v2.z, R(0.03, he ? 0.17 : 0.06), R(6, 13)); }
        ground.mark(he ? CRATER : SCORCH, P.x, gy, P.z, (he ? 5.2 : ammo ? 3.6 : 1.9) * S, 1);
      }
      // ground hugging skirt racing out behind the pressure front
      for (let i = 0, m = Math.round((he ? 44 : 20) * q); i < m; i++) { const a = i / m * 6.283 + R(-0.12, 0.12), sp = (he ? R(15, 38) : R(7, 17)) * S * (inn ? 0.45 : 1), x = P.x + N.x * 0.8 + Math.cos(a) * 0.9 * S, z = P.z + N.z * 0.8 + Math.sin(a) * 0.9 * S; if (wall && Math.cos(a) * N.x + Math.sin(a) * N.z < -0.15) continue; if (hgt > 2.6 * S) break; puffs.add(i % 2 ? 'dust' : 'dustBall', x, floorY(x, P.y + 0.5, z) + 0.12, z, Math.cos(a) * sp, R(0.2, 1.4), Math.sin(a) * sp, 0.6 * S, (he ? R(2.4, 4.6) : R(1.1, 2.1)) * S, he ? R(2.6, 6) : R(1.6, 3.6), 0.46, PALE[0], PALE[1], PALE[2], 2); }
    }
    if (wall) { // masonry blown off along the normal
      const kd = surface === 'rock' ? 'rock' : surface === 'metal' ? 'metal' : surface === 'wood' ? 'wood' : surface === 'concrete' ? 'concrete' : 'mud', m = Math.round((he ? 95 : 26) * q); for (let i = 0; i < m; i++) { frame(N); cone(v2, 0.85, R(2, he ? 15 : 8)); const a = R(0, 6.28), d = R(0, 0.9) * S, big = rng() < 0.18; chips.add(kd, P.x + t1.x * Math.cos(a) * d + N.x * 0.15, P.y + (t1.y * Math.cos(a) + t2.y * Math.sin(a)) * d, P.z + t1.z * Math.cos(a) * d + N.z * 0.15, v2.x * (big ? 0.5 : 1), v2.y * (big ? 0.5 : 1) + R(0, 2.5), v2.z * (big ? 0.5 : 1), big ? R(0.10, he ? 0.30 : 0.14) : R(0.02, 0.09), R(12, 26)); }
      for (let i = 0; i < Math.round((he ? 26 : 9) * q); i++) { frame(N); cone(v2, 0.65, R(2, he ? 13 : 6)); puffs.add('dustBall', P.x + N.x * 0.3, P.y, P.z + N.z * 0.3, v2.x, v2.y, v2.z, 0.5 * S, R(1.8, he ? 4.2 : 2.2) * S, R(2.0, 5.0), 0.55, D[0], D[1], D[2], 2); }
      for (let i = 0; i < Math.round(12 * q); i++) { const a = R(-1.4, 1.4) * S; puffs.add('dust', P.x + t1.x * a + N.x * 0.25, P.y - R(0, 1) * S, P.z + t1.z * a + N.z * 0.25, N.x * 0.6, -R(0.3, 1.4), N.z * 0.6, 0.4, R(1.2, 2.4) * S, R(3, 6.5), 0.34, D[0], D[1], D[2], 1); }
      for (let i = 0; i < Math.round(60 * q); i++) { frame(N); cone(v2, 0.9, R(2, 16)); streaks.add(GRAIN, P.x, P.y, P.z, v2.x, v2.y + 1, v2.z, R(0.008, 0.03), R(0.8, 2.2), 1, D[0] * 0.8, D[1] * 0.8, D[2] * 0.8, 0, 1, 0.4, 0.15, 0.018); }
      if (surface !== 'metal') ground.mark(he ? CRATER : SCORCH, P.x, P.y, P.z, (he ? 2.6 : 1.1) * S, 1, Math.atan2(N.x, N.z));
    }
    if (kicks && !wall) for (let i = 0, m = Math.round((he ? 12 : ammo ? 5 : 18) * q); i < m; i++) { const a = R(0, 6.283), d = R(1.6, he ? 13 : 9.5) * Math.sqrt(S); later(0.01 + d / 260, () => { const x = P.x + Math.cos(a) * d, z = P.z + Math.sin(a) * d, y = floorY(x, P.y + 0.4, z), H = R(0.35, 0.95), o = puffs.add('jet', x, y - 0.02, z, 0, 0, 0, H * 0.8, H, R(0.8, 1.4), 0.8, PALE[0], PALE[1], PALE[2], 1); puffs.axis(o, Math.cos(a) * 0.45, 1, Math.sin(a) * 0.45, R(0.9, 1.2)); puffs.add('dust', x, y + 0.06, z, Math.cos(a) * 1.2, 0.3, Math.sin(a) * 1.2, 0.12, R(0.5, 1.0), R(1.0, 2.2), 0.3, PALE[0], PALE[1], PALE[2], 1); }); } // where fragments land
    if (ammo) cooks.push({ x: P.x, y: P.y, z: P.z, t: 0, next: 0.12, S, end: R(5.2, 7), acc: 0 }); return f;
  }
  const cooks = [], rockets = []; // ammunition cooking off, rocket motors
  function updCook(c, dt, i) {
    c.t += dt; const k = Math.max(0, 1 - c.t / c.end), wx = ctx.wind.vec.x, wz = ctx.wind.vec.z; if (c.t > c.end + 4) { cooks.splice(i, 1); return; }
    while (c.t > c.next && k > 0) { c.next += -Math.log(1 - rng()) / (3 + 15 * k * k); const P = v.set(c.x + R(-0.5, 0.5) * c.S, c.y + R(0.05, 0.5), c.z + R(-0.5, 0.5) * c.S); frame(UP); const px = P.x, py = P.y, pz = P.z;
      streaks.add(FLARE, px, py, pz, 0, 0, 0, R(0.35, 0.8), 0.05, 1, 1, 0.62, 0.28, R(1.6, 3), 0, 0, 0, 0); cone(v2, 1.3, 1); const o = puffs.add('flash', px, py, pz, 0, 0, 0, 0.25, 0.35, R(0.04, 0.07), 0.95, 0.3, 0.25, 0.2, 2); puffs.axis(o, v2.x, v2.y, v2.z, R(1.4, 2.6)); puffs.set(o, F.EM, 2.2); puffs.set(o, F.FOFF, R(0, 56)); lights[1].position.set(px, py + 0.6, pz); flash = R(0.5, 1.2); flashAge = 0;
      const m = 1 + ((rng() * 3) | 0); for (let j = 0; j < m; j++) { cone(v2, 1.35, R(14, 75)); streaks.add(SPARK, px, py, pz, v2.x, Math.abs(v2.y) * 0.8, v2.z, 0.022, R(0.35, 1.3), 1, 1, rng() < 0.3 ? 0.85 : 0.42, rng() < 0.2 ? 0.5 : 0.13, R(9, 16), 0.8, 0.5, 0.35, 0.018); } // rounds and tracers leaving at random
      for (let j = 0; j < 9 * Q; j++) { cone(v2, 1.2, R(2, 11)); streaks.add(SPARK, px, py, pz, v2.x, v2.y, v2.z, 0.008, R(0.25, 0.8), 1, 1, 0.6, 0.25, R(5, 11), 1, 1.5, 0.35, 0.02); } if (rng() < 0.5) puffs.add('dustBall', px, py, pz, R(-1, 1), R(1, 2.4), R(-1, 1), 0.3, R(1.3, 2.4), R(1.6, 3.2), 0.5, 0.62, 0.61, 0.59, 1); }
    c.acc += dt * (5 * Math.min(1, k + 0.35)) * (0.5 + 0.5 * Q); while (c.acc > 1) { c.acc--; const o = puffs.add('smoke', c.x + R(-0.5, 0.5), c.y + R(0.1, 0.5), c.z + R(-0.5, 0.5), wx * 0.25, R(1.2, 2.2), wz * 0.25, 0.8 * c.S, R(5, 9) * c.S, R(8, 16), 0.42 * Math.min(1, k + 0.4), 0.50, 0.49, 0.47, 1); puffs.set(o, F.RISE, R(1.1, 1.9)); }
  }
  function rocketStep(t, p, vel, boost) {
    if (t.first) { t.first = false; t.last.copy(p); return; } const L = t.last.distanceTo(p); let sp = vel ? Math.hypot(vel.x, vel.y, vel.z) : L * 60; if (sp < 1e-3 || L > 60) { t.last.copy(p); return; } if (vel) md.copy(vel).multiplyScalar(-1 / sp); else md.copy(t.last).sub(p).normalize(); const D = md, a = t.last, fl = 0.85 + 0.3 * rng();
    if (boost) { // motor: white core, orange plume, light
      for (let i = 0; i < 3; i++) puffs.now(L_FLAME, (t.seed * 64 + ctx.time * 50 + i * 21) % 64, p.x + D.x * 0.08, p.y + D.y * 0.08, p.z + D.z * 0.08, (0.34 - i * 0.07) * fl, D.x + R(-0.05, 0.05), D.y + R(-0.05, 0.05), D.z + R(-0.05, 0.05), (4.6 - i) * fl, 0.95, 0.2, 0.18, 0.15, 1.7 - i * 0.3, 0.1, rng(), i & 1 ? 1 : -1, 1, 0);
      streaks.now(p.x + D.x * 0.10, p.y + D.y * 0.10, p.z + D.z * 0.10, p.x + D.x * 0.5, p.y + D.y * 0.5, p.z + D.z * 0.5, 0.15 * fl, 1, 1, 0.74, 0.42, 9, 1); streaks.now(p.x + D.x * 0.2, p.y + D.y * 0.2, p.z + D.z * 0.2, p.x + D.x * 0.21, p.y + D.y * 0.2, p.z + D.z * 0.2, 1.1 * fl, 1, 1, 0.45, 0.16, 0.55, 1); lights[1].position.copy(p); flash = 0.9; flashAge = 0; distort.now(HAZE, p.x + D.x * 1.2, p.y + D.y * 1.2, p.z + D.z * 1.2, 0.8, 0.05, t.seed, 1);
    } else streaks.now(p.x + D.x * 0.05, p.y + D.y * 0.05, p.z + D.z * 0.05, p.x + D.x * 0.25, p.y + D.y * 0.25, p.z + D.z * 0.25, 0.07, 1, 1, 0.42, 0.12, 2.5, 1); // tracer element after burn-out
    const step = (boost ? 0.55 : 1.8) / (0.4 + 0.6 * Q); t.acc += L; let n = Math.min(40, Math.floor(t.acc / step)); t.acc -= n * step; for (let i = 0; i < n; i++) { const u = (i + rng()) / n, x = a.x + (p.x - a.x) * u, y = a.y + (p.y - a.y) * u, z = a.z + (p.z - a.z) * u; puffs.add(boost ? (i % 2 ? 'dustBall' : 'wisp') : 'wisp', x, y, z, D.x * (boost ? R(1, 6) : 0.4) + R(-0.4, 0.4), R(-0.1, 0.5), D.z * (boost ? R(1, 6) : 0.4) + R(-0.4, 0.4), boost ? 0.16 : 0.08, boost ? R(1.1, 2.3) : R(0.5, 1.0), boost ? R(2.4, 5.5) : R(1.2, 2.8), boost ? 0.56 : 0.24, 0.72, 0.69, 0.67, boost ? 2 : 1); }
    if (boost && rng() < 0.6) { frame(D); cone(v2, 0.3, R(5, 20)); streaks.add(SPARK, p.x, p.y, p.z, v2.x, v2.y, v2.z, 0.006, R(0.1, 0.35), 1, 1, 0.55, 0.2, 10, 1, 2, 0, 0.02); } t.last.copy(p);
  }
  function place(h) { const o = h.o, p = o.parent; if (p) { p.updateWorldMatrix?.(true, false); if (o.offset || o.pos) h.pos.copy(o.offset || o.pos).applyMatrix4(p.matrixWorld); else h.pos.setFromMatrixPosition(p.matrixWorld); } else if (o.pos) h.pos.copy(o.pos); }
  function step(t, p) {
    if (t.first) { t.first = false; t.last.copy(p); return; } const L = t.last.distanceTo(p); if (L < 0.01) return; const a = t.last;
    if (t.tracer) { const k = Math.min(1, 7 / L); streaks.now(p.x - (p.x - a.x) * k, p.y - (p.y - a.y) * k, p.z - (p.z - a.z) * k, p.x, p.y, p.z, 0.045, 1, 1, 0.40, 0.12, 10, 1); }
    else { const n = Math.min(4, Math.max(1, Math.ceil(L / 14))); for (let i = 0; i < n; i++) { const u = i / n, w = (i + 1) / n, x0 = a.x + (p.x - a.x) * u, y0 = a.y + (p.y - a.y) * u, z0 = a.z + (p.z - a.z) * u; streaks.seg(x0, y0, z0, a.x + (p.x - a.x) * w, a.y + (p.y - a.y) * w, a.z + (p.z - a.z) * w, 0.018, R(0.16, 0.24), R(0.55, 0.8), 0.16, 0.9, 0.9, 0.92); } const m = Math.min(4, Math.ceil(L / 6)); for (let i = 0; i < m; i++) { const u = (i + rng()) / m; distort.add(WAKE, a.x + (p.x - a.x) * u, a.y + (p.y - a.y) * u, a.z + (p.z - a.z) * u, 0, 0.15, 0, 0.05, R(0.45, 0.65), R(0.32, 0.5), 0.05); } } t.last.copy(p);
  }
  chips.onTrail = (p, o, dt, rest) => { // burning pieces: flame lick + dark smoke thread
    const u = p[o + 6] / p[o + 7], sp = Math.hypot(p[o + 3], p[o + 4], p[o + 5]); const want = (rest ? 5 : 6 + sp / 0.55) * dt * (0.35 + 0.65 * Q) * (1 - u * 0.6); for (let m = Math.floor(want + rng()); m > 0; m--) { const f = rng() * dt; puffs.add('smoke', p[o] - p[o + 3] * f, p[o + 1] + 0.05 - p[o + 4] * f, p[o + 2] - p[o + 5] * f, p[o + 3] * 0.06, 0.3, p[o + 5] * 0.06, 0.32, R(0.9, 2.0), R(1.4, 3.6), 0.34 * (1 - u), 0.075, 0.066, 0.058, 0); }
    if (rng() < dt * (rest ? 7 : 26) * (1 - u)) { const s = p[o + 8] * R(1.0, 1.9) + 0.08, q = puffs.add('flame', p[o], p[o + 1] - 0.05, p[o + 2], p[o + 3] * 0.35, 0, p[o + 5] * 0.35, s, s * 1.1, R(0.25, 0.5), 0.8, 0.1, 0.1, 0.1, 1); puffs.axis(q, -p[o + 3] * 0.10 + ctx.wind.vec.x * 0.05, rest ? 1 : Math.max(0.15, 1 - p[o + 4] * 0.10), -p[o + 5] * 0.10 + ctx.wind.vec.z * 0.05, 1.2); puffs.set(q, F.EM, 0.7); }
  };
  function updFire(f, dt) {
    place(f); f.age += dt; if (f.stopT >= 0) f.stopT += dt; const env = Math.min(1, f.age / 1.4) * (f.stopT >= 0 ? Math.max(0, 1 - f.stopT / 1.8) : 1); if (f.stopT > 1.8) { fires.delete(f); return; } const S = (f.o.size ?? 1) * Math.sqrt(Math.max(0, f.k)) * env; if (S < 0.03) return; f.t += dt; const P = f.pos, w = ctx.wind; f.S = S;
    f.acc += dt * (5 + 5 * S) * (0.4 + 0.6 * Q); while (f.acc > 1) { f.acc--; streaks.add(EMBER, P.x + R(-0.6, 0.6) * S, P.y + R(0.2, 1.4) * S, P.z + R(-0.6, 0.6) * S, R(-0.6, 0.6) + w.vec.x * 0.3, R(1.5, 4.2), R(-0.6, 0.6) + w.vec.z * 0.3, R(0.008, 0.020), R(0.8, 2.6), 1, 1, R(0.35, 0.5), 0.10, R(5, 12), -0.06, 0.8, 0, 0.02); }
    if (rng() < dt * 5) { const s = R(0.5, 1.0) * S, o = puffs.add('flame', P.x + R(-0.5, 0.5) * S, P.y + R(0.3, 0.8) * S, P.z + R(-0.4, 0.4) * S, w.vec.x * 0.4, R(1.2, 2.0), w.vec.z * 0.4, s, s * 1.2, R(0.22, 0.42), 0.6, 0.1, 0.1, 0.1, 1); puffs.axis(o, w.vec.x * 0.09, 1, w.vec.z * 0.09, 1.2); puffs.set(o, F.EM, 0.45); }
    if (rng() < dt * 3.5) puffs.add('smoke', P.x, P.y + 1.5 * S, P.z, w.vec.x * 0.3, 1.6, w.vec.z * 0.3, 0.7 * S, R(1.8, 3.2) * S, R(1.8, 3.4), 0.22, 0.10, 0.09, 0.085, 0);
  }
  function fireCards(f) {
    const S = f.S || 0; if (S < 0.03) return; const P = f.pos, w = ctx.wind, gx = w.vec.x * 0.085, gz = w.vec.z * 0.085; const n = Q > 0.5 ? f.cards.length : 3;
    for (let i = 0; i < n; i++) { const c = f.cards[i], b = 0.85 + 0.15 * Math.sin(f.t * 3.1 + c.a * 3), sw = c.s * S * 1.5; puffs.now(L_FLAME, (c.ph + f.t * c.sp) % 64, P.x + Math.cos(c.a) * c.r * S * 1.2, P.y - 0.05 * S, P.z + Math.sin(c.a) * c.r * S * 0.9, sw, gx + Math.cos(c.a) * 0.08, 1, gz + Math.sin(c.a) * 0.08, 1.25 * b, 0.95, 0.10, 0.09, 0.08, 0.46, 0.25 * S, c.seed, c.fl, 1, 0); }
    if (f.o.haze !== false) { distort.now(HAZE, P.x + gx * 6 * S, P.y + 3.0 * S, P.z + gz * 6 * S, 1.9 * S, 0.052 * S, f.cards[0].seed, 1.7); }
  }
  function updSmoke(s, dt) {
    if (s.dead) { smokes.delete(s); return; } place(s); s.age += dt; if (s.k <= 0.01) return; s.acc += dt * (2.4 + 0.7 * s.k + 0.6 * ctx.wind.speed) * (0.5 + 0.5 * Q); const P = s.pos, k = Math.sqrt(s.k), C = s.col, w = ctx.wind.vec;
    while (s.acc > 1) { s.acc--; const life = R(30, 52) * (0.45 + 0.55 * Q), g = R(0.75, 1.3), o = puffs.add('smoke', P.x + R(-0.5, 0.5) * k, P.y + R(0.1, 0.7), P.z + R(-0.5, 0.5) * k, w.x * 0.25 + R(-0.3, 0.3), R(1.6, 2.6), w.z * 0.25 + R(-0.3, 0.3), R(1.6, 2.5) * k, R(14, 24) * k, life, 0.60 * Math.min(1, 0.4 + 0.6 * s.k), C[0] * g, C[1] * g, C[2] * g, 1); puffs.set(o, F.RISE, R(2.0, 3.1) * (0.7 + 0.3 * k)); if (s.age < 3) puffs.set(o, F.AL, 0.42); }
  }
  function updShock(q, dt, i) {
    q.t += dt; const f = q.f, t = q.t, S = q.S; if (q.kind) { if (!q.smoked && t > (q.kind === 'ammo' ? 0.9 : q.kind === 'he' ? 0.55 : 0.4)) { q.smoked = 1; const C = q.kind === 'he' ? TAN : q.kind === 'frag' ? GREY : PALEG, w = ctx.wind.vec; for (const b of f.blobs) { const g = R(0.82, 1.15), o = puffs.add('smoke', b.x + R(-0.3, 0.3) * b.w, b.y + R(-0.2, 0.4) * b.w, b.z + R(-0.3, 0.3) * b.w, w.x * 0.4 + R(-0.5, 0.5), R(0.3, 1.1), w.z * 0.4 + R(-0.5, 0.5), b.w * 1.9, b.w * R(3.6, 6), (q.kind === 'he' ? R(9, 20) : R(5, 11)) * (0.5 + 0.5 * Q), q.kind === 'he' ? 0.6 : 0.46, C[0] * g, C[1] * g, C[2] * g, 2); puffs.set(o, F.RISE, R(0.25, 1.0)); } } if (t > 4) shocks.splice(i, 1); return; } if (q.smoked === 0 && t > 1.7) { // hand the cooling fireball over to lit smoke sprites, then keep a smouldering base for a while
      q.smoked = 1; for (const b of f.blobs) for (let j = 0; j < (Q > 0.5 ? 2 : 1); j++) { const g = R(0.8, 1.4), o = puffs.add('smoke', b.x + R(-0.4, 0.4) * b.w, b.y + R(-0.3, 0.5) * b.w, b.z + R(-0.4, 0.4) * b.w, ctx.wind.vec.x * 0.4 + R(-0.6, 0.6), R(0.8, 2.0), ctx.wind.vec.z * 0.4 + R(-0.6, 0.6), b.w * R(1.6, 2.4), b.w * R(4.4, 7.5), R(20, 46) * (0.5 + 0.5 * Q), R(0.45, 0.75), SOOT[0] * g, SOOT[1] * g, SOOT[2] * g, 2); puffs.set(o, F.RISE, R(0.4, 2.8)); if (o >= 0) puffs.p[o + F.GY] = q.y; }
    }
    if (t > 1.3 && t < 26 && rng() < dt * (t < 7 ? 7 : 3.4) * (0.5 + 0.5 * Q)) { const a = R(0, 6.28), d = R(0, 3) * S, u = 1 - t / 30; const o = puffs.add('smoke', q.x + Math.cos(a) * d, q.y + 0.6, q.z + Math.sin(a) * d, ctx.wind.vec.x * 0.2, 1.2, ctx.wind.vec.z * 0.2, 2.6 * S, R(9, 15) * S, R(20, 36) * (0.5 + 0.5 * Q), (0.36 * u + 0.05) * Math.min(1, (t - 1.3) / 2 + 0.3), SOOT[0] * 1.2, SOOT[1] * 1.2, SOOT[2] * 1.2, 1); puffs.set(o, F.RISE, R(1.0, 2.1)); }
    if (t > 30) shocks.splice(i, 1);
  }
  const focus = new THREE.Vector3(), fd = new THREE.Vector3(); let fT = 0;
  function ambient(dt) { // saltation streamers: lit wisps low over the sand near the player and where the optic is looking
    const W = ctx.wind, k = Math.max(0, (W.speed - 2.0) / 3.2); fT -= dt; if (fT <= 0) { fT = 0.4; const e = ctx.camera.matrixWorld.elements; fd.set(-e[8], -e[9], -e[10]); focus.setFromMatrixPosition(ctx.camera.matrixWorld); if (fd.y < -0.01) { let t = 0; const o = focus.clone(); for (let i = 0; i < 24; i++) { const h = o.y + fd.y * t - heightAt(o.x + fd.x * t, o.z + fd.z * t); if (h < 0.2) break; t += Math.max(1.5, h * 0.9 / Math.max(0.03, -fd.y + 0.05) * 0.5); if (t > 700) { t = 700; break; } } focus.addScaledVector(fd, t); } }
    ambT += dt * (7 + 20 * k) * (0.25 + 0.75 * Q); const zoom = ctx.lodScale || 1;
    while (ambT > 1) { ambT--; const far = rng() < Math.min(0.85, 0.35 + 0.1 * zoom), cx = far ? focus.x : ctx.camera.position.x, cz = far ? focus.z : ctx.camera.position.z, rr = far ? 26 + 60 / Math.max(1, zoom * 0.35) : 16, a = R(0, 6.28), d = Math.sqrt(rng()) * rr, x = cx + Math.cos(a) * d - W.dir.x * 5, z = cz + Math.sin(a) * d * (far ? 1.3 : 1) - W.dir.z * 5, gust = W.gustAt(W.t, x, z); if (gust * W.base < 1.8 || space.roofAt(x, z) || space.roofAt(x + W.dir.x * 5, z + W.dir.z * 5) || space.roofAt(x + W.dir.x * 11, z + W.dir.z * 11)) continue; const s = far ? R(1.8, 4.2) : R(0.6, 1.6);
      const o = puffs.add('streamer', x, heightAt(x, z) + 0.12 * s, z, W.dir.x * W.speed * 0.8, 0, W.dir.z * W.speed * 0.8, s * 0.5, s, R(1.6, 3.4), Math.min(0.42, 0.14 + 0.15 * k) * (far ? 1 : 0.6), SAND[0], SAND[1], SAND[2], 0); puffs.axis(o, W.dir.x, 0.02, W.dir.z, R(2.0, 3.6)); }
    moteT += zoom > 3 ? 0 : dt * 16 * Q; while (moteT > 1) { moteT--; const c = ctx.camera.position, inn = camIn, x = c.x + R(-6, 6) - W.dir.x * 2, z = c.z + R(-7, 5) - W.dir.z * 2; streaks.add(MOTE, x, Math.max(heightAt(x, z) + 0.05, c.y + R(-1.6, 1.8)), z, inn ? 0 : W.vec.x * 0.7, 0, inn ? 0 : W.vec.z * 0.7, R(0.0018, 0.0042), R(2, 5), 0.55, 0.7, 0.58, 0.42, 0, 0, 1.2, 0, 0.006); }
  }
  const prewarm = () => { fT = 0; for (let i = 0; i < 50; i++) { ambient(0.05); puffs.update(0.05); } };
  ctx.events.on('mission:reset', () => fx.reset());
  ctx.events.on('footstep', (e) => { if (e?.pos) fx.footPuff({ pos: e.pos, speed: e.speed ?? 1.5, surface: e.surface ?? surfaceAt(e.pos.x, e.pos.z) }); });
  ctx.events.on('player:stance', (e) => { if (e?.to === 'prone' && ctx.player?.pos) { const y = ctx.player.yaw || 0; setTimeoutSim(0.55, () => fx.proneDust({ pos: ctx.player.pos, dir: { x: -Math.sin(y), z: -Math.cos(y) } })); } });
  const timers = []; const setTimeoutSim = (t, f) => timers.push({ t, f });
  fx.update = (dt) => { puffs.tn = streaks.tn = distort.tn = 0; // one-frame sprites belong to the newest simulation step only
    for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) { const f = timers[i].f; timers.splice(i, 1); f(); }
    puffs.mat.uniforms.uScope.value = ctx.combat?.scoped || 0; space.update(dt); { const c = ctx.camera.position; camIn = space.indoors(c.x, c.y, c.z); } ambient(dt); for (const f of fires) updFire(f, dt); for (const s of smokes) updSmoke(s, dt); for (let i = shocks.length - 1; i >= 0; i--) updShock(shocks[i], dt, i); puffs.update(dt); streaks.update(dt); distort.update(dt); ground.update(dt); chips.update(dt); balls.update(dt); for (let i = cooks.length - 1; i >= 0; i--) updCook(cooks[i], dt, i);
    // two shared lights: explosion or strongest fire, muzzle flash
    const L = balls.lead, l0 = lights[0]; if (L) { const t = L.t, I = L.pf.light(t) * L.size * L.size; l0.position.set(L.pos.x + L.drift.x, L.pos.y + 4.5 * L.size, L.pos.z + L.drift.z + 2.5 * L.size); l0.intensity = I; if (L.kind === 'he' || L.kind === 'frag') l0.color.setRGB(1, 0.74, 0.48); else l0.color.setRGB(1, 0.52, 0.2); }
    else { let best = null; for (const f of fires) if (!best || (f.S || 0) > (best.S || 0)) best = f; if (best && best.S) { l0.position.set(best.pos.x, best.pos.y + 1.25 * best.S, best.pos.z + 0.6 * best.S); l0.intensity = 11 * best.S * best.S * (0.78 + 0.22 * Math.sin(best.t * 17) * Math.sin(best.t * 7.3) + 0.12 * Math.sin(best.t * 31)); l0.color.setRGB(1, 0.5, 0.18); } else l0.intensity = 0; }
    fxU.fxLightPos.value.copy(l0.position); const q = l0.intensity * 0.35; fxU.fxLightCol.value.set(l0.color.r * q, l0.color.g * q, l0.color.b * q);
  };
  let flashAge = 0; fx.lateUpdate = (dt) => { if (flash > 0) { lights[1].intensity = 5 * flash; lights[1].color.setRGB(1, 0.66, 0.34); flashAge += dt; if (flashAge > 0.045) { flash = 0; flashAge = 0; lights[1].intensity = 0; } } };
  fx.preRender = () => {
    const P = ctx.pipeline, cam = ctx.camera; cam.updateMatrixWorld(); if (P?.syncCamera) P.syncCamera(cam); else fallbackCam(cam); fxU.fxDepth.value = P?.depthTexture || null; fxU.fxHasDepth.value = P?.depthTexture ? 1 : 0; fxU.fxTime.value = ctx.time % 3600;
    for (const f of fires) fireCards(f); for (const s of shafts) shaft(s); if (ctx.settings.secondary) smokeShadows(); balls.build(cam); puffs.splitAt = balls.lead ? sv.copy(balls.lead.pos).add(balls.lead.drift) : null; puffs.build(cam); streaks.build(); distort.build(); ground.build(); chips.build();
  };
  const later = (t, f) => timers.push({ t, f }), sd = atmosUniforms.atSunDir.value; let shT = 0;
  function smokeShadows() { const p = puffs.p, S = STRIDE; let c = 0; for (let i = 0; i < puffs.n && c < 60; i++) { const o = i * S; const pri = p[o + 32], s = p[o + 30], al = p[o + F.AL], dark = p[o + 13] < 0.2; if (s < 1.4 || (dark ? al < 0.3 : al < 0.45)) continue; const u = p[o + 6] / p[o + 7], a = al * (1 - u) * (dark ? 0.42 : 0.16); if (a < 0.04) continue; const h = p[o + 1] - p[o + F.GY]; if (h > 26) continue; const t = h / sd.y, x = p[o] - sd.x * t, z = p[o + 2] - sd.z * t; ground.now(SHADOW, x, heightAt(x, z), z, s * 0.85 + h * 0.05, Math.min(0.5, a) * Math.max(0, 1 - h / 26)); c++; void pri; } void shT; }
  function shaft(s) { // clean soft beam of scattered sunlight plus one slow veil of dust drifting through it, only when the camera is close
    const c = ctx.camera.position, d = c.distanceTo(s.pos); if (d > 24 || s.k <= 0) return; const a = s.k * Math.min(1, (24 - d) / 8), L = s.length, w = Math.min(s.width, s.height), n = 3, br = 0.85 + 0.15 * Math.sin(ctx.time * 0.5 + s.seed * 9); // brighter near the opening, fading along the beam
    for (let i = 0; i < n; i++) { const e = L * (0.45 + 0.55 * (i + 1) / n); streaks.now(s.pos.x + sd.x * 0.15, s.pos.y + sd.y * 0.15, s.pos.z + sd.z * 0.15, s.pos.x - sd.x * e, s.pos.y - sd.y * e, s.pos.z - sd.z * e, w * (0.92 - i * 0.10), a * br * 0.5, 1.0, 0.86, 0.66, 0.11, 2); }
    puffs.now(1, (s.seed * 64 + ctx.time * 2.2) % 46, s.pos.x - sd.x * L * 0.5, s.pos.y - sd.y * L * 0.5, s.pos.z - sd.z * L * 0.5, w * 1.7, -sd.x, -sd.y, -sd.z, L / w * 0.55, a * 0.07, 0.95, 0.86, 0.70, 0, 0.4, s.seed, 1, 0, 0);
  }
  function fallbackCam(cam) { const U = atmosUniforms; U.atCamPos.value.setFromMatrixPosition(cam.matrixWorld); U.atCamWorld.value.copy(cam.matrixWorld); U.atNearFar.value.set(cam.near, cam.far, Math.tan(cam.fov * Math.PI / 360), cam.aspect); U.atRes.value.set(innerWidth, innerHeight); }
  prewarm(); ctx.fx = fx; if (ctx.params.has('fxlab')) (await import('./lab.js')).default(ctx, fx); return fx;
}
