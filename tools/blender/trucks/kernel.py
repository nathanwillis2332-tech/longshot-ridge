"""Modelling kernel for the trucks: pressed-metal panels (trimmed parametric surfaces with rolled edges and flanges),
sweeps, lathes, rounded boxes, cloth. Truck space: metres, +X left, +Y up, +Z front. Every primitive writes metric UV charts,
an edge-distance attribute (for chipped paint) and a material id, so textures.py can weather it in 3D."""
import numpy as np, shapely, shapely.geometry as sg, shapely.ops as so, shapely.affinity as sa
from mathutils import Vector
from mathutils.geometry import delaunay_2d_cdt
from contextlib import contextmanager

V = lambda *a: np.array(a, float)
def nrm(a): return a / np.maximum(np.linalg.norm(a, axis=-1, keepdims=True), 1e-12)
def sstep(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def bump(x, c, w): return np.exp(-((x - c) / w) ** 2)

# ---- transforms -------------------------------------------------------------------------------------------------
def T(x=0, y=0, z=0): m = np.eye(4); m[:3, 3] = (x, y, z); return m
def S(x, y=None, z=None): return np.diag([x, x if y is None else y, x if z is None else z, 1.0])
def R(axis, deg):
    a = np.radians(deg); c, s = np.cos(a), np.sin(a); m = np.eye(4)
    i, j = {'x': (1, 2), 'y': (2, 0), 'z': (0, 1)}[axis]; m[i, i] = c; m[i, j] = -s; m[j, i] = s; m[j, j] = c; return m
MIR = S(-1, 1, 1)
def xf(m, p): return p @ m[:3, :3].T + m[:3, 3]

# ---- noise (cheap periodic-free value noise for shape work) -------------------------------------------------------
def _h(ix, iy, iz, s):
    h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + s * 1274126177) & 0xffffffff
    h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffffff) / 0xffffff
def vnoise(p, s=0):
    p = np.asarray(p, float); i = np.floor(p).astype(np.int64); f = p - i; u = f * f * f * (f * (f * 6 - 15) + 10); r = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = (u[..., 0] if a else 1 - u[..., 0]) * (u[..., 1] if b else 1 - u[..., 1]) * (u[..., 2] if c else 1 - u[..., 2])
                r = r + w * _h(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c, s)
    return r * 2 - 1
def fbm(p, o=3, s=0): return sum(vnoise(np.asarray(p) * 2.03 ** k + 7.7 * k, s + k) * 0.5 ** k for k in range(o)) / (2 - 0.5 ** (o - 1))

# ---- 2D helpers -----------------------------------------------------------------------------------------------------
def rounded(poly, r):
    """round convex and concave corners of a shapely polygon"""
    if r <= 0: return poly
    p = poly.buffer(-r, quad_segs=6).buffer(2 * r, quad_segs=6).buffer(-r, quad_segs=6); return p if p.geom_type == 'Polygon' else max(p.geoms, key=lambda g: g.area)
def rect(u0, v0, u1, v1, r=0): return rounded(sg.box(min(u0, u1), min(v0, v1), max(u0, u1), max(v0, v1)), r)
def poly(pts, r=0): p = sg.Polygon(pts); p = p if p.is_valid else p.buffer(0); return rounded(p, r)
def disc(u, v, r, n=12): return sg.Point(u, v).buffer(r, quad_segs=n)
def resample(xy, step, closed=True):
    xy = np.asarray(xy, float)
    if closed and np.allclose(xy[0], xy[-1]): xy = xy[:-1]
    out = []
    n = len(xy)
    for i in range(n if closed else n - 1):
        a, b = xy[i], xy[(i + 1) % n]; k = max(1, int(np.ceil(np.linalg.norm(b - a) / step - 1e-6)))
        out.append(a + (b - a) * (np.arange(k)[:, None] / k))
    if not closed: out.append(xy[-1:])
    return np.concatenate(out)

