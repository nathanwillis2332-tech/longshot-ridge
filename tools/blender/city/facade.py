"""House details of the city, modelled in Blender: window surrounds, sashes, doors, mouldings, consoles, balconies, chimneys, roofs of bays and towers.
X runs along the wall, Y up, Z out of the wall; the origin is the middle of the foot of the opening, on the wall. Three levels each: touching distance, across the street, down the street.
   python3 tools/blender/city/facade.py            -> public/assets/city/kit.dat (same packing as sites.dat)
   python3 tools/blender/city/facade.py sheet out  -> a picture of every piece"""
import sys, os, json, gzip, math
import numpy as np, bpy, bmesh
H=os.path.dirname(os.path.abspath(__file__)); sys.path.insert(0,H+'/../sites')
import kit as K
from kit import M, join, lathe, tube, crease, bake_ao, TRI
from pack import enc
pi=math.pi; C1=(.5,.5,.5)
CITY=dict(plaster=16,brick=17,stone=19,roof=20,slate=21,shutter=23)
def code(n):
    if n in CITY: v=CITY[n]; return (v&15)|64|TRI
    return K.LAY[n]|TRI
def paint(m,ly,c=C1): m.L=np.full(len(m.P),float(code(ly))); m.C=np.broadcast_to(np.asarray(c,float),(len(m.P),3)).copy(); m.UV=m.UV*0; return m

# ---------------------------------------------------------------- Blender objects -> mesh
def take(ob,deg=38):
    d=bpy.context.evaluated_depsgraph_get(); e=ob.evaluated_get(d); me=e.to_mesh(); me.calc_loop_triangles()
    P=np.array([v.co[:] for v in me.vertices],float).reshape(-1,3); F=np.array([t.vertices[:] for t in me.loop_triangles],int).reshape(-1,3); e.to_mesh_clear(); bpy.data.objects.remove(ob,do_unlink=True)
    P2,F2,N,_=crease(P,F,deg); return M(P=P2,F=F2,N=N)
def solid(pts,z0,z1,bev=.008,seg=2,deg=38,round_=None):
    """An outline (counter clockwise, x y) given thickness, its edges rounded by Blender's bevel."""
    bm=bmesh.new(); a=[bm.verts.new((x,y,z0)) for x,y in pts]; b=[bm.verts.new((x,y,z1)) for x,y in pts]; n=len(pts); bm.faces.new(b); bm.faces.new(a[::-1])
    for i in range(n): bm.faces.new((a[i],a[(i+1)%n],b[(i+1)%n],b[i]))
    bmesh.ops.recalc_face_normals(bm,faces=bm.faces); me=bpy.data.meshes.new('s'); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new('s',me); bpy.context.scene.collection.objects.link(ob)
    if bev>0 and K.Q>.3:
        m=ob.modifiers.new('b','BEVEL'); m.width=bev; m.segments=max(1,int(round(seg*K.Q))); m.limit_method='ANGLE'; m.angle_limit=math.radians(28); m.harden_normals=False; m.use_clamp_overlap=True
    t=ob.modifiers.new('t','TRIANGULATE'); t.quad_method='BEAUTY'; return take(ob,deg)
def block(x0,x1,y0,y1,z0,z1,bev=.008,seg=2): return solid([(x0,y0),(x1,y0),(x1,y1),(x0,y1)],z0,z1,bev,seg)
def sweep(path,prof,closed=False,deg=32,caps=True):
    """A moulding: profile [(out, z)] drawn along a path [(x, y)] with mitred corners. out = to the left of the way."""
    p=np.asarray(path,float); n=len(p); q=np.asarray(prof,float); k=len(q); O=[]
    for i in range(n):
        a=p[i]-p[i-1] if (i or closed) else p[1]-p[0]; b=p[(i+1)%n]-p[i] if (i<n-1 or closed) else p[-1]-p[-2]; a=a/np.hypot(*a); b=b/np.hypot(*b); na=np.array([-a[1],a[0]]); nb=np.array([-b[1],b[0]]); m=na+nb; m=m/np.hypot(*m); m=m/max(.3,float(m@na)); O.append(m)
    V=[]; F=[]
    for i in range(n):
        for u,z in q: x=p[i]+O[i]*u; V.append((x[0],x[1],z))
    r=n if closed else n-1
    for i in range(r):
        j=(i+1)%n
        for a in range(k-1): A=i*k+a; B=j*k+a; F+=[(A,B,B+1),(A,B+1,A+1)]
    if caps and not closed:
        for i,s in ((0,1),(n-1,-1)):
            for a in range(1,k-1): t=(i*k,i*k+a,i*k+a+1); F.append(t if s>0 else t[::-1])
    P,F2,N,_=crease(np.array(V),np.array(F),deg); return M(P=P,F=F2,N=N)
def out(m):
    """Make every face look away from the inside: a moulding drawn the other way round is turned."""
    return m
def ogee(w,d,n=5):
    """Cymatium: from (0,0) rising out to (w,d) in an S."""
    n=max(2,int(round(n*K.Q+.5))); return [(w*t,d*(t*t*(3-2*t))) for t in np.linspace(0,1,n+1)]
def arc(cx,cy,r,a0,a1,n): return [(cx+r*math.cos(a),cy+r*math.sin(a)) for a in np.linspace(a0,a1,n)]
def S(n,lo=3): return max(lo,int(round(n*K.Q)))
def cull(m,back=True):
    """Far level: what faces the wall is never seen."""
    n=np.cross(m.P[m.F[:,1]]-m.P[m.F[:,0]],m.P[m.F[:,2]]-m.P[m.F[:,0]]); n/=np.maximum(np.linalg.norm(n,axis=1),1e-12)[:,None]; m.F=m.F[n[:,2]>-.9]; u,i=np.unique(m.F,return_inverse=True); m.F=i.reshape(-1,3); m.N=m.N[u]; m.P=m.P[u]; return m
FAR=lambda:K.Q<.3
def finish(L,ly,c=C1,ao=True,maxd=.5,back=False):
    m=join(L)
    if FAR() and not back: m=cull(m); m=M(P=m.P,F=m.F,N=m.N)
    paint(m,ly,c)
    if ao: bake_ao(m,K=28 if K.Q<1 else 40,maxd=maxd,ground=False,floor=.35); 
    return m

