import numpy as np, json, os, tempfile
from kit import *
STEEL, CHAS, RUB, POLY, BRASS, COPPER, GLASS, WRAP, WOOD, BRIGHT, ANOD, WEB, OLIVE, JUTE, DARK = range(15)
BY = .065; SY = .125
def cartridge(m, node, c, L=.071, r=.0060, rz=0, dirz=1, n=14, bullet=True):
    k = L / .071; cs = [(0, 0), (0, r * 1.0), (.0012, r * 1.0), (.002, r * .86), (.0033, r * .86), (.0045, r * .99), (.0385 * k, r * .93), (.043 * k, r * .68), (.0515 * k, r * .67)]
    g = lathe(cs + ([] if bullet else [(.0515 * k, r * .58), (.047 * k, r * .57), (.03 * k, 0)]), n, r=.0003, guard=.0006, seg=1); g = (g[0] * [1, 1, dirz], g[1] if dirz > 0 else g[1][:, ::-1], g[2]); m.add(node, BRASS, move(g, c), seed=.3)
    if bullet: b = lathe([(.0505 * k, r * .62), (.056 * k, r * .62), (.062 * k, r * .52), (.0665 * k, r * .33), (.0705 * k, r * .1), (.071 * k, 0)], n, raw=True); b = (b[0] * [1, 1, dirz], b[1] if dirz > 0 else b[1][:, ::-1], b[2]); m.add(node, COPPER, move(b, c))
def screw(m, node, p, d, r=.0035, h=.002, mat=STEEL):
    g = lathe([(-.001, r), (h, r, .0006), (h, r * .5), (h * .3, r * .42), (h * .3, 0)], 10, guard=.001, seg=1); V, F, E = g; d = np.array(d, float); d /= np.linalg.norm(d); u = np.cross((0, 1, 0) if abs(d[1]) < .9 else (1, 0, 0), d); u /= np.linalg.norm(u); w = np.cross(d, u)
    m.add(node, mat, (V[:, :1] * u + V[:, 1:2] * w + V[:, 2:] * d + np.array(p), F, E))
def wrap(m, node, c0, c1, r, turns, w, seed, mat=WRAP, ry=1., amp=.0012):
    rg = np.random.default_rng(seed); n = int(turns * 26) + 8; t = np.linspace(0, 1, n); a = t * turns * 2 * np.pi + rg.uniform(0, 6); c = np.array(c0) + (np.array(c1) - np.array(c0)) * t[:, None]
    rr = r + .0006 + amp * (.5 + .5 * np.sin(a * 1.7 + seed)) + amp * .5 * rg.random(n); N = np.stack([np.cos(a), np.sin(a) * ry, 0 * a], 1); P = c + np.stack([rr * np.cos(a), rr * np.sin(a) * ry, 0 * a], 1); P[:, 2] += .002 * np.sin(a * .5 + seed)
    m.add(node, mat, ribbon(P, N, w, .0011, .07, seed), seed=rg.random())
