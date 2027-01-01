# Loose objects. Every function returns a mesh standing on y=0, front +z, sized to match PROPS in src/sites/plan/kit.js.
import numpy as np, sys, time, hashlib, json
import kit, pack
from kit import *
import kit as K
WD=np.array([.46,.41,.36]); DK=np.array([.27,.23,.20]); SB=np.array([.56,.47,.36]); CLAY=np.array([.66,.42,.31])
HT=dict(stall=2.3,scarves=-.6,bunting=.05,spices=.15,bread=.15,pans=.35,barrel=.88,jarL=.8,jarM=.5,shelf=1.7,tyres=.66,cart=1.2,crateL=.7,crate=.46,bed=.5,sacks=.62,table=.76,firewood=.7,bricks=.62,laundry=2,awning=2.2,door=2,frame=2.1,cabinet=1.25,desk=.75,sandbags=.95,pump=1.45,tank=2,palm=7,palmDead=4,treeDead=2.5,carShell=1.3,ladder=3,sign=.5,poster=.8,blackboard=1.1,wallRug=-1.8,coats=-.9,toolWall=.8,bulb=-.45,meter=1.4,acUnit=.5,cable=.05,roofTank=1.4,stove=1.7,dish=1,drip=1.7,engineStand=.95,axle=.7,plant=.7,curtain=-1.4,lantern=.2,rug=.35,shutter=.8)
PAR=dict(door=('w','h','open','hinge','v','plank','hang','wide'),shutter=('w','h','open','side','broken'),frame=('w','h','gate'),laundry=('len',),awning=('w','d','h','v'),beamFallen=('len','lean'),ladder=('len',),curtain=('w','h'),barrierPole=('len',),bricksFallen=('n',),stakes=('well',),pole=('h',),tyre=('lean',),cable=('len','dy','sag'),bunting=('len','dy','sag'))
def key(p):
    if p['t'] in PAR: q={k:p[k] for k in PAR[p['t']] if k in p}; return p['t']+'_'+hashlib.md5(json.dumps(q,sort_keys=True).encode()).hexdigest()[:5] if q else p['t']
    return p['t']+(str(p['v']) if p.get('v') is not None else '')
def place(p): return (p['x'],p['y'],p['z'],p['yaw'],p['sc'])
def sdfm(fn,lo,hi,h,ratio,ly,c=(.5,.5,.5)):
    import sdf, shells
    o=np.array(lo,float)-2*h; n=np.ceil((np.array(hi)-o)/h).astype(int)+3; X,Y,Z=np.meshgrid(*[o[i]+np.arange(n[i])*h for i in range(3)],indexing='ij'); D=fn(X,Y,Z).astype(np.float32); V,F=sdf.nets(D,o,h); P,F=shells.decimate(np.array(V),np.array(F,int),ratio); N=sdf.grads(D,o,h,P,h*.7).astype(float); g=np.einsum('ij,ij->i',np.cross(P[F[:,1]]-P[F[:,0]],P[F[:,2]]-P[F[:,0]]),N[F].mean(1))
    if g.mean()<0: F=F[:,::-1]
    return M(P=P,N=N,F=F,L=lay(ly,True),C=c)
def rb(X,Y,Z,c,h,r): q=[np.abs(a-b)-d+r for a,b,d in zip((X,Y,Z),c,h)]; return np.sqrt(sum(np.maximum(a,0)**2 for a in q))+np.minimum(np.maximum(np.maximum(q[0],q[1]),q[2]),0)-r
def sag(m,amp): m.P[:,1]+=amp*np.sin(m.P[:,0]*2.3+1)*np.sin(m.P[:,2]*1.9); return m
def plank(w,t,l,c=WD,ax='y',**k): d=dict(x=(l,w,t),y=(w,l,t),z=(w,t,l))[ax]; return box(*d,b=.004,ly='wood',c=np.asarray(c)*rnd(.78,1.2),grain='xyz'.index(ax),wob=.0025,**k)
def cloth2(P,**k): return grid(P,**k)
# ---- metal
def barrel(v=0,rust=1):
    r=.285; pr=[(0,.02),(r-.022,.02),(r-.02,.004),(r-.002,0),(r,.012),(r-.004,.03)]
    for y in(.30,.585): pr+=[(r-.004,y-.028),(r+.009,y-.010),(r+.009,y+.010),(r-.004,y+.028)]
    pr+=[(r-.004,.85),(r,.868),(r-.002,.88),(r-.02,.876),(r-.022,.858),(0,.852)]; m=lathe(pr,26,'metal',np.array([.46,.40,.36]),sharp=50); w=RNG.normal(0,1,3); a=np.arctan2(m.P[:,2],m.P[:,0]); d=np.maximum(0,np.cos(a-1))**6*np.exp(-((m.P[:,1]-.5)/.14)**2)*.035; m.P[:,0]*=1-d/.285; m.P[:,2]*=1-d/.285
    j=[m,lathe([(0,.875),(.03,.875),(.03,.858)],8,'metal',DK).at(.16,0,.05),lathe([(0,.868),(.017,.868),(.017,.855)],8,'metal',DK).at(-.18,0,-.06)]; o=join(j); o.DU=np.clip(.35-o.P[:,1],0,.35)*1.4+(o.P[:,1]>.84)*.45; return o
def barrelLying(): m=barrel(); m.DU*=0; m=m.xf(rot(np.pi/2,'z')@rot(.6,'y')).at(.44,.27,0); m.DU=np.clip(.22-m.P[:,1],0,.3)*3+(m.N[:,1]>.8)*.3; return m
def jerrycan():
    f=lambda X,Y,Z: np.maximum(rb(X,Y,Z,(0,.215,0),(.165,.205,.075),.03),-np.minimum(np.abs(np.abs(Z)-.082)+0*X+np.minimum(np.abs((X-(Y-.21))*.707),np.abs((X+(Y-.21))*.707))*1.0-.012,9)); m=sdfm(f,(-.18,0,-.1),(.18,.44,.1),.016,.35*max(K.Q,.3),'metal',(.36,.36,.29)); L=[m]
    for x in(-.05,0,.05): L.append(tube([(x-.0,.42,-.045+0),(x,.455,-.03),(x,.455,.03),(x,.42,.045)],.008,5,'metal',DK))
    L.append(lathe([(0,.47),(.028,.47),(.03,.42)],8,'metal',DK).at(-.115,0,0)); return join(L).at(0,.01,0)
def bucket(): 
    m=join(lathe([(.105,.0),(.105,.004),(.145,.28),(.152,.285),(.152,.29),(.14,.285),(.10,.012),(0,.012)],16,'metal',(.52,.50,.48)),tube([(.148*np.cos(a),.27+.10*np.sin(a)*.0-.0+.0,.148*np.sin(a)) for a in np.linspace(0,np.pi,9)],.003,4,'metal',DK)); return m
def tyre(lean=0):
    pr=[(.20,.03),(.225,.012),(.29,.0),(.345,.012),(.366,.045),(.370,.105),(.366,.165),(.345,.198),(.29,.21),(.225,.198),(.20,.18),(.235,.165),(.335,.15),(.345,.105),(.335,.06),(.235,.045),(.20,.03)]; m=lathe([(a,b) for a,b in pr][::-1] if 0 else pr,28,'cloth',(.075,.072,.070),sharp=50); a=np.arctan2(m.P[:,2],m.P[:,0]); rr=np.hypot(m.P[:,0],m.P[:,2]); tr=(rr>.355)*(.5+.5*np.sign(np.sin(a*36+m.P[:,1]*60)))*.010; m.P[:,0]*=1-tr/rr; m.P[:,2]*=1-tr/rr
    if m.N[np.argmax(rr)]@m.P[np.argmax(rr)]<0: m.N=-m.N; m.F=m.F[:,::-1]
    m.DU=np.clip((m.N[:,1]>.5)*.55+.25,0,1); 
    if lean: m=m.at(0,-.105,0).rx(1.2).at(0,.36,0)
    return m
def tyres(): L=[]; y=0
def tyres():
    L=[]
    for i in range(3): L.append(tyre().ry(rnd(0,6)).at(rnd(-.05,.05),i*.212,rnd(-.05,.05)))
    return join(L)
def wheel(): # broken cart wheel leaning on a wall
    L=[tube([(.52*np.cos(a),.52*np.sin(a),0) for a in np.linspace(0,2*np.pi,25)],.032,7,'wood',WD,cap=False),tube([(-.09,)*0+(0,0,z) for z in(-.1,-.03,.03,.1)],[.05,.075,.075,.05],10,'wood',DK),tube([(.545*np.cos(a),.545*np.sin(a),0) for a in np.linspace(0,2*np.pi,25)],.012,5,'metal',DK,cap=False)]
    for i in range(10):
        if i in(3,7): continue
        a=i*np.pi/5; L.append(pole((.06*np.cos(a),.06*np.sin(a),0),(.50*np.cos(a),.50*np.sin(a),0),.022,.018,n=6,k=2,c=WD))
    return join(L).rx(-.16).at(0,.55,.08)
def cart(): # two-wheel hand cart, shafts resting on the ground toward +z
    L=[]; 
    for i in range(6): L.append(plank(.17,.026,1.75,ax='z',at=(-.46+i*.183,.56,-.1)))
    for z in(-.85,-.1,.65): L.append(box(1.16,.06,.07,.006,'wood',WD*.8,at=(0,.52,z)))
    for s in(-1,1):
        L.append(pole((s*.42,.50,-.9),(s*.36,.38,1.75),.035,.028,n=8,k=4,c=WD)); 
        for z in(-.9,-.1,.68): L.append(pole((s*.56,.5,z),(s*.60,.93,z),.02,.017,n=6,k=2,c=WD))
        for y in(.70,.90): L.append(plank(.10,.022,1.7,ax='z',at=(s*.60,y,-.1)))
        w=wheel_(.44).ry(np.pi/2).at(s*.70,.44,-.12); L.append(w)
    L.append(box(1.1,.10,.022,.004,'wood',WD*.9,at=(0,.74,-.93))); L.append(tube([(-.76,.44,-.12),(.76,.44,-.12)],.025,8,'metal',DK)); m=join(L); m=m.at(0,-.44,.12).rx(.17).at(0,.44,-.12); m.DU=np.maximum((m.N[:,1]>.7)*.42,np.clip(.2-m.P[:,1],0,1)*2); return m
def wheel_(R):
    L=[lathe([(R-.07,-.035),(R,-.035),(R,.035),(R-.07,.035),(R-.07,-.035)],26,'wood',WD*.85).rx(np.pi/2),lathe([(R,-.03),(R+.012,-.03),(R+.012,.03),(R,.03)],26,'metal',DK).rx(np.pi/2),tube([(0,0,z) for z in(-.11,-.05,.05,.11)],[.045,.08,.08,.045],10,'wood',DK)]
    for i in range(10): a=i*np.pi/5; L.append(pole((.06*np.cos(a),.06*np.sin(a),0),((R-.06)*np.cos(a),(R-.06)*np.sin(a),0),.022,.018,n=6,k=2,c=WD))
    return join(L)
# ---- wood
def crate_(a,h,b,open_=False,c=WD):
    L=[]; n=max(2,int(round(h/.14))); ph=h/n
    for i in range(n):
        y=(i+.5)*ph
        for s in(-1,1): L.append(box(2*a,ph-.012,.018,.003,'wood',c*rnd(.75,1.2),at=(0,y,s*(b-.012)),wob=.003)); L.append(box(.018,ph-.012,2*b-.03,.003,'wood',c*rnd(.75,1.2),at=(s*(a-.012),y,0),grain=2,wob=.003))
    for sx in(-1,1):
        for sz in(-1,1): L.append(box(.05,h,.02,.003,'wood',c*.85,at=(sx*(a-.03),h/2,sz*(b+.006)))); L.append(box(.02,h,.05,.003,'wood',c*.85,at=(sx*(a+.006),h/2,sz*(b-.03))))
    m=int(round(2*b/.15)); 
    for i in range(m):
        if not(open_ and i>0): L.append(box(2*a+.02,.018,2*b/m-.010,.003,'wood',c*rnd(.8,1.2),at=(0,h+.004 if not open_ else h+.01,-b+(i+.5)*2*b/m),grain=0,wob=.003))
        L.append(box(2*a-.04,.016,2*b/m-.01,.003,'wood',c*.7,at=(0,.02,-b+(i+.5)*2*b/m),grain=0))
    m=join(L); m.DU=(m.N[:,1]>.8)*.45+np.clip(.1-m.P[:,1],0,.1)*4; return m
def crate(): return crate_(.41,.445,.29)
def crateL(): return crate_(.59,.70,.43,c=WD*.9)
def crateOpen(): return crate_(.41,.39,.29,True)
def cargoCrate(): m=join(crate_(.54,.60,.44,c=WD*.95),*[box(.05,.62,.012,.003,'metal',DK,at=(x,.31,s*.462)) for x in(-.3,.3) for s in(-1,1)]); return m
def tableLow():
    L=[plank(.145,.03,1.06,ax='x',at=(0,.295,-.30+i*.15)).xf(rot(np.pi/2,'x'),(0,0,0)) if 0 else box(1.06,.03,.142,.004,'wood',WD*rnd(.8,1.1),at=(0,.30,-.30+i*.15),grain=0,wob=.002) for i in range(5)]
    for x in(-.45,.45):
        for z in(-.28,.28): L.append(box(.06,.285,.06,.006,'wood',WD*.8,at=(x,.1425,z)))
    L+=[box(.9,.05,.022,.003,'wood',WD*.8,at=(0,.25,s*.28)) for s in(-1,1)]; m=join(L); m.DU=(m.N[:,1]>.8)*.3; return m
def table():
    L=[box(1.22,.034,.148,.004,'wood',WD*rnd(.8,1.1),at=(0,.72,-.30+i*.15),grain=0,wob=.002) for i in range(5)]
    for x in(-.52,.52):
        for z in(-.29,.29): L.append(box(.065,.70,.065,.006,'wood',WD*.8,at=(x,.35,z)))
    L+=[box(1.04,.09,.022,.003,'wood',WD*.8,at=(0,.655,s*.29)) for s in(-1,1)]+[box(.022,.09,.58,.003,'wood',WD*.8,at=(s*.52,.655,0),grain=2) for s in(-1,1)]; m=join(L); m.DU=(m.N[:,1]>.8)*.4; return m
def tableBroken():
    m=table(); m=m.xf(rot(.52,'z')); m=m.at(0,-m.P[:,1].min(),0); return join(m,pole((-.5,.05,.4),(.2,.04,.55),.03,n=5,k=2,c=WD*.8))
def stool(): L=[lathe([(0,.37),(.15,.37),(.165,.38),(.165,.395),(.15,.405),(0,.405)],16,'wood',WD)]; return join(L+[pole((.10*np.cos(a),.37,.10*np.sin(a)),(.15*np.cos(a),0,.15*np.sin(a)),.02,.016,n=6,k=2,c=WD*.8) for a in(.5,2.6,4.7)])
def chairBroken():
    L=[box(.40,.03,.40,.005,'wood',WD,at=(0,.42,0))]+[pole((x*.17,0 if (x,z)!=(1,1) else .30,z*.17),(x*.17,.42 if z>0 else .88,z*.17),.019,n=6,k=2,c=WD*.8) for x in(-1,1) for z in(-1,1)]+[box(.36,.07,.018,.003,'wood',WD,at=(0,y,-.17)) for y in(.62,.78)]; m=join(L).xf(rot(1.42,'x')@rot(.5,'y')); return m.at(0,-m.P[:,1].min(),0)
