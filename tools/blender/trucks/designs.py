"""The five trucks. Original designs."""
from body import *

def base(B, D, wheelstyle, tread, cap=False, flares=(.022, .05)):
    D.setdefault('panes', []); D.setdefault('seats', []); D['archy'] = D.get('archy', D['R'] + .035)
    for n, x, z in (('FL', D['track'] / 2, D['zf']), ('FR', -D['track'] / 2, D['zf']), ('RL', D['trackR'] / 2, D['zr']), ('RR', -D['trackR'] / 2, D['zr'])): B.addbone('wheel' + n, 'root', (x, D['R'], z))
    B.addbone('axleF', 'root', (0, D['R'], D['zf'])); B.addbone('axleR', 'root', (0, D['R'], D['zr']))
    b = Body(B, D)
    for zc in (D['zf'], D['zr']): b.flares.append((zc, D['archy'], D['archr'], *flares))
    for i, (n, s, x, z) in enumerate((('FL', 1, D['track'] / 2, D['zf']), ('FR', -1, D['track'] / 2, D['zf']), ('RL', 1, D['trackR'] / 2, D['zr']), ('RR', -1, D['trackR'] / 2, D['zr']))):
        with B.ctx(None, 'wheel' + n, 'tyre' + n), B.at(*([] if s > 0 else [MIR]), T(x, D['R'], z), R('x', 40 * i + 13), R('z', -90)): wheel(B, D['R'], D['Wt'], D['rim'], wheelstyle, tread, cap=cap)
    chassis(B, D); return b
def spare(B, D, M, style, tread, bone=None):
    with B.ctx(None, bone, 'spare'), B.at(M): wheel(B, D['R'], D['Wt'], D['rim'], style, tread)
def seatpt(D, id, pose, p, yaw, exit, door=None): D['seats'].append(dict(id=id, pose=pose, pos=[float(v) for v in p], yaw=yaw, exit=exit, door=door))
def cabin(B, b, D, z_fw, hipz, hipy, back, driver=.37, benchseat=True, zback=None, mat='seat', whtilt=28, spokes=3, r=.205, dashd=.30, dashy=None, tunnel=True, seed=1, dmat='plastic'):
    fl = D['sill'] + .06; X = b.X(D['belt'] - .2) - .075; q = B.lod; zb = zback
    with B.ctx('cabfloor', tag='interior', uv=.6):
        if q < 2:
            B.grid(np.array([[(-X, fl, zb), (-X, fl, z_fw - .02), (-X, fl + .10, z_fw + .06), (-X, D['belt'] - .02, z_fw + .08)], [(X, fl, zb), (X, fl, z_fw - .02), (X, fl + .10, z_fw + .06), (X, D['belt'] - .02, z_fw + .08)]]), 'rubbermat', 'pan', flip=True)
            if tunnel: t = np.linspace(0, np.pi, 9); G = np.stack([np.stack([.17 * np.sign(np.cos(t)) * np.abs(np.cos(t)) ** .6, fl + (.15 if zz > hipz else .11) * np.sin(t) ** .6, np.full(9, zz)], -1) for zz in (zb, hipz, z_fw)]); B.grid(G, 'rubbermat', 'tun', flip=False)
        else: B.grid(np.array([[(-X, fl, zb), (-X, fl, z_fw)], [(X, fl, zb), (X, fl, z_fw)]]), 'rubbermat', 'pan', flip=True)
    if benchseat: bench(B, -X + .05, X - .05, hipy - .075, hipz, back=back, split=[driver, -driver], seed=seed, mat=mat)
    else:
        bench(B, driver - .25, driver + .25, hipy - .075, hipz, back=back, split=[driver], seed=seed, mat=mat); bench(B, -driver - .25, -driver + .25, hipy - .075, hipz, back=back, split=[-driver], seed=seed + 3, mat=mat)
    dash(B, D, X + .02, z_fw + .05, fl + .22, dashy or D['belt'] - .02, dashd, driver=driver, mat=dmat, round_=2 if seed % 2 else 3)
    steering(B, D, (driver, hipy, hipz), r, whtilt, spokes); gearstick(B, .02 if tunnel else .06, fl + (.13 if tunnel else 0), z_fw - .36); pedals(B, driver, fl, z_fw - .08)
    seatpt(D, 'driver', 'drive', (driver, hipy, hipz), 0, [D['half'] + .75, 0, hipz - .1], 'doorFL'); seatpt(D, 'passenger', 'sit', (-driver, hipy, hipz), 0, [-D['half'] - .75, 0, hipz - .1], 'doorFR')
    if q == 0: # sun visors, mirror
        yy = D['gut'] - .05
        for s in (1, -1):
            with B.at(T(s * .36, yy - .03, D['visz']), R('x', 62)): B.box(.34, .018, .14, .008, 'vinyl', 'visor', 1)
        with B.at(T(0, yy - .06, D['visz'] + .02)): B.box(.20, .055, .02, .009, 'plastic', 'rvm', 1)
def loop_window(pts, r=.035): return poly(pts, r)

# ============================================================================================ 2: OCHRE double cab (reference frames 1 and 5)
def ochre(B):
    D = dict(id=2, seed=22, engy=-.04, bow=.05, lean=.03, half=.86, front=2.36, rear=-2.58, zf=1.55, zr=-1.55, track=1.48, trackR=1.48, R=.385, Wt=.22, rim=.205, rail=.52, sill=.46, belt=1.10, nose=.085, archr=.455, taper=.055, gut=1.735, visz=.60, handle='pull', tl='rect',
             side=[(.785, .44), (.835, .52), (.862, .72), (.862, 1.00), (.842, 1.085), (.800, 1.12), (.690, 1.74)], sider=[0, .06, .3, .10, .05, .06, 0], lines=[(.93, .012, .005), (.60, .02, -.004)], rad=(.755, 2.16),
             dents=[(V(.86, .75, -2.2), .20, .022), (V(.86, .70, 1.98), .16, .018), (V(-.86, .8, -.4), .22, .018), (V(-.86, .7, 2.0), .20, .025), (V(.25, 1.18, 2.2), .22, .014)])
    b = base(B, D, 'holes', 'lug', flares=(.030, .040)); W = D['half']; zA, zB, zE, zC = 1.045, .16, -.70, -.84; yG = D['gut']
    top = lambda z: 1.10 - .055 * np.clip((z - 1.05) / 1.3, 0, 1) ** 1.3; hx = lambda z: .665 - .075 * np.clip((z - 1.1) / 1.2, 0, 1)
    for s in b.both(): b.fender(s, zA, top, hx, .055, D['archr'])
    feat = lambda x, z: .016 * sstep(.05, 0, np.abs(np.abs(x) - .36) - .07) * sstep(2.30, 2.12, z) * sstep(1.14, 1.3, z)
    b.hood(1.17, 2.335, lambda z: hx(z) + .000, lambda z: top(z) + .020, .030, feat, bow=.05)
    # cowl
    B.panel(lambda x, z: b.dent(np.stack([x, 1.115 + .022 * (1 - (x / .8) ** 2) + (1.165 - z) * .12, z], -1)), rect(-.79, 1.02, .79, 1.163, .01), (0, 1, 0), 'paintA', 'cowl', hu=.1, hv=.05, flange=.05)
    if B.lod == 0:
        for k in range(9):
            with B.at(T(-.40 + k * .1, 1.146, 1.10)): B.box(.075, .006, .018, .002, 'void', 'vent', 1)
    # nose: recessed full width panel with lamps and four bars
    yb, yt = .745, 1.075; Sx = b.noseS(); op = rect(-.715, .80, .715, 1.015, .05); reg = rect(-Sx, yb, Sx, yt - .01, .006)
    f = b.nose(reg.difference(op), None, bow=.05, lean=.03, r=.008, flange=.045)
    f2 = b.noseF(.05, .03, -.042); inn = op.buffer(.01)
    for s in (1, -1): inn = inn.difference(disc(s * .585, .908, .092))
    gr = rect(-.44, .825, .44, .990, .02); B.panel(f2, inn.difference(gr), (0, 0, 1), 'paintB', 'recess', hu=.07, hv=.05, r=.005, flange=.02)
    for i in range(5):
        y = .842 + i * .033; x = np.linspace(-.45, .45, B.seg(9, 3)); P = f2(x, np.full_like(x, y)); P[:, 2] += .004
        if B.lod < 2: B.sweep(P[::-1], section([(-.004, -.008), (.010, -.004), (.010, .002), (-.004, .010)], True, 50), 'plastic' if i != 2 else 'chrome', 'bar', caps=False, edge=.004)
    if B.lod == 2: B.panel(f2, gr, (0, 0, 1), 'void', 'blk', .4, .4, 0, 0)
    for s in (1, -1):
        with B.at(b.noseM(f2, f2, s * .585, .908)): lamp_round(B, .090, 'chrome')
        with B.at(b.noseM(f, f, s * .60, .770)): marker(B, .13, .035, 'amber')
    # valance and bumper
    fv = b.noseF(.05, .03, -.03); B.panel(fv, rect(-Sx + .03, .50, Sx - .03, yb - .006, .02).difference(rect(-.32, .56, .32, .66, .02)), (0, 0, 1), 'paintA', 'valance', hu=.1, hv=.06, flange=.02)
    b.bumper(2.455, .60, 1.66, BAR_C, bend=.13, mat='chrome', sagx=-.014, dent_=(.42, .040, .16)); 
    for s in (1, -1): B.sweep([(s * .39, .57, 2.22), (s * .39, .60, 2.44)], rrect(.03, .10, .006, 1), 'steel', 'biron'); hook(B, s * .39, .50, 2.40)
    plate(B, (0, .60, 2.499), 0)
    # doors
    aB = zA; q = lambda y: 1.045 - (y - 1.12) * .665 # front edge follows the A pillar
    def wind(z0, z1, yb_, ins=.045): return loop_window([(min(q(yb_), z1) - ins * 1.25, yb_), (z0 + ins, yb_), (z0 + ins, yG - .055), (q(yG - .055) - ins * 1.25, yG - .055)], .035)
    of = poly([(zA, .53), (zB, .53), (zB, yG - .012), (q(yG - .012), yG - .012), (q(1.13), 1.13), (zA, 1.10)], .012); wf = wind(zB, 9, 1.155)
    or_ = poly([(zB, .53), (zE + .11, .53), (zE - .0, .70), (zE, yG - .012), (zB, yG - .012)], .014).difference(disc(D['zr'], D['archy'], D['archr'] + .05)); wr = loop_window([(zB - .055, 1.155), (zE + .05, 1.155), (zE + .05, yG - .055), (zB - .055, yG - .055)], .04)
    for s, S_ in ((1, 'L'), (-1, 'R')):
        b.door('doorF' + S_, s, of, wf, zA - .01, ('gF' + S_, 1, .0) if S_ == 'R' else ('gF' + S_, 1, .22), handle=(zB + .11, .985), vent=(.70, .42), torn=False)
        b.door('doorR' + S_, s, or_, wr, zB - .01, ('gR' + S_, 2 if S_ == 'L' else 3), handle=(zE + .12, .985), crank=True)
        b.mirrorarm(s, .98, 1.13, style='loop' if s > 0 else 'arm')
    b.backwall(zC, .085, zE, .50, yG - .010, holes=[rect(-.52, 1.20, .52, yG - .10, .05)])
    B.glass.append(dict(kind='pane', name='gB', style=2, f=lambda u, v: np.stack([u, v, 0 * u + zC + .012], -1), reg=rect(-.525, 1.195, .525, yG - .095, .05), out=(0, 0, -1), bone=0, M=B.M.copy(), drop=0))
    b.rocker(zA, zE + .02, .44, .522); b.windscreen(1.135, 1.115, yG + .005, .705, .105, .06, frame=.05, style=0); b.wipers()
    pillars(b, [(zB, .53, yG)]); b.roof(.735, zC - .015, yG, .060, ribs=0)
    if B.lod < 2: snorkel(B, b, -1, 1.18, 1.75)
    b.bed(-.875, -2.58, .50, .66, 1.06, D['archr'], tail='pressed'); X = b.X(1.06) - .03
    # rear bumper: pipe, step plate, mud flaps
    b.bumper(-2.665, .515, 1.55, [(.0, -.045), (.025, -.04), (.03, .04), (.0, .045), (-.01, 0)], bend=.03, mat='steel', sagx=.012)
    for s in (1, -1): b.mudflap(s, .74, D['zr'] - .52, .30, .56); hook(B, s * .34, .49, -2.68, back=True)
    plate(B, (.30, .60, -2.697), 180)
    # bed rails (low tubular cage at the front of the bed, as in the reference)
    bedrail(B, X, 1.07, 1.40, -.90, -2.12, posts=(-.92, -1.52, -2.10), cross=True)
    engine(B, D)
    cabin(B, b, D, 1.10, .40, .885, .55, zback=-.76, seed=1)
    bench(B, -.72, .72, .81, -.36, back=.50, seed=9)
    # cargo
    rackY = 1.865; rack(B, .62, -.78, .66, rackY, (.5, -.05, -.62), feet=lambda z: (b.X(yG) + .024, yG + .0))
    with B.ctx('rackload', 'rack', 'cargo'):
        with B.at(T(.44, rackY + .016, .43), R('y', 4)): jerrycan(B)
        with B.at(T(.06, rackY + .016, .46), R('y', -6)): jerrycan(B)
        i0 = len(B.parts)
        with B.at(T(.05, rackY + .012, -.22), R('y', 88)): sack(B, .80, .22, .34, 3)
        with B.at(T(.34, rackY + .012, -.24), R('y', 93)): sack(B, .78, .25, .36, 5)
        with B.at(T(-.30, rackY + .012, -.20), R('y', 87)): sack(B, .84, .26, .42, 7)
        C = tarp_over(B, 'load', 1.28, 1.30, T(.0, rackY + .44, -.23), 2, (60, 60), i0=i0, stiff=1.2)
        if B.lod < 1: net_over(B, C, -.56, .56, -.76, .32)
        with B.at(T(-.44, rackY + .013, .44), R('y', 20)): bucketpot(B)
    with B.ctx('bedload', 'body', 'cargo'):
        B.addbone('barrel', 'body', (.36, .67, -2.18)); fy = .672
        with B.ctx(None, 'barrel'), B.at(T(.40, fy, -2.18), R('y', 140)): barrel(B)
        with B.at(T(-.05, fy, -2.33), R('y', 30)): bucket(B)
        with B.at(T(.36, fy, -1.12)): crate(B, .52, .34, .36, 3, key='crA')
        with B.at(T(.36, fy + .357, -1.12)): folded(B, .46, .32, 2, .035, ['blanketA', 'blanketB'], 3)
        with B.at(T(-.36, fy, -1.14), R('y', 3)): crate(B, .52, .36, .40, 7, key='crB')
        with B.at(T(-.36, fy + .377, -1.14)): folded(B, .48, .36, 1, .04, ['blanketB'], 8)
        with B.at(T(-.52, fy, -2.10), R('y', 88)): rollmat(B, .70, .095, 'mat', 2)
        with B.at(T(.0, fy, -1.62), R('y', 12)): sack(B, .60, .20, .36, 11)
    spare(B, D, T(-.05, .50, -2.18) @ R('y', 20), 'holes', 'lug') if B.lod == 0 else None
    seatpt(D, 'bed1', 'sit', (.36, fy + .345 + .09 + .06, -1.12), -90 if False else 180, [D['half'] + .8, 0, -1.6]); seatpt(D, 'bed2', 'sit', (-.36, fy + .365 + .06 + .06, -1.14), 180, [-D['half'] - .8, 0, -1.6])
    return D, b

