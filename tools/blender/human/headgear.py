"""Head scarves, neck cloth, patrol cap, boonie hat."""
from garments import *
from head import head_sculpt
def head_field():
    p = f'{CACHE}/headfield.npz'
    if os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(HERE + 'head.py'): z = np.load(p); return Field(z['G'], z['lo'], .003)
    f = head_sculpt().grid((-.34, 1.20, -.24), (.34, 1.86, .24), .003, margin=.03); b = full().grid((-.34, 1.20, -.24), (.34, 1.86, .24), .003); 
    sh = [np.load(f'{CACHE}/g_{n}.npz') for n in ('shirt',)]   # neck cloth must sit over shirt collars
    f.G = np.minimum(f.G, b.G); f = f.redistance(); np.savez(p, G=f.G, lo=f.lo); return f
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
def pleat(s, w, N, P, seed, sharp=.75):
    """layered cloth folds across coordinate s (metres): rounded roll with a tucked edge"""
    q = s / w + .35 * N.fbm(P, 9, 2, off=seed) ; k = np.floor(q); f = q - k; j = np.sin(k * 12.9898 + seed) * 43758.5453; j = j - np.floor(j)
    return (np.sin(np.pi * np.clip(f, 0, 1) ** sharp) ** .6) * (.55 + .75 * j)
def turban(veil=False, seed=0, tail=True):
    """cloth wound round the head: crown wraps crossing over the brow, cheek and chin pass, gathered neck"""
    f = head_field(); S = Sculpt(); N = Noise(seed + 3)
    S.ell((0, 1.703, -.006), (.086, .090, .099), k=.02); S.ell((0, 1.62, -.012), (.082, .10, .082), k=.05); S.ell((0, 1.53, -.018), (.086, .055, .088), k=.05)
    if veil: S.ell((0, 1.605, .045), (.066, .060, .076), k=.04)
    else: S.ell((0, 1.560, .040), (.064, .036, .068), k=.04)
    G = S.grid((-.17, 1.44, -.17), (.17, 1.86, .19), .0022, margin=.03); V, F = G.mesh(); V = smooth(V, F, 5)
    # face opening
    if veil: op = lambda V: (np.minimum(1 - np.sqrt((V[:, 0] / .062) ** 2 + ((V[:, 1] - 1.667 - .06 * np.abs(V[:, 0])) / .0215) ** 2), (V[:, 2] - .02) * 30)) * .05
    else: op = lambda V: (np.minimum(1 - np.sqrt((V[:, 0] / .0585) ** 2 + (np.where(V[:, 1] > 1.655, (V[:, 1] - 1.655) / .046, (V[:, 1] - 1.655) / .088)) ** 2), (V[:, 2] - .012) * 30)) * .05
    V, F = clip(V, F, op, 0); V, F = clip(V, F, (0, -1, 0), -1.475 if not veil else -1.470); V, F = largest(V, F); V, F = isotropic(V, F, .0042); V, F = largest(V, F); V = relax_tangent(V, F, 5); Nn = vnormals(V, F)
    X = V.copy(); d = f.at(X); lo = np.clip(.0055 - d, 0, None); X = X + Nn * lo[:, None]
    x, y, z = V.T; ang = np.arctan2(x, z)
    # wrap coordinates: crown bands (two crossing layers), cheek band, neck gathers
    s1 = y - .10 * z + .30 * x - .02 * np.cos(ang); s2 = y - .28 * z - .42 * x; h1 = pleat(s1, .0165 + .0006 * seed, N, V, 1. + seed); h2 = pleat(s2 * (1 - .05 * (seed % 3)), .0205, N, V, 7. + seed); sel = ss(-.010, .010, .5 * x + .35 * (y - 1.70) - .10 * z + .010 * N(V, 14)); hc = h1 * sel + h2 * (1 - sel)
    ck = pleat(.75 * z + .55 * (y - 1.6) - .2 * x, .0185, N, V, 3.); nk = pleat(y - .25 * z * 1 + .16 * x, .0150, N, V, 11.); up = ss(1.655, 1.690, y + .25 * np.clip(-z, 0, 1)); dn = ss(1.570, 1.545, y); vb = pleat(y + .55 * np.abs(x) - .1 * z, .0170, N, V, 17.) if veil else ck; fr = ss(.030, .06, z) * ss(1.68, 1.64, y)
    mid = ck * (1 - fr) + vb * fr; h = hc * up + (1 - up) * (mid * (1 - dn) + nk * dn); amp = .0105 * up + (1 - up) * (.0065 * (1 - dn) + .012 * dn) * (.65 if veil else 1)
    base = .0030 + .010 * up * ss(1.69, 1.73, y) * ss(1.795, 1.74, y); rim = np.clip(-op(V) / .05 * 1., 0, 1); X = X + Nn * ((amp * h * ss(0, .10, rim + .02) + base * ss(0, .1, rim + .05)))[:, None]; X = X + Nn * (.0008 * N.fbm(V, 60, 2) + .0045 * np.exp(-((rim - .13) / .07) ** 2))[:, None]
    X = smooth(X, F, 1, .5); return V, X, F
