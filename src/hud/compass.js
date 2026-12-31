// A thin strip along the top: bearings, the group that is left to deal with, places by name, the nearest ammunition, and hostiles you have marked.
import { JUNGLE } from '../core/map.js';
import { FONT } from './font.js';
import { SITES } from '../world/layout.js';
import { clamp, damp } from '../core/noise.js';
import { mode } from '../core/mode.js';
const CSS = `
#ui canvas.cmp{inset:auto;left:50%;top:calc(max(8px,1.6vh) + env(safe-area-inset-top));width:min(400px,46vw);height:46px;transform:translateX(-50%);transition:opacity .25s}
@media (orientation:portrait){#ui canvas.cmp{width:min(400px,calc(100vw - 140px))}}
`;
export const PLACE = { hill: 'Lantern Hill', south: 'Lamp Arcade', customs: 'Customs House', hotel: 'Canal Hotel', square: 'Bell Square', oldtown: 'Old Town', schools: 'Lane School', depot: 'Tram Depot', station: 'River Station', tower: 'Tower Site', harbour: 'Harbour', hall: 'Market Hall', market: 'Market', cemetery: 'Cemetery', hospital: 'Hospital', hamlet: 'Hamlet', town: 'Town', farm: 'Farm', roadhouse: 'Roadhouse', checkpoint: 'Fuel stop', watchpost: 'Watchtower', wreck: 'Plane wreck', oasis: 'Well', camp: mode.texts.camp || 'Herder camp' };
if (JUNGLE) for (const s of SITES) PLACE[s.id] = s.name;
const ROSE = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'], WORD = ['north', 'north-east', 'east', 'south-east', 'south', 'south-west', 'west', 'north-west'], TAU = Math.PI * 2, wrap = (a) => a - TAU * Math.round(a / TAU);
/** clockwise from north, radians */
export const bearing = (dx, dz) => Math.atan2(dx, -dz);
export const compassWord = (b) => WORD[((Math.round(b / (TAU / 8)) % 8) + 8) % 8];
const SPAN = 124 * Math.PI / 180;
export class Compass {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); this.cv = document.createElement('canvas'); this.cv.className = 'cmp'; hud.root.append(this.cv); this.g = this.cv.getContext('2d'); this.reset();
    ctx.events.on('resize', () => { this.w = 0; this.sig = ''; });
  }
  reset() { this.t = 0; this.goal = null; this.ammo = this.aid = null; this.last = null; this.sig = ''; this.o = 0; this.groups = null; }
  /** Every half second: who is left where, and what is close by. */
  _think() {
    const { ctx, c } = this, P = ctx.player.pos, E = ctx.enemies?.list || [], G = new Map(); for (const e of E) { if (!e.alive) continue; const k = mode.group ? mode.group(e) : e.o?.site || e.o?.near || 'convoy'; let g = G.get(k); if (!g) G.set(k, (g = { id: k, n: 0, x: 0, z: 0 })); g.n++; g.x += e.pos.x; g.z += e.pos.z; }
    for (const g of G.values()) { g.x /= g.n; g.z /= g.n; g.name = mode.texts.groups?.[g.id] || (g.id === 'convoy' ? 'Convoy' : 0) || PLACE[g.id] || g.id; g.d = Math.hypot(g.x - P.x, g.z - P.z); }
    if (this.groups && !this.hud.quiet) for (const [k, g] of this.groups) if (!G.has(k) && G.size) ctx.events.emit('group:clear', { id: k, name: g.name }); this.groups = G;
    let best = null; for (const g of G.values()) { const s = g.d * (this.goal?.id === g.id ? 0.6 : 1); if (!best || s < best.s) best = { s, g }; } this.goal = best?.g || null;
    const A = c.arsenal, w = c.weapon, short = w && w.reserve + w.rounds < 0.4 * (w.def.reserve + w.def.mag); let bd = short ? 220 : 70; this.ammo = null; if (A?.low) for (const q of ctx.items?.caches || []) { if (q.state !== 'ok' || q.ready > ctx.items.time) continue; const d = Math.hypot(q.pos.x - P.x, q.pos.z - P.z); if (d < bd) { bd = d; this.ammo = q.pos; } }
    bd = 150; this.aid = null; if (ctx.player.health < 60) for (const q of ctx.sites?.pickups || []) { if (q.taken) continue; const d = Math.hypot(q.pos.x - P.x, q.pos.z - P.z); if (d < bd) { bd = d; this.aid = q.pos; } }
  }
  update(dt, hide) {
    const { ctx, c } = this, P = ctx.player, v = c.view; if ((this.t -= dt) <= 0) { this.t = 0.5; this._think(); } const want = hide || v.k > 0.3 || P.dead ? 0 : v.a > 0.5 ? 0.35 : 1; if (want !== this.o) { this.o = want; this.cv.style.opacity = want; } if (!want) return;
    const e = ctx.camera.matrixWorld.elements, h = bearing(-e[8], -e[10]), dpr = Math.min(3, devicePixelRatio || 1); if (!this.w) { this.w = this.cv.clientWidth; this.h = this.cv.clientHeight; if (!this.w) return; this.cv.width = Math.round(this.w * dpr); this.cv.height = Math.round(this.h * dpr); }
    const marks = this.hud.marks?.live || [], sig = `${Math.round(h * 500)},${P.pos.x | 0},${P.pos.z | 0},${this.goal?.id},${this.goal?.n},${marks.length},${mode.flag?.(this.c) ? 1 : 0},${this.hud.last?.step || 0},${this.ammo ? 1 : 0},${this.aid ? 1 : 0},${dpr}`; if (sig === this.sig) return; this.sig = sig; this._draw(h, dpr, marks);
  }
  _draw(h, dpr, marks) {
    const g = this.g, W = this.w, mid = W / 2, k = W / SPAN, P = this.ctx.player.pos, ink = (a) => `rgba(255,251,243,${a})`, fade = (x) => clamp(1.15 - Math.pow(Math.abs(x - mid) / mid, 2.2) * 1.15); g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, this.h); g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.lineWidth = 1; g.shadowColor = 'rgba(34,24,14,.75)'; g.shadowBlur = 3;
    const at = (b) => mid + wrap(b - h) * k, seen = (b) => Math.abs(wrap(b - h)) < SPAN / 2;
    for (let i = 0; i < 24; i++) { const b = i * TAU / 24; if (!seen(b)) continue; const x = at(b), big = i % 3 === 0; if (big) { g.fillStyle = ink(0.95 * fade(x)); g.font = `${i % 6 ? 9.5 : 11.5}px ${FONT}`; g.fillText(ROSE[i / 3], x, 10.5); } g.strokeStyle = ink((big ? 0.8 : 0.45) * fade(x)); g.beginPath(); g.moveTo(x, big ? 14 : 16); g.lineTo(x, 20); g.stroke(); }
    g.strokeStyle = ink(0.95); g.beginPath(); g.moveTo(mid, 21.5); g.lineTo(mid, 26); g.stroke();
    // what the middle of the strip points at gets its name: the job first, then places
    let label = null, near = 0.13; const put = (p, f) => { const b = bearing(p.x - P.x, p.z - P.z); if (!seen(b)) return null; const x = at(b); f(x, fade(x)); return Math.abs(wrap(b - h)); };
    for (const s of SITES) { if (s.id === this.goal?.id) continue; const d = Math.hypot(s.x - P.x, s.z - P.z); if (d < s.r * 0.8) continue; const a = put(s, (x, f) => { g.fillStyle = ink(0.6 * f); g.beginPath(); g.arc(x, 25, 1.3, 0, 7); g.fill(); }); if (a != null && a < near) { near = a; label = `${PLACE[s.id]}  ${Math.round(d / 10) * 10} m`; } }
    for (const s of this.hud.team?.shown || []) put(s.f.pos, (x, f) => { g.strokeStyle = `rgba(150,215,255,${Math.max(0.55, f)})`; g.lineWidth = 1.8; g.beginPath(); g.moveTo(x, 20.5); g.lineTo(x + 4.2, 25); g.lineTo(x, 29.5); g.lineTo(x - 4.2, 25); g.closePath(); g.stroke(); g.lineWidth = 1; });   // what the friend has marked
    if (this.ammo) put(this.ammo, (x, f) => { g.strokeStyle = ink(0.95 * f); g.strokeRect(x - 3, 22, 6, 5); g.beginPath(); g.moveTo(x - 3, 24); g.lineTo(x + 3, 24); g.stroke(); });
    if (this.aid) put(this.aid, (x, f) => { g.strokeStyle = ink(f); g.lineWidth = 1.6; g.beginPath(); g.moveTo(x - 3.2, 24.6); g.lineTo(x + 3.2, 24.6); g.moveTo(x, 21.4); g.lineTo(x, 27.8); g.stroke(); g.lineWidth = 1; });
    for (const m of marks) put(m.pos, (x, f) => { g.fillStyle = `rgba(255,150,132,${0.95 * f * m.a})`; g.beginPath(); g.arc(x, 24.8, 2, 0, 7); g.fill(); });
    // the last few while they flash: a red diamond with a ring that opens, or an arrow at the end of the strip
    const Q = this.hud.last; if (Q?.t > 0) for (const p of Q.live) { const r = wrap(bearing(p.pos.x - P.x, p.pos.z - P.z) - h), side = Math.abs(r) < SPAN / 2 - 0.05 ? 0 : Math.sign(r), x = side ? mid + side * (mid - 14) : mid + r * k, c = (a) => `rgba(255,128,106,${a * Q.k})`, u = (Q.t * -1 % 1.5 + 1.5) / 1.5; g.fillStyle = c(1); g.beginPath(); if (side) { g.moveTo(x + side * 5, 25); g.lineTo(x - side * 3, 20); g.lineTo(x - side * 3, 30); } else { g.moveTo(x, 20); g.lineTo(x + 5, 25); g.lineTo(x, 30); g.lineTo(x - 5, 25); } g.fill(); if (!side) { g.strokeStyle = c(0.9 * (1 - u)); g.beginPath(); g.arc(x, 25, 5 + 9 * u, 0, 7); g.stroke(); } }
    const F = mode.flag?.(this.c); if (F) put(F.pos, (x, f) => { g.fillStyle = `rgba(255,58,42,${Math.max(0.6, f)})`; g.beginPath(); g.moveTo(x, 20); g.lineTo(x + 5, 25); g.lineTo(x, 30); g.lineTo(x - 5, 25); g.fill(); });
    const G = this.goal; if (G) { const b = bearing(G.x - P.x, G.z - P.z), r = wrap(b - h), side = Math.abs(r) < SPAN / 2 - 0.05 ? 0 : Math.sign(r), x = side ? mid + side * (mid - 7) : at(b), y = 25, q = 3.6; g.fillStyle = ink(side ? 0.9 : Math.max(0.55, fade(x))); g.beginPath(); if (side) { g.moveTo(x + side * 4, y); g.lineTo(x - side * 3, y - 4.5); g.lineTo(x - side * 3, y + 4.5); } else { g.moveTo(x, y - q); g.lineTo(x + q, y); g.lineTo(x, y + q); g.lineTo(x - q, y); } g.fill(); if (Math.abs(r) < 0.16 || !label) label = G.d < 25 ? `${G.name}  ${G.n} left` : `${G.name}  ${Math.round(G.d / 10) * 10} m  ${G.n} left`; }
    if (label) { const s = label.toUpperCase(), z = 10.5; g.font = `${z}px ${FONT}`; g.fillStyle = ink(0.92); g.textAlign = 'left'; let w = -1.2; for (const c of s) w += g.measureText(c).width + 1.2; let x = mid - w / 2; for (const c of s) { g.fillText(c, x, 41); x += g.measureText(c).width + 1.2; } }
    g.shadowBlur = 0;
  }
}
void damp;
