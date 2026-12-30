"""Parts shared by the trucks: wheels, chassis, axles, springs, interior, lamps, cargo."""
from kernel import *
L0, L1 = 0, 1   # highest lod level a part survives to

# =============================================================== WHEEL
def wheel(B, R_, W, rr, style='holes', tread='lug', scope='wheel', share=True, cap=False):
    """axis = local Y (outer face +Y)"""
    w = W; mid = (R_ + rr) / 2
    with B.ctx(scope=scope, share=share):
        t = 0.011 if B.lod < 1 else 0.0
        half = [(rr - 0.004, -.33 * w), (rr + .012, -.405 * w), (rr + .028, -.43 * w), (mid - .012, -.492 * w), (mid + .010, -.505 * w), (mid + .034, -.497 * w), (R_ - .040, -.462 * w), (R_ - .020, -.425 * w), (R_ - .006 - t, -.375 * w), (R_ - .001 - t, -.20 * w)]
        prof = half + [(R_ - t, 0)] + [(r, -y) for r, y in half[::-1]]
        if B.lod == 2: prof = [half[0], half[3], half[6], (R_ - .004, -.36 * w), (R_ - .004, .36 * w), (half[6][0], -half[6][1]), (half[3][0], -half[3][1]), (half[0][0], -half[0][1])]
        elif B.lod == 1: prof = [prof[i] for i in (0, 2, 4, 7, 9, 11, 13, 16, 18, 20)]
        # moulded sidewall: tiny rings and radial ribs are painted in the height map (material 'rubber', chart v)
        def d(P): # slight sag of old bias-ply sidewall
            return P
        B.lathe(prof, 'rubber', 'tyre', n=[44, 40, 36][B.lod], scale=1.25)
        if B.lod == 0:
            n = 30 if tread == 'lug' else 36; blocks = []
            for i in range(n):
                a = i / n; da = 1 / n
                if tread == 'lug': # bar lugs: long shoulder bars reaching to the centre, alternating
                    for s_ in (-1, 1):
                        o = 0.0 if s_ > 0 else 0.5; blocks.append(((a + o * da), 0.50 * da, .04 * w * s_, .27 * w * s_, .34 * da * s_, 0)); blocks.append(((a + (o + .22 * s_ * 1) * da), 0.56 * da, .285 * w * s_, .415 * w * s_, .10 * da * s_, 1))
                else: # road rib pattern
                    for y0, y1, o, ln in ((-.40, -.25, .0, .62), (-.215, -.07, .45, .74), (-.045, .075, .1, .78), (.10, .235, .6, .74), (.265, .405, .2, .62)): blocks.append(((a + o * da), ln * da, y0 * w, y1 * w, .16 * da * (1 if y0 < 0 else -1), abs(y0 + y1) > .5 * 1))
            P, N, U, F = [], [], [], []; b = 0
            def rad(y): y = abs(y) / w; return R_ - .001 - 0.010 * max(0, (y - .2) / .2) ** 2 - (0.012 if y > .40 else 0)
            for a0, la, y0, y1, sk, sh in blocks:
                if y0 > y1: y0, y1 = y1, y0; sk = -sk
                c = []
                for (af, yv) in ((0, y0), (1, y0), (1, y1), (0, y1)):
                    ang = (a0 + la * af + sk * (yv - y0) / max(y1 - y0, 1e-6)) * 2 * np.pi
                    for k in (0, 1):
                        r = rad(yv) - (0.0135 if k else 0); g = 0.06 * la * 2 * np.pi * (-1 if af == 0 else 1) * k; an = ang + g; yy = yv + (0.0025 if yv == y1 else -0.0025) * k; c.append((r * np.cos(an), yy, -r * np.sin(an)))
                c = np.array(c).reshape(4, 2, 3); am = (a0 + la / 2) * 2 * np.pi; u0 = am * R_
                def quad(q, uvo):
                    nonlocal b
                    q = np.array(q); nn = nrm(np.cross(q[1] - q[0], q[2] - q[0])); ce = q.mean(0); rd = V(ce[0], 0, ce[2])
                    P.append(q); N.append(np.repeat(nn[None], 4, 0)); e1 = nrm(q[1] - q[0]); e2 = np.cross(nn, e1); U.append(np.stack([(q - q[0]) @ e1, (q - q[0]) @ e2], -1) + uvo); F.append([(b, b + 1, b + 2), (b, b + 2, b + 3)]); b += 4
                top = [c[0, 0], c[1, 0], c[2, 0], c[3, 0]]; uo = V((a0 % 1) * 2 * np.pi * R_ * .5, (y0 + w / 2) * 1.0)
                quad(top, uo)
                for i0, i1 in ((0, 1), (1, 2), (2, 3), (3, 0)): quad([c[i0, 1], c[i1, 1], c[i1, 0], c[i0, 0]], uo * .3)
            P = np.concatenate(P); N = np.concatenate(N); U = np.concatenate(U); F = np.array(F).reshape(-1, 3); fn = np.cross(P[F[:, 1]] - P[F[:, 0]], P[F[:, 2]] - P[F[:, 0]])
            ctr = P[F].mean(1); outw = np.stack([ctr[:, 0], 0 * ctr[:, 1], ctr[:, 2]], -1); topf = np.arange(len(F)) % 10 < 2
            # orientation: tops face outward; sides face away from block centre (consistent winding with top)
            s0 = np.sign((fn[topf] * outw[topf]).sum(1))[::2]; flip = np.repeat(s0 < 0, 10); F[flip] = F[flip][:, ::-1]; N[np.repeat(s0 < 0, 20)] *= -1
            B.add(P, N, U, F, 'rubber', 'blocks', np.full(len(P), .01), scale=.9)
        # rim
        o = .40 * w; r2 = rr
        rp = [(r2 - .03, -.36 * w), (r2 + .010, -.40 * w), (r2 + .013, -.41 * w), (r2 + .006, -.43 * w), (r2 - .008, -.40 * w)]
        lip = [(r2 - .012, .10 * w), (r2 - .020, .22 * w), (r2 - .010, .34 * w), (r2 - .004, .405 * w), (r2 + .008, .425 * w), (r2 + .013, .415 * w), (r2 + .010, .38 * w)]
        B.lathe(lip[::-1], 'wheel', 'lip', n=36) if B.lod < 2 else None
        if B.lod == 0: B.lathe([(r2 - .02, .12 * w), (r2 - .03, -.2 * w), (r2 - .02, -.36 * w), (r2 + .010, -.40 * w)], 'wheel', 'barrel', n=24, scale=.5)
        dish = {'holes': Profile([(0, .30), (.24, .30), (.36, .20), (.62, .27), (.82, .20), (1.0, .10)], [0, .04, .1, .12, .05, 0]), 'slots': Profile([(0, .16), (.30, .16), (.38, .06), (.70, .13), (.88, .05), (1, .04)], [0, .03, .1, .1, .05, 0]), 'deep': Profile([(0, .06), (.36, .06), (.44, -.06), (.70, -.02), (.92, -.10), (1, -.08)], [0, .03, .1, .1, .05, 0]), 'dome': Profile([(0, .26), (.40, .22), (.52, .10), (.80, .18), (1, .06)], [0, .1, .1, .1, 0])}[style]
        rd = r2 - .012
        zf = lambda r: np.interp(r / rd, dish.p[:, 0], dish.p[:, 1]) * w
        f = lambda u, v: np.stack([u, zf(np.hypot(u, v)), -v], -1)
        reg = disc(0, 0, rd, 14 if B.lod < 2 else 4); nh, rh, hr = {'holes': (8, .60, .085), 'slots': (5, .62, .10), 'deep': (6, .74, .095), 'dome': (10, .72, .05)}[style]
        if B.lod < 2:
            for i in range(nh):
                a = 2 * np.pi * (i + .5) / nh; c = sg.LineString([(rh * rd * np.cos(a - s_), rh * rd * np.sin(a - s_)) for s_ in np.linspace(-.20, .20, 5) * (1 if style != 'holes' else .02)]).buffer(hr * rd, quad_segs=4); reg = reg.difference(c)
        if B.lod == 2: B.lathe([(rd + .015, .32 * w), (rd * .85, .12 * w), (0, .24 * w)], 'wheel', 'disc2', n=30, scale=1)
        else: B.panel(f, reg, (0, 1, 0), 'wheel', 'disc', hu=.030, hv=.030, r=.003, flange=.010, step=.022, scale=1.4)
        nb = {'holes': 6, 'slots': 5, 'deep': 6, 'dome': 5}[style]; rb = {'holes': .34, 'slots': .36, 'deep': .30, 'dome': .33}[style] * rd
        if B.lod < 2:
            for i in range(nb):
                a = 2 * np.pi * i / nb
                with B.at(T(rb * np.cos(a), zf(rb) - .001, rb * np.sin(a))): B.lathe([(.0125, 0), (.0125, .012), (.0105, .015), (.006, .0155), (.0055, .024), (0, .0245)][: 6 if B.lod == 0 else 4] + ([] if B.lod == 0 else [(0, .0155)]), 'steel', 'nut', n=6, ang=25, scale=1.2)
            if cap: B.lathe([(.088, 0), (.092, .008), (.080, .022), (.045, .034), (0, .037)], 'chrome', 'hub', n=22)
            with B.at(T(0, zf(0), 0)):
                if not cap: B.lathe([(.045, -.01), (.045, .022), (.038, .034), (.030, .037), (.018, .038), (.016, .050), (0, .052)], 'steel', 'hub', n=16, scale=1.2)
            B.lathe([(0, -.30 * w), (rd * .86, -.30 * w), (rd * .86, -.02 * w), (rd * .55, .02 * w), (0, .02 * w)], 'void', 'drum', n=18, scale=.5)
        elif B.lod == 2: pass