# ---------------------------------------------------------------- parts used again and again
def console(w=.13,h=.34,d=.22):
    if FAR(): return solid([(0,0),(d*.5,h*.2),(d,h*.6),(d,h),(0,h)][::1],-w/2,w/2,0).xf(K.rot(-pi/2,'y'))
    """A scroll under a cornice, seen from the side an S, rounded by the bevel."""
    pts=[]; r=h*.30; r2=h*.17
    pts+=[(0,0),(0,h)]; pts+=[(d,h),(d,h-.03)]; pts+=[(d-r+r*math.cos(a),h-.03-r+r*math.sin(a)) for a in np.linspace(pi/2*.96,-pi*.55,S(9,4))][1:]; pts+=[(r2*.9+r2*math.cos(a),r2+.0+r2*math.sin(a)) for a in np.linspace(pi*.25,-pi*.5,S(7,3))]
    m=solid([(x,y) for x,y in pts][::-1],-w/2,w/2,.010,2); m.xf(K.rot(-pi/2,'y')); L=[m]
    if K.Q>.8:
        for s in(-1,1): L.append(lathe([(0,.012),(r*.42,.010),(r*.50,0),(r*.50,-.01)],14).xf(K.rot(s*-pi/2,'z') if s>0 else K.rot(pi/2,'z')).at(s*(w/2-.002),h-.03-r,d-r))
        L.append(solid([(-w*.28,h*.20),(w*.28,h*.20),(w*.16,h*.62),(0,h*.70),(-w*.16,h*.62)],0,.02,.006,1).xf(K.rot(-.22,'x')).at(0,0,d*.62))
    return join(L)
def keystone(w0,w1,h,d):
    if FAR(): return solid([(-w0/2,0),(w0/2,0),(w1/2,h),(-w1/2,h)],0,d+.01,0)
    return join([solid([(-w0/2,0),(w0/2,0),(w1/2,h),(-w1/2,h)],0,d,.014,2),solid([(-w0/2+.035,.035),(w0/2-.035,.035),(w1/2-.045,h-.035),(-w1/2+.045,h-.035)],d-.004,d+.016,.010,1)])
FRAME=lambda b,z:[(0,0),(0,z*.55),(b*.10,z*.62),(b*.28,z*.62),(b*.34,z*.78),(b*.62,z*.86),(b*.72,z*.80),(b*.80,z*1.0),(b*.97,z*1.0),(b,z*.92),(b,0)]
def slim(P): return P if K.Q>.8 else [P[0],P[1],P[4],P[7],P[9],P[10]] if K.Q>.3 else [P[0],P[2],P[8],P[10]]
def hood(w,y,d,h=.16):
    """A small cornice with returned ends: the profile goes round the two corners. Drawn in plan (x, z) and set upright."""
    prof=[(0,0),(.0,.02),(d*.30,.035),(d*.34,.055),(d*.62,.075),(d*.66,.10),(d*.92,.115),(d,.135),(d,h),(0,h+.02)]
    if K.Q<1: prof=[prof[i] for i in((0,2,4,7,8,9) if K.Q>.3 else (0,3,7,8,9))]
    V=[]; F=[]; k=len(prof)
    for sx,ex,zz in((-1,1,0),(-1,1,1),(1,1,1),(1,1,0)):
        for o,yy in prof: V.append((sx*(w/2+o),y+yy,(o if zz else 0)))
    for i in range(3):
        for a in range(k-1): A=i*k+a; B=(i+1)*k+a; F+=[(A,B,B+1),(A,B+1,A+1)]
    P,F2,N,_=crease(np.array(V,float),np.array(F),32); m=M(P=P,F=F2,N=N); return m
def sill(w,d=.15,h=.10):
    m=hood(w,-h-.035,d,h*.9); L=[m]
    for s in(-1,1) if not FAR() else (): L.append(solid([(0,0),(.085,0),(.085,.13),(0,.13)],0,d*.62,.02,3).at(s*(w/2-.09)-.0425,-h-.155,0))
    return L
# ---------------------------------------------------------------- windows: opening 1.0 x 1.7
W0,H0=1.0,1.7
def jambs(b=.15,z=.06,ear=False,top=H0,arch=False):
    x=W0/2; path=[(x,0),(x,top),(-x,top),(-x,0)] if not ear else [(x,0),(x,top),(-x,top),(-x,0)]
    m=sweep(path,[(-u,v) for u,v in slim(FRAME(b,z))]); m.F=m.F[:,::-1]; m.N=-m.N; return m
def surA():
    L=[jambs(.15,.055),hood(W0+.46,H0+.29,.24)]+sill(W0+.34); L.append(block(-W0/2-.15,W0/2+.15,H0+.15,H0+.30,0,.045,.006))
    for s in(-1,1): L.append(console(.11,.30,.19).at(s*(W0/2+.075),H0+.0,.03))
    L.append(solid([(-.20,.0),(.20,.0),(.13,.05),(.05,.07),(0,.11),(-.05,.07),(-.13,.05)],0,.03,.008,2).at(0,H0+.165,.03)); return finish(L,'plaster')
def surB():
    L=[jambs(.15,.055),hood(W0+.46,H0+.15,.20,.13)]+sill(W0+.34); w=W0/2+.30; y=H0+.27; r=.25
    for s in(-1,1):
        p=[(-w-.12,y),(0,y+r)] if s<0 else [(0,y+r),(w+.12,y)]; m=sweep(p[::-1],[(0,0),(0,.13),(-.02,.16),(-.05,.17),(-.075,.21),(-.11,.22),(-.115,0)]); m.F=m.F[:,::-1]; m.N=-m.N; L.append(m)
    L.append(solid([(-w,y-.02),(w,y-.02),(0,y+r-.04)],0,.055,.004,1)); 
    if K.Q>.8: L.append(lathe([(0,.045),(.02,.04),(.045,.028),(.055,.03),(.065,.012),(.065,0)],18).xf(K.rot(pi/2,'x')).at(0,y+.085,.055))
    return finish(L,'plaster')
def surC():
    r=.36; x=W0/2; R=(x*x+r*r)/(2*r); cy=H0-R; a=math.asin(x/R); A=arc(0,cy,R,pi/2-a,pi/2+a,S(17,7)); path=[(x,0)]+A+[(-x,0)]; m=sweep(path,[(-u,v) for u,v in slim(FRAME(.15,.06))],deg=40); m.F=m.F[:,::-1]; m.N=-m.N; L=[m]+sill(W0+.34)
    for s in(-1,1): # the corners between the round head and the square hole
        q=[p for p in A if p[0]*s>=-1e-6]; q=sorted(q,key=lambda p:p[0]*s); poly=[(p[0],p[1]) for p in q]+[(s*(x+.02),H0-r+.0),(s*(x+.02),H0+.03),(0,H0+.03)]; poly=poly if s<0 else poly[::-1]; area=sum(poly[i][0]*poly[(i+1)%len(poly)][1]-poly[(i+1)%len(poly)][0]*poly[i][1] for i in range(len(poly))); L.append(solid(poly if area>0 else poly[::-1],-.12,-.004,0))
    L.append(keystone(.15,.22,.34,.11).at(0,H0-.03,.0)); L.append(hood(.36,H0+.30,.10,.09)); return finish(L,'plaster')
def surD():
    L=[jambs(.12,.045)]+sill(W0+.26,.12,.08); L.append(keystone(.13,.19,.26,.075).at(0,H0-.02,0)); return finish(L,'plaster')
