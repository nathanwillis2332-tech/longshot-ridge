"""Weathered sandstone modules: cube-sphere solids sculpted analytically (blocky core, plane cuts, bedding, joints, pits).
Outputs rock_c.webp (albedo + AO), rock_n.webp (object-space normal), rocks.dat (3 LODs per module)."""
import numpy as np, json, gzip, os
from textures import OUT, enc, u8, sm, blur
from scipy import ndimage as nd
from PIL import Image
FACE = 340; GUT = 6; GRID = 30
from rocks_noise import vn, fbm
AX = [(np.array([1, 0, 0]), np.array([0, 0, -1]), np.array([0, 1, 0])), (np.array([-1, 0, 0]), np.array([0, 0, 1]), np.array([0, 1, 0])), (np.array([0, 1, 0]), np.array([1, 0, 0]), np.array([0, 0, -1])), (np.array([0, -1, 0]), np.array([1, 0, 0]), np.array([0, 0, 1])), (np.array([0, 0, 1]), np.array([1, 0, 0]), np.array([0, 1, 0])), (np.array([0, 0, -1]), np.array([-1, 0, 0]), np.array([0, 1, 0]))]
def dirs(f, u, v): n, a, b = AX[f]; u, v = np.tan(u * .7853981) , np.tan(v * .7853981); d = n + u[..., None] * a + v[..., None] * b; return d / np.linalg.norm(d, axis=-1, keepdims=True)
class Rock:
    def __init__(s, seed, ext, p, cuts, beds, cracks, rough, warp):
        r = s.r = np.random.default_rng(seed); s.seed = seed; s.ext = np.array(ext, float); s.p = p; s.rough = rough; s.warp = warp
        n = r.standard_normal((cuts, 3)); n[:, 1] *= .7; s.cn = n / np.linalg.norm(n, axis=1)[:, None]; s.ch = r.uniform(.66, .95, cuts); z = np.sort(r.uniform(-.85, .85, beds)); s.beds = z; s.bd = r.uniform(.35, 1, beds)
        c = r.standard_normal((cracks, 3)); c[:, 1] *= .25; s.kn = c / np.linalg.norm(c, axis=1)[:, None]; s.kh = r.uniform(-.45, .45, cracks); s.tilt = r.normal(0, .06, 2)
    def eval(s, d, fine):
        w = d + s.warp * np.stack([vn(d * 1.7 + 3, s.seed + 20), .5 * vn(d * 1.7 + 9, s.seed + 21), vn(d * 1.7 + 15, s.seed + 22)], -1); w /= np.linalg.norm(w, axis=-1, keepdims=True)
        R = (np.abs(w[..., 0]) ** s.p + np.abs(w[..., 1]) ** s.p + np.abs(w[..., 2]) ** s.p) ** (-1 / s.p); ih = 0
        for n, h in zip(s.cn, s.ch): c = np.maximum(w @ n, 1e-3); ih = ih + np.maximum(c / h * R, 0) ** 26
        R = R * (1 + ih) ** (-1 / 26.); P = d * R[..., None]; info = {}
        y = P[..., 1] + s.tilt[0] * P[..., 0] + s.tilt[1] * P[..., 2] + .035 * vn(P * 2.2, s.seed + 30); steep = 1 - np.clip(np.abs(d[..., 1]) - .55, 0, .45) / .45; D = 0; joint = 0
        for b, a in zip(s.beds, s.bd): e = y - b; g = np.exp(-(e / .030) ** 2) * (.6 + .6 * vn(P * 3.1 + b * 9, s.seed + 31)); joint = np.maximum(joint, np.clip(g, 0, 1) * a); D = D - .060 * a * np.clip(g, 0, 1.2) * steep + .022 * a * np.tanh(e / .05) * steep * np.exp(-np.abs(e) / .25)
        crack = 0
        for n, h in zip(s.kn, s.kh): e = np.abs(P @ n - h + .07 * vn(P * 2.4, s.seed + 40)); lim = sm(-.3, .25, vn(P * 1.3 + h * 7, s.seed + 41)); g = np.exp(-(e / .016) ** 2) * lim; crack = np.maximum(crack, g); D = D - .10 * g - .025 * np.exp(-(e / .07) ** 2) * lim
        D = D + s.rough * (.050 * fbm(P * 1.9, s.seed + 50, 4) + .5 * .055 * -np.abs(fbm(P * 4.2, s.seed + 55, 3)))
        if fine: D = D + s.rough * (.010 * fbm(P * 17, s.seed + 60, 4, .62) - .007 * sm(.35, .8, vn(P * 13, s.seed + 64)) * steep + .0035 * np.sin(y * 95 + 5 * vn(P * 3, s.seed + 66)) * steep * sm(-.2, .6, vn(P * 2.6, s.seed + 65)))
        info.update(y=y, joint=joint, crack=crack, steep=steep, P=P); return P * (1 + D / np.maximum(R, .4))[..., None] * s.ext, info
