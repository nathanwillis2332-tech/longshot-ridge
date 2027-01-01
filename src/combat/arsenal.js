// What the player owns: every gun with its own ammunition (pool), of which up to four hang on the body (slots: sniper, rifle or SMG, launcher, spare). choose(id) brings any of them to the hands.
import * as THREE from 'three';
import { T } from './tuning.js';
import { WEAPONS, GRENADES, START_LOADOUT } from '../core/ammo.js';
import { Weapon } from './weapon.js';
import { clamp } from '../core/noise.js';
import { mode } from '../core/mode.js';
// which of the four places a kind of gun takes
const SLOT = mode.rules.slots || { sniper: 0, rifle: 1, smg: 1, mg: 1, launcher: 2, gl: 2, shotgun: 3 }, FALL = { lmg: 'lmg', mmg: 'lmg', shotgun: 'carbine', gl: 'carbine', dmr: 'sniper', amr: 'sniper', ar: 'carbine', ak: 'carbineB', smg: 'carbine', rpg: null };
// where a slung gun sits on the upper chest bone: [x, y, z of its middle, tilt across the back]
// where the guns hang on his back, from the upper chest: across, up, behind, lean, turn about the barrel. The operator's pack is 24 cm behind it: guns lie flat on it, magazines outward, the next pair on top
const BACK = { operator: [[-0.085, 0.00, -0.252, 0.14, -1.5], [0.085, 0.00, -0.252, -0.14, 1.5], [-0.03, 0.03, -0.318, 0.32, -1.5], [0.05, 0.03, -0.372, -0.32, 1.5]], other: mode.rules.back };
const hasMesh = (o) => { let n = 0; o?.traverse?.((c) => { if (c.isMesh) n++; }); return n > 0; };
export class Arsenal {
  constructor(ctx, on) { this.ctx = ctx; this.on = on; this.models = new Map(); this.swap = null; this.reset(true); }
  reset(first) {
    if (!first) for (const m of this.models.values()) m.removeFromParent(); this.pool = new Map(); this.slots = START_LOADOUT.slots.map((id) => (id ? this.own(id) : null)); this.cur = 0; this.last = 1; this.grenades = START_LOADOUT.grenades; this.swap = null; this.raise = 1;
  }
  /** The gun with its present ammunition, whether it hangs on the body or not. */
  own(id) { let w = this.pool.get(id); if (!w) this.pool.set(id, (w = new Weapon(id, this.on))); return w; }
  /** What is in the hands, or on its way there. */
  get heading() { return this.swap && !this.swap.done ? this.swap.put || this.slots[this.swap.to]?.id : this.weapon?.id; }
  /** Bring any gun to the hands; one that is not on the body takes the place of the gun of its kind. */
  choose(id) {
    if (!WEAPONS[id] || this.heading === id) return false; const at = this.slots.findIndex((w) => w?.id === id); if (at >= 0 && at !== this.cur) return this.select(at); if (at === this.cur) { this.swap = null; this.raise = 1; return true; }
    this.weapon?.abort(); this.swap = { to: SLOT[WEAPONS[id].cls], put: id, t: 0, done: false }; this.on.sound?.('holster'); return true;
  }
  get weapon() { return this.slots[this.cur]; }
  has(id) { return this.slots.find((w) => w?.id === id) || null; }
  model(id) {
    let m = this.models.get(id); if (m) return m; const H = this.ctx.humans, d = WEAPONS[id]; try { m = H?.weapon?.(d.model); } catch {} if (!hasMesh(m) && FALL[id]) try { m = H?.weapon?.(FALL[id]); } catch {} if (!hasMesh(m)) m = id === 'rpg' ? tube() : this.stub?.(id) || new THREE.Group();
    if (m.userData.kind == null || FALL[id]) m.userData.kind = d.model; m.traverse((o) => { o.userData.rest = { p: o.position.clone(), q: o.quaternion.clone(), r: o.rotation.clone() }; }); m.userData.weaponId = id; this.models.set(id, m); return m;
  }
  /** Start changing to slot i. The model swaps half way through. */
  select(i, quick) { if (i === this.cur && !this.swap) return false; if (!this.slots[i]) return false; if (this.swap && this.swap.to === i) return false; this.weapon?.abort(); if (i !== this.cur) this.last = this.cur; if (quick) { this.cur = i; this.swap = null; this.raise = 1; this.on.equipped?.(); return true; } this.swap = { to: i, t: 0, done: false }; this.on.sound?.('holster'); return true; }
  cycle(d) { const from = this.swap ? this.swap.to : this.cur; for (let k = 1; k < 4; k++) { const i = (from + d * k + 8) % 4; if (this.slots[i]) return this.select(i); } return false; }
  update(dt) {
    const s = this.swap; if (!s) { this.raise = 1; return; } const H = T.swap / 2; s.t += dt; if (!s.done && s.t >= H) { s.done = true; if (s.put) { const old = this.slots[s.to]; if (old && old.id !== s.put) this.models.get(old.id)?.removeFromParent(); this.slots[s.to] = this.own(s.put); } this.cur = s.to; this.on.equipped?.(); this.on.sound?.('equip'); }
    this.raise = clamp(s.t < H ? 1 - s.t / H : (s.t - H) / H); if (s.t >= T.swap) this.swap = null;
  }
  /** Pick a gun up from the ground: its ammunition goes to yours. Returns {ok, full, ammo, dropped}. */
  give(id, rounds) { const w = this.own(id); if (w.full) return { ok: false, full: true, dropped: null }; w.reserve = Math.min(w.def.reserve, w.reserve + (rounds ?? w.def.mag * 2)); return { ok: true, ammo: true, dropped: null }; }
  get maxGrenades() { return GRENADES.max + (this.ctx.perks?.v.nades || 0); }
  /** Between two waves: a share of every gun's reserve comes back, and a grenade. */
  resupply(k) { for (const id in WEAPONS) { const w = this.own(id); w.reserve = Math.min(w.def.reserve, w.reserve + Math.ceil(w.def.reserve * k)); } this.grenades = Math.min(this.maxGrenades, this.grenades + 1); }
  refill() { let any = false; for (const id in WEAPONS) { const w = this.own(id); if (w.short) { any = true; w.refill(); } } if (this.grenades < this.maxGrenades) { this.grenades = this.maxGrenades; any = true; } return any; }
  get needsAmmo() { return this.grenades < this.maxGrenades || Object.keys(WEAPONS).some((id) => this.own(id).short); }
  /** Worth walking to a crate for: spare ammunition used, or a gun shot empty. */
  get low() { return this.grenades < this.maxGrenades || Object.keys(WEAPONS).some((id) => !this.own(id).full || this.own(id).rounds === 0); }
  /** Hang everything that is not in the hands on the back. */
  sling(rig, inHands) {
    const b = rig?.bones?.upperChest; if (!b) return; for (let i = 0; i < 4; i++) { const w = this.slots[i]; if (!w) continue; const m = this.model(w.id); if (m === inHands) continue; const k = (BACK[this.ctx.humans?.playerBody] || BACK.other || BACK.operator)[i], u = m.userData; if (m.parent !== b) { b.add(m); m.visible = true; u.setBipod?.(0); }
      const box = (u.midZ ??= (() => { const a = m.getObjectByName('socket_muzzle')?.position.z ?? 0.6, c = m.getObjectByName('socket_butt')?.position.z ?? -0.3; return (a + c) / 2; })()); // muzzle up, sights turned outward
      m.quaternion.setFromEuler(E.set(-Math.PI / 2, 0, 0)).premultiply(Q.setFromAxisAngle(Y, k[4] || 0)).premultiply(Q.setFromAxisAngle(Z, k[3])); m.position.set(0, 0, -box).applyQuaternion(m.quaternion).add(V.set(k[0], k[1], k[2])); }
  }
}
const E = new THREE.Euler(), Q = new THREE.Quaternion(), Z = new THREE.Vector3(0, 0, 1), Y = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3();
function tube() { // plain launcher used only until the real model exists
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x3b3f2c, roughness: 0.75 }), c = (r0, r1, l, y, z, p = g) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r1, r0, l, 18), m); o.rotation.x = Math.PI / 2; o.position.set(0, y, z); o.castShadow = true; p.add(o); return o; }; c(0.021, 0.021, 0.95, 0.10, 0.10); c(0.045, 0.024, 0.16, 0.10, -0.44); const rk = new THREE.Group(); rk.name = 'Rocket'; rk.position.set(0, 0.10, 0.62); g.add(rk); c(0.042, 0.012, 0.16, 0, 0.10, rk); c(0.02, 0.042, 0.10, 0, -0.02, rk); c(0.012, 0.012, 0.2, 0, -0.12, rk);
  for (const [n, x, y, z] of [['socket_muzzle', 0, 0.10, 0.62], ['socket_rocket', 0, 0.10, 0.62], ['socket_backblast', 0, 0.10, -0.52], ['socket_gripR', 0, 0, 0], ['socket_gripL', 0, 0.02, 0.18], ['socket_sight', 0, 0.20, -0.08], ['socket_butt', 0, 0.1, -0.3]]) { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); g.add(o); } g.userData.kind = 'rpg'; return g;
}
