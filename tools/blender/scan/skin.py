"""skin.py fit.npz out.npz : heat weights on the fitted joints (Blender), twist split, then re-pose into the game's rest pose."""
import bpy,sys,numpy as np
from mathutils import Vector
d=np.load(sys.argv[1]); W,FW,J,T,P=d['W'],d['FW'],d['J'],d['T'],d['P']; names=[str(n) for n in d['names']]; ix={n:i for i,n in enumerate(names)}
B=lambda p:Vector((p[0],-p[2],p[1])) # model (Y up, +Z front) -> blender
bpy.ops.wm.read_factory_settings(use_empty=True)
me=bpy.data.meshes.new('m'); me.from_pydata([B(p) for p in W],[],[tuple(int(i) for i in f) for f in FW]); me.update(); ob=bpy.data.objects.new('m',me); bpy.context.scene.collection.objects.link(ob)
child={'hips':'spine','spine':'chest','chest':'upperChest','upperChest':'neck','neck':'head','head':'headEnd'}
for s in 'LR':
    child.update({'clavicle'+s:'upperArm'+s,'upperArm'+s:'foreArm'+s,'foreArm'+s:'hand'+s,'hand'+s:'middle1'+s,'thigh'+s:'shin'+s,'shin'+s:'foot'+s,'foot'+s:'toes'+s,'toes'+s:'toesEnd'+s})
    for f in ('thumb','index','middle','ring','pinky'): child.update({f+'1'+s:f+'2'+s,f+'2'+s:f+'3'+s,f+'3'+s:f+'End'+s})
arm=bpy.data.armatures.new('a'); ao=bpy.data.objects.new('a',arm); bpy.context.scene.collection.objects.link(ao); bpy.context.view_layer.objects.active=ao; bpy.ops.object.mode_set(mode='EDIT')
for n,c in child.items():
    b=arm.edit_bones.new(n); b.head=B(J[ix[n]]); b.tail=B(J[ix[c]]); 
for n in child:
    p=names[P[ix[n]]] if P[ix[n]]>=0 else None
    if p in child: arm.edit_bones[n].parent=arm.edit_bones[p]
bpy.ops.object.mode_set(mode='OBJECT'); ob.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active=ao
bpy.ops.object.parent_set(type='ARMATURE_AUTO')
nV=len(W); A=np.zeros((nV,len(names))); gi={g.index:g.name for g in ob.vertex_groups}
for v in me.vertices:
    for g in v.groups: A[v.index,ix[gi[g.group]]]=g.weight
print('unweighted',(A.sum(1)<1e-4).sum(),'of',nV)
# neighbours for smoothing / filling
E=np.unique(np.sort(np.concatenate([FW[:,[0,1]],FW[:,[1,2]],FW[:,[2,0]]]),axis=1),axis=0); from scipy.sparse import coo_matrix,diags
G=coo_matrix((np.ones(len(E)*2),(np.r_[E[:,0],E[:,1]],np.r_[E[:,1],E[:,0]])),shape=(nV,nV)).tocsr(); D=diags(1/np.maximum(1,np.asarray(G.sum(1)).ravel()))
S=D@G; bad=A.sum(1)<1e-4
for _ in range(200):
    if not bad.any(): break
    A[bad]=(S@A)[bad]; bad=A.sum(1)<1e-4
A/=np.maximum(1e-9,A.sum(1,keepdims=True)); H=W[:,1]
# rigid head: everything above the collar that belongs to head stays with it; keep fingers crisp, relax the rest
fing=np.array([any(n.startswith(f) for f in ('thumb','index','middle','ring','pinky')) for n in names]); soft=1-np.clip(A[:,fing].sum(1)*3,0,1)
for _ in range(4): A=A*(1-.5*soft[:,None])+.5*soft[:,None]*(S@A)
# legs must not leak across the middle, arms not into the other side
for s,sg in (('L',1),('R',-1)):
    for n in names:
        if n.endswith(s) and n not in('jaw',) and len(n)>2: k=np.clip((W[:,0]*sg+.035)/.07,0,1) if n.startswith(('thigh','shin','foot','toes')) else np.clip((W[:,0]*sg+.01)/.05,0,1); A[:,ix[n]]*=k
A/=np.maximum(1e-9,A.sum(1,keepdims=True))
for s in 'LR':
    for a,t,c in (('upperArm','upperArmTwist','foreArm'),('foreArm','foreArmTwist','hand')):
        p,q=J[ix[a+s]],J[ix[c+s]]; u=q-p; L=np.linalg.norm(u); k=np.clip(((W-p)@(u/L))/L,0,1); k=k*k*(3-2*k); w=A[:,ix[a+s]].copy(); A[:,ix[a+s]]=w*(1-k); A[:,ix[t+s]]+=w*k
