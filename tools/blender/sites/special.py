# Round tower, dry-stone walls, aircraft wreck, tents, goat shelter, steelwork.
import numpy as np, os, sdf, shells, kit
from numba import njit, prange
from PIL import Image
from kit import *
import props
from props import WD, DK
D2R=np.pi/180; Hs=None
def stoneH():
    global Hs
    if Hs is None: a=np.asarray(Image.open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../public/assets/sites/stone_n.webp')).convert('L'),np.float32)/255; n=a.shape[1]; Hs=a[2*n:3*n]
    return Hs
def samp(u,v):
    H=stoneH(); n=len(H); u=np.mod(u,1)*n; v=np.mod(v,1)*n; i=u.astype(int); j=v.astype(int); a=u-i; b=v-j; g=lambda y,x: H[y%n,x%n]; return (g(j,i)*(1-a)+g(j,i+1)*a)*(1-b)+(g(j+1,i)*(1-a)+g(j+1,i+1)*a)*b
def upfix(m):
    if m.N[:,1].mean()<0: m.N=-m.N; m.F=m.F[:,::-1]
    return m
def drywall(pts,tops,t,gf,l,sd,caps=True,u0=0): # pts: polyline (n,2) dense; tops: height above ground
    pts=np.asarray(pts,float); d=np.linalg.norm(np.diff(pts,axis=0),axis=1); s=np.concatenate([[0],np.cumsum(d)]); L=s[-1]; r=(.105,.22,.55)[l]; n=max(3,int(L/r)); q=np.linspace(0,L,n+1); X=np.interp(q,s,pts[:,0]); Z=np.interp(q,s,pts[:,1]); H=np.interp(q,s,tops); T=np.stack([np.gradient(X),np.gradient(Z)],1); T/=np.linalg.norm(T,axis=1,keepdims=True); Nn=np.stack([T[:,1],-T[:,0]],1); g=gf(X,Z); H=np.maximum(H+.05*shells.fbm2(X*2.1,Z*2.1,sd),.12); w=sdf.sst
    k=int(1.25/r)+2; a=np.linspace(0,1,k); m=max(2,int(.5/r)+1); b=np.linspace(-1,1,m+2)[1:-1]; rows=[(1,y) for y in a]+[(None,c) for c in b[::-1]]+[(-1,y) for y in a[::-1]]; P=[];U=[]
    tw=t*.80/2.4
    for sd_,y in rows: # texture runs up the outer face, over the top and down the inside without a break
        u=q/2.4+u0
        if sd_ is None: off=y*t*.40; v=H/2.4+(1-y)/2*tw; P.append((X+Nn[:,0]*off,g+H+(samp(u,v)-.5)*.09,Z+Nn[:,1]*off))
        else: Y=-.28+(H+.28)*y; v=Y/2.4 if sd_>0 else (2*H-Y)/2.4+tw; h=samp(u,v); off=sd_*(t*.5*(1.08-.22*np.clip(Y/1.2,0,1))+(h-.55)*.085); P.append((X+Nn[:,0]*off,g+Y,Z+Nn[:,1]*off))
        U.append(np.stack([u,v],-1))
    P=np.stack([np.stack(p,-1) for p in P],1); U=np.stack(U,1); c=np.broadcast_to(np.array([.52,.50,.47]),P.shape).copy(); M_=grid(P,'stone',c,uvs=U,two=False,off=0)
    ctr=np.stack([X,g+H*.5,Z],-1)[:,None]; 
    if ((P-ctr).reshape(-1,3)*np.zeros(1)).sum()==0:
        N3=M_.N; pp=M_.P; near=np.repeat(ctr,P.shape[1],1).reshape(-1,3); near=near[np.unique(np.arange(len(near)))][:len(pp)] if len(near)==len(pp) else None
        if near is not None and ((pp-near)*N3).sum(1).mean()<0: M_.N=-M_.N; M_.F=M_.F[:,::-1]
    y=M_.P[:,1]-gf(M_.P[:,0],M_.P[:,2]); M_.AO=np.clip(.42+.58*np.clip(y/.7,0,1),0,1); M_.DU=np.clip(np.clip(1-y/.30,0,1)*.6+np.clip(M_.N[:,1]-.5,0,1)*.5,0,1); L_=[M_]
    if caps and l<2:
        kit.seed(sd+7); x=0; setq((1,.5,.3)[l])
        while x<L: 
            i=np.interp(x,q,np.arange(n+1)); j=int(min(i,n)); sz=rnd(.10,.20); p=np.array([X[j],g[j]+H[j],Z[j]]); o=rnd(-.13,.13)*t*2
            if rnd()<.86: L_.append(rock(sz*rnd(1,1.35),sz*rnd(.45,.8),sz*rnd(.8,1.1),'concrete',np.array([.50,.44,.37]),2 if l==0 and sz>.185 else 1,8,.05).ry(rnd(0,6)).rx(rnd(-.2,.2)).at(p[0]+Nn[j,0]*o,p[1]+sz*rnd(-.05,.25),p[2]+Nn[j,1]*o))
            x+=sz*rnd(1.1,1.9)
        for _ in range(int(L*(1.6 if l==0 else .7))): j=int(rnd(0,n)); sz=rnd(.05,.17); o=(rnd(.35,.95))*(1 if rnd()<.5 else -1); x_,z_=X[j]+Nn[j,0]*o,Z[j]+Nn[j,1]*o; L_.append(rock(sz,sz*.65,sz*.85,'concrete',np.array([.50,.43,.36]),1,7,.05).ry(rnd(0,6)).at(x_,float(gf(x_,z_))+sz*.18,z_).dust(.2))
        setq(1)
    return join(L_)
def ringpts(cx,cz,r,a0,a1,n=80): a=np.linspace(a0,a1,n)*D2R; r=np.broadcast_to(r,n) if np.ndim(r)==0 else np.asarray(r); return np.stack([cx+np.sin(a)*r,cz+np.cos(a)*r],1)
def stonebits(c,l): # every stone primitive of a chunk
    g=shells.Ground(c['ground']); out=[]; sd=len(c['id'])*17
    for i,p in enumerate(c['prims']):
        if p['k']=='arcWall': n=90; r=np.linspace(p['r0'],p['r1'],n); pr=np.array(p['prof'],float); out.append(drywall(ringpts(0,0,r,p['a0'],p['a1'],n),np.interp(np.linspace(0,1,n),pr[:,0],pr[:,1]),p['t'],g,l,sd+i*5))
        elif p['k']=='ringWall': gw=p['gw']/p['r']/D2R/2; a=np.linspace(p['gap']+gw,p['gap']+360-gw,120); out.append(drywall(ringpts(p['x'],p['z'],p['r'],a[0],a[-1],120),p['hs'][0]+p['hs'][1]*np.sin(a*D2R*3+p['x']),p['t'],g,l,sd+i*5))
        elif p['k']=='ring': 
            m=drywall(ringpts(p['x'],p['z'],p['r']-p['t']/2,0,360,70),np.full(70,p['h']),p['t'],g,l,sd+i,caps=False); out.append(m); r=p['r']-p['t']; y0=-6. if p.get('well') else .35; gy=float(g(p['x'],p['z'])); d=lathe([(0,gy+y0),(r+.05,gy+y0),(r+.05,gy+p['h']-.05)] if not p.get('well') else [(r+.03,gy+.6),(r+.02,gy-.5),(r+.02,gy+y0),(0,gy+y0)],20,'stone' if p.get('well') else 'dirt',(.4,.38,.36))
            if p.get('well'): d.AO=np.clip((d.P[:,1]-gy+1.6)/2.2,0.02,.7); d.F=d.F if (d.N*-d.P*np.array([1,0,1])).sum()>0 else d.F[:,::-1]; d.N=np.where(np.abs(d.N[:,1:2])>.9,[[0,1,0]],-np.abs(1)*np.stack([d.P[:,0],0*d.P[:,0],d.P[:,2]],1)/(np.hypot(d.P[:,0],d.P[:,2])[:,None]+1e-6)); fn=np.cross(d.P[d.F[:,1]]-d.P[d.F[:,0]],d.P[d.F[:,2]]-d.P[d.F[:,0]]); bad=(fn*d.N[d.F].mean(1)).sum(1)<0; d.F[bad]=d.F[bad][:,::-1]; 
            else: d=grid(np.stack([r*np.linspace(0,1,5)[:,None]*np.cos(np.linspace(0,6.2832,21))[None],np.full((5,21),gy+.40),r*np.linspace(0,1,5)[:,None]*np.sin(np.linspace(0,6.2832,21))[None]],-1),'dirt',two=False,off=0); d.AO*=.5; upfix(d); d.DU+=.8
            out.append(d.at(p['x'],0,p['z']))
        elif p['k']=='wall' and p.get('mat')=='stone': a,b=np.array(p['a']),np.array(p['b']); L=np.linalg.norm(b-a); q=np.linspace(0,1,60)[:,None]; pr=np.array(p.get('prof') or [[0,p['h']],[1,p['h']]],float); out.append(drywall(a+(b-a)*q,np.interp(q[:,0]*L,pr[:,0],pr[:,1]),p['t'],g,l,sd+i*5))
    return out
# ================= tower
@njit(cache=True,parallel=True)
def tower_k(D,o,h,ri,ro,pa,ph,doorA,dw,dh,wins,H,a0,a1,sy0,sy1,rw,n,sa0,sa1,py0,py1,disc,U):
    nx,ny,nz=D.shape; T=2.4; N=H.shape[0]; rm=(ri+ro)/2; ht=(ro-ri)/2
    for i in prange(nx):
        X=o[0]+i*h
        for q in range(nz):
            Z=o[2]+q*h; r=np.sqrt(X*X+Z*Z)+1e-6; a=np.arctan2(X,Z)/0.017453292; ap=a if a>=0 else a+360; top0=sdf.interp(pa,ph,ap); 
            for j in range(ny):
                Y=o[1]+j*h; u=(a/360*U+(0 if r>rm else .41))%1; v=(Y/T)%1; hh=H[int(v*N)%N,int(u*N)%N]; c=np.floor(ap/5.2+sdf.h3(int(np.floor(Y/.17)),1,1,3)); top=top0+(sdf.h3(int(c),2,3,5)-.5)*.20; top=np.floor(top/.17+.5)*.17+.03*sdf.n3(X*4,Y,Z*4,9)
                bat=.10*max(0.,1-Y/5); d=max(abs(r-rm-bat*.5*(1 if r>rm else 0))-ht-(hh-.55)*.085,(Y-top)*.9)+.012*sdf.n3(X*5,Y*5,Z*5,4)
                for w in range(-1,wins.shape[0]):
                    if w<0: wa=doorA; hw=dw/2; y0=-1.; y1=dh
                    else: wa=wins[w,0]; hw=.26; y0=wins[w,1]; y1=wins[w,2]
                    da=(a-wa+540)%360-180; t=da*.017453*rm; e=.05*sdf.n3(X*3,Y*3,Z*3,11+w); fl=1.0 if w<0 else 1+.55*max(0.,(rm-r)/ht)
                    if abs(da)<60: d=sdf.smax(d,-(max(abs(t)-hw*fl,max(y0-Y,Y-y1))+e),.04)
                D[i,j,q]=min(D[i,j,q],d)
                # spiral stair: solid mass under each tread
                s=(a-a0)/(a1-a0); s2=((a-360) if a1<a0 else a+360); s3=(s2-a0)/(a1-a0)
                for ss in (s,s3):
                    if -.02<=ss<=1.0:
                        k=np.floor(max(ss,0)*n); f=max(ss,0)*n-k; yt=sy0+(k+1)*(sy1-sy0)/n-.02*sdf.h3(int(k),4,4,4)+.012*sdf.n3(X*6,k,Z*6,3)-.025*(1-min(1.,abs(r-(ri-rw/2))/(rw/2))); arc=abs(a1-a0)*.017453*r; dd=max(Y-yt,max(r-ri-.1,ri-rw-r+.02*sdf.n3(X*5,Y*5,Z*5,8))); dd=max(dd,max(-ss,ss-1.0)*arc); D[i,j,q]=min(D[i,j,q],dd*.8)
                # platform
                sa=(ap-sa0)/(sa1-sa0); e=.10*sdf.n3(X*2.2,3.,Z*2.2,17)+.05*sdf.n3(X*6,3.,Z*6,18); dd=max(-sa,sa-1)*abs(sa1-sa0)*.017453*r; dd=max(dd,r-ri-.1); dd=min(dd+e,r-disc+e); dd=max(dd,max(py0+.02*sdf.n3(X*3,1.,Z*3,6)-Y,Y-py1-.012*sdf.n3(X*2,1.,Z*2,5))); D[i,j,q]=min(D[i,j,q],dd*.9)
def tower(c):
    pr={p['k']:p for p in c['prims']}; t=pr['tower']; sp=pr['spiral']; se=pr['sector']; g=shells.Ground(c['ground']); h=.062; st=shells.Vol((-3.8,-.4,-3.8),(3.8,8.6,3.8),'stone',5,h=h); P=np.array(t['prof'],float); w=np.array([[(a+180)%360-180,b,e] for a,b,e in t['wins']],float); U=8.; tower_k(st.D,st.o,st.h,t['ri'],t['ro'],P[:,0],P[:,1],float(t['door'][0]),t['door'][1],t['door'][2],w,stoneH().astype(np.float32),float(sp['a0']),float(sp['a1']),sp['y0'],sp['y1'],sp['rw'],sp['n'],float(se['a0']),float(se['a1']),se['y0'],se['y1'],se['disc'],U)
    sh=st.mesh((.115,.03,.008),K=40); out=[]
    for l,m in enumerate(sh):
        m.C=m.C*0+np.array([.52,.50,.46])*(1+.10*np.array([sdf.f3(p[0]*.5,p[1]*.5,p[2]*.5,3,3) for p in m.P]))[:,None]; r=np.hypot(m.P[:,0],m.P[:,2]); a=np.degrees(np.arctan2(m.P[:,0],m.P[:,2])); rm=(t['ri']+t['ro'])/2
        fc=m.P[m.F].mean(1); fnm=m.N[m.F].mean(1); rad_=np.abs(fnm[:,0]*fc[:,0]+fnm[:,2]*fc[:,2])/(np.hypot(fc[:,0],fc[:,2])+1e-6); side=(rad_>.55)&((np.abs(r[m.F]-rm)<.62).all(1)); uv=np.stack([a/360*U+np.where(r>rm,0,.41),m.P[:,1]/2.4],1); F=m.F
        s=M(F=np.arange(side.sum()*3).reshape(-1,3),**{k:getattr(m,k)[F[side].ravel()] for k in M.K}); s.UV=uv[F[side].ravel()]; u=s.UV[:,0].reshape(-1,3); ref=u[:,:1]; u=u-np.round((u-ref)/U)*U; s.UV[:,0]=u.ravel(); s.L[:]=lay('stone'); s=weld(s)
        o=prune(M(F=F[~side],**{k:getattr(m,k) for k in M.K})); fv=np.abs(o.N[o.F].mean(1)[:,1])<.5; o2=prune(M(F=o.F[fv],**{k:getattr(o,k) for k in M.K})); o2.L[:]=lay('stone',True); o2.C=o2.C*0+np.array([.52,.50,.46]); L0=o2; o=prune(M(F=o.F[~fv],**{k:getattr(o,k) for k in M.K})); o.L[:]=lay('concrete',True); o.C=o.C*0+np.array([.50,.445,.38]); o.DU=np.clip(np.clip(o.N[:,1]-.5,0,1)*.8,0,1); L=[s,o,L0]
        d=grid(np.stack([(r_:=np.linspace(0,1,7)[:,None]*(t['ri']+.1))*np.cos(th:=np.linspace(0,2*np.pi,29)[None]),.12+.02*np.sin(th*3)*r_/3,r_*np.sin(th)],-1),'dirt',two=False,off=0); upfix(d); d.L[:]=lay('dirt',True); d.DU[:]=.45; d.AO=.05+.95*sdf.ao(st.D,st.o,st.h,d.P+np.array([0,.05,0]),np.broadcast_to(np.array([0.,1,0]),d.P.shape).copy(),40,7.,np.zeros((st.D.shape[0],st.D.shape[2]),np.float32)); L.append(d)
        kit.seed(4); setq((1,.5,.3)[l]); 
        for i in range((60,26,0)[l]): a_=rnd(0,6.28); q=rnd(3.75,5.6)+abs(RNG_()*.6); s_=rnd(.06,.26)*(1.2-.12*q); x,z=np.sin(a_)*q,np.cos(a_)*q; 
        kit.seed(4)
        for i in range((60,26,0)[l]):
            a_=rnd(0,6.28); q=rnd(3.75,6.2); s_=rnd(.07,.24); x,z=np.sin(a_)*q,np.cos(a_)*q
            if abs((np.degrees(a_)-90+180)%360-180)<14: continue
            L.append(rock(s_,s_*.62,s_*.85,'concrete',np.array([.50,.44,.37]),2 if l==0 else 1,8,.05).ry(rnd(0,6)).at(x,float(g(x,z))+s_*.2,z).dust(.2))
        kit.seed(9); tp=np.array(t['prof'],float)
        for a_ in np.arange(0,360,(5.5,11,400)[l]): 
            if rnd()<.25: continue
            p=np.radians(a_+rnd(-2,2)); s_=rnd(.10,.21); q=rnd(2.9,3.35); L.append(rock(s_*1.25,s_*.65,s_,'concrete',np.array([.50,.445,.38]),2 if l==0 and s_>.16 else 1,8,.05).ry(rnd(0,6)).at(np.sin(p)*q,np.interp(a_,tp[:,0],tp[:,1])+.02,np.cos(p)*q))
        for a_ in(330,20,100,150): p=np.radians(a_); L.append(pole((np.sin(p)*2.7,5.0+rnd(-.1,.1),np.cos(p)*2.7),(np.sin(p)*rnd(.7,1.4),5.06,np.cos(p)*rnd(.7,1.4)),.07,.06,n=8,k=4,bend=.02,c=WD*.7))
        setq(1); out.append(L)
    return out,st
def RNG_(): return kit.RNG.normal()
def weld(m):
    k=np.round(np.concatenate([m.P*2000,m.UV*4000],1)).astype(np.int64); _,i,inv=np.unique(k,axis=0,return_index=True,return_inverse=True); return M(F=inv.ravel()[m.F],**{a:getattr(m,a)[i] for a in M.K})
# ================= sheet metal surfaces with torn edges
def clipgrid(U,V,f): # triangulated (u,v) lattice clipped to f>0; returns uv points, faces, f at points
    nu,nv=U.shape; pts=np.stack([U.ravel(),V.ravel(),f.ravel()],1); i,j=np.mgrid[0:nu-1,0:nv-1]; a=(i*nv+j).ravel(); T=np.concatenate([np.stack([a,a+nv,a+nv+1],-1),np.stack([a,a+nv+1,a+1],-1)]); s=pts[:,2]>0; c=s[T].sum(1); F=[T[c==3]]; P=[pts]; n=len(pts); cache={}
    ex=[]
    def cut(p,q):
        nonlocal n
        k=(min(p,q),max(p,q))
        if k not in cache: t=pts[p,2]/(pts[p,2]-pts[q,2]); ex.append(pts[p]+(pts[q]-pts[p])*t); cache[k]=n; n+=1
        return cache[k]
    G=[]
    for t in T[(c==1)|(c==2)]:
        k=s[t]; r=[x for x in range(3)]
        if k.sum()==1: a=int(np.argmax(k)); x,y,z=t[a],t[(a+1)%3],t[(a+2)%3]; G.append((x,cut(x,y),cut(z,x)))
        else: a=int(np.argmin(k)); x,y,z=t[a],t[(a+1)%3],t[(a+2)%3]; p,q=cut(x,y),cut(z,x); G+=[(p,y,z),(p,z,q)]
    P=np.concatenate([pts,np.array(ex).reshape(-1,3)]); F=np.concatenate(F+[np.array(G,int).reshape(-1,3)]); u,inv=np.unique(F,return_inverse=True); return P[u,0],P[u,1],P[u,2],inv.reshape(-1,3)
def skin(U,V,f,fn,uvf,c,ly='alu',th=.006):
    u,v,ff,F=clipgrid(U,V,f); P=fn(u,v,ff); e=1e-3; du=fn(u+e,v,ff)-fn(u-e,v,ff); dv=fn(u,v+e,ff)-fn(u,v-e,ff); N=np.cross(du,dv); N/=np.linalg.norm(N,axis=1,keepdims=True)+1e-12; m=M(P=P,N=N,F=F,UV=uvf(u,v),L=lay(ly),C=c); fnn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]])
    if (fnn*N[F[:,0]]).sum()<0: m.F=m.F[:,::-1]
    b=m.copy(); b.P-=N*th; b.N=-N; b.F=b.F[:,::-1]; b.C=b.C*np.array([.80,.86,.80]); b.L[:]=lay('alu'); return m,b
