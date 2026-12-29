"""Generates every tiling texture for the world with numpy. python3 textures.py [name ...]"""
import numpy as np, sys, os
from PIL import Image
from scipy import ndimage as nd
OUT = os.path.join(os.path.dirname(__file__), '../../../public/assets/world/')
os.makedirs(OUT, exist_ok=True)
F = np.fft.fft2; IF = lambda a: np.real(np.fft.ifft2(a))
def freqs(n):
    f = np.fft.fftfreq(n) * n; return np.meshgrid(f, f)
def spectral(n, seed, beta=2.0, lo=2, hi=1e9, aniso=(1, 1), ang=0):
    """tileable noise with a power-law spectrum between lo..hi cycles per tile, zero mean unit std"""
    r = np.random.default_rng(seed); fx, fy = freqs(n); c, s = np.cos(ang), np.sin(ang); u, v = (fx * c + fy * s) * aniso[0], (-fx * s + fy * c) * aniso[1]
    k = np.sqrt(u * u + v * v); k0 = np.sqrt(fx * fx + fy * fy); a = np.where(k > 0, 1 / np.maximum(k, 1e-6) ** (beta / 2 + .5), 0) * (k >= lo) * np.exp(-(k0 / hi) ** 2 if hi < 1e8 else 0 * k)
    h = IF(F(r.standard_normal((n, n))) * a); h -= h.mean(); return h / h.std()