# ============================================================================================ 0: SCOUT extended cab, dusty grey-blue
def scout(B):
    D = dict(id=0, seed=7, engy=-.06, bow=.03, lean=.045, half=.84, front=2.32, rear=-2.62, zf=1.525, zr=-1.525, track=1.46, trackR=1.46, R=.372, Wt=.215, rim=.205, rail=.50, sill=.44, belt=1.06, nose=.05, archr=.435, taper=.035, gut=1.675, visz=.52, handle='flap', tl='rect',
             side=[(.775, .42), (.825, .50), (.846, .66), (.846, .985), (.815, 1.045), (.790, 1.07), (.655, 1.68)], sider=[0, .04, .12, .03, .03, .03, 0], lines=[(.80, .035, .007), (.56, .012, -.004)], rad=(.70, 2.13),
             dents=[(V(.84, .7, .3), .26, .022), (V(-.84, .72, -2.3), .2, .02), (V(.84, .66, -2.35), .14, .018)])
    b = base(B, D, 'deep', 'road', flares=(.012, .05)); zA, zB, zC = 1.02, -.02, -1.0; yG = D['gut']
    top = lambda z: 1.055 - .075 * np.clip((z - 1.0) / 1.3, 0, 1) ** 1.1; hx = lambda z: .70 - .02 * np.clip((z - 1.1) / 1.2, 0, 1)
    for s in b.both(): b.fender(s, zA, top, hx, .030, D['archr']); b.arch_flare(s, D['zf'], D['archr'], D['archy'], .05, .034); b.arch_flare(s, D['zr'], D['archr'], D['archy'], .05, .034)
    feat = lambda x, z: .022 * sstep(.03, -.01, np.abs(x) - .30 + .06 * (2.3 - z)) * sstep(2.28, 2.0, z) * sstep(1.12, 1.25, z)
    b.hood(1.15, 2.300, hx, lambda z: top(z) + .016, .020, feat, bow=.03, nr=.012)
    B.panel(lambda x, z: b.dent(np.stack([x, 1.068 + .016 * (1 - (x / .8) ** 2) + (1.145 - z) * .10, z], -1)), rect(-.775, .99, .775, 1.143, .01), (0, 1, 0), 'plastic', 'cowl', hu=.1, hv=.05, flange=.05)
    # nose: rectangular lamps, vertical bar grille, plastic corner lamps, lower lip
    Sx = b.noseS(); op = rect(-.755, .775, .755, .955, .015); f = b.nose(rect(-Sx, .70, Sx, .972, .004).difference(op), None, bow=.03, lean=.045, r=.006, flange=.05); f2 = b.noseF(.03, .045, -.030)
    fr = op.buffer(.008).difference(rect(-.435, .795, .435, .935, .012))
    for s in (1, -1): fr = fr.difference(rect(s * .47, .790, s * .665, .940, .012))
    B.panel(f2, fr, (0, 0, 1), 'plastic', 'surround', hu=.08, hv=.05, r=.004, flange=.02)
    if B.lod < 2:
        nb = 23 if B.lod == 0 else 9
        for i in range(nb):
            x = -.42 + .84 * i / (nb - 1); 
            if i in (4, 5, 15): continue # broken bars
            P = f2(np.full(2, x), np.array([.797, .933])); P[:, 2] += .002; B.sweep(P, rrect(.010, .020, .003, 1), 'plastic', 'vb', up=(0, 0, 1), caps=False)
        P = f2(np.array([.43, -.43]), np.array([.866, .866])); P[:, 2] += .012; B.sweep(P, rrect(.010, .022, .003, 1), 'chrome', 'hb', caps=False)
    else: B.panel(f2, rect(-.435, .795, .435, .935), (0, 0, 1), 'void', 'blk', .5, .5, 0, 0)
    for s in (1, -1):
        with B.at(b.noseM(f2, f2, s * .567, .865)): lamp_rect(B, .185, .145, key='lampL' if s > 0 else 'lampR', lens=s > 0)
        with B.at(b.noseM(f2, f2, s * .713, .865), T(0, 0, .008)): marker(B, .075, .145, 'amber', .03)
    fv = b.noseF(.03, .045, -.02); B.panel(fv, rect(-Sx + .02, .46, Sx - .02, .694, .015).difference(poly([(-.45, .50), (.45, .50), (.40, .60), (-.40, .60)], .02)), (0, 0, 1), 'paintA', 'valance', hu=.1, hv=.06, flange=.02)
    b.bumper(2.415, .625, 1.72, [(0, -.075), (.035, -.07), (.045, -.02), (.045, .045), (.030, .068), (0, .072), (-.012, 0)], bend=.06, wrap=.06, mat='plastic', sagx=.018, dent_=(-.50, .05, .2))
    for s in (1, -1): hook(B, s * .39, .47, 2.36)
    plate(B, (.0, .625, 2.463), 0)
    q = lambda y: 1.02 - (y - 1.07) * .80
    of = poly([(zA, .50), (zB, .50), (zB, yG - .012), (q(yG - .012), yG - .012), (q(1.08), 1.08), (zA, 1.05)], .012); wf = loop_window([(q(1.10) - .062, 1.10), (zB + .05, 1.10), (zB + .05, yG - .055), (q(yG - .055) - .055, yG - .055)], .02)
    for s, S_ in ((1, 'L'), (-1, 'R')): b.door('doorF' + S_, s, of, wf, zA - .01, ('gF' + S_, 1, .10 if s > 0 else 0), handle=(zB + .12, .955), card='vinyl'); b.mirrorarm(s, .93, 1.09, style='plain', L=.13)
    f, toS = b.backwall(zC, .06, zB, .48, yG - .01, holes=[rect(-.55, 1.13, .55, yG - .09, .03)], qholes=[lambda t: poly([(t(-.16), 1.13), (t(-.70), 1.13), (t(-.66), yG - .10), (t(-.16), yG - .10)], .03)])
    B.glass.append(dict(kind='pane', name='gB', style=1, f=lambda u, v: np.stack([u, v, 0 * u + zC + .012], -1), reg=rect(-.555, 1.125, .555, yG - .085, .03), out=(0, 0, -1), bone=0, M=B.M.copy(), drop=0))
    for s, S_ in ((1, 'L'), (-1, 'R')): B.glass.append(dict(kind='pane', name='gQ' + S_, style=3, f=b.sideF(s, .014), reg=poly([(-.15, 1.12), (-.71, 1.12), (-.67, yG - .09), (-.15, yG - .09)], .03), out=(s, 0, 0), bone=0, M=B.M.copy(), drop=0))
    b.rocker(zA, zB - .75, .42, .492); b.windscreen(1.085, 1.09, yG + .004, .60, .11, .06, frame=.045, style=0); b.wipers(); pillars(b, [(zB, .5, yG)])
    b.roof(.635, zC - .012, yG, .042, gutter=True, ribs=4, rcorner=.07)
    b.bed(-1.035, -2.62, .47, .62, 1.02, D['archr'], tail='ribs'); X = b.X(1.02) - .03
    b.bumper(-2.70, .50, 1.50, [(.0, -.05), (.03, -.045), (.035, .03), (.0, .05), (-.012, 0)], bend=.02, mat='plastic', sagx=-.02)
    for s in (1, -1): b.mudflap(s, .73, D['zr'] - .50, .28, .54)
    plate(B, (-.05, .73, -2.632), 180); engine(B, D); cabin(B, b, D, 1.06, .33, .85, .53, benchseat=False, zback=-.92, seed=2, spokes=2, r=.195, dashd=.32)
    with B.ctx('cabjunk', tag='interior'):
        if B.lod < 2:
            with B.at(T(.3, .56, -.62), R('y', 10)): sack(B, .62, .26, .4, 23, mat='canvas')
            with B.at(T(-.35, .56, -.62)): crate(B, .45, .3, .38, 13)
    # roll bar with lamps, sheeted load, mats, spare against the headboard
    sport(B, X - .02, 1.02, 1.70, -1.13, lamps=4)
    fy = .632
    with B.ctx('bedload', 'body', 'cargo'):
        with B.at(T(.0, fy + .30, -1.18), R('x', 78)): spare(B, D, np.eye(4), 'deep', 'road')
        B.addbone('spare', 'body', (0, fy, -1.2)); i0 = len(B.parts)
        with B.at(T(.45, fy, -1.55), R('y', 90)): crate(B, .60, .36, .34, 17, key='crA')
        with B.at(T(-.45, fy, -1.55), R('y', 90)): crate(B, .60, .36, .34, 19, key='crB')
        with B.at(T(.02, fy, -1.75), R('y', 84)): sack(B, .70, .30, .44, 21)
        with B.at(T(.05, fy, -2.40), R('y', 4)): crate(B, .80, .24, .36, 29, key='crC')
        with B.at(T(.45, fy + .377, -1.55), R('y', 90)): folded(B, .52, .32, 2, .035, ['blanketB', 'blanketA'], 5)
        with B.at(T(-.45, fy + .377, -1.55), R('y', 90)): folded(B, .54, .32, 2, .035, ['blanketA', 'cloth'], 6)
        with B.at(T(.05, fy + .27, -2.40)): rollmat(B, .92, .085, 'mat', 4)
        with B.at(T(-.52, fy, -2.36), R('y', 8)): jerrycan(B)
        with B.at(T(.58, fy, -2.36), R('y', 82)): jerrycan(B)
    # blanket thrown over the bed side
    drape(B, 'throw', .62, .85, T(.80, 1.34, -2.02), 5, 'blanketA', b, wall=(1, 1.0, lambda y, z: b.side(np.minimum(y, .99), z) + .012))
    seatpt(D, 'bed1', 'sit', (.43, fy + .377 + .07 + .065, -1.55), 200, [D['half'] + .8, 0, -1.7]); seatpt(D, 'bed2', 'sit', (-.43, fy + .377 + .07 + .065, -1.55), 160, [-D['half'] - .8, 0, -1.7])
    rackY = 1.80; rack(B, .50, -.92, .60, rackY, (.40, -.25, -.85), h=.12, feet=lambda z: (b.X(yG) + .022, yG), bars=5)
    with B.ctx('rackload', 'rack', 'cargo'):
        i0 = len(B.parts)
        with B.at(T(.22, rackY + .012, -.40), R('y', 90)): crate(B, .62, .22, .46, 31, key='crR')
        with B.at(T(-.32, rackY + .012, -.35), R('y', 86)): sack(B, .85, .24, .44, 33)
        C = tarp_over(B, 'load', 1.36, 1.20, T(-.02, rackY + .42, -.38), 7, (60, 54), i0=i0, stiff=1.0, mat='canvas')
        with B.at(T(.0, rackY + .012, .30)): rollmat(B, 1.02, .085, 'blanketB', 6)
        if B.lod == 0: ties(B, C, [(-.60, -.12), (-.60, -.62)], .60)
    return D, b

