from core import *
def _wob(g, a=.0012, sd=1., f=38.):
    V, F, E = g; q = V * f; return V + np.stack([np.sin(q[:, 1] * 1.3 + sd) * np.sin(q[:, 2] + sd), np.sin(q[:, 0] * 1.1 + 2 * sd) * np.sin(q[:, 2] * 1.4), np.sin(q[:, 0] + sd) * np.sin(q[:, 1] * 1.2)], 1) * a, F, E
def plank(m, node, l, c, s, seed, along='x', mat=PINE, nails=(), rot=0.):
    """rough sawn board with softened, slightly uneven edges. The seed carries the grain direction: below 1/3 along z, below 2/3 along x, else along y"""
    ax = np.argsort(s)[0]; g = box((0, 0, 0), s, .0028, .0040, axis='xyz'[ax], seg=1, guard=.004 if l.hi else 1., capguard=l.hi); g = _wob(g, .0007 if l.hi else 0, seed * 9, 26); sd = dict(z=.01, x=.35, y=.69)[along] + (seed % 1) * .29; m.add(node, mat, move(g, c, ry=rot), sd)
def nail(m, node, l, p, d):
    if l.hi: m.add(node, RUST, face(lathe([(-.0005, .0032), (.0010, .0030), (.0016, .0016), (.0017, 0)], 8, raw=True), d, p), .3, .2)
