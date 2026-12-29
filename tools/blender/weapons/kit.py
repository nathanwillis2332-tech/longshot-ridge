"""Hard-surface modelling kit (numpy). Local space: +Z muzzle, +Y up, +X left. Every function returns (V, F, E) where E is an edge-wear flag."""
import sys, os, numpy as np
sys.path.insert(0, os.path.join(os.path.dirname(__file__), '..', 'human'))
import bpy
from mathutils.geometry import tessellate_polygon
from mathutils import Vector
from lib.rt import BVH, render
from lib.glb import Glb

CFG = dict(k=1.)
def rline(pts, r=.002, seg=2, guard=.004, closed=False):
    P = [tuple(p) for p in pts]; n = len(P); O = []; E = []
    for i, p in enumerate(P):
        c = np.array(p[:2], float); rr = p[2] if len(p) > 2 else r
        if not closed and i in (0, n - 1): O.append(c); E.append(0.); continue
        a = np.array(P[(i - 1) % n][:2], float) - c; b = np.array(P[(i + 1) % n][:2], float) - c; la, lb = np.linalg.norm(a), np.linalg.norm(b)
        if la < 1e-9 or lb < 1e-9: continue
        a /= la; b /= lb; turn = np.pi - np.arccos(np.clip(a @ b, -1, 1))
        if turn < .3 or rr <= 0: O.append(c); E.append(1. if turn > .45 else 0.); continue
        t = min(rr * np.tan(turn / 2), .42 * la, .42 * lb); R = t / np.tan(turn / 2)
        m = a + b; m /= np.linalg.norm(m); cc = c + m * np.hypot(R, t); g = guard
        if .5 * la > t + g: O.append(c + a * (t + g)); E.append(0.)
        s0 = c + a * t - cc; s1 = c + b * t - cc; a0 = np.arctan2(s0[1], s0[0]); da = (np.arctan2(s1[1], s1[0]) - a0 + np.pi) % (2 * np.pi) - np.pi
        k = max(1, seg if turn > .6 else 1)
        for j in range(k + 1): q = a0 + da * j / k; O.append(cc + R * np.array([np.cos(q), np.sin(q)])); E.append(1.)
        if .5 * lb > t + g: O.append(c + b * (t + g)); E.append(0.)
    return np.array(O), np.array(E)
def area(P): x, y = P[:, 0], P[:, 1]; return .5 * np.sum(x * np.roll(y, -1) - np.roll(x, -1) * y)
def inset(P, d):
    a = P - np.roll(P, 1, 0); b = np.roll(P, -1, 0) - P; a /= np.maximum(np.linalg.norm(a, axis=1, keepdims=True), 1e-9); b /= np.maximum(np.linalg.norm(b, axis=1, keepdims=True), 1e-9)
    n = np.stack([-(a[:, 1] + b[:, 1]), a[:, 0] + b[:, 0]], 1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); c = np.maximum(np.abs(n[:, 0] * -a[:, 1] + n[:, 1] * a[:, 0]), .4)
    Q = P + n * (d / c)[:, None]
    # collapse runs of segments that flipped (inset larger than the corner radius)
    for _ in range(3):
        e0 = np.roll(P, -1, 0) - P; e1 = np.roll(Q, -1, 0) - Q; bad = (e0 * e1).sum(1) < 0
        if not bad.any(): break
        k = len(P); st = [i for i in range(k) if bad[i] and not bad[i - 1]]
        for i in st:
            j = i
            while bad[j % k] and j < i + k: j += 1
            ix = np.arange(i, j + 1) % k; Q[ix] = Q[ix].mean(0)
    return Q
def tess(rings):
    vl = []; mp = []; o0 = 0
    for r in rings:
        k = [i for i in range(len(r)) if np.abs(r[i] - r[i - 1]).max() > 1e-7]; vl.append([Vector((r[i][0], r[i][1], 0)) for i in k]); mp += [i + o0 for i in k]; o0 += len(r)
    T = tessellate_polygon(vl) if len(vl[0]) > 2 else []; T = [tuple(mp[i] for i in t) for t in T]; P = np.concatenate(rings); o = []
    for t in T:
        a, b, c = P[t[0]], P[t[1]], P[t[2]]; ar = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])
        if abs(ar) > 1e-12: o.append(t if ar > 0 else (t[0], t[2], t[1]))
    return np.array(o).reshape(-1, 3).astype(int)
