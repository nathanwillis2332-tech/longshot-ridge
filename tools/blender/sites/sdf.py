# Signed distance volumes for walls, floors, stairs. numba kernels + surface nets + ambient occlusion by marching.
import numpy as np
from numba import njit, prange
@njit(cache=True,fastmath=True)
def h3(x,y,z,s):
    h=(x*374761393)^(y*668265263)^(z*1440662683)^(s*1274126177); h&=0xffffffff; h=((h^(h>>13))*1274126177)&0xffffffff; return ((h^(h>>16))&0xffffff)/16777216.0
@njit(cache=True,fastmath=True)
def n3(x,y,z,s): # value noise -1..1, smooth
    ix=int(np.floor(x)); iy=int(np.floor(y)); iz=int(np.floor(z)); fx=x-ix; fy=y-iy; fz=z-iz; u=fx*fx*fx*(fx*(fx*6-15)+10); v=fy*fy*fy*(fy*(fy*6-15)+10); w=fz*fz*fz*(fz*(fz*6-15)+10)
    a=h3(ix,iy,iz,s); b=h3(ix+1,iy,iz,s); c=h3(ix,iy+1,iz,s); d=h3(ix+1,iy+1,iz,s); e=h3(ix,iy,iz+1,s); f=h3(ix+1,iy,iz+1,s); g=h3(ix,iy+1,iz+1,s); h=h3(ix+1,iy+1,iz+1,s)
    p=a+(b-a)*u; q=c+(d-c)*u; r=e+(f-e)*u; t=g+(h-g)*u; m=p+(q-p)*v; n=r+(t-r)*v; return (m+(n-m)*w)*2-1
@njit(cache=True,fastmath=True)
def f3(x,y,z,s,o):
    a=1.0; r=0.0; n=0.0
    for i in range(o): r+=a*n3(x,y,z,s+i*7); n+=a; a*=.5; x=x*2.03+5.7; y=y*2.03-3.1; z=z*2.03+1.9
    return r/n*1.35
@njit(cache=True)
def interp(px,py,x):
    n=len(px)
    if x<=px[0]: return py[0]
    for i in range(1,n):
        if x<=px[i]: return py[i-1]+(py[i]-py[i-1])*(x-px[i-1])/(px[i]-px[i-1]+1e-9)
    return py[n-1]
@njit(cache=True)
def smin(a,b,k):
    h=max(k-abs(a-b),0.0)/k; return min(a,b)-h*h*k*.25
@njit(cache=True)
def smax(a,b,k): return -smin(-a,-b,k)
@njit(cache=True)
def sst(a,b,x):
    t=(x-a)/(b-a); t=0.0 if t<0 else 1.0 if t>1 else t; return t*t*(3-2*t)

