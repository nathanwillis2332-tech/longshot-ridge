"""Boots, sandals, load-carrying gear, collars. Every piece is sculpted dense; forge.py makes the game mesh and maps."""
from headgear import *
sys.path.insert(0, HERE + '../weapons')
import kit as K
AX = np.array([0., 0, -.005])
class Outer:
    """smoothed outer radius of each top around a vertical axis: r(top, angle, y)"""
    def __init__(s):
        p = f'{CACHE}/outer.npz'; s.na, s.ys = 96, np.linspace(.80, 1.46, 45); a = np.arange(s.na) / s.na * 2 * np.pi; s.tab = {}
        src = [f'{CACHE}/g_{t}.npz' for t in ('shirt', 'rolled', 'jacket', 'tunic', 'trousers')]
        if os.path.exists(p) and os.path.getmtime(p) > max(os.path.getmtime(q) for q in src): z = np.load(p); s.tab = {k: z[k] for k in z.files}; return
        from scipy.ndimage import gaussian_filter, maximum_filter
        for t in ('shirt', 'rolled', 'jacket', 'tunic', 'trousers'):
            P0, X, F = load(t); arm = WT.region(P0)[:, 1:3].sum(1) > .55 if t != 'trousers' else np.zeros(len(P0), bool); F = F[~arm[F].any(1)]; b = BVH(X, F); Yg, Ag = np.meshgrid(s.ys, a, indexing='ij'); O = np.stack([0 * Yg, Yg, 0 * Yg + AX[2]], -1).reshape(-1, 3); D_ = np.stack([np.sin(Ag), 0 * Ag, np.cos(Ag)], -1).reshape(-1, 3)
            # march from outside inwards so the outermost layer wins
            h = .5 - b.hit(O + D_ * .5, -D_, .5); h = np.where(h < -1, np.nan, h).reshape(Yg.shape)
            for i in range(len(s.ys)): r = h[i]; ok = np.isfinite(r); h[i] = np.interp(np.arange(s.na), np.nonzero(ok)[0], r[ok], period=s.na) if ok.any() else np.nan
            for i in range(len(s.ys) - 1, -1, -1):
                if not np.isfinite(h[i]).all(): h[i] = h[min(i + 1, len(s.ys) - 1)] if i + 1 < len(s.ys) and np.isfinite(h[min(i + 1, len(s.ys) - 1)]).all() else np.nan
            for i in range(1, len(s.ys)): 
                if not np.isfinite(h[i]).all(): h[i] = h[i - 1]
            h = maximum_filter(h, (3, 3), mode=('nearest', 'wrap')); s.tab[t] = gaussian_filter(h, (1.6, 1.6), mode=('nearest', 'wrap'))
        s.tab['shirt'] = np.maximum(s.tab['shirt'], np.where(s.ys[:, None] < 1.03, s.tab['trousers'] + .003, 0)); np.savez(p, **s.tab)
    def r(s, t, a, y):
        from scipy.ndimage import map_coordinates
        return map_coordinates(s.tab[t], [np.clip((np.asarray(y) - s.ys[0]) / (s.ys[1] - s.ys[0]), 0, len(s.ys) - 1), (np.asarray(a) / (2 * np.pi) * s.na) % s.na], order=1, mode='grid-wrap')
    def p(s, a, y, off=.0, t='shirt'): a = np.asarray(a, float); y = np.asarray(y, float); r = s.r(t, a, y) + off; return np.stack([np.sin(a) * r, y, AX[2] + np.cos(a) * r], -1)
    def n(s, a, y, t='shirt'): e = .04; d = s.p(a + e, y, t=t) - s.p(a - e, y, t=t); u = s.p(a, np.asarray(y) + .02, t=t) - s.p(a, np.asarray(y) - .02, t=t); n = np.cross(u, d); return n / np.linalg.norm(n, axis=-1, keepdims=True)
_o = None
def outer():
    global _o; _o = _o or Outer(); return _o
def mesh_of(S, lo, hi, h, it=3): V, F = S.grid(lo, hi, h, margin=.012).mesh(); V = smooth(V, F, it); return V, F
def orient(V, pos, n, up=(0, 1, 0)):
    """local x=right(+X side), y=up, z=outward"""
    n = np.asarray(n, float); n = n / np.linalg.norm(n); u = np.array(up, float); u -= n * (u @ n); u /= np.linalg.norm(u); s = np.cross(u, n); return V[:, :1] * s + V[:, 1:2] * u + V[:, 2:] * n + pos