def grid(nr, nc, wrap=True, off=0, flip=False):
    F = []; m = nc if wrap else nc - 1
    r = np.arange(nr - 1)[:, None]; c = np.arange(m)[None]; c1 = (c + 1) % nc; a = r * nc + c; b = r * nc + c1; d = (r + 1) * nc + c; e = (r + 1) * nc + c1
    F = np.concatenate([np.stack([a, b, e], -1).reshape(-1, 3), np.stack([a, e, d], -1).reshape(-1, 3)]) + off
    return F[:, ::-1] if flip else F
def extrude(poly, x0, x1, b=.0012, r=.002, holes=(), seg=2, guard=.004, hr=None, axis='x', capguard=True):
    """2D polygon in (z, y) [or (x, y) for axis='z', (x, z) for axis='y'] extruded along the remaining axis."""
    rings = []; Vs = []; Fs = []; Es = []; off = 0; capA = []; capB = []; q = np.array([p[:2] for p in poly]); sz = np.sort([*(q.max(0) - q.min(0)), abs(x1 - x0)])
    if CFG['k'] < 1 and (sz[1] < .016 or sz[2] < .03): seg = 1; guard = 1.; capguard = False
    if capguard:
        P, _ = rline(poly, r, seg, guard, True); P = P if area(P) > 0 else P[::-1]; Q = inset(P, b + guard); bb = P.max(0) - P.min(0)
        if min(bb) < 3 * (b + guard) or area(Q) < .25 * area(P): capguard = False
    for hi, src in enumerate([poly, *holes]):
        P, e = rline(src, (hr if hi and hr is not None else r), seg, guard, True)
        if (area(P) < 0) != (hi > 0): P, e = P[::-1], e[::-1]
        L = x1 - x0; bb = min(b, L * .3); g = min(guard * .8, L * .2)
        lay = [(x0, bb, .9), (x0 + bb, 0, None)] + ([(x0 + bb + g, 0, -1), (x1 - bb - g, 0, -1)] if L > 2 * (bb + g) + 1e-4 else []) + [(x1 - bb, 0, None), (x1, bb, .9)]
        if capguard: lay = [(x0, bb + g, 0)] + lay + [(x1, bb + g, 0)]
        n = len(P); V = []; E = []
        for x, d, f in lay:
            Q = inset(P, d) if d else P; V.append(np.column_stack([np.full(n, x), Q])); E.append(np.full(n, f) if f is not None and f >= 0 else (e if f == -1 else np.maximum(e, 1.)))
        rings.append((V[0][:, 1:], V[-1][:, 1:])); capA.append(np.arange(n) + off); capB.append(np.arange(n) + off + n * (len(lay) - 1))
        Vs.append(np.concatenate(V)); Es.append(np.concatenate(E)); Fs.append(grid(len(lay), n, True, off)); off += n * len(lay)
    ia = np.concatenate(capA); ib = np.concatenate(capB); Fs.append(ia[tess([r[0] for r in rings])[:, ::-1]]); Fs.append(ib[tess([r[1] for r in rings])])
    V = np.concatenate(Vs); F = np.concatenate(Fs); E = np.concatenate(Es)
    if axis == 'x': V = np.column_stack([V[:, 0], V[:, 2], V[:, 1]]); F = F[:, ::-1]
    elif axis == 'z': V = np.column_stack([V[:, 1], V[:, 2], V[:, 0]])
    else: V = np.column_stack([V[:, 1], V[:, 0], V[:, 2]]); F = F[:, ::-1]
    return fixwind(V, F, E)
def fixwind(V, F, E):
    t = V[F]; vol = np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum(); return V, (F[:, ::-1] if vol < 0 else F), E
def box(c, s, b=.0012, r=.0015, axis='x', **k):
    c = np.array(c, float); h = np.array(s, float) / 2; o = dict(x=(0, 2, 1), z=(2, 0, 1), y=(1, 0, 2))[axis]; e, p, q = o
    P = [(c[p] - h[p], c[q] - h[q]), (c[p] + h[p], c[q] - h[q]), (c[p] + h[p], c[q] + h[q]), (c[p] - h[p], c[q] + h[q])]
    return extrude(P, c[e] - h[e], c[e] + h[e], b, r, axis=axis, **k)