class Profile:
    """polyline with filleted corners, evaluated by arc length"""
    def __init__(self, pts, radii=None, n=8):
        pts = [np.array(p, float) for p in pts]; radii = radii or [0] * len(pts); out = [pts[0]]
        for i in range(1, len(pts) - 1):
            a, b, c = pts[i - 1], pts[i], pts[i + 1]; r = radii[i]
            if r <= 0: out.append(b); continue
            d0 = nrm(a - b); d1 = nrm(c - b); ang = np.arccos(np.clip(d0 @ d1, -1, 1)); t = r / np.tan(ang / 2)
            t = min(t, 0.49 * np.linalg.norm(a - b), 0.49 * np.linalg.norm(c - b)); r2 = t * np.tan(ang / 2)
            o = b + nrm(d0 + d1) * (r2 / np.sin(ang / 2)); s0 = b + d0 * t; s1 = b + d1 * t
            v0, v1 = s0 - o, s1 - o; w = np.arccos(np.clip(nrm(v0) @ nrm(v1), -1, 1))
            for k in range(n + 1): f = k / n; out.append(o + (np.sin((1 - f) * w) * v0 + np.sin(f * w) * v1) / max(np.sin(w), 1e-9))
        out.append(pts[-1]); p = np.array(out); keep = np.r_[True, np.linalg.norm(np.diff(p, axis=0), axis=1) > 1e-6]; p = p[keep]
        self.p = p; self.s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; self.len = self.s[-1]
    def __call__(self, s): return np.stack([np.interp(s, self.s, self.p[:, 0]), np.interp(s, self.s, self.p[:, 1])], -1)
    def s_at(self, v, axis=1): # first arc length where the coordinate passes v (monotone part)
        c = self.p[:, axis]; m = np.maximum.accumulate(c); return np.interp(v, m + np.arange(len(m)) * 1e-9, self.s)

# ---- mesh collector ---------------------------------------------------------------------------------------------------
MATS = ['paintA', 'paintB', 'steel', 'chrome', 'rubber', 'plastic', 'canvas', 'wood', 'seat', 'vinyl', 'lens', 'reflector', 'amber', 'red', 'blanketA', 'blanketB', 'rope', 'mat', 'gauge', 'jerry', 'barrel', 'zinc', 'liner', 'void', 'sack', 'rubbermat', 'tarp', 'gunmetal', 'wheel', 'foam', 'ammo', 'cloth', 'crate']
MID = {m: i for i, m in enumerate(MATS)}
TAGS = ['body', 'door', 'cargo', 'engine', 'tank', 'tyreFL', 'tyreFR', 'tyreRL', 'tyreRR', 'hood', 'chassis', 'interior', 'gun', 'glass', 'lamp', 'spare', 'ammo']
TID = {t: i for i, t in enumerate(TAGS)}