MODS = [Rock(101, (1.0, .78, .86), 5.5, 7, 3, 3, 1.0, .16), Rock(102, (1.0, .62, .80), 4.2, 8, 3, 2, 1.1, .20), Rock(103, (.92, .90, .84), 3.4, 9, 2, 2, 1.0, .22), Rock(104, (1.0, .70, .66), 6.5, 6, 4, 4, .9, .12), Rock(105, (1.35, .34, .95), 7.0, 6, 3, 4, .8, .12), Rock(106, (.66, 1.25, .60), 5.0, 7, 6, 2, 1.0, .15)]
CS, NS = np.zeros((2048, 2048, 4)), np.zeros((2048, 2048, 3)); out = []; blobs = []
for m, rk in enumerate(MODS):
    ox, oy = (m % 2) * 1024, (m // 2) * 682; pal = np.array([[.440, .305, .182], [.375, .245, .138], [.500, .368, .232], [.330, .205, .118]]); faces = []
    for f in range(6):
        g = 26; n = FACE + 2 * g; t = (np.arange(n) - g + .5) / FACE; inner = 1 - 2 * GUT / FACE; c = (t * 2 - 1) / inner; u, v = np.meshgrid(c, -c); d = dirs(f, u, v); P, I = rk.eval(d, True); du = np.gradient(P, axis=1); dv = -np.gradient(P, axis=0); N = np.cross(du, dv); N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
        R = np.linalg.norm(P / rk.ext, axis=-1); cv = lambda q: R - nd.gaussian_filter(R, q, mode='nearest'); ao = np.clip(1 + np.minimum(0, cv(3)) * 16, .35, 1) * np.clip(1 + np.minimum(0, cv(11)) * 7, .45, 1); edge = np.clip(np.maximum(0, cv(4)) * 28, 0, 1)
        p = I['P']; band = vn(np.stack([p[..., 0] * .5, I['y'] * 9, p[..., 2] * .5], -1), rk.seed + 70) * .6 + vn(np.stack([p[..., 0] * .8, I['y'] * 24, p[..., 2] * .8], -1), rk.seed + 71) * .4; bl = fbm(p * 1.8, rk.seed + 72, 4)
        a = sm(-.6, .6, band)[..., None]; C = pal[1] * (1 - a) + pal[0] * a; k = sm(.15, .9, bl)[..., None]; C = C * (1 - k) + pal[2] * k; k = sm(.2, 1., -bl + .3 * band)[..., None] * .7; C = C * (1 - k) + pal[3] * k
        var = sm(.1, .7, fbm(p * 2.7 + 5, rk.seed + 74, 4) + .35 * np.clip(d[..., 1], -1, 1))[..., None] * .42; C = C * (1 - var) + np.array([.235, .150, .098]) * var  # desert varnish
        C = C * (1 + .16 * fbm(p * 18, rk.seed + 76, 3))[..., None] * (1 + .22 * edge[..., None]); C = C * (1 - .55 * np.clip(I['joint'] * .5 + I['crack'], 0, 1))[..., None] * (.60 + .40 * ao)[..., None]
        streak = sm(.2, .9, vn(np.stack([p[..., 0] * 7, p[..., 1] * .8, p[..., 2] * 7], -1), rk.seed + 77))[..., None] * I['steep'][..., None] * .22; C = C * (1 - streak)
        s_ = slice(g, g + FACE); x0, y0 = ox + (f % 3) * 341, oy + (f // 3) * 341; NS[y0:y0 + FACE, x0:x0 + FACE] = N[s_, s_]; CS[y0:y0 + FACE, x0:x0 + FACE, :3] = C[s_, s_]; CS[y0:y0 + FACE, x0:x0 + FACE, 3] = ao[s_, s_]
    lods = []
    for q in (16, 7, 3):
        V = []; U = []; T = []
        for f in range(6):
            c = np.linspace(-1, 1, q + 1); u, v = np.meshgrid(c, c); P, _ = rk.eval(dirs(f, u, v), False); b = sum(len(x) for x in V); V.append(P.reshape(-1, 3)); fx, fy = ox + (f % 3) * 341, oy + (f // 3) * 341
            px = fx + GUT + (u + 1) / 2 * (FACE - 2 * GUT); py = fy + GUT + (1 - (v + 1) / 2) * (FACE - 2 * GUT); U.append(np.stack([px / 2048, 1 - py / 2048], -1).reshape(-1, 2))
            for j in range(q):
                for i in range(q): A = b + j * (q + 1) + i; T += [A, A + 1, A + q + 2, A, A + q + 2, A + q + 1] if (i + j) & 1 else [A, A + 1, A + q + 1, A + 1, A + q + 2, A + q + 1]
        V = np.concatenate(V).astype('<f4'); U = np.concatenate(U).astype('<f4'); T = np.array(T, '<u2'); lods.append([len(V), len(T)]); blobs += [V.tobytes(), U.tobytes(), T.tobytes() + b'\0' * (-len(T) * 2 % 4)]
        if q == 16: lo, hi = V.min(0), V.max(0); print(m, lo.round(2), hi.round(2))
    out.append(dict(lods=lods, lo=lo.tolist(), hi=hi.tolist()))
C = np.concatenate([np.clip(CS[..., :3], 0, 1) ** (1 / 2.2), CS[..., 3:]], -1); Image.fromarray(u8(C)).save(OUT + 'rock_c.webp', quality=90, method=4, alpha_quality=80); Image.fromarray(u8(enc(NS))).save(OUT + 'rock_n.webp', quality=92, method=4, alpha_quality=80)
j = json.dumps(out).encode(); j += b' ' * (-len(j) % 4); open(OUT + 'rocks.dat', 'wb').write(gzip.compress(len(j).to_bytes(4, 'little') + j + b''.join(blobs), 9)); print({f: os.path.getsize(OUT + f) // 1024 for f in ('rock_c.webp', 'rock_n.webp', 'rocks.dat')})
