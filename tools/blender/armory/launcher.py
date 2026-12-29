from core import *
AX = .078   # tube axis height above the grip
def _fins(m, l, z, pre='Fin', r0=.0165, parent=None):
    """four spring steel blades hinged at the front edge. rotation about their own tangent axis: 0 = open, folded = flat along the motor"""
    for i in range(4):
        a = np.pi / 4 + i * np.pi / 2; c, s = np.cos(a), np.sin(a); nm = f'{pre}{i}'; p = np.array([c * r0, s * r0, z]); m.node(nm, p, dict(axis=[float(-s), float(c), 0.], folded=1.5, open=0., note='rotate about axis: folded lies back along the tail'), parent)
        bl = [(z + .004, .0, .001), (z - .012, .0, .001), (z - .030, .110, .004), (z - .016, .114, .003), (z + .002, .030, .004)]; V, F, E = extrude([(q[0], q[1] + r0, q[2]) for q in bl], -.0007, .0007, .0004, .002, seg=l.kw['seg'], **NG)
        R = lambda V: np.stack([V[:, 1] * c - V[:, 0] * s, V[:, 1] * s + V[:, 0] * c, V[:, 2]], 1); m.add(nm, STAMP, (R(V), F, E), .2 + i * .1)
        if l.hi: V, F, E = box((0, r0 + .001, z - .003), (.0075, .0060, .0120), .0010, .002, **NG); m.add(nm, STEEL, (R(V), F, E), .3)
def _round(m, node, l, cy, z, tail=.44, nose_only=False):
    """fictional rocket: z = front face of the tube (shoulder of the warhead). Warhead ahead, motor behind."""
    n = l.n; c = (0, cy, 0); hi = l.hi
    prof = [(z - .006, .0190), (z + .004, .0235, .002), (z + .022, .0250, .001), (z + .0225, .0238, .0006), (z + .030, .0238, .0006), (z + .0305, .0262, .001), (z + .072, .0425, .006), (z + .102, .0440, .002), (z + .1025, .0428, .0006), (z + .110, .0428, .0006), (z + .1105, .0440, .001), (z + .120, .0436, .004), (z + .205, .0262, .010), (z + .268, .0122, .002), (z + .269, .0140, .0008), (z + .284, .0140, .0010)]
    m.add(node, ODP, lathe(prof, n(52), r=.0012, seg=2 if hi else 1, guard=1., c=c), .2)
    m.add(node, STEEL, lathe([(z + .283, .0126), (z + .288, .0126, .0008), (z + .302, .0104, .002), (z + .312, .0062, .002), (z + .316, 0)], n(32), c=c, mod=(lambda q, t: .0004 * np.sign(np.sin(t * 10)) * (q < z + .287)) if hi else None, **l.lk), .3)
    if hi:
        m.add(node, TAPE, lathe([(z + .1026, .0429), (z + .1030, .0434), (z + .1096, .0434), (z + .1099, .0429)], 48, raw=True, c=c), .6)
        for a in np.arange(6) * TAU / 6: allen(m, node, l, (.0238 * np.cos(a), cy + .0238 * np.sin(a), z + .0262), (np.cos(a), np.sin(a), 0), .0026, .0010, STEEL)
        for q in (.128, .146): m.add(node, ODP, lathe([(z + q, np.interp(q, (.12, .205), (.0436, .0262)) - .0002), (z + q + .0010, np.interp(q, (.12, .205), (.0436, .0262)) + .0008), (z + q + .0030, np.interp(q, (.12, .205), (.0436, .0262)) + .0004), (z + q + .0040, np.interp(q, (.12, .205), (.0436, .0262)) - .0008)], 48, raw=True, c=c), .4, .4)
    if not nose_only:
        m.add(node, STAMP, lathe([(z - .005, .0190), (z - .012, .0195, .001), (z - .060, .0195, .001), (z - .0605, .0180), (z - .300, .0180, .001), (z - .3005, .0188, .001), (z - .318, .0188, .002), (z - .330, .0140), (z - tail + .05, .0140), (z - tail + .02, .0165, .003), (z - tail, .0180, .001), (z - tail, .0120), (z - tail + .03, .0060), (z - tail + .03, 0)], n(34), c=c, **l.lk), .4)
        if hi: [m.add(node, DARK, face(lathe([(0, .0042), (.0004, .0042), (.0004, 0)], 10, raw=True), (np.cos(a), np.sin(a), -.2), (.0189 * np.cos(a), cy + .0189 * np.sin(a), z - .310))) for a in np.arange(6) * TAU / 6]