def rail(x0,x1,y0,y1,z0,z1): return block(x0,x1,y0,y1,z0,z1,.012,2)
def sash(open_=0):
    """Two casements under a top light, moulded, with thin bars; one may stand open."""
    x=W0/2; z0,z1=-.205,-.125
    if FAR(): f=lambda a,b,c,d,z:solid([(a,c),(b,c),(b,d),(a,d)],z0,z,0); return finish([f(-x,-x+.09,0,H0,z1),f(x-.09,x,0,H0,z1),f(-x,x,0,.11,z1),f(-x,x,H0-.09,H0,z1),f(-x,x,1.15,1.25,z1+.02),f(-.05,.05,.06,H0-.05,z1)]+([] if open_ else [f(-x,x,.50,.525,z1-.03),f(-x,x,.86,.885,z1-.03)]),'wood',maxd=.25)
    L=[rail(-x,-x+.055,0,H0,z0,z1+.03),rail(x-.055,x,0,H0,z0,z1+.03),rail(-x+.004,x-.004,H0-.055,H0-.003,z0,z1+.026),rail(-x+.004,x-.004,.003,.06,z0,z1+.05),rail(-x,x,1.16,1.235,z0,z1+.045)]
    def leaf(a,b,y0,y1,bars,rot=0,hinge=0):
        G=[rail(a,a+.05,y0,y1,z0+.01,z1),rail(b-.05,b,y0,y1,z0+.01,z1),rail(a+.003,b-.003,y0+.002,y0+.07,z0+.01,z1-.003),rail(a+.003,b-.003,y1-.05,y1-.002,z0+.01,z1-.003)]
        for y in bars: G.append(block(a+.04,b-.04,y-.012,y+.012,z0+.025,z1-.02,.006 if K.Q>.8 else 0,1))
        m=join(G)
        if rot: m.at(-hinge,0,-z0).ry(rot).at(hinge,0,z0)
        return m
    L+=[leaf(-x+.05,.004,.055,1.165,(.42,.79),open_,-x+.05),leaf(-.004,x-.05,.055,1.165,(.42,.79)),leaf(-x+.05,.004,1.23,H0-.05,()),leaf(-.004,x-.05,1.23,H0-.05,())]
    L.append(block(-.022,.022,.06,1.17,z1-.01,z1+.022,.010,2))
    if K.Q>.8: L.append(lathe([(0,.045),(.014,.042),(.018,.030),(.008,.018),(.012,.004),(.022,0)],10).xf(K.rot(pi/2,'x')).at(.012,.62,z1+.02))
    return finish(L,'wood',maxd=.25)
def sashO(): return sash(.62)
def case():
    x=W0/2; z0,z1=-.205,-.115; return finish([rail(-x,-x+.055,0,H0,z0,z1),rail(x-.055,x,0,H0,z0,z1),rail(-x+.003,x-.003,H0-.06,H0-.003,z0,z1-.003)],'wood',maxd=.25,back=True)
def sillC(): return finish([block(-.62,.62,-.10,.0,-.02,.13,.014,2)],'concrete',ao=False)
def louvre():
    """One leaf of a shutter, hinge on the left, 0.48 x 1.7."""
    w=.48; h=H0+.02; z0,z1=.012,.05
    if FAR(): f=lambda a,b,c,d,z:solid([(a,c),(b,c),(b,d),(a,d)],0,z,0); return finish([f(0,w,0,h,z1-.016),f(0,.055,0,h,z1),f(w-.055,w,0,h,z1),f(.05,w-.05,0,.09,z1),f(.05,w-.05,h-.07,h,z1),f(.05,w-.05,.80,.87,z1)],'wood',maxd=.12)
    L=[rail(0,.055,0,h,z0,z1),rail(w-.055,w,0,h,z0,z1),rail(.003,w-.003,.002,.09,z0,z1-.003),rail(.003,w-.003,h-.07,h-.002,z0,z1-.003),rail(.003,w-.003,.80,.87,z0,z1-.003)]
    n=11 if K.Q>.8 else 5
    for a,b in((.09,.80),(.87,h-.07)):
        s=(b-a)/n
        for i in range(n): L.append(block(.05,w-.05,-.004 if K.Q>.8 else -.006,s*1.12,-.004,.005,0 if K.Q<1 else .003,1).xf(K.rot(-.62,'x')).at(0,a+s*i,z0+.028))
    if K.Q>.8:
        for y in(.24,1.42): L+= [block(-.03,.16,y-.018,y+.018,z1-.002,z1+.008,.003,1)]
    return finish(L,'wood',maxd=.12)
def mirror(m): m.P=m.P*[-1,1,1]; m.N=m.N*[-1,1,1]; m.F=m.F[:,::-1].copy(); return m
def louvreR(): return mirror(louvre())
# ---------------------------------------------------------------- the way in: opening 1.2 x 2.56
DW,DH=1.2,2.56
def doorSurB(): return doorSur(0)
def doorSur(round_=1):
    L=[]; x=DW/2; b=.24
    for s in(-1,1):
        c=s*(x+b/2); L+=[block(c-b/2-.03,c+b/2+.03,0,.24,0,.15,.012,2),block(c-b/2-.015,c+b/2+.015,.24,.30,0,.13,.02,3),block(c-b/2+.02,c+b/2-.02,.30,DH-.16,0,.085,.010,2)]
        if K.Q>.8:
            for k in range(4): L.append(tube([(c-b/2+.052+k*.045,.40,.086),(c-b/2+.052+k*.045,DH-.28,.086)],.013,6))
        L+=[block(c-b/2-.005,c+b/2+.005,DH-.20,DH-.165,0,.11,.012,2),hood(b-.04,DH-.16,.10,.12).at(c,0,.03)]
        L.append(block(c-b/2+.02,c+b/2-.02,DH-.05,DH+.02,0,.10,.006,1))
    w=DW+2*b; L+=[block(-w/2+.02,w/2-.02,DH+.0,DH+.17,0,.10,.008,2),hood(w-.02,DH+.17,.26,.17)]
    if not round_:
        for s in(-1,1): L.append(console(.14,.30,.22).at(s*(x+b/2),DH-.13,.05))
        return finish(L,'plaster')
    r=.27; hw=w/2+.20; R=(hw*hw+r*r)/(2*r); y=DH+.33; cy=y+r-R; a=math.asin(hw/R); A=arc(0,cy,R,pi/2-a,pi/2+a,S(17,7)); m=sweep(A,[(0,0),(0,.16),(-.02,.19),(-.05,.20),(-.075,.25),(-.115,.26),(-.12,0)],deg=40); m.F=m.F[:,::-1]; m.N=-m.N; L.append(m); L.append(solid([(p[0]*.97,p[1]-.05) for p in A]+[(-hw*.95,y-.02),(hw*.95,y-.02)],0,.07,.004,1)); L.append(keystone(.17,.24,.36,.21).at(0,DH-.02,0))
    if K.Q>.8:
        for s in(-1,1): L.append(tube([(s*(.14+.33*t),y+.07+.04*math.sin(t*pi)-.03*t,.085) for t in np.linspace(0,1,9)],.018,6)); L.append(lathe([(0,.03),(.035,.026),(.05,.008),(.05,0)],12).xf(K.rot(pi/2,'x')).at(s*.50,y+.055,.07))
    return finish(L,'plaster')
