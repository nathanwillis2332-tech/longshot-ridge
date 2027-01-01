"""Armory building blocks on top of tools/blender/weapons/kit.py. +Z muzzle, +Y up, +X left, metres. Polygons for side views are (z, y)."""
import sys, os, json, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, os.path.join(HERE, '..', 'weapons'))
from kit import *
from sniper import STEEL, CHAS, RUB, POLY, BRASS, COPPER, GLASS, WRAP, WOOD, BRIGHT, ANOD, WEB, OLIVE, JUTE, DARK, screw, wrap
from guns import sling as _sling
CLOTH, BLUED, TANP, STAMP, PINE, LAM, ODP, CARD, STIP, TAPE, RUST, ROPE, CERA = range(15, 28)
PALX = np.array([[.05, .055, .065], [.34, .27, .17], [.075, .078, .08], [.36, .27, .17], [.26, .09, .035], [.12, .14, .07], [.36, .27, .17], [.04, .04, .04], [.045, .045, .048], [.20, .11, .06], [.36, .29, .19], [.36, .30, .21]] + [[.5] * 3] * 6)
import kit; kit.PAL = np.concatenate([kit.PAL, PALX])
OUT = os.path.join(HERE, '../../../public/assets/armory'); SHOT = os.path.join(HERE, '../../../shots/armory')
TAU = 2 * np.pi; NG = dict(guard=1., capguard=False)
class L:
    """per-LOD detail settings"""
    def __init__(s, lod):
        s.lod = lod; s.hi = lod == 0; s.mid = lod < 2; CFG['k'] = [.99, .55, .4][lod]
        s.kw = dict(seg=2 if s.hi else 1, guard=.0035 if s.hi else 1., capguard=s.hi); s.lk = dict(seg=2 if s.hi else 1, guard=1.)
    def n(s, k): return max(6, int(k * [1, .5, .28][s.lod]) // 2 * 2)
def circ(r, cx=0, cy=0, n=16, a0=0.): return [(cx + r * np.cos(a), cy + r * np.sin(a), 0) for a in a0 + np.arange(n) / n * TAU]
def chip(c, s):
    """plain dark box for slots and vents, 12 triangles"""
    c, h = np.array(c, float), np.array(s, float) / 2; V = c + np.array([[x, y, z] for x in (-1, 1) for y in (-1, 1) for z in (-1, 1)]) * h; F = np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]]); return fixwind(V, F, np.zeros(8))
def rrect(x0, y0, x1, y1, r=.003): return [(x0, y0, r), (x1, y0, r), (x1, y1, r), (x0, y1, r)]
def slot(z0, y0, z1, y1, k=4):
    h = (y1 - y0) / 2; c = (y0 + y1) / 2
    if z1 - z0 <= y1 - y0 or CFG['k'] < .9: return rrect(z0, y0, z1, y1, min(z1 - z0, y1 - y0) / 2 * .98)
    t = np.linspace(-np.pi / 2, np.pi / 2, k + 1); return [(z1 - h + h * np.cos(x), c + h * np.sin(x), 0) for x in t] + [(z0 + h - h * np.cos(x), c - h * np.sin(x), 0) for x in t]
def both(m, node, mat, poly, x0, x1, seed=.1, edge=None, **k):
    for s in (1, -1): m.add(node, mat, extrude(poly, *sorted((s * x0, s * x1)), **k), seed, edge)
def pin(m, node, l, y, z, x, r=.003, h=.0008, mat=STEEL, sides=(1, -1)):
    if not l.hi: return
    for s in sides: m.add(node, mat, move(lathe([(0, r), (h, r, .0004), (h, r * .55), (h * .4, r * .45), (h * .4, 0)], 14, seg=1, guard=.0006), rz=0) if False else _face(lathe([(-.0005, r), (h, r, .0004), (h, r * .5), (h * .3, r * .42), (h * .3, 0)], 10, seg=1, guard=1.), (s, 0, 0), (s * x, y, z)), .2)
def rivet(m, node, l, y, z, x, r=.0032, h=.0014, mat=STEEL, sides=(1, -1)):
    if not l.hi: return
    for s in sides: m.add(node, mat, _face(lathe([(-.0005, r), (h * .35, r * .97), (h * .75, r * .72), (h, r * .35), (h * 1.02, 0)], 10, raw=True), (s, 0, 0), (s * x, y, z)), .2, .35)
def _face(g, d, p):
    """turn a lathe made along +Z so that it points along d and starts at p"""
    V, F, E = g; d = np.array(d, float); d /= np.linalg.norm(d); u = np.cross((0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0), d); u /= np.linalg.norm(u); w = np.cross(d, u); return V[:, :1] * u + V[:, 1:2] * w + V[:, 2:] * d + np.array(p, float), F, E
face = _face
def hexbolt(m, node, l, p, d, r=.004, h=.0025, mat=STEEL):
    if l.hi: m.add(node, mat, _face(lathe([(-.0005, r), (h, r, .0008), (h, 0)], 6, seg=1, guard=.0006), d, p), .3)
def allen(m, node, l, p, d, r=.0032, h=.0024, mat=ANOD):
    if l.hi: m.add(node, mat, _face(lathe([(-.0008, r), (h, r, .0006), (h, r * .56), (h * .35, r * .52), (h * .35, 0)], 10, seg=1, guard=1.), d, p), .3)
def rail(m, node, l, z0, z1, top, mat=ANOD, base=.0095, seed=.1):
    """cross-slotted top rail"""
    m.add(node, mat, extrude([(-.0078, top - base), (.0078, top - base), (.0078, top - .0062), (.0106, top - .0038), (.0094, top - .0026), (-.0094, top - .0026), (-.0106, top - .0038), (-.0078, top - .0062)], z0, z1, .0006, 0, axis='z', seg=1, **NG), seed)
    if l.hi:
        for z in np.arange(z0 + .002, z1 - .005, .01005): m.add(node, mat, extrude([(-.0094, top - .0032), (.0094, top - .0032), (.0106, top - .0017), (.0088, top), (-.0088, top), (-.0106, top - .0017)], z, z + .0052, .0005, 0, axis='z', seg=1, **NG), seed, .6)
    elif l.mid: m.add(node, mat, extrude([(-.0094, top - .003), (.0094, top - .003), (.0106, top - .0017), (.0088, top), (-.0088, top), (-.0106, top - .0017)], z0, z1, .0005, 0, axis='z', seg=1, **NG), seed, .4)
