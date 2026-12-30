"""Anatomical adult body as blended volumes on skeleton.json; hands, feet at finer resolution."""
import json, os, tempfile, numpy as np, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from lib.sdf import *; from lib.mesh import *; from lib.rt import *
SK = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../src/human/skeleton.json')))
J = {n: np.array([x, y, z]) for n, p, x, y, z in SK['center']}; PAR = {n: p for n, p, *_ in SK['center']}; ctr = set(J)
BONES = [n for n, *_ in SK['center']]
for s in 'LR':
    for n, p, x, y, z in SK['left']: J[n + s] = np.array([x if s == 'L' else -x, y, z]); PAR[n + s] = p if p in ctr else p + s; BONES.append(n + s)
BI = {n: i for i, n in enumerate(BONES)}
CACHE = os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'lr_human'); os.makedirs(CACHE, exist_ok=True); SHOTS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../shots/humans/'); os.makedirs(SHOTS, exist_ok=True)
def L(n): return J[n + 'L']
def lerp(a, b, t): return np.array(a) * (1 - t) + np.array(b) * t
def torso(S):
    S.tag = 'torso'; M = dict(mirror=True)
    S.ell((0, 1.265, -.012), (.146, .205, .104), k=.03); S.ell((0, 1.40, -.022), (.150, .085, .078), k=.05); S.ell((0, 1.10, .0), (.134, .17, .092), k=.06); S.ell((0, .975, -.008), (.147, .115, .102), k=.05)
    S.ell((.078, 1.352, .054), (.085, .055, .030), rot(-.25, .30, .22), .05, **M); S.ell((.118, 1.255, -.045), (.045, .15, .062), rot(0, 0, .12), .04, **M); S.seg((.012, 1.545, -.040), (.150, 1.452, -.032), .040, .026, .045, **M)
    S.ell((.050, 1.39, -.080), (.075, .12, .032), rot(.1, 0, 0), .035, **M); S.ell((.090, 1.345, -.088), (.058, .080, .026), rot(0, -.2, .25), .025, **M); S.seg((.032, .99, -.082), (.036, 1.28, -.094), .030, .026, .03, **M); S.seg((0, 1.02, -.102), (0, 1.44, -.112), .012, .014, .03, sub=True)
    S.ell((.076, .905, -.066), (.084, .088, .072), rot(.15, 0, -.1), .035, **M); S.seg((.022, 1.448, .046), (.155, 1.462, .002), .011, .012, .022, **M); S.ell((.115, 1.06, .02), (.036, .09, .06), rot(0, 0, -.12), .04, **M); S.seg((.018, 1.03, .088), (.034, 1.23, .086), .018, .024, .04, **M); S.seg((0, 1.08, .108), (0, 1.36, .108), .006, .008, .03, sub=True)
    S.ell((0, .93, .035), (.07, .075, .065), k=.05); S.seg((0, 1.47, -.020), (0, 1.60, .0), .061, .057, .03); S.seg((.018, 1.462, .040), (.0525, 1.605, -.014), .011, .0115, .02, **M); S.seg((.045, 1.47, -.05), (.035, 1.60, -.045), .030, .026, .03, **M); S.ell((0, 1.513, .046), (.013, .020, .014), k=.016)
def leg(S):
    S.tag = 'leg'; M = dict(mirror=True); h, kn, an = L('thigh'), L('shin'), L('foot')
    S.seg(h + [.006, -.02, 0], kn + [0, .03, 0], .084, .052, .05, **M); S.ell((.104, .715, .036), (.050, .18, .046), rot(-.04, 0, .02), .03, **M); S.ell((.072, .565, .030), (.026, .062, .028), rot(0, 0, -.12), .025, **M); S.ell((.130, .60, .024), (.022, .085, .026), rot(0, 0, .06), .025, **M)
    S.ell((.080, .72, -.036), (.036, .17, .042), k=.03, **M); S.ell((.120, .72, -.034), (.033, .17, .040), k=.03, **M); S.ell((.058, .83, .002), (.048, .10, .055), rot(0, 0, .12), .04, **M); S.ell((.130, .90, -.008), (.040, .11, .062), k=.05, **M)
    S.ell(kn + [0, .008, .040], (.027, .034, .019), k=.016, **M); S.seg(kn + [0, .02, -.006], kn + [.001, -.05, -.004], .051, .047, .03, **M); S.seg(kn + [0, -.03, .034], kn + [0, -.065, .036], .012, .013, .015, **M)
    S.seg(kn + [0, -.05, -.006], an + [0, .03, .004], .046, .031, .03, **M); S.ell((.084, .372, -.034), (.031, .100, .036), rot(.05, 0, -.03), .025, **M); S.ell((.120, .385, -.030), (.029, .088, .032), rot(.05, 0, .05), .025, **M); S.seg((.098, .44, .030), (.103, .12, .006), .018, .016, .025, **M)
    S.seg((.106, .24, -.046), (.106, .06, -.060), .011, .012, .022, **M)
