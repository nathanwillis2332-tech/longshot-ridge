# Leaf clusters cut out of Poly Haven's scanned trees and plants, rendered flat (colour + alpha) and as normals, 1024 px each
import bpy,sys,math,numpy as np,mathutils,os,tempfile
M=os.path.join(os.environ.get('LR_MODELS') or os.path.join(tempfile.gettempdir(),'models'),'') # LR_MODELS: folder with the Poly Haven models, one folder each
CELLS=os.environ.get('LR_CELLS') or os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'jungle/cells'); os.makedirs(CELLS,exist_ok=True)
def clear(): bpy.ops.wm.read_factory_settings(use_empty=True)
def load(a): bpy.ops.import_scene.gltf(filepath=f'{M}{a}/{a}.gltf'); return [o for o in bpy.data.objects if o.type=='MESH']
def crop(o,c,R,keep=None):
    """new object: faces of o whose centre lies within R of c (world), optionally only some material names"""
    me=o.data; n=len(me.polygons); ce=np.empty(n*3,np.float32); me.polygons.foreach_get('center',ce); ce=ce.reshape(-1,3); mw=np.array(o.matrix_world); w=ce@mw[:3,:3].T+mw[:3,3]; rng=np.random.default_rng(3)
    d=np.linalg.norm(w-np.array(c),axis=1)/R; ok=d<1
    if keep is not None: mi=np.empty(n,np.int32); me.polygons.foreach_get('material_index',mi); ok&=np.isin(mi,[i for i,m in enumerate(me.materials) if any(k in m.name for k in keep)])
    ls=np.empty(n,np.int32); lt=np.empty(n,np.int32); me.polygons.foreach_get('loop_start',ls); me.polygons.foreach_get('loop_total',lt); vi=np.empty(len(me.loops),np.int32); me.loops.foreach_get('vertex_index',vi); co=np.empty(len(me.vertices)*3,np.float32); me.vertices.foreach_get('co',co); co=co.reshape(-1,3); uv=np.empty(len(me.loops)*2,np.float32); me.uv_layers[0].data.foreach_get('uv',uv); uv=uv.reshape(-1,2); mi=np.empty(n,np.int32); me.polygons.foreach_get('material_index',mi)
    idx=np.nonzero(ok)[0]; assert (lt[idx]==3).all(); L=(ls[idx][:,None]+np.arange(3)).ravel(); V=vi[L]; u,inv=np.unique(V,return_inverse=True); m2=bpy.data.meshes.new('crop'); m2.vertices.add(len(u)); m2.vertices.foreach_set('co',(co[u]@mw[:3,:3].T+mw[:3,3]).ravel()); m2.loops.add(len(L)); m2.loops.foreach_set('vertex_index',inv.astype(np.int32)); m2.polygons.add(len(idx)); m2.polygons.foreach_set('loop_start',np.arange(len(idx),dtype=np.int32)*3); m2.update(calc_edges=True); l=m2.uv_layers.new(); l.data.foreach_set('uv',uv[L].ravel())
    for m in me.materials: m2.materials.append(m)
    m2.polygons.foreach_set('material_index',mi[idx]); m2.polygons.foreach_set('use_smooth',np.ones(len(idx),bool)); m2.update(); q=bpy.data.objects.new('crop',m2); bpy.context.scene.collection.objects.link(q); return q
