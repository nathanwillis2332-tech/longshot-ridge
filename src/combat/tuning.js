// Every number that shapes how the rifle, the scope and the player feel lives here.
import { mode } from '../core/mode.js';
export const T = {
  // --- cartridge / rifle
  muzzleSpeed: 850, bc: 0.30, bulletMass: 0.0113, zero: 100, sightHeight: 0.06, dispersionMrad: 0.045,
  click: 0.1, elevMin: -1, elevMax: 16, elevRepeatDelay: 0.32, elevRepeat: [14, 34],   // clicks per second, start and after 1.2 s
  // --- scope
  fovMax: 20, fovMin: 1.1, fovStops: [20, 13.4, 9, 6.6, 4.8, 3.5, 2.6, 1.9, 1.45, 1.1], fovStart: 9, zoomRate: 9,
  enter: 0.36, exit: 0.30, holdClickTime: 0.24,
  lookScale: 0.00215, scopeLook: 0.92,                 // rad per mouse count at 55 deg fov
  inertia: { prone: [30, 0.80], kneel: [25, 0.66], crouch: [23, 0.62], stand: [21, 0.58] },   // [rad/s, damping] of the rifle following the hands
  inertiaMax: 0.06,
  // --- sway, milliradians. b = breathing, h = heartbeat, t = tremor, d = slow drift
  sway: {
    prone: { b: 0.30, h: 0.075, t: 0.030, d: 0.10 },
    kneel: { b: 0.95, h: 0.20, t: 0.17, d: 0.75 },
    crouch: { b: 1.25, h: 0.26, t: 0.28, d: 1.30 },
    stand: { b: 1.90, h: 0.34, t: 0.50, d: 2.30 },
  },
  swayFatigue: 2.4, swayMove: 2.6, swaySuppress: 1.6,
  hold: { settle: 0.13, floor: 0.13, good: 5.0, fail: 8.2, recover: 4.5, gaspSway: 2.7 },
  // --- recoil, degrees
  recoil: {
    base: 0.40, perFov: 0.16, side: 0.34, roll: 1.7, tauRise: 0.0135, tauFall: 0.165, wobble: 0.20, wobbleHz: 6.2, wobbleTau: 0.17,
    residual: 0.075, stance: { prone: 1, kneel: 1.3, crouch: 1.45, stand: 1.65 }, tp: 1.5, shock: 0.085,
  },
  // --- bolt / magazine, seconds from the start of the cycle
  magSize: 5, boltDelay: 0.34,
  bolt: { reach: 0.14, lift: 0.27, back: 0.46, eject: 0.44, hold: 0.55, fwd: 0.80, down: 0.96, end: 1.25 },
  reload: { reach: 0.30, out: 0.56, stow: 0.96, pouch: 1.20, up: 1.58, seat: 1.78, tap: 1.96, end: 2.08 },   // + bolt lift..down = ~3.2
  // --- movement
  jog: 5.0, sprint: 8.4, walkAim: 1.7, walkSights: 3.1, shoulderWalk: 3.4, crouch: 2.4, crawl: 0.8, accel: 19.0, decel: 17.0, turn: 11,
  stamina: 12, staminaRest: 6, staminaDelay: 0.5, tired: 0.2,        // seconds of sprint, seconds to refill, pause before refilling, share needed to sprint again
  slope: 38, slideMax: 6.0, step: 0.5, hop: 3.0, gravity: 14, vaultMax: 1.12, vaultMin: 0.34, vaultTime: 0.66, vaultReach: 1.05, fallSafe: 3.2, fallHurt: 15,
  bounds: { soft: 14 }, radius: 0.32, tall: { stand: 1.72, crouch: 1.22, kneel: 1.2, prone: 0.5 },
  eye: { stand: 1.54, crouch: 1.20, kneel: 1.06, prone: 0.45 }, eyeF: { stand: 0.24, crouch: 0.26, kneel: 0.15, prone: 0.62 },   // height and reach of the sighting eye, measured on the animator
  // --- body
  restHr: 62, maxHr: 172,
  // --- third person camera (metres, degrees). ref 2: subject lower centre-left, horizon just above centre
  cam: { fov: 55, dist: 3.35, up: 1.98, right: 0.50, pitch: -1.6,
    crouch: { dist: 2.8, up: 1.52, right: 0.60 }, shoulder: { dist: 1.28, right: 0.50, fov: 46 }, near: 0.24, minDist: 0.42,
    kneel: { dist: 2.7, up: 1.42, right: 0.62 }, prone: { dist: 2.55, up: 0.88, right: 0.66 }, reload: { dist: 1.55, up: 0.72, right: 0.72 } },
  // --- firing from the shoulder
  shoulder: { hold: 1.5, raise: 13, sway: 0.55, spreadMrad: { prone: 0.5, kneel: 0.8, crouch: 1.0, stand: 1.5 }, moveMrad: 9 },
  braceSway: 0.5, braceReach: 0.75,                                  // rifle rested on a wall or sill
  // --- health
  health: { max: 100, torso: 34, limb: 19, head: 72, mounted: 1.45, dressing: 45, dressReach: 1.7, low: 30, trickle: 1.6, trickleAfter: 8, down: 4.2 },
  // --- arsenal (per weapon numbers live in core/ammo.js)
  zeros: { bolt: 100, dmr: 100, amr: 100, ar: 100, ak: 100, smg: 50, lmg: 100, mmg: 100, shotgun: 25, gl: 50 }, startReserve: 0.6, startReserveBolt: 1,
  // box magazine reload, as fractions of WEAPONS[id].reload; the last part (working the charging handle) is skipped with a live chamber
  boxReload: { reach: 0.10, out: 0.17, stow: 0.32, pouch: 0.41, up: 0.55, seat: 0.63, tap: 0.70, grab: 0.78, pull: 0.86, rel: 0.90, end: 1, warmEnd: 0.76 },
  rpgReload: { reach: 0.14, pouch: 0.24, up: 0.52, slide: 0.66, seat: 0.76, tap: 0.84, end: 1 },
  swap: 0.62, adsIn: 0.20, adsOut: 0.17, adsWalk: 2.1,
  adsSway: { prone: 0.5, kneel: 1.0, crouch: 1.3, stand: 1.9 },       // multiplies the prone sway table for sights
  spread: { hip: 3.2, move: 5.5, heat: 0.34, heatMax: 5, cool: 3.2, stance: { prone: 0.6, kneel: 0.8, crouch: 0.9, stand: 1.15 } },   // mrad = weapon.spread * ...
  climb: { up: 1.45, thumb: 0.72, side: 0.55, keep: 0.34, recoverFire: 1.6, recover: 7.5, settle: 3.6, calm: { prone: 1.7, kneel: 1.25, crouch: 1.15, stand: 0.9 }, stance: { prone: 0.55, kneel: 0.8, crouch: 0.9, stand: 1.1 } }, // degrees per unit of weapon.recoil
  rocket: { arm: 8, life: 5, wobble: 0.0075, grav: 0.55, backCone: 3.2, backDmg: 55 },
  grenade: { life: 12, drag: 0.0006, spin: 40 },
  frag: { v0: 5, v1: 16, full: 0.85, cook: 1.15, up: 0.22, release: 0.50, radius: 0.034 },
  drag: { wood: 38, metal: 420, rock: 34, glass: 5, rubber: 30, cloth: 4 },   // stopping power per metre in the same unit as AMMO.pen
};
export default T;
for (const [k, v] of Object.entries(mode.rules.tuning || {})) T[k] = v && typeof v === 'object' && !Array.isArray(v) ? { ...T[k], ...v } : v;   // a mode's own numbers
