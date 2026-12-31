/*
 The dead. ctx.enemies = {list, pool, remaining, total, reset(), kill(i), census()}
 The director fills each wave, brings new ones as others fall, decides what they hear, keeps the bodies and torn-off limbs within bounds and counts them out.
 list = those who are up or lying where they fell in this wave; pool = every body there is. remaining = how many are still to come or on their feet.
*/
import * as THREE from 'three';
import { makeRng, clamp } from '../../../core/noise.js';
import { heightAt } from '../../../world/height.js';
import { SITES, MAP } from '../../../world/layout.js';
import { CITY, JUNGLE } from '../../../core/map.js';
import { Zombie } from './zombie.js';
import { Tactics } from '../../../enemies/tactics.js';
import { Houses } from '../../../enemies/houses.js';
import { Places } from '../../../enemies/places.js';
import { Spit } from './spit.js';
import { TYPES } from './types.js';
import { Pack } from './pack.js';
const V3 = THREE.Vector3, _v = new V3(), _w = new V3();
/** How many bodies of each kind are kept. up: at most so many on their feet at a time, less on phones. */
const CAST = { hoodie: 10, office: 9, nurse: 9, fat: 4, riot: 5, brute: 2 }, POCKET = { hoodie: 6, office: 6, nurse: 5, fat: 3, riot: 3, brute: 1 };