def strap(path_a, w=.038, t=.0026, n=90, top='shirt', off=.0015, up=None):
    """webbing across the torso: control points (angle deg, y) or 3D points; stays on the outer surface, bridging hollows"""
    o = outer(); P = np.array([o.p(np.radians(q[0]), q[1]) if len(q) == 2 else q for q in path_a], float); C = spline3(P, n); closed = np.linalg.norm(C[0] - C[-1]) < .02
    for _ in range(25):
        a = np.arctan2(C[:, 0], C[:, 2] - AX[2]); r = np.hypot(C[:, 0], C[:, 2] - AX[2]); m = C[:, 1] < 1.44; tgt = o.r(top, a, np.minimum(C[:, 1], 1.46)) + off; f = np.where(m & (r < tgt), tgt / np.maximum(r, .01), 1); C[:, 0] *= f; C[:, 2] = AX[2] + (C[:, 2] - AX[2]) * f
        Cs = C.copy(); Cs[1:-1] = (C[:-2] + C[2:]) / 2; 
        if closed: Cs[0] = Cs[-1] = (C[1] + C[-2]) / 2
        C = C * .5 + Cs * .5
    bf = field(); g = bf.grad(C, .02); V, F, E = K.ribbon(C, g, w, t); return V, F
def pouch(w, h, d, flap=.42, seed=0, strapw=.018, mags=False):
    """sewn pouch, z=0 against the body; returns dense mesh in local space"""
    S = Sculpt(); S.box((0, 0, d / 2), (w / 2, h / 2, d / 2), r=.009, k=.004); S.ell((0, -.05 * h, d * .80), (w * .46, h * .46, d * .38), k=.018)
    if mags: [S.seg((x, -h * .40, d * .80), (x, h * .30, d * .80), w * .13, w * .12, .010, side=(1, 0, 0), sc=1.3) for x in (-w * .23, w * .23)]
    if flap:
        fy = h / 2 - h * flap; S.box((0, h / 2 - h * flap / 2 + .004, d * .56 + .004), (w / 2 + .0025, h * flap / 2, d * .5 + .003), r=.007, k=.0015); S.box((0, h / 2 + .003, d * .5), (w / 2 + .0025, .0028, d * .52), r=.002, k=.002)
        S.box((0, fy - .004, d + .0075), (strapw / 2, h * .13, .0016), r=.001, k=.0008); S.ell((0, fy - .012, d + .0098), (.0062, .0062, .0026), k=.0006)
    V, F = mesh_of(S, (-w / 2 - .012, -h / 2 - .012, -.01), (w / 2 + .012, h / 2 + .016, d + .024), .0014); N = Noise(seed + 40); Nn = vnormals(V, F); V = V + Nn * ((.0011 * N.fbm(V, 34, 3) + .0006 * N.fbm(V, 90, 2)) * ss(-.002, .012, V[:, 2]))[:, None]; return V, F
