"""Turns the dense garments / skin into game meshes: decimate -> unwrap -> pack -> bake -> LODs -> GLB + atlases.
   python3 forge.py skin | cloth   (each < 3 min, ~1 GB)"""
from gear import *; from skin import *; from lib.bake import *
from lib.glb import Glb
OUT = HERE + '../../../public/assets/human/'
TOP, LEGS, HEADC, SECOND, WEB, LEATHER, SOLE, HARD, LACE, SKIN, EYEM, HAIR = range(12)
sg = lambda P: np.sign(P[:, 0])
class Part:
    def __init__(s, name, V, F, slot, tris, chart=None, P0=None, paint=None, weights=None, sway=None, dens=1., imp=None, bulge=None, sub=0, page=0, C=None, ao_ctx=None, aodist=.10, inst=None, double=False):
        P0 = V if P0 is None else P0
        for _ in range(sub): V, F, P0 = loop_subdivide(V, F, P0)
        if bulge is not None: N = vnormals(V, F); V = V + N * bulge(P0, N)[:, None]
        s.name, s.V, s.F, s.P0, s.slot, s.tris, s.dens, s.page, s.double = name, V, F, P0, slot, tris, dens, page, double; s.paint = paint; s.wf = weights or WT.weights; s.sway = sway; s.imp = imp; s.chart = chart; s.C = C; s.ao_ctx = ao_ctx; s.aod = aodist; s.inst = inst
    def low(s):
        V, F = weld(s.V, s.F, 2e-6); w = s.imp(V) if s.imp else None
        Vl, Fl = decimate(V, F, s.tris[0], w); Vl, Fl = weld(Vl, Fl, 1e-6); n = vnormals(Vl, Fl); c = Vl[Fl].mean(1); fn = np.cross(Vl[Fl[:, 1]] - Vl[Fl[:, 0]], Vl[Fl[:, 2]] - Vl[Fl[:, 0]]); fn /= np.maximum(np.linalg.norm(fn, axis=1, keepdims=True), 1e-12)
        ch = s.chart(c, fn) if s.chart else boxchart(c, fn); s.Vl, s.Fl = Vl, Fl; s.uv = unwrap(Vl, Fl, clean_chart(Fl, ch.astype(int), len(Vl))); print(f'  {s.name}: hi {len(F)} low {len(Fl)}', flush=True)
def clean_chart(F, ch, n, it=4):
    """majority filter so chart borders are not ragged"""
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); k = np.sort(e, 1); key = k[:, 0].astype(np.int64) * n + k[:, 1]; o = np.argsort(key, kind='stable'); f = np.tile(np.arange(len(F)), 3)[o]; key = key[o]; m = key[1:] == key[:-1]; a, b = f[:-1][m], f[1:][m]; A = sp.coo_matrix((np.ones(len(a) * 2), (np.r_[a, b], np.r_[b, a])), (len(F),) * 2).tocsr()
    for _ in range(it):
        u = np.unique(ch); cnt = np.stack([A @ (ch == q).astype(float) + 1.2 * (ch == q) for q in u], 1); ch = u[cnt.argmax(1)]
    from scipy.sparse.csgraph import connected_components
    same = ch[a] == ch[b]; B = sp.coo_matrix((np.ones(same.sum()), (a[same], b[same])), (len(F),) * 2); return connected_components(B, directed=False)[1]
def boxchart(c, n): a = np.abs(n).argmax(1); return a * 2 + (np.take_along_axis(n, a[:, None], 1)[:, 0] > 0)
def ch_top(c, n):
    R = WT.region(c); arm = R[:, 1] + R[:, 2] > .5; t, lat, q = armt(c); z = np.where(arm, c[:, 2] - J['foreArmL'][2] , c[:, 2] + .004); return np.where(arm, 2 + 2 * (c[:, 0] > 0), 0) + (z > 0)
def ch_legs(c, n): return 2 * (c[:, 0] > 0) + (c[:, 2] > .0)
def ch_head(c, n):
    em = ear_mask(c); u, v, o = ear_local(c); no = n[:, 0] * np.sign(c[:, 0]); neck = c[:, 1] < 1.548 + .50 * np.clip(.055 - c[:, 2], 0, .1); inner = (c[:, 2] > .05) & (n[:, 2] < -.35); r = np.where(c[:, 2] > -.004, 0, 1); r = np.where(neck, np.where(c[:, 2] > -.012, 2, 3), r); r = np.where(em, 4 + 2 * (c[:, 0] > 0) + (no > -.05), r); return np.where(inner & ~em & ~neck, 9, r)