# ============================================================================================ 3: PEARL rounded step-side, off-white with rust
def pearl(B):
    D = dict(id=3, seed=31, engy=-.03, bow=.07, lean=.05, half=.86, front=2.20, rear=-2.42, zf=1.475, zr=-1.475, track=1.44, trackR=1.50, R=.372, Wt=.20, rim=.205, rail=.52, sill=.46, belt=1.10, nose=.15, archr=.43, taper=.14, taperz=.95, gut=1.71, visz=.55, handle='pull', tl='round', valance=.14, ftop=.05,
             side=[(.80, .44), (.845, .52), (.868, .74), (.850, 1.00), (.815, 1.10), (.775, 1.15), (.63, 1.72)], sider=[0, .06, .5, .4, .12, .10, 0], lines=[], rad=(.78, 1.96),
             dents=[(V(.86, .8, 1.9), .2, .02), (V(-.8, .9, 1.9), .22, .03)])
    b = base(B, D, 'dome', 'lug', cap=True, flares=(.045, .055)); zA, zB, zC = .95, -.02, -.50; yG = D['gut']; W = D['half']
    top = lambda z: 1.10 + .0 * z - .115 * np.clip((z - 1.05) / 1.15, 0, 1) ** 1.9; hx = lambda z: .575 - .16 * np.clip((z - .9) / 1.2, 0, 1) ** 1.2
    for s in b.both(): b.fender(s, zA, top, hx, .15, D['archr'], z1=D['front'] - D['nose'] + .0)
    b.hood(1.06, 2.165, hx, lambda z: top(z) + .048, .055, lambda x, z: .018 * np.exp(-(x / .035) ** 2) * sstep(2.16, 2.0, z), bow=.10, nr=.03)
    B.panel(lambda x, z: b.dent(np.stack([x, 1.108 + .100 * (1 - np.minimum((np.abs(x) / .79), 1) ** 2.2) + (1.055 - z) * .10, z], -1)), rect(-.79, .90, .79, 1.054, .01), (0, 1, 0), 'paintA', 'cowl', hu=.07, hv=.05, flange=.05)
    # nose: round-cornered face, one wide mouth with three heavy bars, lamps in nacelles on the wings
    Sx = b.noseS(); mouth = rect(-.50, .70, .50, .955, .10).union(disc(.665, .868, .098)).union(disc(-.665, .868, .098)); 
    regn = poly([(-Sx, .60), (Sx, .60), (Sx, .985), (.60, 1.0), (.42, 1.030), (.22, 1.074), (0, 1.086), (-.22, 1.074), (-.42, 1.030), (-.60, 1.0), (-Sx, .985)], .02)
    lampc = [(s * .665, .87) for s in (1, -1)]; rr = regn.difference(mouth)
    f = b.nose(rr, None, bow=.07, lean=.05, r=.012, flange=.05, hu=.045); f2 = b.noseF(.07, .05, -.05)
    B.panel(f2, rect(-.52, .68, .52, .975, .10), (0, 0, 1), 'void', 'mouth', hu=.12, hv=.1, r=0, flange=0)
    f3 = b.noseF(.07, .05, .004)
    for i, y in enumerate((.755, .825, .895)):
        w = (.49, .505, .49)[i]; x = np.linspace(-w, w, B.seg(15, 5)); P = f3(x, np.full_like(x, y) + .012 * (1 - (x / w) ** 2)); B.sweep(P[::-1], section([(-.014, -.020), (.010, -.017), (.018, 0), (.010, .017), (-.014, .020)], True, 60) if B.lod < 2 else rrect(.02, .035, 0), 'chrome' if i != 1 else 'paintA', 'bar', edge=.01)
    if B.lod == 0:
        for x in (-.25, 0, .25): P = f3(np.full(2, x), np.array([.715, .94])); P[:, 2] -= .02; B.sweep(P, rrect(.014, .02, .003, 1), 'steel', 'vb', up=(0, 0, 1), caps=False)
    for s in (1, -1):
        m = b.noseM(f, f, s * .665, .868); fwd = np.eye(4); fwd[:3, 3] = m[:3, 3]
        with B.at(fwd, T(s * -.012, 0, .015), R('y', s * 6)):
            with B.at(R('x', 90)): B.lathe([(.150, -.16), (.138, -.06), (.120, -.005), (.114, .012), (.104, .012)], 'paintA', 'nac', n=30)
            with B.at(T(0, 0, .004)): lamp_round(B, .092, 'chrome')
        with B.at(b.noseM(f, f, s * .655, .665)): 
            with B.at(R('x', 90)): B.lathe([(.036, 0), (.034, .012), (.02, .022), (0, .024)], 'amber', 'ind', n=14)
    fv = b.noseF(.07, .05, -.03); B.panel(fv, rect(-Sx + .06, .48, Sx - .06, .594, .015), (0, 0, 1), 'paintA', 'valance', hu=.1, hv=.06, flange=.02)
    b.bumper(2.315, .565, 1.62, [(0, -.07), (.020, -.066), (.036, -.03), (.036, .03), (.020, .066), (0, .07), (-.008, 0)], bend=.20, mat='chrome', sagx=.02, dent_=(.1, .035, .2))
    for s in (1, -1):
        B.sweep([(s * .39, .56, 2.05), (s * .39, .57, 2.29)], rrect(.03, .08, .006, 1), 'steel', 'biron')
        with B.at(T(s * .34, .585, 2.35)): B.box(.045, .19, .04, .018, 'chrome', 'over', 2)
    plate(B, (-.0, .565, 2.358), 0)
    q = lambda y: .95 - (y - 1.15) * .60
    of = poly([(zA, .53), (zB, .53), (zB, yG - .012), (q(yG - .012), yG - .012), (q(1.16), 1.16), (zA, 1.13)], .05); wf = loop_window([(q(1.18) - .07, 1.18), (zB + .055, 1.18), (zB + .055, yG - .06), (q(yG - .06) - .06, yG - .06)], .06)
    for s, S_ in ((1, 'L'), (-1, 'R')): b.door('doorF' + S_, s, of, wf, zA - .01, None if s > 0 else ('gF' + S_, 3), handle=(zB + .11, 1.02), card='paintB', vent=(.62, .50)); b.mirrorarm(s, .90, 1.16, style='round', L=.17)
    b.backwall(zC, .16, zB, .50, yG - .01, holes=[rect(-.42, 1.23, .42, yG - .10, .08)]); B.glass.append(dict(kind='pane', name='gB', style=3, f=lambda u, v: np.stack([u, v, 0 * u + zC + .012], -1), reg=rect(-.425, 1.225, .425, yG - .095, .08), out=(0, 0, -1), bone=0, M=B.M.copy(), drop=0))
    b.rocker(zA, zB - .3, .44, .522); b.windscreen(1.17, 1.03, yG + .005, .62, .15, .09, frame=.055, style=3); b.wipers(); pillars(b, [(zB, .53, yG)])
    b.roof(.66, zC - .01, yG, .085, rcorner=.18, p=2.2)
    # step-side bed: narrow box, boarded floor, separate round rear wings, running boards
    y0, y1, fl, xb = .56, 1.06, .68, .62; z0, z1 = -.56, -2.40
    for s in b.both():
        fi = lambda z, y, s=s: b.dent(np.stack([s * (xb + .008 * sstep(.0, .3, np.sin((y - y0) * 2 * np.pi / .125))), y, z], -1))
        B.panel(fi, rect(z1, y0, z0, y1, .004), (s, 0, 0), 'paintA', 'boxo', hu=.09, hv=.035, flange=.01); B.panel(fi, rect(z1, fl, z0, y1 - .01, .002), (-s, 0, 0), 'paintA', 'boxi', hu=.18, hv=.05, r=0, flange=0, offset=.03, scale=.7)
        zz = np.linspace(z0, z1, B.seg(8, 2)); B.sweep(b.dent(np.stack([s * (xb + 0 * zz), 0 * zz + y1 + .010, zz], -1)), circle(.030, B.seg(10, 4)), 'paintA', 'roll', edge=.02)
        for z in (z0 + .03, -1.02, -1.93, z1 + .03): 
            if B.lod < 2: B.sweep([(s * (xb + .02), y0, z), (s * (xb + .02), y1, z)], rrect(.032, .05, .006, 1), 'paintA', 'stake', up=(0, 0, 1), edge=.01)
        # rear wing: body of revolution round the wheel, blended outwards
        n, m = B.seg(30, 9), B.seg(14, 5); a = np.radians(np.linspace(-12, 196, n)); t = np.linspace(0, 1, m); G = np.zeros((n, m, 3)); prof = Profile([(xb - .02, .185), (xb + .11, .175), (xb + .245, .095), (xb + .262, .0), (xb + .250, -.012)], [0, .12, .10, .008, 0], 5)(np.linspace(0, 1, m) * Profile([(xb - .02, .185), (xb + .11, .175), (xb + .245, .095), (xb + .262, .0), (xb + .250, -.012)], [0, .12, .10, .008, 0], 5).len); ex = 1 + .10 * np.clip(-np.cos(a), 0, 1) - .06 * np.clip(-np.sin(a), 0, 1)
        G[..., 0] = s * prof[None, :, 0]; r = D['archr'] + prof[None, :, 1] * ex[:, None]; G[..., 1] = D['archy'] + r * np.sin(a)[:, None]; G[..., 2] = D['zr'] + r * np.cos(a)[:, None]; sh = G.shape; G = b.dent(G.reshape(-1, 3)).reshape(sh); ed = np.minimum(np.abs(t[None] - .93) * .3, 1) * np.ones((n, 1)); ed[0] = ed[-1] = 0
        with B.ctx('wing'): B.grid(G, 'paintA', 'wing', flip=s > 0, edge=ed); B.grid(G - np.array([s * .006, 0, 0]) * 1 - np.stack([0 * r, np.sin(a)[:, None] * .008 * np.ones(m)[None], np.cos(a)[:, None] * .008 * np.ones(m)[None]], -1), 'steel', 'wingin', flip=s < 0, scale=.5) if B.lod < 2 else None
        # running board / step
        with B.at(T(s * .755, .47, -.775)): B.box(.19, .035, .42, .012, 'steel', 'step', 2)
        with B.at(T(s * .69, .66, z1 - .03)):
            with B.ctx('tail', tag='lamp'), B.at(R('x', -90)): B.lathe([(.046, 0), (.046, .012), (.036, .024), (.018, .029), (0, .030)], 'red', 'l', n=16, scale=1.5); B.lathe([(.056, -.05), (.056, .012), (.046, .015)], 'chrome', 'r', n=16)
        if B.lod < 2: B.sweep([(s * .60, .60, z1 + .04), (s * .69, .66, z1 - .0)], rrect(.02, .03, 0), 'steel', 'lbr')
    n = 7; w = 2 * xb / n
    for i in range(n if B.lod < 2 else 1):
        with B.at(T(-xb + w * (i + .5) if B.lod < 2 else 0, fl - .012, (z0 + z1) / 2)): B.box(w - .012 if B.lod < 2 else 2 * xb, .026, z0 - z1 - .02, .004, 'wood', 'plank', 1, sub=2)
    B.panel(lambda x, y: b.dent(np.stack([x, y, 0 * x + z0], -1)), rect(-xb, y0, xb, y1 + .12, .02), (0, 0, 1), 'paintA', 'hb', hu=.2, hv=.1); B.panel(lambda x, y: b.dent(np.stack([x, y, 0 * x + z0], -1)), rect(-xb, y0, xb, y1 + .12, .02), (0, 0, -1), 'paintA', 'hbi', hu=.2, hv=.1, offset=.02, flange=.02)
    B.addbone('tailgate', 'body', (0, fl, z1 + .02)); xg = xb - .015
    with B.ctx('tailgate', 'tailgate', 'body'):
        B.panel(lambda x, y: b.dent(np.stack([x, y, z1 + .006 - .007 * sstep(0, .3, np.sin((y - y0) * 2 * np.pi / .16)) * (np.abs(x) < xg - .05)], -1)), rect(-xg, fl - .05, xg, y1 + .005, .012), (0, 0, -1), 'paintA', 'tg', hu=.06, hv=.03, r=.008, flange=.03); B.panel(lambda x, y: np.stack([x, y, 0 * x + z1 + .036], -1), rect(-xg, fl - .05, xg, y1 + .005, .012), (0, 0, 1), 'paintA', 'tgi', hu=.2, hv=.2, r=0, flange=0, scale=.7)
        if B.lod == 0:
            for s in (1, -1): B.tube([(s * (xg - .02), y1 - .03, z1 + .0), (s * (xg + .03), y1 - .08, z1 - .02), (s * (xg + .035), y1 - .02, z1 + .10)], .005, 'steel', 'chain', 5)
    b.bumper(-2.50, .50, 1.30, [(0, -.05), (.02, -.045), (.03, 0), (.02, .045), (0, .05), (-.008, 0)], bend=.05, mat='chrome', sagx=-.03); plate(B, (.42, .585, -2.455), 180)
    engine(B, D); cabin(B, b, D, 1.0, .28, .90, .50, zback=-.42, seed=4, mat='vinyl', spokes=3, r=.215, dmat='paintA', dashd=.24)
    # load: wooden stake sides, water barrel laid down, chairs of sacks
    if True:
        for s in (1, -1):
            for z in (-.66, -1.46, -2.30):
                with B.at(T(s * (xb - .035), 1.20, z)): B.box(.035, .62, .06, .005, 'wood', 'post', 1)
            for i, y in enumerate((1.18, 1.31, 1.44)):
                if s < 0 and i == 1: continue
                with B.at(T(s * (xb - .062), y, -1.48), R('x', (.4, -.7, .2)[i])): B.box(.02, .095, 1.74, .004, 'wood', 'slat', 1, sub=4, deform=lambda p, i=i: p + np.stack([.012 * vnoise(p * np.array([0, 0, 1.6]) + i, 7), .004 * vnoise(p * np.array([0, 0, 2.5]) + i, 8), 0 * p[:, 0]], -1))
    fy = fl + .002
    with B.ctx('bedload', 'body', 'cargo'):
        with B.at(T(.30, fy, -1.0), R('y', 90)): crate(B, .66, .37, .40, 37, key='crA')
        with B.at(T(-.32, fy, -.95), R('y', 90)): crate(B, .54, .35, .36, 39, key='crB')
        with B.at(T(.30, fy + .385, -1.0), R('y', 90)): folded(B, .56, .34, 2, .04, ['cloth', 'blanketB'], 15)
        with B.at(T(-.32, fy + .367, -.95), R('y', 90)): folded(B, .5, .32, 2, .04, ['blanketA', 'blanketB'], 16)
        for i, (x, z, a) in enumerate(((.24, -2.02, 3), (-.27, -2.05, 178), (0.0, -1.62, 90))):
            with B.at(T(x, fy, z), R('y', a)): sack(B, .52, .24, .40, 41 + i)
        with B.at(T(.02, fy + .20, -2.0), R('y', 84)): sack(B, .62, .22, .40, 47, mat='canvas')
        with B.at(T(-.36, fy, -1.50), R('y', 12)): jerrycan(B)
        with B.at(T(.42, fy, -1.60), R('y', 85)): jerrycan(B)
    drape(B, 'throw', .75, .95, T(-.60, 1.62, -1.25), 9, 'blanketB', b, wall=(-1, 1.0, lambda y, z: .668 + 0 * y))
    seatpt(D, 'bed1', 'sit', (.27, fy + .385 + .08 + .065, -1.0), 180, [D['half'] + .8, 0, -1.2]); seatpt(D, 'bed2', 'sit', (-.29, fy + .367 + .08 + .065, -.95), 180, [-D['half'] - .8, 0, -1.2])
    # simple roof carrier: two bows, a ladder rack and rolls tied straight on
    rackY = 1.84; rack(B, .40, -.44, .52, rackY, (.32, -.36), h=.09, bars=4, feet=lambda z: (b.X(yG) + .022, yG)); B.addbone('spare', 'body', (0, 1.8, 0))
    with B.ctx('rackload', 'rack', 'cargo'):
        with B.at(T(-.18, rackY + .125, -.04), R('y', 25)): spare(B, D, np.eye(4), 'dome', 'lug', 'rack')
        with B.at(T(.34, rackY + .012, -.04), R('y', 90)): rollmat(B, .92, .095, 'blanketA', 12)
        with B.at(T(-.02, rackY + .235, -.05), R('y', 78)): rollmat(B, .70, .075, 'mat', 13)
    return D, b

