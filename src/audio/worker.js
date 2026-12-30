// Renders the whole bank off the main thread, most important sounds first.
import { BANK, render } from './synth.js';
import { VOICES } from '../modes/voices.js';
const FIRST = ['uiTap', 'uiOpen', 'uiPick', 'scopeIn', 'scopeOut', 'zoomTick', 'rifleShot', 'rifleTail', 'arShot', 'akShot', 'boltUp', 'boltBack', 'boltForward', 'boltDown', 'casing', 'ir', 'irRoom', 'stepSand', 'stepGravel', 'impactSand', 'impactMetal', 'impactMud', 'enemyRifle', 'bulletSnap', 'cloth', 'proneDown', 'smgShot', 'dmrShot', 'amrShot', 'arMagOut', 'arMagIn', 'chargeBack', 'chargeForward', 'weaponSwap', 'explosionHE', 'explosionFrag', 'arShotFar', 'akShotFar', 'breathIn', 'breathOut'];
onmessage = async (e) => { const { seed, lite, mode } = e.data; if (VOICES[mode]) (await VOICES[mode]()).default(BANK); const names = [...FIRST, ...Object.keys(BANK).filter((n) => !FIRST.includes(n))];
  for (let v = 0; v < 9; v++) for (const n of names) { if (v >= (lite && !BANK[n][2] ? Math.min(3, BANK[n][1]) : BANK[n][1])) continue; try { const ch = render(n, v, seed); postMessage({ n, v, ch }, ch.map((c) => c.buffer)); } catch (err) { postMessage({ n, v, err: String(err) }); } }
  postMessage({ done: true }); };
