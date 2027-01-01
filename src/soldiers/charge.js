// The bomb runner: a big pack on his back with a red lamp on it. Once his people know where you are he runs at you, throws the pack at your feet and is off again; some four seconds later it goes up.
// He can be stopped from afar: one round into the pack and it goes off where he is, with him and whoever stands near. In the head or the legs he falls like anybody else and the pack stays dead.
import * as THREE from 'three';
import { AMMO } from '../core/ammo.js';
const V3 = THREE.Vector3, _p = new V3(), _q = new V3(), _d = new V3();
AMMO.charge ||= { ...AMMO.frag, fuse: 4.2, dmg: 230, radius: 3.6, blastR: 13, frags: 40 };
/** where the pack hangs, in the space of upperChest (y up, z forward), and how big it is */
const AT = [0, -0.1, -0.27], SIZE = 0.60, NEAR = 0.27;
let model = null;
/** Read once while the game loads. */
export async function loadPack(ctx) { if (model) return model; const g = await ctx.assets.glb('human/charge.glb'); let m = null; g.scene.traverse((o) => { if (o.isMesh) m = o; }); m.geometry.computeBoundingBox(); const b = m.geometry.boundingBox, s = SIZE / (b.max.y - b.min.y), geo = m.geometry.clone().translate(0, -(b.max.y + b.min.y) / 2, -(b.max.z + b.min.z) / 2).scale(s, s, s), mat = m.material; mat.side = THREE.FrontSide; mat.roughness = 1; mat.metalness = 1; const lamp = new THREE.MeshBasicMaterial({ color: 0xff2a18 }); model = { geo, mat, lamp, bulb: new THREE.SphereGeometry(0.02, 8, 6), top: SIZE / 2 }; const w = packMesh(); w.visible = false; w.name = 'charge-ready'; ctx.scene.add(w); /* hidden, so that core/warm.js prepares its shaders while the game loads */ return model; }
export function packMesh() { const o = new THREE.Group(); o.name = 'charge'; if (!model) return o; const m = new THREE.Mesh(model.geo, model.mat), l = new THREE.Mesh(model.bulb, model.lamp); m.castShadow = m.receiveShadow = true; l.position.set(0, model.top - 0.006, 0.075); l.name = 'Lamp'; o.add(m, l); return o; }
/** On his back, or off it. */
export function wear(f, on) { f.packOn?.removeFromParent(); f.packOn = null; f.pack = !!on; if (!on) return; const B = f.rig?.bones; if (!B?.upperChest) return; const m = packMesh(); m.position.set(...AT); m.rotation.x = 0.06; B.upperChest.add(m); f.packOn = m; }
/** Gone for good: the next wave may give him another one. */
const shed = (f) => { wear(f, false); f.worn = 'shed'; };
/** The middle of the pack in the world. */
const middle = (f, out) => (f.packOn ? f.packOn.getWorldPosition(out) : out.copy(f.pos).setY(f.pos.y + 1.2));
/** Distance along a ray to the pack, or null: it stands out from him at the back and the sides, where there is no body to hit. */
export function meets(f, o, d, max) { if (!f.pack || !f.packOn) return null; middle(f, _p); const t = _q.subVectors(_p, o).dot(d); if (t < 0 || t > max + 0.3) return null; const r2 = _q.addScaledVector(d, -t).lengthSq(), R = 0.25; if (r2 > R * R) return null; const at = t - Math.sqrt(R * R - r2); return at > 0 && at < max ? at : null; }
/** Does a round with this way through the world meet the pack? Seen from behind and from the side it is bigger than he is; from in front the round has to go through him. */
export function strikes(f, point, dir) { if (!f.pack) return false; middle(f, _p); _d.copy(dir).normalize(); const t = _q.subVectors(_p, point).dot(_d); return _q.addScaledVector(_d, -t).length() < NEAR && t > -0.45 && t < 0.75; }
export const Charge = {
  /** Something hit the pack (or he was blown up with it): it goes off where he is. */
  _packOff(by = 'player', wait = 0.02) { if (!this.pack || this.puppet) return; /* a friend's machine only reports the hit: the host lets it go off */ this.pack = false; const at = middle(this, new V3()).clone(), D = this.dir; D.later(wait, () => { if (this.packOn) middle(this, at); shed(this); this.ctx.combat?.explode?.({ pos: at, ammo: 'charge', shooter: by }); }); },
  /** Is it his turn to run? One after the other, and only when he can get there. */
  _mayCharge() { const k = this.squad.known, D = this.dir; if (!this.pack || this.seat || this.puppet || this.wounds > 1 || this.S.limp || !k || k.err > 14 || D.playerDown || D.time < 10) return false; if (this.mode === 'charge') return true; if (D.charger?.alive && D.charger !== this && D.charger.pack && D.charger.mode === 'charge') return false; return k.pos.distanceTo(this.pos) < 150 && D.time - k.t < 15 && D.time > (this.chargeAt || 0); },
  _charge(dt) {
    const D = this.dir, S = this.S, k = this.squad.known, r = this.rng, ctx = this.ctx; if (this.mode !== 'charge') { this.mode = 'charge'; this.state = 'cover'; this.spot = null; this.path = null; this.repath = 0; this.miss = 0; this.beepT = 0; D.charger = this; this.animator.play('shout'); ctx.combat?.hud?.guide?.note?.('Bomb runner. Shoot the pack on his back', 4); ctx.events.emit('charge:run', { enemy: this }); }
    const e = k.pos, d = Math.hypot(e.x - this.pos.x, e.z - this.pos.z); S.stance = 'stand'; S.aim = 0; S.weaponHold = 'ready'; S.look = k.aim; this.pace = 'run'; this.strafe = false;
    if ((this.beepT -= dt) <= 0) { this.beepT = Math.max(0.16, Math.min(1.1, d / 45)); ctx.audio?.play?.('click', { pos: this.eye.clone(), gain: 1.4, pitch: 2.4 }); const l = this.packOn?.getObjectByName('Lamp'); if (l) l.visible = !l.visible; }
    if ((d < 6.5 && (this.sees || d < 4) && k.err < 6) || (d < 9 && !this.path && this.repath > 0.3)) return this._throwPack(k);
    if ((this.repath -= dt) <= 0 || (!this.path && this.repath < 0.6)) { this.repath = 1.1; const a = r() * 6.283, to = _q.set(e.x + Math.cos(a) * 1.5, e.y, e.z + Math.sin(a) * 1.5), w = D.path(this.pos, to); if (w?.length) { this.path = w; this.stuck = 0; this.miss = 0; } else if (++this.miss > 3) { this.chargeAt = D.time + 12; this.mode = 'think'; this._plan(); } }
  },
  _throwPack(k) {
    const ctx = this.ctx, D = this.dir, from = middle(this, new V3()), to = k.pos, d = Math.max(1, Math.hypot(to.x - from.x, to.z - from.z)), t = 0.35 + d * 0.06; from.y += 0.35; shed(this); D.charger = null;
    const v = new V3((to.x - from.x) / t * 0.85, (to.y + 0.3 - from.y) / t + 4.9 * t, (to.z - from.z) / t * 0.85); ctx.combat?.explosives?.throwPack?.({ pos: from, vel: v, shooter: this }); this.animator.play('recoil', { amount: 0.4 }); ctx.events.emit('charge:thrown', { enemy: this, pos: from }); this.path = null; this._plan(0.2);   // from here on it is a grenade like any other: he runs from it, and so do the others (assault.js)
  },
};
/** When one goes up or is thrown nobody near the place wears it any longer: on the friends' machines that is all there is to know. */
export function bare(ctx, pos, r = 2.6) { let best = null, bd = r; for (const f of ctx.enemies?.list || []) if (f.packOn) { const d = f.pos.distanceTo(pos); if (d < bd) { bd = d; best = f; } } if (best) shed(best); }