def ch_hand(c, n):
    nn = np.array([.7071, .7071, 0]); d = (n @ nn) ; th = np.min([np.linalg.norm(c - lerp(L('thumb1'), L('thumbEnd'), t), axis=1) for t in np.linspace(.25, 1, 8)], 0) < .017; k = d + .0 > .0; return np.where(th, 2 + (n @ np.array([.55, .55, .62]) > 0), k)
def ch_round(k): return lambda c, n: np.floor(((np.arctan2(c[:, 0], c[:, 2]) / (2 * np.pi)) % 1) * k).astype(int) + np.where(np.abs(n[:, 1]) > .8, 10 + (n[:, 1] > 0), 0)
def ch_turban(c, n): return np.where((c[:, 1] > 1.752), 9, 2 * (c[:, 0] > 0) + (c[:, 2] > 0))
# ---- garment weights
def w_skirt(P, y0, y1, k, spread=.09):
    W = WT.weights(P); arm = WT.region(P)[:, 1:3].sum(1); y = P[:, 1]; a = k * ss(y0, y1, y) * (1 - arm); s = ss(-spread, spread, P[:, 0]); B = np.zeros_like(W); B[:, BI['hips']] = 1 - a; B[:, BI['thighL']] = a * s; B[:, BI['thighR']] = a * (1 - s); m = (ss(y0 + .04, y0 - .04, y) * (1 - arm))[:, None]; return W * (1 - m) + B * m
def w_bone(b): 
    def f(P): W = np.zeros((len(P), len(BONES))); W[:, BI[b]] = 1; return W
    return f
def w_torso(P): 
    W = np.zeros((len(P), len(BONES))); y = P[:, 1]
    for n, w in WT.chain(y, ['hips', 'spine', 'chest', 'upperChest'], [1.045, 1.175, 1.315], [.055, .055, .055]).items(): W[:, BI[n]] += w
    return W
def w_strap(P): W = WT.weights(P); return W * .6 + w_torso(P) * .4
def w_scarf(P):
    W = np.zeros((len(P), len(BONES))); y = P[:, 1] + .30 * P[:, 2]; h = ss(1.535, 1.60, y); n = ss(1.44, 1.53, y); W[:, BI['head']] = h; W[:, BI['neck']] = (1 - h) * n; W[:, BI['upperChest']] = (1 - h) * (1 - n); return W
def w_sleeve_off(P): return WT.weights(P, fingers=False)
# ---- texel level sewing
def line(s, w): return np.exp(-(s / w) ** 2)
class Sew:
    def __init__(s, P0, N): s.P, s.N = P0, N; s.h = np.zeros(len(P0)); s.a = np.ones(len(P0)); s.k = np.zeros(len(P0)); s.n = Noise(201)
    def seam(s, d, m=1., stitch=.0042, puck=1.):
        """d signed distance (m) to the seam; felled seam with a pucker and one stitch row"""
        g = line(d, .0016) * m; s.h -= .0009 * g; s.a *= 1 - .20 * g; pk = s.n(s.P, 150, 3.); s.h += puck * .0007 * pk * line(d, .011) * m; st = line(np.abs(d) - stitch, .0010) * m; s.h -= .00045 * st; s.a *= 1 - .13 * st; s.h += .0006 * ss(.0, .0015, d) * ss(stitch * 1.7, stitch * 1.4, d) * m; return s
    def patch(s, d, m=1., up=.0016, stitch=.004):
        """sewn-on patch: d < 0 inside"""
        s.h += up * ss(.0012, -.0012, d) * m; s.a *= 1 - .24 * line(d - .0008, .0016) * m; st = line(d + stitch, .0010) * m; s.h -= .0005 * st; s.a *= (1 - .13 * st); s.a *= 1 + .07 * line(d + .0015, .0016) * m; s.h += .0005 * s.n(s.P, 160, 9.) * line(d + stitch, .008) * m; return s
    def button(s, r, m=1., R=.0058):
        d = r / R; s.h += .0016 * ss(1.05, .85, d) * m - .0010 * ss(.72, .6, d) * m; on = ss(1.05, .95, d) * m; s.k = np.maximum(s.k, on); hole = line((d - .24) / .1, 1.); s.a *= 1 - .4 * line((d - 1.12) / .15, 1.) * m; return s