def lathe(prof, n=32, r=.0008, seg=2, guard=.003, mod=None, c=(0, 0, 0), axis='z', phase=0., raw=False):
    """prof: [(z, radius[, corner radius])]"""
    n = n if mod is not None else max(6, int(round(n * CFG['k'] / 2)) * 2)
    if CFG['k'] < 1 and max(p[1] for p in prof) < .012: guard = 1.; seg = 1
    if raw: P = np.array([p[:2] for p in prof], float); e = np.zeros(len(P))
    else: P, e = rline(prof, r, seg, guard)
    th = np.arange(n) / n * 2 * np.pi + phase; R = np.repeat(np.maximum(P[:, 1:2], 1e-5), n, 1)
    if mod is not None: R = R + mod(P[:, 0:1], th[None])
    V = np.stack([R * np.cos(th), R * np.sin(th), np.repeat(P[:, 0:1], n, 1)], -1).reshape(-1, 3); F = grid(len(P), n)
    t = V[F]; F = F[np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-12]
    V, F, E = fixwind(V, F, np.repeat(e, n))
    if axis == 'y': V = V[:, [1, 2, 0]]
    if axis == 'x': V = V[:, [2, 0, 1]]
    return V + np.array(c), F, E
def frames(P, up=(0, 1, 0)):
    P = np.asarray(P, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.array(up, float); U = []
    for t in T: u = u - t * (u @ t); u /= np.linalg.norm(u); U.append(u.copy())
    U = np.array(U); return T, U, np.cross(U, T)
def spline(P, n):
    from scipy.interpolate import CubicSpline
    P = np.asarray(P, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return CubicSpline(s, P)(np.linspace(0, s[-1], n))
def tube(path, r=.004, n=10, sec=None, up=(0, 1, 0), cap=True, edge=0., rs=None):
    """sweep; sec = (m,2) section points (side, up) or circle radius r"""
    P = np.asarray(path, float); T, U, S = frames(P, up)
    if sec is None: a = np.arange(n) / n * 2 * np.pi; sec = np.stack([np.cos(a), np.sin(a)], 1) * r
    sec = np.asarray(sec); m = len(sec); k = np.ones(len(P)) if rs is None else np.asarray(rs)
    V = (P[:, None] + (S[:, None] * sec[None, :, :1] + U[:, None] * sec[None, :, 1:]) * k[:, None, None]).reshape(-1, 3); F = grid(len(P), m)
    if cap:
        c0, c1 = len(V), len(V) + 1; V = np.concatenate([V, P[:1], P[-1:]]); a = np.arange(m); b = (a + 1) % m; l = (len(P) - 1) * m
        F = np.concatenate([F, np.stack([b, a, np.full(m, c0)], 1), np.stack([a + l, b + l, np.full(m, c1)], 1)])
    return fixwind(V, F, np.full(len(V), edge))
def loft(secs, n=20, sub=3, cap=True):
    """secs: [(center(3), halfw(x), halfh, exponent, tilt)] ; section plane normal follows the centre line, first axis is X."""
    from scipy.interpolate import PchipInterpolator
    A = np.array([[*c, w, h, e] for c, w, h, e in secs], float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(A[:, :3], axis=0), axis=1))]
    q = np.concatenate([np.linspace(s[i], s[i + 1], sub, endpoint=False) for i in range(len(s) - 1)] + [[s[-1]]]); B = PchipInterpolator(s, A)(q); T = np.gradient(B[:, :3], axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True)
    X = np.array([1., 0, 0]); a = np.arange(n) / n * 2 * np.pi; V = []
    for b, t in zip(B, T):
        u = np.cross(t, X); u /= np.linalg.norm(u); co, si = np.cos(a), np.sin(a); p = 2 / b[5]
        V.append(b[:3] + (np.sign(co) * np.abs(co) ** p * b[3])[:, None] * X + (np.sign(si) * np.abs(si) ** p * b[4])[:, None] * u)
    V = np.concatenate(V); F = grid(len(B), n)
    if cap:
        # rounded ends: an inset ring plus centre fan
        for end, (b, t) in ((0, (B[0], -T[0])), (1, (B[-1], T[-1]))):
            base = np.arange(n) + (len(B) - 1) * n * end; R = V[base]; k = min(b[3], b[4]); o = len(V)
            r1 = b[:3] + (R - b[:3]) * .9 + t * k * .16; r2 = b[:3] + (R - b[:3]) * .6 + t * k * .26; V = np.concatenate([V, r1, r2, [b[:3] + t * k * .3]]); j = np.arange(n); j1 = (j + 1) % n
            for x, y in ((base, o), (np.arange(n) + o, o + n)):
                q0 = np.stack([x[j], x[j1], y + j1], 1); q1 = np.stack([x[j], y + j1, y + j], 1); F = np.concatenate([F, *( (q0, q1) if end else (q0[:, ::-1], q1[:, ::-1]))])
            f = np.stack([o + n + j, o + n + j1, np.full(n, o + 2 * n)], 1); F = np.concatenate([F, f if end else f[:, ::-1]])
    return fixwind(V, F, np.zeros(len(V)))