def foot(S):
    S.tag = 'leg'; M = dict(mirror=True); an = L('foot')
    S.ell((.074, .094, -.012), (.011, .015, .014), k=.018, **M); S.ell((.139, .080, -.024), (.010, .015, .013), k=.018, **M); S.seg(an + [0, .02, 0], an + [0, -.03, -.006], .034, .033, .03, **M)
    S.ell((.106, .030, -.048), (.031, .034, .034), k=.02, **M); S.seg((.104, .056, -.004), (.110, .030, .100), .036, .021, .03, side=(1, 0, 0), sc=1.35, **M); S.seg((.122, .022, -.03), (.142, .018, .095), .022, .018, .02, **M); S.ell((.090, .024, .108), (.024, .021, .030), k=.016, **M); S.ell((.136, .019, .100), (.022, .017, .028), k=.016, **M); S.ell((.108, .020, .126), (.018, .011, .016), k=.012, **M)
    for x0, z0, x1, z1, r in ((.092, .130, .090, .176, .0125), (.1115, .140, .1120, .182, .0082), (.1255, .134, .1275, .173, .0076), (.1385, .124, .1420, .160, .0072), (.1500, .110, .1545, .142, .0070)):
        S.seg((x0, r + .006, z0), (x1, r + .001, z1), r, r * .92, .006, **M); S.ell((x1, r + .0005, z1 + .002), (r * 1.06, r * .95, r * 1.1), k=.004, **M)
    S.ell((.075, .010, .03), (.022, .014, .045), k=.02, sub=True, mirror=True)
def arm(S):
    S.tag = 'arm'; M = dict(mirror=True); a, e, w = L('upperArm'), L('foreArm'), L('hand'); d = (e - a) / np.linalg.norm(e - a); R = basis(d); n = R[0]  # n = outward/up side
    if n[0] < 0: n = -n
    S.ell(a + d * .035 + n * .004 + [0, 0, .004], (.046, .080, .054), R, .035, **M); S.ell(a + d * .04 + [0, 0, -.03] + n * .004, (.038, .07, .034), R, .03, **M); S.seg(a + d * .02, e - d * .03, .044, .036, .03, **M)
    S.ell(a + d * .165 + [0, 0, .020] - n * .004, (.030, .080, .028), R, .02, **M); S.ell(a + d * .14 + [0, 0, -.028] - n * .002, (.032, .095, .028), R, .022, **M); S.seg(e - d * .04, e + d * .02, .035, .037, .025, **M); S.ell(e + [0, 0, -.034] - d * .004, (.012, .020, .013), R, .016, **M)
    S.seg(e + d * .02, w - d * .02, .038, .0235, .03, side=(0, 0, 1), sc=1.0, **M); S.ell(e + d * .065 + [0, 0, .016] + n * .006, (.024, .080, .024), R, .02, **M); S.ell(e + d * .075 + [0, 0, -.014] - n * .008, (.026, .085, .026), R, .02, **M); S.seg(w - d * .10, w + d * .005, .0215, .0195, .03, side=(0, 0, 1), sc=1.38, **M)