def rrect(u, v, w, h, r=.006): x = np.abs(u) - w / 2 + r; y = np.abs(v) - h / 2 + r; return np.hypot(np.maximum(x, 0), np.maximum(y, 0)) + np.minimum(np.maximum(x, y), 0) - r
def flap(u, v, w, h, pt=.012): return np.maximum(rrect(u, v, w, h + .02, .004), -(v + h / 2 - pt * (1 - np.abs(u) / (w / 2)) * -1 + pt) * .9)
def sew_top(kind):
    big = kind == 'jacket'
    def f(P, N):
        S = Sew(P, N); x, y, z = P.T; R = WT.region(P); arm = R[:, 1] + R[:, 2]; t, lat, q = armt(P); fr = (z > .0) * ss(.5, .4, arm); bk = (z < .0) * ss(.5, .4, arm); ax = np.abs(x); nn = np.array([.80, -.42, 0]) / np.linalg.norm([.80, -.42]); sh = q @ nn
        # shoulder / armscye, sleeve and side seams
        S.seam(sh + .010, ss(.13, .10, lat) * (t < .12)); S.seam(P[:, 2] + .016 + .0 * t, (arm > .6) * (q @ [.7071, .7071, 0] < 0)); S.seam(z + .004, (arm < .4) * (ax > .10) * (y < 1.32))
        if kind != 'tunic': S.seam(y - (1.395 - .10 * ax), bk * (ax < .20)); S.seam(y - 1.412 + .12 * ax, fr * (ax < .2) * (ax > .04))
        # front placket and buttons
        y0 = 1.215 if kind == 'tunic' else .7; pw = .034 if not big else .046; m = fr * (y > y0 - .004); S.patch(np.maximum(np.abs(x + .002) - pw / 2, y0 - y), m, .0018, .0035)
        ys = np.arange(1.415, max(y0, .86), -.082) if not big else np.arange(1.40, .86, -.105)
        if big: S.h -= .0016 * line(x + .002 + pw / 2 - .002, .002) * m
        else: [S.button(np.hypot(x + .002, y - q_), fr) for q_ in (ys if kind != 'tunic' else (1.41, 1.33, 1.25))]
        pk = [] if kind == 'tunic' else [(.083, 1.300, .106, .128, .050)]
        if big: pk = [(.086, 1.300, .116, .136, .054), (.098, .925, .150, .165, .060)]
        if kind == 'tunic': pk = []; S.patch(np.maximum(rrect(x - .075, y - 1.285, .095, .11, .012), 0 * x - 1), fr)
        for cx, cy, w, h, fl in pk:
            u = ax - cx; v = y - cy; S.patch(rrect(u, v, w, h, .008), fr, .0018); d = rrect(u, v - h / 2 + fl / 2 - .006 + .10 * (.5 * w - np.abs(u)) * -0, w + .008, fl + .014 * (1 - np.abs(u) / (w / 2)) * 1.0, .004); S.patch(d, fr, .0022); S.button(np.hypot(u, v - h / 2 + fl * .78), fr)
        if kind in ('shirt', 'jacket'): el = np.sqrt(((t - .29) / .085) ** 2 + (q @ np.array([.7071, .7071, 0]) / .055) ** 2); S.patch((el - 1) * .05, (P[:, 2] < -.02) * (arm > .5)); 
        if kind in ('shirt', 'jacket'):
            sl = .505 if kind == 'shirt' else .515; S.seam(t - (sl - .058), arm > .5); S.seam(t - (sl - .004), arm > .5); S.button(np.hypot(t - sl + .028, P[:, 2] + .035), (arm > .5) * (N @ [.7071, .7071, 0] < .6)); S.seam(P[:, 2] + .045, (arm > .5) * (t > sl - .13) * (t < sl - .05) * (N @ [-.7071, -.7071, 0] < 0), puck=.5)
        if kind == 'rolled': [S.seam(t - q_, arm > .5) for q_ in (.232, .252)]; S.h += .0025 * ss(.224, .230, t) * (arm > .5)
        if kind == 'tunic': S.seam(t - .487, arm > .5); S.patch(.018 - np.abs(z - .004), (y < .82) * (ax > .1) * -1. * 0)
        hem = dict(shirt=0, rolled=.855, jacket=.825, tunic=.535)[kind]
        if hem: S.seam(y - hem - (.022 if kind != 'tunic' else .028), arm < .4)
        if big: S.seam(y - 1.075, arm < .4, puck=2.); u = ax - .115; S.patch(rrect(z + .015, (ax - .135), .040, .11, .01), (y > 1.42) * (arm < .75), .0025); S.button(np.hypot(z + .015, ax - .098), (y > 1.42))
        return S
    return f
