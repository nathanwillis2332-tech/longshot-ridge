# joints.py name... : draws the fitted joints over front and side silhouettes for checking (<work folder>/scan/joints.png; LR_TMP, default the system's temp folder)
import sys,os,tempfile,numpy as np; from PIL import Image,ImageDraw
T=os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(),'scan'); n=sys.argv[1:]; S=520; o=Image.new('RGB',(S*len(n),S*2),(30,30,34)); d=ImageDraw.Draw(o)
for k,m in enumerate(n):
    z=np.load(f'{T}/{m}.npz'); W=z['W']; J=z['J']; P=z['P']; nm=[str(x) for x in z['names']]
    for r,ax in enumerate((0,2)):
        f=lambda p:(k*S+S/2+p[ax]*280,r*S+S-8-p[1]*280)
        for p in W: d.point(f(p),(120,130,140))
        for i,q in enumerate(P):
            if q>=0: d.line([f(J[q]),f(J[i])],(255,90,40) if nm[i][-1]!='R' else (60,200,255),1)
        d.text((k*S+4,r*S+4),m,'yellow')
o.save(T+'/joints.png')