TEXW = dict(paintA=1.35, paintB=1.3, chrome=1.2, wheel=1.0, seat=.75, vinyl=.75, liner=.55, sack=.72, canvas=.72, tarp=.72, wood=.85, rubbermat=.5, steel=.75, blanketA=.8, blanketB=.8, cloth=.8, mat=.8, barrel=.9, jerry=1.0, rope=.7, void=.3) # share of the atlas
class Builder:
    def __init__(s, lod=0):
        s.lod = lod; s.q = [1.0, 2.4, 7.0][lod]; s.parts = []; s.charts = {}; s.M = np.eye(4); s.bone = 0; s.tag = 'body'; s.scope = ''; s.count = {}; s.bones = [('body', None, V(0, 0, 0))]; s.shared = set(); s.uvscale = 1.0; s.glass = []; s.occl = True
    # context -------------------------------------------------
    @contextmanager
    def at(s, *ms):
        o = s.M
        for m in ms: s.M = s.M @ m
        try: yield s
        finally: s.M = o
    @contextmanager
    def ctx(s, scope=None, bone=None, tag=None, uv=None, share=False):
        o = (s.scope, s.bone, s.tag, s.uvscale)
        if scope:
            s.scope = scope if share else s.scope + '/' + scope
            if share: s.count = {k: v for k, v in s.count.items() if not k.startswith(s.scope + ':')}
        if bone is not None: s.bone = s.bi(bone) if isinstance(bone, str) else bone
        if tag: s.tag = tag
        if uv: s.uvscale *= uv
        try: yield s
        finally: s.scope, s.bone, s.tag, s.uvscale = o
    def addbone(s, name, parent, pivot):
        for i, b in enumerate(s.bones):
            if b[0] == name: return i
        s.bones.append((name, parent, np.array(pivot, float))); return len(s.bones) - 1
    def bi(s, name): return next(i for i, b in enumerate(s.bones) if b[0] == name)
    def seg(s, n, lo=3): return max(lo, int(round(n / [1, 1.9, 3.2][s.lod])))
    # raw ------------------------------------------------------
    def add(s, P, N, UV, F, mat, key, edge=None, skin2=None, scale=1.0):
        P = np.asarray(P, float); N = np.asarray(N, float); UV = np.asarray(UV, float); F = np.asarray(F, int).reshape(-1, 3)
        if len(F) == 0: return
        k = s.scope + ':' + key; c = s.count.get(k, 0); s.count[k] = c + 1; ck = f'{k}#{c}'
        det = np.linalg.det(s.M[:3, :3]); P = xf(s.M, P); N = nrm(N @ np.linalg.inv(s.M[:3, :3]))
        if det < 0: F = F[:, ::-1]
        lo, hi = UV.min(0), UV.max(0); sc = scale * s.uvscale * TEXW.get(mat, 1.0)
        if ck not in s.charts: s.charts[ck] = dict(lo=lo, hi=hi, scale=sc, first=len(s.parts), mat=mat)
        s.parts.append(dict(P=P, N=N, UV=UV, F=F, mat=MID[mat], chart=ck, edge=np.full(len(P), 1.0) if edge is None else np.asarray(edge, float), bone=s.bone, tag=TID[s.tag], skin2=skin2, new=s.charts[ck]['first'] == len(s.parts)))
        return s.parts[-1]
    # pressed panel ----------------------------------------------
    def panel(s, f, region, out, mat='paintA', key='panel', hu=0.06, hv=0.05, r=0.005, flange=0.018, offset=0.0, scale=1.0, step=None, minlod=9):
        if s.lod > minlod: return
        if region.geom_type != 'Polygon':
            for g in getattr(region, 'geoms', []): s.panel(f, g, out, mat, key, hu, hv, r, flange, offset, scale, step)
            return
        q = s.q; hu, hv = hu * q, hv * q; region = sg.polygon.orient(region.simplify([0.0004, 0.004, 0.018][s.lod]), 1.0); step = (step or min(hu, hv) * 1.0) * (1 if step is None else q)
        e = 1e-3
        def ev(uv):
            u, v = uv[:, 0], uv[:, 1]; p = f(u, v); du = (f(u + e, v) - f(u - e, v)) / (2 * e); dv = (f(u, v + e) - f(u, v - e)) / (2 * e); n = nrm(np.cross(du, dv)); return p, du, dv, n * sign
        sign = 1.0; rp = region.representative_point(); _, _, _, n0 = ev(np.array([[rp.x, rp.y]])); o = np.asarray(out(rp.x, rp.y) if callable(out) else out, float); sign = 1.0 if n0[0] @ o >= 0 else -1.0
        loops = [np.array(region.exterior.coords)] + [np.array(i.coords) for i in region.interiors]; K = [2, 1, 0][s.lod]; r = r if K else 0
        vs, es, rings = [], [], []; nb = 0
        for L in loops:
            c = resample(L, step); d1 = np.roll(c, -1, 0) - c; d0 = np.roll(d1, 1, 0); rn = lambda d: nrm(np.stack([d[:, 1], -d[:, 0]], -1)); a, b = rn(d0), rn(d1); m = nrm(a + b); mit = 1 / np.maximum((m * a).sum(1), 0.5); m2 = m * mit[:, None]
            rings.append((c, m2, m, nb)); vs.append(c - m2 * r); n = len(c); es += [(nb + i, nb + (i + 1) % n) for i in range(n)]; nb += n
        x0, y0, x1, y1 = region.bounds; nu = max(1, int(round((x1 - x0) / hu))); nv = max(1, int(round((y1 - y0) / hv)))
        gu, gv = np.meshgrid(x0 + (x1 - x0) * (np.arange(1, nu)) / nu, y0 + (y1 - y0) * (np.arange(1, nv)) / nv); g = np.stack([gu.ravel(), gv.ravel()], -1)
        if len(g): inner = region.buffer(-(r + 0.42 * min(hu, hv))); g = g[shapely.contains_xy(inner, g[:, 0], g[:, 1])] if not inner.is_empty else g[:0]
        uv = np.concatenate(vs + [g]) if len(g) else np.concatenate(vs)
        co, _, fa, ov, _, _ = delaunay_2d_cdt([Vector((float(a), float(b))) for a, b in uv], es, [], 0, 1e-6)
        co = np.array([(a[0], a[1]) for a in co]); fa = np.array([t for t in fa if len(t) == 3], int); cen = co[fa].mean(1); ins = region.buffer(-r * 0.98 if r else 0)
        fa = fa[shapely.contains_xy(ins, cen[:, 0], cen[:, 1])]
        # map cdt verts back to ours (order can change when points merge)
        mp = np.full(len(co), -1); 
        for ni, src in enumerate(ov):
            if len(src): mp[ni] = src[0]
        bad = mp < 0
        if bad.any(): # extra points created by crossing constraints
            base = len(uv); uv = np.concatenate([uv, co[bad]]); mp[bad] = base + np.arange(bad.sum())
        fa = mp[fa]; p, du, dv, n = ev(uv); d2 = (uv[fa[:, 1]] - uv[fa[:, 0]]); d3 = uv[fa[:, 2]] - uv[fa[:, 0]]; ccw = (d2[:, 0] * d3[:, 1] - d2[:, 1] * d3[:, 0]) > 0
        want = sign > 0; fl = ccw != want; fa[fl] = fa[fl][:, ::-1]
        P = [p + n * offset]; N = [n]; U = [uv]; F = [fa]; E = [shapely.distance(region.boundary, shapely.points(uv))]; base = len(uv)
        for c, m2, m, st in rings:
            k = len(c); prev = np.arange(st, st + k)
            levels = [(np.pi / 2 * i / K, 0) for i in range(1, K + 1)] if K else []
            if flange > 0 and s.lod < 2: levels.append((np.pi / 2, flange))
            for th, fl_ in levels:
                q2 = c - m2 * (r * (1 - np.sin(th))); p, du, dv, n = ev(q2); t = du * m[:, :1] + dv * m[:, 1:]; t = nrm(t - n * (t * n).sum(1, keepdims=True)); dep = r * (1 - np.cos(th)) + fl_
                P.append(p + n * (offset - dep)); N.append(nrm(n * np.cos(th) + t * np.sin(th))); U.append(q2 + m * (r * th + fl_ - r * np.sin(th) if fl_ == 0 else r * 0.57 + fl_)); E.append(np.full(k, 0.0 if not fl_ else 0.004))
                cur = base + np.arange(k); base += k; a, b, c_, d_ = prev, np.roll(prev, -1), np.roll(cur, -1), cur
                quad = np.concatenate([np.stack([a, d_, c_], -1), np.stack([a, c_, b], -1)]); F.append(quad if want else quad[:, ::-1]); prev = cur
        return s.add(np.concatenate(P), np.concatenate(N), np.concatenate(U), np.concatenate(F), mat, key, np.concatenate(E), scale=scale)
    # grid surface without trimming --------------------------------
    def grid(s, P, mat, key='grid', closeu=False, flip=False, sharp=None, scale=1.0, edge=None, uv=None, skin2=None):
        """P: (nu, nv, 3) positions, smooth normals from the grid"""
        P = np.asarray(P, float); nu, nv = P.shape[:2]
        if closeu: P = np.concatenate([P, P[:1]], 0); nu += 1
        du = np.zeros_like(P); dv = np.zeros_like(P); du[1:-1] = P[2:] - P[:-2]; du[0] = P[1] - P[0]; du[-1] = P[-1] - P[-2]
        if closeu: du[0] = du[-1] = P[1] - P[-2]
        dv[:, 1:-1] = P[:, 2:] - P[:, :-2]; dv[:, 0] = P[:, 1] - P[:, 0]; dv[:, -1] = P[:, -1] - P[:, -2]
        N = np.cross(du, dv); l = np.linalg.norm(N, axis=-1); badn = l < 1e-12
        if badn.any(): N[badn] = np.cross(du.sum(0, keepdims=True).repeat(nu, 0) + 1e-9, dv)[badn] + 1e-12
        N = nrm(N) * (-1 if flip else 1)
        if uv is None:
            lu = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=-1).mean(1))]; lv = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=1), axis=-1).mean(0))]; uv = np.stack(np.meshgrid(lu, lv, indexing='ij'), -1)
        i = np.arange(nu * nv).reshape(nu, nv); a, b, c, d = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); F = np.concatenate([np.stack([a, b, c], -1), np.stack([a, c, d], -1)])
        if flip: F = F[:, ::-1]
        ar = np.linalg.norm(np.cross(P.reshape(-1, 3)[F[:, 1]] - P.reshape(-1, 3)[F[:, 0]], P.reshape(-1, 3)[F[:, 2]] - P.reshape(-1, 3)[F[:, 0]]), axis=1); F = F[ar > 1e-12]
        return s.add(P.reshape(-1, 3), N.reshape(-1, 3), uv.reshape(-1, 2), F, mat, key, None if edge is None else edge.ravel(), scale=scale, skin2=skin2)
    # sweep a 2D section along a path -------------------------------
    def sweep(s, path, sec, mat='steel', key='sweep', closed=False, caps=True, up=(0, 1, 0), scale=1.0, rscale=None, twist=0.0, skin2=None, minlod=9, edge=0.05):
        if s.lod > minlod: return
        path = np.asarray(path, float); n = len(path); tan = np.zeros_like(path)
        if closed: tan = np.roll(path, -1, 0) - np.roll(path, 1, 0)
        else: tan[1:-1] = nrm(path[2:] - path[1:-1]) + nrm(path[1:-1] - path[:-2]); tan[0] = path[1] - path[0]; tan[-1] = path[-1] - path[-2]
        tan = nrm(tan); up = np.asarray(up, float); X = np.zeros_like(path); u0 = up - tan[0] * (up @ tan[0])
        if np.linalg.norm(u0) < 1e-3: u0 = np.array([0.0, 0, 1]) if abs(tan[0][2]) < 0.9 else np.array([1.0, 0, 0]); u0 -= tan[0] * (u0 @ tan[0])
        y = nrm(u0); Y = np.zeros_like(path)
        for i in range(n): y = nrm(y - tan[i] * (y @ tan[i])); Y[i] = y; X[i] = np.cross(y, tan[i])
        if closed: # spread residual twist
            y2 = nrm(Y[-1] - tan[0] * (Y[-1] @ tan[0])); a = np.arctan2(np.cross(y2, Y[0]) @ tan[0], y2 @ Y[0])
        else: a = 0.0
        tw = (np.arange(n) / max(n - 1, 1)) * (twist + a); X, Y = X * np.cos(tw)[:, None] + Y * np.sin(tw)[:, None], Y * np.cos(tw)[:, None] - X * np.sin(tw)[:, None]
        sp, sn, sl, open_ = sec; k = len(sp); rs = np.ones(n) if rscale is None else np.broadcast_to(rscale, n)
        # stretch at bends so thickness is kept
        P = path[:, None] + X[:, None] * (sp[None, :, :1] * rs[:, None, None]) + Y[:, None] * (sp[None, :, 1:] * rs[:, None, None]); N = X[:, None] * sn[None, :, :1] + Y[:, None] * sn[None, :, 1:]
        L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]
        if closed: P = np.concatenate([P, P[:1]]); N = np.concatenate([N, N[:1]]); L = np.r_[L, L[-1] + np.linalg.norm(path[0] - path[-1])]; n += 1
        UV = np.stack(np.meshgrid(L, sl, indexing='ij'), -1); i = np.arange(n * k).reshape(n, k); F = []
        for j in range(k - 1):
            if sl[j + 1] - sl[j] < 1e-9: continue
            a, b, c, d = i[:-1, j], i[1:, j], i[1:, j + 1], i[:-1, j + 1]; F += [np.stack([a, c, b], -1), np.stack([a, d, c], -1)]
        F = np.concatenate(F); sk = None if skin2 is None else (skin2[0], np.repeat(skin2[1], k))
        pr = s.add(P.reshape(-1, 3), N.reshape(-1, 3), UV.reshape(-1, 2), F, mat, key, np.full(n * k, edge), scale=scale, skin2=sk)
        if caps and not closed and not open_ and s.lod < 2:
            for e, d in ((0, -1), (-1, 1)):
                q = P[e]; keep = np.r_[True, np.linalg.norm(np.diff(q, axis=0), axis=1) > 1e-6]; q = q[keep]; s2 = sp[keep]
                if np.allclose(q[0], q[-1]): q = q[:-1]; s2 = s2[:-1]
                m = len(q); pc = np.concatenate([q, q.mean(0, keepdims=True)]); uvc = np.concatenate([s2, s2.mean(0, keepdims=True)]); f = np.array([(j, (j + 1) % m, m) for j in range(m)]); f = f if d > 0 else f[:, ::-1]
                s.add(pc, np.repeat(tan[e][None] * d, m + 1, 0), uvc, f, mat, key + 'c', np.r_[np.zeros(m), 0.02], scale=scale * 0.7)
        return pr
    def tube(s, path, r, mat='steel', key='tube', n=8, **k): return s.sweep(path, circle(r, s.seg(n, 3)), mat, key, **k)
    # lathe about local Y -------------------------------------------
    def lathe(s, prof, mat='steel', key='lathe', n=24, arc=(0, 360), scale=1.0, deform=None, ang=35, edge=None):
        """prof: [(r, y)...] going so that the outside is on the right of travel seen with r to the right and y up (i.e. y increasing = outward facing)"""
        pr = np.asarray(prof, float); sp, sn, sl, _ = section(pr, False, ang); n = s.seg(n, 6); th = np.radians(np.linspace(arc[0], arc[1], n + 1)); c, si = np.cos(th), np.sin(th)
        P = np.stack([sp[None, :, 0] * c[:, None], np.repeat(sp[None, :, 1], n + 1, 0), -sp[None, :, 0] * si[:, None]], -1); N = np.stack([sn[None, :, 0] * c[:, None], np.repeat(sn[None, :, 1], n + 1, 0), -sn[None, :, 0] * si[:, None]], -1)
        k = len(sp); i = np.arange((n + 1) * k).reshape(n + 1, k); F = []
        rm = max(pr[:, 0].max(), 1e-6); flat = np.ptp(pr[:, 1]) < 0.35 * rm and pr[:, 0].min() < 0.25 * rm
        UV = P[..., [0, 2]].copy() if flat else np.stack(np.meshgrid(th * rm * 0.92, sl, indexing='ij'), -1)
        if flat: UV = nrm(UV + 1e-12) * (np.abs(sl - (sl[0] if sp[0, 0] < sp[-1, 0] else sl[-1])) + min(sp[0, 0], sp[-1, 0]))[None, :, None]
        for j in range(k - 1):
            if sl[j + 1] - sl[j] < 1e-9: continue
            a, b, c_, d = i[:-1, j], i[1:, j], i[1:, j + 1], i[:-1, j + 1]
            if sp[j, 0] > 1e-6: F.append(np.stack([a, b, c_], -1) if sp[j + 1, 0] > 1e-6 else np.stack([a, b, d], -1))
            if sp[j + 1, 0] > 1e-6: F.append(np.stack([a, c_, d], -1))
        P = P.reshape(-1, 3); N = N.reshape(-1, 3); F = np.concatenate(F)
        if deform is not None: P = deform(P); N = smooth_normals(P, F, N)
        e = np.full(len(P), 0.05) if edge is None else np.tile(edge if len(edge) == k else np.interp(sl, np.linspace(0, sl[-1], len(edge)), edge), n + 1)
        return s.add(P, N, UV.reshape(-1, 2), F, mat, key, e, scale=scale)
    # rounded box, optionally subdivided and deformed -----------------
    def box(s, sx, sy, sz, r=0.01, mat='steel', key='box', seg=2, sub=0, deform=None, scale=1.0, faces='xXyYzZ', minlod=9):
        if s.lod > minlod: return
        h = V(sx, sy, sz) / 2; r = min(r, h.min() * 0.98); seg = [seg, 1, 0][s.lod] if r > 0 else 0; sub = [sub, sub // 2, sub // 4][s.lod]
        inn = h - r
        def line(a):
            if seg == 0: g = [(-h[a], 0.0), (h[a], 0.0)]
            else: t = [np.tan(np.pi / 4 * i / seg) for i in range(seg + 1)]; g = [(-inn[a], -x) for x in t[::-1]] + [(inn[a], x) for x in t]
            if sub > 1: m = [(-(inn[a] if seg else h[a]) * (1 - 2 * i / sub), 0.0) for i in range(1, sub)]; k = len(g) // 2; g = g[:k] + m + g[k:]
            return np.array(g)
        for f in faces:
            a = 'xyz'.index(f.lower()); sg_ = 1 if f.isupper() else -1; b, c = (a + 1) % 3, (a + 2) % 3; lb, lc = line(b), line(c); G = np.zeros((len(lb), len(lc), 3)); D = np.zeros_like(G)
            G[..., a] = sg_ * (inn[a] if seg else h[a]); G[..., b] = lb[:, None, 0]; G[..., c] = lc[None, :, 0]; D[..., a] = sg_; D[..., b] = lb[:, None, 1]; D[..., c] = lc[None, :, 1]; D = nrm(D); P = G + (D * r if seg else 0)
            nb, nc = len(lb), len(lc); i = np.arange(nb * nc).reshape(nb, nc); q = [i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel()]; F = np.concatenate([np.stack([q[0], q[1], q[2]], -1), np.stack([q[0], q[2], q[3]], -1)]); F = F if sg_ > 0 else F[:, ::-1]
            P = P.reshape(-1, 3); D = D.reshape(-1, 3); uv = P[:, [b, c]].copy(); ed = np.minimum(h[b] - np.abs(uv[:, 0]), h[c] - np.abs(uv[:, 1]))
            if deform is not None:
                e = 1e-3; t1 = np.zeros(3); t1[b] = 1; t2 = np.zeros(3); t2[c] = 1; t1 = nrm(t1 - D * (D @ t1)[:, None]); t2 = np.cross(D, t1); p1, p2, p3, p4 = (deform(P + t1 * e), deform(P - t1 * e), deform(P + t2 * e), deform(P - t2 * e)); D = nrm(np.cross(p1 - p2, p3 - p4)); P = deform(P)
            s.add(P, D, uv, F, mat, f'{key}{f}', ed, scale=scale)
    def mesh(s, P, F, mat, key, uv=None, ang=60, scale=1.0, edge=None):
        """raw triangle mesh with averaged normals and planar uv if none"""
        P = np.asarray(P, float); F = np.asarray(F, int); N = smooth_normals(P, F)
        if uv is None: uv = P[:, [0, 2]]
        return s.add(P, N, uv, F, mat, key, edge, scale=scale)
    def tris(s): return sum(len(p['F']) for p in s.parts)

def smooth_normals(P, F, ref=None):
    """area weighted, welded by position"""
    key = np.round(P * 20000).astype(np.int64); _, inv = np.unique(key, axis=0, return_inverse=True); inv = inv.ravel(); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]]); acc = np.zeros((inv.max() + 1, 3))
    for k in range(3): np.add.at(acc, inv[F[:, k]], fn)
    n = nrm(acc[inv])
    if ref is not None: bad = (n * ref).sum(1) < 0.55; n[bad] = ref[bad] # keep hard creases where the source had them
    return n