def bulge_top(kind):
    def f(P, N):
        x, y, z = P.T; ax = np.abs(x); fr = ss(-.01, .02, z); h = 0 * x
        for cx, cy, w, hh, b in {'shirt': [(.083, 1.30, .106, .128, .006)], 'rolled': [(.083, 1.30, .106, .128, .006)], 'jacket': [(.086, 1.30, .116, .136, .008), (.098, .925, .15, .165, .014)], 'tunic': []}[kind]: d = rrect(ax - cx, y - cy, w, hh, .012); h += b * ss(.002, -.028, d) * fr + .003 * ss(.002, -.002, rrect(ax - cx, y - cy - hh / 2 + .024, w + .006, .056, .004)) * fr
        return h
    return f
def sew_legs(kind):
    def f(P, N):
        S = Sew(P, N); x, y, z = P.T; ax = np.abs(x); out = ss(0, 1, (ax - .11) / .02); S.seam(y - 1.004, 1. * (y > .9)); S.seam(z - .002, (ax > .10) * (y < 1.0)); S.seam(z - .002, (ax < .10) * (y < .84)); S.seam(x, (z < 0) * (y > .82) * (y < 1.0)); S.seam(x - .003, (z > 0) * (y > .84) * (y < 1.0)); S.seam(x - .032 + .10 * np.clip(.90 - y, 0, 1), (z > 0) * (y > .87) * (y < 1.0), puck=.4)
        if kind == 'trousers':
            m = (ax > .135) * 1.; u = z - .006; v = y - .665; S.patch(rrect(u, v, .165, .19, .010), m, .0022); S.patch(rrect(u, v - .072, .172, .062, .006), m, .0026); [S.button(np.hypot(u - q, v - .052), m) for q in (-.055, .055)]; S.seam(u, m * (np.abs(v + .02) < .075), puck=.3)
            S.patch(np.maximum(np.abs(ax - .106) - .066, np.abs(y - .505) - .115), (z > .01), .0014); S.patch(np.abs(ax - (.128 + .30 * (y - .94))) - .0025, (z > .02) * (y > .87) * (y < 1.0), .001); S.patch(rrect(ax - .078, y - .925, .11, .10, .012), (z < -.03), .0014)
            for q in (.03, .12): S.patch(rrect(ax - q, y - 1.004, .013, .058, .002), 1., .0022)
        else: S.seam(y - .128); S.seam(ax - .102, (z > 0) * (y < .8) * 0)
        return S
    return f
def bulge_legs(P, N):
    x, y, z = P.T; ax = np.abs(x); m = ss(.125, .14, ax); return m * (.015 * ss(.002, -.045, rrect(z - .006, y - .665, .165, .19, .02)) + .004 * ss(.002, -.002, rrect(z - .006, y - .737, .170, .060, .004)))
def sew_plain(rimd=None, seams=()):
    def f(P, N):
        S = Sew(P, N)
        for s_ in seams: S.seam(s_(P), puck=.5)
        return S
    return f