def boot():
    """left boot: leather/suede upper with toe cap, quarter seams, padded collar, laces and cleated sole"""
    S = Sculpt(); an = L('foot'); c = .106
    S.seg((c, .262, -.018), (c, .120, -.020), .0555, .0485, .02, side=(0, 0, 1), sc=1.12); S.seg((c, .135, -.022), (c, .062, -.030), .046, .044, .03); S.ell((c, .046, -.044), (.0375, .046, .042), k=.02); S.seg((c, .088, -.002), (.110, .044, .105), .0440, .0310, .035, side=(1, 0, 0), sc=1.10); S.ell((.112, .036, .128), (.0480, .0285, .052), k=.02); S.ell((.110, .038, .158), (.0410, .0265, .040), k=.02); S.ell((.128, .030, .07), (.030, .026, .07), k=.02)
    S.cut((0, -1, 0), -.020, .004); V, F = mesh_of(S, (.03, -.01, -.12), (.19, .30, .23), .0018); N = Noise(77); V, F = clip(V, F, (0, 1, .05), .243); Nn = vnormals(V, F); x, y, z = V.T
    cr = lambda s, w: np.exp(-(s / w) ** 2); h = -.0030 * cr(z - .098 + .25 * (y - .05) + .006 * np.sin(x * 160), .0045) * ss(.040, .062, y) - .0022 * cr(z - .113 + .2 * (y - .05), .0035) * ss(.040, .055, y) ; fr = ss(-.02, .02, z)
    for y0, a in ((.108, .0032), (.128, .0040), (.150, .0030), (.092, .0025)): h += -a * cr(y - y0 - .35 * (z + .02) + .004 * np.sin(x * 120 + y0 * 300), .0052) + a * .8 * cr(y - y0 - .012 - .35 * (z + .02), .0065)
    h += .0030 * ss(.226, .232, y - .05 * z * -1) ; h += .0012 * N.fbm(V, 40, 3) ; tc = z - .137 + .9 * (x - .112) ** 2 * 10; h += .0016 * ss(-.001, .001, tc); hq = (z + .062 - .45 * (y - .06)); h += .0015 * ss(.001, -.001, hq) * ss(.16, .15, y); tg = (z < .128) & (np.abs(x - .108 - .02 * ss(.09, .15, z) * .2) < .0145 + .004 * ss(.05, .2, y)) & (z > -.005) & (y > .058); h -= .0024 * tg
    V = V + Nn * h[:, None]; V = smooth(V, F, 1, .4)
    # sole
    out = [(.080, -.092), (.064, -.070), (.066, -.030), (.073, .02), (.066, .07), (.060, .115), (.066, .155), (.084, .186), (.108, .198), (.134, .190), (.154, .165), (.163, .125), (.160, .08), (.150, .03), (.146, -.03), (.148, -.070), (.132, -.092)]
    from scipy.interpolate import CubicSpline
    q = np.array(out + out[:1]); t = np.linspace(0, 1, len(q)); po = CubicSpline(t, q, bc_type='periodic')(np.linspace(0, 1, 90, endpoint=False)); base = [(x, z, 0) for x, z in po]; mk = lambda s, y0, y1, b: K.extrude([(.108 + (x - .108) * s, .053 + (z - .053) * s, 0) for x, z, _ in base], y0, y1, b, 0, axis='y', guard=1., capguard=False)
    So = [mk(1.0, .008, .021, .002), mk(1.035, .019, .029, .002)]
    for i, z in enumerate(np.arange(-.080, .19, .0165)):
        if .0 < z < .028: continue
        k = np.array([p for p in po if abs(p[1] - z) < .008]); x0, x1 = k[:, 0].min() + .002, k[:, 0].max() - .002; m = (x0 + x1) / 2; So += [K.box(((x0 + m) / 2 - .001, .005, z), (m - x0 - .006, .010, .0095), .0012, .001, guard=1., capguard=False), K.box(((x1 + m) / 2 + .001, .005, z), (x1 - m - .006, .010, .0095), .0012, .001, guard=1., capguard=False)]
    sV = np.concatenate([g[0] for g in So]); o = np.cumsum([0] + [len(g[0]) for g in So]); sF = np.concatenate([g[1] + o[i] for i, g in enumerate(So)])
    # laces: criss-cross plus bow, riding on the tongue
    bv = BVH(V, F); La = []
    def on(p, off=.0022): p = np.asarray(p, float); d = np.array([0, -.55, -.83]) if False else np.array([0, -.5, -.866]); s = p - d * .15; h = bv.hit(s, np.tile(d, (len(p), 1)), .4); return s + d * np.where(h < 1, h, .15)[:, None] - d * off
    row = [(.070, .1215), (.084, .098), (.099, .079), (.115, .064), (.133, .053), (.152, .046), (.172, .041), (.192, .037), (.211, .034)]
    for i in range(len(row) - 1):
        for s in (-1, 1): u = np.linspace(0, 1, 7); w = .0165; X = np.stack([.108 + s * w * (1 - 2 * u), row[i][0] + (row[i + 1][0] - row[i][0]) * u, row[i][1] + (row[i + 1][1] - row[i][1]) * u], 1); g = K.tube(on(X, .0024 + (.0015 if s > 0 else 0)), .0017, 5, up=(0, .8, .6)); La.append(g)
    top = on(np.array([[.108, .214, .034]]), .004)[0]
    for s in (-1, 1): La.append(K.tube(K.spline([top, top + [s * .018, .004, .010], top + [s * .030, -.012, .010], top + [s * .018, -.018, .009], top + [0, -.001, .004]], 14), .0016, 5, cap=False)); La.append(K.tube(K.spline([top, top + [s * .010, -.012, .011], top + [s * .014, -.034, .012], top + [s * .017, -.052, .012]], 9), .0016, 5))
    lV = np.concatenate([g[0] for g in La]); o = np.cumsum([0] + [len(g[0]) for g in La]); lF = np.concatenate([g[1] + o[i] for i, g in enumerate(La)]); return dict(upper=(V, F), sole=(sV, sF), laces=(lV, lF))
