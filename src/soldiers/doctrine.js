/*
 How the soldiers fight on each level: what they do and how quickly, never how many they are or what they can take. (How wide they shoot and how much a hit hurts is in core/settings.js.)
   team     men to a fire team; 1 = everybody for himself, nobody waits for anybody
   react    everything a man needs time for: 1 = as he was born
   wait     seconds a pair waits for the other one to open fire before it runs anyway      pause   seconds between two moves of a team      keep   no nearer to him than this while they move up
   fan      while they move up they spread to both sides instead of all coming from one: metres of way a place well out to the side is worth
   swap     as soon as one of a pair ducks the other one comes up, this many seconds later; null = only while they cover somebody
   blind    seconds they go on firing at the last place they saw him      wide   how much wider they shoot when they only want to keep his head down
   hush     so many seconds without a shot from anybody: whoever knows where he is fires just over his cover for four seconds; null = they wait until they see him
   range    the first rounds of a fight go wide until they have found the range: so much wider at first, nearly gone after two or three times so many seconds; again after 25 s without a shot
   flanks   groups that may go round him at the same time, each on a side of its own      gap   seconds between two of them      by   men in such a group
   flush    he has not moved for `after` seconds: a grenade, at most one every `gap` seconds, from up to `reach` metres; fetch: a man who has one goes nearer for it
   rush     he reloads or keeps his head down and somebody is within r metres and knows: with chance p up to `men` run at him, `react` seconds after a shout; not again for `gap` seconds
   call     a team in trouble calls the next one within r metres; it comes `wait` seconds later; the next call not before `gap`
   back     share of a team that has to fall before the rest goes back to the next team      lost   seconds without orders after the leader has fallen
*/
export const DOCTRINE = {
  easy: { team: 1, react: 1.7, wait: 0, pause: [0, 0], keep: 40, fan: 0, swap: null, blind: 5, wide: 1, range: [2.6, 16], hush: null, flanks: 0, gap: [0, 0], by: 0, flush: { after: 16, gap: 45, reach: 24 }, rush: null, call: null, back: null, lost: [0, 0] },
  normal: { team: 4, react: 1, wait: 2.2, pause: [2.5, 5], keep: 32, fan: 4, swap: null, blind: 14, wide: 1.6, range: [1.6, 7], hush: 8, flanks: 1, gap: [9, 16], by: 2, flush: { after: 9, gap: 22, reach: 28 }, rush: { r: 24, p: 0.55, men: 2, react: [0.9, 1.6], gap: 24 }, call: { r: 100, wait: [4, 7], gap: 35 }, back: 0.5, lost: [3.5, 6] },
  hard: { team: 4, react: 0.6, wait: 1.4, pause: [0.6, 1.8], keep: 16, fan: 16, swap: 0.35, blind: 22, wide: 1.25, range: [0.5, 2.5], hush: 4, flanks: 2, gap: [3, 7], by: 4, flush: { after: 4.5, gap: 10, reach: 33, fetch: true }, rush: { r: 36, p: 0.95, men: 3, react: [0.25, 0.7], gap: 9 }, call: { r: 160, wait: [1.5, 3], gap: 16 }, back: 0.5, lost: [1.2, 2.4] },
};
export const doctrine = (ctx) => DOCTRINE[ctx.settings?.difficulty] || DOCTRINE.normal;
