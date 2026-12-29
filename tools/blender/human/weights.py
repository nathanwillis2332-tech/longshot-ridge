"""Analytic skin weights as a function of rest position (works for skin and any garment near it), smoothed over the mesh."""
from body import *
from lib.bake import smoothstep as ss
from scipy.spatial import cKDTree
def _segd(P, A, B):
    d = B - A; h = np.clip((P - A) @ d / (d @ d), 0, 1); return np.linalg.norm(P - A - h[:, None] * d, axis=1), h
_bf = None
def region(P):
    """soft membership of (torso, armL, armR, legL, legR)"""
    P = np.asarray(P, float); out = np.zeros((len(P), 5)); x, y, z = P.T
    for i, s in enumerate('LR'):
        sg = 1 if s == 'L' else -1; a, e = J['upperArm' + s], J['foreArm' + s]; d = (e - a) / np.linalg.norm(e - a); q = P - a
        t = q @ d; lat = np.linalg.norm(q - t[:, None] * d, axis=1)
        # plane slightly tilted so the armpit goes with the torso and the deltoid cap with the arm
        n = np.array([sg * .80, -.42, 0]); n /= np.linalg.norm(n); w = ss(-.030, .062, q @ n ); out[:, 1 + i] = w * ((x * sg) > .06) * ss(.135, .092, lat - .35 * np.clip(t - .16, 0, 1))
        h = J['thigh' + s]; m = np.array([sg * .42, -.90, .05]); m /= np.linalg.norm(m); k = (P - h) @ m; w = ss(-.050, .085, k); side = ss(-.022, .022, x * sg); out[:, 3 + i] = w * side * (y < 1.05) * (1 - np.clip(out[:, 1 + i], 0, 1))
    out[:, 0] = np.clip(1 - out[:, 1:].sum(1), 0, 1); return out / out.sum(1, keepdims=True)
def chain(t, names, pos, wid):
    """piecewise blend along a coordinate: name i owns [pos[i], pos[i+1]] with half width wid[i] at each border"""
    W = {}; prev = np.ones(len(t))
    for i, n in enumerate(names):
        nxt = ss(pos[i] - wid[i], pos[i] + wid[i], t) if i < len(names) and i < len(pos) else 0 * t
        W[n] = W.get(n, 0) + prev - nxt if i < len(pos) else prev; prev = nxt
    return W
