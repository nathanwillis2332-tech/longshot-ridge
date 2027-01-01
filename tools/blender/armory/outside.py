"""What of a modelled gun stays when it gets a textured outside (skin.py), and the exact side views the new outside is drawn over.
  python3 outside.py refs <folder> [guns]   <gun>_R.png and <gun>_L.png (right and left side, the same scale, plain background) and refs.json: the outside only, without sights, scope, sling, tape, bolt handles, bipod
  core(fn, gun)                             for build.py: levels 0 and 1 hold only what stays (and the top 4.5 cm of the old magazine, lips and first round, inside the new one: seen when it comes out); level 2 is the whole old gun, for far away and for the shadow
KEEP: which parts of Body stay, told by their box (y1 = top, y0 = bottom, z0 z1 = rear and front end). Parts added by scope, reddot and sling always stay; tape and wraps go."""
import sys, os, json, numpy as np; from core import *; import core as C
KEEP = dict(
    ak=lambda y0, y1, z0, z1: z0 > .085 and z1 < .155 and y1 > .0915 or z0 > .455 and y1 > .1, smg=lambda y0, y1, z0, z1: y1 > .0765, dmr=lambda y0, y1, z0, z1: y1 > .1, amr=lambda y0, y1, z0, z1: z0 > .39 and y1 > .135 or y1 > .165,
    shotgun=lambda y0, y1, z0, z1: y1 > .105, lmg5=lambda y0, y1, z0, z1: y1 > .125 or y0 > .078 and y1 > .089 and z1 < .34, mmg=lambda y0, y1, z0, z1: y1 > .1195 or y0 > .0865 and z1 < .21 or y0 > .094 and z0 > .30, gl=lambda y0, y1, z0, z1: y1 > .17, rpg=lambda y0, y1, z0, z1: y1 > .137 or y0 > .095 and y1 > .13, sniper=lambda y0, y1, z0, z1: y1 > .1)
SKINNED = ('sniper', 'ak', 'smg', 'dmr', 'amr', 'shotgun', 'lmg5', 'mmg', 'gl', 'rpg')  # guns that wear a finished skin; the builders ask here
BOX = dict(lmg5=.42, mmg=.42)
SOFT = {WRAP, JUTE, TAPE}
STAY = {'scope', 'reddot', 'sling'}; GO = {'tape', 'tails', 'wrap'}; WHOLE = dict(gl=('Magazine',), rpg=('Rocket',))  # parts that stay modelled altogether
def tagged(fn, lod):
    """runs the gun's own builder and notes which parts came from which helper"""
    mods = [m for m in list(sys.modules.values()) if getattr(m, '__file__', None) and ('/armory/' in m.__file__ or '/weapons/' in m.__file__)]; old = []; tags = {}
    def wrapf(name, f):
        def g(m, *a, **k):
            n0 = {n: len(d['parts']) for n, d in m.nodes.items()}; r = f(m, *a, **k); [tags.setdefault((n, i), name) for n, d in m.nodes.items() for i in range(n0.get(n, 0), len(d['parts']))]; return r
        return g
    for m in mods:
        for n in STAY | GO:
            f = getattr(m, n, None)
            if callable(f) and not getattr(f, 'tag', 0): old.append((m, n, f)); w = wrapf(n, f); w.tag = 1; setattr(m, n, w)
    try: M = fn(lod)
    finally: [setattr(m, n, f) for m, n, f in old]
    return (M[0] if isinstance(M, tuple) else M), tags
def parts(fn, gun, lod=0):
    """(model, {node: [True when the part stays]})"""
    M, tags = tagged(fn, lod); k = KEEP[gun]; out = {}
    for n, d in M.nodes.items():
        L = []
        for i, (V, *r) in enumerate(d['parts']):
            t = tags.get((n, i)); V = np.asarray(V); L.append(t in STAY or r[2] == WEB or t not in GO and r[2] not in SOFT and (n not in ('Body', 'Magazine') or n in WHOLE.get(gun, ()) or n == 'Body' and bool(k(V[:, 1].min(), V[:, 1].max(), V[:, 2].min(), V[:, 2].max()))))
        out[n] = L
    return M, tags, out
