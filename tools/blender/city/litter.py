"""Small things that lie on the ground of the towns: rubble, bricks, tiles, slats, paper, leaves, bottles, tins, weeds, stones, dry tufts, rags. Y up, the ground is y = 0, sizes as in life. Three levels each like the kit of the houses (facade.py).
   python3 tools/blender/city/litter.py      -> public/assets/sites/litter.dat (same packing as sites.dat)"""
import sys, os, json, gzip, math
import numpy as np, bpy, bmesh
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H); sys.path.insert(0,H+'/../sites')
import facade as F; import kit as K
from kit import M, join, tube, lathe, crease, TRI
from pack import enc
pi=math.pi; far=lambda:K.Q<.3; mid=lambda:.3<=K.Q<.8
def paint(m,ly,c=(.5,.5,.5),sw=None):
    m.L=np.full(len(m.P),float(K.LAY[ly]|TRI)); m.C=np.broadcast_to(np.asarray(c,float),(len(m.P),3)).copy(); m.UV=m.UV*0; k=np.clip(m.P[:,1]/max(.02,m.P[:,1].max()),0,1); m.AO=.55+.45*k
    if sw is not None: m.SW=sw*k**1.5
    return m
def lump(r,seed,flat=.7,sub=None,rough=.34):
    """A broken stone: a ball of few faces, knocked flat on several sides by Blender."""
    rng=np.random.default_rng(seed); bm=bmesh.new(); bmesh.ops.create_icosphere(bm,subdivisions=sub or (2 if K.Q>.8 else 1),radius=r)
    for v in bm.verts: v.co*=1+rough*(rng.random()-.5)
    for i in range(7 if K.Q>.3 else 3):
        n=rng.normal(size=3); n/=np.linalg.norm(n); d=r*(.55+.3*rng.random()); 
        for v in bm.verts:
            q=v.co.x*n[0]+v.co.y*n[1]+v.co.z*n[2]
            if q>d: v.co-=type(v.co)(n*(q-d))
    me=bpy.data.meshes.new('l'); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new('l',me); bpy.context.scene.collection.objects.link(ob); m=F.take(ob,32); m.P=m.P*[1+.3*rng.random(),flat,1]; m.P[:,1]-=m.P[:,1].min()+r*.12; m.N=m.N/[1,flat,1]; m.N/=np.linalg.norm(m.N,axis=1)[:,None]; return m
def both(m): b=m.copy(); b.F=b.F[:,::-1].copy(); b.N=-b.N; return join([m,b])
def rubbleA(): return paint(join([lump(.17,3).at(0,0,0),lump(.09,5).at(.24,0,.08),lump(.07,8).at(-.19,0,.15)][:1 if far() else 3]),'concrete')
def rubbleB(): return paint(join([lump(.05+.03*(i%3),20+i).at(.19*math.cos(i*2.4)*(.3+.14*i),0,.19*math.sin(i*2.4)*(.3+.14*i)) for i in range(2 if far() else 5 if mid() else 7)]),'concrete')
def stones(): return paint(join([lump(.10-.012*i,40+i,.55).at(.24*math.cos(i*2.1)*(.2+.2*i),0,.24*math.sin(i*2.1)*(.2+.2*i)) for i in range(2 if far() else 4 if mid() else 6)]),'stone')
def brick(): 
    m=F.block(-.125,.125,0,.065,-.06,.06,.006,2); m=F.chipped(m,[(.125,.065,.06,.035),(-.10,.065,-.06,.022)]) if not far() else m; return paint(m,'brick',(.62,.55,.52))
def brickHalf():
    m=F.block(-.07,.07,0,.065,-.06,.06,.005,2)
    if not far(): m=F.chipped(m,[(.075,.03,.02,.045),(.075,.05,-.05,.04),(-.07,.065,.06,.022)])
    return paint(m,'brick',(.62,.55,.52))
