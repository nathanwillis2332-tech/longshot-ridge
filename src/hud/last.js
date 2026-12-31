// The last three: every twelve seconds their places flash up for a moment, in the picture and on the compass, with one line that says how many and how far.
// Not at once, not while he sees them all anyway, and later when he is just now trading shots. Each player's screen does this by itself, so in a game for two the guest has it too.
import * as THREE from 'three';
import { FONT } from './font.js';
import { bearing, compassWord } from './compass.js';
import { smoothstep } from '../core/noise.js';
/** FEW: from this many on. EVERY: seconds from one flash to the next, and before the first. SHOW: how long one stays. CONTACT: a hit given or taken in the last seconds puts it off, for eight seconds at most. SEEN: pixels a man must be tall to count as seen. */
const FEW = 3, EVERY = 12, SHOW = 4.5, CONTACT = 3, SEEN = 16;
const CSS = `
#ui .ping{position:absolute;left:0;top:0;width:0;height:0;display:none;color:rgb(255,138,112);font-family:${FONT};pointer-events:none;will-change:transform}
#ui .ping svg{position:absolute;overflow:visible;width:2px;height:2px;margin:-1px;fill:none;stroke:currentColor;stroke-width:2.4;stroke-linecap:round;stroke-linejoin:round}
#ui .ping .dark{fill:rgba(14,12,12,.62);stroke:rgba(255,138,112,.9);stroke-width:1.4}
#ui .ping i{position:absolute;width:30px;height:30px;margin:-15px}
#ui .ping span{position:absolute;left:0;top:21px;color:#fff;transform:translateX(-50%);white-space:nowrap;font-size:clamp(13px,2vh,17px);line-height:1;letter-spacing:.05em;text-transform:none;text-shadow:0 0 .25em rgba(14,10,8,1),0 0 .5em rgba(14,10,8,.8),0 .06em .14em rgba(14,10,8,.9)}
#ui.sheeted .ping,#ui.summed .ping,#ui.downed .ping{display:none!important}
`;
const _v = new THREE.Vector3(), chest = (e, y) => _v.copy(e.pos).setY(e.pos.y + (e.seat ? 0.5 : y)), near = (d) => d < 25, rough = (d) => (d < 100 ? Math.round(d / 10) * 10 : Math.round(d / 20) * 20);
export class Last {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s);
    // one sign each: a chevron over him, or an arrow at the edge that points his way; a ring that opens round it
    this.pins = Array.from({ length: FEW }, () => { const e = document.createElement('div'); e.className = 'ping'; e.innerHTML = '<svg><circle class="dark" r="14.3"/><circle class="ring"/><path/></svg><i></i><span></span>'; hud.root.append(e); return { e, ring: e.querySelector('.ring'), way: e.querySelector('path'), t: e.querySelector('span'), pos: new THREE.Vector3(), who: null, d: 0, x: 0, y: 0, a: 0, n: 0, edge: null, text: '' }; });
    this.box = { l: 0, r: 0, t: 0, b: 0 }; this.reset(); const E = ctx.events, hit = () => { this.met = ctx.time; }; E.on('mission:reset', () => this.reset()); E.on('wave:start', () => this.reset()); E.on('player:hit', hit); E.on('enemy:hit', (e) => { if (e.shooter === 'player') hit(); });
  }
  reset() { this.wait = EVERY; this.t = 0; this.k = 0; this.n = 0; this.few = 0; this.met = -9; this.held = 0; for (const p of this.pins) p.e.style.display = 'none'; }
  /** Compass: the signs that are on now. */
  get live() { return this.t > 0 ? this.pins.slice(0, this.n) : []; }
  /** Changes when the compass has to be drawn again. */
  get step() { return this.t > 0 ? Math.ceil(this.t * 15) : 0; }
  /** He sees every one of them: on the screen, nothing in between, and not too small to notice. */
  _seen(L, H) { const { ctx } = this, P = ctx.player, k = H / (2 * Math.tan(ctx.camera.fov * Math.PI / 360)); return L.every((e) => { const d = chest(e, 1.2).distanceTo(P.eye); if (1.75 / d * k < SEEN) return false; if (ctx.solids && !ctx.solids.clear(P.eye, _v)) return false; _v.project(ctx.camera); return _v.z < 1 && Math.abs(_v.x) < 0.95 && Math.abs(_v.y) < 0.95; }); }
  _flash(L) {
    const { ctx } = this, P = ctx.player; L.sort((a, b) => a.pos.distanceToSquared(P.pos) - b.pos.distanceToSquared(P.pos)); this.t = SHOW; this.n = Math.min(FEW, L.length); const best = this.pins[0]; for (let i = 0; i < this.pins.length; i++) { const p = this.pins[i], e = L[i]; if (i >= this.n) { p.e.style.display = 'none'; continue; } p.who = e; p.pos.copy(e.pos); p.pos.y += e.seat ? 1 : 1.95; p.d = e.pos.distanceTo(P.pos); }
    const n = this.hud.n, way = compassWord(bearing(best.pos.x - P.pos.x, best.pos.z - P.pos.z)); this.hud.guide.note(near(best.d) ? `${n} left, ${n > 1 ? 'one of them ' : ''}very close` : `${n} left, ${n > 1 ? 'nearest ' : ''}about ${rough(best.d)} m ${way}`, SHOW); ctx.audio?.ui?.('uiOpen', 0.5);
  }
  /** The part of the picture that no button and no line needs, in pixels. */
  _room(W, H) {
    const B = this.box, T = this.hud.touch.on, c = this.c; if (c.view.k > 0.5) { const r = Math.min(W, H) * (T ? 0.27 : 0.33); B.l = W / 2 - r; B.r = W / 2 + r; B.t = H / 2 - r; B.b = H / 2 + r * 0.8; if (!T) return B; } else { B.l = 48; B.r = W - 48; B.t = Math.min(150, H * 0.27); B.b = H - Math.max(96, H * 0.16); }
    if (!T) return B; if (H > W) { B.b = Math.min(B.b, H - 392); B.t = Math.min(B.t, 170); } else { B.l = Math.max(B.l, 206); B.r = Math.min(B.r, W - 236); B.b = Math.min(B.b, H - 160); } return B;
  }
  /** Where on the glass: over him, or at the edge of the free part with an arrow. */
  _place(p, B, W, H) {
    const cam = this.ctx.camera, e = cam.matrixWorld.elements; _v.copy(p.pos).project(cam); let x = (0.5 + _v.x / 2) * W, y = (0.5 - _v.y / 2) * H; const mx = (B.l + B.r) / 2, my = (B.t + B.b) / 2, out = _v.z > 1 || x < B.l || x > B.r || y < B.t || y > B.b; p.edge = out; if (!out) { p.x = x; p.y = y - 32; return; }
    // beside the picture: at that side; behind him: further and further down, straight behind at the foot
    let dx = x - mx, dy = y - my; const r = bearing(p.pos.x - e[12], p.pos.z - e[14]) - bearing(-e[8], -e[10]), q = r - Math.PI * 2 * Math.round(r / (Math.PI * 2)), far = Math.abs(q); if (_v.z > 1 || Math.abs(_v.x) > 1) { const a = Math.max(0, (far - 1.75) / 1.39) * Math.PI / 2; dx = Math.sign(q) * Math.cos(a); dy = Math.sin(a); }
    const k = Math.min((B.r - B.l) / 2 / Math.max(1e-3, Math.abs(dx)), (B.b - B.t) / 2 / Math.max(1e-3, Math.abs(dy))); p.x = mx + dx * k; p.y = my + dy * k; p.a = Math.atan2(dy, dx) * 180 / Math.PI;
  }
  _far(p) { return String(near(p.d) ? Math.max(1, Math.round(p.d)) : rough(p.d)); }
  _draw(W, H) {
    const B = this._room(W, H), P = this.pins, age = SHOW - this.t, k = smoothstep(0, 0.25, age) * smoothstep(0, 0.9, this.t); for (let i = 0; i < this.n; i++) { P[i].n = P[i].who.alive ? 1 : 0; P[i].say = this._far(P[i]); this._place(P[i], B, W, H); } this.k = k;
    for (let i = 0; i < this.n; i++) for (let j = i + 1; j < this.n; j++) if (P[i].n && P[j].n && Math.abs(P[i].x - P[j].x) < 78 && Math.abs(P[i].y - P[j].y) < 48) { P[i].say += ', ' + P[j].say; P[i].n += P[j].n; P[j].n = 0; }   // side by side: one sign for both
    for (let i = 0; i < this.n; i++) {
      const p = P[i], s = p.e.style; if (!p.n) { s.display = 'none'; continue; } if (p.say !== p.text) { p.text = p.say; const l = p.say.split(', '); p.t.textContent = l.length > 1 && l.every((d) => d === l[0]) ? `${l.length} at ${l[0]} m` : p.say + ' m'; } s.display = 'block'; s.opacity = k.toFixed(2); s.transform = `translate(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px)`;
      p.way.setAttribute('d', p.edge ? 'M-4 -7L5 0L-4 7' : 'M-7 -4L0 4L7 -4'); p.way.setAttribute('transform', p.edge ? `rotate(${p.a.toFixed(0)})` : ''); const q = age % 1.5 / 1.5, o = age < 3 ? 1 - q : 0; p.ring.setAttribute('r', (14 + 20 * Math.sqrt(q)).toFixed(1)); p.ring.style.opacity = o.toFixed(2);
    }
  }
  update(dt, hide, W, H) {
    const { ctx, hud } = this, P = ctx.player, n = hud.n, off = hide || P.dead || hud.overlay?.open || !(n > 0) || n > FEW || (ctx.waves?.phase ?? 'fight') !== 'fight';
    if (off) { if (this.t > 0) { this.t = 0; for (const p of this.pins) p.e.style.display = 'none'; } if (!(n > 0) || n > FEW) { this.wait = EVERY; this.few = 0; } return; }
    if (n !== this.few) { if (this.few) this.wait = Math.max(this.wait, 8); this.few = n; }   // one more is down: a pause before the rest are shown
    if (this.t > 0) { this.t -= dt; if (this.t <= 0) { this.t = 0; for (const p of this.pins) p.e.style.display = 'none'; } else this._draw(W, H); }
    if ((this.wait -= dt) > 0) return; if (ctx.time - this.met < CONTACT && this.held < 8) { this.wait = 1; this.held++; return; }
    const L = (ctx.enemies?.list || []).filter((e) => e.alive && e.pos); if (!L.length || this._seen(L, H)) { this.wait = 2.5; return; } this.held = 0; this.wait = EVERY; this._flash(L); this._draw(W, H);
  }
}