def ribbon(path, normals, w, t=.0015, jag=0., seed=0, side=None):
    """flat strap following a path; normals = outward direction per point"""
    P = np.asarray(path, float); N = np.asarray(normals, float); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); N = N - T * (N * T).sum(1, keepdims=True); N /= np.linalg.norm(N, axis=1, keepdims=True); S = np.cross(N, T)
    rg = np.random.default_rng(seed); wl = w / 2 * (1 + jag * rg.normal(size=len(P))); wr = w / 2 * (1 + jag * rg.normal(size=len(P)))
    sec = [(-1, 0, 1), (-.93, 1.1, 1), (0, 1.3, 0), (.93, 1.1, 1), (1, 0, 1)]
    V = np.stack([P + S * (np.where(a < 0, wl, wr) * a)[:, None] + N * (t * h) for a, h, _ in sec], 1).reshape(-1, 3); E = np.tile([.0 * s[2] for s in sec], len(P)); F = grid(len(P), len(sec))
    V, F, E = fixwind(V, F, E); return V, F, E
def move(g, t=(0, 0, 0), rx=0, ry=0, rz=0, s=1., pivot=(0, 0, 0)):
    V, F, E = g; p = np.array(pivot, float); V = (V - p) * s
    for a, (i, j) in ((rx, (1, 2)), (ry, (2, 0)), (rz, (0, 1))):
        if a: c, q = np.cos(a), np.sin(a); W = V.copy(); W[:, i] = V[:, i] * c - V[:, j] * q; W[:, j] = V[:, i] * q + V[:, j] * c; V = W
    if np.any(np.array(s) < 0) and np.prod(np.broadcast_to(s, 3)) < 0: F = F[:, ::-1]
    return V + p + np.array(t, float), F, E
def mirror(g): V, F, E = g; return V * [-1, 1, 1], F[:, ::-1], E

class Model:
    """named nodes each holding parts with material ids"""
    def __init__(s): s.nodes = {}; s.order = []
    def node(s, name, pivot=(0, 0, 0), extras=None, parent=None):
        if name not in s.nodes: s.nodes[name] = dict(pivot=np.array(pivot, float), parts=[], extras=extras or {}, parent=parent); s.order.append(name)
        return s.nodes[name]
    def add(s, node, mat, g, seed=0., edge=None):
        V, F, E = g; s.nodes[node]['parts'].append((np.asarray(V, float), np.asarray(F), np.asarray(E, float) if edge is None else np.full(len(V), edge), mat, seed)); return s
    def report(s, top=18):
        L = [(len(p[1]), n, p[3], tuple(np.round(p[0].mean(0), 3))) for n in s.order for p in s.nodes[n]['parts']]; L.sort(key=lambda a: -a[0]); print(sum(a[0] for a in L)); [print(a) for a in L[:top]]
    def bake(s, angle=38, ao_n=40, maxd=.07, budget=None, skip_ao=()):
        """merge, split normals, compute AO against the whole weapon at rest"""
        allV = []; allF = []; o = 0; out = {}
        for n in s.order:
            for V, F, E, m, sd in s.nodes[n]['parts']: allV.append(V); allF.append(F + o); o += len(V)
        W = np.concatenate(allV); G = np.concatenate(allF); bvh = BVH(W, G)
        for n in s.order:
            pr = s.nodes[n]['parts']
            if not pr: continue
            o = 0; Vs, Fs, Es, Ms, Ss = [], [], [], [], []
            for V, F, E, m, sd in pr: Vs.append(V); Fs.append(F + o); Es.append(E); Ms.append(np.full(len(V), m)); Ss.append(np.full(len(V), sd)); o += len(V)
            V, F, E, M, S = np.concatenate(Vs), np.concatenate(Fs), np.concatenate(Es), np.concatenate(Ms), np.concatenate(Ss)
            V, N, F, src = split(V, F, angle, M); E, M, S = E[src], M[src], S[src]
            ao = bvh.ao(V, N, ao_n, maxd); out[n] = dict(V=V, N=N, F=F, E=E, M=M, S=S, AO=ao, pivot=s.nodes[n]['pivot'], extras=s.nodes[n]['extras'], parent=s.nodes[n]['parent'])
        for n in s.order:
            if n not in out: out[n] = dict(V=None, pivot=s.nodes[n]['pivot'], extras=s.nodes[n]['extras'], parent=s.nodes[n]['parent'])
        return out
