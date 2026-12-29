"""Blended-primitive distance sculpting on a dense grid (numba)."""
import numpy as np
from numba import njit, prange

@njit(cache=True, fastmath=True)
def _d(t, q, x, y, z):
    if t == 0:  # ellipsoid: c(0:3) r(3:6) R rows(6:15)
        a = x - q[0]; b = y - q[1]; c = z - q[2]
        u = (q[6] * a + q[7] * b + q[8] * c); v = (q[9] * a + q[10] * b + q[11] * c); w = (q[12] * a + q[13] * b + q[14] * c)
        k0 = np.sqrt((u / q[3]) ** 2 + (v / q[4]) ** 2 + (w / q[5]) ** 2); k1 = np.sqrt((u / q[3] ** 2) ** 2 + (v / q[4] ** 2) ** 2 + (w / q[5] ** 2) ** 2)
        return k0 * (k0 - 1) / k1 if k1 > 1e-9 else -min(q[3], q[4], q[5])
    if t == 1:  # tapered segment: a(0:3) b(3:6) ra rb (6,7) side dir u(8:11) scale s(11) [radius along u is r*s]
        dx = q[3] - q[0]; dy = q[4] - q[1]; dz = q[5] - q[2]; L2 = dx * dx + dy * dy + dz * dz
        px = x - q[0]; py = y - q[1]; pz = z - q[2]; h = (px * dx + py * dy + pz * dz) / L2; h = min(1., max(0., h)); r = q[6] + (q[7] - q[6]) * h
        ex = px - dx * h; ey = py - dy * h; ez = pz - dz * h; m = ex * q[8] + ey * q[9] + ez * q[10]; s = q[11]
        k = m / s - m; ex += q[8] * k; ey += q[9] * k; ez += q[10] * k; l = np.sqrt(ex * ex + ey * ey + ez * ez)
        g = 1. if s >= 1 else s + (1 - s) * (1 - min(1., abs(m / s) / max(l, 1e-6))); return (l - r) * g
    if t == 2:  # half space n.p - d
        return x * q[0] + y * q[1] + z * q[2] - q[3]
    # rounded box: c, half(3:6), R(6:15), round(15)
    a = x - q[0]; b = y - q[1]; c = z - q[2]; r = q[15]
    u = abs(q[6] * a + q[7] * b + q[8] * c) - q[3] + r; v = abs(q[9] * a + q[10] * b + q[11] * c) - q[4] + r; w = abs(q[12] * a + q[13] * b + q[14] * c) - q[5] + r
    return np.sqrt(max(u, 0) ** 2 + max(v, 0) ** 2 + max(w, 0) ** 2) + min(max(u, max(v, w)), 0) - r

@njit(cache=True, parallel=True, fastmath=True)
def _eval(G, ox, oy, oz, h, T, Q, K, OP, B):
    nx, ny, nz = G.shape
    for i in prange(nx):
        x = ox + i * h
        for p in range(len(T)):
            if x < B[p, 0] or x > B[p, 3]: continue
            j0 = max(0, int((B[p, 1] - oy) / h)); j1 = min(ny - 1, int((B[p, 4] - oy) / h) + 1); k0 = max(0, int((B[p, 2] - oz) / h)); k1 = min(nz - 1, int((B[p, 5] - oz) / h) + 1); k = K[p]
            for j in range(j0, j1 + 1):
                y = oy + j * h
                for l in range(k0, k1 + 1):
                    d = _d(T[p], Q[p], x, y, oz + l * h); f = G[i, j, l]
                    if OP[p] == 0: e = max(k - abs(f - d), 0.) / k; G[i, j, l] = min(f, d) - e * e * k * .25
                    else: d = -d; e = max(k - abs(f - d), 0.) / k; G[i, j, l] = max(f, d) + e * e * k * .25

def rot(rx=0, ry=0, rz=0):
    c, s = np.cos, np.sin; X = np.array([[1, 0, 0], [0, c(rx), -s(rx)], [0, s(rx), c(rx)]]); Y = np.array([[c(ry), 0, s(ry)], [0, 1, 0], [-s(ry), 0, c(ry)]]); Z = np.array([[c(rz), -s(rz), 0], [s(rz), c(rz), 0], [0, 0, 1]]); return Z @ Y @ X
def basis(d, u=(0, 0, 1)):
    """rows: x=side, y=along d, z=~u"""
    d = np.array(d, float); d /= np.linalg.norm(d); u = np.array(u, float); s = np.cross(d, u); s /= np.linalg.norm(s); return np.stack([s, d, np.cross(s, d)])