# ============================================================================================ 1: MULE olive long-bed with the gun
def mule(B):
    D = dict(id=1, seed=13, bow=.012, lean=.0, half=.90, front=2.42, rear=-2.85, zf=1.675, zr=-1.675, track=1.52, trackR=1.52, R=.405, Wt=.225, rim=.215, rail=.56, sill=.52, belt=1.18, nose=.035, archr=.475, archbox=.98, taper=.02, gut=1.835, visz=.80, handle='pull', tl='round', valance=.16,
             side=[(.84, .50), (.872, .56), (.888, .72), (.888, 1.10), (.875, 1.17), (.850, 1.20), (.775, 1.84)], sider=[0, .03, .2, .04, .025, .025, 0], lines=[(1.02, .010, .005), (.68, .010, .005)], rad=(.90, 2.20),
             dents=[(V(-.89, .9, 2.1), .22, .03), (V(.89, .95, .6), .3, .016)])
    b = base(B, D, 'slots', 'lug', flares=(.006, .03)); zA, zB, zC = 1.13, .15, -.28; yG = D['gut']
    top = lambda z: 1.18 - .015 * np.clip((z - 1.1) / 1.3, 0, 1); hx = lambda z: .60 - .13 * np.clip((z - 1.2) / 1.2, 0, 1)
    for s in b.both(): b.fender(s, zA, top, hx, .022, D['archr']); b.arch_flare(s, D['zf'], D['archr'], D['archy'], .045, .026, 'steel')
    feat = lambda x, z: .0 * x + .010 * sstep(.02, -.005, np.abs(np.abs(x) - .17) - .10) * sstep(2.32, 2.24, z) * sstep(1.38, 1.46, z)
    b.hood(1.255, 2.395, hx, lambda z: top(z) + .014, .026, feat, bow=.012, nr=.014)
    B.panel(lambda x, z: b.dent(np.stack([x, 1.205 + .025 * (1 - (x / .86) ** 2) + 0 * z, z], -1)), rect(-.86, 1.10, .86, 1.248, .01), (0, 1, 0), 'paintA', 'cowl', hu=.1, hv=.05, flange=.05)
    # nose: flat sheet with round cut-outs, tall slots pressed in, brush guard
    Sx = b.noseS(); reg = rect(-Sx, .70, Sx, 1.165, .006); slots = [rect(-.50, .775, .50, 1.115, .045)]; rr = reg
    for q in slots: rr = rr.difference(q)
    for s in (1, -1): rr = rr.difference(disc(s * .665, .985, .096))
    f = b.nose(rr, None, bow=.012, lean=.0, r=.007, flange=.03, hu=.05, hv=.05); f2 = b.noseF(.012, 0, -.06); B.panel(f2, rect(-.51, .765, .51, 1.125, .01), (0, 0, 1), 'void', 'blk', .3, .3, 0, 0)
    fb = b.noseF(.012, 0, -.016)
    if B.lod < 2: # welded bar grille, two bars bent, one gone
        for i in range(17):
            if i in (5,): continue
            x = -.47 + i * .0588; P = fb(np.array([x, x + (.012 if i in (4, 6, 11) else 0), x]), np.array([.77, .95, 1.12])); B.sweep(P, circle(.0065, 6 if B.lod == 0 else 3), 'paintA', 'gv', up=(0, 0, 1), caps=False)
        for y in (.86, .945, 1.03): P = fb(np.linspace(.50, -.50, 3), np.full(3, y)); P[:, 2] -= .010; B.sweep(P, rrect(.008, .022, .002, 1), 'paintA', 'gh', caps=False)
    for s in (1, -1):
        with B.at(b.noseM(f, f, s * .665, .985), T(0, 0, .004)): lamp_round(B, .094, 'paintA' if s > 0 else 'chrome')
        with B.at(b.noseM(f, f, s * .665, .815)):
            with B.at(R('x', 90)): B.lathe([(.038, 0), (.036, .014), (.02, .024), (0, .026)], 'amber', 'ind', n=14)
    fv = b.noseF(.012, 0, -.02); B.panel(fv, rect(-Sx + .02, .56, Sx - .02, .694, .01), (0, 0, 1), 'paintA', 'valance', hu=.2, hv=.1, flange=.02)
    b.bumper(2.525, .66, 1.72, [(0, -.085), (.075, -.085), (.082, -.078), (.082, -.07), (.012, -.07), (.012, .07), (.082, .07), (.082, .078), (.075, .085), (0, .085)], bend=.0, mat='paintA', sagx=.010)
    guard(B, 2.56, .60, 1.16, .52)
    for s in (1, -1): hook(B, s * .39, .75, 2.60); B.sweep([(s * .39, .62, 2.28), (s * .39, .64, 2.52)], rrect(.05, .12, .006, 1), 'steel', 'biron')
    plate(B, (.55, .66, 2.545), 0)
    q = lambda y: 1.13 - (y - 1.20) * .30
    of = poly([(zA, .58), (zB, .58), (zB, yG - .012), (q(yG - .012), yG - .012), (q(1.21), 1.21), (zA, 1.18)], .02); wf = loop_window([(q(1.24) - .055, 1.24), (zB + .05, 1.24), (zB + .05, yG - .06), (q(yG - .06) - .05, yG - .06)], .02)
    for s, S_ in ((1, 'L'), (-1, 'R')): b.door('doorF' + S_, s, of, wf, zA - .01, ('gF' + S_, 2, .26 if s < 0 else 0), handle=(zB + .11, 1.06), card='paintA', vent=(.76, .72)); b.mirrorarm(s, 1.08, 1.20, style='loop', L=.24)
    b.backwall(zC, .06, zB, .54, yG - .01, holes=[rect(-.40, 1.32, .40, yG - .12, .03)]); B.glass.append(dict(kind='pane', name='gB', style=2, f=lambda u, v: np.stack([u, v, 0 * u + zC + .012], -1), reg=rect(-.405, 1.315, .405, yG - .115, .03), out=(0, 0, -1), bone=0, M=B.M.copy(), drop=0))
    b.rocker(zA, zB - .12, .50, .572); b.windscreen(1.215, 1.185, yG + .004, 1.015, .035, .03, frame=.05, split=True, style=0); b.wipers(); pillars(b, [(zB, .58, yG)])
    b.roof(1.05, zC - .012, yG, .040, rcorner=.06, ribs=3, p=3.5)
    with B.at(T(.52, 1.0, 1.225)): pass
    # flat long bed: steel frame, timber floor and drop sides on hinges and latches, curved mudguards
    fl = .90; z0, z1 = -.40, -2.85; hw = .90
    with B.ctx('flat', tag='body'):
        for s in b.both():
            B.sweep([(s * (hw - .03), fl - .055, z0), (s * (hw - .03), fl - .055, z1)], channel(.055, .09) if s > 0 else channel(.055, .09), 'paintA', 'edge', edge=.02) if s > 0 else None
            if s < 0:
                with B.at(MIR): B.sweep([((hw - .03), fl - .055, z0), ((hw - .03), fl - .055, z1)], channel(.055, .09), 'paintA', 'edge', edge=.02)
        for z in np.linspace(z0 - .05, z1 + .05, 6 if B.lod < 2 else 2): B.sweep([(-hw + .04, fl - .06, z), (hw - .04, fl - .06, z)], rrect(.05, .07, .005, 1), 'steel', 'xm', caps=False)
        for s in (1, -1): B.sweep([(s * .39, fl - .14, z0 - .05), (s * .39, fl - .14, z1 + .10)], rrect(.05, .10, .005, 1), 'steel', 'sub') if B.lod < 2 else None
        n = 9; w = 2 * (hw - .02) / n
        for i in range(n if B.lod < 2 else 1):
            with B.at(T(-hw + .02 + w * (i + .5) if B.lod < 2 else 0, fl - .008 + .003 * vnoise(V(i * 1.7, 0, 0), 3), (z0 + z1) / 2)): B.box(w - .010 if B.lod < 2 else hw * 2 - .04, .032, z0 - z1 - .02, .005, 'wood', 'plank', 1, sub=2)
        for s in b.both(): # mudguards
            n = B.seg(22, 8); a = np.radians(np.linspace(8, 172, n)); r = D['archr'] + .02; G = np.zeros((n, 4, 3)); xs = [hw - .01, hw - .02, .60, .60]; rs = [r - .035, r, r, r - .02]
            for j in range(4): G[:, j] = np.stack([np.full(n, s * xs[j]), np.minimum(D['archy'] + rs[j] * np.sin(a), fl - .10), D['zr'] + rs[j] * np.cos(a) * 1.02], -1)
            B.grid(b.dent(G.reshape(-1, 3)).reshape(G.shape), 'paintA', 'guard', flip=s < 0, edge=np.tile([0, .02, .1, 0], (n, 1)))
            if B.lod < 2: B.grid(G - V(0, .006, 0), 'steel', 'guardin', flip=s > 0, scale=.5)
        # boards
        def boards(L, M, key, nb=3, h=.40, side=1):
            with B.at(M), B.ctx(key):
                bh = h / nb
                for i in range(nb):
                    with B.at(T(0, .012 + bh * (i + .5), 0), R('x', b.rg.uniform(-.6, .6))): B.box(L, bh - .012, .028, .005, 'paintB', 'bd', 1, sub=6 if B.lod == 0 else 1, deform=lambda p, i=i: p + np.stack([0 * p[:, 0], .004 * vnoise(p * np.array([1.2, 0, 0]) + i * 3, 3), .010 * vnoise(p * np.array([1.1, 0, 0]) + i * 5, 4)], -1))
                if B.lod < 2:
                    m = max(2, int(L / .62) + 1)
                    for x in np.linspace(-L / 2 + .06, L / 2 - .06, m): B.sweep([(x, -.03, .018), (x, h + .008, .018)], rrect(.045, .010, .002, 1), 'steel', 'strap', up=(0, 0, 1)); B.lathe([(0, 0)], 'steel') if False else None
        Lz = z0 - z1 - .02
        for s in (1, -1): boards(Lz, T(s * (hw - .016), fl + .0, (z0 + z1) / 2) @ R('y', 90 * s), 'sideb')
        boards(2 * hw - .09, T(0, fl, z0 - .02) @ R('y', 0), 'headb', 4, .56)
        for s in (1, -1):
            for z in (z0 - .0, (z0 + z1) / 2, z1 + .02):
                with B.at(T(s * (hw - .006), fl + .16, z)): B.box(.05, .50, .05, .006, 'paintA', 'stk', 1)
    B.addbone('tailgate', 'body', (0, fl, z1 + .01))
    with B.ctx('tailgate', 'tailgate', 'body'): boards(2 * hw - .09, T(0, fl, z1 + .012) @ R('y', 180), 'tailb')
    for s in (1, -1):
        b.mudflap(s, .76, D['zr'] - .55, .30, .62, .26)
        with B.ctx('tl', tag='lamp'), B.at(T(s * .70, fl - .13, z1 - .015)): B.box(.26, .10, .03, .006, 'steel', 'hs', 1); [None for _ in [0]]; 
        for j, m in enumerate(('red', 'amber')):
            with B.ctx('tl2', tag='lamp'), B.at(T(s * (.76 - j * .11), fl - .13, z1 - .03), R('x', -90)): B.lathe([(.040, 0), (.040, .012), (.030, .022), (0, .026)], m, 'l', n=14, scale=1.5)
    B.sweep([(-.62, .60, z1 - .02), (.62, .60, z1 - .02)], rrect(.10, .09, .01, 1), 'steel', 'rb', edge=.02); plate(B, (0, fl - .13, z1 - .004), 180); hook(B, 0, .55, z1 - .07, back=True)
    engine(B, D); cabin(B, b, D, 1.17, .50, .965, .55, zback=-.20, seed=6, mat='canvas', spokes=2, r=.22, dashd=.22, dmat='paintA', driver=.39)
    D['tank'] = None
    fy = fl + .012
    # gun pedestal in the bed
    gz = -1.45; D['gun'] = dict(pos=[0, fy + 1.02, gz], yaw=0); gun(B, D, 0, fy, gz)
    with B.ctx('bedload', 'body', 'cargo'):
        with B.at(T(.58, fy, -.86), R('y', 90)): crate(B, .74, .36, .40, 51, key='crA')
        B.addbone('ammo', 'body', (-.58, fy, -.85))
        with B.ctx(None, 'ammo'):
            for i, (x, z, y, a) in enumerate(((-.60, -.80, 0, 90), (-.59, -.79, .292, 87), (-.20, -.66, 0, 3))):
                with B.at(T(x, fy + y, z), R('y', a)): ammocrate(B, 52 + i)
        with B.at(T(.58, fy + .377, -.86), R('y', 90)): folded(B, .60, .36, 2, .035, ['blanketB', 'cloth'], 25)
        for i, (x, z, a, y) in enumerate(((.58, -1.62, 88, 0), (.60, -2.24, 93, 0), (-.60, -2.24, 88, 0), (-.60, -1.62, 91, 0), (.59, -1.95, 90, .17), (-.61, -1.93, 90, .17), (-.28, -2.62, 2, 0), (.30, -2.62, -3, 0), (.0, -2.60, 1, .17))):
            with B.at(T(x, fy + y, z), R('y', a)): sack(B, .60, .22, .36, 60 + i, key='sandbag')
        with B.at(T(-.62, fy + .60, -.95), R('y', 86)): ammobox(B)
        with B.at(T(-.20, fy + .30, -.66), R('y', 80)): ammobox(B)
        with B.at(T(.25, fy, -.62), R('y', 5)): ammobox(B)
        with B.at(T(-.62, fy, -1.27), R('y', 88)): jerrycan(B)
    seatpt(D, 'bed1', 'sit', (.56, fy + .377 + .07 + .065, -.86), -90, [D['half'] + .8, 0, -1.0]); seatpt(D, 'gun', 'gunner', (0, fy + .96, gz - .62), 0, [0, 0, -3.5]); D['seats'][-1]['stand'] = [0, fy, gz - .62]
    rackY = 1.95; rack(B, .92, -.22, .68, rackY, (.80, -.12), h=.13, feet=lambda z: (b.X(yG) + .022, yG), bars=5)
    with B.ctx('rackload', 'rack', 'cargo'):
        with B.at(T(.0, rackY + .125, .08), R('y', 40)): spare(B, D, np.eye(4), 'slots', 'lug', 'rack')
        i0 = len(B.parts)
        with B.at(T(.0, rackY + .012, .64)): rollmat(B, 1.16, .10, 'canvas', 21)
        with B.at(T(.50, rackY + .012, .08), R('y', 90)): rollmat(B, .74, .085, 'blanketB', 22)
        with B.at(T(-.52, rackY + .012, .10), R('y', 88)): sack(B, .70, .20, .28, 71, mat='canvas')
    B.addbone('spare', 'body', (0, rackY, 0))
    # jerrycans on the side of the cab back, shovel along the bed board
    if B.lod < 2:
        with B.ctx('shovel', tag='cargo'):
            xx = -(hw + .028); B.tube([(xx, fl + .27, -.60), (xx, fl + .25, -1.75)], .016, 'wood', 'haft', 8); G = np.zeros((7, 6, 3)); u = np.linspace(-1, 1, 7); v = np.linspace(0, 1, 6); G[..., 2] = -1.72 - .28 * v[None]; G[..., 1] = fl + .25 + .11 * u[:, None] * np.where(v > .7, 1 - ((v - .7) / .3) ** 2 * .8, 1)[None]; G[..., 0] = xx - .012 + .020 * (u[:, None] ** 2); B.grid(G, 'steel', 'bl', flip=False); B.grid(G + V(.004, 0, 0), 'steel', 'blb', flip=True)
    return D, b