# =============================================================== CHASSIS
def chassis(B, D):
    zf, zr, F_, R_, y = D['zf'], D['zr'], D['front'], D['rear'], D['rail']; hx = .39; q = B.lod
    with B.ctx('chassis', 'body', 'chassis', uv=.55):
        kick = [(F_ - .12, y + .01), (zf + .35, y + .02), (zf - .2, y + .02), (zf - .75, y - .05), (zr + .9, y - .05), (zr + .4, y + .07), (zr - .4, y + .07), (R_ + .12, y + .03)]
        for s_ in (1, -1):
            with B.at(*([] if s_ > 0 else [MIR])): B.sweep(smoothpath([(hx, b, a) for a, b in kick][::-1], .18, 2 if q else 3), channel(.055, .125) if q < 1 else rrect(.055, .125, 0), 'steel', 'rail')
        for i, z in enumerate([F_ - .22, zf - .45, (zf + zr) / 2 + .1, zr + .5, zr - .32, R_ + .14]):
            if q < 2 or i in (0, 5): B.sweep([(-hx, y - .01, z), (hx, y - .01, z)], rrect(.07, .09, .008, 1), 'steel', 'cross', caps=False)
        if q < 2:
            for z in ([zf - .75, zr + .75] if q == 0 else []):
                for x in (hx, -hx): B.sweep([(x, y + .02, z), (np.sign(x) * .74, y + .03, z)], rrect(.05, .07, .006, 1), 'steel', 'outrig')
            # gearbox, transfer case
            if q == 0:
                with B.at(T(0, y + .02, zf - .62)): B.box(.26, .28, .62, .05, 'steel', 'gbox', 1)
                with B.at(T(.05, y - .05, zf - 1.12)): B.box(.34, .22, .24, .05, 'steel', 'tcase', 1)
            # exhaust
            ex = smoothpath([(-.24, y - .02, zf - .35), (-.27, y - .13, zf - .8), (-.27, y - .14, zr + 1.35)], .1, 3); B.tube(ex, .024, 'steel', 'exh', 7)
            with B.at(T(-.27, y - .14, zr + 1.05), R('x', 90)): B.lathe([(0, -.32), (.055, -.32), (.078, -.29), (.078, .29), (.055, .32), (0, .32)], 'steel', 'muffler', n=14)
            B.tube(smoothpath([(-.27, y - .14, zr + .75), (-.30, y - .10, zr + .5), (-.30, y + .16, zr + .15), (-.34, y + .13, zr - .3), (-.36, y - .10, zr - .7), (-.38, y - .11, R_ + .10), (-.42, y - .14, R_ - .02)], .15, 3), .023, 'steel', 'tail', 7)
    # tank: slung on the right rail ahead of the rear axle
    tk = D.get('tank', dict(c=(.60, y - .02, (zf + zr) / 2 - .35), s=(.34, .27, .80)))
    with B.ctx('tank', 'body', 'tank', uv=.7), B.at(T(*tk['c'])):
        sx, sy, sz = tk['s']; B.box(sx, sy, sz, .055, 'steel', 'tank', 3, sub=4 if q == 0 else 0)
        if q == 0:
            for z in (-sz * .28, sz * .28): B.sweep([(-sx / 2 - .004, sy / 2 + .002, z), (-sx / 2 - .004, -sy / 2 + .02, z), (-sx / 2 + .03, -sy / 2 - .004, z), (sx / 2 - .03, -sy / 2 - .004, z), (sx / 2 + .004, -sy / 2 + .03, z), (sx / 2 + .004, sy / 2 - .03, z), (sx / 2 - .03, sy / 2 + .004, z)], rrect(.035, .005, 0), 'steel', 'strap', up=(0, 0, 1))
    axles(B, D)