# ---- sections: (points, normals, arc length, open?) ; CCW = outward -----------------------------------------------------
def section(pts, closed=True, ang=35):
    p = np.asarray(pts, float)
    if closed: p = np.concatenate([p, p[:1]])
    d = np.diff(p, axis=0); ln = np.linalg.norm(d, axis=1); d = d[ln > 1e-9]; p = p[np.r_[True, ln > 1e-9]]; fn = nrm(np.stack([d[:, 1], -d[:, 0]], -1)); L = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]
    sp, sn, sl = [], [], []; n = len(fn)
    for i in range(len(p)):
        a = fn[i - 1] if i > 0 else (fn[-1] if closed else fn[0]); b = fn[i] if i < n else (fn[0] if closed else fn[-1])
        if np.degrees(np.arccos(np.clip(a @ b, -1, 1))) > ang:
            if i > 0: sp.append(p[i]); sn.append(a); sl.append(L[i])
            if i < n: sp.append(p[i]); sn.append(b); sl.append(L[i])
        else: sp.append(p[i]); sn.append(nrm(a + b)); sl.append(L[i])
    return np.array(sp), np.array(sn), np.array(sl), not closed
def circle(r, n=8, ry=None): t = np.arange(n) / n * 2 * np.pi; return section(np.stack([r * np.cos(t), (ry or r) * np.sin(t)], -1), True, 95)
def rrect(w, h, r=0.004, k=2):
    if r <= 0 or k == 0: return section([(w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, -h / 2)], True, 40)
    p = []
    for cx, cy, a0 in ((w / 2 - r, -h / 2 + r, -90), (w / 2 - r, h / 2 - r, 0), (-w / 2 + r, h / 2 - r, 90), (-w / 2 + r, -h / 2 + r, 180)):
        for i in range(k + 1): a = np.radians(a0 + 90 * i / k); p.append((cx + r * np.cos(a), cy + r * np.sin(a)))
    return section(p, True, 50)