class Sculpt:
    def __init__(s): s.p = []; s.tag = None
    def _add(s, t, q, k, op, lo, hi, mirror, m):
        q = np.array(q + [0] * (16 - len(q)), float); s.p.append((t, q, k, op, np.r_[lo, hi], s.tag))
        if mirror: s.p.append((t, m(q.copy()), k, op, np.r_[[-hi[0], lo[1], lo[2]], [-lo[0], hi[1], hi[2]]], s.tag))
    def ell(s, c, r, R=None, k=.02, sub=False, mirror=False):
        R = np.eye(3) if R is None else R; c = np.array(c, float); r = np.array(r, float); e = np.sqrt((R.T ** 2) @ (r ** 2)) 
        def m(q): q[0] *= -1; q[6] *= -1; q[9] *= -1; q[12] *= -1; return q
        s._add(0, [*c, *r, *R.ravel()], k, int(sub), c - e, c + e, mirror, m); return s
    def seg(s, a, b, ra, rb, k=.02, sub=False, mirror=False, side=(1, 0, 0), sc=1.):
        a = np.array(a, float); b = np.array(b, float); u = np.array(side, float); d = (b - a) / np.linalg.norm(b - a); u = (u if abs(u @ d) < .97 * np.linalg.norm(u) else np.array([.0, .8, .6])); u = u - d * (u @ d); u /= np.linalg.norm(u); R = max(ra, rb) * max(1, sc)
        def m(q): q[0] *= -1; q[3] *= -1; q[8] *= -1; return q
        s._add(1, [*a, *b, ra, rb, *u, sc], k, int(sub), np.minimum(a, b) - R, np.maximum(a, b) + R, mirror, m); return s
    def path(s, P, r, k=.02, mirror=False, **kw):
        for i in range(len(P) - 1): s.seg(P[i], P[i + 1], r[i], r[i + 1], k, mirror=mirror, **kw)
        return s
    def curve(s, P, r, n=12, k=.004, mirror=False, **kw):
        from scipy.interpolate import CubicSpline
        P = np.asarray(P, float); r = np.asarray(r, float); t = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))]; q = np.linspace(0, t[-1], n); return s.path(CubicSpline(t, P)(q), np.interp(q, t, r), k, mirror=mirror, **kw)
    def cut(s, n, d, k=.01):  # keep n.p <= d
        s._add(2, [*(-np.array(n, float)), -d], k, 1, np.full(3, -9.), np.full(3, 9.), False, None); return s
    def box(s, c, h, R=None, r=.005, k=.01, sub=False, mirror=False):
        R = np.eye(3) if R is None else R; c = np.array(c, float); h = np.array(h, float); e = np.abs(R.T) @ h
        def m(q): q[0] *= -1; q[6] *= -1; q[9] *= -1; q[12] *= -1; return q
        s._add(3, [*c, *h, *R.ravel(), r], k, int(sub), c - e, c + e, mirror, m); return s
    def grid(s, lo, hi, h, margin=.03, tags=None):
        lo = np.array(lo, float); hi = np.array(hi, float); n = np.ceil((hi - lo) / h).astype(int) + 1; G = np.full(n, 1., np.float32); P = [p for p in s.p if tags is None or p[5] in tags]
        T = np.array([p[0] for p in P]); Q = np.array([p[1] for p in P]); K = np.array([p[2] for p in P], float); O = np.array([p[3] for p in P]); B = np.array([p[4] for p in P]); m = margin + K; B[:, :3] -= m[:, None]; B[:, 3:] += m[:, None]
        _eval(G, *lo, h, T, Q, K, O, B); return Field(G, lo, h)

class Field:
    def __init__(s, G, lo, h): s.G, s.lo, s.h = G, np.array(lo, float), h
    def mesh(s, iso=0.):
        from skimage.measure import marching_cubes
        V, F, N, _ = marching_cubes(s.G, iso, spacing=(s.h,) * 3); V = V + s.lo; F = F[:, ::-1] if True else F
        t = V[F]; vol = np.einsum('ij,ij->i', t[:, 0], np.cross(t[:, 1], t[:, 2])).sum(); return V, (F if vol > 0 else F[:, ::-1])
    def at(s, P): return _tri(s.G, *s.lo, s.h, np.asarray(P, np.float64))
    def grad(s, P, e=None):
        e = e or s.h; P = np.asarray(P, float); g = np.stack([s.at(P + e * d) - s.at(P - e * d) for d in np.eye(3)], 1); return g / np.maximum(np.linalg.norm(g, axis=1, keepdims=True), 1e-9)
    def redistance(s, band=.12):
        """true euclidean distance (both sides) from the zero set"""
        from scipy.ndimage import distance_transform_edt as edt
        a = edt(s.G > 0); b = edt(s.G <= 0); D = np.where(s.G > 0, a - .5, .5 - b) * s.h; near = np.abs(s.G) < s.h * 1.2; g = np.stack(np.gradient(s.G, s.h), 0); gn = np.sqrt((g ** 2).sum(0)); D = np.where(near, s.G / np.maximum(gn, .3), D); return Field(D.astype(np.float32), s.lo, s.h)
@njit(cache=True, parallel=True, fastmath=True)
def _tri(G, ox, oy, oz, h, P):
    o = np.empty(len(P), np.float64); nx, ny, nz = G.shape
    for i in prange(len(P)):
        x = min(max((P[i, 0] - ox) / h, 0), nx - 1.001); y = min(max((P[i, 1] - oy) / h, 0), ny - 1.001); z = min(max((P[i, 2] - oz) / h, 0), nz - 1.001); a = int(x); b = int(y); c = int(z); x -= a; y -= b; z -= c
        o[i] = ((G[a, b, c] * (1 - x) + G[a + 1, b, c] * x) * (1 - y) + (G[a, b + 1, c] * (1 - x) + G[a + 1, b + 1, c] * x) * y) * (1 - z) + ((G[a, b, c + 1] * (1 - x) + G[a + 1, b, c + 1] * x) * (1 - y) + (G[a, b + 1, c + 1] * (1 - x) + G[a + 1, b + 1, c + 1] * x) * y) * z
    return o