def doorLeaf():
    x=DW/2; z0=-.215; L=[rail(-x,-x+.06,0,DH,z0,z0+.11),rail(x-.06,x,0,DH,z0,z0+.11),rail(-x+.003,x-.003,DH-.06,DH-.002,z0,z0+.107),rail(-x,x,2.02,2.12,z0,z0+.13)]
    for s in(-1,1):
        a=.004 if s>0 else -x+.055; b=x-.055 if s>0 else -.004; L+=[block(a,b,.01,2.03,z0,z0+.045,.004,1)]; w=b-a; c=(a+b)/2
        for y0,y1 in((.12,.62),(.74,1.42),(1.54,1.92)):
            if FAR(): L.append(solid([(c-w/2+.12,y0+.03),(c+w/2-.12,y0+.03),(c+w/2-.12,y1-.03),(c-w/2+.12,y1-.03)],z0+.04,z0+.066,0)); continue
            m=sweep([(c-w/2+.085,y0),(c+w/2-.085,y0),(c+w/2-.085,y1),(c-w/2+.085,y1)],[(0,0),(.0,.02),(.012,.028),(.028,.026),(.038,.008),(.045,0)],closed=True); m.at(0,0,z0+.044); L.append(m)
            L.append(solid([(c-w/2+.15,y0+.065),(c+w/2-.15,y0+.065),(c+w/2-.15,y1-.065),(c-w/2+.15,y1-.065)],z0+.03,z0+.066,.022,2))
    L.append(block(-.03,.03,.01,2.03,z0+.04,z0+.07,.012,2)); L.append(block(-x+.05,x-.05,.02,.10,z0+.04,z0+.066,.012,2))
    for t in(-.36,0,.36) if not FAR() else (): L.append(block(-.012,.012,0,.42,-.012,.012,.006,1).xf(K.rot(-t*1.3,'z')).at(t*.55,2.10,z0+.05)) # rays of the light above the door
    return finish(L,'wood',maxd=.3)
def knob(): L=[lathe([(0,.075),(.022,.072),(.034,.055),(.030,.035),(.012,.022),(.014,.006),(.036,.004),(.036,0)],14).xf(K.rot(pi/2,'x')),block(-.022,.022,-.17,-.06,0,.006,.003,1)]; return finish(L,'metal',ao=False)
def step(): m=block(-.86,.86,-.60,0,-.02,.33,.022,3); m2=block(-.89,.89,-.055,0.004,-.02,.37,.024,4); return finish([m,m2],'stone')
# ---------------------------------------------------------------- mouldings by the metre (x -0.5 .. 0.5)
def modil():
    return finish([console(.15,.26,.33).at(0,-.36,0),block(-.095,.095,-.115,-.09,0,.345,.006,1)],'plaster')
def quoin(): return finish([block(-.25,.25,0,.40,-.02,.05,.022,2)],'plaster',ao=False)
def pil():
    """Top and foot of a flat column on the wall; the shaft between them is a plain strip."""
    return finish([hood(.34,-.02,.09,.12),block(-.19,.19,-.07,-.02,0,.10,.014,2),block(-.17,.17,-.34,-.07,0,.085,.008,1),*[lathe([(0,.022),(.03,.02),(.05,.012),(.055,0)],S(14,6)).xf(K.rot(pi/2,'x')).at(s*.13,-.12,.085) for s in(-1,1)]],'plaster')
def shaft():
    L=[block(-.17,.17,0,1,-.02,.07,.008 if K.Q>.8 else 0,1)]
    if not FAR(): L+=[tube([(-.112+k*.056,.0,.066),(-.112+k*.056,1,.066)],.020,8 if K.Q>.8 else 4,cap=False) for k in range(5)]
    return finish(L,'plaster',ao=False)
# ---------------------------------------------------------------- worn stone: corners knocked off by carts, frost and shells
def chipped(m,at,deg=30):
    """Takes rough bites out of a closed solid. at = [(x, y, z, size)]."""
    if K.Q<.8: at=[q for q in at if q[3]>.055] if not FAR() else []
    if not at: return m
    rng=np.random.default_rng(int(abs(at[0][0]*913+at[0][1]*517)*10)+len(at)); me=bpy.data.meshes.new('a'); me.from_pydata([tuple(p) for p in m.P],[],[tuple(int(i) for i in t) for t in m.F]); me.validate(); bm=bmesh.new(); bm.from_mesh(me); bmesh.ops.remove_doubles(bm,verts=bm.verts,dist=1e-5); bmesh.ops.recalc_face_normals(bm,faces=bm.faces); bm.to_mesh(me); bm.free(); ob=bpy.data.objects.new('a',me); bpy.context.scene.collection.objects.link(ob); cut=bmesh.new()
    for x,y,z,r in at:
        t=bmesh.new(); bmesh.ops.create_icosphere(t,subdivisions=2 if K.Q>.8 else 1,radius=r); e=np.array([1+.5*rng.random(),.7+.6*rng.random(),.7+.5*rng.random()])
        for v in t.verts: v.co=type(v.co)([x+v.co.x*e[0]*(1+.28*(rng.random()-.5)),y+v.co.y*e[1]*(1+.28*(rng.random()-.5)),z+v.co.z*e[2]*(1+.28*(rng.random()-.5))])
        q=bpy.data.meshes.new('t'); t.to_mesh(q); t.free(); cut.from_mesh(q); bpy.data.meshes.remove(q)
    cm=bpy.data.meshes.new('b'); cut.to_mesh(cm); cut.free(); co=bpy.data.objects.new('b',cm); bpy.context.scene.collection.objects.link(co); b=ob.modifiers.new('c','BOOLEAN'); b.operation='DIFFERENCE'; b.object=co; b.solver='EXACT'; b.use_self=True; tr=ob.modifiers.new('t','TRIANGULATE'); tr.quad_method='BEAUTY'; o=take(ob,deg); bpy.data.objects.remove(co,do_unlink=True); return o
def quoinS():
    """One storey (3.2 m) of corner stones, long and short in turn, some of them with a corner gone. The house's corner is at x = 0, the stones reach to +x."""
    L=[]; bite={1:[(.0,.03,.05,.07),(.02,.30,.05,.035)],3:[(.0,.36,.04,.085)],5:[(.44,.0,.05,.05),(.0,.12,.05,.04)],6:[(.0,.38,.05,.055)]}
    for i in range(7):
        w=.50 if i&1 else .34; y=.02+i*.457; m=block(-.05,w,0,.425,-.05,.05,.020 if not FAR() else 0,2); L.append((chipped(m,bite[i]) if i in bite else m).at(0,y,0))
    return finish(L,'plaster',ao=False)
def quoinSR(): return mirror(quoinS())
def modilS():
    """Two metres of cornice brackets."""
    return join([modil().at(-.75+.5*i,0,0) for i in range(4)])