def tile():
    n=6 if K.Q>.3 else 3; V=[]; fc=[]
    for i in range(n+1): a=-.55+1.1*i/n; x=.16*math.sin(a)/math.sin(.55)*.8; y=.05*math.cos(a)-.028; V+=[(x,y,-.17),(x,y,.17+.05*math.sin(i*2.3))]
    for i in range(n): fc+=[(2*i,2*i+1,2*i+3),(2*i,2*i+3,2*i+2)]
    P,F2,N,_=crease(np.array(V,float),np.array(fc),60); m=M(P=P,F=F2,N=N); s=both(m); s.P[len(P):]-=N[:0].sum() if 0 else s.N[len(P):]*-.012; return paint(s,'brick',(.60,.50,.46))
def slat(): return paint(join([F.block(-.42,.42,0,.018,-.035,.035,.003 if K.Q>.8 else 0,1),F.block(-.24,.20,.018,.036,-.03,.03,.003 if K.Q>.8 else 0,1).ry(.7)][:1 if far() else 2]),'wood',(.6,.6,.6))
def sheet(w,d,curl,seed,n):
    rng=np.random.default_rng(seed); g=np.linspace(-1,1,n+1); X,Z=np.meshgrid(g,g,indexing='ij'); Y=.004+curl*(np.maximum(0,X*.6+Z*.8-.55)**2*2.2+np.maximum(0,-X-.5)**2*1.1)+.006*np.sin(X*3+seed)*np.cos(Z*4); P=np.stack([X*w/2,Y,Z*d/2],-1).reshape(-1,3); i,j=np.mgrid[0:n,0:n]; a=(i*(n+1)+j).ravel(); f=np.concatenate([np.stack([a,a+1,a+n+2],-1),np.stack([a,a+n+2,a+n+1],-1)]); P2,F2,N,_=crease(P,f,80); return both(M(P=P2,F=F2,N=N))
def paper(): n=1 if far() else 3 if mid() else 6; return paint(join([sheet(.21,.30,.05,1,n),sheet(.21,.30,.02,2,n).ry(1.1).at(.20,.002,.12),sheet(.30,.42,.07,3,n).ry(-.4).at(-.22,.001,-.16)][:1 if far() else 3]),'plaster',(.62,.62,.60))
def ball(): return paint(lump(.045,77,.85,2 if K.Q>.8 else 1,.55),'plaster',(.62,.62,.60))
def leaf(s,seed):
    rng=np.random.default_rng(seed); c=.012+.02*rng.random(); 
    if far(): P=np.array([(-s,.004,0),(0,.006,-s*.45),(s,c,0),(0,.006,s*.45)]); f=np.array([(0,2,1),(0,3,2)])
    else: P=np.array([(-s,.004,0),(-s*.35,.012,-s*.42),(s*.35,c,-s*.36),(s,c*1.4,0),(s*.35,c*.8,s*.38),(-s*.35,.010,s*.44),(0,.003,0)]); f=np.array([(6,1,0),(6,2,1),(6,3,2),(6,4,3),(6,5,4),(6,0,5)])
    P2,F2,N,_=crease(P,f,70); return both(M(P=P2,F=F2,N=N))
def leaves():
    L=[]; rng=np.random.default_rng(9)
    for i in range(5 if far() else 12 if mid() else 20): a=rng.random()*6.28; d=.34*math.sqrt(rng.random()); L.append(paint(leaf(.024+.020*rng.random(),i).ry(rng.random()*6.28).at(math.cos(a)*d,.002*i,math.sin(a)*d),'reed',np.array([.5,.5,.5])*(.7+.6*rng.random())))
    m=join(L); m.AO[:]=1; return m
def bottle(): 
    pr=[(0,.0),(.034,0),(.037,.006),(.037,.17),(.030,.20),(.014,.235),(.0135,.285),(.016,.287),(.016,.30),(.0,.30)]; pr=pr if K.Q>.8 else [pr[i] for i in(0,1,3,5,8,9)]; m=lathe(pr,max(5,int(16*K.Q)),sharp=34); m.xf(K.rot(pi/2-.01,'z')).at(.15,.037,0); return paint(m,'alu',(.42,.42,.42))
