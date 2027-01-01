"""Scanned props. python3 scans.py bake <name> in.glb | layers | props
A generated object (half a million triangles, its own textures) becomes one of the loose things of sites.dat: turned straight, cut to the size of its collision box, reduced to three levels,
unwrapped into its place on one of four shared pictures (scan0..3, layers of the texture array all buildings use: no draw call more), and the fine shape of the dense object baked into normals and shade.
Work folder: <LR_TMP>/sites. `bake` needs Blender as a module (bpy); `layers` writes public/assets/sites/scan*_[cn].webp, `patch <sites.dat> ...` puts the shapes into the packed files."""
import numpy as np, sys, os, time, json, subprocess, tempfile
HERE=os.path.dirname(os.path.abspath(__file__)); T=os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'sites')+os.sep; OUT=os.path.join(HERE,'../../../public/assets/sites')
# name: layer, place on it (u0,v0,u1,v1), size x y z in metres (front +z), triangles near, middle, far, surface whose fine grain is laid over it, turn in quarter circles after straightening
S=dict(sandbags=(0,(0,0,1,1),(2.02,.97,.68),(4950,2000,900),'cloth'),
 sacks=(1,(0,0,1,.5),(1.22,.66,.88),(2600,1000,420),'cloth'), firewood=(1,(0,.5,1,1),(1.66,.74,.60),(3600,1300,600),'wood'),
 rubble=(2,(0,0,1,.5),(2.1,.50,1.7),(3600,1600,700),'concrete'), hay=(2,(0,.5,1,1),(1.10,.46,.72),(2200,800,300),'reed'),
 barrel=(3,(0,0,1,.5),(.58,.885,.58),(1500,600,300),'metal'), tyre=(3,(0,.5,.5,1),(.745,.215,.745),(1400,560,240),None), jar=(3,(.5,.5,1,1),(.56,.80,.50),(1500,560,240),'concrete'))
