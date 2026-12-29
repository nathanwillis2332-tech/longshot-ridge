"""Skin parts: head, eyes, hands with forearm, feet; plus their paint (albedo, roughness, stubble and brow masks)."""
from head import *; from lib.bake import *; from headgear import grid_f
import weights as WT
NA, NB_ = Noise(101), Noise(102)
def ear_local(P):
    c = np.array([.0745, 1.659, -.010]); u = np.array([.10, .975, -.20]); u /= np.linalg.norm(u); o = np.array([.86, -.02, .50]); o -= u * (u @ o); o /= np.linalg.norm(o); v = np.cross(o, u); v = v if v[2] < 0 else -v; q = P * np.stack([np.sign(P[:, 0]), 0 * P[:, 0] + 1, 0 * P[:, 0] + 1], 1) - c; return q @ u, q @ v, q @ o
def ear_mask(P): u, v, o = ear_local(P); return (np.sqrt((u / .036) ** 2 + ((v - .006) / .0215) ** 2) < 1) & (o > .0005 + .06 * np.clip(-v, 0, 1)) & (np.abs(P[:, 0]) > .068)
def loop_sub(V, F):
    from lib.cloth import loop_subdivide
    return loop_subdivide(V, F)
def head_hi():
    p = f'{CACHE}/head_hi.npz'
    if os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(HERE + 'head.py'): z = np.load(p); return z['V'], z['F'], z['C']
    V, F = base_head(); V = detail(V, F); # drop the invisible inside: eye cavity walls and nostril depths stay
    V, F = clip_(V, F); A = adjacency(len(V), F); S1 = V
    for _ in range(3): S1 = S1 + .5 * (sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ (A @ S1) - S1)
    N = vnormals(V, F); C = smooth_attr(((S1 - V) * N).sum(1), F, len(V), 6, .6, A) / .00006; np.savez(p, V=V, F=F, C=C); return V, F, C
def clip_(V, F):
    from lib.cloth import clip
    V, F = clip(V, F, (0, -1, 0), -1.418); return largest(V, F)
def brow_line(P):
    """signed distance-ish coords of the eyebrow: along t 0..1, across s"""
    x = np.abs(P[:, 0]); y = P[:, 1]; t = (x - .0125) / .0425; yc = 1.6805 + .0040 * np.sin(np.clip(t, 0, 1) * 2.2) - .0045 * np.clip(t - .55, 0, 1) * 1.6; return t, y - yc
def strands(P, ang, freq, N, seed, anis=9):
    """thin anisotropic hair pattern in the x-y plane, angle per point"""
    c, s = np.cos(ang), np.sin(ang); a = P[:, 0] * c + P[:, 1] * s; b = -P[:, 0] * s + P[:, 1] * c; return N(np.stack([a * freq / anis, b * freq, P[:, 2] * freq * .25], 1), 1., seed)