def spring(B, x, y0, y1, z, L, bone, n=5):
    """leaf pack: eyes on the frame, middle clamped to the axle (skinned between both)"""
    q = B.lod; k = 11 if q == 0 else 5; t = np.linspace(-1, 1, k)
    for i in range(n if q == 0 else 2):
        l = L * (1 - .17 * i) / 2; tt = t * l; arc = lambda s: y1 + (y0 - y1) * (s / (L / 2)) ** 2
        P = np.stack([np.full(k, x), arc(tt) - i * .0085 * (1 if q == 0 else 2.5), z + tt], -1); wgt = 1 - np.abs(tt / (L / 2)) ** 1.4
        B.sweep(P, rrect(.062, .0075 if q == 0 else .022, 0), 'steel', 'leaf', skin2=(B.bi(bone), wgt), caps=True)
    if q == 0:
        for s_, hang in ((1, 0), (-1, .06)):
            with B.at(T(x, y0 + hang * .4, z + s_ * L / 2), R('z', 90)): B.lathe([(0, -.04), (.024, -.04), (.024, .04), (0, .04)], 'steel', 'eye', n=10)
            B.sweep([(x, y0 + .02, z + s_ * L / 2), (x, y0 + .12, z + s_ * (L / 2 + .01))], rrect(.03, .085, 0), 'steel', 'shackle')

def axles(B, D):
    q = B.lod; y = D['rail']
    for nm, z, tr, rr in (('axleF', D['zf'], D['track'], D['R']), ('axleR', D['zr'], D['trackR'], D['R'])):
        with B.ctx(nm, nm, 'chassis', uv=.5), B.at(T(0, rr, z)):
            hw = tr / 2 - .12
            B.tube([(-hw, 0, 0), (hw, 0, 0)], .042, 'steel', 'tube', 10)
            dx = -.12 if nm == 'axleF' else 0
            with B.at(T(dx, 0, 0), R('x', 90)): B.lathe([(0, -.13), (.07, -.125), (.135, -.07), (.15, 0), (.135, .06), (.085, .10), (.05, .17), (0, .17)] if q < 2 else [(0, -.12), (.14, 0), (0, .12)], 'steel', 'diff', n=16 if q < 2 else 10)
            if q == 0:
                for s_ in (1, -1):
                    with B.at(T(s_ * (tr / 2 - .10), 0, 0), R('z', 90)): B.lathe([(0, -.05), (.13, -.05), (.13, .05), (0, .05)], 'steel', 'back', n=16, scale=.6)
                    with B.at(T(s_ * .50, .05, 0)): B.box(.085, .03, .16, .006, 'steel', 'clamp', 1)
                    for dz in (-.05, .05): B.tube([(s_ * .46, -.06, dz), (s_ * .46, .11, dz)], .008, 'steel', 'ubolt', 5)
                if nm == 'axleF': B.tube([(-hw, -.02, -.16), (hw, -.02, -.16)], .015, 'steel', 'track', 6)
    if q < 2:
        for nm, z, L in (('axleF', D['zf'], 1.02), ('axleR', D['zr'], 1.16)):
            with B.ctx('spr' + nm, 'body', 'chassis', uv=.5):
                for x in (.46, -.46): spring(B, x, y - .03, D['R'] + .075, z, L, nm)
                if q == 0:
                    for s_ in (1, -1): # shock absorbers
                        a = V(s_ * .36, y + .10, z - .14); b = V(s_ * .52, D['R'] - .02, z - .05); w = np.array([0., 1.]); B.sweep([a, a + (b - a) * .55], circle(.026, 8), 'steel', 'shockA'); B.sweep([a + (b - a) * .5, b], circle(.017, 6), 'chrome', 'shockB', skin2=(B.bi(nm), np.array([.3, 1.])))
        with B.ctx('shaft', 'body', 'chassis', uv=.5):
            a = V(.05, y - .05, D['zf'] - 1.22); b = V(0, D['R'] + .02, D['zr'] + .18); B.sweep([a, a + (b - a) * .06, b - (b - a) * .06, b], circle(.036, 9), 'steel', 'shaftR', skin2=(B.bi('axleR'), np.array([0, .06, .94, 1.])), rscale=[1.25, 1, 1, 1.25])
            if q == 0: a = V(-.06, y - .06, D['zf'] - 1.0); b = V(-.12, D['R'], D['zf'] - .16); B.sweep([a, b], circle(.026, 8), 'steel', 'shaftF', skin2=(B.bi('axleF'), np.array([0, 1.])))

# =============================================================== ENGINE BAY
def engine(B, D, z0=None):
    q = B.lod; z = z0 if z0 is not None else D['zf'] + .02; y = D['rail'] + .16 + D.get('engy', 0)
    with B.ctx('engine', 'body', 'engine', uv=.55), B.at(T(0, y, z)):
        B.box(.34, .42, .66, .03, 'steel', 'block', 1)
        if q == 0:
            with B.at(T(0, .25, 0)): B.box(.20, .10, .60, .03, 'paintB', 'rocker', 2)
            with B.at(T(.0, .37, -.02)): B.lathe([(0, -.045), (.15, -.045), (.155, -.03), (.155, .03), (.15, .045), (.02, .052), (.012, .07), (0, .07)], 'steel', 'airbox', n=20)
            for i in range(4):
                B.tube(smoothpath([(-.17, .12, -.24 + i * .16), (-.27, .10, -.24 + i * .16), (-.30, -.05, -.12 + i * .08)], .06, 2), .021, 'steel', 'manif', 6)
            with B.at(T(.24, .02, .22), R('x', 90)): B.lathe([(0, -.09), (.07, -.09), (.075, 0), (.07, .09), (0, .09)], 'zinc', 'alt', n=12)
            for i in range(5):
                with B.at(T(0, .02, .43), R('z', 72 * i)): B.sweep([(0, .03, 0), (0, .20, .01)], rrect(.075, .004, 0), 'steel', 'fan', twist=.5, up=(1, 0, 0))
            B.tube(smoothpath([(.10, .22, .34), (.14, .30, .42), (.14, .26, .56)], .06, 3), .024, 'rubber', 'hoseT', 7); B.tube(smoothpath([(-.10, -.14, .34), (-.2, -.2, .42), (-.2, -.16, .56)], .06, 3), .024, 'rubber', 'hoseB', 7)
        with B.at(T(.44, .06, -.18)):
            if q == 0: B.box(.17, .19, .25, .008, 'plastic', 'batt', 1)
    if q < 2:
        with B.ctx('radiator', 'body', 'engine', uv=.6), B.at(T(0, D['rad'][0], D['rad'][1])):
            B.box(.62, .44, .05, .006, 'void', 'core', 1)
            for s_ in (1, -1):
                with B.at(T(0, s_ * .235, 0)): B.box(.64, .06, .075, .015, 'steel', 'tankR', 1)