def fuselage(p,l,g):
    x0,x1,R,cy=p['x0'],p['x1'],p['R'],p['cy']; nose=p.get('nose'); sd=p['seed']; kit.seed(sd); setq((1,.5,.25)[l])
    if nose: x0=-7.35
    def rad(x):
        if nose: a=np.clip(-3.4-x,0,None); return R*np.sqrt(np.clip(1-(a/4.0)**2.3,0.0004,1))
        a=np.clip(x-2.6,0,None); return R*np.maximum(.16,1-.115*a**1.12)
    def cyf(x): return cy+(np.clip(x-2.6,0,None)*.13 if not nose else -.05*np.clip(-3.4-x,0,None)**1.3)
    n3=lambda a,b,c,s: np.array([sdf.n3(float(i),float(j),float(c),s) for i,j in zip(np.ravel(a),np.ravel(b))]).reshape(np.shape(a))
    def field(x,t): # >0 where skin remains; metres
        y=cyf(x)+rad(x)*np.sin(t); side=np.where(np.cos(t)>0,1,-1); f=np.full(np.shape(x),2.); 
        for h in p['holes']:
            if h['side']==0: d=np.maximum(np.abs(x-(h['x0']+h['x1'])/2)-(h['x1']-h['x0'])/2,np.abs(t-np.pi/2)*R-1.05); d=d+.30*n3(x*1.6,t*2.6,1,sd)+.14*n3(x*5,t*7,2,sd)
            else: d=np.where(side==h['side'],np.maximum(np.abs(x-(h['x0']+h['x1'])/2)-(h['x1']-h['x0'])/2,np.maximum(h['y0']-y,y-h['y1'])),9); win=h['y1']-h['y0']<1.3; d=d+(.05 if win else .13)*n3(x*3,t*4,3,sd)+(.02 if win else .05)*n3(x*8,t*11,3,sd)
            f=np.minimum(f,d)
        rg=.62*n3(x*0+1,t*1.5,4,sd)+.34*n3(x*0+2,t*4.3,5,sd)+.13*n3(x*2,t*11,6,sd)
        if p['ragged'][0]: f=np.minimum(f,x-x0-.55+rg)
        if p['ragged'][1]: f=np.minimum(f,x1-x-.55+rg)
        tn=n3(x*.7,t*1.7,7,sd)*.8+n3(x*2.3,t*5,8,sd)*.4; f=np.minimum(f,(.62-tn)*.9+(np.abs(y-1.2)<.0)*9)
        if nose: # windscreen
            for zc,w in((.38,.30),(-.38,.30),(.98,.22),(-.98,.22)): f=np.minimum(f,np.maximum(np.abs(x+5.45+.35*abs(zc)-.25)-.26,np.maximum(np.abs((t-np.pi/2)*rad(x)+zc)-w,-9.)) if True else f)
        return f
    nx=int((x1-x0)/(.135,.28,.6)[l]); nt=(84,40,20)[l]; U,V=np.meshgrid(np.linspace(x0,x1,nx),np.linspace(-.85,np.pi+.85,nt),indexing='ij'); f=field(U,V)
    def fn(u,v,ff):
        r=rad(u)+.005*np.sin(u*2*np.pi)**2*np.sin(v*14)**2; r=r-.12*np.maximum(0,n3(u*.55,v*1.2,11,sd))**1.2-.02*n3(u*2,v*4,12,sd); r=r+.16*np.exp(-np.maximum(ff,0)/.10)*(n3(u*2.2,v*5,13,sd)*.8+.25); return np.stack([u,cyf(u)+r*np.sin(v),r*np.cos(v)],-1)
    m,b=skin(U,V,f,fn,lambda u,v: np.stack([u/2.0,v/(2*np.pi)*28/5],1),(.47,.46,.44)); L=[m,b]
    # frames and stringers stay where the skin has gone
    if l<2:
        ts=np.linspace(-.8,np.pi+.8,(64,26)[l]); 
        for x in np.arange(np.ceil(x0*2)/2,x1+.01,.5):
            if nose and x<-6.6: continue
            keep=field(np.full(len(ts),x),ts)>-rnd(.15,.75); r=rad(np.array(x))-.012; q=[]
            for k in range(len(ts)-1):
                if not(keep[k] and keep[k+1]): continue
                a,b_=ts[k],ts[k+1]; q.append((a,b_))
            if not q: continue
            A=np.array(q); n=len(A); pr=[(0,-.011),(0,.011),(-.075,.011),(-.075,-.011)]; P=[];N=[];F=[]
            for a,b_ in A:
                for e in range(4 if l==0 else 1): 
                    e=e if l==0 else 2
                    (r0,x_0),(r1,x_1)=pr[e],pr[(e+1)%4]; i=len(P); nr,nxx=[(0,0),(0,1),(-1,0),(0,-1)][e]
                    for t,(rr,xx) in((a,(r0,x_0)),(a,(r1,x_1)),(b_,(r1,x_1)),(b_,(r0,x_0))): P.append((x+xx,cyf(np.array(x))+(r+rr)*np.sin(t),(r+rr)*np.cos(t))); N.append((nxx,nr*np.sin(t),nr*np.cos(t)))
                    F+=[(i,i+1,i+2),(i,i+2,i+3)] if e!=0 else []
            if P:
                P=np.array(P,float);N=np.array(N,float);F=np.array(F); fnn=np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]); bad=(fnn*N[F[:,0]]).sum(1)<0; F[bad]=F[bad][:,::-1]; L.append(M(P=P,N=N,F=F,UV=np.stack([P[:,0],P[:,1]+P[:,2]],1),L=lay('metal'),C=(.44,.46,.38)))
        xs=np.linspace(x0+(.9 if nose else 0),x1,int((x1-x0)/.5)+1)
        for k in range(28):
            t=k/28*2*np.pi; t=t if t<np.pi+.9 else t-2*np.pi
            if t<-.8: continue
            keep=field(xs,np.full(len(xs),t))>-rnd(.05,.5); i=0
            while i<len(xs):
                if not keep[i]: i+=1; continue
                j=i
                while j+1<len(xs) and keep[j+1]: j+=1
                if j>i: xx=xs[i:j+1]; r=rad(xx)-.03; bend=np.zeros(len(xx)); L.append(tube(np.stack([xx,cyf(xx)+r*np.sin(t),r*np.cos(t)],1),.014,4,'metal',(.44,.46,.38),cap=False))
                i=j+1
    o=join(L); gy=g(o.P[:,0],o.P[:,2]); o.DU=np.clip(np.clip(.55-(o.P[:,1]-.1),0,.6)*.8+(o.N[:,1]>.75)*.22,0,1); setq(1); return o
