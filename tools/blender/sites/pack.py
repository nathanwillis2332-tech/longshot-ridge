# <work folder>/sites/m_*.npz style meshes (LR_TMP, default the system's temp folder) -> public/assets/sites/sites.dat (gzip): [u32 header length][json][u8 planes]
import numpy as np, json, gzip, os, tempfile
WORK=os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'sites')+os.sep
from kit import *
from numba import njit
@njit(cache=True)
def tipsify(F,n,k): # vertex cache order: neighbouring triangles follow each other, so indices and deltas stay small
    m=len(F); off=np.zeros(n+1,np.int64)
    for t in range(m):
        for c in range(3): off[F[t,c]+1]+=1
    for i in range(n): off[i+1]+=off[i]
    adj=np.empty(3*m,np.int64); fill=off[:-1].copy()
    for t in range(m):
        for c in range(3): v=F[t,c]; adj[fill[v]]=t; fill[v]+=1
    live=np.diff(off); ts=np.zeros(n,np.int64); done=np.zeros(m,np.bool_); out=np.empty(m,np.int64); o=0; stamp=k+1; dead=[0]; dead.pop(); cur=0; f=0
    while f>=0:
        cand=[0]; cand.pop()
        for q in range(off[f],off[f+1]):
            t=adj[q]
            if done[t]: continue
            done[t]=True; out[o]=t; o+=1
            for c in range(3):
                v=F[t,c]; dead.append(v); cand.append(v); live[v]-=1
                if stamp-ts[v]>k: ts[v]=stamp; stamp+=1
        best=-1; bp=-1
        for v in cand:
            if live[v]>0:
                p=0
                if stamp-ts[v]+2*live[v]<=k: p=stamp-ts[v]
                if p>bp: bp=p; best=v
        if best<0:
            while len(dead):
                v=dead.pop()
                if live[v]>0: best=v; break
            while best<0 and cur<n:
                if live[cur]>0: best=cur
                cur+=1
        f=best
    return out[:o]
OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../public/assets/sites')
def reorder(m):
    F=m.F; flat=F.ravel(); u,first,inv=np.unique(flat,return_index=True,return_inverse=True); o=np.argsort(first); rank=np.empty(len(o),int); rank[o]=np.arange(len(o)); src=u[o]; return M(F=rank[inv].reshape(-1,3),**{a:getattr(m,a)[src] for a in M.K})
def sorttris(m):
    c=m.P[m.F].mean(1); lo=c.min(0); k=((c-lo)/max(1e-6,(c.max(0)-lo).max())*63).astype(int); code=np.zeros(len(c),int)
    for b in range(6):
        for a in range(3): code|=((k[:,a]>>b)&1)<<(3*b+a)
    m.F=m.F[np.argsort(code,kind='stable')]; return m
def enc(m,blob):
    if not len(m.F): return {'nv':0,'nt':0,'o':[0,0,0],'s':1,'at':len(blob)}
    m=reorder(sorttris(m)); m.F=m.F[tipsify(m.F.astype(np.int64),len(m.P),24)]; m=reorder(m); n=len(m.P); lo=m.P.min(0); sc=max(.0018 if (m.P.max(0)-lo).max()>4 else .0004,float((m.P.max(0)-lo).max()/65535)); q=np.round((m.P-lo)/sc).astype(np.int64)
    uv=m.UV-np.floor(m.UV.min(0)); 
    if np.abs(uv).max()>31: print('uv range',uv.max())
    uq=np.round(np.clip(uv,0,31.9)*1024).astype(np.int64)*2; uq*=((m.L<32)|((m.L>=76)&(m.L<80)))[:,None]; h={'nv':n,'nt':len(m.F),'o':[round(float(x),4) for x in lo],'s':sc,'at':len(blob)}
    def p16(a): d=np.diff(a,prepend=0)&0xffff; blob.extend((d&255).astype(np.uint8).tobytes()); blob.extend((d>>8).astype(np.uint8).tobytes())
    def p8(a): blob.extend((np.diff(a.astype(np.int64),prepend=0)&255).astype(np.uint8).tobytes())
    for k in range(3): p16(q[:,k])
    for k in range(3): p8(np.round(np.clip(m.N[:,k],-1,1)*63).astype(np.int64)*2)
    for k in range(2): p16(uq[:,k])
    p8(np.round(m.L)); 
    q8=lambda a: np.round(np.clip(a,0,1)*127).astype(np.int64); G=q8(m.C[:,1]); p8(G*2); p8(((q8(m.C[:,0])-G)*2)&255); p8(((q8(m.C[:,2])-G)*2)&255)
    for a in (m.MA,m.DU,m.AO,m.SW): p8(np.round(np.clip(a,0,1)*63)*4+(a>.995)*3)
    f=m.F.ravel(); hi=np.maximum.accumulate(np.concatenate([[-1],f[:-1]])); c=hi+1-f; assert c.min()>=0; blob.extend((c&255).astype(np.uint8).tobytes()); blob.extend(((c>>8)&255).astype(np.uint8).tobytes()); blob.extend(((c>>16)&255).astype(np.uint8).tobytes()); return h
def write(shells,props,chunks,name='sites.dat'):
    blob=bytearray(); H={'shells':{k:[enc(m,blob) for m in v] for k,v in shells.items()},'props':{k:[enc(m,blob) for m in v] for k,v in props.items()},'chunks':chunks}; j=json.dumps(H,separators=(',',':')).encode(); j+=b' '*((-len(j))%4); d=gzip.compress(np.uint32(len(j)).tobytes()+j+bytes(blob),9); open(f'{OUT}/{name}','wb').write(d); print('sites.dat',len(d)//1024,'kB, raw',len(blob)//1024,'kB'); return H
def save(p,L): np.savez_compressed(p,n=len(L),**{f'{a}{i}':(getattr(m,a).astype(np.float32) if a!='F' else m.F) for i,m in enumerate(L) for a in list(M.K)+['F']})
def load(p): z=np.load(p); return [M(F=z[f'F{i}'],**{a:z[f'{a}{i}'] for a in M.K}) for i in range(int(z['n']))]
