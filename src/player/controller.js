// Feet: velocity with weight, slopes, walls, floors and stairs, low walls, falling, map limits and stance changes.
import * as THREE from 'three';
import { T } from '../combat/tuning.js';
import { heightAt, normalAt, waterAt } from '../world/height.js';
import { MAP } from '../world/layout.js';
import { clamp, damp, lerp, smoothstep } from '../core/noise.js';
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _n = { x: 0, y: 1, z: 0 }, _r = { x: 0, y: 0, z: 0 };
const TIME = { 'stand>kneel': 0.58, 'crouch>kneel': 0.36, 'kneel>prone': 0.70, 'prone>kneel': 0.45, 'kneel>stand': 0.20, 'kneel>crouch': 0.24, 'stand>crouch': 0.18, 'crouch>stand': 0.12 };
const COS = Math.cos(T.slope * Math.PI / 180);
export const angDiff = (a, b) => { let d = (a - b) % (Math.PI * 2); if (d > Math.PI) d -= Math.PI * 2; if (d < -Math.PI) d += Math.PI * 2; return d; };
const next = (from, to) => (from === 'prone' || to === 'prone') && from !== 'kneel' && to !== 'kneel' ? 'kneel' : to;

export class Controller {
  constructor(ctx, player) { this.ctx = ctx; this.p = player; this.ray = 0; this.reset(); }
  reset() { this.want = 'stand'; this.lock = 0; this.autoKnelt = null; this.unscoped = 9; this.still = 9; this.bodyYaw = this.p.yaw; this.vy = 0; this.air = 0; this.grounded = true; this.vault = null; this.slide = 0; this.stamina = 1; this.winded = false; this.sinceRun = 9; this.stagger = 0; this.ledge = 0; this.wallAhead = 0; this.brace = 0; this.probeT = 0; }
  floor(x, z, y, step = T.step) { const S = this.ctx.solids; return S ? S.floorAt(x, z, y, step) : heightAt(x, z); }
  setStance(to) { const p = this.p; if (p.stance === to) return; const from = p.stance; p.stance = to; this.lock = TIME[from + '>' + to] ?? 0.4; this.ctx.events.emit('player:stance', { from, to }); }
  toggleProne() { this.want = this.want === 'prone' ? 'stand' : 'prone'; this.autoKnelt = null; }
  toggleCrouch() { this.want = this.want === 'crouch' ? 'stand' : 'crouch'; this.autoKnelt = null; }
  roomFor(st) { const S = this.ctx.solids, p = this.p; return !S || S.ceilingAt(p.pos.x, p.pos.z, p.pos.y) - p.pos.y > T.tall[st] + 0.04; }
  /** Would a sight line at this eye height run into something right in front? */
  _blockedAt(h, reach) { const p = this.p, c = Math.cos(p.pitch); _o.set(p.pos.x, p.pos.y + h, p.pos.z); _d.set(Math.sin(p.yaw) * c, Math.sin(p.pitch), Math.cos(p.yaw) * c); const hit = this._cast(_o, _d, reach); if (hit) return true; const t = reach * 0.6; return heightAt(_o.x + _d.x * t, _o.z + _d.z * t) > _o.y + _d.y * t; }
  _cast(o, d, len) { let best = null; for (const h of this.ctx.solids?.raycast(o, d, len, false) || []) if (h.t <= len && (!best || h.t < best.t)) best = h; return best; }