# =============================================================== LAMPS
def lamp_round(B, r=.088, ring='chrome', key='lamp', glass=True, deep=.075):
    """faces +Z, origin at the ring plane"""
    q = B.lod
    with B.ctx(key, tag='lamp', share=False), B.at(R('x', 90)): # local Y -> +Z
        if q < 2:
            B.lathe([(r * 1.16, -.012), (r * 1.17, .004), (r * 1.10, .014), (r * 1.01, .010), (r * .985, .0)], ring, 'ring', n=28)
            B.lathe([(0.012, -deep), (r * .45, -deep * .88), (r * .8, -deep * .45), (r * .985, 0)][::1], 'reflector', 'bowl', n=24) if False else B.lathe([(r * .985, 0), (r * .8, -deep * .45), (r * .45, -deep * .88), (0.0, -deep)], 'reflector', 'bowl', n=24, scale=1.2)
            B.lathe([(.016, -deep), (.016, -deep * .35), (.010, -deep * .28), (0, -deep * .27)], 'chrome', 'bulb', n=8) if q == 0 else None
        B.lathe([(r * .985, .002), (r * .75, .015), (r * .4, .023), (0, .026)], 'lens', 'lens', n=26, scale=1.6) if q == 2 or not glass else None
    if glass and q < 2: B.glass.append(dict(kind='lens', M=B.M @ R('x', 90), r=r, bone=B.bone))
def lamp_rect(B, w, h, key='lampR', depth=.05, mat='reflector', lens=True):
    q = B.lod
    with B.ctx(key, tag='lamp'):
        fr = rect(-w / 2 - .014, -h / 2 - .014, w / 2 + .014, h / 2 + .014, .02).difference(rect(-w / 2, -h / 2, w / 2, h / 2, .012)); pl = lambda u, v: np.stack([u, v, 0 * u], -1)
        if q < 2:
            B.panel(pl, fr, (0, 0, 1), 'plastic', 'bez', .05, .05, .004, .02); g = np.linspace(-1, 1, 9 if q == 0 else 5); X, Y = np.meshgrid(g, g, indexing='ij'); k = (1 - X ** 4) * (1 - Y ** 4); B.grid(np.stack([X * w / 2, Y * h / 2, -depth * np.sqrt(np.clip(k, 0, 1))], -1), mat, 'refl', scale=1.2)
        if lens and q < 2: B.glass.append(dict(kind='lensR', M=B.M.copy(), w=w, h=h, bone=B.bone))
        if q == 2: B.panel(pl, rect(-w / 2, -h / 2, w / 2, h / 2), (0, 0, 1), mat, 'flat', .3, .3, 0, 0)
def marker(B, w, h, mat='amber', d=.022, key='mark'):
    with B.ctx(key, tag='lamp'):
        with B.at(T(0, 0, d * .35)): B.box(w, h, d, min(w, h, d) * .32, mat, 'l', 2, faces='xXyYZ', scale=1.6)
        if B.lod == 0: B.box(w + .012, h + .012, .008, .003, 'plastic', 'b', 1, faces='xXyYZ')

# =============================================================== INTERIOR
def steering(B, D, hip, r=.205, tilt=28, spokes=3, col=.42):
    """bone 'steer' pivots about the column axis (local Y after tilt)"""
    c = V(hip[0], hip[1] + D.get('whY', .235), hip[2] + D.get('whZ', .385)); a = np.radians(tilt); ax = V(0, np.sin(a), -np.cos(a)) # toward driver
    B.addbone('steer', 'body', c); D['steerAxis'] = ax.tolist(); M = T(*c) @ R('x', -(90 - tilt)) # local Y -> toward the driver and up
    with B.ctx('steer', 'steer', 'interior'), B.at(M):
        t = np.linspace(0, 2 * np.pi, B.seg(28, 12), endpoint=False); B.sweep(np.stack([r * np.cos(t), 0 * t, r * np.sin(t)], -1), circle(.0125, B.seg(8, 3)), 'plastic', 'rim', closed=True)
        for i in range(spokes):
            b = np.pi / 2 + 2 * np.pi * i / spokes + (np.pi if spokes == 2 else 0)
            if B.lod < 2: B.sweep([(0.02 * np.cos(b), -.035, .02 * np.sin(b)), (.10 * np.cos(b), -.028, .10 * np.sin(b)), (r * np.cos(b), 0, r * np.sin(b))], rrect(.024, .007, .002, 1), 'steel' if spokes == 2 else 'plastic', 'spoke', caps=False)
        if B.lod < 2: B.lathe([(.045, -.05), (.048, -.03), (.040, -.018), (.030, -.012), (0, -.010)], 'plastic', 'boss', n=16)
    with B.ctx('column', 'body', 'interior'), B.at(M):
        if B.lod < 2: B.lathe([(0, -col), (.028, -col), (.030, -.10), (.038, -.05), (0, -.05)], 'plastic', 'col', n=12)
        if B.lod == 0:
            for s_ in (1, -1): B.tube([(0, -.075, 0), (s_ * .13, -.055, .02)], .006, 'plastic', 'stalk', 6)

def cushion(B, w, h, d, mat='seat', key='cush', piping=True, seed=0, crown=.02, sag=(0, 0), M=None):
    """soft box: top is +Y; crowned, sagging where people sit, creased"""
    hx, hy, hz = w / 2, h / 2, d / 2
    def f(P):
        u, v = P[:, 0] / hx, P[:, 2] / hz; q = P.copy(); top = np.clip(P[:, 1] / hy * .5 + .5, 0, 1); ed = (1 - np.abs(u) ** 4) * (1 - np.abs(v) ** 4)
        q[:, 1] += top * (crown * ed - .028 * np.exp(-((P[:, 0] - sag[0]) / .17) ** 2 - ((P[:, 2] - sag[1]) / .16) ** 2)) + top * .005 * vnoise(P * 9 + seed, 3) + top * .003 * vnoise(P * 26 + seed, 4)
        q[:, 1] -= top * .008 * (np.exp(-((np.abs(u) - .62) / .03) ** 2) + np.exp(-((np.abs(v) - .7) / .04) ** 2)) * ed # stitched channels
        q[:, 0] += .012 * u * (1 - (P[:, 1] / hy) ** 2); q[:, 2] += .012 * v * (1 - (P[:, 1] / hy) ** 2); return q
    B.box(w, h, d, .035, mat, key, 2, sub=12 if B.lod == 0 else 4, deform=f)
    if piping and B.lod == 0:
        c = np.array(rect(-hx + .006, -hz + .006, hx - .006, hz - .006, .035).exterior.coords)[:-1]; c = resample(c, .05); y = np.full(len(c), hy - .016); B.sweep(np.stack([c[:, 0], y, c[:, 1]], -1), circle(.0045, 5), 'vinyl', key + 'p', closed=True)