@njit(cache=True,parallel=True)
def wall(D,B,o,h,ax,az,ux,uz,L,ht,y0,hfull,ps,ph,op,rnd,wa,seed,batter,k,brk):
    """D distance, B plaster-loss bias. op rows: s,w,y0,y1,rough. ps/ph: top profile (len 0 = flat at hfull)"""
    nx,ny,nz=D.shape; bx=ax+ux*L; bz=az+uz*L; m=ht+.45; x0=min(ax,bx)-m; x1=max(ax,bx)+m; z0=min(az,bz)-m; z1=max(az,bz)+m; ymax=hfull if len(ps)==0 else ph.max()
    i0=max(0,int((x0-o[0])/h)); i1=min(nx,int((x1-o[0])/h)+2); j0=max(0,int((y0-.5-o[1])/h)); j1=min(ny,int((ymax+.5-o[1])/h)+2); q0=max(0,int((z0-o[2])/h)); q1=min(nz,int((z1-o[2])/h)+2)
    for i in prange(i0,i1):
        X=o[0]+i*h
        for q in range(q0,q1):
            Z=o[2]+q*h
            for j in range(j0,j1):
                Y=o[1]+j*h
                wx=X+wa*n3(X*.55,Y*.5,Z*.55,seed)+wa*.45*n3(X*1.7,Y*1.5,Z*1.7,seed+1); wz=Z+wa*n3(X*.55+9,Y*.5,Z*.55,seed+2)+wa*.45*n3(X*1.7,Y*1.5,Z*1.7+7,seed+3); wy=Y+wa*.5*n3(X*.7,Y*.7+4,Z*.7,seed+4)
                s=(wx-ax)*ux+(wz-az)*uz; t=-(wx-ax)*uz+(wz-az)*ux; hh=ht+(batter*max(0.0,1.0-max(0.0,Y-y0)/2.6) if batter>0 else 0.0)
                if len(ps)==0: top=hfull; br=0.0
                else:
                    tp=interp(ps,ph,s); br=sst(.10,.35,hfull-tp) if brk else 0.0
                    if br>0:
                        cw=.20; ss=s+.05*n3(X*2.2,Y*2.2,Z*2.2,seed+21); c2=np.floor(ss/.62); big=(h3(int(c2),5,2,seed)-.5)*.34; cs=np.floor(ss/cw); sc=(cs+.5)*cw; tq=interp(ps,ph,sc)+big+(h3(int(cs),7,int(np.floor(t/.24)),seed)**2-.35)*.26; tq=np.floor(tq/.12+.5)*.12+.02*n3(X*3,Y*0,Z*3,seed+22); top=min(tp+(tq-tp)*br,hfull)
                    else: top=tp
                top+=.035*n3(X*1.3,1.7,Z*1.3,seed+5)*(1 if wa>0 else .3)
                dx=max(-s,s-L)-rnd*0; dx=abs(s-L*.5)-L*.5+rnd; dy=max(y0-.0-wy,wy-top)+rnd; dz=abs(t)-hh+rnd
                d=min(max(dx,max(dy,dz)),0.0)+np.sqrt(max(dx,0.0)**2+max(dy,0.0)**2+max(dz,0.0)**2)-rnd
                bias=0.0
                for a in range(op.shape[0]):
                    r=op[a,4]; ox=abs(s-op[a,0])-op[a,1]*.5; oy=max(op[a,2]-wy,wy-op[a,3]); e=.035*n3(X*3.1,Y*3.1,Z*3.1,seed+11)*r; c=.05
                    od=min(max(ox+c,oy+c),0.0)+np.sqrt(max(ox+c,0.0)**2+max(oy+c,0.0)**2)-c+e-.012
                    d=smax(d,-od,.06); bias=max(bias,(1-sst(.0,.42,od))*(.62+.5*r))
                if d<B.shape[0]*9:
                    if len(ps)>0: bias=max(bias,br*(1-sst(.05,.75,top-Y))*1.25)
                    else: bias=max(bias,(1-sst(.0,.22,top-Y))*.35)
                    if y0<.2: bias=max(bias,(1-sst(.05,.60,Y))*.62)
                    bias=max(bias,(1-sst(.0,.16,min(s+hh*0+.02,L-s+.02)))*.30*0)
                if d<D[i,j,q]+.1: 
                    if d<.12: B[i,j,q]=max(B[i,j,q],bias)
                D[i,j,q]=smin(D[i,j,q],d,k)
@njit(cache=True,parallel=True)
def slab(D,B,o,h,x0,z0,x1,z1,y0,y1,holes,rects,rnd,wa,seed,k,sag):
    nx,ny,nz=D.shape; i0=max(0,int((x0-.4-o[0])/h)); i1=min(nx,int((x1+.4-o[0])/h)+2); j0=max(0,int((y0-.5-o[1])/h)); j1=min(ny,int((y1+.4-o[1])/h)+2); q0=max(0,int((z0-.4-o[2])/h)); q1=min(nz,int((z1+.4-o[2])/h)+2); cx=(x0+x1)/2; cz=(z0+z1)/2; hx=(x1-x0)/2; hz=(z1-z0)/2
    for i in prange(i0,i1):
        X=o[0]+i*h
        for q in range(q0,q1):
            Z=o[2]+q*h; un=wa*.9*n3(X*.45,3.3,Z*.45,seed)+wa*.5*n3(X*1.6,1.3,Z*1.6,seed+1); sg=sag*max(0.0,1-((X-cx)/hx)**2)*max(0.0,1-((Z-cz)/hz)**2)
            hd=9.0
            for a in range(holes.shape[0]):
                ax=(X-holes[a,0])/holes[a,2]; az=(Z-holes[a,1])/holes[a,3]; r=np.sqrt(ax*ax+az*az); r+=.16*n3(X*1.3,9.1,Z*1.3,seed+3)+.09*n3(X*4,2.2,Z*4,seed+4); hd=min(hd,(r-1)*min(holes[a,2],holes[a,3]))
            for a in range(rects.shape[0]): hd=min(hd,max(max(rects[a,0]-X,X-rects[a,2]),max(rects[a,1]-Z,Z-rects[a,3])))
            for j in range(j0,j1):
                Y=o[1]+j*h; dr=sst(.8,.0,hd)*.10; dx=abs(X-cx)-hx+rnd; dz=abs(Z-cz)-hz+rnd; dy=abs(Y+sg+dr-(y0+y1)/2-un)-(y1-y0)/2+rnd; d=min(max(dx,max(dy,dz)),0.0)+np.sqrt(max(dx,0.0)**2+max(dy,0.0)**2+max(dz,0.0)**2)-rnd
                if hd<8: d=smax(d,-(hd+.05*n3(X*3,Y*6,Z*3,seed+6)+(Y-y0)*.35),.05)
                if d<.03 and d<D[i,j,q]: B[i,j,q]=min(B[i,j,q],-1.0)
                D[i,j,q]=smin(D[i,j,q],d,k)
