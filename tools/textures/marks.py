"""python3 tools/textures/marks.py [file to write, default public/assets/fx/marks.webp] [--look folder] : what rounds leave behind, 16 pictures of 256 pixels made by arithmetic alone.
One picture, 2048 x 1024. Left half: red = shade (0.5 = as bright as the wall), green = how much of the wall it covers, blue = where the inside of the material shows.
Right half: red and green = slope to the right and up (0.5 = flat), blue = the dark of a hole that goes in. src/fx/ground.js lays them on the surface behind.  --look: how each one looks on a wall, to judge it."""
import sys, os; import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter as gf
N, C = 512, 256; ax = (np.arange(N) + .5) / N * 2 - 1; X, Y = np.meshgrid(ax, -ax); RO = np.hypot(X, Y); TH = np.arctan2(Y, X)
sst = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def noise(r, s, oct=4, fall=.55):                       # soft noise, 0 mean, about +-1; s = size of the largest blobs as a share of the picture
    o, k, a = np.zeros((N, N)), s * N / 2, 1.
    for _ in range(oct):
        n = gf(r.standard_normal((N, N)), k, mode='wrap'); o += a * n / n.std(); k /= 2; a *= fall
        if k < .6: break
    return o / o.std()
def facets(r, n, tilt, far=1.):                         # broken stone: flat faces at odd angles that meet in sharp edges
    P = r.uniform(-1, 1, (n, 2)) * far; G = r.normal(0, tilt, (n, 2)); wx, wy = noise(r, .10) * .03, noise(r, .10) * .03; d = np.stack([(X + wx - p[0]) ** 2 + (Y + wy - p[1]) ** 2 for p in P]); i = d.argmin(0); return (X - P[i, 0]) * G[i, 0] + (Y - P[i, 1]) * G[i, 1], i
def outline(r, r0, wob=.22, jag=.05, sy=1.):            # irregular closed line: < 1 inside
    f = sum(wob / (i ** .8) * np.sin(i * TH + r.uniform(0, 6.28)) * r.uniform(.4, 1) for i in range(2, 9)); return np.hypot(X, Y / sy) / (r0 * (1 + .55 * f)) + noise(r, .07, 5, .7) * jag
def cracks(r, n, r0, r1, w=.013):                       # thin lines that run outwards and wander
    o = np.zeros((N, N)); W = noise(r, .22, 3) * .10
    for _ in range(n): a, l = r.uniform(0, 6.28), r.uniform(.55, 1) * r1; d = np.abs(np.angle(np.exp(1j * (TH + W * (RO / r1) - a)))) * RO; o = np.maximum(o, sst(w * (1.25 - RO / l), 0, d) * sst(r0 * .8, r0, RO) * sst(l, l * .8, RO))
    return o
def put(h, cov, fresh, dark, shade, k=1.):              # h: height, 1 = half the picture's width; everything fades before the edge of its picture
    e = sst(.985, .90, np.maximum(np.abs(X), np.abs(Y))); h = gf(h, 1.1); gy, gx = np.gradient(h, 2 / N); gx, gy = -gx * k, gy * k; s = 1 / np.sqrt(1 + gx ** 2 + gy ** 2); return [np.clip(v, 0, 1) for v in (.5 + (shade - .5), cov * e, fresh, .5 + .5 * gx * s, .5 + .5 * gy * s, dark)]
def cavity(h, s=9): return np.clip((gf(h, s) - h) * 7, -.35, 1)
def spall(r, r0, hole, deep, tilt, fac, crk, edge=.05, rough=.010, dust=.3, sy=1.):   # a round knocks a bowl out of something brittle: broken faces, a step at the rim, a hole in the middle, cracks
    q = outline(r, r0, sy=sy); q2 = outline(r, r0 * .62, .30, .07, sy); inn = sst(1.03, .97, q); f, _ = facets(r, fac, tilt); hq = outline(r, hole, .16, .05); H = sst(1.25, .75, hq)
    h = inn * (-edge - deep * np.clip(1 - q, 0, 1) ** .8 - deep * .5 * sst(1.05, .9, q2) + f * .5 * np.clip(1.15 - q, .1, 1) + noise(r, .03, 3, .8) * rough) - H * .30; c = cracks(r, crk, r0 * .75, r0 * 1.75) * (1 - inn); h -= c * .02
    ring = sst(1.9, 1.0, q + noise(r, .12) * .22) * (1 - inn) * dust; cov = np.maximum.reduce([inn, c * .95, ring * .75]); shade = .5 + inn * (.02 + noise(r, .05, 4) * .035 - cavity(h) * .55) - c * .33 + ring * (.05 + .03 * noise(r, .04)); return put(h, cov, inn * (1 - H * .5), H, shade)
