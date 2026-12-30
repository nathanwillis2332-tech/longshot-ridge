/*
 Camels and donkeys. ctx.animals = {list, rides, free}
 Loose ones graze, look about and stroll near their home (herder camp, oasis, villages, farm) and bolt when something bangs.
 Rides carry a hostile (enemies/index.js puts him in seats[0]): in peace they go their rounds in file; when the rider has been warned he gallops round the player and shoots from
 the saddle (Fighter._saddle), until he is hurt, close, tired of it, or his animal falls. Then he fights on foot and the animal runs off.
 Events: beast:down {who, byPlayer}
*/
import * as THREE from 'three';
import { Beast, KINDS, loadKind } from './beast.js';
import { SITES, MAP } from '../../world/layout.js';
import { AMMO } from '../../core/ammo.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), clamp = (v, a, b) => (v < a ? a : v > b ? b : v), wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// [kind, site, dx, dz, how far it strays, also on phones]
const HERD = [['camel', 'camp', 16, 10, 14, 1], ['donkey', 'town', -20, 34, 12, 1], ['donkey', 'hamlet', 38, 38, 14, 1], ['camel', 'oasis', -12, 16, 18, 1], ['donkey', 'farm', -16, 12, 11, 1], ['camel', 'camp', 22, 4, 16, 0], ['donkey', 'town', 34, 26, 12, 0], ['camel', 'oasis', -4, 24, 18, 0], ['camel', 'roadhouse', 20, 14, 12, 0], ['donkey', 'oasis', 10, 20, 14, 0]];
// the rounds of the mounted patrol and of the single donkey rider
const ROUNDS = { patrol: [[-215, -392], [-166, -312], [-72, -286], [-6, -298], [-22, -392], [-62, -424], [-118, -428]], courier: [[108, -290], [88, -372], [122, -424], [166, -416], [152, -330]] };
export const RIDES = [['camel', 'patrol', 0], ['camel', 'patrol', 1], ['camel', 'patrol', 2], ['donkey', 'courier', 0]];