def stepC():
    m=block(-.86,.86,-.60,-.05,-.02,.33,.022,2); m2=chipped(block(-.89,.89,-.055,0.004,-.02,.37,.020,2),[(.80,.0,.37,.10),(-.30,.0,.38,.05),(-.42,.01,.38,.035)]); return finish([m,m2],'stone')
def sillB(): return finish([chipped(block(-.62,.62,-.10,.0,-.02,.13,.012,2),[(-.62,.0,.12,.075),(.21,-.0,.14,.04)])],'concrete',ao=False)
# ---------------------------------------------------------------- balcony: 2.2 wide
def balSlab():
    L=[hood(2.2-.10,-.17,.86,.17)]; m=L[0]; 
    for s in(-1,1): L.append(console(.17,.52,.66).at(s*.72,-.66,0))
    return finish(L,'plaster',maxd=.8)
def balRail():
    w=1.09; D=.84; L=[]; n=14 if K.Q>.8 else 11 if K.Q>.3 else 9; seg=5 if K.Q>.8 else 3
    bow=lambda t:.10*math.sin(min(1,t*1.25)*pi)**1.5 # the rail swells out below, as on old houses
    path=lambda y,o=0:[(-w-o,y,0),(-w-o,y,D+o),(w+o,y,D+o),(w+o,y,0)]
    for y,r in((.05,.014),(.98,.024),(.86,.010))[:2 if FAR() else 3]: L.append(tube(path(y),r,6 if K.Q>.8 else 4 if K.Q>.3 else 3))
    T=np.linspace(0,1,9 if K.Q>.8 else 5) if not FAR() else np.array([0,.4,.8,1])
    def post(x,z,nx,nz): L.append(tube([(x+nx*bow(t),.05+.81*t,z+nz*bow(t)) for t in T],.009 if not FAR() else .012,seg,cap=False))
    for i in range(n): post(-w+.08+(2*w-.16)*i/(n-1),D,0,1)
    for s in(-1,1):
        for i in range(4 if K.Q>.8 else 3): post(s*w,.12+i*(.20 if K.Q>.8 else .28),s,0)
    if K.Q>.8:
        for i in range(n-1): # circles under the hand rail
            x=-w+.08+(2*w-.16)*(i+.5)/(n-1); L.append(tube([(x+.048*math.cos(a),.92+.048*math.sin(a),D) for a in np.linspace(0,2*pi,11)],.006,4,cap=False))
        for i in range(0,n-1,3):
            x=-w+.08+(2*w-.16)*(i+.5)/(n-1); L.append(tube([(x+.055*k*math.cos(a),.40+.10*s2+.055*k*math.sin(a)*s2,D+.10) for s2 in(1,) for a,k in zip(np.linspace(-pi/2,pi*2.2,18),np.linspace(1,.15,18))],.007,4))
    for s in(-1,1) if not FAR() else (): L.append(lathe([(0,.075),(.022,.068),(.032,.045),(.022,.022),(.012,.012),(.02,0)],S(12,6)).at(s*w,.99,D))
    m=join(L); paint(m,'metal'); return m
# ---------------------------------------------------------------- roof
def dormer():
    """Front of a dormer, 1.24 x 1.35 outside, with a round head."""
    w=.62; h=1.18; r=.26; R=(w*w+r*r)/(2*r); cy=h+r-R; a=math.asin(w/R); A=arc(0,cy,R,pi/2-a,pi/2+a,S(15,7)); L=[]
    iw=.42; ih=1.06; L+=[solid([(-w,0),(-iw,0),(-iw,ih),(-w,ih)],-.10,.0,.006,1),solid([(iw,0),(w,0),(w,ih),(iw,ih)],-.10,0,.006,1),solid([(-w,ih),(w,ih)]+[(p[0],p[1]) for p in A],-.10,0,.006,1)]
    m=sweep(A,[(-.10,0),(-.09,.05),(-.05,.07),(-.02,.11),(.04,.13),(.05,.13),(.055,-.10)],deg=40); m.F=m.F[:,::-1]; m.N=-m.N; L.append(m); f=sweep([(iw,.04),(iw,ih),(-iw,ih),(-iw,.04)],[(-u,v) for u,v in slim(FRAME(.10,.04))]); f.F=f.F[:,::-1]; f.N=-f.N; L.append(f); L.append(hood(2*w-.06,-.05,.10,.09)); L.append(keystone(.12,.16,.20,.06).at(0,ih-.02,0))
    for s in(-1,1): q=[(0,0),(.20,0),(.17,.10),(.10,.16),(.07,.30),(.05,.52),(0,.60)]; L.append(solid([(s*(w+x),y) for x,y in (q if s>0 else q[::-1])],-.08,-.01,.012,2))
    return finish(L,'plaster',maxd=.4)
def dormRoof():
    w=.70; h=1.18; r=.28; R=(w*w+r*r)/(2*r); cy=h+r-R+.03; a=math.asin(w/R); A=arc(0,cy,R,pi/2-a,pi/2+a,S(13,7)); V=[]; F=[]
    for p in A: V+=[(p[0],p[1]+.02,.10),(p[0],p[1]+.02,-1.9)]
    for i in range(len(A)-1): F+=[(2*i,2*i+2,2*i+3),(2*i,2*i+3,2*i+1)]
    P,F2,N,_=crease(np.array(V),np.array(F),50); m=M(P=P,F=F2,N=N); return finish([m],'slate',ao=False)
def pots():
    pr=[(.0,.02),(.085,.02),(.085,.0),(.115,0),(.115,.05),(.098,.07),(.092,.30),(.105,.33),(.112,.36),(.104,.40),(.080,.40),(.078,.30),(0,.28)]; pr=pr if K.Q>.8 else [pr[i] for i in(3,4,6,9,10,12)]; L=[]
    for i,x in enumerate((-.24,0,.24)): m=lathe(pr,S(18,8),sharp=40); m.xf(None,(x,0,0),(1,1+.18*(i==1),1)); L.append(m)
    return finish(L,'brick',(.62,.47,.41),maxd=.3,back=True)
def crown():
    """Corbelled head of a brick stack, 0.84 x 0.56."""
    L=[block(-.42-o,.42+o,y,y+h,-.28-o,.28+o,.012 if K.Q>.8 else 0,1) for o,y,h in(((.0,-.40,.12),(.03,-.28,.075),(.065,-.205,.075),(.10,-.13,.09),(.05,-.04,.06)) if not FAR() else ((.04,-.30,.17),(.10,-.13,.13)))]; return finish(L,'brick',(.52,.49,.48),back=True)
def pipe():
    """Two metres of rain pipe with its sleeve and bracket."""
    n=S(12,5); L=[tube([(0,0,.10),(0,2,.10)],.050,n,cap=False)]
    if not FAR(): L+=[lathe([(.05,1.80),(.066,1.81),(.066,1.93),(.05,1.94)],n).at(0,0,.10),block(-.075,.075,1.74,1.775,0,.105,.004,1)]
    m=join(L); paint(m,'metal'); return m