def bench(): L=[box(1.38,.045,.17,.006,'wood',WD*rnd(.8,1.1),at=(0,.40,z),grain=0,wob=.004) for z in(-.09,.09)]+[box(.05,.38,.30,.006,'wood',WD*.8,at=(x,.19,0)) for x in(-.55,.55)]+[box(1.1,.06,.03,.004,'wood',WD*.7,at=(0,.2,0))]; m=join(L); m.DU=(m.N[:,1]>.8)*.4; return m
def shelf(): # rough shelf with pots and tins
    L=[box(.045,1.68,.30,.005,'wood',WD*.85,at=(s*.49,.84,0)) for s in(-1,1)]; ys=[.12,.52,.92,1.32,1.64]
    for i,y in enumerate(ys): L.append(box(.96,.028,.30,.004,'wood',WD*rnd(.8,1.1),at=(0,y,0),grain=0,wob=.004).xf(rot(rnd(-.02,.02) if i!=2 else -.10,'z')))
    for y in(.134,.534,1.334):
        x=-.38
        while x<.38:
            k=rnd(); s=rnd(.55,.95)
            if k<.4: L.append(pot_(.075*s+.02,.17*s+.03).at(x,y,rnd(-.05,.05)))
            elif k<.6: L.append(lathe([(0,0),(.045,0),(.045,.12),(.04,.125),(0,.125)],10,'metal',(.4,.37,.33)).at(x,y,rnd(-.05,.05)))
            elif k<.75: L.append(box(.12,.10,.16,.004,'wood',WD*rnd(.7,1.2),at=(x,y+.05,0)))
            x+=rnd(.13,.24)
    m=join(L); m.DU=(m.N[:,1]>.8)*.5; return m
def wallShelf(): L=[box(.9,.028,.2,.004,'wood',WD,at=(0,0,-.10+.0),grain=0,wob=.004)]+[box(.03,.16,.03,.003,'wood',WD*.8,at=(x,-.08,-.17)) for x in(-.35,.35)]+[pot_(.06,.13).at(-.25,.014,-.1),pot_(.05,.11).at(.05,.014,-.09),lathe([(0,0),(.045,0),(.045,.12),(0,.12)],10,'metal',(.4,.37,.33)).at(.27,.014,-.1)]; return join(L).at(0,0,.20)
def bed(): # charpoy: rope strung frame with a blanket
    L=[]; 
    for x in(-.90,.90):
        for z in(-.40,.40): L.append(lathe([(.028,0),(.035,.05),(.03,.12),(.04,.2),(.034,.32),(.042,.40),(.03,.455),(0,.46)],9,'wood',WD*.8).at(x,0,z))
    for z in(-.40,.40): L.append(pole((-.93,.38,z),(.93,.38,z),.028,n=8,k=4,bend=.008,c=WD))
    for x in(-.90,.90): L.append(pole((x,.38,-.42),(x,.38,.42),.026,n=8,k=3,c=WD))
    u,v=np.meshgrid(np.linspace(-1,1,seg(22,6)),np.linspace(-1,1,seg(12,5)),indexing='ij'); s=.055*(1-u**4)*(1-v**4); P=np.stack([u*.88,.385-s,v*.38],-1); L.append(grid(P,'reed',(.62,.56,.46),uvs=np.stack([v*1.0,u*2.2],-1)))
    n=RNG.normal(0,1,2); uu=.22+(u+1)*.35; vv=v*.55; y=.405-.045*(1-np.clip(uu,-1,1)**4)*(1-np.clip(vv/.4,-1,1)**4)-.33*np.clip(np.abs(vv)-.40,0,1)**1*2.2+.012*np.sin(uu*17+vv*4)+.008*np.sin(vv*23+uu*3); zz=np.sign(vv)*np.minimum(np.abs(vv),.435); L.append(grid(np.stack([uu*.95-.1,y,zz],-1),'cloth',np.array([.50,.40,.33])*.8,off=.012)); L.append(cushion(.20,.07,.30).at(-.66,.40,0)); m=join(L); m.DU=(m.N[:,1]>.7)*.35; return m
def chest(): m=join(box(.88,.36,.50,.008,'wood',WD*.62,at=(0,.19,0)),box(.90,.10,.52,.02,'wood',WD*.68,at=(0,.43,0)),*[box(.05,.47,.53,.004,'metal',DK,at=(x,.235,0)) for x in(-.32,.32)],box(.08,.09,.02,.004,'metal',DK,at=(0,.36,.262)),*[box(.06,.03,.4,.004,'wood',WD*.5,at=(x,.012,0)) for x in(-.35,.35)]); m.DU=(m.N[:,1]>.8)*.4; return m
def planks(): return join(*[box(rnd(.14,.2),.028,rnd(1.4,2.4),.004,'wood',WD*rnd(.7,1.2),at=(0,0,0),grain=2,wob=.006).ry(rnd(-.5,.5)).at(rnd(-.35,.35),.02+i*.026,rnd(-.2,.2)) for i in range(6)])
def planksWall(): return join(*[box(rnd(.13,.2),rnd(1.5,2.3),.028,.004,'wood',WD*rnd(.7,1.2),at=(0,0,0),grain=1,wob=.006).rz(rnd(-.12,.12)).rx(-.20).at(i*.17-.3,1.0,.26) for i in range(4)])
def beamFallen(len=3.2,lean=0):
    m=pole((-len/2,0,0),(len/2,0,0),.085,.068,n=10,k=6,bend=.05,c=WD*.85); m=join(m,*[pole((x,0,.06),(x+rnd(.05,.15),rnd(.0,.06),.16),.018,.008,n=5,k=2,c=WD*.7) for x in(-len*.2,len*.27)]); m=m.rz(lean) if lean else m; m=m.at(0,.075-m.P[:,1].min()-.075-.02,0); m.DU=np.clip(.12-m.P[:,1],0,.12)*4; return m
def ladder(len=3.4): # leaning toward -z (wall behind)
    L=[pole((s*.21,0,0),(s*.17,len,0),.032,.026,n=8,k=5,bend=.02,c=WD) for s in(-1,1)]+[pole((-.25,y,.0),(.25,y+rnd(-.02,.02),0),.018,n=6,k=2,c=WD*.9) for y in np.arange(.3,len-.1,.31)]+[lathe([(.034,-.02),(.041,0),(.034,.02)],8,'reed',(.5,.45,.35)).at(s*.19,y,0) for s in(-1,1) for y in np.arange(.3,len-.1,.62)]; return join(L).rx(-.23).at(0,0,.80)
def door(w=1.2,h=2.0,open=1.6,hinge=1,v=0,plank=0,hang=0,wide=0,**k):
    c=[WD*.95,np.array([.33,.42,.44])*.85,WD*.72][v%3]; n=max(4,int(w/.17)); L=[]; pw=w/n
    for i in range(n):
        if v==2 and i==n-2: hh=h*.62
        else: hh=h-(rnd(0,.05) if rnd()<.4 else 0)
        L.append(box(pw-.008,hh,.034,.004,'wood',c*rnd(.75,1.18),at=((i+.5)*pw,.02+hh/2+(h-hh if v==2 and i==n-2 else 0),0),wob=.003))
    for y in(.32,h*.52,h-.28): L.append(box(w-.04,.11,.03,.005,'wood',c*.85,at=(w/2,y,-.032),grain=0,wob=.003)); L.append(box(w*.55,.035,.006,.001,'metal',DK,at=(w*.30,y,.021)))
    L.append(tube([(w-.10,.98,.02),(w-.10,1.0,.055),(w-.10,1.10,.055),(w-.10,1.12,.02)],.008,5,'metal',DK)); m=join(L)
    if hang: m=m.rz(-.045)
    # leaf starts at the hinge and closes toward the other jamb; opening swings toward +z
    m=m.ry(-open) if hinge<0 else m.xf(rot(np.pi,'y')).ry(open)
    m=m.at(hinge*(w/2+.03),0,0); m.DU=np.clip(.12-m.P[:,1],0,.12)*4; return m
def frame(w=1.3,h=2.15,gate=0):
    if gate: L=[pole((s*(w/2+.02),-.3,0),(s*(w/2+.02),h+.12,0),.085,.075,n=9,k=5,bend=.02,c=WD*.85) for s in(-1,1)]+[pole((-w/2-.35,h,0),(w/2+.35,h+.03,0),.08,.07,n=9,k=5,bend=.03,c=WD*.85)]; return join(L)
    return join(*[box(.065,h-.03,.12,.007,'wood',WD*.85,at=(s*(w/2-.02),h/2,0),wob=.004) for s in(-1,1)],box(w+.02,.07,.13,.007,'wood',WD*.85,at=(0,h-.03,0),grain=0,wob=.004),box(w,.05,.15,.007,'wood',WD*.75,at=(0,.115,0),grain=0,wob=.004))
def doorFallen(): m=door(1.1,1.9,0,-1,2); return m.at(.58,-.95,0).rx(-np.pi/2+.03).at(0,.07,0)
def shutter(w=.9,h=.85,open=2.,side=1,broken=0): # one leaf, hinged at the side jamb, folds out toward +z against the facade
    W=w/2+.02; n=3; pw=W/n; L=[box(pw-.006,h,.026,.003,'wood',np.array([.36,.44,.45])*rnd(.7,1.05),at=((i+.5)*pw,h/2,0),wob=.003) for i in range(n) if not(broken and i==1)]+[box(W-.03,.07,.022,.003,'wood',np.array([.36,.44,.45])*.75,at=(W/2,y,-.022),grain=0) for y in(.13,h-.13)]; m=join(L); L2=[]
    for s,o in((side,open),(-side,open*.92+.15)):
        q=m.copy(); q=q.ry(-o) if s<0 else q.xf(rot(np.pi,'y')).ry(o)
        if broken and s!=side: q=q.xf(rot(.22*s,'z'))
        L2.append(q.at(s*w/2,0,.015))
    return join(L2) if not broken else join(L2)
def pole_(h=2.85): return pole((0,-.05,0),(0,h,0),.085,.075,n=11,k=6,bend=.03,c=WD*.85)
def firewood():
    L=[]; 
    for r in range(5):
        for i in range(8-(r%2)): y=.07+r*.135; z=-.30+(i+.5*(r%2))*.085*1.0; L.append(pole((-.42+rnd(-.12,.1)+(i%2)*0,y,z),(.42+rnd(-.1,.14),y+rnd(-.02,.02),z+rnd(-.03,.03)),rnd(.032,.055),n=7,k=3,bend=.02,c=WD*rnd(.65,1.2)))
    for i in range(16): z=rnd(-.28,.28); L.append(pole((rnd(-.8,-.2),rnd(.02,.68),z),(rnd(.2,.85),rnd(.05,.72),z+rnd(-.1,.1)),rnd(.012,.024),.008,n=5,k=4,bend=.05,c=WD*rnd(.6,1.1)))
    return join(L)
def hoe(): return join(pole((0,0,.38),(0,1.4,.03),.018,n=7,k=4,bend=.02,c=WD),box(.16,.004,.18,.001,'metal',DK).rx(.5).at(0,1.42,.1))
def cableDrum(): return join(*[lathe([(0,0),(.55,0),(.55,.05),(0,.05)],24,'wood',WD).xf(rot(np.pi/2,'z')).at(x,.55,0) for x in(-.27,.32)],lathe([(.26,-.29),(.26,.29)],16,'wood',WD*.8).xf(rot(np.pi/2,'z')).at(0,.55,0))
def desk(): L=[box(1.4,.035,.7,.005,'wood',WD*.9,at=(0,.735,0),grain=0),box(.02,.7,.66,.004,'metal',(.36,.37,.35),at=(-.67,.35,0)),box(.42,.68,.62,.008,'metal',(.36,.37,.35),at=(.46,.37,0)),box(1.0,.36,.012,.003,'metal',(.36,.37,.35),at=(-.2,.5,-.31))]+[box(.36,.19,.012,.004,'metal',(.40,.41,.38),at=(.46,y,.316)) for y in(.17,.38,.59)]+[box(.12,.015,.02,.004,'metal',DK,at=(.46,y+.04,.33)) for y in(.17,.38,.59)]; m=join(L); m.DU=(m.N[:,1]>.8)*.6; return m
def cabinet(): L=[box(.78,1.22,.42,.008,'metal',(.36,.38,.36),at=(0,.63,0))]+[box(.355,1.14,.012,.004,'metal',(.40,.42,.39),at=(-.19,.63,.216)),box(.355,1.14,.012,.004,'metal',(.40,.42,.39)).at(.1775,0,0).ry(-.7).at(.012,.63,.216),box(.02,.1,.02,.004,'metal',DK,at=(-.05,.65,.23))]; m=join(L); m.DU=(m.N[:,1]>.8)*.6; return m
# ---- clay
def pot_(r,h,c=None,neck=.55,open_=True):
    c=CLAY*rnd(.75,1.1) if c is None else c; p=[(0,0),(r*.55,0),(r*.80,h*.14),(r*.98,h*.36),(r,h*.50),(r*.90,h*.68),(r*.66,h*.82),(r*neck,h*.88),(r*neck*1.02,h*.94),(r*(neck+.16),h*.985),(r*(neck+.16),h),(r*(neck+.04),h),(r*neck*.86,h*.92),(r*neck*.86,h*.8),(r*.5,h*.62),(0,h*.55)]; m=lathe(p,20,'concrete',c,sharp=60); m.C*=(1-.25*(m.P[:,1]<h*.16))[:,None]; m.MA=np.clip((m.P[:,1]>h*.5)*(np.hypot(m.P[:,0],m.P[:,2])<r*neck*.88)*2.,0,1); return m
def jarL(): m=pot_(.262,.80,CLAY*rnd(.8,1),.46); return join(m,*[tube([(s*.115,.70,0),(s*.20,.72,0),(s*.225,.62,0),(s*.205,.55,0)],.016,6,'concrete',CLAY*.9) for s in(-1,1)])
def jarM(): return pot_(.195,.50,CLAY*rnd(.75,1),.5)
def potS(): return pot_(.10,.18)
def bowls(): b=lambda r: lathe([(0,.0),(r*.45,0),(r*.9,r*.42),(r,r*.62),(r*.95,r*.62),(r*.8,r*.40),(0,.02)],16,'concrete',CLAY*rnd(.7,1.2)); return join(b(.11).at(-.18,0,.05),b(.09).at(.12,0,-.10),b(.075).at(.02,0,.16),lathe([(0,0),(.05,0),(.055,.10),(.03,.14),(.03,.16),(.02,.16),(0,.13)],12,'metal',(.45,.43,.40)).at(.26,0,.08))
def potBroken():
    m=pot_(.2,.46,CLAY*.9); c=m.P[m.F].mean(1); a=np.arctan2(c[:,2],c[:,0]); m.F=m.F[c[:,1]<.26+.07*np.sin(a*5)+.05*np.sin(a*11)]; m=prune(m); b=m.copy(); b.N=-b.N; b.F=b.F[:,::-1]; b.P-=m.N*.012; L=[m,b]
    for i in range(9): r=rock(rnd(.04,.09),.008,rnd(.03,.07),'concrete',CLAY*rnd(.8,1.1),1,3,.02); L.append(r.ry(rnd(0,6)).rz(rnd(-.2,.2)).at(rnd(-.45,.45),.012,rnd(-.45,.45)))
    return join(L)
