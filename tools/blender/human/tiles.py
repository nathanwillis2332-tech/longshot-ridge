"""Tiling fabric maps and the ghillie leaf/jute card atlas (all drawn here)."""
import numpy as np, cv2, os
from PIL import Image
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets/human/'); SHOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../shots/humans/'); os.makedirs(SHOTS, exist_ok=True); rg = np.random.default_rng(11)
def noise(n, lo, hi, p=1.):
    f = np.fft.fftfreq(n) * n; r = np.hypot(f[:, None], f[None]); A = np.where((r > lo) & (r < hi), 1 / np.maximum(r, 1) ** p, 0); z = np.real(np.fft.ifft2(np.fft.fft2(rg.normal(size=(n, n))) * A)); z -= z.mean(); return z / z.std()
def normal(h, k): gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * k; gy = (np.roll(h, 1, 0) - np.roll(h, -1, 0)) * k; n = np.stack([-gx, -gy, np.ones_like(h)], -1); return n / np.linalg.norm(n, axis=-1, keepdims=True)
def fabric():
    n = 512; y, x = np.mgrid[0:n, 0:n] / n; w = 64; wob = .10 * noise(n, 1, 12); u = x * w + wob; v = y * w + .10 * noise(n, 1, 12); tw = np.sin(2 * np.pi * (u + v)); yarn = .5 + .5 * np.sin(2 * np.pi * u * 2) * np.sign(tw) ; h = .55 * (.5 + .5 * tw) + .30 * yarn * (.5 + .5 * np.cos(2 * np.pi * v * 2)) + .14 * noise(n, 60, 256, .3) + .10 * noise(n, 3, 30, .8)
    N = normal(h, 1.05); a = np.clip(.5 + (h - h.mean()) * .42 + .05 * noise(n, 2, 20), 0, 1); im = np.stack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, a], -1); Image.fromarray((im * 255).astype(np.uint8)).save(OUT + 'weave.webp', quality=90)
    # crumple: small irregular creases, tile ~0.35 m
    r = 1 - np.abs(noise(n, 2, 22, 1.3)) * .9; r2 = 1 - np.abs(noise(n, 6, 60, 1.2)) * .9; h = np.clip(r, 0, 1) ** 2 * .7 + np.clip(r2, 0, 1) ** 2 * .4 + .15 * noise(n, 2, 40, 1.2); N = normal(cv2.GaussianBlur(h, (0, 0), 1.), 4.0); a = np.clip(.5 + .16 * noise(n, 1, 90, 1.1), 0, 1); im = np.stack([N[..., 0] * .5 + .5, N[..., 1] * .5 + .5, a], -1); Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(OUT + 'crumple.webp', quality=88)
def camo():
    """three independent print screens in RGB, tile ~0.8 m. Shapes are our own: wind-drift smears, scrub blots and twig strokes"""
    n = 1024; f = np.fft.fftfreq(n) * n
    def an(lo, hi, p, sx, sy): r = np.hypot(f[:, None] * sy, f[None] * sx); A = np.where((r > lo) & (r < hi), 1 / np.maximum(r, 1) ** p, 0); z = np.real(np.fft.ifft2(np.fft.fft2(rg.normal(size=(n, n))) * A)); return (z - z.mean()) / z.std()
    ed = .16 * noise(n, 40, 200, .4); a = an(2, 60, 1.5, 1., 2.1) + ed; b = an(3, 80, 1.45, 1.2, 1.9) + ed; c = an(5, 90, 1.3, 1., 2.6) + .5 * ed; tw = np.zeros((n * 3, n * 3), np.float32)
    for _ in range(150):
        p = rg.uniform(n, 2 * n, 2); an_ = rg.normal(0, .5) + rg.choice([0, .9, -.9]); L = rg.uniform(16, 60); q = [p]
        for k in range(5): an_ += rg.normal(0, .25); q.append(q[-1] + L / 5 * np.array([np.cos(an_), np.sin(an_)]))
        for ox in (-n, 0, n):
            for oy in (-n, 0, n): cv2.polylines(tw, [np.int32((np.array(q) + [ox, oy]) * 8)], False, 1., int(rg.integers(2, 7)), cv2.LINE_AA, 3)
    tw = tw[n:2 * n, n:2 * n]; s = lambda z, t: 1 / (1 + np.exp(-(z - t) * 14)); im = np.stack([s(a, .15), s(b, .62), np.maximum(s(c, 1.25), tw)], -1); Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).resize((512, 512), Image.LANCZOS).save(OUT + 'camo.webp', quality=88)
    # checked scarf cloth: R dark check, G stripe border, B thread variation, tile 6.4 cm
    n = 256; y, x = np.mgrid[0:n, 0:n] / n; g = 8; cx = np.abs((x * g) % 1 - .5) < .20; cy = np.abs((y * g) % 1 - .5) < .20; h = np.where(cx ^ cy, .55, np.where(cx & cy, 1., 0)); th = .5 + .5 * np.sin(2 * np.pi * (x + y) * 64); im = np.stack([cv2.GaussianBlur((h * (.75 + .25 * th)).astype(np.float32), (0, 0), .7), .5 + .5 * np.sin(2 * np.pi * x * 64) * np.sin(2 * np.pi * y * 64), np.clip(.5 + .15 * noise(n, 2, 60), 0, 1)], -1); Image.fromarray((np.clip(im, 0, 1) * 255).astype(np.uint8)).save(OUT + 'check.webp', quality=88)