def bake_parts(parts, page, size, res):
    """fills res[name] with final per part arrays; returns atlas maps"""
    T = Texels(size); uvs = pack_uv([(p.Vl, p.Fl, p.uv, p.dens) for p in parts], .0025)
    for p, uv in zip(parts, uvs):
        p.uvp = uv; Nl = vnormals(p.Vl, p.Fl); Nh = vnormals(p.V, p.F); A = adjacency(len(p.V), p.F)
        if p.C is None: S1 = smooth(p.V, p.F, 3, .5, None, None, A); C = smooth_attr(((S1 - p.V) * Nh).sum(1), p.F, len(p.V), 4, .5, A); C = C / (np.abs(C).std() * 1.6 + 1e-9)
        else: C = p.C
        cv = [(p.V, p.F)] + ([p.ao_ctx] if p.ao_ctx is not None else []); o = 0; VV, FF = [], []
        for v, f in cv: VV.append(v); FF.append(f + o); o += len(v)
        bv = BVH(np.concatenate(VV), np.concatenate(FF)); ao = bv.ao(p.V, Nh, 28, p.aod, .0012); ao = smooth_attr(ao, p.F, len(p.V), 2, .5, A)
        hi = Hi(p.V, p.F, Nh, .010, P0=p.P0, C=np.clip(C, -4, 4), ao=ao); t = T.part(p.Vl, Nl, p.Fl, uv); iw = hi.near(t['P'], t['N']); n = hi.get('N', iw); n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-9); tn = T.tangent(t, n); c = hi.get('C', iw); a = hi.get('ao', iw); P0 = hi.get('P0', iw)
        e1 = uv[:, 1] - uv[:, 0]; e2 = uv[:, 2] - uv[:, 0]; mpp = np.sqrt(area(p.Vl, p.Fl).sum() / (np.abs(e1[:, 0] * e2[:, 1] - e1[:, 1] * e2[:, 0]).sum() / 2)) / size
        if page == 'skin': d = p.paint(P0, n, c); h = d['h']; T.put('alb', t, d['alb'] * (.72 + .28 * a)[:, None]); T.put('m', t, np.concatenate([d['m'][:, :2], d['rough'][:, None]], 1)); T.put('brow', t, d['m'][:, 2])
        else:
            S = p.paint(P0, n) if p.paint else Sew(P0, n); h = S.h; wear = np.clip(1 + .085 * np.clip(c, -2.5, 2.5) + .05 * S.n.fbm(P0, 9, 3), .55, 1.4) * S.a * (.80 + .20 * a); T.put('m', t, np.stack([np.clip(wear * .5, 0, 1), np.clip(.5 + c * .12, 0, 1), S.k], 1))
        H = np.zeros((size, size), np.float32); M = t['m']; H[M] = h; gx = np.zeros_like(H); gy = np.zeros_like(H); ok = M.copy(); ok[:, 1:-1] &= M[:, 2:] & M[:, :-2]; gx[:, 1:-1] = np.where(ok[:, 1:-1], (H[:, 2:] - H[:, :-2]) / 2, 0); ok = M.copy(); ok[1:-1] &= M[2:] & M[:-2]; gy[1:-1] = np.where(ok[1:-1], (H[2:] - H[:-2]) / 2, 0)
        tn[:, 0] -= gx[M] / mpp * tn[:, 2]; tn[:, 1] += gy[M] / mpp * tn[:, 2]; tn /= np.linalg.norm(tn, axis=1, keepdims=True); T.put('n', t, np.concatenate([tn[:, :2] * .5 + .5, a[:, None]], 1)); print(f'  bake {p.name}: {M.sum()} px, {mpp*1000:.2f} mm/px', flush=True)
        # LODs
        lods = []
        for li, tr in enumerate(p.tris):
            if li == 0: V, F, u = p.Vl, p.Fl, uv
            else: V, F, u = decimate_uv(p.Vl, p.Fl, uv, tr, p.imp(p.Vl) if p.imp and p.name in ('head', 'hand') else None)
            W, Fw = weld(V, F, 1e-6); nn = vnormals(W, Fw); src, F2, uv2 = split_uv(F, u); kd = cKDTree(W); Vv = V[src]; N = nn[kd.query(Vv)[1]]
            if li: N = np.nan_to_num(N); hl = Hi(p.Vl, p.Fl, np.nan_to_num(Nl), .01); q = hl.get('N', hl.near(Vv, N)); ln = np.linalg.norm(q, axis=1, keepdims=True); N = np.where(ln > 1e-4, q / np.maximum(ln, 1e-6), N)
            ih = hi.near(Vv, N); p0 = hi.get('P0', ih); Wt = p.wf(p0)
            if p.slot not in (SKIN, EYEM): AW = adjacency(len(W), Fw); ii = kd.query(Vv)[1]; w0 = np.zeros((len(W), Wt.shape[1])); w0[ii] = Wt; w0 = smooth_attr(w0, Fw, len(W), 2, .5, AW); Wt = w0[ii]
            j, w = quant_weights(Wt); sw = p.sway(p0) if p.sway else np.zeros(len(Vv)); u2 = uv2.copy(); aux = np.zeros(len(Vv)); 
            if p.name == 'head': dm = paint_head(p0, N, np.zeros(len(p0)))['m']; sw, aux = dm[:, 0], dm[:, 1]
            lods.append(dict(aux=aux, V=Vv, N=N, F=F2, uv=u2, J=j, W=w, sway=sw, ao=hi.get('ao', ih), slot=np.full(len(Vv), p.slot)))
        res[p.name] = lods
    return T