export default async function init(ctx) {
  const api = (ctx.animals = { list: [], rides: [], free: [] }); if (ctx.params?.get('animals') === '0' || !ctx.nav) return api;
  let kinds; try { const [c, d] = await Promise.all([loadKind(ctx, 'camel'), loadKind(ctx, 'donkey')]); kinds = { camel: c, donkey: d }; } catch (e) { console.warn('animals missing', String(e).slice(0, 200)); return api; }
  const small = ctx.settings.phone || ctx.settings.quality === 'low', nav = ctx.nav, S = ctx.solids, floor = (x, z) => S.floorAt(x, z, 1e8), rng = ctx.rng; let id = 0;
  const roomy = (x, z, r = 0.9) => { if (x < MAP.x0 + 8 || x > MAP.x1 - 8 || z < MAP.z0 + 8 || z > MAP.z1 - 8) return false; for (let a = 0; a < 8; a++) if (!nav.free(x + Math.cos(a * 0.785) * r, z + Math.sin(a * 0.785) * r)) return false; return nav.free(x, z) && !under(x, z); };
  const under = (x, z) => S.floorAt(x, z, 1e8) - S.floorAt(x, z, S.floorAt(x, z, 1e8) - 1.2) > 1;   // on a roof
  const place = (x, z, r) => { for (let d = 0; d <= r; d += 1.5) for (let a = 0; a < (d ? 10 : 1); a++) { const X = x + Math.cos(a * 0.628) * d, Z = z + Math.sin(a * 0.628) * d; if (roomy(X, Z)) return { x: X, z: Z }; } return nav.nearestFree(x, z, r) || { x, z }; };
  const add = (kind, o) => { const b = new Beast(ctx, kinds[kind], id++, o); api.list.push(b); ctx.hit.add(b.hit); b.onHit = (i, part) => struck(b, i, part); b.onStep = (p, v, l) => { if (b.px > 26 && l.i % 2 === 0) ctx.audio?.play?.('stepSand', { pos: p.clone(), gain: 0.35 + 0.08 * v, pitch: b.kind === 'camel' ? 0.62 : 0.85 }); if (v > 3 && b.px > 30) ctx.fx?.footPuff?.({ pos: p.clone(), speed: Math.min(6, v), surface: 'road' }); }; return b; };
  for (const [kind, site, dx, dz, r, phone] of HERD) { if (small && !phone) continue; const s = SITES.find((q) => q.id === site), p = place(s.x + dx, s.z + dz, 14), b = add(kind, {}); b.home = { x: p.x, z: p.z, r, yaw: rng() * 6.28 }; api.free.push(b); }
  const routes = Object.fromEntries(Object.entries(ROUNDS).map(([k, l]) => [k, l.map(([x, z]) => place(x, z, 16))]));
  for (const [kind, r, n] of RIDES) { const R = routes[r], a = R[0], c = R[1], y = Math.atan2(c.x - a.x, c.z - a.z), p = place(a.x - Math.sin(y) * n * 5, a.z - Math.cos(y) * n * 5, 6), b = add(kind, { size: kind === 'donkey' ? 1.06 : 1 }); b.home = { x: p.x, z: p.z, r: 22, yaw: y }; b.ride = { route: R, n, name: r, lead: null }; if (n) b.ride.lead = api.rides.find((x) => x.ride.name === r && !x.ride.n); api.rides.push(b); }

  // ------------------------------------------------------------------ what happens to them
  const rider = (b) => { const f = b.seats[0].occupant; return f && f.alive && f.seat === b.seats[0] ? f : null; };
  /** The patrol sets out from the point of its round that is nearest to its usual start and not close to the player. */
  function muster(b) { if (!b.ride) return; const R = b.ride.route, P = ctx.player?.pos; let i = 0; if (P) for (let k = 0; k < R.length; k++) if (Math.hypot(R[k].x - P.x, R[k].z - P.z) > 120) { i = k; break; } const a = R[i], c = R[(i + 1) % R.length], y = Math.atan2(c.x - a.x, c.z - a.z), n = b.ride.n, p = n ? place(a.x - Math.sin(y) * n * 5, a.z - Math.cos(y) * n * 5, 6) : a; b.ride.from = i; b.home = { x: p.x, z: p.z, r: 22, yaw: y }; }
  function start(b) { muster(b); b.reset(_a.set(b.home.x, 0, b.home.z).setY(floor(b.home.x, b.home.z)), b.home.yaw); b.path = null; b.mode = b.ride ? 'patrol' : 'free'; b.wait = b.ride ? 1 + rng() * 2 : rng() * 12; b.i = b.ride?.from || 0; b.frozen = false; b.thud = false; b.trail = []; b.stop = false; b.hot = 0; b.fear = 0; b.job = 'stand'; b.frozen = false; b.halt = 0; }
  function voice(b, gain = 0.8) { const t = ctx.time; if (t - (b.vT ?? -9) < 4) return; b.vT = t; ctx.audio?.play?.(KINDS[b.kind].voice, { pos: b.pos.clone().setY(b.pos.y + 1.5), gain, pitch: 0.92 + 0.16 * b.rng() }); }
  function flee(b, from, t = 9) { if (!b.alive || rider(b)) return; const first = b.mode !== 'flee'; b.mode = 'flee'; b.fear = Math.max(b.fear, t * (0.7 + 0.6 * b.rng())); b.from = (b.from || new V3()).copy(from); b.graze = 0; b.alert = 1; if (first) { b.path = null; b.flinch = 0.6; if (b.rng() < 0.5) voice(b); } }
  function struck(b, i, part) {
    if (!b.alive) return; const E = i.energy || 1500; b.hp -= E * ({ head: 3, neck: 1.7, body: 1, leg: 0.55 }[part] || 1); b.flinch = 1; const by = i.shooter?.isFighter ? 'enemy' : 'player'; if (b.hp <= 0) return die(b, by, i.dir); voice(b, 1); const f = rider(b); if (f) { f.alarm(1, 0.02); b.hurt = (b.hurt || 0) + 1; } else flee(b, _a.copy(b.pos).addScaledVector(i.dir, -20), 14);
  }
  function die(b, by, dir) { if (!b.alive) return; b.alive = false; b.state = 'wreck'; b.fallT = 0; b.path = null; const c = Math.cos(b.yaw), s = Math.sin(b.yaw), side = dir ? dir.x * c - dir.z * s : b.rng() - 0.5; b.side = side >= 0 ? 1 : -1; b.legs.forEach((l) => { l.air = false; }); voice(b, 1); ctx.events.emit('beast:down', { who: b, byPlayer: by === 'player' }); for (const o of api.list) if (o !== b && o.alive && o.pos.distanceTo(b.pos) < 40) flee(o, b.pos, 10); }
  const scare = (p, r, t) => { for (const b of api.list) if (b.alive && b.pos.distanceTo(p) < r) flee(b, p, t); };
  const E = ctx.events; E.on('weapon:fired', (e) => e.pos && scare(e.pos, 95, 8)); E.on('enemy:fired', (e) => e.pos && scare(e.pos, 55, 7)); E.on('bullet:impact', (e) => { const p = e.hit?.point; if (p) scare(p, 14, 7); }); E.on('explosion', (e) => scare(e.pos, 190, 13));
  E.on('physics:blast', (e) => { const c = e.pos || e.center; if (!c) return; const R = AMMO[e.ammo]?.radius || 3; for (const b of api.list) { if (!b.alive) { continue; } const d = b.pos.distanceTo(c); if (d > R * 3.2) continue; _a.copy(c).setY(c.y + 0.4); _b.copy(b.pos).setY(b.pos.y + 1.1); if (d > 2 && S.clear && !S.clear(_a, _b)) continue; b.hp -= d < R * 1.25 ? 9e3 : 3600 * Math.max(0, 1 - (d - R * 1.25) / (R * 2)); _a.subVectors(b.pos, c).normalize(); if (b.hp <= 0) die(b, e.shooter?.isFighter ? 'enemy' : 'player', _a.clone()); else { b.flinch = 1; flee(b, c, 14); } } });
  const reset = (all) => { for (const b of api.list) if (all || !b.alive || b.ride) start(b); }; for (const b of api.list) start(b); E.on('mission:reset', () => reset(true)); E.on('wave:start', () => reset(false));

  // ------------------------------------------------------------------ where they go
  const way = (b, x, z) => { const l = nav.path({ x: b.pos.x, y: b.pos.y, z: b.pos.z }, { x, y: floor(x, z), z }); if (!l || l.some((p) => p.in || p.st)) return null; return l.map((p) => ({ x: p.x, z: p.z })); };
  let slot = 0;
  function stroll(b, dt) {
    if (b.path) return go(b, KINDS[b.kind].walk * 0.85, dt); b.drive(0, 0, dt); b.wait -= dt; if (b.wait > 0) return; const r = b.rng, x = r(), far = Math.hypot(b.pos.x - b.home.x, b.pos.z - b.home.z) > b.home.r * 1.3;
    if (!far && x < 0.42) { b.graze = b.rng() < 0.85 ? 1 : 0.45; b.look = 0; b.alert = 0; b.wait = r.range(9, 26); return; } if (!far && x < 0.62) { b.graze = 0; b.alert = r() < 0.4 ? 1 : 0; b.look = r.range(-0.8, 0.8); b.wait = r.range(3, 9); if (r() < 0.10) voice(b, 0.55); return; }
    if (slot > 0) { b.wait = 0.3; return; } slot++; b.graze = 0; b.look = 0; b.alert = 0; for (let k = 0; k < 5; k++) { const a = r() * 6.283, d = b.home.r * Math.sqrt(r()), X = b.home.x + Math.cos(a) * d, Z = b.home.z + Math.sin(a) * d; if (Math.hypot(X - b.pos.x, Z - b.pos.z) < 3 || !roomy(X, Z)) continue; b.path = way(b, X, Z); if (b.path) break; } b.wait = b.path ? r.range(2, 6) : 3;
  }
  function go(b, v, dt, near = 0.9) { const p = b.path[0]; if (!p) { b.path = null; return b.drive(0, 0, dt); } const dx = p.x - b.pos.x, dz = p.z - b.pos.z, d = Math.hypot(dx, dz); if (d < (b.path.length > 1 ? near + b.speed * 0.35 : near)) { b.path.shift(); if (!b.path.length) b.path = null; } const k = b.path?.length > 1 ? 1 : clamp(d / Math.max(1, b.speed * 1.1), 0.35, 1); b.drive(dx / (d || 1) * v * k, dz / (d || 1) * v * k, dt, v > 3 ? 1.9 : 1.3); if (b.blocked > 1.1) { b.path = null; b.wait = 0.6; b.blocked = 0; } }
  function bolt(b, dt) {
    b.fear -= dt; if (b.fear < 0 && !b.path) { b.mode = 'free'; b.wait = 2 + b.rng() * 5; b.alert = 1; b.graze = 0; if (b.ride) { b.home = { ...b.home, x: b.pos.x, z: b.pos.z }; } return b.drive(0, 0, dt); }
    if (!b.path) { if (slot > 0) return b.drive(0, 0, dt); slot++; const a0 = Math.atan2(b.pos.x - b.from.x, b.pos.z - b.from.z); for (const o of [0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9]) { const L = 28 + b.rng() * 22, X = b.pos.x + Math.sin(a0 + o) * L, Z = b.pos.z + Math.cos(a0 + o) * L; if (!roomy(X, Z)) continue; b.path = way(b, X, Z); if (b.path) break; } if (!b.path) { b.fear -= 1; return b.drive(0, 0, dt); } } const K = KINDS[b.kind]; go(b, b.fear > 3 ? K.run * 0.9 : K.trot, dt, 1.6);
  }
  /** Their rounds: the first follows the route, the others his track. */
  function patrol(b, dt) {
    const f = rider(b); if (!f) { b.mode = 'free'; b.state = 'stopped'; b.home = { x: b.pos.x, z: b.pos.z, r: 22, yaw: b.yaw }; return; } if (!['unaware', 'suspicious'].includes(f.state)) { b.mode = 'charge'; b.t0 = ctx.time; b.path = null; b.arc = 1; /* round him with the player on the left hand, where a rider can shoot */ b.stop = false; b.hurt = 0; voice(b); return; }
    const R = b.ride, K = KINDS[b.kind], L = R.lead; b.state = 'driving'; if (L && L.alive && L.mode === 'patrol') { const T = L.trail, want = R.n * 4.8; let s = 0, x = L.pos.x, z = L.pos.z, q = null; for (let i = T.length - 1; i >= 0; i--) { s += Math.hypot(T[i].x - x, T[i].z - z); x = T[i].x; z = T[i].z; if (s >= want) { q = T[i]; break; } } if (!q) return b.drive(0, 0, dt); const dx = q.x - b.pos.x, dz = q.z - b.pos.z, d = Math.hypot(dx, dz), v = d < 1 ? 0 : clamp(L.speed + (d - 1.6) * 0.5, 0, K.trot); b.drive(dx / (d || 1) * v, dz / (d || 1) * v, dt, 1.3); return; }
    if (b.path) { go(b, K.walk * 1.12, dt, 1.4); const T = b.trail, e = T[T.length - 1]; if (!e || Math.hypot(e.x - b.pos.x, e.z - b.pos.z) > 0.8) { T.push({ x: b.pos.x, z: b.pos.z }); if (T.length > 40) T.shift(); } return; } b.drive(0, 0, dt); b.wait -= dt; if (b.wait > 0 || slot > 0) return; slot++; b.i = (b.i + 1) % R.route.length; const p = R.route[b.i]; b.path = way(b, p.x, p.z); b.wait = b.rng() < 0.35 ? 4 + b.rng() * 9 : 0.3;
  }
  /** Warned: he circles the player at rifle range, never straight at him for long. */
  function charge(b, dt) {
    const f = rider(b), P = ctx.player?.pos, K = KINDS[b.kind]; if (!f) { b.state = 'stopped'; b.mode = 'flee'; b.fear = 8; b.from = (b.from || new V3()).copy(P || b.pos); b.path = null; return; }
    const k = f.squad.known, t = ctx.time - b.t0, goal = k ? k.pos : null, d = goal ? Math.hypot(goal.x - b.pos.x, goal.z - b.pos.z) : 999; if (!b.stop && (t > 34 || d < 34 || f.hp < 55 || b.hurt > 1 || (t > 6 && !goal) || ctx.enemies.playerDown || (t > 4 && b.stuckN > 3))) b.stop = true;
    if (b.stop) { b.drive(0, 0, dt); if (b.speed < 0.8) b.state = 'stopped'; return; } b.state = 'driving'; if (b.path) { go(b, K.run, dt, 2.2); if (b.path) return; } if (slot > 0 || !goal) return b.drive(b.vel.x, b.vel.z, dt); /* nobody knows where he is yet: keep going */ slot++;
    const a0 = Math.atan2(b.pos.x - goal.x, b.pos.z - goal.z), R = clamp(d - 45, 62, 230), L = R > 200 ? 0.16 : 0.42; for (const o of [L * b.arc, L * 0.4 * b.arc, -L * b.arc, L * 2 * b.arc]) { const X = goal.x + Math.sin(a0 + o) * R, Z = goal.z + Math.cos(a0 + o) * R; if (X < MAP.x0 + 10 || X > MAP.x1 - 10 || Z < MAP.z0 + 10 || Z > MAP.z1 - 10 || !roomy(X, Z)) continue; const l = way(b, X, Z); if (!l) continue; const len = l.reduce((s, p, i) => s + (i ? Math.hypot(p.x - l[i - 1].x, p.z - l[i - 1].z) : Math.hypot(p.x - b.pos.x, p.z - b.pos.z)), 0); if (len > 170) continue; b.path = l; b.stuckN = 0; return; } b.stuckN = (b.stuckN || 0) + 1; b.arc *= -1; b.drive(b.vel.x * 0.9, b.vel.z * 0.9, dt);
  }
  /** Falling and lying. */
  function dead(b, dt) { if (b.frozen) return; b.fallT += dt; b.fall = Math.min(1, b.fallT / 0.95); const v = Math.max(0, b.speed - dt * 6); b.speed = v; b.pos.x += Math.sin(b.yaw) * v * dt; b.pos.z += Math.cos(b.yaw) * v * dt; if (b.fall > 0.22) { const f = rider(b); if (f) f.thrown?.(b); } if (b.fallT > 0.55 && !b.thud) { b.thud = true; ctx.audio?.play?.('land', { pos: b.pos.clone(), gain: 1, pitch: 0.6 }); for (let i = 0; i < 4; i++) ctx.fx?.dust?.({ pos: _a.set(b.pos.x + (b.rng() - 0.5) * 1.6, b.pos.y + 0.15, b.pos.z + (b.rng() - 0.5) * 1.6).clone(), vel: new V3((b.rng() - 0.5) * 2, 0.7, (b.rng() - 0.5) * 2), size: 0.8, amount: 0.5 }); } if (b.fallT > 3) { b.frozen = true; b.thud = false; } }
  /** Nobody walks through a camel. */
  function shove(b) { const P = ctx.player; if (!P || P.dead || !b.alive) return; const p = P.pos, dx = p.x - b.pos.x, dz = p.z - b.pos.z; if (dx * dx + dz * dz > 6 || Math.abs(p.y - b.pos.y) > 1.6) return; const K = KINDS[b.kind], s = b.size, c = Math.cos(b.yaw), k = Math.sin(b.yaw), z = clamp(dx * k + dz * c, K.len[0] * s, K.len[1] * s), nx = dx - k * z, nz = dz - c * z, d = Math.hypot(nx, nz), R = K.half * s * 0.8 + 0.32; if (d < R) { const m = (R - d) / (d || 1); p.x += (d ? nx : c) * m; p.z += (d ? nz : -k) * m; } }

  return Object.assign(api, {
    place, start, die,
    update(dt) { slot = 0; for (const b of api.list) { if (!b.alive) { dead(b, dt); continue; } if (b.mode === 'free') stroll(b, dt); else if (b.mode === 'flee') bolt(b, dt); else if (b.mode === 'patrol') patrol(b, dt); else charge(b, dt); ctx.enemies?.tac?.pushOut?.(b.pos, b.K.r); for (const o of api.list) { if (o.id >= b.id || !o.alive) continue; const dx = b.pos.x - o.pos.x, dz = b.pos.z - o.pos.z, d2 = dx * dx + dz * dz; if (d2 < 3.6 && d2 > 1e-4) { const d = Math.sqrt(d2), m = (1.9 - d) * Math.min(1, dt * 3) / d; b.pos.x += dx * m; b.pos.z += dz * m; } } shove(b); } },
    lateUpdate(dt) { const c = ctx.camera.position; for (const b of api.list) { if (b.frozen) continue; b.acu = (b.acu || 0) + dt; const d = b.pos.distanceTo(c), every = b.fall > 0 || rider(b) || d < 60 ? 0 : d < 200 ? 0.03 : 0.08; if (b.acu < every) continue; b.pose(Math.min(0.1, b.acu)); b.acu = 0; b.root.rotation.y = b.yaw; b.root.updateMatrixWorld(true); } },
    preRender() { const c = ctx.camera, e = c.matrixWorld.elements, k = (ctx.pipeline?.size.y || innerHeight) / (2 * Math.tan(c.fov * Math.PI / 360)) * (ctx.shed >= 2 ? 0.75 : 1); for (const b of api.list) b.pick(e[12], e[13], e[14], k); },
  });
}
void wrap;
