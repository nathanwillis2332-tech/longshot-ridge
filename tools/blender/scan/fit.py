"""fit.py in.glb out.npz [--h 1.80] : finds joints in an A-pose character mesh, skins it to our skeleton and re-poses it into skeleton.json's rest pose."""
import sys,json,struct,heapq,os
import numpy as np
from scipy.spatial import cKDTree
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import dijkstra,connected_components
HERE=os.path.dirname(os.path.abspath(__file__)); SK=json.load(open(HERE+'/../../../src/human/skeleton.json'))
def load(p):
    b=open(p,'rb').read(); n=struct.unpack('<I',b[12:16])[0]; j=json.loads(b[20:20+n]); B=b[28+n:]
    def acc(i):
        a=j['accessors'][i]; v=j['bufferViews'][a['bufferView']]; o=v.get('byteOffset',0)+a.get('byteOffset',0); c={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[a['type']]; t={5126:np.float32,5125:np.uint32,5123:np.uint16,5121:np.uint8}[a['componentType']]
        return np.frombuffer(B,t,a['count']*c,o).reshape(-1,c).copy()
    pr=j['meshes'][0]['primitives'][0]; A=pr['attributes']; imgs=[]
    for im in j['images']: v=j['bufferViews'][im['bufferView']]; imgs.append(B[v.get('byteOffset',0):v.get('byteOffset',0)+v['byteLength']])
    m=j['materials'][pr['material']]; XF=os.environ.get('FACEX'); T=lambda k:imgs[j['textures'][k['index']]['source']] if k else None; pbr=m['pbrMetallicRoughness']
    rot=(lambda v:np.stack([-v[:,2],v[:,1],v[:,0]],1)) if XF else (lambda v:v) # FACEX: the model looks along +X, turn it to +Z
    return rot(acc(A['POSITION']).astype(float)),rot(acc(A['NORMAL']).astype(float)),acc(A['TEXCOORD_0']).astype(float),acc(pr['indices']).reshape(-1,3).astype(int),dict(color=T(pbr.get('baseColorTexture')),normal=T(m.get('normalTexture')),orm=T(pbr.get('metallicRoughnessTexture')))
BN,PAR,TP=[],{},{}
for n,p,*q in SK['center']: BN.append(n); PAR[n]=p; TP[n]=np.array(q,float)
ctr=set(BN)
for s,sg in (('L',1),('R',-1)):
    for n,p,x,y,z in SK['left']: BN.append(n+s); PAR[n+s]=p if p in ctr else p+s; TP[n+s]=np.array([sg*x,y,z],float)
def ring(P): return P.min(0)*.5+P.max(0)*.5
def joints(V,F,H,ov={}):
    """source joint positions. V in metres, feet at 0, facing +Z, left +X"""
    k=H/1.80; J={}; E=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]); L=np.linalg.norm(V[E[:,0]]-V[E[:,1]],axis=1)+1e-6
    G=coo_matrix((L,(E[:,0],E[:,1])),shape=(len(V),)*2).tocsr(); G=G.maximum(G.T)
    sl=lambda y,x0,x1,h=.012:V[(np.abs(V[:,1]-y)<h)&(V[:,0]>x0)&(V[:,0]<x1)]
    for s,sg in (('L',1),('R',-1)):
        X=V[:,0]*sg; far=np.argmax(np.where(V[:,1]>.70*k,X-.6*V[:,1],-9)); T=V[far]
        S=np.array([sg*.182*k,1.425*k,ring(V[(np.abs(V[:,1]-1.40*k)<.02)&(X>.17*k)])[2]])
        u=(T-S)/np.linalg.norm(T-S); wc=T-u*.19*k
        # hand = everything past the wrist plane near the arm axis
        for it in range(3):
            t=(V-wc)@u; r=np.linalg.norm(V-wc-np.outer(t,u),axis=1); m=(np.abs(t)<.012)&(r<.07)&(X>.2); wc=wc*.3+ring(V[m])*.7; wc=wc+u*(((T-wc)@u)-.185*k); 
        t=(V-wc)@u; r=np.linalg.norm(V-wc-np.outer(t,u),axis=1); hand=np.where((t>-.01)&(r<.13)&(X>.22))[0]
        g=G[hand][:,hand]; src=np.where(np.abs(t[hand])<.010)[0]; d=dijkstra(g,indices=src,min_only=True); d[~np.isfinite(d)]=-1
        cand=np.argsort(-d); tr=cKDTree(V[hand]); best=None
        for rad in (.035,.028,.022,.017,.013):
            tips=[]
            for i in cand:
                if d[i]<.055*k: break
                nb=tr.query_ball_point(V[hand[i]],.008*k)
                if d[nb].max()>d[i]+.0015 and rad>.02: pass
                if any(np.linalg.norm(V[hand[i]]-V[hand[q]])<.0135*k for q in tips): continue
                dd=dijkstra(g,indices=i,limit=rad*k)
                if d[np.isfinite(dd)].max()>d[i]+1e-9: continue
                tips.append(i)
            if best is None or abs(len(tips)-5)<abs(len(best)-5): best=tips
            if len(tips)>=5: break
        tips=best
        # thumb = the tip farthest from the mean of the others, then index..pinky by distance from it
        Pt=V[hand[tips]]; iso=[np.sort(np.linalg.norm(Pt-q,axis=1))[1] for q in Pt]; th=int(np.argmax(iso));
        if os.environ.get('THUMB')=='front' and len(tips)>=4: short=np.argsort([d[i] for i in tips])[:2]; th=int(max(short,key=lambda q:Pt[q][2]))   # palms down: of the two shortest the thumb is the one in front
        order=sorted(tips,key=lambda i:np.linalg.norm(V[hand[i]]-Pt[th])); 
        if len(order)>5: order=order[:1]+sorted(sorted(order[1:],key=lambda i:-d[i])[:4],key=lambda i:np.linalg.norm(V[hand[i]]-Pt[th]))
        if len(order)==5: r4=order[1:]; ax4=V[hand[r4[-1]]]-V[hand[r4[0]]]; order=order[:1]+sorted(r4,key=lambda i:V[hand[i]]@ax4)
        if os.environ.get('MITT'): # fingers that lie against each other: the thumb of the left hand is given, the other four share the end of the hand from front to back
            Hv=V[hand]; th0=Hv[int(np.argmin(np.linalg.norm(Hv-np.array([float(c) for c in os.environ['MITT'].split(',')])*[sg,1,1],axis=1)))]; th_=int(np.argmin(np.linalg.norm(Hv-th0,axis=1))); ac=np.array([0,0,1.])-u*u[2]; ac/=np.linalg.norm(ac); far_=(np.linalg.norm(Hv-th0,axis=1)>.034*k)&((Hv-wc)@u>.10*k); tt=(Hv-wc)@u; ax_=(Hv-wc)@ac; end=far_&(tt>tt[far_].max()-.05*k); hi,lo=np.percentile(ax_[end],98),np.percentile(ax_[end],2); order=[th_]
            for q in range(4): b_=end&(ax_<=hi-(hi-lo)*q/4+1e-9)&(ax_>=hi-(hi-lo)*(q+1)/4-1e-9); mid=hi-(hi-lo)*(q+.5)/4; order.append(int(np.flatnonzero(b_)[np.argmax(tt[b_]-4*np.abs(ax_[b_]-mid))]))
        J['_tips'+s]=V[hand[order]]; J['_n'+s]=len(order)
        names=['thumb','index','middle','ring','pinky']
        if len(order)!=5: print('WARNING',s,'found',len(order),'finger tips'); 
        if len(order)<5: order=[]
        for nme,i in zip(names,order):
            segs=[('End',None)]+[(str(j),None) for j in (3,2,1)]; q=[TP[nme+'End'+s],TP[nme+'3'+s],TP[nme+'2'+s],TP[nme+'1'+s]]; ln=np.array([np.linalg.norm(q[a]-q[a+1]) for a in range(3)])
            dt=dijkstra(g,indices=i); hk=(d[i]/(np.linalg.norm(TP[nme+'End'+s]-TP['hand'+s])*1.03)); hk=np.clip(hk,.8,1.25); C=[]
            reach=.060*k if nme!='thumb' else .055*k
            for a in np.arange(.004,reach,.004):
                mm=np.where(np.abs(dt-a)<.004)[0]
                if len(mm)<4: continue
                C.append((a,ring(V[hand[mm]])))
            if len(C)<3: C=[(0.,V[hand[i]]),(reach/2,V[hand[i]]+(wc-V[hand[i]])*(reach/2/max(.05,np.linalg.norm(wc-V[hand[i]])))),(reach,V[hand[i]]+(wc-V[hand[i]])*(reach/max(.05,np.linalg.norm(wc-V[hand[i]]))))]
            aa=np.array([c[0] for c in C]); cc=np.array([c[1] for c in C]); f=lambda x: np.array([np.interp(x,aa,cc[:,b]) if x<=aa[-1] else cc[-1,b]+(cc[-1,b]-cc[len(cc)//2,b])/(aa[-1]-aa[len(cc)//2])*(x-aa[-1]) for b in range(3)])
            J[nme+'End'+s]=V[hand[i]]; acc=np.cumsum(ln*hk); 
            for nn,a in zip('321',acc): J[nme+nn+s]=f(a)
        if os.environ.get('MITT'): # the other four run side by side from the row of knuckles to the tips: cut the hand across, a quarter of its width for each
            nn_=np.cross(u,ac); dd=(Hv-wc)@nn_; no_thumb=np.linalg.norm(Hv-th0,axis=1)>.034*k; tm=max(tt[i] for i in order[1:])
            def cut(t_,q): m_=no_thumb&(np.abs(tt-t_)<.008*k); h_,l_=np.percentile(ax_[m_],96),np.percentile(ax_[m_],4); w_=min(h_-l_,.088*k); return wc+u*t_+ac*(l_+w_*(1-(q+.5)/4))+nn_*(np.percentile(dd[m_],5)+np.percentile(dd[m_],95))/2
            for q,nme in enumerate(names[1:]):
                te=tt[order[q+1]]; J[nme+'End'+s]=V[hand[order[q+1]]]; L_=(.078,.084,.079,.066)[q]*k
                for nn,f_ in(('1',1.),('2',.55),('3',.26)): J[nme+nn+s]=cut(te-L_*f_,q)
        J['hand'+s]=wc; tot=np.linalg.norm(S-wc); J['upperArm'+s]=S
        line=lambda q: S+(wc-S)*q
        el=line(.527); t2=(V-el)@u; r2=np.linalg.norm(V-el-np.outer(t2,u),axis=1); m=(np.abs(t2)<.015)&(r2<.085)&(X>.20*k); J['foreArm'+s]=ring(V[m]) if m.sum()>20 else el
        J['upperArmTwist'+s]=(J['upperArm'+s]+J['foreArm'+s])/2; J['foreArmTwist'+s]=(J['foreArm'+s]+J['hand'+s])/2; J['clavicle'+s]=np.array([sg*.022*k,1.440*k,S[2]+.02])
        lx=(0,.4) if sg>0 else (-.4,0); an=ring(sl(.10*k,*lx)); kn=ring(sl(.50*k,*lx)); th=ring(sl(.78*k,*(np.array(lx)*.75))); J['foot'+s]=np.array([an[0],.092*k,an[2]+.004]); J['shin'+s]=kn+np.array([0,0,.012]); 
        hp=np.array([sg*.095*k,.935*k,th[2]]); J['thigh'+s]=hp; ft=V[(V[:,1]<.09*k)&(X>0)]; toe=ft[np.argmax(ft[:,2])]; heel=ft[np.argmin(ft[:,2])]; fl=toe[2]-heel[2]; dirx=(toe[0]-an[0]); J['toesEnd'+s]=np.array([toe[0],.022,toe[2]-.012]); J['toes'+s]=np.array([an[0]+dirx*.62,.026,heel[2]+fl*.70])
    fg=[f+n for f in('thumb','index','middle','ring','pinky') for n in('1','2','3','End')]
    for s,o in(('L','R'),('R','L')):
        if J['_n'+s]<5<=J['_n'+o] or os.environ.get('MIRROR')==s:
            print('mirroring hand',o,'->',s); m=np.array([-1,1,1]); 
            for f in fg: J[f+s]=(J[f+o]-J['hand'+o])*m+J['hand'+s]
    z=lambda y,x=.05:ring(V[(np.abs(V[:,1]-y)<.012)&(np.abs(V[:,0])<x)])[2]
    J['hips']=np.array([0,.965*k,(J['thighL'][2]+J['thighR'][2])/2]); zc=J['hips'][2]
    J['spine']=np.array([0,1.070*k,zc-.006]); J['chest']=np.array([0,1.195*k,zc-.014]); J['upperChest']=np.array([0,1.325*k,(J['upperArmL'][2]+J['upperArmR'][2])/2-.004]); 
    hd=V[V[:,1]>1.62*k]; J['neck']=np.array([0,1.495*k,z(1.50*k)-.012]); hz=ring(V[(np.abs(V[:,1]-1.66*k)<.01)&(np.abs(V[:,0])<.1)])[2]; J['head']=np.array([0,1.590*k,hz-.012]); J['jaw']=np.array([0,1.612*k,hz+.018]); J['headEnd']=np.array([0,1.78*k,hz]); 
    for s,sg in (('L',1),('R',-1)): J['eye'+s]=np.array([sg*.032,1.665*k,hz+.075])
    J.update({a:np.array(b,float) for a,b in ov.items()}); return J,G
def dense(V,F,n):
    """light models have too few vertices to take rings from: split every triangle in four, n times (used for finding the joints only)"""
    for _ in range(n):
        E=np.sort(np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]),axis=1); u,inv=np.unique(E,axis=0,return_inverse=True); inv=inv.reshape(-1)+len(V); m=len(F); a,b,c=inv[:m],inv[m:2*m],inv[2*m:]
        V=np.concatenate([V,(V[u[:,0]]+V[u[:,1]])/2]); F=np.concatenate([np.stack([F[:,0],a,c],1),np.stack([a,F[:,1],b],1),np.stack([c,b,F[:,2]],1),np.stack([a,b,c],1)])
    return V,F
if __name__=='__main__':
    ov=json.loads(sys.argv[sys.argv.index('--ov')+1]) if '--ov' in sys.argv else {}
    V,N,U,F,img=load(sys.argv[1]); H=float(sys.argv[sys.argv.index('--h')+1]) if '--h' in sys.argv else 1.80
    k=H/np.ptp(V[:,1]); V=V*k; V[:,1]-=V[:,1].min(); V[:,0]-=(V[:,0].min()+V[:,0].max())/2 if os.environ.get('CENTRE')=='hands' else np.median(V[(V[:,1]>.95)&(V[:,1]<1.4)&(np.abs(V[:,0])<.2),0]); q=np.round(V/1e-5).astype(np.int64); _,first,inv=np.unique(q,axis=0,return_index=True,return_inverse=True); inv=inv.reshape(-1); W=V[first]; FW=inv[F]; ok=(FW[:,0]!=FW[:,1])&(FW[:,1]!=FW[:,2])&(FW[:,0]!=FW[:,2]); FW=FW[ok]
    DV,DF=dense(W,FW,int(os.environ.get('DENSE','0'))); J,G=joints(DV,DF,H,ov); print('verts',len(V),'welded',len(W)); 
    for s in 'LR': print(s,'tips',J['_tips'+s].round(3).tolist(),'arm',np.linalg.norm(J['upperArm'+s]-J['foreArm'+s]).round(3),np.linalg.norm(J['foreArm'+s]-J['hand'+s]).round(3))
    np.savez(sys.argv[2],V=V,N=N,U=U,F=F,W=W,FW=FW,inv=inv,names=np.array(BN),J=np.array([J[b] for b in BN]),T=np.array([TP[b] for b in BN]),P=np.array([BN.index(PAR[b]) if PAR[b] else -1 for b in BN]))
    for k2,b in img.items():
        if b: open(os.path.splitext(sys.argv[2])[0]+'_'+k2+'.img','wb').write(b)