def bench(B, x0, x1, y, z, back=.52, rec=12, seed=0, mat='seat', split=None, depth=.46):
    """seat cushion top at y (loaded), hips at z"""
    w = x1 - x0; cx = (x0 + x1) / 2
    with B.ctx('seat', 'body', 'interior'):
        hips = [h - cx for h in (split or [])]
        with B.at(T(cx, y - .055, z + .10), R('x', -4)): cushion(B, w, .14, depth, mat, 'base', seed=seed, sag=(hips[0] if hips else 0, -.06))
        with B.at(T(cx, y - .02 + back / 2, z - .145 - .055 * rec / 12 * (back / .52) - .02), R('x', 90 - rec)): cushion(B, w, .11, back, mat, 'back', seed=seed + 5, crown=.012, sag=(hips[0] if hips else 0, .0))
        if B.lod == 0:
            for s_ in (1, -1): B.sweep(smoothpath([(cx + s_ * (w / 2 - .08), y - .13, z + .28), (cx + s_ * (w / 2 - .08), y - .24, z + .28), (cx + s_ * (w / 2 - .08), y - .24, z - .10), (cx + s_ * (w / 2 - .08), y - .13, z - .10)], .03, 2), circle(.013, 6), 'steel', 'frame')

def dash(B, D, X, zfw, y0, y1, depth=.30, hump=True, driver=.36, round_=2, mat='plastic'):
    """dashboard spanning the cab; X = half width"""
    q = B.lod; pr = Profile([(0, y1 + .005), (-.06, y1 + .012), (-depth + .03, y1 - .01), (-depth, y1 - .06), (-depth + .05, y1 - .19), (-depth + .14, y0)], [0, .03, .035, .03, .04, 0], 4)
    n = 26 if q == 0 else (8 if q == 1 else 2); xs = np.linspace(-X, X, n); m = 22 if q == 0 else (8 if q == 1 else 4); s = np.linspace(0, pr.len, m); p = pr(s); P = np.zeros((n, m, 3))
    P[..., 0] = xs[:, None]; P[..., 2] = zfw + p[None, :, 0]; P[..., 1] = p[None, :, 1]
    if hump: b = np.exp(-((xs - driver) / .17) ** 4)[:, None]; P[..., 1] += b * .045 * np.clip((p[None, :, 1] - y1 + .14) / .14, 0, 1); P[..., 2] -= b * .02
    with B.ctx('dash', 'body', 'interior'):
        B.grid(P, mat, 'dash', flip=False)
        if q == 0:
            zc = zfw - depth - .012 - (.02 if hump else 0)
            with B.at(T(driver, y1 - .052 + (.035 if hump else 0), zc + .012), R('x', -90 - 14)):
                for dx, rr in (((-.075, .052), (.055, .052), (.155, .026)) if round_ == 2 else ((0, .066), (-.115, .034), (.115, .034))):
                    with B.at(T(dx, 0, 0)): B.lathe([(rr * 1.12, -.02), (rr * 1.12, .004), (rr * 1.0, .007), (rr * .96, .002)], 'chrome', 'gring', n=20); B.lathe([(rr * .96, .001), (0, .001)], 'gauge', 'gface', n=20, scale=3)
            for i, dx in enumerate((-.30, -.25, -.20, .17)):
                with B.at(T(driver + dx, y1 - .10, zfw - depth + .004), R('x', -90)): B.lathe([(.010, 0), (.011, .014), (.008, .020), (0, .021)], 'plastic', 'knob', n=8)
            with B.at(T(-driver, y1 - .10, zfw - depth + .012), R('x', 14)): B.box(.36, .115, .02, .006, mat, 'glove', 1); 
            with B.at(T(0, y1 - .12, zfw - depth + .015), R('x', 14)): B.box(.19, .06, .025, .004, 'steel', 'radio', 1)
            with B.at(T(-.05, y1 + .03, zfw - .16)): B.box(.20, .03, .14, .01, 'cloth', 'rag', 2, sub=6, deform=lambda p: p + np.stack([0 * p[:, 0], .012 * vnoise(p * 22, 3), 0 * p[:, 0]], -1))

def gearstick(B, x, y, z, h=.40, back=.10):
    B.addbone('gear', 'body', (x, y, z))
    if B.lod > 1: return
    with B.ctx('gear', 'gear', 'interior'):
        B.tube(smoothpath([(x, y, z), (x, y + h * .45, z + .02), (x, y + h, z - back)], .12, 3), .007, 'steel', 'stick', 6)
        with B.at(T(x, y + h, z - back)): B.lathe([(0, -.022), (.014, -.02), (.021, 0), (.016, .016), (0, .022)], 'plastic', 'knob', n=12)
        with B.at(T(x, y - .01, z)): B.lathe([(.07, 0), (.06, .012), (.042, .02), (.046, .032), (.028, .045), (.030, .058), (.012, .085)], 'rubber', 'boot', n=14)
    with B.ctx('hbrake', 'body', 'interior'): B.tube(smoothpath([(x + .10, y, z - .12), (x + .10, y + .12, z - .06), (x + .10, y + .22, z + .06)], .06, 3), .011, 'steel', 'hb', 6)

def pedals(B, x, y, z):
    if B.lod: return
    with B.ctx('pedals', 'body', 'interior'):
        for i, (dx, w) in enumerate(((.13, .07), (0.02, .07), (-.10, .05))):
            with B.at(T(x + dx, y + .10, z), R('x', -35)): B.box(w, .012, .075 if i < 2 else .16, .004, 'rubber', 'pad', 1)
            B.tube([(x + dx, y + .10, z + .01), (x + dx, y + .34, z + .10)], .008, 'steel', 'arm', 5)

# =============================================================== CARGO
def jerrycan(B, mat='jerry', share='jerry'):
    """upright, origin at the base centre; 0.34 wide (x), 0.165 deep (z), 0.44 high"""
    q = B.lod
    with B.ctx(share, tag='cargo', share=True), B.at(T(0, .225, 0)):
        def f(P):
            P = P.copy(); u, v = P[:, 0] / .17, P[:, 1] / .215; s_ = np.sign(P[:, 2]); face = np.abs(P[:, 2]) > .05
            m = sstep(.86, .70, np.abs(u)) * sstep(.90, .74, np.abs(v)); x = np.minimum(np.abs(u - v), np.abs(u + v)); P[:, 2] -= face * s_ * m * .011 * sstep(.08, .22, x); return P
        B.box(.34, .43, .165, .032, mat, 'can', 2, sub=16 if q == 0 else (4 if q == 1 else 0), deform=f if q == 0 else None)
        if q < 2:
            for dz in ((-.045, 0, .045) if q == 0 else (0,)): B.tube(smoothpath([(-.085, .21, dz), (-.075, .262, dz), (.055, .262, dz), (.065, .21, dz)], .025, 3), .0095 if q == 0 else .02, mat, 'handle', 6)
            with B.at(T(.118, .215, 0), R('z', -28)): B.lathe([(.030, -.01), (.030, .035), (.036, .037), (.036, .056), (.028, .062), (0, .063)], mat, 'cap', n=14)