def facets(m, node, l, mat, z0, z1, cy, R, n=8, t=.003, holes=None, skip=(), a0=0., cx=0, seed=.1, b=.0009, ry=1.):
    """hollow faceted tube made of plates. holes(i) -> list of (z,u) loops in the plate. Facet i faces angle a0 + i*360/n (0 = +X, 90 = up)."""
    w = R * np.tan(np.pi / n)
    if not l.mid: m.add(node, mat, extrude([(cx + R / np.cos(np.pi / n) * np.cos(a0 + (i + .5) * TAU / n), cy + ry * R / np.cos(np.pi / n) * np.sin(a0 + (i + .5) * TAU / n)) for i in range(n)], z0, z1, .001, 0, axis='z', seg=1, **NG), seed); return
    for i in range(n):
        if i in skip: continue
        h = holes(i) if holes else []; g = extrude([(z0, -w, .0008), (z1, -w, .0008), (z1, w, .0008), (z0, w, .0008)], R - t, R, b, .0008, holes=h, hr=.0045, seg=1, guard=1., capguard=False)
        V, F, E = move(g, rz=a0 + i * TAU / n); m.add(node, mat, (V * [1, ry, 1] + [cx, cy, 0], F, E), seed)
    ro = R / np.cos(np.pi / n) + .0003
    for z in (z0, z1):   # closing rings hide the mitred plate ends
        g = extrude([(cx + ro * np.cos(a0 + (i + .5) * TAU / n), cy + ry * ro * np.sin(a0 + (i + .5) * TAU / n), .001) for i in range(n)], z - .0022, z + .0022, .0008, .001, axis='z', holes=[[(cx + (R - t) * np.cos(a), cy + ry * (R - t) * np.sin(a), 0) for a in np.arange(16) / 16 * TAU]], seg=1, **NG); m.add(node, mat, g, seed)
def ported(m, node, l, mat, full, openp, z0, zp0, zp1, z1, seed=.1, r=.004, b=.0006):
    """body with constant (x,y) section and an ejection port between zp0 and zp1 where the open section is used"""
    for s, a, c in ((full, z0, zp0), (openp, zp0, zp1), (full, zp1, z1)): m.add(node, mat, extrude(s, a, c, b, r, axis='z', seg=l.kw['seg'] + (1 if l.hi else 0), **NG), seed)
def birdcage(m, node, l, z0, z1, cy, ro, ri, bars=5, mat=STEEL, a0=np.pi / 2, gap=.36, seed=.2):
    L_ = z1 - z0; m.add(node, mat, lathe([(z0, ri), (z0, ro, .0008), (z0 + L_ * .28, ro), (z0 + L_ * .28, ri)], l.n(28), c=(0, cy, 0), **l.lk), seed)
    m.add(node, mat, lathe([(z1 - L_ * .16, ri), (z1 - L_ * .16, ro), (z1, ro, .0014), (z1, ri, .0008), (z1 - L_ * .16, ri)], l.n(28), c=(0, cy, 0), **l.lk), seed)
    if not l.mid: m.add(node, mat, lathe([(z0, ro), (z1, ro)], 8, raw=True, c=(0, cy, 0)), seed); return
    for i in range(bars):
        a = a0 + i * TAU / bars; h = TAU / bars * (1 - gap) / 2; q = np.linspace(-h, h, 5 if l.hi else 3); P = [(ro * np.cos(a + x), cy + ro * np.sin(a + x), 0) for x in q] + [(ri * np.cos(a + x), cy + ri * np.sin(a + x), 0) for x in q[::-1]]
        m.add(node, mat, extrude(P, z0 + L_ * .27, z1 - L_ * .15, .0004, 0, axis='z', seg=1, **NG), seed)
    m.add(node, DARK, lathe([(z0, ri * .7), (z1 - .003, ri * .7)], l.n(14), raw=True, c=(0, cy, 0)))
def bore(m, node, l, z, cy, r):
    if l.mid: m.add(node, DARK, lathe([(z - .02, r), (z - .02, 0)], l.n(14), raw=True, c=(0, cy, 0)))
def trigger(m, l, y=.018, z=.034, mat=STEEL, w=.0036, straight=False):
    m.node('Trigger', (0, y, z - .002), dict(angle=.30)); p = [(0, y + .003, z), (0, y - .008, z + .0035), (0, y - .018, z + .0035 + (.001 if straight else 0)), (0, y - .029, z - .001 + (.004 if straight else 0))]
    m.add('Trigger', mat, tube(spline(p, l.n(16)), sec=np.array([(-w, -.0018), (w, -.0018), (w * 1.12, .0006), (w * .5, .0024), (-w * .5, .0024), (-w * 1.12, .0006)]), up=(0, 0, 1)), .2, .3)
def guard(m, node, l, pts, w=.006, t=.0013, mat=STEEL, seed=.2):
    m.add(node, mat, tube(spline(pts, l.n(26)), sec=np.array([(-w, -t), (w, -t), (w * 1.08, 0), (w, t), (-w, t), (-w * 1.08, 0)]), up=(0, 0, 1)), seed)
