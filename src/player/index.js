// The player: body, legs, lungs, rifle and the camera behind them. Aim and shooting live in src/combat.
import * as THREE from 'three';
import { T } from '../combat/tuning.js';
import { heightAt, surfaceAt } from '../world/height.js';
import { clamp, damp, makeRng } from '../core/noise.js';
import { Physio } from './physio.js';
import { Pressure } from './pressure.js';
import { Controller, groundTilt, angDiff } from './controller.js';
import { PlayerCamera, viewQuat } from './camera.js';
import { Health } from './health.js';
import { STARTS } from '../core/settings.js';
import { fallbackHuman, fallbackRifle } from './fallback.js';
import { mode } from '../core/mode.js';
const lazy = import.meta.glob('../human/animator.js');   // tolerates the file not existing yet
const FIRST = STARTS[mode.start || 'ridge'], START = { x: mode.rules.first?.x ?? FIRST.x, z: mode.rules.first?.z ?? FIRST.z, yaw: Math.PI, pitch: T.cam.pitch * Math.PI / 180 };   // the ridge; other places to begin are in core/settings.js

export default async function init(ctx) {
  const rng = makeRng((+(ctx.params?.get('seed') || 0) || Date.now()) ^ 0x51f1);
  const player = { pos: new THREE.Vector3(), yaw: START.yaw, pitch: START.pitch, bodyYaw: START.yaw, stance: 'stand', vel: new THREE.Vector3(), speed: 0, fatigue: 0, heart: T.restHr, breath: null, eye: new THREE.Vector3(), eyeH: T.eye.stand,
    aiming: false, aim: 0, aimDir: new THREE.Vector3(0, 0, -1), human: null, animator: null, rifle: null, physio: new Physio(), look: new THREE.Vector3(), controls: true, visible: true, nodes: {}, health: 100, dead: null, stamina: 1, grounded: true };
  ctx.player = player; const phys = player.physio, press = (player.pressure = new Pressure()); player.breath = phys.breath;
  const ctl = (player.controller = new Controller(ctx, player)), cam = (player.camera = new PlayerCamera(ctx, player));

  // --- body
  let ST = null;
  let Animator = null; try { Animator = (await Object.values(lazy)[0]?.())?.Animator || null; } catch (e) { console.warn('animator unavailable', e); }
  try { player.human = ctx.humans?.create?.({ role: 'player' }); if (player.human?.then) player.human = await player.human; } catch (e) { console.warn('player model failed', e); }
  player.human ||= fallbackHuman(); const H = player.human; if (!H.root.parent) ctx.scene.add(H.root);
  try { player.rifle = ctx.humans?.weapon?.('sniper') || null; } catch (e) { console.warn('rifle failed', e); } if (!player.rifle?.children?.length) { player.rifle = fallbackRifle(); player.rifleIsStub = true; }
  /** Put a gun model into the hands and look up its moving parts. */
  const NODES = ['BoltHandle', 'Magazine', 'Trigger', 'BipodL', 'BipodR', 'BoltCarrier', 'ChargingHandle', 'FireSelector', 'Rocket', 'TurretElevation', 'socket_muzzle', 'socket_eject', 'socket_gripR', 'socket_gripL', 'socket_scopeEye', 'socket_sight', 'socket_boltGrab', 'socket_magGrab', 'socket_charge', 'socket_rocket', 'socket_backblast', 'socket_butt'];
  player.setWeapon = (m, w) => { const old = player.rifle; if (old && old !== m) old.removeFromParent(); player.rifle = m; for (const n of NODES) { const o = (player.nodes[n] = m.getObjectByName(n) || null); if (o && !o.userData.rest) o.userData.rest = { p: o.position.clone(), q: o.quaternion.clone(), r: o.rotation.clone() }; } player.nodes.socket_scopeEye ||= player.nodes.socket_sight; const s = player.nodes.socket_sight || player.nodes.socket_scopeEye, z = player.nodes.socket_muzzle; player.nodes.muzzleAhead = s && z ? Math.max(0.3, z.position.z - s.position.z) : 0.98; m.visible = true; if (ST) ST.weapon = m; if (m.parent !== H.rig.root) H.rig.root.add(m); player.weaponInfo = w || null; };
  if (Animator) try { player.animator = new Animator(ctx, H.rig, { seed: 5, scale: 1, who: 'player' }); } catch (e) { console.warn('animator failed', e); }
  ST = (player.animState = { pos: player.pos, yaw: player.bodyYaw, vel: player.vel, stance: 'stand', aim: 0, aimDir: player.aimDir, look: player.look, fatigue: 0, breath: phys.breath, weapon: player.rifle, weaponHold: 'ready', seat: null, platformVel: null, ground: (x, z) => (player.grounded && !player.vaulting ? ctl.floor(x, z, player.pos.y) : player.pos.y) });
  const health = (player.healthSys = new Health(ctx, player)), extra = mode.player?.(ctx, player);
  if (!player.animator) H.root.add(player.rifle);

  player.setWeapon(player.rifle);

  // --- lungs and heart you can hear
  const A = (n, o) => ctx.audio?.play?.(n, o), mouth = () => player.eye;
  phys.on.breath = (io, depth) => { const g = clamp((depth - 0.36) * 1.25); if (g > 0.04) A(io === 'in' ? 'breathIn' : 'breathOut', { pos: mouth(), gain: g * 0.55, pitch: 0.95 + 0.25 * phys.fatigue }); };
  phys.on.hold = () => A('breathHold', { pos: mouth(), gain: 0.35 }); phys.on.gasp = () => A('gasp', { pos: mouth(), gain: 0.8 }); phys.on.release = (k) => A('breathOut', { pos: mouth(), gain: 0.25 + 0.3 * clamp(k) });
  phys.on.beat = (load) => { const g = Math.max(Math.max(phys.steady * 0.5, clamp((load - 0.45) * 1.1)) * (player.aiming ? 1 : 0.35), health.low * 0.9, health.dull * 0.6); if (g > 0.05) A('heartbeat', { pos: mouth(), gain: g * 0.6 }); };

  // --- footsteps: the animator reports real contacts; without it, time them from speed
  let stepAcc = 0;

  ctx.events.on('player:suppress', (e = {}) => { const d = e.dist ?? 2, a = press.pass(clamp(e.amount ?? 1 - d / 8, 0.15, 1)); phys.suppress = press.unrest(phys.suppress, a); cam.shake = Math.max(cam.shake, 0.33 * a); player.flinch = { t: 0, a, s: rng() < 0.5 ? -1 : 1, up: rng.range(-0.3, 1) }; if (a > 0.2) player.animator?.play?.('flinch', { amount: 0.5 * a }); if (d < 4 && !e.impacted) { const an = player.yaw + rng.range(-1, 1), r = rng.range(1.2, 2.6), x = player.pos.x + Math.sin(an) * r, z = player.pos.z + Math.cos(an) * r; ctx.fx?.dust?.({ pos: new THREE.Vector3(x, heightAt(x, z) + 0.05, z), vel: new THREE.Vector3(0, 1.1, 0), size: 0.5, amount: 0.5 * a }); } });

  const axis = { x: 0, z: 0, sprint: false, scope: false, shoulder: false, jump: false }, touch = (player.touchMove = { x: 0, z: 0, sprint: false });
  player.resetState = () => { const s0 = STARTS[ctx.settings?.start] || FIRST, q0 = s0 === STARTS.ridge ? s0 : ctx.nav?.nearestFree?.(s0.x, s0.z, 10) || s0; START.x = q0.x; START.z = q0.z; START.yaw = s0.yaw; const drop = player.weaponDropped; player.weaponDropped = null; health.reset(); player.controls = true; player.vaulting = null; player.stamina = 1; H.root.visible = true; if (drop) { drop.removeFromParent?.(); }  player.pos.set(START.x, heightAt(START.x, START.z), START.z); player.vel.set(0, 0, 0); player.yaw = START.yaw; player.pitch = START.pitch; player.bodyYaw = START.yaw; player.stance = 'stand'; player.eyeH = T.eye.stand; player.aim = 0; player.fatigue = 0; player.flinch = null; phys.reset(); press.reset(); phys.breath = player.breath; ctl.reset(); cam.reset(); bip = 0; ST.yaw = player.bodyYaw; ST.stance = 'stand'; ST.aim = 0; ST.weapon = player.rifle; player.animator?.teleport?.(ST); };
  player.debugSet = (o) => { // test hook: {x,z,yaw,pitch,stance,fatigue,hr}
    if (o.x != null) player.pos.x = o.x; if (o.z != null) player.pos.z = o.z; player.pos.y = o.y ?? heightAt(player.pos.x, player.pos.z); player.vel.set(0, 0, 0); ctl.vault = player.vaulting = null; ctl.grounded = true; ctl.vy = 0; if (o.health != null) player.health = o.health; if (o.yaw != null) { player.yaw = player.bodyYaw = ctl.bodyYaw = o.yaw; } if (o.pitch != null) player.pitch = o.pitch;
    if (o.stance) { player.stance = ctl.want = o.stance; ctl.lock = 0; ctl.autoKnelt = false; player.eyeH = T.eye[o.stance]; } if (o.fatigue != null) phys.fatigue = o.fatigue; if (o.hr != null) phys.hr = o.hr; ST.yaw = player.bodyYaw; ST.stance = player.stance; player.animator?.teleport?.(ST); cam.reset(); return player;
  };
  let bip = 0; const _t = new THREE.Vector3(), _q = new THREE.Quaternion(); player.resetState();
  player.hands = { lookScale: 1, scopeScale: 1 };

  function update(dt) {
    ctx.combat?.bot?.tick(dt); const I = ctx.input, on = player.controls && !ctx.freeCam && !player.hold?.by, C = ctx.combat; extra?.update(dt);
    // --- look
    if (on) {
      const s = T.lookScale * player.hands.lookScale * (C?.lookScale ?? 1) * (C?.scoped > 0.5 ? player.hands.scopeScale : 1), lim = player.stance === 'prone' ? [-0.62, 0.32] : [-1.05, 0.75];
      let dx = I.dx * s; if (player.stance === 'prone') dx = clamp(dx, -2.4 * dt, 2.4 * dt);
      player.yaw -= dx; player.pitch = clamp(player.pitch - I.dy * s * (player.hands.invert ? -1 : 1), lim[0], lim[1]);
      if (I.hit('KeyC')) ctl.toggleProne(); if (I.hit('KeyX')) ctl.toggleCrouch();
      axis.x = (I.down('KeyD') || I.down('ArrowRight') ? 1 : 0) - (I.down('KeyA') || I.down('ArrowLeft') ? 1 : 0) + touch.x; axis.z = (I.down('KeyW') || I.down('ArrowUp') ? 1 : 0) - (I.down('KeyS') || I.down('ArrowDown') ? 1 : 0) + touch.z;
    } else axis.x = axis.z = 0;
    axis.scope = !!C?.wantAim; axis.light = !!C?.arsenal?.weapon && !C.arsenal.weapon.sniper; axis.jump = on && I.hit('Space'); /* who wants to run runs: the gun comes down at once (not from behind a scope with Shift, that holds the breath) */ const want = on && axis.z > 0.3 && (touch.sprint || I.down('ShiftLeft') || I.down('ShiftRight')) && !(axis.scope && !axis.light && !touch.sprint); if (want && C?.breakOff?.()) axis.scope = false; axis.shoulder = !!C?.shoulder; axis.sprint = want && !axis.scope && !axis.shoulder;
    if (!player.dead) ctl.update(dt, axis); else player.vel.set(0, 0, 0); press.update(dt); health.update(dt);
    player.aiming = axis.scope; player.aim = damp(player.aim, (axis.scope || C?.shoulder) && !C?.arsenal?.swap && !player.vaulting && player.grounded !== false ? 1 : 0, C?.shoulder ? T.shoulder.raise : axis.scope ? 9 : 6, dt);
    const sprinting = player.speed > 4.3 && ctl.sinceRun < 0.2; phys.update(dt, sprinting ? 1 : player.speed > 2.4 ? 0.35 : player.speed > 0.2 ? 0.15 : 0, on && player.aiming && (I.down('ShiftLeft') || I.down('ShiftRight') || !!player.touchHold), player.stance === 'prone' ? 1.6 : player.stance === 'kneel' ? 1.2 : 1); if (health.low > 0.3) phys.suppress = Math.max(phys.suppress, 0.22 * health.low);
    player.fatigue = phys.fatigue; player.heart = phys.hr;
    // --- where the eye is when it is behind the scope (numeric, so the sight never jitters with the animation)
    const ey = player.yaw; player.eyeF = damp(player.eyeF ?? T.eyeF[player.stance], T.eyeF[player.stance], 5, dt);
    const ex = player.pos.x + Math.sin(ey) * player.eyeF - Math.cos(ey) * 0.06, ez = player.pos.z + Math.cos(ey) * player.eyeF + Math.sin(ey) * 0.06;
    const fy = player.stance === 'prone' && ctl.floor(player.pos.x, player.pos.z, player.pos.y) - heightAt(player.pos.x, player.pos.z) < 0.05 ? Math.max(player.pos.y, heightAt(ex, ez) * 0.7 + player.pos.y * 0.3) : player.pos.y; player.eye.set(ex, fy + player.eyeH, ez);
    if (player.flinch) { player.flinch.t += dt; if (player.flinch.t > 0.8) player.flinch = null; }
  }

  function lateUpdate(dt) {
    const s = ST, C = ctx.combat; s.yaw = player.bodyYaw; s.stance = player.stance === 'stand' && player.grounded === false && ctl.air > 0.1 ? 'crouch' : player.stance; s.fatigue = player.fatigue; s.aim = player.aim; s.weaponHold = player.aim > 0.5 ? 'shoulder' : ctl.wallAhead > 0.5 || C?.arsenal?.swap ? 'low' : 'ready';
    if (!C) { player.aimDir.set(Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), Math.cos(player.yaw) * Math.cos(player.pitch)); }
    player.look.set(Math.sin(player.yaw) * Math.cos(player.pitch), Math.sin(player.pitch), Math.cos(player.yaw) * Math.cos(player.pitch)).multiplyScalar(60).add(player.eye);
    // bipod
    const down = player.stance === 'prone' && ctl.lock < 0.35 ? 1 : 0; bip = damp(bip, down, 7, dt); for (const n of ['BipodL', 'BipodR']) { const o = player.nodes[n]; if (!o) continue; const u = o.userData, a = u.deployed ?? 0, f = u.folded ?? -1.5; o.rotation.x = f + (a - f) * bip; }
    if (player.dead && health.rag) { /* physics owns the body */ } else if (player.animator) { player.animator.trigger = player.aim > 0.6; player.animator.update(dt, s); } else fallbackPose(dt);
    H.update?.(dt, { wind: ctx.wind?.vec, vel: player.vel });
    const hide = (!!C?.view?.inScope || (cam.near && !(C?.view?.a > 0.3))) && !ctx.freeCam; if (H.root.visible === hide) H.root.visible = !hide; player.rifle.visible = true; sights(C?.view);
    cam.update(dt);
  }
  // Aiming down the sights: the whole body is moved the last few millimetres so that the rear sight sits exactly in front of the eye, and whatever
  // would be inside the lens (hood, leaves, collar) is cut away by a plane just ahead of it.
  const clip = new THREE.Plane(new THREE.Vector3(0, 0, -1), 1e7), flip = new THREE.Quaternion(0, 1, 0, 0), _w = new THREE.Vector3(), _up = new THREE.Vector3(), _s2 = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion(), _e = new THREE.Euler(); let clipped = null, leafOff = false;
  function sights(v) {
    const a = v && !ctx.freeCam && !player.dead ? smooth(v.a) : 0; if (a <= 0) { clip.constant = 1e7; if (leafOff) leaves(true); return; } const s = player.nodes.socket_sight || player.nodes.socket_scopeEye; if (!s) return; const g = v.gun, root = H.root;
    root.updateWorldMatrix(true, true); s.matrixWorld.decompose(_w, _qa, _s2); player.rifle.getWorldQuaternion(_qa); _qb.copy(v.quat).multiply(flip).multiply(_q.setFromEuler(_e.set(-g.up - 0.16 * g.rl, g.side - 0.10 * g.rl, g.roll + 0.60 * g.rl))); // where the gun should point, with its own jump
    _q.copy(_qa).invert().premultiply(_qb); _qa.identity().slerp(_q, a); _t.set(0, 0, -1).applyQuaternion(v.quat); const back = -Math.min(0.045, g.back * 0.10); _s2.copy(v.eye).addScaledVector(_t, back + 0.13 * g.rl); if (g.rl > 0.001) _s2.addScaledVector(_up.set(0, 1, 0).applyQuaternion(v.quat), -0.035 * g.rl).addScaledVector(_up.set(1, 0, 0).applyQuaternion(v.quat), 0.03 * g.rl); // the stock comes back into the shoulder
    _s2.sub(_w).multiplyScalar(a).add(_w); root.position.sub(_w).applyQuaternion(_qa).add(_s2); root.quaternion.premultiply(_qa); root.updateMatrixWorld(true);
    if (!clipped) { clipped = new Set(); ctx.renderer.localClippingEnabled = true; } for (const m of H.meshes || []) { const t = m.material; if (t && !clipped.has(t)) { clipped.add(t); t.clippingPlanes = [clip]; t.clipShadows = false; t.needsUpdate = true; } }
    if (a > 0.45) { clip.normal.copy(_t); clip.constant = -(_t.dot(v.eye) + 0.15 + 0.17 * g.rl); if (!leafOff) leaves(false); } else { clip.constant = 1e7; if (leafOff) leaves(true); }
  }
  const smooth = (x) => x * x * (3 - 2 * x); function leaves(on) { leafOff = !on; H.root.traverse((o) => { if (o.isMesh && /-leaf|ghillie|antenna|pack|ownhead/i.test(o.name)) { if (!on) { o.userData.mask0 ??= o.layers.mask; o.layers.set(31); } else if (o.userData.mask0 != null) o.layers.mask = o.userData.mask0; } }); }
  player.clipReady = () => sights({ a: 0 });
  function fallbackPose() {
    const rifle = player.rifle, r = H.root, t = groundTilt(player.pos.x, player.pos.z, player.bodyYaw); r.position.copy(player.pos); r.rotation.set(0, player.bodyYaw, 0, 'YXZ'); const b = H.rig.bones; H.rig.resetPose();
    if (player.stance === 'prone') { r.rotation.x = Math.PI / 2 - t.pitch; r.position.y += 0.14; r.position.addScaledVector(_t.set(Math.sin(player.bodyYaw), 0, Math.cos(player.bodyYaw)), -1.1); rifle.position.set(0, 1.66, 0.12); rifle.rotation.set(-Math.PI / 2, 0, 0); }
    else { if (player.stance === 'kneel') { r.position.y -= 0.42; b.thighL.rotation.x = -1.5; b.shinL.rotation.x = 1.5; b.thighR.rotation.x = 0.1; b.shinR.rotation.x = 1.6; } else { const ph = cam.bob, a = clamp(player.speed / 3.2, 0, 1.4) * 0.7; b.thighL.rotation.x = -Math.sin(ph) * a - a * .2; b.thighR.rotation.x = Math.sin(ph) * a - a * .2; b.shinL.rotation.x = Math.max(0, Math.cos(ph)) * a * 1.3; b.shinR.rotation.x = Math.max(0, -Math.cos(ph)) * a * 1.3; b.spine.rotation.x = 0.12 * a; } rifle.position.set(-0.12, 1.36, 0.2); rifle.rotation.set(-player.pitch * player.aim + (1 - player.aim) * 0.6, 0, 0); }
    if (player.speed > 0.8 && player.stance === 'stand') { stepAcc += player.speed / 1.15 * ctx.dt; if (stepAcc > 1) { stepAcc -= 1; ctx.events.emit('footstep', { pos: player.pos.clone(), surface: surfaceAt(player.pos.x, player.pos.z), speed: player.speed, who: 'player', foot: 'L' }); } }
    r.updateMatrixWorld(true); void _q;
  }
  ctx.events.on('player:stance', ({ to }) => { A(to === 'prone' ? 'proneDown' : 'cloth', { pos: player.pos.clone(), gain: 0.6 }); });
  player.onLand = (h) => { if (h > 0.25) { const a = clamp(h / 2.2, 0.15, 1); cam.punch.vy -= 0.5 * a; cam.shake = Math.max(cam.shake, 0.3 * a); ctx.fx?.footPuff?.({ pos: player.pos.clone(), speed: 2 + 4 * a, surface: surfaceAt(player.pos.x, player.pos.z) }); } if (h > T.fallSafe) player.damage({ amount: (h - T.fallSafe) * T.fallHurt, part: 'leg', dir: new THREE.Vector3(0, -1, 0) }); };
  player.onVault = () => { A('vaultGrab', { pos: player.pos.clone() }); A('cloth', { pos: player.pos.clone(), gain: 0.8 }); };
  const timers = []; function setTimeoutSim(t, f) { timers.push({ t, f }); } player.after = setTimeoutSim;
  ctx.events.on('mission:reset', () => { timers.length = 0; player.resetState(); });
  return Object.assign(player, { update: (dt) => { for (let i = timers.length - 1; i >= 0; i--) if ((timers[i].t -= dt) <= 0) timers.splice(i, 1)[0].f(); update(dt); }, lateUpdate, reset: player.resetState, viewQuat, angDiff });
}
