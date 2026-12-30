// What the dead leave behind: rounds, bandages and, now and then, something that turns the fight for a few seconds. Walk over it.
// ctx.power.on(id) tells whether one of the short ones is running: one (every hit kills), slow (they move at a third), double (points).
import * as THREE from 'three';
export const DROPS = {
  ammo: { name: 'Ammunition', c: [0.55, 0.85, 1.0], hex: 0x6fb8e8 }, med: { name: 'Bandages', c: [0.35, 1.0, 0.45], hex: 0x4fd070 },
  one: { name: 'One shot, one kill', c: [1.0, 0.16, 0.12], hex: 0xff3a2c, t: 11, power: 1 }, slow: { name: 'Slow time', c: [0.55, 0.40, 1.0], hex: 0x8a6cff, t: 9, power: 1 }, double: { name: 'Double points', c: [1.0, 0.95, 0.45], hex: 0xfff080, t: 20, power: 1 }, purge: { name: 'Purge', c: [1.0, 1.0, 1.0], hex: 0xffffff, power: 1 }, full: { name: 'Full ammunition', c: [0.25, 0.65, 1.0], hex: 0x3d9cff, power: 1 },
};
const POWERS = ['one', 'slow', 'double', 'purge', 'full'], MAX = 10, LIFE = 28;
export class Drops {
  constructor(ctx, combat, glow) {
    this.ctx = ctx; this.c = combat; this.glow = glow; this.list = []; this.run = {}; this.since = 0; this.nades = 0; const g = new THREE.BoxGeometry(0.30, 0.20, 0.22); this.mats = {}; this.pool = Array.from({ length: MAX }, () => { const m = new THREE.Mesh(g, this._mat('ammo')); m.visible = false; m.name = 'drop'; ctx.scene.add(m); return m; });
    ctx.power = { on: (k) => (this.run[k] || 0) > 0, left: this.run }; const E = ctx.events; E.on('enemy:down', (e) => this.fall(e)); for (const n of ['mission:reset', 'wave:start']) E.on(n, () => this.clear(n === 'mission:reset'));
  }
  _mat(k) { return (this.mats[k] ||= new THREE.MeshStandardMaterial({ color: DROPS[k].hex, roughness: 0.5, emissive: DROPS[k].hex, emissiveIntensity: 0.55 })); }
  clear(all) { for (const d of [...this.list]) this._gone(d); if (all) { for (const k in this.run) this.run[k] = 0; this.since = 0; this.nades = 0; } }
  _gone(d) { d.m.visible = false; this.glow.remove(d.g); this.list.splice(this.list.indexOf(d), 1); }
  fall({ enemy: f, own }) {
    const v = this.ctx.perks.v, r = Math.random; this.since++; const mine = f.by !== 'friend'; if (!own && mine && v.nades && ++this.nades >= 12) { this.nades = 0; const A = this.c.arsenal; A.grenades = Math.min(A.maxGrenades, A.grenades + 1); } if (v.leech && mine) this.ctx.player.heal?.(v.leech, true); if (this.ctx.duo?.guest && this.ctx.duo.up) return; /* the host says what they leave */
    const x = r() / v.loot, low = this.ctx.player.health < 45 ? 1.8 : 1; let k = null; if (f.kind === 'brute') k = POWERS[Math.floor(r() * 5)]; else if (x < 0.030 || this.since > 26 / Math.sqrt(v.loot)) k = POWERS[Math.floor(r() * 5)]; else if (x < 0.030 + 0.055 * low) k = 'med'; else if (x < 0.19) k = 'ammo'; if (!k) return; if (DROPS[k].power) this.since = 0; this.put(k, f.pos);
  }
  put(k, p, id = null) {
    if (id == null) { id = this.ids = (this.ids || 0) + 1; this.ctx.duo?.told('D', p, null, k, id); }
    while (this.list.length >= MAX) this._gone(this.list[0]); const m = this.pool.find((q) => !q.visible), y = this.ctx.solids?.floorAt?.(p.x, p.z, p.y + 0.6) ?? p.y; m.material = this._mat(k); m.position.set(p.x, y + 0.35, p.z); m.visible = true; const q = DROPS[k], g = this.glow.add({ pos: new THREE.Vector3(p.x, y, p.z), w: q.power ? 0.55 : 0.32, h: q.power ? 5.5 : 2.2, c: q.c, k: 0 }); const d = { k, m, g, t: 0, y, id }; this.list.push(d); return d;
  }
  take(d) {
    const { ctx, c } = this, k = d.k, q = DROPS[k], A = c.arsenal, P = ctx.player; if (k === 'med' && P.health >= ctx.perks.v.hp - 0.5) return; this._gone(d); if (q.power && ctx.duo?.up) ctx.duo.say('Q', d.id, k); this.give(k);
  }
  /** What it does to this player. by: the other one picked it up (the strong ones are for both). */
  give(k, by = null) {
    const { ctx, c } = this, q = DROPS[k], A = c.arsenal, P = ctx.player; let text = q.name;
    if (k === 'ammo') { const w = A.weapon; for (const o of A.slots) if (o) o.reserve = Math.min(o.def.reserve, o.reserve + Math.max(1, Math.round(Math.min(60, o.def.mag) * (o === w ? 1.5 : 0.7)))); if (Math.random() < 0.3) A.grenades = Math.min(A.maxGrenades, A.grenades + 1); } else if (k === 'med') P.heal(30); else if (k === 'full') A.refill(); else if (k === 'purge') { if (!ctx.duo?.guest || !ctx.duo.up) this.purge(by); } else this.run[k] = q.t;
    ctx.audio?.play?.(k === 'med' ? 'cloth' : 'ammoRefill', { pos: P.pos.clone(), gain: 0.9 }); if (q.power) ctx.audio?.ui?.('uiPick', 1); ctx.events.emit('drop:taken', { id: k, text, power: !!q.power });
  }
  /** Everybody within sight of the light goes up. */
  purge(by) { const { ctx } = this, P = (by || ctx.player).pos; ctx.player.camera.shake = 1; let i = 0; for (const f of ctx.enemies.list) if (f.alive && f.pos.distanceTo(P) < 45) ctx.enemies.later(0.05 + 0.05 * i++, () => { if (!f.alive) return; const d = f.pos.clone().sub(P).setY(0).normalize(); if (f.kind === 'brute') f.damage({ amount: 700, part: 'torso', dir: d }); else { f._popHead(d, { dmg: 100 }); f.down('explosion', { dir: d, part: 'head', bone: 'head' }); } }); }
  update(dt) {
    const { ctx } = this, P = ctx.player; for (const k in this.run) if (this.run[k] > 0) { this.run[k] -= dt; if (this.run[k] <= 0) ctx.audio?.ui?.('uiClose', 0.8); } const t = ctx.time;
    for (let i = this.list.length - 1; i >= 0; i--) { const d = this.list[i], q = DROPS[d.k]; d.t += dt; if (d.t > LIFE) { this._gone(d); continue; } const end = d.t > LIFE - 6 && Math.sin(d.t * 11) > 0.2; d.m.visible = true; d.m.scale.setScalar(end ? 0.001 : 1); d.m.position.y = d.y + 0.38 + 0.07 * Math.sin(t * 2.6 + i); d.m.rotation.y += dt * 1.8; d.g.k = (end ? 0.15 : 1) * Math.min(1, d.t * 3) * (q.power ? 1.25 : 0.7); if (P.dead || d.t < 0.35) continue; const dx = d.m.position.x - P.pos.x, dz = d.m.position.z - P.pos.z; if (dx * dx + dz * dz < 2.0 && Math.abs(d.y - P.pos.y) < 1.4) this.take(d); }
  }
}
