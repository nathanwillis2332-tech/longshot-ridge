"""python3 tools/blender/scan/loose.py : how freely each vertex of the scanned people can move, for coat hems, scarf ends, sleeves and trouser legs.
Writes public/assets/[modes/zombies/]human/loose.dat (gzip): u32 header length, JSON {name: [verts of lod0, lod1, lod2]}, then per vertex 2 bytes: looseness, flutter."""
import json,struct,gzip,os,sys,numpy as np; from PIL import Image
D=os.path.dirname(os.path.abspath(__file__))+'/../../../public/assets/'+('modes/zombies/' if 'zombies' in sys.argv else '')+'human/'; head={}; out=[]
S=lambda a,b,x:(lambda t:t*t*(3-2*t))(np.clip((x-a)/(b-a),0,1)); T={5126:'<f4',5120:'i1',5121:'u1',5123:'<u2',5125:'<u4'}
for n in sorted(f[:-4] for f in os.listdir(D) if f.endswith('.glb') and os.path.exists(D+f[:-4]+'_c.webp'))+(['operator'] if 'zombies' in sys.argv else []): # python3 loose.py [zombies]
    A=D if os.path.exists(D+n+'.glb') else D.replace('modes/zombies/','') # the soldier is a survivor of Dead Waves too
    b=open(A+n+'.glb','rb').read(); jl=struct.unpack_from('<I',b,12)[0]; j=json.loads(b[20:20+jl]); B=b[28+jl:]; head[n]=[]; mk=np.asarray(Image.open(A+n+'_m.webp').convert('RGB')).astype(float)/255
    def get(k):
        a=j['accessors'][k]; v=j['bufferViews'][a['bufferView']]; c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; t=np.dtype(T[a['componentType']]); st=v.get('byteStride') or c*t.itemsize; o=v.get('byteOffset',0)+a.get('byteOffset',0)
        return np.ndarray((a['count'],c),t,B,o,(st,t.itemsize)).copy()
    for l in range(3):
        p=next(m for m in j['meshes'] if m['name']==f'lod{l}')['primitives'][0]; P=get(p['attributes']['POSITION']); I=get(p['indices']).reshape(-1,3).astype(int); x,y,z=P.T
        if l==0:
            uv=get(p['attributes']['TEXCOORD_0'])/65535; h=mk.shape[0]; q=mk[np.clip((uv[:,1]*h).astype(int),0,h-1),np.clip((uv[:,0]*h).astype(int),0,h-1)]; scarf=(q[:,1]>.3)&(q[:,1]<.7); top=q[:,1]>=.7; leg=q[:,2]>=.7; skin=(q[:,2]>.3)&~leg
        else:
            a=np.round(get(p['attributes']['COLOR_0'])[:,3]/255*4); skin=a==1; scarf=a==2; leg=a==3; top=a==4
        ax=np.abs(x); hem=top&(ax<.34); arm=top&(ax>=.30)
        w=np.where(hem,S(1.00,.52,y),0.)+np.where(arm,.10,0.)+np.where(leg,.10*S(.16,.40,y)*S(1.0,.75,y),0.)
        w=np.maximum(w,np.where(scarf&(y<1.56),.55*S(1.50,1.28,y),0.)); tail=(scarf|(~skin&(y>1.45)))&(z<-.115)&(y<1.70)&(ax<.2); w=np.where(tail,np.maximum(w,.9*S(1.64,1.36,y)*S(-.115,-.165,z)),w)
        if n in('sniper','woman','man','riot'): w*=.5
        if n=='operator': w*=.25 # plates, pouches and straps hold it all down
        f=np.where(skin,0.,np.where(top|leg|scarf,.35,.0)); f=np.where(arm|(leg&(y<.9)&(y>.2)),.8,f); f=np.maximum(f,np.where(skin,0,w)); f=np.where(y<.17,0,f); w=np.where(skin,0,w)
        # one value per place, smoothed over the surface so nothing tears
        _,first,inv=np.unique(np.round(P/2e-5).astype(np.int64),axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); m=len(first); E=inv[I]; e=np.concatenate([E[:,[0,1]],E[:,[1,2]],E[:,[2,0]]]); cnt=np.bincount(inv,minlength=m)
        def smooth(a,it):
            a=np.bincount(inv,a,m)/cnt; d=np.bincount(e[:,0],minlength=m)+np.bincount(e[:,1],minlength=m)
            for _ in range(it): a=.4*a+.6*(np.bincount(e[:,0],a[e[:,1]],m)+np.bincount(e[:,1],a[e[:,0]],m))/np.maximum(d,1)
            return a[inv]
        it=[14,5,2][l]; r=np.stack([smooth(w,it),smooth(f,it)],1); out.append((np.clip(r,0,1)*255+.5).astype(np.uint8).tobytes()); head[n].append(len(P)); 
        if l==0: print(n,len(P),'loose>.3:',round(float((r[:,0]>.3).mean()),3),'max',r[:,0].max().round(2))
h=json.dumps(head,separators=(',',':')).encode(); h+=b' '*(-len(h)%4); open(D+'loose.dat','wb').write(gzip.compress(struct.pack('<I',len(h))+h+b''.join(out),9)); print(os.path.getsize(D+'loose.dat')//1024,'KB')