def tail(seed=0, side=-1):
    """hanging end of the scarf: a pleated strip from the nape over the shoulder/back, with thickness"""
    rg = np.random.default_rng(seed); n, m = 46, 22; t = np.linspace(0, 1, n); u = np.linspace(-1, 1, m); f = head_field(); b = field()
    P = spline3([(side * .058, 1.600, -.070), (side * .070, 1.555, -.088), (side * .085, 1.500, -.112), (side * .088, 1.42, -.130), (side * .082, 1.30, -.138), (side * .078, 1.20, -.136)], n); w = np.interp(t, [0, .15, .5, 1], [.016, .026, .044, .060]); T, U, Sd = frames3(P, (side * .3, .0, -1.)); th = u[None] * 3.4 * np.pi / 2
    out = (.5 + .5 * np.cos(th * 1.9 + 1.2 * np.sin(3 * t[:, None] + seed))) * np.interp(t, [0, .3, 1], [.012, .012, .009])[:, None] + .003 * np.sin(5 * t + 1)[:, None] * u[None]; V = P[:, None] + Sd[:, None] * (u[None] * w[:, None])[..., None] + U[:, None] * out[..., None]; V = V.reshape(-1, 3); V[:, 1] += .010 * np.sin(np.tile(u, n) * 2 + 1) * np.repeat(t, m) ** 3
    d = b.at(V); V[:, 2] -= np.clip(.026 - d, 0, .03); r = np.arange(n - 1)[:, None] * m + np.arange(m - 1)[None]; r = r.ravel(); F = np.concatenate([np.stack([r, r + 1, r + m + 1], 1), np.stack([r, r + m + 1, r + m], 1)]); return V.copy(), V, F
def spline3(P, n):
    from scipy.interpolate import CubicSpline
    P = np.asarray(P, float); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; return CubicSpline(s, P)(np.linspace(0, s[-1], n))
def frames3(P, up):
    T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); u = np.array(up, float); U = []
    for t in T: u = u - t * (u @ t); u /= np.linalg.norm(u); U.append(u.copy())
    U = np.array(U); return T, U, np.cross(U, T)
def neckscarf(seed=0):
    """cloth wound round the neck, resting on collar and shoulders"""
    f = head_field(); S = Sculpt(); N = Noise(seed + 13); S.seg((0, 1.62, -.004), (0, 1.40, -.014), .074, .118, .02); S.ell((0, 1.505, .030), (.072, .045, .066), k=.05); G = S.grid((-.17, 1.38, -.17), (.17, 1.68, .19), .0024, margin=.03); V, F = G.mesh(); V = smooth(V, F, 4)
    V, F = clip(V, F, (0, 1, .55), 1.584); V, F = clip(V, F, lambda V: 1.452 - .16 * V[:, 2] - .10 * np.abs(V[:, 0]) - V[:, 1], 0); V, F = largest(V, F); V, F = isotropic(V, F, .0040); V = relax_tangent(V, F, 5); Nn = vnormals(V, F); X = V + Nn * np.clip(.005 - f.at(V), 0, .03)[:, None]
    e = np.minimum(1.584 - V[:, 1] - .55 * V[:, 2], V[:, 1] - (1.452 - .16 * V[:, 2] - .10 * np.abs(V[:, 0]))); s1 = V[:, 1] + .35 * V[:, 2] + .22 * V[:, 0]; s2 = V[:, 1] + .30 * V[:, 2] - .30 * V[:, 0]; m = ss(-.012, .012, V[:, 0] * .8 + .3 * V[:, 2] + .015 * N(V, 14)); h = pleat(s1, .0170, N, V, 2.) * m + pleat(s2, .0150, N, V, 5.) * (1 - m)
    X = X + Nn * (.004 + .0145 * h * ss(-.002, .012, e) + .004 * np.exp(-((e - .004) / .004) ** 2) + .0008 * N.fbm(V, 60, 2))[:, None]; return V, smooth(X, F, 1, .5), F
