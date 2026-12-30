/*
 How the dead hunt together, by level and wave. Never how many they are or how hard they bite: from how many sides they come, whether they cut off somebody who runs, whether leapers work in twos.
   sides   from so many directions at once, evenly spread round him; the next one comes from the side with the fewest
   round   share of those already hunting who take a way round instead of the shortest one        cut   share of the runners who make for where he will be, not for where he is
   wait    they wait behind the corner, out of his sight, until so many are there (or six seconds are over), then all of them come at once; 0 = nobody waits
   call    sides from which those come whom a screamer calls                                       twins leapers keep together and jump one right after the other, from two sides
*/
import { clamp } from '../../../core/noise.js';
const LEVEL = {
  easy: { sides: [1, 2], round: [0, 0], cut: [0, 0], wait: [0, 0], call: [1, 1], twins: 99 },
  normal: { sides: [2.6, 4], round: [0.1, 0.25], cut: [0.25, 0.6], wait: [0, 3.4], call: [2, 3], twins: 3 },
  hard: { sides: [5, 8], round: [0.25, 0.5], cut: [0.8, 1], wait: [3, 6.4], call: [3, 3], twins: 1 },
};
/** The first number of each pair is for wave 1, the second for wave 10 and all that follow. */
export function pack(level, wave) { const L = LEVEL[level] || LEVEL.normal, k = clamp((wave - 1) / 9), at = ([a, b]) => a + (b - a) * k; return { sides: Math.round(at(L.sides)), round: at(L.round), cut: at(L.cut), wait: Math.round(at(L.wait)), call: Math.round(at(L.call)), twins: wave >= L.twins }; }
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)), bearing = (p, P) => Math.atan2(p.x - P.x, p.z - P.z);
/** Seconds until somebody at p with this speed can meet him, if he goes on as he does now; 99 when never. */
export function meet(p, P, v, speed) { const x = P.x - p.x, z = P.z - p.z, a = v.x * v.x + v.z * v.z - speed * speed, b = 2 * (x * v.x + z * v.z), c = x * x + z * z; if (Math.abs(a) < 0.05) return b < -0.05 ? -c / b : 99; const D = b * b - 4 * a * c; if (D < 0) return 99; const q = Math.sqrt(D), t1 = (-b - q) / (2 * a), t2 = (-b + q) / (2 * a), lo = Math.min(t1, t2), hi = Math.max(t1, t2); return lo > 0 ? lo : hi > 0 ? hi : 99; }
export const hunts = (f) => f.alive && !f.crawl && (f.state === 'hunting' || f.state === 'attack' || f.state === 'rising');
export class Pack {
  constructor(dir) { this.dir = dir; this.reset(); }
  reset() { this.how = pack(this.dir.ctx.settings?.difficulty, this.dir.ctx.waves?.n || 1); this.axis = this.dir.rng() * 6.283; this.next = []; this.t = 0; this.held = 0; this.looseT = 0; }
  /** The emptiest of the sides. */
  least(P) { const n = this.how.sides, c = new Array(n).fill(0); for (const f of this.dir.list) if (hunts(f) && f.dist < 80) { const k = Math.round(wrap(bearing(f.pos, P) - this.axis) / 6.283 * n); c[(k + n) % n]++; } let b = 0, s = 1e9; for (let i = 0; i < n; i++) { const w = c[i] + this.dir.rng() * 0.9; if (w < s) { s = w; b = i; } } return this.axis + b * 6.283 / n; }
  /** The direction the next new one is to come from: where a screamer called them to, out of the way he is running, else the emptiest side. */
  side(P, who) { if (this.next.length) return this.next.shift(); return this.ahead(who) ?? this.least(P); }
  /** Out of the way he is running, for as many as the level says; null when he does not run. */
  ahead(who) { const v = who?.flow, r = this.dir.rng; return v && Math.hypot(v.x, v.z) > 2.8 && r() < this.how.cut * 0.85 ? Math.atan2(v.x, v.z) + r.range(-0.6, 0.6) : null; }
  /** Somebody screamed: whoever comes now comes from all these sides, and those who are here already spread. */
  called(f, P) { const n = this.how.call, a = bearing(f.pos, P); this.next.length = 0; for (let i = 0; i < 3; i++) this.next.push(a + (i % n) * 6.283 / Math.max(2, n)); let i = 1; if (n > 1) for (const o of this.dir.list) if (o !== f && hunts(o) && o.dist > 18 && o.via == null) o.via = a + (i++ % n) * 6.283 / n; }
  /** It has found out about him. */
  joins(f) { f.via = null; f.heldT = f.looseT = 0; const r = f.rng; f.cuts = r() < this.how.cut; if (f.kind !== 'brute' && f.kind !== 'fat' && r() < this.how.round) { const P = this.dir.ctx.player?.pos; if (P) f.via = bearing(f.pos, P) + (r() < 0.5 ? -1 : 1) * r.range(0.7, 1.6); } }
  /** Does it wait round the corner for the others? Only where he cannot see it, never for long, and never when he comes nearer. */
  waits(f, d) { const n = this.how.wait, t = this.dir.time; if (n < 2 || f.sees || f.crawl || f.kind === 'brute' || d > 34 || d < 13 || t < f.looseT || f.rage > t || this.dir.remaining < 6) { f.heldT = 0; return false; } f.heldT ||= t; if (t < this.looseT || t - f.heldT > 6) { f.heldT = 0; f.looseT = t + 15; return false; } return true; }
  /** Once a second: leapers without a partner find one, and they part to come at him from two sides. */
  update(dt) {
    if ((this.t -= dt) > 0) return; this.t = 0.5; if (this.how.wait > 1) { const D = this.dir; let n = 0, one = null; for (const f of D.list) if (f.alive && f.heldT) { n++; one ||= f; } this.held = n; if (n >= this.how.wait) { this.looseT = D.time + 0.8; for (const f of D.list) if (f.alive && f.heldT) f.rage = D.time + 4; D.say(one, 'zScream', 0, 1.3); } } if (!this.how.twins) return; let a = null; for (const f of this.dir.list) { if (!f.alive || f.kind !== 'leaper' || f.crawl) continue; if (f.twin?.alive) { const P = this.dir.ctx.player?.pos; if (P && f.via != null && Math.abs(wrap(bearing(f.pos, P) - bearing(f.twin.pos, P))) > 1.1) f.via = null; /* far enough round */ continue; } if (!a) { a = f; continue; } const P = this.dir.ctx.player?.pos; a.twin = f; f.twin = a; if (P) { const x = bearing(a.pos, P), g = wrap(bearing(f.pos, P) - x); if (Math.abs(g) < 1.6) { const m = x + g / 2, k = g > 0 || (!g && f.rng() < 0.5) ? 1 : -1; a.via = m - k * 1.25; f.via = m + k * 1.25; } /* one round each side, so that neither has much further to go */ } a = null; }
  }
  /** Where he is in T seconds if he keeps running this way; where a wall ends his way he has to turn, so no further than that. */
  on(p, v, T) { const N = this.dir.ctx.nav; if (!N?.free) return null; const s = Math.hypot(v.x, v.z), far = s * T; let l = 0, miss = 0; for (let m = 1.5; m <= far; m += 1.5) if (N.free(p.x + v.x / s * m, p.z + v.z / s * m)) { l = m; miss = 0; } else if (++miss > 2) break; return l > 3 ? N.nearestFree(p.x + v.x / s * l, p.z + v.z / s * l, 4) : null; }
  /** Where f makes for: ahead of him if he runs, by way of its own side if it has one, else straight at him. out: a point it may write to. */
  goal(f, P, d, out) {
    const v = P.flow, N = this.dir.ctx.nav; if (v && f.cuts && f.runner && d > 7 && Math.hypot(v.x, v.z) > 2.8) { const front = Math.abs(wrap(bearing(f.pos, P.pos) - Math.atan2(v.x, v.z))) < 1, T = front ? clamp(d / 11, 0.4, 2) : clamp(meet(f.pos, P.pos, v, f.run) * 1.3 + 0.6, 1.2, 8), q = this.on(P.pos, v, T); if (q) { out.set(q.x, P.pos.y, q.z); return true; } }
    if (f.via != null) { if (d < (f.twin?.alive ? 10 : 17) || Math.abs(wrap(bearing(f.pos, P.pos) - f.via)) < 0.5) f.via = null; else { const R = clamp(d * 0.6, 13, 26), q = N?.nearestFree?.(P.pos.x + Math.sin(f.via) * R, P.pos.z + Math.cos(f.via) * R, 6); if (q) { out.set(q.x, this.dir.tac.floor(q.x, q.z, P.pos.y + 2), q.z); return true; } f.via = null; } } return false;
  }
  /** How he has been moving over the last second or so. */
  watch(P, dt) { if (!P) return; const v = (P.flow ||= { x: 0, z: 0 }), k = 1 - Math.exp(-2.2 * dt); v.x += ((P.dead ? 0 : P.vel?.x || 0) - v.x) * k; v.z += ((P.dead ? 0 : P.vel?.z || 0) - v.z) * k; }
}