def grip(m, node, l, mat=STIP, y0=.028, z0=-.006, L_=.118, slope=.27, w=.0150, d=.0235, beaver=True, flare=.0025, seed=.5, ribs=0, ribmat=RUB):
    """hand-filling pistol grip with palm swell and finger relief"""
    ys = np.array([0, .16, .34, .52, .72, .9, 1.]); S = [((0, y0 - L_ * k, z0 - slope * L_ * k - .0011 * np.sin(k * 9) * (k < .8)), w * a, d * b, e) for k, a, b, e in zip(ys, (1.05, .97, .99, 1.05, 1.05, 1.02, 1.04), (.97, .98, .965, .98, .97, .99, 1.0 + flare * 20), (3.2, 2.7, 2.5, 2.4, 2.5, 2.8, 3.4))]
    m.add(node, mat, loft(S, l.n(28), 4 if l.hi else 2), seed)
    if beaver and l.mid: m.add(node, mat, loft([((0, y0 - .002, z0 - .014), w * .92, .012, 2.6), ((0, y0 + .001, z0 - .030), w * .80, .0085, 2.4), ((0, y0 + .005, z0 - .044), w * .55, .005, 2.2)], l.n(22), 3 if l.hi else 1), seed)
    if l.hi:
        yb = y0 - L_ - .0028; zb = z0 - slope * L_; m.add(node, POLY, move(box((0, yb, zb), (w * 2.02, .004, d * 2.02), .0012, .008, axis='y', guard=1.), rx=slope * .5, pivot=(0, yb, zb)), .2); screw(m, node, (0, yb - .002, zb), (0, -1, 0), .004, .001)
        for i in range(ribs): k = .22 + .56 * i / max(1, ribs - 1); y = y0 - L_ * k; m.add(node, ribmat, box((0, y, z0 - slope * L_ * k), (w * 2.10, .0032, d * 1.45), .0011, .004, axis='y', guard=1., capguard=False), seed)
