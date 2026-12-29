import sys, time, json, os, numpy as np
from sim import *
from scipy.ndimage import gaussian_filter
T = 192; NF = 64
def run(name, n, seed):
    t0 = time.time(); N = noise3((66, 66, 66), 5, 30, np.random.default_rng(5), 1.25); N[-1] = N[0]; N[:, -1] = N[:, 0]; N[:, :, -1] = N[:, :, 0]
    s = Sim((n, n, n), seed); fr, mv = [], []; X, Y, Z = s.X, s.Y, s.Z; rng = s.rng; dtf = 1.0
    cfg = globals()['setup_' + name](s, n, rng)
    for i in range(NF + cfg.get('pre', 0) + cfg.get('loop', 0)):
        for q in range(cfg['sub']): cfg['step'](i, q)
        if i < cfg.get('pre', 0): continue
        f = i - cfg.get('pre', 0); win = cfg['win'](f / NF); y0 = cfg['y0'](f / NF)
        D, H, U, V = upres(np.maximum(s.d, 0), s.t, s.u, s.v, s.C, s.weights(), N, T, cfg['det'], win, y0)
        res, w, inv = lightmaps(D, H, cfg['sig'] * win, cfg.get('soft', .28)); k = T / (n * win) * cfg['sub'] * cfg['dt']
        m = np.stack([(w * U).sum(2) * inv * k, (w * V).sum(2) * inv * k], -1); m = np.stack([gaussian_filter(m[..., c] * np.clip(res['a'] * 8, 0, 1), 3) for c in (0, 1)], -1); mv.append(m)
        for key in 'rltbfk': res[key] = fill(res[key], res['a'])
        # border guard
        g = np.minimum(np.arange(T) + .5, T - .5 - np.arange(T)); g = np.clip((g - 1) / (T * .07), 0, 1); g = g * g * (3 - 2 * g); ga = g[:, None] * (np.ones(T)[None] if cfg.get('ground') is None else np.where(np.arange(T) < T / 2, 1, g)[None]); ga = ga * (1 if cfg.get('ground') else g[None, :])
        res['a'] = res['a'] * ga; res['h'] = res['h'] * ga
        if not cfg.get('heat'): res.pop('h')
        else: res['h'] = 1 - np.exp(-res['h'] * cfg['heat'])
        fr.append(res)
        if f % 16 == 0: print(name, f, round(time.time() - t0), 's', 'a', round(float(res['a'].max()), 2), 'cov', round(float((res['a'] > .1).mean()), 2), flush=True)
    L = cfg.get('loop', 0)
    if L:   # cross fade the tail into the head so the flipbook loops
        for j in range(L):
            k = (j + .5) / L
            for key in fr[0]: fr[j][key] = fr[j][key] * k + fr[NF + j][key] * (1 - k)
            mv[j] = mv[j] * k + mv[NF + j] * (1 - k)
        fr, mv = fr[:NF], mv[:NF]
    sh, mm = write(name, fr, mv); meta = os.path.join(OUT, 'fx.json'); J = json.load(open(meta)) if os.path.exists(meta) else {}; J[name] = {'mv': round(float(mm), 5)}; json.dump(J, open(meta, 'w'))
    os.makedirs(PREV, exist_ok=True); preview(name)
    print(name, 'done', round(time.time() - t0), 's')

def preview(name):
    sh = {k: np.asarray(Image.open(f'{OUT}/{name}_{k}.webp').convert('L')).astype(F) / 255 for k in 'rltbfkah' if os.path.exists(f'{OUT}/{name}_{k}.webp')}
    lit = (.75 * sh['l'] + .25 * sh['f'] + .18 * sh['t']); comp = np.clip((lit * .8) * sh['a'] + .35 * (1 - sh['a']), 0, 1) ** (1 / 1.6); comp = comp[..., None].repeat(3, -1)
    if 'h' in sh: h = sh['h'][..., None]; comp = np.clip(comp * (1 - h * .5) + np.concatenate([h * 1.4, h**1.8, h**4], -1), 0, 1)
    Image.fromarray((comp * 255).astype(np.uint8)).resize((1152, 1152), Image.LANCZOS).save(f'{PREV}/{name}.png')

def blob(s, n, rng, r, amp, lo=2, hi=14, cy=.5, sy=1.):
    nz = noise3((n,) * 3, lo, hi, rng, 1.5); R = np.sqrt(s.X**2 + ((s.Y - cy) * sy)**2 + s.Z**2); return np.clip((r + amp * nz - R) / .035, 0, 1).astype(F)

