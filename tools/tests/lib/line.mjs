/* A line with a delay, for two pages of lib/pair.mjs. It does not touch the real connection: what link.say and link.blurt are given is taken out of the one page and put into the other one by the clock of the check, so it is the same whatever carries it (WebRTC or a relay), and every run is the same.
   LINES: ms = one way, jitter = up to so much earlier or later, loss = share of what has to be sent again (say) or is gone (blurt), order: everything through one pipe, a late packet holds up all behind it (a relay), gap: { every, for } seconds without a word.
   const L = await line({ h, g }, LINES.mobile, seed); await L.run(seconds); L.stats   Both pages go on together; L.pace(page, { every: 2 }) = 30 pictures a second, L.pause(page, seconds) = the phone stands still. */
export const LINES = {
  none: { ms: 17, jitter: 0, loss: 0 }, wifi: { ms: 20, jitter: 5, loss: 0 }, mobile: { ms: 80, jitter: 40, loss: 0.02 }, relay: { ms: 120, jitter: 60, loss: 0.02, order: true }, bad: { ms: 200, jitter: 100, loss: 0.05, gap: { every: 20, for: 1.5 } },
};
const rng = (a) => () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }, STEP = 1000 / 60;
/** One direction: when does what was sent at t arrive? null = never. */
export class Way {
  constructor(p, seed) { this.p = p; this.rnd = rng(seed); this.say = this.blurt = 0; }
  at(kind, t) {
    const p = this.p, r = this.rnd; let d = p.ms + p.jitter * (r() * 2 - 1), from = t; const lost = r() < p.loss; if (p.gap) { const k = (t / 1000) % p.gap.every, off = p.gap.every - p.gap.for; if (k >= off) { if (kind === 'b' && !p.order) return null; from = t + (p.gap.every - k) * 1000; } }
    if (lost) { if (kind === 'b' && !p.order) return null; d += Math.max(200, p.ms * 2.5); } const lane = p.order || kind === 's' ? 'say' : 'blurt'; let a = from + d; if (lane === 'say') a = this.say = Math.max(this.say + 0.01, a); return a;
  }
}
export async function line({ h, g }, p, seed = 5) {
  for (const e of [h, g]) await e((order) => {
    const D = game.duo, L = D.link; Object.defineProperty(L, 'relayed', { get: () => !!order, set() {} }); /* whatever the real line underneath does; a relay counts every message: places and words go together */ pair.out = []; pair.in = []; D.head?.clear(); const b64 = (b) => { const a = new Uint8Array(b); let s = ''; for (let i = 0; i < a.length; i += 4096) s += String.fromCharCode(...a.subarray(i, i + 4096)); return btoa(s); };
    L.say = (m) => { if (L.up) pair.out.push(['s', pair.ms(), JSON.stringify(m)]); }; L.blurt = (b) => { if (L.up) pair.out.push(['b', pair.ms(), b64(b)]); };
    pair.take = (k, d) => { const G = D.gate; if (k === 's') { const m = G ? G.text(d) : JSON.parse(d); if (m) L.on.say(m); } else { const s = atob(d), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); if (!G || G.bytes(a.buffer, L.per)) L.on.blurt(a.buffer); } };
    /** n steps with what has arrived in them: [when, kind, text] in order */
    pair.turn = (n, news) => { pair.in.push(...news); pair.in.sort((x, y) => x[0] - y[0]); pair.deliver = () => { const t = pair.ms(); while (pair.in.length && pair.in[0][0] <= t) { const [, k, d] = pair.in.shift(); pair.take(k, d); } }; pair.steps(n); const o = pair.out; pair.out = []; return { o, t: pair.ms() }; };
  }, p.order);
  const S = { toHost: { n: 0, bytes: 0, says: 0, blurts: 0, most: 0 }, toGuest: { n: 0, bytes: 0, says: 0, blurts: 0, most: 0 }, sec: 0, kinds: {} }, way = [new Way(p, seed), new Way(p, seed + 77)], least = Math.max(1, Math.floor((p.ms - p.jitter) / STEP)), T = [await h(() => pair.ms()), await g(() => pair.ms())], news = [[], []], N = Math.min(6, least);
  const turn = async (n) => {
    const r = await Promise.all([h(([n, w]) => pair.turn(n, w), [n, news[0]]), g(([n, w]) => pair.turn(n, w), [n, news[1]])]); news[0] = []; news[1] = [];
    r.forEach(({ o }, i) => { const to = 1 - i, s = i ? S.toHost : S.toGuest; for (const [k, t, d] of o) { const len = k === 'b' ? Math.floor(d.length * 0.75) : d.length; s.n++; s.bytes += len; s.most = Math.max(s.most, len); if (k === 'b') s.blurts++; else { s.says++; for (const m of d.startsWith('["+"') ? JSON.parse(d) : [JSON.parse(d)]) if (Array.isArray(m)) { const key = (i ? 'g' : 'h') + m[0]; S.kinds[key] = (S.kinds[key] || 0) + 1; } } const a = way[i].at(k, t - T[i]); if (a != null) news[to].push([a + T[to], k, d]); } }); S.sec += n / 60;
  };
  return { stats: S, async run(sec) { for (let i = Math.round(sec * 60); i > 0; i -= N) await turn(Math.min(N, i)); }, pace: (e, o) => e((o) => { pair.every = o.every || 1; }, o), pause: (e, sec) => e((s) => { pair.hold = pair.ms() + s * 1000; }, sec), sort: () => S };
}