def split(V, F, angle, M):
    # weld by position+material, area weighted normals inside smoothing angle
    key = np.round(np.column_stack([V, M * 1.0]) * [1e5, 1e5, 1e5, 1]).astype(np.int64); u, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); W = inv[F]
    t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); ar = np.linalg.norm(fn, axis=1); ok = (ar > 1e-13) & (W[:, 0] != W[:, 1]) & (W[:, 1] != W[:, 2]) & (W[:, 0] != W[:, 2]); F, W, fn, ar = F[ok], W[ok], fn[ok], ar[ok]; un = fn / ar[:, None]
    nf = len(F); corner_v = W.reshape(-1); corner_f = np.repeat(np.arange(nf), 3); order = np.argsort(corner_v, kind='stable'); cv = corner_v[order]; cf = corner_f[order]; st = np.searchsorted(cv, np.arange(len(u) + 1)); ca = np.cos(np.radians(angle))
    CN = np.empty((nf * 3, 3)); 
    for v in range(len(u)):
        a, b = st[v], st[v + 1]
        if a == b: continue
        f = cf[a:b]; d = un[f] @ un[f].T > ca; n = d @ fn[f]; CN[order[a:b]] = n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    k2 = np.column_stack([corner_v, np.round(CN * 200).astype(np.int64)]); _, fi, iv = np.unique(k2, axis=0, return_index=True, return_inverse=True); iv = iv.reshape(-1)
    return V[F.reshape(-1)[fi]].astype(np.float32), CN[fi].astype(np.float32), iv.reshape(-1, 3), F.reshape(-1)[fi]
def export(lods, path, sockets=None, extras=None, glassmat=6):
    """lods: list of baked dicts. LOD1+ go to nodes suffixed _LOD1. Glass triangles become their own mesh."""
    g = Glb(); mo = g.mat('gun'); mg = g.mat('glass', (.05, .06, .08, .5)); root = g.node('root', extras=extras); idx = {}; tri = []
    for li, bk in enumerate(lods):
        cnt = 0
        for n, d in bk.items():
            if li == 0: p = d['parent']; pp = bk[p]['pivot'] if p else 0; idx[n] = g.node(n, idx[p] if p else root, d['pivot'] - pp, extras=d['extras'] or None)
            if d['V'] is None: continue
            col = np.stack([d['M'] * 8, np.clip(d['E'], 0, 1) * 255, np.clip(d['AO'], 0, 1) * 255, (d['S'] % 1) * 255], 1).round().astype(np.uint8); fm = d['M'][d['F'][:, 0]]; cnt += len(d['F'])
            for tag, sel, mt in (('body', fm != glassmat, mo), ('glass', fm == glassmat, mg)):
                if not sel.any(): continue
                u, iv = np.unique(d['F'][sel], return_inverse=True); m, c, s = g.mesh(f'{n}_{tag}{li}', d['V'][u] - d['pivot'], d['N'][u], iv.reshape(-1, 3), mt, attrs=dict(COLOR_0=col[u])); g.node(f'{n}_{tag}_LOD{li}', idx[n], c, mesh=m, scale=(s, s, s))
        tri.append(cnt)
    for k, v in (sockets or {}).items(): p = v.get('parent') if isinstance(v, dict) else None; pos = np.array(v['pos'] if isinstance(v, dict) else v, float); g.node(k, idx[p] if p else root, pos - (lods[0][p]['pivot'] if p else 0))
    b = g.save(path); print(os.path.basename(path), 'tris', tri, 'KB', b // 1024); return tri
PAL = np.array([[.05, .052, .055], [.30, .26, .19], [.025, .025, .026], [.045, .047, .045], [.55, .40, .16], [.50, .24, .12], [.03, .05, .09], [.24, .22, .13], [.22, .11, .05], [.42, .42, .41], [.035, .036, .04], [.16, .15, .10], [.12, .14, .08], [.32, .25, .14], [.01, .01, .01], [.62, .58, .50]])
def preview(bk, path, view=(1, .15, .1), c=None, h=None, size=(1200, 500), hide=(), **k):
    Vs, Fs, Ns, Cs, As, o = [], [], [], [], [], 0
    for n, d in bk.items():
        if d['V'] is None or n in hide: continue
        Vs.append(d['V']); Ns.append(d['N']); Fs.append(d['F'] + o); o += len(d['V']); As.append(d['AO']); Cs.append(np.maximum(PAL[d['M']], .02) * (1 + 1.2 * d['E'][:, None] * (d['M'][:, None] != 7)))
    return render(np.concatenate(Vs), np.concatenate(Fs), path, view, N=np.concatenate(Ns), color=np.concatenate(Cs), ao=np.concatenate(As), center=c, height=h, size=size, spec=.12, **k)