def core(fn, gun):
    def f(lod):
        if lod == 2:   # this level casts the shadow at every distance: an ammunition box wider than the new one would lay the new one in its own shadow
            M = fn(2)
            if gun in BOX: d = (M[0] if isinstance(M, tuple) else M).nodes['Magazine']; A = np.concatenate([np.asarray(p[0]) for p in d['parts']]); c = (A.min(0) + A.max(0)) / 2; d['parts'] = [((np.asarray(V, float) - c * [0, 1, 1]) * [BOX[gun], .96, .94] + c * [0, 1, 1], *r) for V, *r in d['parts']]
            return M
        M, tags, keep = parts(fn, gun, lod); o = Model()
        for n in M.order:
            d = M.nodes[n]; o.node(n, d['pivot'], d['extras'], d['parent']); mag = n == 'Magazine' and n not in WHOLE.get(gun, ())
            if mag: A = np.concatenate([np.asarray(p[0]) for p in d['parts']]); cut = A[:, 1].max() - .045
            for p, s in zip(d['parts'], keep[n]):
                if mag: V = np.asarray(p[0], float).copy(); mid = lambda y: A[np.abs(A[:, 1] - y) < .012][:, 2].mean(); low = V[:, 1] < cut; V[low, 2] += mid(cut) - np.array([mid(y) for y in V[low, 1]]) if low.any() else 0; V[low, 1] = cut; rim = A[:, 1] > cut - .002; V[low, 2] = np.clip(V[low, 2], A[rim, 2].min() + .004, A[rim, 2].max() - .004); V[:, 0] *= np.where(V[:, 1] < cut + .035, .78, 1); o.nodes[n]['parts'].append((V, *p[1:]))
                elif s: o.nodes[n]['parts'].append(p)
        return o
    return f
def sources():
    import autos, snipers, heavy, launcher, sniper; return dict(ak=autos.ak, smg=autos.smg, dmr=snipers.dmr, amr=snipers.amr, shotgun=heavy.shotgun, lmg5=heavy.lmg5, mmg=heavy.mmg, gl=heavy.gl, rpg=launcher.rpg, sniper=sniper.build)
def outside(fn, gun, nodes=('Body', 'Magazine')):
    """vertices, triangles, node and material of everything the new outside replaces"""
    M, tags, keep = parts(fn, gun); Vs, Fs, Ns, Ms, o = [], [], [], [], 0
    for n in nodes:
        for i, (p, s) in enumerate(zip(M.nodes[n]['parts'] if n in M.nodes else [], keep.get(n, []))):
            if s and n not in WHOLE.get(gun, ()) or tags.get((n, i)) in GO or p[3] in SOFT | {WEB}: continue
            V = np.asarray(p[0], float); F = np.asarray(p[1]).astype(np.int64); Vs.append(V); Fs.append(F + o); Ns += [n] * len(F); Ms += [p[3]] * len(F); o += len(V)
    return np.concatenate(Vs), np.concatenate(Fs), np.array(Ns), np.array(Ms)
if __name__ == '__main__' and sys.argv[1] == 'refs':
    sys.path.insert(0, HERE + '/../scan'); from project import draw; from PIL import Image; D = sys.argv[2]; os.makedirs(D, exist_ok=True); S = sources(); J = json.load(open(D + '/refs.json')) if os.path.exists(D + '/refs.json') else {}
    for g in sys.argv[3:] or S:
        V, F, N, M = outside(S[g], g); n = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-12; col = np.clip(kit.PAL[np.minimum(M, len(kit.PAL) - 1)] * 1.3 + .05, 0, .85); lo, hi = V.min(0), V.max(0); W, H = 2352, 1008; k = min(W * .92 / (hi[2] - lo[2]), H * .88 / (hi[1] - lo[1])); cz, cy = (lo[2] + hi[2]) / 2, (lo[1] + hi[1]) / 2; J[g] = dict(k=k, cz=cz, cy=cy, W=W, H=H, lo=lo.tolist(), hi=hi.tolist())
        for side, sg in (('R', -1), ('L', 1)):
            P = np.stack([W / 2 + (V[:, 2] - cz) * k * -sg, H / 2 - (V[:, 1] - cy) * k], 1); zb, ib, ba = draw(P, V[:, 0] * sg, F, W, H); on = ib >= 0; q = n[np.maximum(ib, 0)] * [sg, 1, 1]; l = np.array([.70, .60, .38]); sh = .35 + .75 * np.clip(q @ l, 0, 1); im = np.where(on[..., None], col[np.maximum(ib, 0)] * sh[..., None], .70); im = (np.clip(im, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8); Image.fromarray(im).save(f'{D}/{g}_{side}.png')
        print(g, len(F), 'triangles replaced', {n: [sum(x), len(x)] for n, x in parts(S[g], g)[2].items()})
    json.dump(J, open(D + '/refs.json', 'w'))
