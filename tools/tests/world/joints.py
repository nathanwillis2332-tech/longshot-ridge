# Where the joints between the courses lie in the pictures of brick, stone and setts (for src/sites/repeat.js): python3 tools/tests/world/joints.py  (from public/assets)
from PIL import Image
import numpy as np
def fit(n,rows,lam=6,tilt=0):
    m=np.asarray(Image.open(n+'_n.webp').convert('L')).astype(float); s=m.shape[1]; h=m[2*s:3*s]; r=h.mean(1); r=(r-r.mean())/r.std(); q=np.convolve(np.concatenate([r[-4:],r,r[:4]]),np.ones(9)/9,'valid'); d=s/rows; best=None
    for s0 in range(0,int(d),2):
        C={s0:(q[s0],[s0])}
        for k in range(1,rows):
            N={}
            for p,(c,L) in C.items():
                for t in range(int(p+d*.55),int(p+d*1.5)+1,2):
                    if t>=s0+s-d*.5: break
                    e=c+q[t%s]+lam*((t-p-d)/d)**2
                    if t not in N or e<N[t][0]: N[t]=(e,L+[t])
            C=N
        for p,(c,L) in C.items():
            e=c+lam*((s0+s-p-d)/d)**2
            if best is None or e<best[0]: best=(e,L)
    L=best[1]; print(n,rows,round(best[0],2),[round(v/s,4) for v in L]); return [v/s for v in L]
for n,rw in (('city/brick',(19,20)),('city/stone',(11,12)),('city/cobble',(10,)),('sites/brick',(8,))):
    for r in rw: fit(n,r)