# ============================================================================================ 4: BRICK flat-nosed utility, faded red-brown over cream
def brick(B):
    D = dict(id=4, seed=43, half=.82, front=2.12, rear=-2.10, zf=1.225, zr=-1.225, track=1.40, trackR=1.40, R=.355, Wt=.20, rim=.195, rail=.50, sill=.44, belt=1.16, nose=.16, archr=.415, taper=.05, taperz=1.4, gut=1.915, visz=1.66, handle='pull', tl='round',
             side=[(.765, .42), (.805, .49), (.826, .70), (.822, 1.04), (.800, 1.17), (.775, 1.21), (.660, 1.92)], sider=[0, .05, .4, .3, .06, .08, 0], lines=[(1.10, .012, .006)], rad=(.70, 1.92), nosplit=1,
             dents=[(V(.3, .8, 2.1), .22, .03), (V(-.82, .8, .6), .22, .022), (V(.82, .62, 1.7), .12, .016)])
    D['tank'] = dict(c=(-.56, .52, .02), s=(.30, .26, .62))
    b = base(B, D, 'holes', 'road', cap=True, flares=(.026, .035)); zA, zB, zC = 1.80, .78, .40; yG = D['gut']; zn = D['front'] - D['nose']
    # corner strip between door and face, floor-high; face is one crowned sheet
    Sx = b.noseS(); face = rect(-Sx, .50, Sx, 1.165, .01); f = b.noseF(.085, .02)
    grl = rect(-.715, .665, .715, .905, .055); holes = face.difference(grl)
    B.panel(f, holes.intersection(sg.box(-2, .50, 2, 1.02)), (0, 0, 1), 'paintA', 'faceL', hu=.05, hv=.045, r=.008, flange=.045); B.panel(f, face.intersection(sg.box(-2, 1.024, 2, 2)), (0, 0, 1), 'paintB', 'faceU', hu=.05, hv=.04, r=.004, flange=.02)
    fm = b.noseF(.085, .02, .006); x = np.linspace(-Sx + .0, Sx - .0, B.seg(26, 9)); P = fm(x, np.full_like(x, 1.022)); B.sweep(P[::-1], section([(-.004, -.014), (.006, -.011), (.009, 0), (.006, .011), (-.004, .014)], True, 60), 'chrome', 'mould', caps=False, edge=.01) if B.lod < 2 else None
    fb = b.noseF(.085, .02, -.042); inn = grl.buffer(.01); lou = rect(-.40, .70, .40, .87, .015)
    for s in (1, -1): inn = inn.difference(disc(s * .555, .785, .092))
    B.panel(fb, inn.difference(lou), (0, 0, 1), 'paintB', 'band', hu=.07, hv=.05, r=.005, flange=.02)
    fc = b.noseF(.085, .02, -.075); B.panel(fc, lou.buffer(.01), (0, 0, 1), 'void', 'blk', .3, .2, 0, 0)
    if B.lod < 2:
        for i in range(5): x = np.linspace(-.40, .40, 7); P = fb(x, np.full_like(x, .717 + i * .034)); P[:, 2] += .002; B.sweep(P[::-1], section([(-.014, -.011), (.008, -.013), (.011, -.006), (-.008, .012)], True, 40), 'paintB' if i != 2 else 'chrome', 'louv', caps=False, edge=.004)
        for x in (-.2, .2): P = fb(np.full(2, x), np.array([.70, .87])); P[:, 2] += .008; B.sweep(P, rrect(.014, .012, .003, 1), 'paintB', 'lv', up=(0, 0, 1), caps=False)
    for s in (1, -1):
        with B.at(b.noseM(fb, fb, s * .555, .785), T(0, 0, .002)): lamp_round(B, .090, 'chrome')
        with B.at(b.noseM(f, f, s * .60, .955)): marker(B, .15, .042, 'amber')
    b.bumper(2.185, .52, 1.60, [(0, -.07), (.022, -.066), (.034, -.03), (.034, .03), (.022, .066), (0, .07), (-.008, 0)], bend=.17, mat='paintB', sagx=.016, dent_=(-.35, .045, .18)); plate(B, (0, .52, 2.224), 0)
    for s in (1, -1): B.sweep([(s * .39, .50, 1.95), (s * .39, .52, 2.16)], rrect(.03, .08, .006, 1), 'steel', 'biron'); hook(B, s * .30, .44, 2.10)
    # side strip in front of the door
    for s in b.both():
        fs = b.sideF(s); B.panel(fs, rect(zA + .004, .50, zn - .004, 1.165, .006), (s, 0, 0), 'paintA', 'strip', hu=.06, hv=.05)
        cut = disc(D['zf'], D['archy'], D['archr']).union(sg.box(D['zf'] - D['archr'] * .97, -1, D['zf'] + D['archr'] * .97, D['archy'])); b.liner(s, D['zf'], D['archr'], D['archy'], b.X(.8) - .012, .40)
        low = rect(zB - .22, .44, zA + .10, .5, .0)
        B.panel(fs, rounded(poly([(zC + .10, .42), (zA + .12, .42), (zA + .12, .525), (zC + .10, .525)]).difference(cut), .006), (s, 0, 0), 'paintA', 'rocker', hu=.09, hv=.04)
    q = lambda y: 1.80 - (y - 1.21) * .24; cut = disc(D['zf'], D['archy'], D['archr'] + .006)
    of = rounded(poly([(zA, .53), (zB, .53), (zB, yG - .012), (q(yG - .012), yG - .012), (q(1.22), 1.22), (zA, 1.18)], .03).difference(cut), .015); wf = loop_window([(q(1.24) - .055, 1.24), (zB + .055, 1.24), (zB + .055, yG - .065), (q(yG - .065) - .05, yG - .065)], .05)
    for s, S_ in ((1, 'L'), (-1, 'R')): b.door('doorF' + S_, s, of, wf, zA - .01, ('gF' + S_, 1, .30 if s > 0 else 0), handle=(zB + .11, 1.08), card='vinyl', vent=(1.45, 1.42)); b.mirrorarm(s, 1.76, 1.24, style='arm', L=.22)
    b.backwall(zC, .10, zB, .48, yG - .01, holes=[rect(-.50, 1.36, .50, yG - .12, .05)]); B.glass.append(dict(kind='pane', name='gB', style=1, f=lambda u, v: np.stack([u, v, 0 * u + zC + .012], -1), reg=rect(-.505, 1.355, .505, yG - .115, .05), out=(0, 0, -1), bone=0, M=B.M.copy(), drop=0))
    # ledge between the face and the windscreen
    m = B.seg(25, 9); s_ = np.linspace(-Sx + .004, Sx - .004, m); top_ = f(s_, np.full(m, 1.163)); k_ = np.clip(top_[:, 0] / .775, -1, 1); back = np.stack([k_ * .775, np.full(m, 1.176), 2.030 - .11 * np.abs(k_) ** 2.2], -1); G = np.stack([top_ + V(0, -.02, -.004), top_ + V(0, -.002, -.001), top_ + V(0, .004, -.007), top_ * .5 + back * .5 + V(0, .006, 0), back, back + V(0, .004, -.03)], 1); B.grid(G, 'paintB', 'ledge', flip=False, edge=np.tile([0, .004, .012, .03, .02, 0], (m, 1)))
    b.windscreen(1.17, 2.035, yG + .004, 1.80, .11, .08, frame=.055, style=4); b.wipers(); pillars(b, [(zB, .53, yG)]); b.roof(1.845, zC - .012, yG, .065, rcorner=.13, mat='paintB', p=2.4)
    with B.ctx('floor', tag='chassis', uv=.45): B.grid(np.array([[(-.7, .46, zC), (-.7, .46, 2.0)], [(.7, .46, zC), (.7, .46, 2.0)]]), 'steel', 'under', flip=False)
    # drop-side steel bed: three hinged ribbed flaps on a frame
    fl = .84; z0, z1 = .36, -2.10; hw = .83; h = .36
    with B.ctx('flat', tag='body'):
        rib = lambda x, z: b.dent(np.stack([x, fl + .010 * sstep(-.35, .35, np.sin(x * 2 * np.pi / .13)), z], -1)); B.panel(rib, rect(-hw + .03, z1 + .02, hw - .03, z0 - .03), (0, 1, 0), 'paintA', 'fl', hu=.0325 if B.lod == 0 else .1, hv=.5, r=0, flange=0, scale=.85); B.panel(lambda x, z: np.stack([x, 0 * x + fl - .015, z], -1), rect(-hw + .03, z1 + .02, hw - .03, z0 - .03), (0, -1, 0), 'steel', 'fu', .6, .6, 0, 0, scale=.35)
        for s in b.both():
            with B.at(*([] if s > 0 else [MIR])):
                B.sweep([(hw - .03, fl - .05, z0), (hw - .03, fl - .05, z1)], channel(.05, .085), 'paintA', 'edge', edge=.02)
                fp = lambda z, y: b.dent(np.stack([hw + .008 - .009 * sstep(.05, .075, np.abs(y - fl - h / 2 + .03)) * (np.minimum(np.abs(z - z0), np.abs(z - z1)) > .05) * 1.0, y, z], -1)); B.panel(fp, rect(z1 + .02, fl - .01, z0 - .02, fl + h, .012), (1, 0, 0), 'paintA', 'flap', hu=.09, hv=.025, r=.007, flange=.028); B.panel(lambda z, y: b.dent(np.stack([hw - .026 + 0 * y, y, z], -1)), rect(z1 + .02, fl + .0, z0 - .02, fl + h, .012), (-1, 0, 0), 'paintA', 'flapi', hu=.2, hv=.12, r=0, flange=0, scale=.7)
                if B.lod == 0:
                    for z in (z0 - .25, (z0 + z1) / 2, z1 + .25):
                        with B.at(T(hw + .012, fl - .012, z), R('x', 90)): B.lathe([(0, -.06), (.012, -.06), (.012, .06), (0, .06)], 'steel', 'hinge', n=8)
                    for z in (z0 - .04, z1 + .04):
                        with B.at(T(hw + .016, fl + h - .07, z)): B.box(.02, .035, .09, .006, 'steel', 'latch', 1)
                n = B.seg(20, 8); a = np.radians(np.linspace(6, 174, n)); r = D['archr'] + .01; G = np.stack([np.stack([np.full(n, xx), np.minimum(D['archy'] + rr * np.sin(a), fl - .10), D['zr'] + rr * np.cos(a)], -1) for xx, rr in ((hw - .01, r - .03), (hw - .02, r), (.52, r))], 1); B.grid(G, 'paintA', 'guard', flip=False, edge=np.tile([0, .02, .1], (n, 1))); B.grid(G - V(0, .006, 0), 'steel', 'gin', flip=True, scale=.5) if B.lod < 2 else None
        for z in np.linspace(z0 - .1, z1 + .1, 5 if B.lod < 2 else 2): B.sweep([(-hw + .04, fl - .06, z), (hw - .04, fl - .06, z)], rrect(.05, .07, .005, 1), 'steel', 'xm', caps=False)
        for s in (1, -1): B.sweep([(s * .39, fl - .16, z0), (s * .39, fl - .16, z1 + .10)], rrect(.05, .16, .005, 1), 'steel', 'sub') if B.lod < 2 else None
        # headboard frame of tube + mesh
        B.tube(smoothpath([(hw - .03, fl - .03, z0 - .02), (hw - .03, fl + .86, z0 - .02), (-hw + .03, fl + .86, z0 - .02), (-hw + .03, fl - .03, z0 - .02)], .10, 4), .019, 'paintA', 'hf', 9)
        for y in (.30, .58): B.tube([(-hw + .03, fl + y, z0 - .02), (hw - .03, fl + y, z0 - .02)], .013, 'paintA', 'hfb', 7, caps=False)
        if B.lod == 0:
            for x in np.linspace(-hw + .1, hw - .1, 9): B.tube([(x, fl, z0 - .02), (x, fl + .86, z0 - .02)], .007, 'paintA', 'hfv', 5, caps=False)
        B.panel(lambda x, y: b.dent(np.stack([x, y, 0 * x + z0 - .012], -1)), rect(-hw + .03, fl, hw - .03, fl + .30, .01), (0, 0, -1), 'paintA', 'hfp', hu=.3, hv=.2); B.panel(lambda x, y: b.dent(np.stack([x, y, 0 * x + z0 - .012], -1)), rect(-hw + .03, fl, hw - .03, fl + .30, .01), (0, 0, 1), 'paintA', 'hfq', hu=.3, hv=.2, offset=.014, r=0, flange=0)
    B.addbone('tailgate', 'body', (0, fl, z1 + .0)); xg = hw - .03
    with B.ctx('tailgate', 'tailgate', 'body'): B.panel(lambda x, y: b.dent(np.stack([x, y, z1 - .012 + .009 * sstep(.05, .075, np.abs(y - fl - h / 2 + .03)) * (np.abs(x) < xg - .05)], -1)), rect(-xg, fl - .01, xg, fl + h, .012), (0, 0, -1), 'paintA', 'tg', hu=.09, hv=.025, r=.007, flange=.028); B.panel(lambda x, y: b.dent(np.stack([x, y, 0 * x + z1 + .022], -1)), rect(-xg, fl - .01, xg, fl + h, .012), (0, 0, 1), 'paintA', 'tgi', hu=.2, hv=.12, r=0, flange=0, scale=.7)
    for s in (1, -1):
        b.mudflap(s, .70, D['zr'] - .48, .27, .60, .22)
        with B.ctx('tl2', tag='lamp'), B.at(T(s * .66, fl - .14, z1 - .02), R('x', -90)): B.lathe([(.045, 0), (.045, .014), (.034, .024), (0, .028)], 'red', 'l', n=14, scale=1.5); B.lathe([(.054, -.03), (.054, .010), (.045, .014)], 'steel', 'h', n=14)
    B.sweep([(-.60, .56, z1 + .0), (.60, .56, z1 + .0)], rrect(.08, .08, .01, 1), 'paintA', 'rb', edge=.02); plate(B, (.0, fl - .14, z1 + .0), 180)
    engine(B, D, 1.0); 
    D['whY'], D['whZ'] = .27, .40; cabin(B, b, D, 1.90, 1.24, 1.055, .55, zback=.48, seed=8, whtilt=48, spokes=2, r=.21, dashd=.16, tunnel=False, dashy=1.15, driver=.38, mat='vinyl', dmat='paintB')
    with B.ctx('enginebox', tag='interior', uv=.7), B.at(T(0, .72, 1.02)): B.box(.62, .44, .72, .05, 'rubbermat', 'eb', 2)
    fy = fl + .012
    with B.ctx('bedload', 'body', 'cargo'):
        B.addbone('barrel', 'body', (-.42, fy, -1.72))
        with B.ctx(None, 'barrel'), B.at(T(-.46, fy, -1.72), R('y', 50)): barrel(B)
        with B.at(T(.44, fy, .02), R('y', 0)): crate(B, .60, .36, .42, 81, key='crA')
        with B.at(T(-.42, fy, .02), R('y', 2)): crate(B, .58, .34, .42, 82, key='crB')
        with B.at(T(.44, fy + .377, .02)): folded(B, .54, .38, 2, .036, ['blanketA', 'blanketB'], 35)
        with B.at(T(-.42, fy + .357, .02)): folded(B, .54, .38, 2, .036, ['blanketB', 'cloth'], 36)
        with B.at(T(.44, fy, -1.60), R('y', 88)): rollmat(B, .85, .11, 'mat', 32)
        with B.at(T(-.66, fy, -.66), R('y', 90)): jerrycan(B)
        B.addbone('ammo', 'body', (.55, fy, -.75))
        with B.ctx(None, 'ammo'):
            for i, (x, z, y, a) in enumerate(((.57, -.80, 0, 90), (.55, -.79, .292, 93))):
                with B.at(T(x, fy + y, z), R('y', a)): ammocrate(B, 87 + i)
        with B.at(T(.08, fy, -1.55), R('y', 86)): sack(B, .62, .24, .40, 85)
        with B.at(T(-.55, fy, -1.12), R('y', 12)): bucket(B)
    B.addbone('spare', 'body', (0, fy, -.8))
    with B.ctx(None, 'spare'), B.at(T(-.05, fy + .11, -.82), R('y', 33)): spare(B, D, np.eye(4), 'holes', 'road', 'spare')
    seatpt(D, 'bed1', 'sit', (.44, fy + .377 + .07 + .065, .0), 180, [D['half'] + .8, 0, -.4]); seatpt(D, 'bed2', 'sit', (-.42, fy + .357 + .07 + .065, .0), 180, [-D['half'] - .8, 0, -.4])
    drape(B, 'throw', .66, .8, T(.82, 1.55, -1.45), 11, 'cloth', b, wall=(1, 1.17, lambda y, z: .872 + 0 * y))
    rackY = 2.055; rack(B, 1.62, .46, .60, rackY, (1.50, .56), h=.15, feet=lambda z: (b.X(yG) + .022, yG), bars=5)
    with B.ctx('rackload', 'rack', 'cargo'):
        i0 = len(B.parts)
        with B.at(T(.25, rackY + .012, .92), R('y', 90)): sack(B, .74, .26, .44, 91)
        with B.at(T(-.25, rackY + .012, .94), R('y', 90)): crate(B, .66, .24, .44, 92, key='crR')
        C = tarp_over(B, 'load', 1.30, 1.15, T(.0, rackY + .45, .92), 13, (58, 50), i0=i0, stiff=1.1)
        if B.lod < 1: net_over(B, C, -.56, .56, .47, 1.36)
        with B.at(T(.0, rackY + .012, 1.48)): rollmat(B, 1.0, .080, 'mat', 41)
    return D, b

