"""Small 3D smoke/fire solver + 6-way light baker used to author every FX flipbook (numpy + numba, no external data).
   python3 sim.py billow|dust|jet|flame [--n 112] [--preview]
Writes public/assets/fx/<name>_{r,l,t,b,f,k,a,h}.webp (grey atlases, 8x8 frames) and <name>_mv.png (motion vectors)."""
import sys, os, time, numpy as np, scipy.fft as sf
from numba import njit, prange, set_num_threads
from PIL import Image
set_num_threads(2)
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../../..'))
OUT = os.path.join(ROOT, 'public/assets/fx'); PREV = os.path.join(ROOT, 'shots/fx-audio/bake')
F = np.float32

@njit(fastmath=True, inline='always')
def tri(f, x, y, z):
    nx, ny, nz = f.shape
    x = min(max(x, 0.0), nx - 1.001); y = min(max(y, 0.0), ny - 1.001); z = min(max(z, 0.0), nz - 1.001)
    i = int(x); j = int(y); k = int(z); a = x - i; b = y - j; c = z - k
    return ((f[i, j, k] * (1 - a) + f[i + 1, j, k] * a) * (1 - b) + (f[i, j + 1, k] * (1 - a) + f[i + 1, j + 1, k] * a) * b) * (1 - c) + \
           ((f[i, j, k + 1] * (1 - a) + f[i + 1, j, k + 1] * a) * (1 - b) + (f[i, j + 1, k + 1] * (1 - a) + f[i + 1, j + 1, k + 1] * a) * b) * c

@njit(parallel=True, fastmath=True)
def advect(fs, u, v, w, dt):
    m, nx, ny, nz = fs.shape; out = np.empty_like(fs)
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                hx = i - 0.5 * dt * u[i, j, k]; hy = j - 0.5 * dt * v[i, j, k]; hz = k - 0.5 * dt * w[i, j, k]
                x = i - dt * tri(u, hx, hy, hz); y = j - dt * tri(v, hx, hy, hz); z = k - dt * tri(w, hx, hy, hz)
                for q in range(m): out[q, i, j, k] = tri(fs[q], x, y, z)
    return out

@njit(parallel=True, fastmath=True)
def mac_correct(f, fwd, bwd, u, v, w, dt):
    """MacCormack correction with local clamping (keeps scalars crisp)."""
    nx, ny, nz = f.shape; out = np.empty_like(f)
    for i in prange(nx):
        for j in range(ny):
            for k in range(nz):
                x = min(max(i - dt * u[i, j, k], 0.0), nx - 1.001); y = min(max(j - dt * v[i, j, k], 0.0), ny - 1.001); z = min(max(k - dt * w[i, j, k], 0.0), nz - 1.001)
                a = int(x); b = int(y); c = int(z); lo = 1e9; hi = -1e9
                for p in range(2):
                    for q in range(2):
                        for r in range(2):
                            s = f[a + p, b + q, c + r]; lo = min(lo, s); hi = max(hi, s)
                out[i, j, k] = min(max(fwd[i, j, k] + 0.5 * (f[i, j, k] - bwd[i, j, k]), lo), hi)
    return out

@njit(parallel=True, fastmath=True)
def confine(u, v, w, eps, dt):
    nx, ny, nz = u.shape; wx = np.zeros_like(u); wy = np.zeros_like(u); wz = np.zeros_like(u); m = np.zeros_like(u)
    for i in prange(1, nx - 1):
        for j in range(1, ny - 1):
            for k in range(1, nz - 1):
                a = .5 * (w[i, j + 1, k] - w[i, j - 1, k] - v[i, j, k + 1] + v[i, j, k - 1]); b = .5 * (u[i, j, k + 1] - u[i, j, k - 1] - w[i + 1, j, k] + w[i - 1, j, k]); c = .5 * (v[i + 1, j, k] - v[i - 1, j, k] - u[i, j + 1, k] + u[i, j - 1, k])
                wx[i, j, k] = a; wy[i, j, k] = b; wz[i, j, k] = c; m[i, j, k] = np.sqrt(a * a + b * b + c * c)
    for i in prange(1, nx - 1):
        for j in range(1, ny - 1):
            for k in range(1, nz - 1):
                gx = m[i + 1, j, k] - m[i - 1, j, k]; gy = m[i, j + 1, k] - m[i, j - 1, k]; gz = m[i, j, k + 1] - m[i, j, k - 1]; l = 1.0 / (np.sqrt(gx * gx + gy * gy + gz * gz) + 1e-5)
                gx *= l; gy *= l; gz *= l; e = eps * dt
                u[i, j, k] += e * (gy * wz[i, j, k] - gz * wy[i, j, k]); v[i, j, k] += e * (gz * wx[i, j, k] - gx * wz[i, j, k]); w[i, j, k] += e * (gx * wy[i, j, k] - gy * wx[i, j, k])