def boxmag(m, node, l, z0, y0, L_, w, d, bend=0., tilt=0., mat=POLY, ribs=(), nseg=9, floor=(.0018, .007), floormat=None, center=None, groove=.0011, rounds=None, seed=.3, spine=True, ribside=.0007):
    """box magazine swept along an arc, body with stamped side channels, cross ribs, floor plate, feed lips and top rounds. (z0,y0) = centre of the top"""
    n = nseg if l.hi else (max(3, nseg // 2) if bend else 2); a = np.linspace(0, 1, n); ang = tilt + bend * a; st = np.diff(a) * L_; mid = (ang[1:] + ang[:-1]) / 2; pz = z0 + np.r_[0, np.cumsum(np.sin(mid) * st)]; py = y0 - np.r_[0, np.cumsum(np.cos(mid) * st)]; pth = np.stack([0 * a, py, pz], 1); b = min(.0022, w * .3); g = groove
    half = [(w - b, -d), (w - b * .3, -d + b * .3), (w, -d + b), (w, -d * .52), (w - g, -d * .44), (w - g, d * .30), (w, d * .38), (w, d - b), (w - b * .3, d - b * .3), (w - b, d)]
    if not l.hi: half = [(w - b, -d), (w, -d + b), (w, d - b), (w - b, d)]
    sec = np.array([(x, y) for x, y in half] + [(-x, y) for x, y in half[::-1]]); m.add(node, mat, tube(pth, sec=sec, up=(0, 0, 1)), seed)
    if l.hi:
        P = lambda k: np.array([np.interp(k, a, pth[:, i]) for i in range(3)]); A = lambda k: np.interp(k, a, ang)
        for k in ribs: m.add(node, mat, move(box((0, 0, 0), ((w + ribside) * 2, .0030, d * 2 + .0012), .0008, .0012, guard=1., capguard=False), P(k), rx=-A(k)), seed)
        if spine:
            for s in (1, -1): V, F, E = tube(pth[1:-1] + [s * w, 0, 0], sec=np.array([(-.0008, -.0030), (.0006, -.0022), (.0006, .0022), (-.0008, .0030)]) , up=(0, 0, 1)); m.add(node, mat, (V + np.array([0, 0, d * .72]) * 0, F, E), seed, .35)
    e = pth[-1]; m.add(node, floormat or mat, move(box((0, 0, 0), ((w + floor[0]) * 2, floor[1], d * 2 + floor[0] * 2.6), .0014, .0028, axis='y', seg=l.kw['seg'], guard=1.), e + [0, -.001, 0], rx=-ang[-1]), seed + .2)
    if l.hi and rounds:
        cl, cr, zb = rounds
        for s in (1, -1): m.add(node, STEEL, extrude([(z0 - d * .96, y0 - .006), (z0 + d * .96, y0 - .006), (z0 + d * .9, y0 + .004, .002), (z0 + d * .2, y0 + .007, .003), (z0 - d * .7, y0 + .007, .003), (z0 - d * .96, y0 + .003)], *sorted((s * (w - .0024), s * (w - .0008))), .0004, .001, **NG), seed)
        for i, (x, dy) in enumerate(((.22, .0045), (-.22, -.003))): round_(m, node, (x * w, y0 + dy, z0 - d + zb), cl, cr, n=10)
    return pth, ang
def round_(m, node, c, Ln, r, k=.62, neck=.66, n=12, bullet=True, rz=0, tip=COPPER, steel=False, seed=.3, rim=True, rx=0., ry=0.):
    """cartridge of total length Ln pointing +Z, case radius r, case length k*Ln, neck radius factor (1 = straight pistol case)"""
    C = Ln * k; bottl = neck < .95; cs = [(0, 0), (0, r), (.012 * C, r), (.028 * C, r), (.034 * C, r * .85), (.058 * C, r * .85), (.080 * C, r * .99)] if n > 9 and rim else [(0, 0), (0, r)]
    cs += [(C * .74, r * .94), (C * .84, r * neck), (C, r * neck)] if bottl else [(C, r * .97)]
    nr = r * (neck if bottl else .97)
    if not bullet: cs += [(C, nr * .86), (C * .9, nr * .84), (C * .5, 0)]
    G = [(STAMP if steel else BRASS, lathe(cs, n, raw=True))]
    if bullet: Bl = Ln - C; G.append((tip, lathe([(C - .0005, nr * .93), (C + Bl * .30, nr * .93), (C + Bl * .55, nr * .82), (C + Bl * .78, nr * .55), (C + Bl * .93, nr * .26), (Ln, 0)] if bottl else [(C - .0005, nr * .95), (C + Bl * .4, nr * .92), (C + Bl * .7, nr * .72), (C + Bl * .9, nr * .4), (Ln, 0)], n, raw=True)))
    for mt, g in G: m.add(node, mt, move(g, c, rx=rx, ry=ry, rz=rz), seed)
def lens(m, node, l, z, cy, r, s=1, cx=0, dark=.012, bulge=.003):
    k = l.n(36); rad = np.linspace(0, 1, 5 if l.hi else 2); a = np.arange(k) / k * TAU; V = np.array([[cx + r * q * np.cos(t), cy + r * q * np.sin(t), z + s * bulge * (1 - q * q)] for q in rad for t in a]); F = grid(len(rad), k); t = V[F]; F = F[np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-12]; n0 = np.cross(*(V[F[-1]][[1, 2]] - V[F[-1]][0])); F = F if n0[2] * s > 0 else F[:, ::-1]
    m.add(node, GLASS, (V, F, np.zeros(len(V))))
    if dark: m.add(node, DARK, (V - [0, 0, s * dark], F, np.zeros(len(V))))
def turret(m, node, l, ax, sgn, h, c, r=.0135, mat=ANOD, kn=20):
    t = [(0, r * 1.12), (h * .2, r * 1.12, .0008), (h * .215, r * .97, .0004), (h * .28, r * .97, .0004), (h * .29, r, .0006), (h - .001, r, .001), (h, r * .82, .0008), (h, 0)]
    g = lathe([tuple(x) for x in t], l.n(26), mod=(lambda z, a: .0006 * np.sign(np.sin(a * kn)) * ((z > h * .36) & (z < h * .8))) if l.hi else None, **l.lk); d = dict(x=(1, 0, 0), y=(0, 1, 0))[ax]; m.add(node, mat, _face(g, np.array(d) * sgn, c), .15)
def scope(m, node, l, SY, z0, zt, z1, rt=.0170, rob=.0318, roc=.0222, rtop=.09, rings=(.08, .186), zt0=None, hoodlen=0, mat=ANOD, ringmat=ANOD, half=.0135):
    """z0 ocular end, zt turret block, z1 objective end, rtop = rail top height the rings stand on"""
    G = node; ze = z0 + .068; zo = z1 - .16
    ob = [(z0, roc * .7), (z0, roc * .93, .0012), (z0 + .012, roc, .0012), (z0 + .036, roc, .001), (z0 + .0385, roc * .93, .001), (z0 + .0405, roc, .001), (z0 + .060, roc, .001), (ze, rt * 1.01, .002), (zo - .02, rt, .002), (zo + .032, rob * .95, .004), (z1 - .082, rob, .0015), (z1 - .079, rob * .945, .0006), (z1 - .077, rob, .0008), (z1, rob, .001), (z1, rob - .0026, .0008), (z1 - .03, rob - .003)]
    m.add(G, mat, lathe(ob, l.n(52), r=.001, c=(0, SY, 0), seg=1, guard=1.), .05)
    if l.hi:
        m.add(G, RUB, lathe([(z0 - .0015, roc * .7), (z0 - .0015, roc * .96, .001), (z0 + .008, roc * 1.02, .001), (z0 + .008, roc * .95)], 48, c=(0, SY, 0)))
        m.add(G, mat, lathe([(z0 + .042, roc), (z0 + .042, roc * 1.065, .0006), (z0 + .058, roc * 1.065, .0006), (z0 + .058, roc)], 60, c=(0, SY, 0), mod=lambda z, t: .00045 * np.sign(np.sin(t * 30)) * (np.abs(z - z0 - .05) < .007)), .2); m.add(G, mat, move(box((0, roc * 1.25, z0 + .05), (.0065, .011, .010), .001, .002), (0, SY, 0), rz=.5))
        m.add(G, DARK, lathe([(z1 - .034, rob - .0029), (z1 - .09, rob - .0035), (z1 - .09, rob - .006)], 48, raw=True, c=(0, SY, 0)))
        for zz in (z1 - .010, z1 - .014): m.add(G, mat, lathe([(zz, rob), (zz + .0004, rob + .0005), (zz + .0018, rob + .0005), (zz + .0022, rob)], 48, raw=True, c=(0, SY, 0)), .3, .6)
    m.add(G, mat, box((0, SY, zt), (rt * 2.2, rt * 2.2, .038), .003, .006, axis='z', **l.kw), .05)
    if l.mid: turret(m, G, l, 'y', 1, .031, (0, SY + rt * .97, zt), rt * .86); turret(m, G, l, 'x', -1, .023, (-rt * .97, SY, zt), rt * .80); turret(m, G, l, 'x', 1, .017, (rt * .97, SY, zt), rt * .90)
    for z in rings:
        if l.hi:
            m.add(G, ringmat, lathe([(z - .011, rt), (z - .011, rt + .0042, .0012), (z + .011, rt + .0042, .0012), (z + .011, rt)], 48, c=(0, SY, 0)), .1)
            for s in (-1, 1): m.add(G, ringmat, box((s * (rt + .0040), SY, z), (.010, .012, .022), .0012, .002), .1); [allen(m, G, l, (s * (rt + .0052), SY + .0060, z + d), (0, 1, 0), .0022, .0012) for d in (-.0065, .0065)]
        m.add(G, ringmat, extrude([(-.0125, SY - rt * .7), (-half, rtop - .001), (-half - .0015, rtop - .007, .001), (half + .0015, rtop - .007, .001), (half, rtop - .001), (.0125, SY - rt * .7)], z - .0105, z + .0105, .0012, .002, axis='z', **l.kw), .1)
        if l.hi: m.add(G, STEEL, lathe([(-half - .0045, 0), (-half - .0045, .0042), (half + .003, .0042), (half + .003, 0)], 6, r=.0008, axis='x', c=(0, rtop - .0045, z)))
    lens(m, G, l, z1 - .036, SY, rob - .0033, 1); lens(m, G, l, z0 + .006, SY, roc * .84, -1)
def bipod(m, l, piv, sx, L_=.243, splay=.36, r=.0072, parent=None, mats=(ANOD, STEEL), foot='rubber', folded=-1.52, spring=True, socks=None):
    """two telescopic legs. Nodes BipodL / BipodR rotate about X, folded lies forward along the barrel"""
    for s, nm in ((1, 'BipodL'), (-1, 'BipodR')):
        p = np.array((s * sx, piv[1], piv[2])); m.node(nm, p, dict(deployed=0, folded=folded, footLength=float(L_ * .93)), parent); sp = np.array([s * splay, -.93, 0]); sp /= np.linalg.norm(sp)
        def leg(prof, mat, sd=.1, k=20, mod=None): m.add(nm, mat, _face(lathe(prof, l.n(k), mod=mod if l.hi else None, **l.lk), sp, p), sd)
        A, B = mats; leg([(-.012, 0), (-.012, r * 1.4, .002), (.020, r * 1.35, .001), (.024, r), (L_ * .53, r), (L_ * .53, r * 1.25, .001), (L_ * .59, r * 1.25, .001), (L_ * .59, r * .72)], A); leg([(L_ * .58, r * .72), (L_ * .93, r * .72)], BRIGHT if l.hi else B, .3)
        if foot == 'rubber': leg([(L_ * .90, r * .72), (L_ * .90, r * 1.2, .002), (L_ * .975, r * 1.55, .003), (L_, r * 1.25, .002), (L_, 0)], RUB)
        else: leg([(L_ * .90, r * .72), (L_ * .90, r * 1.15, .001), (L_ * .96, r * 1.1), (L_, r * .35), (L_, 0)], B); m.add(nm, B, move(box((0, 0, 0), (.030, .004, .046), .0012, .006, axis='y', seg=1, guard=1.), p + sp * L_ * .955), .2)
        if l.hi:
            for q in range(7): leg([(L_ * .61 + q * .009, r * .73), (L_ * .61 + .0005 + q * .009, r * .6), (L_ * .61 + .0025 + q * .009, r * .6), (L_ * .61 + .003 + q * .009, r * .73)], DARK, k=16)
            if spring: t = np.linspace(0, 1, 92); a = t * 11 * TAU; u = np.cross((0, 0, 1), sp); c = p + sp * (.028 + L_ * .33 * t)[:, None]; m.add(nm, STEEL, tube(c + u * (np.cos(a) * r * 1.32)[:, None] + np.array([0, 0, 1.]) * (np.sin(a) * r * 1.32)[:, None], .0011, 3, cap=False))
            allen(m, nm, l, p + sp * L_ * .56 + np.array([0, 0, r * 1.2]), (0, 0, 1), .0042, .004); m.add(nm, A, box(p + sp * .004, (.017, .020, .022), .002, .004), .2)
def footpos(piv, sx, L_=.243, splay=.36): q = np.hypot(splay, .93); return {s: (k * (sx + L_ * splay / q), piv[1] - L_ * .93 / q, piv[2]) for s, k in (('L', 1), ('R', -1))}
SAG = .50
def sling(m, l, pts, w=.026, seed=1, node='Body', buckles=True, mat=WEB):
    p0, p1 = np.array(pts[0], float), np.array(pts[-1], float); pts = [tuple(np.array([q[0], (p0 + (p1 - p0) * ((q[2] - p0[2]) / (p1[2] - p0[2])))[1] * (1 - SAG) + q[1] * SAG, q[2]])) for q in pts] # drawn up along the gun, not hanging in a big bow
    n = 56 if l.hi else 14; sl = spline(pts, n); sl[1:-1, 1] += .0035 * np.sin(np.linspace(0, 11, n) + seed)[1:-1]; q = np.linspace(0, 9, n); nr = np.tile([1., .1, 0], (n, 1)); nr[:, 0] += .15 * np.sin(q); nr[:, 1] += .25 * np.sin(q * .8 + seed); m.add(node, mat, ribbon(sl, nr, w, .0017, .01, seed), .2)
    if l.hi:
        for i in ((7, n - 9) if buckles else ()):
            p = sl[i]; d = sl[i + 1] - sl[i - 1]; m.add(node, STEEL, move(extrude([(-w * .7, -.009, .003), (w * .7, -.009, .003), (w * .7, .009, .003), (-w * .7, .009, .003)], -.0022, .0022, .0007, .003, holes=[rrect(-w * .52, -.0055, w * .52, .0055, .002)], **NG), p, rx=-np.arctan2(d[1], d[2])), .1)
        for p in (sl[0], sl[-1]): a = np.linspace(0, TAU, 19); m.add(node, STEEL, tube(np.stack([p[0] - .003 + 0 * a, p[1] + .015 * np.cos(a), p[2] + .010 * np.sin(a)], 1), .0018, 8, cap=False, up=(1, 0, 0)))
def tape(m, node, l, c0, c1, r, turns, w=.019, seed=3, mat=TAPE, sq=None):
    """tight tape; sq=(hw, hh) follows a rounded box instead of a circle"""
    if not l.hi: return
    n = int(turns * 30) + 6; t = np.linspace(0, 1, n); a = t * turns * TAU + seed; c = np.array(c0, float) + (np.array(c1, float) - np.array(c0, float)) * t[:, None]; co, si = np.cos(a), np.sin(a); rg = np.random.default_rng(seed)
    if sq: e = .35; X = np.sign(co) * np.abs(co) ** e * sq[0]; Y = np.sign(si) * np.abs(si) ** e * sq[1]
    else: X, Y = r * co, r * si
    k = .0007 + .0009 * t + .0003 * rg.random(n); P = c + np.stack([X, Y, 0 * a], 1); N = np.stack([co, si, 0 * a], 1); m.add(node, mat, ribbon(P + N * k[:, None], N, w, .0005, .012, seed), rg.random())
def tails(m, l, L_, node='Body', seed=4, mats=(WRAP, JUTE)):
    if not l.hi: return
    rg = np.random.default_rng(seed)
    for c, ln in L_: t = np.linspace(0, 1, 8); s = np.sign(c[0]) or 1; Q = np.array(c) + np.stack([s * (.010 * t ** .6 + .004 * np.sin(5 * t)), -ln * t, .010 * np.sin(3 * t + rg.random() * 6)], 1); m.add(node, mats[int(rg.random() < .5)], ribbon(Q, np.tile([s, .2, .3], (8, 1)), .013, .0008, .14, int(rg.integers(99))), rg.random())
def selector(m, l, x, y, z, ang, node='FireSelector', mat=STEEL, L_=.017, two=True):
    m.node(node, (0, y, z), dict(axis='x', **ang))
    for s in ((1, -1) if two else (1,)):
        m.add(node, mat, _face(lathe([(-.001, .0062), (.003, .0062, .0008), (.0035, 0)], l.n(20), **l.lk), (s, 0, 0), (s * x, y, z)), .2)
        if l.mid: m.add(node, mat, extrude([(z - .004, y - .0035, .003), (z - .004, y + .0035, .003), (z + L_ - .003, y + .0028, .002), (z + L_, y - .001, .002), (z + L_ - .004, y - .0035, .002)], *sorted((s * (x + .0015), s * (x + .0060))), .0008, .002, seg=1, **NG), .2)
def pos(v): return [round(float(x), 5) for x in (v['pos'] if isinstance(v, dict) else v)]

def reduce_lod(m, target, keep=('Magazine',), deg=1.):
    """join every node except keep into Body and collapse edges with Blender's decimator down to about target triangles"""
    import bpy
    out = Model(); out.node('Body', m.nodes['Body']['pivot'], m.nodes['Body']['extras']); groups = {}
    for n in m.order: groups.setdefault(n if n in keep else 'Body', []).extend(m.nodes[n]['parts'])
    tot = sum(len(p[1]) for v in groups.values() for p in v)
    for n, parts in groups.items():
        if not parts: continue
        if n != 'Body': out.node(n, m.nodes[n]['pivot'], m.nodes[n]['extras'], m.nodes[n]['parent'] if m.nodes[n]['parent'] in groups else None)
        Vs, Fs, Es, Ms, Ss, o = [], [], [], [], [], 0
        for V, F, E, mt, sd in parts:
            k = np.unique(np.round(V, 5), axis=0, return_index=True, return_inverse=True); i, inv = k[1], k[2].reshape(-1); F = inv[F]; F = F[(F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2])]; Vs.append(V[i]); Fs.append(F + o); Es.append(E[i]); Ms.append(np.full(len(F), mt)); Ss.append(np.full(len(i), sd % 1)); o += len(i)
        V, F, E, M, S = map(np.concatenate, (Vs, Fs, Es, Ms, Ss)); F = np.sort(F, 1) * 0 + F; _, u = np.unique(np.sort(F, 1), axis=0, return_index=True); F, M = F[u], M[u]
        me = bpy.data.meshes.new('t'); me.from_pydata(V.tolist(), [], F.tolist()); me.polygons.foreach_set('material_index', M.astype(np.int32)) if len(me.polygons) == len(M) else print('poly mismatch', len(me.polygons), len(M))
        for i in range(34): me.materials.append(None)
        for nm, a in (('e', E), ('s', S)): me.attributes.new(nm, 'FLOAT', 'POINT').data.foreach_set('value', a.astype(np.float32))
        ob = bpy.data.objects.new('t', me); bpy.context.scene.collection.objects.link(ob); d = ob.modifiers.new('d', 'DECIMATE'); d.ratio = min(1., target / tot); d.use_collapse_triangulate = True
        ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = ev.to_mesh(); r.calc_loop_triangles(); nv = len(r.vertices); V2 = np.empty(nv * 3, np.float32); r.vertices.foreach_get('co', V2); V2 = V2.reshape(-1, 3).astype(float); nt = len(r.loop_triangles); T = np.empty(nt * 3, np.int32); r.loop_triangles.foreach_get('vertices', T); T = T.reshape(-1, 3); MI = np.empty(nt, np.int32); r.loop_triangles.foreach_get('material_index', MI)
        e2 = np.zeros(nv, np.float32); s2 = np.zeros(nv, np.float32); r.attributes['e'].data.foreach_get('value', e2); r.attributes['s'].data.foreach_get('value', s2); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
        for mt in np.unique(MI):
            t = T[MI == mt]; u, iv = np.unique(t, return_inverse=True); out.nodes[n]['parts'].append((V2[u], iv.reshape(-1, 3), e2[u] * deg, int(mt), s2[u]))
    return out

def refine_ao(m, bk, maxd=.07, n=24, tol=.15, minlen=.02, rounds=2):
    """vertex AO on long faces smears; split edges where the light at the middle differs from the average of the ends"""
    W, G, o = [], [], 0
    for d in bk.values():
        if d['V'] is not None: W.append(d['V']); G.append(d['F'] + o); o += len(d['V'])
    bvh = BVH(np.concatenate(W), np.concatenate(G)); add = 0
    for d in bk.values():
        if d['V'] is None: continue
        for _ in range(rounds):
            F = d['F']; e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); e = np.sort(e, 1); u, inv = np.unique(e, axis=0, return_inverse=True); inv = inv.reshape(-1); V, N, A = d['V'], d['N'], d['AO']
            ln = np.linalg.norm(V[u[:, 0]] - V[u[:, 1]], axis=1); c = np.flatnonzero((ln > minlen) & (d['M'][u[:, 0]] != DARK))
            if not len(c): break
            P = (V[u[c, 0]] + V[u[c, 1]]) / 2; Q = N[u[c, 0]] + N[u[c, 1]]; Q /= np.maximum(np.linalg.norm(Q, axis=1, keepdims=True), 1e-6); a = bvh.ao(P, Q, n, maxd); bad = (np.abs(a - (A[u[c, 0]] + A[u[c, 1]]) / 2) > tol) & ((a > .13) | ((A[u[c, 0]] < .3) & (A[u[c, 1]] < .3)))   # a point that lies under another part says nothing about the visible face
            # an edge shared by two smoothing groups exists twice: split every copy or none, otherwise pixels of background shine through
            _, pid = np.unique(np.round(V, 5), axis=0, return_inverse=True); pid = pid.reshape(-1); pe = np.sort(pid[u[c]], 1); _, gi = np.unique(pe, axis=0, return_inverse=True); gi = gi.reshape(-1); any_ = np.bincount(gi, bad) > 0; bad = any_[gi]; c, P, Q, a = c[bad], P[bad], Q[bad], a[bad]
            if not len(c): break
            mid = np.full(len(u), -1); mid[c] = len(V) + np.arange(len(c)); i0, i1 = u[c].T
            d['V'] = np.concatenate([V, P.astype(np.float32)]); d['N'] = np.concatenate([N, Q.astype(np.float32)]); d['AO'] = np.concatenate([A, a]); d['E'] = np.concatenate([d['E'], (d['E'][i0] + d['E'][i1]) / 2]); d['M'] = np.concatenate([d['M'], d['M'][i0]]); d['S'] = np.concatenate([d['S'], d['S'][i0]])
            k = len(F); m3 = np.stack([mid[inv[:k]], mid[inv[k:2 * k]], mid[inv[2 * k:]]], 1); cnt = (m3 >= 0).sum(1); O = [F[cnt == 0]]
            f, q = F[cnt == 3], m3[cnt == 3]; O += [np.stack(x, 1) for x in ((f[:, 0], q[:, 0], q[:, 2]), (f[:, 1], q[:, 1], q[:, 0]), (f[:, 2], q[:, 2], q[:, 1]), (q[:, 0], q[:, 1], q[:, 2]))]
            f, q = F[cnt == 1], m3[cnt == 1]; r = np.argmax(q >= 0, 1); I = np.arange(len(f)); x, y, z = f[I, r], f[I, (r + 1) % 3], f[I, (r + 2) % 3]; w = q[I, r]; O += [np.stack([x, w, z], 1), np.stack([w, y, z], 1)]
            f, q = F[cnt == 2], m3[cnt == 2]; r = np.argmin(q >= 0, 1); I = np.arange(len(f)); x, y, z = f[I, r], f[I, (r + 1) % 3], f[I, (r + 2) % 3]; w1, w2 = q[I, (r + 1) % 3], q[I, (r + 2) % 3]; O += [np.stack([x, y, w1], 1), np.stack([x, w1, w2], 1), np.stack([w1, z, w2], 1)]
            nf = np.concatenate(O); add += len(nf) - len(F); d['F'] = nf
    return add