def loft(st,th,l,holes=(),c=(.47,.46,.44),sd=0): # wing-like surface: st rows (span s, chord, le_x, y, twist); returns surface in (x chord, y up, z span)
    st=np.array(st,float); k=(26,14,8)[l]; a=np.linspace(0,2*np.pi,2*k+1); xc=.5*(1+np.cos(a)); yt=5*th*(.2969*np.sqrt(xc)-.126*xc-.3516*xc**2+.2843*xc**3-.1036*xc**4)*np.where(a<np.pi,1,-1); n=(int((st[-1,0]-st[0,0])/(.16,.4,1.2)[l])+2); S,A=np.meshgrid(np.linspace(st[0,0],st[-1,0],n),a,indexing='ij'); f=np.full(S.shape,9.)
    n3=lambda a,b,c,s: np.array([sdf.n3(float(i),float(j),float(c),s) for i,j in zip(np.ravel(a),np.ravel(b))]).reshape(np.shape(a))
    X_=np.interp(A.ravel(),a,xc).reshape(A.shape); up=np.where(A<np.pi,1,-1)
    for h in holes: d=np.maximum(np.abs(S-h[0])-h[1],np.abs(X_-h[2])*2.2-h[3])+np.where(up==h[4],0,9); f=np.minimum(f,d+.22*n3(S*2,X_*4,1,sd)+.08*n3(S*6,X_*11,2,sd))
    f=np.minimum(f,S-st[0,0]-.35+.45*n3(S*0+3,X_*5+up,3,sd))
    def fn(s,q,ff): x=np.interp(q,a,xc); y=np.interp(q,a,yt); ch=np.interp(s,st[:,0],st[:,1]); le=np.interp(s,st[:,0],st[:,2]); y0=np.interp(s,st[:,0],st[:,3]); d=.03*n3(s*1.3,q*1.5,5,sd)+.06*np.exp(-np.maximum(ff,0)/.08)*n3(s*3,q*4,6,sd); return np.stack([le+x*ch,y0+y*ch+d,s],-1)
    m,b=skin(S,A,f,fn,lambda s,q: np.stack([s/2,np.interp(q,a,xc)*np.interp(s,st[:,0],st[:,1])/2],1),c); L=[m,b]
    if l<2:
        for s in np.arange(st[0,0]-.0,st[-1,0]-.2,.5):
            q=np.linspace(.02,.98,12 if l==0 else 6); P0=fn(np.full(len(q),s),np.arccos(2*q-1),np.full(len(q),9.)); P1=fn(np.full(len(q),s),2*np.pi-np.arccos(2*q-1),np.full(len(q),9.)); G=np.stack([P0*[1,1,1]-[0,.012,0],P1+[0,.012,0]],1); L.append(grid(G,'metal',(.42,.44,.36),off=.01))
        for q in(.28,.68): ss=np.linspace(st[0,0]-.35,st[-1,0]-.1,10); P0=fn(ss,np.full(10,np.arccos(2*q-1)),np.full(10,9.)); P1=fn(ss,np.full(10,2*np.pi-np.arccos(2*q-1)),np.full(10,9.)); L.append(grid(np.stack([P0-[0,.01,0],P1+[0,.01,0]],1),'metal',(.42,.44,.36),off=.03))
    return join(L)