def foliage():
    """2x4 cells (512 px each) in a 2048x1024 working atlas, 3x supersampled strokes; RGB = albedo, A = coverage"""
    C = 512; S = 3; W, H = 4 * C, 2 * C; big = np.zeros((H, W, 4), np.float32)
    def cell(fn): im = np.zeros((C * S, C * S, 4), np.float32); fn(im); return cv2.resize(im, (C, C), interpolation=cv2.INTER_AREA)
    lin = lambda c: np.array(c, float)
    def blade(im, p0, ang, L, w, col, curve=0., dark=.6, n=18, vein=True):
        P = [np.array(p0, float)]; a = ang
        for k in range(n): a += curve / n; P.append(P[-1] + L / n * np.array([np.cos(a), -np.sin(a)]))
        P = np.array(P); T = np.gradient(P, axis=0); T /= np.linalg.norm(T, axis=1, keepdims=True); Nn = np.stack([-T[:, 1], T[:, 0]], 1); t = np.linspace(0, 1, n + 1); hw = w * np.sin(np.pi * np.clip(t, 0, 1) ** .75) ** .8 + .6 * S; hw[-1] = .2
        A = P + Nn * hw[:, None]; B = P - Nn * hw[:, None]; c = np.array(col) * rg.uniform(.75, 1.25)
        for sg, Q, sh in ((1, A, 1.12), (-1, B, dark + .18)):
            for k in range(n): q = np.int32(np.array([P[k], P[k + 1], Q[k + 1], Q[k]]) * 8); cc = c * sh * (1 - .25 * abs(t[k] - .5)) * rg.uniform(.93, 1.07); cv2.fillConvexPoly(im, q, (*[float(x) for x in cc], 1.), cv2.LINE_AA, 3)
        if vein: cv2.polylines(im, [np.int32(P * 8)], False, (*[float(x) for x in c * .55], 1.), max(1, int(w * .10)), cv2.LINE_AA, 3)
    def strand(im, p0, ang, L, w, col, wob, n=26):
        P = [np.array(p0, float)]; a = ang
        for k in range(n): a += rg.normal(0, wob); a = a * .93 + ang * .07; P.append(P[-1] + L / n * np.array([np.cos(a), -np.sin(a)]))
        c = np.array(col) * rg.uniform(.65, 1.3); P = np.array(P); cv2.polylines(im, [np.int32((P + [w * .5, w * .4]) * 8)], False, (*[float(x) for x in c * .45], 1.), max(1, int(w)), cv2.LINE_AA, 3); cv2.polylines(im, [np.int32(P * 8)], False, (*[float(x) for x in c], 1.), max(1, int(w)), cv2.LINE_AA, 3)
        for k in range(0, n, 2): cv2.line(im, tuple(np.int32(P[k] * 8).tolist()), tuple(np.int32((P[k] + [w * .4, w * .5]) * 8).tolist()), (*[float(x) for x in c * .6], 1.), 1, cv2.LINE_AA, 3)
    O, B_, Y, D = (.60, .62, .36), (.62, .50, .34), (.82, .74, .52), (.40, .40, .24); Z = C * S; up = np.pi / 2
    def sprig(col, nl, wl, ll, spread, droop):
        def f(im):
            stem = [(Z * .5, Z * .99)]; a = up; m = 14
            for k in range(m): a += rg.normal(0, .06); stem.append((stem[-1][0] + Z * .062 * np.cos(a), stem[-1][1] - Z * .062 * np.sin(a)))
            cv2.polylines(im, [np.int32(np.array(stem) * 8)], False, (.33, .25, .16, 1.), 7, cv2.LINE_AA, 3)
            for k in range(nl): s = stem[int(1 + (m - 1) * (k + 1) / nl)]; sd = -1 if k % 2 else 1; t = k / nl; blade(im, s, up + sd * spread * rg.uniform(.7, 1.2) * (1 - .5 * t), Z * ll * (1 - .35 * t) * rg.uniform(.8, 1.15), Z * wl * rg.uniform(.75, 1.2), np.array(col) * rg.uniform(.8, 1.2) * (1 if rg.random() < .75 else [1.15, .95, .7]), sd * droop * rg.uniform(.4, 1.2))
            blade(im, stem[-1], a, Z * ll * .7, Z * wl * .8, col, 0)
        return f
    def grass(col, n, w):
        def f(im): [blade(im, (Z * (.5 + .13 * rg.normal()), Z * .995), up + rg.normal(0, .20), Z * rg.uniform(.45, .97), Z * w * rg.uniform(.6, 1.3), np.array(col) * rg.uniform(.75, 1.2), rg.normal(0, .55), vein=False) for _ in range(n)]
        return f
    def jute(cols, n, w, sp):
        def f(im): [strand(im, (Z * (.5 + sp * rg.normal()), Z * .003 + Z * .02 * rg.random()), -up + rg.normal(0, .09), Z * rg.uniform(.6, .97), w * S * rg.uniform(.6, 1.4), cols[int(rg.integers(len(cols)))], .10) for _ in range(n)]
        return f
    def burlap(im):
        x0, x1 = Z * .34, Z * .66; g = 30
        for i in range(g): x = x0 + (x1 - x0) * i / (g - 1); strand(im, (x, Z * .01), -up, Z * rg.uniform(.80, .97), 7, B_ if i % 3 else D, .015)
        for j in range(78): y = Z * (.02 + .80 * j / 78); cv2.line(im, (int((x0 - rg.uniform(0, 25)) * 8), int((y + rg.normal(0, 3)) * 8)), (int((x1 + rg.uniform(0, 25)) * 8), int((y + rg.normal(0, 3)) * 8)), (*[float(q) for q in np.array(B_) * rg.uniform(.6, 1.1)], 1.), 7, cv2.LINE_AA, 3)
    cells = [sprig(O, 9, .052, .40, .80, .5), sprig(D, 11, .036, .36, .85, .3), sprig(B_, 8, .056, .36, .75, .9), grass(Y, 46, .0085), grass((.60, .56, .34), 40, .010), jute([B_, D, Y, O], 46, 4.6, .095), jute([D, O, (.34, .27, .18)], 40, 5.4, .085), burlap]
    for i, f in enumerate(cells): r, c = divmod(i, 4); big[r * C:(r + 1) * C, c * C:(c + 1) * C] = cell(f)
    rgb, a = big[..., :3], big[..., 3]; rgb = rgb / np.maximum(a[..., None], 1e-3); m = a > .35; k = m.astype(np.float32); acc = rgb * k[..., None]
    for s in (2, 5, 14, 40): w = cv2.GaussianBlur(k, (0, 0), s); b = cv2.GaussianBlur(acc, (0, 0), s) / np.maximum(w, 1e-4)[..., None]; fill = (~m) & (w > .002); rgb[fill] = b[fill]; m |= fill
    im = np.concatenate([np.clip(rgb, 0, 1), np.clip(a, 0, 1)[..., None]], -1); Image.fromarray((im * 255).astype(np.uint8), 'RGBA').save(OUT + 'foliage.webp', quality=86, method=6, exact=True); v = im[..., :3] * im[..., 3:] + .75 * (1 - im[..., 3:]); Image.fromarray((v * 255).astype(np.uint8)).save(SHOTS + 'foliage.png')
def hair():
    """strand cells for shell hair: R = per strand height, G = tone, tile 256"""
    n = 512; r = np.zeros((n, n), np.float32); g = np.zeros((n, n), np.float32) + .5
    for _ in range(5200):
        x, y = rg.integers(0, n, 2); v = float(rg.uniform(.35, 1)); t = float(rg.random())
        for ox in (-n, 0, n):
            for oy in (-n, 0, n):
                if -4 < x + ox < n + 4 and -4 < y + oy < n + 4: cv2.circle(r, (int(x + ox), int(y + oy)), 3, v, -1, cv2.LINE_AA); cv2.circle(g, (int(x + ox), int(y + oy)), 3, t, -1)
    Image.fromarray((np.stack([r, g, np.clip(.5 + .2 * noise(n, 2, 14, 1.), 0, 1)], -1) * 255).astype(np.uint8)).save(OUT + 'hair.webp', quality=92)
import sys; [globals()[k]() for k in (sys.argv[1:] or ('fabric', 'camo', 'foliage', 'hair'))]; [print(f, os.path.getsize(OUT + f) // 1024, 'KB') for f in ('weave.webp', 'crumple.webp', 'camo.webp', 'check.webp', 'foliage.webp', 'hair.webp')]