from numba import njit
@njit(cache=True)
def _reach(P, D, cs, cv, c):
    """largest distance of any vertex of component c[i] from the line P[i] + t D[i]"""
    o = np.zeros(len(c))
    for i in range(len(c)):
        b = 0.
        for k in range(cs[c[i]], cs[c[i] + 1]):
            w = cv[k] - P[i]; t = (w * D[i]).sum(); q = w - t * D[i]; d = (q * q).sum()
            if d > b: b = d
        o[i] = np.sqrt(b)
    return o
def fix_edges(bk, lod=0, lo=170., hi=560.):
    """wear follows convex curvature: a crease only counts on the narrow strip beside it, flats and wide cylinders stay clean"""
    from scipy.sparse import coo_matrix
    from scipy.sparse.csgraph import connected_components as CC
    for d in bk.values():
        if d['V'] is None: continue
        if lod: d['E'] = d['E'] * .40; continue
        F = d['F']; V = d['V'].astype(float); nf = len(F); _, pid = np.unique(np.round(V, 5), axis=0, return_inverse=True); pid = pid.reshape(-1); t = V[F]; fn = np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-15); cen = t.mean(1)
        a = np.concatenate([F[:, 0], F[:, 1], F[:, 2]]); b = np.concatenate([F[:, 1], F[:, 2], F[:, 0]]); f = np.tile(np.arange(nf), 3); pa, pb = pid[a], pid[b]; key = np.minimum(pa, pb).astype(np.int64) * (pid.max() + 1) + np.maximum(pa, pb); o = np.argsort(key, kind='stable'); k = key[o]; same = np.flatnonzero(k[1:] == k[:-1]); e0, e1 = o[same], o[same + 1]; f0, f1 = f[e0], f[e1]
        cosw = np.clip((fn[f0] * fn[f1]).sum(1), -1, 1); fl = cosw > np.cos(np.radians(3)); _, comp = CC(coo_matrix((np.ones(fl.sum()), (f0[fl], f1[fl])), shape=(nf, nf)), directed=False)
        vc = np.repeat(comp, 3); vo = np.argsort(vc, kind='stable'); cv = V[F.reshape(-1)[vo]]; cs = np.searchsorted(vc[vo], np.arange(comp.max() + 2))
        cr = ~fl; th = np.arccos(cosw[cr]); P = V[a[e0[cr]]]; D = V[b[e0[cr]]] - P; ln = np.linalg.norm(D, axis=1); D /= np.maximum(ln, 1e-12)[:, None]; g0, g1 = f0[cr], f1[cr]; convex = ((cen[g1] - P) * fn[g0]).sum(1) < 1e-9; ok = convex & (ln > 1e-5)
        curv = np.zeros(comp.max() + 1)
        for g in (g0, g1): r = _reach(P[ok], D[ok], cs, cv, comp[g][ok]); np.maximum.at(curv, comp[g][ok], th[ok] / np.maximum(r, 2e-4))
        e = np.clip((curv - lo) / (hi - lo), 0, 1); vm = np.ones(len(V)); np.minimum.at(vm, F.reshape(-1), np.repeat(e[comp], 3)); d['E'] = d['E'] * vm