def sandal():
    out = [(.082, -.088), (.066, -.066), (.068, -.030), (.074, .02), (.066, .07), (.060, .115), (.064, .150), (.080, .188), (.104, .198), (.132, .186), (.156, .155), (.163, .120), (.158, .08), (.148, .03), (.144, -.03), (.146, -.066), (.130, -.088)]
    from scipy.interpolate import CubicSpline
    q = np.array(out + out[:1]); po = CubicSpline(np.linspace(0, 1, len(q)), q, bc_type='periodic')(np.linspace(0, 1, 56, endpoint=False)); G = [K.extrude([(x, z, 0) for x, z in po], -.006, .0065, .002, 0, axis='y', guard=1., capguard=False)]
    f = full(); fd = f.grid((.02, -.02, -.12), (.19, .26, .22), .002)
    def st(pts, w): 
        P = spline3(pts, 26)
        for _ in range(12): d = fd.at(P); P = P + fd.grad(P, .003) * (np.clip(.0028 - d, -.004, None) * .8)[:, None]; P[1:-1] = P[1:-1] * .6 + (P[:-2] + P[2:]) * .2
        return K.ribbon(P, fd.grad(P, .006), w, .0028)[:2]
    G = [(G[0][0], G[0][1])]; G += [st([(.062, .006, .095), (.070, .036, .088), (.108, .058, .070), (.146, .036, .080), (.160, .006, .088)], .026), st([(.064, .006, .120), (.076, .034, .112), (.110, .046, .102), (.145, .032, .100), (.161, .006, .098)], .020), st([(.066, .008, -.01), (.068, .06, -.02), (.080, .072, -.064), (.106, .070, -.082), (.132, .068, -.066), (.146, .055, -.02), (.146, .008, -.01)], .017), st([(.070, .050, -.018), (.086, .098, .024), (.108, .106, .032), (.130, .094, .020), (.144, .050, -.018)], .018)]
    G.append(K.box((.142, .080, .008), (.004, .020, .018), .001, .002, guard=1.)[:2]); o = np.cumsum([0] + [len(g[0]) for g in G]); return np.concatenate([g[0] for g in G]), np.concatenate([g[1] + o[i] for i, g in enumerate(G)])
def order_loop(F, V, sel):
    b = boundary(F); b = b[sel(V[b[:, 0]]) & sel(V[b[:, 1]])]; nx = {a: c for a, c in b}; s = b[0, 0]; L_ = [s]
    while nx.get(L_[-1]) is not None and nx[L_[-1]] != s and len(L_) < 5000: L_.append(nx[L_[-1]])
    return np.array(L_)