def drift(p,c,l,g,inside=True): # sand inside the hull and piled against it outside
    st=(.22,.5,1.4)[l]; x=np.linspace(p['x0'],p['x1'],int((p['x1']-p['x0'])/st)+2); R=p['R']; out=[]
    z=np.linspace(-R,R,(15,9,5)[l]); X,Z=np.meshgrid(x,z,indexing='ij'); q=shells.fbm2(X*.6,Z*.6,7); e=np.abs(Z)/R; end=np.clip(np.minimum(X-p['x0'],p['x1']-X)/.8,0,1); y=np.where(end<1,g(X,Z)*(1-end)+p['y']*end,p['y'])+(.24*np.clip(e-.55,0,1)**1.2*2*(1+q)+.05*q)*end-.10*(1-end); m=upfix(grid(np.stack([X,y,Z],-1),'dirt',two=False,off=0)); m.L[:]=lay('dirt',True); m.DU[:]=1; m.MA=np.clip(1-np.minimum(m.P[:,0]-p['x0'],p['x1']-m.P[:,0])/.35,0,1); o=np.clip(np.minimum(m.P[:,0]-p['x0'],p['x1']-m.P[:,0])/3.2,0,1); m.AO=1-.72*o; out.append(m)
    for s in(-1,1):
        t=np.linspace(0,1,(10,6,4)[l]); X,T=np.meshgrid(x,t,indexing='ij'); q=shells.fbm2(X*.45,X*0+s*5,9); w=.7+1.0*np.clip(.5+q,0,1); h=.55*np.clip(.35+.9*q,.06,1.1)*np.clip(np.minimum(X-p['x0'],p['x1']-X)/.9,0,1); Z=s*(1.60+T*w); y=g(X,Z)+h*(1-T)**2-.06*T; m=upfix(grid(np.stack([X,y,Z],-1),'dirt',two=False,off=0)); m.L[:]=lay('dirt',True); m.DU[:]=1; m.AO=.6+.4*np.clip((np.abs(m.P[:,2])-1.6)/.6,0,1); m.MA=edgefade(m,g,.10); out.append(m)
    return out
