# Small mesh kit: numpy vertex soup with everything the site material needs.
import numpy as np
import bpy
from mathutils import Vector
from mathutils.bvhtree import BVHTree
LAY={n:i for i,n in enumerate(['plaster','brick','dirt','stone','concrete','wood','metal','alu','cloth','bark','reed','rug'])}
TILE=dict(plaster=2.0,brick=1.44,dirt=2.0,stone=2.4,concrete=2.0,wood=.8,metal=1.0,alu=2.0,cloth=.28,bark=1.0,reed=.8,rug=1.0)
TRI=32 # flag: triplanar in chunk space (otherwise uv)
RNG=np.random.default_rng(1)
def seed(s):
    global RNG; RNG=np.random.default_rng(s)
def rnd(a=0,b=1): return RNG.uniform(a,b)
Q=1.0 # detail 1 / .5 / .25
def setq(q):
    global Q; Q=q
def seg(n,lo=3): return max(lo,int(round(n*Q)))
class M:
    K=dict(P=3,N=3,UV=2,L=1,MA=1,DU=1,AO=1,C=3,SW=1)
    def __init__(s,**k):
        for a in M.K: setattr(s,a,k.get(a))
        s.F=k.get('F'); 
        if s.P is None: s.P=np.zeros((0,3)); s.F=np.zeros((0,3),int)
        n=len(s.P); d=dict(N=0,UV=0,L=0,MA=0,DU=0,AO=1,C=.5,SW=0)
        for a,w in M.K.items():
            v=getattr(s,a)
            if v is None: v=np.full((n,w) if w>1 else n,d[a],float)
            v=np.asarray(v,float)
            if v.ndim<(2 if w>1 else 1): v=np.broadcast_to(v,(n,w) if w>1 else (n,)).copy()
            if w>1 and v.ndim==1: v=np.broadcast_to(v,(n,w)).copy()
            setattr(s,a,v)
        s.F=np.asarray(s.F,int).reshape(-1,3)
    def tris(s): return len(s.F)
    def copy(s): return M(F=s.F.copy(),**{a:getattr(s,a).copy() for a in M.K})
    def xf(s,R=None,t=(0,0,0),sc=1):
        sc=np.asarray(sc,float); s.P=s.P*sc
        if sc.ndim: s.N=s.N/sc; s.N/=np.linalg.norm(s.N,axis=1,keepdims=True)+1e-9
        if R is not None: s.P=s.P@R.T; s.N=s.N@R.T
        s.P=s.P+np.asarray(t,float); return s
    def at(s,x=0,y=0,z=0): return s.xf(None,(x,y,z))
    def ry(s,a): return s.xf(rot(a,'y'))
    def rx(s,a): return s.xf(rot(a,'x'))
    def rz(s,a): return s.xf(rot(a,'z'))
    def tint(s,c): s.C=s.C*0+np.asarray(c,float); return s
    def shade(s,k): s.C=s.C*np.asarray(k)[...,None] if np.ndim(k) else s.C*k; return s
    def ma1(s): s.MA=s.MA*0+1; return s # thin things that cast no shadow
    def dust(s,v): s.DU=np.maximum(s.DU,v); return s
def rot(a,ax):
    c,s=np.cos(a),np.sin(a); return np.array({'x':[[1,0,0],[0,c,-s],[0,s,c]],'y':[[c,0,s],[0,1,0],[-s,0,c]],'z':[[c,-s,0],[s,c,0],[0,0,1]]}[ax])
def join(*L):
    L=[m for m in (L[0] if len(L)==1 and isinstance(L[0],(list,tuple)) else L) if m is not None and len(m.P)]
    if not L: return M()
    o=np.cumsum([0]+[len(m.P) for m in L]); return M(F=np.concatenate([m.F+o[i] for i,m in enumerate(L)]),**{a:np.concatenate([getattr(m,a) for m in L]) for a in M.K})
def lay(n,tri=False): return LAY[n]+(TRI if tri else 0)
def normals(P,F,cos=None):
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); N=np.zeros_like(P)
    for k in range(3): np.add.at(N,F[:,k],fn)
    return N/(np.linalg.norm(N,axis=1,keepdims=True)+1e-12)
def flat(P,F): # unshared verts
    p=P[F].reshape(-1,3); f=np.arange(len(p)).reshape(-1,3); return p,f
