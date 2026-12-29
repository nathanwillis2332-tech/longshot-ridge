# Building shells: plan primitives -> SDF -> surface nets -> Blender decimate -> masks, AO. Plus floors, ceilings, beams, lintels.
import numpy as np, bpy, json, time
import sdf, kit
from kit import *
E2=np.zeros((0,2)); E4=np.zeros((0,4)); E5=np.zeros((0,5)); E1=np.zeros(0)
def fbm2(x,z,s): return np.array([sdf.f3(a,.37,b,s,3) for a,b in zip(np.ravel(x),np.ravel(z))]).reshape(np.shape(x))
class Ground:
    def __init__(s,g): s.R=g['R']; s.s=g['s']; s.n=g['n']; s.h=np.array(g['g']).reshape(s.n,s.n)
    def __call__(s,x,z):
        a=np.clip((np.asarray(x,float)+s.R)/s.s,0,s.n-1.001); b=np.clip((np.asarray(z,float)+s.R)/s.s,0,s.n-1.001); i=a.astype(int); j=b.astype(int); a=a-i; b=b-j; h=s.h; return (h[j,i]*(1-a)+h[j,i+1]*a)*(1-b)+(h[j+1,i]*(1-a)+h[j+1,i+1]*a)*b
def decimate(P,F,ratio):
    if ratio>=.999: return P,F
    me=bpy.data.meshes.new('t'); me.vertices.add(len(P)); me.vertices.foreach_set('co',P.astype(np.float32).ravel()); me.loops.add(len(F)*3); me.loops.foreach_set('vertex_index',F.astype(np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start',np.arange(0,len(F)*3,3,dtype=np.int32)); me.update(); ob=bpy.data.objects.new('t',me); bpy.context.collection.objects.link(ob); md=ob.modifiers.new('d','DECIMATE'); md.ratio=ratio; md.use_collapse_triangulate=True
    dg=bpy.context.evaluated_depsgraph_get(); ev=ob.evaluated_get(dg); m2=ev.to_mesh(); m2.calc_loop_triangles(); nv=len(m2.vertices); p=np.empty(nv*3,np.float32); m2.vertices.foreach_get('co',p); nt=len(m2.loop_triangles); f=np.empty(nt*3,np.int32); m2.loop_triangles.foreach_get('vertices',f); ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me); return p.reshape(-1,3).astype(float),f.reshape(-1,3).astype(int)
def arr(L,w): return np.array(L,float).reshape(-1,w) if len(L) else np.zeros((0,w))
STY={'adobe':dict(rnd=.07,wa=.045,rec=.024,rel=.012,amt=.10,k=.09,h=.06,batter=.06,ly='plaster'),'concrete':dict(rnd=.014,wa=.004,rec=.010,rel=.0022,amt=-.62,k=.02,h=.05,batter=0,ly='concrete'),'stone':dict(rnd=.07,wa=.05,rec=0,rel=.02,amt=-9,k=.08,h=.06,batter=.03,ly='stone')}
class Vol:
    def __init__(s,lo,hi,mat,sd,**o):
        s.st={**STY[mat],**o}; s.h=s.st['h']; s.o=np.array(lo,float)-4*s.h; n=np.ceil((np.array(hi)-s.o)/s.h).astype(int)+5; s.D=np.full(n,2.,np.float32); s.B=np.zeros(n,np.float32); s.seed=sd; s.mat=mat
    def wall(s,w,base=None):
        st=s.st; a=np.array(w['a'],float); b=np.array(w['b'],float); L=np.linalg.norm(b-a); u=(b-a)/L; op=arr([[q['s'],q['w'],-1 if q['y0']<=max(w['y0'],0)+.01 and q['kind'] in('door','gap') and w['y0']<.1 else (q['y0']-.03 if q['kind'] in('door','gap') else q['y0']),q['y1'],{'door':.35,'window':.45,'gap':.9,'breach':1.4}[q['kind']]] for q in w['open']],5); pr=w.get('prof'); ps=np.array([p[0] for p in pr],float) if pr else E1; ph=np.array([p[1] for p in pr],float) if pr else E1
        y0=w['y0'] if w['y0']>.05 else (-.45 if base is None else base); full=max(w['h'],ph.max() if pr else 0)
        sdf.wall(s.D,s.B,s.o,s.h,a[0],a[1],u[0],u[1],L,w['t']/2,y0,full,ps,ph,op,st['rnd'],st['wa'],s.seed+len(op)*3+int(abs(a[0]*7+a[1]*13)),st['batter'] if w['y0']<.05 else st['batter']*.4,st['k'],s.mat=='adobe')
    def slab(s,q):
        st=s.st; hs=arr([[h['x'],h['z'],h['rx'],h['rz']] for h in q.get('holes',[])],4); rs=arr([[r['x0'],r['z0'],r['x1'],r['z1']] for r in q.get('rects',[])],4); sdf.slab(s.D,s.B,s.o,s.h,q['x0'],q['z0'],q['x1'],q['z1'],q['y0'],q['y1'],hs,rs,min(st['rnd'],.05),st['wa'],s.seed+91,st['k'],.05 if s.mat=='adobe' and not q.get('canopy') else .0)
    def box(s,x,z,yaw,hx,hz,y0,y1,rnd=None,bias=.1,n=0): st=s.st; sdf.obox(s.D,s.B,s.o,s.h,x,z,yaw,hx,hz,y0,y1,rnd if rnd is not None else st['rnd'],st['wa'],s.seed+31,st['k'],False,bias,n,0.,0)
    def mesh(s,budget,inside=[],K=40):
        st=s.st; s.Mk=np.zeros_like(s.D); sdf.finish(s.D,s.B,s.Mk,s.o,s.h,s.seed,st['amt'],st['rec'],st['rel']); V,F=sdf.nets(s.D,s.o,s.h); P=np.array(V); F=np.array(F,int); keep=(P[F][:,:,1].max(1)>-.22); F=F[keep]; u,inv=np.unique(F,return_inverse=True); P=P[u]; F=inv.reshape(-1,3); out=[]; rm=sdf.roofmap(s.D,s.o,s.h)
        for r in budget:
            p,f=decimate(P,F,min(1,r)); N=sdf.grads(s.D,s.o,s.h,p,s.h*(.75 if r>.1 else 1.1)).astype(float); fn=np.cross(p[f[:,1]]-p[f[:,0]],p[f[:,2]]-p[f[:,0]]); bad=np.einsum('ij,ij->i',fn,N[f].mean(1)); 
            if bad.mean()<0: f=f[:,::-1]
            mk=sdf.sample(s.Mk,s.o,s.h,p); ao=sdf.ao(s.D,s.o,s.h,p+N*.01,N,K,7.,rm); y=p[:,1]
            m=M(P=p,N=N,F=f,L=lay(st['ly'],True),MA=mk,AO=.05+.95*ao,DU=0); s.tint(m,inside); out.append(m)
        return out
    def tint(s,m,inside):
        P,N=m.P,m.N; mac=np.array([sdf.f3(p[0]*.33,p[1]*.4,p[2]*.33,s.seed+70,3) for p in P]); st2=np.array([sdf.f3(p[0]*2.6,p[1]*.28,p[2]*2.6,s.seed+80,2) for p in P]); base=np.array(s.st.get('tint',(.5,.5,.5))); c=base*(1+.13*mac)[:,None]
        if s.mat=='adobe':
            top=s.st.get('top',3.); d=np.clip((top-P[:,1])/1.5,0,1); wet=np.clip(st2*1.5+.15-d*.9,0,1)*(np.abs(N[:,1])<.6)*(P[:,1]<top+.4); c*=(1-.24*wet)[:,None]*np.array([1,.97,.93])**(wet[:,None]*2); lowd=np.clip(1-P[:,1]/.55,0,1)*np.clip(.6+st2,0,1); c*=(1-.20*lowd)[:,None]; m.DU=np.clip(np.clip(N[:,1]-.55,0,1)*1.7+np.clip(1-P[:,1]/.28,0,1)*.55+.10*np.clip(mac,0,1),0,1)
            for b in inside: # smoke-darkened, limewashed long ago
                q=(P[:,0]>b[0]-.14)&(P[:,0]<b[3]+.14)&(P[:,2]>b[2]-.14)&(P[:,2]<b[5]+.14)&(P[:,1]>b[1])&(P[:,1]<b[4]+.12); y=(P[:,1]-b[1])/(b[4]-b[1]); lim=s.st.get('lime',.5); soot=np.clip(y*1.5-.75+.35*mac,0,1); wash=np.clip(lim*1.4+.8*mac-.3,0,1)*np.clip(1-m.MA*2,0,1)*(y>.30+.05*st2); c[q]=(c*(1-.42*soot)[:,None]*(1+np.array([.18,.26,.40])*wash[:,None]))[q]; m.DU[q]*=.6; up=(N[:,1]>.55)&(P[:,1]>b[1]-.15)&(P[:,1]<b[1]+.2)&(P[:,0]>b[0]-.14)&(P[:,0]<b[3]+.14)&(P[:,2]>b[2]-.14)&(P[:,2]<b[5]+.14)&(b[1]>1); m.DU[up]=np.clip(.16+.20*mac[up],.02,.4); c[up]=np.array([.47,.45,.42])*(1+.12*mac[up])[:,None]
        elif s.mat=='stone': m.DU=np.clip(np.clip(N[:,1]-.6,0,1)*1.3+np.clip(1-P[:,1]/.3,0,1)*.6,0,1)
        else: lowd=np.clip(1-P[:,1]/.5,0,1); c*=(1-.18*lowd-.10*np.clip(st2,0,1))[:,None]; m.DU=np.clip(np.clip(N[:,1]-.6,0,1)*1.3+lowd*.5,0,1)
        m.C=np.clip(c,0,1)
    def env(s,pts): # sky visibility at points for props
        return envao(s,pts)
def envao(v,pts):
    pts=np.array(pts,float); r=np.zeros(len(pts)); rm=sdf.roofmap(v.D,v.o,v.h)
    for n in((0,1,0),(.9,.3,0),(-.9,.3,0),(0,.3,.9),(0,.3,-.9)): N=np.broadcast_to(np.array(n,float)/np.linalg.norm(n),pts.shape).copy(); r+=sdf.ao(v.D,v.o,v.h,pts,N,40,7.,rm)
    return .05+.95*r/5
def floor(q,g,sd,mat,vol=None,step=.3):
    x=np.linspace(q['x0'],q['x1'],int((q['x1']-q['x0'])/step)+2); z=np.linspace(q['z0'],q['z1'],int((q['z1']-q['z0'])/step)+2); X,Z=np.meshgrid(x,z,indexing='ij'); e=np.minimum(np.minimum(X-q['x0'],q['x1']-X),np.minimum(Z-q['z0'],q['z1']-Z)); n=fbm2(X*.8,Z*.8,sd); y=q['y']+(.014*n+.035*np.clip(1-e/.8,0,1)*np.clip(.5+n,0,1) if mat=='dirt' else .003*n); P=np.stack([X,y,Z],-1); m=grid(P,mat,(.5,.5,.5),two=False,off=0,flip=True); m.L[:]=lay(mat,True); a=(X*0).ravel(); m.DU=np.clip(.55*np.clip(1-e/1.0,0,1)+.35*np.clip(n,0,1),0,1).ravel(); con=mat=='concrete'
    if mat=='dirt' and vol: m.C[:]=(np.array([.56,.505,.44])*(1+.05*n.ravel())[:,None]); m.DU*=.75
    if con: n2=fbm2(X*2.3,Z*2.3,sd+9); walk=np.clip(e/1.6,0,1); m.C[:]=np.stack([(.66+.07*n+.03*n2)*(1-.05*walk),(.575+.06*n+.03*n2)*(1-.05*walk),(.475+.05*n+.02*n2)*(1-.04*walk)],-1).reshape(-1,3); m.DU=np.clip(.40+.15*n+.10*n2+.13*np.clip(1-e/1.4,0,1)-.10*walk*np.clip(.4-n,0,1),.12,.72).ravel()

    if vol: rm=sdf.roofmap(vol.D,vol.o,vol.h); m.AO=.05+.95*sdf.ao(vol.D,vol.o,vol.h,m.P+np.array([0,.05,0]),np.broadcast_to(np.array([0.,1,0]),m.P.shape).copy(),48,7.,np.zeros_like(rm))
    if vol: m.AO*=.72 if con else .70
    return m
def track(p,g,l,sd): # wheel ruts pressed into the sand of a street
    a=np.array(p['pts'],float); d=np.concatenate([[0],np.cumsum(np.hypot(*np.diff(a,axis=0).T))]); n=max(4,int(d[-1]/(.35,.7,1.4)[l])); t=np.linspace(0,d[-1],n); from_=lambda k: np.interp(t,d,a[:,k]); X0,Z0=from_(0),from_(1)
    for _ in range(int(3/(d[-1]/n))+1): X0[1:-1]=(X0[:-2]+2*X0[1:-1]+X0[2:])/4; Z0[1:-1]=(Z0[:-2]+2*Z0[1:-1]+Z0[2:])/4
    tx,tz=np.gradient(X0),np.gradient(Z0); q=np.hypot(tx,tz)+1e-9; k=np.array([-1.5,-1.0,-.55,0,.55,1.0,1.5])*p['w']/2; nz=fbm2(X0*.7,Z0*.7,sd); w=k[None]*(1+.18*nz[:,None]); X=X0[:,None]-tz[:,None]/q[:,None]*w; Z=Z0[:,None]+tx[:,None]/q[:,None]*w; y=g(X,Z)+np.array([.004,.030,.024,.019,.024,.030,.004]); m=grid(np.stack([X,y,Z],-1),'dirt',(.40,.385,.365),two=False,off=0)
    if m.N[:,1].mean()<0: m.N=-m.N; m.F=m.F[:,::-1]
    fade=np.clip(1.3*np.sin(np.pi*t/d[-1])*2,0,1)[:,None]; m.L[:]=lay('dirt',True); m.MA=np.clip(1-(1-np.array([1.,.42,.10,.0,.10,.42,1.]))*fade*np.clip(.72+.9*nz[:,None],.1,1),0,1).ravel(); m.DU=np.tile([.6,.55,.16,.06,.16,.55,.6],n); m.AO=np.tile([1,1,.86,.80,.86,1,1.],n); return m
def apron(x0,z0,x1,z1,g,sd,out=1.15,hgt=.085): # wind-laid sand against the foot of a wall ring
    per=2*(x1-x0+z1-z0); n=int(per/.35); s=np.arange(n+1)/n*per; a=x1-x0; b=z1-z0; P=[];D=[]
    for t in s:
        t=t%per
        if t<a: P.append((x0+t,z1)); D.append((0,1))
        elif t<a+b: P.append((x1,z1-(t-a))); D.append((1,0))
        elif t<2*a+b: P.append((x1-(t-a-b),z0)); D.append((0,-1))
        else: P.append((x0,z0+(t-2*a-b))); D.append((-1,0))
    P=np.array(P);D=np.array(D,float); D2=D.copy()
    for _ in range(3): D2=(np.roll(D2,1,0)+D2*2+np.roll(D2,-1,0)); D2/=np.linalg.norm(D2,axis=1,keepdims=True)
    k=np.array([-.35,-.05,.12,.35,.65,1.0]); w=.72*out*(.55+.75*np.clip(.5+fbm2(P[:,0]*.5,P[:,1]*.5,sd),0,1)); hh=hgt*np.clip(.55+.9*fbm2(P[:,0]*.7,P[:,1]*.7,sd+5),.08,1.3); X=P[:,0,None]+D2[:,0,None]*k*w[:,None]; Z=P[:,1,None]+D2[:,1,None]*k*w[:,None]; f=np.array([1,1,.80,.42,.12,-.55]); y=g(X,Z)+hh[:,None]*f-np.array([0,0,0,0,.01,.05]); m=grid(np.stack([X,y,Z],-1),'dirt',(.5,.5,.5),two=False,off=0,flip=True)
    if m.N[:,1].mean()<0: m.N=-m.N; m.F=m.F[:,::-1]
    m.L[:]=lay('dirt',True); m.DU[:]=1; m.AO=np.tile([.45,.55,.75,.9,1,1.],n+1); m.MA=np.tile([0,0,0,.30,.80,1.],n+1); return m
def ceiling(q,seedv,vol,vig):
    kit.seed(seedv); L=[]; hs=q.get('holes',[]); rs=q.get('rects',[]); ins=lambda x,z,k=1.: any(((x-h['x'])/h['rx'])**2+((z-h['z'])/h['rz'])**2<k for h in hs) or any(r['x0']-.03<x<r['x1']+.03 and r['z0']-.03<z<r['z1']+.03 for r in rs); x0,x1,z0,z1=q['x0'],q['x1'],q['z0'],q['z1']; nx=int((x1-x0)/.22)+2; nz=int((z1-z0)/.22)+2; X,Z=np.meshgrid(np.linspace(x0,x1,nx),np.linspace(z0,z1,nz),indexing='ij'); sg=.05*np.maximum(0,1-((X-(x0+x1)/2)/((x1-x0)/2))**2)*np.maximum(0,1-((Z-(z0+z1)/2)/((z1-z0)/2))**2); alongz=vig in('S','N') if vig else (z1-z0)<=(x1-x0)
    n=fbm2(X*1.4,Z*1.4,seedv); inh=np.zeros(X.shape); 
    for h in hs: r=np.sqrt(((X-h['x'])/h['rx'])**2+((Z-h['z'])/h['rz'])**2); inh=np.maximum(inh,np.clip((1.12-r)*6,0,1.5)*(1+.5*n))
    for r in rs: inh=np.maximum(inh,1.*((X>r['x0']-.02)&(X<r['x1']+.02)&(Z>r['z0']-.02)&(Z<r['z1']+.02)))
    y=q['y0']-.035-sg-.10*np.clip(inh,0,1)+.012*n; ok=(inh[:-1,:-1]<.75)&(inh[1:,1:]<.75)&(inh[1:,:-1]<.75)&(inh[:-1,1:]<.75); uv=np.stack([X/.8,Z/.8] if not alongz else [Z/.8,X/.8],-1); m=grid(np.stack([X,y,Z],-1),'reed',(.36,.33,.30),uvs=uv,two=False,off=0,mask=ok); 
    if m.N[:,1].mean()>0: m.N=-m.N; m.F=m.F[:,::-1]
    L.append(m); a0,a1,b0,b1=(x0,x1,z0,z1) if alongz else (z0,z1,x0,x1); nb=int((a1-a0-.3)/.56)
    for i in range(nb+1):
        a=a0+.28+(a1-a0-.56)*i/nb+rnd(-.05,.05); r=rnd(.055,.078); pt=lambda b,yy: (a,yy,b) if alongz else (b,yy,a); t=np.linspace(b0+.02,b1-.02,40); bad=np.array([ins(*( (a,b) if alongz else (b,a) ),.80) for b in t]); yb=q['y0']-.035-r*.85-.05*np.sin(np.linspace(0,np.pi,40))*(1-abs(2*(a-a0)/(a1-a0)-1)**2); kw=dict(ly='wood',c=np.array([.40,.36,.32])*rnd(.75,1.15),n=8,k=6,bend=.02)
        if not bad.any(): L.append(pole(pt(t[0],yb[20]+.01),pt(t[-1],yb[20]+.01),r,r*.9,**kw))
        else:
            i0=np.argmax(bad); i1=39-np.argmax(bad[::-1]); 
            for s0,s1,sg_ in((0,i0,1),(39,i1,-1)):
                if abs(s1-s0)<3: continue
                ext=(0 if rs else rnd(0,.7))*sg_; ln=abs(t[s1]-t[s0])+abs(ext); dr=0 if rs or rnd()<.65 else rnd(.15,.5)*ln; L.append(pole(pt(t[s0],yb[20]+.01),pt(t[s1]+ext,yb[20]-dr),r,r*.8,**kw))
    o=join(L); o.AO=envlike(vol,o); return o
def envlike(vol,m,K=20):
    if vol is None: return m.AO
    rm=sdf.roofmap(vol.D,vol.o,vol.h); return .05+.95*sdf.ao(vol.D,vol.o,vol.h,m.P+m.N*.07,m.N.astype(float),K,7.,rm)
def lintels(w,vol): # timber over openings, plank frame round windows
    L=[]; a=np.array(w['a'],float); b=np.array(w['b'],float); d=b-a; Ln=np.linalg.norm(d); u=d/Ln; yaw=np.arctan2(-u[1],u[0]); t=w['t']
    for q in w['open']:
        if q['kind'] not in('door','window') or q['y1']>90: continue
        c=a+u*q['s']; n=3 if t>.42 else 2; g=[]
        for i in range(n): z=(i-(n-1)/2)*(t/n)*1.02; g.append(box(q['w']+rnd(.38,.62),rnd(.085,.115),t/n*.94,.012,'wood',np.array([.45,.40,.35])*rnd(.8,1.15),at=(rnd(-.05,.05),q['y1']+.055+rnd(-.008,.008),z),wob=.006))
        if q['kind']=='window' and rnd()<.85:
            zf=rnd(-.02,.08); W=q['w']/2-.01; y0,y1=q['y0']+.015,q['y1']-.005; cl=np.array([.40,.36,.31])*rnd(.8,1.1)
            g+=[box(.055,y1-y0,.07,.006,'wood',cl,at=(s*W,(y0+y1)/2,zf),wob=.004) for s in(-1,1)]+[box(2*W+.05,.055,.075,.006,'wood',cl,at=(0,y,zf),wob=.004) for y in(y0,y1)]
        L.append(join(g).ry(yaw).at(c[0],0,c[1]))
    m=join(L); m.AO=envlike(vol,m)*.92; return m
def vigas(p,vol):
    L=[]; 
    for i in range(p['n']):
        a=p['x0']+.35+(p['x1']-p['x0']-.7)*i/max(1,p['n']-1)+rnd(-.08,.08); r=rnd(.05,.075); o=rnd(.16,.46)
        if rnd()<.08: continue
        A,B=((a,p['y']+rnd(-.03,.03),p['z']-.3),(a+rnd(-.03,.03),p['y']-rnd(0,.05),p['z']+o)) if p['side']=='S' else ((p['x']+.3,p['y'],a),(p['x']-o,p['y']-rnd(0,.05),a)); L.append(pole(A,B,r,r*.88,ly='wood',c=np.array([.44,.40,.36])*rnd(.7,1.1),n=9,k=3))
    m=join(L); m.AO=envlike(vol,m); return m
def mound(p,g,sd,inr):
    n=14; k=int(20); r=np.linspace(0,1,n)[:,None]; th=np.linspace(0,2*np.pi,k*2+1)[None,:]; X=p['x']+r*p['r']*np.cos(th)*1.15; Z=p['z']+r*p['r']*np.sin(th); q=fbm2(X*1.5,Z*1.5,sd); y=p['h']*np.clip(1-r**2,0,1)**1.4*(1+.45*q)+.03*q; base=np.where(inr(X,Z),.115,g(X,Z)-.02); m=grid(np.stack([X,base+y-.03*r,Z],-1),'dirt',(.5,.47,.44),two=False,off=0); 
    if m.N[:,1].mean()<0: m.N=-m.N; m.F=m.F[:,::-1]
    m.L[:]=lay('dirt',True); m.MA=np.clip(.2+.8*q,0,1).ravel()[:len(m.P)]*0; m.DU=np.clip(.35+.6*q,0,1).ravel()[:len(m.P)]; return m
TINT={'h1':((.445,.447,.452),.35,.20),'h2':((.405,.396,.378),.7,.23),'h3':((.372,.352,.330),.2,.29),'h4':((.462,.470,.480),.8,.16),'h5':((.432,.412,.384),.55,.20),'h6':((.355,.340,.322),.0,.25),'h7':((.428,.430,.436),.6,.21),'h8':((.380,.366,.350),.1,.28),'rh':((.418,.400,.370),.45,.24),
 'w1':((.55,.52,.46),.6,-.5),'w2':((.52,.48,.42),.7,.13),'w3':((.57,.57,.55),.8,-.5),'e1':((.50,.48,.45),.3,-.62),'e2':((.58,.475,.345),.6,.13),'e3':((.51,.515,.49),.6,.15),'nn':((.56,.51,.44),.7,-.50),
 'bw':((.435,.410,.375),.5,.23),'bs':((.36,.335,.305),.1,.29),'be':((.55,.54,.51),.8,.15),'bh':((.385,.365,.340),.1,.28),'f1':((.44,.425,.395),.5,.22),'f2':((.60,.54,.44),.7,.19)}
# painted walls: (outside, inside). 1 whitewash over a blue-green band, 2 cream over a red-ochre band, 3 one coat of lime, 0 bare. Drawn in src/sites/material.js from the height above the floor
PAINT={'w1':(3,2),'w2':(2,1),'w3':(1,1),'e1':(0,2),'e2':(3,1),'e3':(1,2),'nn':(2,1),'bw':(0,3),'be':(3,2),'f1':(0,2),'f2':(3,1),'h5':(0,3),'rh':(0,3)}
def paint(m,c):
    e,i=PAINT.get(c['id'],(0,0)); Q=m.P+m.N*.12; ins=np.zeros(len(m.P),bool)
    for b in c['interiors']: ins|=(Q[:,0]>b[0]-.05)&(Q[:,0]<b[3]+.05)&(Q[:,2]>b[2]-.05)&(Q[:,2]<b[5]+.05)&(Q[:,1]>b[1]-.05)&(Q[:,1]<b[4]+.12)
    side=np.abs(m.N[:,1])<.62; k=np.where(ins,i*(m.N[:,1]<.62),e*side).astype(int); m.L=m.L+16*ins+64*k
    if e or i: z=k==0; m.C[z]=(m.C[z].mean(1,keepdims=True)*np.array([.90,.875,.84])).clip(0,1)
    return m
R0,R1,R2=.080,.024,.006
def building(c,mat='adobe'):
    g=Ground(c['ground']); pr=c['prims']; T=lambda k:[p for p in pr if p['k']==k]; walls=T('wall'); slabs=[s for s in T('slab') if s['mat']==mat]; sd=sum(ord(x)*(i+3) for i,x in enumerate(c['id']))%997; kit.seed(sd)
    lo=[1e9]*3; hi=[-1e9]*3
    def ext(x,y,z): 
        for i,v in enumerate((x,y,z)): lo[i]=min(lo[i],v); hi[i]=max(hi[i],v)
    for w in walls:
        for q in(w['a'],w['b']): ext(q[0]-.35,-.35,q[1]-.35); ext(q[0]+.35,max([w['h']]+[p[1] for p in (w.get('prof') or [])])+.2,q[1]+.35)
    for s in slabs: ext(s['x0'],-.3,s['z0']); ext(s['x1'],s['y1']+.2,s['z1'])
    for s in T('steps'):
        if s['mat']!=mat: continue
        for q in((s['x'],s['z']),(s['x']+np.sin(s['yaw'])*s['run'],s['z']+np.cos(s['yaw'])*s['run'])): ext(q[0]-.9,-.35,q[1]-.9); ext(q[0]+.9,s['y1'],q[1]+.9)
    for b in T('block'): ext(b['x0']-.1,-.35,b['z0']-.1); ext(b['x1']+.1,b['y1'],b['z1']+.1)
    for b in T('column'): ext(b['x'],0,b['z'])
    ti,li,am=TINT.get(c['id'],((.46,.46,.46),.4,-.62)); top=min([s['y1']+.4 for s in slabs] or [2.6]); v=Vol(lo,hi,mat,sd,tint=ti,lime=li,top=top,amt=am)
    for w in walls: v.wall(w)
    for s in slabs: v.slab(s)
    for b in T('block'):
        if b.get('mat','adobe')==mat: v.box((b['x0']+b['x1'])/2,(b['z0']+b['z1'])/2,0,(b['x1']-b['x0'])/2,(b['z1']-b['z0'])/2,max(-.35,b['y0']),b['y1'],bias=.12)
    for b in T('column'): v.box(b['x'],b['z'],0,b['r'],b['r'],-.3,b['y1'],rnd=.03)
    for s in T('steps'):
        if s['mat']==mat: h=s['run']/2; v.box(s['x']+np.sin(s['yaw'])*h,s['z']+np.cos(s['yaw'])*h,s['yaw'],s['w']/2,h,s['y0'],s['y1'],rnd=.03,n=s['n'])
    for p in T('oven'): sdf.dome(v.D,v.B,v.o,v.h,p['x'],p['z'],p['r'],p['h'],sd)
    bu=(R0*.85,R1,R2) if mat=='adobe' else (.082,.026,.008); sh=v.mesh(bu,c['interiors']); out=[]
    fl=T('floor'); inr=lambda X,Z: np.any([(X>f['x0'])&(X<f['x1'])&(Z>f['z0'])&(Z<f['z1']) for f in fl],0) if fl else np.zeros(np.shape(X),bool); vig=T('vigas'); vs=vig[0]['side'] if vig else None
    for l in range(3):
        setq((1,.6,.35)[l]); kit.seed(sd+5); L=[paint(sh[l],c)]
        for f in fl: L.append(floor(f,g,sd,f['mat'],v,(.3,.6,1.5)[l]))
        if mat=='adobe':
            for i,s in enumerate(slabs):
                if l<2: L.append(ceiling(s,sd+i*7,v,vs))
            if l<2: kit.seed(sd+9); L+=[lintels(w,v) for w in walls]
            for i,p in enumerate(vig): kit.seed(sd+60+i); L.append(vigas(p,v))
        if walls and T('floor'):
            f=fl[0]; L.append(apron(f['x0']-.3,f['z0']-.3,f['x1']+.3,f['z1']+.3,g,sd))
        for p in T('mound'): L.append(mound(p,g,sd+3,inr))
        out.append(L)
    return out,v
def yard(c): # free standing walls and ovens, each in its own small volume
    g=Ground(c['ground']); sd=sum(ord(x)*(i+3) for i,x in enumerate(c['id']))%997; out=[[],[],[]]; vols=[]
    for p in c['prims']:
        if p['k']=='track': [out[l].append(track(p,g,l,sd)) for l in range(3)]
    for i,w in enumerate(c['prims']):
        if w['k'] not in('wall','oven') or w.get('mat')=='stone': continue
        if w['k']=='wall':
            a,b=w['a'],w['b']; tp=max([w['h']]+[p[1] for p in (w.get('prof') or [])]); w={**w,'prof':w.get('prof') or [[0,w['h']],[2,w['h']-.05],[4,w['h']+.04]]}; full=tp+.02; lo=(min(a[0],b[0])-.4,-.45,min(a[1],b[1])-.4); hi=(max(a[0],b[0])+.4,tp+.25,max(a[1],b[1])+.4); v=Vol(lo,hi,'adobe',sd+i*13,tint=(.415,.412,.408),top=tp,amt=.10); gy=float(np.min(g(np.linspace(a[0],b[0],9),np.linspace(a[1],b[1],9)))); v.wall({**w,'h':full},base=min(-.4,gy-.3))
            L=np.hypot(b[0]-a[0],b[1]-a[1]); m=[]
        else: v=Vol((w['x']-w['r']-.3,-.3,w['z']-w['r']-.3),(w['x']+w['r']+.3,w['h']+.2,w['z']+w['r']+.3),'adobe',sd+i,tint=(.41,.39,.37),amt=-.15,h=.045); sdf.dome(v.D,v.B,v.o,v.h,w['x'],w['z'],w['r'],w['h'],sd+i)
        sh=v.mesh((R0,R1,R2*1.5)); 
        for l in range(3): out[l].append(sh[l])
        if w['k']=='wall': 
            n=max(3,int(L/.4)); s=np.linspace(.03,L-.03,n); u=np.array([b[0]-a[0],b[1]-a[1]])/L; pv=np.array([-u[1],u[0]]); K=np.array([-1.15,-.75,-.42,-.2,.2,.42,.75,1.15]); X=a[0]+u[0]*s[:,None]+pv[0]*K; Z=a[1]+u[1]*s[:,None]+pv[1]*K; q=fbm2(X*.6,Z*.6,sd+i); y=g(X,Z)+.10*np.clip(.6+q,.1,1.3)*np.array([-.6,.12,.7,1,1,.7,.12,-.6]); m=grid(np.stack([X,y,Z],-1),'dirt',(.5,.5,.5),two=False,off=0)
            if m.N[:,1].mean()<0: m.N=-m.N; m.F=m.F[:,::-1]
            m.L[:]=lay('dirt',True); m.DU[:]=1; m.MA=np.tile([1,.75,.2,0,0,.2,.75,1.],n); m.AO=np.tile([1,1,.75,.6,.6,.75,1,1.],n); [out[l].append(m) for l in range(3)]
    return out