def hopper(): n=4; L=[solid([(-.09,0),(.09,0),(.17,.20),(.17,.30),(-.17,.30),(-.17,.20)],.01,.23,.014,2),block(-.19,.19,.30,.345,0,.25,.010,2)]; return finish(L,'metal',ao=False)
def finial(): return finish(back=True,ly='plaster',L=[lathe([(0,.86),(.012,.84),(.03,.72),(.015,.66),(.05,.62),(.14,.52),(.155,.44),(.12,.36),(.06,.32),(.05,.27),(.10,.24),(.11,.20),(.07,.17),(.09,.10),(.17,.08),(.17,0)] if K.Q>.8 else [(0,.86),(.03,.70),(.05,.62),(.155,.46),(.05,.30),(.11,.20),(.07,.15),(.17,.08),(.17,0)],S(18,6),sharp=36)])
def volute():
    """The scroll that leads from a wide storey to a narrow one: about 1 x 1, foot on the right side of the neck."""
    n=S(30,13); T=np.linspace(0,1,n); sp=[(.30+.30*(1-.80*t)*math.cos(-pi/2+t*pi*2.6),.30+.30*(1-.80*t)*math.sin(-pi/2+t*pi*2.6)) for t in T]
    body=[(0,0),(.98,0),(.98,.05)]+[(.98-.0-.68*t**.8,.05+.95*t**1.9*1.0) for t in np.linspace(.08,1,S(12,6))]+[(.10,1.10),(0,1.10)]; L=[solid(body,-.26,.0,.014,2)]
    L+=[tube([(.12+x*.62,.02+y*.62,zz) for x,y in sp],.034,6) for zz in(.01,-.27)]; e=[(.98-.68*t**.8-.01,.06+.95*t**1.9,.01) for t in np.linspace(.02,1,S(12,6))]; L+=[tube([(a,b,zz) for a,b,_ in e],.035,6) for zz in(.01,-.27)]; return finish(L,'plaster')
def voluteR(): return mirror(volute())
def oculus():
    r=.42; n=S(28,12); ring=[(r*math.cos(a),r*math.sin(a)) for a in np.linspace(0,2*pi,n,endpoint=False)]; m=sweep(ring,[(-u,v) for u,v in slim(FRAME(.14,.07))],closed=True,deg=40); L=[m]
    for a in range(4) if not FAR() else (): L.append(keystone(.10,.15,.20,.09).at(0,r-.03,0).xf(K.rot(a*pi/2,'z')))
    return finish(L,'plaster')
def oculusSash(): r=.42; n=S(28,12); d=lathe([(0,.0),(r,.0)],n).xf(K.rot(pi/2,'x')).at(0,0,.012); return finish([d],'plaster',(.03,.03,.035),ao=False)
# ---------------------------------------------------------------- bay 2.6 wide, 0.82 deep, corners cut by 0.52; tower of radius 1.75
def outline(o=0): h=1.3; e=.52; D=.82; k=.41; return [(h+o,0),(h+o,0.0+o*k*0),(h-e+o*k,D+o),(-h+e-o*k,D+o),(-h-o,0)][0:1]+[(h-e+o*k,D+o),(-h+e-o*k,D+o),(-h-o,0)]
def around(prof,ly='plaster',extra=()):
    """profile [(out, y)] round the bay"""
    V=[]; F=[]; k=len(prof)
    for i in range(4):
        for o,y in prof: x,z=outline(o)[i]; V.append((x,y,z))
    for i in range(3):
        for a in range(k-1): A=i*k+a; B=(i+1)*k+a; F+=[(A,A+1,B+1),(A,B+1,B)]
    P,F2,N,_=crease(np.array(V,float),np.array(F),33); m=M(P=P,F=F2,N=N); return finish([m]+list(extra),ly,maxd=.8)
def shrink(prof): # for the foot: k = 1 full outline, smaller = drawn in to the wall
    V=[]; F=[]; k=len(prof); O=outline(0)
    for i in range(4):
        for s,y in prof: x,z=O[i]; V.append((x*(.30+.70*s),y,z*s))
    for i in range(3):
        for a in range(k-1): A=i*k+a; B=(i+1)*k+a; F+=[(A,A+1,B+1),(A,B+1,B)]
    P,F2,N,_=crease(np.array(V,float),np.array(F),33); return M(P=P,F=F2,N=N)
def bayFoot(): t=np.linspace(0,1,S(9,4)); return finish([shrink([(.02,-1.0)]+[(.05+.80*(u**1.7),-.98+.80*u) for u in t]+[(.93,-.16),(.94,-.10),(1.0,-.08),(1.04,-.04),(1.04,.05),(1.0,.07)]),lathe([(0,-1.16),(.05,-1.13),(.075,-1.07),(.05,-1.01),(.09,-.97),(.10,-.92)],S(14,7)).at(0,0,.03)],'plaster',maxd=.8)
def bayBand(): return around([(0,-.02),(.03,0),(.05,.04),(.08,.07),(.08,.14),(.05,.16),(0,.17)] if K.Q>.8 else [(0,-.02),(.05,.04),(.08,.12),(0,.17)])
def bayTop(): return around([(0,-.26),(.03,-.24),(.04,-.14),(.09,-.10),(.10,-.05),(.18,-.03),(.20,.03),(.23,.07),(.23,.10),(-.10,.12)] if K.Q>.8 else [(0,-.26),(.04,-.14),(.10,-.05),(.20,.02),(.23,.10),(-.1,.12)])
def bell(prof,ly='slate'): 
    V=[]; F=[]; k=len(prof); O=outline(.20)
    for i in range(4):
        for s,y in prof: x,z=O[i]; V.append((x*s,y,z*s))
    for i in range(3):
        for a in range(k-1): A=i*k+a; B=(i+1)*k+a; F+=[(A,A+1,B+1),(A,B+1,B)]
    P,F2,N,_=crease(np.array(V,float),np.array(F),30); return M(P=P,F=F2,N=N)
def bayRoof(): t=np.linspace(0,1,S(8,4)); return finish([bell([(1-.96*(u**.62),1.25*(u**1.25)) for u in t])],'slate',ao=False)
TR=1.75
def towFoot(): t=np.linspace(0,1,S(10,5)); return finish([lathe([(.0,-1.75),(.10,-1.70),(.16,-1.60),(.10,-1.50),(.20,-1.42)]+[(.24+1.36*(u**1.5),-1.38+1.12*u) for u in t]+[(TR-.06,-.22),(TR+.02,-.16),(TR+.08,-.08),(TR+.08,.05),(TR,.08)],S(32,16),sharp=34)],'plaster',maxd=1)
def towBand(): return finish([lathe([(TR-.01,-.02),(TR+.03,0),(TR+.05,.04),(TR+.08,.07),(TR+.08,.14),(TR-.01,.17)],S(32,16),sharp=34)],'plaster',maxd=.6)
def towTop(): 
    L=[lathe([(TR-.01,-.34),(TR+.03,-.32),(TR+.05,-.22),(TR+.08,-.18),(TR+.09,-.12),(TR+.26,-.10),(TR+.28,-.03),(TR+.33,.04),(TR+.36,.07),(TR+.36,.11),(TR-.3,.13)],S(32,16),sharp=34)]
    n=20 if K.Q>.8 else 10 if K.Q>.3 else 0
    for i in range(n): a=2*pi*i/n; L.append(block(-.06,.06,-.27,-.10,TR,TR+.22,.02,1).ry(a))
    return finish(L,'plaster',maxd=.8)
