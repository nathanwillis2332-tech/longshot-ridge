"""project.py model.glb out.glb picture[:yaw[:weight[:trust]]] ... : puts the sharp detail of the drawn views back on a model that was generated from them.
A generated model keeps the shape of its pictures well, but its own colours are soft: camouflage runs, webbing and stitches are lost. Every view is laid over the model (size from the outline, the rest
by optical flow between the picture and the model seen from the same side) and painted into the model's atlas wherever the surface faces that view and nothing stands in front of it.
yaw: degrees the camera walks round the model to its left (0 front, 180 back, 90 his left side). trust: 1 paints only where picture and model clearly agree, 3 nearly everywhere (front and back of a figure standing in the same pose). Env: OUTTEX (4096), STIFF (3, smoothing of the flow in pixels), MOST (90, its limit), SHEET=0 (no first fit as a stiff sheet: when the camera is known), TRY=1 (only prints how well the edges agree), DEBUG (folder for pictures of each view), FLIP=1 (pictures and model are mirrored left to right afterwards)"""
import sys,os,json,struct,io; import numpy as np,cv2; from PIL import Image; from numba import njit
Image.MAX_IMAGE_PIXELS=None
def read(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; return json.loads(b[20:20+n]),bytearray(b[28+n:])
def acc(j,B,i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; c={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; t={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]; s=v.get('byteStride') or c*t().itemsize; o=v.get('byteOffset',0)+a.get('byteOffset',0)
    return np.ndarray((a['count'],c),t,bytes(B),o,(s,t().itemsize)).copy()
@njit(cache=True)
def raster(P,Z,F,w,h,zb,ib,ba):
    """triangles in pixels: nearest triangle and its barycentric weights for every pixel (greatest Z wins)"""
    for f in range(len(F)):
        a,b,c=F[f]; x0,y0=P[a]; x1,y1=P[b]; x2,y2=P[c]; d=(x1-x0)*(y2-y0)-(x2-x0)*(y1-y0)
        if abs(d)<1e-12: continue
        for y in range(max(0,int(np.floor(min(y0,y1,y2)-.5))),min(h-1,int(np.ceil(max(y0,y1,y2)+.5)))+1):
            for x in range(max(0,int(np.floor(min(x0,x1,x2)-.5))),min(w-1,int(np.ceil(max(x0,x1,x2)+.5)))+1):
                u=((x1-x)*(y2-y)-(x2-x)*(y1-y))/d; v=((x2-x)*(y0-y)-(x0-x)*(y2-y))/d; q=1-u-v
                if u<-1e-4 or v<-1e-4 or q<-1e-4: continue
                z=u*Z[a]+v*Z[b]+q*Z[c]
                if z>zb[y,x]: zb[y,x]=z; ib[y,x]=f; ba[y,x,0]=u; ba[y,x,1]=v
def draw(P,Z,F,w,h): zb=np.full((h,w),-1e9); ib=np.full((h,w),-1,np.int32); ba=np.zeros((h,w,2)); raster(P,Z,F.astype(np.int64),w,h,zb,ib,ba); return zb,ib,ba
def at(A,F,ib,ba): f=F[np.maximum(ib,0)]; u,v=ba[...,:1],ba[...,1:]; return A[f[...,0]]*u+A[f[...,1]]*v+A[f[...,2]]*(1-u-v)
def pick(a,x,y,how):
    n=len(x); m=-n%8192; X=np.pad(x,(0,m)).reshape(-1,8192).astype(np.float32); Y=np.pad(y,(0,m)).reshape(-1,8192).astype(np.float32); return np.concatenate([cv2.remap(a,X[i:i+8000],Y[i:i+8000],how) for i in range(0,len(X),8000)]).reshape(-1,*a.shape[2:])[:n]
def outline(im):
    """the thing in front of the plain background: what differs from a smooth field fitted to the border"""
    h,w=im.shape[:2]; L=cv2.cvtColor(im,cv2.COLOR_RGB2LAB).astype(np.float32); yy,xx=np.mgrid[0:h,0:w]; X=np.stack([np.ones_like(xx),xx/w,yy/h,(xx/w)**2,(yy/h)**2,xx*yy/w/h],-1).astype(np.float32); m=np.zeros((h,w),bool); b=int(.035*min(h,w)); m[:b]=m[-b:]=True; m[:,:b]=m[:,-b:]=True
    bg=np.stack([X@np.linalg.lstsq(X[m],L[...,k][m],rcond=None)[0] for k in range(3)],-1); d=np.abs(L-bg); s=(d[...,0]>34)|(d[...,1]+d[...,2]>11); s=cv2.morphologyEx(s.astype(np.uint8),cv2.MORPH_OPEN,np.ones((3,3))); n,lb,st,_=cv2.connectedComponentsWithStats(s); return lb==1+st[1:,4].argmax()
def lay(V,N,U,F,Tb,views):
    """paints the views into the atlas Tb. view = file:yaw:weight:trust as text, or (file, yaw, weight, trust, {k: pixels per metre, c: what stands in the middle, W: width of the outline}) when the camera is known"""
    S=len(Tb)
    _,ib,ba=draw(U*S-.5,np.zeros(len(U)),F,S,S); hit=ib>=0; PX=at(V,F,ib[hit],ba[hit]); NX=at(N,F,ib[hit],ba[hit]); NX/=np.linalg.norm(NX,axis=1,keepdims=True)+1e-9; base=Tb[hit].astype(np.float32); acc_c=np.zeros_like(base); acc_w=np.zeros(len(base),np.float32); samples=[]
    for s in views:
        q=s.split(':') if isinstance(s,str) else s; yaw=np.radians(float(q[1]) if len(q)>1 else 0); gain=float(q[2]) if len(q)>2 else 1.; trust=float(q[3]) if len(q)>3 else 1.; cam=q[4] if len(q)>4 else None; im=np.asarray(Image.open(q[0]).convert('RGB')); h,w=im.shape[:2]; sil=cv2.resize(cam['mask'].astype(np.uint8),(w,h),interpolation=cv2.INTER_LINEAR)>0 if cam and 'mask' in cam else outline(im)
        r=np.array([np.cos(yaw),0,-np.sin(yaw)]); f=np.array([np.sin(yaw),0,np.cos(yaw)]); X=V@r; Y=V[:,1]; Z=V@f
        if cam: kx=ky=cam['k']*w/cam['W']; cx=cam['c']@r; sx=lambda X:w/2+(X-cx)*kx; sy=lambda Y:h/2-(Y-cam['c'][1])*ky # the picture was drawn over an outline from this very camera
        else:
            ys,xs=np.where(sil); bx=(np.percentile(xs,.02),np.percentile(xs,99.98)); by=(np.percentile(ys,.02),np.percentile(ys,99.98)); kx=(bx[1]-bx[0])/np.ptp(X); ky=(by[1]-by[0])/np.ptp(Y); print(q[0],'pixels per unit across',round(kx,1),'up',round(ky,1)); X0=X.min(); Y1=Y.max(); sx=lambda X,X0=X0,kx=kx,b=bx[0]:(X-X0)*kx+b; sy=lambda Y,Y1=Y1,ky=ky,b=by[0]:(Y1-Y)*ky+b
        P=np.stack([sx(X),sy(Y)],1); zb,jb,bb=draw(P,Z,F,w,h); on=jb>=0; uv=at(U,F,jb,bb); ren=cv2.remap(Tb,(uv[...,0]*S-.5).astype(np.float32),(uv[...,1]*S-.5).astype(np.float32),cv2.INTER_LINEAR)
        grey=lambda a,k:np.where(k,cv2.createCLAHE(3.,(8,8)).apply(cv2.cvtColor(a,cv2.COLOR_RGB2GRAY)),235).astype(np.uint8); nn=at(N,F,jb,bb); sh=np.clip(.55+.45*(nn@(f*.75+np.array([0,.66,0]))),.15,1.1); hole=zb-cv2.GaussianBlur(np.where(on,zb,np.min(zb[on])).astype(np.float32),(0,0),9); sh*=np.clip(1+hole/(.02*np.ptp(Y)),.35,1.05); lit=(ren*sh[...,None]).clip(0,255).astype(np.uint8) # the picture shows light and hollows, so the model is lit from above for the comparison
        a,b=grey(lit,on),grey(im,sil)
        A=np.eye(2,3,dtype=np.float32)
        for c in () if os.environ.get('SHEET')=='0' else (16,8,4,2): # first as one stiff sheet, from coarse to fine
            sm=lambda q:cv2.resize(cv2.GaussianBlur(q.astype(np.float32),(0,0),c),(w//c,h//c),interpolation=cv2.INTER_AREA); M=A.copy(); M[:,2]/=c
            try: cc,M=cv2.findTransformECC(sm(a),sm(b),M,cv2.MOTION_AFFINE,(cv2.TERM_CRITERIA_EPS|cv2.TERM_CRITERIA_COUNT,200,1e-6),None,5); M[:,2]*=c; A=M
            except cv2.error as e: print('  no fit at',c)
        if os.environ.get('SHEET')!='0': print('  sheet fits',round(float(cc),3),np.round(A,3).tolist())
        im=cv2.warpAffine(im,A,(w,h),flags=cv2.INTER_CUBIC|cv2.WARP_INVERSE_MAP,borderMode=cv2.BORDER_REPLICATE); sil=cv2.warpAffine(sil.astype(np.uint8),A,(w,h),flags=cv2.INTER_NEAREST|cv2.WARP_INVERSE_MAP)>0; b=grey(im,sil)
        D=cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM); D.setFinestScale(2); D.setVariationalRefinementAlpha(60.); fl=np.zeros((h,w,2),np.float32); gx,gy=np.meshgrid(np.arange(w,dtype=np.float32),np.arange(h,dtype=np.float32)); sf=float(os.environ.get('STIFF','3')); most=float(os.environ.get('MOST','90'))
        for k in (4,2,1): d=D.calc(a,cv2.remap(b,gx+fl[...,0],gy+fl[...,1],cv2.INTER_LINEAR),None); d=cv2.GaussianBlur(cv2.medianBlur(d,5),(0,0),sf*k); fl=cv2.remap(fl,gx+d[...,0],gy+d[...,1],cv2.INTER_LINEAR)+d # three passes, each finer
        bk=D.calc(b,a,None)
        ln=np.linalg.norm(fl,axis=-1,keepdims=True); fl*=np.minimum(1,most/np.maximum(ln,1e-3)); err=np.linalg.norm(fl+cv2.remap(bk,gx+fl[...,0],gy+fl[...,1],cv2.INTER_LINEAR),axis=-1); print('  moved by',np.round(np.percentile(np.linalg.norm(fl[on],axis=-1),[50,90,99]),1),'px, out and back within',np.round(np.percentile(err[on],[50,90]),1))
        warp=cv2.remap(im,gx+fl[...,0],gy+fl[...,1],cv2.INTER_CUBIC); inside=cv2.remap(cv2.erode(sil.astype(np.uint8),np.ones((5,5))).astype(np.float32),gx+fl[...,0],gy+fl[...,1],cv2.INTER_LINEAR)
        eg=lambda q:(lambda G:cv2.GaussianBlur(np.log1p(np.hypot(cv2.Sobel(G,cv2.CV_32F,1,0),cv2.Sobel(G,cv2.CV_32F,0,1))),(0,0),1.5)[on])(cv2.cvtColor(q,cv2.COLOR_RGB2GRAY).astype(np.float32)); print('  edges agree',round(float(np.corrcoef(eg(np.where(on[...,None],lit,235).astype(np.uint8)),eg(warp))[0,1]),3)) # higher is better: for choosing STIFF and MOST
        if os.environ.get('TRY'): continue
        # where the picture shows something else than the model (an arm held otherwise, a part behind another), the blurred colours differ
        g=lambda a:cv2.GaussianBlur(cv2.cvtColor(a,cv2.COLOR_RGB2LAB).astype(np.float32),(0,0),14); dl=g(warp)-g(np.where(on[...,None],ren,warp)); dl-=np.median(dl[on],0); same=np.exp(-(np.linalg.norm(dl*np.array([.5,1,1]),axis=-1)/(22*trust))**2)
        edge=cv2.GaussianBlur((cv2.dilate(zb,np.ones((5,5)))-cv2.erode(zb,np.ones((5,5)))>.03*np.ptp(Y)).astype(np.float32),(0,0),1.5); ok=(inside*same*(1-np.clip(edge*1.3,0,1))*np.clip(1.6-err/(8*trust),0,1)).astype(np.float32)
        px,py=sx(PX@r).astype(np.float32),sy(PX[:,1]).astype(np.float32); z=PX@f; zs=pick(zb.astype(np.float32),px,py,cv2.INTER_NEAREST); face=NX@f; wgt=np.clip((face-.22)/.5,0,1)**1.5*(z>zs-.006*np.ptp(Y))*pick(ok,px,py,cv2.INTER_LINEAR)*gain; wgt=wgt.astype(np.float32); wgt*=wgt
        col=pick(warp,px,py,cv2.INTER_CUBIC).astype(np.float32); acc_c+=col*wgt[:,None]; acc_w+=wgt; samples.append((col,wgt))
        if os.environ.get('DEBUG'): os.makedirs(os.environ['DEBUG'],exist_ok=True); Image.fromarray(np.concatenate([ren,warp,(ok*255).astype(np.uint8)[...,None].repeat(3,-1)],1)).resize((w*3//3,h//3)).save(f"{os.environ['DEBUG']}/{os.path.basename(q[0])[:-4]}_{q[1] if len(q)>1 else 0}.jpg",quality=88)
    if os.environ.get('TRY'): return None
    # the rest keeps its own colours, moved to the tone and contrast of the pictures
    k=acc_w>.25; A=cv2.cvtColor((base[None]/255).astype(np.float32),cv2.COLOR_RGB2LAB)[0]; C=cv2.cvtColor((acc_c/np.maximum(acc_w,1e-6)[:,None])[None].clip(0,255)/255,cv2.COLOR_RGB2LAB)[0]; M=np.stack([A[k,i] for i in range(3)]+[np.ones(k.sum(),np.float32)],1); W=np.linalg.lstsq(M,C[k],rcond=None)[0]; A2=np.concatenate([A,np.ones((len(A),1),np.float32)],1)@W; A2=A2*.8+A*.2; base2=cv2.cvtColor(A2[None].astype(np.float32),cv2.COLOR_LAB2RGB)[0].clip(0,1)*255
    w0=.06; out=(acc_c+base2*w0)/(acc_w+w0)[:,None]; print('painted from the pictures',round(float((acc_w>.06).mean()),3)); O=Tb.copy(); O[hit]=out.clip(0,255).astype(np.uint8)
    miss=(~hit).astype(np.uint8); d,lab=cv2.distanceTransformWithLabels(miss,cv2.DIST_L2,5,labelType=cv2.DIST_LABEL_PIXEL); idx=np.zeros(lab.max()+1,np.int64); idx[lab[hit]]=np.flatnonzero(hit); near=(~hit)&(d<24); O[near]=O.reshape(-1,3)[idx[lab[near]]]
    return O,hit
def main():
    src,dst,*views=sys.argv[1:]; j,B=read(src); pr=j['meshes'][0]['primitives'][0]; node=next(q for q in j['nodes'] if 'mesh' in q); V,N,U=[acc(j,B,pr['attributes'][k]).astype(float) for k in('POSITION','NORMAL','TEXCOORD_0')]; F=acc(j,B,pr['indices']).reshape(-1,3).astype(np.int64)
    if 'rotation' in node: x,y,z,w=node['rotation']; R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); V=V@R.T; N=N@R.T
    V=V*np.array(node.get('scale',[1,1,1])); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-9; m=j['materials'][pr['material']]['pbrMetallicRoughness']; iv=j['images'][j['textures'][m['baseColorTexture']['index']]['source']]['bufferView']; v=j['bufferViews'][iv]; o=v.get('byteOffset',0)
    T=np.asarray(Image.open(io.BytesIO(bytes(B[o:o+v['byteLength']]))).convert('RGB')); S=int(os.environ.get('OUTTEX','4096')); Tb=cv2.resize(T,(S,S),interpolation=cv2.INTER_CUBIC if S>T.shape[0] else cv2.INTER_AREA); print('atlas',T.shape,'triangles',len(F))
    r=lay(V,N,U,F,Tb,views)
    if r is None: return
    O,hit=r
    buf=io.BytesIO(); Image.fromarray(O).save(buf,'JPEG',quality=95,subsampling=0); d=buf.getvalue()
    while len(B)%4: B.append(0)
    j['bufferViews'][iv]={'buffer':0,'byteOffset':len(B),'byteLength':len(d)}; im=next(i for i in j['images'] if i.get('bufferView')==iv); im['mimeType']='image/jpeg'; B.extend(d)
    while len(B)%4: B.append(0)
    j['buffers']=[{'byteLength':len(B)}]; t=json.dumps(j).encode(); t+=b' '*(-len(t)%4); open(dst,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(t)+len(B))+struct.pack('<I4s',len(t),b'JSON')+t+struct.pack('<I4s',len(B),b'BIN\0')+bytes(B))
if __name__=='__main__': main()
