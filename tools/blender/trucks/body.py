"""Pressed-steel bodywork generator. A design dict D describes sections and stations; see designs.py."""
from kit import *

class Body:
    def __init__(b, B, D):
        b.B = B; b.D = D; b.rg = np.random.default_rng(D['seed']); pr = Profile(D['side'], D['sider'], 6); yy = np.linspace(pr.p[0, 1], pr.p[-1, 1], 400); b._y = yy; b._x = np.interp(yy, pr.p[:, 1], pr.p[:, 0]); b.dents = []; b.flares = []; b.zF = D['front']; b.lines = D.get('lines', [])
        for k in range(D.get('ndents', 26)): # random knocks: position on side / top, radius, depth
            sd = b.rg.choice([-1, 1]); b.dents.append((V(sd * D['half'], b.rg.uniform(D['sill'], D['belt'] - .05), b.rg.uniform(D['rear'] + .05, D['front'] - .05)), b.rg.uniform(.05, .22), b.rg.uniform(.004, .015) * (1.5 if b.rg.random() < .2 else 1)))
        for c, r, d in D.get('dents', []): b.dents.append((V(*c), r, d))
        b.C = np.array([d[0] for d in b.dents]); b.Rr = np.array([d[1] for d in b.dents]); b.Dp = np.array([d[2] for d in b.dents])
    # ---- displacement common to all outer panels
    def X(b, y): return np.interp(y, b._y, b._x)
    def plan(b, z): # barrel shape + nose taper
        D = b.D; t = np.clip((z - D.get('taperz', D['front'] - .9)) / (D['front'] - D.get('taperz', D['front'] - .9)), 0, 1.2); tr = np.clip((D['rear'] + .7 - z) / .7, 0, 1.2); return -D.get('taper', .05) * t ** 2.2 - .012 * tr ** 2
    def flare(b, y, z):
        o = 0 * (y + z)
        for zc, yc, ra, h, w in b.flares: d = np.hypot(z - zc, y - yc) - ra + .035; o = o + h * np.exp(-np.maximum(d, 0) / (w * 1.35)) * sstep(-.10, .06, y - yc + ra * .9)
        for y0, w, h in b.lines: o = o + h * np.exp(-((y - y0) / w) ** 2)
        return o
    def side(b, y, z): return b.X(y) + b.plan(z) + b.flare(y, z)
    def dent(b, P):
        """move points inward (towards the truck's middle) with irregular smooth dents + slight panel waviness"""
        P = np.asarray(P, float); q = P + .035 * np.stack([vnoise(P * 7 + 3, 1), vnoise(P * 7 + 9, 2), vnoise(P * 7 + 21, 3)], -1); d = np.zeros(len(P))
        for c, r, dp in zip(b.C, b.Rr, b.Dp): e = ((q - c) ** 2).sum(1) / (r * r); m = e < 6; d[m] += dp * np.exp(-e[m] * 1.4) * (1 - .35 * e[m] * np.exp(-e[m]))
        d += .0022 * vnoise(P * np.array([4, 5, 3]), 4) + .0010 * vnoise(P * 13, 5); c = V(0, .9, 0); dirn = P - V(0, b.D['belt'] - .25, 0); dirn[:, 2] *= .12; return P - nrm(dirn) * d[:, None]
    def sideF(b, s=1, off=0.0): return lambda z, y: b.dent(np.stack([s * (b.side(y, z) - off), y, z], -1))
    def both(b): return (1, -1)

    # ---- panels ----------------------------------------------------------------------------------------------------------
    def arch(b, z, y, r): return disc(z, y, r, 14)
    def fender(b, s, zA, top, hx, rF, archr, z1=None, zr=None, mat='paintA'):
        """front wing: side rolls over into the top. top(z) = height of the wing top, hx(z) = hood shut line x"""
        B, D = b.B, b.D; z1 = z1 or D['front'] - D['nose'] ; ys = D['sill']; yref = D['belt']; g = .003; L0_ = yref - rF - ys; La = rF * np.pi / 2; W = 1.0
        def f(z, t): # t: 0..L0 side, L0..L0+La roll, beyond = inward along the top
            tp = top(z); k = (tp - rF - ys) / L0_; y = ys + np.clip(t, None, L0_) * k; x0 = b.side(ys + np.clip(t, None, L0_), z) ; a = np.clip((t - L0_) / rF, 0, np.pi / 2); xt = b.side(yref - rF + 0 * t, z); inn = np.maximum(t - L0_ - La, 0)
            x = np.where(t <= L0_, x0, xt - rF + rF * np.cos(a) - inn); yy = np.where(t <= L0_, y, tp - rF + rF * np.sin(a) + D.get('ftop', .03) * (1 - np.exp(-inn / .18))); return b.dent(np.stack([s * x, yy, z], -1))
        rn, bow, lean = D['nose'], D['bow'], D['lean']; zn = lambda y: D['front'] - lean * (y - ys) / .6 - bow - rn - g # where the wrapped nose panel ends
        def tof(z, y=yref - .02): # front edge over the corner: follow the plan radius of the nose
            xs = b.side(np.array(y), np.array(D['front'] - rn)); out = []
            for an in np.radians([78, 60, 42, 24, 8, 0]):
                x = xs - rn + rn * np.sin(an); zz = zn(y) + rn * np.cos(an); d = xs - rF - x; t = L0_ + rF * np.arccos(np.clip((x - (xs - rF)) / rF, 0, 1)) if d < 0 else L0_ + La + d; out.append((zz, float(t)))
            return out
        corner = tof(0); zt, tt = corner[-1]; tin_ = lambda z: L0_ + La + (b.side(yref - rF, z) - rF - hx(z) - g); zs = np.linspace(zA + g, zt - .005, 14); tin = [float(tin_(z)) for z in zs]; tm = tin[-1]; corner = [c for c in corner if c[1] < tm - .004]
        pts = [(zA + g, 0.0), (zn(ys + D.get('valance', .10)), D.get('valance', .10)), (zn(yref - rF), L0_)] + corner + [(zt - .005 + (bow * .25 if tm > tt else 0), max(tm, corner[-1][1] + .002 if corner else tm))] + [(z, t) for z, t in zip(zs[::-1][1:], tin[::-1][1:])]; ar = b.arch(D['zf'], D['archy'] - ys, archr).union(sg.box(D['zf'] - archr * D.get('archbox', .97), -.5, D['zf'] + archr * D.get('archbox', .97), D['archy'] - ys))
        reg = rounded(poly(pts).difference(ar), .008); B.panel(f, reg, lambda u, v: (s, .3, 0), mat, 'fender', hu=.055, hv=.045, flange=.022)
        b.liner(s, D['zf'], archr, D['archy'], x1=b.X(.8) - .012, w=.44)
    def liner(b, s, zc, r, yc, x1, w=.40):
        B = b.B; n = B.seg(18, 7); a = np.radians(np.linspace(-14, 194, n)); xs = np.array([x1, x1 - .04, x1 - w]) if B.lod < 2 else np.array([x1, x1 - w]); P = np.zeros((n, len(xs), 3)); P[..., 0] = s * xs[None]; rr = r + .018; P[..., 1] = yc + rr * np.sin(a)[:, None]; P[..., 2] = zc + rr * np.cos(a)[:, None]
        with B.ctx('well', tag='body', uv=.5): B.grid(P, 'steel', 'well', flip=s > 0)
    def arch_flare(b, s, zc, r, yc, h=.05, t=.03, mat='plastic', a0=-8, a1=188):
        """separate bolt-on flare following the body side"""
        B = b.B; a = np.radians(np.linspace(a0, a1, B.seg(26, 9))); y = yc + (r + .012) * np.sin(a); z = zc + (r + .012) * np.cos(a); x = b.side(y, z); P = np.stack([s * (x + h * .35), y, z], -1); sec = section([(-h * .55, -t * .5), (h * .5, -t * .9), (h * .62, -t * .5), (h * .3, t * .5), (-h * .55, t * .9)], True, 55)
        n = nrm(np.stack([0 * y, np.sin(a), np.cos(a)], -1)); X_ = np.tile(V(s, 0, 0), (len(a), 1)); sp, sn, sl, _ = sec; G = P[:, None] + X_[:, None] * sp[None, :, :1] + n[:, None] * sp[None, :, 1:]
        with B.ctx('flare', uv=.9): B.grid(G, mat, 'fl', flip=s < 0, edge=np.full(G.shape[:2], .01))
    def nose(b, reg, top, bow=.05, lean=.02, mat='paintA', zoff=0.0, key='nose', cut=None, **k):
        """front face wrapped round both corners. region in (s, y): s = 0 centre, +-S at the wing shut line"""
        D = b.D; f = b.noseF(bow, lean, zoff); b.B.panel(f, reg, lambda u, v: (np.clip(u, -.6, .6), 0, 1), mat, key, hu=k.pop('hu', .05), hv=k.pop('hv', .04), **k); return f
    def noseF(b, bow, lean, zoff=0.0):
        D = b.D; rn = D['nose']
        def f(s, y):
            a = np.abs(s); xs = b.side(y, np.full_like(y, D['front'] - rn)) ; flat = xs - rn; Sf = D['half'] - D.get('taper', .05) * .5 - rn; La = rn * np.pi / 2
            t = np.clip(a / Sf, 0, 1); ang = np.clip((a - Sf) / rn, 0, np.pi / 2); back = np.maximum(a - Sf - La, 0); x = np.where(a < Sf, flat * t, flat + rn * np.sin(ang)); z0 = D['front'] - lean * (y - D['sill']) / .6 + zoff; z = np.where(a < Sf, z0 - bow * t ** 2.4, z0 - bow - rn * (1 - np.cos(ang)) - back); return b.dent(np.stack([np.sign(s) * x, y, z], -1))
        return f
    def noseS(b): D = b.D; rn = D['nose']; return D['half'] - D.get('taper', .05) * .5 - rn + rn * np.pi / 2 - .003 # extent to the shut line
    def noseM(b, f, _, s, y): # placement frame on the nose surface (local +Z = outward)
        e = 1e-3; q = lambda a, c: f(np.array([a]), np.array([c]))[0]; p = q(s, y); du = nrm(q(s + e, y) - q(s - e, y)); dv = nrm(q(s, y + e) - q(s, y - e)); n = nrm(np.cross(du, dv)); m = np.eye(4); m[:3, 0] = du; m[:3, 1] = np.cross(n, du); m[:3, 2] = n; m[:3, 3] = p; return m
    def hood(b, z0, z1, hx, yH, crown=.03, features=None, mat='paintA', nr=.018, bow=.05, key='hood', tag='hood'):
        """opens on rear hinges: bone 'hood'"""
        B, D = b.B, b.D; B.addbone('hood', 'body', (0, yH(z0), z0))
        def f(x, z):
            e = np.clip(np.abs(x) / hx(z), 0, 1); y = yH(z) + crown * (1 - e ** 2.4); 
            if features: y = y + features(x, z)
            fr = np.clip((z - (z1 - .10)) / .10, 0, 1); y = y - .022 * fr ** 2.5; return b.dent(np.stack([x, y, z], -1))
        n = 12; zs = np.linspace(z0, z1, n); xs = np.linspace(-1, 1, 9); w1 = hx(z1); pts = [(-hx(z), z) for z in zs[:-1]] + [(x * w1, z1 - bow * abs(x) ** 2.4 * 1.0) for x in xs] + [(hx(z), z) for z in zs[::-1][1:]]
        with B.ctx('hood', 'hood', tag):
            reg = rounded(poly(pts), .025); B.panel(f, reg, (0, 1, 0), mat, 'skin', hu=.055, hv=.07, r=nr * .55, flange=.02)
            if B.lod == 0: # inner frame
                inn = reg.buffer(-.03); h = inn
                for cx, cz, rw, rl in ((-.28, .5, .17, .30), (.28, .5, .17, .30)): h = h.difference(rect(cx - rw, z0 + (z1 - z0) * cz - rl, cx + rw, z0 + (z1 - z0) * cz + rl, .05))
                B.panel(f, h, (0, -1, 0), mat, 'frame', hu=.12, hv=.12, r=.004, flange=.012, offset=.022, scale=.4)
            return f

    # ---- doors -------------------------------------------------------------------------------------------------------------
    def door(b, name, s, outline, window, hinge_z, glasspane, card='vinyl', mat='paintA', handle=None, vent=None, tag='door', torn=False, crank=True, upper=None, mirror=False):
        B, D = b.B, b.D; g = .0030; bone = name; yh = D['belt'] - .3; B.addbone(bone, 'body', (s * (float(b.side(np.array(yh), np.array(hinge_z))) - .02), yh, hinge_z)); f = b.sideF(s)
        reg = outline.buffer(-g).difference(window); 
        with B.ctx(name, bone, tag):
            if upper: # two-tone: skin split at the moulding line, invisible seam (no rolled edge there is fine: colour handled by mat zone)
                pass
            B.panel(f, reg, (s, 0, 0), mat, 'skin', hu=.06, hv=.045, r=.006, flange=.03)
            below = reg.intersection(sg.box(-9, -9, 9, D['belt'] - .015)); inner = rounded(below.buffer(-.012), .02)
            if B.lod < 2: B.panel(f, inner, (-s, 0, 0), card, 'card', hu=.09, hv=.07, r=.006, flange=.022, offset=.052, scale=.6)
            fr = outline.buffer(-.012).intersection(sg.box(-9, D['belt'] - .03, 9, 9)).difference(window.buffer(.004))
            if B.lod < 2: B.panel(f, fr, (-s, 0, 0), mat, 'frame', hu=.12, hv=.08, r=.004, flange=0, offset=.030, scale=.5)
            wb = window.bounds; zc = (outline.bounds[0] + outline.bounds[2]) / 2
            if B.lod == 0:
                # rubber seal round the window
                c = resample(np.array(window.buffer(-.004).exterior.coords), .035); p = f(c[:, 0], c[:, 1]); p[:, 0] -= s * .004; B.sweep(p, circle(.0055, 6), 'rubber', 'seal', closed=True, up=(s, 0, 0))
            # outside handle
            hz, hy = handle or (outline.bounds[0] + .10, D['belt'] - .12)
            with B.at(T(*f(np.array([hz]), np.array([hy]))[0])):
                if D.get('handle', 'pull') == 'pull':
                    if B.lod < 2: B.sweep(smoothpath([(0, 0, -.065), (s * .034, 0, -.055), (s * .034, 0, .055), (0, 0, .065)], .02, 3), rrect(.012, .02, .004, 1), 'chrome', 'handle', up=(0, 1, 0))
                    if B.lod == 0:
                        for dz in (-.067, .067):
                            with B.at(T(0, 0, dz), R('z', -90 * s)): B.lathe([(.017, 0), (.017, .005), (0, .007)], 'chrome', 'esc', n=10)
                else:
                    if B.lod < 2:
                        with B.at(R('y', 90 * s)): B.lathe([(0, 0)], 'chrome') if False else None
                        B.sweep([(s * .004, 0, .05), (s * .010, 0, .0), (s * .012, 0, -.08)], rrect(.012, .03, .004, 1), 'plastic', 'flap', up=(0, 1, 0))
                if B.lod == 0:
                    with B.at(T(s * .001, -.055, -.02), R('z', -90 * s)): B.lathe([(.011, 0), (.011, .003), (.0, .004)], 'chrome', 'lock', n=10)
            if B.lod == 0: # hinges
                for hy2 in (outline.bounds[1] + .14, D['belt'] - .10):
                    p = f(np.array([hinge_z - .005]), np.array([hy2]))[0]
                    with B.at(T(p[0] + s * .006, hy2, hinge_z)): B.lathe([(0, -.035), (.009, -.035), (.009, .035), (0, .035)], 'paintA', 'hinge', n=8)
                # card furniture
                xi = lambda z, y: s * (float(b.side(np.array(y), np.array(z))) - .066)
                with B.at(T(xi(zc, D['belt'] - .22) - s * .025, D['belt'] - .22, zc - .02)): B.box(.05, .035, .30, .014, card, 'arm', 2)
                if crank:
                    with B.at(T(xi(zc + .12, D['belt'] - .30), D['belt'] - .30, zc + .13), R('z', 90 * s)): B.lathe([(.022, 0), (.02, .012), (0, .014)], 'chrome', 'crk', n=10); B.sweep([(0, .012, 0), (.03, .016, -.045), (.05, .018, -.09)], rrect(.012, .006, .002, 1), 'chrome', 'crk2'); 
                B.sweep(smoothpath([(xi(zc - .1, D['belt'] - .12), D['belt'] - .12, zc - .20), (xi(zc, D['belt'] - .12) - s * .03, D['belt'] - .12, zc - .17), (xi(zc, D['belt'] - .12) - s * .03, D['belt'] - .12, zc - .11), (xi(zc, D['belt'] - .12), D['belt'] - .12, zc - .08)], .012, 2), rrect(.014, .008, .003, 1), 'chrome', 'lever')
                if torn: b.torn(s, xi, zc, D['belt'] - .42)
        # glass
        gw = window.buffer(.006)
        if vent and B.lod < 2: # quarter light bar
            with B.ctx(name + 'v', bone, tag): p = np.array([(vent[0], window.bounds[1] - .01), (vent[1], window.bounds[3] + .01)]); q = f(p[:, 0], p[:, 1]); q[:, 0] -= s * .018; B.sweep(q, rrect(.018, .022, .004, 1), 'chrome', 'bar', up=(0, 0, 1), caps=False)
        if glasspane: B.glass.append(dict(kind='pane', name=glasspane[0], style=glasspane[1], f=b.sideF(s, .016), reg=gw, out=(s, 0, 0), bone=B.bi(bone), M=B.M.copy(), drop=glasspane[2] if len(glasspane) > 2 else 0))
    def torn(b, s, xi, z, y): pass
    def mirrorarm(b, s, z, y, M=None, style='arm', L=.20):
        B = b.B; bone = B.bone
        with B.ctx('mirror', tag='body'):
            x = float(b.side(np.array(y), np.array(z))); a = V(s * x, y, z); h = V(s * (x + L), y + .13, z + .06)
            if B.lod < 2:
                B.tube(smoothpath([a, a + V(s * .06, -.01, .02), V(s * (x + L), y - .02, z + .05), V(s * (x + L), y + .26, z + .05), V(s * (x + .02), y + .30, z - .02)], .04, 3), .007, 'steel', 'arm', 6) if style == 'loop' else B.tube(smoothpath([a, a + V(s * .07, .02, .02), h + V(-s * .03, 0, .0)], .05, 3), .009, 'steel', 'arm', 6)
            with B.at(T(*h), R('y', -s * 12), R('x', 3)): B.box(.155 if style != 'round' else .13, .22 if style != 'round' else .13, .035, .016 if style != 'round' else .03, 'plastic' if style != 'chrome' else 'chrome', 'hd', 2)
            if B.lod < 2:
                with B.at(T(*h), R('y', -s * 12), R('x', 3), T(0, 0, -.0185)): w, hh = (.135, .20) if style != 'round' else (.11, .11); B.panel(lambda u, v: np.stack([u, v, 0 * u], -1), rect(-w / 2, -hh / 2, w / 2, hh / 2, .012), (0, 0, -1), 'reflector', 'gl', .1, .1, .001, 0)

    # ---- cab shell ------------------------------------------------------------------------------------------------------------
    def backwall(b, zC, rc, zdoor, y0, y1, holes=(), mat='paintA', liner='liner', qholes=(), bow=.0):
        """B/C pillar + cab back in one wrap. region (s, y): 0 = centre; corner starts at Sf"""
        B, D = b.B, b.D; Sf = D['half'] - rc; La = rc * np.pi / 2; end = Sf + La + (zdoor - zC - rc)
        def f(s, y):
            a = np.abs(s); xs = b.side(y, np.full_like(y, zC + rc)); fl = xs - rc; t = np.clip(a / Sf, 0, 1); ang = np.clip((a - Sf) / rc, 0, np.pi / 2); fw = np.maximum(a - Sf - La, 0); x = np.where(a < Sf, fl * t, fl + rc * np.sin(ang)); x = np.where(fw > 0, b.side(y, zC + rc + fw), x); z = np.where(a < Sf, zC - bow * (1 - t ** 2), zC + rc * (1 - np.cos(ang)) + fw); return b.dent(np.stack([np.sign(s) * x, y, z], -1))
        reg = rect(-end + .0045, y0, end - .0045, y1, .004)
        for h in holes: reg = reg.difference(h)
        toS = lambda z: Sf + La + (z - zC - rc)
        for h in qholes: reg = reg.difference(h(toS)).difference(sa.scale(h(toS), -1, 1, origin=(0, 0)))
        out = lambda u, v: (np.sign(u) if abs(u) > Sf + La * .5 else 0, 0, -1 if abs(u) < Sf + La * .5 else 0)
        B.panel(f, reg, out, mat, 'back', hu=.06, hv=.05, flange=.028)
        if B.lod < 2: B.panel(f, reg.buffer(-.012), lambda u, v: -np.array(out(u, v), float), liner, 'backin', hu=.10, hv=.09, r=.003, flange=0, offset=.045, scale=.5)
        return f, toS
    def windscreen(b, yb, zb, yt, zt, bowb=.10, bowt=.06, inset=.0, frame=.045, split=False, mat='paintA', rake=None, style=0, low=.03):
        B, D = b.B, b.D; hw = lambda y: b.X(y) - .020 - inset; L = np.hypot(yt - yb, zt - zb)
        def f(x, t): # x: metres at the base
            v = t / L; y = yb + (yt - yb) * v; k = np.clip(x / hw(np.full_like(x, yb)), -1.05, 1.05); z = zb + (zt - zb) * v - (bowb + (bowt - bowb) * v) * np.abs(k) ** 2.2; return np.stack([k * hw(y), y - .012 * v * np.abs(k) ** 2, z], -1)
        W = hw(yb); full = rect(-W, 0, W, L, .012); fr = frame; panes = [rect(-W + fr * 1.15, fr + low, W - fr * 1.15, L - fr * 1.05, .055)] if not split else [rect(-W + fr * 1.15, fr + low, -.022, L - fr * 1.05, .035), rect(.022, fr + low, W - fr * 1.15, L - fr * 1.05, .035)]
        reg = full
        for p in panes: reg = reg.difference(p)
        out = (0, .3, 1); B.panel(f, reg, out, mat, 'wsframe', hu=.09, hv=.05, r=.006, flange=.022)
        if B.lod < 2: B.panel(f, reg.buffer(-.004), (0, -.3, -1), 'liner', 'wsin', hu=.14, hv=.1, r=.003, flange=0, offset=.040, scale=.4)
        for i, p in enumerate(panes):
            if B.lod < 2: c = resample(np.array(p.buffer(-.002).exterior.coords), .05 * B.q); q = f(c[:, 0], c[:, 1]); B.sweep(q, rrect(.015, .013, .005, 1), 'rubber', 'seal', closed=True, up=(0, .3, 1))
            B.glass.append(dict(kind='pane', name='ws' + (['A', 'B'][i] if split else ''), style=style, f=lambda u, v: f(u, v) - np.array([0, .004, .010]), reg=p.buffer(.004), out=out, bone=0, M=B.M.copy(), drop=0))
        # A pillars
        for s in (1, -1):
            t = np.linspace(-.02, 1.0, B.seg(8, 2)); y = yb + (yt - yb) * t; x = b.X(y) - .024; z = zb + (zt - zb) * t - (bowb + (bowt - bowb) * t) - .012; P = np.stack([s * x, y, z], -1); B.sweep(P, rrect(.050, .056, .020, 3) if B.lod < 2 else rrect(.05, .056, 0), mat, 'pillar', up=(0, .2, 1), caps=False, edge=.02)
        b.ws = (f, W, L); return f, W, L
    def wipers(b, n=2, park=1):
        B = b.B; f, W, L = b.ws
        if B.lod: return
        with B.ctx('wiper', tag='body'):
            for i in range(n):
                x0 = [-W * .10, W * .55][i] if n == 2 else 0; q = lambda x, t, o: f(np.array([x]), np.array([t]))[0] + V(0, .35, .9) * o; piv = q(x0, .012, .004); tip = q(x0 - W * .42, .16, .022); B.sweep(np.stack([piv, q(x0 - W * .2, .085, .034), tip]), rrect(.010, .006, .002, 1), 'plastic', 'arm', up=(0, .4, 1)); a, c = q(x0 - W * .75, .085, .010), q(x0 - W * .10, .22, .010)
                B.sweep(np.stack([a, q(x0 - W * .42, .15, .012), c]), rrect(.006, .014, .001, 1), 'rubber', 'blade', up=(0, .4, 1))
                with B.at(T(*piv)): B.lathe([(.013, -.01), (.013, .010), (.008, .016), (0, .017)], 'plastic', 'piv', n=10)
    def roof(b, z0, z1, yG, crown=.055, over=.02, mat='paintA', gutter=True, ribs=0, front_drop=.02, rcorner=.10, p=2.6):
        """z0 front, z1 back; yG gutter height"""
        B, D = b.B, b.D; hw = b.X(yG) + over; zc, hl = (z0 + z1) / 2, abs(z0 - z1) / 2
        def f(x, z):
            u = np.clip(np.abs(x) / hw, 0, 1); w = np.clip(np.abs(z - zc) / hl, 0, 1); y = yG + crown * (1 - u ** p) ** .75 * (1 - w ** 3.5) ** .7 + .012 * (1 - u ** 2) - front_drop * np.clip((z - zc) / hl, 0, 1) ** 3
            if ribs: y = y + .007 * sum(np.exp(-((x - hw * .62 * k) / .018) ** 2) for k in np.linspace(-1, 1, ribs)) * sstep(1, .8, w)
            return b.dent(np.stack([x, y, z], -1))
        reg = rect(-hw, z1, hw, z0, rcorner)
        with B.ctx('roof'):
            B.panel(f, reg, (0, 1, 0), mat, 'skin', hu=.055, hv=.07, r=.010, flange=.030)
            if B.lod < 2: B.panel(f, reg.buffer(-.03), (0, -1, 0), 'liner', 'head', hu=.14, hv=.14, r=.002, flange=0, offset=.040, scale=.45)
            if gutter and B.lod < 2:
                c = np.array(rect(-hw - .004, z1 - .004, hw + .004, z0 - .03, rcorner).exterior.coords); c = resample(c, .06 * B.q); q = f(np.clip(c[:, 0], -hw, hw), np.clip(c[:, 1], min(z0, z1), max(z0, z1))); q[:, 0] = c[:, 0]; q[:, 2] = c[:, 1]; q[:, 1] = yG - .012 - front_drop * np.clip((c[:, 1] - zc) / hl, 0, 1) ** 3; B.sweep(q, section([(-.010, -.006), (.012, -.006), (.017, .012), (.014, .012), (.009, -.001), (-.010, .003)], True, 40), mat, 'gutter', closed=True, edge=.004)
        b.rooff = f; return f
    def rocker(b, z0, z1, y0, y1, mat='paintA'):
        B = b.B
        for s in b.both():
            f = b.sideF(s, .002); B.panel(f, rect(z1, y0, z0, y1, .006), (s, 0, 0), mat, 'rocker', hu=.09, hv=.04)
        # floor pan
        with B.ctx('floor', tag='chassis', uv=.45):
            x = b.X(y0) - .03; g = np.linspace(-x, x, 5 if B.lod < 2 else 2); zz = np.linspace(z1, z0, 4 if B.lod < 2 else 2); P = np.stack(np.meshgrid(g, zz, indexing='ij'), -1); F = np.stack([P[..., 0], np.full(P.shape[:2], y0 + .02), P[..., 1]], -1); B.grid(F, 'steel', 'under', flip=False)

    # ---- pickup bed --------------------------------------------------------------------------------------------------------------
    def bed(b, z0, z1, y0, yfl, y1, archr, tail='pressed', mat='paintA', rail=True, inmat='paintA', holes=None, lampY=.30, posts=True):
        B, D = b.B, b.D; zr = D['zr']; ay = D['archy']; g = .006
        for s in b.both():
            reg = poly([(z1 + .03, y0), (z0 - g, y0), (z0 - g, y1), (z1 + .03, y1)]).difference(b.arch(zr, ay, archr).union(sg.box(zr - archr * .97, -1, zr + archr * .97, ay))); reg = rounded(reg, .012); f = b.sideF(s)
            B.panel(f, reg, (s, 0, 0), mat, 'bedside', hu=.06, hv=.045, flange=.012); b.liner(s, zr, archr, ay, b.X(.8) - .012, w=.36)
            xi = b.X(y1) - .052 # inner wall
            fi = lambda z, y, s=s: b.dent(np.stack([s * (xi - 0 * z), y, z], -1)); B.panel(fi, rect(z1 + .03, yfl, z0 - .03, y1 - .012, .002), (-s, 0, 0), inmat, 'bedin', hu=.13, hv=.10, r=.002, flange=0, scale=.7)
            # top roll
            zz = np.linspace(z0 - g, z1 + .015, B.seg(12, 2)); x = b.side(np.full_like(zz, y1), zz) - .026; P = b.dent(np.stack([s * x, np.full_like(zz, y1 + .002), zz], -1)); B.sweep(P, rrect(.066, .028, .012, 3) if B.lod < 2 else rrect(.066, .028, 0), mat, 'toprail', edge=.012)
            # wheel box
            h = max(ay + archr + .03 - yfl, .06); n = B.seg(12, 4); a = np.linspace(0, np.pi, n); bw = .17; ro = archr + .03; Pz = zr + ro * np.cos(a) * 1.0; Py = np.maximum(ay + ro * np.sin(a), yfl); G = np.zeros((n, 2, 3)); G[:, 0] = np.stack([np.full(n, s * xi), Py, Pz], -1); G[:, 1] = np.stack([np.full(n, s * (xi - bw)), Py, Pz], -1); B.grid(G, inmat, 'wbox', flip=s < 0, scale=.7); wall = np.concatenate([G[:, 1], [[s * (xi - bw), yfl, zr]]]); F = np.array([(i, i + 1, n) for i in range(n - 1)]); F = F if s < 0 else F[:, ::-1]; B.add(wall, np.repeat(V(-s, 0, 0)[None], n + 1, 0), wall[:, [2, 1]], F, inmat, 'wboxw', scale=.7)
            # rear corner post + lamp
            if posts:
                x = b.side(np.array((y0 + y1) / 2), np.array(z1 + .03)); yy = np.linspace(y0 + .01, y1 - .004, B.seg(6, 2)); P = np.stack([s * (b.side(yy, np.full_like(yy, z1 + .03)) - .034), yy, np.full_like(yy, z1 + .012)], -1); B.sweep(P, rrect(.066, .050, .014, 3) if B.lod < 2 else rrect(.066, .05, 0), mat, 'post', up=(0, 0, 1), edge=.015)
                with B.at(T(s * float(b.side(np.array(y0 + lampY), np.array(z1)) - .040), y0 + lampY, z1 - .014), R('y', 180)):
                    if D.get('tl', 'rect') == 'rect': marker(B, .058, .17, 'red', .024, 'tail')
                    else:
                        with B.ctx('tail', tag='lamp'), B.at(R('x', 90)): B.lathe([(.043, 0), (.043, .012), (.036, .022), (.020, .027), (0, .028)], 'red', 'l', n=16, scale=1.5); B.lathe([(.050, -.002), (.050, .010), (.043, .013)], 'chrome', 'r', n=16)
        X_ = b.X(y1) - .054
        fw = lambda x, y: b.dent(np.stack([x, y, np.full_like(x, z0 - .03)], -1)); B.panel(fw, rect(-X_, yfl, X_, y1 + .01, .01), (0, 0, -1), inmat, 'headboard', hu=.13, hv=.1, flange=.02, scale=.8); B.panel(fw, rect(-X_, y0, X_, y1 + .01, .01), (0, 0, 1), inmat, 'headbf', hu=.3, hv=.3, r=0, flange=0, offset=.02, scale=.4)
        rib = lambda x, z: b.dent(np.stack([x, yfl + .009 * (np.sin(x * 2 * np.pi / .115) > 0) * 1.0 * 0 + .010 * sstep(-.35, .35, np.sin(x * 2 * np.pi / .13)), z], -1)); B.panel(rib, rect(-X_, z1 + .03, X_, z0 - .03), (0, 1, 0), inmat, 'bedfloor', hu=.0325 if B.lod == 0 else .1, hv=.45, r=0, flange=0, scale=.85); B.panel(lambda x, z: np.stack([x, 0 * x + yfl - .012, z], -1), rect(-X_, z1 + .03, X_, z0 - .03), (0, -1, 0), 'steel', 'bedunder', .6, .6, 0, 0, scale=.35)
        # tailgate: bone hinged at the bottom
        B.addbone('tailgate', 'body', (0, yfl + .005, z1 + .02)); Xg = b.X((y0 + y1) / 2) - .072
        def em(x, y): # pressed recess
            d = np.maximum(np.abs(x) - (Xg - .10), np.abs(y - (yfl + y1) / 2) - (y1 - yfl) / 2 + .085); r_ = -.010 * sstep(.012, -.012, d); 
            if tail == 'pressed': r_ = r_ + .007 * bump(np.abs(x), Xg * .33, .02) * (d < 0)
            if tail == 'ribs': r_ = .008 * sstep(-.2, .4, np.sin((y - yfl) * 2 * np.pi / .10)) * (d < 0)
            return r_
        tg = lambda x, y: b.dent(np.stack([x, y, z1 - em(x, y) * 1.0], -1)); reg = rect(-Xg, yfl - .03, Xg, y1 + .004, .012)
        with B.ctx('tailgate', 'tailgate', 'body'):
            B.panel(tg, reg, (0, 0, -1), mat, 'tg', hu=.05, hv=.03, r=.007, flange=.034); B.panel(lambda x, y: b.dent(np.stack([x, y, 0 * x + z1 + .034], -1)), reg, (0, 0, 1), inmat, 'tgin', hu=.14, hv=.12, r=.004, flange=.0, scale=.7)
            if B.lod < 2: 
                with B.at(T(0, y1 - .055, z1 - .004)): B.box(.16, .035, .022, .008, 'plastic' if D.get('handle') != 'pull' else 'chrome', 'tgh', 1)
            if B.lod == 0:
                for s in (1, -1): B.tube([(s * (Xg - .01), y1 - .05, z1 + .03), (s * (Xg + .02), y1 - .10, z1 + .20), (s * (Xg + .03), y1 - .12, z1 + .34)], .0045, 'steel', 'chain', 5)
    def bumper(b, z, y, w, prof, bend=.10, mat='chrome', wrap=.0, sagx=0.0, name=None, dent_=None, n=22):
        """bar with curved ends; bent out of true"""
        B = b.B; x = np.linspace(-w / 2, w / 2, B.seg(n, 6)); k = x / (w / 2); sg_ = np.sign(z); zz = z - sg_ * (bend * np.abs(k) ** 4 + wrap * np.clip((np.abs(k) - .9) / .1, 0, 1) ** 2); yy = y + sagx * k + .004 * vnoise(np.stack([x * 4, 0 * x, 0 * x], -1), 5)
        if dent_: zz -= sg_ * dent_[1] * np.exp(-((x - dent_[0]) / dent_[2]) ** 2); yy -= .35 * dent_[1] * np.exp(-((x - dent_[0]) / dent_[2]) ** 2)
        P = np.stack([x, yy, zz], -1); s_ = [(p[0], p[1]) for p in prof]
        with B.ctx('bumper', tag='body'): B.sweep(P if sg_ < 0 else P[::-1], section(s_, True, 50), mat, 'bar', edge=.012)
    def mudflap(b, s, x, z, y0, y1, w=.24):
        B = b.B; 
        if B.lod == 2: return
        with B.ctx('flap', tag='body', uv=.7): P = np.zeros((2 if B.lod else 5, 5, 3)); u = np.linspace(-1, 1, len(P)); v = np.linspace(0, 1, 5); P[..., 0] = s * x + u[:, None] * w / 2; P[..., 1] = y1 + (y0 - y1) * v[None]; P[..., 2] = z - .03 * v[None] ** 2 + .008 * np.sin(u * 3)[:, None] * v[None]; B.grid(P, 'rubber', 'a', flip=False); B.grid(P + V(0, 0, .004), 'rubber', 'b', flip=True)