def sm(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def u8(a): return (np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)
def save(name, ch, q=None):
    im = np.stack([u8(c) for c in ch], -1); im = im[..., 0] if im.shape[-1] == 1 else im
    p = OUT + name; I = Image.fromarray(im)
    if name.endswith('.webp'): I.save(p, quality=q or 90, method=4, alpha_quality=80, exact=True, lossless=(q == 0))
    elif name.endswith('.jpg'): I.save(p, quality=q or 90, subsampling=0)
    else: I.save(p, optimize=True)
    print(name, im.shape, os.path.getsize(p) // 1024, 'KB')
def rot(a, b): return (np.roll(a, -1, b) - np.roll(a, 1, b)) / 2
def normal(h, scale):  # h in metres, scale = metres per pixel -> xy slope encoded
    dx, dy = rot(h, 1) / scale, rot(h, 0) / scale; l = np.sqrt(1 + dx * dx + dy * dy); return -dx / l, -dy / l
def enc(n): return n * .5 + .5
def blur(a, s): return nd.gaussian_filter(a, s, mode='wrap')

def sunshadow(H, s, d=(-.82, .44), tan=.31 / .9306, soft=.10):
    """soft self-shadow for the fixed sun; axis1 = +x world, axis0 = +z world"""
    l = np.hypot(*d); dx, dz = d[0] / l, d[1] / l; out = np.zeros_like(H); m = np.full_like(H, -9.); top = H.max(); k = 1.
    while k * s * tan < (H.max() - H.min()):
        q = nd.shift(H, (-dz * k, -dx * k), order=1, mode='grid-wrap'); m = np.maximum(m, (q - H) / (k * s)); k *= 1.09; k = max(k, 1)
    return 1 - sm(tan - soft, tan + soft, m)
def noise():
    n = 512; ch = [enc(np.clip(spectral(n, 11 + i, [2.2, 2.2, 1.6, 1.2][i], [2, 3, 6, 12][i]) / 3.0, -1, 1)) for i in range(4)]
    save('noise.png', ch)

def ripples():
    """Wind ripples from an anisotropic pattern-forming PDE (stripes with natural Y-junction defects), 4 m tile."""
    n = 512; K = 21.; r = np.random.default_rng(5); fx, fy = freqs(n); q2 = (fx * fx + fy * fy) / K ** 2
    lin = .34 - (1 - q2) ** 2 - .16 * (fy / K) ** 2 - .8 * np.maximum(0, q2 - 2.2); dt = .5; E = 1 / (1 - dt * lin); u = r.standard_normal((n, n)) * .3
    mod = .10 * spectral(n, 6, 3, 1, 6)
    for i in range(520): u = IF(E * F(u + dt * (mod * u + .10 * u * u - u ** 3))); 
    # sinuous large scale bending + upsample
    N = 1024; U = np.fft.fftshift(F(u)); P = np.zeros((N, N), complex); a = (N - n) // 2; P[a:a + n, a:a + n] = U; h = np.real(np.fft.ifft2(np.fft.ifftshift(P))) * (N / n) ** 2
    h /= np.abs(h).max(); y, x = np.mgrid[0:N, 0:N].astype(float); w1, w2 = spectral(N, 8, 3.4, 1, 9) * 13, spectral(N, 9, 3.4, 1, 9) * 9
    h = nd.map_coordinates(h, [y + w2, x + w1], order=3, mode='wrap')
    # asymmetric profile: steep lee side toward +x, sharpened crest
    for _ in range(3): h = nd.map_coordinates(h, [y, x + 3.0 * h], order=1, mode='wrap')
    h = blur(h, .8); lo, hi = np.percentile(h, [1, 99]); h = np.clip((h - lo) / (hi - lo), 0, 1.05); h = h ** 1.35
    amp = .75 + .25 * np.clip(spectral(N, 10, 3, 1, 8), -1.5, 1.5) / 1.5; H = h * amp; H += .025 * spectral(N, 12, 1.2, 40)
    s = 4 / N; nx, ny = normal(H * .0165, s); ao = np.clip(.5 + (H - blur(H, 14)) * 1.1, 0, 1)
    print('ripple slope', np.abs(nx).max()); save('ripples.webp', [enc(nx), enc(ny), H / 1.3, ao], 94)

def gravel():
    """Desert pavement: thousands of overlapping sub-angular stones settled in sand. 2.4 m tile."""
    N = 2048; T = 2.4; s = T / N; r = np.random.default_rng(3)
    base = .0035 * spectral(N, 21, 2.4, 2) + .0006 * spectral(N, 22, .6, 60); H = base.copy(); C = np.zeros((N, N, 3)); M = np.zeros((N, N)); 
    sand = np.array([.52, .39, .265]); tone = 1 + .05 * spectral(N, 23, 1.6, 3) + .045 * spectral(N, 24, .2, 200); C[:] = sand; C *= tone[..., None]
    pal = np.array([[.40, .27, .17], [.30, .205, .14], [.47, .36, .25], [.22, .165, .13], [.54, .45, .35], [.36, .29, .23], [.42, .25, .15], [.17, .14, .125]]); pw = np.array([.22, .18, .2, .08, .08, .12, .08, .04])
    dens = spectral(N, 25, 2.6, 1, 14)
    def stamps(num, r0, r1, p):
        rad = (r0 ** p + r.random(num) * (r1 ** p - r0 ** p)) ** (1 / p); rad = np.sort(rad)
        for R in rad:
            cx, cy = r.random(2) * N; d = dens[int(cy) % N, int(cx) % N]
            if r.random() > .62 + .36 * d: continue
            Rp = R / s; w = int(Rp * 1.7) + 3; ix, iy = int(cx), int(cy); yy, xx = np.mgrid[-w:w + 1, -w:w + 1].astype(float); xx -= cx - ix; yy -= cy - iy
            a = r.random() * 6.283; e = r.uniform(.55, .95); c, sn = np.cos(a), np.sin(a); X = (xx * c + yy * sn) / Rp; Y = (-xx * sn + yy * c) / (Rp * e)
            # faceted outline: intersection of half planes, softened
            k = r.integers(5, 8); th = np.sort(r.random(k) * 6.283); dd = np.max([(X * np.cos(t) + Y * np.sin(t)) / r.uniform(.78, 1.05) for t in th], 0); q = .55 * np.sqrt(X * X + Y * Y) + .45 * np.maximum(dd, 0)
            tilt = r.normal(0, .22, 2); top = np.clip(1 - q ** r.uniform(2.6, 5), 0, 1) ** .62; hh = R * r.uniform(.45, .85) * (top + (X * tilt[0] + Y * tilt[1]) * top) - R * r.uniform(.12, .42)
            I = np.ix_((iy + np.arange(-w, w + 1)) % N, (ix + np.arange(-w, w + 1)) % N); z0 = float(np.median(base[I])); hz = z0 + hh; cur = H[I]; m = (q < 1) & (hz > cur)
            if not m.any(): continue
            H[I] = np.where(m, hz, cur); col = pal[r.choice(8, p=pw)] * r.uniform(.8, 1.18); cc = C[I]; g = 1 + .10 * np.sin(X * r.uniform(2, 7) + Y * r.uniform(2, 6) + r.random() * 6)
            dust = np.clip(.18 + .30 * (1 - top), 0, .6)[..., None]; cc[m] = ((col * g[..., None]) * (1 - dust) + sand * dust)[m]; C[I] = cc; mm = M[I]; mm[m] = 1; M[I] = mm
    stamps(420, .017, .042, -1.2); stamps(6500, .0075, .018, -1.0); stamps(46000, .0032, .008, -.8); stamps(60000, .0018, .0034, -.5)
    H += .00025 * spectral(N, 26, .3, 120)
    ao = np.clip(1 + np.minimum(0, (H - blur(H, 5))) * 95, .25, 1) * np.clip(1 + np.minimum(0, H - blur(H, 18)) * 34, .5, 1)
    C *= (.55 + .45 * ao)[..., None]; nx, ny = normal(blur(H, .6), s); C = np.clip(C, 0, 1) ** (1 / 2.2)
    print('gravel cov', M.mean(), H.min(), H.max()); hh = np.clip((H + .012) / .045, 0, 1); sh = sunshadow(H, s)
    save('gravel_c.webp', [C[..., 0], C[..., 1], C[..., 2], hh], 90); save('gravel_n.webp', [enc(nx), enc(ny), sh], 86)

def grain():
    """Close-up sand: grain clusters, tiny pits, soft lumps. RG slope, B albedo variation. 0.6 m tile."""
    N = 1024; s = .6 / N; H = .0011 * spectral(N, 41, 2.6, 2) + .00042 * spectral(N, 42, 1.4, 14) + .00016 * spectral(N, 43, -.4, 60, 330)
    p = spectral(N, 44, 1.2, 10, 120); H -= .0009 * sm(1.4, 2.6, p); nx, ny = normal(H, s)
    c = .5 + .085 * spectral(N, 45, 1.1, 4) + .10 * spectral(N, 46, -.6, 80, 420) + .06 * spectral(N, 47, -1.5, 200); print('grain slope', np.abs(nx).std())
    save('grain.webp', [enc(nx), enc(ny), np.clip(c, 0, 1)], 88)

def cirrus():
    """Wind-combed cirrus: line integral convolution of noise along a curling jet-stream field."""
    N = 2048; y, x = np.mgrid[0:N, 0:N].astype(np.float32); psi = spectral(N, 51, 4.2, 1, 7); vx = 1 + 46 * rot(psi, 0) * 2.2; vy = .16 - 46 * rot(psi, 1) * 2.2; l = np.hypot(vx, vy) + 1e-6; vx /= l; vy /= l
    def lic(src, L, step=2., taper=True):
        acc = np.zeros((N, N)); W = 0
        for sg in (1, -1):
            px, py = x.copy(), y.copy()
            for i in range(int(L / step)):
                a = nd.map_coordinates(vx, [py, px], order=1, mode='wrap'); b = nd.map_coordinates(vy, [py, px], order=1, mode='wrap'); px += sg * a * step; py += sg * b * step
                w = (1 - i * step / L) ** (1. if sg > 0 else 2.6); acc += w * nd.map_coordinates(src, [py, px], order=1, mode='wrap'); W += w
        return acc / W
    fine = lic(spectral(N, 52, .4, 30, 520), 190); fine = (fine - fine.mean()) / fine.std(); med = lic(spectral(N, 53, 1.2, 8, 160), 170, 3.); med = (med - med.mean()) / med.std()
    env = lic(spectral(N, 54, 2.4, 2, 40), 260, 5.); env = (env - env.mean()) / env.std(); big = spectral(N, 55, 3.4, 1, 6)
    # flocculent breakup so it is not only streaks
    fl = spectral(N, 56, 1.8, 10); d = .62 * env + .50 * med + .24 * fine + .34 * big + .07 * fl
    a = sm(.35, 2.5, d) ** 1.25 * (.72 + .28 * np.clip(.5 + .33 * fine, 0, 1.4)); a = np.clip(a, 0, 1)
    veil = sm(-.6, 2.2, .8 * big + .5 * env) * .16 * np.clip(.8 + .25 * med, .2, 1.5); print('cirrus cover', a.mean()); save('cirrus.webp', [np.clip(a, 0, 1), np.clip(veil * 3, 0, 1), sm(-2.5, 2.5, fine)], 90)

def mud():
    """Cracked, curled dry mud plates (wadi bed). 3 m tile. RG slope, B height, A cavity/crack."""
    N = 1024; T = 3.; s = T / N; r = np.random.default_rng(9); from scipy.spatial import cKDTree
    def vor(num, seed, wob):
        rr = np.random.default_rng(seed); g = int(np.sqrt(num)); P = (np.stack(np.meshgrid(np.arange(g), np.arange(g)), -1).reshape(-1, 2) + rr.random((g * g, 2)) * .92) / g * N
        Q = np.concatenate([P + [a * N, b * N] for a in (-1, 0, 1) for b in (-1, 0, 1)]); y, x = np.mgrid[0:N, 0:N].astype(float); x = x + wob * spectral(N, seed + 1, 2., 5, 90); y = y + wob * spectral(N, seed + 2, 2., 5, 90)
        d, i = cKDTree(Q).query(np.stack([x, y], -1).reshape(-1, 2), k=3); a, b = Q[i[:, 0]], Q[i[:, 1]]; m = (a + b) / 2; n = b - a; n /= np.linalg.norm(n, axis=1)[:, None] + 1e-9
        e = np.abs(((np.stack([x, y], -1).reshape(-1, 2) - m) * n).sum(1)); return e.reshape(N, N) * s, (i[:, 0] % (g * g)).reshape(N, N), rr
    e1, id1, r1 = vor(210, 61, 5.); e2, id2, r2 = vor(1500, 64, 3.)
    w1 = .0075 * (1 + .5 * np.clip(spectral(N, 67, 2, 2, 20), -1, 1.5)); c1 = sm(0, 1, e1 / w1); keep = sm(-.2, .5, spectral(N, 68, 2.4, 2, 12)); c2 = 1 - (1 - sm(0, 1, e2 / .0030)) * keep
    curl = .0080 * np.exp(-e1 / .035) + .0022 * np.exp(-e2 / .013) * keep; lift = (r1.random(400)[id1 % 400] - .5) * .010
    H = curl + lift + .0018 * spectral(N, 69, 2, 4) + .00035 * spectral(N, 70, .3, 60); H = H * c1 - .022 * (1 - c1) - .007 * (1 - c2) * c1; H = blur(H, .8); nx, ny = normal(H, s); cav = c1 * (.45 + .55 * c2)
    save('mud.webp', [enc(np.clip(nx, -1, 1)), enc(np.clip(ny, -1, 1)), np.clip(.5 + H / .04, 0, 1), cav], 92)

ALL = dict(mud=mud, noise=noise, ripples=ripples, gravel=gravel, grain=grain, cirrus=cirrus)
if __name__ == '__main__':
    for k in (sys.argv[1:] or ALL): ALL[k]()
