# Tileable surface textures for the sites (numpy only). One colour webp + one grey webp holding [nx, ny, height] stacked, per layer.
# python3 tex.py [layer ...]
import numpy as np, sys, os, json, tempfile
from numpy.fft import fft2, ifft2, fftfreq
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.spatial import cKDTree
from PIL import Image
N=1024; OUT=os.path.join(os.path.dirname(__file__),'../../../public/assets/sites'); os.makedirs(OUT,exist_ok=True); WORK=os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'sites')
fy=fftfreq(N)[:,None]*N; fx=fftfreq(N)[None,:]*N
def R(s): return np.random.default_rng(s)
def band(seed,lo,hi,beta=1.0,ax=1.0,ay=1.0):  # periodic noise, unit std, cycles per tile between lo and hi; ax/ay stretch (bigger = higher frequency along that axis)
    f=np.hypot(fx/ax,fy/ay); w=np.where((f>=lo*0.5)&(f>0),1.0/np.maximum(f,1e-3)**beta,0)*np.exp(-(f/hi)**2)*(1-np.exp(-(f/lo)**2))
    n=np.real(ifft2(fft2(R(seed).standard_normal((N,N)))*w)); return ((n-n.mean())/n.std()).astype(np.float32)
def sst(a,b,x): t=np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)
def blur(a,s): return gaussian_filter(a,s,mode='wrap')
Y,X=np.mgrid[0:N,0:N].astype(np.float32)/N
def warp(a,dx,dy): return map_coordinates(a,[(Y+dy)*N,(X+dx)*N],order=1,mode='wrap')
def vor(seed,n,jx=0,jy=0,sx=1.0,sy=1.0,pts=None):  # tileable voronoi: F1, F2-F1, id ; sx,sy metric scale
    r=R(seed); P=r.random((n,2)) if pts is None else pts; n=len(P)
    A=np.concatenate([P+[i,j] for i in(-1,0,1) for j in(-1,0,1)]); t=cKDTree(A*[sx,sy]); q=np.stack([(X+jx).ravel()*sx,(Y+jy).ravel()*sy],1); d,i=t.query(q,k=2,workers=2)
    return d[:,0].reshape(N,N).astype(np.float32),(d[:,1]-d[:,0]).reshape(N,N).astype(np.float32),(i[:,0]%n).reshape(N,N)
def strokes(seed,n,lmin,lmax,wpx,ang=None,spread=np.pi):  # soft short straws; returns coverage 0..1 and tone
    r=R(seed); cov=np.zeros((N,N),np.float32); tone=np.zeros((N,N),np.float32)
    for k in range(n):
        x,y=r.random(2)*N; a=(r.random()*spread*2-spread) if ang is None else ang+(r.random()-.5)*spread; L=r.uniform(lmin,lmax)*N; c=r.uniform(-.004,.004); m=max(3,int(L*1.6)); t=np.linspace(0,1,m); u=a+c*(t-.5)*L; px=x+np.cos(u)*t*L; py=y+np.sin(u)*t*L; tn=r.uniform(.4,1)
        w=wpx*r.uniform(.6,1.3); W=int(np.ceil(w))
        for ox in range(-W,W+1):
            for oy in range(-W,W+1):
                ix=np.floor(px).astype(int)+ox; iy=np.floor(py).astype(int)+oy; d=np.hypot(ix+.5-px,iy+.5-py); v=np.clip(w-d+.5,0,1)*np.sin(np.clip(t*1.15,0,1)*np.pi)**.3; np.maximum.at(cov,(iy%N,ix%N),v.astype(np.float32)); tone[iy%N,ix%N]=tn
    return cov,tone
