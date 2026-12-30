// Everything flat on the glass: the counter, reticle, eyepiece shadow, start/pause sheet and touch controls.
import * as THREE from 'three';
import { loadFont, FONT } from './font.js';
import { drawReticle, drawReadouts, drawLead, drawDrops, hashStep } from './reticle.js';
import { Overlay } from './overlay.js';
import { GunMenu } from './gunmenu.js';
import { Touch } from './touch.js';
import { Compass, bearing, compassWord } from './compass.js';
import { Marks } from './marks.js';
import { Guide } from './guide.js';
import { Last } from './last.js';
import { ScoreHud } from './score.js';
import { HOSTILES } from '../world/layout.js';
import { T } from '../combat/tuning.js';
import { PressureEdge } from '../player/pressure.js';
import { clamp, smoothstep } from '../core/noise.js';
import { mode, SAVE } from '../core/mode.js';
const CSS = `
#ui{position:fixed;inset:0;pointer-events:none;font-family:${FONT};text-transform:uppercase;overflow:hidden}
#ui canvas,#ui .eb{position:absolute;inset:0;width:100%;height:100%}
#ui .eb{display:none}
#ui .hp{position:absolute;left:calc(clamp(20px,3.4vw,64px) + env(safe-area-inset-left));bottom:calc(max(10px,3.05vh) + .62*max(11.5px,1.98vh)*.5 + env(safe-area-inset-bottom)*.6);width:clamp(104px,12.6vw,230px);height:max(2px,.29vh);background:rgba(255,251,243,.24);box-shadow:0 0 .5em rgba(42,28,14,.42);transition:opacity .3s}
#ui .hp i,#ui .hp b{position:absolute;left:0;top:0;bottom:0;width:100%;transform-origin:0 50%;background:rgba(255,251,243,.92)}
#ui .hp b{background:rgba(255,251,243,.46)}
#ui .hp.low i{background:rgb(190,92,78)}
#ui .prompt{position:absolute;left:0;right:0;bottom:calc(max(10px,3.05vh) + 4.6vh + env(safe-area-inset-bottom)*.6);text-align:center;font-size:max(11.5px,1.78vh);line-height:1;letter-spacing:.17em;white-space:pre;color:rgba(255,251,243,.92);text-shadow:0 0 .35em rgba(42,28,14,.62),0 .06em .14em rgba(30,18,8,.6);opacity:0;transition:opacity .18s}
#ui .dot{position:absolute;left:50%;top:50%;width:3px;height:3px;margin:-1.5px;border-radius:50%;background:rgba(255,252,246,.95);box-shadow:0 0 0 1px rgba(20,14,9,.5),0 0 4px rgba(20,14,9,.4);opacity:0}
#ui .dot.red{width:4px;height:4px;margin:-2px;background:rgb(255,64,44);box-shadow:0 0 5px 1px rgba(255,60,40,.55)}
#ui .hurt,#ui .smear{position:absolute;inset:0;display:none}
#ui .fade{position:absolute;inset:0;background:#070605;opacity:0;display:none}
#ui .end{position:absolute;left:0;right:0;top:50%;text-align:center;font-size:max(13px,2.3vh);letter-spacing:.34em;text-indent:.34em;color:rgba(255,251,243,.92);opacity:0}
#ui .gun{position:absolute;right:calc(clamp(20px,3.4vw,64px) + env(safe-area-inset-right));bottom:calc(max(10px,3.05vh) + env(safe-area-inset-bottom)*.6);text-align:right;font-size:max(11px,1.72vh);line-height:1;letter-spacing:.15em;white-space:pre;color:rgba(255,251,243,.9);text-shadow:0 0 .35em rgba(42,28,14,.62),0 .06em .14em rgba(30,18,8,.6);transition:opacity .3s}
#ui .gun span{opacity:.82;margin-right:1.5em}#ui .gun em{font-style:normal;opacity:.8;margin-left:.1em}#ui .gun i{font-style:normal;margin-left:1.5em;opacity:.85}#ui .gun .g{display:inline-block;width:.42em;height:.62em;border-radius:45%;background:currentColor;margin-left:.34em;vertical-align:.02em;opacity:.9}
#ui .count{position:absolute;left:0;right:0;bottom:calc(max(10px,3.05vh) + env(safe-area-inset-bottom)*.6);text-align:center;font-size:max(11.5px,1.98vh);line-height:1;letter-spacing:.185em;text-indent:.185em;color:rgba(255,251,243,.9);text-shadow:0 0 .35em rgba(42,28,14,.62),0 .06em .14em rgba(30,18,8,.6),0 0 1.4em rgba(42,28,14,.32);transition:opacity .16s linear}
#ui .gun.dry{color:rgb(255,170,152)}
#ui .why{position:absolute;left:0;right:0;top:calc(50% + 2.6em);text-align:center;font-size:max(12px,1.8vh);letter-spacing:.1em;text-transform:none;color:rgba(255,251,243,.8);opacity:0}
#ui .pow{position:absolute;left:50%;top:calc(50% + 26px);width:64px;height:2px;margin-left:-32px;background:rgba(255,251,243,.28);box-shadow:0 0 3px rgba(20,14,8,.5);opacity:0}#ui .pow i{position:absolute;inset:0;background:rgba(255,251,243,.95);transform-origin:0 50%}#ui .pow.hot i{background:rgb(255,120,98)}
@media (orientation:portrait){#ui .count{letter-spacing:.12em;text-indent:.12em}#ui .hp{bottom:calc(max(10px,3.05vh) + 26px + env(safe-area-inset-bottom)*.6)}#ui .gun{bottom:calc(max(10px,3.05vh) + 22px + env(safe-area-inset-bottom)*.6)}#ui .prompt{bottom:calc(max(10px,3.05vh) + 52px + env(safe-area-inset-bottom)*.6)}#ui.touchui .hp{bottom:calc(max(10px,3.05vh) + .62*max(11.5px,1.98vh)*.5 + env(safe-area-inset-bottom)*.6);width:78px}}
`;
const _w = new THREE.Vector3(), _p = new THREE.Vector3();
export class Hud {
  constructor(ctx, combat) {
    this.ctx = ctx; this.c = combat; this.root = document.getElementById('ui') || document.body.appendChild(Object.assign(document.createElement('div'), { id: 'ui' }));
    const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
    this.eb = this.root.appendChild(Object.assign(document.createElement('div'), { className: 'eb' })); this.cv = this.root.appendChild(document.createElement('canvas')); this.cv.className = 'ret'; this.g = this.cv.getContext('2d'); this.cv.style.display = 'none';
    const mk = (c, p = this.root, t = 'div') => p.appendChild(Object.assign(document.createElement(t), { className: c })); this.edge = new PressureEdge(this.root); this.smear = mk('smear'); this.hurt = mk('hurt'); this.dot = mk('dot'); this.hp = mk('hp'); this.hpB = mk('', this.hp, 'b'); this.hpI = mk('', this.hp, 'i'); this.pr = mk('prompt'); this.gun = mk('gun'); this.below = mode.hudBelow?.(ctx, this); this.fadeEl = mk('fade'); this.end = mk('end'); this.end.textContent = mode.texts.killed; this.why = mk('why'); this.pow = mk('pow'); this.powI = mk('', this.pow, 'i'); this.hv = 1; this.ht = 1; this.el = mk('count'); this.sig = ''; this.pending = null; this.fade = 0; this.wind = null; this.checkT = -1;
    this.most = mode.rules.hostiles ?? HOSTILES; this.total = () => (mode.rules.hostiles == null && ctx.enemies?.list?.length) || this.most; this.set(ctx.enemies?.remaining ?? this.most, true);
    ctx.events.on('enemies:remaining', (e) => this.set(e?.n ?? ctx.enemies?.remaining ?? 0)); ctx.events.on('mission:clear', () => this.set(0, !!mode.hudParts)); mode.hudEvents?.(ctx, combat, this); ctx.events.on('resize', () => { this.sig = ''; });
    this.ready = loadFont().then(() => { this.sig = ''; });
    this.marks = new Marks(ctx, combat, this); this.compass = new Compass(ctx, combat, this); this.touch = new Touch(ctx, combat, this); this.guide = new Guide(ctx, combat, this); this.last = new Last(ctx, combat, this); this.sum = new mode.Summary(ctx, combat, this); this.guns = new GunMenu(ctx, combat, this); if (!mode.ownScore) this.score = new ScoreHud(ctx, combat, this); this.extra = mode.hudParts?.(ctx, combat, this); /* cards and numbers only this mode has */ this.overlay = new Overlay(ctx, combat, this);
  }
  /** The line at the foot of the screen. */
  label(n) { return mode.texts.label(this.ctx, n); }
  set(n, now) { if (n === this.n && !now) return; const was = this.n; this.n = n; if (now) { this.el.textContent = this.label(n); this.el.style.opacity = 1; this.pending = null; } else { this.pending = this.label(n); this.fade = 0.16; this.el.style.opacity = 0; } if (n <= 0 && was > 0 && !this.c.cleared) { this.c.cleared = true; } }
  reset() { this.set(this.ctx.enemies?.remaining ?? (mode.rules.hostiles ?? this.ctx.enemies?.list?.length ?? HOSTILES), true); this.checkT = 0.4; this.hv = this.ht = 1; this.htT = 0; for (const m of [this.marks, this.compass, this.guide, this.sum]) m?.reset(); }
  /** wave: which one to begin with, in a mode that has waves; none = the first. */
  restart(wave) { // soft reset; if a module did not come back to its starting state, reload the page with the same settings
    const E = this.ctx.enemies; this.ctx.events.emit('mission:reset', { wave }); this.set(mode.rules.hostiles == null ? E?.list?.length || HOSTILES : E?.remaining ?? 0, true); if (mode.hudParts) { this.checkT = 0; this._verify(); } else this.checkT = 0.35;
  }
  _verify() {
    const E = this.ctx.enemies, K = this.ctx.trucks, badE = mode.badStart ? mode.badStart(E) : E?.list?.length && ((E.remaining ?? E.list.length) !== E.list.length || E.list.some((e) => e.alive === false)), badT = K?.list?.some?.((t) => ['burning', 'wreck', 'disabled'].includes(t.state));
    if (badE || badT) { console.warn('soft reset incomplete, reloading', { badE, badT }); if (this.ctx.params.get('auto') === '0') { this.ctx.errors.push('soft reset incomplete'); return; } try { sessionStorage.setItem(SAVE + 'again', '1'); this.ctx.waves?.keep(); } catch {} location.reload(); }
  }
  _css(el, k, v) { const c = (el._c ||= {}); if (c[k] !== v) { c[k] = v; el.style[k] = v; } }
  /** Weapon, rounds and grenades, bottom right. */
  _gun(c, hide) {
    const w = c.weapon, A = c.arsenal; if (!w) return; const mode = w.modes.length > 1 && (c.modeT > 0 || w.mode !== w.modes[0]) ? '  ' + w.mode : '', key = `${w.def.name}${mode}|${w.rounds}|${w.reserve}|${A.grenades}`;
    if (key !== this.gkey) { this.gkey = key; const e = this.gun; e.textContent = ''; const add = (t, x) => { const o = document.createElement(t); o.textContent = x; e.appendChild(o); return o; }; add('span', w.def.name + mode); e.appendChild(document.createTextNode(String(w.rounds))); add('em', ' / ' + w.reserve); if (A.grenades > 0) { add('i', ''); for (let k = 0; k < A.grenades; k++) add('u', '').className = 'g'; } }
    const dry = w.rounds === 0; if (dry !== this.dry) { this.dry = dry; this.gun.classList.toggle('dry', dry); } this._css(this.gun, 'opacity', hide ? '0' : '1');
  }
  /** Health line, blows, prompt, aiming dot and the end of the road. */
  _body(dt, hide, W, H) {
    const { ctx, c } = this, P = ctx.player, S = P.healthSys, css = this._css, h = clamp((P.health ?? 100) / (P.healthSys?.max || 100)), v = c.view; if (!S) return;
    this.hv += (h - this.hv) * (1 - Math.exp(-(h < this.hv ? 16 : 5) * dt)); if (h < this.ht - 0.002) { if (this.lastH !== h) this.htT = 0.55; if ((this.htT -= dt) <= 0) this.ht = Math.max(h, this.ht - Math.max(0.12, (this.ht - h) * 2.2) * dt); } else this.ht = Math.max(h, this.hv); this.lastH = h;
    css(this.hpI, 'transform', `scaleX(${this.hv.toFixed(4)})`); css(this.hpB, 'transform', `scaleX(${Math.max(this.ht, this.hv).toFixed(4)})`); const low = h < 0.3; if (low !== this.isLow) { this.isLow = low; this.hp.classList.toggle('low', low); } css(this.hp, 'opacity', hide || P.dead?.t > 0.8 ? '0' : '1');
    const red0 = ctx.settings.blood ? '58,5,4' : '14,11,9';
    // a blow: dark smear from the side it came from, edges close in, colour drains
    let e = 0, bx = 0, by = 0, bk = 0; for (const x of S.hits) { const k = x.k * (x.t < 0.05 ? x.t / 0.05 : Math.exp(-(x.t - 0.05) / 0.5)); e += k; if (k > bk) { bk = k; bx = Math.sin(x.a); by = -Math.cos(x.a); } } e = Math.min(1.2, e) * (hide ? 0 : 1); const lo = hide ? 0 : S.low, D = Math.max(e * 0.75, lo * 0.42), g = hide ? 0 : clamp(Math.max(P.dead ? 0 : S.dull * 0.75, lo * 0.55, P.dead ? smoothstep(0, 1.8, P.dead.t) : 0));
    css(this.hurt, 'display', D > 0.01 ? 'block' : 'none'); if (D > 0.01) css(this.hurt, 'background', `radial-gradient(ellipse 72% 76% at 50% 50%,rgba(${red0},0) ${(62 - 30 * Math.min(1, D)).toFixed(1)}%,rgba(${red0},${(0.82 * Math.min(1, D)).toFixed(3)}) 100%)`);
    const sm = Math.min(1, bk) * (hide ? 0 : 1); css(this.smear, 'display', sm > 0.02 ? 'block' : 'none'); if (sm > 0.02) { const x = 50 + bx * 62, y = 50 + by * 62, px = -by, py = bx, B = (k, a, rx, ry) => `radial-gradient(ellipse ${rx}% ${ry}% at ${(x + px * k).toFixed(1)}% ${(y + py * k).toFixed(1)}%,rgba(${red0},${(a * sm).toFixed(3)}) 18%,rgba(${red0},${(a * sm * 0.45).toFixed(3)}) 52%,rgba(${red0},0) 100%)`; css(this.smear, 'background', [B(0, 0.86, 46, 52), B(24, 0.5, 34, 40), B(-26, 0.5, 38, 34)].join(',')); }
    const cf = g > 0.02 ? `grayscale(${(0.85 * g).toFixed(2)}) contrast(${(1 - 0.12 * g).toFixed(2)}) brightness(${(1 - 0.10 * g).toFixed(2)})` : ''; if (cf !== this.cf) { this.cf = cf; ctx.canvas.style.filter = cf; }   // colour drains from the picture itself
    // the dot is honest: it sits where the round will go, and only while the rifle is up
    const dk = hide || v.inScope || P.dead ? 0 : smoothstep(0.55, 0.95, v.shoulder) * (1 - smoothstep(0.02, 0.2, v.k)) * (1 - 0.7 * c.recoil.eyebox); css(this.dot, 'opacity', (hide || P.dead ? 0 : v.a > 0.85 && c.weapon?.def.optic === 'dot' ? (v.gun.rl > 0.08 ? 0 : 0.95) : v.a > 0.05 ? 0 : dk).toFixed(2)); css(this.dot, 'transform', v.a > 0.5 ? `translate(${(v.gun.side * -90).toFixed(1)}px,${(v.gun.up * -160).toFixed(1)}px)` : '');
    const it = c.interact?.text, near = it && !v.inScope && !v.ads && !hide ? (this.touch.on ? '' : 'E  ') + it : ''; const gr = c.grenadier, pin = !hide && gr?.state === 'pin'; css(this.pow, 'opacity', pin ? '1' : '0'); if (pin) { css(this.dot, 'opacity', '0.9'); css(this.powI, 'transform', `scaleX(${smoothstep(0, 1, clamp(gr.hold / T.frag.full)).toFixed(3)})`); const hot = gr.hold > T.frag.cook + 1.2; if (hot !== this.hot) { this.hot = hot; this.pow.classList.toggle('hot', hot); } } this._gun(c, hide || !!P.dead);
    const red = !hide && v.a > 0.85 && c.weapon?.def.optic === 'dot' ? 1 : 0; if (red !== this.red) { this.red = red; this.dot.classList.toggle('red', !!red); } if (near && this.pr.textContent !== near) this.pr.textContent = near; css(this.pr, 'opacity', near ? '1' : '0'); css(this.pr, 'pointerEvents', near && this.touch.on ? 'auto' : 'none');
    if (!!P.dead !== this.wasDead) { this.wasDead = !!P.dead; this.root.classList.toggle('downed', this.wasDead); if (this.wasDead) this.touch?.release?.(); } const T0 = P.dead ? P.dead.t : -1, wait = !!P.dead && !!ctx.duo?.live && !P.dead.over && !ctx.duo.mate?.dead /* the friend may still come */, f = smoothstep(0.9, 3.3, T0) * (wait ? 0.42 : 0.95); css(this.fadeEl, 'display', f > 0.001 && !hide ? 'block' : 'none'); css(this.fadeEl, 'opacity', f.toFixed(3)); css(this.end, 'opacity', (hide || wait ? 0 : smoothstep(1.7, 2.5, T0)).toFixed(3)); css(this.why, 'opacity', (hide || wait ? 0 : smoothstep(2.0, 2.8, T0)).toFixed(3)); if (P.dead && this.whyFor !== P.dead) { this.whyFor = P.dead; const f = P.dead.from; this.why.textContent = P.dead.blast ? 'Explosion' : f ? mode.texts.killer || `Shot from ${Math.max(1, Math.round(f.distanceTo(P.pos)))} m, ${compassWord(bearing(f.x - P.pos.x, f.z - P.pos.z))}` : 'Fall'; } this.el.style.visibility = T0 > 0.6 ? 'hidden' : ''; void W; void H;
  }
  update(dt) {
    const { ctx, c } = this, v = c.view, I = ctx.input; if (this.extra) this.extra.keys(I); else if (I.hit('Enter') || I.hit('NumpadEnter')) this.restart();
    if (this.checkT > 0 && (this.checkT -= dt) <= 0) this._verify();
    if (this.pending && (this.fade -= dt) <= 0) { this.el.textContent = this.pending; this.pending = null; this.el.style.opacity = 1; }
    const hide = ctx.freeCam && !ctx.params.has('hud'), W = this.root.clientWidth || innerWidth, H = this.root.clientHeight || innerHeight, dpr = Math.min(3, window.devicePixelRatio || 1);
    this._body(dt, hide, W, H); this.edge.update(ctx.player?.pressure?.k || 0, hide || !!ctx.player?.dead); this.below?.update(dt, hide); this.last.update(dt, hide, W, H); this.compass.update(dt, hide); this.marks.update(dt, hide, W, H); this.extra?.update(dt, hide, W, H); this.guide.update(dt, hide); this.sum.update(dt); if (!mode.ownScore) this.score.update(dt, hide);
    // --- eyepiece shadow
    const rc = c.recoil, d = hide ? 0 : v.dark, e = v.inScope && !hide ? rc.eyebox : 0, fl = v.inScope && !hide ? c.flash || 0 : 0;
    if (d > 0.004 || e > 0.01) {
      const diag = Math.hypot(W, H) / 2, off = e * (1 - d), x = W / 2 - rc.sx * 0.10 * H * (d > 0 ? 0 : 1), y = H / 2 - off * 0.13 * H, r0 = diag * (d > 0 ? Math.pow(1 - d, 1.3) * 0.95 : 0.86 - 0.46 * off), r1 = r0 + diag * (d > 0 ? 0.10 + 0.3 * (1 - d) : 0.34), a = Math.min(1, d > 0 ? 0.55 + d * 0.8 : 0.35 + off * 0.62);
      this.eb.style.background = `${fl > 0.02 ? `radial-gradient(ellipse 70% 62% at 50% 112%,rgba(255,214,150,${(fl * 0.5).toFixed(3)}),rgba(255,190,110,0)),` : ''}radial-gradient(circle at ${x.toFixed(1)}px ${y.toFixed(1)}px,rgba(7,5,4,0) ${r0.toFixed(1)}px,rgba(7,5,4,${(a * 0.55).toFixed(3)}) ${((r0 + r1) / 2).toFixed(1)}px,rgba(5,4,3,${a.toFixed(3)}) ${r1.toFixed(1)}px)`; if (!this.ebOn) { this.eb.style.display = 'block'; this.ebOn = true; }
    } else if (this.ebOn) { this.eb.style.display = 'none'; this.ebOn = false; }
    // --- reticle
    const on = v.inScope && !hide; if (on !== this.on) { this.on = on; this.cv.style.display = on ? 'block' : 'none'; this.sig = ''; } if (!on) { this.touch.update(dt); return; }
    const r = c.range; if (ctx.wind) { ctx.wind.at(_p.copy(v.eye).lerp(c.rangeHit?.point || v.eye, 0.5), _w, 6); this.wind = this.wind || _w.clone(); this.wind.lerp(_w, 1 - Math.exp(-2.5 * dt)); }
    const w = this.wind || _w.set(0, 0, 0), sy = Math.sin(v.yaw), cy = Math.cos(v.yaw), ahead = w.x * sy + w.z * cy, right = -w.x * cy + w.z * sy, ang = Math.round(Math.atan2(right, ahead) * 40) / 40, sp = Math.hypot(w.x, w.z), al = clamp(1 - v.dark * 1.2), fovR = Math.round(v.fov * 2000) / 2000;
    const sig = `${c.weaponId},${W},${H},${dpr},${fovR},${r ? Math.round(r) : 0},${c.elevationMils},${ang},${sp.toFixed(1)},${al.toFixed(2)}${c.help.on ? 'h' : ''}${c.help.lead ? ',' + (c.help.lead.x * 1e4 | 0) + ',' + (c.help.lead.y * 1e4 | 0) : ''}`; if (sig !== this.sig) {
      this.sig = sig; const pw = Math.round(W * dpr), ph = Math.round(H * dpr); if (this.cv.width !== pw || this.cv.height !== ph) { this.cv.width = pw; this.cv.height = ph; } const g = this.g; g.clearRect(0, 0, pw, ph);
      if (al > 0.01) { this.step = drawReticle(g, pw, ph, v.fov, al, c.weaponId); if (c.help.lead) drawLead(g, pw, ph, v.fov, c.help.lead, al); if (!c.help.on) drawDrops(g, pw, ph, v.fov, c.card, c.elevationMils, al); drawReadouts(g, pw, ph, { range: r, elev: c.elevationMils, elevRange: c.card.rangeFor(c.elevationMils), zoom: c.zoom, kind: c.weaponId, step: this.step, windAngle: ang, windSpeed: sp, help: c.help.on, top: this.touch.on, dpr }, al); }
    }
    this.touch.update(dt);
  }
}
export { hashStep };
