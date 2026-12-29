"""Garments: loose shells around the body, simulated so folds are real, then given seams, plackets, pockets and cuffs."""
from body import *; from lib.cloth import *; from lib.bake import Noise, smoothstep as ss
import weights as WT
from scipy.spatial import cKDTree
D = np.array([.7071, -.7071, 0])
def limb_axis(P):
    """arm axis for sleeve points, vertical elsewhere"""
    R = WT.region(P); a = (R[:, 1] + R[:, 2])[:, None]; s = np.sign(P[:, :1]); ax = np.tile([0., 1, 0], (len(P), 1)) * (1 - a) + np.concatenate([.7071 * s, -.7071 + 0 * s, 0 * s], 1) * a; return ax / np.linalg.norm(ax, axis=1, keepdims=True), a[:, 0], R
def fullness(along, around):
    """along / around: callables(P, arm, R) or numbers"""
    def f(P, d):
        ax, a, R = limb_axis(P); c = (d * ax).sum(1) ** 2; al = along(P, a, R) if callable(along) else along; ar = around(P, a, R) if callable(around) else around; return 1 + al * c + ar * (1 - c)
    return f
def armt(P):
    """distance along the arm from the shoulder joint, lateral distance"""
    s = np.sign(P[:, 0]); a = J['upperArmL']; q = P * np.stack([s, 0 * s + 1, 0 * s + 1], 1) - a; t = q @ D; return t, np.linalg.norm(q - t[:, None] * D, axis=1), q
def shell(S, h=.004, iso=0., edge=.0058, clips=(), lo=(-.72, .02, -.24), hi=(.72, 1.60, .28)):
    G = S.grid(lo, hi, h, margin=.05); V, F = G.mesh(iso); V = smooth(V, F, 6)
    for n, d in clips: V, F = clip(V, F, n, d)
    V, F = largest(V, F); V, F = isotropic(V, F, edge); V, F = largest(V, F); V = relax_tangent(V, F, 6); return V, F
A0 = J['upperArmL']; Pa = lambda t: A0 + D * t
def neckhole(r=.070, y=1.440, rz=.070, z0=-.010, slope=.45):
    """>0 inside the removed plug"""
    return lambda V: np.minimum(1 - np.sqrt((V[:, 0] / r) ** 2 + ((V[:, 2] - z0) / rz) ** 2), (V[:, 1] - y - slope * -(V[:, 2] - z0)) * 12) * .05
def cuff_clip(t): return [(lambda V, t=t: np.where(V[:, 0] > 0, (V - A0) @ D, (V * [-1, 1, 1] - A0) @ D) * (armt(V)[1] < .16) - t, 0)]
def top_shape(loose=1., sleeve=(.070, .064, .052), sl=.505, hem=.86, bottom=(.178, .134), skirt=None, ease=0.):
    S = Sculpt(); l = loose; M = dict(mirror=True)
    S.ell((0, 1.27, .000), (.168 * l, .235, .130 * l), k=.05); S.ell((0, 1.385, -.012), (.176, .098, .108), k=.05); S.ell((0, 1.05, .002), (.166 * l, .26, .128 * l), k=.08)
    S.seg((.05, 1.462, -.018), (.180, 1.425, -.016), .068, .066, .05, **M); S.ell((0, 1.455, -.012), (.088, .066, .078), k=.045)
    if skirt: [S.seg((0, y0, .002), (0, y1, .004), r0, r1, .06, side=(1, 0, 0), sc=1.28) for y0, y1, r0, r1 in skirt]
    else: S.seg((0, 1.00, .0), (0, .78, .0), bottom[1] * l, bottom[1] * l * 1.04, .06, side=(1, 0, 0), sc=bottom[0] / bottom[1])
    S.curve([Pa(-.01), Pa(.12), Pa(.285), Pa(.42), Pa(sl + .05)], [.068, sleeve[0], sleeve[1] + .002, (sleeve[1] + sleeve[2]) / 2, sleeve[2]], 14, .035, mirror=True)
    return S
def ring(P, y, off):
    """target points hugging the body at height y (belt line)"""
    f = field(); Q = P.copy(); 
    for _ in range(12): d = f.at(Q); g = f.grad(Q); g[:, 1] = 0; Q = Q - g * (d - off)[:, None] * .8
    return Q
def cuff_target(P, t, lat, r):
    s = np.sign(P[:, :1]); q = armt(P)[2]; tt = t[:, None] * D; T = A0 + tt + (q - tt) * (r / np.maximum(lat, .01))[:, None]; T[:, 0] *= s[:, 0]; return T
SIM = dict(sub=22, g=2.5, damp=.994)
def finish(name, V, X, F): X = smooth(X, F, 1, .4); np.savez(f'{CACHE}/g_{name}.npz', P0=V, X=X, F=F); return V, X, F
def load(name): z = np.load(f'{CACHE}/g_{name}.npz'); return z['P0'], z['X'], z['F']
def do_top(name, seed, shape, hem, sl, cuffr, al, ar, nh=None, tuck=None, bend=.10, frames=50, edge=.0058, pinneck=True, slit=None, thick=.004, fr=.35):
    S = top_shape(**shape); cl = [((0, -1, 0), -hem), *cuff_clip(sl), (nh or neckhole(), 0)]
    if slit: cl.append((slit, 0))
    V, F = shell(S, clips=cl, edge=edge, lo=(-.72, hem - .05, -.30), hi=(.72, 1.60, .32)); t, lat, _ = armt(V); arm = WT.region(V)[:, 1:3].sum(1) > .5; pin = np.zeros(len(V)); PT = V.copy()
    bd = np.unique(boundary(F)); nb = bd[(V[bd, 1] > 1.40) & (np.abs(V[bd, 0]) < .1)]; dn = cKDTree(V[nb]).query(V)[0]; pin = np.where(dn < .02, .5, 0)
    if cuffr: c = arm & (t > sl - .05); PT[c] = cuff_target(V, t, lat, cuffr)[c]; pin[c] = .22
    if tuck: c = (V[:, 1] < tuck + .02) & ~arm; PT[c] = ring(V[c], 0, .012); pin[c] = .25
    X = simulate(V, F, field(), fullness(al, ar), pin, PT, bend=bend, frames=frames, seed=seed, thick=thick, fr=fr, **SIM); print(name, len(V)); return finish(name, V, X, F)