class Proj:
    def __init__(s, n):
        k = [np.fft.fftfreq(n[0]) * 2 * np.pi, np.fft.fftfreq(n[1]) * 2 * np.pi, np.fft.rfftfreq(n[2]) * 2 * np.pi]
        s.kx, s.ky, s.kz = k[0][:, None, None].astype(F), k[1][None, :, None].astype(F), k[2][None, None, :].astype(F); s.k2 = s.kx**2 + s.ky**2 + s.kz**2; s.k2[0, 0, 0] = 1
    def __call__(s, u, v, w):
        U, V, W = (sf.rfftn(a, workers=2) for a in (u, v, w)); d = (U * s.kx + V * s.ky + W * s.kz) / s.k2
        return tuple(sf.irfftn(a, s=u.shape, workers=2).astype(F) for a in (U - d * s.kx, V - d * s.ky, W - d * s.kz))

def noise3(n, lo, hi, rng, slope=1.7):
    """band limited tileable gaussian noise, unit variance"""
    k = np.sqrt((np.fft.fftfreq(n[0]) * n[0])[:, None, None]**2 + (np.fft.fftfreq(n[1]) * n[1])[None, :, None]**2 + (np.fft.rfftfreq(n[2]) * n[2])[None, None, :]**2)
    a = np.where((k >= lo) & (k <= hi), 1 / np.maximum(k, 1)**slope, 0); f = sf.irfftn(sf.rfftn(rng.standard_normal(n).astype(F), workers=2) * a, s=n, workers=2); return (f / f.std()).astype(F)

def curl_noise(n, lo, hi, rng, proj, slope=1.7):
    return proj(*(noise3(n, lo, hi, rng, slope) for _ in range(3)))

@njit(parallel=True, fastmath=True)
def upres(D, H, U, V, C, wgt, N, M, amt, win, y0):
    """resample to M^3 inside the framing window with advected detail noise eroding the density"""
    nx, ny, nz = D.shape; o = np.empty((M, M, M), np.float32); h = np.empty((M, M, M), np.float32); pu = np.empty((M, M, M), np.float32); pv = np.empty((M, M, M), np.float32); s = N.shape[0]
    for a in prange(M):
        x = nx * (.5 + ((a + .5) / M - .5) * win) - .5
        for b in range(M):
            y = ny * (y0 + ((b + .5) / M) * win) - .5
            for c in range(M):
                z = nz * (.5 + ((c + .5) / M - .5) * win) - .5; d = tri(D, x, y, z)
                if d > .002:
                    e = 0.0
                    for t in range(2):
                        px = tri(C[t * 3], x, y, z) * 1.6; py = tri(C[t * 3 + 1], x, y, z) * 1.6; pz = tri(C[t * 3 + 2], x, y, z) * 1.6
                        e += wgt[t] * (tri(N, px % (s - 2), py % (s - 2), pz % (s - 2)) + .55 * tri(N, (px * 2.17 + 11) % (s - 2), (py * 2.17) % (s - 2), (pz * 2.17 + 5) % (s - 2)))
                    g = min(d * 4, 1.0) * min(max(1.25 - d, 0.15), 1.0); d2 = d + amt * e * g * .35
                    d = max(d2, 0.0) if d > .02 else d * max(1 + amt * e, 0.0)
                o[a, b, c] = d; h[a, b, c] = tri(H, x, y, z); pu[a, b, c] = tri(U, x, y, z); pv[a, b, c] = tri(V, x, y, z)
    return o, h, pu, pv

def lightmaps(D, H, sig, sun_soft=.28):
    """orthographic view along -z (camera at +z). Returns unpremultiplied r,l,t,b,f(front),k(back) + alpha."""
    M = D.shape[0]; s = sig / M; od = D * s
    def tr(ax, rev):
        a = np.flip(od, ax) if rev else od; c = np.cumsum(a, ax) - a * .5; c = np.flip(c, ax) if rev else c
        return (1 - sun_soft) * np.exp(-c) + sun_soft * np.exp(-c * .22)           # single scatter + cheap multiple scattering lobe
    cam = np.flip(np.cumsum(np.flip(od, 2), 2), 2); T = np.exp(-(cam - od)); wgt = T * (1 - np.exp(-od)); alpha = wgt.sum(2)
    inv = 1 / np.maximum(alpha, 1e-4); res = {}
    for nm, ax, rev in (('r', 0, True), ('l', 0, False), ('t', 1, True), ('b', 1, False), ('f', 2, True), ('k', 2, False)): res[nm] = (wgt * tr(ax, rev)).sum(2) * inv
    res['a'] = alpha
    if H is not None: res['h'] = (T * H * s * 6).sum(2)
    return res, wgt, inv