def unbury(bk, n=24, maxd=.07, thr=.45, minlen=.018):
    """long faces often start inside another part; give those hidden end vertices the light found a little further along"""
    W, G, o = [], [], 0
    for d in bk.values():
        if d['V'] is not None: W.append(d['V']); G.append(d['F'] + o); o += len(d['V'])
    bvh = BVH(np.concatenate(W), np.concatenate(G))
    for d in bk.values():
        if d['V'] is None: continue
        F, V, N, A = d['F'], d['V'], d['N'], d['AO']; a = np.concatenate([F[:, 0], F[:, 1], F[:, 2], F[:, 1], F[:, 2], F[:, 0]]); b = np.concatenate([F[:, 1], F[:, 2], F[:, 0], F[:, 0], F[:, 1], F[:, 2]]); ln = np.linalg.norm(V[a] - V[b], axis=1); q = np.flatnonzero((A[a] < thr) & (ln > minlen) & (A[b] > A[a] + .1))
        if not len(q): continue
        a, b = a[q], b[q]; new = A.copy()
        for k in (.18, .40): P = V[a] + (V[b] - V[a]) * k; v = bvh.ao(P.astype(np.float32), N[a], n, maxd); np.maximum.at(new, a, v * (.92 if k < .3 else .8))
        d['AO'] = new

