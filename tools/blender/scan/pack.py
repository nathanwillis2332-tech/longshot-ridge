"""pack.py skinned.npz fitbase outname : LODs, region masks, textures -> public/assets/human/<outname>.glb/_c.webp/_n.webp/_m.webp"""
import sys,os,json,struct,subprocess,io; import numpy as np; from PIL import Image,ImageFilter,ImageFile; ImageFile.LOAD_TRUNCATED_IMAGES=True; from scipy.ndimage import distance_transform_edt
src,base,name=sys.argv[1:4]; ROOT=os.path.dirname(os.path.abspath(__file__))+'/../../../public/assets/'+('modes/zombies/' if os.environ.get('ZOMBIE') else '')+'human/'; os.makedirs(ROOT,exist_ok=True); d=np.load(src); V,N,U,F,SI,SW=[d[k] for k in('V','N','U','F','SI','SW')]; names=[str(n) for n in d['names']]
col=Image.open(base+'_color.img').convert('RGB'); C=np.asarray(col.resize((1024,1024),Image.LANCZOS)).astype(float)/255
# rest-position map in UV space
R=1024; pm=np.full((R,R,3),np.nan); uv=np.stack([U[:,0]*R-.5,U[:,1]*R-.5],1)
for f in F:
    p=uv[f]; x0,y0=np.floor(p.min(0)).astype(int); x1,y1=np.ceil(p.max(0)).astype(int); 
    if x1-x0>300 or y1-y0>300: continue
    gx,gy=np.meshgrid(np.arange(x0,x1+1),np.arange(y0,y1+1)); D=(p[1,0]-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(p[1,1]-p[0,1])
    if abs(D)<1e-9: continue
    b=((gx-p[0,0])*(p[2,1]-p[0,1])-(p[2,0]-p[0,0])*(gy-p[0,1]))/D; g=((p[1,0]-p[0,0])*(gy-p[0,1])-(gx-p[0,0])*(p[1,1]-p[0,1]))/D; m=(b>-.05)&(g>-.05)&(b+g<1.05)&(gx>=0)&(gy>=0)&(gx<R)&(gy<R); q=V[f]; pm[gy[m],gx[m]]=(q[0]+b[...,None]*(q[1]-q[0])+g[...,None]*(q[2]-q[0]))[m]
hole=np.isnan(pm[...,0]); ii=distance_transform_edt(hole,return_distances=False,return_indices=True); pm=pm[tuple(ii)]
X,Y,Z=pm[...,0],pm[...,1],pm[...,2]; r,g,b=C[...,0],C[...,1],C[...,2]; mx=C.max(-1); mn=C.min(-1); sat=(mx-mn)/(mx+1e-6)
hand=(np.abs(X)>.575)&(Y<1.06); headz=(Y>1.50)&(np.abs(X)<.16); skinc=(r>g*1.16)&(g>b*.86)&(r>.28)
# sunburnt cheeks and noses: pull runaway reds back to a natural skin hue (texture only)
def calm(im,reg):
    a=np.asarray(im).astype(float)/255; m=np.asarray(Image.fromarray((reg*255).astype(np.uint8)).resize(im.size,Image.BILINEAR)).astype(float)/255; R_,G_,B_=a[...,0],a[...,1],a[...,2]; warm=np.clip((R_-G_*1.12)/.06,0,1)*np.clip((R_-.16)/.1,0,1)*m
    lim=.685 if not os.environ.get('SKIN') else float(os.environ['SKIN']); g2=np.maximum(G_,R_*lim); r2=R_*.97; b2=np.minimum(np.maximum(B_,g2*.72),g2*.86); o=np.stack([r2,g2,b2],-1); a=a*(1-warm[...,None])+o*warm[...,None]; return Image.fromarray((a*255+.5).astype(np.uint8))
Zo=os.environ.get('ZOMBIE')
if not Zo: col=calm(col,((Y>1.36)&(np.abs(X)<.17))|((np.abs(X)>.40)&(Y<1.25)&(X*X>.16))); C=np.asarray(col.resize((1024,1024),Image.LANCZOS)).astype(float)/255; r,g,b=C[...,0],C[...,1],C[...,2]; mx=C.max(-1); mn=C.min(-1); skinc=(r>g*1.13)&(r>.28)
 
skin=(hand&(r>b*1.08))|(headz&(Y>1.545)&skinc&(Z>-.09)); hair=headz&(Y>1.56)&(mx<.30)
SC=json.loads(os.environ.get('SCARF','{"y0":1.40,"y1":1.585,"min":0.42}')); scarf=(Y>SC['y0'])&(Y<SC['y1'])&(np.abs(X)<.17)&~skin&~hair&(mx>SC['min'])
if os.environ.get('WRAP'): scarf|=(Y>1.49)&(np.abs(X)<.2)&~skin
leg=(Y>.20)&(Y<float(os.environ.get('LEGTOP','1.005')))&~hand; boot=(Y<=.20); top=~skin&~hair&~scarf&~leg&~boot&~headz
if Zo: # the dead: bare flesh by where it is and by hue, no wraps; hair and helmets stay undyed
    lo=float(os.environ.get('SLEEVE','.33')); red=(r>g*1.12)&(r>b*1.10)&(mx>.16); pale=(r>=g*1.0)&(r>b*1.04)&(mx>.30)
    skin=((np.abs(X)>lo)&(Y<1.30)&(red|pale))|((np.abs(X)>.60)&(Y<1.02))|((Y>1.50)&(np.abs(X)<.17)&(Z>-.07)&(red|pale)&(Y<1.74))|((Y<=.12)&red&bool(os.environ.get('BAREFOOT')))|(red&(sat>.42)&(mx>.24)&bool(os.environ.get('FLESHY')))|(red&(sat>float(os.environ.get('SATSKIN','9')))&(mx>.22))
    hair=(Y>1.50)&(np.abs(X)<.2)&~skin; scarf=np.zeros_like(skin); hand=(np.abs(X)>.575)&(Y<1.06); leg=(Y>.16)&(Y<float(os.environ.get('LEGTOP','1.005')))&(np.abs(X)<.36)&~skin; boot=(Y<=.16)&~skin; top=~skin&~hair&~leg&~boot; top&=~((np.abs(X)>.60)&(Y<1.06))
G=np.where(scarf,.5,np.where(top,1.,0.)); Bm=np.where(leg,1.,np.where(skin,.5,0.)); bl=lambda a:np.asarray(Image.fromarray((a*255).astype(np.uint8)).filter(ImageFilter.ModeFilter(5)))

def missing(): # generated models without relief and roughness maps: relief from the paint (folds, pores, torn edges), wet where it is red
    a=np.asarray(col).astype(np.float32)/255; from scipy.ndimage import gaussian_filter as gf; L=a@np.array([.35,.45,.2],np.float32); h=(gf(L,.7)-gf(L,6))*1.0+(gf(L,2.5)-gf(L,14))*.8; k=float(os.environ.get('RELIEF','5')); dx=np.gradient(h,axis=1)*k; dy=np.gradient(h,axis=0)*k; n=np.stack([-dx,dy,np.ones_like(dx)],-1); n/=np.linalg.norm(n,axis=-1,keepdims=True); Image.fromarray(((n*.5+.5)*255+.5).astype(np.uint8)).save(base+'_normal.img','PNG')
    red=np.clip((a[...,0]-np.maximum(a[...,1],a[...,2])*1.35)/.18,0,1); ro=np.clip(.80-.42*gf(red,1.2)+.5*(gf(L,1)-gf(L,8)),.22,.95); Image.fromarray((np.stack([np.ones_like(ro),ro,np.zeros_like(ro)],-1)*255).astype(np.uint8)).save(base+'_orm.img','PNG')
if not os.path.exists(base+'_normal.img') or Zo: missing()
orm=np.array(Image.open(base+'_orm.img').convert('RGB').resize((R,R),Image.LANCZOS)); cut=orm.sum(-1)<4; orm[cut]=np.median(orm[~cut],axis=0).astype(np.uint8); print('filled',round(float(cut.mean()),3)); M=np.stack([orm[...,1],bl(G),bl(Bm)],-1)
col.save(ROOT+name+'_c.webp',quality=88,method=6); Image.open(base+'_normal.img').convert('RGB').resize(tuple(min(1024,x) for x in col.size) if Zo else Image.open(base+'_normal.img').size,Image.LANCZOS).save(ROOT+name+'_n.webp',quality=86,method=6); Image.fromarray(M).save(ROOT+name+'_m.webp',quality=90,method=6); TMP=os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'scan'); os.makedirs(TMP,exist_ok=True); Image.fromarray(M).save(TMP+'/'+name+'_mask.png')
# LODs: 0 = textured mesh with seams, 1 and 2 = welded mesh with baked vertex colours (no seams to hold the simplifier back)
lock=((V[:,1]>1.53)&(V[:,2]>-.06)|((np.abs(V[:,0])>.57)&(V[:,1]<1.06))).astype(np.uint8); t=[int(a) for a in os.environ.get('LODS','38000,10000,2400').split(',')]
def simp(V,A5,F,lock,ts,k0):
    open(TMP+'/s.in','wb').write(V.astype('<f4').tobytes()+A5.astype('<f4').tobytes()+F.astype('<u4').tobytes()+lock.tobytes()); subprocess.check_call(['node',os.path.dirname(os.path.abspath(__file__))+'/simplify.mjs',TMP+'/s.in',TMP+'/s.out',str(len(V)),str(F.size),*map(str,ts)],env={**os.environ,'K0':str(k0)})
    b=open(TMP+'/s.out','rb').read(); cnt=np.frombuffer(b,'<u4',len(ts)); o=4*len(ts); r=[]
    for c in cnt: r.append(np.frombuffer(b,'<u4',c,o).astype(int)); o+=int(c)*4
    return r