def setup_billow(s, n, rng):
    s.d = blob(s, n, rng, .19, .05, lo=1.5, cy=.45); s.t = s.d * (1 + .35 * noise3((n,) * 3, 2, 8, rng)); s.t = np.maximum(s.t, 0)
    a = curl_noise((n,) * 3, 2, 12, rng, s.p, 1.5); k = n / 112 * 1.35; s.u, s.v, s.w = (a[0] * k * s.d, a[1] * k * s.d, a[2] * k * s.d); r = np.sqrt(s.X**2 + (s.Y - .45)**2 + s.Z**2) + .02
    e = 1.7 * k * s.d; 
    def step(i, q):
        t = i / NF; b = (.05 if t < .5 else .02) * n / 112
        if t < .3: # keeps swelling
            f = .022 * k * np.exp(-(r / .3)**2); s.u += f * s.X / r; s.w += f * s.Z / r; s.v += f * (s.Y - .45) / r
        s.step(1.0, buoy=b, conf=.32, vdamp=.012, ddiss=.004 + .012 * t, cool=.012); s.v -= s.v[s.d > .05].mean() * .9
    return dict(step=step, sub=2, dt=1.0, sig=46, det=.9, win=lambda t: .70 + .26 * min(1, t * 1.6)**.7, y0=lambda t: .5 - (.70 + .26 * min(1, t * 1.6)**.7) / 2 - .02, soft=.25)

def setup_dust(s, n, rng):
    s.d = blob(s, n, rng, .20, .075, 2, 12, cy=.44, sy=1.25) * np.clip(.55 + .45 * noise3((n,) * 3, 2, 10, rng), .05, 1.3); s.t = s.d.copy()
    a = curl_noise((n,) * 3, 1, 9, rng, s.p, 1.6); k = 1.5 * n / 112; m = gaussian_filter(np.clip(s.d * 2, 0, 1), 4); s.u, s.v, s.w = (a[c] * k * m for c in range(3))
    amb = curl_noise((n,) * 3, 2, 14, rng, s.p, 1.8)
    def step(i, q):
        t = i / NF
        for c, f in zip((0, 1, 2), (s.u, s.v, s.w)): f += amb[c] * .012 * n / 112
        s.step(1.0, buoy=.012 * n / 112, conf=.18, vdamp=.008, ddiss=.006 + .004 * t, cool=.006); s.v -= s.v[s.d > .03].mean() * .9; s.u -= s.u[s.d > .03].mean() * .9
    return dict(step=step, sub=2, dt=1.0, sig=17, det=.8, win=lambda t: .66 + .30 * min(1, t * 1.5)**.7, y0=lambda t: .5 - (.66 + .30 * min(1, t * 1.5)**.7) / 2 - .03, soft=.35)

@njit(parallel=True, fastmath=True)
def pmove(P, V, K, U, dt, g, amp, n, floor):
    for i in prange(P.shape[1]):
        x = P[0, i]; y = P[1, i]; z = P[2, i]; k = K[i]; q = (x + .5) * n % (n - 2); r = y * n % (n - 2); s = (z + .5) * n % (n - 2)
        e = np.exp(-k * dt)
        for c in range(3):
            t = tri(U[c], q, r, s) * amp * min(1.0, k * .12); V[c, i] = t + (V[c, i] - t) * e
        V[1, i] -= g * dt * min(1.0, 7.0 / k)
        for c in range(3): P[c, i] += V[c, i] * dt
        if P[1, i] < floor: P[1, i] = floor; V[0, i] *= .4; V[2, i] *= .4; V[1, i] = 0.0

@njit(fastmath=True)
def splat(P, W, on, n):
    D = np.zeros((n, n, n), np.float32)
    for i in range(P.shape[1]):
        if not on[i]: continue
        x = (P[0, i] + .5) * n - .5; y = P[1, i] * n - .5; z = (P[2, i] + .5) * n - .5; a = int(np.floor(x)); b = int(np.floor(y)); c = int(np.floor(z))
        if a < 0 or b < 0 or c < 0 or a > n - 2 or b > n - 2 or c > n - 2: continue
        x -= a; y -= b; z -= c
        for p in range(2):
            for q in range(2):
                for r in range(2): D[a + p, b + q, c + r] += W[i] * (x if p else 1 - x) * (y if q else 1 - y) * (z if r else 1 - z)
    return D

