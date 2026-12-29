"""Tiling detail maps shared by guns and gear. detail_hard: R scratches, G speckle, B clouds."""
import numpy as np, cv2, os
from PIL import Image
OUT = os.path.join(os.path.dirname(__file__), '../../../public/assets/weapons/'); n = 512; rg = np.random.default_rng(5)
f = np.fft.fftfreq(n)[:, None], np.fft.fftfreq(n)[None]; R = np.hypot(*f) * n
def noise(lo, hi, p=1., sx=1, sy=1):
    r = np.hypot(f[0] * n * sy, f[1] * n * sx); A = np.where((r > lo) & (r < hi), 1 / np.maximum(r, 1) ** p, 0); z = np.real(np.fft.ifft2(np.fft.fft2(rg.normal(size=(n, n))) * A)); z -= z.mean(); return z / z.std()
def u(x, k=2.2): return np.clip(.5 + x / (2 * k), 0, 1)
scr = np.zeros((n * 3, n * 3), np.float32)
for i in range(420):
    x, y = rg.uniform(n, 2 * n, 2); a = rg.normal(0, .5) + (rg.random() < .25) * 1.57; l = rg.exponential(45) + 8; d = np.array([np.cos(a), np.sin(a)]) * l; v = float(rg.uniform(.25, 1)) * (.4 if l > 90 else 1)
    for ox in (-n, 0, n):
        for oy in (-n, 0, n): cv2.line(scr, (int((x + ox) * 8), int((y + oy) * 8)), (int((x + ox + d[0]) * 8), int((y + oy + d[1]) * 8)), v, 1, cv2.LINE_AA, 3)
scr = cv2.GaussianBlur(scr, (0, 0), .55)[n:2 * n, n:2 * n]; scr = np.clip(.42 + .1 * noise(20, 200, .6) + scr * .9, 0, 1)
hard = np.stack([scr, u(noise(30, 256, .3)), u(noise(1, 60, 1.35))], -1); Image.fromarray((hard * 255).astype(np.uint8)).save(OUT + 'detail_hard.webp', quality=88)
print(os.path.getsize(OUT + 'detail_hard.webp') // 1024)