_,first,wi=np.unique(np.round(V/2e-5).astype(np.int64),axis=0,return_index=True,return_inverse=True); wi=wi.reshape(-1); Vw=V[first]; Nw=np.zeros_like(Vw); np.add.at(Nw,wi,N); Nw/=np.linalg.norm(Nw,axis=1,keepdims=True)+1e-9; SIw,SWw=SI[first],SW[first]; Fw=wi[F]; Fw=Fw[(Fw[:,0]!=Fw[:,1])&(Fw[:,1]!=Fw[:,2])&(Fw[:,0]!=Fw[:,2])]
code=np.where(skin,.25,np.where(scarf,.5,np.where(leg,.75,np.where(top,1.,0.)))); bc=np.asarray(col.resize((512,512),Image.BOX)).astype(float)/255
def samp(img,uv,n): return img[np.clip((uv[:,1]*n).astype(int),0,n-1),np.clip((uv[:,0]*n).astype(int),0,n-1)]
vc=np.zeros((len(Vw),3)); cn=np.zeros(len(Vw)); np.add.at(vc,wi,samp(bc,U,512)); np.add.at(cn,wi,1); VC=np.concatenate([vc/cn[:,None],samp(code,U[first],R)[:,None]],1)
L=[(l,V,N,SI,SW) for l in simp(V,np.concatenate([N,U],1),F,lock,t[:1],0)]+[(l,Vw,Nw,SIw,SWw) for l in simp(Vw,np.concatenate([Nw,Nw[:,:2]*0],1),Fw,np.zeros(len(Vw),np.uint8),t[1:],1)]
bin_=bytearray(); views=[]; acc=[]; meshes=[]
def add(a,ct,ty,norm=False,mm=False,tgt=34962):
    while len(bin_)%4: bin_.append(0)
    raw=a.tobytes(); st=a.strides[0] if a.ndim>1 else None; views.append({'buffer':0,'byteOffset':len(bin_),'byteLength':len(raw),**({'target':tgt}),**({'byteStride':st} if tgt==34962 and st else {})}); bin_.extend(raw); q={'bufferView':len(views)-1,'componentType':ct,'count':len(a),'type':ty}
    if norm: q['normalized']=True
    if mm: q['min']=[float(x) for x in a.min(0)]; q['max']=[float(x) for x in a.max(0)]
    acc.append(q); return len(acc)-1
