"""numba BVH ray tracing (AO) + software raster previewer + UV-space rasteriser."""
import numpy as np, numba as nb
from numba import njit, prange

@njit(cache=True)
def _build(cen, lo, hi, leaf):
    n = cen.shape[0]; idx = np.arange(n); mx = 2 * n + 2
    bmin = np.empty((mx, 3), np.float32); bmax = np.empty((mx, 3), np.float32); L = np.empty(mx, np.int32); R = np.empty(mx, np.int32)
    st = [(0, 0, n)]; cnt = 1
    while st:
        nd, a, b = st.pop()
        mn = np.full(3, 1e9, np.float32); mxx = np.full(3, -1e9, np.float32); cn = np.full(3, 1e9); cx = np.full(3, -1e9)
        for i in range(a, b):
            t = idx[i]
            for k in range(3):
                mn[k] = min(mn[k], lo[t, k]); mxx[k] = max(mxx[k], hi[t, k]); cn[k] = min(cn[k], cen[t, k]); cx[k] = max(cx[k], cen[t, k])
        bmin[nd] = mn; bmax[nd] = mxx
        if b - a <= leaf: L[nd] = -(a + 1); R[nd] = b; continue
        ax = 0; e = cx - cn
        if e[1] > e[0]: ax = 1
        if e[2] > e[ax]: ax = 2
        m = (a + b) // 2; sub = idx[a:b].copy(); o = np.argsort(cen[sub, ax]); idx[a:b] = sub[o]
        L[nd] = cnt; R[nd] = cnt + 1; st.append((cnt, a, m)); st.append((cnt + 1, m, b)); cnt += 2
    return bmin[:cnt], bmax[:cnt], L[:cnt], R[:cnt], idx

class BVH:
    def __init__(s, V, F):
        s.V = np.asarray(V, np.float32); s.F = np.asarray(F, np.int32); t = s.V[s.F]
        s.lo = t.min(1); s.hi = t.max(1); s.data = _build(t.mean(1).astype(np.float32), s.lo, s.hi, 4)
        s.tri = t[s.data[4]].astype(np.float32)
    def ao(s, P, N, n=48, maxd=.15, eps=.0006, seed=1):
        return _ao(*s.data[:4], s.tri, np.asarray(P, np.float32), np.asarray(N, np.float32), n, maxd, eps)
    def hit(s, P, D, maxd=1.):
        return _hits(*s.data[:4], s.tri, np.asarray(P, np.float32), np.asarray(D, np.float32), maxd)

@njit(cache=True, fastmath=True)
def _ray(bmin, bmax, L, R, tri, o, d, tmax, anyhit):
    st = np.empty(64, np.int32); sp = 1; st[0] = 0; best = tmax; bi = -1
    inv = np.empty(3, np.float32)
    for k in range(3): inv[k] = 1.0 / d[k] if abs(d[k]) > 1e-9 else 1e9
    while sp:
        sp -= 1; nd = st[sp]; t0 = 0.0; t1 = best
        for k in range(3):
            a = (bmin[nd, k] - o[k]) * inv[k]; b = (bmax[nd, k] - o[k]) * inv[k]
            if a > b: a, b = b, a
            if a > t0: t0 = a
            if b < t1: t1 = b
        if t0 > t1: continue
        if L[nd] < 0:
            for i in range(-L[nd] - 1, R[nd]):
                p0 = tri[i, 0]; e1x = tri[i, 1, 0] - p0[0]; e1y = tri[i, 1, 1] - p0[1]; e1z = tri[i, 1, 2] - p0[2]
                e2x = tri[i, 2, 0] - p0[0]; e2y = tri[i, 2, 1] - p0[1]; e2z = tri[i, 2, 2] - p0[2]
                px = d[1] * e2z - d[2] * e2y; py = d[2] * e2x - d[0] * e2z; pz = d[0] * e2y - d[1] * e2x
                det = e1x * px + e1y * py + e1z * pz
                if abs(det) < 1e-14: continue
                iv = 1.0 / det; tx = o[0] - p0[0]; ty = o[1] - p0[1]; tz = o[2] - p0[2]
                u = (tx * px + ty * py + tz * pz) * iv
                if u < 0 or u > 1: continue
                qx = ty * e1z - tz * e1y; qy = tz * e1x - tx * e1z; qz = tx * e1y - ty * e1x
                v = (d[0] * qx + d[1] * qy + d[2] * qz) * iv
                if v < 0 or u + v > 1: continue
                t = (e2x * qx + e2y * qy + e2z * qz) * iv
                if t > 0 and t < best:
                    best = t; bi = i
                    if anyhit: return best, bi
        else:
            st[sp] = L[nd]; st[sp + 1] = R[nd]; sp += 2
    return best, bi

