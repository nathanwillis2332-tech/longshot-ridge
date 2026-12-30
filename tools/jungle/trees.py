# Every plant of the jungle as triangles with detail levels -> public/assets/jungle/plants.dat (gzip: header json, then arrays)
import numpy as np,json,gzip,struct,sys,math,os
CELL={n:i for i,n in enumerate(['small0','small1','small2','island0','island1','pach0t','pach1t','pach2t','pach1','palm','banana','bamboo','reeds','grass','vines','rice','fern0','anth1','cala0','nettle0'])}
def cell(n,u,v): i=CELL[n]; return ((i%4)+.01+np.asarray(u)*.98)/4,(5-1-(i//4)+.01+np.asarray(v)*.98)/5      # v up; the texture is flipped on loading
unit=lambda v:v/np.maximum(np.linalg.norm(v,axis=-1,keepdims=True),1e-9)
class M:
    def __init__(s): s.P=[];s.N=[];s.U=[];s.K=[];s.I=[];s.n=0
    def add(s,P,N,U,K,I): P=np.asarray(P,float).reshape(-1,3); k=len(P); s.P.append(P); s.N.append(np.broadcast_to(np.asarray(N,float),(k,3))); s.U.append(np.asarray(U,float).reshape(-1,2)); s.K.append(np.broadcast_to(np.asarray(K,float),(k,4))); s.I.append(np.asarray(I).ravel()+s.n); s.n+=k
    def out(s): return np.concatenate(s.P),unit(np.concatenate(s.N)),np.concatenate(s.U),np.concatenate(s.K),np.concatenate(s.I)
    @property
    def tris(s): return sum(len(i) for i in s.I)//3
# K = kind (0 leaves, 1 scanned plant, 2 bark a, 3 bark b), ao 0..1, sway 0..1, light through 0..1
def tube(m,C,R,sides,kind=2,tile=1.4,ao=(1,1),sway=(0,0),fin=None,seed=0):
    """along points C with radii R; fin(a, i) = extra radius by angle for buttress roots"""
    C=np.asarray(C,float); n=len(C); T=unit(np.gradient(C,axis=0)); up=np.array([0,0,1.]) if abs(T[0][2])<.9 else np.array([1.,0,0]); X=unit(np.cross(T,np.broadcast_to(up,T.shape))); Y=np.cross(T,X); a=np.linspace(0,2*np.pi,sides+1); L=np.concatenate([[0],np.cumsum(np.linalg.norm(np.diff(C,axis=0),axis=1))]); P=[];N=[];U=[];K=[]; per=max(1,round(2*np.pi*np.mean(R)/tile))
    for i in range(n):
        r=np.full(sides+1,R[i],float)
        if fin is not None: r=r+fin(a,i)
        P.append(C[i]+np.cos(a)[:,None]*r[:,None]*X[i]+np.sin(a)[:,None]*r[:,None]*Y[i]); U.append(np.stack([a/(2*np.pi)*per,np.full(sides+1,L[i]/tile)],1)); t=i/(n-1); K.append(np.tile([kind,ao[0]+(ao[1]-ao[0])*t,sway[0]+(sway[1]-sway[0])*t,0],(sides+1,1)))
    P=np.array(P); du=np.roll(P[:,:-1],-1,1)-np.roll(P[:,:-1],1,1); dv=np.gradient(P[:,:-1],axis=0); nn=unit(np.cross(du,dv)); s_=np.sign((nn*(P[:,:-1]-C[:,None])).sum(-1).mean()); nn=nn*(s_ or 1); nn=np.concatenate([nn,nn[:,:1]],1); I=[]
    for i in range(n-1):
        for j in range(sides): a0,b0=i*(sides+1)+j,(i+1)*(sides+1)+j; I+=[a0,a0+1,b0+1,a0,b0+1,b0] if s_>0 else [a0,b0+1,a0+1,a0,b0,b0+1]
    m.add(P,nn.reshape(-1,3),np.array(U).reshape(-1,2),np.array(K).reshape(-1,4),I)
def card(m,c,x,y,w,h,name,nor,ao,sway,tr=.8,anchor=.5,bend=0.,flip=False,crop=(0,1)):
    """leaf picture: x right, y up in the picture; anchor .5 = centre, 0 = foot"""
    c,x,y=map(lambda v:np.asarray(v,float),(c,x,y)); u=np.array([0,1,1,0.]); v=np.array([0,0,1,1.]); P=c+np.outer((u-.5)*w,x)+np.outer((v-anchor)*h,y); 
    if bend: z=np.cross(x,y); P[2:]+=z*bend*h
    U=np.stack(cell(name,1-u if flip else u,crop[0]+(crop[1]-crop[0])*v),1); nor=np.asarray(nor,float); N=np.broadcast_to(nor,(4,3)) if nor.ndim==1 else nor; m.add(P,N,U,[0,ao,sway,tr],[0,1,2,0,2,3])
def crown(m,rng,blobs,names,size,count,centre,flat=.0,sway=.5,trunkz=0,inner=.35,droop=.25):
    """blobs: [(centre, radius xy, radius z)]; cards on the shell of every blob; light normals point out of the blob and out of the whole crown"""
    V=sum(r*r for _,r,_ in blobs); cm=np.asarray(centre,float); H=max(b[0][2]+b[2] for b in blobs); Lw=min(b[0][2]-b[2] for b in blobs)
    for b,rx,rz in blobs:
        b=np.asarray(b,float); n=max(3,round(count*rx*rx/V))
        for i in range(n):
            z=1-2*(i+.5)/n; z=max(z,-.55); a=i*2.39996+rng.random()*.8; q=math.sqrt(max(0,1-z*z)); d=np.array([math.cos(a)*q,math.sin(a)*q,z]); k=inner+(1-inner)*rng.random()**.35; p=b+d*np.array([rx,rx,rz])*k; w=size*(.8+.45*rng.random())
            no=unit(d*np.array([1,1,.9])+unit(p-cm)*.8+np.array([0,0,.35])); fn=unit(d*.75+np.array([0,0,.55])+rng.normal(size=3)*.38); x=unit(np.cross(fn,rng.normal(size=3))); y=np.cross(fn,x)
            if y[2]>0: x,y=-x,-y                       # tips hang down
            y=-y; ao=np.clip(.30+.70*((p[2]-Lw)/(H-Lw))*.75+.25*k*k-.12*(k<.6),.22,1); card(m,p,x,y,w,w,names[rng.integers(len(names))],no,ao,sway*(.6+.4*k),.75,.5,(rng.random()-.5)*.25,rng.random()<.5)
def bez(P,n): P=np.array(P,float); t=np.linspace(0,1,n)[:,None]; return (1-t)**3*P[0]+3*(1-t)**2*t*P[1]+3*(1-t)*t*t*P[2]+t**3*P[3]
def tree(seed,H,r0,cr,cz,ch,nb,names,size,counts,butt=0,lean=.3,vines=0,forks=4,sides=(12,7),bark=2):
    """H trunk top, r0 foot radius, cr crown radius, cz crown centre height, ch crown half height"""
    L=[]; 
    for lod in(0,1):
        rng=np.random.default_rng(seed); m=M(); top=np.array([lean*(rng.random()-.5)*2,lean*(rng.random()-.5)*2,H]); n=14 if lod==0 else 6; C=bez([[0,0,-.4],[top[0]*.1+.12*lean,0,H*.33],[top[0]*.7,top[1]*.6,H*.7],top],n); t=np.linspace(0,1,n); R=r0*(1-.62*t)*(1+.55*np.exp(-t*H/1.1)); f=None
        if butt:
            ph=rng.random()*6; k=5; f=(lambda a,i,C=C:np.maximum(0,np.cos(a*k/1.+ph))**6*butt*np.exp(-max(0,C[i][2])/1.35)*(1-.0*i)) 
            if lod==0: z=np.array([-.4,0,.35,.8,1.4,2.1,3,4.2,6,8.5,11.5,H*.62,H*.82,H]); C=np.stack([np.interp(z,C[:,2],C[:,0]),np.interp(z,C[:,2],C[:,1]),z],1); t=(z+.4)/(H+.4); R=r0*(1-.55*t)
            else: z=np.array([-.4,.5,1.6,3.4,8,H]); C=np.stack([np.interp(z,C[:,2],C[:,0]),np.interp(z,C[:,2],C[:,1]),z],1); t=(z+.4)/(H+.4); R=r0*(1-.55*t)
        tube(m,C,R,(40 if butt else sides[0]) if lod==0 else (20 if butt else sides[1]),bark,1.6 if r0>.3 else 1.0,(.55,.95),(0,.12),f)
        blobs=[]; cen=np.array([top[0],top[1],cz])
        for i in range(nb): a=i*2.4+rng.random()*.7; q=math.sqrt((i+.35)/nb); rr=cr*(.36+.16*rng.random()); p=cen+np.array([math.cos(a)*q*(cr-rr),math.sin(a)*q*(cr-rr),ch*(.60*(1-q*q)*1.1-.38-.42*q*q*(i%3==1)+.35*(rng.random()-.5))]); blobs.append((p,rr,rr*(.62+.18*rng.random())))
        for i,(p,rr,_) in enumerate(blobs[:forks+ (3 if lod==0 else 0)] if nb>2 else blobs):
            s=C[-1] if i%2 else C[-2]*.5+C[-1]*.5; mid=(s+p)/2+np.array([0,0,-.08*np.linalg.norm(p-s)]); tube(m,bez([s,s*.6+mid*.4+np.array([0,0,.3]),mid*.4+p*.6,p],6 if lod==0 else 3),np.linspace(R[-1]*.72,R[-1]*.16,6 if lod==0 else 3),6 if lod==0 else 4,bark,1.0,(.7,.75),(.12,.35))
        crown(m,rng,blobs,names,size*(1 if lod==0 else 1.75),counts[lod],cen)
        for i in range(vines if lod==0 else vines//2):
            p,rr,rz=blobs[rng.integers(len(blobs))]; a=rng.random()*6.28; q=np.array(p)+np.array([math.cos(a)*rr*.7,math.sin(a)*rr*.7,-rz*.5]); h=min(q[2]-1.2,3+5*rng.random()); x=np.array([math.cos(a+1),math.sin(a+1),0]); card(m,q,x,[0,0,1],h*.45,h,'vines',[math.cos(a),math.sin(a),.5],.6,.8,.6,1.)
        L.append(m)
    return L
def bush(seed,W,H,names,size,counts,stem=True):
    L=[]
    for lod in(0,1):
        rng=np.random.default_rng(seed); m=M(); nb=5; blobs=[(np.array([math.cos(i*2.4)*W*.34*(i>0),math.sin(i*2.4)*W*.34*(i>0),H*(.52+.16*(i==0))+.1*(rng.random()-.5)]),W*.36,H*.42) for i in range(nb)]
        if stem and lod==0:
            for p,_,_ in blobs: tube(m,bez([[0,0,-.1],p*[.2,.2,.4],p*[.6,.6,.7],p],4),[.045,.035,.026,.014],4,2,.8,(.4,.6),(0,.3))
        crown(m,rng,blobs,names,size*(1 if lod==0 else 1.6),counts[lod],[0,0,H*.35],inner=.45,sway=.45); L.append(m)
    return L
def ribbon(m,C,W,name,row,ao,sway,tr=1.,up=np.array([0,0,1.]),fold=.18):
    """long leaf along C: two halves folded at the rib; row = which third of the picture (banana) or None (whole)"""
    C=np.asarray(C,float); n=len(C); T=unit(np.gradient(C,axis=0)); S=unit(np.cross(T,np.broadcast_to(up,T.shape))); Nn=np.cross(S,T); t=np.linspace(0,1,n); v0,v1=(0,1) if row is None else ((2-row)/3+.02,(3-row)/3-.02); vm=(v0+v1)/2 if row is not None else .55
    P=[];U=[];N=[]
    for sd,v in((-1,v0),(0,vm),(1,v1)): P.append(C+S*sd*W+Nn*abs(sd)*W*fold); N.append(Nn+S*sd*.35); U.append(np.stack(cell(name,t,np.full(n,v)),1))
    K=np.stack([np.full(n,1. if name=='palm' else 0.),np.full(n,ao),sway*t**1.4,np.full(n,tr)],1); I=[]
    for j in(0,1):
        for i in range(n-1): a=j*n+i; I+=[a,a+n,a+n+1,a,a+n+1,a+1]
    m.add(np.concatenate(P),np.concatenate(N),np.concatenate(U),np.tile(K,(3,1)),I)
def palm(seed,H,nf):
    L=[]
    for lod in(0,1):
        rng=np.random.default_rng(seed); m=M(); lean=1.4*(rng.random()-.2); C=bez([[0,0,-.3],[.05,0,H*.35],[lean*.4,.1,H*.7],[lean,.2,H]],12 if lod==0 else 5); tube(m,C,np.interp(np.linspace(0,1,len(C)),[0,.08,1],[.30,.19,.13]),10 if lod==0 else 6,3,1.0,(.7,.9),(0,.15)); top=C[-1]
        for i in range(nf if lod==0 else nf*2//3):
            a=i*2.39996+rng.random()*.3; e=(.95-1.55*(i/nf))*1.0; d=np.array([math.cos(a),math.sin(a),0]); LL=3.1+.5*rng.random(); P=[top,top+d*LL*.35+[0,0,LL*(.30*e+.10)],top+d*LL*.75+[0,0,LL*(.36*e-.02)],top+d*LL*(1.0)+[0,0,LL*(.30*e-.38)]]; ribbon(m,bez(P,8 if lod==0 else 4),.62 if lod==0 else .75,'palm',None,.75+.25*(e>0),.75,.9,fold=-.22)
        L.append(m)
    return L
def banana(seed,H,nl):
    L=[]
    for lod in(0,1):
        rng=np.random.default_rng(seed); m=M(); stems=[(0,0,1.)]+[(math.cos(k*2.2)*.5,math.sin(k*2.2)*.5,.55+.25*rng.random()) for k in range(2)]
        for x,y,s in stems:
            h=H*.48*s; b=np.array([x,y,0]); tube(m,[b+[0,0,-.1],b+[.02,0,h*.5],b+[.04,.02,h]],[.13*s,.105*s,.07*s],7 if lod==0 else 4,3,.9,(.5,.8),(0,.1)); top=b+[.04,.02,h]
            for i in range(nl if s==1 else nl-3):
                a=i*2.39996+rng.random()*.4+x*3; up=1.15-1.35*(i/nl); d=np.array([math.cos(a),math.sin(a),0]); LL=H*.62*s*(.85+.3*rng.random()); P=[top,top+d*LL*.22+[0,0,LL*(.34+.30*up)],top+d*LL*.62+[0,0,LL*(.30+.48*up)],top+d*LL*.98+[0,0,LL*(-.05+.42*up)]]; ribbon(m,bez(P,9 if lod==0 else 4),LL*.135,'banana',int(rng.integers(3)),.65+.35*(up>.3),.55,1.)
        L.append(m)
    return L
def bamboo(seed,H,nc):
    L=[]
    for lod in(0,1):
        rng=np.random.default_rng(seed); m=M()
        for i in range(nc):
            a=i*2.39996; r=.95*math.sqrt((i+.4)/nc); b=np.array([math.cos(a)*r,math.sin(a)*r,-.1]); h=H*(.72+.28*rng.random()); o=np.array([math.cos(a),math.sin(a),0])*(1.2+2.2*rng.random())*(h/H); C=bez([b,b+[0,0,h*.4],b+o*.35+[0,0,h*.85],b+o+[0,0,h*(.93+.07*rng.random())]],9 if lod==0 else 4); tube(m,C,np.linspace(.052,.014,len(C)),6 if lod==0 else 3,3,.55,(.5,.95),(0,.7))
            for k in range(9 if lod==0 else 4):
                t=.34+.66*(k+.5)/(9 if lod==0 else 4); p=np.array([np.interp(t,np.linspace(0,1,len(C)),C[:,j]) for j in range(3)]); q=rng.random()*6.28; d=np.array([math.cos(q),math.sin(q),.25]); d=unit(d); s=(1.5 if lod==0 else 2.5)*(1.1-.35*t); y=unit(np.cross(d,[0,0,1.])); y2=unit(np.cross(y,d)*(.6)+y*(.8 if rng.random()<.5 else -.8)); card(m,p+d*s*.45,d,y2,s,s,'bamboo',unit(d+[0,0,.8]),.55+.45*t,.6+.4*t,.95)
        L.append(m)
    return L
def tuft(seed,name,n,w,h,spread,ao=.75,tr=.8,sway=.9):
    L=[]
    for lod in(0,1):
        rng=np.random.default_rng(seed); m=M(); k=n if lod==0 else max(2,n//2)
        for i in range(k): a=i*math.pi/k+rng.random()*.5; x=np.array([math.cos(a),math.sin(a),0]); o=np.array([rng.random()-.5,rng.random()-.5,0])*spread; s=(.85+.3*rng.random())*(1 if lod==0 else 1.15); z=np.array([-x[1],x[0],0])*(.18*(rng.random()-.5)); y=unit(np.array([0,0,1.])+z); N=[z*2+[0,0,1.]]*2+[z*2+x*.2+[0,0,1.2]]*2; q=M(); card(q,o+[0,0,-.03],x,y,w*s,h*s,name,np.array(N),ao,0,tr,0.); q.K[0]=np.array([[0,ao*.45,0,tr],[0,ao*.45,0,tr],[0,min(1,ao*1.25),sway,tr],[0,min(1,ao*1.25),sway,tr]]); m.add(q.P[0],q.N[0],q.U[0],q.K[0],q.I[0])
        L.append(m)
    return L
def dead(seed,H):
    L=[]
    for lod in(0,1):
        rng=np.random.default_rng(seed); m=M(); C=bez([[0,0,-.3],[.1,0,H*.4],[-.2,.15,H*.75],[.1,.1,H]],9 if lod==0 else 4); tube(m,C,np.linspace(.26,.06,len(C)),9 if lod==0 else 5,2,1.2,(.8,1))
        for i in range(6 if lod==0 else 4): t=.45+.5*rng.random(); p=np.array([np.interp(t,np.linspace(0,1,len(C)),C[:,j]) for j in range(3)]); a=rng.random()*6.28; l=H*(.16+.16*rng.random()); d=np.array([math.cos(a),math.sin(a),.6]); tube(m,bez([p,p+d*l*.3,p+d*l*.6+[0,0,.2*l],p+d*l],5 if lod==0 else 3),np.linspace(.07,.012,5 if lod==0 else 3),4,2,1.,(.9,1))
        L.append(m)
    return L
S3=['small0','small1','small2']; IS=['island0','island1']; PA=['pach0t','pach1t','pach2t']
T={}
T['giant0']=tree(11,19.5,.62,8.4,20.6,6.0,17,S3+['island1'],3.0,(340,112),butt=2.1,lean=.8,vines=7,forks=6); T['giant1']=tree(12,17.5,.55,7.4,18.6,6.0,15,S3,2.8,(310,104),butt=1.7,lean=1.2,vines=6,forks=6)
T['tall0']=tree(21,15.5,.30,5.0,15.9,5.6,13,S3,2.4,(230,80),lean=1.2,vines=2); T['tall1']=tree(22,13.6,.26,5.2,13.6,5.0,13,S3+IS,2.4,(230,80),lean=1.6,vines=3); T['tall2']=tree(23,17.0,.33,4.4,17.0,6.4,13,IS+['small2'],2.3,(225,78),lean=.9,vines=2)
T['slim0']=tree(31,4.6,.075,1.75,5.6,1.7,5,PA,1.35,(64,24),lean=.5,forks=3,sides=(7,4)); T['slim1']=tree(32,6.0,.09,2.1,7.0,1.8,6,PA+['small2'],1.5,(76,28),lean=.8,forks=3,sides=(7,4))
T['hill0']=tree(41,5.6,.24,4.3,7.6,2.3,10,IS+['small1'],1.9,(180,58),lean=1.0,forks=6); T['hill1']=tree(42,4.6,.21,3.7,6.3,2.2,9,IS,1.8,(165,54),lean=1.4,forks=6)
T['palm0']=palm(51,8.2,17); T['palm1']=palm(52,6.4,15); T['banana0']=banana(61,3.4,8); T['banana1']=banana(62,2.7,7); T['bamboo0']=bamboo(71,13,17); T['bamboo1']=bamboo(72,11,14)
T['bush0']=bush(81,2.9,2.4,PA,1.15,(60,22)); T['bush1']=bush(82,3.4,2.7,S3,1.35,(64,24)); T['bush2']=bush(83,2.4,1.7,IS,1.05,(48,18))
T['reeds']=tuft(91,'reeds',5,1.7,2.35,.9,.8); T['grass']=tuft(92,'grass',4,1.15,.80,.5,.8); T['rice']=tuft(93,'rice',4,.95,.85,.5,.85,.9); T['dead0']=dead(95,6.5); T['dead1']=dead(96,4.2)
def scans():
    """the scanned plants, rocks and logs, thinned out in Blender"""
    import bpy; sys.path.insert(0,os.path.dirname(os.path.abspath(__file__))); from cells import clear,load
    def grab(o,ratio,quad,scale,kind,ground=True,ao0=.45,sway=.6,tr=.55,h=None):
        wd=o.modifiers.new('w','WELD'); wd.merge_threshold=.0004*max(o.dimensions)
        d=o.modifiers.new('d','DECIMATE'); d.ratio=ratio; d.use_collapse_triangulate=True; me=o.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh(); me.calc_loop_triangles(); n=len(me.loop_triangles); L=np.empty(n*3,np.int32); me.loop_triangles.foreach_get('loops',L); vi=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',vi); co=np.empty(len(me.vertices)*3); me.vertices.foreach_get('co',co); co=co.reshape(-1,3)@np.array(o.matrix_world)[:3,:3].T; uv=np.empty(len(me.loops)*2); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)%1.0000001; cn=np.array([list(c.vector) for c in me.corner_normals])@np.array(o.matrix_world)[:3,:3].T
        P=co[vi[L]]; U=uv[L]; N=cn[L]; key=np.concatenate([np.round(P,4),np.round(U,4),np.round(N,1)],1); _,ix,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); P,U,N=P[ix],U[ix],N[ix]; P=P*scale; qx,qy=quad; U=np.stack([(qx+U[:,0])/2,(1-qy+U[:,1])/2],1); z=P[:,2]; hh=max(1e-6,z.max()); m=M(); t=np.clip(z/hh,0,1); m.add(P,N,U,np.stack([np.full(len(P),kind),ao0+(1-ao0)*np.sqrt(t),sway*t*t,np.full(len(P),tr)],1),inv.ravel()); o.modifiers.remove(d); o.modifiers.remove(wd); return m
    W={}
    for a,names,quad,sc,r in [('anthurium_botany_01',[('anth0','anthurium_botany_01_a'),('anth1','anthurium_botany_01_b'),('anth2','anthurium_botany_01_c')],(0,0),1.75,(900,260)),('fern_02',[('fern0','fern_02_b'),('fern1','fern_02_c')],(1,0),1.25,(1300,320)),('calathea_orbifolia_01',[('cala0','calathea_orbifolia_01_a'),('cala1','calathea_orbifolia_01_b')],(0,1),2.0,(1100,300))]:
        clear(); O={o.name:o for o in load(a)}
        for n,on in names:
            o=O[on]; T0=sum(len(p.vertices)-2 for p in o.data.polygons); W[n]=[grab(o,min(1,r[0]/T0),quad,sc,1),grab(o,min(1,r[1]/T0),quad,sc,1)]; print(n,T0,[m.tris for m in W[n]])
    for a,names,quad,sc,r in [('rock_moss_set_01',[(f'rock{i}',f'rock_moss_set_01_rock0{i+1}') for i in range(6)],(0,0),1.,(1500,300,60)),('dead_tree_trunk_02',[('log0','dead_tree_trunk_02')],(1,0),1.25,(1500,350,70)),('tree_stump_02',[('stump0','tree_stump_02')],(0,1),1.1,(1000,240,50)),('boulder_01',[('boulder0','boulder_01')],(1,1),1.,(2200,450,90))]:
        clear(); O={o.name:o for o in load(a)}
        for n,on in names:
            o=O.get(on) or list(O.values())[0]; T0=sum(len(p.vertices)-2 for p in o.data.polygons); W[n]=[grab(o,min(1,k/T0),quad,sc,1,ao0=.55,sway=0,tr=0) for k in r]; print(n,T0,[m.tris for m in W[n]])
    return W
if __name__=='__main__':
    W=scans(); 
    # Blender z up -> game y up
    head=[]; body=[]; at=0
    def pad(b): return b+b'\0'*(-len(b)%4)
    for n,L in list(T.items())+list(W.items()):
        e=dict(name=n,scan=int(n[:3] in('roc','log','stu','bou')),lods=[]); 
        for m in L:
            P,N,U,K,I=m.out(); P=np.stack([P[:,0],P[:,2],-P[:,1]],1); N=np.stack([N[:,0],N[:,2],-N[:,1]],1); assert len(P)<65536; blobs=[P.astype('<f4').tobytes(),np.concatenate([np.round(N*127),np.zeros((len(N),1))],1).astype('i1').tobytes(),U.astype('<f4').tobytes(),np.clip(np.round(K*[1,255,255,255]),0,255).astype('u1').tobytes(),pad(I.astype('<u2').tobytes())]; e['lods'].append([at,len(P),len(I)]); b=b''.join(blobs); body.append(b); at+=len(b)
        P=L[0].out()[0]; e['r']=round(float(np.abs(P[:,:2]).max()),2); e['h']=round(float(P[:,2].max()),2); e['R']=round(float(np.linalg.norm(P-[0,0,P[:,2].max()/2],axis=1).max()),2); head.append(e); print(n,[len(m.out()[4])//3 for m in L],e['r'],e['h'])
    h=json.dumps(head).encode(); h+=b' '*(-len(h)%4); raw=struct.pack('<I',len(h))+h+b''.join(body); open(os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../public/assets/jungle/')+'plants.dat','wb').write(gzip.compress(raw,9)); print(len(raw)>>10,'KB raw',len(gzip.compress(raw,9))>>10,'KB')