def barrel(B, share='barrel', mat='barrel', seed=0):
    r, h = .29, .87; pr = [(0, .022), (r - .012, .022), (r - .010, 0), (r + .006, .002), (r + .006, .016), (r - .002, .024), (r - .002, .27), (r + .010, .285), (r + .010, .297), (r - .002, .312), (r - .002, .56), (r + .010, .575), (r + .010, .587), (r - .002, .602), (r - .002, h - .024), (r + .006, h - .014), (r + .006, h), (r - .008, h + .001), (r - .010, h - .018), (0, h - .018)]
    if B.lod == 2: pr = [(r, 0), (r, h), (0, h - .01)]
    def dent(P): a = np.arctan2(P[:, 2], P[:, 0]); k = -.035 * np.exp(-((np.abs(a - 1.1)) / .35) ** 2 - ((P[:, 1] - .42) / .13) ** 2) - .025 * np.exp(-((a + 1.9) / .3) ** 2 - ((P[:, 1] - .68) / .12) ** 2); P = P.copy(); P[:, 0] += k * np.cos(a); P[:, 2] += k * np.sin(a); return P
    with B.ctx(share, tag='cargo', share=True):
        B.lathe(pr, mat, 'drum', n=36, deform=dent if B.lod == 0 else None)
        if B.lod == 0:
            with B.at(T(.19, h - .018, 0)): B.lathe([(.035, 0), (.035, .010), (.026, .014), (0, .014)], 'steel', 'bung', n=10)
def bucket(B, seed=0):
    with B.ctx('bucket', tag='cargo', share=True):
        n = 22; B.lathe([(0, .012), (.105, .012), (.107, 0), (.112, .004), (.128, .10), (.131, .104), (.146, .235), (.152, .238), (.152, .247), (.146, .249)], 'zinc', 'out', n=n); 
        if B.lod < 2: B.lathe([(.146, .249), (.142, .235), (.107, .02), (0, .018)], 'zinc', 'in', n=n); t = np.radians(np.linspace(0, 180, 13)); B.tube(np.stack([.148 * np.cos(t), .222 - .02 * np.sin(t) * 0 - .13 * np.sin(t) * .55, .16 * np.sin(t)], -1), .0035, 'steel', 'bail', 5)
def crate(B, sx, sy, sz, seed=0, open_=False, key='crate', mat='wood', tag='cargo'):
    q = B.lod; rg = np.random.default_rng(seed)
    with B.ctx(key, tag=tag), B.at(T(0, sy / 2, 0)):
        if q == 2: B.box(sx, sy, sz, 0, mat, 'c'); return
        n = max(2, int(round(sy / .11))); h = sy / n
        for i in range(n):
            y = -sy / 2 + h * (i + .5)
            for s_ in (1, -1):
                with B.at(T(rg.uniform(-.003, .003), y, s_ * (sz / 2 - .008)), R('z', rg.uniform(-.5, .5))): B.box(sx - .002, h - .008, .016, .003, mat, 'sideZ', 1)
                with B.at(T(s_ * (sx / 2 - .008), y, rg.uniform(-.003, .003))): B.box(.016, h - .008, sz - .034, .003, mat, 'sideX', 1)
        for sx_ in (1, -1):
            for sz_ in (1, -1):
                with B.at(T(sx_ * (sx / 2 - .06), 0, sz_ * (sz / 2 + .008))): B.box(.07, sy, .016, .003, mat, 'batten', 1)
        m = max(3, int(round(sx / .12))); w = sx / m
        for i in range(m):
            if open_ and i % 3 == 1: continue
            with B.at(T(-sx / 2 + w * (i + .5), sy / 2 + .007, 0), R('y', rg.uniform(-.6, .6))): B.box(w - .007, .015, sz + .01, .003, mat, 'top', 1)
        if q == 0:
            for s_ in (1, -1): B.tube(smoothpath([(s_ * (sx / 2 + .012), .02, -.07), (s_ * (sx / 2 + .035), -.02, -.05), (s_ * (sx / 2 + .035), -.02, .05), (s_ * (sx / 2 + .012), .02, .07)], .03, 3), .008, 'rope', 'hnd', 6)
def ammocrate(B, seed=0):
    """olive drab ammunition crate: painted boards, steel bands and corners, hasps, rope beckets"""
    sx, sy, sz = .64, .27, .36
    crate(B, sx, sy, sz, seed, key='ammoc', mat='crate', tag='ammo')
    if B.lod == 2: return
    with B.ctx('ammocs', tag='ammo'):
        for x in (-.17, .17): B.sweep(smoothpath([(x, .002, -sz / 2 - .020), (x, sy + .019, -sz / 2 - .020), (x, sy + .019, sz / 2 + .020), (x, .002, sz / 2 + .020)], .004, 1), rrect(.032, .003, 0), 'steel', 'band', up=(0, 0, 1) if False else (1, 0, 0), twist=0)
        if B.lod == 0:
            for x in (-.09, .09):
                with B.at(T(x, sy - .03, sz / 2 + .019)): B.box(.030, .070, .010, .003, 'steel', 'hasp', 1)
            for sx_ in (1, -1):
                for sz_ in (1, -1):
                    with B.at(T(sx_ * (sx / 2 + .003), sy / 2, sz_ * (sz / 2 + .003))): B.box(.05, sy + .004, .05, .003, 'steel', 'corner', 1)
def sack(B, sx, sy, sz, seed=0, mat='sack', key='sack', lump=.03):
    """filled sack lying down, soft and lumpy with tied ends"""
    n, m = [(26, 18), (12, 8), (7, 6)][B.lod]; u = np.linspace(-1, 1, n); t = np.linspace(0, 2 * np.pi, m + 1); U, A = np.meshgrid(u, t, indexing='ij'); k = np.clip(1 - np.abs(U) ** 3.2, 0, 1) ** .5; k = k * .97 + .03 * (np.abs(U) < .999)
    ca, sa_ = np.cos(A), np.sin(A); se = lambda c: np.sign(c) * np.abs(c) ** .72; P = np.stack([U * sx / 2, se(sa_) * k * sy / 2, se(ca) * k * sz / 2], -1); d = lump * fbm(P * 5 + seed, 3, seed) + .012 * vnoise(np.stack([U * 9, ca * 3, sa_ * 3], -1) + seed, 9) * (1 - k * .6); P += nrm(np.stack([0 * U, sa_, ca], -1)) * d[..., None] * k[..., None]
    P[..., 1] = np.maximum(P[..., 1], -sy / 2 * .82); P[:, -1] = P[:, 0]
    with B.ctx(key, tag='cargo'), B.at(T(0, sy / 2 * .82, 0)): B.grid(P, mat, 's', flip=False)
