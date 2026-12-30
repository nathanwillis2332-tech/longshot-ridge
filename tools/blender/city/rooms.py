"""Rooms behind the closed windows of the city: twelve deserted rooms, modelled and lit in Blender, each photographed once from the street through a missing front wall.
The picture is taken so that the front wall fills it and the back wall is half as wide (the room is as deep as the camera is far away): with that one picture the glass shader (sites/material.js) finds what a look
through the window meets on every wall, floor and ceiling. rooms_c = the rooms by the light of their window, rooms_l = what a lamp in them would light up. Nobody is in any of them, so nobody is ever mistaken for an enemy.
   python3 tools/blender/city/rooms.py <folder> 0 1 2 ...   renders some of them (about 10 s each)
   python3 tools/blender/city/rooms.py <folder> pack        -> public/assets/city/rooms_c.webp, rooms_l.webp"""
import sys, os, math, random
H=os.path.dirname(os.path.abspath(__file__)); OUT=sys.argv[1]; N=512; COLS=4
W,HI,D=3.6,2.8,3.6
def pack():
    import numpy as np; from PIL import Image
    rows=3; S=np.zeros((rows*N,COLS*N,4),np.uint8)
    for i in range(12):
        a=np.asarray(Image.open(f'{OUT}/r{i}_day.png').convert('RGB')).astype(float); b=np.asarray(Image.open(f'{OUT}/r{i}_lamp.png').convert('L')).astype(float); y,x=divmod(i,COLS); S[y*N:(y+1)*N,x*N:(x+1)*N,:3]=a; S[y*N:(y+1)*N,x*N:(x+1)*N,3]=np.clip(b,2,255)
    for f,im,q in(('c',Image.fromarray(S[...,:3]),84),('l',Image.fromarray(S[...,3]).resize((COLS*N//2,rows*N//2),Image.LANCZOS),78)): p=os.path.join(H,f'../../../public/assets/city/rooms_{f}.webp'); im.save(p,quality=q,method=6); print(os.path.basename(p),im.size,os.path.getsize(p),'bytes')
    Image.fromarray(S[...,:3]).resize((1600,1200)).save(f'{OUT}/sheet.jpg',quality=85); Image.fromarray(S[...,3]).resize((1600,1200)).save(f'{OUT}/lamp.jpg',quality=85)
if 'pack' in sys.argv: pack(); sys.exit()
import bpy
from mathutils import Vector
R=random.Random(1)
def mat(c,rough=.8,noise=.25,scale=6,kind=None,c2=None,met=0):
    m=bpy.data.materials.new('m'); m.use_nodes=True; t=m.node_tree; b=t.nodes['Principled BSDF']; b.inputs['Roughness'].default_value=rough; b.inputs['Metallic'].default_value=met; tc=t.nodes.new('ShaderNodeTexCoord'); n=t.nodes.new('ShaderNodeTexNoise'); n.inputs['Scale'].default_value=scale; n.inputs['Detail'].default_value=6; t.links.new(tc.outputs['Object'],n.inputs['Vector'])
    col=(*c,1); mx=t.nodes.new('ShaderNodeMix'); mx.data_type='RGBA'; mx.blend_type='MULTIPLY'; mx.inputs[0].default_value=1; r=t.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position=.25; r.color_ramp.elements[0].color=(1-noise,)*3+(1,); r.color_ramp.elements[1].position=.75; r.color_ramp.elements[1].color=(1+noise*.4,)*3+(1,); t.links.new(n.outputs[0],r.inputs[0]); t.links.new(r.outputs[0],mx.inputs[7]); src=None
    if kind=='stripes': w=t.nodes.new('ShaderNodeTexWave'); w.bands_direction='X'; w.inputs['Scale'].default_value=scale*1.1; t.links.new(tc.outputs['Object'],w.inputs['Vector']); src=w.outputs[0]
    if kind=='planks': w=t.nodes.new('ShaderNodeTexBrick'); w.inputs['Scale'].default_value=1; w.inputs['Brick Width'].default_value=1.6; w.inputs['Row Height'].default_value=.14; w.inputs['Mortar Size'].default_value=.006; w.inputs['Color1'].default_value=(1,1,1,1); w.inputs['Color2'].default_value=(.45,.45,.45,1); w.inputs['Mortar'].default_value=(0,0,0,1); mp=t.nodes.new('ShaderNodeMapping'); mp.inputs['Rotation'].default_value=(0,0,math.pi/2); t.links.new(tc.outputs['Object'],mp.inputs['Vector']); t.links.new(mp.outputs[0],w.inputs['Vector']); src=w.outputs[0]
    if kind=='tiles': w=t.nodes.new('ShaderNodeTexChecker'); w.inputs['Scale'].default_value=scale; t.links.new(tc.outputs['Object'],w.inputs['Vector']); src=w.outputs[1]
    if kind=='peel': n2=t.nodes.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value=1.3; n2.inputs['Detail'].default_value=9; n2.inputs['Roughness'].default_value=.62; t.links.new(tc.outputs['Object'],n2.inputs['Vector']); r2=t.nodes.new('ShaderNodeValToRGB'); r2.color_ramp.elements[0].position=.54; r2.color_ramp.elements[1].position=.56; t.links.new(n2.outputs[0],r2.inputs[0]); src=r2.outputs[0]
    if src is not None: m2=t.nodes.new('ShaderNodeMix'); m2.data_type='RGBA'; m2.inputs[6].default_value=(*c,1); m2.inputs[7].default_value=(*(c2 or [v*.7 for v in c]),1); t.links.new(src,m2.inputs[0]); t.links.new(m2.outputs[2],mx.inputs[6])
    else: mx.inputs[6].default_value=col
    t.links.new(mx.outputs[2],b.inputs['Base Color']); return m
def add(me,m,loc,rot=(0,0,0),bev=0):
    o=bpy.data.objects.new('o',me); bpy.context.scene.collection.objects.link(o); o.location=loc; o.rotation_euler=rot; me.materials.append(m)
    if bev: b=o.modifiers.new('b','BEVEL'); b.width=bev; b.segments=2
    return o
def box(x,y,z,sx,sy,sz,m,rz=0,bev=.012,rx=0,ry=0):
    """x across, y into the room, z = foot; sizes in metres."""
    h=[(a*sx/2,b*sy/2,c*sz) for a in(-1,1) for b in(-1,1) for c in(0,1)]; me=bpy.data.meshes.new('b'); me.from_pydata(h,[],[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)]); return add(me,m,(x,y,z),(rx,ry,rz),bev)
def cyl(x,y,z,r,h,m,r2=None,n=20,rx=0,ry=0,rz=0):
    r2=r if r2 is None else r2; v=[(q*math.cos(2*math.pi*i/n),q*math.sin(2*math.pi*i/n),k) for q,k in((r,0),(r2,h)) for i in range(n)]; f=[(i,(i+1)%n,n+(i+1)%n,n+i) for i in range(n)]+[tuple(range(n))[::-1],tuple(range(n,2*n))]; me=bpy.data.meshes.new('c'); me.from_pydata(v,[],f); return add(me,m,(x,y,z),(rx,ry,rz))
WOOD=(.17,.085,.04); DARK=(.07,.04,.025); IRON=(.06,.06,.065); WHITE=(.62,.60,.54); CLOTH=[(.28,.07,.06),(.08,.16,.18),(.30,.24,.12),(.11,.16,.09),(.35,.30,.24)]
def table(x,y,w=1.2,d=.8,h=.76,rz=0,c=WOOD):
    m=mat(c,.5); g=[box(0,0,h-.04,w,d,.04,m)]+[box(a*(w/2-.07),b*(d/2-.07),0,.06,.06,h-.04,m) for a in(-1,1) for b in(-1,1)]+[box(0,b*(d/2-.07),h-.14,w-.2,.03,.10,m) for b in(-1,1)]; group(g,x,y,0,rz); return h
def group(g,x,y,z,rz=0,rx=0,ry=0):
    e=bpy.data.objects.new('e',None); bpy.context.scene.collection.objects.link(e)
    for o in g: o.parent=e
    e.location=(x,y,z); e.rotation_euler=(rx,ry,rz)
def chair(x,y,rz=0,fall=False,c=WOOD):
    m=mat(c,.55); g=[box(0,0,.43,.42,.42,.04,m)]+[box(a*.18,b*.18,0,.04,.04,.43,m) for a in(-1,1) for b in(-1,1)]+[box(a*.18,.19,.45,.04,.035,.50,m) for a in(-1,1)]+[box(0,.19,k,.34,.02,.07,m) for k in(.62,.80)]; group(g,x,y,.20 if fall else 0,rz,math.pi/2*.98 if fall else 0)
def frame(x,z,w,h,y=D-.02,side=0,c=None,tilt=0):
    m=mat(DARK,.4); p=mat(c or CLOTH[R.randrange(5)],.6,.6,3); g=[box(0,-.012,0,w,.024,h,m),box(0,-.026,.05,w-.10,.01,h-.10,mat((.5,.46,.38),.9)),box(0,-.034,.11,w-.22,.006,h-.22,p)]
    if side: group(g,side*(W/2-.005),y,z,-side*math.pi/2,0,tilt)
    else: group(g,x,y,z,0,0,tilt)
def cupboard(x,y,w=1.0,d=.45,h=1.9,rz=0,c=WOOD,open_=0):
    m=mat(c,.45); k=mat([v*1.25 for v in c],.45); g=[box(0,0,0,w,d,h,m),box(0,0,h,w+.08,d+.06,.06,m),box(0,0,0,w+.05,d+.04,.09,m)]
    for a in(-1,1): g+=[box(a*w/4,-d/2-.012,.14,w/2-.05,.02,h-.24,k,rz=a*open_ if a>0 else 0),box(a*w/4,-d/2-.026,.26,w/2-.17,.012,h*.42-.2,m),box(a*w/4,-d/2-.026,h*.5,w/2-.17,.012,h*.42,m)]
    group(g,x,y,0,rz)
def shelf(x,y,w=1.4,h=2.0,rz=0,books=True,c=WOOD,fill=.8):
    m=mat(c,.6); g=[box(a*w/2,0,0,.03,.28,h,m) for a in(-1,1)]+[box(0,.13,0,w,.015,h,m)]; n=int(h/.36)
    for i in range(n+1):
        g.append(box(0,0,i*(h-.03)/n,w,.28,.028,m)); q=-w/2+.05
        while books and i<n and q<w/2-.08:
            t=R.uniform(.025,.06); a=R.uniform(.18,.28)
            if R.random()<fill: g.append(box(q+t/2,-.02,i*(h-.03)/n+.03,t*.92,.19,a,mat([v*R.uniform(.5,1.3) for v in R.choice(CLOTH)],.7,.1),0,.002,0,R.uniform(-.05,.05)))
            q+=t
    group(g,x,y,0,rz)
def bed(x,y,rz=0,c=(.42,.40,.36)):
    m=mat(IRON,.4,met=.6); s=mat(c,.95,.35,4); g=[box(0,0,.30,.90,1.95,.20,s,bev=.06),box(0,.72,.50,.62,.36,.12,mat(WHITE,.95),bev=.05),box(.05,-.35,.47,.98,1.15,.07,mat(R.choice(CLOTH),.95,.4),.06,.03)]
    for yy,h in((.98,1.05),(-.98,.72)): g+=[cyl(a*.44,yy,0,.02,h,m) for a in(-1,1)]+[cyl(a*.15,yy,.3,.009,h-.34,m) for a in(-2,-1,0,1,2)]+[box(0,yy,h-.03,.90,.03,.03,m),box(0,yy,.30,.90,.03,.03,m)]
    group(g,x,y,0,rz)
def armchair(x,y,rz=0,c=None):
    m=mat(c or R.choice(CLOTH),.95,.35,5); group([box(0,0,.14,.80,.78,.30,m,bev=.06),box(0,.32,.30,.80,.20,.62,m,bev=.08),box(-.36,-.02,.30,.16,.72,.32,m,bev=.06),box(.36,-.02,.30,.16,.72,.32,m,bev=.06),box(0,-.06,.42,.54,.56,.12,m,bev=.05)],x,y,0,rz)
def sofa(x,y,rz=0,c=None):
    m=mat(c or R.choice(CLOTH),.95,.35,5); group([box(0,0,.12,1.8,.80,.30,m,bev=.06),box(0,.32,.30,1.8,.22,.60,m,bev=.08)]+[box(a*.88,-.02,.28,.18,.76,.34,m,bev=.07) for a in(-1,1)]+[box(a*.40,-.07,.40,.76,.56,.13,m,bev=.05) for a in(-1,1)],x,y,0,rz)
def stove(x,y):
    m=mat(IRON,.45,met=.3); w=mat(WHITE,.35); group([box(0,0,.08,.80,.55,.72,w),box(0,0,.80,.84,.59,.05,m),box(-.18,-.28,.22,.34,.02,.40,m),box(.22,-.28,.22,.26,.02,.22,m)]+[cyl(a,0,.85,.10,.012,m) for a in(-.2,.2)]+[cyl(.28,.16,.85,.055,1.95,m)],x,y,0); cyl(x-.2,y,.862,.11,.15,mat((.20,.23,.26),.35),.10)
def lamp(x=0,y=1.9,z=2.05,c=(.55,.50,.40)): cyl(x,y,z+.18,.006,HI-z-.18,mat(IRON)); return cyl(x,y,z,.22,.18,mat(c,.7),.05,28)
def rubbish(n,x0=-1.6,x1=1.6,y0=.4,y1=3.3,cs=((.45,.42,.36),(.30,.27,.22),(.5,.46,.40))):
    for _ in range(n): s=R.uniform(.03,.16); box(R.uniform(x0,x1),R.uniform(y0,y1),0,s,s*R.uniform(.5,1.2),s*R.uniform(.05,.6),mat(R.choice(cs),.95),R.uniform(0,6),.004)
def paper(n):
    for _ in range(n): box(R.uniform(-1.6,1.6),R.uniform(.3,3.2),.002,.21,.30,.003,mat((.62,.60,.52),.95,.1),R.uniform(0,6),0)
def curtain(x,y,w,z0,z1,c,side=0):
    n=26; v=[]; f=[]
    for i in range(n+1): u=i/n; q=.035*math.sin(u*n*1.1); v+=[(x-w/2+w*u,y+q,z0),(x-w/2+w*u,y+q*.7,z1)]
    for i in range(n): f.append((2*i,2*i+2,2*i+3,2*i+1))
    me=bpy.data.meshes.new('q'); me.from_pydata(v,[],f); return add(me,mat(c,.95,.3),(0,0,0))
def shell(wall,floor,ceil=(.58,.56,.50),kind='peel',c2=(.46,.42,.35),dado=None,fk='planks',door=None):
    m=mat(wall,.92,.30,2.2,kind,c2); f=mat(floor,.6,.35,5,fk); c=mat(ceil,.95,.32,1.4,'peel',[v*.72 for v in ceil]); box(0,D/2,-.1,W+.4,D,.1,f,bev=0); box(0,D/2,HI,W+.4,D,.1,c,bev=0); box(0,D+.05,0,W+.4,.1,HI,m,bev=0); t=mat((.42,.36,.27),.6)
    for s in(-1,1): box(s*(W/2+.05),D/2,0,.1,D,HI,m,bev=0); box(s*(W/2-.008),D/2,0,.018,D,.12,t,bev=.004); box(s*(W/2-.02),D/2,HI-.07,.05,D,.07,c,bev=.02)
    box(0,D-.008,0,W,.018,.12,t,bev=.004); box(0,D-.02,HI-.07,W,.05,.07,c,bev=.02)
    if dado:
        d=mat(dado,.5,.3)
        for s in(-1,1): box(s*(W/2-.004),D/2,.12,.01,D,1.05,d,bev=0); box(s*(W/2-.012),D/2,1.16,.026,D,.05,t,bev=.006)
        box(0,D-.004,.12,W,.01,1.05,d,bev=0); box(0,D-.012,1.16,W,.026,.05,t,bev=.006)
    if door is not None: # an open or a closed door in the back wall
        k=mat([.30,.22,.15],.5); box(door,D-.03,0,.98,.05,2.12,mat(WHITE,.6)); box(door,D-.055,0,.82,.05,2.04,mat((.012,.012,.014),.9) if R.random()<.6 else k,bev=.004); box(door+.62,D-.40,0,.03,.82,2.02,k,.35)
ROOMS=[]
def room(f): ROOMS.append(f); return f
@room
def dining():
    shell((.20,.10,.07),(.16,.09,.05),kind='stripes',c2=(.26,.15,.09),dado=(.16,.09,.055),door=-1.0); table(.15,1.9,1.5,.95); chair(-.75,1.8,1.5); chair(.95,2.1,-1.3); chair(.3,2.75,.1); chair(-.2,1.0,2.6,True); cupboard(1.05,3.3,1.1,.42,2.0); frame(-.1,1.55,.7,.5); frame(0,1.5,.5,.62,1.6,1); frame(0,1.45,.42,.55,2.5,-1,tilt=.12); cyl(.1,1.95,.76,.09,.20,mat((.10,.18,.26),.3),.05); paper(5); return lamp(.15,1.9,1.75),(.15,1.9,1.68)
@room
def bedroom():
    shell((.24,.27,.24),(.20,.13,.08),kind='peel'); bed(-1.1,2.45); cupboard(1.0,3.32,1.15,.45,2.05,c=(.13,.07,.04),open_=.5); table(-.25,3.2,.42,.38,.62); cyl(-.25,3.2,.62,.05,.22,mat((.35,.30,.16),.4),.02); chair(1.35,1.5,-1.2); box(.35,1.7,.002,1.3,1.9,.012,mat((.24,.07,.06),.98,.5,7),.08,0); frame(-1.0,1.62,.62,.46); frame(0,1.5,.4,.5,1.3,1); rubbish(8); curtain(1.62,.30,.30,.1,2.4,(.30,.26,.19)); return lamp(0,2.0,2.12),(-.25,3.0,1.0)
@room
def kitchen():
    shell((.40,.41,.36),(.26,.24,.21),kind='peel',dado=(.17,.24,.23),fk='tiles'); stove(-1.15,3.2); box(.55,3.27,.0,1.7,.55,.82,mat((.40,.39,.32),.5)); box(.55,3.25,.82,1.76,.60,.04,mat(WOOD,.5)); box(.75,3.2,.862,.55,.42,.02,mat((.5,.5,.48),.2)); [box(.55,3.42,z,1.6,.26,.025,mat(WOOD)) for z in(1.45,1.85)]; [cyl(-.15+i*.17,3.42,1.475 if i<8 else 1.875,.055,R.uniform(.08,.18),mat(R.choice(CLOTH+[WHITE]),.4)) for i in range(9)]; [cyl(-.1+i*.25,3.42,1.875,.075,R.uniform(.08,.2),mat(R.choice([WHITE,(.2,.22,.24)]),.35),.09) for i in range(6)]; table(-.1,1.7,1.0,.75,rz=.2,c=(.34,.30,.22)); chair(.8,1.6,-1.2); chair(-.95,1.55,1.3,True); rubbish(14); frame(0,1.5,.36,.42,1.5,-1); return lamp(-.1,1.7,1.9,(.6,.6,.55)),(-.1,1.7,1.82)
@room
def books():
    shell((.13,.17,.13),(.13,.075,.045),kind='stripes',c2=(.17,.21,.16)); shelf(-.95,3.42,1.5,2.35); shelf(.75,3.42,1.6,2.35,fill=.6); shelf(1.63,1.7,1.5,2.35,-math.pi/2,fill=.7); table(-.5,1.9,1.35,.75,rz=-.15,c=DARK); chair(-.45,2.6,.2); armchair(.75,1.9,-.7,(.20,.06,.045)); [box(-.85+i*.02,1.9+i*.01,.76+i*.045,.26,.19,.042,mat(R.choice(CLOTH)),R.uniform(-.5,.5)) for i in range(5)]; cyl(-.05,1.85,.76,.07,.03,mat(IRON)); cyl(-.05,1.85,.79,.012,.30,mat(IRON)); s=cyl(-.05,1.85,1.06,.15,.14,mat((.12,.26,.16),.4),.06); paper(12); frame(0,1.5,.5,.6,1.4,-1); return s,(-.05,1.80,1.02)
@room
def empty():
    shell((.30,.28,.22),(.24,.19,.14),kind='peel',door=.7); rubbish(46); box(-1.2,2.7,.0,.05,.05,2.3,mat(WOOD),0,.004,.22); box(-.8,2.7,.0,.05,.05,2.3,mat(WOOD),0,.004,.22); [box(-1.0,2.62-.075*i,.25+.33*i,.42,.04,.03,mat(WOOD)) for i in range(7)]; box(.4,1.2,.0,.5,.35,.3,mat((.30,.22,.13)),.4); cyl(-.4,1.4,0,.15,.28,mat((.24,.27,.28),.35),.17); frame(.0,1.5,.55,.7,2.2,1,tilt=.3); cyl(0,2.0,2.25,.006,.55,mat(IRON)); return cyl(0,2.0,2.17,.03,.08,mat((.7,.7,.6),.2)),(0,2.0,2.1)
@room
def parlour():
    shell((.09,.14,.17),(.15,.085,.05),kind='stripes',c2=(.12,.18,.20),dado=(.36,.34,.28)); sofa(-.4,3.05,0,(.26,.21,.09)); armchair(1.2,2.0,-1.1); table(-.3,1.95,.9,.5,.44); box(-.3,2.0,.002,2.4,1.7,.012,mat((.20,.05,.045),.98,.6,8),0,0); frame(-.4,1.45,1.1,.75); frame(.7,1.6,.36,.46); frame(0,1.5,.45,.6,2.0,-1); cupboard(-1.55,1.7,.9,.4,1.1,math.pi/2); cyl(-1.55,1.7,1.16,.08,.26,mat((.30,.12,.07),.25),.05); cyl(1.45,3.2,0,.12,.03,mat(IRON)); cyl(1.45,3.2,.03,.015,1.42,mat(IRON)); s=cyl(1.45,3.2,1.40,.24,.26,mat((.50,.36,.20),.9),.14); return s,(1.40,3.05,1.35)
@room
def office():
    shell((.33,.32,.27),(.14,.12,.10),kind='peel',dado=(.15,.19,.17),door=-1.05); table(.4,2.0,1.6,.8,c=(.20,.13,.07)); box(.95,2.0,.1,.45,.7,.62,mat((.17,.11,.06))); chair(.4,2.75,.0); [box(1.35-.0,3.35,k*.68,.55,.5,.66,mat((.16,.20,.18),.4,met=.2)) for k in range(3)]; [box(1.35,3.09,k*.68+.40,.16,.02,.03,mat(IRON,.3)) for k in range(3)]; box(.25,2.05,.76,.36,.30,.16,mat((.05,.05,.055),.4)); paper(26); [box(.7+R.uniform(-.2,.2),1.95+R.uniform(-.2,.2),.765+.004*i,.21,.30,.003,mat((.6,.58,.5)),R.uniform(0,6),0) for i in range(8)]; box(.2,D-.03,1.35,1.0,.03,.75,mat((.42,.40,.30),.9,.7,3)); shelf(-1.62,1.7,1.4,1.9,math.pi/2,fill=.5); return lamp(.2,1.9,2.1,(.18,.24,.20)),(.2,1.9,2.02)
@room
def store():
    shell((.36,.33,.28),(.30,.28,.25),kind='peel',fk=None); 
    for x,y,k in((-1.2,3.1,3),(-.45,3.2,2),(1.2,3.0,3),(1.3,2.1,2),(.5,3.25,1),(-1.35,2.1,1)):
        for i in range(k): m=mat((.30,.20,.11),.8,.4); a=R.uniform(-.15,.15); group([box(0,0,0,.66,.55,.52,m)]+[box(0,-.285,z,.68,.02,.07,m) for z in(.02,.22,.43)]+[box(s*.30,-.295,0,.06,.02,.52,m) for s in(-1,1)],x,y,i*.53,a)
    [cyl(-.1+i*.62,1.9+.2*i,0,.27,.85,mat((.16,.20,.17),.5,.5),.27) for i in range(2)]; rubbish(20); box(-.9,1.2,0,.45,1.3,.10,mat((.32,.27,.18)),.5,.03); return lamp(0,1.8,2.2,(.2,.22,.2)),(0,1.8,2.12)
@room
def hallway():
    shell((.17,.19,.18),(.30,.28,.24),kind='peel',dado=(.10,.13,.12),fk='tiles',door=.95); n=11
    for i in range(n): box(-1.15,1.2+i*.24,0,1.25,.26,.19*(i+1),mat((.26,.17,.10),.6)); 
    for i in range(n): cyl(-.50,1.2+i*.24,.19*(i+1),.014,.85,mat(DARK))
    box(-.50,2.4,2.05,.05,3.1,.05,mat(DARK),0,.01,math.atan(.19/.24)); [box(1.76,1.0+i*.22,1.45,.03,.12,.32,mat((.30,.24,.13),.4,met=.3)) for i in range(5)]; rubbish(9,0,1.6); paper(7); return lamp(.6,2.0,2.1),(.6,2.0,2.0)
@room
def child():
    shell((.38,.33,.19),(.22,.14,.08),kind='stripes',c2=(.42,.38,.25)); bed(1.15,2.5,0,(.36,.40,.42)); table(-1.0,3.15,.9,.5,.60,c=(.40,.30,.18)); chair(-.95,2.5,.3); shelf(-.2,3.42,.7,1.2,fill=.5); [box(R.uniform(-.9,.5),R.uniform(1.0,2.3),0,.09,.09,.09,mat(R.choice([(.42,.08,.06),(.09,.18,.34),(.45,.34,.08),(.10,.28,.14)]),.5),R.uniform(0,3)) for i in range(13)]; cyl(-1.2,1.3,.13,.13,.012,mat((.4,.08,.06)),rx=1.35); frame(-1.0,1.5,.5,.4,c=(.12,.22,.34)); frame(.3,1.65,.4,.5,c=(.40,.28,.08)); return lamp(0,2.0,2.05,(.45,.40,.28)),(-1.0,2.95,1.0)
@room
def bath():
    shell((.46,.48,.45),(.30,.31,.30),kind='peel',dado=(.30,.38,.38),fk='tiles'); m=mat(WHITE,.25,.2); group([box(0,0,.16,.75,1.6,.44,m,bev=.12),box(0,0,.52,.80,1.66,.06,m,bev=.03),box(0,0,.565,.62,1.46,.02,mat((.10,.10,.09),.4))],1.25,2.6,0); box(-.6,3.36,.76,.58,.42,.16,m,bev=.05); cyl(-.6,3.40,0,.07,.76,m); box(-.6,3.57,1.25,.50,.02,.68,mat((.30,.33,.34),.12)); group([cyl(0,0,0,.14,.38,m,.18),box(0,.22,.38,.40,.20,.42,m,bev=.04)],-1.40,3.1,0); [cyl(1.62,1.1+i*.1,0,.02,1.0,mat((.35,.33,.28),.5)) for i in range(5)]; rubbish(16); cyl(1.55,3.45,.6,.018,1.7,mat((.4,.38,.34),.3,met=.6)); return lamp(0,2.0,2.35,(.6,.6,.55)),(0,2.0,2.2)
@room
def burnt():
    shell((.055,.05,.045),(.07,.06,.055),(.06,.055,.05),kind='peel',c2=(.16,.12,.10),fk=None); rubbish(60,cs=((.05,.045,.04),(.09,.08,.07),(.14,.12,.10)));
    for i in range(6): box(R.uniform(-1.3,1.3),R.uniform(1.4,3.2),R.uniform(.05,.7),.10,2.0,.12,mat((.03,.026,.024),.9),R.uniform(0,3.1),.01,R.uniform(-.55,.55))
    bed(-.9,2.6,.15,(.07,.065,.06)); m=mat(IRON,.6); cupboard(1.2,3.25,.9,.4,1.5,.12,(.03,.025,.022)); return cyl(0,1.9,2.4,.02,.05,m),(0,1.9,2.2)
def render(i):
    global R
    bpy.ops.wm.read_factory_settings(use_empty=True); R=random.Random(100+i); sc=bpy.context.scene; shade,at=ROOMS[i](); sc.render.engine='CYCLES'; sc.cycles.device='CPU'; sc.cycles.samples=int(os.environ.get("SPP","12")); sc.cycles.max_bounces=5; sc.cycles.use_denoising=True; sc.render.threads_mode='FIXED'; sc.render.threads=2
    w=bpy.data.worlds.new('w'); sc.world=w; w.use_nodes=True; w.node_tree.nodes['Background'].inputs[1].default_value=0; cam=bpy.data.cameras.new('c'); cam.sensor_fit='HORIZONTAL'; cam.angle=2*math.atan(W/2/D); cam.clip_start=D*.999; co=bpy.data.objects.new('c',cam); co.location=(0,-D,HI/2); co.rotation_euler=(math.pi/2,0,0); sc.collection.objects.link(co); sc.camera=co
    sc.render.resolution_x=sc.render.resolution_y=N; sc.render.pixel_aspect_x=W/HI; sc.render.pixel_aspect_y=1; sc.view_settings.view_transform='Standard'; sc.render.image_settings.file_format='PNG'
    a=bpy.data.lights.new('win','AREA'); a.shape='RECTANGLE'; a.size=1.7; a.size_y=1.7; a.energy=120; a.color=(.93,.97,1.0); ao=bpy.data.objects.new('win',a); ao.location=(0,-.02,1.55); ao.rotation_euler=(math.radians(78),0,0); sc.collection.objects.link(ao); ao.visible_camera=False
    sc.render.filepath=f'{OUT}/r{i}_day.png'; bpy.ops.render.render(write_still=True); a.energy=0; p=bpy.data.lights.new('l','POINT'); p.energy=42; p.shadow_soft_size=.05; po=bpy.data.objects.new('l',p); po.location=at; sc.collection.objects.link(po)
    e=bpy.data.materials.new('e'); e.use_nodes=True; q=e.node_tree.nodes['Principled BSDF']; q.inputs['Base Color'].default_value=(.6,.55,.45,1); q.inputs['Emission Color'].default_value=(1,.9,.75,1); q.inputs['Emission Strength'].default_value=1.2; shade.data.materials[0]=e; sc.render.filepath=f'{OUT}/r{i}_lamp.png'; bpy.ops.render.render(write_still=True); print('room',i,ROOMS[i].__name__,flush=True)
for a in sys.argv[2:]: render(int(a))
