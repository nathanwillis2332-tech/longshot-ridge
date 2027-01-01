// What may come over the line, and how much of it. Plain JavaScript without the game, so that node can check it (tools/tests/net/rules.test.mjs).
// Everything that is not in the list below, has a wrong type, a number that is none, or comes too often is dropped before anybody looks at it. The list with the reasons stands in ARCHITECTURE.md, "Two players".
const num = (a, b) => (v) => typeof v === 'number' && v >= a && v <= b;                    // NaN and endless numbers fail both comparisons
const int = (a, b) => (v) => Number.isInteger(v) && v >= a && v <= b;
const text = (n) => (v) => typeof v === 'string' && v.length <= n;
const one = (set) => { const S = set instanceof Set ? set : new Set(set); return (v) => S.has(v); };
const word = (o) => (v) => typeof v === 'string' && Object.hasOwn(o, v);                   // a key of a table; "constructor" is none
const row = (n, f) => (v) => Array.isArray(v) && v.length === n && v.every(f);
const FAR = 4000, place = row(3, num(-FAR, FAR)), way = row(3, num(-1.02, 1.02)), speed3 = row(3, num(-60, 60)), or0 = (f) => (v) => v === 0 || f(v), maybe = (f) => (v) => v == null || f(v), flag = one([0, 1]);
const unit = (v) => way(v) && Math.abs(v[0] * v[0] + v[1] * v[1] + v[2] * v[2] - 1) < 0.06;
const BADKEY = new Set(['__proto__', 'constructor', 'prototype']), IS = {}; for (const k of ['dir', 'point', 'from', 'pos', 'center', 'vel', 'away', 'normal']) IS[k] = 'object'; for (const k of ['part', 'bone', 'ammo', 'style', 'cause']) IS[k] = 'string'; for (const k of ['amount', 'dmg', 'speed', 'force', 'radius', 'strength', 'dur', 'size']) IS[k] = 'number';
/** A small bag of numbers, words, vectors and further bags, as wire.js packs it. What the game calls dir is a direction, amount a number, bone a bone (when their names are given). */
export function plain(o, max = 48, deep = 3, bones = null) {
  let left = max; const go = (v, d) => {
    if (--left < 0) return false; if (v === null || typeof v === 'boolean') return true; if (typeof v === 'number') return v >= -1e5 && v <= 1e5; if (typeof v === 'string') return v.length <= 40; if (typeof v !== 'object' || Array.isArray(v) || d < 0) return false;
    for (const k of Object.keys(v)) { if (k === '_v') { if (!row(3, num(-1e4, 1e4))(v[k])) return false; continue; } if (BADKEY.has(k) || k.length > 24 || !go(v[k], d - 1)) return false; const t = IS[k]; if (t && v[k] !== null && (typeof v[k] !== t || (t === 'object' && !v[k]._v && typeof v[k].x !== 'number') || (k === 'bone' && bones && !Object.hasOwn(bones, v[k])))) return false; } return true;
  }; return typeof o === 'object' && o !== null && !Array.isArray(o) && go(o, deep);
}
/** What each thing that can happen to a truck comes with. */
const TRUCK = { explode: (v) => v.length < 2 && (v[0] == null || plain(v[0])), ignite: (v) => maybe(text(24))(v[0]) && maybe(num(0, 100))(v[1]), popTyre: (v) => int(0, 3)(v[0]) && (!v[1] || plain(v[1])), disable: (v) => maybe(text(24))(v[0]), _engineOut: (v) => !v.length, _shatter: (v) => text(24)(v[0]), _cookOff: (v) => maybe((x) => typeof x === 'boolean')(v[0]) };
const bagOf = (w) => (v) => plain(v, 48, 3, w.bones),  acts = (w) => (v) => word(w.acts)(v) && !['dismount', 'climb', 'mountGun'].includes(v);
/*
 A rule: { is: [a check for every part behind the kind], opt: how many of them may be missing at the end, also: a check of the whole, per: at most so many a second, more: so many at once after a pause }.
 words: { guns: WEAPONS, ammo: AMMO, acts: ACTIONS, trades: ROLES, bones: the bones of a body, and with the dead kinds: TYPES, drops: DROPS }
*/
/** What both may say to one another. */
const both = (w, bag = bagOf(w)) => ({
  hi: { is: [(o) => plain(o) && (o.map === undefined || text(12)(o.map)) && (o.who === undefined || text(12)(o.who))], per: 1, more: 6 }, in: { is: [], per: 1, more: 6 }, beat: { is: [], per: 2, more: 60 },
  a: { is: [acts(w), (o) => bag(o) && (o.dur === undefined || num(0.05, 12)(o.dur))], per: 10, more: 40 },
  gun: { is: [word(w.guns)], per: 4, more: 14 },
  b: { is: [place, unit, num(0, 2000), word(w.ammo), flag, word(w.guns)], per: 60, more: 260 },
  k: { is: [one(['launch', 'lob', 'throwFrag', 'throwPack']), place, speed3, flag, num(0, 4)], per: 6, more: 24 },
  x: { is: [place, word(w.ammo), num(0.1, 4), or0(way), int(0, 3), int(-1, 40)], per: 8, more: 40 },
  up: { is: [flag], per: 5, more: 30 }, thx: { is: [], per: 0.5, more: 4 }, am: { is: [word(w.guns), int(1, 400)], per: 1.5, more: 4 }, back: { is: [word(w.guns), int(1, 400)], per: 1.5, more: 4 },
  bk: { is: [int(0, 1e5)], per: 6, more: 60 }, sp: { is: [int(0, 255)], per: 1.5, more: 5 }, sh: { is: [int(0, 255)], per: 4, more: 12 }, my: { is: [num(0, 1e8), int(0, 1e5), int(0, 1e5), int(0, 1e6), int(0, 1e6), int(0, 1e4)], per: 3, more: 20 },
});
const hit = (w) => [int(0, 255), word(w.ammo), num(1, 2000), num(0, 1e6), unit, one(['head', 'torso', 'arm', 'leg']), text(16), place, num(0, 80)];
/** One friend to another one goes by way of the host: "to" somebody in particular, "of" somebody (whatever the host passes on). What is in it is looked at by the same rules. */
const AMONG = new Set(['up', 'thx', 'am', 'back', 'sh']), PASSED = new Set([...AMONG, 'a', 'b', 'k', 'x', 'sp', 'my']), inner = (S) => (v) => Array.isArray(v) && S.has(v[0]);
/** What the host listens to: the guest. There is no "h" (he hurts me), "over", "again", "skip" and "c" (a house falls): those are the host's alone. "ask" is a wish the host's player sees. */
export const fromGuest = (w, bag = bagOf(w)) => ({
  ...both(w), to: { is: [int(1, 3), inner(AMONG)], per: 12, more: 40 }, f: { is: hit(w), per: 70, more: 320 }, ask: { is: [one(['again', 'skip'])], per: 0.5, more: 4 }, need: { is: [], per: 0.3, more: 3 }, br: { is: [place], per: 3, more: 12 },
  t: { is: [int(0, 40), (o) => typeof o === 'object' && o !== null && Object.keys(o).every((k) => ['tag', 'surf', 'bone', 'bn', 'ex'].includes(k)) && text(16)(o.tag) && text(12)(o.surf) && int(0, 80)(o.bone) && text(24)(o.bn), place, way, place, way, text(20), word(w.ammo), num(1, 2000), flag, way], per: 90, more: 420 },
  ...(w.kinds && { g: { is: [int(0, 255), num(1, 400), way], per: 10, more: 40 }, o: { is: [], per: 2, more: 6 }, H: { is: [flag], per: 2, more: 8 }, G: { is: [num(0, 6), flag, int(-1, 255)], per: 1, more: 4 }, Q: { is: [int(1, 1e6), word(w.drops)], per: 2, more: 10 } }),
});
/** What the guest listens to: the host. */
export const fromHost = (w) => {
  const bag = bagOf(w), id = int(0, 255), C = num(-FAR, FAR), list = (n, f) => (v) => Array.isArray(v) && v.length <= n && v.every(f), base = {
    '=': { is: [(o) => typeof o === 'object' && o !== null && int(0, 1e6)(o.g) && num(-1e12, 1e12)(o.t) && int(1, 1e4)(o.n) && one(['fight', 'break', 'done'])(o.phase) && num(-5, 1e4)(o.left) && list(256, id)(o.men) && list(64, (k) => row(4, int(-1, 255))(k))(o.trucks) && list(400, (v) => text(24)(v) || int(0, 1e5)(v))(o.houses) && list(200, int(0, 1e4))(o.crates) && list(300, int(0, 1e5))(o.broken) && (o.drops === undefined || (!!w.drops && list(40, (d) => Array.isArray(d) && d.length === 5 && int(1, 1e6)(d[0]) && word(w.drops)(d[1]) && d.slice(2).every(C))(o.drops)))], per: 1, more: 8 },
    ...both(w), of: { is: [int(1, 3), inner(PASSED)], per: 200, more: 900 }, pl: { is: [list(3, (p) => Array.isArray(p) && p.length === 2 && int(1, 3)(p[0]) && (p[1] === 0 || text(12)(p[1])))], per: 3, more: 20 },   // who else is playing: [place, body]
    beat: { is: [num(0, 1)], opt: 1, per: 2, more: 60 },   // the host's says what time of day it is (world/day.js)
    h: { is: [(o) => bag(o) && num(0, 1e4)(o.amount)], per: 30, more: 200 }, over: { is: [], per: 1, more: 4 }, c: { is: [(v) => text(24)(v) || int(0, 1e5)(v)], per: 6, more: 40 },
    W: { is: [(o) => plain(o) && int(1, 1e4)(o.n) && one(['fight', 'break', 'done'])(o.phase) && num(-5, 1e4)(o.t)], per: 6, more: 40 }, q: { is: [id, maybe(text(24))], per: 80, more: 900 },
    e: { is: [one(['mortar:call', 'mortar:fired', 'mortar:silenced', 'enemy:scream', 'enemy:spitter', 'night:on', 'night:won']), int(-1, 255)], per: 6, more: 30 }, T: { is: [int(0, 40), one(['explode', 'ignite', 'popTyre', 'disable', '_engineOut', '_shatter', '_cookOff']), (v) => Array.isArray(v) && v.length <= 2, int(0, 2)], opt: 1, also: (m) => TRUCK[m[2]](m[3]), per: 60, more: 300 },
  }, act = { is: [id, word(w.acts), bag], per: 160, more: 1500 };
  const head = (o) => typeof o === 'object' && o !== null && maybe(int(0, 1e6))(o.g) && int(1, 1e4)(o.n) && text(24)(o.why) && text(12)(o.diff) && Array.isArray(o.men) && o.men.length <= 256 && (o.at === undefined || place(o.at));
  if (!w.kinds) return {
    ...base, p: act, R: { is: [(o) => head(o) && o.men.every((m) => Array.isArray(m) && m.length === 9 && id(m[0]) && word(w.guns)(m[1]) && (m[2] === 0 || word(w.trades)(m[2])) && int(-1, 40)(m[3]) && int(-1, 15)(m[4]) && m.slice(5).every(C))], per: 2, more: 10 },
    d: { is: [id, text(16), bag, place, C, int(0, 2)], per: 40, more: 200 }, n: { is: [id, bag, maybe(bag)], opt: 1, per: 30, more: 100 }, u: { is: [id], per: 30, more: 100 }, s: { is: [id, place, unit, int(0, Object.keys(w.ammo).length - 1), flag, flag, num(0, 1e4)], per: 160, more: 1200 }, F: { is: [int(0, 400)], per: 1, more: 6 }, w: { is: [place], per: 5, more: 30 },
  };
  const card = (m) => Array.isArray(m) && m.length === 8 && id(m[0]) && word(w.kinds)(m[1]) && m.slice(2, 6).every(C) && one(['dig', 'feed', 'hunt'])(m[6]) && flag(m[7]);
  return {
    ...base, p: act, R: { is: [(o) => head(o) && int(0, 1e4)(o.all) && int(0, 1e4)(o.left) && o.men.every(card)], per: 2, more: 10 }, z: { is: [card], per: 20, more: 120 }, d: { is: [id, text(16), bag, place, C, flag], per: 60, more: 300 },
    P: { is: [id, way, num(0, 2000)], per: 40, more: 200 }, L: { is: [id, one(['armL', 'armR', 'legL', 'legR']), way, num(0, 2000), num(0, 40)], per: 40, more: 200 }, l: { is: [id], per: 40, more: 200 }, n: { is: [id, bag], per: 60, more: 300 },
    V: { is: [id, text(24), num(0, 9)], per: 40, more: 300 }, S: { is: [num(0, 3)], per: 6, more: 30 }, m: { is: [place, or0(place)], opt: 1, per: 10, more: 40 }, v: { is: [place, speed3, id], per: 10, more: 40 }, O: { is: [id], per: 4, more: 12 },
    D: { is: [place, or0(place), word(w.drops), int(1, 1e6)], per: 20, more: 80 }, r: { is: [or0(place), or0(place), one(['start', 'won', 'lost', 'left']), num(-5, 1e4)], per: 6, more: 30 }, Q: { is: [int(1, 1e6), word(w.drops)], per: 2, more: 10 },
  };
};
/** Fills up with `per` a second to at most `more`; each message takes one. */
export class Tap { constructor(per, more, t = 0) { this.per = per; this.more = more; this.n = more; this.t = t; } take(t, k = 1) { this.n = Math.min(this.more, this.n + Math.max(0, t - this.t) * this.per); this.t = t; if (this.n < k) return false; this.n -= k; return true; } }
/** The door of one machine: text(raw) gives the message or null, bytes(buffer) true or false. What is turned away is counted in `no` (kind or reason: how often). */
export class Gate {
  /** rules: fromGuest(...) or fromHost(...). host: this machine is the host, so the other side is not trusted at all. */
  constructor(rules, { host = false, now = () => performance.now() / 1000 } = {}) { this.rules = rules; this.host = host; this.now = now; const t = now(); this.longest = host ? 2000 : 60000; this.most = host ? 30000 : 120000; this.taps = new Map(); this.all = new Tap(host ? 260 : 900, host ? 1600 : 6000, t); this.pos = new Tap(40, 160, t); this.no = {}; this.sum = 0; this.wild = new Tap(host ? 60 : 1e9, host ? 3000 : 1e9, t); this.flood = false; }
  refuse(why) { this.no[why] = (this.no[why] || 0) + 1; this.sum++; if (!this.wild.take(this.now())) this.flood = true; return null; }
  text(raw) {
    const t = this.now(); if (typeof raw !== 'string' || raw.length > this.most) return this.refuse('size'); if (raw.length > this.longest && !raw.startsWith('["+",')) return this.refuse('size'); if (!this.all.take(t, this.host ? Math.ceil(raw.length / 1000) : 1)) return this.refuse('rate'); let m; try { m = JSON.parse(raw); } catch { return this.refuse('text'); } if (!Array.isArray(m)) return this.refuse('kind'); return m[0] === '+' ? this._bundle(m, t, raw.length) : this._one(m, t);
  }
  /** Several at once (net/flow.js, Mail): each one is looked at by itself, and what is wrong is left out. */
  _bundle(m, t, size) {
    if (m.length > 340 || !num(0, 1e14)(m[1]) || !num(-1e14, 1e14)(m[2])) return this.refuse('bundle'); const o = [m[0], m[1], m[2]]; let n = 0, packs = 0; for (let i = 3; i < m.length; i++) {
      const v = m[i]; if (typeof v === 'number') { if (num(0, 60000)(v)) o.push(v); else this.refuse('bundle'); } else if (typeof v === 'string') { if (++packs === 1 && v.length <= 16004) o.push(v); else this.refuse('size'); } else if (!Array.isArray(v)) this.refuse('kind'); else if (++n > 1 && !this.all.take(t)) this.refuse('rate'); else if (size > this.longest && JSON.stringify(v).length > this.longest) this.refuse('size'); else { const q = this._one(v, t); if (q) o.push(q); }
    } return o;
  }
  /** by: whose it is when the host passes it on; each has a measure of his own. */
  _one(m, t, by = '') {
    if (typeof m[0] !== 'string' || !Object.hasOwn(this.rules, m[0])) return this.refuse('kind'); const k = m[0], r = this.rules[k], n = m.length - 1; if (n > r.is.length || n < r.is.length - (r.opt || 0)) return this.refuse(k);
    for (let i = 0; i < n; i++) if (!r.is[i](m[i + 1])) return this.refuse(k); if (r.also && !r.also(m)) return this.refuse(k); if ((k === 'to' || k === 'of') && !this._one(m[2], t, k + m[1])) return null; const key = by + k; let tap = this.taps.get(key); if (!tap) this.taps.set(key, (tap = new Tap(r.per, r.more, t))); return tap.take(t) ? m : this.refuse('rate');
  }
  /** Positions: the guest sends one of a fixed length, the host a list whose length must fit what it says of itself (man, truck: numbers per entry), with his own place behind it and then those of the other friends (first number: 2 + 16 times the seat). */
  bytes(b, man = 13, truck = 13) {
    if (!(b instanceof ArrayBuffer) || b.byteLength % 2 || b.byteLength < 12 || b.byteLength > 12000) return this.refuse('size') || false; if (!this.pos.take(this.now())) return this.refuse('rate') || false; const a = new Int16Array(b);
    const own = (o, i = 0) => (i ? (a[o] & 15) === 2 && a[o] >> 4 > 0 && a[o] >> 4 < 4 : a[o] === 2) && a[o + 11] >= 0 && a[o + 11] < 4 && a[o + 13] >= 0 && a[o + 13] < 6 && a[o + 14] >= 0 && a[o + 14] < 11 && a[o + 15] >= 0 && a[o + 15] <= 1000 && a[o + 16] >= 0 && a[o + 16] <= 2, all4 = (o) => { const n = (a.length - o) / 20; if (!Number.isInteger(n) || n > 4) return false; for (let i = 0; i < n; i++) if (!own(o + i * 20, i)) return false; return true; }; if (a[0] === 2) return (a.length === 20 && own(0)) || this.refuse('place') || false;
    if (a[0] !== 1 || this.host) return this.refuse('place') || false; const all = 6 + a[2] * man + a[3] * truck; return a[2] >= 0 && a[3] >= 0 && (a.length === all || all4(all)) ? true : this.refuse('place') || false;
  }
}