def fill(img, a, sigma=5):
    from scipy.ndimage import gaussian_filter as g
    w = np.clip(a * 8, 0, 1) + 1e-5; b = g(img * w, sigma) / g(w, sigma); b2 = g(img * w, 30) / g(w, 30); k = np.clip(a * 14, 0, 1); return img * k + (1 - k) * (b * .6 + b2 * .4)

class Sim:
    def __init__(s, n, seed):
        s.n = n; s.rng = np.random.default_rng(seed); s.p = Proj(n); z = lambda: np.zeros(n, F); s.u, s.v, s.w, s.d, s.t = z(), z(), z(), z(), z()
        g = np.meshgrid(*(np.arange(m, dtype=F) for m in n), indexing='ij'); s.g = g; s.C = np.stack(g + g).astype(F); s.step_i = 0
        s.X, s.Y, s.Z = (g[0] + .5) / n[0] - .5, (g[1] + .5) / n[1], (g[2] + .5) / n[2] - .5
        e = np.minimum(np.minimum(.5 - abs(s.X), .5 - abs(s.Z)), 1 - s.Y); s.edge = np.clip(e / .06, 0, 1).astype(F); s.regen = 40; s.solid = 0
    def step(s, dt, buoy=0., weight=0., conf=0., vdamp=0., ddiss=0., cool=0., drag_wind=0.):
        v0 = (s.u, s.v, s.w); S = np.stack([s.d, s.t]); fw = advect(S, *v0, dt); bw = advect(fw, *v0, -dt)
        d = mac_correct(s.d, fw[0], bw[0], *v0, dt); t = mac_correct(s.t, fw[1], bw[1], *v0, dt); vel = advect(np.stack(v0), *v0, dt); s.C = advect(s.C, *v0, dt)
        s.u, s.v, s.w = vel[0].copy(), vel[1].copy(), vel[2].copy(); s.d = d * (1 - ddiss * dt); s.t = np.maximum(t - cool * dt * (.15 + t * t), 0)
        s.v += dt * (buoy * s.t - weight * s.d); s.u += dt * drag_wind * s.Y
        if conf: confine(s.u, s.v, s.w, conf, dt)
        k = (1 - vdamp * dt) * (.55 + .45 * s.edge); s.u *= k; s.v *= k; s.w *= k; s.d *= s.edge**.25
        if s.solid: s.v[:, :s.solid] = np.maximum(s.v[:, :s.solid], 0) * 0
        s.u, s.v, s.w = s.p(s.u, s.v, s.w); s.step_i += 1; r = s.regen
        for t_ in range(2):
            if (s.step_i + t_ * r // 2) % r == 0: s.C[t_ * 3:t_ * 3 + 3] = np.stack(s.g)
    def weights(s):
        r = s.regen; a = 1 - abs(((s.step_i) % r) / r * 2 - 1); return np.array([a, 1 - a], F)

def write(name, frames, mvs, T=192):
    os.makedirs(OUT, exist_ok=True); keys = [k for k in frames[0] if k != '_']; sheet = {}
    mvmax = max(1e-6, np.percentile(np.abs(np.concatenate([m.reshape(-1) for m in mvs])), 99.7))
    for k in keys:
        A = np.zeros((8 * T, 8 * T), F)
        for i, f in enumerate(frames):
            A[(i // 8) * T:(i // 8 + 1) * T, (i % 8) * T:(i % 8 + 1) * T] = np.clip(f[k].T[::-1], 0, 1)
        sheet[k] = A; Image.fromarray((A * 255 + .5).astype(np.uint8)).convert('L').save(f'{OUT}/{name}_{k}.webp', quality=86 if k == 'a' else 78, method=5)
    q = T // 4; M = np.zeros((8 * q, 8 * q, 3), np.uint8) + 128
    for i, m in enumerate(mvs):
        mm = m.reshape(q, 4, q, 4, 2).mean((1, 3)); e = np.clip(mm / mvmax * .5 + .5, 0, 1); M[(i // 8) * q:(i // 8 + 1) * q, (i % 8) * q:(i % 8 + 1) * q, :2] = (e.transpose(1, 0, 2)[::-1] * 255 + .5).astype(np.uint8)
    Image.fromarray(M).save(f'{OUT}/{name}_mv.png', optimize=True); print(name, 'mvmax(frac of frame per flipbook frame)', mvmax / T)
    return sheet, mvmax / T