for l,(ix,V_,N_,SI_,SW_) in enumerate(L):
    wq=np.round(SW_*255).astype(int); wq[:,0]+=255-wq.sum(1)
    u,inv=np.unique(ix,return_inverse=True); n4=np.zeros((len(u),4),np.int8); n4[:,:3]=np.round(N_[u]*127)
    A={'POSITION':add(V_[u].astype('<f4'),5126,'VEC3',mm=True),'NORMAL':add(n4,5120,'VEC3',True),**({'TEXCOORD_0':add(np.clip(np.round(U[u]*65535),0,65535).astype('<u2'),5123,'VEC2',True)} if l==0 else {'COLOR_0':add(np.round(VC[u]*255).astype(np.uint8),5121,'VEC4',True)}),'JOINTS_0':add(SI_[u].astype(np.uint8),5121,'VEC4'),'WEIGHTS_0':add(wq[u].astype(np.uint8),5121,'VEC4',True)}; print('lod',l,'tris',len(ix)//3,'verts',len(u))
    meshes.append({'name':f'lod{l}','primitives':[{'attributes':A,'indices':add(inv.reshape(-1).astype('<u2' if len(u)<65536 else '<u4'),5123 if len(u)<65536 else 5125,'SCALAR',tgt=34963)}]})
T=d['T']; nj=len(names); ibm=np.tile(np.eye(4),(nj,1,1)); ibm[:,3,:3]=-T; ib=add(ibm.astype('<f4').reshape(nj,16),5126,'MAT4'); views[-1].pop('target'); views[-1].pop('byteStride')
nodes=[{'name':n,'translation':[float(x) for x in T[i]]} for i,n in enumerate(names)]+[{'name':f'lod{l}','mesh':l,'skin':0} for l in range(3)]
j={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':list(range(nj+3))}],'nodes':nodes,'meshes':meshes,'skins':[{'joints':list(range(nj)),'inverseBindMatrices':ib}],'accessors':acc,'bufferViews':views,'buffers':[{'byteLength':len(bin_)}]}
js=json.dumps(j,separators=(',',':')).encode(); js+=b' '*(-len(js)%4); 
while len(bin_)%4: bin_.append(0)
open(ROOT+name+'.glb','wb').write(struct.pack('<4sII',b'glTF',2,28+len(js)+len(bin_))+struct.pack('<I4s',len(js),b'JSON')+js+struct.pack('<I4s',len(bin_),b'BIN\0')+bytes(bin_))
for e in('.glb','_c.webp','_n.webp','_m.webp'): print(name+e,os.path.getsize(ROOT+name+e)//1024,'KB')
