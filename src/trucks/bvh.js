// Small triangle BVH, one tree per moving part, used for exact bullet hits on the visible geometry.
const LEAF = 6;
let SC = null; // build scratch, shared by every tree and dropped by freeScratch()
function scratch(n) { if (!SC || SC.n < n) { n = Math.max(n, 32768); SC = { n, c: new Float32Array(n * 3), lo: new Int16Array(n * 3), hi: new Int16Array(n * 3), order: new Uint32Array(n), bx: new Int16Array(n * 12), ch: new Uint32Array(n * 4) }; } return SC; }
export const freeScratch = () => { SC = null; };
export class Bvh {
  /** pos: Int16Array xyz in the mesh's own quantised units (rays are scaled to match), tri: vertex indices (3 per tri) */
  constructor(pos, tri) {
    const n = tri.length / 3, S = scratch(n), { c, lo, hi, order, bx, ch } = S; this.pos = pos; let nn = 0;
    for (let i = 0; i < n; i++) { order[i] = i; for (let k = 0; k < 3; k++) { const a = pos[tri[i * 3] * 3 + k], b = pos[tri[i * 3 + 1] * 3 + k], d = pos[tri[i * 3 + 2] * 3 + k]; const l = Math.min(a, b, d), h = Math.max(a, b, d); lo[i * 3 + k] = l; hi[i * 3 + k] = h; c[i * 3 + k] = (l + h) * 0.5; } }
    const build = (s, e) => { const id = nn++, o = id * 6; let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9, a0 = 1e9, b0 = 1e9, c0 = 1e9, a1 = -1e9, b1 = -1e9, c1 = -1e9;
      for (let i = s; i < e; i++) { const t = order[i] * 3; x0 = Math.min(x0, lo[t]); y0 = Math.min(y0, lo[t + 1]); z0 = Math.min(z0, lo[t + 2]); x1 = Math.max(x1, hi[t]); y1 = Math.max(y1, hi[t + 1]); z1 = Math.max(z1, hi[t + 2]); a0 = Math.min(a0, c[t]); b0 = Math.min(b0, c[t + 1]); c0 = Math.min(c0, c[t + 2]); a1 = Math.max(a1, c[t]); b1 = Math.max(b1, c[t + 1]); c1 = Math.max(c1, c[t + 2]); }
      bx[o] = x0; bx[o + 1] = y0; bx[o + 2] = z0; bx[o + 3] = x1; bx[o + 4] = y1; bx[o + 5] = z1; const wx = a1 - a0, wy = b1 - b0, wz = c1 - c0, ax = wx > wy ? (wx > wz ? 0 : 2) : wy > wz ? 1 : 2, w = ax === 0 ? wx : ax === 1 ? wy : wz; if (e - s <= LEAF || w < 1e-6) { ch[id * 2] = s; ch[id * 2 + 1] = e - s; return id; }
      const mid = (ax === 0 ? a0 : ax === 1 ? b0 : c0) + w * 0.5; let i = s, j = e - 1; while (i <= j) { if (c[order[i] * 3 + ax] < mid) i++; else { const q = order[i]; order[i] = order[j]; order[j] = q; j--; } } if (i === s || i === e) i = (s + e) >> 1; build(s, i); ch[id * 2] = build(i, e); ch[id * 2 + 1] = 0; return id; };
    build(0, n); const V = pos.length / 3 < 65536; this.box = Int16Array.from(bx.subarray(0, nn * 6)); this.ch = V && n < 65536 ? Uint16Array.from(ch.subarray(0, nn * 2)) : ch.slice(0, nn * 2); this.tri = V ? new Uint16Array(n * 3) : new Uint32Array(n * 3); for (let i = 0; i < n; i++) { const t = order[i] * 3; this.tri[i * 3] = tri[t]; this.tri[i * 3 + 1] = tri[t + 1]; this.tri[i * 3 + 2] = tri[t + 2]; }
  }
  /** every crossing: cb(t, vertexIndex0, nx, ny, nz (unnormalised), frontFacing) */
  cast(o, d, max, cb) {
    const st = STACK, { box, ch, tri, pos } = this, ix = 1 / (d.x || 1e-12), iy = 1 / (d.y || 1e-12), iz = 1 / (d.z || 1e-12); let sp = 0; st[sp++] = 0;
    while (sp) { const n = st[--sp], b = n * 6; let a = (box[b] - 1 - o.x) * ix, e = (box[b + 3] + 1 - o.x) * ix, t0 = Math.min(a, e), t1 = Math.max(a, e); a = (box[b + 1] - 1 - o.y) * iy; e = (box[b + 4] + 1 - o.y) * iy; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e)); a = (box[b + 2] - 1 - o.z) * iz; e = (box[b + 5] + 1 - o.z) * iz; t0 = Math.max(t0, Math.min(a, e)); t1 = Math.min(t1, Math.max(a, e)); if (t1 < Math.max(t0, 0) || t0 > max) continue;
      const cnt = ch[n * 2 + 1], s = ch[n * 2]; if (!cnt) { st[sp++] = s; st[sp++] = n + 1; continue; }
      for (let i = s; i < s + cnt; i++) { const A = tri[i * 3] * 3, B = tri[i * 3 + 1] * 3, C = tri[i * 3 + 2] * 3; const x1 = pos[B] - pos[A], y1 = pos[B + 1] - pos[A + 1], z1 = pos[B + 2] - pos[A + 2], x2 = pos[C] - pos[A], y2 = pos[C + 1] - pos[A + 1], z2 = pos[C + 2] - pos[A + 2];
        const px = d.y * z2 - d.z * y2, py = d.z * x2 - d.x * z2, pz = d.x * y2 - d.y * x2, det = x1 * px + y1 * py + z1 * pz; if (det > -1e-9 && det < 1e-9) continue; const inv = 1 / det, tx = o.x - pos[A], ty = o.y - pos[A + 1], tz = o.z - pos[A + 2], u = (tx * px + ty * py + tz * pz) * inv; if (u < 0 || u > 1) continue; const qx = ty * z1 - tz * y1, qy = tz * x1 - tx * z1, qz = tx * y1 - ty * x1, v = (d.x * qx + d.y * qy + d.z * qz) * inv; if (v < 0 || u + v > 1) continue; const t = (x2 * qx + y2 * qy + z2 * qz) * inv; if (t < 0 || t > max) continue; cb(t, tri[i * 3], y1 * z2 - z1 * y2, z1 * x2 - x1 * z2, x1 * y2 - y1 * x2, det > 0); }
    }
  }
}
const STACK = new Uint32Array(128);
/** split a lod geometry into one Bvh per bone. Rays go in as o * q, d * q (q = units per metre), so t stays in metres */
export function partTrees(geo, scale) {
  const P = geo.attributes.position, n = P.count, pos = new Int16Array(n * 3), J = geo.attributes.skinIndex, I = geo.attributes._info, ix = geo.index, info = new Uint8Array(n * 2), q = 32767; let bytes = pos.byteLength + info.byteLength; for (let i = 0; i < n; i++) { pos[i * 3] = Math.round(P.getX(i) * q); pos[i * 3 + 1] = Math.round(P.getY(i) * q); pos[i * 3 + 2] = Math.round(P.getZ(i) * q); info[i * 2] = I.getX(i); info[i * 2 + 1] = I.getY(i); }
  const cnt = new Uint32Array(256), at = new Uint32Array(257); for (let i = 0; i < ix.count; i += 3) cnt[J.getX(ix.getX(i))] += 3; for (let b = 0; b < 256; b++) at[b + 1] = at[b] + cnt[b]; const all = new Uint32Array(ix.count), w = at.slice(); for (let i = 0; i < ix.count; i += 3) { const a = ix.getX(i), b = J.getX(a); all[w[b]++] = a; all[w[b]++] = ix.getX(i + 1); all[w[b]++] = ix.getX(i + 2); }
  const parts = []; for (let b = 0; b < 256; b++) if (cnt[b]) { const bvh = new Bvh(pos, all.subarray(at[b], at[b + 1])); bytes += bvh.box.byteLength + bvh.ch.byteLength + bvh.tri.byteLength; parts.push({ bone: b, bvh }); } return { info, parts, q: q / scale, bytes };
}