def crease(P,F,deg=40): # split normals over sharp edges; returns P,F,N, source index
    fn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); ar=np.linalg.norm(fn,axis=1,keepdims=True)+1e-12; un=fn/ar; c=np.cos(np.radians(deg)); inc=[[] for _ in P]
    for i,f in enumerate(F):
        for v in f: inc[v].append(i)
    nP=[];nN=[];src=[];nF=F.copy(); key={}
    for v,L in enumerate(inc):
        for i in L:
            n=np.zeros(3)
            for j in L:
                if un[i]@un[j]>c: n+=fn[j]
            n/=np.linalg.norm(n)+1e-12; k=(v,round(n[0],2),round(n[1],2),round(n[2],2))
            if k not in key: key[k]=len(nP); nP.append(P[v]); nN.append(n); src.append(v)
            nF[i][list(F[i]).index(v)]=key[k]
    return np.array(nP),nF,np.array(nN),np.array(src)
def boxuv(P,N,ly,grain=1): # uv in repeats, v along grain axis (0,1,2)
    T=TILE[ly]; a=np.abs(N).argmax(1); uv=np.zeros((len(P),2)); o=[i for i in range(3) if i!=grain]
    for k in range(3):
        m=a==k
        if k==grain: uv[m]=P[m][:,o]/T
        else: u=[i for i in o if i!=k][0]; uv[m,0]=P[m,u]/T; uv[m,1]=P[m,grain]/T
    return uv+RNG.uniform(0,1,2)
def box(sx,sy,sz,b=.006,ly='wood',c=.5,at=(0,0,0),grain=None,wob=0,tri=False,base=False):
    h=np.array([sx,sy,sz])/2.; b=min(b,h.min()*.45); P=[];N=[];F=[]; ix={}
    for a in range(3):
        for s in(-1,1):
            u,v=[(1,2),(2,0),(0,1)][a]; st=len(P)
            for (i,j) in((-1,-1),(1,-1),(1,1),(-1,1)):
                p=np.zeros(3); p[a]=s*h[a]; p[u]=i*(h[u]-b); p[v]=j*(h[v]-b); n=np.zeros(3); n[a]=s; k=[0,0,0]; k[a]=s; k[u]=i; k[v]=j; ix[(a,)+tuple(k)]=len(P); P.append(p); N.append(n)
            F+=[[st,st+1,st+2],[st,st+2,st+3]] if s>0 else [[st,st+2,st+1],[st,st+3,st+2]]
    if b>0 and Q>.4:
        for a in range(3):
            u,v=[(1,2),(2,0),(0,1)][a]
            for i in(-1,1):
                for j in(-1,1):
                    k0=[0]*3; k1=[0]*3; k0[a]=-1; k1[a]=1; k0[u]=k1[u]=i; k0[v]=k1[v]=j; A,B,C,D=ix[(u,)+tuple(k0)],ix[(u,)+tuple(k1)],ix[(v,)+tuple(k1)],ix[(v,)+tuple(k0)]
                    F+=[[A,C,B],[A,D,C]] if i*j>0 else [[A,B,C],[A,C,D]]
        for i in(-1,1):
            for j in(-1,1):
                for k in(-1,1):
                    t=(i,j,k); f=[ix[(0,)+t],ix[(1,)+t],ix[(2,)+t]]; F.append(f if i*j*k>0 else f[::-1])
    P=np.array(P);N=np.array(N); g=int(np.argmax(h)) if grain is None else grain
    m=M(P=P,N=N,F=F,L=lay(ly,tri),C=c,UV=boxuv(P,N,ly,g))
    if wob: m.P+=RNG.normal(0,wob,(8,3))[((P[:,0]>0)*1+(P[:,1]>0)*2+(P[:,2]>0)*4)]
    if base: m.P[:,1]+=h[1]
    m.P+=np.array(at); return m
def frames(C):
    T=np.gradient(C,axis=0); T/=np.linalg.norm(T,axis=1,keepdims=True)+1e-9; u=np.array([0,1,0.]) if abs(T[0][1])<.9 else np.array([1.,0,0]); A=[]
    for t in T: u=u-t*(u@t); u/=np.linalg.norm(u)+1e-9; A.append(u.copy())
    A=np.array(A); return T,A,np.cross(T,A)
