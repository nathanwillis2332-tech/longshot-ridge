"""python3 detail.py : public/assets/weapons/detail_hard.webp, the fine surface of all guns, tiling. Red: scratches and scuffs (bright = deep), green: grain of a bead blasted and phosphated surface, blue: soft clouds (handling, oil, dust)."""
import numpy as np, os, cv2
N=1024; R=np.random.default_rng(11); OUT=os.path.join(os.path.dirname(os.path.abspath(__file__)),'../../../public/assets/weapons/detail_hard.webp')
def noise(beta,lo=1,hi=N):
    f=np.hypot(*np.meshgrid(np.fft.fftfreq(N)*N,np.fft.fftfreq(N)*N)); a=np.where((f>=lo)&(f<=hi),1/np.maximum(f,1)**beta,0); z=np.fft.ifft2(a*np.exp(2j*np.pi*R.random((N,N)))).real; z-=z.mean(); return z/z.std()
def wrapline(im,p,c,w):
    for dx in(-N,0,N):
        for dy in(-N,0,N): cv2.polylines(im,[np.round((p+[dx,dy])*16).astype(np.int32)],False,float(c),w,cv2.LINE_AA,4)
s=np.zeros((N,N),np.float32)
def scratch(n,len_,c,w,spread=None,dirs=None):
    for i in range(n):
        im=np.zeros((N,N),np.float32); o=R.random(2)*N; a=R.uniform(0,np.pi) if dirs is None else R.normal(dirs,.22); L=R.lognormal(np.log(len_),.6); t=np.linspace(0,1,9)[:,None]; bend=R.normal(0,.10); d=np.array([np.cos(a),np.sin(a)]); q=o+d*L*t+np.array([-d[1],d[0]])*L*bend*t*(1-t)*4
        k=R.uniform(.35,1)*c; x0,y0=q.min(0)-4; wrapline(im,q,k,w); np.maximum(s,im,out=s)
scratch(150,60,.55,1); scratch(60,150,.8,1); scratch(14,110,1.,2)
for i in range(9): # a scuff: many short lines the same way, where it once rubbed along something
    a=R.uniform(0,np.pi); o=R.random(2)*N
    for j in range(38): p=o+R.normal(0,26,2); L=R.uniform(10,55); d=np.array([np.cos(a+R.normal(0,.08)),np.sin(a+R.normal(0,.08))]); wrapline(s,np.stack([p,p+d*L]),R.uniform(.25,.7),1)
pit=np.clip((noise(.3,60,400)-2.6)*.8,0,1); g1=noise(0,140,420); g2=noise(.4,30,140); cl=noise(1.35,1,40); cl2=noise(1.,6,160)
r=np.clip(.30+.055*noise(0,100,500)+.62*s*(.75+.25*np.clip(cl2*.5+.5,0,1))+.35*pit,0,1); g=np.clip(.5+.13*g1+.07*g2,0,1); b=np.clip(.5+.20*cl+.07*cl2,0,1)
im=(np.stack([b,g,r],-1)*255+.5).astype(np.uint8); cv2.imwrite(OUT,im,[cv2.IMWRITE_WEBP_QUALITY,80]); print(os.path.getsize(OUT)//1024,'kB',r.mean(),g.std(),b.std())
