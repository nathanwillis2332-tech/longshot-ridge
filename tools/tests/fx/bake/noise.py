"""64^3 tileable noise volume (R billow = worley bumps with sharp creases, G smooth fbm, B fine billow) stored as an 8x8 tile PNG."""
import numpy as np, os
from sim import noise3, OUT
from PIL import Image
from scipy.spatial import cKDTree
N = 64; g = (np.stack(np.meshgrid(*[np.arange(N)] * 3, indexing='ij'), -1).reshape(-1, 3) + .5) / N
def bumps(c, seed):
    r = np.random.default_rng(seed); p = (np.stack(np.meshgrid(*[np.arange(c)] * 3, indexing='ij'), -1).reshape(-1, 3) + r.uniform(.08, .92, (c**3, 3))) / c
    d, _ = cKDTree(p, boxsize=1.0).query(g); d = d * c; return (1 - np.clip(d / .95, 0, 1)**2).reshape(N, N, N)
nrm = lambda a: np.clip((a - np.percentile(a, .5)) / (np.percentile(a, 99.5) - np.percentile(a, .5)), 0, 1)
R = nrm(.62 * bumps(4, 1) + .27 * bumps(8, 2) + .12 * bumps(16, 3)); G = nrm(noise3((N,) * 3, 2, 14, np.random.default_rng(9), 1.9)); B = nrm(.6 * bumps(8, 4) + .3 * bumps(15, 5))
V = np.stack([R, G, B], -1); S = np.zeros((512, 512, 3), np.uint8)
for k in range(N): S[(k // 8) * 64:(k // 8 + 1) * 64, (k % 8) * 64:(k % 8 + 1) * 64] = (V[:, :, k].transpose(1, 0, 2) * 255 + .5).astype(np.uint8)
Image.fromarray(S).save(f'{OUT}/noise3d.png', optimize=True); print(os.path.getsize(f'{OUT}/noise3d.png'), R.mean(), G.mean(), B.mean())
