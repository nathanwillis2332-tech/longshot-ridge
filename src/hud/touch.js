import * as THREE from 'three';
import { T } from '../combat/tuning.js';
import { clamp, damp } from '../core/noise.js';
// Touch controls. Left: fire and aim on top, the walk stick below (it jumps to wherever the left thumb lands). Right: fire in the middle with reload, jump, crouch, prone, run and grenade around it. Bottom middle: the two guns.
// Buttons that appear behind a scope do nothing for the first 0.35 s; pausing, the gun menu or another app lets go of everything. Near a visible hostile the view turns a little slower.
// Built only on a touch screen (or ?touch=1). Every place is the centre of a button, measured from its nearest screen edges: [x, y] sideways, then [x, y] upright.
const S = (d, x = '') => `<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">${d}${x}</svg>`, dot = (x, y, r = 2.7) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none"/>`;
const ICON = {
  fire: '<svg viewBox="0 0 32 32" fill="currentColor"><g transform="rotate(45 16 16)"><path d="M12.4 13.2C12.4 8 14.2 4.4 16 2.6c1.8 1.8 3.6 5.400 3.600 10.600z"/><path d="M12.100 14.700h7.800v11h-7.800z" opacity=".82"/><path d="M11.300 27h9.400v2.400h-9.400z"/></g></svg>',
  aim: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round"><circle cx="16" cy="16" r="8.500"/><path d="M16 3.500v7M16 21.500v7M3.500 16h7M21.500 16h7"/><circle cx="16" cy="16" r="1.300" fill="currentColor" stroke="none"/></svg>',
  load: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"><path d="M26.500 13A11 11 0 0 0 7 9.500M5.500 19A11 11 0 0 0 25 22.500"/><path d="M7.500 4.500V10H13M24.500 27.500V22H19"/><path d="M13 13.500v5.500M16 13.500v5.500M19 13.500v5.500" stroke-width="2"/></svg>',
  jump: S('<path d="M16 11.500L15 18M15.500 12.500L9.500 9.500M16 12.500L22.500 8.500M15 18L20.500 20.500L18.500 25.500M15 18L10 21L6.500 25.500"/>', dot(17.300, 6.600)),
  crouch: S('<path d="M14 12.500L13 19.500M14.500 13L20 16.500L25 14.500M13 19.500L20 19L20.500 26.500M13 19.500L10.500 26L6.500 26.500"/>', dot(16, 7.800)),
  prone: S('<path d="M22 17.500L12.500 20.500L4 21.500M21.500 18L25 22.500L29 20M13 20.500L8.500 25"/>', dot(25.300, 14)),
  run: S('<path d="M18 11L14.500 18M18 11.500L12 11.500L9 15.500M18 12L21.500 16L25.500 14M14.500 18L20 21L18.500 27M14.500 18L12 23L6 23.500"/>', dot(20.300, 6)),
  nade: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.300" stroke-linecap="round" stroke-linejoin="round"><path d="M9 19.500a7 8 0 0 1 14 0a7 8 0 0 1-14 0z" fill="currentColor" fill-opacity=".3"/><path d="M13.500 11.500V7.500h5v4M18.500 7.500L24.500 10.500L25.500 16.500"/><circle cx="10" cy="7.500" r="2.600"/></svg>',
};
const CSS = `
#ui .tc{position:absolute;inset:0;pointer-events:auto;touch-action:none;-webkit-tap-highlight-color:transparent;-webkit-touch-callout:none;--u:0px}
#ui .tc b{position:absolute;display:flex;align-items:center;justify-content:center;border-radius:50%;box-sizing:border-box;border:1.500px solid rgba(255,255,255,.42);background:rgba(12,14,18,.36);color:rgba(255,255,255,.95);font-weight:400;font-size:12px;letter-spacing:.06em;width:var(--s);height:var(--s);margin:calc(var(--s) / -2);touch-action:none}
#ui .tc b svg{width:64%;height:64%;pointer-events:none;filter:drop-shadow(0 0 2px rgba(0,0,0,.5))}
#ui .tc b.r{right:calc(var(--x) + env(safe-area-inset-right))}#ui .tc b.l{left:calc(var(--x) + env(safe-area-inset-left))}
#ui .tc b.d{bottom:calc(var(--y) + env(safe-area-inset-bottom))}#ui .tc b.t{top:calc(var(--y) + env(safe-area-inset-top))}
#ui .tc b.big{border-color:rgba(255,255,255,.72)}#ui .tc b.sign{font-size:24px}#ui .tc b.on{background:rgba(255,255,255,.36)}#ui .tc b.sel{color:#ffc24d;border-color:rgba(255,194,77,.8)}
#ui .tc b em{position:absolute;right:-1px;bottom:-1px;min-width:17px;height:17px;border-radius:9px;background:rgba(12,14,18,.8);font-style:normal;font-size:11px;line-height:17px;text-align:center;letter-spacing:0}
#ui .tc .pad{position:absolute;width:112px;height:112px;margin:-56px;border-radius:50%;border:1.500px solid rgba(255,255,255,.34);background:rgba(12,14,18,.16);display:none}#ui .tc .pad i{position:absolute;left:50%;top:50%;width:46px;height:46px;margin:-23px;border-radius:50%;background:rgba(255,255,255,.34)}
#ui .tc .slots{position:absolute;left:50%;transform:translateX(-50%);bottom:calc(max(10px,3.050vh) + 26px + env(safe-area-inset-bottom)*.6);display:flex;gap:6px}
#ui .tc .slot{position:relative;width:104px;height:44px;box-sizing:border-box;border:1.500px solid rgba(255,255,255,.30);border-radius:4px;background:rgba(12,14,18,.40);color:rgba(255,255,255,.92);touch-action:none}
#ui .tc .slot canvas{position:absolute;inset:auto;left:6px;top:3px;width:90px;height:26px;object-fit:contain;opacity:.9;pointer-events:none}
#ui .tc .slot span{position:absolute;left:7px;bottom:3px;font-size:11.500px;line-height:1;letter-spacing:.04em}#ui .tc .slot span u{text-decoration:none;opacity:.68}
#ui .tc .slot.now{border-color:#ffc24d;background:rgba(12,14,18,.54)}#ui .tc .slot.dry span{color:#ff9d86}
#ui .tc .tab{position:absolute;bottom:calc(100% + 5px);height:30px;box-sizing:border-box;display:grid;place-items:center;padding:0 11px;border-radius:4px;background:rgba(12,14,18,.44);font-size:11.500px;letter-spacing:.06em;color:rgba(255,255,255,.94);touch-action:none}#ui .tc .tab::before{content:'';position:absolute;inset:-13px -3px -3px}#ui .tc .tab.a{left:0;min-width:64px}#ui .tc .tab.g{right:0;min-width:64px}
#ui.touchui .gun{display:none}#ui.touchui .prompt{bottom:calc(max(10px,3.050vh) + 122px + env(safe-area-inset-bottom)*.6);left:50%;right:auto;transform:translateX(-50%);padding:14px 22px;border-radius:99px;background:rgba(12,14,18,.5)}
@media (orientation:portrait){#ui .tc b{--x:var(--px,var(--lx));--y:var(--py,var(--ly))}#ui .tc b.t.v{top:auto;bottom:calc(var(--y) + env(safe-area-inset-bottom))}}
@media (orientation:landscape){#ui .tc b{--x:var(--lx);--y:var(--ly)}}
@media (orientation:portrait) and (max-height:700px){#ui .tc b[data-k=Raise]{--px:41px!important;--py:356px!important}#ui .tc b[data-k=Lower]{--px:105px!important;--py:356px!important}}
#ui.downed .tc{opacity:0;pointer-events:none}#ui.downed .tc *{pointer-events:none!important}
`.replace(/(\.\d)00/g, '$1');
const _f = new THREE.Vector3(), _v = new THREE.Vector3(), _q = new THREE.Quaternion();
export class Touch {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; this.on = ctx.params.get('touch') === '1' || (matchMedia('(pointer:coarse)').matches && 'ontouchstart' in window); if (!this.on) return;
    const el = (t, c, p) => { const e = document.createElement(t); if (c) e.className = c; p?.append(e); return e; }; el('style', '', document.head).textContent = CSS; hud.root.classList.add('touchui'); const root = (this.el = el('div', 'tc', hud.root));
    this.pad = el('div', 'pad', root); this.nub = el('i', '', this.pad); const I = ctx.input, P = ctx.player, M = P.touchMove, tap = (k) => () => I.pressed.add(k), hold = (k) => [() => { I.pressed.add(k); I.keys.add(k); }, () => I.keys.delete(k)]; this.B = {}; this.btns = []; this.slow = this.want = 1; this.at = 0; const lets = [];
    const turn = (dx, dy, g) => { dx *= g * this.slow; dy *= g * this.slow; if (this.near) { const p = this._pull(dx, dy); dx += p.x; dy += p.y; } I.dx += dx; I.dy += dy; };
    const press = (e, down, up) => { let id = null; e.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); if (id != null || e.inert_ > ctx.time) return; id = ev.pointerId; try { e.setPointerCapture(id); } catch {} e.classList.add('on'); down?.(); }); const end = (ev) => { ev.stopPropagation(); if (ev.pointerId !== id) return; id = null; e.classList.remove('on'); up?.(); }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) e.addEventListener(n, end); e.addEventListener('pointermove', (ev) => ev.stopPropagation()); e.letgo = () => { if (id == null) return; id = null; e.classList.remove('on'); if (down) up?.(); }; lets.push(e.letgo); };
    // name, face, size, edges ('r d' = from right and bottom), place sideways, place upright, down, up, shown: 'in' behind the scope only, 'out' everywhere else
    const b = (k, face, size, cls, land, port, down, up, scope = '') => { const e = el('b', cls, root); if (ICON[face]) e.innerHTML = ICON[face]; else e.textContent = face; e.dataset.k = k; e.dataset.scope = scope; e.setAttribute('aria-label', k); const s = e.style; s.setProperty('--s', size + 'px'); s.setProperty('--lx', land[0] + 'px'); s.setProperty('--ly', land[1] + 'px'); s.setProperty('--px', port[0] + 'px'); s.setProperty('--py', port[1] + 'px'); press(e, down, up); this.B[k] = e; this.btns.push(e); return e; };
    // a thumb on Fire keeps steering: hold and drag to sweep the gun while it shoots
    const steer = (e) => { let id = null, x = 0, y = 0, free = false; e.addEventListener('pointerdown', (ev) => { if (id != null) return; id = ev.pointerId; x = ev.clientX; y = ev.clientY; free = false; }); e.addEventListener('pointermove', (ev) => { if (ev.pointerId !== id) return; const dx = ev.clientX - x, dy = ev.clientY - y; if (!free && Math.hypot(dx, dy) < 5) return; if (free) { turn(dx, dy, combat.view.inScope ? 1.7 : 3); } free = true; x = ev.clientX; y = ev.clientY; }); const end = (ev) => { if (ev.pointerId === id) id = null; }; e.addEventListener('pointerup', end); e.addEventListener('pointercancel', end); };
    const held = new Set(), pull = (id) => [() => { held.add(id); this.run = false; I.clicked.add(0); I.buttons.add(0); }, () => { held.delete(id); if (!held.size) I.buttons.delete(0); }], fl = pull('l'), fr = pull('r'), U = 88; // U: upright, the right hand cluster sits this much higher, above the guns
    steer(b('Fire left', 'fire', 76, 'l t v big', [56, 104], [56, 306], fl[0], fl[1])); b('Aim', 'aim', 56, 'l t v', [136, 100], [136, 312], () => { this.run = false; combat.toggleScope(); });
    steer(b('Fire', 'fire', 70, 'r d big', [105, 140], [105, 140 + U], fr[0], fr[1])); b('Reload', 'load', 50, 'r d', [170, 140], [170, 140 + U], tap('KeyR')); b('Jump', 'jump', 54, 'r d', [105, 208], [105, 208 + U], tap('Space'), null, 'out');
    b('Crouch', 'crouch', 54, 'r d', [109, 72], [109, 72 + U], tap('KeyX')); b('Prone', 'prone', 56, 'r d', [39, 144], [39, 144 + U], tap('KeyC'));
    b('Run', 'run', 46, 'r d', [43, 87], [43, 87 + U], () => { this.run = !this.run; }, null, 'out'); b('Grenade', 'nade', 48, 'r d', [43, 34], [43, 34 + U], () => combat.grenadier.start(), () => combat.grenadier.release(), 'out'); this.gn = el('em', '', this.B.Grenade);
    b('Hold breath', 'Hold', 50, 'r d', [43, 84], [43, 84 + U], () => { P.touchHold = true; }, () => { P.touchHold = false; }, 'in'); b('Zoom out', '\u2212', 52, 'r d sign', [105, 208], [105, 208 + U], () => combat.zoomBy(-1), null, 'in'); b('Zoom in', '+', 52, 'r d sign', [41, 208], [41, 208 + U], () => combat.zoomBy(1), null, 'in');
    const up = hold('KeyE'), dn = hold('KeyQ'); this.dial = [b('Raise', 'Up', 48, 'r d', [170, 208], [170, 208 + U], up[0], up[1], 'in'), b('Lower', 'Down', 48, 'r d', [170, 72], [170, 72 + U], dn[0], dn[1], 'in')];
    b('Pause', 'II', 44, 'r t', [38, 36], [38, 36], null, () => hud.overlay.show(true)); hud.pr.addEventListener('pointerdown', (e) => { e.stopPropagation(); I.pressed.add('KeyE'); });
    // --- the two guns, the fire mode and the way to all seven
    const row = el('div', 'slots', root); this.slots = [0, 1].map((i) => { const e = el('div', 'slot', row); e.dataset.k = 'Gun ' + (i + 1); const cv = el('canvas', '', e), t = el('span', '', e); press(e, null, () => { const id = this.pair()[i]; if (!id) return; if (id === combat.arsenal.heading) hud.guns.show(); else combat.chooseGun(id); }); return { e, cv, t, id: '', key: '' }; });
    this.mode = el('div', 'tab a', row); this.mode.dataset.k = 'Mode'; press(this.mode, tap('KeyB')); const all = el('div', 'tab g', row); all.textContent = 'All guns'; all.dataset.k = 'All guns'; press(all, null, () => hud.guns.show());
    // --- walking and looking
    let move = null, look = null, lx = 0, ly = 0, mx = 0, my = 0; this.push = false;
    root.addEventListener('pointerdown', (e) => { e.preventDefault(); if (move == null && e.clientX < innerWidth * 0.46 && e.clientY > innerHeight * 0.25) { move = e.pointerId; mx = e.clientX; my = e.clientY; this.walking = true; this.pad.style.cssText = `display:block;opacity:1;left:${mx}px;top:${my}px`; this.nub.style.transform = ''; } else if (look == null) { look = e.pointerId; lx = e.clientX; ly = e.clientY; } try { root.setPointerCapture(e.pointerId); } catch {} });
    root.addEventListener('pointermove', (e) => { if (e.pointerId === move) { let x = (e.clientX - mx) / 46, y = (e.clientY - my) / 46; const l = Math.hypot(x, y), k = l > 1 ? 1 / l : 1; M.x = x * k; M.z = -y * k; this.push = l > 1.7 && y < 0; if (y > 0.4) this.run = false; this.nub.style.transform = `translate(${x * k * 40}px,${y * k * 40}px)`; } else if (e.pointerId === look) { turn(e.clientX - lx, e.clientY - ly, combat.view.inScope ? 1.5 : 2.4); lx = e.clientX; ly = e.clientY; } });
    const stop = () => { move = null; M.x = M.z = 0; this.push = this.walking = false; this.rest(); this.nub.style.transform = ''; }, end = (e) => { if (e.pointerId === move) stop(); else if (e.pointerId === look) look = null; }; for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) root.addEventListener(n, end);
    this.release = () => { for (const f of lets) f(); stop(); look = null; this.run = false; M.sprint = false; P.touchHold = false; };
  }
  /** Long gun and rifle; a third gun in the hands takes the second place. */
  pair() { const A = this.c.arsenal, h = A.heading, a = A.slots[0]?.id, b = A.slots[1]?.id; return h === a || h === b || !h ? [a, b] : [a || b, h]; }
  /** Where the stick waits, lower left. */
  rest() { const v = (this.o = innerHeight > innerWidth); this.pad.style.cssText = `display:block;opacity:.8;left:calc(${v ? 88 : 98}px + env(safe-area-inset-left));top:auto;bottom:calc(${v ? 172 : 96}px + env(safe-area-inset-bottom))`; }
  /** While the finger moves, a small part of the movement (at most an eighth) bends toward the hostile near the crosshair. A resting finger gets nothing, so the aim never moves by itself. */
  _pull(dx, dy) {
    const o = (this._o ||= { x: 0, y: 0 }), e = this.near, P = this.ctx.player, c = this.c, cam = this.ctx.camera, m = Math.hypot(dx, dy) * 0.125; o.x = o.y = 0; if (!e?.alive || m < 1e-4) return o; _v.copy(e.pos); _v.y += e.seat ? 0.42 : 1.15; _v.sub(cam.position).applyQuaternion(_q.copy(cam.quaternion).invert()); if (_v.z > -0.5) return o;
    const s = T.lookScale * P.hands.lookScale * c.lookScale * (c.scoped > 0.5 ? P.hands.scopeScale : 1), ax = Math.atan2(_v.x, -_v.z) / s, ay = -Math.atan2(_v.y, -_v.z) / s, l = Math.hypot(ax, ay), k = Math.min(m, l * 0.25) / Math.max(l, 1e-6); if (ax * dx + ay * dy < 0) return o; /* leaving on purpose */ o.x = ax * k; o.y = ay * k; return o;
  }
  /** Gentle help for thumbs: the view turns a little slower while a visible hostile is near the crosshair. */
  _assist(dt) {
    if ((this.at -= dt) > 0) return; this.at = 0.09; const { ctx, c } = this, P = ctx.player, v = c.view; this.want = 1; this.near = null; if (ctx.settings.aimHelp === false || P.dead) return; const cam = ctx.camera, half = cam.fov * Math.PI / 360, lim = v.inScope ? half * 0.16 : v.a > 0.5 ? half * 0.2 : 0.045; _f.set(0, 0, -1).applyQuaternion(cam.quaternion);
    for (const e of ctx.enemies?.list || []) { if (!e.alive) continue; _v.copy(e.pos); _v.y += e.seat ? 0.42 : 1.15; _v.sub(cam.position); const L = _v.length(); if (L > (v.inScope ? 1000 : 140) || L < 1) continue; const a = Math.acos(clamp(_v.dot(_f) / L, -1, 1)); if (a > lim + 0.35 / L) continue; if (!ctx.solids?.clear(P.eye, _v.add(cam.position))) continue; this.want = v.inScope || v.a > 0.5 ? 0.55 : 0.65; this.near = e; return; }
  }
  update(dt) {
    if (!this.on) return; this._assist(dt); this.slow = damp(this.slow, this.want, 12, dt); const { c, ctx, hud } = this, P = ctx.player, M = P.touchMove, A = c.arsenal, o = innerHeight > innerWidth; if (o !== this.o) { this.o = o; if (!this.walking) this.rest(); }
    const s = !!c.wantAim && !!c.weapon?.sniper, h = !!c.help?.on; /* what the player asked for: a reload does not shuffle the buttons */ if (s !== this.s || h !== this.h) { const first = this.s === undefined; this.s = s; this.h = h; for (const b of this.btns) if (b.dataset.scope) { const on = s === (b.dataset.scope === 'in') && !(h && this.dial.includes(b)); if (on !== b.shown) { b.shown = on; b.style.display = on ? 'flex' : 'none'; if (!on) b.letgo(); else if (!first) b.inert_ = ctx.time + 0.35; } } }
    if (this.run && (c.wantAim || P.dead)) this.run = false; if (this.run && !this.walking) { M.z = 1; M.x = 0; this.auto = true; } else if (this.auto) { this.auto = false; if (!this.walking) M.z = 0; } M.sprint = this.push || (!!this.run && M.z > 0.2);
    const cls = (e, k, v) => { if (e['_' + k] !== v) { e['_' + k] = v; e.classList.toggle(k, v); } }, W = P.controller?.want; cls(this.B.Run, 'sel', !!this.run); cls(this.B.Crouch, 'sel', W === 'crouch'); cls(this.B.Prone, 'sel', W === 'prone'); cls(this.B.Aim, 'sel', !!c.wantAim);
    if (A.grenades !== this.g) { this.g = A.grenades; this.gn.textContent = this.g; }
    const G = hud.guns; if (G && !G.drawn) { G.drawn = true; try { G.draw(); } catch (e) { console.warn('gun pictures failed', e); } }
    this.pair().forEach((id, i) => { const S = this.slots[i], w = id && A.own(id), key = w ? `${id}|${w.rounds}|${w.reserve}|${id === A.heading}` : ''; if (key === S.key) return; S.key = key; S.e.style.visibility = w ? '' : 'hidden'; if (!w) return; if (id !== S.id) { S.id = id; const src = G?.cards.find((k) => k.id === id)?.cv; if (src) { S.cv.width = src.width; S.cv.height = src.height; S.cv.getContext('2d').drawImage(src, 0, 0); } S.e.setAttribute('aria-label', w.def.name); } S.t.innerHTML = `${w.rounds} <u>/ ${w.reserve}</u>`; cls(S.e, 'now', id === A.heading); cls(S.e, 'dry', w.rounds + w.reserve === 0); });
    const w = c.weapon, md = w ? (w.modes.length > 1 ? w.mode : w.def.name) : ''; if (md !== this.md) { this.md = md; this.mode.textContent = md; }
  }
}
