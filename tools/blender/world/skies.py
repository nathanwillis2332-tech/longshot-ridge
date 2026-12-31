# The photographed skies of the city and the jungle without the glare of the sun that was in them: python3 skies.py <picture of the sky as it was> <city|jungle>
# The game puts the glow back where the sun stands at the moment (src/world/sky.js, GLOW there = the curve printed here), so the clouds can move and the light can change.
# In: equirectangular, middle = north (-z), sqrt(radiance / 4). Out: public/assets/<map>/sky.webp, sqrt(radiance / 2).
import sys, os, numpy as np
from PIL import Image, ImageFilter
src, which = sys.argv[1:3]; EL, AZ = {'city': (18.43, -61.78), 'jungle': (47.28, -60.49)}[which]
a = np.asarray(Image.open(src).convert('RGB'), float) / 255; L = a ** 2 * 4; H, W, _ = L.shape
el = (1 - (np.arange(H) + .5) / H) * np.pi / 2; az = ((np.arange(W) + .5) / W - .5) * 2 * np.pi   # u = atan2(x, -z) / 2 pi + 0.5
s = np.array([np.sin(np.radians(AZ)) * np.cos(np.radians(EL)), np.sin(np.radians(EL)), np.cos(np.radians(AZ)) * np.cos(np.radians(EL))])
E, A = np.meshgrid(el, az, indexing='ij'); D = np.stack([np.sin(A) * np.cos(E), np.sin(E), -np.cos(A) * np.cos(E)], -1); g = np.degrees(np.arccos(np.clip(D @ s, -1, 1)))
lum = L @ [.21, .72, .07]; peak = np.unravel_index(np.argmax(np.asarray(Image.fromarray((np.clip(lum / 4, 0, 1) * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(9)))), lum.shape); print('sun in the picture: el', round(np.degrees(el[peak[0]]), 1), 'az', round(np.degrees(az[peak[1]]), 1), 'wanted', EL, 180 - abs(AZ) if 0 else AZ)
bins = np.array([0, 2, 4, 6, 9, 13, 18, 25, 33, 42, 55, 70, 90, 120, 181.]); c = []; P = []
for i in range(len(bins) - 1):
    k = (g >= bins[i]) & (g < bins[i + 1]); c.append((bins[i] + bins[i + 1]) / 2); P.append(np.percentile(L[k], 60, axis=0))
c = np.array(c); P = np.array(P); far = P[c > 55].mean(0); R = P / far; print('deg', c); print('r', R[:, 0].round(2)); print('g', R[:, 1].round(2)); print('b', R[:, 2].round(2))
# glow = 1 + p * exp(-(g / w1)) + q * exp(-(g / w2)) for each colour, widths shared
best = None
for w1 in (4, 6, 8, 11): 
    for w2 in (18, 25, 35, 50):
        X = np.stack([np.exp(-c / w1), np.exp(-c / w2)], 1); w = np.where(c < 4, .3, 1.)[:, None]; q, *_ = np.linalg.lstsq(X * w, (R - 1) * w, rcond=None); q = np.maximum(q, 0); e = (((X @ q - (R - 1)) * w) ** 2).sum()
        if best is None or e < best[0]: best = (e, w1, w2, q)
_, w1, w2, q = best; print('GLOW', which, 'w1', w1, 'w2', w2, 'p', q[0].round(3).tolist(), 'q', q[1].round(3).tolist())
G = 1 + np.exp(-g / w1)[..., None] * q[0] + np.exp(-g / w2)[..., None] * q[1]; F = L / G
r0 = 7. if which == 'city' else 8.   # the disc itself and its halo: filled from the ring round it
k = np.clip((r0 - g) / (r0 * .35), 0, 1)[..., None]; ring = (g > r0) & (g < r0 * 1.9); m = np.median(F[ring], 0); tex = np.roll(F, W // 5, 1); fill = tex / (tex[g < r0].mean(0)) * m; F = F * (1 - k) + np.minimum(fill, m * 1.6) * k
if which == 'jungle':   # the glare covered the seam of cloud and sky: a clean piece of the same height from further round, soft at its rim, brought to the brightness of what it lies in
    p = np.roll(F, -int(W * 60 / 360), 1); near = (g > 13) & (g < 18); p = p * (F[near].mean(0) / p[near].mean(0)); k = np.clip((15.5 - g) / 6, 0, 1)[..., None]; k = k * k * (3 - 2 * k); F = F * (1 - k) + p * k
print('largest', F.max((0, 1)), np.percentile(F, 99.9)); out = np.sqrt(np.clip(F / 2, 0, 1)); f = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../public/assets', which, 'sky.webp'); Image.fromarray((out * 255 + .5).astype(np.uint8)).save(f, quality=90, method=6); print(f, os.path.getsize(f) // 1024, 'KB')