def can(): m=lathe([(0,.004),(.030,.0),(.033,.006),(.033,.108),(.028,.115),(.0,.110)],max(6,int(16*K.Q)),sharp=34); m.xf(K.rot(pi/2-.02,'z')).at(.05,.033,0); m2=lathe([(0,.004),(.030,.0),(.033,.006),(.033,.08),(.0,.078)],max(6,int(14*K.Q)),sharp=34).at(-.13,0,.06); return paint(join([m,m2]),'metal')
def blades(n,h,w,lean,seed,spread):
    rng=np.random.default_rng(seed); L=[]; k=3 if K.Q>.8 else 2 if K.Q>.3 else 1
    for i in range(n):
        a=rng.random()*6.283; r=spread*rng.random(); hh=h*(.5+.6*rng.random()); l=lean*(.4+rng.random()); x0,z0=r*math.cos(a),r*math.sin(a); b=a+1.57+.6*(rng.random()-.5); V=[]; f=[]
        for j in range(k+1): t=j/k; q=w*(1-t*.92); cx=x0+math.cos(a)*l*hh*t**1.8; cz=z0+math.sin(a)*l*hh*t**1.8; y=hh*(t-.25*l*t*t); V+=[(cx-math.cos(b)*q,y,cz-math.sin(b)*q),(cx+math.cos(b)*q,y,cz+math.sin(b)*q)]
        for j in range(k): f+=[(2*j,2*j+1,2*j+3),(2*j,2*j+3,2*j+2)]
        P=np.array(V,float); N=np.zeros_like(P); N[:]=(math.cos(a)*.35,.93,math.sin(a)*.35); m=M(P=P,F=np.array(f),N=N); L.append(paint(both_same(m),'reed',np.array([.5,.5,.5])*(.75+.5*rng.random()),.55))
    return join(L)
def both_same(m): b=m.copy(); b.F=b.F[:,::-1].copy(); return join([m,b])
def weed():
    n=6 if far() else 16 if mid() else 30; g=blades(n,.26,.007 if not far() else .016,.9,4,.07); return g if far() else join([g]+[paint(leaf(.05+.02*(i%3),60+i).ry(i*1.9).xf(K.rot(.35,'x')).at(.07*math.cos(i*1.9),.012,.07*math.sin(i*1.9)),'reed',(.42,.5,.40)) for i in range(4 if mid() else 7)])
def tuft(): return blades(7 if far() else 20 if mid() else 40,.30,.0035 if not far() else .012,1.25,6,.05)
def rag(): 
    n=2 if far() else 5 if mid() else 9; m=sheet(.55,.42,.02,5,n); rng=np.random.default_rng(3); q=m.P; q[:,1]+=.035*np.abs(np.sin(q[:,0]*13+q[:,2]*7))*np.abs(np.cos(q[:,2]*11)); q[:,0]*=1-.25*np.abs(np.sin(q[:,2]*9)); return paint(m,'cloth')
def glass():
    rng=np.random.default_rng(12); L=[]
    for i in range(3 if far() else 7 if mid() else 12): s=.02+.05*rng.random(); a=rng.random()*6.28; d=.24*rng.random(); P=np.array([(0,.003,0),(s,.004+.008*rng.random(),s*.2),(s*.5,.003,s)]); m=M(P=P,F=np.array([(0,2,1)]),N=np.array([(0,1.,0)]*3)); L.append(m.ry(a).at(math.cos(a)*d,0,math.sin(a)*d))
    m=paint(join(L),'alu',(.42,.42,.42)); m.AO[:]=1; return m
ALL=[rubbleA,rubbleB,stones,brick,brickHalf,tile,slat,paper,ball,leaves,bottle,can,weed,tuft,rag,glass]
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); R={}
    for f in ALL:
        L=[]
        for q in(1.0,.5,.2): K.setq(q); L.append(f())
        R[f.__name__]=L; print(f.__name__,*[f'{x.tris()}t' for x in L],flush=True)
    blob=bytearray(); h={'props':{k:[enc(m,blob) for m in v] for k,v in R.items()}}; j=json.dumps(h,separators=(',',':')).encode(); j+=b' '*((-len(j))%4); d=gzip.compress(np.uint32(len(j)).tobytes()+j+bytes(blob),9); open(H+'/../../../public/assets/sites/litter.dat','wb').write(d); print(len(d),'bytes')
