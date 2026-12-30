"""python3 tools/blender/scan/reskin.py : skin that was labelled as shirt or trousers (bare forearms, open collars) gets the skin label, in the region maps and in the coloured far models."""
import numpy as np, json, struct, os
from PIL import Image
from scipy import ndimage as nd
D=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../public/assets/human/')
def skin(c): # c 0..255 float
    r,g,b=c[...,0],c[...,1],c[...,2]; return (r>84)&(r>g*1.27)&(r>b*1.32)&(g>b*.92)&(r<235)
for b in ('man0','man1','man2','man3','man4','man5'):
    C=np.asarray(Image.open(D+b+'_c.webp').convert('RGB'),np.float32); mi=Image.open(D+b+'_m.webp').convert('RGB'); M=np.asarray(mi,np.float32).copy(); n=M.shape[0]; c=np.asarray(Image.fromarray(C.astype(np.uint8)).resize((n,n),Image.BOX),np.float32)
    s=skin(c); s=nd.binary_opening(s,iterations=1); s=nd.binary_closing(s,iterations=2); lab,k=nd.label(s); sz=nd.sum(s,lab,np.arange(1,k+1)); big=np.isin(lab,1+np.flatnonzero(sz>n*n*2.2e-5)); was=(M[...,2]>89)&(M[...,2]<166); add=big&~was
    M[add,1]=0; M[add,2]=128; Image.fromarray(M.astype(np.uint8)).save(D+b+'_m.webp',quality=88,method=6)
    raw=bytearray(open(D+b+'.glb','rb').read()); L=struct.unpack('<I',raw[12:16])[0]; J=json.loads(raw[20:20+L]); off=20+L+8; tot=0
    for me in J['meshes']:
        for p in me['primitives']:
            a=p['attributes']; 
            if 'COLOR_0' not in a: continue
            A=J['accessors'][a['COLOR_0']]; V=J['bufferViews'][A['bufferView']]; o=off+V.get('byteOffset',0)+A.get('byteOffset',0); ty={5121:np.uint8,5123:np.uint16,5126:np.float32}[A['componentType']]; nc={'VEC3':3,'VEC4':4}[A['type']]; st=V.get('byteStride') or nc*np.dtype(ty).itemsize
            if nc<4: continue
            q=np.ndarray((A['count'],4),ty,raw,o,(st,np.dtype(ty).itemsize)); mx={np.uint8:255,np.uint16:65535,np.float32:1}[ty]; f=q.astype(np.float32)/mx; rgb=f[:,:3]*255; k=skin(rgb)&(np.abs(f[:,3]*4-1)>.5); q[k,3]=np.array(.25*mx,ty); tot+=int(k.sum()); print('  ',me.get('name'),A['count'],ty.__name__,'relabelled',int(k.sum()),'codes',np.unique((f[:,3]*4).round(),return_counts=True)[0].tolist())
    open(D+b+'.glb','wb').write(raw); print(b,'map share %.3f'%add.mean(),'was skin %.3f'%was.mean())
