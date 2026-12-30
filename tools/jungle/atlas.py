import numpy as np,cv2,os,tempfile
from PIL import Image
C=512; O=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/assets/jungle/'); os.makedirs(O,exist_ok=True)
CELLS=os.environ.get('LR_CELLS') or os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'jungle/cells') # what cells.py and draw.py made
L=['small0','small1','small2','island0','island1','pach0t','pach1t','pach2t','pach1','palm','banana','bamboo','reeds','grass','vines','rice','fern0','anth1','cala0','nettle0']
def get(n):
    if os.path.exists(f'{CELLS}/{n}.npz'): z=np.load(f'{CELLS}/{n}.npz'); return z['c'],z['n'],z['a']
    c=cv2.imread(f'{CELLS}/{n}_c.png',-1).astype(np.float32)/65535; m=cv2.imread(f'{CELLS}/{n}_n.png',-1).astype(np.float32)/65535; a=c[...,3]; c=c[...,2::-1]; m=m[...,2::-1]; return c,m,a     # straight alpha from Blender's PNG writer
def grow(img,a,n=60):
    """colour carried outwards under the cut-out so that small sizes do not turn dark at the edges"""
    w=(a>.5).astype(np.float32); v=img*w[...,None]; out=img.copy(); acc=v.copy(); aw=w.copy()
    for s in(3,7,15,31,63,127):
        b=cv2.blur(v,(s,s)); bw=cv2.blur(w,(s,s)); k=(aw<.5)&(bw>1e-4); acc[k]=(b/np.maximum(bw,1e-6)[...,None])[k]; aw[k]=1
    acc[aw<.5]=img[a>.5].mean(0) if (a>.5).any() else 0; return acc
R=5; col=np.zeros((R*C,4*C,4),np.float32); nor=np.zeros((R*C,4*C,3),np.float32); rep=[]
for i,n in enumerate(L):
    c,m,a=get(n); ink=a>.6; lin=c[ink].mean(0); tgt={'small':(.075,.120,.030),'islan':(.085,.105,.030)}.get(n[:5]); rep.append((n,lin.round(3)))
    if tgt: c=c*(np.array(tgt)/lin)*.5+c*.5
    if n[:4] in('anth','cala'): c=c*1.35
    c=grow(c,a); m=grow(m,a); f=lambda q:cv2.resize(q,(C-8,C-8),interpolation=cv2.INTER_AREA); y,x=i//4*C+4,i%4*C+4; s=slice(y,y+C-8),slice(x,x+C-8); col[s][...,:3]=f(c); col[s][...,3]=f(a); nor[s]=f(m)
print(rep)
srgb=lambda v:np.where(v<.0031308,12.92*v,1.055*np.power(np.clip(v,1e-6,1),1/2.4)-.055)
im=np.dstack([srgb(np.clip(col[...,:3],0,1)),col[...,3]]); Image.fromarray((np.clip(im,0,1)*255+.5).astype(np.uint8),'RGBA').save(O+'leaf_c.webp',quality=86,method=6,exact=True)
Image.fromarray((np.clip(nor,0,1)*255+.5).astype(np.uint8)).save(O+'leaf_n.webp',quality=82,method=6)
# the scanned textures of the ground plants, four in one
M=os.path.join(os.environ.get('LR_MODELS') or os.path.join(tempfile.gettempdir(),'models'),'') # LR_MODELS: folder with the Poly Haven models, one folder each
import glob
def tex(a,pat): g=[f for f in glob.glob(f'{M}{a}/textures/*') if pat in f.split('/')[-1]]; return Image.open(g[0])
S=1024; c2=Image.new('RGBA',(2*S,2*S)); n2=Image.new('RGB',(2*S,2*S))
for i,(a,p) in enumerate([('anthurium_botany_01','anthurium_botany_01'),('fern_02','fern_02'),('calathea_orbifolia_01','calathea_orbifolia_01'),('pachira_aquatica_01','pachira_aquatica_01_leaves')]):
    d=tex(a,p+'_diff').convert('RGB').resize((S,S)); al=[f for f in glob.glob(f'{M}{a}/textures/*') if p+'_alpha' in f or (p in f and 'alpha' in f)]; d=np.asarray(d).astype(float); d=np.clip(d*(1.18 if i in(0,2) else 1.),0,255).astype(np.uint8); A=np.asarray((Image.open(al[0]).convert('RGBA').getchannel('A') if Image.open(al[0]).mode=='RGBA' else Image.open(al[0]).convert('L')).resize((S,S))) if al else np.full((S,S),255,np.uint8); c2.paste(Image.fromarray(np.dstack([d,A])),(i%2*S,i//2*S)); n2.paste(tex(a,p+'_nor').convert('RGB').resize((S,S)),(i%2*S,i//2*S)); print(a,al,A.mean())
c2.save(O+'plant_c.webp',quality=86,method=6,exact=True); n2.save(O+'plant_n.webp',quality=82,method=6)
for f in os.listdir(O): print(f,os.path.getsize(O+f)>>10,'KB')
bg=Image.new('RGB',(2048,2560),(90,100,115)); q=Image.open(O+'leaf_c.webp').convert('RGBA'); bg.paste(q,(0,0),q); SH=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../shots/jungle/'); os.makedirs(SH,exist_ok=True); bg.resize((1024,1280)).save(SH+'atlas.jpg',quality=88)
