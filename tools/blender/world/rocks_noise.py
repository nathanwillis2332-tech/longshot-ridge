"""3D value noise for numpy"""
import numpy as np
def h3(ix, iy, iz, s): h = (ix * 374761393 + iy * 668265263 + iz * 2147483647 + s * 1274126177) & 0xffffffff; h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; return ((h ^ (h >> 16)) & 0xffffff) / 0xffffff * 2 - 1
def vn(p, s):
    i = np.floor(p).astype(np.int64); f = p - i; f = f * f * f * (f * (f * 6 - 15) + 10); o = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1): o = o + h3(i[..., 0] + a, i[..., 1] + b, i[..., 2] + c, s) * (f[..., 0] if a else 1 - f[..., 0]) * (f[..., 1] if b else 1 - f[..., 1]) * (f[..., 2] if c else 1 - f[..., 2])
    return o
def fbm(p, s, o=4, g=.5):
    r = 0; a = 1
    for k in range(o): r = r + a * vn(p * 2.03 ** k + k * 7.7, s + k); a *= g
    return r