@njit(cache=True,parallel=True)
def obox(D,B,o,h,cx,cz,yaw,hx,hz,y0,y1,rnd,wa,seed,k,sub,bias,step_n,rise,arch):
    """oriented box. step_n>0: stair rising along local +z from y0 to y1 in step_n steps (solid mass below)"""
    nx,ny,nz=D.shape; R=np.sqrt(hx*hx+hz*hz)+.35; c=np.cos(yaw); s=np.sin(yaw); i0=max(0,int((cx-R-o[0])/h)); i1=min(nx,int((cx+R-o[0])/h)+2); q0=max(0,int((cz-R-o[2])/h)); q1=min(nz,int((cz+R-o[2])/h)+2); j0=max(0,int((y0-.4-o[1])/h)); j1=min(ny,int((y1+.4-o[1])/h)+2)
    for i in prange(i0,i1):
        X=o[0]+i*h
        for q in range(q0,q1):
            Z=o[2]+q*h
            for j in range(j0,j1):
                Y=o[1]+j*h; X2=X+wa*n3(X*.9,Y*.8,Z*.9,seed); Z2=Z+wa*n3(X*.9+4,Y*.8,Z*.9,seed+1); dx=X2-cx; dz=Z2-cz; lx=dx*c-dz*s; lz=dx*s+dz*c; top=y1
                if step_n>0:
                    t=(lz+hz)/(2*hz)*step_n; f=np.floor(t); e=t-f; w=2*hz/step_n; wear=.03*(1-(lx/hx)**2); tr=(y1-y0)/step_n
                    if f<0: f=0.0
                    if f>step_n-1: f=step_n-1.0
                    top=y0+(f+1)*tr-wear-.02*sst(.75,1.0,1-e)+.02*n3(X*2.3,f,Z*2.3,seed+5)
                    d1=max(Y-top,0.0); 
                a=abs(lx)-hx+rnd; b=abs(lz)-hz+rnd; dy=max(y0-9.0*(step_n>0)-Y,Y-top)+rnd; d=min(max(a,max(b,dy)),0.0)+np.sqrt(max(a,0.0)**2+max(b,0.0)**2+max(dy,0.0)**2)-rnd
                if step_n>0: # next higher tread is a vertical riser: distance to it
                    nt=top+(y1-y0)/step_n; 
                    if f<step_n-1 and Y<nt and Y>=top: d=min(d,max((1-e)*w,.0))
                    d=max(d,max(a,b)-rnd)
                if arch>0: # shallow niche under a landing, open on the outer face
                    pass
                if sub: D[i,j,q]=smax(D[i,j,q],-d,k)
                else:
                    if d<.1: B[i,j,q]=max(B[i,j,q],bias+.75*(1-sst(.05,.55,Y)))
                    D[i,j,q]=smin(D[i,j,q],d,k)
