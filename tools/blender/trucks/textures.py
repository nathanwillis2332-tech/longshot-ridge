"""UV atlas packing + texture-space weathering. Every texel knows its 3D position, normal, distance to the nearest panel edge,
two scales of ambient occlusion and its material, so rust starts at seams, dust settles on ledges and mud follows the wheels."""
import numpy as np, cv2, time
from numba import njit, prange
from kernel import MID, MATS, TID
from scipy.ndimage import distance_transform_edt, gaussian_filter

# ---------------------------------------------------------------- packing
@njit(cache=True)
def _pack(w, h, W, H):
    n = len(w); X = np.full(n, -1, np.int64); Y = np.zeros(n, np.int64); sky = np.zeros(W, np.int64)
    for i in range(n):
        bw, bh = w[i], h[i]; best = 1 << 60; bx = -1
        if bw > W: return X, Y, False
        # sliding window maximum over the skyline
        dq = np.empty(W, np.int64); a = 0; b = 0
        for x in range(W):
            while b > a and sky[dq[b - 1]] <= sky[x]: b -= 1
            dq[b] = x; b += 1
            if dq[a] <= x - bw: a += 1
            if x >= bw - 1:
                m = sky[dq[a]]; s = m * 4096 + (x - bw + 1)
                if m + bh <= H and s < best: best = s; bx = x - bw + 1
        if bx < 0: return X, Y, False
        y = best // 4096; X[i] = bx; Y[i] = y; sky[bx:bx + bw] = y + bh
    return X, Y, True
def pack(charts, size, pad=3):
    ks = list(charts); d = np.array([(charts[k]['hi'] - charts[k]['lo']) * charts[k]['scale'] for k in ks]); rot = d[:, 1] > d[:, 0]; d2 = np.where(rot[:, None], d[:, ::-1], d); lo, hi = 60.0, 900.0; best = None
    for _ in range(13):
        m = (lo * hi) ** .5; w = np.ceil(d2[:, 0] * m).astype(np.int64) + 2 * pad; h = np.ceil(d2[:, 1] * m).astype(np.int64) + 2 * pad; o = np.lexsort((-w, -h)); X, Y, ok = _pack(w[o], h[o], size, size)
        if ok: best = (m, o, X, Y); lo = m
        else: hi = m
    m, o, X, Y = best
    for j, i in enumerate(o): c = charts[ks[i]]; c['px'] = (X[j] + pad, Y[j] + pad); c['rot'] = bool(rot[i]); c['ppm'] = m * c['scale']; c['wh'] = d2[i] * m
    used = (d2.prod(1).sum()) * m * m / size ** 2; print(f'atlas: {len(ks)} charts, {m:.0f} px/m, {used * 100:.0f}% used'); return m
def atlas_uv(c, UV):
    q = (UV - c['lo']) * c['ppm']; q = q[:, ::-1] if c['rot'] else q; q = np.clip(q, -1, c['wh'] + 1); return q + np.array(c['px'], float)

# ---------------------------------------------------------------- rasteriser
@njit(cache=True)
def _raster(T, A, mat, dens, bone, buf, mb, db, bb, done, S):
    for t in range(len(T)):
        x0, y0, x1, y1, x2, y2 = T[t, 0, 0], T[t, 0, 1], T[t, 1, 0], T[t, 1, 1], T[t, 2, 0], T[t, 2, 1]; ar = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0)
        if abs(ar) < 1e-9: continue
        ax, bx = int(np.floor(min(x0, x1, x2) - .7)), int(np.ceil(max(x0, x1, x2) + .7)); ay, by = int(np.floor(min(y0, y1, y2) - .7)), int(np.ceil(max(y0, y1, y2) + .7)); e = .75 * max(abs(x1 - x0) + abs(y1 - y0), abs(x2 - x0) + abs(y2 - y0), abs(x2 - x1) + abs(y2 - y1)) / abs(ar)
        for y in range(max(ay, 0), min(by, S)):
            for x in range(max(ax, 0), min(bx, S)):
                px, py = x + .5, y + .5; b1 = ((px - x0) * (y2 - y0) - (x2 - x0) * (py - y0)) / ar; b2 = ((x1 - x0) * (py - y0) - (px - x0) * (y1 - y0)) / ar; b0 = 1 - b1 - b2; mn = min(b0, b1, b2)
                if mn < -min(e, 3.0): continue
                q = 2 if mn >= 0 else 1
                if done[y, x] >= q: continue
                done[y, x] = q; c0, c1, c2 = max(b0, 0.), max(b1, 0.), max(b2, 0.); s = c0 + c1 + c2; c0 /= s; c1 /= s; c2 /= s
                for k in range(A.shape[2]): buf[y, x, k] = c0 * A[t, 0, k] + c1 * A[t, 1, k] + c2 * A[t, 2, k]
                mb[y, x] = mat[t]; db[y, x] = dens[t]; bb[y, x] = bone[t]
def raster(B, S):
    T, A, m, d, bn = [], [], [], [], []
    for p in B.parts:
        if not p['new']: continue
        c = B.charts[p['chart']]; q = atlas_uv(c, p['UV']); a = np.concatenate([p['P'], p['N'], p['edge'][:, None], p['UV']], 1); F = p['F']; T.append(q[F]); A.append(a[F]); k = len(F); m.append(np.full(k, p['mat'])); d.append(np.full(k, c['ppm'])); bn.append(np.full(k, p['bone'] + 256 * p['tag']))
    buf = np.zeros((S, S, 9), np.float32); mb = np.full((S, S), 255, np.uint8); db = np.ones((S, S), np.float32); bb = np.zeros((S, S), np.int32); done = np.zeros((S, S), np.uint8)
    _raster(np.concatenate(T).astype(np.float64), np.concatenate(A).astype(np.float32), np.concatenate(m).astype(np.uint8), np.concatenate(d).astype(np.float32), np.concatenate(bn).astype(np.int32), buf, mb, db, bb, done, S); return buf, mb, db, bb, done > 0