def edgefade(m,g,h): return np.clip(1-(m.P[:,1]-g(m.P[:,0],m.P[:,2]))/h,0,1)
def hull(c):
    g=shells.Ground(c['ground']); out=[]; pr={p['k']:p for p in c['prims']}
    for l in range(3):
        L=[fuselage(pr['fuselage'],l,g)]+drift(pr['drift'],c,l,g); f=L[0]; o=np.clip(np.minimum(f.P[:,0]-pr['drift']['x0'],pr['drift']['x1']-f.P[:,0])/2.5,0,1); inn=np.hypot(f.P[:,2],f.P[:,1]-1.18)<0; ny=(f.N*np.stack([f.P[:,0]*0,f.P[:,1]-1.18,f.P[:,2]],1)).sum(1)<0; f.AO=np.where(ny,1-.66*o,.55+.45*np.clip(f.P[:,1]/1.2,0,1))
        if 'fin' in pr:
            p=pr['fin']; m=loft([(0,3.0,0,0,0),(1.4,2.3,.55,0,0),(2.9,1.3,1.25,0,0)],.11,l,[(1.6,.5,.6,.5,1)],sd=4); m=m.xf(np.array([[1,0,0],[0,0,1],[0,-1,0.]])).at(p['x0'],p['y0']-.75,0); L.append(m)
            t=loft([(0,2.0,0,0,0),(1.6,1.5,.35,.0,0),(3.0,.9,.75,-.05,0)],.10,l,[(2.1,.45,.5,.5,1)],sd=8); L.append(t.at(7.2,2.35,.35)); t2=loft([(0,2.0,0,0,0),(.9,1.7,.2,0,0)],.10,l,sd=9); L.append(t2.xf(np.array([[1,0,0],[0,-1,0],[0,0,-1.]])).at(7.2,2.35,-.35))
        for bx in(pr['fuselage'],):
            if bx.get('nose'):
                m=lathe([(0,-.02),(1.45,-.02),(1.45,.02),(0,.02)],22,'metal',(.40,.42,.35)); m=m.xf(rot(np.pi/2,'z')).at(-5.35,1.12,0); m.AO*=.4; L.append(m); kit.seed(5); L+=[box(.5,.9,.45,.03,'metal',(.36,.37,.34),at=(-4.95,.6,z)) for z in(-.8,)]+[pole((-4.6+rnd(-.1,.1),1.9+rnd(0,.8),z),(-3.6,rnd(1.5,2.2),z*1.1),.008,n=4,k=5,ly='cloth',c=(.1,.09,.09),bend=.2) for z in(-1.0,-.6,.8,1.1,.3)]
        out.append(L)
    return out,None