def ammoCrate(lod):
    """60 cm wooden crate, front (latches) +Z, lid hinged at the back. Origin on the floor under the centre."""
    l = L(lod); hi = l.hi; m = Model(); G = 'Body'; m.node(G); X, Z, H, T = .300, .185, .270, .016; n = l.n; rg = np.random.default_rng(3); S = lambda: float(rg.random())
    for i, z in enumerate((-.128, -.043, .043, .128)): plank(m, G, l, (0, .030, z), (2 * X - .034, .014, .082), S())
    for z in (-.120, .120): plank(m, G, l, (0, .011, z), (2 * X - .06, .022, .045), S())
    for s in (1, -1):
        for i in range(3): plank(m, G, l, (0, .066 + i * .0835, s * (Z - T / 2)), (2 * X, .0815, T), S())
        for i in range(3): plank(m, G, l, (s * (X - T / 2), .066 + i * .0835, 0), (T, .0815, 2 * Z - 2 * T - .001), S(), 'z')
        for x in (-X + .035, X - .035): plank(m, G, l, (x, .150, s * (Z + .0075)), (.046, .244, .015), S(), 'y', nails=1)
        if hi:
            for x in (-X + .035, X - .035):
                for y in (.050, .083, .134, .166, .218, .250): nail(m, G, l, (x + rg.normal(0, .004), y, s * (Z + .0148)), (0, 0, s))
        plank(m, G, l, (s * (X + .0075), .205, 0), (.015, .048, .250), S(), 'z')
        # steel corner angles
        for z in (Z, -Z):
            sz = np.sign(z); m.add(G, STAMP, box((s * (X + .0008), .150, z - sz * .017), (.0022, .245, .034), .0006, .003, **NG), S()); m.add(G, STAMP, box((s * (X - .017), .150, z + sz * .0008) if False else (s * (X - .0045), .150, z + sz * .0008), (.0090, .245, .0022), .0006, .001, **NG), S())
            if hi: [rivet(m, G, l, y, z - sz * .020, X + .0018, .0040, .0018, sides=(s,)) for y in (.045, .115, .185, .255)]
        # rope handles
        rp = spline([(s * (X + .012), .205, -.070), (s * (X + .034), .196, -.052), (s * (X + .046), .168, -.020), (s * (X + .047), .163, .020), (s * (X + .034), .194, .052), (s * (X + .012), .205, .070)], 40 if hi else 9)
        if hi:
            for k in range(3): a = np.linspace(0, 16, 40) + k * TAU / 3; m.add(G, ROPE, tube(rp + np.stack([.0036 * np.cos(a), .0036 * np.sin(a), 0 * a], 1), .0046, 7), .2 + k * .2)
            for z in (-.074, .074): m.add(G, ROPE, _wob(lathe([(-.013, 0), (-.012, .008), (-.004, .0125), (.006, .0115), (.012, .006), (.013, 0)], 14, raw=True, axis='x', c=(s * (X + .022), .205, z)), .0015, 3., 300), .5)
        else: m.add(G, ROPE, tube(rp, .0085, 6), .3)
    # latches (front) and hinges (rear)
    for x in (-.150, .150):
        m.add(G, STAMP, box((x, .243, Z + .0022), (.030, .040, .0040), .0010, .003, **l.kw), .3)
        if hi: m.add(G, STEEL, tube([(x - .011, .262, Z + .0075), (x - .011, .232, Z + .0085), (x + .011, .232, Z + .0085), (x + .011, .262, Z + .0075)], .0018, 7), .3); m.add(G, STEEL, box((x, .228, Z + .0070), (.016, .012, .0050), .0014, .003), .3); [rivet(m, G, l, 0, 0, 0) if False else m.add(G, STEEL, face(lathe([(0, .0030), (.0012, .0022), (.0014, 0)], 9, raw=True), (0, 0, 1), (x + q, .232 if q else .25, Z + .0042)), .3) for q in (-.011, .011)]
        m.add(G, STAMP, box((x, .245, -Z - .0022), (.034, .042, .0040), .0010, .003, **l.kw), .3); m.add(G, STEEL, lathe([(x - .017, 0), (x - .017, .0048, .0008), (x + .017, .0048, .0008), (x + .017, 0)], n(14), axis='x', c=(0, H + .0035, -Z - .0040), **l.lk), .3)
    # --- lid: four boards on two battens, slightly shorter gaps
    D = 'Lid'; m.node(D, (0, H + .0035, -Z - .0040), dict(axis='x', closed=0., open=-1.92))
    for i, z in enumerate((-.142, -.048, .047, .141)): plank(m, D, l, (rg.normal(0, .002), H + .0115, z), (2 * X + .024, .0150, .0915), S())
    for x in (-.215, .215): plank(m, D, l, (x, H + .0265, 0), (.050, .0140, .372), S(), 'z')
    if l.mid:
        for x in (-.200, .200): plank(m, D, l, (x, H - .0030, 0), (.034, .0130, .300), S(), 'z')
    if hi:
        for x in (-.215, .215):
            for z in (-.165, -.120, -.070, -.026, .025, .070, .118, .164): nail(m, D, l, (x + rg.normal(0, .006), H + .0335, z), (0, 1, 0))
        for x in (-.150, .150): m.add(D, STAMP, box((x, H + .0195, -Z + .030), (.030, .0030, .080), .0008, .003, **NG), .4); m.add(D, STEEL, box((x, H + .010, .1905), (.020, .013, .0040), .0010, .002), .3)
    # --- contents
    y0 = .038; K = 'Contents'; m.node(K)
    # cartridge boxes, one of them torn open with the rounds showing
    bx = [(-.205, 0, -.095, .04), (-.205, 0, .030, -.05), (-.207, .052, -.090, -.09), (-.198, .052, .034, .06), (-.205, .104, -.088, .02)]
    for i, (x, y, z, r) in enumerate(bx): m.add(K, CARD, move(_wob(box((0, 0, 0), (.098, .050, .112), .0022, .003, axis='y', seg=1, guard=.004 if hi else 1.), .0010 if hi else 0, i + 1., 60), (x, y0 + .026 + y, z), ry=r), .1 + i * .17)
    if hi:
        for i, (x, y, z, r) in enumerate(bx): m.add(K, TANP, move(box((0, 0, 0), (.0990, .0190, .1130), .0012, .003, axis='y', seg=1, **NG), (x, y0 + .026 + y, z), ry=r), .3 + i * .1, .05)
        x, z = -.198, .034; y = y0 + .104
        for w in (((0, 0, .056), (.098, .024, .0016)), ((0, 0, -.056), (.098, .024, .0016)), ((.049, 0, 0), (.0016, .024, .112)), ((-.049, 0, 0), (.0016, .024, .112))): m.add(K, CARD, move(box(w[0], w[1], .0004, .001, **NG), (x, y + .012, z), ry=.06), .4)
        for i in range(6):
            for j in range(7):
                if (i, j) in ((5, 6), (5, 5), (4, 6), (2, 3)): continue
                p = np.array([-.038 + i * .0152, 0, -.045 + j * .0150]); c, s = np.cos(.06), np.sin(.06); round_(m, K, (x + p[0] * c + p[2] * s, y - .002, z - p[0] * s + p[2] * c), .0560, .0056, k=.69, n=6, rx=-np.pi / 2, rim=False)
    # stacked rifle magazines
    if l.mid:
        for i, (x, y, z, r, mt) in enumerate(((-.085, .013, .075, .03, STAMP), (-.045, .040, .070, -.10, STAMP), (-.080, .067, .080, .07, TANP), (-.052, .094, .070, -.03, STAMP))):
            t = Model(); t.node('M'); boxmag(t, 'M', l, 0, 0, .20, .0118, .0300, .55 if mt == STAMP else .28, .0, mt, ribs=(.55, .68, .81) if mt == TANP else (.6, .8), rounds=(.0555, .0056, .0030) if hi else None, seed=.2 * i, spine=False, nseg=9)
            for V, F, E, mm, sd in t.nodes['M']['parts']: W = np.stack([V[:, 2], V[:, 0], -V[:, 1]], 1); W[:, 2] = -W[:, 2]; m.add(K, mm, move(fixwind(W, F, E), (x, y0 + y, z + .02), ry=r), sd)
    # linked belt folded in layers, end hanging over the rim
    r = .0060; Lb = .071; path = []
    for k in range(4): xs = np.linspace(.045, .262, 18); path += [(x, y0 + .010 + k * .0155 + .002 * np.sin(x * 60 + k)) for x in (xs if k % 2 == 0 else xs[::-1])]
    path += [(.036, y0 + .075), (.050, y0 + .096), (.090, y0 + .100), (.140, y0 + .108), (.190, y0 + .130), (.235, y0 + .165), (.262, y0 + .205), (.281, y0 + .236), (.302, y0 + .243), (.3245, y0 + .226), (.332, y0 + .190), (.334, y0 + .150)]
    P = np.array(path); s = np.r_[0, np.cumsum(np.hypot(*np.diff(P, axis=0).T))]; q = np.arange(0, s[-1], .0142 if l.mid else .05); P = np.stack([np.interp(q, s, P[:, 0]), np.interp(q, s, P[:, 1])], 1); nb = len(P)
    if l.mid:
        for i, (x, y) in enumerate(P):
            vis = i > nb - 40; z = -.090 + .003 * np.sin(i * .7); round_(m, K, (x, y, z - Lb * .5), Lb, r, k=.72, n=(8 if vis else 5) if hi else 5, seed=(i * .37) % 1, rim=vis)
            if hi and i < nb - 1 and vis: d = P[i + 1] - P[i]; [m.add(K, STAMP, move(box((0, 0, 0), (np.hypot(*d) * 1.02, .0125, .0085), .0008, .003, axis='z', **NG), ((x + P[i + 1][0]) / 2, (y + P[i + 1][1]) / 2, z + zz), rz=np.arctan2(d[1], d[0])), .3) for zz in (-.018, .004)]
        # a small steel can and a rag in the front right corner
        m.add(K, ODP, box((.170, y0 + .050, .085), (.150, .100, .090), .0030, .008, axis='y', **l.kw), .6); m.add(K, ODP, box((.170, y0 + .103, .085), (.156, .012, .096), .0020, .008, axis='y', **l.kw), .7)
        if hi: m.add(K, STEEL, tube(spline([(.125, y0 + .108, .085), (.130, y0 + .122, .085), (.170, y0 + .126, .085), (.210, y0 + .122, .085), (.215, y0 + .108, .085)], 18), .0026, 8), .3); m.add(K, WRAP, _wob(loft([((-.060, y0 + .012, -.10), .050, .012, 2.5), ((-.052, y0 + .020, -.05), .058, .018, 2.2), ((-.050, y0 + .014, .00), .045, .011, 2.4)], 26, 6), .006, 2., 60), .4)
    return m