def tube(C,r,n=8,ly='wood',c=.5,cap=True,urep=1,vt=None,noise=0,sway=0,tri=False,squash=1.):
    C=np.asarray(C,float); m=len(C); r=np.broadcast_to(np.asarray(r,float),m); n=seg(n,3); T,A,B=frames(C); th=np.linspace(0,2*np.pi,n+1); ln=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]); vt=vt or TILE[ly]
    ring=(np.cos(th)[None,:,None]*A[:,None]+np.sin(th)[None,:,None]*B[:,None]*squash); rr=r[:,None]*(1+noise*np.concatenate([w:=RNG.normal(0,1,(m,n)),w[:,:1]],1)); P=C[:,None]+ring*rr[...,None]; N=ring.copy(); N/=np.linalg.norm(N,axis=2,keepdims=True)
    uv=np.stack([np.broadcast_to(th/(2*np.pi)*urep,(m,n+1)),np.broadcast_to((ln/vt)[:,None],(m,n+1))],-1)+RNG.uniform(0,1,2); i,j=np.mgrid[0:m-1,0:n]; a=i*(n+1)+j; F=np.concatenate([np.stack([a,a+1,a+n+2],-1).reshape(-1,3),np.stack([a,a+n+2,a+n+1],-1).reshape(-1,3)])
    out=[M(P=P.reshape(-1,3),N=N.reshape(-1,3),F=F,UV=uv.reshape(-1,2),L=lay(ly,tri),C=c)]
    if cap:
        for e,s in((0,-1),(m-1,1)):
            p=np.concatenate([[C[e]],P[e][:-1]]); f=[[0,1+(k+1)%n,1+k] if s<0 else [0,1+k,1+(k+1)%n] for k in range(n)]; uvc=np.concatenate([[[.5,.5]],.5+np.stack([np.cos(th[:-1]),np.sin(th[:-1])],1)*r[e]/vt]); out.append(M(P=p,N=np.broadcast_to(T[e]*s,p.shape),F=f,UV=uvc,L=lay(ly,tri),C=np.asarray(c)*.8))
    o=join(out); o.SW=np.zeros(len(o.P))+sway; return o
def pole(a,b,r0,r1=None,n=8,k=5,bend=0,**kw):
    a=np.array(a,float); b=np.array(b,float); t=np.linspace(0,1,max(2,seg(k,2))); C=a+(b-a)*t[:,None]; L=np.linalg.norm(b-a)
    if bend: d=RNG.normal(0,1,3); d-=(b-a)*(d@(b-a))/L**2; d/=np.linalg.norm(d)+1e-9; C+=d*(np.sin(t*np.pi)*bend+np.sin(t*np.pi*2.3)*bend*.35)[:,None]
    r=r0+((r1 if r1 is not None else r0)-r0)*t; r=r*(1+.05*np.sin(t*9+rnd(0,6))); kw.setdefault('noise',.03); return tube(C,r,n,**kw)
def lathe(prof,n=20,ly='plaster',c=.5,sharp=35,urep=None,noise=0,squash=1.,arc=2*np.pi):
    p=np.array(prof,float); n=seg(n,6); d=np.diff(p,axis=0); ln=np.concatenate([[0],np.cumsum(np.linalg.norm(d,axis=1))]); nn=np.stack([d[:,1],-d[:,0]],1); nn/=np.linalg.norm(nn,axis=1,keepdims=True)+1e-9; pts=[];nor=[];l=[]; br=[]
    for i in range(len(p)):
        a=nn[i-1] if i>0 else nn[0]; b=nn[i] if i<len(nn) else nn[-1]
        if a@b>np.cos(np.radians(sharp)): m=a+b; m/=np.linalg.norm(m)+1e-9; pts.append(p[i]); nor.append(m); l.append(ln[i]); br.append(0)
        else: pts+=[p[i],p[i]]; nor+=[a,b]; l+=[ln[i]]*2; br+=[1,0]
    pts=np.array(pts);nor=np.array(nor); m=len(pts); th=np.linspace(0,arc,n+1); T=TILE[ly]; R=p[:,0].max(); ur=urep or max(1,round(2*np.pi*R/T)) ; w=RNG.normal(0,noise,(m,n+1)) if noise else 0
    P=np.stack([pts[:,0,None]*np.cos(th)*(1+w),np.broadcast_to(pts[:,1,None],(m,n+1)),pts[:,0,None]*np.sin(th)*(1+w)],-1); N=np.stack([nor[:,0,None]*np.cos(th),np.broadcast_to(nor[:,1,None],(m,n+1)),nor[:,0,None]*np.sin(th)],-1); uv=np.stack([np.broadcast_to(th/(2*np.pi)*ur,(m,n+1)),np.broadcast_to((np.array(l)/T)[:,None],(m,n+1))],-1)+RNG.uniform(0,1,2)
    F=[]
    for i in range(m-1):
        if br[i]: continue
        a=i*(n+1)+np.arange(n); F+=[np.stack([a,a+n+2,a+1],-1),np.stack([a,a+n+1,a+n+2],-1)]
    P=P.reshape(-1,3); F=np.concatenate(F); ok=np.linalg.norm(np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),axis=1)>1e-10; return M(P=P,N=N.reshape(-1,3),F=F[ok],UV=uv.reshape(-1,2),L=lay(ly),C=c)
