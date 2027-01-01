"""prep.py in.glb out.glb [triangles] : makes a dense generated model (half a million triangles, 4096 textures, turned by its node) fit for build.sh:
one upright mesh looking along +Z with its feet at 0, 60,000 triangles with the seams of the atlas kept, textures of 2048. Env: TEX (2048), LUM (brightness, 1), SAT (colour strength, .86: generated cloth is more colourful than washed cloth in the sun)"""
import sys,os,json,struct,io,subprocess,tempfile; import numpy as np; from PIL import Image,ImageEnhance
src,dst=sys.argv[1:3]; want=int(sys.argv[3]) if len(sys.argv)>3 else 60000; HERE=os.path.dirname(os.path.abspath(__file__)); TMP=os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'scan'); os.makedirs(TMP,exist_ok=True)
b=open(src,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
def acc(i):
    a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; c={'SCALAR':1,'VEC2':2,'VEC3':3}[a['type']]; t={5126:np.float32,5125:np.uint32,5123:np.uint16}[a['componentType']]; s=v.get('byteStride') or c*t().itemsize; o=v.get('byteOffset',0)+a.get('byteOffset',0)
    return np.ndarray((a['count'],c),t,B,o,(s,t().itemsize)).copy()
assert len(j['meshes'])==1 and len(j['meshes'][0]['primitives'])==1,'one mesh expected'
node=next(q for q in j['nodes'] if 'mesh' in q); pr=j['meshes'][0]['primitives'][0]; V,N,U=[acc(pr['attributes'][k]).astype(float) for k in('POSITION','NORMAL','TEXCOORD_0')]; F=acc(pr['indices']).reshape(-1,3).astype('<u4')
if 'rotation' in node:
    x,y,z,w=node['rotation']; R=np.array([[1-2*(y*y+z*z),2*(x*y-z*w),2*(x*z+y*w)],[2*(x*y+z*w),1-2*(x*x+z*z),2*(y*z-x*w)],[2*(x*z-y*w),2*(y*z+x*w),1-2*(x*x+y*y)]]); V=V@R.T; N=N@R.T
V=V*np.array(node.get('scale',[1,1,1]))+np.array(node.get('translation',[0,0,0])); V[:,1]-=V[:,1].min(); V[:,[0,2]]-=(V[:,[0,2]].max(0)+V[:,[0,2]].min(0))/2; H=V[:,1].max(); K=1.8/H
if len(F)>want: # fingers, face: the simplifier keeps what its error says; the hands get a little more by being locked at half the density first
    open(TMP+'/p.in','wb').write((V*K).astype('<f4').tobytes()+np.concatenate([N,U],1).astype('<f4').tobytes()+F.tobytes()+np.zeros(len(V),np.uint8).tobytes())
    subprocess.check_call(['node',HERE+'/simplify.mjs',TMP+'/p.in',TMP+'/p.out',str(len(V)),str(F.size),str(want)]); r=open(TMP+'/p.out','rb').read(); c=np.frombuffer(r,'<u4',1)[0]; ix=np.frombuffer(r,'<u4',c,4); u,inv=np.unique(ix,return_inverse=True); V,N,U,F=V[u],N[u],U[u],inv.reshape(-1,3).astype('<u4')
m=j['materials'][pr['material']]; pbr=m['pbrMetallicRoughness']; out=bytearray(); views=[]; A=[]; imgs=[]
def put(d,**k):
    while len(out)%4: out.append(0)
    views.append({'buffer':0,'byteOffset':len(out),'byteLength':len(d)}); out.extend(d); return len(views)-1
for a,t in((V,'VEC3'),(N,'VEC3'),(U,'VEC2')): a=a.astype('<f4'); A.append({'bufferView':put(a.tobytes()),'componentType':5126,'count':len(a),'type':t,**({'min':a.min(0).tolist(),'max':a.max(0).tolist()} if len(A)==0 else {})})
A.append({'bufferView':put(F.tobytes()),'componentType':5125,'count':int(F.size),'type':'SCALAR'})
def tex(t,q):
    v=j['bufferViews'][j['images'][j['textures'][t['index']]['source']]['bufferView']]; o=v.get('byteOffset',0); im=Image.open(io.BytesIO(B[o:o+v['byteLength']])).convert('RGB'); im=im.resize((min(int(os.environ.get('TEX','2048')),im.size[0]),)*2,Image.LANCZOS); im=ImageEnhance.Color(im).enhance(float(os.environ.get('SAT','.86'))).point(lambda v:int(v*float(os.environ.get('LUM','1')))) if len(imgs)==0 else im; f=io.BytesIO(); im.save(f,'JPEG',quality=q,subsampling=0); imgs.append({'bufferView':put(f.getvalue()),'mimeType':'image/jpeg'}); return {'index':len(imgs)-1}
mat={'pbrMetallicRoughness':{'baseColorTexture':tex(pbr['baseColorTexture'],95)}}
if pbr.get('metallicRoughnessTexture'): mat['pbrMetallicRoughness']['metallicRoughnessTexture']=tex(pbr['metallicRoughnessTexture'],93)
if m.get('normalTexture'): mat['normalTexture']=tex(m['normalTexture'],95)
g={'asset':{'version':'2.0'},'scene':0,'scenes':[{'nodes':[0]}],'nodes':[{'mesh':0}],'meshes':[{'primitives':[{'attributes':{'POSITION':0,'NORMAL':1,'TEXCOORD_0':2},'indices':3,'material':0}]}],'materials':[mat],'textures':[{'source':i} for i in range(len(imgs))],'images':imgs,'accessors':A,'bufferViews':views,'buffers':[{'byteLength':len(out)}]}
s=json.dumps(g).encode(); s+=b' '*(-len(s)%4); 
while len(out)%4: out.append(0)
open(dst,'wb').write(struct.pack('<4sII',b'glTF',2,28+len(s)+len(out))+struct.pack('<I4s',len(s),b'JSON')+s+struct.pack('<I4s',len(out),b'BIN\0')+bytes(out)); print(dst,len(F),'triangles',len(V),'vertices',os.path.getsize(dst)>>10,'KB')
