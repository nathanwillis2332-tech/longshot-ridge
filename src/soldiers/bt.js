/*
 A small behaviour tree. A node is {name, kind, kids?, tick(f, dt)} and answers OK, FAIL or RUN. Composites start from their first child every frame, so a
 higher branch (a grenade at the feet) takes over from a lower one (leaning out of a window) at once.
   sel(name, ...kids)        first child that does not fail             seq(name, ...kids)   all children in order until one fails or runs
   when(name, test, ...kids) guard: a sequence that only opens on test   act(name, fn)        leaf; fn(f, dt) returns false = FAIL, RUN, or anything else = OK
   not(kid)  chance(p, kid)  cooldown(seconds, kid)  once a while per man         queued(kid)  only when this man's turn to think has come
 While it ticks, the tree writes the names of the open branch to f.trail; trail(f) gives it as text for the debug view.
*/
export const OK = 1, FAIL = 0, RUN = 2;
const mk = (kind, name, kids, tick) => ({ kind, name, kids, tick });
const enter = (f, n) => { f.trail.length = f.depth; f.trail[f.depth++] = n.name; }, leave = (f, r) => { f.depth--; return r; };
export function sel(name, ...kids) { const n = mk('selector', name, kids, (f, dt) => { enter(f, n); for (let i = 0; i < kids.length; i++) { const r = kids[i].tick(f, dt); if (r !== FAIL) return leave(f, r); } return leave(f, FAIL); }); return n; }
export function seq(name, ...kids) { const n = mk('sequence', name, kids, (f, dt) => { enter(f, n); for (let i = 0; i < kids.length; i++) { const r = kids[i].tick(f, dt); if (r !== OK) return leave(f, r); } return leave(f, OK); }); return n; }
export function when(name, test, ...kids) { const body = kids.length === 1 ? kids[0] : seq(name, ...kids), n = mk('guard', name, [body], (f, dt) => { if (!test(f)) return FAIL; if (body.name === name) return body.tick(f, dt); enter(f, n); return leave(f, body.tick(f, dt)); }); return n; }
export function act(name, fn) { const n = mk('action', name, null, (f, dt) => { enter(f, n); const r = fn(f, dt); return leave(f, r === false ? FAIL : r === RUN ? RUN : OK); }); return n; }
export const not = (kid) => mk('invert', 'not ' + kid.name, [kid], (f, dt) => { const r = kid.tick(f, dt); return r === RUN ? RUN : r === OK ? FAIL : OK; });
export const chance = (p, kid) => mk('chance', `${kid.name} (${p})`, [kid], (f, dt) => (f.rng() < (typeof p === 'function' ? p(f) : p) ? kid.tick(f, dt) : FAIL));
let CD = 0; export const cooldown = (s, kid) => { const id = ++CD; return mk('cooldown', `${kid.name} (every ${s} s)`, [kid], (f, dt) => { const m = (f.cool ||= {}); if (f.dir.time < (m[id] ?? -1)) return FAIL; const r = kid.tick(f, dt); if (r !== FAIL) m[id] = f.dir.time + s; return r; }); };
export const queued = (kid) => mk('queued', kid.name, [kid], (f, dt) => (f.dir.slot() ? kid.tick(f, dt) : RUN));
export function run(tree, f, dt) { (f.trail ||= []).length = 0; f.depth = 0; return tree.tick(f, dt); }
export const trail = (f) => (f.trail || []).join(' > ');
/** The whole tree as indented text. */
export function print(n, d = 0) { return '  '.repeat(d) + `${n.kind === 'action' ? '- ' : n.kind + ' '}${n.name}` + (n.kids || []).map((k) => '\n' + print(k, d + 1)).join(''); }