def grid(P,ly='cloth',c=.5,uvs=None,two=True,off=.004,sway=None,mask=None,flip=False): # P (nu,nv,3)
    nu,nv,_=P.shape; du=np.gradient(P,axis=0); dv=np.gradient(P,axis=1); N=np.cross(du,dv); N/=np.linalg.norm(N,axis=2,keepdims=True)+1e-9; N=-N if flip else N; T=TILE[ly]
    if uvs is None:
        lu=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=0),axis=2).mean(1))])/T; lv=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(P,axis=1),axis=2).mean(0))])/T; uvs=np.stack(np.meshgrid(lu,lv,indexing='ij'),-1)
    i,j=np.mgrid[0:nu-1,0:nv-1]; ok=np.ones((nu-1,nv-1),bool) if mask is None else mask; a=(i*nv+j)[ok]; F=np.concatenate([np.stack([a,a+nv,a+nv+1],-1),np.stack([a,a+nv+1,a+1],-1)]); F=F[:,::-1] if flip else F
    sw=0 if sway is None else sway.reshape(-1); cc=c.reshape(-1,3) if np.ndim(c)==3 else c; m=M(P=(P+N*off*(.5 if two else 0)).reshape(-1,3),N=N.reshape(-1,3),F=F,UV=uvs.reshape(-1,2),L=lay(ly),C=cc,SW=sw)
    if not two: return prune(m)
    b=m.copy(); b.P=(P-N*off*.5).reshape(-1,3); b.N=-b.N; b.F=b.F[:,::-1]; return prune(join(m,b))
def prune(m):
    u,inv=np.unique(m.F,return_inverse=True); r=M(F=inv.reshape(-1,3),**{a:getattr(m,a)[u] for a in M.K}); return r
def ico(n):
    t=(1+5**.5)/2; P=np.array([[-1,t,0],[1,t,0],[-1,-t,0],[1,-t,0],[0,-1,t],[0,1,t],[0,-1,-t],[0,1,-t],[t,0,-1],[t,0,1],[-t,0,-1],[-t,0,1]],float); F=np.array([[0,11,5],[0,5,1],[0,1,7],[0,7,10],[0,10,11],[1,5,9],[5,11,4],[11,10,2],[10,7,6],[7,1,8],[3,9,4],[3,4,2],[3,2,6],[3,6,8],[3,8,9],[4,9,5],[2,4,11],[6,2,10],[8,6,7],[9,8,1]])
    for _ in range(n):
        P=list(P); mid={}; G=[]
        def m(a,b):
            k=(min(a,b),max(a,b))
            if k not in mid: mid[k]=len(P); P.append((P[a]+P[b])/2)
            return mid[k]
        for a,b,c in F: d,e,f=m(a,b),m(b,c),m(c,a); G+=[[a,d,f],[b,e,d],[c,f,e],[d,e,f]]
        F=np.array(G); P=np.array(P)
    return P/np.linalg.norm(P,axis=1,keepdims=True),F
def rock(sx,sy,sz,ly='concrete',c=(.52,.45,.38),n=2,cuts=7,rough=.05,deg=30): # angular field stone
    if Q<.6: n=max(1,n-1)
    P,F=ico(n)
    for k in range(cuts):
        d=RNG.normal(0,1,3); d/=np.linalg.norm(d); h=rnd(.62,.9); e=P@d; P=P-np.outer(np.maximum(e-h,0)*.94,d)
    P=P*(1+RNG.normal(0,rough,(len(P),1))*.6)*np.array([sx,sy,sz]); 
    if n>=2 and Q>.6: P2,F2,N,src=crease(P,F,deg)
    else: P2,F2=P,F; N=normals(P,F)
    return M(P=P2,N=N,F=F2,L=lay(ly),C=np.asarray(c)*rnd(.86,1.12),UV=boxuv(P2,N,ly,1))
def bake_ao(m,K=32,maxd=1.6,ground=True,floor=.28): # self occlusion; ground plane darkens the foot
    if not len(m.P): return m
    t=BVHTree.FromPolygons([Vector(p) for p in m.P],[tuple(int(i) for i in f) for f in m.F]); ga=2.399963; r=np.sqrt((np.arange(K)+.5)/K); f=np.arange(K)*ga; L=np.stack([r*np.cos(f),r*np.sin(f),np.sqrt(1-r*r)],1); A=np.ones(len(m.P))
    for i,(p,n) in enumerate(zip(m.P,m.N)):
        u=np.array([1.,0,0]) if abs(n[0])<.8 else np.array([0,1.,0]); u=np.cross(n,u); u/=np.linalg.norm(u)+1e-9; v=np.cross(n,u); D=L[:,:1]*u+L[:,1:2]*v+L[:,2:]*n; o=Vector(p+n*.006); s=0
        for d in D:
            h=t.ray_cast(o,Vector(d),maxd)
            if h[0] is not None: s+=(h[3]/maxd)**1.5*.6
            elif ground and d[1]<-1e-3 and p[1]/-d[1]<maxd: s+=.45+.55*min(1,(p[1]/-d[1])/maxd)
            else: s+=1
        A[i]=s/K
    m.AO=np.clip(m.AO*(floor+(1-floor)*A),0,1); return m