def wood(r, r0=.15):                                    # the grain runs up and down: long splinters torn out, pale wood under a grey face
    g = gf(r.standard_normal((N, N)), (60, 1.6), mode='wrap'); g /= g.std(); g2 = gf(r.standard_normal((N, N)), (22, .8), mode='wrap'); g2 /= g2.std(); L = .50 * (1 + .55 * np.tanh(g * .9)) * sst(.36, .02, np.abs(X) + .02 * g2); torn = sst(-.03, .05, L - np.abs(Y) - .05) * sst(.33, .24, np.abs(X) + .035 * g); q = outline(r, r0, .18, .06, 1.15); H = sst(1.15, .8, q)
    h = torn * (-.07 + g * .030 + g2 * .012) - H * .28 + sst(1.7, 1.05, q) * (1 - H) * .03; lift = sst(.2, .8, gf(torn, 3) * (1 - torn) * 4); return put(h, np.maximum(torn, sst(1.5, 1.1, q)), torn * (1 - H * .6), H, .5 + torn * (.05 + .05 * g + .03 * g2 - cavity(h, 6) * .4) - .10 * lift)
def metal(r, r0=.24, petal=5):                          # thin sheet: a round hole, its edge pushed in and bright, paint flaked off around it
    a = r.uniform(0, 6.28); tear = .5 + .5 * np.cos(petal * TH + a + .5 * noise(r, .3, 2)); q = RO / (r0 * (1 + .14 * (tear ** 6) + .05 * np.sin(3 * TH + a))); H = sst(1.05, .93, q); rim = sst(1.75, 1.0, q) * (1 - H); fl = outline(r, r0 * 2.05, .34, .10); bare = sst(1.05, .92, fl); h = -rim ** 2 * .16 - H * .3 + noise(r, .05, 3) * .003 * bare - bare * .006
    ray = sst(.55, 1., gf(r.standard_normal((N, N)), 2)) * 0; return put(h, np.maximum(bare, H), np.maximum(bare * (1 - H), 0), H, .5 + bare * (.04 + .05 * noise(r, .04) + .16 * rim) - ray, 1.2)
def dent(r, r0=.42):                                    # thick steel or a slow round: a bowl, a splash of lead, no hole
    q = outline(r, r0, .10, .03); fl = outline(r, r0 * 1.12, .40, .12); bare = sst(1.06, .9, fl); b = np.clip(1 - (RO / r0) ** 2, 0, 1); spl = sst(.25, 1.1, noise(r, .035, 3) + 1.1 * np.cos(9 * TH + noise(r, .3, 2)) * sst(r0 * .7, r0 * 1.5, RO) - 1.2 * sst(r0, r0 * 1.9, RO)) * sst(r0 * 2.1, r0 * 1.0, RO); h = -.20 * b ** 1.4 + noise(r, .04) * .004 * bare; void = q; return put(h, np.maximum(bare, spl * .6), bare, np.zeros_like(b), .5 + bare * (.10 + .05 * noise(r, .03)) - cavity(h, 20) * .28 + spl * (1 - bare) * .06 + void * 0)
