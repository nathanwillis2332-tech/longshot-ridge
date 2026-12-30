// The modelled details of the city (public/assets/city/kit.dat, made by tools/blender/city/facade.py): which of them are drawn, and how finely. trim.js says where each one belongs, world/pieces.js draws them all in one call.
// Within reach (24 m on a computer, 12 to 16 m on a phone, more through a scope) the plain form in the house's own mesh folds up and the piece stands in its place. Beside a hole in the wall the plain form stays,
// because the hole is cut into the mesh; so it does in a house that falls.
import { KIT, CUTS, kitUniforms } from './trim.js';
const SMALL = new Set(['lantern', 'flowerbox', 'sign']);   // these have no plain form and grow in from a distance
const BAKED = new Set(['bayFoot', 'bayBand', 'bayTop', 'bayRoof', 'towFoot', 'towBand', 'towTop', 'spire', 'spireTip', 'dormRoof']);   // these make the outline of a house and are part of its mesh
// metres to which the finest, the middle and the coarse form reach; low has no finest one
const REACH = { high: [7, 16, 24], medium: [5, 12, 20], low: [0, 6, 14] }, POCKET = { high: [4, 9, 16], medium: [4, 9, 14], low: [0, 5, 12] };

/** Half the corners of an outline, each face with its own normal: for Low. */
function plainer(P) { const q = [P[0], ...P.filter((_, i) => i & 1)].map((p) => [p[0], p[1]]), k = q.filter((_, i) => i === 0 || i === q.length - 1 || i % 3 === 1), o = []; for (let i = 1; i < k.length; i++) { const [a, b] = [k[i - 1], k[i]], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, n = [(b[1] - a[1]) / l, -(b[0] - a[0]) / l]; o.push([...a, ...n], [...b, ...n]); } return o; }
/** H: header and bytes of kit.dat, unpack: (H, mesh) -> arrays (sites/render.js). */
export function readKit(H, unpack, fine = true) { KIT.prof = fine ? H.prof : Object.fromEntries(Object.entries(H.prof).map(([k, P]) => [k, plainer(P)])); KIT.fine = fine; const out = {}; for (const k in H.props) { const L = H.props[k].map((h, i) => (h.nt && (fine || i) ? unpack(H, h) : null)); out[k] = L; if (BAKED.has(k)) KIT.mesh[k] = L; } return out; }
export class CityKit {
  constructor(ctx, render, near, H, unpack) {
    this.near = near; this.render = render; const S = ctx.settings; this.reach = (S.phone ? POCKET : REACH)[S.quality] || REACH.high; const all = readKit(H, unpack, S.quality !== 'low'); this.small = new Set(); for (const k in all) if (!BAKED.has(k)) { KIT.id[k] = near.pieces.add(all[k]); if (SMALL.has(k)) this.small.add(KIT.id[k]); } KIT.on = true; this.tight = 1; near.sources.push(this);
  }
  /** The list of a building, made with its mesh, turned into places on the map. */
  seal(list, c) {
    const n = list.an.length / 3, m = list.id.length, o = { n, an: new Float32Array(n * 3), lo: new Float32Array(list.an), st: new Uint32Array(n + 1), id: new Uint8Array(list.id), F: new Float32Array(list.F), C: new Uint8Array(list.C) }; o.st.set(list.st); o.st[n] = m;
    for (let i = 0; i < n; i++) { const x = list.an[i * 3], z = list.an[i * 3 + 2]; o.an[i * 3] = c.wx(x, z); o.an[i * 3 + 1] = c.y + list.an[i * 3 + 1]; o.an[i * 3 + 2] = c.wz(x, z); } for (let i = 0; i < m; i++) { const j = i * 7, x = list.F[j], z = list.F[j + 2]; o.F[j] = c.wx(x, z); o.F[j + 1] += c.y; o.F[j + 2] = c.wz(x, z); o.F[j + 3] += c.yaw; } return o;
  }
  /** Keep the plain form of everything within r metres of a place in building e (its own space): there is a hole now. */
  cut(e, x, y, z, r) { if (!e) return; const L = (e.cuts ||= []); let b = null, bd = 1e9; for (const q of L) { const d = Math.hypot(q[0] - x, q[1] - y, q[2] - z); if (d + r <= q[3]) return; if (d - q[3] < bd) { bd = d - q[3]; b = q; } } if (b && (bd < -.6 * Math.min(r, b[3]) || L.length >= CUTS)) b[3] = Math.min(1e4, bd + b[3] + r); else L.push([x, y, z, r]); this.dress(e); }
  dress(e) { const U = e.mat?.userData.cut; if (U?.uCut) { const L = e.cuts || []; L.forEach((q, i) => U.uCut.value.set(q, i * 4)); U.uCuts.value = L.length; } this.near.dirty = true; }
  fill(P, { x, y, z, dx, dy, dz, k, cone }) {
    const U = kitUniforms.uKit.value, n0 = P.n, small = this.small;
    for (let tries = 0; tries < 6; tries++) {
      const f = k * this.tight, R = this.reach[2] * f, R0 = this.reach[0] * f, R1 = this.reach[1] * f, RR = R * R, spare = 3 + .8 * k; P.n = n0; P.full = false;
      for (const e of this.render.chunks) {
        const K = e.kit; if (!K || e.gone || e.lod > 1) continue; const s = e.s; if (Math.hypot(s.center.x - x, s.center.y - y, s.center.z - z) - s.radius > R) continue; const { an, st, id, F, C } = K, cuts = e.cuts?.length ? e.cuts : null;
        for (let i = 0; i < K.n; i++) {
          const i3 = i * 3, ax = an[i3] - x, ay = an[i3 + 1] - y, az = an[i3 + 2] - z, d2 = ax * ax + ay * ay + az * az; if (!(d2 < RR)) continue; const d = Math.sqrt(d2); if (d > spare && ax * dx + ay * dy + az * dz < cone * d - 1.2) continue; if (cuts) { let c = false; for (const q of cuts) if (Math.hypot(K.lo[i3] - q[0], K.lo[i3 + 1] - q[1], K.lo[i3 + 2] - q[2]) < q[3]) { c = true; break; } if (c) continue; }
          const l = d < R0 ? 0 : d < R1 ? 1 : 2; for (let j = st[i], end = st[i + 1]; j < end; j++) { const a = j * 7, b = j * 4, g = small.has(id[j]) ? Math.min(1, (R - d) / (R * .2)) : 1; P.put(id[j], l, F[a], F[a + 1], F[a + 2], F[a + 4] * g, F[a + 5] * g, F[a + 6] * g, F[a + 3], C[b], C[b + 1], C[b + 2], C[b + 3]); }
        }
      }
      if (!P.full) { U.x = x; U.y = y; U.z = z; U.w = R; break; } this.tight *= .85;
    }
    if (P.n < P.max * .6 && this.tight < 1) this.tight = Math.min(1, this.tight * 1.06);
  }
}
