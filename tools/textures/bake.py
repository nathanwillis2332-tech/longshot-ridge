"""python3 tools/textures/bake.py <folder with the source pictures> [assets folder, default public/assets/modes/zombies] : ground, building and sky textures of the dead town.
Makes each picture tile (cross-fades it with itself shifted by half), takes height from its light and dark, and writes the formats the game reads:
  world/<n>_c.webp RGBA colour + height, world/<n>_n.webp normal; sites/<n>_c.webp colour, sites/<n>_n.webp = three squares on top of each other: normal x, normal y, height; world/storm.webp"""
import sys,os; import numpy as np; from PIL import Image; from scipy.ndimage import gaussian_filter
S=sys.argv[1]; A=os.path.join(sys.argv[2] if len(sys.argv)>2 else os.path.dirname(os.path.abspath(__file__))+'/../../public/assets/modes/zombies',''); [os.makedirs(A+k,exist_ok=True) for k in ('world','sites')]
gf=lambda a,s:gaussian_filter(a,s,mode='wrap')
def load(n,size): return np.asarray(Image.open(f'{S}/{n}.png').convert('RGB').resize((size,size),Image.LANCZOS)).astype(np.float32)/255
def tile(a,axes=(0,1),w=.12):
    n=a.shape[0]; t=(np.arange(n)+.5)/n; e=np.minimum(t,1-t); k=np.clip(e/w,0,1); k=k*k*(3-2*k)          # 0 at the border: there the shifted copy shows, whose own seam lies in the middle
    for ax in axes: b=np.roll(a,n//2,ax); m=k[:,None,None] if ax==0 else k[None,:,None]; a=a*m+b*(1-m)
    return a
def even(a,s): # take out large blotches so that the repeat does not show
    L=a.mean(-1,keepdims=True); return a*(L.mean()/np.maximum(gf(L[...,0],s)[...,None],.02))**.75
def height(a,inv=False,big=10):
    L=a@np.array([.3,.5,.2],np.float32); h=(gf(L,.6)-gf(L,big))+.5*(gf(L,2)-gf(L,big*3)); h=-h if inv else h; lo,hi=np.percentile(h,[1,99]); return np.clip((h-lo)/(hi-lo),0,1)
def normal(h,k): dx=(np.roll(h,-1,1)-np.roll(h,1,1))*k; dy=(np.roll(h,-1,0)-np.roll(h,1,0))*k; n=np.stack([-dx,dy,np.ones_like(h)],-1); return n/np.linalg.norm(n,axis=-1,keepdims=True)
u8=lambda a:(np.clip(a,0,1)*255+.5).astype(np.uint8)
def ground(src,out,k,size=1024,ax=(0,1),ev=60,mul=1.):
    a=even(tile(load(src,size),ax),ev)*mul; h=height(a); n=normal(gf(h,.7),k); Image.fromarray(np.dstack([u8(a),u8(h)])).save(A+f'world/{out}_c.webp',quality=86,method=6); ao=np.clip(.62+.6*gf(h,3),0,1); Image.fromarray(u8(np.dstack([n[...,0]*.5+.5,n[...,1]*.5+.5,ao]))).save(A+f'world/{out}_n.webp',quality=88,method=6)
def wall(src,out,k,size=1024,ax=(0,1),ev=80,mul=1.,inv=False):
    a=even(tile(load(src,size),ax),ev)*mul; h=height(a,inv); n=normal(gf(h,.7),k); Image.fromarray(u8(a)).save(A+f'sites/{out}_c.webp',quality=86,method=6); Image.fromarray(np.concatenate([u8(n[...,0]*.5+.5),u8(n[...,1]*.5+.5),u8(h)],0)).convert('RGB').save(A+f'sites/{out}_n.webp',quality=84,method=6)
ground('24','grass',3.2); ground('29','asphalt',2.4); ground('03','slabs',2.0,ax=())
wall('23','plaster',2.4); wall('28','brick',2.6,ax=()); wall('27','wood',2.6,ax=(0,)); wall('21','metal',2.4,ax=(0,)); wall('26','siding',2.8,ax=(1,)); wall('25','shingle',2.4,ax=()); wall('03','concrete',1.8)
# storm: only the clouds; the lower edge is brought down to a dark haze, the picture is mirrored round the horizon by the sampler
im=Image.open(f'{S}/22.png').convert('RGB'); W,H=im.size; im=im.crop((0,0,W,int(H*.86))).resize((2048,768),Image.LANCZOS); im.save(A+'world/storm.webp',quality=88,method=6)
