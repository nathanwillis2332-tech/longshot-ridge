// The light of whatever burns. Fires close to each other (a wreck has six) count as one. A fixed set of lamps, made at the start and never added to or taken away (their number is part of every shader):
// lamp 0 for an explosion or the strongest fire, lamp 1 for muzzle flashes, on High a third for the next fire. Every other fire warms what stands around it by a glow painted over the finished picture (GLOW in ground.js),
// on phones too: that is one more shape in a draw call that is there anyway. The nearest fires win; how many there may be and how much of the picture they may cover is fixed.
import * as THREE from 'three';
import { atmosUniforms } from '../world/atmos.js';
const MAX = { high: 6, medium: 4, low: 3 }, SPOTS = 12, JOIN = 5 * 5;
export class FireLight {
  constructor(ctx, ground) {
    const S = ctx.settings, high = S.quality === 'high' && !S.phone; this.ctx = ctx; this.ground = ground; this.max = S.phone ? 3 : MAX[S.quality] || 6; this.area = S.phone ? 1.4 : S.quality === 'low' ? 1.8 : 3.5; this.t = 0; this.n = 0; this.glows = 0; this.lit = 0;
    this.lamps = [new THREE.PointLight(0xffa04a, 0, 0, 2), new THREE.PointLight(0xffb060, 0, 14, 2)]; if (high) this.lamps.push(new THREE.PointLight(0xffa04a, 0, 0, 2)); for (const l of this.lamps) { l.position.set(0, -500, 0); l.castShadow = false; ctx.scene.add(l); }
    this.fire = high ? [0, 2] : [0]; this.has = this.lamps.map(() => ({ s: 0, c: null, x: 0, z: 0 })); this.spots = Array.from({ length: SPOTS }, () => ({ x: 0, y: 0, z: 0, e: 0, a: 0, w: 0, ph: 0, fixed: true, by: 0 })); this.order = [];
  }
  /** fires: Set of handles of fx.fire(); I: candela of an explosion at `at`, which has the first lamp to itself as long as it is bright; he: white, not orange */
  update(dt, fires, I, at, he) {
    this.t += dt; const S = this.spots, t = this.t, cam = this.ctx.camera.position, zoom = Math.max(1, this.ctx.lodScale || 1); let n = 0;
    for (let pass = 0; pass < 2; pass++) for (const f of fires) { const s = f.S || 0, fixed = !f.o.parent && !f.o.life; if (s < 0.05 || fixed !== (pass === 1)) continue; /* wrecks and burning fuel first; the drums of the night, which light their surroundings by themselves (modes/zombies/world/lamps.js), only near the eye */ const e = s * s, p = f.pos; if (fixed && (p.x - cam.x) ** 2 + (p.z - cam.z) ** 2 > 1600 * zoom * zoom) continue; let q = null; for (let i = 0; i < n; i++) if ((S[i].x - p.x) ** 2 + (S[i].z - p.z) ** 2 < JOIN) { q = S[i]; break; } if (!q) { if (n >= SPOTS) continue; q = S[n++]; q.x = p.x; q.y = p.y + 1.1 * s; q.z = p.z; q.e = e; q.fixed = fixed; q.by = 0; q.ph = (p.x * 1.7 + p.z * 2.3) % 6.28; continue; } const k = e / (q.e + e); q.x += (p.x - q.x) * k; q.y += (p.y + 1.1 * s - q.y) * k; q.z += (p.z - q.z) * k; q.e += e; q.fixed = q.fixed && fixed; }
    const day = Math.min(1.1, Math.max(0.5, 1.25 - 0.2 * atmosUniforms.atSunCol.value.y)); this.n = n; this.order.length = 0;
    for (let i = 0; i < n; i++) { const q = S[i], fl = 0.80 + 0.17 * Math.sin(t * 17 + q.ph) * Math.sin(t * 7.3 + q.ph * 3) + 0.10 * Math.sin(t * 31 + q.ph) + 0.06 * Math.sin(t * 2.7 + q.ph); q.a = 40 * Math.min(2.3, Math.pow(q.e, 0.62)) * fl * day; const d2 = ((q.x - cam.x) ** 2 + (q.y - cam.y) ** 2 + (q.z - cam.z) ** 2) / (zoom * zoom); q.w = Math.min(2.3, Math.pow(q.e, 0.62)) / (40 + d2); this.order.push(q); } this.order.sort(byW);
    this.lit = 0; for (const j of this.fire) { const L = this.lamps[j], H = this.has[j]; if (j === 0 && I > 12) { L.position.copy(at); L.intensity = I; if (he) L.color.setRGB(1, 0.74, 0.48); else L.color.setRGB(1, 0.52, 0.2); H.s = 0; H.x = 1e9; this.lit++; continue; }
      let best = null, same = null; for (const q of this.order) if (!q.by) { best ||= q; if ((q.x - H.x) ** 2 + (q.z - H.z) ** 2 < 9) same ||= q; } if (same && best && same.w * 1.5 > best.w) best = same; if (!best) { L.intensity = j === 0 ? I : 0; H.s = 0; H.x = 1e9; continue; } // a lamp stays with its fire unless another is clearly nearer, and comes on softly
      if (best !== same) H.s = 0; H.s = Math.min(1, H.s + dt * 2.2); H.x = best.x; H.z = best.z; best.by = H.s; L.position.set(best.x, best.y + 0.35, best.z + 0.3); L.intensity = best.a * H.s + (j === 0 ? I : 0); L.color.setRGB(1, 0.5, 0.18); this.lit++; }
  }
  /** Just before drawing: the fires without a lamp get their glow. */
  draw() {
    const cam = this.ctx.camera, e = cam.matrixWorldInverse.elements, P = cam.projectionMatrix.elements; let n = 0, area = 0; for (const q of this.order) { if (n >= this.max) break; const a = q.a * (1 - 0.88 * q.by); if (q.fixed || a < 1.5) continue; const r = 3.4 + 2.9 * Math.min(2.3, Math.pow(q.e, 0.5)), z = -(e[2] * q.x + e[6] * q.y + e[10] * q.z + e[14]); if (z < -r) continue; const s = r / Math.max(z, r * 0.3), A = Math.min(1, s * s * P[5] * P[0]); if (A < 2e-5 || area + A > this.area) continue; area += A; n++; this.ground.glow(q.x, q.y + 0.25, q.z, r, a * 0.8); }
    this.glows = n; this.pxArea = area;
  }
  clear() { for (const H of this.has) { H.s = 0; H.x = 1e9; } for (const L of this.lamps) L.intensity = 0; this.n = 0; this.order.length = 0; }
}
const byW = (a, b) => b.w - a.w;