def cap():
    """patrol cap: soft crown with a flat top, band, stiff visor"""
    from scipy.interpolate import interp1d
    n, m = 96, 34; a = np.arange(n) / n * 2 * np.pi; N = Noise(21); rx, rz, cz = .0850, .1020, .0015
    prof = np.array([(1.684, .985), (1.696, 1.0), (1.708, 1.003), (1.7095, 1.014), (1.718, 1.030), (1.738, 1.036), (1.760, 1.018), (1.7740, .985), (1.7820, .935), (1.7855, .86), (1.7870, .6), (1.7870, .3), (1.787, .0)]); s = np.linspace(0, 1, len(prof)); q = np.linspace(0, 1, m); y = np.interp(q, s, prof[:, 0]); r = np.interp(q, s, prof[:, 1])
    A, Y = np.meshgrid(a, y); Rr = np.repeat(r[:, None], n, 1); X0 = np.stack([np.sin(A) * rx * Rr, Y, cz + np.cos(A) * rz * Rr], -1).reshape(-1, 3); yy = X0[:, 1]; band = ss(1.712, 1.70, yy); X = X0.copy(); Nn = X0 - [0, 1.72, cz]; Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); c = 1 - band
    X += Nn * (c * (.0035 * N.fbm(X0, 28, 3) + .0025 * np.abs(N.fbm(X0 * [1, .5, 1], 45, 2))))[:, None]; X[:, 1] += c * ss(1.74, 1.78, yy) * (-.004 * (X0[:, 2] < 0) - .012 * ss(.0, -.10, X0[:, 2]) + .003 * np.sin(X0[:, 0] * 60)); X[:, 1] += X[:, 2] * -.02 + .004
    F = grid_f(m, n); V1, V2, Fc = X0, X, F
    # visor
    k, l = 40, 12; ph = np.linspace(-1.18, 1.18, k); t = np.linspace(0, 1, l); PH, TT = np.meshgrid(ph, t); ln = .064 * np.clip(np.cos(PH * 1.30), 0, 1) ** .55 + .0015; bx = np.sin(PH) * rx * .99; bz = cz + np.cos(PH) * rz * .99; vx = bx * (1 + .10 * TT); vz = bz + ln * TT; vy = 1.6965 + .0 * TT - .022 * TT ** 1.2 - .016 * (np.sin(PH) ** 2) * (.4 + TT) + .004
    top = np.stack([vx, vy + .0022, vz], -1).reshape(-1, 3); bot = np.stack([vx, vy - .0014, vz], -1).reshape(-1, 3); r_ = np.arange(l - 1)[:, None] * k + np.arange(k - 1)[None]; r_ = r_.ravel(); f1 = np.concatenate([np.stack([r_, r_ + k, r_ + k + 1], 1), np.stack([r_, r_ + k + 1, r_ + 1], 1)]); o = k * l; e = []; rim = [(l - 1) * k + i for i in range(k)]
    rim = [i * k for i in range(l)] + [(l - 1) * k + i for i in range(1, k)] + [i * k + k - 1 for i in range(l - 2, -1, -1)]
    for i, j in zip(rim[:-1], rim[1:]): e += [[i, j + o, j], [i, i + o, j + o]]
    Vv = np.concatenate([top, bot]); Fv = np.concatenate([f1, f1[:, ::-1] + o, np.array(e)]); Vv, Fv = loop_subdivide(Vv, Fv); return np.concatenate([V1, Vv]), np.concatenate([V2, Vv]), np.concatenate([Fc, Fv + len(V1)])