def limit(A):
    o=np.argsort(-A,axis=1)[:,:4]; w=np.take_along_axis(A,o,1); w[w<.004]=0; w/=w.sum(1,keepdims=True); return o,w
# ---- re-pose
nrm=lambda v:v/np.linalg.norm(v)
def frame(a,b):
    x=nrm(a); z=nrm(np.cross(x,b)); return np.stack([x,np.cross(z,x),z],1)
def minrot(a,b):
    a,b=nrm(a),nrm(b); v=np.cross(a,b); c=a@b; K=np.array([[0,-v[2],v[1]],[v[2],0,-v[0]],[-v[1],v[0],0]]); return np.eye(3)+K+K@K/(1+c)
M=np.zeros((len(names),3,4))
for i,n in enumerate(names):
    base=n.replace('Twist',''); s=n[-1] if n[-1] in 'LR' and n not in('jaw',) else ''; j,t=J[i],T[i]; R=np.eye(3); Sx=np.eye(3)
    if base in child and not base.startswith(('hips','spine','chest','upperChest','neck','head')):
        c=ix[child[base]]; h=ix[base]; a,b=J[c]-J[h],T[c]-T[h]; r=np.linalg.norm(b)/np.linalg.norm(a)
        if base.startswith('hand') or (base[:-2] in('thumb','index','middle','ring','pinky')):
            if base.startswith('hand'):
                ka,kb=J[ix['index1'+s]]-J[ix['pinky1'+s]],T[ix['index1'+s]]-T[ix['pinky1'+s]]; R=frame(b,kb)@frame(a,ka).T; HR={**globals().get('HR',{}),s:R}
            else: R=minrot(HR[s]@a,b)@HR[s]
            u=nrm(a); q=np.clip(r,.75,1.35); Sx=np.eye(3)+(q-1)*np.outer(u,u)
        else:
            R=minrot(a,b); u=nrm(a); Sx=np.eye(3)+(r-1)*np.outer(u,u)
        if base.startswith(('foot','toes')):  # keep soles flat: only yaw
            ya=np.arctan2(a[0],a[2]); yb=np.arctan2(b[0],b[2]); w=yb-ya; R=np.array([[np.cos(w),0,np.sin(w)],[0,1,0],[-np.sin(w),0,np.cos(w)]]); Sx=np.eye(3)
        j,t=J[h],T[h]
    elif n[:-1] in('thumbEnd','indexEnd','middleEnd','ringEnd','pinkyEnd','toesEnd','eye') or n in('jaw','headEnd'): pass
    if base.startswith('foot') or base.startswith('toes'): t=np.array([T[i][0],T[i][1]*0+j[1],T[i][2]]) if base.startswith('toes') else np.array([t[0],j[1],t[2]])
    A3=R@Sx; M[i,:,:3]=A3; M[i,:,3]=t-A3@j
# spread a turned palm along the forearm instead of wringing the cuff
for s in 'LR':
    f,h,tw=ix['foreArm'+s],ix['hand'+s],ix['foreArmTwist'+s]; ax=nrm(T[h]-T[f]); a0=J[h]-J[f]; Rf=minrot(a0,T[h]-T[f]); D=HR[s]@Rf.T; p=np.cross(ax,[0,0,1.]); p=nrm(p); q=D@p; q=q-ax*(q@ax); ang=np.arctan2(np.cross(p,q)@ax,p@q)*.6
    K=np.array([[0,-ax[2],ax[1]],[ax[2],0,-ax[0]],[-ax[1],ax[0],0]]); Rt=np.eye(3)+np.sin(ang)*K+(1-np.cos(ang))*K@K; M[tw,:,:3]=Rt@M[tw,:,:3]; M[tw,:,3]=Rt@(M[tw,:,3]-T[f])+T[f]; print('palm twist',s,round(float(np.degrees(ang)/.6)))
o,w=limit(A); Q=np.einsum('vk,vkij->vij',w,M[o]); X=np.einsum('vij,vj->vi',Q[:,:,:3],W)+Q[:,:,3]; X[:,1]-=X[:,1].min()
inv=d['inv']; Qn=np.linalg.inv(Q[:,:,:3]).transpose(0,2,1)[inv]; N=np.einsum('vij,vj->vi',Qn,d['N']); N/=np.linalg.norm(N,axis=1,keepdims=True)
print('rest height',X[:,1].max().round(3),'span',np.ptp(X[:,0]).round(3)); np.savez(sys.argv[2],V=X[inv],N=N,U=d['U'],F=d['F'],SI=o[inv].astype(np.uint8),SW=w[inv],names=d['names'],T=T,J2=np.einsum('bij,bj->bi',M[:,:,:3],J)+M[:,:,3])