def weights(P, fingers=True, skirt=None):
    P = np.asarray(P, float); W = np.zeros((len(P), len(BONES))); R = region(P); x, y, z = P.T
    def add(n, w): W[:, BI[n]] += w
    T = chain(y - .10 * (z - 0) * 0, ['hips', 'spine', 'chest', 'upperChest', 'neck', 'head'], [1.045, 1.175, 1.315, 1.487, 1.585 ], [.055, .055, .055, .035, .030])
    for n, w in T.items():
        if n == 'upperChest':
            for s, sg in (('L', 1), ('R', -1)): c = ss(.035, .135, x * sg) * ss(1.36, 1.43, y) * .75; add('clavicle' + s, R[:, 0] * w * c); w = w * (1 - c) if s == 'R' else w; 
            c = ss(.035, .135, np.abs(x)) * ss(1.36, 1.43, y) * .75; add(n, R[:, 0] * T[n] * (1 - c))
        else: add(n, R[:, 0] * w)
    for i, s in enumerate('LR'):
        a, e, h = J['upperArm' + s], J['foreArm' + s], J['hand' + s]; d = (e - a) / np.linalg.norm(e - a); L1 = np.linalg.norm(e - a); L2 = np.linalg.norm(h - e); t = (P - a) @ d
        C = {}; el = ss(L1 - .040, L1 + .040, t); wr = ss(L1 + L2 - .016, L1 + L2 + .022, t); tw = ss(.10, .85, t / L1); C['upperArm'] = (1 - el) * (1 - tw); C['upperArmTwist'] = (1 - el) * tw; tf = ss(.15, .92, (t - L1) / L2); C['foreArm'] = el * (1 - tf) * (1 - wr); C['foreArmTwist'] = el * tf * (1 - wr); C['hand'] = wr
        r = R[:, 1 + i]
        for n in ('upperArm', 'upperArmTwist', 'foreArm', 'foreArmTwist'): add(n + s, r * C[n])
        hw = r * C['hand']
        if fingers and hw.max() > 0:
            ix = np.nonzero(hw > .01)[0]; Q = P[ix]; best = np.full((len(ix), 6), 9.); nf = np.array([.7071 * (1 if s == 'L' else -1), .7071, 0])
            names = ['index', 'middle', 'ring', 'pinky', 'thumb']
            for k, f in enumerate(names):
                pts = [J[f + q + s] for q in ('1', '2', '3', 'End')]; best[:, k] = np.min([_segd(Q, pts[j], pts[j + 1])[0] for j in range(3)], 0)
            k = best[:, :5].argmin(1); fw = np.zeros(len(ix))
            for q, f in enumerate(names):
                p = [J[f + g + s] for g in ('1', '2', '3', 'End')]; m = k == q; X = Q[m]; dd = [(p[j + 1] - p[j]) / np.linalg.norm(p[j + 1] - p[j]) for j in range(3)]; j2 = (p[1] + 0, dd[0] + dd[1]); j3 = (p[2] + 0, dd[1] + dd[2]); u1 = (X - p[0]) @ dd[0]
                b = ss(-.010, .014, u1) if f != 'thumb' else ss(-.012, .020, u1); u2 = ss(-.0065, .0065, (X - p[1]) @ (j2[1] / np.linalg.norm(j2[1]))); u3 = ss(-.0050, .0050, (X - p[2]) @ (j3[1] / np.linalg.norm(j3[1]))); u2 = np.maximum(u2, u3)
                near = ss(.030, .019, best[m, q]) if f == 'thumb' else np.ones(m.sum()); b = b * near
                for n, w in ((f + '1', b * (1 - u2)), (f + '2', b * (u2 - u3)), (f + '3', b * u3)): W[ix[m], BI[n + s]] += hw[ix[m]] * w
                fw[m] = b
            W[ix, BI['hand' + s]] += hw[ix] * (1 - fw)
        else: add('hand' + s, hw)
        k, an, to = J['shin' + s], J['foot' + s], J['toes' + s]; r = R[:, 3 + i]; kn = ss(k[1] + .045, k[1] - .045, y); ak = ss(an[1] + .040, an[1] - .010, y) ; ak = np.maximum(ak, ss(.045, .075, z) * (y < .16)); tb = ss(to[2] - .020, to[2] + .014, z) * (y < .12)
        add('thigh' + s, r * (1 - kn)); add('shin' + s, r * kn * (1 - ak)); add('foot' + s, r * ak * (1 - tb)); add('toes' + s, r * ak * tb)
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9)
def head_weights(P):
    W = np.zeros((len(P), len(BONES))); x, y, z = P.T; h = ss(1.545, 1.610, y + .35 * np.clip(z - .02, 0, .1) + .10 * np.clip(-z, 0, .1)); nk = ss(1.452, 1.512, y); W[:, BI['head']] = h; W[:, BI['neck']] = (1 - h) * nk; W[:, BI['upperChest']] = (1 - h) * (1 - nk)
    # jaw: hard split along the lip line, soft toward the ears and throat
    lip = 1.6000 - .02 * np.clip(np.abs(x) - .026, 0, 1) ; front = ss(.005, .060, z); upper = ss(.0007, -.0007, y - lip) * (np.abs(x) < .0272) * (z > .085) + (1 - (np.abs(x) < .0272) * (z > .085)) * ss(.012, -.016, y - (1.602 + .30 * np.clip(.085 - z, 0, .1))); j = front * upper * ss(1.525, 1.560, y) ; w = W[:, BI['head']] * j; W[:, BI['jaw']] = w; W[:, BI['head']] -= w; k = W[:, BI['neck']] * j * .5; W[:, BI['jaw']] += k; W[:, BI['neck']] -= k; return W
def deform(P, W, pose):
    """linear blend skinning preview. pose: {bone: 3x3}"""
    G = {}; 
    for b in BONES:
        p = PAR[b]; R = np.array(pose.get(b, np.eye(3))); 
        if p is None: G[b] = (R, J[b] - R @ J[b])
        else: Rp, tp = G[p]; w = Rp @ J[b] + tp; RR = Rp @ R; G[b] = (RR, w - RR @ J[b])
    O = np.zeros_like(P)
    for b in BONES:
        w = W[:, BI[b]]
        if w.max() > 0: R, t = G[b]; O += w[:, None] * (P @ R.T + t)
    return O