# ---------------------------------------------------------------- noise (texel lists)
@njit(cache=True, fastmath=True)
def _hash(i, j, k, s):
    h = (i * 374761393 + j * 668265263 + k * 1440662683 + s * 1274126177) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h = h ^ (h >> 16); return h
@njit(cache=True, fastmath=True, parallel=True)
def fbm(P, fx, fy, fz, octv, seed):
    n = len(P); o = np.empty(n, np.float32)
    for q in prange(n):
        x, y, z = P[q, 0] * fx + 100.0, P[q, 1] * fy + 100.0, P[q, 2] * fz + 100.0; s = 0.0; a = 1.0; t = 0.0
        for k in range(octv):
            i, j, l = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); u, v, w = x - i, y - j, z - l; uu, vv, ww = u * u * (3 - 2 * u), v * v * (3 - 2 * v), w * w * (3 - 2 * w); r = 0.0
            for c in range(8):
                di, dj, dk = c & 1, (c >> 1) & 1, c >> 2; h = _hash(i + di, j + dj, l + dk, seed + k); g = ((h & 1023) / 511.5 - 1) * (u - di) + (((h >> 10) & 1023) / 511.5 - 1) * (v - dj) + (((h >> 20) & 1023) / 511.5 - 1) * (w - dk); r += g * (uu if di else 1 - uu) * (vv if dj else 1 - vv) * (ww if dk else 1 - ww)
            s += a * r; t += a; a *= .52; x = x * 2.03 + 11.3; y = y * 2.03 - 7.1; z = z * 2.03 + 5.7
        o[q] = s / t * 2.2
    return o
def ss(a, b, x): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * (t[:, None] if np.ndim(t) == 1 else t)
C = lambda *a: np.array(a, np.float32)

# ---------------------------------------------------------------- ambient occlusion
def occlusion(B, P, N, rays, dist, seed, ground=True, skip=()):
    from embreex import rtcore_scene as rtcs; from embreex.mesh_construction import TriangleMesh
    ps = [p for p in B.parts if p['mat'] not in skip]; V_ = np.concatenate([p['P'] for p in ps]); o = np.cumsum([0] + [len(p['P']) for p in ps[:-1]]); F = np.concatenate([p['F'] + k for p, k in zip(ps, o)])
    if ground: g = len(V_); V_ = np.concatenate([V_, np.array([(-9, 0, -9), (9, 0, -9), (9, 0, 9), (-9, 0, 9)], float)]); F = np.concatenate([F, [(g, g + 2, g + 1), (g, g + 3, g + 2)]])
    sc = rtcs.EmbreeScene(); TriangleMesh(sc, V_.astype(np.float32), F.astype(np.int32)); rg = np.random.default_rng(seed); n = len(P); occ = np.zeros(n, np.float32); org = (P + N * .0025).astype(np.float32); a = np.where(np.abs(N[:, 1:2]) < .9, np.array([[0, 1, 0]]), np.array([[1, 0, 0]])); t = np.cross(N, a); t /= np.linalg.norm(t, axis=1, keepdims=True); b = np.cross(N, t); u0, v0 = rg.random(n), rg.random(n)
    for i in range(rays):
        u = (u0 + i * .7548776662) % 1; v = (v0 + i * .5698402909) % 1; r = np.sqrt(u); ph = 2 * np.pi * v; d = t * (r * np.cos(ph))[:, None] + b * (r * np.sin(ph))[:, None] + N * np.sqrt(1 - u)[:, None]; h = sc.run(org, d.astype(np.float32), np.full(n, dist, np.float32), query='OCCLUDED'); occ += (h >= 0)
    return occ / rays

# ---------------------------------------------------------------- palettes (linear albedo)
PAL = [
  dict(A=C(.135, .185, .215), B=C(.075, .095, .105), wheel=C(.34, .33, .30), rust=.06, fade=.45, chalk=C(.275, .315, .325), primers=[((.84, .72, -.55), .22, 0), ((-.6, 1.07, 1.7), .20, 1), ((-.84, .75, -2.2), .26, 0)], part={}, band=(.63, .012)),
  dict(A=C(.125, .130, .070), B=C(.23, .19, .125), wheel=C(.115, .12, .065), rust=.05, fade=.45, chalk=C(.30, .29, .19), primers=[((.89, .9, 1.8), .22, 1), ((-.89, .95, .5), .30, 0)], part={}, blot=(C(.21, .155, .085), .10)),
  dict(A=C(.355, .126, .040), B=C(.40, .33, .22), wheel=C(.27, .115, .045), rust=.17, fade=.40, chalk=C(.42, .225, .115), primers=[((.86, .80, -.35), .24, 1), ((.5, 1.13, 1.7), .26, 0), ((-.86, .7, -2.2), .3, 1)], part={'doorFL': C(1.0, 1.12, 1.35)}),
  dict(A=C(.47, .44, .36), B=C(.16, .27, .28), wheel=C(.42, .39, .32), rust=.25, fade=.30, stain=.30, chalk=C(.52, .485, .41), primers=[((.86, .85, 1.6), .34, 0), ((-.5, 1.15, 1.6), .24, 1)], part={'doorFR': C(.42, .62, .62), 'tailgate': C(.9, .86, .8)}),
  dict(A=C(.215, .060, .036), B=C(.44, .39, .29), wheel=C(.40, .36, .27), rust=.13, fade=.42, chalk=C(.34, .165, .105), primers=[((.82, .75, 1.6), .16, 0), ((.8, 1.0, -1.2), .30, 1)], part={'tailgate': C(.75, .95, 1.0)}, split=1.185),
]
SAND = C(.50, .385, .255); MUD = C(.27, .185, .115); RD, RM, RO = C(.040, .019, .012), C(.135, .050, .021), C(.30, .118, .036)