def basket(): m=lathe([(0,0),(.17,0),(.215,.12),(.235,.26),(.245,.30),(.23,.31),(.215,.28),(.19,.1),(0,.03)],22,'reed',(.52,.46,.36),urep=3); return join(m,tube([(.238*np.cos(a),.30,.238*np.sin(a)) for a in np.linspace(0,2*np.pi,20)],.016,6,'reed',(.45,.40,.3),cap=False))
def kettle(): return join(lathe([(0,0),(.08,0),(.095,.03),(.09,.09),(.06,.13),(.05,.135),(.02,.15),(.015,.17),(0,.172)],16,'metal',(.22,.21,.20)),tube([(.08,.05,0),(.13,.08,0),(.15,.13,0)],[.018,.013,.010],7,'metal',(.22,.21,.20)),tube([(-.06,.12,0),(-.05,.19,0),(.05,.19,0),(.06,.12,0)],.005,5,'metal',DK))
def lantern(): return join(lathe([(0,0),(.065,0),(.07,.03),(.05,.05),(.04,.055),(.05,.09),(.05,.15),(.035,.19),(.04,.2),(.045,.215),(.02,.235),(0,.24)],14,'metal',(.42,.36,.32)),tube([(-.06,.06,0),(-.075,.15,0),(-.05,.26,0),(0,.30,0),(.05,.26,0),(.075,.15,0),(.06,.06,0)],.004,5,'metal',DK))
def bricks(): # neat stack of mud bricks, some missing
    L=[]
    for r in range(5):
        for i in range(3):
            for j in range(2+(r%2==0)*0):
                if r==4 and rnd()<.45: continue
                L.append(box(.345,.112,.33 if 0 else .165*2-.01,.012,'plaster',np.array([.40,.37,.34])*rnd(.8,1.1),at=(-.36+i*.36+rnd(-.012,.012),.06+r*.122,-.175+j*.35+rnd(-.012,.012)),tri=True,wob=.006))
    m=join(L); m.DU=(m.N[:,1]>.8)*.3+np.clip(.1-m.P[:,1],0,.1)*4; return m
def bricksFallen(n=0):
    L=[]
    for i in range(26 if not n else 34):
        r=abs(RNG.normal(0,.62)); a=rnd(0,6.28); s=rnd(.45,1); b=box(.17+.19*s,.11,.165,.022,'plaster',np.array([.39,.355,.32])*rnd(.78,1.12),tri=True,wob=.016) if rnd()<.62 else rock(rnd(.05,.14),rnd(.04,.09),rnd(.05,.12),'plaster',(.40,.36,.32),1,5,.08); b.L[:]=lay('plaster',True); b=b.xf(rot(rnd(0,6),'y')@rot(RNG.normal(0,.35),'x')@rot(RNG.normal(0,.35),'z')); L.append(b.at(r*np.cos(a),.05+max(0,.30-r*.4)*rnd(0,1)*.9,r*np.sin(a)))
    for i in range(30): r=abs(RNG.normal(0,.8)); a=rnd(0,6.28); s=rnd(.012,.035); L.append(rock(s,s*.7,s,'plaster',(.40,.36,.32),0 if K.Q<.9 else 1,2,.1).at(r*np.cos(a),s*.4,r*np.sin(a)))
    m=join(L); m.DU=np.clip(.10-m.P[:,1],0,.1)*4.5+(m.N[:,1]>.6)*.32; return m
def stones(): L=[]; return join(*[rock(s:=rnd(.05,.17),s*rnd(.5,.8),s*rnd(.7,1.1),'concrete',np.array([.50,.42,.34]),2,7,.05).ry(rnd(0,6)).at(RNG.normal(0,.9),s*.22,RNG.normal(0,.9)) for i in range(13)]).dust(.18)
def rubble(): m=bricksFallen(); m.L[:]=lay('concrete',True); m.C=m.C*1.15; return m
def trough(): 
    f=lambda X,Y,Z: np.maximum(rb(X,Y,Z,(0,.23,0),(.93,.24,.31),.04)+.012*np.sin(X*7+Y*5)*np.sin(Z*9+X*3),-rb(X,Y,Z,(0,.40,0),(.80,.24,.20),.06)); m=sdfm(f,(-.96,0,-.35),(.96,.5,.35),.035,.30*max(K.Q,.3),'concrete',(.50,.44,.37)); u,v=np.meshgrid([-.8,.8],[-.2,.2],indexing='ij'); s=grid(np.stack([u,u*0+.27,v],-1),'dirt',two=False,off=0,flip=True); s.L[:]=lay('dirt',True); s.DU[:]=1; m.DU=np.clip(.15-m.P[:,1],0,.15)*4; return join(m,s)
# ---- soft things
def bag(a,b,c,ly='cloth',col_=SB,small=0,fill=1.0,torn=0.0): # slumped burlap sandbag: soft shoulders, sewn ends, tied corners, dust in the folds
    nu,nv=seg(6 if small else 9,5),seg(9 if small else 11,5); u=np.linspace(-1,1,nu); th=np.linspace(0,2*np.pi,nv+1); U,T=np.meshgrid(u,th,indexing='ij'); p=RNG.uniform(0,6,6); fill=float(np.clip(fill,.62,1.08)); torn=float(np.clip(torn,0,1))
    end=np.clip((np.abs(U)-.58)/.42,0,1); body=1-.16*end**1.15; pinch=1-.70*end**1.35; ear=np.clip((np.abs(U)-.86)/.14,0,1)
    n=2.35; cz=np.sign(np.cos(T))*np.abs(np.cos(T))**(2/n); sy=np.sign(np.sin(T))*np.abs(np.sin(T))**(2/n)
    seam=np.exp(-(np.sin(T)**2)/.028); side=np.exp(-(np.cos(T)**2)/.045)
    wr=1+.040*np.sin(T*3+p[0]+U*5)+.030*np.sin(U*9+p[1])*np.abs(U)+.022*np.sin(T*6+U*4+p[2])
    X=U*a*(1-.05*ear); Y=sy*b*body*pinch*wr*fill; Z=cz*c*body*(.62+.38*pinch)*wr*(.90+.10*fill)
    sag=(1-np.clip(sy,0,1)**2)*(1-.35*end)*(.50+.50*np.cos(U*2.1+p[3])**2); Y=Y-.34*b*fill*sag
    Y=np.where(sy<0, np.maximum(Y,-b*.30*fill), Y*(.86+.10*fill)); Z=Z*(1-.08*np.clip(-sy,0,1))
    Y=np.where(sy>0.55, Y*.90, Y)
    X=X+np.sign(U+1e-9)*(.028*a*ear)*(.5+.5*np.cos(T+p[4])); Y=Y+.018*b*ear*np.sin(T+p[5]); Z=Z*(1-.42*ear)+.014*c*ear*np.cos(2*T)
    Y=Y+.016*b*seam*(1-.4*end); Z=Z+.012*c*side*np.sign(cz+1e-9)*(1-end)
    if torn>0: dent=torn*np.exp(-((U-.10)/.28)**2-((sy-.1)/.55)**2); Y=Y-.055*b*dent; Z=Z*(1-.18*dent); X=X+.015*a*dent
    cc=np.broadcast_to(np.asarray(col_*rnd(.80,1.16),float), U.shape+(3,)).copy(); cc*=(1-.18*seam*(1-.3*end))[...,None]; cc*=(1-.12*ear)[...,None]; cc*=(1-.08*np.clip(-sy,0,1))[...,None]
    m=grid(np.stack([X,Y,Z],-1),ly,cc,two=False,off=0)
    if (m.N*m.P).sum(1).mean()<0: m.N=-m.N; m.F=m.F[:,::-1]
    m.P[:,1]+=b*.48*fill; fold=np.clip(.52-m.N[:,1],0,1); m.DU=np.maximum(m.DU,.12+.32*fold+.18*np.clip(.07-m.P[:,1],0,.07)/.07); return m
def sack(): return bag(.33,.115,.22,fill=rnd(.88,1.02)).dust(.16)
def sacks(): return join(*[bag(.32,.10,.21,col_=SB*rnd(.7,1.1),fill=rnd(.78,1.04),torn=.55 if i in(2,6) else 0).ry(rnd(-.22,.22)).rz(rnd(-.08,.08)).at(x,y,z) for i,(x,y,z) in enumerate([(-.30,0,-.21),(.32,0,-.2),(-.31,0,.21),(.30,0,.22),(-.2,.18,-.17),(.28,.18,-.12),(0,.18,.2),(.05,.34,.0)])]).dust(.18)
def sandbags():
    L=[]
    for r in range(6):
        o=(r%2)*.23+rnd(-.01,.01); y=r*.154
        for zi,z in enumerate((-.150,.150)):
            n=4+(1 if r%2==0 else 0)
            for i in range(n):
                x=-.93+i*.438+o
                if x>1.0 or (r==5 and rnd()<.35): continue
                fill=rnd(.76,1.04) if not (r in(1,4) and i==1 and zi==0) else rnd(.64,.78)
                torn=.65 if (r*3+i+zi)%8==0 else 0
                aa,bb,cc=.242*rnd(.95,1.05),.068*rnd(.94,1.06)*(.88+.12*fill),.158*rnd(.95,1.05)
                L.append(bag(aa,bb,cc,col_=np.array([.50,.41,.30])*rnd(.80,1.12),small=1,fill=fill,torn=torn).ry(rnd(-.09,.09)).rz(rnd(-.04,.04)).rx(rnd(-.03,.03)).at(x+rnd(-.014,.014),y+rnd(-.005,.005),z+rnd(-.012,.012)))
    m=join(L); m.DU=np.clip(np.maximum(m.DU,(m.N[:,1]>.45)*.26+np.clip(.22-m.P[:,1],0,.22)*2.0),0,1); return m
def cushion(a,b,c,col_=(.45,.24,.18)):
    P,F=ico(2 if K.Q>.4 else 1); s=np.sign(P)*np.abs(P)**.55; s[:,1]=P[:,1]*np.clip((1-np.abs(s[:,0])**3)*(1-np.abs(s[:,2])**3),.12,1); p=s*np.array([a,b,c]); p[:,1]+=b; N=normals(p,F); return M(P=p,N=N,F=F,L=lay('cloth'),C=np.array(col_)*rnd(.8,1.2),UV=boxuv(p,N,'cloth',0))