def collar(top, kind):
    """turn-down or band collar grown from the simulated neck edge"""
    P0, X, F = load(top); lp = order_loop(F, X, lambda p: (p[:, 1] > 1.38) & (np.abs(p[:, 0]) < .12) & (p[:, 1] > 1.40)); C = X[lp]; a = np.arctan2(C[:, 0], C[:, 2] + .010); o = np.argsort(a); from scipy.ndimage import gaussian_filter1d
    n = 72; g = .10 if kind == 'band' else .16; aa = np.linspace(g, 2 * np.pi - g, n); a = a[o] % (2 * np.pi); o2 = np.argsort(a); C = C[o][o2]; a = a[o2]; R = np.stack([np.interp(aa, a, C[:, i], period=2 * np.pi) for i in range(3)], 1); R = gaussian_filter1d(R, 1.6, axis=0, mode='nearest'); dr = np.stack([np.sin(aa), 0 * aa, np.cos(aa)], 1); fr = ss(1.1, .12, np.minimum(aa, 2 * np.pi - aa))  # 1 near the front opening
    if kind == 'band': sec = [(-.001, -.006), (.0030, -.004), (.0032, .012), (.0025, .026), (.0008, .0285), (-.0012, .026), (-.0010, .010), (-.0010, -.004)]; ln = np.zeros(n)
    elif kind == 'shirt': sec = [(-.0010, -.005), (.0015, .012), (.0010, .026), (.0050, .031), (.0100, .026), (.0145, .012), (.0180, -.004), (.0195, -.012), (.0170, -.0125), (.0145, -.004), (.0110, .012), (.0075, .022)]; ln = fr
    else: sec = [(-.0010, -.006), (.0030, .012), (.0040, .028), (.0085, .034), (.0150, .029), (.0220, .012), (.0290, -.010), (.0320, -.022), (.0290, -.0225), (.0245, -.010), (.0180, .010), (.0110, .024)]; ln = fr * 1.2
    sec = np.array(sec); fall = np.clip((np.arange(len(sec)) - 3) / 4, 0, 1) if kind != 'band' else np.zeros(len(sec)); N = Noise(5); V = []
    for j, (u, v) in enumerate(sec): q = R + dr * (u + ln[:, None] * fall[j] * .012) + np.array([0, 1, 0]) * (v - (ln * fall[j] * .020)[:, None]); q[:, 1:2] += (.0016 * np.sin(aa * 5 + 1))[:, None] * fall[j]; V.append(q)
    m = len(sec); V = np.stack(V, 1).reshape(-1, 3); r = np.arange(n - 1)[:, None] * m; c = np.arange(m)[None]; c1 = (c + 1) % m; A, B, Dd, E = (r + c).ravel(), (r + c1).ravel(), (r + m + c).ravel(), (r + m + c1).ravel(); F = np.concatenate([np.stack([A, B, E], 1), np.stack([A, E, Dd], 1)]); capf = []
    for e, fl in ((0, 0), ((n - 1) * m, 1)):
        for k in range(1, m // 2): q = [[e + k, e + k + 1, e + (m - k)], [e + k, e + (m - k), e + (m - k + 1) % m]]; capf += [f_[::-1] if fl else f_ for f_ in q]
    F = np.concatenate([F, np.array(capf)]); V, F = loop_subdivide(V, F); Vs = smooth(V, F, 2, .5); V, F, _ = K.fixwind(Vs, F, None); return V, F
def vest():
    """waistcoat over the tunic: offset torso shell with open front and bound edges"""
    P0, X, F = load('tunic'); R = WT.region(P0); arm = R[:, 1] + R[:, 2]; k = ((P0[:, 1] > .985) & (arm < .42))[F].all(1) ; V, Fv, P = compact(X, F[k], P0); A = adjacency(len(V), Fv); V = smooth(V, Fv, 6, .5, None, None, A)
    fo = lambda V: np.where(V[:, 2] > 0, .034 + .030 * ss(1.25, 1.42, V[:, 1]) - np.abs(V[:, 0]) , -.02); V, Fv, P = clip(V, Fv, fo, 0, P); V, Fv, P = clip(V, Fv, (0, -1, 0), -1.0, P); V, Fv, P = clip(V, Fv, neckhole(.100, 1.405, .092), 0, P); V, Fv, P = largest(V, Fv, 1, P); N = Noise(63); Nn = smooth_attr(vnormals(V, Fv).astype(float), Fv, len(V), 6); Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); X2 = V + Nn * (.0075 + .0022 * N.fbm(P, 22, 3))[:, None]
    b = boundary(Fv); n = len(X2); V2 = np.concatenate([X2, X2 - Nn * .0045]); F2 = np.concatenate([Fv, np.stack([b[:, 1], b[:, 0], b[:, 0] + n], 1), np.stack([b[:, 1], b[:, 0] + n, b[:, 1] + n], 1)]); return np.concatenate([P, P]), V2, F2
def sash():
    o = outer(); n, m = 160, 30; a = np.arange(n) / n * 2 * np.pi; y = np.linspace(.978, 1.078, m); A, Y = np.meshgrid(a, y); P = o.p(A.ravel(), Y.ravel(), .004, 'tunic'); N = Noise(71); s = P[:, 1] + .020 * np.sin(A.ravel() + .8); e = np.minimum(P[:, 1] - .978, 1.078 - P[:, 1]); h = pleat(s, .0150, N, P, 4.); dr = np.stack([np.sin(A.ravel()), 0 * A.ravel(), np.cos(A.ravel())], 1); P = P + dr * (.0095 * h * ss(0, .012, e) + .003)[:, None]; P[:, 1] += .010 * np.sin(A.ravel() * 2 + .5); F = grid_f(m, n); return P, F
