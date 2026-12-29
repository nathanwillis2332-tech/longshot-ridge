import numpy as np, cv2, bpy
from scipy.spatial import cKDTree
from .mesh import *; from .rt import raster, vnormals, BVH
def smoothstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
class Noise:
    """tileable value-gradient noise volume sampled in 3D"""
    def __init__(s, seed=0, n=64):
        r = np.random.default_rng(seed); g = r.normal(size=(n, n, n)).astype(np.float32); f = np.fft.fftn(g); k = np.fft.fftfreq(n) * n; R = np.sqrt(k[:, None, None] ** 2 + k[None, :, None] ** 2 + k[None, None, :] ** 2); f *= np.exp(-(R / (n * .22)) ** 2); g = np.real(np.fft.ifftn(f)); s.g = (g / g.std()).astype(np.float32); s.n = n
    def __call__(s, P, scale=1., off=0.):
        from scipy.ndimage import map_coordinates
        q = (np.asarray(P, float) * scale + off) % s.n; return map_coordinates(s.g, q.T, order=1, mode='grid-wrap')
    def fbm(s, P, scale=1., oct=4, gain=.5, off=0.):
        o = 0; a = 1; t = 0
        for i in range(oct): o = o + a * s(P, scale * 2.03 ** i, off + i * 17.3); t += a * a; a *= gain
        return o / np.sqrt(t)
from numba import njit
@njit(cache=True)
def _place(O, M, h, w):
    """first free bottom-left position for mask M (packed row list) in occupancy O"""
    H, W = O.shape; ys, xs = np.nonzero(M); 
    for y in range(0, H - h + 1, 2):
        for x in range(0, W - w + 1, 2):
            ok = True
            for k in range(len(ys)):
                if O[y + ys[k], x + xs[k]]: ok = False; break
            if ok: return y, x
    return -1, -1
def islands(F, uv):
    from scipy.sparse.csgraph import connected_components
    _, iv = np.unique(np.concatenate([F.reshape(-1, 1), np.round(uv.reshape(-1, 2) / 1e-6).astype(np.int64)], 1), axis=0, return_inverse=True); iv = iv.reshape(-1, 3); n = iv.max() + 1; A = sp.coo_matrix((np.ones(len(iv) * 2), (np.r_[iv[:, 0], iv[:, 1]], np.r_[iv[:, 1], iv[:, 2]])), (n, n)); l = connected_components(A, directed=False)[1]; return l[iv[:, 0]]
def pack_uv(parts, margin=.0035, G=640):
    """parts: list of (V, F, uvcorner, density) -> packed uv corners in 0..1 (bitmap packing, islands keep their relative scale * density)"""
    I = []
    for pi, (V, F, uv, dens) in enumerate(parts):
        lab = islands(F, uv); a3 = area(V, F); E1 = uv[:, 1] - uv[:, 0]; E2 = uv[:, 2] - uv[:, 0]; kp = np.sqrt(a3.sum() / (np.abs(E1[:, 0] * E2[:, 1] - E1[:, 1] * E2[:, 0]).sum() / 2))
        for q in np.unique(lab):
            f = np.nonzero(lab == q)[0]; u = uv[f]; e1 = u[:, 1] - u[:, 0]; e2 = u[:, 2] - u[:, 0]; a2 = np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2; k = np.clip(np.sqrt(a3[f].sum() / max(a2, 1e-16)), kp * .6, kp * 1.7) * dens; u = u * k; r = cv2.minAreaRect(u.reshape(-1, 2).astype(np.float32)); t = np.radians(r[2]); R = np.array([[np.cos(t), np.sin(t)], [-np.sin(t), np.cos(t)]]); u = u @ R.T; mn = u.min((0, 1)); u = u - mn; I.append([pi, f, u, u.max((0, 1))])
    I.sort(key=lambda i: -(i[3][0] * i[3][1])); tot = sum(np.abs((i[2][:, 1] - i[2][:, 0])[:, 0] * (i[2][:, 2] - i[2][:, 0])[:, 1] - (i[2][:, 1] - i[2][:, 0])[:, 1] * (i[2][:, 2] - i[2][:, 0])[:, 0]).sum() / 2 for i in I); m = max(1, int(np.ceil(margin * G)))
    def attempt(sc):
        O = np.zeros((G, G), np.uint8); out = []
        for pi, f, u, ext in I:
            best = None
            for rt in range(4):
                v = u.copy(); 
                if rt & 1: v = np.stack([v[..., 1], ext[0] - v[..., 0]], -1)
                if rt & 2: v = (ext[::-1] if rt & 1 else ext) - v
                p = v * sc * G + m; w, h = np.ceil(p.max((0, 1))).astype(int) + m + 1
                if w > G or h > G: continue
                M = np.zeros((h, w), np.uint8); [cv2.fillConvexPoly(M, np.round(t).astype(np.int32), 1) for t in p]; M = cv2.dilate(M, np.ones((2 * m + 1, 2 * m + 1), np.uint8)); y, x = _place(O, M, h, w)
                if y >= 0 and (best is None or y + h * .5 < best[0]): best = (y + h * .5, y, x, M, v)
            if best is None: return None
            _, y, x, M, v = best; O[y:y + M.shape[0], x:x + M.shape[1]] |= M; out.append((pi, f, (v * sc * G + m + [x, y]) / G))
        return out
    lo, res = 0, None; sc = np.sqrt(.78 / tot)
    for _ in range(14):
        r = attempt(sc)
        if r: res = r; break
        sc *= .955
    print('  pack: used', round(tot * sc * sc, 3), 'islands', len(I)); out = [np.zeros((len(p[1]), 3, 2)) for p in parts]
    for pi, f, v in res: out[pi][f] = v
    return out
