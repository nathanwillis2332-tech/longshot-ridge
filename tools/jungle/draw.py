# Leaves the library does not have, drawn blade by blade with their own shading and normals: palm frond, banana leaves, reeds, grass, bamboo spray, hanging vines, rice
import numpy as np,cv2,os,tempfile
CELLS=os.environ.get('LR_CELLS') or os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'jungle/cells'); os.makedirs(CELLS,exist_ok=True)
S=1024; Q=2
class Pic:
    def __init__(s,seed): s.c=np.zeros((S*Q,S*Q,3),np.float32); s.n=np.zeros((S*Q,S*Q,3),np.float32)+np.array([.5,.5,1.],np.float32); s.a=np.zeros((S*Q,S*Q),np.float32); s.r=np.random.default_rng(seed)
    def poly(s,P,col,nor):
        p=(np.array(P)*S*Q*16).astype(np.int32); cv2.fillPoly(s.c,[p],[float(v) for v in col],cv2.LINE_8,4); cv2.fillPoly(s.n,[p],[float(v) for v in nor],cv2.LINE_8,4); cv2.fillPoly(s.a,[p],1.,cv2.LINE_8,4)
    def blade(s,P,W,col,rib=None,lift=.55,seg=26,stripe=0,tip=None,shade=1.):
        """P: 4 control points (0..1, y down), W: half width as function of t; two halves with different normals"""
        t=np.linspace(0,1,seg+1); P=np.array(P,float); B=lambda t:((1-t)**3)[:,None]*P[0]+(3*(1-t)**2*t)[:,None]*P[1]+(3*(1-t)*t**2)[:,None]*P[2]+(t**3)[:,None]*P[3]; c=B(t); d=np.gradient(c,axis=0); d/=np.linalg.norm(d,axis=1)[:,None]+1e-9; m=np.stack([-d[:,1],d[:,0]],1); w=np.array([W(x) for x in t]); col=np.array(col)
        for sd in(-1,1):
            for i in range(seg):
                a,b=c[i],c[i+1]; o0,o1=a+m[i]*sd*w[i],b+m[i+1]*sd*w[i+1]; k=(.92 if sd<0 else 1.08)*(1+.10*(s.r.random()-.5))*shade; k*=1+stripe*(((i*1.0)%2)-.5); cc=col*k if tip is None else (col*(1-t[i]**3)+np.array(tip)*t[i]**3)*k; nx,ny=m[i]*sd*lift; s.poly([a,b,o1,o0],cc,(.5+.5*nx,.5-.5*ny,.5+.5*np.sqrt(max(0,1-nx*nx-ny*ny))))
        if rib is not None:
            for i in range(seg): a,b=c[i],c[i+1]; r=max(.0011,w.max()*.07*(1-t[i]*.7)); s.poly([a-m[i]*r,b-m[i+1]*r,b+m[i+1]*r,a+m[i]*r],np.array(rib)*shade,(.5,.5,1))
    def save(s,name):
        a=cv2.resize(s.a,(S,S),interpolation=cv2.INTER_AREA); c=cv2.resize(s.c*s.a[...,None],(S,S),interpolation=cv2.INTER_AREA)/np.maximum(a,1e-3)[...,None]; n=cv2.resize(s.n*s.a[...,None],(S,S),interpolation=cv2.INTER_AREA)/np.maximum(a,1e-3)[...,None]; np.savez_compressed(f'{CELLS}/{name}.npz',c=c,n=n,a=a)
r_=lambda p:p.r.random()
G=lambda k:np.array([.060+.02*k,.112+.03*k,.022+.006*k])
# palm frond: rib along x from left (stem) to right, leaflets both sides hanging a little
p=Pic(1); rib=lambda t:np.array([.03+.94*t,.42+.10*t*t])
for i in range(74):
    t=.10+.89*i/73
    for sd in(-1,1):
        o=rib(t); L=(.40*np.sin(np.pi*min(1,.18+t*.86))**.7+.03)*(.9+.2*r_(p)); a=np.radians(62-34*t+6*(r_(p)-.5)); dx,dy=np.cos(a)*L*.62,np.sin(a)*L*sd; e=o+[dx+.05*L,dy+.10*L]; p.blade([o,o+[dx*.35,dy*.4],o+[dx*.75,dy*.8+.02],e],lambda x:.0062*np.sin(np.pi*min(1,x*.92+.08))**.6,G(r_(p)),None,.6,9,tip=(.12,.10,.03),shade=.85+.3*r_(p))
