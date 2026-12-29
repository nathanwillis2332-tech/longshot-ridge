// The gun picker: every gun you own as a drawn side view with its ammunition. Tap the Gun button or press Tab; the game holds still while it is open.
import * as THREE from 'three';
import { FONT } from './font.js';
import { onTap } from './tap.js';
import { WEAPONS, GUN_ORDER, GUN_KEYS } from '../core/ammo.js';
const CSS = `
#ui .guns{position:absolute;inset:0;z-index:5;pointer-events:auto;display:none;flex-direction:column;justify-content:safe center;overflow-y:auto;overscroll-behavior:contain;gap:clamp(8px,2.2vh,22px);padding:max(10px,env(safe-area-inset-top)) calc(clamp(14px,4vw,80px) + env(safe-area-inset-right)) max(10px,env(safe-area-inset-bottom)) calc(clamp(14px,4vw,80px) + env(safe-area-inset-left));box-sizing:border-box;background:rgba(12,14,17,.84);color:#f4f6f8;font-family:${FONT};touch-action:pan-y;-webkit-tap-highlight-color:transparent}
#ui .guns.on{display:flex}
#ui .guns h2{margin:0;font-weight:400;font-size:clamp(13px,2.5vh,24px);letter-spacing:.2em;display:flex;justify-content:space-between;align-items:center}
#ui .guns .x{font:inherit;color:inherit;background:none;border:1px solid rgba(244,246,248,.45);border-radius:99px;min-width:44px;min-height:44px;padding:0 1.2em;letter-spacing:.14em;font-size:max(11px,.66em);cursor:pointer}
#ui .guns .grid{display:grid;grid-template-columns:repeat(4,1fr);gap:clamp(6px,1.2vh,14px)}
#ui .guns .g7{position:relative;font:inherit;color:inherit;text-align:left;background:rgba(244,246,248,.055);border:1px solid rgba(244,246,248,.16);border-radius:6px;padding:clamp(7px,1.3vh,14px) clamp(9px,1.1vw,18px);cursor:pointer;min-width:0;display:flex;flex-direction:column;gap:.35em;transition:background .12s,border-color .12s}
#ui .guns .g7.hot{background:rgba(244,246,248,.17);border-color:rgba(244,246,248,.75)}
#ui .guns .g7[aria-current=true]{border-color:#9fd4ff;box-shadow:inset 0 0 0 1px #9fd4ff}
#ui .guns .g7 canvas{position:static;inset:auto;width:100%;height:auto;aspect-ratio:3.1;display:block;opacity:1!important}
#ui .guns .g7 b{font-weight:400;font-size:clamp(11px,1.95vh,18px);letter-spacing:.1em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
#ui .guns .g7 small{font-size:clamp(10.5px,1.55vh,14px);letter-spacing:.05em;color:rgba(244,246,248,.74);line-height:1.25;text-transform:none}
#ui .guns .g7 i{font-style:normal;font-size:clamp(11px,1.75vh,16px);letter-spacing:.08em}
#ui .guns .g7.dry i{color:#ff9a8c}
#ui .guns .g7 u{position:absolute;right:.8em;top:.6em;text-decoration:none;font-size:clamp(10px,1.5vh,14px);opacity:.6}
#ui.touching .guns .g7 u{display:none}
@media (max-width:620px) and (orientation:portrait){#ui .guns .grid{grid-template-columns:repeat(3,1fr);gap:8px}#ui .guns .g7{padding:8px 7px}#ui .guns .g7 b{font-size:11.5px;letter-spacing:.02em}#ui .guns .g7 small{font-size:11px;min-height:2.5em;letter-spacing:0}#ui .guns .g7 i{font-size:12.5px;letter-spacing:.02em}#ui .guns .g7 canvas{aspect-ratio:2.6;object-fit:contain}}
@media (max-width:620px) and (max-height:640px) and (orientation:portrait){#ui .guns .g7 small{display:none}}
@media (max-height:440px){#ui .guns .grid{grid-template-columns:repeat(6,1fr);gap:7px}#ui .guns .g7{padding:7px 8px}#ui .guns .g7 b{letter-spacing:.02em;font-size:11.5px}#ui .guns .g7 small{display:none}#ui .guns .g7 canvas{aspect-ratio:2.5;object-fit:contain}#ui .guns h2{position:sticky;top:0;z-index:2}}
`;
export class GunMenu {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; this.open = false; this.hot = 0; this.mx = 0; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const mk = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x != null) e.textContent = x; return e; };
    const r = (this.el = mk('div', 'guns')), h = mk('h2', '', 'Choose a gun'), x = mk('button', 'x', 'Close'); x.type = 'button'; h.append(x); const grid = mk('div', 'grid'); r.setAttribute('role', 'dialog'); r.setAttribute('aria-label', 'Choose a gun');
    this.cards = GUN_ORDER.map((id, i) => { const b = mk('button', 'g7'); b.type = 'button'; const cv = mk('canvas'); cv.width = 372; cv.height = 120; const am = mk('i'); b.append(cv, mk('b', '', WEAPONS[id].name), mk('small', '', WEAPONS[id].use), am, mk('u', '', GUN_KEYS[i][1])); onTap(b, () => this.open && this.pick(i)); grid.append(b); return { id, b, cv, am }; });
    r.append(h, grid); hud.root.append(r); // the tap that opened the menu ends on top of it: only taps that also began here count
    r.addEventListener('pointerdown', () => { this.armed = true; }, true); r.addEventListener('click', (e) => { if (!this.armed) { e.stopPropagation(); e.preventDefault(); } }, true); onTap(x, () => this.close()); r.addEventListener('click', () => this.close()); for (const n of ['pointerdown', 'pointerup', 'pointermove']) r.addEventListener(n, (e) => e.stopPropagation());
    // with the mouse locked to the game there is no cursor: moving it steps through the guns
    const on = (n, f) => addEventListener(n, (e) => { if (!this.open) return; if (f(e) !== false) { e.stopImmediatePropagation(); e.preventDefault(); } }, { capture: true, passive: false }); const step = (d) => { this.hot = (this.hot + d + this.cards.length) % this.cards.length; ctx.audio?.ui?.('uiTap', 0.6); this.paint(); };
    on('keydown', (e) => { const k = e.code, n = GUN_KEYS.findIndex((q) => q[0] === k || q[0] === k.replace('NumpadSubtract', 'Minus').replace('Numpad', 'Digit')); if (n >= 0 && n < this.cards.length) this.pick(n); else if (k === 'Tab' || k === 'Escape') { if (!e.repeat) this.close(); } else if (k === 'ArrowRight' || k === 'KeyD') step(1); else if (k === 'ArrowLeft' || k === 'KeyA') step(-1); else if (k === 'ArrowDown' || k === 'KeyS' || k === 'ArrowUp' || k === 'KeyW') { const c = Math.max(1, Math.round(this.el.querySelector('.grid').clientWidth / this.cards[0].b.offsetWidth - 0.2)), d = k === 'ArrowDown' || k === 'KeyS' ? c : -c; if (this.hot + d >= 0 && this.hot + d < this.cards.length) step(d); else if (d > 0 && this.hot < this.cards.length - 1) step(this.cards.length - 1 - this.hot); } else if (k === 'Enter' || k === 'NumpadEnter' || k === 'Space') this.pick(this.hot); });
    on('wheel', (e) => step(Math.sign(e.deltaY))); on('mousemove', (e) => { if (!document.pointerLockElement && !ctx.input.locked) return false; this.mx += e.movementX; if (Math.abs(this.mx) > 60) { step(Math.sign(this.mx)); this.mx = 0; } }); on('mousedown', (e) => { if (!document.pointerLockElement) return false; if (e.button === 0) this.pick(this.hot); else this.close(); });
  }
  show() {
    const { ctx } = this; if (this.hud.sum?.open) { this.hud.sum.hide(); return; } if (this.open || this.hud.overlay?.open || ctx.player?.dead) return; this.open = true; this.armed = false; this.hud.touch?.release?.(); if (!this.drawn) { this.drawn = true; try { this.draw(); } catch (e) { console.warn('gun pictures failed', e); } }
    this.hud.root.classList.toggle('touching', !!this.hud.touch?.on); this.hot = Math.max(0, GUN_ORDER.indexOf(this.c.arsenal.heading)); this.mx = 0; ctx.paused = true; ctx.audio?.setPaused?.(true); ctx.audio?.ui?.('uiOpen'); this.el.classList.add('on'); this.el.scrollTop = 0; this.paint();
  }
  close() { if (!this.open) return; this.open = false; const { ctx } = this; this.el.classList.remove('on'); if (!this.hud.overlay?.open) { ctx.paused = false; ctx.audio?.setPaused?.(false); } ctx.input.endFrame(); ctx.input.keys.clear(); ctx.input.buttons.clear(); document.activeElement?.blur?.(); }
  pick(i) { const id = GUN_ORDER[i]; this.ctx.audio?.ui?.('uiPick'); this.close(); this.c.chooseGun(id); }
  paint() { const A = this.c.arsenal; this.cards.forEach((k, i) => { const w = A.own(k.id), n = w.rounds + w.reserve; k.b.classList.toggle('hot', i === this.hot); k.b.classList.toggle('dry', n === 0); k.b.setAttribute('aria-current', String(k.id === A.heading)); k.am.textContent = n ? `${w.rounds} / ${w.reserve}` : 'No ammo'; }); }
  /** One side view per gun, rendered from the real models. */
  draw() {
    const { ctx } = this, r = ctx.renderer, W = 744, H = 240, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }), sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.01, 10), px = new Uint8Array(W * H * 4), box = new THREE.Box3(), c = new THREE.Vector3(), z = new THREE.Vector3();
    sc.overrideMaterial = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'varying vec3 n; void main(){ n = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec3 n; void main(){ vec3 m = normalize(gl_FrontFacing ? n : -n); float k = 0.34 + 0.46 * max(0.0, dot(m, normalize(vec3(-0.25, 0.75, 0.6)))) + 0.22 * pow(max(0.0, m.y), 3.0); gl_FragColor = vec4(vec3(0.95, 0.97, 1.0) * k, 1.0); }' });
    const old = r.getRenderTarget(), col = r.getClearColor(new THREE.Color()), al = r.getClearAlpha(), au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setClearColor(0, 0);
    for (const k of this.cards) {
      const g = ctx.humans?.weapon?.(WEAPONS[k.id].model); if (!g) continue; g.userData.setBipod?.(0); sc.add(g); g.updateMatrixWorld(true); box.setFromObject(g); box.getCenter(c); box.getSize(z); const half = Math.max(z.z / 2 * 1.04, z.y / 2 * 1.06 * W / H, 0.42); cam.left = -half; cam.right = half; cam.top = half * H / W; cam.bottom = -cam.top; cam.position.set(c.x - 3, c.y, c.z); cam.lookAt(c); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      r.setRenderTarget(rt); r.clear(); r.render(sc, cam); r.readRenderTargetPixels(rt, 0, 0, W, H, px); sc.remove(g); k.cv.width = W; k.cv.height = H; const im = new ImageData(W, H); for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); k.cv.getContext('2d').putImageData(im, 0, 0);
    }
    r.setRenderTarget(old); r.setClearColor(col, al); r.shadowMap.autoUpdate = au; rt.dispose(); sc.overrideMaterial.dispose();
  }
}