def flat(kind):
    """every material: only its colour, or only its normal in camera space, with its cut-out"""
    for m in bpy.data.materials:
        nt=m.node_tree; b=next((n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'),None)
        if not b: continue
        out=next(n for n in nt.nodes if n.type=='OUTPUT_MATERIAL'); em=nt.nodes.get('EM') or nt.nodes.new('ShaderNodeEmission'); em.name='EM'; tr=nt.nodes.get('TR') or nt.nodes.new('ShaderNodeBsdfTransparent'); tr.name='TR'; mx=nt.nodes.get('MX') or nt.nodes.new('ShaderNodeMixShader'); mx.name='MX'
        a=b.inputs['Alpha']; 
        if a.is_linked: nt.links.new(a.links[0].from_socket,mx.inputs[0])
        else: mx.inputs[0].default_value=1
        nt.links.new(tr.outputs[0],mx.inputs[1]); nt.links.new(em.outputs[0],mx.inputs[2]); nt.links.new(mx.outputs[0],out.inputs[0])
        if kind=='c':
            c=b.inputs['Base Color']
            if c.is_linked: nt.links.new(c.links[0].from_socket,em.inputs[0])
        else:
            g=nt.nodes.get('GE') or nt.nodes.new('ShaderNodeNewGeometry'); g.name='GE'; v=nt.nodes.get('VT') or nt.nodes.new('ShaderNodeVectorTransform'); v.name='VT'; v.vector_type='NORMAL'; v.convert_from='WORLD'; v.convert_to='CAMERA'; ad=nt.nodes.get('AD') or nt.nodes.new('ShaderNodeVectorMath'); ad.name='AD'; ad.operation='MULTIPLY_ADD'; ad.inputs[1].default_value=(.5,.5,-.5); ad.inputs[2].default_value=(.5,.5,.5)
            nl=b.inputs['Normal']; nt.links.new(nl.links[0].from_socket if nl.is_linked else g.outputs['Normal'],v.inputs[0]); nt.links.new(v.outputs[0],ad.inputs[0]); nt.links.new(ad.outputs[0],em.inputs[0])
def shoot(name,center,W,H,view,px=1024,up='Z',py=None):
    sc=bpy.context.scene; sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=24; sc.cycles.use_denoising=False; sc.cycles.transparent_max_bounces=32; sc.cycles.max_bounces=0; sc.render.film_transparent=True; sc.view_settings.view_transform='Raw'; sc.render.resolution_x=px; sc.render.resolution_y=py or int(px*H/W); sc.render.image_settings.file_format='PNG'; sc.render.image_settings.color_mode='RGBA'; sc.render.image_settings.color_depth='16'
    cam=bpy.data.cameras.new('c'); cam.type='ORTHO'; cam.ortho_scale=max(W,H); o=bpy.data.objects.new('c',cam); sc.collection.objects.link(o); d=mathutils.Vector(view).normalized(); o.location=mathutils.Vector(center)+d*30; o.rotation_euler=(-d).to_track_quat('-Z',up).to_euler(); cam.clip_end=100; sc.camera=o
    for k in 'cn': flat(k); sc.render.filepath=f'{CELLS}/{name}_{k}.png'; bpy.ops.render.render(write_still=True)
    print('done',name,flush=True)
if __name__=='__main__':
    J=sys.argv[1]
    clear(); O=load({'jac':'jacaranda_tree','small':'tree_small_02','island':'island_tree_02','pach':'pachira_aquatica_01','anth':'anthurium_botany_01','fern':'fern_02','cala':'calathea_orbifolia_01','shr4':'shrub_04','shr3':'shrub_03','nettle':'nettle_plant'}[J])
    dg=bpy.context.evaluated_depsgraph_get()
    if J in('jac','small','island'):
        o=O[0]; me=o.data; n=len(me.polygons); ce=np.empty(n*3,np.float32); me.polygons.foreach_get('center',ce); ce=ce.reshape(-1,3); mw=np.array(o.matrix_world); w=ce@mw[:3,:3].T+mw[:3,3]; lo,hi=w.min(0),w.max(0); print('box',lo,hi); R={'jac':1.9,'small':.62,'island':.62}[J]; mid=(lo+hi)/2; rng=np.random.default_rng(5); mi=np.empty(n,np.int32); me.polygons.foreach_get('material_index',mi); leaf=np.isin(mi,[i for i,m in enumerate(me.materials) if 'leaves' in m.name]); L=w[leaf]
        r=np.linalg.norm((L-mid)/((hi-lo)/2),axis=1); outer=L[(r>.62)&(r<.85)&(L[:,2]>mid[2]-.1*(hi[2]-lo[2]))]; best=[]
        for t in range(60):
            c=outer[rng.integers(len(outer))]; k=(np.linalg.norm(L[::20]-c,axis=1)<R*.8).sum(); best.append((k,tuple(c)))
        best.sort(reverse=True); pick=[]
        for k,c in best:
            if all(np.linalg.norm(np.array(c)-np.array(p))>R*1.6 for p in pick): pick.append(c)
            if len(pick)==3: break
        o.hide_render=True
        for i,c in enumerate(pick):
            q=crop(o,c,R*.96); v=np.array(c)-mid; v[2]*=.4; print(J,i,len(q.data.polygons)); shoot(f'{J}{i}',c,2*R,2*R,v); bpy.data.objects.remove(q)
    else:
        def only(o): 
            for q in O: q.hide_render=q not in o
        groups={'pach':[[a for a in O if a.name.endswith('_'+k)] for k in 'dca'],'anth':[[O[0]],[O[1]]],'fern':[[o] for o in O if o.name in('fern_02_b','fern_02_c')],'cala':[[O[0]],[O[1]]],'shr4':[[O[0]]],'shr3':[[o] for o in O[:2]],'nettle':[[o] for o in O if 'tall' in o.name]}[J]
        for i,g in enumerate(groups):
            P=np.concatenate([np.array([list(o.matrix_world@mathutils.Vector(c)) for c in o.bound_box]) for o in g]); lo,hi=P.min(0),P.max(0); c=(lo+hi)/2; W=max(hi[0]-lo[0],hi[2]-lo[2])*1.04; only(g); print(J,i,lo,hi); shoot(f'{J}{i}',c,W,W,(.0,-1,.12))
            if J in('pach','fern','anth'): D=max(hi[0]-lo[0],hi[1]-lo[1])*1.04; shoot(f'{J}{i}t',c,D,D,(0.001,0,1),up='Y')
