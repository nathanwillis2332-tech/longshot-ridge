// Which mode is being played, and what it brings along. The shared game never asks "is this Waves?": it reads a value or calls a hook of `mode`.
// ?mode=waves in the address decides, else the mode this site was built for (GAME_MODE, see vite.config.js). main.js fills `mode` before any other file of the game runs, so files may read it at their top level.
const web = typeof location !== 'undefined', U = new URLSearchParams(web ? location.search : '');
/** The mode this build opens by itself. */
export const HOME = (typeof __GAME_MODE__ !== 'undefined' && __GAME_MODE__) || (typeof process !== 'undefined' && process.env?.GAME_MODE) || 'mission';
export const MODES = [['mission', 'Mission'], ['waves', 'Waves'], ['zombies', 'Zombies']];
const want = U.get('mode') || HOME;
export const MODE_ID = MODES.some((m) => m[0] === want) ? want : 'mission';
/** Name in front of everything a mode keeps on this device. On its own site a mode keeps the name it always had, so nobody loses ranks or best results; opened on another mode's site it has a name of its own. */
export const SAVE = MODE_ID === 'zombies' ? 'lrz.' : MODE_ID === HOME ? 'lr.' : { mission: 'lrm.', waves: 'lrw.' }[MODE_ID];
/** The mode itself: everything a mode may bring is described in modes/README.md. Empty parts mean "the standard". */
export const mode = { id: MODE_ID, look: {}, rules: {} };
/** Load the chosen mode. First its values (the shared files read them while they are being loaded), then the parts that are built on the shared game. */
export async function loadMode(id = MODE_ID) {
  const m = await ({ mission: () => import('../modes/mission/index.js'), waves: () => import('../modes/waves/index.js'), zombies: () => import('../modes/zombies/index.js') })[id](); Object.assign(mode, { id }, m.default); if (mode.parts) Object.assign(mode, (await mode.parts()).default); return mode;
}
/** To another address of the game. The same address again is loaded again: with a "#" in it (two players) a browser would otherwise stay where it is. */
export function jump(href, replace = false) { if (href.split('#')[0] === location.href.split('#')[0]) { if (href !== location.href) history.replaceState(null, '', href); location.reload(); } else if (replace) location.replace(href); else location.href = href; }
/** Another mode is another set of files, so the page loads again. */
export function chooseMode(k) { const u = new URL(location.href); for (const n of ['mode', 'wave', 'start', 'duo', 'host']) u.searchParams.delete(n); if (k !== HOME) u.searchParams.set('mode', k); u.hash = ''; jump(u.href); }
