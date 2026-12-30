import { mode } from './mode.js';
// One table drives ballistics, damage, impacts, ragdolls, sound and effects for every weapon in the game.
// mass kg, v m/s at muzzle, bc = G7-like coefficient, dmg = torso damage at the muzzle (fighters have 100), pen = how many mm of mild steel at 100 m (relative),
// push = velocity change (m/s) given to the struck body part of a ragdoll, lift = extra whole-body velocity (m/s), spin = twist (rad/s), tone = seconds of remaining muscle tone (0 = drops at once)
// death: 'crumple' | 'fold' | 'stagger' | 'spin' | 'knock' | 'thrown'
export const AMMO = {
  '9mm':    { mass: 0.0080, v: 390, bc: 0.075, dmg: 34,  pen: 2,  push: 1.6, lift: 0.0, spin: 0.6, tone: 0.55, death: 'crumple', fx: 0.25, sound: 'smgShot' },
  '5.56':   { mass: 0.0040, v: 905, bc: 0.150, dmg: 46,  pen: 6,  push: 2.6, lift: 0.1, spin: 1.4, tone: 0.40, death: 'fold',    fx: 0.45, sound: 'arShot' },
  '7.62x39':{ mass: 0.0079, v: 715, bc: 0.140, dmg: 56,  pen: 6,  push: 3.4, lift: 0.2, spin: 1.6, tone: 0.35, death: 'stagger', fx: 0.55, sound: 'akShot' },
  '7.62x51':{ mass: 0.0113, v: 800, bc: 0.225, dmg: 78,  pen: 10, push: 4.4, lift: 0.4, spin: 2.0, tone: 0.25, death: 'spin',    fx: 0.75, sound: 'dmrShot' },
  '.338':   { mass: 0.0162, v: 850, bc: 0.300, dmg: 155, pen: 16, push: 6.0, lift: 0.8, spin: 2.6, tone: 0.10, death: 'knock',   fx: 1.00, sound: 'rifleShot' },
  '12.7':   { mass: 0.0460, v: 860, bc: 0.420, dmg: 260, pen: 30, push: 9.0, lift: 2.0, spin: 3.4, tone: 0.00, death: 'knock',   fx: 1.60, sound: 'amrShot' },
  // one pellet of 00 buckshot; a shell throws nine
  '12ga':   { mass: 0.0035, v: 404, bc: 0.030, dmg: 30,  pen: 1.8, push: 1.5, lift: 0.5, spin: 1.2, tone: 0.20, death: 'knock',  fx: 0.20, sound: 'shotgunShot' },
  // explosive: radius = lethal, blastR = outer radius, blast = peak body velocity near the centre (m/s), frags = fragment rays
  'rocket': { mass: 2.6, v: 115, vmax: 290, boost: 0.5, bc: 0, dmg: 400, radius: 4.5, blastR: 13, blast: 13, frags: 60, pen: 200, death: 'thrown', kind: 'he',   fx: 1.0, sound: 'rocketLaunch' },
  'frag':   { mass: 0.40, v: 17, bc: 0, dmg: 220, radius: 4.0, blastR: 12, blast: 7,  frags: 90, pen: 4, fuse: 3.6, death: 'thrown', kind: 'frag', fx: 0.6, sound: 'fragPin' },
  '40mm':   { mass: 0.23, v: 76, bc: 0, dmg: 260, radius: 4.0, blastR: 12, blast: 9,  frags: 70, pen: 40, arm: 14, death: 'thrown', kind: 'frag', fx: 0.8, sound: 'glShot' },
  // not fired, but explode: fuel drums, trucks, ammunition crates
  'fuel':   { dmg: 260, radius: 5.0, blastR: 14, blast: 9,  frags: 20, death: 'thrown', kind: 'fuel', fx: 1.3 },
  'ammobox':{ dmg: 180, radius: 3.5, blastR: 10, blast: 7,  frags: 70, death: 'thrown', kind: 'ammo', fx: 0.8 },
};
// Player weapons. rpm for automatics, mag size, reserve = max carried, scope: fov range [wide, tight] or null (iron / dot = aim fov), handling 0..1, model = humans.weapon() name
export const WEAPONS = {
  bolt:  { name: 'BOLT RIFLE', use: 'One shot, very far',  cls: 'sniper', ammo: '.338',    mode: 'bolt', cycle: 1.25, mag: 5,  reserve: 80,  reload: 3.2, scope: [20, 1.1], sway: 1.0, recoil: 1.0,  spread: 0.15, model: 'sniper' },
  dmr:   { name: 'MARKSMAN', use: 'Fast shots, long range',    cls: 'sniper', ammo: '7.62x51', mode: 'semi', rpm: 240,    mag: 15, reserve: 180,  reload: 2.7, scope: [18, 2.6], sway: 1.1, recoil: 0.55, spread: 0.3,  model: 'dmr' },
  amr:   { name: 'ANTI-MATERIEL', use: 'Heavy: stops engines', cls: 'sniper', ammo: '12.7',  mode: 'semi', rpm: 45,     mag: 5,  reserve: 50,  reload: 4.2, scope: [16, 1.1], sway: 1.8, recoil: 1.7,  spread: 0.2,  model: 'amr' },
  ar:    { name: 'AR', use: 'Full auto, red dot',          cls: 'rifle',  ammo: '5.56',    mode: 'auto', rpm: 780,    mag: 30, reserve: 420, reload: 2.2, aimFov: 24, optic: 'dot', sway: 0.8, recoil: 0.22, spread: 0.8, model: 'ar' },
  ak:    { name: 'AK-47', use: 'Full auto, hits harder',       cls: 'rifle',  ammo: '7.62x39', mode: 'auto', rpm: 600,    mag: 30, reserve: 360, reload: 2.6, aimFov: 28, optic: 'iron', sway: 0.9, recoil: 0.34, spread: 1.3, model: 'ak' },
  smg:   { name: 'SMG', use: 'Best inside buildings',         cls: 'smg',    ammo: '9mm',     mode: 'auto', rpm: 850,    mag: 32, reserve: 448, reload: 2.0, aimFov: 34, optic: 'iron', sway: 0.7, recoil: 0.13, spread: 2.2, model: 'smg' },
  lmg:   { name: 'LIGHT MG', use: '200 rounds without a break', cls: 'mg', ammo: '5.56', mode: 'auto', rpm: 760, mag: 200, reserve: 800, reload: 5.0, aimFov: 28, optic: 'iron', sway: 1.2, recoil: 0.17, spread: 1.3, model: 'lmg5', sound: 'lmgShot' },
  mmg:   { name: 'MEDIUM MG', use: 'Heavy belt, wrecks trucks', cls: 'mg', ammo: '7.62x51', mode: 'auto', rpm: 650, mag: 100, reserve: 600, reload: 5.6, aimFov: 26, optic: 'iron', sway: 1.6, recoil: 0.34, spread: 1.4, model: 'mmg', sound: 'mmgShot' },
  shotgun: { name: '12-GAUGE', use: 'Close up, nine pellets', cls: 'shotgun', ammo: '12ga', pellets: 9, cone: 11, mode: 'semi', rpm: 210, mag: 8, reserve: 96, reload: 2.6, aimFov: 36, optic: 'iron', sway: 0.9, recoil: 0.62, spread: 1.6, model: 'shotgun' },
  gl:    { name: '40 MM LAUNCHER', use: 'Lobs grenades to 350 m', cls: 'gl', ammo: '40mm', mode: 'semi', rpm: 110, mag: 6, reserve: 48, reload: 4.8, aimFov: 34, optic: 'iron', sway: 1.1, recoil: 0.5, spread: 2.2, model: 'gl' },
  rpg:   { name: 'RPG', use: 'Trucks and groups',         cls: 'launcher', ammo: 'rocket', mode: 'single', cycle: 0.6, mag: 1, reserve: 10, reload: 3.8, aimFov: 26, optic: 'iron', sway: 1.3, recoil: 0.5, spread: 3.0, model: 'rpg' },
};
/** Order in the gun menu and on the keys of GUN_KEYS. The player owns all of them; ammunition is what runs out. */
export const GUN_ORDER = ['bolt', 'dmr', 'amr', 'ar', 'ak', 'smg', 'rpg', 'lmg', 'mmg', 'shotgun', 'gl'];
export const GUN_KEYS = [['Digit1', '1'], ['Digit2', '2'], ['Digit3', '3'], ['Digit4', '4'], ['Digit5', '5'], ['Digit6', '6'], ['Digit7', '7'], ['Digit8', '8'], ['Digit9', '9'], ['Digit0', '0'], ['Minus', '-']];
export const GRENADES = { max: 8, start: 4, ...mode.arms?.grenades };
export const START_LOADOUT = { slots: ['bolt', 'ar', null, null], grenades: 4, ...mode.arms?.start };   // slot 1 sniper, 2 rifle/SMG, 3 launcher, 4 spare. Swapping leaves the old gun on the ground.
/** Damage falls with remaining energy. part: head|torso|arm|leg */
export function damageAt(ammoId, speed, part = 'torso') { const a = AMMO[ammoId]; const e = Math.min(1, (speed / a.v) ** 2); const k = part === 'head' ? 4 : part === 'torso' ? 1 : a.dmg >= 200 ? 1 : a.dmg >= 150 ? 0.42 : 0.5; /* arms and legs: a wound he will bleed to death from (enemies/wounds.js); only the heaviest rifle kills there at once */ return a.dmg * (0.35 + 0.65 * e) * k; }
// a mode may change single numbers of a gun or a round (mode.arms)
for (const [T, own] of [[AMMO, mode.arms?.ammo], [WEAPONS, mode.arms?.weapons]]) for (const k in own || {}) Object.assign(T[k], own[k]);