def pit(r, wet=0.):                                     # loose ground: a soft bowl with a low wall around it and rays of what was thrown out
    w = noise(r, .30, 3) * .06; q = (RO + w) / .34; b = sst(1.05, .15, q); wall = np.exp(-((q - 1.22) / .30) ** 2); ray = sst(-.1, 1.5, sum(np.cos(k * TH + r.uniform(0, 6.28)) for k in (5, 7, 11, 13)) * .45 + noise(r, .06) * .5) * sst(.98, .35, RO) * sst(.3, .5, RO); g = noise(r, .025, 3, .8); h = -.20 * b + .07 * wall * (1 + .5 * noise(r, .09)) + ray * .02 + g * .006 * sst(1., .4, RO); crumbs = sst(1.3, 2.2, noise(r, .03, 2)) * sst(.95, .4, RO); h += crumbs * .03
    cov = np.clip(np.maximum.reduce([sst(1.75, 1.0, q), ray * .55, crumbs * .8]), 0, 1); return put(h, cov, np.maximum(b, .45 * wall), b * .10 + wet * b * .25, .5 - b * .14 + wall * .035 + g * .03 - cavity(h, 14) * .25)
def cloth(r, r0=.10):                                   # a small torn hole, threads, dust beaten out around it
    q = outline(r, r0, .30, .10, 1.4); H = sst(1.2, .8, q); th = sum(sst(.012, .0, np.abs((X - a) * np.cos(b) + (Y - c) * np.sin(b) + .05 * np.sin(7 * (X + Y) + a * 9))) * sst(.34, .12, np.hypot(X - a, Y - c)) for a, b, c in r.uniform(-.18, .18, (7, 3)) * [1, 17, 1]); th = np.clip(th, 0, 1); pk = sum(np.cos(k * TH + r.uniform(0, 6.28)) for k in (4, 6, 9)); h = -.05 * sst(.55, .0, RO) + .012 * pk * sst(.6, .1, RO) * sst(.05, .2, RO) - H * .2
    d = sst(.95, .1, RO + noise(r, .14) * .16) * .6; return put(h, np.maximum.reduce([H, th, d]), th * .9, H * (1 - th * .7), .5 + d * .055 - cavity(h, 8) * .3)
def glass(r):                                           # a small hole, crushed white round it, long cracks with a few rings between them
    q = outline(r, .055, .2, .05); H = sst(1.15, .85, q); c = np.clip(cracks(r, 17, .06, .98, .007) + cracks(r, 9, .06, .55, .008), 0, 1); W = noise(r, .2, 3) * .05; seg = np.floor((TH + W * 6) / 6.2832 * 13); ring = np.zeros((N, N))
    for rr in (.17, .27, .41): d = np.abs(RO * (1 + .10 * np.sin(seg * 5.1 + rr * 40)) - rr); ring = np.maximum(ring, sst(.006, 0, d) * (np.sin(seg * 7.7 + rr * 90) > .05))
    crush = sst(.24, .06, RO + noise(r, .05) * .03) * (1 - H); lines = np.maximum(c, ring); return put(-lines * .01 + noise(r, .03) * .004 * crush, np.maximum.reduce([lines * .85, crush * .8, H]), 1 - H, H * .9, .5 + .12 * crush + .05 * lines)
def bark(r):                                            # bark knocked off in a slab: pale wet wood, a hole, ragged edge
    q = outline(r, .40, .30, .10, 1.75); q *= 1; g = gf(r.standard_normal((N, N)), (40, 1.5), mode='wrap'); g /= g.std(); inn = sst(1.04, .97, q); hq = outline(r, .12, .15, .05, 1.2); H = sst(1.2, .8, hq); h = inn * (-.10 + g * .012) - H * .28; return put(h, np.maximum(inn, sst(1.35, 1.0, q) * .5), inn * (1 - H * .5), H, .5 + inn * (.05 + .045 * g - cavity(h, 7) * .45) - sst(1.35, 1.0, q) * (1 - inn) * .12)