@njit(cache=True,parallel=True)
def dome(D,B,o,h,cx,cz,r,H,seed): # clay oven: dome with a mouth toward -x-ish and hole on top
    nx,ny,nz=D.shape
    for i in prange(max(0,int((cx-r-.5-o[0])/h)),min(nx,int((cx+r+.5-o[0])/h)+2)):
        X=o[0]+i*h
        for q in range(max(0,int((cz-r-.5-o[2])/h)),min(nz,int((cz+r+.5-o[2])/h)+2)):
            Z=o[2]+q*h
            for j in range(0,min(ny,int((H+.4-o[1])/h))):
                Y=o[1]+j*h; w=.03*n3(X*2,Y*2,Z*2,seed); x=(X-cx)/r; z=(Z-cz)/r; y=max(Y,0.0)/H; l=np.sqrt(x*x+z*z+y*y*(1 if Y>0 else 0)); d=(l-1)*min(r,H)*.95+w; inn=-(l-.80)*min(r,H)*.95; d=smax(d,-((l-.80)*min(r,H)),.04); d=smax(d,-(np.sqrt((x*r)**2+(z*r)**2)-.15-w) if Y>H*.7 else -9.0,.05); mz=np.sqrt((X-cx)**2+((Y-.18)*1.05)**2)-.24-w; 
                if Z>cz: d=smax(d,-mz,.05)
                if d<.1: B[i,j,q]=max(B[i,j,q],.1)
                D[i,j,q]=smin(D[i,j,q],d,.1)
@njit(cache=True,parallel=True)
def finish(D,B,M,o,h,seed,amt,rec,relief): # plaster loss mask + recess + fine relief
    nx,ny,nz=D.shape
    for i in prange(nx):
        X=o[0]+i*h
        for j in range(ny):
            Y=o[1]+j*h
            for q in range(nz):
                d=D[i,j,q]
                if d>.35 or d<-.35: continue
                Z=o[2]+q*h; n=f3(X*.62,Y*.75,Z*.62,seed,4); n2=n3(X*3.7,Y*4.4,Z*3.7,seed+40); m=sst(.50,.62,.30*n+.07*n2+amt+B[i,j,q]*.58) if B[i,j,q]>-.5 else 0.0; M[i,j,q]=m
                run=n3(X*4.2,Y*.55,Z*4.2,seed+50); D[i,j,q]=d+rec*m+relief*(.5*n3(X*2.3,Y*2.3,Z*2.3,seed+51)+.35*n3(X*5.1,Y*5.1,Z*5.1,seed+52)+.35*max(0.0,run))
@njit(cache=True)
def nets(D,o,h):
    nx,ny,nz=D.shape; idx=np.full((nx,ny,nz),-1,np.int32); V=[]; F=[]; n=0
    for i in range(nx-1):
        for j in range(ny-1):
            for q in range(nz-1):
                c=0; a=D[i,j,q]<0
                m=0
                for t in range(8):
                    if D[i+(t&1),j+((t>>1)&1),q+((t>>2)&1)]<0: m+=1
                if m==0 or m==8: continue
                sx=sy=sz=0.0; cnt=0
                for e in range(12):
                    ax=e>>2; u=e&1; v=(e>>1)&1
                    if ax==0: p=(0,u,v); r=(1,u,v)
                    elif ax==1: p=(u,0,v); r=(u,1,v)
                    else: p=(u,v,0); r=(u,v,1)
                    da=D[i+p[0],j+p[1],q+p[2]]; db=D[i+r[0],j+r[1],q+r[2]]
                    if (da<0)==(db<0): continue
                    t=da/(da-db); sx+=p[0]+(r[0]-p[0])*t; sy+=p[1]+(r[1]-p[1])*t; sz+=p[2]+(r[2]-p[2])*t; cnt+=1
                V.append((o[0]+(i+sx/cnt)*h,o[1]+(j+sy/cnt)*h,o[2]+(q+sz/cnt)*h)); idx[i,j,q]=n; n+=1
    for i in range(1,nx-1):
        for j in range(1,ny-1):
            for q in range(1,nz-1):
                a=D[i,j,q]<0
                if a!=(D[i+1,j,q]<0):
                    p=(idx[i,j-1,q-1],idx[i,j,q-1],idx[i,j,q],idx[i,j-1,q]); 
                    if a: F.append((p[0],p[1],p[2])); F.append((p[0],p[2],p[3]))
                    else: F.append((p[0],p[2],p[1])); F.append((p[0],p[3],p[2]))
                if a!=(D[i,j+1,q]<0):
                    p=(idx[i-1,j,q-1],idx[i-1,j,q],idx[i,j,q],idx[i,j,q-1])
                    if a: F.append((p[0],p[1],p[2])); F.append((p[0],p[2],p[3]))
                    else: F.append((p[0],p[2],p[1])); F.append((p[0],p[3],p[2]))
                if a!=(D[i,j,q+1]<0):
                    p=(idx[i-1,j-1,q],idx[i,j-1,q],idx[i,j,q],idx[i-1,j,q])
                    if a: F.append((p[0],p[1],p[2])); F.append((p[0],p[2],p[3]))
                    else: F.append((p[0],p[2],p[1])); F.append((p[0],p[3],p[2]))
    return V,F
