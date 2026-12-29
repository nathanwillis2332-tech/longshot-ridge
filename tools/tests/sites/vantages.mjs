import { SHELVES } from '../../../src/world/layout.js';
// The list of places a sniper would use, with the way up. route: world [x, z, 'v' = vault here].
export function VANTAGES(plan, chunk) { const o = [], add = (id, route, q = {}) => o.push({ id, route, ...q });
  add('ridge/spawn', [[0, 0]], { r: 5, slope: 2 }); add('ridge/left', [[-10, -1]], { r: 5, slope: 2 }); add('ridge/right', [[12, -1]], { r: 5, slope: 2 }); add('ridge/far-left', [[-90, 4]], { r: 8, slope: 3 }); add('ridge/far-right', [[90, 4]], { r: 8, slope: 3 });
  { const c = chunk('rest'); if (c) add('farm/rest hut', [[c.wx(0, 6), c.wz(0, 6)], [c.wx(.2, -.6), c.wz(.2, -.6)]], { r: 2.5 }); }
  add('trail/first-bend', [[-24, 10], [-34, -4], [-54, -24]], { r: 4, slope: 3 }); add('trail/second-bend', [[-24, 10], [-34, -4], [-54, -24], [-73, -52]], { r: 5, slope: 3 }); add('trail/foot', [[-32, -122]], { r: 6, slope: 3 });
  for (const c of plan) for (const t of c.tests) if (t.climb) add(`${c.site}/${c.id} ${t.name}`, [...t.climb, [t.x, t.z]], { y: t.y, r: 7 });
  for (const q of SHELVES) { const dx = q.top[0] - q.from[0], dz = q.top[1] - q.from[1], l = Math.hypot(dx, dz); add(`rocks/shelf-${q.f}`, [[q.from[0] - dx / l * 3, q.from[1] - dz / l * 3], [...q.from], [q.from[0] + dx * .5, q.from[1] + dz * .5], [q.top[0] - dx / l * 2.2, q.top[1] - dz / l * 2.2], [...q.top]], { r: 2.5, high: 2.6 }); }
  const C = (id, p) => { const c = chunk(id); return [c.wx(p[0], p[1]), c.wz(p[0], p[1]), p[2]]; }; void C;
  return o; }