def ammoTin(lod):
    """hinged steel ammunition can lying on the floor, long axis Z, origin under the centre"""
    l = L(lod); hi = l.hi; m = Model(); G = 'Body'; m.node(G); kw = l.kw; n = l.n
    m.add(G, ODP, box((0, .077, 0), (.140, .150, .270), .0030, .010, axis='y', seg=3 if hi else 1, guard=.005 if hi else 1.), .2)
    if hi:
        for s in (1, -1):
            m.add(G, ODP, extrude(rrect(-.108, .030, .108, .118, .010), *sorted((s * .0695, s * .0715)), .0012, .010, seg=3, **NG), .3); m.add(G, ODP, extrude([(-.045, .030, .008), (.045, .030, .008), (.045, .118, .008), (-.045, .118, .008)], s * .1345, s * .1365, .0012, .008, axis='z', seg=2, **NG), .3)
        m.add(G, ODP, box((0, .004, 0), (.146, .008, .276), .0018, .011, axis='y', seg=2, guard=1.), .2)
    m.node('Lid', (.070, .152, 0), dict(axis='z', closed=0., open=-1.9)); D = 'Lid'; m.add(D, ODP, box((0, .1600, 0), (.150, .0200, .280), .0030, .012, axis='y', seg=3 if hi else 1, guard=.004 if hi else 1.), .6)
    if hi: m.add(D, ODP, box((0, .1710, 0), (.112, .0040, .236), .0014, .010, axis='y', seg=2, **NG), .6)
    if l.mid:
        h = spline([(0, .172, -.062), (0, .182, -.060), (0, .1915, -.040), (0, .193, 0), (0, .1915, .040), (0, .182, .060), (0, .172, .062)], n(26)); m.add(D, STEEL, tube(h, .0040, n(10)), .3)
        for z in (-.062, .062): m.add(D, STAMP, box((0, .1730, z), (.022, .006, .016), .0014, .003, **NG), .4)
        m.add(G, STAMP, box((-.0745, .1330, 0), (.0055, .070, .040), .0014, .004, axis='x', **kw), .3); m.add(G, STEEL, tube([(-.0790, .105, -.013), (-.0830, .162, -.013), (-.0830, .162, .013), (-.0790, .105, .013)], .0021, n(8)), .3)
        if hi: m.add(G, STEEL, extrude([(-.012, .098, .004), (.012, .098, .004), (.014, .122, .003), (-.014, .122, .003)], -.0835, -.0775, .0012, .002, **NG), .5); [m.add(G, STEEL, lathe([(z, 0), (z, .0040, .0006), (z + .030, .0040, .0006), (z + .030, 0)], 12, c=(.0745, .1525, 0)), .3) for z in (-.09, .06)]
    return m