def spire():
    t=np.linspace(0,1,S(14,7)); pr=[(TR+.42,.02),(TR+.40,.08)]+[((TR+.34)*((1-u)**1.55)*.98+.045,.10+3.9*u) for u in t]; L=[lathe(pr,S(32,16),sharp=50)]; return finish(L,'slate',ao=False)
def spireM(): m=spire(); m.L[:]=float(code('metal')); return m
def spireTip(): return finish([lathe([(0,1.05),(.012,1.0),(.016,.62),(.05,.56),(.06,.50),(.04,.44),(.02,.40),(.03,.24),(.09,.16),(.10,.10),(.06,.03),(.11,-.05),(.12,-.12)],S(14,7),sharp=36)],'metal',ao=False)
# ---------------------------------------------------------------- shop: opening 2.6 x 2.15 between a foot of 0.5 and the sign
def shop():
    w=1.3; y0=.5; y1=2.62; z0=-.20; L=[]
    for x in(-w,-w/3,w/3,w): c=x-(.05 if x>w-.01 else -.05 if x<-w+.01 else 0); L+=[tube([(c,y0+.10,z0+.05),(c,y1-.12,z0+.05)],.028,S(10,6)),block(c-.045,c+.045,y0,y0+.12,z0,z0+.10,.012,2),block(c-.045,c+.045,y1-.14,y1,z0,z0+.10,.012,2)]
    L+=[rail(-w,w,y0,y0+.06,z0,z0+.12),rail(-w,w,y1-.07,y1,z0,z0+.12),rail(-w,w,2.02,2.07,z0+.01,z0+.09)]
    for i in range(3): # round shoulders under the top light
        a=-w+i*2*w/3+.08; b=a+2*w/3-.16; n=S(9,4)
        for s,x in((1,a),(-1,b)): L.append(solid((lambda q:q if s<0 else q[::-1])([(x,2.03),(x,1.80)]+[(x+s*(.22-.22*math.cos(t)),1.80+.22*math.sin(t)) for t in np.linspace(0,pi/2,n)]),z0+.03,z0+.06,.004,1))
    return finish(L,'wood',maxd=.3)
def shopFoot():
    """Panels under the shop window. 2.6 wide."""
    w=1.3; L=[block(-w,w,.0,.09,0,.08,.012,2),hood(2*w-.12,.42,.08,.09)]
    for i in range(3):
        a=-w+.06+i*(2*w-.04)/3; b=a+(2*w-.04)/3-.10
        if not FAR(): L.append(sweep([(a,.13),(b,.13),(b,.38),(a,.38)],[(0,0),(0,.02),(.015,.032),(.035,.022),(.045,0)],closed=True))
        L.append(solid([(a+.09,.19),(b-.09,.19),(b-.09,.32),(a+.09,.32)],0,.024,.018,2))
    return finish(L,'wood')
def shopHead():
    """Posts at the sides, scrolls, the board for the name and the ledge over it. 2.6 wide."""
    w=1.3; L=[]
    for s in(-1,1):
        c=s*(w+.08); L+=[block(c-.10,c+.10,0,.16,0,.095,.012,2),block(c-.085,c+.085,.16,2.58,0,.07,.012,2),block(c-.10,c+.10,2.56,2.61,0,.10,.012,2),console(.15,.34,.22).at(c,2.60,.0)]
        if not FAR(): L.append(sweep([(c-.05,.30),(c+.05,.30),(c+.05,2.42),(c-.05,2.42)],[(0,0),(0,.014),(.010,.018),(.022,.004),(.022,0)],closed=True).at(0,0,.068))
    L+=[solid([(-w,2.62),(w,2.62),(w,2.93),(-w,2.93)],0,.05,.010,1),hood(2*w+.34,2.94,.25,.13)]
    if not FAR(): L.append(sweep([(-w+.06,2.66),(w-.06,2.66),(w-.06,2.90),(-w+.06,2.90)],[(0,0),(0,.02),(.014,.03),(.03,.02),(.036,0)],closed=True).at(0,0,.048))
    return finish(L,'wood')
# ---------------------------------------------------------------- small things on the front: they have no plain form and grow in from a distance
def tinted(m,ly,c): paint(m,ly,c); m.AO=np.full(len(m.P),.95); return m
def lantern():
    """Wall lamp on a scrolled iron arm, foot of the arm on the wall."""
    r=.008 if not FAR() else .014; arm=[(0,.10*math.sin(t*pi*1.05)+.02*t,.03+.30*t) for t in np.linspace(0,1,9 if K.Q>.8 else 5 if K.Q>.3 else 3)]; L=[tube(arm,r,6 if K.Q>.8 else 4,cap=False),block(-.035,.035,-.09,.09,0,.022,.006 if not FAR() else 0,1)]
    if not FAR(): L.append(tube([(0,-.055+.045*math.cos(a)*(1-.10*a),.075+.045*math.sin(a)*(1-.10*a)) for a in np.linspace(-1.6,4.2,12 if K.Q>.8 else 7)],.006,4,cap=False))
    n=6; top=lathe([(0,.0),(.012,-.01),(.02,-.045),(.095,-.095),(.095,-.105),(.0,-.105)],n,sharp=20).at(0,.045,.33); foot=lathe([(0,-.31),(.05,-.30),(.055,-.285),(0,-.285)],n,sharp=20).at(0,.045,.33); L+=[top,foot]
    if not FAR():
        for i in range(6): a=(i)*pi/3; L.append(tube([(.085*math.cos(a),-.06,.33+.085*math.sin(a)),(.050*math.cos(a),-.245,.33+.050*math.sin(a))],.005,4,cap=False))
    g=lathe([(.078,-.105),(.046,-.285)],n,sharp=20).at(0,.045,.33); return join([tinted(join(L),'metal',(.30,.31,.31)),tinted(g,'alu',(.60,.58,.48))])