def rollmat(B, L, r, mat='mat', seed=0, key='roll', straps=2):
    """rolled carpet / bedroll along X: spiral ends"""
    q = B.lod; n = [30, 14, 7][q]; m = [9, 4, 2][q]; t = np.linspace(0, 2 * np.pi, n + 1); x = np.linspace(-L / 2, L / 2, m); X, A = np.meshgrid(x, t, indexing='ij'); rr = r * (1 + .05 * vnoise(np.stack([X * 6, np.cos(A) * 2, np.sin(A) * 2], -1) + seed, 2) + .04 * np.cos(2 * A + seed)) - .012 * np.exp(-(((np.abs(X) - L * .27) / .02) ** 2)); rr[:, -1] = rr[:, 0]
    P = np.stack([X, r * .93 + rr * np.sin(A) * .94, rr * np.cos(A)], -1)
    with B.ctx(key, tag='cargo'):
        B.grid(P, mat, 'o', flip=False)
        if q < 2:
            for s_, i0 in ((1, -1), (-1, 0)): # spiral end
                turns = 4.0; k = 60 if q == 0 else 20; a = np.linspace(0, turns * 2 * np.pi, k); rad = r * (.10 + .86 * a / a[-1]); th = r * .86 / turns
                ring = P[i0]; c = V(s_ * (L / 2 - .010), r * .93, 0); pts = np.concatenate([ring[:-1], [c]]); mm = len(pts) - 1; f = np.array([(j, (j + 1) % mm, mm) for j in range(mm)]); f = f if s_ < 0 else f[:, ::-1]; B.add(pts, np.repeat(V(s_, 0, 0)[None], mm + 1, 0), pts[:, [2, 1]], f, 'void' if q == 0 else mat, 'end', scale=.8)
                if q == 0: path = np.stack([np.full(k, s_ * (L / 2 + .001)), r * .93 + rad * np.sin(a) * .94, rad * np.cos(a)], -1); B.sweep(path, rrect(.013, th * .72, .003, 1), mat, 'spi', up=(1, 0, 0), caps=False, twist=np.pi / 2 * 0)
        for i in range(straps if q < 2 else 0):
            xs = (-1 if i == 0 else 1) * L * .27; a = np.linspace(0, 2 * np.pi, B.seg(18, 8), endpoint=False); B.sweep(np.stack([np.full(len(a), xs), r * .93 + (r * .965) * np.sin(a) * .94, (r * .965) * np.cos(a)], -1), circle(.006, 5), 'rope', 'tie', closed=True)
def folded(B, sx, sz, n, th, mats, seed=0, key='fold'):
    """stack of folded blankets with rounded fold on +Z side"""
    rg = np.random.default_rng(seed); q = B.lod; y = 0
    with B.ctx(key, tag='cargo'):
        for i in range(n):
            t = th * rg.uniform(.85, 1.2); sxx, szz = sx * rg.uniform(.9, 1.02), sz * rg.uniform(.9, 1.02)
            pr = Profile([(-szz / 2, y + t), (szz / 2, y + t), (szz / 2 + t * .1, y + t * .5), (szz / 2, y), (-szz / 2, y)], [0, t * .45, t * .4, t * .45, 0], 4); k = 22 if q == 0 else 8; s = np.linspace(0, pr.len, k); p = pr(s); m = 14 if q == 0 else 4; x = np.linspace(-sxx / 2, sxx / 2, m); P = np.zeros((m, k, 3)); P[..., 0] = x[:, None]; P[..., 2] = p[None, :, 0]; P[..., 1] = p[None, :, 1]
            w = .010 * vnoise(P * np.array([5, 3, 6]) + seed + i * 9, 1) + .004 * vnoise(P * 19 + seed + i, 2); P[..., 1] += w * (1 if i == n - 1 else .5); P[..., 2] += .008 * vnoise(P * np.array([7, 2, 2]) + i, 5); P[..., 0] += .010 * vnoise(P * np.array([1, 9, 6]) + i * 3, 6)
            mt = mats[i % len(mats)]
            with B.at(R('y', rg.uniform(-3, 3))):
                B.grid(P, mt, 'b', flip=True)
                if q < 2: # layered ends
                    for s_ in (1, -1): e = P[-1 if s_ > 0 else 0]; c = e.mean(0) - V(s_ * .006, 0, 0); pts = np.concatenate([e, [c]]); f = np.array([(j, j + 1, k) for j in range(k - 1)] + [(k - 1, 0, k)]); f = f if s_ < 0 else f[:, ::-1]; B.add(pts, np.repeat(V(s_, 0, 0)[None], k + 1, 0), pts[:, [2, 1]], f, mt, 'e')
            y += t * .93
    return y
def rope_net(B, h, x0, x1, z0, z1, pitch=.14, r=.0045, key='net', seed=0):
    """knotted net laid over a height field h(x,z)"""
    if B.lod: return
    with B.ctx(key, tag='cargo', uv=.6):
        for fam in (0, 1):
            L = (x1 - x0) + (z1 - z0); n = int(L / pitch)
            for i in range(1, n):
                o = i * pitch; pts = []
                for t in np.linspace(0, 1, 60):
                    x = x0 + (x1 - x0) * t; z = (z0 + o - (x - x0)) if fam == 0 else (z1 - o + (x - x0))
                    if z0 <= z <= z1: pts.append((x + .012 * np.sin(z * 21 + i), z + .010 * np.sin(x * 23 + i)))
                if len(pts) < 3: continue
                p = np.array(pts); p = p[:: 2]; B.tube(np.stack([p[:, 0], h(p[:, 0], p[:, 1]) + r * .9, p[:, 1]], -1), r, 'rope', 'cord', 4, caps=False)

def height_of(B, x0, x1, z0, z1, h=.02, extra=None, floor=0.2):
    """top surface of everything built so far (embree rays straight down)"""
    from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
    ps = [p for p in B.parts if p['mat'] not in (MID['rope'],) and p['P'][:, 0].max() > x0 and p['P'][:, 0].min() < x1 and p['P'][:, 2].max() > z0 and p['P'][:, 2].min() < z1]; P = np.concatenate([p['P'] for p in ps]); o = np.cumsum([0] + [len(p['P']) for p in ps[:-1]]); F = np.concatenate([p['F'] + k for p, k in zip(ps, o)])
    sc = rtcs.EmbreeScene(); TriangleMesh(sc, P.astype(np.float32), F.astype(np.int32)); gx = np.arange(x0, x1 + h, h); gz = np.arange(z0, z1 + h, h); X, Z = np.meshgrid(gx, gz, indexing='ij'); O = np.stack([X.ravel(), np.full(X.size, 5.0), Z.ravel()], -1).astype(np.float32); D = np.tile(np.array([[0, -1, 0]], np.float32), (len(O), 1)); d = sc.run(O, D, query='DISTANCE'); H = np.where(d > 4.95, floor, 5 - d).reshape(X.shape)
    if extra is not None: H = np.maximum(H, extra(X, Z))
    from scipy.ndimage import grey_closing, gaussian_filter
    H = np.maximum(grey_closing(H, 5), H); H = np.maximum(gaussian_filter(H, .9), H); return gx, gz, H