R = lambda s: np.random.default_rng(s)
CELLS = [('plaster', lambda: spall(R(1), .43, .10, .09, .45, 16, 7, .06, .007)), ('plaster', lambda: spall(R(2), .47, .11, .10, .45, 18, 8, .06, .007)), ('brick', lambda: spall(R(33), .40, .12, .17, .85, 18, 4, .025, .006)), ('glass', lambda: glass(R(4))),
  ('concrete', lambda: spall(R(5), .47, .085, .11, .60, 30, 8, .015, .010, .42)), ('concrete', lambda: spall(R(6), .44, .09, .12, .60, 26, 9, .015, .010, .42)), ('stone', lambda: spall(R(7), .45, .045, .12, 1.15, 13, 5, .012, .003, .32)), ('wood', lambda: wood(R(8))),
  ('wood', lambda: wood(R(9), .13)), ('metal', lambda: metal(R(10))), ('metal', lambda: metal(R(11), .26, 4)), ('dent', lambda: dent(R(12))), ('sand', lambda: pit(R(13))), ('cloth', lambda: cloth(R(14))), ('bark', lambda: bark(R(15))), ('earth', lambda: pit(R(16), 1.))]
if __name__ == '__main__':
    A = [a for a in sys.argv[1:] if not a.startswith('--')]; look = '--look' in sys.argv; out = A[0] if A and not look else os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/assets/fx/marks.webp'); im = np.zeros((4 * C, 8 * C, 3), np.float32); im[:, :4 * C, 0] = .5; im[:, 4 * C:, :2] = .5; cells = []
    for i, (n, f) in enumerate(CELLS):
        v = [np.asarray(Image.fromarray(q.astype(np.float32), 'F').resize((C, C), Image.LANCZOS)).clip(0, 1) for q in f()]; y, x = i // 4 * C, i % 4 * C; im[y:y + C, x:x + C] = np.dstack(v[:3]); im[y:y + C, x + 4 * C:x + 5 * C] = np.dstack(v[3:]); cells.append((n, v))
    Image.fromarray((im * 255 + .5).astype(np.uint8)).save(out, quality=88, method=6); print(out, os.path.getsize(out) // 1024, 'KB')
    if look: # lit from the upper left like the desert, on a flat colour
        W = {'plaster': (.62, .55, .45), 'brick': (.42, .27, .20), 'concrete': (.42, .41, .39), 'stone': (.45, .40, .33), 'wood': (.24, .19, .14), 'metal': (.25, .32, .33), 'dent': (.20, .21, .22), 'sand': (.50, .375, .255), 'cloth': (.30, .27, .18), 'glass': (.10, .13, .15), 'bark': (.16, .13, .10), 'earth': (.12, .10, .06)}; F = {'plaster': (1.0, .74, .50), 'brick': (1.45, .86, .62), 'concrete': (1.28, 1.24, 1.18), 'stone': (1.45, 1.36, 1.2), 'wood': (1.95, 1.45, .92), 'metal': (1.5, 1.45, 1.4), 'dent': (1.7, 1.65, 1.6), 'sand': (.98, .76, .54), 'glass': (3.2, 3.4, 3.4), 'cloth': (1.25, 1.12, .9), 'bark': (2.6, 2.0, 1.25), 'earth': (.62, .56, .48)}
        S = np.array([-.62, .55, .56]); S /= np.linalg.norm(S); sheet = np.zeros((4 * C, 4 * C, 3))
        for i, (n, (sh, cov, fr, nx, ny, dk)) in enumerate(cells):
            w = np.array(W[n]); n3 = np.dstack([nx * 2 - 1, ny * 2 - 1, np.zeros_like(nx)]); n3[..., 2] = np.sqrt(np.clip(1 - n3[..., 0] ** 2 - n3[..., 1] ** 2, .05, 1)); rel = (.30 + .9 * np.clip(n3 @ S, 0, 1)) / (.30 + .9 * S[2]); base = np.ones((C, C, 3)) * w * (1 + .05 * noise(R(99), .1))[::2, ::2, None]; lum = base @ np.array([.3, .59, .11]); t = (base * (1 - fr[..., None]) + lum[..., None] * np.array(F[n]) * fr[..., None]) * (sh * 2)[..., None] * rel[..., None] * (1 - .93 * dk[..., None]); y, x = i // 4 * C, i % 4 * C; sheet[y:y + C, x:x + C] = base * (1 - cov[..., None]) + t * cov[..., None]
        Image.fromarray((np.clip(sheet * 1.25, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(os.path.join(A[0], 'marks_look.png'))
