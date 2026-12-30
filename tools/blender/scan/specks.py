"""python3 tools/blender/scan/specks.py : white specks along the seams of the atlases (background that bled in) take the colour around them."""
import numpy as np, os
from PIL import Image
from scipy import ndimage as nd
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../public/assets/human/')
for b in ('man0','man1','man2','man3','man4','man5','sniper'):
    a=np.asarray(Image.open(D+b+'_c.webp').convert('RGB'),np.float32); l=a.mean(2); s=l[::4,::4]; m=np.asarray(Image.fromarray(nd.median_filter(s,11)).resize(l.shape[::-1],Image.BILINEAR)); bad=(l>m*1.9+22)&(l>120); lab,k=nd.label(bad); sz=nd.sum(bad,lab,np.arange(1,k+1)); bad=np.isin(lab,1+np.flatnonzero(sz<(120 if b in('man3','man5') else 900))); bad=nd.binary_dilation(bad,iterations=2)
    w=(~bad).astype(np.float32); f=np.stack([nd.gaussian_filter(a[...,c]*w,7) for c in range(3)],-1)/np.maximum(nd.gaussian_filter(w,7),1e-3)[...,None]; o=np.where(bad[...,None],f,a); print(b,'%.4f'%bad.mean()); Image.fromarray(o.clip(0,255).astype(np.uint8)).save(D+b+'_c.webp',quality=88,method=6)
