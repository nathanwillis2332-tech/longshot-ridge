// Who is in this match: which of the bodies under public/assets/human are loaded. Every body costs a download and memory, so a match takes a few of them and the next match others.
// No three.js here: tools/pack.mjs and the unit tests read it too.
/** The hands of this one are let into the player's cuffs (outfits/scans.js), so he is always there. */
export const DONOR = 'man3';
export const NEWER = ['captain', 'scout', 'gunner', 'runner'], FIGHTERS = [...NEWER, 'man0', 'man1', 'man2', 'man4', 'man5'];
export const TOWN = ['trader', 'elder', 'baker', 'mechanic'];
/** The dead: for each kind the bodies it can have, all of a similar build (modes/zombies/people.js). */
export const DEAD = { nurse: ['nurse', 'granny'], hoodie: ['hoodie', 'gaunt'], office: ['office', 'worker'], fat: ['fat'], riot: ['riot', 'fireman'], brute: ['brute'] };
/** Downloaded only by who needs it: these files stay outside the packs (tools/pack.mjs). */
export const SINGLE = new Set([...FIGHTERS, ...TOWN, ...Object.values(DEAD).filter((l) => l.length > 1).flat()]);
export const isSingle = (file) => { const m = /(?:^|\/)human\/([a-z0-9]+)(?:_[cnm]\.webp|\.glb)$/.exec(file); return !!m && SINGLE.has(m[1]); };
const hash = (s) => { let h = 2166136261; for (const c of String(s)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };
/** count different ones of list; the same word gives the same ones, on every machine */
export function draw(list, count, word) { const l = [...list]; let h = hash(word); for (let i = l.length - 1; i > 0; i--) { h = Math.imul(h ^ (h >>> 15), 2246822519) + 0x9e3779b9 | 0; h ^= h >>> 13; const j = (h >>> 0) % (i + 1); [l[i], l[j]] = [l[j], l[i]]; } return l.slice(0, count); }
/** small: a phone, or several players, who must all see the same people whatever they play on. */
export function castOf(word, small) { const [a] = draw(NEWER, 1, word + '/n'); return { fighters: [a, DONOR, ...draw(FIGHTERS.filter((n) => n !== a), small ? 1 : 2, word + '/f')], town: draw(TOWN, small ? 3 : 4, word + '/t') }; }
/** One body for every kind (small) or all of them. */
export const deadOf = (word, small) => Object.fromEntries(Object.entries(DEAD).map(([k, l]) => [k, small ? draw(l, 1, word + '/' + k) : l]));