LIP_U = np.array([(0, 1.6098), (.0052, 1.6114), (.0130, 1.6086), (.0265, 1.6008)]); LIP_L = np.array([(0, 1.5896), (.0100, 1.5904), (.0200, 1.5948), (.0268, 1.5993)])
def paint_head(P, N, cv):
    x, y, z = P.T; ax = np.abs(x); f = lambda q, o=4, s=0.: NA.fbm(P, q, o, off=s)
    tone = np.tile([.385, .225, .145], (len(P), 1)) * (1 + .055 * f(18) + .035 * f(70, 3, 5.) + .03 * f(260, 2, 9.))[:, None]
    red = 0 * x
    def g(c, r, a): return a * np.exp(-(((np.stack([ax, y, z], 1) - c) / r) ** 2).sum(1))
    red += g((.044, 1.634, .075), (.018, .015, .03), .32) + g((0, 1.627, .12), (.014, .012, .02), .42) + g((.013, 1.625, .10), (.006, .008, .012), .35) + g((0, 1.70, .09), (.045, .018, .03), .14) + g((0, 1.567, .09), (.016, .010, .02), .18); em = ear_mask(P); red += .45 * em; red *= 1 + .35 * f(60, 3, 2.)
    tone *= 1 + red[:, None] * np.array([.10, -.20, -.24])
    dk = g((.032, 1.6505, .092), (.016, .0065, .02), .42) + g((.0165, 1.6595, .09), (.006, .010, .02), .40) + g((.032, 1.672, .092), (.017, .005, .02), .25); tone *= (1 - dk)[:, None] * [1, 1, 1] + dk[:, None] * np.array([.62, .50, .52])
    neck = ss_(1.56, 1.50, y); tone *= (1 - .10 * neck)[:, None]
    fr = z > .055; up = np.interp(ax, LIP_U[:, 0], LIP_U[:, 1]); lo = np.interp(ax, LIP_L[:, 0], LIP_L[:, 1]); d = np.minimum(up - y, y - lo); lip = ss_(-.0010, .0012, d) * (ax < .0272) * fr * ss_(.0275, .0225, ax); lc = np.array([.265, .128, .096]) * (1 + .22 * np.clip(NB_(np.stack([x * 700, y * 60, z * 60], 1)), -1.5, 1.5) + .06 * f(40))[:, None]; tone = tone * (1 - lip * .62)[:, None] + lc * (lip * .62)[:, None]
    ml = np.exp(-((y - (1.6003 + .0006 * np.sin(ax * 260))) / .0010) ** 2) * (ax < .0278) * fr; tone *= (1 - .78 * ml)[:, None]
    nos = np.exp(-(((np.stack([ax, y, z], 1) - (.0068, 1.6195, .1085)) / (.0035, .0040, .0060)) ** 2).sum(1)); tone *= (1 - .80 * np.clip(nos * 1.4, 0, 1))[:, None]
    # lid margins: pink wet rim, lash root darkness
    e = np.stack([ax, y, z], 1) - EYE; r = np.linalg.norm(e, axis=1); rim = (r < .0149) & (z > .088); inner = ss_(.0136, .0126, r) * (z > .084); tone = tone * (1 - inner * .6)[:, None] + np.array([.40, .17, .14]) * (inner * .6)[:, None]
    ey = np.where(e[:, 0] > 0, 1, 1); lash = ss_(.0151, .0138, r) * (z > .086) * ss_(.0, .004, e[:, 1]) * .55; tone *= (1 - lash)[:, None]
    cav = np.clip(-cv, 0, 3); rdg = np.clip(cv, 0, 3); tone *= (1 - .10 * cav + .02 * rdg)[:, None]
    # moles / freckles
    rg = np.random.default_rng(4)
    for _ in range(14): c = np.array([rg.uniform(-.055, .055), rg.uniform(1.57, 1.73), .08]); tone *= (1 - rg.uniform(.2, .5) * np.exp(-((x - c[0]) ** 2 + (y - c[1]) ** 2) / rg.uniform(.0005, .0011) ** 2) * (z > .04))[:, None]
    # masks: beard area, scalp hair area, brow strands
    jawln = 1.5445 + .75 * np.clip(.05 - z, 0, .2) * 0; bt = np.interp(z, [.0, .02, .040, .055, .070, .085, .11], [1.655, 1.632, 1.606, 1.598, 1.602, 1.6165, 1.6175]); nb = .0035 * f(85, 3, 11.); beard = ss_(.008, -.014, y - bt + nb) * ss_(1.500, 1.550, y + .10 * (z - .05) + nb * 2) * ss_(-.010, .016, z + nb * 2) * (1 - lip) * (1 - .55 * g((.016, 1.588, .095), (.006, .006, .02), 1.) * 0); beard *= 1 - np.clip(g((.0, 1.6165, .11), (.0032, .006, .02), .7), 0, 1); beard = np.where(em, 0, beard)
    hl = 1.728 - .0 * ax + .006 * np.sin(ax * 95); fl = np.interp(ax, [0, .03, .05, .060, .068, .075, .09], [1.733, 1.730, 1.722, 1.700, 1.672, 1.660, 1.655]); front = y - fl; back = y - (1.585 + .02 * np.cos(x * 40)); scalp = np.where(z > -.005, ss_(-.009, .011, front + .005 * f(120, 2)), 0) ; scalp = np.maximum(scalp, ss_(.016, -.010, z) * ss_(-.030, .022, back + .004 * f(100, 2)) * (1 - ss_(.012, -.006, y - 1.665 + .0) * ss_(-.028, -.018, z))); scalp = np.where(em, 0, scalp)
    t, s = brow_line(P); w = .0062 * (1 - .50 * np.clip(t, 0, 1)) ; bm = ss_(1.25, .55, np.abs(s) / w) * ss_(-.06, .10, t) * ss_(1.06, .80, t) * (z > .04); ang = np.where(x > 0, 1, -1) * (1.15 - 1.05 * np.clip(t, 0, 1)); hs = strands(np.stack([(t - .5) * .0425, s, 0 * s], 1), 1.0 - .85 * np.clip(t, 0, 1), 1700, NB_, 3., 7); brow = np.clip(bm * (.62 + .38 * ss_(-.8, .8, hs)), 0, 1) * ss_(-1.6, .2, hs + 2.2 * (bm - .5))
    fol = NA(P, 900, 3.); rough = .56 + .06 * f(30) - .10 * g((0, 1.66, .10), (.02, .05, .03), 1.) - .09 * g((0, 1.71, .09), (.04, .02, .03), 1.) - .16 * lip + .10 * neck
    # micro relief: pores and fine creases
    pore = np.clip(NB_(P, 1150, 7.) - .55, 0, 2) * (.4 + g((.030, 1.635, .10), (.02, .03, .04), 1.) + .5 * g((0, 1.63, .12), (.014, .02, .03), 1.)); h = -.00006 * pore - .00003 * np.abs(NA(P * [1, 1, 1], 420, 2.)) - .00014 * lip * np.abs(NB_(np.stack([x * 620, y * 50, z * 50], 1))) + .00022 * brow; return dict(alb=tone, h=h, m=np.stack([beard, scalp, brow], 1), rough=rough)