# ---- engraved markings: invented calibres and numbers, no makers. Strokes on a 4 x 6 grid, one flat strip each, a hair above the surface; only on the nearest level
STROKES = {'0': ['0006464000'], '1': ['152620'], '2': ['0506464303004000'[:14]], '3': ['0646403000'[:10], '1343'], '4': ['300630'[:4] + '02' + '42'], '5': ['4606034341400000'[:14]], '6': ['460600404303'], '7': ['064610'], '8': ['0006464000', '0343'], '9': ['434606034340'[:12]], 'A': ['00264 0'.replace(' ', ''), '1232'], 'B': ['000636453403', '3441400 0'.replace(' ', '')], 'C': ['46060040'], 'D': ['00063645413000'], 'E': ['46060040', '0333'], 'F': ['460600', '0333'], 'G': ['460600404323'], 'H': ['0006', '4046', '0343'], 'I': ['2026'], 'L': ['060040'], 'M': ['0006234640'], 'N': ['00064046'], 'O': ['0006464000'], 'P': ['0006464303'], 'R': ['0006464303', '2340'], 'S': ['460603434000'], 'T': ['0646', '2620'], 'U': ['06004046'], 'V': ['062046'], 'X': ['0046', '0640'], '.': ['2021'], '-': ['0343'], '/': ['0046'], ' ': [], 'J': ['01103046'], 'K': ['0006', '4602', '1340'], 'Q': ['0006464000', '2240'], 'W': ['0600234046'], 'Y': ['062346', '2320'], 'Z': ['06460040']}
def mark(m, l, text, side, z, y, h=.0032, node='Body', mat=None, roam=.06):
    """writes on the flat side of the receiver nearest to (z, y); side 1 = left (+X). Looks for a flat place by itself and leaves the mark out when there is none"""
    if not l.hi: return False
    mat = BRIGHT if mat is None else mat; T = np.concatenate([V[F] for V, F, E, k, sd in m.nodes[node]['parts'] if k not in (WEB, WRAP, JUTE)]); A = T[:, 0]; e1 = T[:, 1] - A; e2 = T[:, 2] - A; det = e1[:, 1] * e2[:, 2] - e1[:, 2] * e2[:, 1]; ok = np.abs(det) > 1e-14; A, e1, e2, det = A[ok], e1[ok], e2[ok], det[ok]
    def surf(zz, yy): dy, dz = yy - A[:, 1], zz - A[:, 2]; u = (dy * e2[:, 2] - dz * e2[:, 1]) / det; v = (e1[:, 1] * dz - e1[:, 2] * dy) / det; k = (u >= 0) & (v >= 0) & (u + v <= 1); x = (A[:, 0] + u * e1[:, 0] + v * e2[:, 0])[k] * side; return x.max() if len(x) else -1
    u = h / 6; W = len(text) * u * 5.6; best = None
    for dy in np.arange(-.022, .0221, .0015):
        for dz in np.arange(-roam, roam + .001, .004):
            c = abs(dy) * 2 + abs(dz)
            if best and c >= best[0]: continue
            X = [surf(z + dz + a * (W / 2 + .002), y + dy + b * (h / 2 + .001)) for a in np.linspace(-1, 1, max(5, len(text) + 2)) for b in (-1, -.4, .4, 1)]
            if min(X) > .004 and max(X) - min(X) < .00012: best = (c, z + dz, y + dy, max(X))
    if not best: print('   no flat place for', text, side); return False
    _, z, y, x = best; x += .00011; V = []; F = []; w = u * .36
    for i, ch in enumerate(text):
        for st in STROKES[ch]:
            P = np.array([(int(st[k]) * u + i * 5.6 * u - W / 2, int(st[k + 1]) * u - h / 2) for k in range(0, len(st) - 1, 2)])
            for a, b in zip(P[:-1], P[1:]):
                d = b - a; L_ = np.hypot(*d)
                if L_ < 1e-9: continue
                d = d / L_; q = np.array([-d[1], d[0]]) * w; a = a - d * w; b = b + d * w; o = len(V); V += [(side * x, y + r[1], z - side * r[0]) for r in (a - q, b - q, b + q, a + q)]; F += [(o, o + 1, o + 2), (o, o + 2, o + 3)]
    V = np.array(V); F = np.array(F); n = np.cross(V[F[0, 1]] - V[F[0, 0]], V[F[0, 2]] - V[F[0, 0]]); F = F if n[0] * side > 0 else F[:, ::-1]; m.add(node, mat, (V, F, np.zeros(len(V))), .2); return True