export default async function init(ctx) {
  if (ctx.params?.get('motionlab')) { const { createLab } = await import('../../../human/motion/lab.js'); ctx.lab = createLab(ctx); return {}; }
  const seed = (ctx.rng() * 1e6) | 0, { Rig } = await import('../../../human/rig.js'), { makeStubMesh } = await import('../../../human/stubHuman.js'), lite = ctx.settings.phone || ctx.settings.quality === 'low', E = ctx.events;
  const dir = {
    ctx, seed, rng: makeRng(seed + 77), time: 0, list: [], pool: [], gibs: [], queue: [], remaining: 0, total: 0, cleared: false, playerDown: false, difficulty: 1, tac: new Tactics(ctx), houses: null, slots: 1, up: lite ? 15 : 26, rule: null, P: null, toCome: [], comeT: 0, pressT: 0,
    /** One long way worked out per frame for the whole horde. */
    slot() { if (this.slots <= 0) return false; this.slots--; return true; },
    path(a, b) {
      const N = ctx.nav, go = (p, q, m) => (this.houses ? this.houses.route(p, q, false, m) : this.tac.path(p, q)); if (!N?.path) return go(a, b); const m0 = N.path(a, b); if (m0) return go(a, b, m0);   // one end is off the map of ways (on a rock, a crate, a slope): from and to the nearest places that are on it
      const y = (q, p) => ({ x: q.x, y: this.tac.floor(q.x, q.z, p.y + 1), z: q.z }), f = N.nearestFree?.(a.x, a.z, 10), t = N.nearestFree?.(b.x, b.z, 10); if (!f || !t) return go(a, b); const A = y(f, a), B = y(t, b); const m1 = N.path(A, B); if (!m1) return go(a, b, null); return [{ x: A.x, z: A.z }, ...go(A, B, m1), { x: b.x, z: b.z }];
    },
    stub() { const rig = new Rig(); makeStubMesh(rig, 0x5a5f4c); return { rig, root: rig.root, setLod() {}, update() {}, dispose() {} }; },
    later(t, f) { const M = ctx.player; this.queue.push({ t: this.time + t, f: M?.mate ? () => ctx.duo?.as(M, f) : f }); },
    sound(name, p, gain = 1, pitch = 1) { ctx.audio?.play?.(name, { pos: { x: p.x, y: p.y, z: p.z }, gain, pitch }); },
    /** One voice each, and not all at once. */
    say(f, name, gap = 2, gain = 0.9) { if (f.lost.head || this.time - (f.saidT ?? -9) < gap) return; if (this.time - (this.saidT ?? -9) < 0.09) return; f.saidT = this.saidT = this.time; ctx.duo?.voice(f, name, gain); ctx.audio?.play?.(name, { pos: { x: f.pos.x, y: f.pos.y + (f.crawl ? 0.4 : 1.55), z: f.pos.z }, gain, pitch: f.traits.pitch * (0.93 + 0.14 * this.rng()) }); },
    /** blood on the glass */
    splat(k) { if (ctx.player?.mate) { ctx.duo.sayTo(ctx.player.n, 'S', k); return; } E.emit('player:splat', { k: clamp(k, 0.15, 1) }); },
    gib(p) { this.gibs.push(p); const max = lite ? 10 : 26; while (this.gibs.length > max) this.gibs.shift().dispose(); },
    /** They hear it: everybody within r turns and comes. */
    noise(p, r) { for (const f of this.list) { if (!f.alive || (f.state !== 'unaware' && f.state !== 'feeding')) continue; const d = f.pos.distanceTo(p); if (d < r && !f.puppet) f.notice(d / 343 + 0.15 + this.rng() * 1.3); } },
    /** Its scream: everybody who hears it comes at a run for a while, and a few more with them. */
    rally(f) { const P = ctx.player; ctx.audio?.play?.('zScream', { pos: f.eye.clone(), gain: 2.4, pitch: 0.72 }); for (const o of this.list) if (o.alive && o.pos.distanceTo(f.pos) < 75) { o.notice(0.1); if (o !== f) o.rage = this.time + 9; } this.pack.called(f, P.pos); if (this.called < 9) { this.called += 3; this.more(['hoodie', 'office', 'nurse']); } if (P?.camera) P.camera.shake = Math.max(P.camera.shake, 0.8 * clamp(1 - f.dist / 45)); E.emit('enemy:scream', { enemy: f }); },
    more(L) { this.toCome.unshift(...L); this.remaining += L.length; this.total += L.length; this.comeT = 0; E.emit('enemies:remaining', { n: this.remaining }); },
    /** You were too late: all of them run, n more come, and perhaps a brute. */
    frenzy(sec, n, brutes) { this.wildT = this.time + sec; for (const o of this.list) if (o.alive) { o.notice(0.1); o.rage = this.wildT; } const L = []; for (let i = 0; i < brutes; i++) L.push('brute'); for (let i = 0; i < n; i++) L.push(i % 3 === 2 ? 'leaper' : 'nurse'); this.more(L); },
    onDown(f, cause, k = {}) {
      this.remaining = Math.max(0, this.remaining - 1); const v = ctx.perks?.v; E.emit('enemy:down', { enemy: f, cause, part: k.part, own: cause === 'burst', by: f.by }); if (k.part === 'head' && cause === 'shot') { const w = f.by === 'friend' ? null : ctx.combat?.weapon; if (v?.refund && w && !w.isTube) w.mag = Math.min(w.magSize - 1, w.mag + v.refund); if (v?.pop && f.by !== 'friend') this.later(0.06, () => { const c = f.pos; let n = 0; for (const o of this.list) if (o !== f && o.alive && o.pos.distanceTo(c) < 2.4 + 0.5 * v.pop) { n++; const d = o.pos.clone().sub(c).setY(0.2).normalize(); if (o.puppet) ctx.duo.say('g', o.id, 45 + 45 * v.pop, [d.x, d.y, d.z]); else o.damage({ amount: 45 + 45 * v.pop, part: 'torso', dir: d, ammo: '7.62x51' }); } if (n) this.sound('zBurst', { x: c.x, y: c.y + 1.5, z: c.z }, 0.7, 1.3); }); } E.emit('enemies:remaining', { n: this.remaining });
      if (this.remaining === 0 && !this.cleared) { this.cleared = true; if (ctx.waves) ctx.waves.clear(); else E.emit('mission:clear', {}); }
    },
  };
  dir.spit = new Spit(dir); dir.pack = new Pack(dir);  if (ctx.sites?.plan) dir.houses = new Houses(ctx, dir.tac); if (ctx.nav) ctx.places = new Places(ctx, dir.tac, dir.houses); { let id = 0; const C = lite ? POCKET : CAST, only = ctx.params?.get('kind'); for (const k in C) for (let i = 0; i < C[k]; i++) { const f = new Zombie(dir, id++, only && TYPES[only] && !TYPES[only].mesh ? only : k); dir.pool.push(f); ctx.hit.add(f.hittable); } }

  // ------------------------------------------------------------------ where they come from
  // out of the pool of places (enemies/places.js): streets, rooms, doorways, behind corners and wrecks, ditches, the edge of the trees; never a roof or a tower
  const posts = {}, WILD = { street: 1, window: 0.35, door: 1.4, corner: 0.7, wreck: 1.6, stack: 0.7, ditch: 1.6, tree: 0.9, rock: 0.8, wall: 0.25 }, wild = (p) => WILD[p.type] && (p.h < 1.5 || p.indoor) ? WILD[p.type] * (p.off ? 0.15 : 1) : 0; for (const s of SITES) posts[s.id] = (ctx.places?.list || []).filter((p) => p.site === s.id && wild(p));
  /** In a settlement: in the streets, in the rooms, bent over what is left of somebody. */
  function inTown(P, here) {   // here: in the place he is standing in
    const r = dir.rng, home = here && SITES.filter((s) => Math.hypot(s.x - P.x, s.z - P.z) < s.r), near = (home?.length ? home : SITES).filter((s) => { const d = Math.hypot(s.x - P.x, s.z - P.z); return (d > 45 || d < s.r) && (!CITY && !JUNGLE || d < 260); }).map((s) => { const d = Math.hypot(s.x - P.x, s.z - P.z); return { s, w: (Math.min(40, posts[s.id].length) + 3) * (d < s.r ? 4 : d < 260 ? 1.6 : 1) }; }); let t = near.reduce((a, q) => a + q.w, 0) * r(), s = near[0]?.s; for (const q of near) if ((t -= q.w) <= 0) { s = q.s; break; } if (!s) return null;
    const L = posts[s.id].filter((p) => { const d = Math.hypot(p.x - P.x, p.z - P.z); return !p.off && d > 32 && (!home?.length || d < 62); }), q = L.length && r() < 0.8 * L.length / (L.length + 12) ? ctx.places.choose(r, L, wild) : null, /* where there are few of them the open ground has its share */ a = r() * 6.283, d = s.r * (0.15 + 0.85 * r()), p = q ? { x: q.x + r.range(-1, 1), y: q.y, z: q.z + r.range(-1, 1) } : ctx.nav?.nearestFree?.(s.x + Math.cos(a) * d, s.z + Math.sin(a) * d, 6); if (!p) return null; if (q && !ctx.nav?.free?.(p.x, p.z)) { p.x = q.x; p.z = q.z; } { const d = Math.hypot(p.x - P.x, p.z - P.z); if (d < 32 || (home?.length && d > 62)) return null; }
    return { pos: new V3(p.x, p.y ?? 1e8, p.z), yaw: a, site: s.id };
  }
  /** Round him, r0..r1 metres away, on ground from which there is a way to him; behind something or behind his back if that can be had. */
  function around(P, r0, r1, who = ctx.player, side = dir.pack.least(P)) {   // side: the direction it is to come from (pack.js)
    const r = dir.rng, off = (a) => { const q = Math.PI / 2 - a - side; return Math.abs(Math.atan2(Math.sin(q), Math.cos(q))); }, eye = who?.eye || _w.copy(P).setY(P.y + 1.6), cam = ctx.camera, L = [], pull = Math.hypot(who?.flow?.x || 0, who?.flow?.z || 0) > 2.8 || dir.pack.how.sides > 4 ? 4.5 : 2.6; if (who?.mate) _w.copy(who.aimDir); else cam.getWorldDirection(_w); const fx = _w.x, fz = _w.z;
    const pool = ctx.places ? ctx.places.near(P, r1, (p) => wild(p) && Math.hypot(p.x - P.x, p.z - P.z) > r0) : []; for (let i = 0; i < 14; i++) { const c = i & 1 && pool.length ? ctx.places.choose(r, pool, (p) => wild(p) * Math.exp(-2 * off(Math.atan2(p.z - P.z, p.x - P.x)))) : null, a = c ? Math.atan2(c.z - P.z, c.x - P.x) : Math.PI / 2 - side + r.gauss() * 0.5, d = c ? 0 : r.range(r0, r1), q = c ? { x: c.x, z: c.z } : ctx.nav?.nearestFree?.(P.x + Math.cos(a) * d, P.z + Math.sin(a) * d, 5); if (!q || q.x < MAP.x0 + 10 || q.x > MAP.x1 - 10 || q.z < MAP.z0 + 10 || q.z > MAP.z1 - 6) continue; const y = c ? c.y : dir.tac.floor(q.x, q.z, P.y + 30), ahead = (Math.cos(a) * fx + Math.sin(a) * fz) > 0.3, seen = dir.tac.clear(eye, _v.set(q.x, y + 1.2, q.z)), slope = Math.abs(heightAt(q.x + 0.8, q.z) - heightAt(q.x - 0.8, q.z)) + Math.abs(heightAt(q.x, q.z + 0.8) - heightAt(q.x, q.z - 0.8)); L.push({ q, y, seen: seen && ahead, s: (seen ? (ahead ? 5 : 1.5) : 0) + (c?.indoor ? 0 : slope * 2) + off(a) * pull + r() * 3 }); }
    L.sort((a, b) => a.s - b.s); for (const c of L.slice(0, 5)) { const pos = new V3(c.q.x, c.y, c.q.z), way = dir.path(pos, P); if (!way?.length) continue; let l = 0, x = pos.x, z = pos.z; for (const w of way) { l += Math.hypot(w.x - x, w.z - z); x = w.x; z = w.z; } if (l > 60 + r1 * 3.2) continue; const soil = Math.abs(c.y - heightAt(c.q.x, c.q.z)) < 0.08; return { pos, yaw: Math.atan2(P.x - pos.x, P.z - pos.z), mode: soil && (c.seen || r() < 0.55) ? 'dig' : 'hunt' }; } return null;
  }
  const meshOf = (kind) => TYPES[kind].mesh || kind, score = (f) => (f.benched ? 1e6 : f.alive ? -1 : f.downT < 5 ? -1 : f.downT * 1 + (f.inView ? 0 : 200) + (f.dist || 0));
  /** A body of this kind that can be used again: never one you are looking at while there is another. */
  function body(kind) { kind = meshOf(kind); let b = null, bs = 0; for (const f of dir.pool) { if (f.mesh !== kind) continue; const s = score(f); if (s > bs) { bs = s; b = f; } } if (!b && (kind === 'hoodie' || kind === 'office')) for (const f of dir.pool) if (f.mesh === (kind === 'hoodie' ? 'office' : 'hoodie')) { const s = score(f); if (s > bs) { bs = s; b = f; } } return b; }
  const standing = () => dir.list.reduce((n, f) => n + (f.alive ? 1 : 0), 0);
  function bring(o) { const kind = dir.toCome[0], f = body(kind); if (!f) { if (dir.toCome.length > 1) dir.toCome.push(dir.toCome.shift()); return false; } dir.toCome.shift(); if (!dir.list.includes(f)) dir.list.push(f); f.become(TYPES[kind].mesh || f.mesh === kind ? kind : f.mesh); f.rise(o); if (dir.time < dir.wildT) f.rage = dir.wildT; return true; }

  /** Everything for the wave that is on. */
  function muster() {
    if (ctx.duo?.guest && ctx.duo.muster(dir)) return; dir.mustering = true; try { gather(); } finally { dir.mustering = false; }
  }
  function gather() { ctx.places?.shuffle(dir.rng); dir.pack.reset();
    const W = ctx.waves, R = W?.rule || { n: 20, mix: { hoodie: 1 }, feed: 0.5 }, r = dir.rng; dir.rule = R; const L = (dir.toCome = []); for (const k in R.set || {}) for (let i = 0; i < R.set[k]; i++) L.push(k); const keys = Object.keys(R.mix), sum = keys.reduce((a, k) => a + R.mix[k], 0); while (L.length < R.n) { let t = r() * sum, k = keys[0]; for (const q of keys) if ((t -= R.mix[q]) <= 0) { k = q; break; } L.push(k); } for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
    { const bi = L.findIndex((k) => k === 'brute'); if (bi >= 0 && bi < R.n * 0.5) { L.splice(bi, 1); L.splice(Math.floor(R.n * r.range(0.5, 0.75)), 0, 'brute'); } }   // the big one comes when the wave is well under way
    if (dir.pack.how.twins) for (let i = 0; i < L.length; i++) if (L[i] === 'leaper') { const j = L.indexOf('leaper', i + 1); if (j < 0) break; L.splice(j, 1); L.splice(i + 1, 0, 'leaper'); i++; }   // leapers two by two
    dir.total = dir.remaining = L.length; dir.list.length = 0; for (const f of dir.pool) if (!f.benched) f.bench(); const P = ctx.player?.pos || _v.set(0, 0, 0), first = Math.min(dir.up, Math.ceil(L.length * (R.first ?? 0.55)));
    for (let i = 0; i < first; i++) { let o = null; for (let k = 0; k < (i < 3 ? 20 : 4) && !o; k++) o = inTown(P, i < 3); /* the first three always near him */ if (!o) o = around(P, 60, 120) || { pos: new V3(SITES[1].x + i, 1e8, SITES[1].z), yaw: 0 }; else o.mode = r() < (R.feed ?? 0.4) ? 'feed' : r() < (R.hunt ?? 0.2) ? 'hunt' : 'wander'; bring(o); } dir.comeT = R.wait ?? 12;
  }

  // ------------------------------------------------------------------ what they hear
  const LOUD = { bolt: 520, dmr: 460, amr: 700, ar: 380, ak: 400, smg: 210, rpg: 500, lmg: 420, mmg: 480, shotgun: 460, gl: 240 };
  E.on('weapon:fired', (e) => { if (e.shooter === 'player' || e.shooter === 'friend') dir.noise(e.pos || ctx.player.pos, LOUD[e.shooter === 'friend' ? e.weapon : ctx.combat?.weaponId] || 420); }); E.on('explosion', (e) => dir.noise(e.pos, 420));
  E.on('footstep', (e) => { const M = e.who?.mate ? e.who : null, his = !!M; if ((e.who !== 'player' && !his) || dir.playerDown) return; const v = e.speed || 1, low = (his ? M : ctx.player).stance !== 'stand'; dir.noise(e.pos, (low ? 2.5 : v > 4 ? 24 : v > 2 ? 13 : 6) * (e.surface === 'gravel' || e.surface === 'metal' ? 1.4 : 1)); });
  E.on('physics:blast', (e) => { const c = e.pos || e.center; if (!c) return; for (const f of dir.list) f.blast({ ...e, pos: c }); });
  E.on('player:down', () => { if (ctx.duo?.guest || ctx.duo?.standing.length) return; /* the other one still stands */ dir.playerDown = true; for (const f of dir.list) if (f.alive && (f.mode === 'hunt' || f.mode === 'wander')) f._stop(); });
  dir.reset = () => { dir.spit.reset(); dir.spitSeen = false; dir.queue.length = 0; dir.houses?.reset(); dir.time = 0; dir.wildT = 0; dir.called = 0; dir.cleared = dir.playerDown = false; dir.saidT = -9; for (const g of dir.gibs) g.dispose(); dir.gibs.length = 0; for (const f of dir.pool) f.saidT = -9; muster(); E.emit('enemies:remaining', { n: dir.remaining }); }; E.on('mission:reset', () => dir.reset()); E.on('wave:start', () => dir.reset());

  /** New ones for those who fell. */
  function come(dt) {
    if (!dir.toCome.length || dir.playerDown || !ctx.player || (dir.comeT -= dt) > 0) return; const two = ctx.duo?.crowd || 1, who = ctx.duo?.focus() || ctx.player, R = dir.rule, n = standing(), P = who.pos; if (n >= dir.up) { dir.comeT = 0.6; return; } const hunting = dir.list.reduce((k, f) => k + (f.alive && f.state !== 'unaware' && f.state !== 'feeding' && f.dist < 90 ? 1 : 0), 0); if (hunting >= (R.press ?? 8) * (lite ? 0.8 : 1) * two) { dir.comeT = 0.8; return; }
    const o = around(P, R.near ?? 42, R.far ?? 95, who, dir.pack.side(P, who)); dir.comeT = o ? (R.every ?? 2.2) / two * (0.6 + 0.8 * dir.rng()) : 0.7; if (!o) return; const pair = dir.pack.how.twins && dir.toCome[0] === 'leaper' && dir.toCome[1] === 'leaper'; if (!bring(o) || !pair) return; const b = around(P, R.near ?? 42, R.far ?? 95, who, Math.atan2(o.pos.x - P.x, o.pos.z - P.z) + 2.6); if (b) bring(b);   // its partner, from the other side
  }
  /** Nobody hides from you and nobody is forgotten: after a while the idle ones get your scent, and one that hangs somewhere out of reach comes another way. */
  function press(dt) {
    if ((dir.pressT -= dt) > 0 || dir.playerDown || !ctx.player) return; dir.pressT = 1; const R = dir.rule, L = dir.list.filter((f) => f.alive); if (L.length && dir.remaining <= 4) for (const f of L) { f.notice(0.2); f.rage = Math.max(f.rage || 0, dir.time + 3); } /* the last few do not hide */ if (dir.time > (R.scent ?? 40)) { const idle = L.filter((f) => f.state === 'unaware' || f.state === 'feeding'); if (idle.length && (dir.rng() < 0.35 || L.length < 8)) idle[Math.floor(dir.rng() * idle.length)].notice(0.2); }
    for (const f of L) { if (f.mode !== 'hunt') { f.farT = 0; continue; } const who = (f.tgt && ctx.duo?.mateAt(f.tgt)) || ctx.player, P = who.pos; const d = f.pos.distanceTo(P); if (f.crawl && d > 22 && (f.bleedT = (f.bleedT || 0) + 1) > (L.length < 5 ? 9 : 30)) { f.down('shot', { part: 'torso', bone: 'chest', dir: new V3(0, -1, 0) }); continue; } /* no legs and a long way off: it bleeds out rather than keep everybody waiting */ if (f.best == null || d < f.best - 1.5 || d < 20) { f.best = d; f.farT = 0; } else if ((f.farT += 1) > (L.length < 5 ? 10 : 18) && (f.farT > 32 || !(f.inView && dir.tac.sees(who.eye, f.eye)))) { const o = around(P, 30, 65, who, (f.runner ? dir.pack.ahead(who) : null) ?? dir.pack.least(P)); if (o) { const hp = f.hp, cr = f.crawl; if (!cr) { f.rise(o); f.hp = hp; } f.farT = 0; f.best = null; } } }
  }
  dir.update = (dt) => {
    if (ctx.power?.on('slow')) dt *= 0.36;
    dir.time += dt; dir.slots = 2; dir.P = ctx.player?.pos || null; for (let i = dir.queue.length - 1; i >= 0; i--) if (dir.queue[i].t <= dir.time) { const q = dir.queue[i]; dir.queue[i] = dir.queue[dir.queue.length - 1]; dir.queue.pop(); q.f(); } if (dir.playerDown && ctx.player && !ctx.player.dead) dir.playerDown = false;
    const duo = ctx.duo; if (duo?.guest) { duo.puppets(dir, dt); for (const g of dir.gibs) g.update(dt); dir.spit.update(dt); return; } dir.pack.watch(ctx.player, dt); for (const m of duo?.mates || []) if (m.here) dir.pack.watch(m, dt); if (ctx.waves?.phase === 'fight' || !ctx.waves) { come(dt); press(dt); dir.pack.update(dt); } dir.turn = ((dir.turn || 0) + 7) % 997; const n = dir.list.length; for (let i = 0; i < n; i++) { const f = dir.list[(i + dir.turn) % n]; if (duo) duo.turn(f, dt); else f.update(dt); } for (const g of dir.gibs) g.update(dt); dir.spit.update(dt);
  };
  dir.lateUpdate = (dt) => { if (ctx.power?.on('slow')) dt *= 0.36; const duo = ctx.duo; for (const f of dir.list) if (duo && f.tgt && !duo.guest) duo.as(duo.mateAt(f.tgt), () => f.lateUpdate(dt)); else f.lateUpdate(dt); };
  /** tests */
  dir.kill = (i, part = 'torso', ammo = '7.62x39') => { const f = dir.list[i]; if (!f?.alive) return; if (part === 'head') f._popHead(_w.set(0, 0, -1), { dmg: 100 }); f.down('shot', { bone: part === 'head' ? 'head' : 'upperChest', dir: _w.set(0, -0.1, -1).normalize().clone(), part, ammo }); };
  dir.killAll = () => { dir.remaining -= dir.toCome.length; dir.toCome.length = 0; for (let i = 0; i < dir.list.length; i++) dir.kill(i, i % 3 ? 'torso' : 'head'); };
  dir.census = () => { const o = {}; for (const f of dir.list) { const k = f.alive ? f.state + ':' + f.mode : 'down'; o[k] = (o[k] || 0) + 1; } return o; }; dir.standing = standing; dir.around = around;
  ctx.enemies = dir; { let on = false; const first = () => { if (!on) { on = true; dir.reset(); } }; E.on('boot:progress', (e) => { if (e.name === 'player') first(); }); E.on('boot:done', first); }   // once the player stands where he begins
  return dir;
}