def wing(c):
    g=shells.Ground(c['ground']); p=[q for q in c['prims'] if q['k']=='wing'][0]; out=[]
    for l in range(3):
        m=loft([(0,3.3,-1.65,0,0),(6,2.7,-1.35,.10,0),(11,2.0,-.95,.18,0),(12.3,1.3,-.5,.2,0),(12.7,.5,0,.2,0)],.15,l,[(1.4,.7,.35,.7,1),(5.2,.8,.7,.6,1),(9.6,.5,.4,.5,1)],sd=3); R=rot(p['tilt'],'z')@rot(np.pi/2,'y'); m=m.at(0,0,-6.2).xf(R); m=m.xf(rot(p['yaw'],'y')).at(p['x'],p['y']-.12,p['z']); m.DU=np.clip(.35-(m.P[:,1]-g(m.P[:,0],m.P[:,2])),0,.35)*2.4+(m.N[:,1]>.6)*np.clip(shells.fbm2(m.P[:,0]*.8,m.P[:,2]*.8,4)*.9+.25,0,.6)
        u=np.linspace(-7.5,7.0,(44,18,7)[l]); v=np.linspace(-1,1,(17,9,5)[l]); X,Z=np.meshgrid(u,v,indexing='ij'); q=shells.fbm2(X*.45,Z*1.2,21); y=.52*np.clip(1-np.abs(Z),0,1)**1.3*np.clip(.5+1.1*q,.05,1.2)*np.clip(1-(X/7.6)**4,0,1); c_,s_=np.cos(p['yaw']),np.sin(p['yaw']); wz=Z*2.5+.4*q; wx=X; PX=p['x']+wx*c_+wz*s_; PZ=p['z']-wx*s_+wz*c_; d=upfix(grid(np.stack([PX,g(PX,PZ)+y-.05*np.abs(Z)**3,PZ],-1),'dirt',two=False,off=0)); d.L[:]=lay('dirt',True); d.DU[:]=1; d.MA=edgefade(d,g,.09); out.append([m,d])
    extra(c,out,None); return out,None
# ================= tents
def tent(c):
    p=[q for q in c['prims'] if q['k']=='tent'][0]; g=shells.Ground(c['ground']); w,d,h=p['w'],p['d'],p['h']; sd=int(abs(p['seed'])*10)+3; out=[]
    N,K=61,41; x=np.linspace(-w/2-.35,w/2+.35,N); z=np.linspace(-d/2-.35,d/2+.25,K); X,Z=np.meshgrid(x,z,indexing='ij'); Y=np.full(X.shape,h*.7); fix=np.zeros(X.shape,bool); fx=lambda xx,zz: (int(np.argmin(np.abs(x-xx))),int(np.argmin(np.abs(z-zz))))
    def pin(i,j,y): Y[i,j]=y; fix[i,j]=True
    for i in range(N): pin(i,0,.10+.10*np.sin(i*.9)**2)
    for j in range(K):
        t=np.clip((z[j]-(d/2-1.2))/1.2,0,1)
        for i in(0,N-1): pin(i,j,.12+.10*np.sin(j*.8)**2+t*t*1.15)
    poles=[(-w/4,0,h),(w/4,0,h)]; fr=[(-w/2-.1,1.28),(-w/6,1.52),(w/6,1.50),(w/2+.1,1.25)]
    ip=[fx(a,b)[0] for a,b,_ in poles]; j0=fx(0,0)[1]
    for i in range(N): # ridge band over the pole tops, dropping toward both ends
        xx=x[i]; ri=h-.10*np.sin(np.clip((xx+w/4)/(w/2),0,1)*np.pi) if abs(xx)<=w/4 else h-(h-.75)*((abs(xx)-w/4)/(w/4+.35))**1.15
        if ip[0]-1<=i<=ip[1]+1 or i%6==0: pin(i,j0,ri); pin(i,j0+1,ri-.015); pin(i,j0-1,ri-.015)
    for (a,ya),(b,yb) in zip(fr[:-1],fr[1:]):
        i0,j=fx(a,d/2+.1); i1,_=fx(b,d/2+.1)
        for i in range(i0,i1+1): t=(i-i0)/max(1,i1-i0); yy=ya+(yb-ya)*t-.20*4*t*(1-t)*abs(b-a)/2.1; pin(i,j,yy)
    for a,y in fr:
        i,j=fx(a,d/2+.1); pin(i,min(K-1,j+1),y-.10)
    for it in range(1500):
        Yn=Y.copy(); Yn[1:-1,1:-1]=(Y[2:,1:-1]+Y[:-2,1:-1]+Y[1:-1,2:]+Y[1:-1,:-2])/4-.0006; Yn[1:-1,-1]=Y[1:-1,-2]-.07-.03*np.sin(np.arange(N-2)*1.1); Y=np.where(fix,Y,Yn)
    q=shells.fbm2(X*2.4,Z*.9,sd); wr=.018*np.sin(X*13+4*q+Z*2)*np.clip(1-np.abs(Y-h*.6),0,1)+.02*q; Y2=Y+np.where(fix,0,wr); gy=g(X,Z); Y2=np.maximum(Y2+gy,gy+.015); cols=np.array([(.155,.135,.12),(.17,.135,.105),(.13,.12,.11)][sd%3]); st=np.floor((Z+d)/.42+.02*np.sin(X*5)); cc=cols*(1+.22*(np.mod(st*7,5)/5-.5)+.12*q)[...,None]; cc=np.where((np.mod(st,6)==2)[...,None],cc*np.array([2.0,1.8,1.55]),cc)
    mk=np.ones((N-1,K-1),bool)
    if p.get('torn'): tt=((X-.9)/.75)**2+((Z-.2)/.5)**2+.7*q; mk=~(tt[:-1,:-1]<1)&~(tt[1:,1:]<1)
    sw=.10*np.clip((Z+d*.2)/d,0,1)*np.clip(np.abs(Y-h),0,.5)*2
    for l in range(3):
        s=(1,2,5)[l]; I=np.r_[0:N:s]; J=np.r_[0:K:s]; mm=None if l else mk; m=grid(np.stack([X,Y2,Z],-1)[np.ix_(I,J)],'cloth',cc[np.ix_(I,J)],sway=sw[np.ix_(I,J)],mask=mm,flip=True,off=.012); nin=m.N[:,1]<0; m.AO=np.where(nin,.34+.25*np.clip((m.P[:,2])/d*2,0,1),1.); m.DU=np.where(nin,0,np.clip(.35-(m.P[:,1]-g(m.P[:,0],m.P[:,2])),0,.35)*1.6+.08); L=[m]; kit.seed(sd); setq((1,.6,.3)[l])
        for a,b,y in poles: L.append(pole((a,-.2,b),(a+rnd(-.03,.03),y+.10,b),.045,.035,n=8,k=4,bend=.02,c=WD*.75))
        for a,y in fr:
            L.append(pole((a,-.2,d/2+.12),(a,y+.06,d/2+.10),.03,.025,n=7,k=3,bend=.02,c=WD*.75)); L.append(pole((a,y,d/2+.12),(a*1.12,.04,d/2+1.55),.007,n=4,k=2,ly='reed',c=(.42,.36,.28))); L.append(pole((a*1.12,-.1,d/2+1.55),(a*1.12+.02,.22,d/2+1.68),.018,.02,n=5,k=2,c=WD*.7))
        for s_ in(-1,1):
            for zz in(-d/2,0): L.append(pole((s_*(w/2+.2),.55 if zz>-.1 else .3,zz),(s_*(w/2+1.3),.03,zz-.1),.007,n=4,k=2,ly='reed',c=(.42,.36,.28)))
        for i in range((14,7,0)[l]): a=rnd(-w/2-.3,w/2+.3); s_=rnd(.08,.15); L.append(rock(s_,s_*.6,s_*.8,'concrete',np.array([.50,.43,.36]),1,7,.05).at(a,float(g(a,-d/2-.35))+.06,-d/2-.38+rnd(-.06,.06)))
        setq(1); out.append(L)
    return out,None
