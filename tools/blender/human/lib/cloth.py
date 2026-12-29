"""Small XPBD cloth solver with body distance-field collision. Garments are oversized relative to their rest shape so real folds buckle in."""
import numpy as np
from numba import njit, prange
from .mesh import *
@njit(cache=True, fastmath=True)
def _step(X, X0, V, W, E, L, K, Bn, BL, BK, G, ox, oy, oz, gh, dt, g, thick, fr, pin, PT, damp, nsub, stretchlim):
    n = len(X); nx, ny, nz = G.shape
    for sub in range(nsub):
        for i in range(n):
            if W[i] > 0:
                for k in range(3): V[i, k] *= damp
                V[i, 1] -= g * dt
            for k in range(3): X0[i, k] = X[i, k]; X[i, k] += V[i, k] * dt
        for rev in range(2):
            m = len(E) if rev == 0 else len(Bn); A = E if rev == 0 else Bn; LL = L if rev == 0 else BL; KK = K if rev == 0 else BK
            for c in range(m):
                i = A[c, 0]; j = A[c, 1]; wi = W[i]; wj = W[j]; w = wi + wj
                if w == 0: continue
                dx = X[i, 0] - X[j, 0]; dy = X[i, 1] - X[j, 1]; dz = X[i, 2] - X[j, 2]; l = np.sqrt(dx * dx + dy * dy + dz * dz) + 1e-12; C = l - LL[c]
                k = KK[c]
                if rev == 0 and C < 0: k *= .55       # cloth resists stretch far more than compression
                s = -k * C / (l * w); dx *= s; dy *= s; dz *= s
                X[i, 0] += dx * wi; X[i, 1] += dy * wi; X[i, 2] += dz * wi; X[j, 0] -= dx * wj; X[j, 1] -= dy * wj; X[j, 2] -= dz * wj
        for i in range(n):
            if pin[i] > 0:
                for k in range(3): X[i, k] += (PT[i, k] - X[i, k]) * pin[i]
            x = (X[i, 0] - ox) / gh; y = (X[i, 1] - oy) / gh; z = (X[i, 2] - oz) / gh
            if x < 1 or y < 1 or z < 1 or x > nx - 3 or y > ny - 3 or z > nz - 3: continue
            a = int(x); b = int(y); c = int(z); x -= a; y -= b; z -= c
            c00 = G[a, b, c] * (1 - x) + G[a + 1, b, c] * x; c10 = G[a, b + 1, c] * (1 - x) + G[a + 1, b + 1, c] * x; c01 = G[a, b, c + 1] * (1 - x) + G[a + 1, b, c + 1] * x; c11 = G[a, b + 1, c + 1] * (1 - x) + G[a + 1, b + 1, c + 1] * x
            d = (c00 * (1 - y) + c10 * y) * (1 - z) + (c01 * (1 - y) + c11 * y) * z
            if d < thick[i]:
                gx = ((G[a + 1, b, c] - G[a, b, c]) * (1 - y) + (G[a + 1, b + 1, c] - G[a, b + 1, c]) * y) * (1 - z) + ((G[a + 1, b, c + 1] - G[a, b, c + 1]) * (1 - y) + (G[a + 1, b + 1, c + 1] - G[a, b + 1, c + 1]) * y) * z
                gy = (c10 - c00) * (1 - z) + (c11 - c01) * z; gz = (c01 * (1 - y) + c11 * y) - (c00 * (1 - y) + c10 * y); l = np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-9; p = min(thick[i] - d, .01); gx /= l; gy /= l; gz /= l
                X[i, 0] += gx * p; X[i, 1] += gy * p; X[i, 2] += gz * p
                mx = X[i, 0] - X0[i, 0]; my = X[i, 1] - X0[i, 1]; mz = X[i, 2] - X0[i, 2]; dn = mx * gx + my * gy + mz * gz; mx -= dn * gx; my -= dn * gy; mz -= dn * gz; X[i, 0] -= mx * fr; X[i, 1] -= my * fr; X[i, 2] -= mz * fr
        for i in range(n):
            for k in range(3): V[i, k] = (X[i, k] - X0[i, k]) / dt
def flaps(F):
    n = F.max() + 1; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); op = np.concatenate([F[:, 2], F[:, 0], F[:, 1]]); s = np.sort(e, 1); k = s[:, 0].astype(np.int64) * n + s[:, 1]; o = np.argsort(k, kind='stable'); k, op = k[o], op[o]; m = k[1:] == k[:-1]; return np.stack([op[:-1][m], op[1:][m]], 1)