def weaponRack(lod):
    """low trestle that shows off one gun: two notched uprights with cloth pads. Gun origin goes to socket_weapon (cradles at z -0.22 and +0.24)."""
    l = L(lod); hi = l.hi; m = Model(); G = 'Body'; m.node(G); rg = np.random.default_rng(8); S = lambda: float(rg.random()) * .47
    for z in (-.22, .24):
        up = [(-.125, .0, .004), (-.075, .0, .004), (-.022, .150, .010), (.022, .150, .010), (.075, .0, .004), (.125, .0, .004), (.052, .235, .010), (.056, .372, .006), (.036, .376, .006), (.021, .318, .010), (-.021, .318, .010), (-.036, .376, .006), (-.056, .372, .006), (-.052, .235, .010)]
        g = extrude(up, z - .010, z + .010, .0026, .004, axis='z', **l.kw); m.add(G, PINE, _wob(g, .0008 if hi else 0, z * 9, 30), .72 + S() * .5); plank(m, G, l, (0, .100, z + .0165), (.150, .040, .014), .3)
        if l.mid:   # cloth pad lying in the notch
            p = spline([(-.050, .379, z), (-.036, .384, z), (-.021, .330, z), (0, .322, z), (.021, .330, z), (.036, .384, z), (.050, .379, z), (.060, .352, z), (.063, .322, z)], 34 if hi else 12); d = np.gradient(p, axis=0); N = np.stack([-d[:, 1], d[:, 0], 0 * d[:, 0]], 1); m.add(G, WRAP, ribbon(p, N, .052, .0045, .05, 3), .2)
        if hi: [nail(m, G, l, (x, y, z + .0238), (0, 0, 1)) for x in (-.058, .058) for y in (.092, .110)]
    for s in (1, -1): plank(m, G, l, (s * .034, .182, .01), (.018, .034, .520), S(), 'z')
    plank(m, G, l, (0, .0300 + .01, .01), (.092, .016, .560), S(), 'z')
    # folded blanket on the lower shelf
    if l.mid:
        for i in range(3): m.add(G, WEB if i % 2 else WRAP, _wob(loft([((.002 * i, .058 + i * .0145, -.120), .058, .0070, 5.), ((0, .059 + i * .0145, -.100), .066, .0078, 4.), ((0, .059 + i * .0145, .080), .067, .0078, 4.), ((-.002, .058 + i * .0145, .102), .060, .0070, 5.)], 30 if hi else 12, 5 if hi else 1), .0022, i + 1., 44), .3 * i)
    return m
def casing(Ln, r, neck, steel=False):
    def f(lod): l = L(0); m = Model(); m.node('Body'); round_(m, 'Body', (0, 0, -Ln / 2), Ln, r, k=1., neck=neck, n=18, bullet=False, steel=steel); return m
    return (f, None, dict(lods=1, ao=.012))
REG = dict(ammoCrate=(ammoCrate, dict(socket_lid=dict(parent='Lid', pos=(0, .283, .185)), socket_label=(0, .30, 0)), dict(t1=4200, t2=520, keep=('Lid',), ao=.11, lift='Lid')), ammoTin=(ammoTin, None, dict(t1=700, t2=160, keep=('Lid',), ao=.10)), weaponRack=(weaponRack, dict(socket_weapon=(0, .322, 0), socket_restRear=(0, .327, -.22), socket_restFront=(0, .327, .24)), dict(t1=1400, t2=300, ao=.16)),
    casing9=casing(.0190, .0049, 1.), casing556=casing(.0445, .0048, .67), casing762r=casing(.0387, .0057, .74, True), casing762=casing(.0510, .0060, .72), casing50=casing(.0990, .0102, .70))