def channel(w, h, t=0.005): # C channel opening toward -x
    return section([(w / 2, -h / 2), (w / 2, h / 2), (-w / 2, h / 2), (-w / 2, h / 2 - t), (w / 2 - t, h / 2 - t), (w / 2 - t, -h / 2 + t), (-w / 2, -h / 2 + t), (-w / 2, -h / 2)], True, 30)
def smoothpath(pts, r=0.05, n=4, closed=False):
    """3D polyline with rounded corners"""
    p = [np.array(a, float) for a in pts]; out = []; N = len(p)
    for i in range(N):
        if not closed and i in (0, N - 1): out.append(p[i]); continue
        a, b, c = p[i - 1], p[i], p[(i + 1) % N]; d0, d1 = a - b, c - b; l0, l1 = np.linalg.norm(d0), np.linalg.norm(d1); t = min(r, l0 * 0.48, l1 * 0.48); s0 = b + d0 / l0 * t; s1 = b + d1 / l1 * t
        for k in range(n + 1): f = k / n; out.append((1 - f) ** 2 * s0 + 2 * f * (1 - f) * b + f * f * s1)
    return np.array(out)
def arcpath(c, r, a0, a1, n, plane='zy'):
    t = np.radians(np.linspace(a0, a1, n)); u, v = r * np.cos(t), r * np.sin(t); c = np.asarray(c, float); o = np.zeros((n, 3)); i, j = 'xyz'.index(plane[0]), 'xyz'.index(plane[1]); o[:, i] = u; o[:, j] = v; return o + c