def simulate(V, F, field, scale, pin=None, pin_target=None, thick=.0035, frames=90, sub=8, bend=.12, stretch=.9, g=9.8, damp=.985, fr=.35, seed=0, noise=.0012, bend2=None, w=None, relax=0):
    """scale: callable(midpoints, directions) -> rest length factor"""
    rg = np.random.default_rng(seed); n = len(V); E = edges(F); rg.shuffle(E); B = flaps(F); rg.shuffle(B); d = V[E[:, 0]] - V[E[:, 1]]; L = np.linalg.norm(d, axis=1); sc = scale((V[E[:, 0]] + V[E[:, 1]]) / 2, d / L[:, None]); db = V[B[:, 0]] - V[B[:, 1]]; Lb = np.linalg.norm(db, axis=1); sb = scale((V[B[:, 0]] + V[B[:, 1]]) / 2, db / Lb[:, None])
    X = V + rg.normal(size=V.shape) * noise; pin = np.zeros(n) if pin is None else pin.astype(float); PT = V if pin_target is None else pin_target; W = np.ones(n) if w is None else w; th = np.full(n, thick) if np.isscalar(thick) else thick
    BK = np.full(len(B), bend) if np.isscalar(bend) else (bend[B[:, 0]] + bend[B[:, 1]]) / 2
    X = X.copy(); Vv = np.zeros_like(X); X0 = X.copy()
    for f in range(frames):
        k = 1 if f < frames - relax else 0
        _step(X, X0, Vv, W, E.astype(np.int32), L * sc, np.full(len(E), stretch), B.astype(np.int32), Lb * sb * .995, BK, field.G, *field.lo, field.h, 1 / 60 / sub, g, th, fr, pin, PT, damp if k else .9, sub, 0)
    return X
def clip(V, F, n, d, *at):
    """keep n.p <= d, splitting triangles exactly on the plane"""
    s = n(V) if callable(n) else V @ np.asarray(n, float) - d; s = np.where(np.abs(s) < 1e-7, 1e-7, s); ins = s <= 0; c = ins[F].sum(1); keep = [F[c == 3]]; newV = [V]; newA = [[a] for a in at]; cnt = len(V); cache = {}
    def cut(a, b):
        nonlocal cnt
        lo, hi = min(a, b), max(a, b)
        if (lo, hi) in cache: return cache[lo, hi]
        t = s[lo] / (s[lo] - s[hi]); newV.append((V[lo] + (V[hi] - V[lo]) * t)[None]); [A.append((a_[lo] + (a_[hi] - a_[lo]) * t)[None]) for A, a_ in zip(newA, at)]; cache[lo, hi] = cnt; cnt += 1; return cnt - 1
    ex = []
    for f in F[(c == 1) | (c == 2)]:
        q = [f[i] for i in range(3)]; I = [ins[i] for i in q]
        while not (I[0] and not I[2] if True else 0) : q = q[1:] + q[:1]; I = I[1:] + I[:1]
        if I[1]: x = cut(q[1], q[2]); y = cut(q[2], q[0]); ex += [[q[0], q[1], x], [q[0], x, y]]
        else: x = cut(q[0], q[1]); y = cut(q[2], q[0]); ex.append([q[0], x, y])
    F2 = np.concatenate(keep + ([np.array(ex)] if ex else [])); return compact(np.concatenate(newV), F2, *[np.concatenate(A) for A in newA])
def isotropic(V, F, target_edge, it=2):
    """even out marching-cubes slivers: decimate to the wanted density then relax tangentially"""
    a = area(V, F).sum(); n = int(a / (.433 * target_edge ** 2)); V, F = decimate(V, F, n); V, F = weld(V, F, 1e-6); return V, F
def relax_tangent(V, F, it=4, lam=.5):
    b = np.unique(boundary(F)); m = np.ones(len(V)); m[b] = 0; A = adjacency(len(V), F)
    for _ in range(it): N = vnormals(V, F); W = smooth(V, F, 1, lam, None, m, A); d = W - V; V = V + d - N * (d * N).sum(1, keepdims=True)
    return V
def loop_subdivide(V, F, *at):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = np.sort(e, 1); u, iv = np.unique(s, axis=0, return_inverse=True); iv = iv.reshape(-1); n = len(V); nf = len(F); m = [iv[:nf] + n, iv[nf:2 * nf] + n, iv[2 * nf:] + n]; F2 = np.concatenate([np.stack([F[:, 0], m[0], m[2]], 1), np.stack([m[0], F[:, 1], m[1]], 1), np.stack([m[2], m[1], F[:, 2]], 1), np.stack(m, 1)])
    return (np.concatenate([V, (V[u[:, 0]] + V[u[:, 1]]) / 2]), F2, *[np.concatenate([a, (a[u[:, 0]] + a[u[:, 1]]) / 2]) for a in at])