def hand(S):
    S.tag = 'arm'; M = dict(mirror=True); w = L('hand'); d = np.array([.7071, -.7071, 0]); n = np.array([.7071, .7071, 0]); R = np.stack([n, d, [0, 0, 1.]])  # n = dorsal
    S.ell(w + d * .002 + n * .012 + [0, 0, -.022], (.007, .010, .008), R, .012, **M)  # ulna head
    S.box(w + d * .046 + [0, 0, -.003] + n * .001, (.0125, .040, .036), R, .012, .020, **M); S.seg(w - d * .008, w + d * .03, .0195, .0165, .02, side=(0, 0, 1), sc=1.55, **M)
    for i, f in enumerate(('index', 'middle', 'ring', 'pinky')):
        a, b, c, e = (L(f + q) for q in ('1', '2', '3', 'End')); r = (.0091, .0094, .0088, .0078)[i]; e = c + (e - c) * .80
        S.seg(w + d * .02 + [0, 0, (a[2] + .003) * .55], a - n * .002, .0125, r + .0018, .014, **M)   # metacarpal
        S.ell(a + n * .0055 - d * .001, (.0060, .0085, .0080), R, .010, **M)     # knuckle
        S.seg(lerp(a, b, .30) + [0, 0, .008 if i < 3 else 0], lerp(a, b, .30) - [0, 0, .008 if i < 3 else 0], .0062, .0062, .012, **M) if i < 3 else None   # web
        S.seg(a, b, r * 1.02, r * .93, .0038, **M); S.seg(b, c, r * .93, r * .86, .003, **M); S.seg(c, e, r * .86, r * .74, .003, **M); S.ell(b + n * r * .16, (r * .84, r * .95, r * .97), R, .005, **M); S.ell(c + n * r * .10, (r * .78, r * .82, r * .90), R, .004, **M)
        S.ell(lerp(a, b, .55) - n * r * .22, (r * .80, .013, r * .90), R, .006, **M); S.ell(lerp(b, c, .5) - n * r * .20, (r * .74, .0085, r * .84), R, .005, **M); S.ell(lerp(c, e, .70) - n * r * .12, (r * .74, .0100, r * .84), R, .005, **M)
    a, b, c, e = (L('thumb' + q) for q in ('1', '2', '3', 'End')); e = c + (e - c) * .82; S.seg(a, b, .0165, .0125, .016, **M); S.ell(lerp(a, b, .45) - n * .005 + d * .003, (.0145, .026, .0160), basis(b - a, n), .014, **M); S.seg(b, c, .0113, .0104, .006, **M); S.seg(c, e, .0104, .0084, .004, **M); S.ell(b, (.0120, .0130, .0120), basis(c - b, n), .008, **M)
    S.ell(w + d * .055 - n * .009 + [0, 0, -.026], (.011, .034, .013), R, .014, **M)   # hypothenar
    S.ell(w + d * .080 - n * .009 + [0, 0, .004], (.008, .012, .030), R, .012, **M)   # pads under the knuckles
    S.seg(L('index1') - d * .020 + [0, 0, .002], lerp(a, b, .92) - d * .004, .0085, .0085, .016, side=n, sc=.55, **M)   # thumb web
    S.ell(w + d * .052 - n * .0235 + [0, 0, -.002], (.009, .030, .018), R, .012, sub=True, **M)   # palm hollow
def full():
    S = Sculpt(); torso(S); leg(S); foot(S); arm(S); hand(S); S.seg((0, 1.59, .0), (0, 1.69, .0), .060, .085, .03); return S
def field(h=.004):
    """whole body distance field for cloth collision and garment offsets (cached)"""
    p = f'{CACHE}/body_{int(h*1e4)}.npz'
    if os.path.exists(p) and os.path.getmtime(p) > os.path.getmtime(__file__): z = np.load(p); return Field(z['G'], z['lo'], h)
    f = full().grid((-.78, -.04, -.22), (.78, 1.80, .27), h).redistance(); np.savez(p, G=f.G, lo=f.lo); return f
if __name__ == '__main__':
    import time; t = time.time(); f = full().grid((-.78, -.04, -.22), (.78, 1.80, .27), .004); V, F = f.mesh(); print(len(V), time.time() - t); V = smooth(V, F, 3)
    a = render(V, F, None, (0, .05, 1), size=(560, 700)); b = render(V, F, None, (1, .05, -.35), size=(420, 700)); c = render(V, F, None, (-.3, .1, -1), size=(560, 700)); sheet([a, b, c], SHOTS + 'body.png'); print(time.time() - t)
    H = full().grid((.50, .885, -.075), (.73, 1.10, .11), .0008); V, F = H.mesh(); V = smooth(V, F, 3); V, F = largest(V, F); ce = (.63, .985, .015)
    ims = [render(V, F, None, v, up=(-.7, .7, 0), center=ce, height=.23, size=(480, 560), color=np.full((len(V), 3), .55)) for v in ((.7, .7, .1), (-.7, -.7, .15), (.1, .1, 1))]; sheet(ims, SHOTS + 'hand.png')
    H = full().grid((.03, -.01, -.11), (.18, .25, .22), .0012); V, F = H.mesh(); V = smooth(V, F, 3); ims = [render(V, F, None, v, center=(.106, .09, .06), height=.26, size=(480, 400)) for v in ((.6, .6, .6), (-1, .3, .2), (.1, 1, .4))]; sheet(ims, SHOTS + 'foot.png'); print(time.time() - t)