BAR_C = [(.0, -.075), (.028, -.066), (.038, -.03), (.040, .03), (.030, .066), (.0, .075), (-.012, .070), (-.008, 0), (-.012, -.070)] # local x points out of the truck
def rack(B, z0, z1, X, y, legs, h=.16, mat='steel', bars=6, r=.013, feet=None, taper=0.0, name='rack'):
    """tubular roof basket: floor hoops + raised rail"""
    q = B.lod; B.addbone(name, 'body', (0, y, (z0 + z1) / 2))
    with B.ctx(name, name, 'cargo', uv=.8):
        lo = [(X, y, z0), (X, y, z1), (-X, y, z1), (-X, y, z0)]; hi = [(X * (1 - taper) + .015, y + h, z0 + .01), (X + .015, y + h, z1 - .01), (-X - .015, y + h, z1 - .01), (-X * (1 - taper) - .015, y + h, z0 + .01)]
        B.tube(smoothpath(lo, .06, 3 if q < 1 else 1, closed=True), r, mat, 'lo', 8, closed=True); B.tube(smoothpath(hi, .07, 3 if q < 1 else 1, closed=True), r * .92, mat, 'hi', 8, closed=True)
        if q < 2: B.tube(smoothpath([V(*a) * .5 + V(*c) * .5 for a, c in zip(lo, hi)], .06, 2 if q < 1 else 1, closed=True), r * .7, mat, 'mid', 6, closed=True)
        zs = np.linspace(z0, z1, bars)
        for i, z in enumerate(zs):
            if q < 2 or i % 2 == 0: B.tube([(-X, y, z), (X, y, z)], r * .8, mat, 'x', 6, caps=False)
            for s in (1, -1):
                if q < 2: B.tube([(s * X, y, z), (s * (X + .013), y + h, z)], r * .7, mat, 'v', 6, caps=False)
        if q == 0:
            for x in np.linspace(-X, X, 6)[1:-1]:
                for z in (z0, z1): B.tube([(x, y, z), (x, y + h, z)], r * .65, mat, 'vx', 5, caps=False)
        for z in legs:
            for s in (1, -1):
                fx, fy = feet(z); B.sweep([(s * X, y, z), (s * (X * .3 + fx * .7), y * .5 + fy * .5 + .0, z), (s * fx, fy, z)], rrect(.03, .007, .002, 1), mat, 'leg', up=(0, 0, 1), caps=False)