def srgb(l): l=np.clip(l,0,1); return np.where(l<=.0031308,l*12.92,1.055*np.power(np.maximum(l,1e-9),1/2.4)-.055)
def mix(a,b,t): t=t[...,None] if np.ndim(t)==2 else t; return a*(1-t)+b*t
def col(*c): return np.ones((N,N,3),np.float32)*np.array(c,np.float32)
def save(name,c,h,tile,amp,size=N,q=86,qn=50):  # h in metres*amp: height field in metres already; tile metres per repeat
    s=tile/N; gx=(np.roll(h,-1,1)-np.roll(h,1,1))/(2*s); gy=(np.roll(h,-1,0)-np.roll(h,1,0))/(2*s); gx*=amp; gy*=amp; l=np.sqrt(1+gx*gx+gy*gy); nx=-gx/l; ny=gy/l   # ny up = -v image row, texture v flipped at load (flipY false: row 0 = v 0)
    lo,hi=np.percentile(h,.3),np.percentile(h,99.7); hh=np.clip((h-lo)/(hi-lo),0,1)
    ci=Image.fromarray((srgb(c)*255+.5).astype(np.uint8)); st=np.concatenate([nx*.5+.5,-ny*.5+.5,hh],0)
    if size!=N: ci=ci.resize((size,size),Image.LANCZOS); st=np.concatenate([np.asarray(Image.fromarray((a*255).astype(np.float32)).resize((size,size),Image.LANCZOS))/255 for a in np.split(st,3)],0)
    ci.save(f'{OUT}/{name}_c.webp',quality=q,method=6); Image.fromarray((np.clip(st,0,1)*255+.5).astype(np.uint8)).convert('L').save(f'{OUT}/{name}_n.webp',quality=qn,method=6)
    print(name,os.path.getsize(f'{OUT}/{name}_c.webp')//1024,os.path.getsize(f'{OUT}/{name}_n.webp')//1024,'kB mean',c.mean((0,1)).round(3)); os.makedirs(WORK,exist_ok=True); Image.fromarray(np.concatenate([(srgb(c)*255).astype(np.uint8)[::1],np.repeat((st[:size]*255).astype(np.uint8)[...,None],3,2) if size==N else (srgb(c)*0).astype(np.uint8)],1)).save(f'{WORK}/{name}.png')

def plaster(): # mud render with chopped straw, hand-trowelled, hairline shrinkage cracks
    T=2.0; w1,w2=band(1,2,8),band(2,2,8); und=band(3,2,9,1.6); tro=warp(band(4,3,60,.9,ax=.45,ay=2.2),w1*.02,w2*.02); mid=band(5,14,90,1.0); fine=band(6,90,420,.6); grit=band(7,150,500,.2)
    jx=w1*.010+band(8,12,60)*.0035; jy=w2*.010+band(9,12,60)*.0035; _,e1,_=vor(10,70,0,0) if 0 else vor(10,70,jx,jy); _,e2,_=vor(11,420,jx*.8,jy*.8); m1=sst(-.1,1.0,band(12,2,7)); m2=sst(.45,1.5,band(13,3,9))
    c1=(1-sst(.0006,.0032,e1))*m1; c2=(1-sst(.0004,.0018,e2))*m2; crack=np.maximum(c1,c2*.7); curl=np.exp(-e1/.006)*m1
    st,tone=strokes(14,5200,.006,.028,.75); st2,t2=strokes(15,1500,.012,.04,.95); imp,_=strokes(16,2600,.006,.03,.9); pits,_,_=vor(17,900); pit=(1-sst(.0012,.0042,pits))*sst(.2,1.2,band(18,3,20)); peb,_,pid=vor(19,1500); pb=np.clip(1-peb/(.0022+.0022*R(5).random(1500)[pid]),0,1)**.5*(R(6).random(1500)[pid]>.55)
    h=.0042*und+.0007*tro+.0009*mid+.00028*fine+.00016*grit-.0032*crack+.0007*curl+.0008*st+.0011*st2-.0010*imp-.0022*pit+.0018*pb
    tone0=.5*und+.55*band(20,3,30,1.2)+.15*tro; b=mix(col(.425,.313,.207),col(.525,.402,.276),sst(-1.7,1.7,tone0)); b*=(1+.055*mid+.05*fine+.03*grit)[...,None]
    rust=sst(.6,1.8,band(21,3,14)); b=mix(b,b*np.array([.90,.80,.70]),rust*.32); sc=mix(col(.60,.47,.29),col(.74,.62,.42),tone); b=mix(b,sc,st*.62); b=mix(b,mix(col(.52,.40,.25),col(.70,.58,.38),t2),st2*.7); b=mix(b,b*.72,imp*.5); b=mix(b,b*.34,crack*.85); b=mix(b,b*.55,pit*.7); b=mix(b,col(.40,.33,.26)*(0.7+.6*R(7).random(1500)[pid])[...,None],np.minimum(1,pb*1.6)*.8)
    save('plaster',b,h,T,1.35)
def brick(): # sun-dried brick courses with eroded mud joints. 4 bricks x 12 courses in 1.44 m
    T=1.44; C=12; B=4; j=band(31,3,14)*.0022; k=band(32,3,14)*.0022; u=X+k; v=Y+j; row=np.floor(v*C).astype(int); r=R(33); off=(row%2)*.5+(r.random(C)*.16-.08)[row%C]; bu=u*B+off; ci=np.floor(bu).astype(int); fu=bu-ci; fv=v*C-row; ident=((row%C)*131+(ci%B)*17)%4096; q=R(34).random((4096,8))[ident]
    w=T/B; hh=T/C; tilt=(q[...,2]-.5)*.10; du=np.minimum(fu-(.022+.03*q[...,0]),(1-.022-.03*q[...,1])-fu)*w; dv=np.minimum(fv-(.07+.09*q[...,3])+tilt*(fu-.5),(1-.07-.09*q[...,4])-fv-tilt*(fu-.5))*hh
    er=band(35,18,120)*.0035+band(36,50,260)*.0014; d=np.minimum(du,dv)-.004+er; cr=np.hypot(np.minimum(du-.016,0),np.minimum(dv-.012,0)); d=np.minimum(d,.014-cr+er); prof=sst(-.004,.011,d); face=prof*(.016+.012*(q[...,5]-.3)); chip,_,cid=vor(37,260); ch=(1-sst(.006,.028,chip+er*2))*(R(38).random(260)[cid]>.62)*prof
    st,tone=strokes(39,3400,.008,.034,.8); fine=band(40,70,400,.5); mid=band(41,12,70,1.0); pits,_,_=vor(42,1400); pit=1-sst(.0012,.0045,pits); jn=band(43,20,160,.9)
    h=face+.0016*mid*prof+.0011*jn*(1-prof)+.0005*fine-.009*ch+.0011*st*prof-.0030*pit*prof
    b=mix(col(.360,.255,.165),col(.52,.385,.255),q[...,6]); b=mix(b,b*np.array([.86,.80,.78]),sst(.55,1,q[...,7])); b*=(1+.07*mid+.07*fine)[...,None]; jc=col(.47,.36,.245)*(1+.09*jn+.06*fine)[...,None]; b=mix(jc,b,sst(-.002,.006,d)); b=mix(b,mix(col(.55,.42,.26),col(.68,.55,.36),tone),st*.5); ao=np.exp(-np.clip(.018-face,0,1)/.02)*0+1; low=blur(h,9)-h; b*=(1-np.clip(low*46,0,.62))[...,None]; b=mix(b,b*.8,ch*.6)
    save('brick',b,h,T,1.15)
def dirt(): # trodden floor: dust, crumbs, footworn hollows
    T=2.0; und=band(51,2,8,1.5); mid=band(52,8,60,1.1); fine=band(53,80,400,.5); p,_,i=vor(54,2600); rr=.0012+.0058*R(55).random(2600)**4; pb=np.clip(1-p/rr[i],0,1)**.5*(rr[i]>.0016); st,t=strokes(56,1400,.008,.04,.7); _,e,_=vor(57,120,band(58,3,30)*.006,band(59,3,30)*.006); cr=(1-sst(.0004,.0026,e))*sst(.2,1.2,band(60,2,8))
    sc=warp(band(61,6,70,.9,ax=1.8,ay=.5),und*.02,mid*.004); h=.004*und+.0014*mid+.0006*sc+.0003*fine+.006*pb*(rr[i]/.006)+.0008*st-.0022*cr
    b=mix(col(.37,.275,.185),col(.53,.41,.285),sst(-1.5,1.6,.7*und+.6*mid)); b*=(1+.05*fine+.05*sc)[...,None]; pc=mix(col(.30,.24,.18),col(.55,.45,.34),R(62).random(2600)[i]); b=mix(b,pc,np.minimum(1,pb*2)*.85); b=mix(b,col(.66,.54,.34),st*.55); b=mix(b,b*.5,cr*.7); save('dirt',b,h,T,1.2,q=78,qn=46)
def stone(): # dry-laid field stone: flattish irregular blocks in rough courses
    T=2.4; r=R(71); pts=[]; y=0.; C=13; hs=r.uniform(.6,1.5,C); hs/=hs.sum()
    for c in range(C):
        n=int(np.round(6.5*np.clip(.077/hs[c],.6,1.6)*r.uniform(.8,1.2))); x0=r.random(); ws=r.uniform(.5,1.6,n); ws/=ws.sum(); xs=np.cumsum(ws)-ws/2+x0
        for x in xs: pts.append(((x)%1,(y+hs[c]*(.5+r.uniform(-.13,.13)))%1))
        y+=hs[c]
    pts=np.array(pts); n=len(pts); jx=band(72,4,40)*.0045; jy=band(73,4,40)*.0045; d,e,i=vor(0,0,jx,jy,sx=.62,sy=1.45,pts=pts); q=R(74).random((n,8))[i]
    gap=.0025+.0075*q[...,0]; pr=1-np.exp(-np.maximum(e-gap,0)/.018); inside=sst(-.004,.006,e-gap); dx=(X+jx-pts[i,0]+.5)%1-.5; dy=(Y+jy-pts[i,1]+.5)%1-.5; mid=band(75,8,60,1.1); fine=band(76,60,400,.7); lay=warp(band(77,10,120,.8,ax=.3,ay=2),mid*.004,mid*.006); fac=np.round((mid*.8+q[...,4]*6)*1.3)/1.3
    h=pr*(.030+.030*q[...,1])+inside*(dx*(q[...,2]-.5)*.35+dy*(q[...,3]-.5)*.5)*T*.12+inside*(.0042*mid+.0018*lay+.0022*fac*.4+.0006*fine)+(1-inside)*.004*mid
    b=mix(col(.335,.262,.190),col(.52,.418,.305),q[...,5]); b=mix(b,b*np.array([.93,.98,1.05]),q[...,6]); b=mix(b,col(.46,.33,.215),sst(.75,1,q[...,7])*.6); b*=(1+.10*mid+.06*lay+.05*fine)[...,None]; b=mix(col(.30,.225,.155)*.42,b,inside); low=blur(h,14)-h; b*=(1-np.clip(low*16,0,.55))[...,None]; vr=sst(.7,1.6,band(78,20,90)); b=mix(b,b*.72,vr*.4*inside); save('stone',b,h,T,.95)
def concrete():
    T=2.0; und=band(81,2,7,1.4); mid=band(82,8,60,1.0); fine=band(83,80,420,.4); bd=np.zeros((N,N),np.float32); br=np.floor(Y*10).astype(int); q=R(84).random((10,3))[br]; fv=(Y*10)%1; ln=np.exp(-((np.minimum(fv,1-fv))/.012)**2); gr=warp(band(85,20,300,.6,ax=.12,ay=2),0,und*.002); p,_,i=vor(86,1500); rr=.0008+.0044*R(87).random(1500)**3; hole=1-sst(rr[i]*.6,rr[i],p); _,e,_=vor(88,16,und*.02+mid*.004,band(89,2,9)*.02+band(90,10,60)*.004); cr=(1-sst(.0003,.0016,e)); ag,_,ai=vor(91,2600); agg=(R(92).random(2600)[ai])
    sp=sst(1.0,1.35,band(93,3,16,1.0)+.3*band(94,30,120)); h=.0016*und+.0007*mid+.0002*fine+(q[...,0]-.5)*.0022-.0014*ln+.00035*gr-.0045*hole*(1-sp)-.0024*cr-.0062*sp+sp*(.0032*np.clip(1-ag/.011,0,1)**.6)
    b=mix(col(.375,.345,.300),col(.505,.468,.408),sst(-1.7,1.7,.7*und+.5*mid)); b*=(1+.05*fine+.04*gr+(q[...,1]-.5)*.12)[...,None]; b=mix(b,mix(col(.30,.27,.23),col(.54,.48,.41),agg),sp*.75); b=mix(b,b*.4,np.maximum(hole*(1-sp),cr)*.75); b=mix(b,b*.8,ln*.6); stn=sst(.3,1.6,warp(band(95,3,24,1.1,ax=2.6,ay=.22),mid*.004,0)); b=mix(b,b*np.array([.70,.62,.54]),stn*.6); b=mix(b,col(.52,.40,.28),sst(.2,1.8,band(96,2,8))*.35); save('concrete',b,h,T,1.3,q=78,qn=46)
def wood(): # grey, split, sun-bleached timber; grain along v. Neutral enough to tint
    T=.8; w=band(101,2,7,1.2,ax=1,ay=.35)*.0045; kn,_,ki=vor(102,7,sx=1,sy=.45); wx=w+np.exp(-(kn/.045)**2)*.012*np.sign(X-.5); g1=band(103,10,120,.8,ax=1,ay=.045); g1=warp(g1,wx,0); g2=warp(band(104,60,420,.4,ax=1,ay=.03),wx,0); ring=np.sin((X+wx*2.2)*2*np.pi*14+3*band(105,2,8,ax=1,ay=.2)); ck=warp(band(106,8,70,.9,ax=1,ay=.035),wx,0); cr=sst(1.45,2.1,ck); fine=band(107,100,450,.3); knot=np.exp(-(kn/.018)**2)
    h=.0009*g1+.0005*g2+.0004*ring-.0050*cr+.0001*fine-.0012*knot; b=mix(col(.235,.175,.120),col(.475,.390,.295),sst(-1.8,1.8,.7*g1+.35*g2+.5*ring)); grey=sst(-.4,1.4,band(108,2,10,ax=1,ay=.2)); b=mix(b,(b.mean(-1,keepdims=True)*np.array([1.04,1.0,.93])),grey*.75); b*=(1+.05*fine)[...,None]; b=mix(b,b*.22,cr*.9); b=mix(b,b*np.array([.5,.42,.36]),knot*.8); save('wood',b,h,T,1.4,q=78,qn=46)
def metal(): # sheet steel: baked paint worn to primer and rust. alpha-free: rust recognised by saturation in the shader
    T=1.0; und=band(111,2,8,1.3); mid=band(112,6,60,1.0); fine=band(113,60,450,.5); run=warp(band(114,8,90,.9,ax=2.6,ay=.10),mid*.003,0); r0=.75*band(115,2,18,1.1)+.45*mid+.35*run+.15*fine; rust=sst(.25,.75,r0); edge=np.exp(-((r0-.25)/.10)**2); pit,_,_=vor(116,2400); pt=(1-sst(.001,.006,pit))*rust; dent=band(117,2,6,1.8)
    paint=mix(col(.27,.255,.23),col(.40,.38,.34),sst(-1.5,1.5,und+.5*run)); paint*=(1+.04*fine+.05*mid)[...,None]; dirt_=sst(-.6,1.2,.6*mid+.7*run); paint=mix(paint,paint*np.array([.78,.60,.46]),dirt_*.75); rc=mix(col(.105,.055,.034),col(.215,.118,.068),sst(-1.4,1.4,mid+.5*fine)); rc=mix(rc,col(.29,.18,.105),sst(.8,1.9,band(118,8,60))*.5); b=mix(paint,rc,rust); b=mix(b,mix(paint,rc,.6)*.75,edge*.5); h=.0010*dent-.0005*rust+.0006*edge+rust*(.00045*fine+.0004*mid)-.0009*pt; save('metal',b,h,T,1.5,q=80,qn=46)
def alu(): # aircraft skin: dull aluminium, chalky faded paint, panel laps and rivets baked on a 0.5 m x 0.4 m grid
    T=2.0; und=band(121,2,7,1.4); mid=band(122,6,50,1.0); fine=band(123,60,450,.4); scr,_=strokes(124,900,.01,.08,.6,ang=.1,spread=.7); h=np.zeros((N,N),np.float32); lines=np.zeros((N,N),np.float32); riv=np.zeros((N,N),np.float32); rd=np.zeros((N,N),np.float32)
    def vline(x,ys,ye,double=False):
        global X,Y
        m=((Y>=ys)&(Y<ye)); d=np.abs((X-x+.5)%1-.5); np.maximum(lines,np.exp(-(d/.0011)**2)*m,out=lines)
        for o in((-.0085,.0085) if double else (.0085,)): dy=((Y*40)%1-.5)/40; r=np.hypot((X-x-o+.5)%1-.5,dy)*N; np.maximum(riv,np.clip(3.2-r,0,1)*m,out=riv); np.maximum(rd,np.exp(-((r-3.6)/1.3)**2)*m,out=rd)
    def hline(y,double=False):
        d=np.abs((Y-y+.5)%1-.5); np.maximum(lines,np.exp(-(d/.0011)**2),out=lines)
        for o in((-.0085,.0085) if double else (.0085,)): dx=((X*40)%1-.5)/40; r=np.hypot((Y-y-o+.5)%1-.5,dx)*N; np.maximum(riv,np.clip(3.2-r,0,1),out=riv); np.maximum(rd,np.exp(-((r-3.6)/1.3)**2),out=rd)
    for k,y in enumerate((0,.2,.4,.6,.8)): hline(y,k%2==0)
    for x in (.0,.25,.5,.75): vline(x,0,1,x in(0,.5))
    # oil-canning between ribs
    pil=np.sin(X*4*np.pi*2/2)**2*np.sin(Y*5*np.pi)**2; seam=blur(np.maximum(lines,riv),7); h=.0009*pil*(und*.5+.7)+.0006*und-.0011*lines+.0011*riv+.00012*fine-.00025*scr
    r0=.8*band(125,2,14,1.0)+.5*mid+.2*fine+2.2*seam; bare=sst(.35,.8,r0); metal_=mix(col(.42,.40,.375),col(.56,.54,.51),sst(-1.5,1.5,mid)); paint=mix(col(.33,.335,.275),col(.47,.45,.375),sst(-1.5,1.5,und)); b=mix(paint,metal_,bare); b=mix(b,col(.60,.58,.55),scr*.35*bare); st=sst(.5,1.8,warp(band(126,5,50,1,ax=2.4,ay=.12),mid*.003,0)); b=mix(b,b*np.array([.62,.50,.40]),np.clip(st*.55+rd*.25,0,1)); b=mix(b,b*.22,lines*.95); b=mix(b,b*.5,rd*.5); b=mix(b,col(.47,.355,.25),sst(.3,1.8,band(127,2,9))*.40); b*=(1+.03*fine)[...,None]; save('alu',b,h,T,1.5,q=80,qn=50)
def cloth(): # coarse handspun weave, neutral
    T=.28; tn=64; w=band(131,2,10)*.0025; u=(X+w)*tn; v=(Y+band(132,2,10)*.0025)*tn; iu=np.floor(u).astype(int); iv=np.floor(v).astype(int); a=np.sin((u-iu)*np.pi)**.8; c=np.sin((v-iv)*np.pi)**.8; over=((iu+iv)%2==0); ta=R(133).random(tn)[iu%tn]; tc=R(134).random(tn)[iv%tn]; slub=band(135,8,160,.6,ax=2,ay=.3); fine=band(136,120,500,.2)
    hh=np.where(over,a*(.55+.45*c),c*(.55+.45*a)); h=.00085*hh*(1+.25*slub)+.00005*fine; t=np.where(over,ta,tc); b=mix(col(.30,.29,.275),col(.56,.545,.52),np.clip(.55*hh+.35*t+.10*slub+.08*band(137,3,20),0,1)); b*=(1+.06*fine)[...,None]; b*=(.62+.38*sst(.05,.5,hh))[...,None]; save('cloth',b,h,T,1.0,size=512,q=80,qn=50)
def bark(): # palm trunk: rings of old leaf bases. u once round, v 1 m
    T=1.0; w=band(141,2,8)*.006; rows=9; v=(Y+w+.012*np.sin(X*2*np.pi*2)); iv=np.floor(v*rows).astype(int); n=8; off=(iv%2)*.5; u=X*n+off+band(142,3,20)*.03; iu=np.floor(u).astype(int); fu=u-iu; fv=v*rows-iv; q=R(143).random((rows*2,n,4))[iv%(rows),iu%n]; fib=band(144,30,300,.6,ax=1.4,ay=.22); mid=band(145,8,60); leaf=1-np.abs(fu-.5)*2; edge=.80+.16*q[...,0]-.28*np.abs(fu-.5)**1.6*2; body=sst(edge+.06,edge-.06,fv); h=body*(.008+.024*fv*(.6+.4*leaf))+.0024*fib+.002*mid+(1-body)*.002
    b=mix(col(.185,.135,.092),col(.40,.315,.225),np.clip(.35+.22*fib+.18*mid+.4*(q[...,1]-.5),0,1)); b=mix(b*.36,b,body); b=mix(b,col(.47,.38,.28),sst(.72,.98,fv/edge)*body*.55); b*=(1+.05*fib)[...,None]; save('bark',b,h,T,.9,size=512,q=76,qn=46)
def reed(): # laid reeds / straw matting along v
    T=.8; n=58; w=band(151,2,8)*.004; u=(X+w)*n+band(152,4,40,ax=1,ay=.1)*.12; iu=np.floor(u).astype(int); fu=u-iu; q=R(153).random((n,4))[iu%n]; prof=np.sqrt(np.clip(1-((fu-.5)/.5)**2,0,1)); fine=band(154,60,450,.4,ax=1,ay=.06); node=np.exp(-(((Y*3+q[...,0])%1-.5)/.012)**2); lie=np.zeros((N,N)); bind=0
    for y in(.12,.45,.78): bind=np.maximum(bind,np.exp(-(((Y-y+w*.6+.5)%1-.5)/.007)**4))
    miss=(q[...,1]>.93)*1.; h=.0050*prof*(1-.75*miss)+.0004*fine+.0008*node+.0022*bind; b=mix(col(.30,.215,.125),col(.56,.445,.285),np.clip(q[...,2]*.8+.15*fine+.1,0,1)); b=mix(b,b*np.array([.6,.52,.45]),sst(.4,1.6,band(155,2,14))*.6); b*=(.35+.65*prof)[...,None]; b=mix(b,b*.5,node*.6); b=mix(b,b*.3,miss*.8); b=mix(b,col(.33,.25,.16),bind*.8); save('reed',b,h,T,1.0,size=512,q=76,qn=46)
def rug(): # 2x2 sheet of four worn geometric rugs, original designs (stripes, lozenges, zigzag), 512 px each
    S=N//2; out=np.zeros((N,N,3),np.float32); yy,xx=np.mgrid[0:S,0:S]/S; pal=[[(.27,.052,.036),(.055,.045,.055),(.47,.38,.26),(.36,.17,.06)],[(.085,.105,.13),(.42,.33,.22),(.25,.06,.045),(.30,.25,.17)],[(.33,.26,.17),(.21,.10,.055),(.10,.085,.075),(.44,.36,.25)],[(.115,.105,.075),(.40,.32,.215),(.28,.095,.05),(.07,.06,.055)]]
    for k in range(4):
        P=np.array(pal[k],np.float32); g=64; u=np.floor(xx*g)/g; v=np.floor(yy*g*1.5)/(g*1.5); U=np.abs(u-.5)*2; V=np.abs(v-.5)*2; idx=np.zeros((S,S),int)
        if k==0: d=(np.abs((u*3)%1-.5)+np.abs((v*4)%1-.5)); idx=np.where(d<.18,2,np.where(d<.30,1,np.where(d<.42,3,0)))
        if k==1: s=(v*9)%1; idx=np.where(s<.18,1,np.where(s<.25,2,np.where((s>.55)&(s<.75)&(((u*16+np.floor(v*9))%2)<1),3,0)))
        if k==2: z=(v*7+np.abs((u*8)%1-.5)*.8)%1; idx=np.where(z<.22,1,np.where(z<.38,2,np.where(z<.46,3,0)))
        if k==3: d=np.maximum(U*.9,V); idx=np.where(np.abs(d-.55)<.05,2,np.where((np.abs((u*6)%1-.5)+np.abs((v*8)%1-.5)<.22)&(d<.5),1,0))
        bo=np.minimum(np.minimum(u,1-u),np.minimum(v,1-v)*1.5); idx=np.where(bo<.035,1,np.where(bo<.06,3,np.where((bo<.11),np.where((((u+v)*22)%1)<.5,2,1),idx))); c=P[idx]
        wx=np.sin(xx*S*np.pi/2.)*.5+.5; wy=np.sin(yy*S*np.pi/2.6)*.5+.5; n=band(160+k,3,40)[:S,:S]; f=band(170+k,60,500,.3)[:S,:S]; wear=sst(-.2,1.8,band(180+k,2,9)[:S,:S]+.4*n); c=c*(.78+.30*wy*wx)[...,None]*(1+.08*f+.06*n)[...,None]; c=c*(1-wear[...,None]*.6)+np.array([.36,.28,.20])*wear[...,None]*.6*(.8+.3*wy)[...,None]; out[(k//2)*S:(k//2)*S+S,(k%2)*S:(k%2)*S+S]=c
    h=.0007*(np.sin(Y*N*np.pi/2.6)*np.sin(X*N*np.pi/2))+.0008*band(190,4,30); save('rug',out,h.astype(np.float32),2.0,1.0,q=82,qn=20)
ALL=['plaster','brick','dirt','stone','concrete','wood','metal','alu','cloth','bark','reed','rug']
if __name__=='__main__':
    for n in (sys.argv[1:] or ALL): globals()[n]()