def ss_(a, b, x): return smoothstep(a, b, x)
def hand_hi():
    p = f'{CACHE}/hand_hi.npz'
    if os.path.exists(p) and os.path.getmtime(p) > max(os.path.getmtime(HERE + 'body.py'), 0): z = np.load(p); return z['V'], z['F'], z['C']
    from lib.cloth import clip
    f = full(); V, F = f.grid((.30, .885, -.085), (.73, 1.33, .11), .0011).mesh(); a = J['upperArmL']; dd = np.array([.7071, -.7071, 0]); V, F = clip(V, F, -dd, -(a @ dd + .245)); V, F = clip(V, F, lambda V: -np.linalg.norm(V[:, :2] - [.20, 1.1], axis=1) + .12, 0); V, F = largest(V, F); V = smooth(V, F, 3); B = Brush(V, F); w = J['handL']; d = dd; n = np.array([.7071, .7071, 0]); zz = np.array([0, 0, 1.])
    M = dict(mirror=False)
    for f_, k in zip(('index', 'middle', 'ring', 'pinky'), (.0009, .0011, .0010, .0008)):
        a1 = J[f_ + '1L']; B.stroke([w + d * .018 + n * .015 + zz * a1[2] * .35, (w + a1) / 2 + n * .0165 + zz * .001, a1 + n * .012 - d * .006], .0021, k, taper=.15, **M)
        for q, wd in (('2', .0088), ('3', .0075)):
            j = J[f_ + q + 'L']
            for o, am in ((-.0024, .00030), (0, .00042), (.0024, .00030)): B.stroke([j + n * .0085 + d * o - zz * wd * .7, j + n * .0098 + d * o, j + n * .0085 + d * o + zz * wd * .7], .0007, -am, taper=.2, **M)
            B.stroke([j - n * .0075 - zz * wd, j - n * .0092, j - n * .0075 + zz * wd], .0009, -.0007, taper=.1, **M)
        B.stroke([a1 + d * .017 - n * .0095 - zz * .0085, a1 + d * .017 - n * .0112, a1 + d * .017 - n * .0095 + zz * .0085], .0010, -.0007, taper=.1, **M)
    # palm lines, wrist creases, veins
    P = lambda t, z_, h: w + d * t + zz * z_ - n * h
    for L_ in ([P(.030, .016, .017), P(.050, .010, .012), P(.066, .020, .013), P(.070, .032, .012)], [P(.045, -.030, .017), P(.056, -.008, .012), P(.062, .020, .013)], [P(.070, -.034, .015), P(.073, -.015, .014), P(.078, .008, .014), P(.086, .018, .013)]): B.stroke(L_, .0012, -.0010, taper=.15, **M)
    for t in (-.002, .004): B.stroke([P(t, -.024, .013), P(t + .002, 0, .0165), P(t, .024, .013)], .0010, -.0006, taper=.15, **M)
    Q = lambda t, z_, h: w + d * t + zz * z_ + n * h
    for L_ in ([Q(-.10, .012, .024), Q(-.05, .018, .020), Q(-.01, .008, .017), Q(.025, .010, .0165), Q(.055, .014, .0165)], [Q(.025, .010, .0165), Q(.045, -.004, .0165), Q(.06, -.007, .0165)], [Q(-.08, -.012, .022), Q(-.02, -.006, .018), Q(.02, -.018, .0155), Q(.05, -.025, .0145)]): B.stroke(L_, .0022, .0009, taper=.15, **M)
    # nails
    for f_, r in (('index', .0079), ('middle', .0081), ('ring', .0076), ('pinky', .0066), ('thumb', .0098)):
        u, v, hgt, L_ = nail_uv(B.V, f_); r *= .80; e = np.maximum(np.abs(v) / r, np.abs((u - .60 * L_) / (.44 * L_))); rr = ((np.abs(v) / r) ** 3.5 + (np.abs(u - .60 * L_) / (.44 * L_)) ** 3.5) ** (1 / 3.5); on = hgt > r * .25; B.V = B.V + B.N * ((.00025 * ss_(1.05, .85, rr) - .00055 * np.exp(-((rr - 1.12) / .09) ** 2) + .0002 * np.exp(-((rr - 1.35) / .12) ** 2)) * on)[:, None]
    V = smooth(B.V, F, 1, .3); N = vnormals(V, F); S1 = smooth(V, F, 4); C = smooth_attr(((S1 - V) * N).sum(1), F, len(V), 3) / .00008; np.savez(p, V=V, F=F, C=C); return V, F, C