def cushions(): return join(cushion(.30,.075,.24,(.40,.20,.15)).ry(.1).at(-.32,0,0),cushion(.28,.07,.24,(.30,.31,.30)).ry(-.2).at(.33,0,.05),cushion(.26,.08,.22,(.50,.40,.26)).rx(-.9).at(.0,.10,-.22))
def rug_(v):
    W,D=[(2.0,1.35),(2.2,1.3),(1.8,1.2),(1.7,1.15)][v]; u,w=np.meshgrid(np.linspace(0,1,seg(26,8)),np.linspace(0,1,seg(18,6)),indexing='ij'); p=RNG.uniform(0,6,4); y=.012+.010*np.maximum(0,np.sin(u*15+w*4+p[0]))*np.sin(w*6+p[1])**2+.03*np.maximum(0,(u-.93)/.07)*np.sin(w*4+p[2])**2; X=(u-.5)*W+.03*np.sin(w*7+p[3]); Z=(w-.5)*D+.03*np.sin(u*9+p[2]); uv=np.stack([w*.488+.006+(v%2)*.5,u*.488+.006+(v//2)*.5],-1); m=grid(np.stack([X,y,Z],-1),'rug',(.5,.5,.5),uvs=uv,two=False,off=0,flip=True); L=[m]
    for s in(0,1):
        for i in range(seg(40,8)): z=(i+.5)/seg(40,8)-.5; x=(s-.5)*W; d=1 if s else -1; L.append(M(P=[[x,.012,z*D-.008],[x,.012,z*D+.008],[x+d*.06,.006,z*D+rnd(-.02,.02)]],N=[0,1,0],F=[[0,1,2],[0,2,1]],L=lay('cloth'),C=(.6,.5,.38)))
    m=join(L); m.DU=np.clip(.10+.20*np.sin(m.P[:,0]*3+p[0])*np.sin(m.P[:,2]*4+p[1]),0,.4); return m
def rug0(): return rug_(0)
def rug1(): return rug_(1)
def rug2(): return rug_(2)
def rug3(): return rug_(3)
def rugRolled(): t=np.linspace(0,4*np.pi,seg(40,14)); r=.045+.0055*t; X,T=np.meshgrid(np.linspace(-.65,.65,4),np.arange(len(t)),indexing='ij'); P=np.stack([X,.115+r[T]*np.sin(t[T]),r[T]*np.cos(t[T])],-1); uv=np.stack([X*.35+.25,t[T]/(4*np.pi)*.45+.02],-1); return grid(P,'rug',(.5,.5,.5),uvs=uv,off=.01)
def heap(a,h,b,c,k=3,sd=0): # crumpled blanket
    u,w=np.meshgrid(np.linspace(-1,1,seg(26,8)),np.linspace(-1,1,seg(24,8)),indexing='ij'); p=RNG.uniform(0,6,8); r=np.sqrt(u*u+w*w); y=h*np.clip(1-r**2,0,1)**.8*(.75+.25*np.sin(u*5+p[0]+w*3)); f=.028*np.sin(u*9+3*np.sin(w*4+p[1])+p[2])+.02*np.sin(w*13+2*np.sin(u*6+p[3])); y=np.maximum(y+f*np.clip(1.25-r,0,1),.006); return grid(np.stack([u*a*(1+.1*np.sin(w*5+p[4])),y,w*b*(1+.1*np.sin(u*6+p[5]))],-1),'cloth',c,two=False,off=0,flip=True)
def blanketHeap(): return heap(.42,.16,.34,(.34,.27,.22))
def curtain(w=1.2,h=1.7): u,v=np.meshgrid(np.linspace(0,1,seg(26,8)),np.linspace(0,1,seg(14,5)),indexing='ij'); W=w*.62; P=np.stack([-w/2+u*W*(1+.12*v),-v*h,.045*np.sin(u*27)*(.5+.5*v)+.03*np.sin(u*9+v*2)],-1); return join(grid(P,'cloth',(.42,.27,.20),sway=.35*v**1.5),pole((-w/2-.05,.01,0),(w/2+.05,.01,0),.014,n=6,k=2,c=WD))
def cloth_strip(x0,x1,y,h,c,p):
    u,v=np.meshgrid(np.linspace(0,1,seg(14,6)),np.linspace(0,1,seg(12,5)),indexing='ij'); s=y-.02*np.sin(u*np.pi); return grid(np.stack([x0+(x1-x0)*u+.03*np.sin(v*3+p)*v,s-v*h*(1+.04*np.sin(u*9+p)),.035*np.sin(u*11+p)*v+.05*np.sin(v*4+u*3+p)*v],-1),'cloth',c,sway=.55*v**1.3)
def laundry(len=4.6):
    L=[pole((s*len/2,-.3,0),(s*(len/2+.06),2.15,0),.042,.034,n=8,k=5,bend=.03,c=WD*.9) for s in(-1,1)]; t=np.linspace(-1,1,14); yl=lambda x: 2.02-.16*(1-(x/(len/2))**2); L.append(tube([(q*len/2,yl(q*len/2),0) for q in t],.006,4,'reed',(.4,.35,.28),cap=False)); x=-len/2+.35; cols=[(.52,.47,.40),(.34,.36,.38),(.44,.30,.24),(.55,.52,.47),(.37,.33,.25)]; i=int(rnd(0,5))
    while x<len/2-.7: w=rnd(.55,1.1); L.append(cloth_strip(x,min(x+w,len/2-.2),yl(x+w/2)+.012,rnd(.7,1.2),np.array(cols[i%5]),rnd(0,6))); x+=w+rnd(.08,.3); i+=1
    L+=[pole((s*(len/2+.75),0,.05),(s*(len/2+.05),2.0,0),.006,n=4,k=2,ly='reed',c=(.4,.35,.28)) for s in(-1,1)]; return join(L)
def awning(w=3.6,d=2.6,h=2.3,v=0): # poles and patched sackcloth, sagging between them; back edge higher
    L=[]; 
    for sx in(-1,1): L.append(pole((sx*(w/2-.08),-.3,d/2-.08),(sx*(w/2-.02),h-.12,d/2-.05),.045,.036,n=8,k=5,bend=.035,c=WD*.9)); L.append(pole((sx*(w/2-.08),-.3,-d/2+.08),(sx*(w/2-.04),h+.14,-d/2+.06),.045,.036,n=8,k=5,bend=.035,c=WD*.9))
    L+=[pole((-w/2-.15,y,z),(w/2+.15,y+.03,z),.034,.028,n=7,k=5,bend=.03,c=WD*.85) for y,z in((h-.12,d/2-.05),(h+.14,-d/2+.06))]+[pole((x,h+.16,-d/2-.1),(x+rnd(-.05,.05),h-.09,d/2+.15),.022,.017,n=6,k=4,bend=.03,c=WD*.8) for x in np.linspace(-w/2+.4,w/2-.4,4)]
    u,q=np.meshgrid(np.linspace(0,1,seg(30,9)),np.linspace(0,1,seg(22,7)),indexing='ij'); X=(u-.5)*(w+.16); Z=(q-.5)*(d+.30); sg=.10*np.sin(u*np.pi*5)**2*np.sin(q*np.pi)+.05*np.sin(q*np.pi*2+u*5)**2; Y=h+.185-.26*q-sg-.22*np.clip((q-.93)/.07,0,1)*(1+.3*np.sin(u*21)); hole=((u-.68)/.10)**2+((q-.55)/.13)**2+.35*np.sin(u*40)*np.sin(q*33)<1; hole|=((u-.12)/.05)**2+((q-.9)/.16)**2<1; mk=~(hole[:-1,:-1]&hole[1:,1:]); base=np.array([(.54,.46,.35),(.33,.27,.22)][v%2]); cc=np.broadcast_to(base,X.shape+(3,)).copy(); cc[(u>.33)&(u<.52)]*=.80; cc[(q>.5)&(u>.75)]*=1.18
    if v%2: cc*=np.where((np.floor(u*13)%3)==0,1.7,1.)[...,None]
    L.append(grid(np.stack([X,Y,Z],-1),'cloth',cc,mask=mk,sway=.22*np.sin(u*np.pi)*np.sin(q*np.pi)+.32*np.clip((q-.93)/.07,0,1))); 
    for i in range(7): x=rnd(-w/2,w/2); L.append(cloth_strip(x,x+rnd(.08,.2),h-.13,rnd(.1,.3),base*.9,rnd(0,6)).at(0,0,d/2+.13))
    m=join(L); m.DU=(m.N[:,1]>.6)*(m.P[:,1]>h-.4)*.22; return m
def hay(): 
    f=box(1.08,.40,.70,.05,'reed',(.47,.43,.33),at=(0,.21,0),grain=0,wob=.02); L=[f]+[tube([(x,.0,-.355),(x,.415,-.36),(x,.418,.36),(x,.0,.355)],.006,4,'reed',(.4,.33,.22)) for x in(-.28,.28)]
    n=seg(260,20)
    for i in range(n): k=RNG.integers(0,3); s=RNG.choice([-1,1]); p=np.array([rnd(-.54,.54),rnd(.02,.41),rnd(-.35,.35)]); p[k]=[s*.54,.41 if s>0 else .3,s*.35][k]; d=RNG.normal(0,1,3); d[k]=abs(d[k])*s*.4; L.append(blade(p,p+d/np.linalg.norm(d)*rnd(.05,.14),.004,(.52,.47,.35)))
    m=join(L); return m
def blade(a,b,w,c,ly='reed'): a=np.array(a);b=np.array(b); d=b-a; s=np.cross(d,[.3,1,.2]); s=s/(np.linalg.norm(s)+1e-9)*w; n=np.cross(d,s); n/=np.linalg.norm(n)+1e-9; n=n if n[1]>0 else -n; return M(P=[a-s,a+s,b],N=n*.7+np.array([0,.3,0]),F=[[0,1,2],[0,2,1]],L=lay(ly),C=np.array(c)*rnd(.7,1.2),UV=[[0,0],[.02,0],[.01,.2]])
def straw(): 
    L=[]
    for i in range(seg(330,30)): p=np.array([RNG.normal(0,.55),rnd(.004,.03),RNG.normal(0,.45)]); a=rnd(0,6.28); L.append(blade(p,p+np.array([np.cos(a),rnd(-.02,.08),np.sin(a)])*rnd(.08,.22),.0035,(.54,.48,.35)))
    return join(L)
def sackSpill(): return sack()
def rope(): 
    t=np.linspace(0,6*np.pi,seg(70,20)); r=.16+.03*np.sin(t*.9); return tube(np.stack([r*np.cos(t),.015+t/(6*np.pi)*.06+.008*np.sin(t*5),r*np.sin(t)],1),.011,5,'reed',(.52,.45,.34))
def bundle(): m=cushion(.42,.15,.26,(.30,.25,.22)); a=[tube([(x,.30*np.sin(q)*.52+.15,.265*np.cos(q)) for q in np.linspace(0,2*np.pi,16)],.012,5,'reed',(.45,.38,.28),cap=False) for x in(-.2,.2)]; w=np.exp(-((np.abs(m.P[:,0])-.2)/.05)**2); m.P[:,1]=.15+(m.P[:,1]-.15)*(1-.10*w); m.P[:,2]*=1-.10*w; return join(m,*a)
def saddle(): return join(cushion(.34,.12,.24,(.36,.22,.15)),pole((-.16,.12,0),(-.24,.38,0),.05,.035,n=9,k=4,c=WD*.6),pole((.16,.12,0),(.26,.34,0),.05,.035,n=9,k=4,c=WD*.6),cushion(.26,.05,.30,(.50,.36,.22)).at(0,.18,0))
def pouch(): # plain field dressing pouch: rolled khaki cloth, strap, flap
    k=np.array([.40,.40,.29]); f=lambda X,Y,Z: rb(X,Y,Z,(0,.05,0),(.115,.05,.075),.028)-.004*np.sin(X*40)*np.sin(Z*50); m=sdfm(f,(-.13,0,-.09),(.13,.11,.09),.010,.45*max(K.Q,.35),'cloth',k); m.L[:]=lay('cloth'); m.UV=boxuv(m.P,m.N,'cloth',0); u,v=np.meshgrid(np.linspace(-.1,.1,8),np.linspace(0,1,9),indexing='ij'); fl=grid(np.stack([u*(1-.12*v**3),np.where(v<.55,.1045+.004*np.sin(v*6),.1045-(v-.55)*.115),np.where(v<.55,-.07+v*.27,.0785)],-1),'cloth',k*.88,off=.006); return join(m,fl,box(.026,.10,.004,.001,'cloth',k*.62,at=(0,.052,.0835)),box(.034,.022,.006,.002,'metal',DK,at=(0,.052,.087)),tube([(-.115,.06,0),(-.17,.075,.02),(-.19,.02,.05),(-.12,.006,.13),(.02,.006,.15),(.14,.006,.12),(.18,.03,.04),(.115,.06,0)],[.009]*8,5,'cloth',k*.7),lathe([(0,.0),(.028,0),(.030,.004),(.030,.10),(.028,.104),(0,.104)],14,'cloth',(.62,.59,.52)).xf(rot(np.pi/2,'z')).at(.055,.128,-.012))
# ---- concrete and steel
def block(): m=box(1.2,.8,.6,.03,'concrete',(.5,.5,.5),at=(0,.4,0),tri=True,wob=.01); return join(m,*[tube([(x,.79,-.06),(x,.86,-.05),(x,.86,.05),(x,.79,.06)],.012,6,'metal',DK) for x in(-.35,.35)]).dust(0)
def blockS(): return join(*[box(.39,.19,.19,.01,'concrete',np.array([.5,.5,.5])*rnd(.8,1.1),at=(x+rnd(-.02,.02),y,z),tri=True,wob=.004) for x,y,z in[(-.2,.095,-.1),(.2,.095,-.1),(-.2,.095,.1),(.2,.095,.1),(-.1,.29,0)]])
def jersey():
    f=lambda X,Y,Z: np.maximum(np.abs(X)-1.0,np.maximum(np.abs(Z)-np.where(Y<.08,.24,np.where(Y<.32,.24-(Y-.08)*.46,.13-(Y-.32)*.09)),np.maximum(-Y,Y-.82)))*.8+.006*np.sin(X*9+Y*7)*np.sin(Y*11+Z*8)+np.where((np.abs(X)>.86)&(Y>.66),.035*np.sin(X*13+Z*17+2)**2+.02,0); return sdfm(f,(-1.03,0,-.27),(1.03,.85,.27),.028,.22*max(K.Q,.3),'concrete')
def pump_(v): # generic mechanical dispenser, no lettering
    c=np.array([(.52,.34,.27),(.40,.44,.42)][v]); L=[box(.62,.12,.42,.01,'concrete',(.45,.45,.45),at=(0,.06,0)),box(.56,.80,.36,.02,'metal',c,at=(0,.52,0)),box(.60,.46,.40,.025,'metal',c*1.1,at=(0,1.17,0)),box(.52,.30,.012,.004,'metal',(.17,.17,.17),at=(0,1.19,.202)),box(.40,.10,.014,.003,'metal',(.55,.53,.48),at=(0,1.24,.206)),box(.40,.07,.014,.003,'metal',(.55,.53,.48),at=(0,1.12,.206)),box(.46,.62,.010,.004,'metal',c*.82,at=(0,.50,.184)),box(.05,.03,.02,.004,'metal',DK,at=(.17,.55,.195)),box(.07,.16,.12,.01,'metal',DK,at=(.315,.98,.02))]
    L.append(tube([(.33,1.05,.02),(.40,1.0,.05),(.46,.70,.10),(.44,.38,.14),(.40,.25,.14),(.36,.45,.09),(.34,.80,.04),(.335,.93,.02)] if not v else [(.33,1.05,.02),(.42,.9,.05),(.48,.4,.12),(.52,.03,.2),(.65,.02,.4),(.85,.02,.45)],.016,7,'cloth',(.09,.085,.08))); m=join(L); m.DU=(m.N[:,1]>.8)*.5+np.clip(.18-m.P[:,1],0,.2)*3; return m
def pump(): return pump_(0)
def pump1(): m=pump_(1); return m
def lampPost(): return join(pole((0,-.2,0),(.10,5.0,.03),.055,.035,n=9,k=6,ly='metal',c=(.45,.42,.38)),tube([(.10,4.95,.03),(.2,5.2,.03),(.55,5.28,.03),(.9,5.22,.03)],.02,7,'metal',(.45,.42,.38)),lathe([(0,.02),(.05,.02),(.16,-.07),(.15,-.075),(0,-.03)],12,'metal',(.4,.37,.33)).at(.95,5.2,.03),lathe([(0,.12),(.16,.10),(.17,0)],10,'concrete',(.45,.45,.45)))
def sheet_(w,l,c,bend=.25): u,v=np.meshgrid(np.linspace(0,1,seg(64,16)),np.linspace(0,1,seg(9,4)),indexing='ij'); p=RNG.uniform(0,6,3); X=(u-.5)*w; Z=(v-.5)*l; y=.014*np.sin(u*w/.076*2*np.pi)+bend*np.clip(v-.6,0,1)**2*2*np.sin(u*2+p[0])**2+bend*.6*np.clip(.2-u,0,1)**1.5*2; return grid(np.stack([X,y+.03,Z],-1),'metal',c,off=.003,uvs=np.stack([X,Z],-1))
def scrapSheet(): return join(sheet_(.8,1.9,(.44,.38,.34)).ry(.3),sheet_(.8,1.4,(.36,.30,.26),.1).ry(-.7).at(.3,.06,.2)).dust(.2)
def sheet(): return sheet_(.8,1.8,(.44,.38,.34),.35).dust(.2)
def signFrame(): return join(*[pole((x,-.3,0),(x+.02,2.3,.03),.04,n=8,k=3,ly='metal',c=(.4,.36,.32)) for x in(-.7,.7)],box(1.7,.05,.05,.006,'metal',(.4,.36,.32),at=(0,2.25,0)),box(1.7,.05,.05,.006,'metal',(.4,.36,.32),at=(0,1.35,0)),sheet_(.5,.9,(.46,.42,.38),.2).rx(1.45).at(-.45,1.8,.04))
def barrierPole(len=6.2): m=tube([(x,1.0+.02*x-.012*(x-3)**2*.3,0) for x in np.linspace(-3.6,len-3,12)],.05,10,'metal',(.55,.50,.46)); x=m.P[:,0]; m.C*=np.where((np.floor(x/.6)%2)[:,None]>0,np.array([1.02,.62,.50]),1.12); return join(m,box(.5,.36,.34,.02,'concrete',(.45,.45,.45),at=(-3.55,.95,0),tri=True),box(.52,1.05,.52,.03,'concrete',(.5,.5,.5),at=(-3.0,.45,0),tri=True),box(.10,1.0,.10,.008,'metal',DK,at=(len-3.1,.42,0)))
def carShell_(v): # stripped, burnt saloon body, wheels gone, resting on sills
    def f(X,Y,Z):
        z=Z; hw=.80-.04*np.abs(z/2.1)**4; body=rb(X,Y,z,(0,.52,0),(.80,.30,2.06),.10); ho=np.where(z>0,.80-.10*np.clip((z-.7)/1.3,0,1),.80-.05*np.clip((-z-1.2)/.8,0,1)); body=np.maximum(body,Y-ho); t=np.clip((Y-.78)/.5,0,1); cab=np.maximum(np.maximum(np.abs(X)-(.76-.17*t),Y-1.30+.05*(X/.6)**2),np.maximum(z-(.62-.50*t),-z-(1.12-.34*t))); cab=np.maximum(cab,.7-Y)*.85
        o=np.minimum(body,cab); inn=np.maximum(np.maximum(np.maximum(np.abs(X)-(.735-.17*t),np.maximum(z-(.66-.50*t),-z-(1.05-.34*t))),Y-1.265),.34-Y); o=np.maximum(o,-inn); eng=np.maximum(np.maximum(np.abs(X)-.66,np.abs(z-1.35)-.52),.40-Y); seam=np.minimum(np.minimum(np.abs(np.abs(X)-.66)+np.maximum(0,.70-Y)*9,np.abs(z+1.16)+np.maximum(0,np.abs(X)-.66)*9),np.abs(z-.74)+np.maximum(0,np.abs(X)-.68)*9); o=np.maximum(o,-(seam-.014+np.maximum(0,.74-Y)*3))
        side=np.maximum(np.maximum(.84-Y,Y-1.215),np.maximum(z-(.50-.50*t),-z-(.95-.30*t))); pil=np.abs(z+.12)-.035; o=np.maximum(o,-np.maximum(side,-pil)); fr=np.maximum(np.maximum(np.abs(X)-(.66-.14*t),Y-1.21),np.maximum(.86-Y,-(z-.05))); o=np.maximum(o,-fr); re=np.maximum(np.maximum(np.abs(X)-(.64-.14*t),Y-1.20),np.maximum(.88-Y,(z+.62))); o=np.maximum(o,-re)
        if v: do=np.maximum(np.maximum(np.maximum(.28-Y,Y-.9),np.abs(z-.22)-.40),-X+.55); o=np.maximum(o,-do)
        for zc in(1.32,-1.28): o=np.maximum(o,-(np.maximum(np.hypot(z-zc,Y-.30)-.345,.52-np.abs(X))))
        return o+.004*np.sin(X*8+z*5)*np.sin(Y*9+z*7)+.03*np.exp(-((X-.75)**2+(Y-.6)**2+(z+.6)**2)/.05)
    m=sdfm(f,(-.85,.15,-2.1),(.85,1.36,2.1),.025,.15*max(K.Q,.22),'metal',(.40,.36,.34)); m=m.at(0,-.20,0); L=[m]; L+=[box(1.5,.10,.07,.02,'metal',(.40,.36,.33),at=(0,.28,s*2.08),wob=.02) for s in(-1,1)]
    L+=[box(.86,.15,.03,.008,'metal',(.10,.095,.09),at=(0,.415,2.055))]+[box(.8,.012,.035,.002,'metal',(.36,.33,.31),at=(0,.37+i*.045,2.06),grain=0) for i in range(3)]+[lathe([(.10,0),(.10,.05),(.085,.05),(.075,.0),(0,-.03)],16,'metal',(.16,.15,.14)).rx(np.pi/2).at(s*.60,.42,2.05) for s in(-1,1)]+[box(.24,.10,.02,.006,'metal',(.16,.09,.08),at=(s*.60,.44,-2.06)) for s in(-1,1)]+[box(.42,.10,.015,.004,'metal',(.22,.21,.20),at=(0,.42,-2.065))]
    for z in(1.32,-1.28): L.append(tube([(-.7,.12,z),(.7,.12,z)],.035,8,'metal',DK)); L+=[lathe([(0,-.05),(.13,-.05),(.14,.0),(.05,.05),(0,.05)],12,'metal',DK).xf(rot(s*np.pi/2,'z')).at(s*.66,.12,z) for s in(-1,1)]
    L+=[tube([(x,.40+.0,z0),(x,.75,z0-.05)],.012,5,'metal',DK) for x in(-.35,.35) for z0 in(-.2,)]; m=join(L); m.DU=np.clip(.16-m.P[:,1],0,.2)*4+(m.N[:,1]>.75)*.42; return m
def carShell(): return carShell_(0)
def carShell1(): return carShell_(1)
def tank(): # horizontal cylinder on saddles, axis z, 1.05 r centre 1.05
    pr=[(0,-1.32),(.5,-1.30),(.85,-1.20),(1.0,-1.05)]+[(1.0+(.012 if i%2 else 0),y) for i,y in enumerate(np.linspace(-1.0,1.0,2))]+[(1.0,1.05),(.85,1.20),(.5,1.30),(0,1.32)]; m=lathe(pr,34,'metal',(.38,.35,.32),urep=6).rx(np.pi/2).at(0,1.12,0); m.L[:]=lay('metal',True); L=[m]+[lathe([(1.0,-.03),(1.016,-.03),(1.016,.03),(1.0,.03)],34,'metal',DK).rx(np.pi/2).at(0,1.12,z) for z in(-.9,0,.9)]; L+=[box(1.5,.34,.10,.01,'metal',(.38,.33,.30),at=(0,.17,z)) for z in(-.8,.8)]+[lathe([(0,.16),(.26,.16),(.27,.12),(.24,.10),(.24,0)],18,'metal',(.42,.37,.33)).at(0,2.08,.3),tube([(0,.13,1.1),(0,.05,1.35),(0,-.3,1.4),(0,-3.6,1.4)],.035,8,'metal',(.42,.36,.32))]; m=join(L); m.DU=(m.N[:,1]>.7)*.4; return m
def engine(): # radial engine, half buried
    L=[lathe([(0,-.28),(.26,-.26),(.30,-.1),(.30,.12),(.22,.26),(.10,.36),(.10,.5),(0,.5)],18,'metal',(.36,.35,.34)).rx(np.pi/2)]
    for i in range(9):
        a=i*2*np.pi/9; pr=[(.0,.26)]+sum([[(.115,.30+k*.032),(.115,.312+k*.032),(.092,.314+k*.032),(.092,.328+k*.032)] for k in range(8 if K.Q>.8 else 0)],[])+[(.10,.57),(.09,.64),(0,.66)]; L.append(lathe(pr,12,'metal',(.34,.32,.31)).rz(a-np.pi/2)); L.append(tube([(.33*np.cos(a+.1),.33*np.sin(a+.1),.08),(.62*np.cos(a+.1),.62*np.sin(a+.1),.10)],.012,5,'metal',DK))
    m=join(L).rx(.5).ry(.3).at(0,.42,0); m.DU=np.clip(.30-m.P[:,1],0,.3)*2.4+(m.N[:,1]>.6)*.3; return m
def prop(): # bent airscrew
    L=[lathe([(0,.25),(.07,.22),(.12,.10),(.13,-.05),(0,-.08)],14,'metal',(.40,.38,.36))]
    for i in range(3):
        u,v=np.meshgrid(np.linspace(0,1,seg(16,6)),np.linspace(-1,1,7),indexing='ij'); ch=.10+.07*np.sin(np.clip(u*1.1,0,1)*np.pi)**.8; tw=1.1-.8*u; b=(.55 if i==0 else .12)*u**2.2; X=v*ch*np.cos(tw); Z=v*ch*np.sin(tw)+b; Y=.08+u*1.5*(1-.15*b); g=grid(np.stack([X,Y,Z],-1),'alu',(.40,.39,.38),off=.03); L.append(g.rz(i*2.094+.5))
    m=join(L).rx(-1.15).at(0,.32,0); m.DU=np.clip(.22-m.P[:,1],0,.3)*3; return m
def seatRow(): # folding troop seat: tube frame and torn canvas
    L=[]; T_=(.36,.35,.33)
    for z in(-.45,.45): L+=[tube([(-.2,0,z),(-.2,.40,z),(-.24,.80,z)],.016,7,'metal',T_),tube([(.2,0,z),(.2,.40,z),(-.2,.40,z)],.016,7,'metal',T_)]
    L+=[tube([(x,y,-.47),(x,y,.47)],.014,7,'metal',T_) for x,y in((-.2,.40),(.2,.40),(-.24,.80),(-.22,.5))]; u,v=np.meshgrid(np.linspace(0,1,8),np.linspace(0,1,seg(16,6)),indexing='ij'); mk=np.ones((7,u.shape[1]-1),bool); mk[4:,u.shape[1]//2:u.shape[1]//2+max(1,u.shape[1]//5)]=0; L.append(grid(np.stack([-.2+u*.4,.41-.05*np.sin(u*np.pi)-.02*np.sin(v*9)**2,(v-.5)*.9],-1),'cloth',(.36,.36,.27),mask=mk)); L.append(grid(np.stack([-.225-.02*u-.03*np.sin(u*np.pi),.5+u*.3,(v-.5)*.9],-1),'cloth',(.36,.36,.27))); return join(L)
def panelScrap(): 
    L=[]
    for i in range(3): u,v=np.meshgrid(np.linspace(0,1,seg(12,5)),np.linspace(0,1,seg(12,5)),indexing='ij'); p=RNG.uniform(0,6,4); w,l=rnd(.5,1.1),rnd(.5,1.0); r=1+.18*np.sin(u*9+p[0])*(np.abs(v-.5)*2)**4+0; X=(u-.5)*w+.08*np.sin(v*8+p[1])*(np.abs(u-.5)*2)**5; Z=(v-.5)*l+.08*np.sin(u*9+p[2])*(np.abs(v-.5)*2)**5; Y=.02+.16*(u-.3)**2+.12*np.maximum(0,v-.75)*3*np.sin(u*3+p[3])**2; L.append(grid(np.stack([X,Y,Z],-1),'alu',(.46,.45,.44),off=.004).ry(rnd(0,6)).at(rnd(-.5,.5),i*.03,rnd(-.5,.5)))
    return join(L).dust(.22)
# ---- plants
def frond(L_,c,droop,n,w=.024,ll=.42,dead=0,q=1.):
    t=np.linspace(0,1,9 if K.Q>.8 else 6); X=L_*(t-.10*t**2*droop); Y=L_*(.42*t*(1-dead)-droop*.62*t**2.0); C=np.stack([X,Y,0*t],1); L=[tube(C,.022*(1-t)+.004,5 if K.Q>.8 else 3,'bark',np.array(c)*.95,cap=False)]; s=np.linspace(.13,.995,n); px=np.interp(s,t,X); py=np.interp(s,t,Y); P=[];N=[];F=[];CC=[];S=[]
    for k in range(n):
        for sd in(-1,1):
            a=s[k]; l=ll*(np.sin(np.clip(a*1.02,0,1)*np.pi)**.55*.8+.25)*rnd(.8,1.1)*(rnd(.35,1) if dead else 1); fw=.55+.65*a; d=np.array([fw*.8,.34-(.95 if dead else .45)*rnd(.6,1.25),sd*1.]); d/=np.linalg.norm(d); o=np.array([px[k],py[k],0]); m=o+d*l*.55+np.array([0,.02,0]); e=o+d*l+np.array([0,-(.16 if not dead else .28)*l/ll*rnd(.6,1.3),0]); b=np.array([1,0,0])*w*.5; nrm=np.cross(d,b)*sd; nrm=nrm/np.linalg.norm(nrm); nrm=nrm if nrm[1]>0 else -nrm; i=len(P); P+=[o-b*.5,o+b*.5,m+b,m-b,e]; N+=[nrm]*5; f=[[i,i+1,i+2],[i,i+2,i+3],[i+3,i+2,i+4]] if K.Q>.5 else [[i,i+1,i+4]]; F+=f+[g[::-1] for g in f]; cc=np.array(c)*rnd(.75,1.2)*(1 if rnd()>.12 else np.array([1.5,1.2,.8])); CC+=[cc]*5; S+=[a]*5
    L.append(M(P=P,N=N,F=F,L=lay('reed'),C=CC,UV=np.tile([[0,0],[.03,0],[.03,.25],[0,.25],[.015,.5]],(len(P)//5,1)))); m=join(L); m.SW=np.clip(m.P[:,0]/L_,0,1)**1.3*.85+(np.abs(m.P[:,2])>.05)*.08; return m
def palm_(v,dead=False):
    H=[6.2,5.2,6.9][v]; lean=[.5,.95,.25][v]; t=np.linspace(0,1,seg(22,7)); C=np.stack([lean*t**1.6,H*t,.18*np.sin(t*3+v)],1); r=.21-.075*t+.10*np.exp(-t*14)+.035*np.exp(-((t-.97)/.05)**2); tr=tube(C,r,14,'bark',(.5,.48,.46),cap=True,noise=.02,urep=1); L=[tr]; top=C[-1]
    for i in range(seg(34,8)): # stubs of cut fronds
        a=i*2.4; k=rnd(.72,.99); p=np.array([np.interp(k,t,C[:,j]) for j in range(3)]); rr=np.interp(k,t,r); d=np.array([np.cos(a),0,np.sin(a)]); L.append(pole(p+d*rr*.7,p+d*(rr+rnd(.07,.16))+np.array([0,rnd(.08,.2),0]),.035,.018,n=5,k=2,ly='bark',c=(.55,.5,.45),noise=0))
    n=(seg(30,12) if not dead else 5); 
    for i in range(n):
        a=i*2.39996+rnd(-.2,.2); k=i/n; pitch=1.15-1.25*k+rnd(-.1,.1); f=frond(rnd(2.1,2.7)*(.75+.3*np.sin(k*np.pi)),(.215,.265,.130) if rnd()>.18 else (.42,.36,.19),.55+.75*k,int(40*max(K.Q,.3)) if K.Q>.5 else 11,.030 if K.Q>.8 else .085 if K.Q>.5 else .13); f=f.rz(pitch-.35).ry(a); L.append(f.at(*(top+np.array([0,.06-.1*k,0])))) 
    for i in range(seg(20,6) if not dead else seg(16,6)): # dry skirt
        a=i*2.39996+1; f=frond(rnd(1.2,2.0),np.array([.50,.40,.26])*rnd(.7,1.1),1.0,int(24*max(K.Q,.3)) if K.Q>.5 else 7,.026 if K.Q>.8 else .06 if K.Q>.5 else .09,.34,1); f=f.rz(-rnd(1.0,1.42)).ry(a); f.SW*=.45; L.append(f.at(*(top+np.array([0,-.10-rnd(0,.35),0]))))
    m=join(L); m.AO=np.clip(.45+.55*np.clip(np.hypot(m.P[:,0]-top[0],m.P[:,2]-top[2])/1.1+(m.P[:,1]<H-1.4),0,1),0,1); m.DU=np.clip(.25-m.P[:,1],0,.3)*2.5; return m
def palm0(): return palm_(0)
def palm1(): return palm_(1)
def palm2(): return palm_(0)
def palmDead_(v): m=palm_(v,True) if v!=2 else None; return m
def palmDead0(): return palm_(1,True).xf(sc=.8)
def palmDead1():
    t=np.linspace(0,1,seg(14,5)); C=np.stack([.3*t**2,3.9*t,.1*np.sin(t*3)],1); m=tube(C,.20-.05*t,14,'bark',(.50,.47,.44),noise=.02); top=C[-1]; return join(m,*[pole(top+np.array([np.cos(a)*.09,-.1,np.sin(a)*.09]),top+np.array([np.cos(a)*.13,rnd(.05,.4),np.sin(a)*.13]),.05,.01,n=4,k=2,ly='bark',c=(.45,.38,.3)) for a in np.arange(8)*.785])
def palmDead2(): return palm_(1,True).xf(sc=.85)
def palmLog(): m=tube([(-2.2,.17,0),(-1,.18,.03),(.4,.17,-.04),(2.2,.15,.02)],[.20,.18,.165,.16],14,'bark',(.52,.48,.44),noise=.03); m.DU=np.clip(.14-m.P[:,1],0,.2)*4+(m.N[:,1]>.8)*.2; return m
def frondFallen(): return join(*[frond(rnd(1.6,2.2),np.array([.52,.42,.27]),.25,int(30*max(K.Q,.35)),.024 if K.Q>.5 else .06,.34,1).at(-1,0,0).xf(np.array([[1,0,0],[0,.10,0],[0,0,1.]])).ry(rnd(0,6)).at(rnd(-.3,.3),.03+i*.025,rnd(-.3,.3)) for i in range(3)])
def branchy(o,d,l,r,n,c,L,spread=.6):
    d=d/np.linalg.norm(d); e=o+d*l; m=(o+e)/2+RNG.normal(0,l*.07,3); L.append(tube([o,m,e],[r,r*.85,r*.62],max(3,min(9,int(r*160))) if K.Q>.5 else 3,'wood',np.array(c)*rnd(.85,1.1),cap=n==0,noise=.04))
    if n==0: return
    for i in range(3 if rnd()<.45 else 2): q=d+RNG.normal(0,spread,3); q[1]+=.10; branchy(e-d*l*rnd(0,.25)*(i>0),q,l*rnd(.62,.82),r*.60,n-1,c,L,spread)
def treeDead(): L=[]; branchy(np.array([0,-.1,0.]),np.array([.12,1,.05]),1.35,.13,5 if K.Q>.8 else 4 if K.Q>.5 else 3,(.50,.47,.44),L,.55); return join(L)
def brush(): 
    L=[]
    for i in range(seg(15,6)): a=rnd(0,6.28); branchy(np.array([rnd(-.05,.05),0,rnd(-.05,.05)]),np.array([np.cos(a)*.8,rnd(.5,1.1),np.sin(a)*.8]),rnd(.16,.26),.010,3 if K.Q>.8 else 2,(.40,.33,.27),L,.45)
    return join(L)
def stakes(well=0):
    if well: # forked posts, crossbar, rope and bucket over a well
        L=[pole((s*1.35,-.4,0),(s*1.15,2.15,0),.075,.06,n=9,k=5,bend=.03,c=WD) for s in(-1,1)]+[pole((s*1.17,2.0,0),(s*1.30,2.35,.02),.045,.035,n=7,k=2,c=WD) for s in(-1,1)]+[pole((-1.45,2.18,0),(1.45,2.20,0),.055,.05,n=9,k=5,bend=.03,c=WD*.9),lathe([(0,-.06),(.13,-.06),(.10,0),(.13,.06),(0,.06)],14,'wood',DK).xf(rot(np.pi/2,'z')).at(0,2.0,0),tube([(.1,2.1,0),(.11,1.5,.02),(.1,1.0,0)],.010,5,'reed',(.5,.43,.32),cap=False),lathe([(0,0),(.11,0),(.15,.30),(.14,.30),(.10,.02),(0,.02)],14,'metal',(.42,.36,.32)).at(.1,.72,0)]; return join(L)
    return join(*[pole((i*1.1-1.6,-.2,rnd(-.15,.15)),(i*1.1-1.6+rnd(-.1,.1),rnd(.9,1.2),rnd(-.1,.1)),.03,.022,n=6,k=3,bend=.03,c=WD) for i in range(4)],tube([(-1.6,.9,0),(-.5,.78,0),(.6,.82,0),(1.7,.9,0)],.007,4,'reed',(.4,.35,.27)))
def firepit():
    L=[rock(s:=rnd(.09,.15),s*.75,s*.9,'concrete',np.array([.34,.31,.29]),2,7,.05).ry(rnd(0,6)).at(.46*np.cos(a),s*.4,.46*np.sin(a)) for a in np.arange(11)*.571]; r=np.linspace(0,1,5)[:,None]; th=np.linspace(0,2*np.pi,17)[None]; g=grid(np.stack([.42*r*np.cos(th),.035*(1-r**2)+.01*np.sin(th*5)*r,.42*r*np.sin(th)],-1),'dirt',(.16,.155,.155),two=False,off=0); 
    if g.N[:,1].mean()<0: g.N=-g.N; g.F=g.F[:,::-1]
    L.append(g); L+=[pole((rnd(-.3,.3),.05,rnd(-.3,.3)),(rnd(-.3,.3),.10,rnd(-.3,.3)),.03,.022,n=6,k=3,c=(.10,.095,.09)) for i in range(6)]; return join(L)
# ---- town life: signs, goods, wall things, roof things, workshop (all made up; no lettering, no emblems)
PN=lambda c: np.clip(np.array(c,float)*1.35,0,1) # paint tone for the neutral layers
def disc(x,y,r,c,z=.03,t=.008,n=18): return lathe([(0,t),(r,t),(r,0)],n,'concrete',PN(c)).rx(np.pi/2).at(x,y,z)
def bar(x,y,w,h,c,a=0,z=.03,t=.008): return box(w,h,t,.002,'concrete',PN(c)).rz(a).at(x,y,z+t/2)
def sign_(v):
    bg=[(.13,.23,.23),(.42,.33,.19),(.52,.50,.45),(.34,.15,.11),(.17,.22,.28),(.21,.26,.18)][v]; fg=[(.66,.60,.46),(.16,.10,.06),(.10,.30,.28),(.66,.60,.48),(.68,.56,.28),(.66,.62,.50)][v]; W,Hh=1.5,.50; ink=np.array(fg)
    L=[box(W,Hh,.022,.003,'wood',PN(np.array(bg)*1.15),at=(0,Hh/2,.02),grain=0,wob=.003)]+[box(W+.05,.045,.045,.005,'wood',WD*.8,at=(0,y,.022),grain=0,wob=.004) for y in(0,Hh)]+[box(.045,Hh,.045,.005,'wood',WD*.8,at=(s*(W/2),Hh/2,.022),grain=1) for s in(-1,1)]+[box(.03,.10,.03,.002,'metal',DK,at=(s*.55,-.03,.0)) for s in(-1,1)]
    y=Hh/2; q=-.42
    if v==0: L+=[disc(q,y-.04,.115,ink),bar(q,y+.09,.13,.05,ink),bar(q,y+.125,.19,.03,ink),disc(q+.27,y-.08,.07,(.60,.24,.07)),disc(q+.40,y-.08,.07,(.60,.24,.07)),disc(q+.335,y+.02,.07,(.60,.24,.07))]
    elif v==1: L+=[disc(q,y-.02,.12,ink),bar(q,y+.11,.12,.035,ink),bar(q+.16,y+.02,.13,.035,ink,.7),bar(q-.16,y,.035,.15,ink),bar(q-.13,y+.07,.09,.03,ink),bar(q-.13,y-.07,.09,.03,ink),bar(q+.42,y-.06,.13,.10,ink),bar(q+.42,y-.13,.21,.02,ink)]+[bar(q+.38+i*.045,y+.07,.012,.09,ink,.15) for i in range(3)]
    elif v==2: L+=[bar(q,y-.05,.22,.11,ink),bar(q,y+.02,.27,.035,ink),bar(q,y-.13,.13,.03,ink),bar(q+.09,y+.09,.03,.22,ink,-.6),*[bar(q+.36+.05*np.cos(a),y+.05*np.sin(a),.10,.05,(.16,.33,.16),a) for a in(.5,1.6,2.7)],bar(q+.36,y-.09,.018,.14,(.16,.33,.16))]
    elif v==3: L+=[disc(q,y,.145,ink),disc(q,y,.085,np.array(bg),z=.036),disc(q,y,.04,ink,z=.042)]+[bar(q+.155*np.cos(a),y+.155*np.sin(a),.05,.05,ink,a) for a in np.arange(8)*np.pi/4]+[bar(q+.42,y,.32,.045,ink,.6),disc(q+.30,y-.085,.055,ink),disc(q+.545,y+.09,.055,ink)]
    elif v==4: L+=[bar(q,y-.05,.36,.05,ink),bar(q-.17,y-.02,.03,.20,ink),bar(q+.17,y-.05,.03,.13,ink),bar(q-.10,y+.0,.10,.05,ink),disc(q+.45,y,.075,ink)]+[bar(q+.45+.125*np.cos(a),y+.125*np.sin(a),.05,.016,ink,a) for a in np.arange(10)*np.pi/5]
    else: L+=[bar(q-.095,y,.19,.17,ink,.10),bar(q+.095,y,.19,.17,ink,-.10),bar(q,y-.01,.012,.18,np.array(bg)*.6,z=.04),bar(q+.42,y,.035,.26,(.60,.40,.12),-.7),bar(q+.42,y,.05,.035,(.3,.1,.05),-.7,z=.036)]
    for i,w in enumerate((.50,.34,.42)[:2 if v%2 else 3]): L.append(bar(.36+w/2-.25,y+.11-i*.11,w,.026,ink*.92)) # painted lines, worn
    m=join(L); m.C*=(.82+.22*np.array([np.sin(p[0]*9+v)*np.sin(p[1]*13) for p in m.P]))[:,None]; m.DU=np.clip((m.N[:,1]>.6)*.5+.10,0,1); return m
def poster_(v): # sun-bleached paper: fields and blocks of colour, no writing
    W,Hh=[(.62,.84),(.55,.80),(.80,.58)][v]; u,q=np.meshgrid(np.linspace(-.5,.5,seg(14,5)),np.linspace(0,1,seg(14,5)),indexing='ij'); z=.004+.010*np.sin(u*7+v)*np.sin(q*5+1)**2+.03*np.clip(q-.9,0,1)*np.clip(u-.2,0,1)*12; c=PN((.62,.57,.46)); L=[grid(np.stack([u*W,q*Hh,z],-1),'concrete',c,off=.003)]
    pal=[[(.46,.20,.10),(.13,.26,.28),(.55,.42,.18)],[(.16,.30,.24),(.50,.16,.10),(.30,.32,.34)],[(.34,.40,.26),(.16,.30,.40),(.52,.40,.22)]][v]
    if v==0: L+=[bar(0,Hh*.72,W*.8,Hh*.30,pal[1],z=.012,t=.003),disc(-.08,Hh*.72,.10,pal[2],z=.016,t=.003),bar(0,Hh*.40,W*.8,.03,pal[0],z=.012,t=.003)]+[bar(-.02,Hh*(.30-i*.07),W*(.70-.12*(i%2)),.014,(.25,.22,.20),z=.012,t=.003) for i in range(3)]
    elif v==1: L+=[bar(-W*.2+i%2*W*.4,Hh*(.76-(i//2)*.24),W*.32,Hh*.18,pal[i%3],z=.012,t=.003) for i in range(6)]
    else: L+=[bar(0,Hh*.5,W*.88,Hh*.84,pal[1],z=.012,t=.003),disc(-.16,Hh*.56,.14,pal[0],z=.016,t=.002),disc(.0,Hh*.44,.10,pal[2],z=.017,t=.002),disc(.20,Hh*.60,.11,pal[0],z=.016,t=.002),bar(.22,Hh*.36,.13,.10,pal[2],.5,z=.017,t=.002)]
    m=join(L); m.C=m.C*.9+.05; m.DU=np.full(len(m.P),.14); return m
def blackboard(): L=[box(2.3,1.12,.025,.003,'concrete',(.13,.17,.15),at=(0,.56,.02))]+[box(2.38,.05,.04,.004,'wood',WD*.8,at=(0,y,.025),grain=0) for y in(0,1.12)]+[box(.05,1.12,.04,.004,'wood',WD*.8,at=(s*1.17,.56,.025),grain=1) for s in(-1,1)]+[box(1.1,.02,.08,.003,'wood',WD*.8,at=(0,-.03,.06),grain=0)]+[disc(-.72,.62,.20,(.44,.45,.42),z=.028,t=.002),disc(-.72,.62,.185,(.10,.13,.115),z=.029,t=.0022),bar(-.1,.55,.42,.012,(.44,.45,.42),z=.03,t=.002),bar(-.31,.66,.012,.24,(.44,.45,.42),z=.03,t=.002),bar(-.1,.67,.48,.012,(.44,.45,.42),-.52,z=.03,t=.002)]+[bar(.62,.86-i*.13,.62-.13*(i%3),.011,(.40,.41,.39),z=.03,t=.002) for i in range(5)]; m=join(L); m.DU=np.clip(.10+.35*(m.P[:,1]<.1),0,1); return m
def wallRug_(v): # hung from a pole: origin at the pole
    r=rug_(v); P=r.P; y=P[:,0].copy(); x=P[:,2].copy(); d=P[:,1].copy(); w=y.max()-y.min(); r.P=np.stack([x,y-y.max(),.012+d*.9+.018*np.sin(x*6+v)*np.clip(-(y-y.max())/w,0,1)],1); r.N=np.stack([r.N[:,2],r.N[:,0],r.N[:,1]],1); r.DU*=.4; r.SW=np.clip(-r.P[:,1]/w-.2,0,1)*.10; return join(r,pole((-x.max()-.12,.01,.02),(x.max()+.12,.02,.02),.016,n=7,k=2,c=WD*.8),*[tube([(s*x.max()*.8,.02,.03),(s*x.max()*.8,.06,.0)],.006,4,'metal',DK) for s in(-1,1)])
def coats(): # pegs with worn clothes
    L=[box(.95,.09,.022,.004,'wood',WD*.8,at=(0,0,.012),grain=0)]+[pole((x,.0,.02),(x,.03,.09),.010,n=6,k=2,c=WD*.7) for x in(-.36,-.12,.12,.36)]
    for x,h,w,c in((-.36,.95,.34,(.34,.36,.38)),(-.10,.55,.20,(.52,.47,.40)),(.34,1.05,.38,(.40,.27,.19))):
        u,q=np.meshgrid(np.linspace(-1,1,seg(16,6)),np.linspace(0,1,seg(14,5)),indexing='ij'); W=w*.5*np.clip(.25+q*2.2,0,1)*(1+.10*np.sin(q*7)); L.append(grid(np.stack([x+u*W,.02-q*h*(1-.06*np.abs(u)),.035+.05*(1-u*u)*np.clip(q*3,0,1)+.016*np.sin(u*9+x*9)*q],-1),'cloth',np.array(c),off=.01,sway=.10*q**1.5))
    return join(L)
def toolWall(): # board with the shapes of a mechanic's tools
    L=[box(1.35,.80,.018,.003,'wood',WD*.95,at=(0,.40,.012),grain=0)]; S=np.array([.50,.48,.45])
    for i,x in enumerate(np.linspace(-.55,-.05,6)): h=.34-i*.035; L+=[box(.022,h,.010,.003,'metal',S,at=(x,.66-h/2,.03)),lathe([(.014,-.006),(.030,-.006),(.030,.006),(.014,.006)],10,'metal',S).rx(np.pi/2).at(x,.66,.03),lathe([(.014,-.006),(.028,-.006),(.028,.006),(.014,.006)],10,'metal',S).rx(np.pi/2).at(x,.66-h,.03)]
    L+=[pole((.12,.30,.035),(.12,.62,.035),.014,n=7,k=2,c=(.50,.30,.16)),box(.13,.045,.035,.006,'metal',S*.8,at=(.12,.64,.035)),box(.36,.10,.006,.001,'metal',S,at=(.42,.60,.03)).rz(-.04),box(.10,.12,.022,.01,'wood',(.52,.30,.15),at=(.62,.60,.03)),*[tube([(x,.05,.04),(x,.22,.04),(x,.23,.045)],[.006,.006,.012],6,'metal',(.55,.18,.10)) for x in(.30,.36,.42)],tube([(.10*np.cos(a)+.55,.24+.10*np.sin(a),.04) for a in np.linspace(0,12.5,30)],.008,5,'cloth',(.10,.09,.085)),box(1.0,.022,.14,.003,'wood',WD*.8,at=(-.15,.02,.07),grain=0)]+[lathe([(0,0),(.04,0),(.04,.09),(0,.09)],10,'metal',c).at(x,.03,.08) for x,c in((-.5,(.44,.16,.09)),(-.38,(.22,.30,.32)),(-.2,(.5,.46,.36)))]; m=join(L); m.DU=(m.N[:,1]>.8)*.3; return m
def bulb(): return join(tube([(0,0,0),(.004,-.18,0),(0,-.36,.003)],.005,4,'cloth',(.09,.085,.08),cap=False),lathe([(0,.0),(.03,0),(.03,-.03),(0,-.03)][::-1],8,'wood',DK),lathe([(.018,-.34),(.03,-.36),(.13,-.43),(.135,-.44),(.125,-.435),(.02,-.365)][::-1],16,'metal',(.40,.44,.40),sharp=50),lathe([(0,-.48),(.022,-.47),(.030,-.445),(.022,-.41),(.012,-.38)],10,'concrete',(.95,.92,.80)))
def meter(): # meter box, conduit to the roof, cable
    L=[box(.34,.44,.16,.012,'metal',(.42,.42,.38),at=(0,.22,.08)),box(.28,.36,.012,.004,'metal',(.47,.46,.41),at=(-.01,.22,.166)),box(.14,.10,.006,.002,'concrete',(.16,.18,.18),at=(0,.31,.174)),box(.02,.05,.02,.003,'metal',DK,at=(.115,.20,.176)),tube([(-.09,.44,.05),(-.09,1.0,.045),(-.085,1.55,.05)],.017,7,'metal',(.40,.38,.35)),tube([(.07,0,.05),(.07,-.5,.05),(.075,-1.15,.06)],.014,6,'metal',(.36,.34,.31))]+[box(.07,.02,.012,.002,'metal',DK,at=(-.09,y,.045)) for y in(.7,1.2)]+[tube([(-.085,1.55,.05),(-.02,1.62,.10),(.10,1.60,.10),(.22,1.72,.04)],.006,4,'cloth',(.09,.085,.08),cap=False)]; m=join(L); m.DU=(m.N[:,1]>.7)*.6; return m
def acUnit(): # wall cooler on brackets
    L=[box(.80,.54,.27,.02,'metal',(.60,.58,.52),at=(0,.27,.20)),box(.50,.50,.012,.004,'metal',(.40,.39,.36),at=(-.10,.27,.338)),lathe([(0,0),(.05,0),(.05,.02),(0,.02)],10,'metal',DK).rx(np.pi/2).at(-.10,.27,.345)]+[tube([(-.10+r*np.cos(a),.27+r*np.sin(a),.35) for a in np.linspace(0,2*np.pi,seg(20,8))],.004,4,'metal',(.52,.50,.46),cap=False) for r in((.07,.12,.17,.22) if K.Q>.5 else (.21,))]+[box(.012,.016,.012,.001,'metal',DK,at=(.30,y,.336)).xf(sc=(6,1,1)) if 0 else box(.14,.010,.006,.001,'metal',DK,at=(.29,y,.338)) for y in np.linspace(.10,.44,6)]+[box(.035,.035,.38,.003,'metal',DK,at=(s*.28,-.02,.19)) for s in(-1,1)]+[pole((s*.28,-.28,.02),(s*.28,-.03,.34),.012,n=5,k=2,ly='metal',c=DK) for s in(-1,1)]+[tube([(.36,.05,.08),(.40,-.10,.05),(.41,-.6,.035),(.40,-1.1,.04)],.012,5,'cloth',(.20,.19,.18))]; m=join(L); m.DU=np.clip((m.N[:,1]>.7)*.65+.06,0,1); m.MA=np.clip(.55-m.P[:,1]*3,0,.4)*(m.L==LAY['metal']); return m
def cable(len=8.,dy=0.,sag=.5): x=np.linspace(0,len,seg(18,7)); t=x/len; y=dy*t-4*sag*t*(1-t); return join(*[tube(np.stack([x,y*(1+.04*k)-.02*k,.03*k+0*x],1),.012 if K.Q>.8 else .016,4 if K.Q>.5 else 3,'cloth',(.085,.08,.075),cap=False) for k in((0,1) if K.Q>.3 else (0,))]).ma1()
def mat(): u,q=np.meshgrid(np.linspace(-.5,.5,seg(16,5)),np.linspace(-.5,.5,seg(10,4)),indexing='ij'); m=grid(np.stack([u*1.0+.01*np.sin(q*9),.012+.006*np.sin(u*8)*np.sin(q*5+1),q*.58],-1),'reed',(.50,.42,.32),uvs=np.stack([q*.7,u*1.2],-1),two=False,off=0,flip=True); m2=join(m,*[box(.04,.012,.60,.004,'cloth',(.30,.14,.10),at=(s*.49,.012,0)) for s in(-1,1)]); m2.DU=np.full(np.shape(m2.P)[0],.24); return m2
def bedroll():
    a=cushion(.92,.055,.37,(.46,.40,.33)); b=cushion(.19,.055,.27,(.50,.45,.38)).at(-.70,.09,0); h=heap(.62,.10,.44,(.24,.27,.29)).at(.28,.085,.03); return join(a,b,h)
def bolts(): # rolls of cloth stacked on a counter
    L=[]; cols=[(.24,.30,.30),(.42,.24,.19),(.48,.41,.29),(.30,.27,.32),(.54,.51,.45),(.28,.32,.26),(.43,.34,.26)]; k=0
    for row,(n,y) in enumerate(((4,.065),(3,.175))):
        for i in range(n): r=.062*rnd(.92,1.06); z=(i-(n-1)/2)*.135; L.append(lathe([(0,-.42),(r*.35,-.42),(r*.35,-.40),(r,-.40),(r*1.02,0),(r,.40),(r*.35,.40),(r*.35,.42),(0,.42)],14,'cloth',np.array(cols[k%7])*1.15).xf(rot(np.pi/2,'z')).ry(rnd(-.04,.04)).at(rnd(-.03,.03),y,z)); k+=1
    return join(L)
def fruit_(v): # shallow crate heaped with produce
    a,h,b=.29,.17,.20; L=[]
    for s in(-1,1):
        for y in(.05,.13): L.append(box(2*a,.065,.012,.002,'wood',WD*rnd(.95,1.3),at=(0,y,s*b),grain=0,wob=.002)); L.append(box(.012,.065,2*b,.002,'wood',WD*rnd(.95,1.3),at=(s*a,y,0),grain=2,wob=.002))
        for t in(-1,1): L.append(box(.03,h+.03,.03,.003,'wood',WD*.9,at=(s*(a-.02),(h+.03)/2,t*(b-.02))))
    L.append(box(2*a,.012,2*b,.002,'wood',WD*.8,at=(0,.012,0),grain=0)); col,r0,n=[((.80,.43,.15),.040,46),((.62,.17,.09),.036,56),((.33,.39,.17),.074,13),((.34,.16,.07),.022,110)][v]; n=int(n*(1 if K.Q>.8 else .75)); pts=[]
    for i in range(n*60):
        x,z=rnd(-a+r0+.01,a-r0-.01),rnd(-b+r0+.01,b-r0-.01); y=.03+r0
        for p in pts:
            d=np.hypot(x-p[0],z-p[1])
            if d<2*r0*.97: y=max(y,p[2]+np.sqrt(max(0,(2*r0*.97)**2-d*d)))
        if y<h+.012+.05*(1-(x/a)**2)*(1-(z/b)**2)+r0*.4: pts.append((x,z,y))
        if len(pts)>=n: break
    P,F=ico(1 if K.Q>.8 and v!=3 else 0); 
    for x,z,y in pts: s=np.array([1,rnd(.88,1.0),1])*r0*rnd(.92,1.06); q=np.array(col)*rnd(.72,1.15)*(1+RNG.uniform(-.08,.08,3)); L.append(M(P=P*s,N=P/np.linalg.norm(P,axis=1,keepdims=True),F=F,L=lay('concrete'),C=np.clip(q,0,1),UV=P[:,:2]*.05+rnd(0,1)).ry(rnd(0,6)).at(x,y,z))
    m=join(L); m.DU=(m.L==LAY['wood'])*(m.N[:,1]>.8)*.3; return m
def plant_(v): # herbs or a small shrub in an old tin or pot
    if v: base=lathe([(0,0),(.12,0),(.125,.01),(.125,.24),(.132,.25),(.122,.25),(.115,.22),(0,.215)],16,'metal',(.30,.42,.42)); y0=.22; n=seg(70,16); R_=.24; H_=.34; c=(.26,.36,.16)
    else: base=pot_(.17,.30,CLAY*.95,.80); y0=.25; n=seg(90,18); R_=.30; H_=.46; c=(.30,.38,.20)
    L=[base]
    for i in range(7): a=rnd(0,6.28); L.append(pole((rnd(-.03,.03),y0,rnd(-.03,.03)),(R_*.6*np.cos(a),y0+H_*rnd(.5,.9),R_*.6*np.sin(a)),.006,.003,n=4,k=3,bend=.02,c=(.36,.32,.22)))
    for i in range(n): a=rnd(0,6.28); r=R_*rnd(.1,1)**.6; y=y0+.05+H_*rnd(0,1)*(1.1-r/R_*.6); p=np.array([r*np.cos(a),y,r*np.sin(a)]); d=np.array([np.cos(a)*.7,rnd(-.2,.8),np.sin(a)*.7]); m=blade(p,p+d*rnd(.06,.12),.018,c,'cloth'); m.SW=np.full(3,.12); L.append(m)
    return join(L)
def drip(): return join(*[pole((0,.03,0),(.24*np.cos(a),.012,.24*np.sin(a)),.012,n=5,k=2,ly='metal',c=DK) for a in np.arange(5)*1.2566],tube([(0,.02,0),(0,1.75,0)],.011,7,'metal',(.55,.54,.50)),tube([(-.12,1.70,0),(-.10,1.75,0),(.10,1.75,0),(.12,1.70,0)],.007,5,'metal',(.55,.54,.50)),box(.11,.19,.035,.014,'concrete',(.72,.74,.70),at=(.12,1.57,0)),tube([(.12,1.47,0),(.13,1.2,.02),(.06,.9,.06),(.10,.62,.03)],.004,4,'concrete',(.6,.6,.55),cap=False))
def stove(): # sheet iron heater with its pipe through the wall
    L=[lathe([(0,.16),(.20,.16),(.215,.18),(.215,.62),(.225,.64),(.225,.66),(0,.665)],18,'metal',(.24,.21,.19),sharp=45)]+[pole((.17*np.cos(a),.0,.17*np.sin(a)),(.14*np.cos(a),.18,.14*np.sin(a)),.016,n=6,k=2,ly='metal',c=DK) for a in(.8,2.36,3.93,5.5)]+[box(.16,.17,.02,.006,'metal',(.20,.18,.165),at=(0,.38,.215)),box(.05,.012,.03,.003,'metal',(.4,.38,.34),at=(.05,.38,.235)),tube([(0,.66,-.06),(0,1.55,-.06),(0,1.72,-.09),(0,1.78,-.34)],.052,12,'metal',(.27,.24,.215)),lathe([(0,.665),(.07,.665),(.08,.72),(.075,.78),(.05,.80),(0,.80)],12,'metal',(.30,.29,.27)).at(.09,0,.07)]; m=join(L); m.MA=np.clip((m.P[:,1]>.6)*.25,0,1); return m
def roofTank(): # upright water tank on blocks, lid, inlet pipe
    r=.54; pr=[(0,.20),(r-.02,.20),(r,.22)]
    for y in(.42,.66,.90,1.12): pr+=[(r,y-.035),(r+.016,y),(r,y+.035)]
    pr+=[(r,1.22),(r-.06,1.28),(.22,1.33),(.20,1.35),(.20,1.38),(0,1.385)]; m=lathe(pr,30,'metal',(.34,.42,.44),sharp=40); m.MA=np.clip(.35-np.abs(m.P[:,1]-.3)*1.6,0,.35); L=[m]+[box(.40,.20,.19,.01,'concrete',np.array([.5,.5,.5])*rnd(.85,1.1),at=(x,.10,z),tri=True) for x in(-.26,.26) for z in(-.27,.27)]+[tube([(r-.02,.30,0),(r+.10,.30,0),(r+.13,.26,0),(r+.13,.03,0),(r+.13,.02,.5)],.018,7,'metal',(.40,.38,.35)),tube([(-.1,1.36,.12),(-.1,1.46,.12),(-.3,1.50,.35),(-.40,1.2,.52),(-.42,.05,.56)],.014,6,'metal',(.40,.38,.35))]; o=join(L); o.DU=np.clip((o.N[:,1]>.6)*.6+np.clip(.12-o.P[:,1],0,.12)*4,0,1); return o
def dish(): # receiver bowl on a short mast
    t=np.linspace(0,1,seg(8,4)); pr=[(.42*q,.115*q*q) for q in t]; bowl=join(lathe(pr+[(.43,.118)],26,'metal',(.58,.56,.51),sharp=60),(lambda b:(setattr(b,'N',-b.N),setattr(b,'F',b.F[:,::-1]),b)[2])(lathe([(x,y-.008) for x,y in pr],26,'metal',(.50,.48,.44),sharp=60)),*[pole((.40*np.cos(a),.112,.40*np.sin(a)),(0,.40,.02),.007,n=5,k=2,ly='metal',c=DK) for a in(1.57,3.67,5.76)],lathe([(0,.36),(.035,.36),(.035,.44),(0,.44)],10,'metal',(.45,.43,.4)))
    return join(bowl.rx(.75).at(0,.78,.06),tube([(0,0,0),(0,.76,0)],.026,8,'metal',(.40,.38,.35)),box(.34,.02,.34,.004,'metal',DK,at=(0,.012,0)),blockS().xf(sc=.8).at(.0,.02,0) if K.Q>.5 else None)
def gear(r,w,n=10): m=lathe([(0,0),(r,0),(r,w),(0,w)],seg(n*2,8),'metal',(.42,.40,.37),sharp=40); return m
def engineStand(): # small four-cylinder block bolted to a trestle, head off
    I=np.array([.34,.31,.285]); L=[box(.56,.30,.30,.018,'metal',I,at=(0,.72,0)),box(.60,.10,.24,.02,'metal',I*.85,at=(0,.53,0)),box(.50,.10,.20,.03,'metal',I*.75,at=(0,.45,0)),box(.58,.05,.32,.008,'metal',(.42,.40,.37),at=(0,.89,0))]+[lathe([(.052,.002),(.052,-.10)],14,'metal',DK*.6).at(x,.917,0) for x in(-.2,-.067,.067,.2)]+[lathe([(.040,.0),(.060,.0),(.060,.004),(.040,.004)],14,'metal',(.58,.56,.52)).at(x,.915,0) for x in(-.2,-.067,.067,.2)]+[lathe([(.0,0),(.12,0),(.12,.035),(.09,.04),(.09,.05),(0,.05)],20,'metal',(.40,.37,.33),sharp=45).xf(rot(-np.pi/2,'z')).at(.29,.60,0),lathe([(.0,0),(.055,0),(.055,.04),(0,.04)],14,'metal',(.40,.37,.33)).xf(rot(-np.pi/2,'z')).at(.29,.78,.08),tube([(-.26,.70,.17),(-.10,.68,.23),(.10,.68,.23),(.22,.60,.21),(.24,.40,.20)],.032,9,'metal',(.36,.20,.13))]+[tube([(x,.74,.15),(x+.01,.71,.22)],.022,7,'metal',(.36,.20,.13)) for x in(-.2,-.067,.067,.2)]+[lathe([(0,0),(.045,0),(.045,.11),(0,.11)],12,'metal',(.55,.33,.12)).rx(-np.pi/2).at(-.12,.60,-.15)]
    for x in(-.33,.33): L+=[box(.06,.04,.66,.004,'metal',(.46,.22,.10),at=(x,.02,0)),box(.05,.62,.05,.004,'metal',(.46,.22,.10),at=(x,.34,-.16)),box(.05,.62,.05,.004,'metal',(.46,.22,.10),at=(x,.34,.16)),box(.05,.05,.38,.004,'metal',(.46,.22,.10),at=(x,.63,0))]
    L.append(box(.66,.04,.05,.004,'metal',(.46,.22,.10),at=(0,.12,0))); m=join(L); m.DU=np.clip((m.N[:,1]>.75)*.32+np.clip(.1-m.P[:,1],0,.1)*4,0,1); return m
def axle(): # rear axle with one wheel still on it, resting on two blocks
    I=np.array([.36,.28,.23]); L=[tube([(-.66,.31,0),(-.18,.31,0)],.040,10,'metal',I),tube([(.18,.31,0),(.62,.31,0)],.040,10,'metal',I)]; P,F=ico(3 if K.Q>.8 else 2); s=np.array([.17,.16,.15]); L.append(M(P=P*s+np.array([0,.31,0]),N=P/s/np.linalg.norm(P/s,axis=1,keepdims=True),F=F,L=lay('metal'),C=I,UV=P[:,:2]*.2+.5)); L+=[lathe([(0,0),(.10,0),(.10,.03),(0,.03)],16,'metal',I*1.1).rx(np.pi/2).at(0,.31,.13),lathe([(0,0),(.145,0),(.15,.02),(.13,.05),(.05,.06),(.05,.09),(0,.09)],20,'metal',(.42,.36,.30),sharp=45).xf(rot(np.pi/2,'z')).at(-.63,.31,0)]
    t=tyre().at(0,-.105,0).xf(rot(-np.pi/2,'z')).at(.68,.36,0); L+=[t,lathe([(0,-.05),(.09,-.05),(.18,-.02),(.205,-.07),(.205,.07),(.18,.02)],20,'metal',(.46,.43,.38),sharp=45).xf(rot(-np.pi/2,'z')).at(.68,.36,0),box(.20,.27,.24,.012,'wood',WD*.8,at=(-.40,.135,0))]; m=join(L); m.DU=np.clip(m.DU+(m.N[:,1]>.8)*.25,0,1); return m
def jack(): return join(box(.46,.05,.16,.01,'metal',(.50,.15,.08),at=(0,.07,0)),*[lathe([(0,-.02),(.045,-.02),(.045,.02),(0,.02)],12,'metal',DK).rx(np.pi/2).at(x,.045,z) for x in(-.19,.19) for z in(-.09,.09)],box(.26,.04,.07,.006,'metal',(.50,.15,.08),at=(.08,.15,0)).rz(.5),lathe([(0,0),(.05,0),(.05,.02),(0,.02)],12,'metal',(.45,.42,.38)).at(.19,.21,0),pole((-.2,.09,0),(-.75,.62,0),.014,n=7,k=2,ly='metal',c=(.50,.15,.08)))
def _mkv():
    for n,f,k in(('sign',sign_,6),('poster',poster_,3),('wallRug',wallRug_,4),('fruit',fruit_,4),('plant',plant_,2)):
        for v in range(k): globals()[f'{n}{v}']=(lambda f=f,v=v: f(v))
_mkv()
# ---- the market: stalls under striped cloth, and what is sold on them
CLR=[((.66,.17,.12),(.80,.70,.52)),((.13,.36,.42),(.80,.72,.55)),((.78,.50,.14),(.62,.20,.12)),((.20,.40,.24),(.80,.70,.50)),((.44,.17,.34),(.80,.62,.36)),((.16,.27,.50),(.78,.70,.54))]
def stall_(v): # counter in the middle (z=0), seller behind it (-z), customers in front (+z)
    A,B=[np.array(c) for c in CLR[v]]; w,h=2.6,2.3; z0,z1=-1.25,.85; L=[]
    for sx in(-1,1): L+=[pole((sx*(w/2-.04),-.3,z1-.12),(sx*(w/2),h-.18,z1-.06),.036,.03,n=8,k=4,bend=.02,c=WD*.95),pole((sx*(w/2-.04),-.3,z0+.1),(sx*(w/2),h+.16,z0+.06),.036,.03,n=8,k=4,bend=.02,c=WD*.95),pole((sx*w/2,h+.14,z0-.05),(sx*w/2,h-.20,z1+.05),.024,.02,n=6,k=3,bend=.015,c=WD*.85)]
    L+=[pole((-w/2-.1,y,z),(w/2+.1,y,z),.028,.024,n=7,k=4,bend=.02,c=WD*.9) for y,z in((h-.18,z1-.06),(h+.16,z0+.06))]
    u,q=np.meshgrid(np.linspace(0,1,seg(53,14)),np.linspace(0,1,seg(16,6)),indexing='ij'); X=(u-.5)*(w+.22); Z=z0-.02+(z1-z0+.10)*q; Y=h+.20-.36*q-.06*np.sin(u*np.pi*3)**2*np.sin(q*np.pi)-.018*np.sin(q*9+u*4); st=(np.floor(u*13)%2)[...,None]; L.append(grid(np.stack([X,Y,Z],-1),'cloth',A*(1-st)+B*st,sway=.14*np.sin(u*np.pi)*np.sin(q*np.pi)))
    u,q=np.meshgrid(np.linspace(0,1,seg(79,14)),np.linspace(0,1,seg(5,3)),indexing='ij'); dr=.17+.07*np.abs(np.sin(u*13*np.pi)); st=(np.floor(u*13)%2)[...,None]; L.append(grid(np.stack([(u-.5)*(w+.22),h-.16-q*dr,z1+.085+.025*np.sin(u*41)*q],-1),'cloth',(A*(1-st)+B*st)*.95,sway=.4*q))
    L+=[box(2.36,.03,.74,.005,'wood',WD*rnd(.95,1.1),at=(0,.76,0),grain=0,wob=.003)]+[box(.055,.75,.055,.004,'wood',WD*.8,at=(sx*1.1,.375,sz*.30),grain=1) for sx in(-1,1) for sz in(-1,1)]+[box(2.2,.022,.60,.004,'wood',WD*.8,at=(0,.22,0),grain=0,wob=.004)]
    u,q=np.meshgrid(np.linspace(0,1,seg(44,12)),np.linspace(0,1,seg(8,3)),indexing='ij'); L.append(grid(np.stack([(u-.5)*2.38,.78-q*.52,.385+.018*np.sin(u*34)*q+.01*np.sin(u*11)],-1),'cloth',np.broadcast_to(B*.82,u.shape+(3,)).copy()*np.where((q>.78)[...,None],A/B*1.1,1.),sway=.10*q))
    top=grid(np.stack(np.meshgrid(np.linspace(-1.19,1.19,seg(12,4)),[.781],np.linspace(-.375,.385,4),indexing='ij'),-1)[:,0],'cloth',B*.85,two=False,off=0,flip=True); L.append(top)
    m=join(L); m.DU=(m.N[:,1]>.6)*(m.P[:,1]>2)*.18; return m
def stall0(): return stall_(0)
def stall1(): return stall_(1)
def stall2(): return stall_(2)
def stall3(): return stall_(3)
def stall4(): return stall_(4)
def stall5(): return stall_(5)
def spices(): # bowls heaped with coloured powder and seeds
    L=[]; cols=[(.80,.36,.06),(.62,.10,.05),(.80,.62,.14),(.34,.20,.10),(.38,.42,.16),(.74,.66,.50),(.50,.16,.10),(.84,.50,.10)]
    for i in range(8): x=(i%4-1.5)*.29; z=((i//4)-.5)*.27; r=.125*rnd(.95,1.05); L+=[lathe([(0,0),(r*.6,0),(r,.075),(r*1.03,.08),(r*.96,.08),(r*.7,.03),(0,.02)],16,'metal',(.50,.42,.30)).at(x,0,z),lathe([(r*.93,.066),(r*.6,.115),(r*.22,.165),(0,.18)][::-1] if False else [(0,.066),(r*.93,.066),(r*.6,.115),(r*.2,.168),(0,.18)],16,'concrete',np.array(cols[i]),noise=.004).at(x,0,z)]
    return join(L)
def bread(): # flat rounds in leaning stacks on a cloth
    L=[grid(np.stack(np.meshgrid(np.linspace(-.5,.5,6),[.004],np.linspace(-.24,.24,4),indexing='ij'),-1)[:,0],'cloth',(.72,.68,.60),two=False,off=0,flip=True)]
    for x,z,n in((-.33,-.03,7),(0,.02,5),(.32,-.02,8)):
        for k in range(n): r=.135*rnd(.93,1.05); L.append(lathe([(0,0),(r*.92,0),(r,.010),(r*.93,.020),(r*.6,.014),(0,.018)],18,'concrete',np.array([.74,.50,.26])*rnd(.85,1.1),noise=.003).rx(rnd(-.05,.05)).at(x+rnd(-.012,.012),.006+k*.021,z+rnd(-.012,.012)))
    return join(L)
def pans(): # brass trays, pots and a tall jug
    C1=np.array([.70,.50,.24]); C2=np.array([.62,.34,.20]); S=np.array([.55,.54,.52]); L=[]
    for x,z,r,c,t in((-.42,-.12,.20,C1,1.15),(-.05,-.14,.17,S,1.2),(.34,-.13,.19,C2,1.15)): L.append(lathe([(0,0),(r*.86,0),(r,.02),(r*1.02,.026),(r*.98,.026),(r*.84,.010),(0,.010)],22,'metal',c).rx(t).at(x,r*.95,z))
    for x,z,r,h,c in((-.36,.12,.10,.13,S),(-.10,.13,.085,.12,C2),(.14,.12,.11,.10,C1)): L+=[lathe([(0,0),(r*.9,0),(r,.02),(r,h),(r*1.05,h+.006),(r*.95,h+.006),(r*.93,.02),(0,.015)],18,'metal',c).at(x,0,z),tube([(x-r,h*.7,z),(x-r*1.4,h*.9,z),(x-r*1.4,h*.6,z)],.007,5,'metal',c),tube([(x+r,h*.7,z),(x+r*1.4,h*.9,z),(x+r*1.4,h*.6,z)],.007,5,'metal',c)]
    L.append(lathe([(0,0),(.06,0),(.075,.03),(.09,.10),(.055,.19),(.032,.24),(.03,.30),(.045,.33),(.03,.335),(0,.33)],16,'metal',C1).at(.42,0,.12)); return join(L)
def scarves(): # cloths hanging side by side from the front rail of a stall; origin at the rail
    L=[]; cols=[(.70,.16,.14),(.82,.56,.16),(.14,.38,.44),(.78,.70,.56),(.46,.16,.36),(.20,.42,.26),(.80,.38,.14)]; x=-1.0
    for i in range(7): w=rnd(.20,.27); L.append(cloth_strip(x,x+w,.0,rnd(.42,.72),np.array(cols[i]),rnd(0,6))); x+=w+rnd(.02,.06)
    return join(L)
def bunting(len=8.,dy=0.,sag=.4): # small flags on a line across the street
    n=max(6,int(len/.34)); x=np.linspace(0,len,seg(18,7)); f=lambda x: dy*x/len-4*sag*(x/len)*(1-x/len); L=[tube(np.stack([x,f(x),0*x],1),.006 if K.Q>.8 else .01,3,'cloth',(.40,.34,.26),cap=False)]; cols=[(.70,.16,.12),(.82,.58,.16),(.14,.38,.44),(.82,.76,.62),(.20,.42,.26)]
    for i in range(n): a=(i+.18)/n*len; b=(i+.82)/n*len; m=(a+b)/2; L.append(M(P=[[a,f(a),0],[b,f(b),0],[m,f(m)-.30,.02],[a,f(a),-.002],[b,f(b),-.002],[m,f(m)-.30,.018]],N=[[0,0,1]]*3+[[0,0,-1]]*3,F=[[0,2,1],[3,4,5]],L=lay('cloth'),C=np.array(cols[i%5]),SW=[0,0,.5,0,0,.5]))
    return join(L)
FN={**globals()}; FN['pole']=pole_
def bake_all(plan,only=None):
    ex={}
    for c in plan:
        for p in c['props']: ex.setdefault(key(p),p)
    ex['pouch']={'t':'pouch'}
    for i,(k,p) in enumerate(sorted(ex.items())):
        if only and p['t'] not in only and k not in only: continue
        t=time.time(); a={q:p[q] for q in PAR.get(p['t'],()) if q in p}; nm=p['t'] if p['t'] in PAR else k; f=FN[nm] if nm in FN else FN[p['t']]; L=[]
        for q in(1,.55,.3):
            setq(q); K.seed(sum(ord(ch)*(j+7) for j,ch in enumerate(k))%9973)
            try: m=f(**a)
            except Exception as e: print('FAIL',k,repr(e)); raise
            if p['t'] not in('palm','palmDead'): bake_ao(m,28 if q==1 else 14)
            L.append(m)
        if p['t'] in TINY: L[2]=M()
        elif L[2].tris()>1500: import shells; L[2]=thin(L[2],1500 if p['t']!='palm' else 3400)
        pack.save(f'{pack.WORK}p_{k}.npz',L); print(k,[m.tris() for m in L],round(time.time()-t,1),flush=True)
TINY={'poster','bulb','mat','plant','drip','jack','dish','bolts','coats','bowls','potS','potBroken','kettle','lantern','straw','jerrycan','cushions','rope','saddle','firepit','stool','bucket','wallShelf','hoe','blanketHeap','basket','sack','chairBroken','pouch','stones','frondFallen','tyre','rugRolled','bundle','jarM','shutter'}
def thin(m,n): # drop a share of the disconnected bits
    import scipy.sparse as sp; from scipy.sparse.csgraph import connected_components as cc
    g=sp.coo_matrix((np.ones(len(m.F)*2),(np.r_[m.F[:,0],m.F[:,1]],np.r_[m.F[:,1],m.F[:,2]])),(len(m.P),)*2); k,l=cc(g,False); sz=np.bincount(l[m.F[:,0]],minlength=k); r=RNG.random(k); keep=r<n/len(m.F); keep|=sz>120; m.F=m.F[keep[l[m.F[:,0]]]]; return prune(m)