def rpg(lod):
    l = L(lod); hi = l.hi; m = Model(); G = 'Body'; m.node(G); kw, lk, n = l.kw, l.lk, l.n; c = (0, AX, 0); mz = .400; R = .0232
    # --- tube: thickened muzzle, slim middle, flared blast bell with an open bore
    tube_ = [(mz, .0200), (mz, .0262, .0015), (mz - .022, .0262, .0015), (mz - .024, R + .0006, .001), (.180, R + .0004), (.179, .0258, .001), (.168, .0258, .001), (.167, R), (-.330, R), (-.332, .0262, .001), (-.352, .0262, .001), (-.360, .0260, .003), (-.420, .0320, .010), (-.470, .0430, .010), (-.520, .0560, .004), (-.528, .0572, .0015), (-.532, .0560, .001), (-.528, .0530, .001), (-.470, .0395, .010), (-.415, .0245, .010), (-.36, .0202), (mz, .0200)]
    m.add(G, ODP, lathe(tube_, n(56), r=.001, seg=2 if hi else 1, guard=1., c=c), .1); m.add(G, DARK, lathe([(-.362, .0201), (-.358, 0)], n(24), raw=True, c=c)) if l.mid else None
    if hi: m.add(G, STEEL, lathe([(-.5275, .0573), (-.5240, .0584), (-.5130, .0584), (-.5105, .0560)], 56, raw=True, c=c), .2, .5); [allen(m, G, l, (.0262 * np.cos(a), AX + .0262 * np.sin(a), -.342), (np.cos(a), np.sin(a), 0), .0028, .0014, STEEL) for a in np.arange(6) * TAU / 6 + .3]
    # --- wooden heat shield in two halves with steel bands
    if l.mid:
        Rw = .0345
        for s, sd in ((1, .15), (-1, .62)):
            q = np.linspace(-np.pi / 2 + .035, np.pi / 2 - .035, 16 if hi else 8); P = [(s * Rw * np.cos(t), AX + Rw * np.sin(t), 0) for t in q] + [(s * (R - .0004) * np.cos(t), AX + (R - .0004) * np.sin(t), 0) for t in q[::-1]]
            for z0, z1 in ((-.300, -.1845), (-.1735, -.0680)): m.add(G, WOOD, extrude(P, z0, z1, .0022, .001, axis='z', seg=2 if hi else 1, **NG), sd)
        for z in (-.3020, -.1790, -.0660): m.add(G, STEEL, lathe([(z - .0055, Rw - .004), (z - .0055, Rw + .0010, .0008), (z + .0055, Rw + .0010, .0008), (z + .0055, Rw - .004)], n(52), c=c, **lk), .3)
        if hi:
            for z in (-.3020, -.1790, -.0660): m.add(G, STEEL, box((0, AX - Rw - .0045, z), (.0090, .0110, .0110), .0012, .002), .3); allen(m, G, l, (.0045, AX - Rw - .0060, z), (1, 0, 0), .0028, .003, STEEL)
    else: m.add(G, WOOD, lathe([(-.305, .0345), (-.062, .0345)], 10, raw=True, c=c), .2)
    # --- fire control housing with grip, trigger, cocking spur and safety button
    m.add(G, BLUED, extrude([(-.0420, AX - R + .003, .002), (-.0420, .0400, .004), (-.0300, .0230, .005), (.0520, .0230, .004), (.0640, .0380, .006), (.0640, AX - R + .003, .002)], -.0135, .0135, .0024, .003, **kw), .2)
    for z in (-.0300, .0520): m.add(G, BLUED, lathe([(z - .0080, R - .001), (z - .0080, R + .0042, .001), (z + .0080, R + .0042, .001), (z + .0080, R - .001)], n(46), c=c, **lk), .2)
    if hi:
        both(m, G, BLUED, [(-.0260, .0290, .004), (.0500, .0290, .004), (.0560, .0420, .004), (.0560, .0480, .003), (-.0260, .0480, .003)], .0135, .0145, .2, b=.0008, seg=2, **NG); pin(m, G, l, .0360, .0300, .0145, .0036); pin(m, G, l, .0360, .0050, .0145, .0028); pin(m, G, l, .0430, -.0340, .0135, .0036)
        m.add(G, STEEL, extrude([(-.0420, .0560, .002), (-.0560, .0620, .004), (-.0640, .0560, .003), (-.0600, .0490, .003), (-.0420, .0440, .002)], -.0050, .0050, .0014, .002, **NG), .3); m.add(G, STEEL, lathe([(-.0175, 0), (-.0175, .0042, .001), (.0175, .0042, .001), (.0175, 0)], 18, axis='x', c=(0, .0290, -.0160)), .4)
    m.node('FireSelector', (0, .0290, -.0160), dict(axis='x', safe=0., semi=0.)); trigger(m, l, .0220, .0290, STEEL); guard(m, G, l, [(0, .0230, .0060), (0, .0010, .0060), (0, -.0150, .0140), (0, -.0190, .0270), (0, -.0150, .0410), (0, .0020, .0490), (0, .0230, .0510)], .0070, .0013, BLUED)
    grip(m, G, l, WOOD, .0260, -.0110, .108, .20, .0150, .0215, beaver=False, flare=.003, seed=.8)
    # --- forward support grip
    z = .1950; m.add(G, BLUED, lathe([(z - .0120, R), (z - .0120, R + .0045, .001), (z + .0120, R + .0045, .001), (z + .0120, R)], n(46), c=c, **lk), .3); m.add(G, BLUED, box((0, AX - R - .010, z), (.0200, .0180, .0240), .0020, .003, **kw), .3)
    m.add(G, WOOD, loft([((0, AX - R - .0150, z), .0135, .0150, 2.6), ((0, AX - R - .0300, z - .001), .0128, .0145, 2.3), ((0, AX - R - .0600, z - .003), .0148, .0168, 2.2), ((0, AX - R - .0900, z - .005), .0142, .0160, 2.3), ((0, AX - R - .1050, z - .006), .0150, .0170, 2.6)], n(30), 4 if hi else 2), .45)
    if hi: m.add(G, STEEL, box((0, AX - R - .1100, z - .006), (.0250, .0035, .0280), .0010, .006, axis='y', seg=2, guard=1.), .3); screw(m, G, (0, AX - R - .1115, z - .006), (0, -1, 0), .0045, .0010); allen(m, G, l, (.0100, AX - R - .010, z), (1, 0, 0), .0040, .003, STEEL)
    # --- iron sights on brackets to the left of the tube
    SX = .0480; SYs = .1420
    if l.mid:
        for z, k in ((-.0080, 'rear'), (.3000, 'front')):
            m.add(G, BLUED, lathe([(z - .0065, R - .001), (z - .0065, R + .0035, .0008), (z + .0065, R + .0035, .0008), (z + .0065, R - .001)], n(46), c=c, **lk), .3)
            m.add(G, BLUED, tube(spline([(.0180, AX + .0190, z), (.0320, AX + .0320, z), (.0440, AX + .0420, z), (SX, AX + .0540, z)], n(12)), sec=np.array([(-.0022, -.0060), (.0022, -.0060), (.0022, .0060), (-.0022, .0060)]), up=(0, 0, 1)), .3, .25)
        z = -.0080; m.add(G, BLUED, extrude([(SX - .0130, SYs - .0150, .003), (SX + .0130, SYs - .0150, .003), (SX + .0130, SYs + .0170, .006), (SX - .0130, SYs + .0170, .006)], z - .0022, z + .0022, .0008, .003, axis='z', holes=[[(SX - .0085, SYs - .0090, .002), (SX + .0085, SYs - .0090, .002), (SX + .0085, SYs + .0120, .004), (SX - .0085, SYs + .0120, .004)]], **{**kw, 'seg': 5 if hi else 1}), .3)
        m.add(G, BLUED, extrude([(SX - .0088, SYs - .0095), (SX + .0088, SYs - .0095), (SX + .0088, SYs, .0004), (SX + .0016, SYs, .0003), (SX + .0016, SYs - .0032, .0003), (SX - .0016, SYs - .0032, .0003), (SX - .0016, SYs, .0003), (SX - .0088, SYs, .0004)], z - .0010, z + .0010, .0003, .0004, axis='z', seg=1, **NG), .4)
        z = .3000; m.add(G, BLUED, lathe([(z - .0050, .0116), (z - .0050, .0132, .0006), (z + .0050, .0132, .0006), (z + .0050, .0116), (z - .005, .0116)], n(34), c=(SX, SYs, 0), **lk), .3); m.add(G, STEEL, lathe([(SYs - .0125, .0016), (SYs, .0011), (SYs + .0004, 0)], n(10), axis='y', raw=True, c=(SX, 0, z)), .3)
        if hi: m.add(G, STEEL, lathe([(-.0040, 0), (-.0040, .0050, .0008), (.0010, .0050, .0008), (.0010, 0)], 20, axis='x', c=(SX + .0170, SYs - .0060, -.0080), mod=lambda z, t: .0004 * np.sign(np.sin(t * 12))), .3)
    # --- cloth, tape, sling
    if hi: wrap(m, G, (0, AX, .1000), (0, AX, .1480), R, 3.6, .022, 21, JUTE); wrap(m, G, (0, AX, .2400), (0, AX, .2780), R, 2.4, .022, 23, WRAP); tape(m, G, l, (0, AX, -.246), (0, AX, -.222), .0346, 2.2, .022, 5, TAPE); tails(m, l, [((.0225, AX - .006, .130), .06), ((-.0228, AX - .004, .255), .05)], seed=5)
    if l.mid: sling(m, l, [(.0330, AX - .030, -.3420), (.046, -.055, -.250), (.052, -.115, -.080), (.052, -.110, .100), (.044, -.030, .260), (.0290, AX - .020, .3700)], .028, 12)
    m.node('Rocket', (0, AX, mz), dict(note='hide when empty; the motor sits inside the tube')); _round(m, 'Rocket', l, AX, mz, nose_only=not hi)
    return m
