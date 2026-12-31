// Aiming, trigger, recoil and what the player feels through the gun, whichever gun it is. The bolt rifle is the reference; everything else is data in core/ammo.js.
import * as THREE from 'three';
import { T } from './tuning.js';
import { AimHelp } from './aimhelp.js';
import { AMMO, WEAPONS, GUN_ORDER, GUN_KEYS } from '../core/ammo.js';
import { RangeCard } from './ballistics.js';
import { Sway } from './sway.js';
import { Recoil } from './recoil.js';
import { Projectiles } from './projectiles.js';
import { Props } from './props.js';
import { Hands } from './hands.js';
import { Arsenal } from './arsenal.js';
import { Explosives } from './explosives.js';
import { Grenadier } from './grenadier.js';
import { Interact } from './interact.js';
import { Hud } from '../hud/index.js';
import { heightAt } from '../world/height.js';
import { atmosUniforms } from '../world/atmos.js';
import { viewQuat } from '../player/camera.js';
import { clamp, damp, lerp, makeRng, smoothstep } from '../core/noise.js';
import { mode } from '../core/mode.js';
const D = Math.PI / 180, V = () => new THREE.Vector3();
const stops = (id) => { const s = WEAPONS[id].scope; if (!s) return [WEAPONS[id].aimFov]; if (id === 'bolt') return T.fovStops; const n = Math.max(3, Math.round(Math.log(s[0] / s[1]) / 0.32) + 1); return Array.from({ length: n }, (_, i) => s[0] * (s[1] / s[0]) ** (i / (n - 1))); };

