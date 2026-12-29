// Small signs over the picture: hostiles you have looked at through the sight (they fade), where a shot at you came from, a tick when your round lands.
import * as THREE from 'three';
import { clamp, smoothstep } from '../core/noise.js';
import { bearing } from './compass.js';
const CSS = `
#ui .mk{position:absolute;left:0;top:0;width:7px;height:7px;margin:-9px 0 0 -3.5px;border:solid rgba(255,164,146,.95);border-width:0 1.5px 1.5px 0;filter:drop-shadow(0 0 1.5px rgba(20,10,6,.9));opacity:0;will-change:transform}
#ui svg.arcs,#ui svg.tick{position:absolute;left:50%;top:50%;overflow:visible;fill:none;stroke-linecap:round}
#ui svg.arcs{width:2px;height:2px;margin:-1px}
#ui svg.tick{width:2px;height:2px;margin:-1px;stroke:rgba(255,253,248,.95);opacity:0;filter:drop-shadow(0 0 1px rgba(20,12,8,.9))}
#ui svg.tick.down{stroke:rgb(255,150,132)}
`;
const X = (a, b) => `M${a} ${a}L${b} ${b}M-${a} ${a}L-${b} ${b}M${a} -${a}L${b} -${b}M-${a} -${a}L-${b} -${b}`, TICK = { body: [X(5, 9), 1.4, 0.2], head: [X(4.5, 11.5), 1.9, 0.26], metal: ['M-8 -3.5V3.5M8 -3.5V3.5', 1.3, 0.16], down: [X(5.5, 13), 1.9, 0.45] };
const N = 'http://www.w3.org/2000/svg', LIFE = 40, _v = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _w = new THREE.Vector3(), D = Math.PI / 180;
const svg = (t, a = {}) => { const e = document.createElementNS(N, t); for (const k in a) e.setAttribute(k, a[k]); return e; };
/** Middle of the chest from the feet up (a seated man's pos is his hip). Not read from the bones: far men are posed only now and then. */
const TALL = { stand: 1.25, crouch: 0.85, crouchCover: 0.85, kneel: 0.85, prone: 0.25 }, chest = (e, out) => out.copy(e.pos).setY(e.pos.y + (e.seat ? 0.42 : TALL[e.S?.stance] ?? 1.2));
export class Marks {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); const box = (this.el = document.createElement('div')); box.className = 'marks'; hud.root.append(box);
    this.pins = Array.from({ length: 12 }, () => { const e = document.createElement('div'); e.className = 'mk'; box.append(e); return e; });
    this.arcSvg = svg('svg', { class: 'arcs' }); this.arcs = Array.from({ length: 4 }, () => { const e = svg('path'); e.style.display = 'none'; this.arcSvg.append(e); return { e, t: 9, from: new THREE.Vector3(), hit: 0 }; }); box.append(this.arcSvg);
    this.tick = svg('svg', { class: 'tick' }); this.tick.append((this.tickP = svg('path'))); box.append(this.tick); this.tickT = 0; this.reset();
    const E = ctx.events; E.on('enemy:hit', (e) => { if (e.shooter === 'player') this.hit(e.part === 'head' ? 'head' : 'body'); }); E.on('bullet:impact', ({ hit, info }) => { if (info?.shooter === 'player' && !info.fragment && hit?.surface === 'metal' && ctx.time - this.hitAt > 0.1) this.hit('metal'); }); E.on('enemy:down', (e) => { const x = ctx.combat.explosives.log.at(-1); if (e.cause === 'shot' ? ctx.time - this.hitAt < 0.05 : x?.shooter === 'player' && ctx.time - (this.boomAt ?? -9) < 0.3) this.hit('down'); });
    E.on('explosion', (e) => { if (e.shooter === 'player') this.boomAt = ctx.time; });
    E.on('bullet:pass', (e) => { if (e.shooter && e.shooter !== 'player' && e.dist < 7) this.incoming(e.shooter.pos, 0); }); E.on('player:hit', (e) => { if (e.from) this.incoming(e.from, 1); });
  }
  reset() { this.seen = new Map(); this.live = []; this.look = null; this.t = 0; this.hitAt = -9; this.tickT = 0; this.tickOn = false; this.tick.style.opacity = 0; for (const a of this.arcs) { a.t = 9; a.e.style.display = 'none'; } for (const p of this.pins) p.style.opacity = 0; this.vel = new Map(); }
  /** Your round landed: body four short ticks, head longer and heavier ones, metal two upright bars, and longer pale red ones when he goes down. */
  hit(kind) { if (kind !== 'metal') this.hitAt = this.ctx.time; if (!this.ctx.settings.rule?.mark) return; const [d, w, t] = TICK[kind]; this.tickT = t; this.tickP.setAttribute('d', d); this.tick.style.strokeWidth = w; this.tick.classList.toggle('down', kind === 'down'); this.kind = kind; if (kind !== 'metal') this.ctx.audio?.ui?.(kind === 'down' ? 'killTick' : kind === 'head' ? 'headTick' : 'hitTick', kind === 'down' ? 0.5 : 0.4); }
  incoming(from, hit) { const P = this.ctx.player.pos, b = bearing(from.x - P.x, from.z - P.z); let a = this.arcs.find((q) => q.t < 1.5 && Math.abs(Math.sin((bearing(q.from.x - P.x, q.from.z - P.z) - b) / 2)) < 0.16) || this.arcs.reduce((m, q) => (q.t > m.t ? q : m)); a.hit = a.t < 1.5 ? Math.max(a.hit, hit) : hit; a.t = 0; a.from.copy(from); }
  mark(e) { const m = this.seen.get(e) || { pos: new THREE.Vector3(), t: 0, a: 1, vis: true }; m.t = this.ctx.time; m.pos.copy(e.pos); m.vis = true; if (!this.seen.has(e)) this.ctx.events.emit('enemy:marked', { enemy: e }); this.seen.set(e, m); }
  /** Ten times a second: who is near the crosshair, who of the marked is still in sight. */
  _think(dt) {
    const { ctx, c } = this, v = c.view, P = ctx.player, S = ctx.solids, now = ctx.time; const sees = (e) => !S || S.clear(P.eye, chest(e, _c)); let best = null;
    const sight = v.k > 0.85 || v.a > 0.85; if (sight && !P.dead) { _d.set(0, 0, -1).applyQuaternion(v.quat); const half = (v.k > 0.5 ? v.fov : v.aimFov) * D / 2; let bs = 0.62; for (const e of ctx.enemies?.list || []) { if (!e.alive) continue; chest(e, _c).sub(v.eye); const L = _c.length(); if (L > 1100) continue; const a = Math.acos(clamp(_c.dot(_d) / L, -1, 1)) / half; if (a < bs && sees(e)) { bs = a; best = { e, a }; } } }
    const near = best && best.a < 0.32 ? best.e : null; if (near && near === this.look?.e) { if ((this.look.t += dt) > 0.35) this.mark(near); } else this.look = near ? { e: near, t: 0 } : null; this.aimed = best?.e || null;
    for (const [e, m] of this.seen) { if (!e.alive || now - m.t > LIFE) { this.seen.delete(e); continue; } if (e.pos.distanceTo(P.pos) < 260 && now - m.t > 0.25 && sees(e)) { m.vis = true; m.pos.copy(e.pos); m.t = Math.max(m.t, now - LIFE * 0.35); } else if (now - m.t > 0.5) m.vis = false; m.a = smoothstep(LIFE, LIFE * 0.55, now - m.t) * (m.vis ? 1 : 0.55); } this.live = [...this.seen.values()];
  }
  _screen(p, W, H) { _v.copy(p).project(this.ctx.camera); return _v.z > 1 || _v.z < -1 ? null : { x: (_v.x * 0.5 + 0.5) * W, y: (0.5 - _v.y * 0.5) * H }; }
  update(dt, hide, W, H) {
    const { ctx, c } = this, now = ctx.time; if ((this.t -= dt) <= 0) { this.t = 0.1; this._think(0.1); }
    let i = 0; if (!hide) for (const [e, m] of this.seen) { if (i >= this.pins.length) break; _w.copy(m.pos); _w.y += e.seat ? 1.0 : e.S?.stance === 'prone' ? 0.6 : e.S?.stance === 'crouch' || e.S?.stance === 'kneel' ? 1.45 : 1.95; const s = this._screen(_w, W, H), p = this.pins[i++]; if (!s || s.x < 0 || s.x > W || s.y < 0 || s.y > H || (e === this.aimed && c.view.k > 0.8 && c.view.fov < 4)) { p.style.opacity = 0; continue; } p.style.opacity = (0.85 * m.a).toFixed(2); p.style.transform = `translate(${s.x.toFixed(1)}px,${s.y.toFixed(1)}px) rotate(45deg)`; } for (; i < this.pins.length; i++) if (this.pins[i].style.opacity !== '0') this.pins[i].style.opacity = 0;
    // where it came from: a short arc on a circle round the middle of the picture
    const e = ctx.camera.matrixWorld.elements, h = bearing(-e[8], -e[10]), R = clamp(H * 0.21, 74, 190), P = ctx.player.pos; for (const a of this.arcs) { if (a.t > 1.6) continue; a.t += dt; const k = hide ? 0 : (a.hit ? 0.95 : 0.55) * (1 - smoothstep(0.7, 1.6, a.t)); if (k <= 0.01) { a.e.style.display = 'none'; continue; } const b = bearing(a.from.x - P.x, a.from.z - P.z) - h, w = a.hit ? 0.24 : 0.17, pt = (q) => `${(Math.sin(q) * R).toFixed(1)} ${(-Math.cos(q) * R).toFixed(1)}`; a.e.setAttribute('d', `M${pt(b - w)}A${R} ${R} 0 0 1 ${pt(b + w)}`); a.e.setAttribute('stroke', a.hit ? 'rgb(255,128,108)' : 'rgb(255,251,243)'); a.e.setAttribute('stroke-width', a.hit ? 3 : 2); a.e.style.opacity = k.toFixed(2); a.e.style.display = ''; }
    if (this.tickT > 0 || this.tickOn) { this.tickT -= dt; const k = hide ? 0 : clamp(this.tickT / 0.14); this.tick.style.opacity = k.toFixed(2); this.tickOn = k > 0; } void now;
  }
}