RPG = dict(socket_muzzle=(0, AX, .720), socket_rocket=dict(parent='Rocket', pos=(0, AX, .400)), socket_backblast=(0, AX, -.535), socket_eject=(0, AX, -.535), socket_gripR=(0, 0, 0), socket_gripL=(0, -.002, .1930), socket_butt=(0, AX - .0355, -.190), socket_cheek=(.0345, AX + .010, -.120), socket_sight=(.0480, .1420, -.140), socket_magGrab=dict(parent='Rocket', pos=(0, AX, .500)), socket_charge=(0, .056, -.060), socket_trigger=dict(parent='Trigger', pos=(0, .004, .031)))
def rocket(lod):
    """stand-alone round: origin on the axis near the centre of mass, nose +Z. Fin0..3 fold back along the tail for carried spares."""
    l = L(lod); m = Model(); m.node('Body'); _round(m, 'Body', l, 0, .010); _fins(m, l, -.345); 
    if l.hi: wrap(m, 'Body', (0, 0, -.150), (0, 0, -.120), .0181, 1.6, .02, 4, JUTE) if False else None
    return m
def frag(lod):
    """hand grenade, 90 mm tall, +Y up, origin at the centre of the body. Lever on +Z side, ring pulls to +X."""
    l = L(lod); hi = l.hi; m = Model(); G = 'Body'; m.node(G); n = l.n; K = 44
    pr = [(-.0330, 0), (-.0326, .0120), (-.0305, .0180), (-.0250, .0238), (-.0160, .0278), (-.0050, .0292), (.0060, .0282), (.0160, .0244), (.0230, .0192), (.0268, .0140), (.0275, .0118), (.0300, .0112)]
    from scipy.interpolate import PchipInterpolator as PI
    y = np.array([p[0] for p in pr]); r = np.array([p[1] for p in pr]); Y = np.r_[-.0330, np.linspace(-.0322, .0272, 40 if hi else 10), .0300]; f = PI(y, r)
    md = (lambda z, t: -.00075 * np.clip(1 - np.abs(((z - .0025) / .0112 + .5) % 1 - .5) / .085, 0, 1) * ((z > -.026) & (z < .020)) - .00075 * np.clip(1 - np.abs((t / (TAU / 8)) % 1 - .5) / .045, 0, 1) * ((z > -.026) & (z < .022))) if hi else None
    m.add(G, ODP, lathe([(q, float(f(q))) for q in Y], 96 if hi else n(24), raw=True, axis='y', mod=md), .2)
    m.add(G, STEEL, lathe([(.0285, .0112), (.0285, .0128, .0008), (.0325, .0128, .0008), (.0326, .0112), (.0400, .0108, .001), (.0400, 0)], n(30), axis='y', **l.lk), .3)
    m.add(G, STEEL, extrude([(-.0085, .0390), (.0085, .0390), (.0095, .0440, .001), (.0070, .0500, .002), (-.0070, .0500, .002), (-.0095, .0440, .001)], -.0070, .0070, .0012, .002, axis='x', **l.kw), .2)
    if hi: m.add(G, BRIGHT, lathe([(-.0080, 0), (-.0080, .0022, .0004), (.0080, .0022, .0004), (.0080, 0)], 12, axis='x', c=(0, .0470, -.0050)), .3)
    m.node('Lever', (0, .0470, -.0060), dict(axis='x', released=-1.9, note='flies off when released')); lv = spline([(0, .0495, -.0085), (0, .0520, -.0020), (0, .0505, .0090), (0, .0420, .0185), (0, .0260, .0275), (0, .0080, .0325), (0, -.0080, .0325), (0, -.0180, .0295)], n(26)); w = .0062
    m.add('Lever', ODP, tube(lv, sec=np.array([(-w, -.0016), (-w + .0010, -.0018), (-w + .0012, -.0004), (w - .0012, -.0004), (w - .0010, -.0018), (w, -.0016), (w - .0002, .0006), (-w + .0002, .0006)]), up=(0, 0, 1)), .5, .30)
    m.node('Pin', (0, .0440, .0040), dict(axis='x', pull=.045, note='slides out along +X')); m.add('Pin', BRIGHT, tube([(-.0125, .0440, .0040), (.0125, .0440, .0040)], .0011, n(10)), .3); a = np.linspace(0, TAU, n(36) + 1)
    m.add('Pin', BRIGHT, tube(np.stack([.0125 + .0010 * np.sin(a), .0440 - .0135 + .0135 * np.cos(a), .0040 + .0135 * np.sin(a)], 1), .0010, n(9), cap=False, up=(1, 0, 0)), .3)
    if hi: m.add('Pin', BRIGHT, tube([(-.0125, .0440, .0040), (-.0145, .0425, .0040), (-.0150, .0400, .0045)], .0009, 6), .3)
    return m
FRAG = dict(socket_gripR=(0, 0, 0), socket_pin=dict(parent='Pin', pos=(.0125, .0305, .0040)))
REG = dict(rpg=(rpg, RPG, dict(keep=('Rocket',))), rocket=(rocket, dict(socket_exhaust=(0, 0, -.430), socket_nose=(0, 0, .326), socket_grab=(0, 0, 0)), dict(t1=2000, t2=400, keep=('Fin0', 'Fin1', 'Fin2', 'Fin3'))), frag=(frag, FRAG, dict(t1=1400, t2=260, ao=.03, keep=('Lever', 'Pin'))))