DET=dict(plaster=0,brick=1,dirt=2,stone=3,concrete=4,wood=5,metal=6,alu=7,cloth=8,bark=9,reed=10); SZ=2048
def bake(name,src):
    import bpy,bmesh,mathutils
    lay,(u0,v0,u1,v1),size,tris,det=S[name]; t=time.time(); size=np.array(size); bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); hi=[x for x in bpy.data.objects if x.type=='MESH'][0]; bpy.context.view_layer.objects.active=hi; hi.select_set(True); bpy.ops.object.parent_clear(type='CLEAR_KEEP_TRANSFORM'); bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    for x in [x for x in bpy.data.objects if x is not hi]: bpy.data.objects.remove(x)
    me=hi.data; n=len(me.vertices); P=np.empty(n*3); me.vertices.foreach_get('co',P); P=P.reshape(-1,3) # z up, front -y
    XY=P[:,:2]; best=min(((lambda q:(np.ptp(np.percentile(q[:,0],[.4,99.6]))*np.ptp(np.percentile(q[:,1],[.4,99.6])),a))(XY@np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])) for a in np.radians(np.arange(-45,45,1.))))[1] if name not in('tyre','jar','barrel','rubble') else 0
    a=best+np.radians(float(os.environ.get('TURN',0))); P[:,:2]=XY@np.array([[np.cos(a),-np.sin(a)],[np.sin(a),np.cos(a)]])
    if name not in('tyre','jar','barrel','rubble') and np.ptp(P[:,0])<np.ptp(P[:,1]): P[:,:2]=P[:,:2]@np.array([[0,1],[-1,0]])
    lo,up=np.percentile(P,.1,axis=0),np.percentile(P,99.9,axis=0); want=size[[0,2,1]]; k=want/(up-lo); print(name,'turned',round(np.degrees(a)),'stretch',(k/k.mean()).round(2)); P=(P-np.array([(lo[0]+up[0])/2,(lo[1]+up[1])/2,lo[2]]))*k; me.vertices.foreach_set('co',P.ravel()); me.update()
    b=bmesh.new(); b.from_mesh(me); bmesh.ops.remove_doubles(b,verts=b.verts,dist=2e-5*3); b.to_mesh(me); b.free()
    if 'custom_normal' in me.attributes: me.attributes.remove(me.attributes['custom_normal'])
    me.shade_smooth()
    lo_=hi.copy(); lo_.data=me.copy(); bpy.context.scene.collection.objects.link(lo_); bpy.ops.object.select_all(action='DESELECT'); lo_.select_set(True); bpy.context.view_layer.objects.active=lo_
    b=bmesh.new(); b.from_mesh(lo_.data); par=list(range(len(b.verts))); b.verts.ensure_lookup_table() # loose crumbs go: they eat triangles
    seen=set(); parts=[]
    for v in b.verts:
        if v.index in seen: continue
        st=[v]; seen.add(v.index); p=[]
        while st:
            w=st.pop(); p.append(w)
            for e in w.link_edges:
                o=e.other_vert(w)
                if o.index not in seen: seen.add(o.index); st.append(o)
        parts.append(p)
    big=max(map(len,parts)); dead=[v for p in parts if len(p)<big*.004 for v in p]; print('parts',len(parts),'dropped',sum(len(p)<big*.004 for p in parts)); bmesh.ops.delete(b,geom=dead,context='VERTS')
    under=[f for f in b.faces if f.normal.z<-.75 and f.calc_center_median().z<.02] if name not in('tyre','barrel') else []; bmesh.ops.delete(b,geom=under,context='FACES'); b.to_mesh(lo_.data); b.free() # nobody sees what lies on the ground
    while len(lo_.data.polygons)>tris[0]*1.02:
        m=lo_.modifiers.new('d','DECIMATE'); m.ratio=max(tris[0]/len(lo_.data.polygons),.12); bpy.ops.object.modifier_apply(modifier='d')
    for u in list(lo_.data.uv_layers): lo_.data.uv_layers.remove(u)
    lo_.data.uv_layers.new(name='u'); lo_.data.shade_smooth(); bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=np.radians(66),island_margin=.0,area_weight=.6)
    bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT'); W,H=u1-u0,v1-v0; D=lo_.data.uv_layers['u'].data; nl=len(D); uv=np.empty(nl*2); D.foreach_get('uv',uv); uv=uv.reshape(-1,2)*[1/W,1/H]; uv/=uv.max(); D.foreach_set('uv',uv.ravel()) # packed in the shape of its place
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT'); bpy.ops.uv.pack_islands(shape_method='CONCAVE',rotate=True,scale=True,margin_method='FRACTION',margin=.0045); bpy.ops.object.mode_set(mode='OBJECT')
    w,h=int(SZ*W),int(SZ*H); sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.use_denoising=False; sc.render.bake.use_selected_to_active=True; sc.render.bake.cage_extrusion=.02*max(size)/1.0; sc.render.bake.max_ray_distance=.045*max(size); sc.render.bake.margin=10; sc.render.bake.margin_type='EXTEND'
    mat=hi.data.materials[0]; nt=mat.node_tree; bs=[q for q in nt.nodes if q.type=='BSDF_PRINCIPLED'][0]; out=[q for q in nt.nodes if q.type=='OUTPUT_MATERIAL'][0]; L=bs.inputs['Base Color'].links; em=nt.nodes.new('ShaderNodeEmission')
    lm=bpy.data.materials.new('lo'); lm.use_nodes=True; lo_.data.materials.clear(); lo_.data.materials.append(lm); tn=lm.node_tree.nodes.new('ShaderNodeTexImage'); lm.node_tree.nodes.active=tn
    def run(kind,samples,data):
        im=bpy.data.images.new(kind,w,h,float_buffer=True,is_data=data); tn.image=im; sc.cycles.samples=samples; bpy.ops.object.select_all(action='DESELECT'); hi.select_set(True); lo_.select_set(True); bpy.context.view_layer.objects.active=lo_; bpy.ops.object.bake(type=kind); a=np.empty(w*h*4,np.float32); im.pixels.foreach_get(a); return a.reshape(h,w,4)[...,:3].copy()
    N=run('NORMAL',4,True); A=run('AO',24,True) if (setattr(sc,'world',bpy.data.worlds.new('w')) or setattr(sc.world.light_settings,'distance',.25) or True) else None
    nt.links.new(L[0].from_socket,em.inputs['Color']); nt.links.new(em.outputs[0],out.inputs['Surface']); C=run('EMIT',4,False)
    lm2=lo_.data; lm2.calc_loop_triangles(); lt=lm2.loop_triangles; F=np.empty(len(lt)*3,int); lt.foreach_get('loops',F); VI=np.empty(nl,int); lm2.loops.foreach_get('vertex_index',VI); V=np.empty(len(lm2.vertices)*3); lm2.vertices.foreach_get('co',V); V=V.reshape(-1,3); VN=np.empty(len(V)*3); lm2.vertices.foreach_get('normal',VN); VN=VN.reshape(-1,3); uv=np.empty(nl*2); lm2.uv_layers['u'].data.foreach_get('uv',uv); uv=uv.reshape(-1,2)
    key=np.concatenate([VI[:,None],np.round(uv*16384).astype(int)],1); q,first,inv=np.unique(key,axis=0,return_index=True,return_inverse=True); inv=inv.ravel(); Pq=V[VI[first]]; Nq=VN[VI[first]]; UV=uv[first]; F=inv[F].reshape(-1,3)
    y=lambda a: np.stack([a[:,0],a[:,2],-a[:,1]],1) # Blender z up, front -y -> y up, front +z
    np.savez_compressed(T+f'scan_{name}.npz',P=y(Pq),N=y(Nq),UV=UV,F=F,C=C.astype(np.float16),NM=N.astype(np.float16),AO=A[...,0].astype(np.float16)); print(name,len(F),'triangles',len(Pq),'corners, used',round(float((A.sum(-1)>0).mean()),2),round(time.time()-t),'s',flush=True)
