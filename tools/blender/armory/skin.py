"""python3 skin.py model.glb <gun> [refs folder] : (refs folder: what outside.py wrote, with the finished pictures <gun>_R.png and <gun>_L.png in the folder above it; needed by every gun but the ar)
 a gun from a generated model (Hunyuan3D from drawn side views): the textured outside of a gun whose sight, sling and moving parts come from build.py.
Writes public/assets/armory/<gun>_skin.glb (Body and Magazine, two levels, in the gun's own space; the far level and the shadow come from build.py, level 2) and <gun>_skin_c/_n/_m.webp (colour; normal; roughness, 1 where the grip is stippled, how sharp an edge the surface is there).
The guns of FIT were drawn over their own old outline, so they are laid onto the old gun by its box, the pictures go straight onto the model, and what belongs to the magazine is what lies next to the old one.
GUNS: len = length over everything in metres, flip = the pictures showed it mirrored, dz dy = shift that puts the pistol grip on the origin and the bore at its height (measure with a grid first), mag(y, z) = which triangles belong to the magazine, paint = its two paints (sRGB), black(x, y, z) = what is black whatever the pictures say (grip, butt pad), shape(V) = repairs to the shape, tint(colour, x, y, z) = repairs to the colours. FIT: shape(V, N) = repairs to the model as it came, clean(V, N, magazine triangles) = parts made anew in gun coordinates (both give back which points; those lose their pictures and get the colour plain), tone = what tone() is given."""
import sys, os, json, struct, io, subprocess, tempfile, numpy as np, cv2; HERE = os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0, HERE + '/../scan')
from project import read, acc, draw, at; from PIL import Image; from scipy.spatial import cKDTree; OUT = HERE + '/../../../public/assets/armory/'; TMP = os.environ.get('LR_TMP') or tempfile.gettempdir()
def paint(C, hit, V, U, F, ib, ba, pal, black):
    """Generated colours carry painted light and brown smears in every corner. Every place is given one of the gun's two paints (tan or black) by a vote of its surroundings in space (3 mm), sharply, and keeps only a little of its own lights and darks: shape and shader do the rest."""
    S = len(C); m = cv2.cvtColor(cv2.medianBlur(C, 7), cv2.COLOR_RGB2LAB).astype(np.float32); t = np.clip(((m[..., 2] - 128) * .9 + (m[..., 0] - 92) * .16 - 6.5) / 5 + .5, 0, 1); px = np.clip((U * S).astype(int), 0, S - 1); tv = t[px[:, 1], px[:, 0]]
    _, first, inv = np.unique(np.round(V / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); P = V[first]; a = np.bincount(inv.reshape(-1), tv) / np.bincount(inv.reshape(-1)); T = cKDTree(P)
    for r, k in ((.0035, 60), (.0025, 40)): d, n = T.query(P, k=k, distance_upper_bound=r, workers=-1); ok = np.isfinite(d); a = (a[np.where(ok, n, 0)] * ok).sum(1) / ok.sum(1); a = np.clip((a - .5) * 2.5 + .5, 0, 1)
    a[black(*P.T)] = 0; t = np.zeros((S, S), np.float32); t[hit] = np.clip((at(a[inv.reshape(-1)][:, None], F, ib[hit], ba[hit])[:, 0] - .5) * 3 + .5, 0, 1); L = cv2.cvtColor(C, cv2.COLOR_RGB2LAB).astype(np.float32)[..., 0] + 12
    h = hit.astype(np.float32); loc = cv2.GaussianBlur(L * h, (0, 0), 20) / (cv2.GaussianBlur(h, (0, 0), 20) + 1e-3); q = np.clip(L / (loc + 1e-3), .6, 1.4) ** .35; return (np.array(pal[0]) * t[..., None] + np.array(pal[1]) * (1 - t[..., None])) * q[..., None]
def steel(c, x, y, z):
    """the suppressor: dark steel that has been hot, a little straw at the near end, a little blue towards the middle"""
    k = np.clip((z - .400) / .004, 0, 1)[:, None]; t = np.clip((z - .42) / .15, 0, 1)[:, None]; l = c.mean(1, keepdims=True); l = np.clip(l / np.median(l[k[:, 0] > .9]), .75, 1.25) ** .5; s = np.array([[58, 56, 54]]) * (1 - t) + np.array([[46, 47, 50]]) * t + np.exp(-((t - .18) / .13) ** 2) * np.array([[14, 7, -2]]) + np.exp(-((t - .42) / .12) ** 2) * np.array([[-2, 1, 9]]); return c * (1 - k) + s * l * k
def low_box(V):
    """the laser box on the rail stood in the lower half of the red dot's ring: pressed to half its height"""
    k = (V[:, 1] > .0915) & (V[:, 2] > .250) & (V[:, 2] < .400); V[k, 1] = .0915 + (V[k, 1] - .0915) * .50
GUNS = dict(ar=dict(len=.82, flip=True, dz=.1440, dy=-.1115, tint=steel, paint=((97, 86, 70), (57, 58, 60)), grip=lambda x, y, z: (y < .002) & (z > -.085) & (z < .006 - .30 * (.014 - y)), black=lambda x, y, z: (y < .014) & (z > -.085) & (z < .012 - .30 * (.014 - y)) | (z < -.238) | (z > .36) & (y > .0925), shape=low_box, mag=lambda y, z: (z > .0635) & (z < .165) & (y < -.0036 + (z - .064) * .093), tris=(52000, 7000, 7000)))
def press(x0, x1, y0, y1, z):
    """the models came with a bar or shelf sticking out of the magazine's right side: what lies further out than z in that box is pressed flat"""
    def f(V, N): k = (V[:, 2] > z) & (V[:, 0] > x0) & (V[:, 0] < x1) & (V[:, 1] > y0) & (V[:, 1] < y1); V[k, 2] = z; N[k] = (0, 0, 1); return k
    return f
def surface(V, N, k, f, s):
    """puts the points k on the surface x = s * f(y, z), with its true normals"""
    y, z, e = V[k, 1], V[k, 2], 2e-4; V[k, 0] = s * f(y, z); N[k] = np.stack([s * np.ones(k.sum()), -(f(y + e, z) - f(y - e, z)) / (2 * e), -(f(y, z + e) - f(y, z - e)) / (2 * e)], 1)
def barrel(z0, z1, y, r0, r1, flutes=None, wide=1.35, top=-1):
    """a barrel that came out oval or rough is made round again: centre height y, radius r0 at z0 to r1 at z1; flutes = (from, to, how many, depth); top: only what lies above this height"""
    def f(V, N, mag):
        a, b, z = V[:, 0], V[:, 1] - y, V[:, 2]; r = r0 + (r1 - r0) * np.clip((z - z0) / (z1 - z0), 0, 1); d = np.hypot(a / wide, b) / r; k = (z > z0) & (z < z1) & (d > .7) & (d < 1.3) & (V[:, 1] > top); t = np.arctan2(b[k], a[k] / wide); R = r[k]; dr = 0
        if flutes: q = np.clip((z[k] - flutes[0]) / .012, 0, 1) * np.clip((flutes[1] - z[k]) / .012, 0, 1); q = q * q * (3 - 2 * q) * flutes[3]; c = np.cos(flutes[2] * t); w = np.clip(c, 0, 1); R = R - q * np.sqrt(w); dr = q * .5 / np.sqrt(np.maximum(w, .08)) * flutes[2] * np.sin(flutes[2] * t) * (c > 0)
        V[k, 0] = R * np.cos(t); V[k, 1] = y + R * np.sin(t); m = dr / R; N[k] = np.stack([np.cos(t) + m * np.sin(t), np.sin(t) - m * np.cos(t), 0 * t], 1); N[k] /= np.linalg.norm(N[k], axis=1, keepdims=True); return k
    return f
def lid(*boxes):
    """side pictures do not show the top: covers and carrying handles came out as if melted, and that is what one looks along when aiming. The modelled ones stay (KEEP in outside.py), these are pressed flat under them. box = z0, z1, half width, height"""
    def f(V, N, mag):
        K = np.zeros(len(V), bool)
        for z0, z1, w, y in boxes: k = (V[:, 2] > z0) & (V[:, 2] < z1) & (np.abs(V[:, 0]) < w) & (V[:, 1] > y); V[k, 1] = y; N[k] = (0, 1, 0); K |= k
        return K
    return f
def ak_ribs(V, N, mag):
    """the magazine's pressed ribs ran into each other like bark lower down: three clean ones along its curve"""
    M = np.zeros(len(V), bool); M[np.unique(mag)] = 1; m = V[M]; ys = np.arange(-.145, -.012, .005); s = [m[np.abs(m[:, 1] - y) < .003][:, 2] for y in ys]; back, front = [np.polyfit(ys, [g(q) for q in s], 3) for g in (np.min, np.max)]
    u = lambda y, z: (z - np.polyval(back, y)) / (np.polyval(front, y) - np.polyval(back, y))
    base = lambda y, z: (-(z - .174) * .045 + (y + .2) * .035) / np.hypot(.045, .035); up = lambda y, z: np.clip((base(y, z) - .016) / .006, 0, 1) * np.clip((-.016 - y) / .006, 0, 1)
    f = lambda y, z: .0133 + .0016 * up(y, z) * sum(np.exp(-(np.abs(u(y, z) - c) / .062) ** 4) for c in (.24, .5, .76)); y, z = V[:, 1], V[:, 2]; K = M & (np.abs(V[:, 0]) > .0095) & (u(y, z) > .09) & (u(y, z) < .91) & (base(y, z) > .0135) & (y < -.0135)
    for s in (-1, 1): surface(V, N, K & (V[:, 0] * s > 0), f, s)
    return K
# shape: repairs to the model as it came (x along, y up, z across); grip: where the surface is stippled black rubber or plastic (never metal); metal: is dark grey metal here (wood and plastic say no)
STOCK = lambda z0: (lambda x, y, z: z < z0)
PISTOL = lambda x, y, z: (y < -.004) & (z > -.10) & (z < .004 - .30 * (.014 - y)); TAN = (102, 93, 79); WOOD = (84, 50, 31); OLIVE = (lambda hue: hue > 76, (68, 70, 46))
FIT = dict(sniper=dict(tone=dict(colour=TAN), grip=PISTOL, clean=barrel(.29, .752, .0622, .0165, .0123, (.575, .725, 6, .0022), 1.5, .055)), ak=dict(tone=dict(colour=WOOD), clean=ak_ribs), smg=dict(shape=press(.058, .135, .19, .27, .0262), grip=PISTOL), dmr=dict(tone=dict(colour=TAN), grip=PISTOL), amr=dict(plain=(102, 93, 79), shape=press(-.11, .006, .076, .1385, .016), tone=dict(colour=TAN), grip=PISTOL), shotgun=dict(grip=PISTOL, soft=lambda x, y, z: (z < -.125) | (z > .152) & (z < .372) & (y < .078) | (y < -.012) & (z > .03) & (z < .30)), lmg5=dict(clean=lid((-.13, .185, .034, .0815), (.19, .375, .03, .0855)), grip=PISTOL, tone=dict(colour=TAN, even=(lambda x, y, z: (y < .004) & (z > .055) & (z < .22), TAN)), soft=lambda x, y, z: (z < -.135) | (y < .050) & (z > .19) & (z < .39)), mmg=dict(clean=lid((-.16, .215, .036, .0895), (.29, .475, .016, .0985)), tone=dict(colour=WOOD, other=OLIVE, paint=lambda x, y, z: PISTOL(x, y, z) & (y < -.012) | (z < -.215) & (z > -.395), even=(lambda x, y, z: (y < .004) & (z > .055) & (z < .22), OLIVE[1]))), gl=dict(grip=PISTOL, soft=lambda x, y, z: (z < -.15) | (y < .035) & (z > .22)), rpg=dict(tone=dict(colour=WOOD, other=OLIVE, only=lambda x, y, z: z < -.33)))
def fit(V, N, F, name, D):
    """lays the model onto the old gun: the box of all in height and length, sideways the barrel in the middle, the thickness of the body from its broad middle"""
    FIT[name]['mark'] = FIT[name].get('shape', lambda V, N: None)(V, N); sys.path.insert(0, HERE); import outside; O, OF, ON, OM = outside.outside(outside.sources()[name], name); V = np.stack([-V[:, 2], V[:, 1], V[:, 0]], 1); N = np.stack([-N[:, 2], N[:, 1], N[:, 0]], 1); lo, hi = V.min(0), V.max(0); box = json.load(open(D + '/refs.json'))[name]; ol, oh = np.array(box['lo']), np.array(box['hi']);   # as it was when the pictures were drawn
    k = (oh - ol)[1:] / (hi - lo)[1:]; print('scale up and along', k.round(4))
    P = O[OF].mean(1); w = np.linalg.norm(np.cross(O[OF[:, 1]] - O[OF[:, 0]], O[OF[:, 2]] - O[OF[:, 0]]), axis=1); rng = np.random.default_rng(1); pick = rng.choice(len(OF), 160000, p=w / w.sum()); a = rng.random((160000, 2)); a = np.where(a.sum(1, keepdims=True) > 1, 1 - a, a); T = O[OF[pick]]; S = T[:, 0] + a[:, :1] * (T[:, 1] - T[:, 0]) + a[:, 1:] * (T[:, 2] - T[:, 0]); lab = ON[pick]
    W = V.copy(); W[:, 1] = ol[1] + (V[:, 1] - lo[1]) * k[0]; W[:, 2] = ol[2] + (V[:, 2] - lo[2]) * k[1]; cx = np.percentile(V[V[:, 2] > hi[2] - .15 * (hi[2] - lo[2])][:, 0], (3, 97)).mean(); W[:, 0] = (V[:, 0] - cx) * k.mean(); tr, tm = cKDTree(S[:, 1:]), W[::7]; d, i = tr.query(tm[:, 1:], k=12, workers=-1); half = np.abs(S[i][:, :, 0]).max(1); ok = np.abs(tm[:, 0]) > .004
    kx = np.median(half[ok]) / np.median(np.abs(tm[ok, 0])); print('thickness times', round(float(kx), 3)); W[:, 0] *= np.clip(kx, .75, 1.3); N = N / np.array([k.mean() * np.clip(kx, .75, 1.3), k[0], k[1]]); T3 = cKDTree(S); ce = W[F].mean(1); d, i = T3.query(ce, k=9, workers=-1); m = (lab[i] == 'Magazine').mean(1)
    T4 = cKDTree(ce); d, i = T4.query(ce, k=40, distance_upper_bound=.006, workers=-1); ok = np.isfinite(d); m = (m[np.where(ok, i, 0)] * ok).sum(1) / ok.sum(1); r = json.load(open(D + '/refs.json'))[name]; cam = dict(k=r['k'], W=r['W'], c=np.array([0, r['cy'], r['cz']])); return W, N, m > .5, cam
def calm(C):
    """pictures are taken in studio light: the lighter a paint, the more it is darkened, so that the desert sun does not bleach it; its colour stays"""
    c = (C / 255.) ** 2.2; l = c @ [.3, .59, .11]; t = np.clip((l - .03) / .30, 0, 1); k = 1 - .58 * t * t * (3 - 2 * t); return 255 * (c * k[..., None]) ** (1 / 2.2)
def tone(C, hit, P, metal=(50, 51, 53), colour=None, other=None, paint=None, only=None, even=None):
    """The model's own paint is kept in its detail and brought to the right depth: everything without colour to dark gunmetal, everything with colour (tan paint, wood) to the gun's colour; other = (test on hue, colour) for a second one. Studio light makes steel pale and wood orange. paint(x, y, z) = where everything wears a colour, only(x, y, z) = where it is always the second one, even = (where, colour): one paint without the big shadows the picture had."""
    lb = cv2.cvtColor(cv2.medianBlur(C, 5), cv2.COLOR_RGB2LAB).astype(np.float32); a, b = lb[..., 1] - 128, lb[..., 2] - 128; t = (colour is not None) * np.clip((np.hypot(a, b) - 5) / 4, 0, 1) * np.clip((lb[..., 0] - 12) / 20, 0, 1); hue = np.degrees(np.arctan2(b, a)); at = lambda f: f(P[..., 0], P[..., 1], P[..., 2]) & hit; t = np.maximum(t, cv2.GaussianBlur(at(paint).astype(np.float32), (0, 0), 1.5)) if paint else t; hue = np.where(at(only), 90, hue) if only else hue; L = (C.astype(np.float32) @ np.array([.3, .59, .11], np.float32)) + 2; out = np.zeros(C.shape, np.float32)
    def lay(w, rgb, g, sat, top=2.2):
        m = hit & (w > .6); rgb = np.array(rgb, np.float32)
        if m.sum() < 200: return rgb * np.ones(C.shape, np.float32)
        k = np.clip(L / np.median(L[m]), .3, top) ** g; q = (C + 2) / L[..., None]; return rgb * k[..., None] * np.clip(q / np.median(q[m], 0), .6, 1.6) ** sat
    M = lay(1 - t, metal, .75, 0); K = lay(t, colour, .7, .5, 1.35) if colour else M; w2 = cv2.GaussianBlur((other[0](hue) & (t > .5)).astype(np.float32), (0, 0), 2) if other else 0 * t
    if other: K = lay(t * (1 - w2), colour, .7, .5) * (1 - w2[..., None]) + lay(t * w2, other[1], .7, .5) * w2[..., None]
    out = M * (1 - t[..., None]) + K * t[..., None]
    if even: w = at(even[0]).astype(np.float32); big = cv2.GaussianBlur(L * w, (0, 0), 30) / (cv2.GaussianBlur(w, (0, 0), 30) + 1e-3); w = cv2.GaussianBlur(w, (0, 0), 1.2)[..., None]; out = out * (1 - w) + np.array(even[1], np.float32) * (np.clip(L / (big + 1e-3), .5, 1.5) ** .8)[..., None] * w
    return out
def place(V, N, F, G, name):
    s = G['len'] / np.ptp(V[:, 0]); g = lambda A: np.stack([-A[:, 2] if G['flip'] else A[:, 2], A[:, 1], -A[:, 0]], 1); V = g(V) * s; V[:, 0] -= np.median(V[V[:, 2] > .33][:, 0]) if name == 'ar' else 0; N = g(N); V[:, 2] += G['dz']; V[:, 1] += G['dy']; F = F[:, ::-1].copy() if G['flip'] else F; N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9; G.get('shape', lambda V: None)(V); return V, N, F
def main():
    src, name = sys.argv[1:3]; G = GUNS.get(name) or dict(FIT[name], len=None, flip=False, tris=(52000, 7000, 7000)); j, B = read(src); pr = j['meshes'][0]['primitives'][0]; node = next(q for q in j['nodes'] if 'mesh' in q); V, N, U = [acc(j, B, pr['attributes'][k]).astype(float) for k in ('POSITION', 'NORMAL', 'TEXCOORD_0')]; F = acc(j, B, pr['indices']).reshape(-1, 3).astype(np.int64)
    if 'rotation' in node: x, y, z, w = node['rotation']; R = np.array([[1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)], [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)], [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)]]); V = V @ R.T; N = N @ R.T
    if name in FIT and np.ptp(V[:, 2]) > np.ptp(V[:, 0]): V, N = [np.stack([A[:, 2], A[:, 1], -A[:, 0]], 1) for A in (V, N)]   # some generators lay the muzzle to +z, others to +x
    if name in FIT: V, N, mag, cam = fit(V, N, F, name, sys.argv[3] if len(sys.argv) > 3 else HERE)
    else: V, N, F = place(V, N, F, G, name)
    N /= np.linalg.norm(N, axis=1, keepdims=True) + 1e-9
    plain = np.zeros(len(V)); G.setdefault('mark', None)
    if name in FIT: G['mark'] = FIT[name]['mark']; plain[G['mark'] if G['mark'] is not None else []] = 1
    if G.get('clean'): plain[G['clean'](V, N, F[mag])] = 1   # where the shape was made anew its old pictures go as well
    f = np.cross(V[F[:, 1]] - V[F[:, 0]], V[F[:, 2]] - V[F[:, 0]]); print('faces look out', round(float(((f * N[F[:, 0]]).sum(1) > 0).mean()), 3), 'bounds', V.min(0).round(3), V.max(0).round(3))
    # how far every point stands out of its surroundings: edges are worn there, hollows keep the dust
    _, first, inv = np.unique(np.round(V / 2e-5).astype(np.int64), axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); P = V[first]; n = np.zeros_like(P); np.add.at(n, inv, N); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; T = cKDTree(P); cur = np.zeros(len(P))
    for r, k in ((.0013, 20), (.0035, 40)): d, i = T.query(P, k=k, distance_upper_bound=r, workers=-1); ok = np.isfinite(d); i = np.where(ok, i, 0); m = (P[i] * ok[..., None]).sum(1) / ok.sum(1)[:, None]; cur += ((P - m) * n).sum(1) / r
    cur = np.clip(.5 + cur[inv] * 1.5, 0, 1); S = 2048
    def tex(t): v = j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']]; o = v.get('byteOffset', 0); return np.asarray(Image.open(io.BytesIO(bytes(B[o:o + v['byteLength']]))).convert('RGB').resize((S, S), Image.LANCZOS)).copy()
    mt = j['materials'][pr['material']]; pb = mt['pbrMetallicRoughness']; C = tex(pb['baseColorTexture']); M = tex(pb['metallicRoughnessTexture']); Nm = tex(mt['normalTexture']); _, ib, ba = draw(U * S - .5, np.zeros(len(U)), F, S, S); hit = ib >= 0; X = at(V, F, ib[hit], ba[hit]); E = at(cur[:, None], F, ib[hit], ba[hit])[:, 0]
    if name in FIT:
        Q3 = np.zeros((S, S, 3), np.float32); Q3[hit] = X; C = tone(C, hit, Q3, **FIT[name].get('tone', {})).clip(0, 255).astype(np.uint8)
    else: C = paint(C, hit, V, U, F, ib, ba, G['paint'], G['black']).clip(0, 255).astype(np.uint8); c = C[hit].astype(float); C[hit] = (G['tint'](c, *X.T) if G.get('tint') else c).clip(0, 255)
    if plain.any():
        W = np.zeros((S, S), np.float32); W[hit] = at(plain[:, None], F, ib[hit], ba[hit])[:, 0]; W = W[..., None]; g = lambda A, s: cv2.GaussianBlur(A.astype(np.float32) * hit[..., None], (0, 0), s) / (cv2.GaussianBlur(hit.astype(np.float32), (0, 0), s)[..., None] + 1e-3)
        C = (C * (1 - W) + np.array(G.get('plain', (50, 51, 53)), np.float32) * W).astype(np.uint8); Nm = (Nm * (1 - W) + np.array([128, 128, 255], np.float32) * W).astype(np.uint8); M = (M * (1 - W) + g(M, 24) * W).astype(np.uint8)
    # metal: dark and without colour, judged in the large; grips and butt pads are never metal
    lb = cv2.cvtColor(cv2.medianBlur(C, 9), cv2.COLOR_RGB2LAB).astype(np.float32); ch = np.hypot(lb[..., 1] - 128, lb[..., 2] - 128); metal = np.clip((9 - ch) / 5, 0, 1) * np.clip((118 - lb[..., 0]) / 30, 0, 1); metal = cv2.GaussianBlur(metal, (0, 0), 3); gr = G['grip'](*X.T).astype(float) if G.get('grip') else np.zeros(len(X)); soft = G['soft'](*X.T).astype(float) if G.get('soft') else np.zeros(len(X))
    Q = np.zeros_like(M); Q[..., 0] = M[..., 1]; Q[..., 2] = 128; Q[hit, 1] = np.where(gr > .5, 255, metal[hit] * (1 - soft) * 120); Q[hit, 2] = (E * 255).astype(np.uint8)
    d, lab = cv2.distanceTransformWithLabels((~hit).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL); idx = np.zeros(lab.max() + 1, np.int64); idx[lab[hit]] = np.flatnonzero(hit); near = (~hit) & (d < 14)
    for A, ext, q in ((C, 'c', 90), (Nm, 'n', 88), (Q, 'm', 84)): A[near] = A.reshape(-1, 3)[idx[lab[near]]]; Image.fromarray(cv2.resize(A, (1024, 1024), interpolation=cv2.INTER_AREA) if ext == 'm' else A).save(f'{OUT}{name}_skin_{ext}.webp', quality=q, method=6)   # the game reads m at 1024
    ce = V[F].mean(1); mag = mag if name in FIT else G['mag'](ce[:, 1], ce[:, 2]); drop = mag if name in ('gl',) else np.zeros(len(F), bool); print('magazine', int(mag.sum()), 'of', len(F)); parts = (('Body', ~mag), ('Magazine', mag & ~drop)); parts = [q for q in parts if q[1].sum() > 200]; acs, views, meshes, nodes, out = [], [], [], [], bytearray()
    def put(a, t, tgt, mm=False, st=0): out.extend(b'\0' * (-len(out) % 4)); views.append(dict(buffer=0, byteOffset=len(out), byteLength=a.nbytes, target=tgt, **(dict(byteStride=st) if st else {}))); out.extend(a.tobytes()); acs.append(dict(bufferView=len(views) - 1, componentType={'<f4': 5126, '<u4': 5125, '<u2': 5123, '|i1': 5120}[a.dtype.str], **(dict(normalized=True) if st else {}), count=len(a) if t != 'SCALAR' else a.size, type=t, **(dict(min=a.min(0).tolist(), max=a.max(0).tolist()) if mm else {}))); return len(acs) - 1
    count = lambda A: len(np.unique(np.round(A / 1e-5).astype(np.int64), axis=0)); hard = count(np.c_[V, U]) < .93 * count(np.c_[V, U, N * .01])   # creases with doubled points: they may close up, the borders of the picture (seams) may not
    def seams(v, uv): _, a = np.unique(np.round(v / 1e-6).astype(np.int64), axis=0, return_inverse=True); a = a.reshape(-1); lo = np.full((a.max() + 1, 2), 9.); hi = -lo; np.minimum.at(lo, a, uv); np.maximum.at(hi, a, uv); return (((hi - lo).max(1) > 1e-4)[a] * 2 * hard).astype(np.uint8)
    for pn, sel in parts:
        f = F[sel]; u, iv = np.unique(f, return_inverse=True); v, no, uv, f = V[u], N[u], U[u], iv.reshape(-1, 3).astype('<u4'); share = len(f) / len(F); want = [max(120, int(t * max(share, .10 if pn == 'Magazine' else 0))) for t in G['tris']]
        a, b = TMP + '/k.in', TMP + '/k.out'; open(a, 'wb').write(v.astype('<f4').tobytes() + np.concatenate([no, uv], 1).astype('<f4').tobytes() + f.tobytes() + seams(v, uv).tobytes()); print(pn, subprocess.run(['node', HERE + '/../scan/simplify.mjs', a, b, str(len(v)), str(f.size), *map(str, want)], capture_output=True, text=True, env={**os.environ, 'LR_TMP': TMP, **({'FLAGS': 'Permissive'} if hard else {})}).stdout.replace('\n', ' '))
        r = open(b, 'rb').read(); cn = np.frombuffer(r, '<u4', 3); o = 12
        for l in range(2):
            ix = np.frombuffer(r, '<u4', cn[l], o); o += cn[l] * 4; k, ii = np.unique(ix, return_inverse=True); A = dict(POSITION=put(v[k].astype('<f4'), 'VEC3', 34962, True), NORMAL=put(np.c_[np.round(no[k] * 127), np.zeros(len(k))].astype('i1'), 'VEC3', 34962, st=4), TEXCOORD_0=put(np.round(uv[k].clip(0, 1) * 65535).astype('<u2'), 'VEC2', 34962, st=4)); I = put(ii.reshape(-1).astype('<u2' if len(k) < 65536 else '<u4'), 'SCALAR', 34963); nodes.append(dict(name=f'{pn}_skin_LOD{l}', mesh=len(meshes))); meshes.append(dict(name=f'{pn}_skin_LOD{l}', primitives=[dict(attributes=A, indices=I)]))
    nodes.append(dict(name='root', children=list(range(len(nodes))))); out.extend(b'\0' * (-len(out) % 4)); t = json.dumps(dict(asset=dict(version='2.0'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=[len(nodes) - 1])], nodes=nodes, meshes=meshes, accessors=acs, bufferViews=views, buffers=[dict(byteLength=len(out))]), separators=(',', ':')).encode(); t += b' ' * (-len(t) % 4)
    J = json.load(open(OUT + 'sockets.json')); J['bounds'].setdefault(name, [V.min(0).tolist(), V.max(0).tolist()]); J['rest'].setdefault(name, [[-.22, 0], [.24, 0]]); b = np.array(J['bounds'][name]); J['bounds'][name] = [np.minimum(b[0], V.min(0)).round(4).tolist(), np.maximum(b[1], V.max(0)).round(4).tolist()]; Y = V[F[~mag].ravel()]; J['rest'][name] = [[q, round(float(Y[np.abs(Y[:, 2] - q) < .02][:, 1].min()), 4)] for q, _ in J['rest'][name]]; json.dump(J, open(OUT + 'sockets.json', 'w'), indent=1)
    fn = f'{OUT}{name}_skin.glb'; open(fn, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(t) + len(out)) + struct.pack('<I4s', len(t), b'JSON') + t + struct.pack('<I4s', len(out), b'BIN\0') + bytes(out)); print(subprocess.run(['node', HERE + '/pack.mjs', fn], capture_output=True, text=True, env={**os.environ, 'MESHOPT': os.environ.get('MESHOPT') or TMP + '/mo/node_modules/meshoptimizer/index.js'}).stdout.strip()); print(fn, os.path.getsize(fn) >> 10, 'KB', [os.path.getsize(f'{OUT}{name}_skin_{e}.webp') >> 10 for e in 'cnm'])
if __name__ == '__main__': main()