# ================================================================================================= small shared assemblies
def hook(B, x, y, z, back=False):
    if B.lod: return
    k = -1 if back else 1; P = [(x, y + .04, z - k * .08), (x, y + .03, z), (x, y, z + k * .045), (x, y - .035, z + k * .025), (x, y - .035, z - k * .015)]; B.tube(smoothpath(P, .02, 3), .0105, 'steel', 'hook', 7)
def plate(B, p, yaw):
    """blank, dirty number plate blank (no marks)"""
    if B.lod > 1: return
    with B.ctx('plate', tag='body'), B.at(T(*p), R('y', yaw), R('z', 2)): B.box(.40, .11, .006, .002, 'zinc', 'pl', 1, faces='xXyYZ')
def pillars(b, lst):
    """dark B pillar behind the door gaps"""
    B = b.B
    for z, y0, y1 in lst:
        for s in b.both(): y = np.linspace(y0 - .03, y1, B.seg(6, 2)); B.sweep(np.stack([s * (b.side(y, np.full_like(y, z)) - .055), y, np.full_like(y, z)], -1), rrect(.07, .045, .006, 1), 'paintA', 'bp', up=(0, 0, 1), caps=False, edge=.03)
def snorkel(B, b, s, z, ytop):
    x = float(b.side(np.array(1.0), np.array(z)))
    with B.ctx('snorkel', tag='body'): 
        P = smoothpath([(s * (x - .02), .98, z + .22), (s * (x + .035), .99, z + .20), (s * (x + .035), 1.10, z + .02), (s * (x - .10), ytop, z - .40)], .06, 3); B.sweep(P, rrect(.055, .075, .02, 2), 'plastic', 'sn', up=(0, 0, 1)); 
        with B.at(T(s * (x - .10), ytop + .03, z - .39)): B.box(.09, .12, .13, .03, 'plastic', 'hd', 2)