_pbd = None
def pbd():
    """position based cloth over a height field"""
    global _pbd
    if _pbd: return _pbd
    from numba import njit
    @njit(cache=True, fastmath=True)
    def run(P, nx, nz, lx, lz, H, gx0, gz0, gh, steps, iters, bend, fric, thick, wind):
        n = nx * nz; V_ = np.zeros_like(P); dt = 1 / 120.0; hx, hz = H.shape
        for st in range(steps):
            Q = P.copy()
            for i in range(n): V_[i, 1] -= 9.81 * dt; V_[i, 0] += wind[0] * dt; V_[i, 2] += wind[1] * dt; V_[i] *= .985; P[i] += V_[i] * dt
            for it in range(iters):
                for i in range(nx):
                    for j in range(nz):
                        a = i * nz + j
                        for k in range(6):
                            if k == 0: di, dj, L, w = 1, 0, lx, 1.0
                            elif k == 1: di, dj, L, w = 0, 1, lz, 1.0
                            elif k == 2: di, dj, L, w = 1, 1, (lx * lx + lz * lz) ** .5, .35
                            elif k == 3: di, dj, L, w = 1, -1, (lx * lx + lz * lz) ** .5, .35
                            elif k == 4: di, dj, L, w = 2, 0, 2 * lx, bend
                            else: di, dj, L, w = 0, 2, 2 * lz, bend
                            i2, j2 = i + di, j + dj
                            if i2 >= nx or j2 >= nz or j2 < 0: continue
                            b = i2 * nz + j2; dx = P[b, 0] - P[a, 0]; dy = P[b, 1] - P[a, 1]; dz = P[b, 2] - P[a, 2]; l = (dx * dx + dy * dy + dz * dz) ** .5 + 1e-9; c = (l - L) / l * .5 * w; P[a, 0] += dx * c; P[a, 1] += dy * c; P[a, 2] += dz * c; P[b, 0] -= dx * c; P[b, 1] -= dy * c; P[b, 2] -= dz * c
                for a in range(n):
                    u = (P[a, 0] - gx0) / gh; v = (P[a, 2] - gz0) / gh; i = int(u); j = int(v)
                    if u < 0 or v < 0 or i >= hx - 1 or j >= hz - 1: continue
                    fu, fv = u - i, v - j; h00, h10, h01, h11 = H[i, j], H[i + 1, j], H[i, j + 1], H[i + 1, j + 1]; h = (h00 * (1 - fu) + h10 * fu) * (1 - fv) + (h01 * (1 - fu) + h11 * fu) * fv; d = h + thick - P[a, 1]
                    if d > 0:
                        gx = ((h10 - h00) * (1 - fv) + (h11 - h01) * fv) / gh; gz = ((h01 - h00) * (1 - fu) + (h11 - h10) * fu) / gh; s2 = 1 + gx * gx + gz * gz; k = min(d / s2, .02); P[a, 0] -= gx * k; P[a, 1] += k if s2 > 3 else d; P[a, 2] -= gz * k; P[a, 0] += (Q[a, 0] - P[a, 0]) * fric; P[a, 2] += (Q[a, 2] - P[a, 2]) * fric
            V_ = (P - Q) / dt
            for i in range(n):
                sp = (V_[i, 0] ** 2 + V_[i, 1] ** 2 + V_[i, 2] ** 2) ** .5
                if sp > 3: V_[i] *= 3 / sp
        return P
    _pbd = run; return run
def cloth(B, sx, sz, M, colliders, mat='tarp', key='tarp', res=(46, 40), frames=55, thick=.006, seed=1, stiff=6.0, tag='cargo', pins=None, twosided=False, mass=.35, wind=(0, 0), wall=None):
    """a sheet of sx * sz thrown at transform M over the load. colliders = (gx, gz, H)"""
    import hashlib, os, tempfile; work = os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'trk'); os.makedirs(work, exist_ok=True)
    nx, nz = res; gx, gz, H = colliders; fn = f'{work}/pbd_{hashlib.md5(repr((sx, sz, M.round(4).tolist(), res, seed, stiff, wind, float(H.sum()))).encode()).hexdigest()}.npy'
    if os.path.exists(fn): G = np.load(fn)
    else:
        g = np.stack(np.meshgrid(np.linspace(-sx / 2, sx / 2, nx), np.linspace(-sz / 2, sz / 2, nz), indexing='ij'), -1).reshape(-1, 2); P = np.stack([g[:, 0], .025 * vnoise(np.stack([g[:, 0] * 5, g[:, 1] * 5, 0 * g[:, 0]], -1), seed), g[:, 1]], -1); P = xf(M @ R('y', 4 * np.sin(seed * 3.3)), P); P *= 1.0
        P = P.copy(); P = pbd()(P, nx, nz, sx / (nx - 1), sz / (nz - 1), H, gx[0], gz[0], gx[1] - gx[0], 420, 14, .06 * min(stiff, 3) / 3 + .01, .5, .009, np.array(wind, float)); G = P.reshape(nx, nz, 3); np.save(fn, G)
    if wall: # keep the hanging part outside the panel it hangs over
        s_, ytop, fx = wall; G = G.copy(); X_ = G[..., 0] * s_; lim = fx(G[..., 1], G[..., 2]); m_ = (G[..., 1] < ytop) & (X_ > lim - .07); G[..., 0] = np.where(m_, s_ * np.maximum(X_, lim + .004 * np.abs(vnoise(G * 9, 3))), G[..., 0])
    st = [1, 3, 6][B.lod]
    ix = np.unique(np.r_[np.arange(0, nx, st), nx - 1]); iz = np.unique(np.r_[np.arange(0, nz, st), nz - 1]); G2 = G[np.ix_(ix, iz)]; uv = np.stack(np.meshgrid(np.linspace(0, sx, nx)[ix], np.linspace(0, sz, nz)[iz], indexing='ij'), -1); ed = np.minimum(np.minimum(uv[..., 0], sx - uv[..., 0]), np.minimum(uv[..., 1], sz - uv[..., 1]))
    with B.ctx(key, tag=tag): B.grid(G2, mat, 'top', flip=True, uv=uv, edge=ed)
    return G
def mesh_of(B, i0): # collider from parts emitted since index i0 (world space)
    ps = B.parts[i0:]; out = []
    for p in ps: out.append((p['P'], p['F']))
    if not out: return []
    P = np.concatenate([a for a, _ in out]); o = np.cumsum([0] + [len(a) for a, _ in out[:-1]]); return [(P, np.concatenate([f + k for (_, f), k in zip(out, o)]))]