def build(lod=0):
    m = Model(); CFG['k'] = [.72, .8, .8][lod]; q = [1., .5, .22][lod]; NN = lambda n: max(6, int(n * q) // 2 * 2); hi = lod == 0; G = 'Body'; m.node(G); sg = 2 if hi else 1; kw = dict(seg=sg)
    if lod: kw.update(guard=1.)  # no guard loops
    lk = dict(seg=sg) | ({} if hi else dict(guard=1.))
    # --- barrel: contour, eight flutes, crowned muzzle
    fl = lambda z, th: -np.clip((z - .305) / .02, 0, 1) * np.clip((.735 - z) / .02, 0, 1) * .0030 * np.clip(np.cos(th * 8) * 1.6 - .25, 0, 1) ** .7
    zs = [(.165, .0152), (.215, .0152), (.235, .0138), (.300, .0134)] + ([(.305, .0134), (.312, .0133), (.326, .0132), (.52, .0125), (.714, .0119), (.728, .0118), (.736, .01175)] if hi else [(.312, .0133), (.728, .0118)]) + [(.79, .0115), (.795, .0115)]
    m.add(G, STEEL, lathe(zs, 64 if hi else 12, raw=True, mod=fl if hi else None, c=(0, BY, 0)), .1)
    # --- muzzle brake: baffles joined by top/bottom bars, bore visible
    def slab(z0, z1, w, h, hole): return extrude([(-w, BY - h, .004), (w, BY - h, .004), (w, BY + h, .004), (-w, BY + h, .004)], z0, z1, .0012, .004, holes=[[(hole * np.cos(a), BY + hole * np.sin(a), 0) for a in np.arange(12) / 12 * 6.2832]], axis='z', seg=sg, guard=.003 if hi else 1., capguard=hi)
    if lod < 2:
        m.add(G, STEEL, lathe([(.782, .0118), (.782, .0148, .001), (.798, .0158, .001), (.802, .0158)], NN(28), c=(0, BY, 0), **lk))
        if hi: m.add(G, BRIGHT, lathe([(.7785, .0118), (.7785, .0152), (.7825, .0152), (.7825, .0118)], 24, r=.0004, c=(0, BY, 0), mod=lambda z, t: .0004 * np.sign(np.sin(t * 12))))
        for z0, z1 in ((.798, .812), (.826, .833), (.846, .853), (.866, .880)): m.add(G, STEEL, slab(z0, z1, .0185, .0138, .0052))
        for s in (-1, 1): m.add(G, STEEL, box((0, BY + s * .0118, .839), (.0215, .0045, .070), .0008, .0012, **kw))
        m.add(G, DARK, lathe([(.79, .0030), (.8785, .0030), (.8785, .0052), (.79, .0052)], 12, raw=True, c=(0, BY, 0)))
    else: m.add(G, STEEL, box((0, BY, .839), (.036, .027, .082), .002, .002, **kw))
    # --- receiver: round action with ejection port on the right (-X)
    n = NN(48); th = np.arange(n) / n * 2 * np.pi; zr = np.array([-.072, -.070, -.045, .022, .026, .045, .07, .098, .102, .150, .168, .170]) if hi else np.array([-.072, .024, .1, .17]); R = .0190
    zz, tt = np.meshgrid(zr, th, indexing='ij'); rr = np.where((zz < -.0705) | (zz > .169), R - .0015, R) if hi else np.full_like(zz, R); V = np.stack([rr * np.cos(tt), BY + rr * np.sin(tt), zz], -1).reshape(-1, 3); F = grid(len(zr), n)
    nq = len(F) // 2; qc = V[np.concatenate([F[:nq], F[nq:]], 1)].mean(1); qc = np.concatenate([qc, qc]); cz = qc[:, 2]; ct = np.arctan2(qc[:, 1] - BY, qc[:, 0]); port = (cz > .025) & (cz < .100) & (np.abs((ct - np.pi * .93 + np.pi) % (2 * np.pi) - np.pi) < .78); edge = np.zeros(len(V)); edge[np.unique(F[port])] = 1.; keep = F[~port]; b = np.setdiff1d(np.unique(F[port]), []); m.add(G, STEEL, fixwind(V, keep, edge), .2)
    Vi = V.copy(); Vi[:, 0] *= .72; Vi[:, 1] = BY + (Vi[:, 1] - BY) * .72; inn = F[~port][:, ::-1]; m.add(G, DARK, (Vi, inn[(cz[~port] > -.03) & (cz[~port] < .16)], edge * 0))
    if hi:  # port wall connecting outer and inner skins
        ed = {}; 
        for t in F[port]:
            for i in range(3): e = (t[i], t[(i + 1) % 3]); k = tuple(sorted(e)); ed[k] = None if k in ed else e
        W = []; k = len(V); 
        for e in ed.values():
            if e: W += [[e[0], e[1], e[1] + k], [e[0], e[1] + k, e[0] + k]]
        m.add(G, STEEL, (np.concatenate([V, Vi]), np.array(W), np.concatenate([edge, edge * 0])))
    m.add(G, STEEL, lathe([(-.074, .0110), (-.074, R - .001, .001), (-.066, R - .001)], NN(32), c=(0, BY, 0), **lk))
    m.add(G, STEEL, lathe([(.150, .0165), (.150, .0208, .001), (.186, .0208, .001), (.186, .0150)], NN(40), c=(0, BY, 0), **lk))
    # bolt release, gas port, safety
    if hi: m.add(G, STEEL, box((.0205, .066, -.045), (.006, .009, .028), .001, .002)); m.add(G, STEEL, box((-.0185, .083, -.052), (.007, .006, .018), .001, .002)); screw(m, G, (.0188, .068, .135), (1, 0, 0), .0025, .0012)
    # --- top rail
    rt = BY + R + .0075; m.add(G, ANOD, extrude([(-.0085, rt - .010), (.0085, rt - .010), (.0085, rt - .0058), (.0106, rt - .0036), (.0092, rt - .0024), (-.0092, rt - .0024), (-.0106, rt - .0036), (-.0085, rt - .0058)], -.062, .300, .0008, .0004, axis='z', seg=1, guard=1., capguard=False))
    if hi:
        for z in np.arange(-.0585, .299, .01005): m.add(G, ANOD, extrude([(-.0092, rt - .003), (.0092, rt - .003), (.0106, rt - .0015), (.0088, rt), (-.0088, rt), (-.0106, rt - .0015)], z, z + .0052, .0005, 0, axis='z', seg=1, guard=1., capguard=False), edge=.55)
        for z in (.225, .270): m.add(G, ANOD, box((0, rt - .013, z), (.013, .010, .018), .001, .001))
    # --- chassis: lower, magazine well, forend
    low = [(-.082, .078, .004), (-.082, .040, .004), (-.055, .026, .006), (-.030, .022, .004), (.030, .021, .002), (.047, .020, .002), (.050, -.022, .003), (.058, -.030, .003), (.128, -.030, .004), (.140, -.012, .006), (.170, .006, .010), (.190, .012, .004), (.190, .060, .003), (.150, .062, .002), (.128, .060, .002), (.010, .060, .002), (-.06, .062, .002), (-.066, .078, .002)]
    m.add(G, CHAS, extrude(low, -.0235, .0235, .0025, .003, seg=sg, guard=.004 if hi else 1.), .4)
    if hi:
        for s in (-1, 1):   # relief panels and screws
            m.add(G, CHAS, extrude([(.060, -.020), (.118, -.020), (.126, .004), (.118, .038), (.070, .044), (.060, .036)], s * .0235, s * .0262, .0012, .004), .5); screw(m, G, (s * .0237, .045, .150), (s, 0, 0), .0042); screw(m, G, (s * .0237, .044, -.044), (s, 0, 0), .0042); screw(m, G, (s * .0262, -.012, .066), (s, 0, 0), .0026, .0012)
        m.add(G, POLY, box((.027, .006, .046), (.007, .009, .014), .001, .002))
    slots = [[(z, .026, .005), (z + .034, .026, .005), (z + .034, .040, .005), (z, .040, .005)] for z in (.208, .258, .308, .358, .408, .458)] if lod < 2 else []
    fore = [(.185, .012, .005), (.45, .010, .01), (.535, .016, .008), (.535, .058, .006), (.44, .066, .01), (.20, .068, .004), (.185, .066, .003)]
    for s in (-1, 1): m.add(G, CHAS, extrude(fore, s * .0225, s * .0268, .0016, .004, holes=[h[:] for h in slots], hr=.005, seg=sg, guard=.004 if hi else 1.), .4)
    fb = [(-.0262, .022, .001), (-.0262, .016, .007), (-.016, .0085, .006), (.016, .0085, .006), (.0262, .016, .007), (.0262, .022, .001), (.0232, .022, .001), (.0232, .018, .006), (.014, .0125, .004), (-.014, .0125, .004), (-.0232, .018, .006), (-.0232, .022, .001)]
    m.add(G, CHAS, extrude(fb, .186, .532, .0014, .003, axis='z', seg=sg, guard=1., capguard=False), .4)
    if hi:
        for z in (.225, .275, .325, .375, .425): m.add(G, DARK, extrude([(z, -.0045), (z + .03, -.0045), (z + .03, .0045), (z, .0045)], 0, .0004, .0001, .004, seg=2, guard=1., capguard=False)[0][:, [2, 0, 1]] * [1, 1, 1] + [0, .0082, 0] if False else box((0, .0088, z + .015), (.009, .0012, .031), .0003, .004, axis='y', guard=1., capguard=False))
        m.add(G, STEEL, box((0, .013, .520), (.034, .012, .030), .0015, .003)); m.add(G, CHAS, extrude([(-.0225, .056), (.0225, .056), (.0225, .066), (.017, .0745, .004), (.0145, .0745), (.0145, .060), (-.0145, .060), (-.0145, .0745), (-.017, .0745, .004), (-.0225, .066)], .515, .535, .0012, .001, axis='z', guard=1., capguard=False), .4)
    # --- trigger guard, trigger, grip
    if lod < 2:
        tg = spline([(0, .020, .008), (0, -.004, .012), (0, -.019, .022), (0, -.0235, .036), (0, -.0225, .052)], NN(20)); m.add(G, CHAS, tube(tg, sec=np.array([(-.0065, -.0014), (.0065, -.0014), (.0072, 0), (.0065, .0014), (-.0065, .0014), (-.0072, 0)]), up=(0, 0, 1)), .4)
    T = 'Trigger'; m.node(T, (0, .020, .034)); tp = spline([(0, .022, .034), (0, .010, .0375), (0, 0, .0375), (0, -.012, .0325)], NN(12)); m.add(T, BRIGHT if hi else STEEL, tube(tp, sec=np.array([(-.0042, -.0016), (.0042, -.0016), (.0048, .0006), (.002, .0020), (-.002, .0020), (-.0048, .0006)]), up=(0, 0, 1)), .2)
    m.add(G, POLY, loft([((0, .030, -.006), .0165, .021, 3.0), ((0, .012, -.008), .0158, .0235, 2.7), ((0, -.012, -.0135), .0148, .0238, 2.6), ((0, -.036, -.020), .0160, .0235, 2.6), ((0, -.060, -.0265), .0166, .0238, 2.7), ((0, -.084, -.0325), .0162, .0245, 3.0), ((0, -.097, -.0355), .0168, .0258, 3.4)], NN(28), 4 if hi else 2), .5)
    if hi:
        for i in range(9): y = -.012 - i * .0085; z = -.0135 - (i * .0085) * .272; m.add(G, RUB, box((0, y, z), (.0338, .0036, .036), .0012, .003, axis='y', guard=1., capguard=False))
    # --- skeleton butt stock
    st = [(-.075, .078, .003), (-.075, .034, .006), (-.050, .030, .004), (-.046, .018, .006), (-.072, .012, .010), (-.200, -.002, .014), (-.300, -.026, .012), (-.338, -.028, .004), (-.338, .074, .004), (-.300, .076, .004), (-.285, .056, .006), (-.150, .054, .006), (-.120, .078, .008)]
    hole = [[(-.128, .034, .008), (-.292, .034, .008), (-.300, .004, .010), (-.190, .020, .010)]]; m.add(G, CHAS, extrude(st, -.0165, .0165, .0028, .004, holes=hole if lod < 2 else [], hr=.008, seg=sg, guard=.004 if hi else 1.), .45)
    if hi:
        hole2 = [(-.186, .0105, .003), (-.292, -.008, .003), (-.306, -.018, .003), (-.24, -.004, .003)]
        for s in (-1, 1):
            m.add(G, CHAS, extrude([(-.085, .070), (-.118, .070), (-.146, .046), (-.110, .040), (-.085, .040)], s * .0165, s * .0195, .0012, .004), .5); screw(m, G, (s * .0195, .056, -.100), (s, 0, 0), .0045); screw(m, G, (s * .0165, .044, -.318), (s, 0, 0), .004)
    # cheek riser with posts and thumb wheel
    m.add(G, POLY, loft([((0, .050, -.156), .0135, .0055, 2.6), ((0, .0495, -.170), .0185, .0082, 2.4), ((0, .0500, -.225), .0195, .0088, 2.3), ((0, .0500, -.275), .0190, .0085, 2.4), ((0, .0492, -.288), .0140, .0060, 2.6)], NN(24), 3 if hi else 1), .6)
    if hi:
        for z in (-.190, -.258): m.add(G, BRIGHT, lathe([(.015, .0045), (.047, .0045)], 12, raw=True, axis='y', c=(0, 0, z)))
        m.add(G, ANOD, lathe([(.0205, 0), (.0205, .0115), (.0275, .0115), (.0275, 0)], 40, r=.0008, axis='y', c=(0, 0, -.224), mod=lambda z, t: .0006 * np.sin(t * 20)))
    for i, (z, w) in enumerate(((-.341, .0150), (-.3465, .0175))): m.add(G, ANOD if i == 0 else RUB, box((0, .024, z), (w * 2, .118 + .006 * i, .006), .001, .004, axis='z', **kw), .1)
    m.add(G, RUB, loft([((0, .024, -.349), .0195, .0650, 4.), ((0, .024, -.354), .0205, .0660, 4.), ((0, .024, -.360), .0190, .0630, 4.)], NN(36), 1), .1)
    if hi:
        for i in range(9): m.add(G, DARK, box((0, -.022 + i * .0115, -.3615), (.030, .0018, .002), .0003, .0005, guard=1., capguard=False))
    # --- scope
    ob = [(-.018, .0150), (-.018, .0205, .0012), (-.006, .0222, .0012), (.018, .0222, .001), (.0205, .0205, .001), (.0225, .0222, .001), (.044, .0222, .001), (.050, .0172, .002), (.215, .0170, .002), (.262, .0305, .004), (.352, .0318, .0015), (.355, .0300, .0006), (.357, .0318, .0008), (.432, .0318, .001), (.432, .0290, .0008), (.40, .0288)]
    m.add(G, ANOD, lathe(ob, NN(50), r=.001, c=(0, SY, 0), **lk), .05)
    if hi:
        m.add(G, RUB, lathe([(-.0195, .0150), (-.0195, .0212, .001), (-.010, .0226, .001), (-.010, .021)], 48, c=(0, SY, 0)))
        m.add(G, ANOD, lathe([(.024, .0222), (.024, .0236, .0006), (.0415, .0236, .0006), (.0415, .0222)], 60, c=(0, SY, 0), mod=lambda z, t: .00045 * np.sign(np.sin(t * 30)) * (np.abs(z - .0327) < .0082)), .2)
        m.add(G, ANOD, move(box((0, .0275, .0327), (.0065, .012, .010), .001, .002), (0, SY, 0), rz=.5))
        m.add(G, DARK, lathe([(.40, .0289), (.345, .0286), (.345, .0275)], 48, raw=True, c=(0, SY, 0)))
    # turrets
    def turret(ax, sgn, h, c, r=.0135):
        t = ([(.0, r * 1.12), (.006, r * 1.12, .0008), (.0065, r * .97, .0004), (.0085, r * .97, .0004), (.0088, r, .0006), (h - .0010, r, .0010), (h, r * .82, .0008), (h, 0)]); g = lathe([tuple(x) for x in t], NN(40), axis=ax, mod=(lambda z, a: .00055 * np.sign(np.sin(a * 20)) * ((z > .0105) & (z < h * .72))) if hi else None, **lk); V, F, E = g
        if sgn < 0: V = -V; 
        if sgn < 0: F = F[:, ::-1]
        V, F, E = fixwind(V, F, E); m.add(G, ANOD, (V + np.array(c), F, E), .15)
    m.add(G, ANOD, box((0, SY, .132), (.037, .037, .036), .003, .006, axis='z', **kw), .05)
    if lod < 2: turret('y', 1, .030, (0, SY + .0165, .132), .0145); turret('x', -1, .021, (-.0165, SY, .132)); turret('x', 1, .017, (.0165, SY, .132), .0155)
    # rings
    for z in (.082, .186):
        if hi:
            m.add(G, ANOD, lathe([(z - .011, .0170), (z - .011, .0212, .0012), (z + .011, .0212, .0012), (z + .011, .0170)], 48, c=(0, SY, 0)), .1)
            for s in (-1, 1): m.add(G, ANOD, box((s * .0208, SY, z), (.010, .012, .022), .0012, .002), .1); [screw(m, G, (s * .0225, SY + .0062, z + d), (0, 1, 0), .0022, .001) for d in (-.0065, .0065)]
        m.add(G, ANOD, extrude([(-.0125, SY - .012), (-.0135, rt - .001), (-.0150, rt - .007, .001), (.0150, rt - .007, .001), (.0135, rt - .001), (.0125, SY - .012)], z - .0105, z + .0105, .0012, .002, axis='z', seg=sg, guard=1. if lod else .003, capguard=hi), .1)
        if hi: m.add(G, STEEL, lathe([(-.018, 0), (-.018, .0042), (.018, .0042), (.018, 0)], 6, r=.0008, axis='x', c=(0, rt - .0045, z)))
    # glass
    for z, r, s in ((.395, .0285, 1), (-.012, .0185, -1)):
        k = NN(32); rad = np.linspace(0, 1, 5 if hi else 2); a = np.arange(k) / k * 2 * np.pi; V = np.array([[r * q * np.cos(t), SY + r * q * np.sin(t), z + s * (.004 * (1 - q * q))] for q in rad for t in a]); F = grid(len(rad), k); F = F if s < 0 else F[:, ::-1]
        t = V[F]; F = F[np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1) > 1e-12]; n0 = np.cross(*(V[F[-1]][[1, 2]] - V[F[-1]][0])); F = F if n0[2] * s > 0 else F[:, ::-1]; m.add(G, GLASS, (V, F, np.zeros(len(V))))
        m.add(G, DARK, (V - [0, 0, s * .012], F, np.zeros(len(V))))
    # --- bolt
    B = 'BoltHandle'; m.node(B, (0, BY, -.055), dict(liftAngle=-1.22, slide=-.10, note='lift: rotation.z 0..-1.22; then position.z -0.10'))
    m.add(B, BRIGHT, lathe([(-.066, .0096), (.02, .0096), (.0205, .0104, .0004), (.112, .0104, .001), (.112, 0)], NN(28), c=(0, BY, 0), mod=(lambda z, t: -.0014 * np.clip(np.sin(t * 6 + z * 160) * 3 - 1.6, 0, 1) * ((z > .03) & (z < .10))) if False else None, **lk), .3)
    if hi: m.add(B, STEEL, box((-.0095, BY + .002, .062), (.0035, .006, .080), .0008, .001), .2)
    m.add(B, STEEL, lathe([(-.116, 0), (-.116, .0062, .002), (-.108, .0112, .002), (-.092, .0128, .001), (-.080, .0135, .001), (-.074, .0135, .001), (-.074, .009)], NN(32), c=(0, BY, 0), **lk), .1)
    if hi: m.add(B, BRIGHT, lathe([(-.1195, 0), (-.1195, .0032), (-.114, .0032)], 14, c=(0, BY, 0), r=.0008))
    hp = spline([(-.004, BY, -.066), (-.017, BY - .001, -.066), (-.030, BY - .0035, -.063), (-.043, BY - .0070, -.058), (-.050, BY - .0088, -.0555)], NN(14)); m.add(B, STEEL, tube(hp, .0045, NN(14), rs=np.interp(np.linspace(0, 1, len(hp)), [0, .3, .7, 1], [1.7, 1.25, 1., .95])), .1, edge=.15)
    kn = lathe([(-.013, 0), (-.013, .0045), (-.0105, .0068), (-.004, .0088), (.004, .0098), (.0095, .0092), (.0128, .0062), (.0138, 0)], NN(24), raw=not hi, r=.002, guard=.002, axis='x', mod=(lambda z, a: .0004 * np.sign(np.sin(a * 14)) * ((z > -.006) & (z < .008))) if hi else None); kn = (kn[0] * [-1, 1, 1], kn[1][:, ::-1], kn[2]); m.add(B, POLY, move(kn, (-.055, BY - .010, -.055), rz=.18), .7)
    # --- magazine
    M = 'Magazine'; m.node(M, (0, -.030, .090)); mg = [(.0565, .034), (.0565, -.074, .003), (.1220, -.066, .004), (.1220, .034)]
    m.add(M, STEEL, extrude(mg, -.0118, .0118, .0016, .002, seg=sg, guard=.004 if hi else 1.), .3)
    if hi:
        for s in (-1, 1):
            for z in (.072, .089, .106): m.add(M, STEEL, extrude([(z - .004, .02), (z - .004, -.056), (z + .004, -.055), (z + .004, .02)], s * .0118, s * .0128, .0005, .0035, guard=1., capguard=False), .3)
        m.add(M, STEEL, box((0, .037, .058), (.021, .010, .003), .0008, .001)); m.add(M, STEEL, box((0, .037, .1205), (.021, .008, .003), .0008, .001))
        for s in (-1, 1): m.add(M, STEEL, extrude([(.058, .032), (.120, .032), (.120, .040), (.098, .0425), (.078, .0425), (.058, .040)], s * .0098, s * .0116, .0004, .001, guard=1., capguard=False), .3)
        cartridge(m, M, (.0028, .0395, .0590), .0605, .0056); cartridge(m, M, (-.0032, .0320, .0590), .0605, .0056)
    m.add(M, POLY, extrude([(.0525, -.074, .003), (.0525, -.081, .002), (.126, -.0725, .002), (.126, -.065, .003)], -.0145, .0145, .0014, .002, seg=sg, guard=1.), .5)
    # --- bipod
    if lod < 2: m.add(G, ANOD, box((0, .0035, .520), (.030, .010, .034), .0015, .004, axis='z', **kw), .1); m.add(G, ANOD, lathe([(-.026, 0), (-.026, .0085), (.026, .0085), (.026, 0)], NN(24), axis='x', c=(0, -.005, .520), r=.0015, **lk), .1)
    for s, nm in ((1, 'BipodL'), (-1, 'BipodR')):
        piv = np.array((s * .0235, -.005, .520)); m.node(nm, piv, dict(deployed=0, folded=-1.52, footLength=.236)); sp = np.array([s * .36, -.93, 0]); sp /= np.linalg.norm(sp)
        def leg(prof, mat, sd=.1, k=20, mod=None):
            V, F, E = lathe(prof, NN(k), mod=mod if hi else None, **lk); u = np.cross((0, 0, 1), sp); m.add(nm, mat, (V[:, :1] * u + V[:, 1:2] * np.array([0, 0, 1.]) + V[:, 2:] * sp + piv, *fixwind(V, F, E)[1:]) if np.linalg.det(np.stack([u, [0, 0, 1.], sp])) > 0 else (V[:, :1] * u + V[:, 1:2] * np.array([0, 0, 1.]) + V[:, 2:] * sp + piv, F[:, ::-1], E), sd)
        leg([(-.010, 0), (-.010, .0095), (.018, .0092), (.022, .0072), (.128, .0072), (.128, .0088), (.142, .0088), (.142, .0052)], ANOD); leg([(.140, .0052), (.222, .0052)], BRIGHT if hi else STEEL, .3)
        leg([(.216, .0052), (.216, .0085, .002), (.238, .0110, .003), (.243, .0090, .002), (.243, 0)], RUB, .1)
        if hi:
            for q0 in range(7): leg([(.150 + q0 * .009, .0052), (.1505 + q0 * .009, .0043), (.1525 + q0 * .009, .0043), (.153 + q0 * .009, .0052)], DARK, k=16)
            t = np.linspace(0, 1, 70); a = t * 11 * 2 * np.pi; u = np.cross((0, 0, 1), sp); c = piv + sp * (.028 + .07 * t)[:, None] + u * s * -.0; P = c + u * (np.cos(a) * .0095)[:, None] + np.array([0, 0, 1.]) * (np.sin(a) * .0095)[:, None]; m.add(nm, STEEL, tube(P, .0010, 3, cap=False))
            m.add(nm, ANOD, box(piv + sp * .135 + np.array([0, 0, .010]), (.006, .012, .007), .001, .002))
    # --- sling, cloth wraps and tape
    if lod < 2:
        sl = spline([(.018, .020, -.310), (.034, -.004, -.255), (.045, -.034, -.130), (.047, -.047, .040), (.044, -.040, .220), (.038, -.011, .370), (.029, .016, .440)], 60 if hi else 14); nr = np.tile([1., .12, 0], (len(sl), 1)); nr[:, 0] += .15 * np.sin(np.linspace(0, 9, len(sl))); nr[:, 1] += .25 * np.sin(np.linspace(0, 7, len(sl))); m.add(G, WEB, ribbon(sl, nr, .028, .0018, .01, 3), .2)
        if hi:
            for i, k in ((8, .034), (49, .034)): p = sl[i]; d = sl[i + 1] - sl[i - 1]; an = np.arctan2(d[1], d[2]); m.add(G, STEEL, move(box((0, 0, 0), (.005, .036, .016), .001, .003), p, rx=-an))
            for p in (sl[0], sl[-1]): a = np.linspace(0, 2 * np.pi, 15); m.add(G, STEEL, tube(np.stack([p[0] - .004 + 0 * a, p[1] + .016 * np.cos(a), p[2] + .010 * np.sin(a)], 1), .0018, 7, cap=False, up=(1, 0, 0)))
            wrap(m, G, (0, BY, .565), (0, BY, .690), .0126, 6.5, .021, 5); wrap(m, G, (0, BY, .735), (0, BY, .775), .0117, 2.6, .016, 9, JUTE)
            wrap(m, G, (0, SY, .285), (0, SY, .345), .0313, 3.4, .020, 21); wrap(m, G, (0, SY, .378), (0, SY, .420), .0318, 2.2, .020, 33, JUTE)
            for z0, z1, sd in ((.395, .470, 13),):   # forend wrap (rounded box path)
                n = 110; t = np.linspace(0, 1, n); a = t * 3.3 * 2 * np.pi; co, si = np.cos(a), np.sin(a); e = .42; rg = np.random.default_rng(sd); X = np.sign(co) * np.abs(co) ** e * (.0278 + .0012 * rg.random(n)); Y = np.clip(.040 + np.sign(si) * np.abs(si) ** e * .033, .0065, .0705); m.add(G, WRAP, ribbon(np.stack([X, Y, z0 + (z1 - z0) * t], 1), np.stack([co, si, 0 * a], 1), .024, .0012, .06, sd), .3)
            rg = np.random.default_rng(4)
            for c, ln in (((.012, .052, .688), .055), ((-.014, .056, .60), .045), ((.030, .110, .345), .05), ((-.031, .108, .30), .06), ((.029, .02, .47), .05), ((-.0125, .052, .772), .035)):   # loose tails
                t = np.linspace(0, 1, 7); sgn = np.sign(c[0]); P = np.array(c) + np.stack([sgn * (.012 * t ** .6 + .004 * np.sin(5 * t)), -ln * t, .012 * np.sin(3 * t + rg.random() * 6)], 1); m.add(G, WRAP if rg.random() < .6 else JUTE, ribbon(P, np.tile([sgn, .2, .3], (7, 1)), .013, .0008, .18, int(rg.integers(99))), rg.random())
            wrap(m, G, (0, .034, -.302), (0, .034, -.262), .0215, 0, .02, 2) if False else None
    return m