def nail_uv(P, f_):
    c = J[f_ + '3L']; e = J[f_ + 'EndL']; d = e - c; L_ = np.linalg.norm(d); d = d / L_; n = np.array([.7071, .7071, 0]) if f_ != 'thumb' else np.array([.55, .55, .62]); n = n - d * (n @ d); n /= np.linalg.norm(n); s = np.cross(d, n); q = P - c; u, v, h = q @ d, q @ s, q @ n; bad = (np.abs(v) > .02) | (u < -.02) | (u > .04) | (np.abs(h) > .02); h = np.where(bad, -1, h); return u, v, h, L_
def paint_hand(P, N, cv):
    f = lambda q, o=4, s=0.: NA.fbm(P, q, o, off=s); n = np.array([.7071, .7071, 0]); dors = N @ n; pal = ss_(.1, -.5, dors) * ss_(.40, .43, (P - J['upperArmL']) @ [.7071, -.7071, 0]); tone = np.tile([.375, .215, .138], (len(P), 1)) * (1 + .06 * f(20) + .05 * f(80, 3, 5.) + .04 * f(300, 2, 8.))[:, None]; tone = tone * (1 - pal)[:, None] + np.array([.47, .285, .205]) * pal[:, None] * (1 + .06 * f(90, 3))[:, None]
    k = 0
    for f_ in ('index', 'middle', 'ring', 'pinky', 'thumb'):
        for q, r in (('1', .011), ('2', .0085), ('3', .0065), ('End', .007)):
            if f_ == 'thumb' and q == '1': continue
            k = k + .55 * np.exp(-((P - J[f_ + q + 'L'] - n * .006) ** 2).sum(1) / r ** 2)
    tone *= 1 + np.clip(k, 0, 1)[:, None] * np.array([-.06, -.20, -.22]); tone *= (1 - .13 * np.clip(-cv, 0, 3) + .02 * np.clip(cv, 0, 3))[:, None]; rough = .62 + .05 * f(40)
    for f_, r in (('index', .0079), ('middle', .0081), ('ring', .0076), ('pinky', .0066), ('thumb', .0098)):
        u, v, hgt, L_ = nail_uv(P, f_); r *= .80; rr = ((np.abs(v) / r) ** 3.5 + (np.abs(u - .60 * L_) / (.44 * L_)) ** 3.5) ** (1 / 3.5); on = ss_(1.05, .92, rr) * (hgt > r * .25); tip = ss_(.93 * L_, .98 * L_, u); col = np.array([.50, .30, .235]) * (1 - tip)[:, None] + np.array([.46, .40, .31]) * tip[:, None]; tone = tone * (1 - on)[:, None] + col * on[:, None]; rough = rough * (1 - on) + .38 * on; dirt = np.exp(-((rr - 1.06) / .08) ** 2) * (hgt > r * .1); tone *= (1 - .45 * dirt)[:, None]
    hair = strands(np.stack([P @ [.7071, -.7071, 0], P[:, 2], P @ n], 1), .35 + 0 * k, 1100, NB_, 5., 12); fh = ss_(.44, .30, (P - J['upperArmL']) @ [.7071, -.7071, 0]) * ss_(-.2, .5, dors); tone *= (1 - .35 * fh * ss_(1.1, 1.8, hair))[:, None]; h = -.00004 * np.abs(NB_(P, 700)) - .00005 * np.abs(NA(P, 330, 3.)); return dict(alb=tone, h=h, m=np.zeros((len(P), 3)), rough=rough)