def bedroll():
    n, m = 90, 120; t = np.linspace(-1, 1, m); a = np.arange(n) / n * 2 * np.pi; N = Noise(81); T, A = np.meshgrid(t, a, indexing='ij'); X = T * .205; q = np.stack([X * 1, np.cos(A) * .055, np.sin(A) * .055], -1).reshape(-1, 3); r = .054 + .0035 * N.fbm(q, 26, 3) + .0035 * np.abs(N.fbm(q * [1, .3, .3], 60, 2)); tie = np.exp(-((np.abs(X.ravel()) - .115) / .011) ** 2); r = r * (1 - .17 * tie) ; e = ss(1.0, .965, np.abs(T.ravel())); r = r * (.80 + .20 * e); sp = .0035 * ss(-.05, .05, ((A.ravel() - 1.2) % (2 * np.pi)) - .1) * ss(6.2, 5.5, (A.ravel() - 1.2) % (2 * np.pi)); r += sp
    V = np.stack([X.ravel(), np.cos(A.ravel()) * r - .012 * T.ravel() ** 2, np.sin(A.ravel()) * r], -1); F = grid_f(m, n); 
    # rolled spiral ends
    caps = []
    for e_, s in ((0, -1), (m - 1, 1)):
        k = 14; ring = V[e_ * n:(e_ + 1) * n]; c = ring.mean(0); b0 = e_ * n; prev = np.arange(n) + b0
        for j in range(1, k): u = 1 - j / k; sp_ = np.sin((u * 5 + a / (2 * np.pi)) * 2 * np.pi); Rg = c + (ring - c) * u; Rg[:, 0] += s * (.004 * (1 - u) + .0028 * sp_); o_ = len(V); V = np.concatenate([V, Rg]); cur = np.arange(n) + o_; j1 = (np.arange(n) + 1) % n; f = np.concatenate([np.stack([prev, prev[j1], cur[j1]], 1), np.stack([prev, cur[j1], cur], 1)]); F = np.concatenate([F, f if s > 0 else f[:, ::-1]]); prev = cur
    V, F, _ = K.fixwind(V, F, None); return V, F
def pack(w=.30, h=.40, d=.15, big=False, seed=0):
    """soft rucksack, z=0 on the wearer's back, z+ outward (rotated on placement)"""
    S = Sculpt(); S.box((0, 0, d * .5), (w / 2, h / 2, d / 2), r=.045, k=.01); S.ell((0, -.06 * h, d * .75), (w * .48, h * .42, d * .42), k=.05); S.box((0, h * .5 - .012, d * .48), (w / 2 + .006, .036, d / 2 + .010), r=.026, k=.004); S.box((0, h * .40, d + .012), (w * .36, h * .10, .010), r=.008, k=.006)
    S.box((0, -h * .20, d + .022), (w * .34, h * .20, .026), r=.020, k=.004); S.box((0, -h * .03, d + .040), (w * .345, h * .055, .012), r=.008, k=.002)
    if big:
        for s in (-1, 1): S.box((s * (w / 2 + .026), -h * .16, d * .52), (.030, h * .23, d * .36), r=.020, k=.005); S.box((s * (w / 2 + .028), h * .06, d * .52), (.031, h * .05, d * .37), r=.012, k=.002); S.box((s * (w / 2 + .020), h * .27, d * .50), (.022, h * .12, d * .28), r=.016, k=.006)
    for s in (-1, 1): S.box((s * w * .22, 0, d + (.052 if True else 0) * .0 + .010), (.0125, h * .47, .0035), r=.002, k=.002)
    V, F = mesh_of(S, (-w / 2 - .08, -h / 2 - .02, -.015), (w / 2 + .08, h / 2 + .06, d + .075), .0030); N = Noise(90 + seed); Nn = vnormals(V, F); f = ss(.0, .04, V[:, 2]); V = V + Nn * (f * (.0050 * N.fbm(V, 13, 3) - .0045 * np.abs(N.fbm(V * [1, 1.6, 1], 20, 2)) + .003))[:, None]; return V, smooth(V, F, 1), F