SOCK = dict(socket_muzzle=(0, .065, .882), socket_eject=(-.024, .073, .062), socket_gripR=(0, 0, 0), socket_gripL=(0, .010, .34), socket_butt=(0, .024, -.362), socket_cheek=(0, .0588, -.205), socket_scopeEye=(0, .125, -.10), socket_boltGrab=dict(parent='BoltHandle', pos=(-.055, .055, -.055)), socket_magGrab=dict(parent='Magazine', pos=(0, -.055, .090)), socket_bipod=(0, -.005, .52), socket_footL=dict(parent='BipodL', pos=(.0235 + .243 * .361, -.005 - .243 * .9326, .52)), socket_footR=dict(parent='BipodR', pos=(-.0235 - .243 * .361, -.005 - .243 * .9326, .52)), socket_trigger=dict(parent='Trigger', pos=(0, 0, .039)))
if __name__ == '__main__':
    out = os.path.join(os.path.dirname(__file__), '../../../public/assets/weapons'); sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '../armory')); import sniper, outside; L = [(outside.core(sniper.build, 'sniper') if 'sniper' in outside.SKINNED else build)(i).bake() for i in range(3)]
    export(L, out + '/sniper.glb', SOCK, dict(kind='sniper')); np.save(os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'sniper_bk.npy'), np.array([L], dtype=object), allow_pickle=True)
    s = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../shots/humans/'); os.makedirs(s, exist_ok=True); preview(L[0], s + 'w_sniper_L.png'); preview(L[0], s + 'w_sniper_R.png', (-1, .25, -.35), c=(0, .05, .05), h=.30, size=(1200, 700)); preview(L[1], s + 'w_sniper_1.png'); preview(L[2], s + 'w_sniper_2.png')