@njit(cache=True,fastmath=True)
def tri(D,o,h,x,y,z):
    nx,ny,nz=D.shape; a=(x-o[0])/h; b=(y-o[1])/h; c=(z-o[2])/h
    if a<0 or b<0 or c<0 or a>=nx-1.001 or b>=ny-1.001 or c>=nz-1.001: return 1.0
    i=int(a); j=int(b); k=int(c); a-=i; b-=j; c-=k
    return ((D[i,j,k]*(1-a)+D[i+1,j,k]*a)*(1-b)+(D[i,j+1,k]*(1-a)+D[i+1,j+1,k]*a)*b)*(1-c)+((D[i,j,k+1]*(1-a)+D[i+1,j,k+1]*a)*(1-b)+(D[i,j+1,k+1]*(1-a)+D[i+1,j+1,k+1]*a)*b)*c
@njit(cache=True,parallel=True)
def sample(D,o,h,P):
    r=np.empty(len(P),np.float32)
    for i in prange(len(P)): r[i]=tri(D,o,h,P[i,0],P[i,1],P[i,2])
    return r
@njit(cache=True,parallel=True)
def grads(D,o,h,P,e):
    r=np.empty((len(P),3),np.float32)
    for i in prange(len(P)):
        x,y,z=P[i]; a=tri(D,o,h,x+e,y,z)-tri(D,o,h,x-e,y,z); b=tri(D,o,h,x,y+e,z)-tri(D,o,h,x,y-e,z); c=tri(D,o,h,x,y,z+e)-tri(D,o,h,x,y,z-e); l=np.sqrt(a*a+b*b+c*c)+1e-9; r[i,0]=a/l; r[i,1]=b/l; r[i,2]=c/l
    return r
@njit(cache=True,parallel=True,fastmath=True)
def ao(D,o,h,P,Nn,K,maxd,roofmap):
    """openness 0..1: cosine weighted rays that escape; rays reaching the ground count by how open the ground there is (roofmap: 1 open sky)"""
    out=np.empty(len(P),np.float32); nx,ny,nz=D.shape; ga=2.399963
    for i in prange(len(P)):
        n=Nn[i]; s=0.0; ax=1.0 if abs(n[0])<.8 else 0.0; tx=np.array([ (1-ax)*0+0.0,0.0,0.0]); 
        if ax==1.0: t0=0.0; t1=-n[2]; t2=n[1]
        else: t0=n[2]; t1=0.0; t2=-n[0]
        l=np.sqrt(t0*t0+t1*t1+t2*t2)+1e-9; t0/=l; t1/=l; t2/=l; b0=n[1]*t2-n[2]*t1; b1=n[2]*t0-n[0]*t2; b2=n[0]*t1-n[1]*t0; rot=h3(i,1,2,5)*6.283
        for k in range(K):
            r=np.sqrt((k+.5)/K); f=rot+k*ga; a=r*np.cos(f); b=r*np.sin(f); c=np.sqrt(1-r*r); dx=t0*a+b0*b+n[0]*c; dy=t1*a+b1*b+n[1]*c; dz=t2*a+b2*b+n[2]*c; t=h*1.6; v=1.0; x0=P[i,0]+n[0]*h*.7; y0=P[i,1]+n[1]*h*.7; z0=P[i,2]+n[2]*h*.7
            while t<maxd:
                x=x0+dx*t; y=y0+dy*t; z=z0+dz*t
                if y<.13:
                    u=int((x-o[0])/h); w=int((z-o[2])/h); v=roofmap[u,w] if 0<=u<nx and 0<=w<nz else 1.0; break
                u=(x-o[0])/h; q=(y-o[1])/h; w=(z-o[2])/h
                if u<0 or w<0 or q>=ny-1 or u>=nx-1 or w>=nz-1: break
                d=D[int(u),int(q),int(w)]
                if d<.004: v=.0; break
                t+=max(d*.9,h*.55)
            s+=v
        out[i]=s/K
    return out
@njit(cache=True,parallel=True)
def roofmap(D,o,h): # 1 where the sky is visible from the floor
    nx,ny,nz=D.shape; r=np.ones((nx,nz),np.float32); j0=int((.6-o[1])/h)
    for i in prange(nx):
        for q in range(nz):
            for j in range(j0,ny):
                if D[i,j,q]<0: r[i,q]=0.0; break
    return r