def satchel():
    S = Sculpt(); w, h, d = .27, .21, .075; S.box((0, 0, d / 2), (w / 2, h / 2, d / 2), r=.026, k=.01); S.ell((0, -.02, d * .7), (w * .45, h * .42, d * .5), k=.04); S.box((0, h * .16, d * .56 + .004), (w / 2 + .004, h * .36, d * .52 + .004), r=.018, k=.002)
    for s in (-1, 1): S.box((s * .065, -h * .17, d + .013), (.011, h * .20, .0022), r=.0015, k=.001); S.box((s * .065, -h * .20, d + .0155), (.0145, .010, .002), r=.0012, k=.0005)
    V, F = mesh_of(S, (-w / 2 - .02, -h / 2 - .02, -.01), (w / 2 + .02, h / 2 + .03, d + .035), .0024); N = Noise(95); Nn = vnormals(V, F); V = V + Nn * (ss(-.002, .02, V[:, 2]) * (.0045 * N.fbm(V, 15, 3) - .0025 * np.abs(N.fbm(V, 32, 2))))[:, None]; V[:, 1] -= .10 * np.abs(V[:, 0]) ** 2 * 2; return V, smooth(V, F, 1), F
def canteen():
    S = Sculpt(); S.ell((0, 0, .030), (.062, .080, .034), k=.01); S.box((0, 0, .012), (.056, .070, .012), r=.010, k=.02); S.box((0, .012, .032), (.0635, .012, .036), r=.006, k=.002); S.seg((0, .075, .028), (0, .098, .028), .016, .015, .008); S.seg((0, .098, .028), (0, .114, .028), .0185, .0175, .001); V, F = mesh_of(S, (-.075, -.095, -.01), (.075, .125, .08), .0016); N = Noise(97); Nn = vnormals(V, F); V = V + Nn * (.0012 * N.fbm(V, 40, 3) * (V[:, 1] < .07))[:, None]; return V, F
if __name__ == '__main__':
    B = boot(); V = np.concatenate([B[k][0] for k in B]); o = 0; F = []; C = []
    for k, c in zip(B, ((.22, .15, .09), (.06, .055, .05), (.3, .25, .17))): F.append(B[k][1] + o); o += len(B[k][0]); C.append(np.full((len(B[k][0]), 3), c))
    F = np.concatenate(F); C = np.concatenate(C); sheet([render(V, F, None, v, size=(420, 420), color=C, center=(.108, .12, .05), height=.33) for v in ((1, .35, .5), (-1, .3, .6), (.1, .5, 1), (.3, -1, .1))], SHOTS + 'boot.png')
    im = []
    sV, sF = sandal(); fV, fF = full().grid((.02, -.02, -.12), (.19, .26, .22), .002).mesh(); im.append((np.concatenate([sV, fV]), np.concatenate([sF, fF + len(sV)]), np.concatenate([np.full((len(sV), 3), (.13, .08, .05)), np.full((len(fV), 3), (.5, .33, .23))])))
    for g in (pouch(.078, .150, .036, mags=True), pouch(.11, .12, .055, seed=3), canteen(), satchel()[1:], pack()[1:], pack(.33, .46, .19, True, 1)[1:], bedroll()): im.append((g[0], g[1], np.full((len(g[0]), 3), (.34, .30, .19)))); print(len(g[0]))
    sheet([render(a, b, None, (.7, .35, 1), size=(230, 260), color=c) for a, b, c in im], SHOTS + 'gear.png')
    for t, k in (('shirt', 'shirt'), ('jacket', 'jacket'), ('tunic', 'band')): pass
    out = []
    for t, k in (('shirt', 'shirt'), ('jacket', 'jacket'), ('tunic', 'band'), ('tunic', 'vest')):
        P0, X, F = load(t); cV, cF = collar(t, 'band' if k == 'vest' else k); V, G, C = np.concatenate([X, cV]), np.concatenate([F, cF + len(X)]), np.full((len(X) + len(cV), 3), (.42, .37, .26))
        if k == 'vest': _, vV, vF = vest(); sV, sF = sash(); G = np.concatenate([G, vF + len(V), sF + len(V) + len(vV)]); V = np.concatenate([V, vV, sV]); C = np.concatenate([C, np.full((len(vV), 3), (.16, .11, .07)), np.full((len(sV), 3), (.25, .10, .07))])
        out.append(np.concatenate([render(V, G, None, v, size=(420, 420), color=C, center=(0, 1.26, 0), height=.62) for v in ((.2, .15, 1), (-.6, .15, -1))], 0))
    sheet(out, SHOTS + 'collar.png')