def synth(B, D, S=2048, seed=0):
    t0 = time.time(); pal = PAL[D['id']]; pack(B.charts, S); buf, mb, db, bb, done = raster(B, S); idx = np.nonzero(done.ravel())[0]; q = buf.reshape(-1, 9)[idx]; P, N, edge, UV = q[:, :3], q[:, 3:6], q[:, 6], q[:, 7:9]; N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-6); mat = mb.ravel()[idx]; dens = db.ravel()[idx]; bone = bb.ravel()[idx] & 255; tag = bb.ravel()[idx] >> 8; n = len(idx); print(f'  raster {n} texels {time.time() - t0:.1f}s')
    # occlusion on a half-res subset, spread back
    yx = np.stack([idx // S, idx % S], -1); sub = (yx[:, 0] % 2 == 0) & (yx[:, 1] % 2 == 0)
    def spread(v):
        g = np.zeros((S // 2, S // 2), np.float32); w = np.zeros_like(g); y, x = yx[sub][:, 0] // 2, yx[sub][:, 1] // 2; g[y, x] = v; w[y, x] = 1; g2 = cv2.GaussianBlur(g, (0, 0), .8); w2 = cv2.GaussianBlur(w, (0, 0), .8); g = np.where(w2 > 1e-3, g2 / np.maximum(w2, 1e-3), 0); i = distance_transform_edt(w2 <= 1e-3, return_distances=False, return_indices=True); g = g[i[0], i[1]]; g = cv2.resize(g, (S, S), interpolation=cv2.INTER_LINEAR); return g.ravel()[idx]
    ao = 1 - spread(occlusion(B, P[sub].astype(float), N[sub].astype(float), 28, 1.3, 1)); cav = spread(occlusion(B, P[sub].astype(float), N[sub].astype(float), 12, .07, 2, ground=False, skip=())); print(f'  ao {time.time() - t0:.1f}s')
    # noise set
    s = 100 * D['id'] + 7; n1 = fbm(P, 1.6, 1.6, 1.6, 4, s); n2 = fbm(P, 6, 6, 6, 5, s + 10); n3 = fbm(P, 30, 30, 30, 3, s + 20); n4 = fbm(P, 110, 110, 110, 2, s + 30); drip = fbm(P, 30, 1.3, 30, 4, s + 40); brush = fbm(P, 5, 34, 2.2, 3, s + 50); grain = np.random.default_rng(s).normal(0, 1, n).astype(np.float32); print(f'  noise {time.time() - t0:.1f}s')
    y, up = P[:, 1], N[:, 1]; vert = ss(.75, .35, np.abs(up)); low = ss(1.05, .35, y); col = np.zeros((n, 3), np.float32); rough = np.full(n, .8, np.float32); metal = np.zeros(n, np.float32); H = np.zeros(n, np.float32); dustk = np.ones(n, np.float32); inside = np.isin(tag, [TID['interior']])
    M = lambda *a: np.isin(mat, [MID[k] for k in a])
    edgew = np.exp(-np.maximum(edge, 0) / .007); wd = np.minimum(np.hypot(P[:, 2] - D['zf'], y - D['R']), np.hypot(P[:, 2] - D['zr'], y - D['R']))
    # ---- scratches: strokes in texture space
    sm = np.zeros((S, S), np.uint8); sd = np.zeros((S, S), np.uint8); rg = np.random.default_rng(s + 1)
    for k, c in B.charts.items():
        if c['mat'] not in ('paintA', 'paintB', 'wheel', 'jerry', 'barrel', 'plastic', 'ammo', 'gunmetal'): continue
        w, h = c['wh']; x0, y0 = c['px']; a = w * h
        for _ in range(int(a / 1500 * rg.uniform(.5, 1.3)) + (rg.random() < .3)):
            L = min(rg.exponential(38) + 5, 260); th = rg.normal(0, .22) + (np.pi / 2 if c['rot'] and rg.random() < .8 or rg.random() < .12 else 0); p = np.array([x0 + rg.random() * w, y0 + rg.random() * h]); d = np.array([np.cos(th), np.sin(th)]) * L; pts = np.array([p, p + d * .5 + rg.normal(0, 1.5, 2), p + d]); pts[:, 0] = np.clip(pts[:, 0], x0, x0 + w); pts[:, 1] = np.clip(pts[:, 1], y0, y0 + h); v = int(rg.uniform(50, 230)); cv2.polylines(sm if rg.random() < .75 else sd, [np.round(pts * 8).astype(np.int32)], False, v, 1, cv2.LINE_AA, 3)
        for _ in range(int(a / 60000 * rg.uniform(0, 2))): # scrape clusters
            p = np.array([x0 + rg.random() * w, y0 + rg.random() * h]); th = rg.normal(0, .15) + (np.pi / 2 if c['rot'] else 0)
            for _ in range(rg.integers(6, 22)): o = rg.normal(0, 5, 2); L = rg.uniform(15, 90); d = np.array([np.cos(th), np.sin(th)]) * L; pts = np.array([p + o, p + o + d]); pts[:, 0] = np.clip(pts[:, 0], x0, x0 + w); pts[:, 1] = np.clip(pts[:, 1], y0, y0 + h); cv2.polylines(sd, [np.round(pts * 8).astype(np.int32)], False, int(rg.uniform(40, 200)), 1, cv2.LINE_AA, 3)
    sm = sm.ravel()[idx] / 255.; sd = sd.ravel()[idx] / 255.
    rustc = mix(mix(np.tile(RD, (n, 1)), np.tile(RM, (n, 1)), ss(-.5, .3, n3 + .5 * n2)), np.tile(RO, (n, 1)), ss(.0, .9, n3 * .7 + n4 * .5 + .25)) * (1 + .10 * grain[:, None])
    def paintwork(m, base, fade, lvl, chipk=1.0):
        i = np.nonzero(m)[0]
        if not len(i): return
        g = lambda a: a[i]; c = np.broadcast_to(base, (len(i), 3)).astype(np.float32).copy(); sun = np.clip(.30 + .55 * g(up) + .40 * g(n1) + .12 * g(n2), 0, 1) * fade * (1 - .7 * g(inside)); lum = c.mean(1, keepdims=True); ch = pal['chalk'] if np.ptp(base) < 9 and m is not None else base; c = mix(c, np.maximum(c * 1.05, ch * (.55 + .45 * lum / max(pal['A'].mean(), .01)) * .9 if base.ndim == 1 and np.allclose(base, pal['A']) else c * 1.25 + .03), sun)
        c *= (1 + .13 * g(n2) + .10 * g(n1) + .05 * g(n3) + .020 * g(grain))[:, None]; ro = .50 + .22 * sun + .08 * g(n2)
        if 'blot' in pal and base is pal['A']: bl = ss(.12, .20, g(n1) + .12 * g(n3) - pal['blot'][1] + .12); c = mix(c, pal['blot'][0] * (1 + .1 * g(n2))[:, None], bl * .75)
        for (pp, r, kind) in pal['primers']: # sprayed / sanded repair patches
            dd = np.linalg.norm((g(P) - C(*pp)) * C(1, 1.25, .8), axis=1) / r + .30 * g(n2) + .10 * g(n3); k = ss(1.05, .80, dd) * (1 if base is pal['A'] else 0) * ~g(inside); c = mix(c, (C(.27, .265, .25) if kind == 0 else C(.21, .072, .045)) * (1 + .12 * g(n3) + .1 * g(n2))[:, None], k * .88); ro = ro + k * .22
        c = mix(c, c * 1.35 + .045, g(sm) * .75) # clear scratches in the top coat
        # oil film / grime streaks
        st = ss(.10, .75, g(drip)) * g(vert) * (.35 + .65 * ss(.1, 1, g(cav) * 3 + .35)); c = mix(c, c * C(.62, .52, .42), st * .42)
        # broad sun-baked stains, the brown bloom old paint gets before it lets go
        bl2 = ss(-.12, .62, .75 * g(n1) + .5 * g(n2) + .12 * g(n3) + .18 * g(low)) * (1 - .6 * g(inside)); c = mix(c, c * C(.70, .50, .36) + C(.020, .006, .0), bl2 * pal.get('stain', .45))
        # rust
        r = lvl + .30 * g(n1) + .34 * g(n2) + .16 * g(n3) + .42 * g(edgew) + .24 * g(low) + .45 * np.clip(g(cav) * 1.6, 0, 1) - .55 - .35 * g(inside) + .10 * ss(.9, 1, g(up)) ; halo = ss(-.22, .06, r); k = ss(.0, .10, r + .06 * g(n4)); c = mix(c, c * C(.80, .52, .32) + C(.035, .008, 0), halo * .62); c = mix(c, g(rustc), k); ro = ro * (1 - k) + .93 * k
        run = ss(.18, .6, g(drip)) * ss(-.30, -.05, r + .15) * g(vert); c = mix(c, c * C(.72, .42, .24) + C(.02, .004, 0), run * .45)
        # chips to bare metal at edges, deep scratches
        e = np.clip(1 - np.maximum(g(edge), 0) / (.0035 + .011 * np.clip(g(n3) * .8 + g(n2) * .5, 0, 1)), 0, 1); chip = np.maximum(ss(.1, .35, e) * ss(-.25, .1, g(n2) + g(n3) * .6) * chipk, ss(.62, .72, g(n4) * .55 + g(n3) * .55 + .16 * g(n2)) * .9); chip = np.maximum(chip, g(sd) * .95) * (1 - k); bare = mix(np.tile(C(.23, .205, .18), (len(i), 1)), g(rustc) * 1.15, ss(-.25, .25, g(n3) + .4 * g(n1))); c = mix(c, bare, chip); ro = ro * (1 - chip) + .55 * chip; me = chip * .5 * (1 - ss(-.25, .25, g(n3) + .4 * g(n1)))
        col[i] = c; rough[i] = ro; metal[i] = me; H[i] = -.00028 * chip - .00010 * g(sm) + k * (.00045 * g(n4) + .0007 * g(n3)) + .00005 * g(n4); dustk[i] = 1.0
    A = M('paintA'); A2 = A.copy()
    if pal.get('split'): A2 = A & (y < pal['split']); paintwork(A & ~A2, pal['B'], pal['fade'], pal['rust'])
    if pal.get('band'): z = A & (y < pal['band'][0] + pal['band'][1] * n2 * .3) & ~inside; paintwork(z, pal['B'] * 1.5, pal['fade'] * .8, pal['rust'] + .05); A2 = A & ~z
    names = [b[0] for b in B.bones]; rest = A2.copy()
    for k, tint in pal['part'].items():
        if k in names: z = A2 & (bone == names.index(k)); rest &= ~z; paintwork(z, pal['A'] * tint, pal['fade'], pal['rust'] + .04)
    paintwork(rest, pal['A'], pal['fade'], pal['rust']); paintwork(M('paintB'), pal['B'], pal['fade'] * .7, pal['rust'] - .05); paintwork(M('wheel'), pal['wheel'], .4, pal['rust'] + .14); paintwork(M('jerry'), C(.095, .105, .050), .5, .03); paintwork(M('barrel'), C(.215, .060, .035) if D['id'] != 4 else C(.05, .11, .17), .5, .20); paintwork(M('ammo'), C(.10, .11, .055), .4, .0)
    # ---- everything else
    def put(m, c, ro, me=0., h=0., dk=1.): 
        i = np.nonzero(m)[0]
        if len(i): col[i] = c[i] if np.ndim(c) == 2 else c; rough[i] = ro[i] if np.ndim(ro) else ro; metal[i] = me[i] if np.ndim(me) else me; H[i] = h[i] if np.ndim(h) else h; dustk[i] = dk
    O = np.ones((n, 1), np.float32); var = lambda c, a=.12, b=.06, g_=.03: (O * c) * (1 + a * n2 + b * n3 + g_ * grain)[:, None]
    rk = ss(-.10, .25, n2 + .5 * n1 + .5 * edgew + .5 * low - .25); put(M('steel'), mix(var(C(.050, .044, .038), .25, .15), rustc, rk * .85), .72 + .2 * rk, .25 * (1 - rk), rk * (.0005 * n4 + .0005 * n3), 1.0)
    pit = ss(.34, .56, n3 * .45 + n4 * .75 + .45 * edgew + .30 * low - .1 + .45 * n1 + .2 * n2); put(M('chrome'), mix(var(C(.40, .385, .36), .12), rustc, pit), .30 + .16 * np.abs(n2) + .55 * pit, (1 - pit) * 1.0, -.0002 * pit, .62)
    # rubber: circumferential rings on the side wall, cracks, dust packed in
    ring = np.sin(UV[:, 1] * 2 * np.pi / .011); crk = ss(.45, .62, fbm(P, 60, 60, 60, 2, s + 60)); put(M('rubber'), mix(var(C(.040, .037, .034), .2, .1), O * C(.12, .098, .075), ss(-.1, .6, n2 + .4 * n1) * .55) * (1 - .45 * crk)[:, None], .88, 0, -.0006 * crk + .00025 * ring * M('rubber'), .62)
    put(M('plastic'), mix(var(C(.030, .030, .031)), O * C(.115, .112, .105), np.clip(.35 + .5 * up + .4 * n1, 0, 1) * .7), .62, 0, .00012 * n4, .85); put(M('rubbermat'), var(C(.045, .040, .035), .2), .9, 0, .0004 * np.sin(UV[:, 0] * 2 * np.pi / .016), 1.6)
    # wood: grain along the longer uv axis
    ch_long = np.zeros(n, bool); lw = np.zeros(n, np.float32)
    keyl = {k: (c['hi'] - c['lo']) for k, c in B.charts.items() if c['mat'] in ('wood', 'crate')}; wl = M('wood', 'crate')
    if wl.any():
        cid = np.zeros((S, S), np.int32)
        for j, (k, c) in enumerate(B.charts.items()):
            if c['mat'] in ('wood', 'crate'): x0, y0 = c['px']; w, h = c['wh']; long_u = keyl[k][0] >= keyl[k][1]; cid[int(y0) - 2:int(y0 + h) + 3, int(x0) - 2:int(x0 + w) + 3] = (j + 1) * 2 + int(long_u)
        ci = cid.ravel()[idx]; lu = (ci & 1) == 1; a = np.where(lu, UV[:, 0], UV[:, 1]); b_ = np.where(lu, UV[:, 1], UV[:, 0]); off = (ci * 7.31) % 97; G3 = np.stack([a, b_, off], -1).astype(np.float32); g1 = fbm(G3, 2.2, 60, 1, 4, 5); g2 = fbm(G3, 6, 220, 1, 2, 6); tone = (np.sin(off * 12.9898) * 43758.5453) % 1; wc = mix(mix(O * C(.215, .155, .095), O * C(.30, .265, .215), ss(-.2, .8, n1 + .5 * tone - .1 + .4 * up)), O * C(.075, .050, .032), ss(.12, .7, g1 + .4 * g2)) * (.72 + .5 * tone + .08 * n2)[:, None]; ck = ss(.55, .75, g2 * .6 + g1 * .7); wc *= (1 - .6 * ck)[:, None]; wc = mix(wc, wc * C(.5, .4, .32), ss(.05, .5, cav)); cr_ = M('crate'); od = mix(var(C(.105, .108, .052), .16, .08), O * C(.20, .195, .12), np.clip(.4 * up + .3 * n1, 0, .7)); pm = ss(.10, -.16, g1 * .55 + n3 * .35 + .45 * edgew - .52 + .25 * n2) * cr_; wc = mix(wc, od * (.86 + .14 * (1 - ck))[:, None], pm * .94); band = cr_ * (np.abs((a % .62) - .31) < .030) * (n3 > -.35); wc = mix(wc, O * C(.42, .30, .07), band * pm * .8); put(wl, wc, .88, 0, -.0009 * ck - .0003 * ss(0, .6, g1), .9)
    # cloths: weave + stripes + stains
    wv = np.sin(UV[:, 0] * 2 * np.pi / .0105) * np.sin(UV[:, 1] * 2 * np.pi / .0105); stain = ss(.05, .7, n1 + .6 * n2); wv2 = .00022 * wv + .0006 * n3
    def fabric(name, c, dk=.9, stripes=None, h=1.0, fadeto=None):
        m = M(name)
        if not m.any(): return
        k = var(c, .14, .08, .05); 
        if stripes is not None:
            for per, w, off, cc, ax in stripes: t = ((UV[:, ax] + .004 * n2 + off) % per) / per; k = mix(k, O * cc * (1 + .1 * n2 + .05 * grain)[:, None], ss(w, w * .86, np.abs(t - .5) * 2) * .88)
        k = mix(k, k * .55, stain * .45); k = mix(k, (O * (fadeto if fadeto is not None else c * 1.5 + .04)), np.clip(.55 * up + .3 * n1, 0, 1) * .40); fr = ss(.012, .0, edge) * ss(-.1, .4, n3); k = mix(k, k * .5, fr); put(m, k * (1 + .10 * wv)[:, None], .94, 0, wv2 * h, dk)
    fabric('canvas', C(.175, .155, .085)); fabric('tarp', C(.165, .185, .200), .8, fadeto=C(.36, .37, .36)); fabric('sack', C(.33, .245, .140)); fabric('cloth', C(.19, .185, .15)); fabric('rope', C(.36, .27, .16), h=1.5)
    fabric('blanketA', C(.25, .062, .040), stripes=[(.31, .30, .0, C(.48, .41, .30), 1), (.31, .12, .0, C(.05, .035, .04), 1), (.155, .07, .05, C(.40, .22, .06), 1)]); fabric('blanketB', C(.075, .095, .135), stripes=[(.26, .22, .0, C(.42, .38, .31), 0), (.26, .06, .13, C(.30, .08, .05), 0)]); fabric('mat', C(.40, .285, .150), h=2.2, stripes=[(.24, .16, .0, C(.17, .070, .040), 0), (.08, .10, .02, C(.24, .16, .08), 0)])
    # seats: vinyl or cloth covers split open to the foam, seams, sweat-dark hollows
    for nm, cc in (('seat', C(.155, .095, .055)), ('vinyl', C(.115, .085, .058))):
        m = M(nm); tear = ss(.30, .36, n1 * .45 + n2 * .75 + .05 * n3 - .02) * inside * (up > -.5); rim = ss(.22, .32, n1 * .45 + n2 * .75 + .05 * n3 - .02) * (1 - tear) * inside; crz = ss(.5, .66, fbm(P, 42, 42, 42, 3, s + 70)); k = var(cc * (1 if D['id'] % 2 == 0 else .75), .10); k = mix(k, k * 1.5 + .02, np.clip(up, 0, 1) * .4); k *= (1 - .45 * crz - .5 * rim)[:, None]; k = mix(k, var(C(.46, .335, .150), .2, .2), tear); put(m, k, .58 + .35 * tear + .1 * n2, 0, -.0006 * crz - .004 * tear + .001 * n3 * tear, .75)
    put(M('foam'), var(C(.46, .34, .15), .2), .95); put(M('liner'), var(C(.27, .235, .185), .16) * (1 - .35 * stain)[:, None], .92, 0, .0002 * n4, .5); put(M('void'), O * C(.008, .008, .008), .95, 0, 0, .15)
    sp = fbm(P, 45, 45, 45, 1, s + 80); put(M('zinc'), mix(var(C(.36, .365, .36), .1), rustc, ss(.15, .5, n2 + .6 * edgew + .4 * n1 - .15)) * (1 + .13 * sp)[:, None], .52 + .1 * sp, .55, .0002 * sp, .8); put(M('gunmetal'), mix(var(C(.065, .066, .070), .1), O * C(.24, .23, .215), ss(.3, .9, edgew + .3 * n3)), .44 + .12 * n2, .75, 0, .45)
    put(M('lens'), var(C(.62, .60, .55), .08), .16, 0, 0, .5); put(M('reflector'), var(C(.84, .82, .77), .06), .13 + .1 * np.abs(n2), 1.0, .0008 * np.sin(UV[:, 0] * 2 * np.pi / .012), .30); put(M('amber'), var(C(.62, .20, .018), .12) , .22, 0, .0006 * np.sin(UV[:, 0] * 2 * np.pi / .009), .7); put(M('red'), var(C(.38, .018, .012), .12), .22, 0, .0006 * np.sin(UV[:, 0] * 2 * np.pi / .009), .7)
    m = M('gauge')
    if m.any(): # dial face: ticks and a needle, no lettering
        r = np.hypot(UV[:, 0], UV[:, 1]); rm = np.maximum(r[m].max(), 1e-3); a = np.arctan2(UV[:, 1], UV[:, 0]); rr = r / .05; tk = (np.abs(((a / (np.pi / 12)) % 1) - .5) > .40) & (rr > .72) & (rr < .92) & (np.abs(a + np.pi / 2) > .6); nd = (np.abs(np.sin(a - 2.4)) * r < .0016) & (np.cos(a - 2.4) > 0) & (rr < .8); put(m, np.where(tk[:, None], C(.55, .52, .42), np.where(nd[:, None], C(.6, .16, .03), C(.014, .014, .015))), .35, 0, 0, .55)
    # ---- shared dirt: cavity grime, dust, mud
    cavd = np.clip(cav * 1.5 - .15, 0, 1); col *= (1 - .45 * cavd)[:, None]; soft = M('blanketA', 'blanketB', 'cloth', 'tarp', 'canvas', 'sack', 'mat', 'rope')
    d = .06 + .50 * ss(.30, .98, up) * ss(-.55, .5, n1 + .6 * n2 + .35) + .44 * low * (1 - .30 * vert) + .30 * np.clip(cav * 1.8, 0, 1) + .22 * ss(.85, .40, wd) + .22 * n2 + .12 * n3 - .10 * drip * vert
    d = d * dustk * (1 - .35 * inside); d[M('rubber')] += .18 * ss(.1, .5, cav[M('rubber')]) ; under = ss(-.3, -.8, up) * ss(.9, .5, y); d += under * .25; d = np.clip(d, 0, .90); film = np.clip(d * .85, 0, 1) ** 1.25
    sc = SAND * .84 * (1 + .08 * n2 + .05 * n3 + .03 * grain)[:, None]; col[:] = mix(col, sc * .92, film * (.80 - .15 * soft)); rough[:] = rough * (1 - film) + .97 * film; metal[:] = metal * (1 - np.clip(film * 1.5, 0, 1))
    mud = ss(.30, .55, n3 * .5 + n2 * .5 + n4 * .25 + .62 * ss(.80, .38, wd) + .35 * ss(.75, .4, y) - .42) * ~inside * ss(1.1, .8, y); col[:] = mix(col, MUD * (1 + .2 * n3 + .1 * n4)[:, None], mud * .78); rough[:] = rough * (1 - mud) + .95 * mud; metal[:] *= 1 - mud; H += mud * (.0008 + .0008 * n4)
    col[:] = np.clip(col * (1 - .22 * np.clip(1 - ao * 1.5, 0, 1))[:, None], .003, .80); print(f'  materials {time.time() - t0:.1f}s')
    # ---- images
    dil = distance_transform_edt(~done, return_distances=False, return_indices=True); di = (dil[0], dil[1])
    def img(v): a = np.zeros((S, S), np.float32); a.ravel()[idx] = v; return a[di]
    srgb = lambda c: np.where(c <= .0031308, 12.92 * c, 1.055 * np.maximum(c, 1e-6) ** (1 / 2.4) - .055); alb = np.stack([img(srgb(col[:, k])) for k in (2, 1, 0)], -1); h = img(H); pp = img(dens); gx = np.zeros_like(h); gy = np.zeros_like(h); gx[:, 1:-1] = (h[:, 2:] - h[:, :-2]) / 2 * pp[:, 1:-1]; gy[1:-1] = (h[2:] - h[:-2]) / 2 * pp[1:-1]
    k = 1.6; nn = np.stack([-gx * k, -gy * k, np.ones_like(h)], -1); nn /= np.linalg.norm(nn, axis=-1, keepdims=True); nor = np.clip(nn[..., ::-1] * .5 + .5, 0, 1); orm = np.stack([img(metal), img(np.clip(rough, .05, 1)), img(np.clip(np.where(np.isin(tag, [TID['interior'], TID['door']]) , .30 + .70 * ao, ao), 0, 1))], -1); print(f'  images {time.time() - t0:.1f}s'); to8 = lambda a: np.clip(a * 255 + .5, 0, 255).astype(np.uint8); return to8(alb), to8(orm), to8(nor)

# ---------------------------------------------------------------- glass and bullet hole atlases (shared)
def crackset(img, c, n, L, rg, val, th=1, branch=.35, jag=.22):
    for i in range(n):
        a = 2 * np.pi * (i + rg.uniform(-.35, .35)) / n; p = np.array(c, float); l = L * rg.uniform(.35, 1.0); st = 9.0; tt = 0
        while tt < l:
            a += rg.normal(0, jag); q = p + np.array([np.cos(a), np.sin(a)]) * st; cv2.line(img, tuple((p * 8).astype(int)), tuple((q * 8).astype(int)), float(val * (1 - .55 * tt / l)), th if tt < l * .3 else 1, cv2.LINE_AA, 3)
            if rg.random() < branch * st / 40: b = a + rg.choice([-1, 1]) * rg.uniform(.4, .9); r = q + np.array([np.cos(b), np.sin(b)]) * rg.uniform(10, L * .3); cv2.line(img, tuple((q * 8).astype(int)), tuple((r * 8).astype(int)), float(val * .55), 1, cv2.LINE_AA, 3)
            p = q; tt += st
def glass_atlas(path, S=512):
    """4 x 2 cells, RGB = colour of the film, A = coverage. 0 screen with wiper arcs, 1 dusty side, 2 dusty + long crack, 3 heavy film, 4 screen + corner crack, 5 crazed all over, 6 ragged remains, 7 light film"""
    out = np.zeros((S * 2, S * 4, 4), np.float32); yy, xx = np.mgrid[0:S, 0:S] / S
    for c in range(8):
        rg = np.random.default_rng(40 + c); P = np.stack([xx.ravel() + c * 3, yy.ravel(), 0 * xx.ravel()], -1).astype(np.float32); n1 = fbm(P, 3, 3, 1, 5, 9).reshape(S, S); n2 = fbm(P, 24, 24, 1, 3, 12).reshape(S, S); run = fbm(P, 60, 2.2, 1, 3, 15).reshape(S, S); ed = np.minimum(np.minimum(xx, 1 - xx), np.minimum(yy, 1 - yy)); v = yy # row 0 = top
        base = {0: .34, 1: .26, 2: .36, 3: .56, 4: .36, 5: .30, 6: .30, 7: .16}[c]; d = base * (.65 + .55 * n1 + .22 * n2) + .30 * ss(.10, 0, ed) + .24 * ss(.55, 1, v) * (.8 + n1) + .12 * ss(.1, .6, run) * (1 - v)
        if c in (0, 4): # two sweeps, bottom pivots
            for px, r0, r1 in ((.40, .16, .62), (.86, .16, .60)): rad = np.hypot((xx - px) * 1.55, (yy - 1.04)); an = np.arctan2(1.04 - yy, (xx - px) * 1.55); w = ss(r1, r1 - .02, rad) * ss(r0 - .02, r0, rad) * ss(.22, .28, an) * ss(2.75, 2.66, an); d = d * (1 - .80 * w) + w * (.03 + .04 * np.abs(np.sin(rad * 160 + n2)) * (.5 + n1)); d += .30 * np.exp(-((rad - r1) / .010) ** 2) * ss(.25, .3, an) * ss(2.7, 2.6, an) * (.6 + .4 * n2)
        d = np.clip(d, 0, .92); cr = np.zeros((S, S), np.float32)
        if c == 2: crackset(cr, (S * .04, S * .75), 2, S * 1.1, rg, 1, 1, .4, .12)
        if c == 3: crackset(cr, (S * .62, S * .42), 9, S * .42, rg, 1, 1, .6)
        if c == 4: crackset(cr, (S * .97, S * .30), 5, S * .75, rg, 1, 1, .5, .14)
        if c == 5:
            for _ in range(7): crackset(cr, (S * rg.uniform(.15, .85), S * rg.uniform(.15, .85)), 11, S * .5, rg, .95, 1, .9, .20)
            # crazing: small voronoi cells
            pts = rg.random((900, 2)) * S; from_ = np.zeros((S, S), np.int32); from scipy.spatial import cKDTree; dd, _ = cKDTree(pts).query(np.stack([xx.ravel() * S, yy.ravel() * S], -1), k=2); vor = (dd[:, 1] - dd[:, 0]).reshape(S, S); cr = np.maximum(cr, ss(1.7, .3, vor) * .75); d = np.clip(d + .16, 0, .9)
        a = d; col = np.ones((S, S, 3), np.float32) * C(.66, .57, .44); gl = cv2.GaussianBlur(cr, (0, 0), 1.6); a = np.maximum(a, np.clip(cr * .92 + gl * .5, 0, 1)); col = mix(col.reshape(-1, 3), np.ones((S * S, 3), np.float32) * C(.86, .90, .88), np.clip(cr * 1.2 + gl, 0, 1).ravel()).reshape(S, S, 3)
        if c == 6: # teeth left in the seal
            an = np.arctan2(yy - .5, xx - .5); teeth = .035 + .075 * np.abs(fbm(np.stack([np.cos(an).ravel() * 4, np.sin(an).ravel() * 4, 0 * an.ravel()], -1).astype(np.float32), 1.5, 1.5, 1, 4, 77).reshape(S, S)) * 2.0; saw = np.abs(((an * 9 + 2 * n1) % 1) - .5) * .12; keep = ed < teeth + saw; line = np.abs(ed - teeth - saw) < .005; a = np.where(keep, np.clip(d * .8 + .12, 0, 1), 0); a = np.where(line, .85, a); col = np.where(line[..., None], C(.85, .9, .88), col)
        r, q = divmod(c, 4); out[r * S:(r + 1) * S, q * S:(q + 1) * S, :3] = np.clip(col, 0, 1)[..., ::-1]; out[r * S:(r + 1) * S, q * S:(q + 1) * S, 3] = a
    cv2.imwrite(path, (np.clip(out, 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 82])
def hole_atlas(path, S=256):
    """4 x 2 cells RGBA + separate normal: 0-3 sheet metal holes, 4-5 glass stars, 6 wood, 7 cloth/rubber"""
    al = np.zeros((S * 2, S * 4, 4), np.float32); hm = np.zeros((S * 2, S * 4), np.float32); yy, xx = (np.mgrid[0:S, 0:S] + .5) / S * 2 - 1; r = np.hypot(xx, yy); an = np.arctan2(yy, xx)
    for c in range(8):
        rg = np.random.default_rng(90 + c); P = np.stack([np.cos(an).ravel() * 2 + c * 9, np.sin(an).ravel() * 2, r.ravel()], -1).astype(np.float32); w = fbm(P, 1.2, 1.2, .5, 3, 3).reshape(S, S); f = fbm(np.stack([xx.ravel(), yy.ravel(), 0 * xx.ravel() + c], -1).astype(np.float32), 9, 9, 1, 4, 5).reshape(S, S); rr = r * (1 + .22 * w); col = np.zeros((S, S, 3), np.float32); a = np.zeros((S, S), np.float32); h = np.zeros((S, S), np.float32)
        if c == 3: sm_ = np.exp(-(rr / .30) ** 2); smear = ss(.44, .20, rr + .22 * f); col[:] = C(.36, .35, .33); col *= (1 + .35 * f - .55 * np.exp(-((rr - .10) / .10) ** 2) + .5 * np.exp(-(((xx + .16) ** 2 + (yy + .20) ** 2) / .03)))[..., None]; a = np.maximum(smear, .34 * np.exp(-(rr / .62) ** 2)); col = np.where((smear < .4)[..., None], C(.05, .04, .03), col); h = -sm_
        elif c < 4: hr = (.17, .15, .19, .14)[c]; rim = np.exp(-((rr - hr - .045) / .045) ** 2); bare = ss(hr + .30, hr + .16, rr + .16 * f); col[:] = C(.42, .40, .37); col *= (1 + .3 * f)[..., None]; col = mix(col.reshape(-1, 3), np.ones((S * S, 3), np.float32) * C(.80, .78, .74), (rim * .9).ravel()).reshape(S, S, 3); hole = ss(hr, hr - .035, rr); col = mix(col.reshape(-1, 3), np.zeros((S * S, 3), np.float32) + .006, hole.ravel()).reshape(S, S, 3); a = np.maximum(bare, hole); soot = np.exp(-(rr / .55) ** 2) * .38; col = np.where((a < .5)[..., None], C(.05, .04, .03), col); a = np.maximum(a, soot); h = rim * .8 - 1.6 * np.exp(-(rr / .42) ** 2)
        elif c < 6: cr = np.zeros((S, S), np.float32); crackset(cr, (S / 2, S / 2), 15, S * .47, rg, 1, 1, .7, .10); [cv2.circle(cr, (S // 2, S // 2), int(S * q), .5, 1, cv2.LINE_AA) for q in (.10, .17)]; hole = ss(.065, .050, rr); frost = np.exp(-(rr / .16) ** 2); a = np.clip(np.maximum(cr, frost * .85), 0, 1); col[:] = C(.88, .92, .90); col = np.where(hole[..., None] > .5, C(.01, .01, .01), col); a = np.maximum(a, hole)
        elif c == 6: hole = ss(.17, .12, rr); sp = ss(.75, .2, np.abs(yy) * 5 + np.abs(xx) * 1.0 + .5 * f); col[:] = C(.46, .34, .20); col *= (1 + .3 * f)[..., None]; col = np.where(hole[..., None] > .5, C(.01, .008, .006), col); a = np.maximum(sp, hole); h = -hole
        else: hole = ss(.16, .11, rr); a = np.maximum(hole, .4 * np.exp(-(rr / .3) ** 2)); col[:] = C(.015, .012, .01)
        q, p = divmod(c, 4); al[q * S:(q + 1) * S, p * S:(p + 1) * S, :3] = np.clip(np.clip(col, 0, 1) ** (1 / 2.2), 0, 1)[..., ::-1]; al[q * S:(q + 1) * S, p * S:(p + 1) * S, 3] = np.clip(a, 0, 1) * ss(1, .9, r); hm[q * S:(q + 1) * S, p * S:(p + 1) * S] = h
    cv2.imwrite(path, (np.clip(al, 0, 1) * 255 + .5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 88])