def foot_hi():
    p = f'{CACHE}/foot_hi.npz'
    if os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(HERE + 'body.py'): z = np.load(p); return z['V'], z['F'], z['C']
    from lib.cloth import clip
    V, F = full().grid((.02, -.02, -.12), (.19, .30, .22), .0013).mesh(); V, F = clip(V, F, (0, 1, 0), .255); V, F = largest(V, F); V = smooth(V, F, 3); B = Brush(V, F)
    for x0, z0, x1, z1 in ((.100, .02, .092, .125), (.106, .02, .111, .13), (.112, .02, .125, .125), (.118, .015, .137, .115)): B.stroke([(x0, .085, z0), ((x0 + x1) / 2, .060, (z0 + z1) / 2), (x1, .032, z1)], .0030, .0012, mirror=False, taper=.2)
    B.V = smooth(B.V, F, 1); N = vnormals(B.V, F); S1 = smooth(B.V, F, 4); C = smooth_attr(((S1 - B.V) * N).sum(1), F, len(V), 3) / .0001; np.savez(p, V=B.V, F=F, C=C); return B.V, F, C
def paint_foot(P, N, cv):
    f = lambda q, o=4, s=0.: NA.fbm(P, q, o, off=s); tone = np.tile([.345, .205, .135], (len(P), 1)) * (1 + .07 * f(22) + .05 * f(90, 3, 5.))[:, None]; dust = ss_(.10, .0, P[:, 1] + .02 * f(30)) * .55; tone = tone * (1 - dust)[:, None] + np.array([.40, .31, .21]) * dust[:, None]; rough = .72 + 0 * dust
    for x1, z1, r in ((.090, .176, .0100), (.1120, .182, .0060), (.1275, .173, .0056), (.1420, .160, .0052), (.1545, .142, .0050)):
        rr = np.sqrt(((P[:, 0] - x1) / r) ** 2 + ((P[:, 2] - z1 - .002) / (r * .95)) ** 2); on = ss_(1.05, .85, rr) * (N[:, 1] > .2); tone = tone * (1 - on)[:, None] + np.array([.46, .32, .25]) * on[:, None]; tone *= (1 - .4 * np.exp(-((rr - 1.1) / .12) ** 2) * (N[:, 1] > .0))[:, None]
    tone *= (1 - .12 * np.clip(-cv, 0, 3))[:, None]; return dict(alb=tone, h=-.00006 * np.abs(NA(P, 300, 3.)), m=np.zeros((len(P), 3)), rough=rough)