def grid_f(m, n):
    r = np.arange(m - 1)[:, None] * n; c = np.arange(n)[None]; c1 = (c + 1) % n; a, b, d, e = (r + c).ravel(), (r + c1).ravel(), (r + n + c).ravel(), (r + n + c1).ravel(); F = np.concatenate([np.stack([a, b, e], 1), np.stack([a, e, d], 1)]); return F
def boonie():
    n, m = 120, 64; a = np.arange(n) / n * 2 * np.pi; N = Noise(31); rx, rz, cz = .0850, .1025, .0020
    # from the brim edge (underside) round the edge, up the crown
    P = [(1.6925, 1.62, 1), (1.6945, 1.625, 1), (1.6965, 1.62, 1), (1.6985, 1.45, 1), (1.7000, 1.22, 1), (1.7015, 1.03, 1), (1.7060, 1.005, 0), (1.7200, 1.01, 0), (1.7260, 1.012, 0), (1.7480, .995, 0), (1.7700, .955, 0), (1.7790, .90, 0), (1.7830, .80, 0), (1.7850, .5, 0), (1.7855, .25, 0), (1.786, 0, 0)]; P = np.array([(1.6985, 1.0, 1), (1.6965, 1.2, 1), (1.6945, 1.42, 1)] + P); s = np.r_[0, np.cumsum(np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]) * .09))]; q = np.linspace(0, s[-1], m); y, r, bm = [np.interp(q, s, P[:, i]) for i in range(3)]
    A, Y = np.meshgrid(a, y); R = np.repeat(r[:, None], n, 1); B = np.repeat(bm[:, None], n, 1); X0 = np.stack([np.sin(A) * rx * R, Y, cz + np.cos(A) * rz * R], -1).reshape(-1, 3); X = X0.copy(); out = np.clip((R.ravel() - 1.0) / .62, 0, 1); A = A.ravel()
    X[:, 1] += out ** 1.3 * (-.016 + .010 * np.sin(2 * A + .6) + .006 * np.sin(5 * A + 2) + .004 * np.sin(9 * A)) + out * .003 * N.fbm(X0 * [1, 0, 1], 24, 2) + .018 * out ** 2 * np.abs(np.sin(A)); c = (1 - out) * ss(1.722, 1.74, X0[:, 1]); Nn = X0 - [0, 1.70, cz]; Nn /= np.linalg.norm(Nn, axis=1, keepdims=True); X += Nn * (c * (.0035 * N.fbm(X0, 26, 3)))[:, None]; X[:, 1] += -.006 * c * ss(.03, .0, np.hypot(X0[:, 0], X0[:, 2])) ; X[:, 1] -= .002 + .03 * X[:, 2] * 0
    return X0, X, grid_f(m, n)
PARTS = dict(turban=lambda: turban(False, 0), turbanB=lambda: turban(False, 5), veil=lambda: turban(True, 9), tail=lambda: tail(2, -1), neckscarf=neckscarf, cap=cap, boonie=boonie)
if __name__ == '__main__':
    from head import base_head, detail
    hv, hf = base_head(); hv = detail(hv, hf); ims = []
    for n in (sys.argv[1:] or PARTS):
        P0, X, F = PARTS[n](); np.savez(f'{CACHE}/g_{n}.npz', P0=P0, X=X, F=F); print(n, len(X)); V = np.concatenate([hv, X]); G = np.concatenate([hf, F + len(hv)]); C = np.concatenate([np.full((len(hv), 3), (.5, .36, .28)), np.full((len(X), 3), (.42, .37, .26))])
        ims.append(np.concatenate([render(V, G, None, v, size=(300, 340), color=C, center=(0, 1.61, 0), height=.42) for v in ((0, .05, 1), (.8, .1, .6), (-.8, .1, -.7))], 0))
    sheet(ims, SHOTS + 'headgear.png')
