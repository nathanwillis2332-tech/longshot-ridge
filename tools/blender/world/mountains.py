"""Distant ranges: eroded ridged heightfield wrapped around the horizon. mountains.dat = gzip(u16 heights 1025 x 49), mountains.webp = world normal RGB (two 180 degree halves stacked) + height."""
import numpy as np, gzip
from textures import OUT, enc, u8, sm
from rocks_noise import vn
from PIL import Image
R0, R1 = 9000., 17500.
def grad_noise(p, s):
    e = .01; a = vn(p, s); return a, np.stack([(vn(p + np.array([e, 0, 0]), s) - a) / e, (vn(p + np.array([0, e, 0]), s) - a) / e, (vn(p + np.array([0, 0, e]), s) - a) / e], -1)
def height(th, rad):
    x, z = np.sin(th) * rad, -np.cos(th) * rad; P = np.stack([x, 0 * x, z], -1) / 5200.; w = np.stack([vn(P * 1.3 + 5, 1), 0 * x, vn(P * 1.3 + 25, 2)], -1); P = P + .38 * w
    d = np.zeros(P.shape); h = 0; a = 1.; f = 1.
    for k in range(9): # noise damped by accumulated slope: ridges stay sharp, valleys fill, spurs branch
        n, g = grad_noise(P * f * 1.9 + k * 13.7, 10 + k); r = 1 - np.abs(n) * 1.55; sg = -np.sign(n); d += g * sg[..., None] * a * (1. if k else .6); h = h + a * r / (1 + .42 * (d * d).sum(-1)); a *= .5; f *= 2.02
    h = (h - .35) / 1.25; t = (rad - R0) / (R1 - R0); crest = np.exp(-((t - .42 - .10 * vn(np.stack([np.sin(th) * 2.5, np.cos(th) * 2.5, 0 * th], -1), 40)) / .24) ** 2)
    c = np.stack([np.sin(th) * 1.6, np.cos(th) * 1.6, 0 * th + 3], -1); env = .42 + .52 * sm(-.5, .7, vn(c * 1.4, 41)) + .28 * vn(c * 4.1, 42); env = np.clip(env * sm(-.55, -.05, vn(c * 2.3 + 9, 43) + .12), .05, 1.2)
    H = 1020 * env * crest * np.clip(h, 0, 2) ** 1.25; fan = 46 * sm(0, .35, t) * env * (1 - sm(.7, 1, t)); return H + fan - 30 * (1 - sm(0, .10, t)) - 20
if __name__ == '__main__':
    n, m = 1025, 49; th, t = np.meshgrid(np.linspace(-np.pi, np.pi, n), np.linspace(0, 1, m)); rad = R0 + (R1 - R0) * t; H = height(th, rad); print(H.min(), H.max(), np.degrees(np.arctan2(H.max(0), 12500))[::64].round(1))
    q = np.clip((H + 60) * 40, 0, 65535).astype('<u2'); open(OUT + 'mountains.dat', 'wb').write(gzip.compress(q.tobytes(), 9))
    W, Hh = 4096, 384; th, t = np.meshgrid((np.arange(W) + .5) / W * 2 * np.pi - np.pi, (np.arange(Hh) + .5) / Hh); rad = R0 + (R1 - R0) * t; H = height(th, rad); dr = np.gradient(H, axis=0) / ((R1 - R0) / Hh); dt = (np.roll(H, -1, 1) - np.roll(H, 1, 1)) / 2 / (rad * 2 * np.pi / W)
    rx, rz, tx, tz = np.sin(th), -np.cos(th), np.cos(th), np.sin(th); gx, gz = dr * rx + dt * tx, dr * rz + dt * tz; l = np.sqrt(1 + gx * gx + gz * gz); from scipy import ndimage as nd; ao = np.clip(.62 + (H - nd.gaussian_filter(H, 7, mode=('nearest', 'wrap'))) / 90, 0, 1)
    A = np.stack([enc(-gx / l), enc(1 / l), enc(-gz / l), ao], -1); A = np.concatenate([A[:, :2048], A[:, 2048:]], 0); Image.fromarray(u8(A)).save(OUT + 'mountains.webp', quality=88, method=4, alpha_quality=80)