def eyeball():
    """front cap of the left eye, corneal bulge, planar uv"""
    n, m = 28, 14; th = np.linspace(0, 1.35, m); a = np.arange(n) / n * 2 * np.pi; T, A = np.meshgrid(th, a, indexing='ij'); r = .01205 + .00055 * ss_(.52, .30, T); V = EYE + np.stack([np.sin(T) * np.cos(A) * r, np.sin(T) * np.sin(A) * r, np.cos(T) * r], -1).reshape(-1, 3); F = grid_f(m, n); t = V[F]; F = F[np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-12]; V, F = weld(V, F, 1e-7); t = V[F]; s = (np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]) * (t.mean(1) - EYE)).sum(1).sum(); F = F if s > 0 else F[:, ::-1]; return V, F
def paint_eye(P, N, cv):
    q = P - EYE + [0, .0012, 0]; r = np.hypot(q[:, 0], q[:, 1]); a = np.arctan2(q[:, 1], q[:, 0]); R0 = .0058; k = np.stack([np.cos(a) * 14, np.sin(a) * 14, r * 260], 1); fib = NA(k, 1.) * .5 + NA(k * [2.3, 2.3, .6], 1., 9.) * .5; iris = np.array([.105, .050, .020]) * (1 + .55 * fib)[:, None]; iris = iris * (1 + 1.3 * np.exp(-((r - .0030) / .0010) ** 2))[:, None]; iris *= (1 - .75 * ss_(.0046, .0058, r))[:, None]; pup = ss_(.00215, .00185, r); iris *= (1 - pup * .97)[:, None]
    ve = np.clip(1 - np.abs(NB_(np.stack([np.cos(a) * 9, np.sin(a) * 9, r * 330], 1))) * 6, 0, 1) * ss_(.007, .0115, r); scl = np.array([.50, .45, .39]) * (1 - .16 * ss_(.008, .012, r))[:, None]; scl = scl * (1 - ve[:, None] * np.array([.10, .45, .45])); w = ss_(R0 - .0003, R0 + .0004, r); return dict(alb=iris * (1 - w)[:, None] + scl * w[:, None], h=0 * r, m=np.zeros((len(P), 3)), rough=0 * r + .08)
if __name__ == '__main__':
    V, F, C = head_hi(); N = vnormals(V, F); d = paint_head(V, N, C); alb = d['alb'].copy(); alb *= (1 - .85 * d['m'][:, 2])[:, None]; alb *= (1 - .35 * d['m'][:, 0] - .5 * d['m'][:, 1])[:, None]; eV, eF = eyeball(); ec = paint_eye(eV, eV, 0)['alb']; eR = eV * [-1, 1, 1]
    # dense eye for preview
    for _ in range(3): eV, eF = loop_sub(eV, eF)
    ec = paint_eye(eV, eV, 0)['alb']; G = np.concatenate([F, eF + len(V), eF[:, ::-1] + len(V) + len(eV)]); W = np.concatenate([V, eV, eV * [-1, 1, 1]]); K = np.concatenate([alb, ec, ec]); c = (0, 1.645, 0); v = lambda q, h=.27, c=c, s=(480, 600): render(W, G, None, q, center=c, height=h, size=s, spec=.10, color=K, persp=1.2, sun=(-.62, .45, .85))
    sheet([v((0, 0, 1)), v((.7, .05, .75)), v((1, 0, .1)), v((-.7, .15, .7))], SHOTS + 'skin_head.png'); sheet([v((0, 0, 1), .08, (.026, 1.664, .09)), v((0, 0, 1), .08, (0, 1.608, .1)), v((1, 0, .3), .085, (.08, 1.658, -.005))], SHOTS + 'skin_head_d.png')
    V, F, C = hand_hi(); N = vnormals(V, F); K = paint_hand(V, N, C)['alb']; ce = (.62, .995, .010); sheet([render(V, F, None, q, up=(-.7, .7, 0), center=ce, height=.25, size=(480, 560), color=K, spec=.05, sun=s_) for q, s_ in (((.7, .7, .1), (.2, .8, .6)), ((-.7, -.7, .15), (-.6, -.3, .7)), ((.1, .1, 1), (-.3, .6, .7)))], SHOTS + 'skin_hand.png')