@njit(cache=True, parallel=True, fastmath=True)
def _ao(bmin, bmax, L, R, tri, P, N, n, maxd, eps):
    out = np.empty(P.shape[0], np.float32)
    for i in prange(P.shape[0]):
        nx, ny, nz = N[i, 0], N[i, 1], N[i, 2]
        s = 1.0 if nz >= 0 else -1.0; a = -1.0 / (s + nz); b = nx * ny * a
        tx, ty, tz = 1 + s * nx * nx * a, s * b, -s * nx; bx, by, bz = b, s + ny * ny * a, -ny
        occ = 0.0; o = np.empty(3, np.float32); d = np.empty(3, np.float32); off = ((i * 0.61803398875) % 1.0)
        for j in range(n):
            u = (j + .5) / n; ph = 6.2831853 * ((j * 0.61803398875 + off) % 1.0); r = np.sqrt(u); z = np.sqrt(1 - u); x = r * np.cos(ph); y = r * np.sin(ph)
            d[0] = tx * x + bx * y + nx * z; d[1] = ty * x + by * y + ny * z; d[2] = tz * x + bz * y + nz * z
            o[0] = P[i, 0] + nx * eps; o[1] = P[i, 1] + ny * eps; o[2] = P[i, 2] + nz * eps
            t, h = _ray(bmin, bmax, L, R, tri, o, d, maxd, False)
            if h >= 0: occ += 1.0 - .7 * (t / maxd)
        out[i] = 1 - occ / n
    return out

@njit(cache=True, parallel=True, fastmath=True)
def _hits(bmin, bmax, L, R, tri, P, D, maxd):
    out = np.empty(P.shape[0], np.float32)
    for i in prange(P.shape[0]):
        t, h = _ray(bmin, bmax, L, R, tri, P[i], D[i], maxd, False); out[i] = t if h >= 0 else 1e9
    return out

# ---------- raster ----------
@njit(cache=True, fastmath=True)
def _rast(S, F, W, H, zb, ib, bb):
    for f in range(F.shape[0]):
        a, b, c = F[f]; x0, y0, z0 = S[a]; x1, y1, z1 = S[b]; x2, y2, z2 = S[c]
        ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(ar) < 1e-12: continue
        iv = 1 / ar
        xa = max(0, int(np.floor(min(x0, x1, x2)))); xb = min(W - 1, int(np.ceil(max(x0, x1, x2)))); ya = max(0, int(np.floor(min(y0, y1, y2)))); yb = min(H - 1, int(np.ceil(max(y0, y1, y2))))
        for y in range(ya, yb + 1):
            for x in range(xa, xb + 1):
                px = x + .5; py = y + .5
                w1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) * iv; w2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) * iv; w0 = 1 - w1 - w2
                if w0 < -1e-6 or w1 < -1e-6 or w2 < -1e-6: continue
                z = w0 * z0 + w1 * z1 + w2 * z2
                if z < zb[y, x]: zb[y, x] = z; ib[y, x] = f; bb[y, x, 0] = w0; bb[y, x, 1] = w1; bb[y, x, 2] = w2

def raster(S, F, W, H):
    zb = np.full((H, W), 1e9, np.float32); ib = np.full((H, W), -1, np.int32); bb = np.zeros((H, W, 3), np.float32)
    _rast(S.astype(np.float32), F.astype(np.int32), W, H, zb, ib, bb); return zb, ib, bb

def vnormals(V, F):
    t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); n = np.zeros_like(V, dtype=np.float64)
    for k in range(3): 
        for c in range(3): n[:, c] += np.bincount(F[:, k], fn[:, c], len(V))
    return (n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)).astype(np.float32)

