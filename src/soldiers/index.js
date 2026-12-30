/*
 Hostiles. ctx.enemies = {list, remaining, total, squads, gun, reset(), debug helpers}
 The director owns time, sound propagation, what each squad knows about the player, who mans the truck gun, and the mission count.
*/
import * as THREE from 'three';
import { makeRng, clamp } from '../core/noise.js';
import { heightAt } from '../world/height.js';
import { SITES, GARRISON } from '../world/layout.js';
import { CITY, JUNGLE, DESERT } from '../core/map.js';
import { Fighter } from './fighter.js';
import { Mortars } from './roles.js';
import { Gunfire } from './gunfire.js';
import { Tactics } from '../enemies/tactics.js';
import { Houses } from '../enemies/houses.js';
import { Siege } from './assault.js';
import { Squad } from './squad.js';
import { Visibility } from './senses.js';
import { trail, print } from './bt.js';
import { BRAIN, PLACE } from './brain.js';
import { WEAPONS } from '../core/ammo.js';
import { mode } from '../core/mode.js';
const V3 = THREE.Vector3, _v = new V3(), _w = new V3();

export default async function init(ctx) {
  if (ctx.params?.get('motionlab')) { const { createLab } = await import('../human/motion/lab.js'); ctx.lab = createLab(ctx); return {}; }
  const seed = (ctx.rng() * 1e6) | 0, { Rig } = await import('../human/rig.js'), { makeStubMesh } = await import('../human/stubHuman.js');
  const dir = {
    ctx, seed, rng: makeRng(seed + 77), time: 0, list: [], squads: [], queue: [], dropped: new Set(), remaining: 0, total: 0, alarmed: false, playerDown: false, cleared: false, noGun: 0, rocketT: -6, grenadeT: -99, difficulty: 1, tac: new Tactics(ctx), gun: null, shotsHeard: 0, slots: 1, guests: 0, hazards: [], endgame: false, hintT: 0, houses: null, siege: null, pool: [], skill: { react: 1, eyes: 1 },
    /** One heavy decision per frame for the whole army. */
    slot() { if (this.slots <= 0) return false; this.slots--; return true; },
    path(a, b) { return this.houses ? this.houses.route(a, b) : this.tac.path(a, b); },
    /** Men on roofs and towers of a site right now. */
    lookouts(site) { let n = 0; for (const f of this.list) if (f.alive && f.job?.post && f.job.post.site === site && (f.job.post.kind === 'roof' || f.job.post.kind === 'tower')) n++; return n; },
    siteNear(p, r) { let b = null, bd = r; for (const s of JUNGLE ? ['village', 'temple', 'sawmill'] : CITY ? ['square', 'south', 'oldtown'] : ['town', 'hamlet']) { const q = SITES.find((x) => x.id === s), d = Math.hypot(q.x - p.x, q.z - p.z); if (d < bd) { bd = d; b = s; } } return b; },
    /** Open places in the nearest settlement where the last men gather. */
    squares(p) { const s = this.siteNear(p, 1e9), l = (ctx.sites?.list?.find((x) => x.id === s)?.posts || []).filter((q) => q.kind === 'patrol'); return l.length ? l : [{ x: p.x, z: p.z }]; },
    canStep(p, x, z) { _v.set(x, p.y, z); ctx.solids?.resolve?.(_v, 0.32, 1.6); return Math.hypot(_v.x - x, _v.z - z) < 0.05 && Math.abs(this.tac.floor(x, z, p.y + 0.1) - p.y) < 0.35; },
    /** He sees the player: men of other squads within shouting distance learn it too. */
    share(f) { const k = f.squad.known; if (!k) return; for (const s of this.squads) { if (s === f.squad) continue; for (const m of s.members) if (m.alive && m.pos.distanceTo(f.pos) < 38) { this.later(0.5 + this.rng() * 0.5, () => s.alive() && (!s.known || s.known.err > k.err + 4 || this.time - s.known.t > 6) && s.report(k.pos, k.err + 3, false)); break; } } },
    /** Something people should run from: {pos, r, dur} (fires in houses, gas, ...). */
    hazard(o) { const h = { pos: new V3().copy(o.pos), r: o.r || 5, t: o.dur ?? 8 }; this.hazards.push(h); return h; },
    stub() { const rig = new Rig(); makeStubMesh(rig, 0x8a7a5c); return { rig, root: rig.root, setLod() {}, update() {}, dispose() {} }; },
    /** The arsenal model, or the nearest stand-in until it exists. */
    gunModel(arm) { const H = ctx.humans; if (!H?.weapon) return null; for (const n of [WEAPONS[arm].model, { ak: 'carbine', ar: 'carbineB', smg: 'carbineB', dmr: 'sniper', rpg: 'lmg' }[arm]]) { let w = null; try { w = n && H.weapon(n); } catch { /* not there yet */ } if (w?.children.length) { w.name = arm; w.userData.kind ||= n; w.position.set(0, 0, 0); return w; } } return null; },
    /** Sun on glass: a small star at the marksman's scope, only when it points at the viewer. */
    glint(f, pos, k) { if (typeof document === 'undefined') return; let s = this.star; if (!s) { const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32); r.addColorStop(0, 'rgba(255,250,235,1)'); r.addColorStop(0.12, 'rgba(255,240,205,.85)'); r.addColorStop(0.35, 'rgba(255,225,170,.14)'); r.addColorStop(1, 'rgba(255,220,160,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64); g.fillStyle = 'rgba(255,245,220,.8)'; for (const a of [0, 1]) for (let i = -28; i < 28; i++) { const w = 1.6 * (1 - Math.abs(i) / 28); if (a) g.fillRect(32 - w / 2, 32 + i, w, 1); else g.fillRect(32 + i, 32 - w / 2, 1, w); } s = this.star = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, color: 0xffffff })); s.visible = false; ctx.scene.add(s); } const d = pos.distanceTo(ctx.camera.position); s.position.copy(pos).lerp(f.eye, 0.55).addScaledVector(_v.subVectors(ctx.camera.position, pos).normalize(), 0.25); s.scale.setScalar((0.10 + d * 0.0032) * (0.35 + 0.65 * k) * (0.85 + 0.15 * Math.sin(this.time * 31))); s.material.opacity = 0.9 * k; s.visible = true; this.starT = this.time; },
    friendIn(o, d, max) { for (const f of this.list) { if (!f.alive) continue; _v.subVectors(f.pos, o); _v.y += 1; const t = _v.dot(d); if (t > 1.2 && t < max && _v.lengthSq() - t * t < 2.6) return true; } return false; },
    later(t, f) { this.queue.push({ t: this.time + t, f }); },
    chat(a, b, dur) { if (a.state !== 'unaware' || b.state !== 'unaware') return; a.S.look = b.eye; b.S.look = a.eye; a.animator.play('chat', { dur, noArm: a.seat?.pose === 'drive', side: 'L' }); ctx.audio?.play?.('chatter', { pos: a.eye.clone(), gain: 0.5, pitch: a.traits.pitch }); this.later(dur * 0.55, () => b.alive && b.state === 'unaware' && b.animator.play(this.rng() < 0.25 ? 'laugh' : 'nod')); this.later(dur + 0.3, () => { if (a.state === 'unaware' && !a.partner) a.S.look = null; if (b.state === 'unaware' && !b.partner) b.S.look = null; }); },
    farPeekers() { let n = 0; for (const f of this.list) if (f.alive && f.mode === 'peek' && f.dist > 250) n++; return n; },
    partnerFor(f) { for (const m of f.squad.members) if (m !== f && m.alive && m.state === 'unaware' && !m.seat && !m.partner && m.mode !== 'travel' && !m.path && m.S.stance !== 'bench' && Math.abs(m.pos.y - f.pos.y) < 1 && !m.holds() && m.pos.distanceTo(f.pos) < 14) return m; return null; },
    patrolPosts(f) { const s = ctx.sites?.list?.find((s) => s.id === (f.lifeSite || f.o.site)); let l = (s?.posts || []).filter((p) => p.kind === 'patrol' && !p.indoor); if (l.length < 2) l = f.o.route || []; return l; },
    alarmConvoy(f) { if (this.alarmed) return; this.alarmed = true; ctx.events.emit('alarm', { pos: f.squad.known?.pos.clone() || f.pos.clone(), confidence: 0.5 }); },
    spreadAlarm(f, r) { for (const m of this.list) if (m !== f && m.alive && m.squad !== f.squad) { const d = m.pos.distanceTo(f.pos); if (d < r) { const k = f.squad.known; this.later(0.4 + d / 343 + this.rng() * 0.6, () => { if (!m.alive) return; if (k && !m.squad.known) m.squad.report(k.pos, k.err + 5, false); m.alarm(0.5); }); } } },
    // --- mounted gun
    gunSeat(t) { return t.seats?.find((s) => s.pose === 'gunner' || s.id === 'gun') || null; },
    freeGun(f) { if (this.time < this.noGun || f.traits.courage < 0.3 || f.wounds) return null; for (const t of ctx.trucks?.list || []) { if (!t.gun || t._gunner || t._want || t.state === 'burning' || t.state === 'wreck' || (t.speed || 0) > 0.6) continue; if (t.root.position.distanceTo(f.pos) < 32 && this.time - (t._gunT || -99) > 0) return t; } return null; },
    gunGrips(t) { const g = t.gun.grips; if (!g) return null; const L = g.L || g.left || g[0] || t.root.getObjectByName('gripL'), R = g.R || g.right || g[1] || t.root.getObjectByName('gripR'); return L?.isObject3D && R?.isObject3D ? { L, R, kind: 'spade' } : null; },
    wheelGrips(t, seat) { const g = seat.grips || t.wheelGrips; if (g?.L?.isObject3D) return { L: g.L, R: g.R, kind: 'wheel' }; const w = t.steeringWheel || t.root.getObjectByName('steeringWheel') || t.root.getObjectByName('SteeringWheel'); const mk = (x) => { const o = new THREE.Object3D(); if (w) { o.position.set(x * 0.18, 0.02, 0.0); w.add(o); } else { o.position.set(x * 0.18, 0.33, 0.42); o.rotation.x = -0.5; seat.node.add(o); } return o; }; seat.grips = { L: mk(1), R: mk(-1) }; return { ...seat.grips, kind: 'wheel' }; },
    onDown(f, cause, driver, gunner) {
      this.remaining = this.list.reduce((n, x) => n + (x.alive ? 1 : 0), 0); if (driver) f.truck.onDriverDown?.(); if (gunner) f.truck._gunT = this.time + this.rng.range(6, 13);
      ctx.events.emit('enemy:down', { enemy: f, cause }); ctx.events.emit('enemies:remaining', { n: this.remaining }); for (const m of f.squad.members) if (m.alive && m.pos.distanceTo(f.pos) < 25) { m.supp = clamp(m.supp + 0.3, 0, 1); if (m.state === 'unaware' || m.state === 'suspicious') this.later(0.35 + this.rng() * 0.6, () => m.alarm(0.8)); }
      if (this.remaining === 0 && !this.cleared) { this.cleared = true; (mode.cleared || ((c) => c.events.emit('mission:clear', {})))(ctx); }
    },
  };
  dir.gun = new Gunfire(ctx, makeRng(seed + 5)); if (ctx.sites?.plan) dir.houses = new Houses(ctx, dir.tac); dir.siege = new Siege(dir); dir.mortars = new Mortars(dir); dir.vis = new Visibility(ctx); dir.tree = () => print(BRAIN); dir.think = (f) => `#${f.id} ${f.squad.id} ${f.arm} hp ${Math.round(f.hp)}: ${trail(f)}`; void PLACE;

  // --- seats: real ones from TRUCKS, stand-ins while that module is unfinished
  const seatsOf = (t, i) => {
    if (t.seats?.length) return t.seats; const D = dir.tac.dims(t), s = t.spec || {}, fl = s.floor || 0.45, out = []; const mk = (id, pose, x, y, z, yaw) => { const n = new THREE.Object3D(); n.position.set(x, y, z); n.rotation.y = yaw; t.root.add(n); out.push({ id, node: n, pose, occupant: null, exit: null }); }; const cz = (D.cab[0] + D.cab[1]) / 2;
    mk('driver', 'drive', 0.36, fl + 0.36, cz, 0); mk('passenger', 'sit', -0.36, fl + 0.40, cz, 0); mk('bed1', 'sit', D.hx - 0.28, D.belt - 0.02, D.z0 + 0.75, -Math.PI / 2); if (i === 1) { mk('gun', 'gunner', 0, D.belt + 0.55, D.z0 + 1.3, 0); } else mk('bed2', 'sit', -D.hx + 0.28, D.belt - 0.02, D.z0 + 1.35, Math.PI / 2); return (t.seats = out);
  };
  let id = 0; const add = (squad, o) => { const f = new Fighter(dir, id++, { ...o, squad }); squad.members.push(f); dir.pool.push(f); f.o0 = f.o; f.arm0 = f.arm; ctx.hit.add(f.hittable); return f; };
  const trucks = ctx.trucks?.all || ctx.trucks?.list || [], arms = (i, j) => (i === 3 && j === 3 ? 'rpg' : (i * 4 + j) % 4 === 1 ? 'ar' : 'ak'); let hamRpg = false;
  const armFor = (site, k, p) => ((site === 'watchpost' || (CITY && p?.kind === 'roof') || (JUNGLE && (p?.kind === 'tower' || p?.kind === 'roof'))) ? (k < (DESERT ? mode.rules.towerMarksmen ?? 2 : 2) ? 'dmr' : 'ak') : p?.indoor || p?.kind === 'window' || p?.kind === 'door' ? 'smg' : site === 'hamlet' && !hamRpg && (p?.kind === 'patrol' || p?.kind === 'wall' || k === 5) ? ((hamRpg = true), 'rpg') : k % 3 === 1 ? 'ar' : 'ak');
  for (let i = 0; i < 5; i++) {
    const t = trucks[i], sq = new Squad(dir, 'truck' + i, t ? t.root.position : new V3(-40 + i * 15, 0, -430), 85); dir.squads.push(sq);
    if (t) for (const [j, seat] of seatsOf(t, i).slice(0, 4).entries()) add(sq, { truck: t, seat, arm: arms(i, j) }); else { sq.anchor.y = heightAt(sq.anchor.x, sq.anchor.z); for (let j = 0; j < 4; j++) { const x = sq.anchor.x + (j - 1.5) * 1.8, z = sq.anchor.z + (j % 2 ? 1.6 : -0.6); add(sq, { pos: new V3(x, 1e8, z), yaw: j * 1.7, arm: arms(i, j) }); } }
  }
  for (const g of GARRISON) {
    const s = SITES.find((x) => x.id === g.site), real = ctx.sites?.list?.find((x) => x.id === g.site), c = new V3(s.x, heightAt(s.x, s.z), s.z), sq = new Squad(dir, g.site, c, s.r + 45); dir.squads.push(sq); const posts = [...(real?.posts || [])]; const order = ['roof', 'tower', 'patrol', 'window', 'door', 'patrol', 'wall', 'patrol']; const route = [0, 1, 2, 3].map((k) => { const a = k * 1.57 + 0.6, r = s.r * 0.7, q = ctx.nav?.nearestFree?.(s.x + Math.cos(a) * r, s.z + Math.sin(a) * r, 8) || { x: s.x + Math.cos(a) * r, z: s.z + Math.sin(a) * r }; return q; });
    for (let k = 0; k < g.n; k++) { let p = null; for (let q = 0; q < order.length && !p; q++) { const kind = order[(k + q) % order.length], j = posts.findIndex((x) => x.kind === kind); if (j >= 0) p = posts.splice(j, 1)[0]; } if (p) add(sq, { pos: new V3(p.x, p.y ?? 1e8, p.z), yaw: p.yaw, post: p, site: g.site, route, arm: armFor(g.site, k, p) }); else { const q = route[k % 4], a = k * 2.4; add(sq, { pos: new V3(q.x + Math.cos(a), 1e8, q.z + Math.sin(a)), yaw: a, post: { kind: k % 2 ? 'wall' : 'patrol' }, site: g.site, route, arm: armFor(g.site, k, null) }); } }
  }
  // the mounted patrol, and one man on a donkey between the farm and the fuel stop
  for (const name of ['patrol', 'courier']) { const l = (ctx.animals?.rides || []).filter((b) => b.ride.name === name); if (!l.length) continue; const sq = new Squad(dir, name, l[0].pos.clone(), 110); dir.squads.push(sq); l.forEach((b, k) => add(sq, { truck: b, seat: b.seats[0], arm: k % 3 === 1 ? 'ar' : k % 3 === 2 ? 'smg' : 'ak' })); }
  if (DESERT && dir.pool.length < 40) { /* no animals: their riders go on foot */ const sq = dir.squads.find((s) => s.id === 'hamlet'), s = SITES.find((x) => x.id === 'hamlet'); for (let k = 0; sq && dir.pool.length < 40; k++) { const a = k * 1.6 + 0.4, q = ctx.nav?.nearestFree?.(s.x + Math.cos(a) * 34, s.z + Math.sin(a) * 34, 10) || s; add(sq, { pos: new V3(q.x, 1e8, q.z), yaw: a, post: { kind: 'patrol' }, site: 'hamlet', route: [q], arm: k % 2 ? 'ar' : 'ak' }); } }
  for (const s of dir.squads) s.all = [...s.members]; dir.list.push(...dir.pool); dir.total = dir.remaining = dir.list.length;

  // ------------------------------------------------------------------ what they hear
  const E = ctx.events, wake = (f) => f.alive && (f.state === 'unaware' || f.state === 'suspicious');
  const ours = (s) => s === 'player' || s === 'friend';
  E.on('weapon:fired', (e) => {
    if (!ours(e.shooter)) return; dir.shotsHeard++; for (const f of dir.list) { if (!f.alive) continue; const d = f.pos.distanceTo(e.pos); dir.later(d / 343 + dir.rng() * 0.05, () => { if (!f.alive) return; const err = 4 + d * (0.17 / Math.sqrt(1 + 0.6 * dir.shotsHeard)); f.squad.report(e.pos, err, false); if (wake(f)) f.alarm(d < 90 ? 0.95 : 0.7); else f.supp = clamp(f.supp + 0.06, 0, 1); }); }
  });
  E.on('bullet:pass', (e) => { if (e.enemy?.isFighter) { const f = e.enemy; f.suppressed(e.dist); if (!f.squad.known) f.squad.report(ctx.player?.pos || e.pos, 60, false); } });
  E.on('bullet:impact', (e) => { const p = e.hit?.point || e.info?.hit?.point, by = e.info?.shooter ?? e.shooter; if (!p || (by && !ours(by))) return; for (const f of dir.list) { if (!f.alive) continue; const d = f.pos.distanceTo(p); if (d < 26) { if (wake(f)) dir.later(d / 343 + 0.03, () => { if (!f.squad.known) f.squad.report(ctx.player?.pos || p, 75, false); f.alarm(d < 7 ? 1 : 0.6); }); else if (d < 5) f.suppressed(d); } } });
  // explosions carry far; everybody who is not in the middle of something turns to look
  E.on('explosion', (e) => { if (!ours(e.shooter)) return; for (const f of dir.list) { if (!f.alive) continue; const d = f.pos.distanceTo(e.pos); if (d > 420) continue; dir.later(d / 343 + 0.1, () => { if (!f.alive || !wake(f)) return; if (d < 120) { if (!f.squad.known) f.squad.report(ctx.player?.pos || e.pos, 45, false); f.alarm(0.6); } else f.suspect(e.pos, 12); }); } });
  E.on('footstep', (e) => { const M = ctx.duo?.host ? ctx.duo.mate : null, his = !!M && e.who === M; if ((e.who !== 'player' && !his) || !ctx.player || dir.playerDown) return; const v = e.speed || 1, low = (his ? M : ctx.player).stance !== 'stand', r = (low ? 4 : v > 4 ? 26 : v > 2 ? 15 : 7) * (e.surface === 'gravel' || e.surface === 'metal' ? 1.4 : 1); for (const f of dir.list) if (wake(f) && f.state === 'unaware' && f.pos.distanceTo(e.pos) < r) { if (dir.tac.sees(f.eye, _v.copy(e.pos).setY(e.pos.y + 0.5)) || f.pos.distanceTo(e.pos) < r * 0.45) f.suspect(e.pos, 2.5); } });
  /* Explosions. COMBAT's explode() announces {pos, ammo}; older callers send {center, radius, strength}. Everybody in reach reacts once. */
  E.on('physics:blast', (e) => { const c = e.pos || e.center; if (!c) return; for (const f of dir.list) f.blast({ ...e, pos: c }); });
  E.on('truck:explode', ({ truck, pos }) => { const c = (pos || truck.root.position).clone(); for (const f of dir.list) if (f.truck === truck && f.seat && f.alive) { f.hp = 0; f.down('explosion', { dir: _v.subVectors(f.pos, c).setY(0).normalize().clone(), blast: { center: c, radius: 10, strength: 8.5 }, burst: true, part: 'torso', bone: 'chest', ammo: 'fuel' }); } else if (f.truck === truck && f.slumped) { f.dropWeapon(new V3()); if (!f._burst({ center: c, radius: 10, strength: 8.5 }, new V3(0, 2, 0))) f._ragdoll(new V3(0, 2, 0), { blast: { center: c, radius: 10, strength: 8.5 } }, 'explosion'); } });
  E.on('truck:fire', (e) => { const t = e.truck; if (!t) return; const h = dir.hazard({ pos: t.root.position, r: 8.5, dur: 24 }); h.truck = t; });
  E.on('explosion', (e) => { if (e.kind === 'fuel' && e.size !== 1) dir.hazard({ pos: e.pos, r: 4, dur: 9 }); });
  E.on('player:down', () => { if (ctx.duo?.mate?.here && !ctx.duo.mate.dead) return; /* the other one still stands */ dir.playerDown = true; dir.gun.clear(); for (const f of dir.list) if (f.alive && !f.seat) { f.S.aim = 0; f.path = null; f.mode = 'stood'; } });
  const crew = mode.fighters(ctx, dir, { wake }); /* who fights this time, and with what: modes/mission/fighters.js, modes/waves/fighters.js */ E.on('mission:reset', () => dir.reset()); E.on('wave:start', () => dir.reset());
  dir.reset = () => { dir.queue.length = 0; dir.houses?.reset(); dir.siege.reset(); dir.mortars.reset(); dir.lobT = -99; dir.hazards.length = 0; dir.guests = 0; dir.endgame = false; dir.hintT = 0; dir.time = 0; dir.alarmed = dir.playerDown = dir.cleared = false; dir.shotsHeard = 0; dir.noGun = 0; dir.rocketT = -6; dir.grenadeT = -99; dir.gun.clear(); for (const t of ctx.trucks?.all || ctx.trucks?.list || []) { t._gunner = t._want = null; t._gunT = -99; for (const s of t.seats || []) s.occupant = null; } for (const s of dir.squads) s.reset(); for (const f of dir.pool) f.weaponGroup?.removeFromParent(); if (!ctx.duo?.guest || !ctx.duo.muster(dir)) crew.muster(); for (const f of dir.list) { f.weaponGroup?.removeFromParent(); f.weaponStill = false; f.slumped = false; f.reset(); } dir.remaining = dir.total; E.emit('enemies:remaining', { n: dir.remaining }); };

  /** Live grenades count as hazards; burning things until they burn out. */
  function hazards(dt) {
    const H = dir.hazards; for (const f of ctx.combat?.explosives?.frags || []) { let h = f._hz; if (!h) { h = f._hz = { pos: f.pos, r: 7.5, frag: true, t: 9, own: !!f.shooter?.isFighter, f }; } if (f.age > 0.35 && !H.includes(h)) H.push(h); h.t = f.t; } for (let i = H.length - 1; i >= 0; i--) { const h = H[i]; if (!h.frag) h.t -= dt; if (h.truck) { h.pos.copy(h.truck.root.position); if (h.truck.state === 'wreck' && h.t > 8) h.t = 8; if (h.truck.state === 'wreck') h.r = 5; } if (h.t <= 0 || (h.frag && !ctx.combat?.explosives?.frags.includes(h.f))) H.splice(i, 1);   /* gone off: the danger is over */ }
  }
  /** Three or fewer left: they stop hiding. They come for him if he is near, else they gather in the open between the houses; every so often they get a rough idea where he is. */
  function endgame(dt) {
    const on = dir.remaining > 0 && dir.remaining <= 3 && dir.time > 20; if (on && !dir.endgame) { dir.endgame = true; dir.hintT = 6; for (const f of dir.list) if (f.alive && !f.seat && (f.state === 'unaware' || f.state === 'suspicious')) f.alarm(0.4); } dir.endgame = on; if (!on || dir.playerDown || !ctx.player) return; if ((dir.hintT -= dt) > 0) return; dir.hintT = 14; const P = ctx.player.pos;
    for (const f of dir.list) { if (!f.alive) continue; const d = f.pos.distanceTo(P), k = f.squad.known; if (d < 230 && (!k || dir.time - k.t > 12)) f.squad.report(P, clamp(d * 0.2, 9, 32), false); if (!f.seat && !f.sees && !f.path && ['hide', 'life', 'idle', 'post', 'open'].includes(f.mode) && dir.time - f.seenT > 10) { f.combatT = 99; if (f.spot?.post) f.spot.post.occupant = null; f.spot = null; f._endJob(); f.state = 'search'; f.mode = 'hunt'; f.huntT = 0; f.wait = 0; } }
  }

  // ------------------------------------------------------------------ frame
  dir.update = (dt) => { const duo = ctx.duo;
    if (duo?.guest) { dir.time += dt; for (let i = dir.queue.length - 1; i >= 0; i--) if (dir.queue[i].t <= dir.time) { const q = dir.queue[i]; dir.queue[i] = dir.queue[dir.queue.length - 1]; dir.queue.pop(); q.f(); } if (dir.star?.visible && dir.time - dir.starT > 0.05) dir.star.visible = false; duo.puppets(dir, dt); dir.gun.update(dt); return; } duo?.eyes(dt);
    dir.time += dt; dir.slots = 1; dir.vis.update(dt); hazards(dt); endgame(dt); crew.update?.(dt); dir.siege.update(dt); dir.mortars.update(dt); for (let i = dir.queue.length - 1; i >= 0; i--) if (dir.queue[i].t <= dir.time) { const q = dir.queue[i]; dir.queue[i] = dir.queue[dir.queue.length - 1]; dir.queue.pop(); q.f(); }
    if (dir.playerDown && ctx.player && ctx.player.health > 0 && !ctx.player.dead) { dir.playerDown = false; } if (dir.star?.visible && dir.time - dir.starT > 0.05) dir.star.visible = false; for (const s of dir.squads) s.update(dt); if (duo) for (const f of dir.list) duo.turn(f, dt); else for (const f of dir.list) f.update(dt); dir.gun.update(dt);
  };
  dir.lateUpdate = (dt) => { for (const f of dir.list) f.lateUpdate(dt); };
  /** tests: kill(i) | alarm() | census() */
  dir.kill = (i, part = 'torso') => { const f = dir.list[i]; if (f?.alive) f.down('shot', { bone: part === 'head' ? 'head' : 'upperChest', dir: _w.set(0, -0.1, -1).normalize().clone(), force: 1, part }); };
  dir.census = () => { const o = {}; for (const f of dir.list) { const k = f.alive ? f.state + ':' + f.mode : 'down'; o[k] = (o[k] || 0) + 1; } return o; };
  ctx.enemies = dir; { let on = false; const first = () => { if (!on) { on = true; dir.reset(); } }; E.on('boot:progress', (e) => { if (e.name === 'player') first(); }); E.on('boot:done', first); }   // who fights is settled once the player stands where he begins: the distances to him count
  return dir;
}