def setup_jet(s, n, rng):
    """bullet strike in dry sand: ballistic multi-finger ejecta curtain, fines stop on drag and hang as dust, grains fall back"""
    M = 700000; nf = 34; az = rng.uniform(0, 2 * np.pi, nf); tl = np.abs(rng.normal(0, .30, nf)); tl[:7] = rng.uniform(.02, .16, 7); vf = rng.uniform(.4, 1.0, nf) * np.exp(-tl * 1.0); vf[:7] = [1.15, 1.0, .92, .82, .7, .6, .9]; wf = rng.uniform(.4, 1., nf); wf[:7] = 1.3
    f = rng.choice(nf, M, p=wf / wf.sum()); jit = rng.normal(0, 1, (2, M)) * (.012 + .07 * rng.random(M)**2); dx, dz = np.cos(az[f]) * tl[f] + jit[0], np.sin(az[f]) * tl[f] + jit[1]
    sk = rng.random(M) < .16; a2 = rng.uniform(0, 2 * np.pi, M); r2 = rng.uniform(.8, 2.4, M); dx, dz = np.where(sk, np.cos(a2) * r2, dx), np.where(sk, np.sin(a2) * r2, dz)
    sp = 5.6 * vf[f] * rng.random(M)**1.15; sp = np.where(sk, 1.1 * rng.random(M), sp); d = np.stack([dx, np.ones(M), dz]); d /= np.linalg.norm(d, axis=0); s.V = (d * sp).astype(F); s.P = (np.stack([dx * .01 + rng.normal(0, .004, M), np.full(M, .012), dz * .01 + rng.normal(0, .004, M)])).astype(F)
    K = np.exp(rng.normal(1.95, .5, M)).astype(F); hv = rng.random(M) < .22; K[hv] = np.exp(rng.normal(.2, .3, hv.sum())); s.K = K; W = np.where(hv, .35, 1.).astype(F) * 2.6e-3 * (n / 160)**3 * 40; t0 = rng.exponential(.028, M) * np.where(sk, .5, 1); s.now = 0.
    U = np.stack(curl_noise((n,) * 3, 2, 16, rng, s.p, 1.55)).astype(F); s.frame = 0
    def step(i, q):
        dt = (.10 + .9 * min(1, (i / NF) * 1.6)) * 2.0 / NF / 1.9                          # flipbook time runs fast first, slow later
        s.now += dt; on = t0 < s.now; mv = np.where(on)[0]; P, V = s.P[:, mv], s.V[:, mv]; pmove(P, V, s.K[mv], U, dt, 1.15, .03 + .26 * min(1, s.now / .6), n, .012); s.P[:, mv] = P; s.V[:, mv] = V
        D = splat(s.P, W, on, n); D = gaussian_filter(D, .75 + 1.3 * min(1, s.now / 1.2)); s.d = np.clip(D * (1 - .45 * s.now / 2), 0, 3).astype(F); s.t = s.d
        w = splat(s.P, np.ones(M, F), on, n) + 1e-4; k = dt * n; s.u, s.v, s.w = (gaussian_filter(splat(s.P, s.V[c] * k, on, n) / w, 1) for c in range(3))
    return dict(step=step, sub=1, dt=1.0, sig=30, det=1.0, win=lambda t: .98, y0=lambda t: .008, ground=True, soft=.35)

def setup_flame(s, n, rng):
    s.solid = 2; k = n / 112; ns = [noise3((n, 64, n), 2, 9, rng, 1.1) for _ in range(1)][0]; R = np.sqrt((s.X)**2 + (s.Z)**2); base = curl_noise((n,) * 3, 3, 16, rng, s.p, 1.3); c = [0]
    def step(i, q):
        c[0] += 1; y = (c[0] * .55) % 63; a = int(y); f = y - a; nn = ns[:, a] * (1 - f) + ns[:, a + 1] * f
        src = np.clip(1.0 * np.exp(-(R[:, 0] / .13)**2) + .55 * nn * np.exp(-(R[:, 0] / .2)**2) - .38, 0, 1)
        for y_ in range(3, 7): s.t[:, y_] = np.maximum(s.t[:, y_], src * 1.25); s.d[:, y_] = np.maximum(s.d[:, y_], src * .5)
        for q_, f_ in zip((0, 1, 2), (s.u, s.v, s.w)): f_ += base[q_] * .05 * k * np.clip(s.t * 3, 0, 1)
        s.step(1.0, buoy=.36 * k, conf=.40, vdamp=.015, ddiss=.02, cool=.052)
    return dict(step=step, sub=2, dt=1.0, sig=9, det=.7, win=lambda t: .80, y0=lambda t: .03, ground=True, heat=1.35, pre=30, loop=16, soft=.4)

if __name__ == '__main__':
    n = int(sys.argv[sys.argv.index('--n') + 1]) if '--n' in sys.argv else 112
    for a in sys.argv[1:]:
        if a in ('billow', 'dust', 'jet', 'flame'): run(a, n, {'billow': 11, 'dust': 23, 'jet': 37, 'flame': 41}[a])