  update(dt, m) { // m = {x right, z forward, sprint, scope, shoulder, jump}
    const p = this.p, ctx = this.ctx, S = ctx.solids, mag = Math.min(1, Math.hypot(m.x, m.z)), moving = mag > 0.08;
    this.still = moving ? 0 : this.still + dt; this.unscoped = m.scope ? 0 : this.unscoped + dt; this.stagger = Math.max(0, this.stagger - dt);
    if (this.vault) { this._vault(dt); return; }
    // --- stance wanted
    if (this.want !== 'prone' && this.want !== 'crouch') {
      // once the eye is at the scope the body settles once and then keeps still: a brushed stick is not a wish to stand up, and nothing kneels or rises again by itself until the scope is lowered
      this.scopedT = m.scope ? (this.scopedT || 0) + dt : 0; this.push = m.scope && mag > 0.35 ? (this.push || 0) + dt : 0; if (m.scope && moving && !this.autoKnelt && this.scopedT > 0.4) this.autoKnelt = 'stay';
      if (m.scope && !m.light && !moving && p.stance === 'stand' && !this.autoKnelt && this.grounded) { // scoping on your feet drops you to a knee, unless a wall or sill would then block the view
        this.autoKnelt = this._blockedAt(T.eye.kneel, 4) && !this._blockedAt(T.eye.stand, 4) ? 'stay' : 'kneel'; this.want = this.autoKnelt === 'stay' ? 'stand' : 'kneel';
      } else if (moving && m.scope) { if (this.push > 0.12 && this.want !== 'stand') { this.want = 'stand'; this.autoKnelt = 'stay'; } } else if (moving) { this.want = 'stand'; this.autoKnelt = null; } else if (this.autoKnelt && this.unscoped > 1.1) { this.want = 'stand'; this.autoKnelt = null; }
    }
    if (this.want !== 'crouch' && m.sprint && p.stance === 'crouch') this.want = 'stand'; else if (this.want === 'crouch' && m.sprint && moving && this.roomFor('stand')) this.want = 'stand';
    this.lock = Math.max(0, this.lock - dt); if (this.lock <= 0 && p.stance !== this.want) { let to = next(p.stance, this.want); if (to === 'stand' && !this.roomFor('stand')) to = 'crouch'; if ((to === 'crouch' || to === 'kneel') && p.stance === 'prone' && !this.roomFor('crouch')) to = 'prone'; if (to !== p.stance) this.setStance(to); }
    // --- stamina
    const canRun = m.sprint && moving && m.z > 0.3 && p.stance === 'stand' && !this.winded && this.stagger <= 0.12; if (canRun && p.speed > 3.8) { this.stamina = Math.max(0, this.stamina - dt / (T.stamina * (ctx.perks?.v.run ?? 1) ** 3)); this.sinceRun = 0; if (this.stamina <= 0) this.winded = true; } else { this.sinceRun += dt; if (this.sinceRun > T.staminaDelay) this.stamina = Math.min(1, this.stamina + dt / T.staminaRest * (moving ? 0.6 : 1)); if (this.stamina > T.tired) this.winded = false; }
    p.stamina = this.stamina;
    // --- wanted velocity, relative to the view
    const s = Math.sin(p.yaw), c = Math.cos(p.yaw); let vx = 0, vz = 0; const ax = p.pos.x, az = p.pos.z;
    if (moving && p.stance !== 'kneel' && (this.lock <= 0 || p.stance !== 'prone')) {
      let sp = p.stance === 'prone' ? T.crawl : p.stance === 'crouch' ? (m.scope ? (m.light ? T.walkSights : T.walkAim) : T.crouch) : m.scope ? (m.light ? T.walkSights : T.walkAim) : m.shoulder ? T.shoulderWalk : canRun ? T.sprint * (ctx.perks?.v.run ?? 1) * (0.86 + 0.14 * smoothstep(0, 0.3, this.stamina)) : T.jog * (ctx.perks?.v.run ?? 1) * (this.winded ? 0.86 : 1);
      if (this.lock > 0) sp *= 1 - Math.min(1, this.lock / 0.6); if (this.stagger > 0) sp *= 0.66; const l0 = Math.max(1, Math.hypot(m.x, m.z)), nx = m.x / l0, nz = m.z / l0; if (nz < -0.3 && (m.scope || m.shoulder)) sp *= 0.8;
      vx = (s * nz - c * nx) * sp; vz = (c * nz + s * nx) * sp; const l = Math.hypot(vx, vz) || 1, F = (d) => this.floor(ax + vx / l * d, az + vz / l * d, p.pos.y), g = (F(0.7) - F(-0.3)), k = clamp(1 - 0.85 * g, 0.42, 1.12); vx *= k; vz *= k; if (waterAt) { const w = waterAt(ax, az) - p.pos.y; if (w > .15) { const q = w < .4 ? .8 : w < .8 ? .58 : .42; vx *= q; vz *= q; } }   /* wading */
    }
    // --- edge of the map: the outward part fades, and the last metres lean you back in
    const e = T.bounds.soft, edge = (d) => smoothstep(1, e, d), back = (d) => (d < 3 ? (3 - d) * 0.5 : 0); if (vx > 0) vx *= edge(MAP.x1 - ax); else vx *= edge(ax - MAP.x0); if (vz > 0) vz *= edge(MAP.z1 - az); else vz *= edge(az - MAP.z0);
    if (moving) { vx += back(ax - MAP.x0) - back(MAP.x1 - ax); vz += back(az - MAP.z0) - back(MAP.z1 - az); }
    // --- too steep to stand on: no climbing, and the sand carries you down
    const onEarth = this.grounded && p.pos.y - heightAt(ax, az) < 0.06; normalAt(ax, az, _n, 0.45); const steep = onEarth ? smoothstep(COS + 0.012, COS - 0.045, _n.y) : 0;
    if (steep > 0) { const l = Math.hypot(_n.x, _n.z) || 1, dx = _n.x / l, dz = _n.z / l, into = vx * dx + vz * dz; if (into < 0) { vx -= dx * into * steep; vz -= dz * into * steep; } vx += dx * T.slideMax * 0.62 * steep; vz += dz * T.slideMax * 0.62 * steep; }
    this.slide = damp(this.slide, steep, 6, dt); if (steep > 0.35 && p.speed > 1.4) { this.slideT = (this.slideT || 0) - dt; if (this.slideT <= 0) { this.slideT = 0.22; const pos = p.pos.clone(); ctx.audio?.play?.('dirtSlide', { pos, gain: 0.5 * steep }); ctx.fx?.footPuff?.({ pos, speed: p.speed, surface: 'sand' }); } }
    // --- approach it with limited, eased acceleration; almost none in the air
    const ex = vx - p.vel.x, ez = vz - p.vel.z, el = Math.hypot(ex, ez), a = (moving ? T.accel : T.decel) * (p.stance === 'prone' ? 0.4 : 1) * (this.grounded ? 1 : 0.12) * clamp(el / 1.1, 0.18, 1), k = el > 1e-5 ? Math.min(1, a * dt / el) : 0; p.vel.x += ex * k; p.vel.z += ez * k;
    if (m.jump && this.grounded && p.stance !== 'prone' && this.lock <= 0.05 && this.stagger <= 0 && !this._tryVault(moving) && p.stance !== 'kneel') { this.vy = T.hop; this.grounded = false; this.air = 0; this.fallFrom = p.pos.y; ctx.audio?.play?.('cloth', { pos: p.pos.clone(), gain: 0.5 }); if (this.vault) return; }
    if (this.vault) return;
    // --- move, then let walls, rocks and trucks push back
    this._rocks(dt); const wx = ax + p.vel.x * dt, wz = az + p.vel.z * dt; _r.x = wx; _r.y = p.pos.y; _r.z = wz; const tall = T.tall[p.stance] || 1.7;
    if (S) {
      if (p.stance === 'prone') { // a lying body is two metres long: keep the shoulders and the boots out of the walls as well
        const fx = Math.sin(this.bodyYaw), fz = Math.cos(this.bodyYaw); for (const [d, r] of [[0.62, 0.24], [0, 0.26], [-0.72, 0.2]]) { const q = { x: _r.x + fx * d, y: _r.y, z: _r.z + fz * d }, qx = q.x, qz = q.z; if (S.resolve(q, r, tall, 0.35)) { _r.x += q.x - qx; _r.z += q.z - qz; } }
      } else S.resolve(_r, T.radius, tall, this.grounded ? T.step - 0.05 : 0.15);
    }
    ctx.trucks?.resolve?.(_r, T.radius, tall);
    const rx = _r.x - wx, rz = _r.z - wz, rl = Math.hypot(rx, rz); if (rl > 1e-5) { const nx = rx / rl, nz = rz / rl, vn = p.vel.x * nx + p.vel.z * nz; if (vn < 0) { p.vel.x -= nx * vn; p.vel.z -= nz * vn; } }
    p.pos.x = clamp(_r.x, MAP.x0 + 0.5, MAP.x1 - 0.5); p.pos.z = clamp(_r.z, MAP.z0 + 0.5, MAP.z1 - 0.5);
    // --- floor: follow it down stairs and slopes, fall off edges
    const y0 = p.pos.y, f = this.floor(p.pos.x, p.pos.z, p.pos.y, this.grounded ? T.step : 0.12), run = Math.hypot(p.pos.x - ax, p.pos.z - az);
    if (this.grounded) { if (f < p.pos.y - (0.16 + run * 1.3)) { this.grounded = false; this.vy = 0; this.air = 0; this.fallFrom = p.pos.y; } else p.pos.y = f > p.pos.y + 0.12 + run * 1.3 ? damp(p.pos.y, f, 16, dt) : f; }
    if (!this.grounded) {
      this.air += dt; this.vy -= T.gravity * dt; p.pos.y += this.vy * dt; const roof = S ? S.ceilingAt(p.pos.x, p.pos.z, p.pos.y) : 1e9; if (this.vy > 0 && p.pos.y + tall > roof) this.vy = 0; this.fallFrom = Math.max(this.fallFrom ?? p.pos.y, p.pos.y);
      if (this.vy <= 0 && p.pos.y <= f) { p.pos.y = f; this.grounded = true; const h = this.fallFrom - f, hard = clamp(h / 3); p.vel.multiplyScalar(1 - 0.5 * hard); this.stagger = Math.max(this.stagger, hard * 0.5); p.onLand?.(h); this.vy = 0; }
    }
    p.vel.y = clamp((p.pos.y - y0) / Math.max(dt, 1e-4), -14, 8); p.speed = Math.hypot(p.vel.x, p.vel.z); p.grounded = this.grounded;
    // --- body heading: run where you are going, square up to the target when aiming
    let ty = this.bodyYaw, rate = T.turn; const aim = p.aim > 0.15 || m.scope || m.shoulder;
    if (aim || p.stance === 'prone') { ty = p.yaw; rate = p.stance === 'prone' ? 1.9 : m.shoulder ? 11 : 6; if (p.stance === 'prone' && Math.abs(angDiff(p.yaw, this.bodyYaw)) < 0.05 && !moving) ty = this.bodyYaw; }
    else if (p.speed > 0.4) ty = Math.atan2(p.vel.x, p.vel.z); else if (Math.abs(angDiff(p.yaw, this.bodyYaw)) > 1.2) { ty = p.yaw; rate = 3; }
    const d = angDiff(ty, this.bodyYaw); this.bodyYaw += Math.sign(d) * Math.min(Math.abs(d), Math.abs(d) * (1 - Math.exp(-rate * dt)) + 0.15 * dt); p.bodyYaw = this.bodyYaw;
    p.eyeH = damp(p.eyeH, T.eye[p.stance], p.stance === 'prone' ? 5 : 6.5, dt); this._ahead(dt, m);
  }
  /** Something to rest the rifle on, or a wall that forces the muzzle down. Looked up ten times a second. */
  _ahead(dt, m) {
    this.probeT -= dt; if (this.probeT <= 0) { this.probeT = 0.1; const p = this.p, sy = Math.sin(p.yaw), cy = Math.cos(p.yaw); _d.set(sy, 0, cy); let wall = 0, rest = 0;
      if (this.ctx.solids) { _o.set(p.pos.x, p.pos.y + p.eyeH - 0.14, p.pos.z); wall = this._cast(_o, _d, 1.15) ? 1 : 0; if (!wall && p.speed < 0.4 && p.stance !== 'prone') { for (const d of [0.45, 0.65, 0.85]) { const top = this.floor(p.pos.x + sy * d, p.pos.z + cy * d, p.pos.y, 1.6) - p.pos.y, gap = p.eyeH - top; if (top > 0.5 && gap > 0.01 && gap < 0.45) rest = 1; } } }
      this.wallT = wall; this.braceT = rest; }
    this.wallAhead = damp(this.wallAhead, this.wallT || 0, 9, dt); this.brace = damp(this.brace, m.scope || m.shoulder ? this.braceT || 0 : 0, 6, dt);
  }
  // ------------------------------------------------------------------ low walls
  _tryVault(moving) {
    const S = this.ctx.solids, p = this.p; if (!S) return false; const h = moving && p.speed > 0.5 ? Math.atan2(p.vel.x, p.vel.z) : p.yaw, sx = Math.sin(h), sz = Math.cos(h), y = p.pos.y; let d1 = 0, top = 0;
    for (let d = 0.35; d <= T.vaultReach + p.speed * 0.12; d += 0.07) { const f = this.floor(p.pos.x + sx * d, p.pos.z + sz * d, y, T.vaultMax); if (f > y + T.vaultMin && f - heightAt(p.pos.x + sx * d, p.pos.z + sz * d) > 0.2) { d1 = d; top = f; break; } } if (!d1) return false;
    let d2 = 0; for (let d = d1; d < d1 + 0.95; d += 0.07) { const f = this.floor(p.pos.x + sx * d, p.pos.z + sz * d, top + 0.02, 0.1); if (f < top - 0.3) { d2 = d; break; } top = Math.max(top, f); if (top > y + T.vaultMax) return false; }
    const mid = d2 ? (d1 + d2) / 2 : d1 + 0.3, land = d2 ? d2 + 0.42 : d1 + 0.5, X = p.pos.x + sx * land, Z = p.pos.z + sz * land, Y = this.floor(X, Z, top + 0.02, 0.1);
    if (S.ceilingAt(p.pos.x + sx * mid, p.pos.z + sz * mid, top) - top < 0.95 || Y < y - 2.6) return false; const t = { x: X, y: Y, z: Z }; S.resolve(t, 0.26, 1.15, 0.2); if (Math.hypot(t.x - X, t.z - Z) > 0.28) return false; const q = { x: p.pos.x + sx * mid, y: top, z: p.pos.z + sz * mid }; if (S.resolve(q, 0.2, 0.95, 0.05) && Math.hypot(q.x - p.pos.x - sx * mid, q.z - p.pos.z - sz * mid) > 0.2) return false;
    const T0 = T.vaultTime * (0.8 + 0.35 * clamp((top - y) / T.vaultMax)) * (d2 ? 1 : 0.9); this.vault = { t: 0, T: T0, x0: p.pos.x, y0: y, z0: p.pos.z, x1: t.x, y1: d2 && Y < y - 0.9 ? top - 0.05 : Y, z1: t.z, top, over: !!d2, fall: !!d2 && Y < y - 0.9, from: p.stance, hx: p.pos.x + sx * (d1 + 0.12) + sz * 0.26, hz: p.pos.z + sz * (d1 + 0.12) - sx * 0.26, sp: p.speed, sx, sz }; this.bodyYaw = h; p.vaulting = this.vault; p.stance = 'crouch'; p.onVault?.(this.vault); return true;
  }
  _vault(dt) {
    const v = this.vault, p = this.p; v.t += dt; const u = clamp(v.t / v.T), e = lerp(u, smoothstep(0, 1, u), 0.55), ox = p.pos.x, oz = p.pos.z, oy = p.pos.y; p.pos.x = lerp(v.x0, v.x1, e); p.pos.z = lerp(v.z0, v.z1, e);
    const up = smoothstep(0, 0.42, u), down = v.over ? smoothstep(0.58, 1, u) : 0; p.pos.y = lerp(lerp(v.y0, v.top + (v.over ? 0.05 : 0), up), v.y1, down); p.vel.set((p.pos.x - ox) / dt, 0, (p.pos.z - oz) / dt); p.speed = Math.hypot(p.vel.x, p.vel.z); p.eyeH = damp(p.eyeH, T.eye.crouch, 8, dt); p.bodyYaw = this.bodyYaw; p.vel.y = (p.pos.y - oy) / dt; v.w = Math.sin(Math.PI * clamp(u / 0.8)); this.grounded = p.grounded = true;
    if (u >= 1) { this.vault = p.vaulting = null; const s = Math.min(T.jog, Math.max(1.5, v.sp)); p.vel.set(v.sx * s, 0, v.sz * s); this.lock = 0.05; if (v.from === 'crouch') this.want = 'crouch'; if (v.fall) { this.grounded = p.grounded = false; this.vy = -0.6; this.air = 0; this.fallFrom = p.pos.y; } else p.onLand?.(v.top - v.y1); }
  }
  /** Scattered rocks and props that are only hittable shapes (no solid): slide along them and get pushed out. */
  _rocks(dt) {
    const p = this.p, list = this.ctx.hit?.list; if (!list) return; const R = T.radius, low = p.stance === 'prone', skipT = !!this.ctx.trucks?.resolve;
    const probe = (dx, dz, h, len) => { _o.set(p.pos.x, p.pos.y + h, p.pos.z); _d.set(dx, 0, dz); let best = null; for (const o of list) { if (o.name === 'terrain' || o.name === 'solids' || o.name === 'player' || o.name === 'fighter' || o.noCollide || (skipT && o.name?.startsWith?.('truck'))) continue; const r = o.raycast(_o, _d, len, 'camera'); for (const q of Array.isArray(r) ? r : r ? [r] : []) if (q.t >= 0 && q.t <= len && q.surface !== 'cloth' && q.surface !== 'body' && !(skipT && q.owner?.wheels) && (!best || q.t < best.t)) best = q; } return best; };
    const sp = Math.hypot(p.vel.x, p.vel.z), hs = low ? [0.22] : [0.55, 1.05]; if (sp > 0.15) for (const h of hs) for (const a of [0, 0.6, -0.6]) { const ux = p.vel.x / sp, uz = p.vel.z / sp, ca = Math.cos(a), sa = Math.sin(a), hit = probe(ux * ca - uz * sa, ux * sa + uz * ca, h, R + sp * dt + 0.04); if (!hit || !hit.normal || hit.normal.y > 0.75) continue; let nx = hit.normal.x, nz = hit.normal.z; const l = Math.hypot(nx, nz); if (l < 1e-3) continue; nx /= l; nz /= l; const vn = p.vel.x * nx + p.vel.z * nz; if (vn < 0) { p.vel.x -= vn * nx; p.vel.z -= vn * nz; } }
    const a = (this.ray = (this.ray + 1) % 8) * Math.PI / 4, dx = Math.sin(a), dz = Math.cos(a), hit = probe(dx, dz, hs[0], R); if (hit && hit.t < R) { const push = Math.min(R - hit.t, 1.6 * dt + 0.004); p.pos.x -= dx * push; p.pos.z -= dz * push; }
  }
}
export function groundTilt(x, z, yaw) { normalAt(x, z, _n, 0.5); return { pitch: Math.asin(clamp(-(_n.x * Math.sin(yaw) + _n.z * Math.cos(yaw)), -1, 1)), roll: Math.asin(clamp(_n.x * Math.cos(yaw) - _n.z * Math.sin(yaw), -1, 1)) }; }