def shirt():   # tucked field shirt
    return do_top('shirt', 1, dict(loose=1.02, bottom=(.170, .130), sleeve=(.064, .056, .046)), .985, .505, .037, lambda P, a, R: .075 * (1 - a) + .115 * a, lambda P, a, R: .07 + .03 * a, tuck=.985)
def rolled():  # untucked, sleeves rolled above the elbow
    return do_top('rolled', 2, dict(loose=1.03, sleeve=(.066, .062, .060), sl=.275, bottom=(.186, .142)), .855, .275, .055, lambda P, a, R: .025 + .10 * a, lambda P, a, R: .05 + .02 * a, bend=.15, fr=.02)
def jacket():
    return do_top('jacket', 3, dict(loose=1.08, sleeve=(.070, .063, .054), bottom=(.186, .144)), .825, .515, .043, lambda P, a, R: .035 + .085 * a, lambda P, a, R: .05 + .02 * a, nh=neckhole(.078, 1.435, .078), bend=.22, thick=.008, fr=.02)
def tunic():
    slit = lambda V: np.where((np.abs(V[:, 0]) > .1) & (V[:, 1] < .80), .006 - np.abs(V[:, 2] - .004), -.01)
    return do_top('tunic', 4, dict(loose=1.05, sleeve=(.069, .067, .066), skirt=[(1.0, .50, .142, .176)]), .535, .505, None, lambda P, a, R: .03 + .11 * a, lambda P, a, R: .06 + .06 * ss(1.0, .6, P[:, 1]) + .02 * a, bend=.28, nh=neckhole(.068, 1.445, .068), slit=slit, frames=70, fr=.03)
def leg_shape(thigh, knee, hem, y1):
    S = Sculpt(); M = dict(mirror=True); S.ell((0, .985, -.004), (.166, .14, .128), k=.05); S.ell((0, .92, -.004), (.166, .085, .118), k=.04); S.ell((.080, .905, -.070), (.090, .095, .078), k=.04, **M)
    S.curve([(.092, .92, -.002), (.106, .74, .002), (.106, .50, .008), (.107, .30, -.012), (.108, y1 - .06, -.016)], [.088, thigh, knee, (knee + hem) / 2, hem], 16, .016, **M); return S
def do_legs(name, seed, th, kn, hm, y1, al, ar, hemr=None, waist=1.045, bend=.12, frames=60, edge=.0058, g=2.5):
    S = leg_shape(th, kn, hm, y1); V, F = shell(S, clips=[((0, -1, 0), -y1), ((0, 1, 0), waist)], edge=edge, h=.0035, lo=(-.26, y1 - .04, -.24), hi=(.26, 1.12, .22)); pin = np.zeros(len(V)); PT = V.copy()
    c = V[:, 1] > waist - .045; PT[c] = ring(V[c], 0, .010); pin[c] = .3
    if hemr:
        c = V[:, 1] < y1 + .035; cx = np.array([.107, 0, -.016]) * np.array([1, 1, 1]); sg = np.sign(V[:, 0]); q = np.stack([V[:, 0] - sg * .107, 0 * sg, V[:, 2] + .016], 1); r = np.linalg.norm(q, axis=1, keepdims=True); T = V + q * (hemr / r - 1); PT[c] = T[c]; pin[c] = .25
    X = simulate(V, F, field(), fullness(al, ar), pin, PT, bend=bend, frames=frames, seed=seed, **{**SIM, 'g': g}); print(name, len(V)); return finish(name, V, X, F)
def trousers():
    kf = lambda y: np.exp(-((y - .50) / .10) ** 2); return do_legs('trousers', 5, .086, .077, .070, .20, lambda P, a, R: .040 + .048 * ss(.62, .3, P[:, 1]) + .035 * kf(P[:, 1]) + .03 * ss(.80, .92, P[:, 1]), lambda P, a, R: .012 + .02 * kf(P[:, 1]), .056, bend=.16, g=1.5)
def loose():
    return do_legs('loose', 6, .091, .084, .070, .095, lambda P, a, R: .06 + .09 * ss(.5, .15, P[:, 1]) + .03 * ss(.80, .92, P[:, 1]), lambda P, a, R: .03, .050, bend=.2, g=1.3)
ALL = dict(shirt=shirt, rolled=rolled, jacket=jacket, tunic=tunic, trousers=trousers, loose=loose)
if __name__ == '__main__':
    for n in (sys.argv[1:] or ALL):
        V, X, F = ALL[n](); col = np.full((len(X), 3), (.42, .37, .26)); top = n not in ('trousers', 'loose'); c, h, sz = ((0, 1.2, 0), .95, (560, 640)) if top else ((0, .57, 0), 1.08, (400, 740))
        if n == 'tunic': c, h, sz = (0, 1.02, 0), 1.12, (520, 640)
        sheet([render(X, F, None, v, size=sz, color=col, center=c, height=h) for v in ((0, .05, 1), (.8, .05, .6), (-.3, .1, -1))], SHOTS + f'g_{n}.png')