export default async function init(ctx) {
  const rng = makeRng((+(ctx.params?.get('seed') || 0) || Date.now()) ^ 0x2c0b), P = ctx.player, A = (n, o) => ctx.audio?.play?.(n, o), sway = new Sway(), recoil = new Recoil(rng);
  // one range card, zoom list and turret setting per gun
  const kit = {}; for (const id in WEAPONS) { const am = AMMO[WEAPONS[id].ammo]; kit[id] = { fovs: stops(id), zi: 0, fov: 0, elev: 0, card: null, make: () => (kit[id].card ||= new RangeCard({ bc: am.bc || 0.3, v0: am.vmax || am.v, zero: T.zeros[id] ?? 100, max: am.v < 500 ? 500 : 1200 })) }; }
  const C = (ctx.combat = { scoped: 0, zoom: 1, elevationMils: 0, windage: 0, range: null, card: kit.bolt.make(), tuning: T, sway, recoil, wantAim: false, shoulder: false, lookScale: 1, lastHit: null, shots: 0, bot: null, cleared: false, spread: 0, kit });
  const help = (C.help = new AimHelp(ctx));
  const view = (C.view = { k: 0, a: 0, inScope: false, ads: false, eye: V(), quat: new THREE.Quaternion(), yaw: P.yaw, pitch: P.pitch, roll: 0, fov: 9, aimFov: 24, tpKick: 0, shYaw: 0, shPitch: 0, shoulder: 0, reloading: false, dark: 0, gun: { back: 0, up: 0, side: 0, roll: 0, rl: 0 }, eyepiece: (out) => { const s = P.nodes.socket_scopeEye; if (s && P.animator) s.getWorldPosition(out); else out.copy(P.eye); return out; } });
  const bullets = (C.bullets = new Projectiles(ctx, rng)), props = (C.props = new Props(ctx, rng)), boom = (C.explosives = new Explosives(ctx, C, rng)); C.explode = (o) => boom.explode(o);
  /** A hostile's launcher (enemies/fighter.js). */
  /** A 40 mm round of theirs: a dull thump, then seconds in the air. */
  C.fireNade = ({ pos, dir, shooter }) => { ctx.fx?.muzzle?.({ pos: pos.clone(), dir: dir.clone(), kind: 'gl' }); ctx.audio?.play?.('glShot', { pos: pos.clone(), gain: 1.2 }); ctx.events.emit('weapon:fired', { pos: pos.clone(), dir: dir.clone(), shooter, ammo: '40mm', weapon: 'gl' }); return boom.lob({ pos, dir, shooter }); };
  C.fireRocket = ({ pos, dir, shooter }) => { ctx.fx?.muzzle?.({ pos: pos.clone(), dir: dir.clone(), kind: 'rpg' }); ctx.audio?.play?.('rocketLaunch', { pos: pos.clone(), gain: 1 }); ctx.events.emit('weapon:fired', { pos: pos.clone(), dir: dir.clone(), shooter, ammo: 'rocket', weapon: 'rpg' }); return boom.launch({ pos, dir, shooter }); };
  let K = kit.bolt, scopeOn = false, pressT = 0, opened = false, hipT = 0, hipShot = false, ranLive = false, rx = P.yaw, ry = P.pitch, vx = 0, vy = 0, h = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }, elevHold = 0, elevAcc = 0, rangeT = 0, tpT = 0, flash = 0, heat = 0, bloom = 0, since = 9, burst = 0, airT = 0, wasAim = false, dryT = 0;
  const back = { p: 0, y: 0 }, climb = { p: 0, y: 0, tp: 0, ty: 0 }, gk = { b: 0, vb: 0, u: 0, vu: 0, s: 0, vs: 0 };
  const _tp = V(), _d = V(), _u = V(), _r = V(), _m = V(), _p = V(), _q = new THREE.Quaternion(), focus = { x: 0, y: 0, z: -430, radius: 0 };
  const nearest = (F, f) => F.reduce((b, x, i) => (Math.abs(Math.log(x / f)) < Math.abs(Math.log(F[b] / f)) ? i : b), 0); for (const id in kit) { const k = kit[id]; k.zi = nearest(k.fovs, T.fovStart); k.fov = k.fovs[k.zi]; }
  const at = (n = 'socket_eject') => { const s = P.nodes[n] || P.rifle; return s ? s.getWorldPosition(V()) : P.eye.clone(); };

  // --- what the hands do to the sight picture (scaled with the field of view so it reads at any zoom)
  const nudge = (x, y, r) => { const f = view.a > 0.5 ? 14 : K.fov, k = 0.55 + 0.45 * Math.min(view.a > 0.5 ? 3 : 1.6, f / 4); h.vx += x * k; h.vy += y * k; h.vr += r; };
  const MOVE = { boltUp: [-0.010, 0.012, -0.34], boltBack: [0.012, -0.020, 0.10], boltForward: [-0.008, 0.014, 0.12], boltDown: [0.010, -0.016, 0.30], magOut: [0.01, -0.01, 0.2], magIn: [-0.01, 0.03, -0.2], tap: [0, 0.04, 0.05], chargeBack: [0.012, -0.02, 0.16], chargeForward: [-0.01, 0.03, -0.12] };
  const NAMED = { ar: 'ar', ak: 'ak', smg: 'smg', dmr: 'dmr', amr: 'amr', lmg: 'ak', mmg: 'amr', shotgun: 'dmr', gl: 'amr' };
  const on = {
    sound: (n) => { const w = arsenal.weapon; if (MOVE[n]) nudge(...MOVE[n]); if (n === 'tap') A(w.isTube ? 'boltDown' : 'cloth', { pos: at(), gain: 0.35, pitch: 1.4 }); else if (n === 'holster') A('weaponSwap', { pos: at(), gain: 0.8 }); else if (n === 'equip') A('cloth', { pos: at(), gain: 0.5 }); else if ((n === 'magOut' || n === 'magIn') && w.isTube) A('rocketLoad', { pos: at(), gain: 0.9 }); else if ((n === 'magOut' || n === 'magIn') && NAMED[w.id]) A(NAMED[w.id] + (n === 'magOut' ? 'MagOut' : 'MagIn'), { pos: at(), gain: 0.85 }); else A(n, { pos: at(), gain: 0.85 }); },
    dry: () => { A(arsenal.weapon.isBolt ? 'dryFire' : 'emptyClick', { pos: at(), gain: 0.8 }); nudge(0.001, -0.002, 0.02); hands.fired(); dryT = 0.28; },
    eject: (kind) => {
      const r = P.rifle, w = arsenal.weapon; if (!r || w.isTube || w.def.cls === 'gl') return; r.updateWorldMatrix(true, true); const pos = at('socket_eject'), q = r.getWorldQuaternion(new THREE.Quaternion()), s = kind === 'live' ? 0.55 : w.isBolt ? 1 : 1.55, big = { '9mm': 0.62, '5.56': 0.72, '7.62x39': 0.76, '12.7': 1.65, '12ga': 1.4 }[w.def.ammo] || 1;
      const vel = V().set(-rng.range(1.7, 2.4) * s, rng.range(1.5, 2.1) * s, w.isBolt ? -rng.range(0.4, 0.9) : rng.range(-0.4, 1.2)).applyQuaternion(q).add(P.vel), av = V().set(rng.range(-6, 6), rng.range(14, 30) * (rng() < 0.5 ? -1 : 1), rng.range(-9, 9)).applyQuaternion(q); _q.setFromAxisAngle(_p.set(1, 0, 0), Math.PI / 2);
      if (view.inScope && P.stance === 'prone') pos.set(P.eye.x - Math.cos(P.yaw) * 0.12, P.eye.y - 0.02, P.eye.z + Math.sin(P.yaw) * 0.12); props.casing(pos, q.clone().multiply(_q), vel, av, big, !w.isBolt, { '9mm': 'casing9', '5.56': 'casing556', '7.62x39': 'casing762r', '7.62x51': 'casing762', '12.7': 'casing50', '12ga': 'casing12' }[w.def.ammo]);
    },
    magOut: (n) => hands.magOut(n), magStowed: () => hands.magStowed(), magTaken: () => { hands.magTaken(); A('cloth', { pos: at(), gain: 0.5 }); }, magSeated: () => hands.magSeated(), rocketTaken: () => { hands.magTaken(); A('cloth', { pos: at(), gain: 0.6 }); }, rocketSeated: () => hands.magSeated(),
    reloadStart: () => A('cloth', { pos: at(), gain: 0.35 }), equipped: () => equip(),
  };
  const arsenal = (C.arsenal = new Arsenal(ctx, on)); arsenal.models.set('bolt', P.rifle); P.rifle.userData.weaponId = 'bolt'; if (P.rifleIsStub) arsenal.stub = (id) => (id === 'bolt' ? P.rifle : null);
  Object.defineProperty(C, 'weapon', { get: () => arsenal.weapon, enumerable: true });
  const hands = (C.hands = new Hands(ctx, () => arsenal.weapon, props)), gren = (C.grenadier = new Grenadier(ctx, C)), inter = (C.interact = new Interact(ctx, C));
  C.equip = () => equip();
  function equip() { const w = arsenal.weapon; if (!w) return; hands.reset(); P.setWeapon(arsenal.model(w.id), w); K = kit[w.id]; C.card = K.make(); C.elevationMils = K.elev; bloom = 0; burst = 0; climb.p = climb.y = climb.tp = climb.ty = 0; view.aimFov = w.def.aimFov || 24; C.weaponId = w.id; ctx.events.emit('player:weapon', { id: w.id, name: w.def.name }); }

  /** Direction the sight points and the up vector that goes with it. */
  function sight(outDir, outUp) { viewQuat(view.yaw, view.pitch, view.roll, view.quat); outDir.set(0, 0, -1).applyQuaternion(view.quat); outUp?.set(0, 1, 0).applyQuaternion(view.quat); return outDir; }
  /** Present 1-sigma spread in milliradians. */
  function spreadNow(aimed) { const w = arsenal.weapon, S = T.spread, st = S.stance[P.stance] ?? 1; if (w.sniper && aimed) return T.dispersionMrad * (w.def.spread / 0.15); const base = w.sniper ? (T.shoulder.spreadMrad[P.stance] ?? 1.5) : w.def.spread; return (base * (aimed ? 1 : w.sniper ? 1 : S.hip * 0.6) * (w.sniper ? 1 : st) + (w.sniper ? T.shoulder.moveMrad : S.move * (aimed ? 0.5 : 1)) * clamp(P.speed / 3) + bloom * w.def.spread * 0.6) * (1 + 0.8 * P.physio.suppress) * lerp(1, 0.65, P.controller.brace); }
  function shoot(target) {
    const w = arsenal.weapon, am = w.ammo, aimed = view.inScope || view.a > 0.7; sight(_d, _u); const eye = aimed ? view.eye : P.eye; if (target) { _d.copy(target).sub(eye).normalize(); _r.crossVectors(_d, _u.set(0, 1, 0)).normalize(); _u.crossVectors(_r, _d); } _r.crossVectors(_d, _u).normalize();
    const card = K.make(), ahead = Math.max(0.3, P.nodes.muzzleAhead ?? 0.98), over = help.on && aimed && !w.isTube && (help.range || 99) > 15 && !!ctx.solids?.raycast(_p.copy(eye).addScaledVector(_d, 0.3).addScaledVector(_u, -T.sightHeight), _d, 12, true).length /* the sight sees over an edge the barrel would hit: let the round leave along the sight line */, drop = over ? 0 : T.sightHeight, hold = help.on && aimed && !w.isTube ? help.solve(eye, _d, _u, _r, clamp(help.range || (w.sniper ? 600 : 150), 15, 1100), am, ahead, drop) : null, up = hold ? hold.up : card.zeroAngle + (w.sniper ? K.elev / 1000 : 0), disp = spreadNow(aimed) / 1000; C.shots++; since = 0; burst++;
    if (w.isTube) { const mp = at('socket_rocket').addScaledVector(_d, 0.12); { const o = eye.clone().addScaledVector(_u, -0.05), len = Math.max(0.4, _p.copy(mp).sub(o).dot(_d) + 0.3); if (ctx.solids?.raycast(o, _d, len, true).length) mp.copy(o).addScaledVector(_d, 0.05); } const dir = _d.clone().addScaledVector(_u, loft('rocket', eye, target, 0.0068) + disp * rng.gauss()).addScaledVector(_r, disp * rng.gauss()).normalize(); hands.rocketAway(); boom.launch({ pos: mp, dir, back: at('socket_backblast'), shooter: 'player' }); ctx.fx?.muzzle?.({ pos: mp, dir, kind: 'rpg' }); fired(mp, dir, null); return null; }
    if (w.def.cls === 'gl') { const mp = at('socket_muzzle'), o = eye.clone().addScaledVector(_u, -0.05), len = Math.max(0.4, _p.copy(mp).sub(o).dot(_d) + 0.1); if (ctx.solids?.raycast(o, _d, len, true).length) mp.copy(o).addScaledVector(_d, 0.05); const e = loft('40mm', eye, target, 0.052) + disp * rng.gauss(), dir = _d.clone().multiplyScalar(Math.cos(e)).addScaledVector(_u, Math.sin(e)).addScaledVector(_r, disp * rng.gauss()).normalize(); const g = boom.lob({ pos: mp, dir, shooter: 'player' }); ctx.fx?.muzzle?.({ pos: mp, dir, kind: 'gl' }); fired(mp, dir, null); return g; }
    const len = Math.max(0.3, P.nodes.muzzleAhead ?? 0.98), muz = _m.copy(eye).addScaledVector(_d, len).addScaledVector(_u, -drop).clone(); { // a wall between the eye and the muzzle takes the round itself
      const o = _p.copy(eye).addScaledVector(_u, -drop), wall = ctx.solids?.raycast(o, _d, len, true); if (wall?.length) muz.copy(o).addScaledVector(_d, 0.05); }
    const dir = _d.clone().multiplyScalar(Math.cos(up)).addScaledVector(_u, Math.sin(up) + disp * rng.gauss()).addScaledVector(_r, (hold ? hold.right : w.sniper ? C.windage / 1000 : 0) + disp * rng.gauss()).normalize(), rapid = w.def.rpm > 300, tracer = rapid && w.count % 4 === 0;
    for (let i = 1; i < (w.def.pellets || 1); i++) { const c = w.def.cone / 1000; bullets.spawn({ pos: muz, dir: dir.clone().addScaledVector(_u, c * rng.gauss()).addScaledVector(_r, c * rng.gauss()).normalize(), ammo: w.def.ammo, speed: am.v * (1 + 0.012 * rng.gauss()), shooter: 'player', trail: i % 3 === 0, trailFrom: 2, tag: 'pellet' }); }
    const b = bullets.spawn({ pos: muz, dir, ammo: w.def.ammo, speed: am.v * (1 + 0.0018 * rng.gauss()), shooter: 'player', trail: !rapid || tracer, tracer, trailFrom: view.inScope ? 26 : tracer ? 6 : 1.5 }); // seen through the scope the wake starts well ahead of the lens
    const vm = !view.inScope && P.animator && P.nodes.socket_muzzle ? at('socket_muzzle') : muz.clone(), gx = vm.x + dir.x * 0.5, gz = vm.z + dir.z * 0.5, gy = ctx.solids ? ctx.solids.floorAt(gx, gz, vm.y) : heightAt(gx, gz); ctx.fx?.muzzle?.({ pos: vm, dir: dir.clone(), kind: w.id === 'bolt' ? 'sniper' : w.id, groundPoint: vm.y - gy < 1.6 ? V().set(gx, gy, gz) : undefined }); fired(vm, dir, b); return b;
  }
  /** Lift of the barrel over the sight line for things that fly slowly. With the aim help on it fits whatever is under the crosshair (or the point meant from the hip), else it is the setting of the sights. */
  function loft(kind, eye, target, sights) { const hit = C.rangeHit ? C.rangeHit.t + 0.9 : null, R = target ? _p.copy(target).distanceTo(eye) : !help.on ? null : hit && (!C.range || Math.abs(C.range - hit) > 25) ? hit : C.range; /* what the dot really lies on, not a man who happens to stand near the line */ return R ? boom.loft(kind, R, Math.asin(clamp(_d.y, -1, 1))) : sights; }
  function fired(pos, dir, b) {
    const w = arsenal.weapon, k = w.def.recoil; ctx.events.emit('weapon:fired', { pos, dir: dir.clone(), shooter: 'player', bullet: b, ammo: w.def.ammo, weapon: w.id, sound: w.def.sound }); hands.fired(); if (P.physio.holding) P.physio.held = Math.max(P.physio.held, 0.6);
    if (w.sniper || w.isTube || w.def.cls === 'gl' || w.def.pellets) { const r = recoil.kick(P.stance, view.inScope ? K.fov : 9, k); P.yaw -= r.yaw; P.pitch += r.pitch; back.y -= r.yaw; back.p += r.pitch; flash = Math.min(1, k); heat = Math.min(1.5, heat + 0.6 * k + 0.3); P.camera.shake = Math.max(P.camera.shake, Math.min(1, 0.45 + 0.55 * k)); P.animator?.play?.('recoil', { amount: (P.stance === 'prone' ? 0.8 : 1) * clamp(k, 0.5, 1.4) }); gk.vb += 1.6 * k; gk.vu += 2.2 * k; return; }
    // automatics: every round lifts the muzzle; the first ones most, with a wandering sideways pull that belongs to the gun
    const c = T.climb, st = c.stance[P.stance] ?? 1, n = burst, up = c.up * k * st * (hud.touch.on ? c.thumb : 1) * (n < 4 ? 1.12 : 0.88) * rng.range(0.85, 1.15) * D, pat = Math.sin(n * 0.62 + w.id.length * 1.7) * 0.75 + 0.3 * rng.gauss(); climb.tp += up * (1 - c.keep); climb.ty += c.side * k * st * pat * D; const sd = c.side * k * st * pat * 0.3 * D; P.pitch += up * c.keep; P.yaw -= sd; back.p += up * c.keep; back.y -= sd; bloom = Math.min(T.spread.heatMax, bloom + T.spread.heat * (0.6 + k)); heat = Math.min(1.5, heat + 0.05);
    gk.vb += 0.55 + 1.6 * k; gk.vu += 0.35 + 1.3 * k; gk.vs += (rng() - 0.5) * 1.6 * k; flash = Math.max(flash, 0.12); P.camera.shake = Math.max(P.camera.shake, 0.16 + 0.5 * k); P.animator?.play?.('recoil', { amount: 0.22 + 0.5 * k });
  }
  /** One pull of the trigger, from wherever the gun is being aimed. Returns the bullet, 'dry' or null. */
  C.fire = () => { const w = arsenal.weapon; if (!w || arsenal.swap || gren.busy) return null; const r = w.trigger(); return r === 'fire' ? shoot(view.inScope || view.a > 0.7 ? null : C.camPoint(V())) : r; };
  /** World point under the centre of the third person camera, ignoring anything between the camera and the shooter. */
  C.camPoint = (out) => { const cam = ctx.camera, d = _tp.set(0, 0, -1).applyQuaternion(cam.quaternion), o = out.copy(cam.position), skip = Math.max(0.2, (P.eye.x - o.x) * d.x + (P.eye.y - o.y) * d.y + (P.eye.z - o.z) * d.z + 0.15), hit = ctx.hit.cast(o.addScaledVector(d, skip), d, 1500, 'range'); C.tpHit = hit; return hit ? out.copy(hit.point) : o.addScaledVector(d, 900); };
  Object.defineProperties(C, { state: { get: () => (arsenal.swap ? 'swap' : gren.busy ? 'grenade' : arsenal.weapon.state) }, rounds: { get: () => arsenal.weapon.rounds }, chambered: { get: () => arsenal.weapon.chambered }, fov: { get: () => K.fov } });
  C.setZoom = (f) => { K.zi = nearest(K.fovs, f); K.fov = f; }; C.setScope = (o, now) => { scopeOn = o; if (now) { const s = arsenal.weapon.sniper; view.k = o && s ? 1 : 0; view.inScope = o && s; view.a = o && !s ? 1 : 0; } };
  C.zoomBy = (n) => { const z = clamp(K.zi + n, 0, K.fovs.length - 1); if (z !== K.zi) { K.zi = z; A('zoomTick', { pos: P.eye }); } };
  C.elevate = (n) => { const e = clamp(Math.round((K.elev + n * T.click) * 10) / 10, T.elevMin, T.elevMax); if (e !== K.elev) { C.elevationMils = K.elev = e; A('click', { pos: P.eye, gain: 0.5, pitch: n > 0 ? 1.04 : 0.97 }); } };
  /** Turn the elevation to the distance under the crosshair (T, or Set range on a touch screen). */
  C.dialRange = () => { if (!arsenal.weapon.sniper || !C.range) return false; const e = clamp(Math.round(C.card.mils(C.range) * 10) / 10, T.elevMin, T.elevMax); C.ranged = (C.ranged || 0) + 1; C.rangedT = 0.8; if (Math.abs(e - K.elev) > 0.04) { A('click', { pos: P.eye, gain: 0.5, pitch: e > K.elev ? 1.04 : 0.97 }); C.elevationMils = K.elev = e; } return true; };
  C.toggleScope = () => { scopeOn = !scopeOn; }; C.reload = () => arsenal.weapon.reload(); C.lower = () => { scopeOn = opened = false; };
  /** Down with the gun, he runs. Not while the trigger is held. */
  C.breakOff = () => { if (ctx.input.buttons.has(0) || ctx.input.clicked.has(0) || since < 0.06) return false; scopeOn = opened = hipShot = C.shoulder = C.wantAim = false; hipT = 0; return true; };
  /** Test hook: put the crosshair on a world point (sway and recoil still apply unless `still`). */
  C.debugAim = (pt, still) => { const e = view.eye; e.copy(P.eye); const dx = pt.x - e.x, dy = pt.y - e.y, dz = pt.z - e.z; P.yaw = Math.atan2(dx, dz); P.pitch = Math.atan2(dy, Math.hypot(dx, dz)); rx = P.yaw; ry = P.pitch; vx = vy = 0; C.still = !!still; };
  /** Test hook: put a gun straight into the hands. */
  C.debugWeapon = (id) => { let w = arsenal.has(id); if (!w) { arsenal.choose(id); arsenal.update(9); w = arsenal.has(id); } arsenal.swap = null; arsenal.cur = arsenal.slots.indexOf(w); arsenal.raise = 1; equip(); return w; };
  const extra = mode.combat?.(ctx, C);   // what only this mode has in a fight
  const hud = (C.hud = new Hud(ctx, C));
  // The pipeline picks the near plane from the zoom, which would cut away a rear sight 20 cm from the eye, or the wall of the room the player stands in.
  if (ctx.pipeline?.syncCamera) { const orig = ctx.pipeline.syncCamera.bind(ctx.pipeline); ctx.pipeline.syncCamera = (cam) => { orig(cam); const want = ctx.freeCam ? 0 : view.a > 0.02 ? 0.045 : view.inScope && C.range && C.range < 12 ? Math.max(0.05, C.range * 0.45) : 0; if (want && cam.near > want) { cam.near = want; cam.updateProjectionMatrix(); atmosUniforms.atNearFar.value.x = want; } }; }

  /** From the gun menu or a number key. */
  C.chooseGun = (id) => { if (P.dead || gren.busy || !arsenal.choose(id)) return false; hipT = 0; scopeOn = opened = false; return true; };
  function update(dt) {
    const I = ctx.input, live = P.controls && !ctx.freeCam && !P.dead && !P.hold?.by, ctl = P.controller; extra?.update(dt); bullets.update(dt); boom.update(dt); arsenal.update(dt); let w = arsenal.weapon; const held = live && I.buttons.has(0); let press = false;
    if (live) {
      // --- aim button: click toggles, hold keeps
      if (I.clicked.has(2)) { if (!scopeOn) { scopeOn = true; opened = true; pressT = 0; } else { scopeOn = false; opened = false; } }
      pressT += dt; if (opened && !I.buttons.has(2)) { if (pressT > T.holdClickTime) scopeOn = false; opened = false; }
      if (I.wheel) { if (scopeOn) { if (w.sniper) C.zoomBy(-I.wheel); } else if (arsenal.cycle(Math.sign(I.wheel))) hipT = 0; }
      for (let i = 0; i < GUN_ORDER.length; i++) if (I.hit(GUN_KEYS[i][0]) || I.hit(GUN_KEYS[i][0].replace('Digit', 'Numpad').replace('Minus', 'NumpadSubtract'))) C.chooseGun(GUN_ORDER[i]); if (I.hit('Tab')) hud.guns.show();
      if (w.sniper && scopeOn) { const e = (I.down('KeyE') ? 1 : 0) - (I.down('KeyQ') ? 1 : 0); if (I.hit('KeyE') || I.hit('KeyQ')) { C.elevate(I.hit('KeyE') ? 1 : -1); elevHold = 0; elevAcc = 0; } else if (e) { elevHold += dt; if (elevHold > T.elevRepeatDelay) { elevAcc += dt * lerp(T.elevRepeat[0], T.elevRepeat[1], clamp((elevHold - 0.4) / 1.2)); while (elevAcc >= 1) { elevAcc--; C.elevate(e); } } } }
      if (I.hit('KeyT') && scopeOn) C.dialRange(); if (I.hit('KeyR')) w.reload(); if (I.hit('KeyB') && w.toggleMode()) { A('click', { pos: P.eye, gain: 0.6, pitch: 0.9 }); C.modeT = 1.4; }
      press = I.clicked.has(0); const live1 = w.chambered; if (held && w.mode === 'auto' && ranLive && !live1 && w.state === 'ready' && w.mag === 0) { if (w.cool <= 1e-6) { press = true; ranLive = false; } } else ranLive = held && w.mode === 'auto' && live1;   // shot dry with the trigger still down: click and reload as after a new pull
    }
    C.rangedT = Math.max(0, (C.rangedT || 0) - dt);
    inter.update(dt, live && !scopeOn); gren.update(dt, live); if (gren.busy) scopeOn = opened = false;
    // --- trigger. Aimed: at once. From the hip: the gun comes up first
    since += dt; if (since > 0.25) burst = 0; const aimedNow = (view.inScope && view.k > 0.93) || view.a > 0.8, wantHip = !scopeOn && view.k <= 0.05 && view.a < 0.3, auto = w.mode === 'auto', firing = press || (held && auto && w.chambered);
    if (firing && wantHip) { if (press) hipShot = true; hipT = T.shoulder.hold; } hipT = Math.max(0, hipT - dt); if (!held && since > 0.4 && !hipShot && Math.hypot(P.touchMove.x, P.touchMove.z) + (I.down('KeyW') || I.down('KeyA') || I.down('KeyS') || I.down('KeyD') ? 1 : 0) > 0.3) hipT = 0; /* on the move the gun does not stay up for nothing */ if (w.state === 'bolt' && hipT > 0) hipT = Math.max(hipT, 0.3);
    const ready = !arsenal.swap && !gren.busy && !P.vaulting; if (ready && firing && aimedNow) pull(press, held); else if (ready && wantHip && P.aim > 0.82 && P.speed < 5.4 && (hipShot || (held && auto && hipT > 0))) { pull(hipShot, held); hipShot = false; } if (hipT <= 0) hipShot = false;
    if (dryT > 0 && (dryT -= dt) <= 0 && live && w.canReload && !w.chambered) w.reload();
    C.shoulder = (hipT > 0 || (live && I.down('KeyF'))) && !scopeOn && ready && !P.dead; view.shoulder = damp(view.shoulder, C.shoulder && w.state !== 'reload' ? 1 : 0, C.shoulder ? 13 : 5, dt); if (view.shoulder < 0.002) view.shoulder = 0;
    w = arsenal.weapon; w.update(dt, held); C.wantAim = scopeOn && ready; for (const o of arsenal.slots) if (o && o !== w && o.cool > 0) o.cool = 0;
    const doneAt = w.isBolt ? T.reload.end + T.bolt.end - 0.15 : w.reloadTime - 0.12; view.reloading = w.state === 'reload' && w.t < doneAt; C.modeT = Math.max(0, (C.modeT || 0) - dt);
    // --- in and out of the eyepiece or up to the sights
    if (C.wantAim !== wasAim) { wasAim = C.wantAim; A(wasAim ? 'scopeIn' : 'scopeOut', { pos: P.eye, gain: w.sniper ? 1 : 0.8 }); }
    airT = P.grounded === false ? airT + dt : 0; // getting behind the scope needs a settled body; once there, only lowering it, a reload, a gun change or a real fall takes the eye away
    const steady = ready && !P.dead && !view.reloading, go = scopeOn && w.sniper && steady && (view.k > 0.6 ? airT < 0.45 : airT === 0 && !(ctl.lock > 0.30) && P.speed < 2.2), ga = scopeOn && !w.sniper && ready && !P.dead && (!view.reloading || !w.isTube) && P.speed < 5.4; view.k = clamp(view.k + (go ? dt / T.enter : -dt / T.exit)); view.inScope = view.k >= 0.78; view.a = clamp(view.a + (ga ? dt / T.adsIn : -dt / T.adsOut)); view.ads = view.a > 0.6; C.scoped = Math.max(view.k, view.a);
    view.dark = view.k <= 0 || view.k >= 1 ? 0 : view.inScope ? 1 - smoothstep(0.80, 1, view.k) : smoothstep(0.42, 0.77, view.k);
    // --- zoom, eased in stops
    const zt = K.fovs[w.sniper ? K.zi : 0]; K.fov = Math.exp(damp(Math.log(K.fov), Math.log(zt), T.zoomRate, dt)); if (Math.abs(K.fov / zt - 1) < 1e-3) K.fov = zt; const fov = K.fov; view.fov = fov * (1 + 0.035 * recoil.back + 0.05 * (1 - smoothstep(0.78, 1, view.k))); C.zoom = 27 / fov; view.aimFov = (w.def.aimFov || 24) * (1 + 0.02 * gk.b) + 22 * view.gun.rl;
    const tan0 = Math.tan(27.5 * D); C.lookScale = view.a > 0 ? lerp(1, Math.tan(view.aimFov * D / 2) / tan0 * 1.05, view.a) : lerp(1, Math.tan(fov * D / 2) / tan0 * T.scopeLook, view.inScope ? 1 : view.k * 0.8);
    // --- the rifle follows the hands with a little mass
    const aiming = view.k > 0 || view.a > 0 || P.aim > 0.3; if (aiming) {
      const [w0, z] = T.inertia[P.stance] || T.inertia.stand, m = w.def.sway || 1, W = w.sniper || w.isTube ? w0 / Math.sqrt(Math.max(0.8, m)) : w0 * 1.7; let n = Math.max(1, Math.ceil(dt * 120)); const s = dt / n; while (n--) { vx += ((P.yaw - rx) * W * W - 2 * z * W * vx) * s; rx += vx * s; vy += ((P.pitch - ry) * W * W - 2 * z * W * vy) * s; ry += vy * s; }
      rx = clamp(rx, P.yaw - T.inertiaMax, P.yaw + T.inertiaMax); ry = clamp(ry, P.pitch - T.inertiaMax, P.pitch + T.inertiaMax);
    } else { rx = P.yaw; ry = P.pitch; vx = vy = 0; }
    const easy = help.on, calm = easy ? (w.sniper ? 0.42 * clamp(fov / 6, 0.4, 1) : 0.5) : 1; sway.update(dt, w.sniper ? (easy && P.stance === 'stand' ? 'kneel' : P.stance) : 'prone', P.physio, clamp(P.speed / 1.1) * (w.sniper ? 1 : 0.5) + (ctl.lock > 0 ? 0.6 : 0), ctl.brace, calm * (easy ? Math.sqrt(w.def.sway || 1) : w.def.sway || 1) * (w.sniper ? 1 : 3.2 * (T.adsSway[P.stance] ?? 1.5)), easy); recoil.update(dt);
    // --- after the last round the muzzle settles back to where it was, faster when the gun is rested or the body is low; what the hands already pulled down is not taken twice
    // and once the hands have steered somewhere else, the settling lets go: it must never drag the aim back to where the burst began
    if (live && (I.dx || I.dy) && (back.p || back.y)) { const q = T.lookScale * P.hands.lookScale * C.lookScale * (view.a > 0.5 || view.inScope ? P.hands.scopeScale : 1), down = Math.max(0, I.dy) * q, m = Math.exp(-(Math.abs(I.dx) + Math.max(0, -I.dy)) * q / 0.012); back.p = (back.p > 0 ? Math.max(0, back.p - down) : back.p) * m; back.y *= m; }
    if (since > Math.max(0.12, w.interval * 1.4) && since < 2.5 && (back.p || back.y)) { const k = 1 - Math.exp(-T.climb.settle * lerp(T.climb.calm[P.stance] ?? 1, 1.9, ctl.brace) * dt), dp = back.p * k, dy = back.y * k; P.pitch -= dp; P.yaw -= dy; back.p -= dp; back.y -= dy; } else if (since >= 2.5) back.p = back.y = 0;
    // --- climb of the automatics and the gun's own jump against the eye
    const cr = since < Math.max(0.16, w.interval * 1.6) ? T.climb.recoverFire : T.climb.recover; climb.tp *= Math.exp(-cr * dt); climb.ty *= Math.exp(-cr * dt); climb.p = damp(climb.p, climb.tp, 34, dt); climb.y = damp(climb.y, climb.ty, 34, dt); bloom = Math.max(0, bloom - dt * T.spread.cool * (since > 0.2 ? 1.6 : 0.6)); C.spread = spreadNow(aimedNow);
    { const s = Math.min(dt, 0.033) / 2; for (let i = 0; i < 2; i++) { gk.vb += (-gk.b * 900 - 34 * gk.vb) * s; gk.b += gk.vb * s; gk.vu += (-gk.u * 700 - 30 * gk.vu) * s; gk.u += gk.vu * s; gk.vs += (-gk.s * 700 - 30 * gk.vs) * s; gk.s += gk.vs * s; } view.gun.back = gk.b * 0.42; view.gun.up = gk.u * 0.22; view.gun.side = gk.s * 0.2; view.gun.roll = h.r * 0.5; view.gun.rl = damp(view.gun.rl, w.state === 'reload' && w.t < w.reloadTime - 0.22 ? 1 : 0, 9, dt); }
    { const W = 17, Z = 0.42, tr = -0.030 * w.lift, ty = 0.0016 * w.slide * (w.isBolt ? 0.6 + 0.4 * fov : 0), n = 2, s = dt / n; for (let i = 0; i < n; i++) { h.vx += (-h.x * W * W - 2 * Z * W * h.vx) * s; h.x += h.vx * s; h.vy += ((ty - h.y) * W * W - 2 * Z * W * h.vy) * s; h.y += h.vy * s; h.vr += ((tr - h.r) * W * W - 2 * Z * W * h.vr) * s; h.r += h.vr * s; } }
    let fx = 0, fy = 0; const ff = view.a > 0.5 ? 9 : fov; if (P.flinch) { const f = P.flinch, e = Math.exp(-f.t / 0.16) - Math.exp(-f.t / 0.02), a = f.a * (0.004 + 0.0042 * ff) * 1.3; fx = e * a * f.s; fy = e * a * f.up; }
    const sk = C.still ? 0 : 1; view.yaw = rx - sway.x / 1000 * sk - recoil.yaw - h.x - fx - climb.y; view.pitch = ry + sway.y / 1000 * sk + recoil.pitch + h.y + fy + climb.p; view.roll = sway.roll * sk + recoil.roll + h.r * (view.a > 0.5 ? 0.35 : 1); view.tpKick = (recoil.pitch * T.recoil.tp + climb.p) * lerp(0.8, 0.95, view.shoulder); view.shYaw = -view.shoulder * (sway.x * T.shoulder.sway / 1000 * sk + recoil.yaw * 1.3 + h.x * 0.5 + fx * 0.6) - climb.y; view.shPitch = view.shoulder * (sway.y * T.shoulder.sway / 1000 * sk + h.y * 0.5 + fy * 0.6);
    view.eye.copy(P.eye); sight(_d, _u); view.eye.addScaledVector(_d, -0.05 * recoil.back); if (view.a > 0 && P.speed > 0.3) { const ph = (P.animator?.phase ?? P.camera.bob / 6.283) * 6.2831853, a = clamp(P.speed / 2) * view.a; view.eye.addScaledVector(_u, 0.007 * a * Math.cos(2 * ph)).addScaledVector(_r.crossVectors(_d, _u), 0.006 * a * Math.cos(ph)); } P.aimDir.copy(_d);
    if (view.k < 0.05 && view.a < 0.05 && C.shoulder) { tpT -= dt; if (tpT <= 0) { tpT = 0.08; C.camPoint(_p); C.tpDist = clamp(_p.distanceTo(P.eye), 2, 400); } _p.set(0, 0, -1).applyQuaternion(ctx.camera.quaternion); _d.copy(ctx.camera.position).sub(P.eye); const L = Math.max(2, C.tpDist || 60); P.aimDir.copy(_d).addScaledVector(_p, L).normalize(); }
    if (view.k < 0.05 && view.a < 0.05 && !C.shoulder) { P.aimDir.set(Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), Math.cos(P.yaw) * Math.cos(P.pitch)); }
    flash = Math.max(0, flash - dt / 0.07); heat = Math.max(0, heat - dt / 1.6); C.flash = flash; hands.update(dt); if (heat > 0.05 && ctx.fx?.hotBarrel && !view.inScope && P.nodes.socket_muzzle) ctx.fx.hotBarrel({ pos: P.nodes.socket_muzzle.getWorldPosition(_p), k: Math.min(1, heat) });
  }
  function pull(press, held) { const w = arsenal.weapon; if (w.state !== 'ready' && press && w.state !== 'fired') return; for (let i = 0; i < 4; i++) { if (!press && !w.chambered) return; const r = C.fire(); if (r === null || r === 'dry') return; press = false; if (!(held && w.mode === 'auto') || w.cool > 0) return; } }
  function lateUpdate(dt) {
    const S = ctx.pipeline?.scope, free = ctx.freeCam, inS = view.inScope && !free, ad = free ? 0 : smoothstep(0.3, 1, view.a); props.update(dt); arsenal.sling(P.human?.rig, P.rifle);
    if (S) { S.active = inS ? 1 : 0.42 * ad; S.haze = inS ? 1 + 1.4 * heat : 0; S.blurEdge = inS ? 0.45 + 0.55 * Math.min(1, view.dark + recoil.eyebox) : 1.5 * ad; }
    // laser: what is under the crosshair
    const aimS = inS || (help.on && view.a > 0.5 && !free); rangeT -= dt; if (aimS && rangeT <= 0) { rangeT = 0.12; sight(_d); const h1 = ctx.hit.cast(_p.copy(view.eye).addScaledVector(_d, 0.9), _d, 2500, 'range'); C.range = h1 ? h1.t + 0.9 : null; C.rangeHit = h1; } if (!aimS) C.range = null;
    help.lead = null; if (help.on && aimS && arsenal.weapon) { sight(_d, _u); _r.crossVectors(_d, _u).normalize(); const R = help.update(dt, view.eye, _d, _u, _r, view.fov, C.range, C.card); if (R) { C.range = R; if (arsenal.weapon.sniper) C.elevationMils = K.elev = Math.round(C.card.mils(R) * 10) / 10; } }
    if (ctx.world && inS) { const r = clamp(C.range ?? 700, 60, 1400), rad = clamp(r * Math.tan(view.fov * D / 2) * ctx.camera.aspect * 1.15, 10, 160); sight(_d); _p.copy(view.eye).addScaledVector(_d, r); const k = focus.radius ? 1 - Math.exp(-10 * dt) : 1; focus.x += (_p.x - focus.x) * k; focus.y += (_p.y - focus.y) * k; focus.z += (_p.z - focus.z) * k; focus.radius += (rad - focus.radius) * k; ctx.world.shadowFocus = focus; } else focus.radius = 0;
    hud.update(dt);
  }
  C.resetState = () => { hands.reset(); arsenal.reset(); bullets.clear(); boom.clear(); props.clear(); gren.reset(); scopeOn = opened = hipShot = false; hipT = dryT = 0; C.wantAim = C.shoulder = view.reloading = false; airT = 0; view.k = view.a = C.scoped = 0; view.inScope = view.ads = false; view.shoulder = 0; heat = bloom = burst = 0; since = 9; C.cleared = false; C.shots = 0; C.range = null; for (const id in kit) { const k = kit[id]; k.elev = 0; k.zi = nearest(k.fovs, T.fovStart); k.fov = k.fovs[k.zi]; } rx = P.yaw; ry = P.pitch; vx = vy = 0; h = { x: 0, y: 0, r: 0, vx: 0, vy: 0, vr: 0 }; for (const o of [climb, gk, back]) for (const k in o) o[k] = 0; recoil.k.length = 0; C.still = false; equip(); P.animState.weapon = P.rifle; P.animator?.teleport?.(P.animState); hud.reset(); };
  ctx.events.on('mission:reset', C.resetState); equip();
  if (ctx.params?.get('bot') === '1') { const { Autopilot } = await import('./autopilot.js'); C.bot = new Autopilot(ctx, C); }
  return Object.assign(C, { update, lateUpdate, reset: C.resetState });
}