MARKS = dict(ar=[('MOD 4  CAL 5.56', 1, .040, .050, .0030), ('SN 204417', 1, -.020, .050, .0030)], ak=[('7.62X39', 1, .070, .040, .0032), ('KT 318804', 1, .070, .034, .0032), ('1974', -1, .070, .036, .0034)], smg=[('CAL 9MM', 1, .040, .040, .0030), ('SN 77162', 1, .040, .034, .0030)],
    dmr=[('CAL 7.62', 1, .060, .030, .0032), ('SN 050921', 1, .060, .024, .0032)], amr=[('CAL .50', 1, .060, .040, .0042), ('SN 00318', 1, .060, .032, .0042)], lmg5=[('LMG 5.56', 1, .060, .040, .0032), ('SN 41120', 1, .060, .034, .0032)], mmg=[('MG 7.62', 1, .060, .050, .0036), ('SN 90355', 1, .060, .043, .0036)],
    shotgun=[('12 GA 3 IN', 1, .050, .050, .0032), ('SN 66208', 1, .050, .044, .0032)], gl=[('40MM', 1, .050, .040, .0036), ('SN 1207', 1, .050, .033, .0036)])
def marks(m, k, l):
    for t, *a in MARKS.get(k, ()): mark(m, l, t, *a)
    return m