def flowerbox():
    """A box on the sill with what is left of its flowers, 0.9 wide."""
    rng=np.random.default_rng(5); L=[tinted(join([block(-.45,.45,.0,.17,.04,.21,.008,1)]+([block(-.46,.46,.12,.175,.20,.222,.004,1),block(-.46,.46,.005,.05,.20,.218,.004,1)] if not FAR() else [])),'wood',(.46,.36,.28))]; V=[]; f=[]; n=10 if FAR() else 26 if K.Q<.8 else 54; k=1 if FAR() else 2
    for i in range(n):
        x=-.42+.84*rng.random(); z=.07+.11*rng.random(); h=.10+.22*rng.random(); a=rng.random()*6.28; l=.09*rng.random(); w=.012 if FAR() else .005; fall=rng.random()<.35
        for j in range(k+1): t=j/k; V+=[(x+math.cos(a)*l*t*t*2-w*(1-t*.8),.16+(h*t if not fall else h*(.5*t-1.2*t*t)),z+(.12*t if fall else math.sin(a)*l*t*t)),(x+math.cos(a)*l*t*t*2+w*(1-t*.8),.16+(h*t if not fall else h*(.5*t-1.2*t*t)),z+(.12*t if fall else math.sin(a)*l*t*t))]
        b=len(V)-2*(k+1)
        for j in range(k): q=b+2*j; f+=[(q,q+1,q+3),(q,q+3,q+2),(q+1,q,q+2),(q+1,q+2,q+3)]
    P=np.array(V,float); m=M(P=P,F=np.array(f),N=np.broadcast_to((0,.5,.86),P.shape).copy()); L.append(tinted(m,'reed',(.40,.40,.22))); return join(L)
def sign():
    """A shop sign on an iron bracket, standing out from the wall. Its middle is 0.55 before the wall."""
    iron=[tube([(0,.36,0),(0,.36,.92)],.011 if not FAR() else .016,6 if K.Q>.8 else 4)]
    if not FAR(): iron+=[tube([(0,.36-.30*(1-t)**1.6,.04+.50*t) for t in np.linspace(0,1,8)],.008,4,cap=False),tube([(0,.30+.05*math.cos(a)*(1-.1*a),.20+.05*math.sin(a)*(1-.1*a)) for a in np.linspace(0,6,14 if K.Q>.8 else 8)],.006,4,cap=False)]+[tube([(0,.35,z),(0,.28,z)],.006,4,cap=False) for z in(.32,.80)]
    r=.05; o=[(.25,-.30),(.87,-.30),(.87,.22)]+[(.56+.31*math.cos(a),.22+.10*math.sin(a)) for a in np.linspace(0,pi,2 if FAR() else 9 if K.Q>.8 else 5)][1:-1]+[(.25,.22)]
    b=solid([(x,y) for x,y in o],-.02,.02,.006 if not FAR() else 0,1).xf(K.rot(-pi/2,'y')); L=[tinted(join(iron),'metal',(.26,.27,.27)),tinted(b,'wood',(.62,.60,.56))]
    if not FAR():
        for s in(-1,1): e=sweep([(.29,-.26),(.83,-.26),(.83,.20),(.29,.20)],[(0,0),(0,.008),(.010,.012),(.020,.008),(.020,0)],closed=True).at(0,0,.018); e.xf(K.rot(s*-pi/2,'y')); e.P[:,2]=e.P[:,2] if s>0 else 1.12+e.P[:,2]; L.append(tinted(e,'wood',(.92,.80,.46)))
    return join(L)
# ---------------------------------------------------------------- mouldings drawn by the game itself round the corners of a house: [out, y, normal out, normal y] in pairs
def prof(P):
    P=np.array(P,float); d=P[1:]-P[:-1]; n=np.stack([d[:,1],-d[:,0]],1); n/=np.linalg.norm(n,axis=1)[:,None]; o=[]
    for i in range(len(d)):
        f=lambda a,b:(n[a]+n[b])/np.linalg.norm(n[a]+n[b]) if 0<=b<len(d) and n[a]@n[b]>math.cos(math.radians(34)) else n[a]
        o+=[[*P[i],*f(i,i-1)],[*P[i+1],*f(i,i+1)]]
    return [[round(float(v),4) for v in q] for q in o]
def fine(P,n=4):
    """Round the bends of a coarse outline (Chaikin on the soft ones)."""
    return P
CORP=[(0,-.46),(.05,-.45),(.06,-.41),(.03,-.39),(.03,-.24),(.05,-.22),(.10,-.19),(.13,-.15),(.13,-.12),(.32,-.11),(.33,-.03),(.35,-.01),(.38,.03),(.42,.09),(.43,.12),(.43,.15),(-.05,.17)]
PROF=dict(cor=CORP,yard=[(0,-.20),(.05,-.18),(.06,-.12),(.10,-.09),(.13,-.04),(.14,.0),(.21,.02),(.22,.10),(.22,.14),(-.05,.16)],band=[(0,-.05),(.05,-.03),(.06,.02),(.10,.05),(.13,.10),(.14,.14),(.14,.19),(0,.22)],line=[(0,-.03),(.03,-.02),(.045,.01),(.06,.03),(.06,.07),(0,.09)],cope=[(0,-.03),(.03,-.02),(.05,.0),(.06,.03),(.06,.08),(.03,.11),(-.02,.12)])
ALL=dict(surA=surA,surB=surB,surC=surC,surD=surD,sash=sash,louvre=louvre,doorSur=doorSur,doorLeaf=doorLeaf,knob=knob,step=step,modil=modil,quoin=quoin,pil=pil,balSlab=balSlab,balRail=balRail,dormer=dormer,dormRoof=dormRoof,pots=pots,crown=crown,pipe=pipe,hopper=hopper,finial=finial,volute=volute,oculus=oculus,oculusSash=oculusSash,bayFoot=bayFoot,bayBand=bayBand,bayTop=bayTop,bayRoof=bayRoof,towFoot=towFoot,towBand=towBand,towTop=towTop,spire=spire,spireTip=spireTip,shop=shop,shopFoot=shopFoot,shopHead=shopHead,sashO=sashO,case=case,sillC=sillC,louvreR=louvreR,doorSurB=doorSurB,shaft=shaft,spireM=spireM,voluteR=voluteR,quoinS=quoinS,quoinSR=quoinSR,modilS=modilS,stepC=stepC,sillB=sillB,lantern=lantern,flowerbox=flowerbox,sign=sign)
def build(names=None):
    R={}
    for k in names or ALL:
        L=[]
        for q in(1.0,.5,.2): K.setq(q); m=ALL[k](); L.append(m)
        R[k]=L; print(k,*[f'{x.tris()}t {len(x.P)}v' for x in L],flush=True)
    return R
if __name__=='__main__':
    bpy.ops.wm.read_factory_settings(use_empty=True); names=[a for a in sys.argv[1:] if a in ALL] or None; R=build(names)
    if 'sheet' in sys.argv:
        from sheet import sheet; sheet(R,sys.argv[-1])
    else:
        blob=bytearray(); h={'props':{k:[enc(m,blob) for m in v] for k,v in R.items()},'prof':{k:prof(v) for k,v in PROF.items()}}; j=json.dumps(h,separators=(',',':')).encode(); j+=b' '*((-len(j))%4); d=gzip.compress(np.uint32(len(j)).tobytes()+j+bytes(blob),9); p=H+'/../../../public/assets/city/kit.dat'; open(p,'wb').write(d); print(len(d),'bytes')