def shelter(c):
    p=[q for q in c['prims'] if q['k']=='shelter'][0]; g=shells.Ground(c['ground']); out=[]; x0,x1,z0,z1,h=p['x0'],p['x1'],p['z0'],p['z1'],p['h']
    for l in range(3):
        setq((1,.55,.3)[l]); kit.seed(21); L=[]; f=(1,.6,.3)[l]
        for x in(-2.8,0,2.8):
            for z in(-1.85,1.85): L.append(pole((x,-.3,z),(x+rnd(-.06,.06),h-.05,z),.062,.05,n=9,k=5,bend=.05,c=WD*.9))
        for z in(-1.85,1.85): L.append(pole((-3.2,h-.03,z),(3.2,h+.03,z),.055,.045,n=8,k=6,bend=.05,c=WD*.85))
        for i in range(int(16)): x=-3.0+i*.4; L.append(pole((x,h+.04,-2.25),(x+rnd(-.15,.15),h+.02,2.25),.03,.02,n=6,k=5,bend=.05,c=WD*rnd(.6,1.1)))
        for i in range(int(95*f)): x=rnd(-3.1,2.4); z=rnd(-2.2,1.7); a=rnd(-.5,.5); ln=rnd(.7,1.6); L.append(pole((x,h+.08+rnd(0,.10),z),(x+ln*np.cos(a),h+.09+rnd(0,.13),z+ln*np.sin(a)),rnd(.008,.018)/max(f,.5),.004,n=4,k=4,bend=.06,c=WD*rnd(.55,1.15)))
        for i in range(int(16*f)): L.append(props.frond(rnd(1.4,2.0),np.array([.50,.40,.25])*rnd(.7,1.1),.12,int(22*max(kit.Q,.35)),.03 if l==0 else .08,.30,1).at(-1,0,0).xf(np.array([[1,0,0],[0,.22,0],[0,0,1.]])).ry(rnd(0,6)).at(rnd(-2.2,2.2),h+.20,rnd(-1.4,1.4)))
        for a,b in(((-2.9,-1.95),(2.9,-1.95)),((-2.9,-1.95),(-2.9,1.8)),((2.9,-1.95),(2.9,.2))):
            a=np.array(a);b=np.array(b); Ln=np.linalg.norm(b-a); u=(b-a)/Ln
            for y in(.35,.95,1.55): L.append(pole((a[0],y,a[1]),(b[0],y+rnd(-.05,.05),b[1]),.028,.02,n=6,k=5,bend=.04,c=WD*.8))
            for i in range(int(Ln/.075*f)): s=rnd(0,Ln); q=a+u*s; L.append(pole((q[0]+rnd(-.05,.05),-.05,q[1]+rnd(-.05,.05)),(q[0]+rnd(-.16,.16),rnd(1.3,1.95),q[1]+rnd(-.08,.08)),rnd(.009,.02)/max(f,.6),.005,n=4,k=4,bend=.06,c=WD*rnd(.55,1.15)))
        m=join(L); i_=(np.abs(m.P[:,0])<2.75)&(np.abs(m.P[:,2])<1.8); m.AO=np.where(i_&(m.P[:,1]<h+.05),.5,.92); setq(1); out.append([m])
    return out,None