def layers():
    from PIL import Image
    srgb=lambda c: np.where(c<.0031308,c*12.92,1.055*np.maximum(c,1e-6)**(1/2.4)-.055)
    for l in range(4):
        Cc=np.full((SZ,SZ,3),.2); Nn=np.zeros((SZ,SZ,2)); H=np.full((SZ,SZ),1.)
        for n,(ly,(u0,v0,u1,v1),*_) in S.items():
            f=T+f'scan_{n}.npz'
            if ly!=l or not os.path.exists(f): continue
            z=np.load(f); c=z['C'].astype(float); nm=z['NM'].astype(float)*2-1; ao=z['AO'].astype(float); hole=(np.abs(z['NM']).sum(-1)<1e-4) # never painted: take the colour next to it
            if hole.any():
                from scipy.ndimage import distance_transform_edt as edt
                i=edt(hole,return_distances=False,return_indices=True); c=c[i[0],i[1]]; nm=nm[i[0],i[1]]; ao=ao[i[0],i[1]]
            t=np.clip(nm[...,:2]/np.maximum(nm[...,2:],.25),-1,1); ys,xs=slice(int(v0*SZ),int(v1*SZ)),slice(int(u0*SZ),int(u1*SZ)); Cc[ys,xs]=c*(.62+.38*ao[...,None]); Nn[ys,xs]=t; H[ys,xs]=ao # Blender's first row is v=0 and the game reads the picture's first row as v=0: nothing to turn
        half=lambda a: (a[0::2,0::2]+a[1::2,0::2]+a[0::2,1::2]+a[1::2,1::2])/4
        c,n,h=half(Cc),half(Nn),half(H); print(l,'mean colour',c.mean((0,1)).round(3)); Image.fromarray((np.clip(srgb(c),0,1)*255+.5).astype(np.uint8)).save(f'{OUT}/scan{l}_c.webp',quality=88,method=6)
        st=np.concatenate([n[...,0]*.5+.5,n[...,1]*.5+.5,h]); Image.fromarray((np.clip(st,0,1)*255+.5).astype(np.uint8)).convert('L').save(f'{OUT}/scan{l}_n.webp',quality=72,method=6); print([os.path.getsize(f'{OUT}/scan{l}_{k}.webp')//1024 for k in 'cn'],'kB')
def simplify(P,N,UV,F,want):
    a,b=T+'s.in',T+'s.out'; open(a,'wb').write(P.astype(np.float32).tobytes()+np.concatenate([N,UV],1).astype(np.float32).tobytes()+F.astype(np.uint32).tobytes()+np.zeros(len(P),np.uint8).tobytes())
    subprocess.check_call(['node',os.path.join(HERE,'../scan/simplify.mjs'),a,b,str(len(P)),str(F.size),*map(str,want)],env={**os.environ,'K0':'1','FLAGS':'Permissive'},stdout=subprocess.DEVNULL); r=np.fromfile(b,np.uint32); n=r[:len(want)]; o=len(want); L=[]
    for k in n: L.append(r[o:o+k].reshape(-1,3).astype(int)); o+=k
    return L
def load(name,colour=(.5,.5,.5),dust=.35):
    """three levels of a scan, ready for sites.dat: standing on y=0, front +z"""
    from kit import M; from pack import reorder
    lay,(u0,v0,u1,v1),size,tris,det=S[name]; z=np.load(T+f'scan_{name}.npz'); P,N,F=z['P'],z['N'],z['F']; uv=z['UV']*[u1-u0,v1-v0]+[u0,v0]
    L=[F]+simplify(P,N,z['UV'],F,tris[1:]); o=[]
    for f in L: m=M(P=P.copy(),N=N.copy(),UV=uv.copy(),F=f,L=np.full(len(P),76.+lay),MA=np.full(len(P),DET[det]/63 if det else 0.),C=np.array(colour,float),DU=np.clip(.10-P[:,1],0,.1)*10*dust,AO=np.clip(.62+P[:,1]*3,0,.985)); o.append(reorder(m))
    return o
def relight(m,want):
    from pack import reorder
    from kit import M
    return reorder(M(F=simplify(m.P,m.N,m.UV,m.F,(want,))[0],**{a:getattr(m,a) for a in M.K}))
def props():
    import kit,pack; from kit import rot,join,M
    K=(.60,.60,.60); out={}; cp=lambda L: [m.copy() for m in L]; has=lambda n: os.path.exists(T+f'scan_{n}.npz')
    if has('sandbags'):
        L=load('sandbags',(.50,.47,.43),.55); L[0]=relight(L[0],4900); out['sandbags']=[m.xf(sc=(1.09,1,.985)) for m in L] # 2.2 m: walls side by side reach into each other
    if has('sacks'):
        out['sacks']=load('sacks',(.50,.48,.45),.4)
        y=.425; L=[]
        for m in out['sacks'][:2]: # a single one: the top of the pile, cut off where it lies on the others
            m=m.copy(); k=(m.P[:,1]>y)[m.F].all(1); m.F=m.F[k]; m=pack.reorder(m); m.P[:,1]=(m.P[:,1]-y)*1.0; m.P[:,[0,2]]-=(m.P[:,[0,2]].min(0)+m.P[:,[0,2]].max(0))/2; m.AO=np.clip(.62+m.P[:,1]*3,0,.985); L.append(m)
        out['sack']=L+[M()]
    if has('hay'): out['hay']=load('hay',(.52,.49,.43),.25)
    if has('firewood'): out['firewood']=load('firewood',(.60,.58,.56),.25)
    if has('rubble'):
        L=load('rubble',(.47,.455,.41),.2)
        for m in L: m.xf(sc=(.84,.84,.84)); m.P[:,1]-=.035; r=np.hypot(m.P[:,0]/.88,m.P[:,2]/.71); m.P[:,1]-=.05*np.clip((r-.78)/.2,0,1); m.DU=np.clip(1-m.P[:,1]/.10,0,1)*.9+np.clip((r-.7)/.25,0,1)*.4; m.DU=np.clip(m.DU,0,1) # the flat rim of the scan goes into the ground and under sand
        out['rubble']=L; out['bricksFallen']=cp(L); out['bricksFallen_96d73']=[m.xf(rot(2.4,'y'),sc=(1.12,1.2,1.12)) for m in cp(L)]
    if has('jar'): L=load('jar',(.55,.55,.54),.45); out['jarL']=L; out['jarM']=[m.xf(rot(1.9,'y'),sc=.64) for m in cp(L[:2])]+[M()]
    if has('barrel'):
        L=load('barrel',(.70,.67,.62),.5)
        for m in L: m.DU=np.maximum(m.DU,(m.P[:,1]>.84)*(m.N[:,1]>.8)*.30)
        out['barrel']=L; out['barrelLying']=[]
        for m in cp(L): m=m.xf(rot(np.pi/2,'z')@rot(.6,'y')).at(.44,.287,0); m.DU=np.clip(.16-m.P[:,1],0,.16)*3+(m.N[:,1]>.8)*.2; m.AO=np.clip(.6+m.P[:,1]*2,0,.985); out['barrelLying'].append(m)
    if has('tyre'):
        L=load('tyre',(.46,.45,.44),.3); out['tyre']=L[:2]+[M()]; out['tyre_edf5e']=[m.at(0,-.1075,0).rx(1.2).at(0,.362,0) for m in cp(L[:2])]+[M()]; q=[(.3,.03,-.02),(2.9,-.04,.03),(4.6,.02,.04)]
        out['tyres']=[join(*[m.copy().ry(a).at(x,i*.208,z) for i,(a,x,z) in enumerate(q)]) for m in L]
    import props as PR, kit as KT # not scans, but their farther levels used to be other stones and other branches: now they are made from the near one
    for n,f,t in(('stones',stones,(3000,640,200)),('treeDead',PR.treeDead,(0,1100,420))):
        KT.setq(1); KT.seed(sum(ord(ch)*(j+7) for j,ch in enumerate(n))%9973); m=f()
        if t[0]: m=pack.reorder(M(F=simplify(m.P,m.N,m.UV,m.F,t[:1])[0],**{a:getattr(m,a) for a in M.K}))
        KT.bake_ao(m,28); out[n]=[m]+[pack.reorder(M(F=g,**{a:getattr(m,a).copy() for a in M.K})) for g in simplify(m.P,m.N,m.UV,m.F,t[1:])]
    return out
def stones():
    """broken field stones of very different size, half in the ground, no two alike"""
    from kit import rock,join,rnd; import kit; L=[]
    for i in range(17):
        s=.045+.15*rnd(0,1)**2.2; r=rock(s,s*rnd(.55,.95),s*rnd(.6,1.35),'concrete',np.array([.47,.40,.325])*rnd(.8,1.1),3,int(rnd(13,20)),.035,24).rx(rnd(-.7,.7)).ry(rnd(0,6.28)); r.P[:,1]-=r.P[:,1].min()+s*rnd(.25,.6); a,d=rnd(0,6.28),abs(kit.RNG.normal(0,.95)); m=r.at(d*np.cos(a),0,d*np.sin(a)); m.DU=np.clip(.06-m.P[:,1],0,.06)*9; L.append(m)
    return join(*L)
def patch(file,new):
    """puts the scans into a sites.dat and leaves every other shape in it as it is, byte for byte"""
    import gzip,struct; from pack import enc
    b=gzip.open(file).read(); n=struct.unpack('<I',b[:4])[0]; H=json.loads(b[4:4+n]); bin_=b[4+n:]; allh=sorted([h for g in('shells','props') for v in H[g].values() for h in v if h.get('nt')],key=lambda h:h['at']); end={id(h):(allh[i+1]['at'] if i+1<len(allh) else len(bin_)) for i,h in enumerate(allh)}; blob=bytearray(); was={}
    for g in('shells','props'):
        for k,v in H[g].items():
            if g=='props' and k in new: was[k]=[h['nt'] for h in v]; H[g][k]=[enc(m,blob) for m in new[k]]; print(k,was[k],'->',[h['nt'] for h in H[g][k]]); continue
            for h in v:
                if h.get('nt'): a=h['at']; h['at']=len(blob); blob.extend(bin_[a:end[id(h)]])
                else: h['at']=len(blob)
    j=json.dumps(H,separators=(',',':')).encode(); j+=b' '*((-len(j))%4); d=gzip.compress(np.uint32(len(j)).tobytes()+j+bytes(blob),9); open(file,'wb').write(d); print(os.path.basename(file),len(b)>>10,'->',(len(blob)+len(j))>>10,'kB raw,',len(d)>>10,'kB')
if __name__=='__main__' and sys.argv[1]=='layers': layers()
if __name__=='__main__' and sys.argv[1]=='patch':
    new=props()
    for f in sys.argv[2:]: patch(f,{k:[m.copy() for m in v] for k,v in new.items()})
if __name__=='__main__' and sys.argv[1]=='bake': bake(sys.argv[2],sys.argv[3])