def write(res, path, pages):
    g = Glb(); mt = g.mat('human'); tot = {}
    for n, lods in res.items():
        for i, d in enumerate(lods):
            col = np.stack([d['slot'] * 8 + 128 * pages.get(n, 0), np.clip(d['sway'], 0, 1) * 255, np.clip(d['ao'], 0, 1) * 255, np.clip(d['aux'] if 'aux' in d else 0 * d['ao'], 0, 1) * 255], 1).round().astype(np.uint8)
            m, c, s = g.mesh(f'{n}_LOD{i}', d['V'], d['N'], d['F'], mt, uv=d['uv'], joints=d['J'], weights=d['W'], attrs=dict(COLOR_0=col)); g.node(f'{n}_LOD{i}', None, c, mesh=m, scale=(s, s, s)); tot.setdefault(n, []).append(len(d['F']))
    # node extras carry joint order once
    g.g['nodes'][0].setdefault('extras', {})['joints'] = BONES; b = g.save(path); print(os.path.basename(path), b // 1024, 'KB'); [print('  ', k, v) for k, v in tot.items()]; json.dump(tot, open(CACHE + '/' + os.path.basename(path) + '.json', 'w'))
def quilt(T, names, size): [T.dilate(n, 14, f) for n, f in names]
def skin():
    imp = lambda P: np.clip(.25 + .75 * np.exp(-(((np.stack([np.abs(P[:, 0]), P[:, 1], P[:, 2]], 1) - EYE) / (.022, .013, .03)) ** 2).sum(1)) + .5 * np.exp(-(((P - (0, 1.602, .10)) / (.032, .014, .03)) ** 2).sum(1)) + .5 * np.exp(-(((P - (0, 1.625, .11)) / (.022, .018, .03)) ** 2).sum(1)) + .25 * ear_mask(P) - .2 * (P[:, 1] < 1.53), 0, 1)
    V, F, C = head_hi(); parts = [Part('head', V, F, SKIN, (5400, 1300, 300), ch_head, paint=paint_head, weights=WT.head_weights, dens=2.1, imp=imp, C=C, aodist=.05)]
    V, F, C = hand_hi(); fi = lambda P: np.clip(.35 + .5 * ((P - J['handL']) @ [.7071, -.7071, 0] > .055), 0, 1); parts.append(Part('hand', V, F, SKIN, (1800, 420, 90), ch_hand, paint=paint_hand, dens=1.35, imp=fi, C=C, aodist=.03))
    V, F, C = foot_hi(); parts.append(Part('foot', V, F, SKIN, (1100, 300, 80), lambda c, n: np.where(n[:, 1] < -.6, 2, c[:, 0] > .108), paint=paint_foot, dens=.8, C=C, aodist=.03))
    V, F = eyeball(); parts.append(Part('eye', V, F, EYEM, (420, 160, 24), lambda c, n: np.zeros(len(c)), paint=paint_eye, weights=w_bone('eyeL'), dens=2.6, aodist=.004, sub=1))
    [p.low() for p in parts]; res = {}; T = bake_parts(parts, 'skin', 2048, res); [T.dilate(k, 14) for k in ('alb', 'm', 'brow')]; T.dilate('n', 14, (.5, .5, 1)); np.savez_compressed(CACHE + '/skin_maps.npz', **{k: v.astype(np.float16) for k, v in T.maps.items()})
    m = T.maps; save(srgb(m['alb']), OUT + 'skin_albedo.jpg', 92); save(m['n'], OUT + 'skin_normal.jpg', 92, sub=0); save(np.concatenate([m['m'][..., :2], m['brow']], -1), OUT + 'skin_mask.jpg', 82); save(m['m'][..., 2:], OUT + 'skin_rough.jpg', 80) if False else None; write(res, OUT + 'skin.glb', {})
def cloth_parts():
    def garment(n, tris, page, **k): P0, X, F = load(n); return Part(n, X, F, P0=P0, tris=tris, page=page, **k)
    tw = lambda P0: ss(.95, .53, P0[:, 1]) ** 1.4 * (WT.region(P0)[:, 1:3].sum(1) < .5) + .25 * ss(.42, .50, armt(P0)[0]) * (WT.region(P0)[:, 1:3].sum(1) > .5)
    A = [garment('shirt', (4800, 1200, 340), 0, slot=TOP, chart=ch_top, paint=sew_top('shirt'), bulge=bulge_top('shirt'), sub=1), garment('rolled', (4500, 1150, 340), 0, slot=TOP, chart=ch_top, paint=sew_top('rolled'), bulge=bulge_top('rolled'), sub=1, weights=lambda P: w_skirt(P, 1.0, .82, .5, .07), sway=lambda P: .25 * ss(.98, .85, P[:, 1])),
         garment('jacket', (5000, 1250, 360), 0, slot=TOP, chart=ch_top, paint=sew_top('jacket'), bulge=bulge_top('jacket'), sub=1, weights=lambda P: w_skirt(P, 1.0, .80, .55, .07), sway=lambda P: .2 * ss(.98, .83, P[:, 1])), garment('tunic', (5400, 1350, 400), 0, slot=TOP, chart=ch_top, paint=sew_top('tunic'), sub=1, weights=lambda P: w_skirt(P, .98, .62, .82, .10), sway=tw)]
    P0, X, F = vest(); A.append(Part('vest', X, F, SECOND, (1500, 420, 130), lambda c, n: (c[:, 2] > 0) * 1 + 2 * (c[:, 0] > 0) * (c[:, 2] > 0), P0=P0, sub=1, weights=lambda P: WT.weights(P)))
    for n, t in (('shirt', 'shirt'), ('jacket', 'jacket'), ('band', 'tunic')): V, F = collar(t, n); A.append(Part('collar_' + n, V, F, TOP, (520 if n != 'band' else 260, 160, 40), lambda c, n_: np.where(n_[:, 0] * c[:, 0] + n_[:, 2] * (c[:, 2] + .01) > 0, 0, 1) , paint=sew_plain(), weights=w_scarf, sub=1 if n != 'band' else 1, aodist=.04))
    B = [garment('trousers', (3300, 850, 250), 1, slot=LEGS, chart=ch_legs, paint=sew_legs('trousers'), bulge=bulge_legs, sub=1), garment('loose', (3200, 820, 250), 1, slot=LEGS, chart=ch_legs, paint=sew_legs('loose'), sub=1, sway=lambda P: .12 * ss(.6, .2, P[:, 1]))]
    for n, tr in (('turban', (2300, 560, 150)), ('turbanB', (2300, 560, 150)), ('veil', (2300, 560, 150))): B.append(garment(n, tr, 1, slot=HEADC, chart=ch_turban, weights=w_scarf, dens=1.15, sub=1))
    bs = load('neckscarf'); bq = cKDTree(bs[1][np.unique(boundary(bs[2]))]); B.append(garment('neckscarf', (1900, 400, 100), 1, imp=lambda V: .05 + .5 * (bq.query(V)[0] < .008), slot=HEADC, chart=lambda c, n: 2 * (c[:, 0] > 0) + (c[:, 2] > 0), weights=w_scarf, sub=1)); B.append(garment('tail', (420, 130, 36), 1, slot=HEADC, chart=lambda c, n: 0 * c[:, 0], sub=1, weights=w_scarf, sway=lambda P: ss(1.52, 1.20, P[:, 1]) ** 1.3))
    capseam = [lambda P: P[:, 1] - 1.7095, lambda P: P[:, 1] - 1.779]
    B.append(garment('cap', (1100, 340, 110), 1, slot=HEADC, chart=lambda c, n: np.where((c[:, 1] > 1.779) & (c[:, 2] < .09), 0, np.where((c[:, 2] > .085) & (c[:, 1] < 1.712) & (np.abs(n[:, 1]) > .5), 1 + (n[:, 1] > 0), 3 + (c[:, 2] > 0))), weights=w_bone('head'), dens=1.2, paint=sew_plain(None, capseam), sub=1)); B.append(garment('boonie', (1400, 420, 130), 1, slot=HEADC, chart=lambda c, n: np.where(np.hypot(c[:, 0], c[:, 2]) > .099, np.where(n[:, 1] > 0, 0, 1), np.where(c[:, 1] > 1.772, 2, 3 + (c[:, 2] > 0))), weights=w_bone('head'), dens=1.1, sub=1, sway=lambda P: .12 * ss(.10, .15, np.hypot(P[:, 0], P[:, 2])), paint=sew_plain(None, [lambda P: np.where(P[:, 1] < 1.715, np.hypot(P[:, 0] / .085, (P[:, 2] - .002) / .1025) * .09 - r_, 1.) for r_ in (.106, .117, .128, .139)])))
    b = boot(); B += [Part('boot', *b['upper'], LEATHER, (1050, 270, 60), lambda c, n: 2 * (n[:, 1] < -.7) + (c[:, 0] > .108), weights=WT.weights, dens=1.2, paint=lambda P, N: Sew(P, N)), Part('sole', *b['sole'], SOLE, (440, 110, 28), lambda c, n: np.where(n[:, 1] < -.5, 0, np.where(n[:, 1] > .5, 1, 2 + (c[:, 0] > .108))), dens=.7), Part('laces', *b['laces'], LACE, (440, 100, 0), lambda c, n: 0 * c[:, 0], dens=.5)]
    B.append(Part('sandal', *sandal(), LEATHER, (900, 260, 60), boxchart, dens=.9)); B.append(Part('sash', *sash(), SECOND, (900, 260, 80), lambda c, n: 2 * (c[:, 0] > 0) + (c[:, 2] > 0), sub=1, weights=w_torso))
    W = dict(magpouch=(pouch(.078, .150, .036, mags=True), (340, 90, 24)), pouch=(pouch(.110, .120, .055, seed=3), (380, 110, 30)), canteen=(canteen(), (520, 140, 40)), satchel=(satchel()[1:], (760, 210, 60)), pack=(pack(seed=2)[1:], (1100, 320, 90)), ruck=(pack(.33, .46, .19, True, 1)[1:], (2600, 700, 200)), bedroll=(bedroll(), (900, 260, 80)))
    for n, ((V, F), tr) in W.items(): B.append(Part(n, V, F, WEB, tr, boxchart, weights=w_bone('chest'), dens=1. if n not in ('ruck', 'magpouch') else 1.15, aodist=.05))
    return A, B
def page(i):
    L_ = cloth_parts()[i]; res = {}; [p.low() for p in L_]; T = bake_parts(L_, 'cloth', 2048, res); T.dilate('m', 14, (.5, .5, 0)); T.dilate('n', 14, (.5, .5, 1)); save(T.maps['n'], f'{OUT}cloth{i}_normal.jpg', 91, sub=0); save(T.maps['m'], f'{OUT}cloth{i}_mask.jpg', 86); np.save(f'{CACHE}/cloth_res{i}.npy', np.array([res], dtype=object), allow_pickle=True)
def tables():
    o = outer(); json.dump(dict(na=o.na, y0=float(o.ys[0]), y1=float(o.ys[-1]), ny=len(o.ys), z0=float(AX[2]), top={k: np.round(np.nan_to_num(v, nan=.15) * 1000).astype(int).ravel().tolist() for k, v in o.tab.items()}), open(OUT + 'outer.json', 'w'), separators=(',', ':'))
def page0(): page(0)
def page1(): page(1)
def cloth():
    r = [np.load(f'{CACHE}/cloth_res{i}.npy', allow_pickle=True)[0] for i in (0, 1)]; write({**r[0], **r[1]}, OUT + 'cloth.glb', {**{k: 0 for k in r[0]}, **{k: 1 for k in r[1]}})
if __name__ == '__main__':
    import time; t = time.time(); [globals()[a]() for a in sys.argv[1:]]; print('done', time.time() - t)