# ================= steelwork and per-chunk additions
RS=np.array([.44,.36,.31])
def steelstair(s,l): # local: rises along +z from origin
    n=int(round((s['y1']-s['y0'])/.205)); w=s['w']; R=s['run']; H=s['y1']-s['y0']; L=[]; a=np.arctan2(H,R); ln=np.hypot(H,R)
    for sd in(-1,1): L.append(box(.05,.20,ln+.1,.006,'metal',RS,at=(0,0,0),grain=2).rx(-a).at(sd*(w/2+.0),H/2-.07,R/2))
    for i in range(n): L.append(box(w-.04,.03,R/n+.03,.004,'metal',RS*rnd(.8,1.15),at=(0,(i+1)*H/n-.018,(i+.5)*R/n),grain=0)); L.append(box(w-.05,H/n-.03,.008,.002,'metal',RS*.75,at=(0,(i+.5)*H/n,i*R/n+.01),grain=0))
    for sd in(-1,1): # cladding under the stringer
        N=(26,10,4)[l]; t=np.linspace(0,1,N); X=np.full((N,2),sd*(w/2-.025)); Z=np.stack([t*R]*2,1); Yb=np.stack([np.full(N,-.25),np.maximum(t*H-.12,-.2)],1); X=X+.010*np.sin(Z/.076*2*np.pi)*(l==0); L.append(grid(np.stack([X,Yb,Z],-1),'metal',RS*.92,off=.004,uvs=np.stack([Z,Yb],-1)))
        for i in range(0,n+1,4): L.append(tube([(sd*w/2,i*H/n,i*R/n),(sd*w/2,i*H/n+.95,i*R/n)],.018,6,'metal',RS*1.1))
        L.append(tube([(sd*w/2,.95,0),(sd*w/2,H+.95,R)],.021,7,'metal',RS*1.1)); L.append(tube([(sd*w/2,.5,0),(sd*w/2,H+.5,R)],.014,6,'metal',RS*1.1))
    L.append(box(w-.05,H-.1,.01,.002,'metal',RS*.85,at=(0,H/2-.1,R-.01))); return join(L).ry(s['yaw']).at(s['x'],s['y0'],s['z'])
def rail(a,b,y,l,h=.98):
    a=np.array(a,float);b=np.array(b,float); L=[tube([(a[0],y+k,a[1]),(b[0],y+k,b[1])],.02 if k>.6 else .013,6,'metal',RS*1.1) for k in(h,h*.52)]; n=max(1,int(np.linalg.norm(b-a)/1.1)); return L+[tube([(*(q:=a+(b-a)*i/n)[:1],y,q[1]),(q[0],y+h,q[1])],.018,6,'metal',RS*1.1) for i in range(n+1)]
def steel(c,l):
    L=[]; g=shells.Ground(c['ground'])
    for p in c['prims']:
        k=p['k']
        if k=='steps' and p.get('mat')=='metal': L.append(steelstair(p,l))
        elif k=='landingSteel': cx,cz=(p['x0']+p['x1'])/2,(p['z0']+p['z1'])/2; L.append(box(p['x1']-p['x0'],.045,p['z1']-p['z0'],.004,'metal',RS,at=(cx,p['y']-.024,cz))); L+= [box(.07,p['y']+.2,.07,.005,'metal',RS,at=(x,p['y']/2-.12,z)) for x in(p['x1']-.06,) for z in(p['z0']+.08,p['z1']-.08)]+rail((p['x1']-.02,p['z0']),(p['x1']-.02,p['z1']),p['y'],l)
        elif k=='stand':
            x0,x1,z0,z1,y=p['x0'],p['x1'],p['z0'],p['z1'],p['y1']; 
            for x in(x0,x1):
                for z in(z0,z1): L+=[box(.12,y+.3,.012,.003,'metal',RS,at=(x,y/2-.15,z+np.sign(z)*.055)),box(.012,y+.3,.12,.003,'metal',RS,at=(x+np.sign(x)*.055,y/2-.15,z))]; L.append(box(.34,.2,.34,.02,'concrete',(.5,.5,.5),at=(x,.02,z),tri=True))
            for (a,b) in(((x0,z0),(x1,z0)),((x1,z0),(x1,z1)),((x1,z1),(x0,z1)),((x0,z1),(x0,z0))):
                L.append(pole((a[0],y-.12,a[1]),(b[0],y-.12,b[1]),.055,n=4,k=2,ly='metal',c=RS,noise=0)); L.append(pole((a[0],y*.52,a[1]),(b[0],y*.52,b[1]),.035,n=4,k=2,ly='metal',c=RS,noise=0)); L.append(pole((a[0],y*.52,a[1]),(b[0],y-.15,b[1]),.016,n=5,k=2,ly='metal',c=RS,noise=0)); L.append(pole((b[0],y*.52,b[1]),(a[0],y-.15,a[1]),.016,n=5,k=2,ly='metal',c=RS,noise=0)); L.append(pole((a[0],.2,a[1]),(b[0],y*.5,b[1]),.016,n=5,k=2,ly='metal',c=RS,noise=0))
            n=(24,8,3)[l]; w=(x1-x0+.4)/n; kit.seed(3); L+=[box(w-.006,.035,z1-z0+.4,.003,'metal',RS*rnd(.85,1.1),at=(x0-.2+(i+.5)*w,y-.02,0),grain=2) for i in range(n)]
        elif k=='plate': w=p['x1']-p['x0']; m=props.sheet_(w,p['y1']-p['y0'],RS*1.05,.03); L.append(m.rx(-np.pi/2).at((p['x0']+p['x1'])/2,(p['y0']+p['y1'])/2,p['z'])); L+=[tube([(x,p['y0']-.1,p['z']+.05),(x,p['y1']+.05,p['z']+.05)],.02,6,'metal',RS) for x in(p['x0']+.05,p['x1']-.05)]
    if c['id']=='station': # steel window and door frames
        kit.seed(8); fc=(.36,.42,.41)
        for w in c['prims']:
            if w['k']!='wall' or w['mat']!='concrete' or w['y0']>.1: continue
            a=np.array(w['a']);b=np.array(w['b']); d=(b-a)/np.linalg.norm(b-a); yaw=np.arctan2(-d[1],d[0])
            for q in w['open']:
                o=a+d*q['s']; W=q['w']; G=[box(.045,q['y1']-q['y0'],.06,.004,'metal',fc,at=(s*(W/2-.02),(q['y0']+q['y1'])/2,0)) for s in(-1,1)]+[box(W,.045,.06,.004,'metal',fc,at=(0,y,0),grain=0) for y in((q['y1']-.02,)+((q['y0']+.02,) if q['kind']=='window' else ()))]
                if q['kind']=='window' and W>1.3: G.append(box(.035,q['y1']-q['y0'],.05,.004,'metal',fc,at=(0,(q['y0']+q['y1'])/2,0)))
                L.append(join(G).ry(yaw).at(o[0],0,o[1]))
        L.append(box(1.1,1.95,.035,.004,'metal',(.36,.42,.41),at=(.55,1.08,0)).ry(2.1).at(-1.0,0,-2.77)); L+=[tube([(4.6,.0,-2.95),(4.6,3.1,-2.95)],.035,7,'metal',RS)]
    return L
def extra(c,o,v):
    for l in range(3): setq((1,.6,.35)[l]); o[l]+=stonebits(c,l); setq((1,.6,.35)[l]); o[l]+=steel(c,l); setq(1)
def canopy(c): o,v=shells.building(c,'concrete'); extra(c,o,v); return o,v
def tankc(c): o=[[],[],[]]; extra(c,o,None); return o,None
CH=dict(tower=tower,wfront=hull,wrear=hull,wing=wing,t1=tent,t2=tent,t3=tent,shelter=shelter,canopy=canopy,tank=tankc,ttank=tankc)
