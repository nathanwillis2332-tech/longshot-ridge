// Ten waves made by hand, then waves without end.
/**
 n: how many of the dead. mix: their kinds by weight, set: so many of a kind for certain (see enemies/types.js). runs: share of runners against the usual. speed, hp, hit: against the usual.
 press: how many may be on you at a time, every: seconds between two new ones, near and far: metres from you where they come out of the dark. fury: how soon they strike again. scent: seconds until the idle ones come anyway.
*/
export const PLAN = [
  { n: 16, mix: { hoodie: 5, office: 5 }, runs: 0.35, speed: 0.95, hp: 0.9, hit: 0.85, press: 7, every: 2.2, near: 30, far: 75, feed: 0.3, hunt: 0.4, scent: 10 },
  { n: 22, mix: { hoodie: 5, office: 4, nurse: 3 }, set: { leaper: 1 }, runs: 0.6, speed: 0.98, hp: 0.95, hit: 0.9, press: 9, every: 1.9, near: 28, far: 72, feed: 0.25, hunt: 0.45, scent: 8 },
  { n: 28, name: 'They run', mix: { hoodie: 3, office: 2, nurse: 6 }, set: { screamer: 1, fat: 1, leaper: 1, spitter: 1 }, runs: 1.4, hit: 0.95, press: 11, every: 1.6, near: 28, far: 70, feed: 0.2, hunt: 0.5, scent: 6 },
  { n: 34, mix: { hoodie: 5, office: 4, nurse: 3, fat: 1, leaper: 1 }, set: { riot: 2, screamer: 1, spitter: 2 }, runs: 1.0, press: 12, every: 1.4, near: 26, far: 68, feed: 0.2, hunt: 0.5, scent: 6 },
  { n: 38, name: 'Something big', mix: { hoodie: 5, office: 4, nurse: 3, fat: 1, riot: 1, leaper: 1 }, set: { brute: 1, screamer: 1, spitter: 2 }, runs: 1.1, press: 13, every: 1.3, near: 26, far: 66, feed: 0.15, hunt: 0.55, scent: 5 },
  { n: 44, name: 'The pack', mix: { hoodie: 2, office: 2, nurse: 4, leaper: 6 }, set: { screamer: 2, spitter: 2 }, runs: 1.4, hit: 1.05, press: 14, every: 1.15, near: 25, far: 65, feed: 0.1, hunt: 0.6, scent: 5 },
  { n: 50, name: 'Do not let them touch you', mix: { hoodie: 4, office: 3, nurse: 3, fat: 5, riot: 1, leaper: 1, spitter: 2 }, set: { screamer: 1 }, runs: 1.4, hit: 1.1, fury: 1.2, press: 15, every: 1.05, near: 25, far: 65, feed: 0.1, hunt: 0.6, scent: 4 },
  { n: 56, name: 'Two of the big ones', mix: { hoodie: 4, office: 4, nurse: 5, fat: 1.5, riot: 2, leaper: 2, spitter: 1 }, set: { brute: 2, screamer: 2 }, runs: 1.6, speed: 1.04, hit: 1.1, fury: 1.3, press: 16, every: 0.95, near: 24, far: 64, feed: 0.1, hunt: 0.7, scent: 4 },
  { n: 62, mix: { hoodie: 4, office: 3, nurse: 5, fat: 2, riot: 4, leaper: 3, spitter: 1.3 }, set: { screamer: 2 }, runs: 1.8, speed: 1.06, hp: 1.08, hit: 1.15, fury: 1.4, press: 18, every: 0.85, near: 24, far: 64, feed: 0.05, hunt: 0.8, scent: 3 },
  { n: 72, name: 'All of them', mix: { hoodie: 4, office: 3, nurse: 6, fat: 2, riot: 3, leaper: 3, spitter: 1.5 }, set: { brute: 3, screamer: 3 }, runs: 2, speed: 1.08, hp: 1.12, hit: 1.2, fury: 1.5, press: 20, every: 0.8, near: 24, far: 62, feed: 0.05, hunt: 0.8, scent: 3 },
];
const THEME = [null, { name: 'The pack', mix: { nurse: 4, leaper: 6, hoodie: 2 } }, { name: 'Two of the big ones', brute: 2 }, { name: 'Do not let them touch you', mix: { fat: 6, nurse: 4, hoodie: 3 } }, { name: 'Armoured', mix: { riot: 6, nurse: 3, office: 3 } }];
/** After the tenth it never ends: each a little more, faster and tougher than the one before, and every one with a face of its own. */
export function ruleOf(n) {
  if (n <= PLAN.length) return PLAN[Math.max(1, n) - 1]; const R = PLAN[PLAN.length - 1], k = n - PLAN.length, T = THEME[k % THEME.length]; return { ...R, n: Math.min(130, R.n + 7 * k), name: T?.name || '', mix: T?.mix || R.mix, set: { brute: 1 + (T?.brute || 0) + Math.floor(k / 3), screamer: 3 }, runs: 3, speed: Math.min(1.34, R.speed + 0.022 * k), hp: R.hp + 0.09 * k, hit: Math.min(2.4, R.hit + 0.06 * k), fury: Math.min(2.4, R.fury + 0.06 * k), press: 22, every: Math.max(0.45, R.every - 0.035 * k) };
}