p.blade([rib(0),rib(.33),rib(.66),rib(1)],lambda x:.0085*(1-.85*x),(.12,.13,.035),None,.8,30); p.save('palm')
# banana leaves: three in one picture, long and torn
p=Pic(2)
for k,(y,h) in enumerate([(.17,.135),(.50,.145),(.83,.12)]):
    P=[[.02,y],[.35,y-.02],[.68,y+.015],[.985,y]]; pr=lambda x:h*np.sin(np.pi*min(1,.10+x*.90))**.55; g=G(.4+.5*r_(p))*[.95,1.12,.9]
    p.blade(P,lambda x:.007*(1-.7*x),(.16,.19,.06),None,.3,40)
    t=np.linspace(.07,.995,96)
    for sd in(-1,1):
        tear=0
        for i in range(95):
            if r_(p)<.075: tear=1+int(r_(p)*1.6)
            if tear>0: tear-=1; f=.10+.5*r_(p)
            else: f=1.
            a,b=t[i],t[i+1]; Y=lambda x:y+(-.02*3*(1-x)**2*x+.015*3*(1-x)*x*x); sl=.035; q=[[a,Y(a)],[b+.001,Y(b)],[b+sl+.001,Y(b)+sd*pr(b)*f],[a+sl,Y(a)+sd*pr(a)*f]]; v=.86+.22*((i%4)/3)+.10*r_(p); p.poly(q,g*v*(1.10 if sd>0 else .94),(.5+.10*np.sin(i*1.6),.5-.5*sd*.42,.92))
    p.blade(P,lambda x:.0062*(1-.75*x),(.21,.25,.09),None,.5,40)
p.save('banana')
def tuft(name,seed,n,hmin,hmax,w,col,lean,spread=.40,tip=(.16,.13,.05),heads=0):
    p=Pic(seed); L=sorted([(r_(p),r_(p),r_(p),r_(p)) for _ in range(n)],key=lambda q:q[3])
    for a,b,c,z in L:
        x=.5+(a-.5)*2*spread*.55; h=hmin+(hmax-hmin)*b**.8; dx=(c-.5)*2*lean+(a-.5)*spread*.9; top=[x+dx,.99-h]; bend=.10+.22*r_(p); P=[[x,1.0],[x+dx*.15,.99-h*.45],[x+dx*.55,.99-h*.92],[x+dx*(1+bend),.99-h+(.10*h*abs(dx)*6 if abs(dx)>.05 else 0)]]; k=.62+.55*z; p.blade(P,lambda t:w*(.35+.65*np.sin(np.pi*min(1,.25+.75*t))**.8)*(1-t**4),np.array(col)*(.8+.4*r_(p)),None,.55,16,tip=tip,shade=k)
        if heads and r_(p)<heads: q=P[3]; p.blade([q,[q[0]+.004,q[1]-.03],[q[0]+.012,q[1]-.07],[q[0]+.02,q[1]-.10]],lambda t:.010*np.sin(np.pi*min(1,.1+.9*t)),(.17,.13,.085),None,.6,8)
    p.save(name)
tuft('reeds',3,62,.55,.86,.0085,(.085,.115,.030),.16,.42,heads=.30); tuft('grass',4,110,.28,.80,.0055,(.070,.118,.024),.34,.42); tuft('rice',5,90,.40,.72,.0048,(.115,.165,.030),.24,.36,tip=(.24,.20,.07),heads=.25)
# bamboo spray
p=Pic(6)
for b in range(13):
    f=(b+.5)/13; y0=.06+.80*f+.05*(r_(p)-.5); s0=np.array([.02,.36+.22*f]); e=np.array([.55+.40*r_(p),y0]); m1=s0+(e-s0)*.45+[0,-.07]; z=.7+.45*r_(p); p.blade([s0,m1,s0+(e-s0)*.78+[0,-.04],e],lambda t:.0018,(.13,.13,.05),None,.4,20,shade=z); n=6+int(7*r_(p))
    for i in range(n):
        t=.34+.66*(i+r_(p)*.8)/n; t=min(t,1); o=(1-t)**2*s0+2*(1-t)*t*m1+t*t*e
        for q in range(2+int(2*r_(p))):
            a=np.radians(18+95*(r_(p)-.32)); L=.075+.085*r_(p); d=np.array([np.cos(a),np.sin(a)])*L; p.blade([o,o+d*.3,o+d*.7+[0,.012],o+d+[0,.034]],lambda x:.0098*np.sin(np.pi*min(1,.12+.88*x))**.8,np.array([.080,.128,.028])*(.7+.6*r_(p)),None,.5,8,shade=z*(.75+.45*r_(p)))
p.save('bamboo')
# hanging vines and roots with small leaves
p=Pic(7)
for i in range(20):
    x=.06+.88*r_(p); L=.45+.53*r_(p); w=.02+.05*r_(p); P=[[x,0],[x+w*(r_(p)-.5),L*.35],[x-w*(r_(p)-.5),L*.7],[x+w*(r_(p)-.5)*.6,L]]; z=.55+.5*r_(p); p.blade(P,lambda t:.0035*(1-.6*t),(.080,.062,.036),None,.6,24,shade=z)
    if r_(p)<.75:
        for j in range(int(L*34)):
            t=r_(p); o=np.array(P[0])*(1-t)**3+np.array(P[1])*3*(1-t)**2*t+np.array(P[2])*3*(1-t)*t*t+np.array(P[3])*t**3; a=np.radians(90+(-1 if j%2 else 1)*(30+45*r_(p))); l=.022+.024*r_(p); d=np.array([np.cos(a),np.sin(a)])*l; p.blade([o,o+d*.3,o+d*.7,o+d],lambda x:.0085*np.sin(np.pi*min(1,.1+.9*x))**.7,G(r_(p)),None,.5,6,shade=z)
p.save('vines')