def bedrail(B, X, y0, y1, z0, z1, posts, cross=True):
    q = B.lod
    with B.ctx('bedrail', tag='body', uv=.8):
        P = [(X, y1, z1), (X, y1, z0), (-X, y1, z0), (-X, y1, z1)]; B.tube(smoothpath([(X, y0 - .01, z1)] + P + [(-X, y0 - .01, z1)], .05, 4 if q == 0 else 1), .017, 'steel', 'top', 9)
        ym = (y0 + y1) / 2 + .01; B.tube(smoothpath([(X, ym, z1), (X, ym, z0), (-X, ym, z0), (-X, ym, z1)], .05, 3 if q == 0 else 1), .012, 'steel', 'mid', 7)
        for z in posts[:-1]:
            for s in (1, -1): B.tube([(s * X, y0 - .01, z), (s * X, y1, z)], .014, 'steel', 'post', 7, caps=False)
        for x in (-.28, .28): B.tube([(x, y0 - .3, z0), (x, y1, z0)], .012, 'steel', 'pf', 6, caps=False)
        if q == 0:
            for z in posts:
                for s in (1, -1):
                    with B.at(T(s * X, y0 + .006, z)): B.box(.07, .008, .07, .002, 'steel', 'foot', 1)
def sport(B, X, y0, y1, z, lamps=4):
    with B.ctx('sport', tag='body', uv=.9):
        B.tube(smoothpath([(X, y0 - .30, z), (X - .03, y1 - .1, z), (X - .12, y1, z), (-X + .12, y1, z), (-X + .03, y1 - .1, z), (-X, y0 - .30, z)], .12, 5 if B.lod == 0 else 2), .028, 'steel', 'hoop', 10)
        for s in (1, -1): B.tube(smoothpath([(s * (X - .05), y1 - .16, z), (s * (X - .01), y0 + .02, z - .62)], .05, 2), .021, 'steel', 'stay', 8)
        for i in range(lamps):
            x = (i - (lamps - 1) / 2) * .27
            if i == 2: # broken-off lamp: bracket only
                B.sweep([(x, y1 + .02, z), (x, y1 + .08, z)], rrect(.03, .02, .004, 1), 'steel', 'brk') if B.lod == 0 else None; continue
            with B.at(T(x, y1 + .11, z + .02), R('x', 5 * ((i % 2) * 2 - 1))):
                with B.at(R('x', 90)): B.lathe([(0, -.075), (.04, -.07), (.075, -.02), (.080, .0)], 'plastic', 'can', n=20)
                lamp_round(B, .072, 'chrome', deep=.05)