def split_uv(F, uv, eps=2e-5):
    """corner uv -> split vertices. returns src vertex index per new vertex, new F, uv per vertex"""
    k = np.concatenate([F.reshape(-1, 1), np.round(uv.reshape(-1, 2) / eps).astype(np.int64)], 1); _, fi, iv = np.unique(k, axis=0, return_index=True, return_inverse=True); return F.reshape(-1)[fi], iv.reshape(-1, 3), uv.reshape(-1, 2)[fi]
def decimate_uv(V, F, uv, target, weight=None):
    o = to_obj(V, F); me = o.data; me.uv_layers.new(name='uv'); me.uv_layers[0].data.foreach_set('uv', uv.astype(np.float32).ravel()); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, target / len(F)); m.delimit = {'UV'}
    if weight is not None:
        g = o.vertex_groups.new(name='w'); q = np.round(np.clip(weight, 0, 1) * 20).astype(int)
        for i in range(21):
            ix = np.nonzero(q == i)[0]
            if len(ix): g.add(ix.tolist(), i / 20, 'REPLACE')
        m.vertex_group = 'w'; m.invert_vertex_group = True; m.vertex_group_factor = 1.
    bpy.context.view_layer.update(); e = o.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = e.to_mesh(); me.calc_loop_triangles(); W = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', W); n = len(me.loop_triangles); G = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('vertices', G); lp = np.empty(n * 3, np.int32); me.loop_triangles.foreach_get('loops', lp); u = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', u); e.to_mesh_clear(); drop(o)
    return W.reshape(-1, 3).astype(float), G.reshape(-1, 3), u.reshape(-1, 2)[lp].reshape(-1, 3, 2).astype(float)
class Hi:
    """dense source mesh with any per vertex attributes"""
    def __init__(s, V, F, N=None, w=.012, **at): s.V, s.F = V, F; s.N = vnormals(V, F) if N is None else N; s.at = at; s.w = w; s.t = cKDTree(np.concatenate([V, s.N * w], 1).astype(np.float32))
    def near(s, P, N, k=4): d, i = s.t.query(np.concatenate([P, N * s.w], 1).astype(np.float32), k=k, workers=2); w = 1 / (d + 2e-4) ** 2; return i, w / w.sum(1, keepdims=True)
    def get(s, a, iw): i, w = iw; x = s.N if a == 'N' else s.V if a == 'V' else s.at[a]; return (x[i] * (w[..., None] if x.ndim > 1 else w)).sum(1)