def render(V, F, path, view=(0, 0, 1), up=(0, 1, 0), center=None, height=None, size=(600, 800), N=None, color=None, sun=(-.62, .45, .64), shade=None, ss=2, spec=.0, persp=0, ao=None):
    """Orthographic (or persp=distance) lit preview. view = direction from subject to camera."""
    from PIL import Image
    V = np.asarray(V, np.float32); F = np.asarray(F); W, H = size[0] * ss, size[1] * ss
    N = vnormals(V, F) if N is None else N; color = np.full((len(V), 3), .5, np.float32) if color is None else color
    v = np.array(view, float); v /= np.linalg.norm(v); r = np.cross(up, v); r /= np.linalg.norm(r); u = np.cross(v, r)
    c = (V.min(0) + V.max(0)) / 2 if center is None else np.array(center); h = height or (V[:, 1].max() - V[:, 1].min()) * 1.08
    P = V - c; s = H / h; z = P @ v; k = persp / (persp - z) if persp else 1.
    S = np.stack([W / 2 + P @ r * s * k, H / 2 - P @ u * s * k, -z], 1)
    zb, ib, bb = raster(S, F, W, H); m = ib >= 0; f = F[ib[m]]; b = bb[m][:, :, None]
    n = (N[f] * b).sum(1); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); fl = (n @ v) < 0; n[fl] *= -1; p = (V[f] * b).sum(1); col = (color[f] * b).sum(1)
    if shade is not None: n, col = shade(ib[m], bb[m], n, col, p)
    L = np.array(sun, float); L /= np.linalg.norm(L)
    # shadow map
    lr = np.cross((0, 1, 0), L); lr /= np.linalg.norm(lr); lu = np.cross(L, lr); SM = 1400; ext = np.abs(P).max() * 1.05 if height is None else max(h, .1) * 1.2; q = SM / (2 * ext)
    zs, _, _ = raster(np.stack([SM / 2 + P @ lr * q, SM / 2 + P @ lu * q, -(P @ L)], 1), F, SM, SM)
    pp = p - c + n * (1.6 / q); sx = (SM / 2 + pp @ lr * q); sy = (SM / 2 + pp @ lu * q); sh = np.zeros(len(p))
    for dx, dy in ((-.7, -.7), (.7, -.7), (-.7, .7), (.7, .7), (0, 0)): 
        ix = np.clip((sx + dx).astype(int), 0, SM - 1); iy = np.clip((sy + dy).astype(int), 0, SM - 1); sh += (-(pp @ L) <= zs[iy, ix] + .8 / q)
    sh /= 5
    # ssao
    import cv2
    dz = np.where(m, zb, zb[m].max() + 1); occ = np.zeros((H, W), np.float32); px = 1 / s
    for rad, wgt in ((3 * ss, .3), (9 * ss, .35), (22 * ss, .35)):
        bl = cv2.GaussianBlur(np.where(m, dz, dz).astype(np.float32), (0, 0), rad); occ += wgt * np.clip((dz - bl) / (rad * px * 1.2), 0, 1)
    aoo = 1 - .75 * occ[m]
    if ao is not None: aoo = aoo * (ao[f] * bb[m]).sum(1)
    nl = np.clip(n @ L, 0, 1) * sh; sky = .5 + .5 * n[:, 1]
    amb = (np.array([.40, .47, .60]) * sky[:, None] + np.array([.34, .28, .21]) * (1 - sky[:, None])) * aoo[:, None]
    I = col * (amb * .85 + np.array([3.0, 2.7, 2.25]) * nl[:, None] * .95)
    if spec: hv = L + v; hv /= np.linalg.norm(hv); I += spec * (np.clip(n @ hv, 0, 1) ** 40 * sh)[:, None]
    img = np.full((H, W, 3), .62, np.float32); I = I / (1 + I * .25) ; img[m] = np.clip(I, 0, 1) ** (1 / 2.2)
    img = img.reshape(size[1], ss, size[0], ss, 3).mean((1, 3)); Image.fromarray((img * 255).astype(np.uint8)).save(path) if path else None
    return img

def sheet(imgs, path):
    from PIL import Image
    Image.fromarray((np.concatenate(imgs, 1) * 255).astype(np.uint8)).save(path)