def guard(B, z, y0, y1, X):
    with B.ctx('guard', tag='body', uv=.9):
        B.tube(smoothpath([(X, y0, z), (X, y1 - .04, z + .06), (X - .10, y1, z + .06), (-X + .10, y1, z + .06), (-X, y1 - .04, z + .06), (-X, y0, z)], .08, 4 if B.lod == 0 else 1), .024, 'steel', 'loop', 10)
        for y in ((.80, .98) if B.lod < 2 else (.9,)): B.tube([(-X, y, z + .035), (X, y, z + .035)], .015, 'steel', 'x', 7, caps=False)
        for x in (-.2, .2): B.tube([(x, y0 + .08, z + .03), (x, y1, z + .06)], .015, 'steel', 'v', 7, caps=False)
def bucketpot(B):
    with B.ctx('pot', tag='cargo'): B.lathe([(0, 0), (.10, .0), (.125, .02), (.13, .13), (.137, .135), (.132, .138), (.120, .13), (.118, .02), (0, .015)], 'steel', 'pot', n=22)
def ammobox(B):
    with B.ctx('ammobox', tag='cargo', share=True), B.at(T(0, .095, 0)):
        B.box(.155, .17, .28, .010, 'ammo', 'b', 2)
        with B.at(T(0, .088, 0)): B.box(.165, .022, .29, .006, 'ammo', 'lid', 1)
        if B.lod == 0:
            B.tube(smoothpath([(0, .098, -.07), (0, .125, -.055), (0, .125, .055), (0, .098, .07)], .015, 2), .006, 'steel', 'h', 6)
            with B.at(T(0, .04, .143)): B.box(.05, .07, .008, .002, 'steel', 'clasp', 1)
def tarp_over(B, name, sx, sz, M, seed, res, i0, stiff=1.5, mat='tarp'):
    """tarp thrown over the load; simulated once on the LOD0 geometry, all lods reuse it"""
    key = (id_(B), name); x, y, z = M[:3, 3]
    if B.lod == 0: CACHE[key] = height_of(B, x - sx, x + sx, z - sz, z + sz, .02)
    M = M.copy(); M[1, 3] = CACHE[key][2].max() + .05; return cloth(B, sx, sz, M, CACHE[key], mat, name, res, stiff=stiff, seed=seed)
CACHE = {}; CUR = [None]
def id_(B): return CUR[0]
def drape(B, name, sx, sz, M, seed, mat, b, pin=None, wall=None):
    key = (id_(B), name); x, y, z = M[:3, 3]
    if B.lod == 0: CACHE[key] = height_of(B, x - sx - .2, x + sx + .2, z - sz, z + sz, .02)
    M = M.copy(); H = CACHE[key]; M[1, 3] = H[2][np.abs(H[0] - x) < sx / 2].max() + .04; return cloth(B, sx, sz, M, H, mat, name, (38, 46), stiff=.6, seed=seed, wall=wall)
def net_over(B, C, x0, x1, z0, z1):
    from scipy.interpolate import griddata
    P = C.reshape(-1, 3); gx, gz = np.linspace(x0, x1, 80), np.linspace(z0, z1, 80); X, Z = np.meshgrid(gx, gz, indexing='ij'); H = griddata(P[:, [0, 2]], P[:, 1], (X, Z), 'linear', fill_value=np.nan); H = np.where(np.isnan(H), P[:, 1].min(), H)
    from scipy.ndimage import maximum_filter, gaussian_filter; H = np.maximum(gaussian_filter(maximum_filter(H, 3), 1.2), H); from scipy.interpolate import RegularGridInterpolator; f = RegularGridInterpolator((gx, gz), H, bounds_error=False, fill_value=None); rope_net(B, lambda x, z: f(np.stack([x, z], -1)) + .004, x0, x1, z0, z1, .165, .0055)
def ties(B, C, zz, X):
    from scipy.interpolate import griddata
    P = C.reshape(-1, 3)
    for _, z in zz:
        x = np.linspace(-X, X, 40); h = griddata(P[:, [0, 2]], P[:, 1], (x, np.full(40, z)), 'nearest'); from scipy.ndimage import gaussian_filter1d, maximum_filter1d; h = gaussian_filter1d(maximum_filter1d(h, 5), 1.5) + .006; h[0] = h[-1] = P[:, 1].min() + .01; B.tube(np.stack([x, h, np.full(40, z)], -1), .006, 'rope', 'tie', 5)
def gun(B, D, x, y, z):
    """pedestal only (part of the truck mesh); the weapon itself is a separate node pair gunYaw / gunPitch"""
    with B.ctx('pedestal', tag='gun'):
        with B.at(T(x, y, z)):
            B.lathe([(.20, 0), (.20, .014), (.075, .018), (.055, .05), (.048, .10), (.044, .80), (.060, .81), (.060, .90), (0, .90)], 'gunmetal', 'post', n=18)
            if B.lod < 2:
                for i in range(4):
                    a = np.radians(45 + 90 * i); B.sweep([(.17 * np.cos(a), .012, .17 * np.sin(a)), (.045 * np.cos(a), .30, .045 * np.sin(a))], rrect(.010, .05, .002, 1), 'gunmetal', 'gus', up=(-np.sin(a), 0, np.cos(a)))
    B.addbone('gunYaw', 'body', (x, y + .90, z)); B.addbone('gunPitch', 'gunYaw', (x, y + 1.02, z))
DESIGNS = [scout, mule, ochre, pearl, brick]