class Texels:
    """uv-space raster of one atlas"""
    def __init__(s, size): s.n = size; s.mask = np.zeros((size, size), bool); s.maps = {}
    def part(s, V, N, F, uv, bleed=0):
        n = s.n; UV = uv.reshape(-1, 2) * n; G = np.arange(len(F) * 3).reshape(-1, 3); S = np.column_stack([UV[:, 0], n - UV[:, 1], np.zeros(len(UV))]); zb, ib, bb = raster(S, G, n, n); m = ib >= 0; f = ib[m]; b = bb[m][:, :, None]
        P = (V[F[f]] * b).sum(1); Nn = (N[F[f]] * b).sum(1); Nn /= np.maximum(np.linalg.norm(Nn, axis=1, keepdims=True), 1e-9)
        # tangent frame identical to three's screen-derivative frame, evaluated per face
        p = V[F]; e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]; d1, d2 = uv[:, 1] - uv[:, 0], uv[:, 2] - uv[:, 0]; det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]; det = np.where(np.abs(det) < 1e-14, 1e-14, det)[:, None]; T = (e1 * d2[:, 1:] - e2 * d1[:, 1:]) / det; B = (e2 * d1[:, :1] - e1 * d2[:, :1]) / det; T, B = T[f], B[f]
        T = T - Nn * (T * Nn).sum(1, keepdims=True); B = B - Nn * (B * Nn).sum(1, keepdims=True); k = 1 / np.maximum(np.linalg.norm(T, axis=1), np.linalg.norm(B, axis=1))[:, None]; T, B = T * k, B * k
        s.mask |= m; return dict(m=m, f=f, b=bb[m], P=P, N=Nn, T=T, B=B, px=1 / np.sqrt(np.abs(1 / np.maximum(np.abs(det[f, 0]), 1e-12) )) if False else None)
    def tangent(s, t, Nh):
        T, B, N = t['T'], t['B'], t['N']; a = (Nh * T).sum(1); b = (Nh * B).sum(1); c = (Nh * N).sum(1); tt = (T * T).sum(1); bb = (B * B).sum(1); tb = (T * B).sum(1); dt = np.maximum(tt * bb - tb * tb, .05); x = (a * bb - b * tb) / dt; y = (b * tt - a * tb) / dt; c = np.maximum(c, .12); l = np.sqrt(x * x + y * y + c * c); return np.stack([x / l, y / l, c / l], 1)
    def put(s, name, t, v, ch=None):
        v = np.asarray(v, np.float32); c = 1 if v.ndim == 1 else v.shape[1]
        if name not in s.maps: s.maps[name] = np.zeros((s.n, s.n, c), np.float32)
        s.maps[name][t['m']] = v.reshape(-1, c)
    def dilate(s, name, it=12, fill=None):
        a = s.maps[name]; m = s.mask.copy(); k = np.ones((3, 3), np.float32)
        for _ in range(it):
            w = cv2.filter2D(m.astype(np.float32), -1, k, borderType=cv2.BORDER_CONSTANT); q = cv2.filter2D(a * m[..., None], -1, k, borderType=cv2.BORDER_CONSTANT).reshape(a.shape); n = (~m) & (w > 0); a[n] = q[n] / w[n][:, None]; m |= n
        if fill is not None: a[~m] = fill
        return a
def srgb(x): x = np.clip(x, 0, 1); return np.where(x < .0031308, x * 12.92, 1.055 * x ** (1 / 2.4) - .055)
def lin(x): return np.where(x < .04045, x / 12.92, ((x + .055) / 1.055) ** 2.4)
def save(a, path, q=88, lossless=False, sub=2):
    from PIL import Image; import os
    im = Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8).squeeze())
    if path.endswith('.jpg'): im.save(path, quality=q, subsampling=sub, optimize=True)
    elif path.endswith('.webp'): im.save(path, quality=q, lossless=lossless, method=6)
    else: im.save(path, optimize=True)
    print(os.path.basename(path), im.size, os.path.getsize(path) // 1024, 'KB')
def quant_weights(W):
    """dense weights (n, bones) -> 4 influences, uint8 summing to 255"""
    j = np.argsort(-W, 1)[:, :4]; w = np.take_along_axis(W, j, 1); w = w / w.sum(1, keepdims=True); q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1); j = np.where(q > 0, j, 0); return j.astype(np.uint8), q.astype(np.uint8)
