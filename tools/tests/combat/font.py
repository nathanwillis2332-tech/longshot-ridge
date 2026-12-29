# Builds the HUD typeface: a narrow engineered grotesque drawn as strokes, caps only.
# usage: python3 tools/tests/combat/font.py src/hud/fontdata.js
import math, base64, io, sys
from shapely.geometry import LineString, Polygon, MultiPolygon, Point
from shapely.ops import unary_union
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.ttGlyphPen import TTGlyphPen
H=700; W0=float(sys.argv[2]) if len(sys.argv)>2 else 80; S=W0/2
def arc(cx,cy,rx,ry,a0,a1,n=18): return [(cx+rx*math.cos(math.radians(a0+(a1-a0)*i/n)),cy+ry*math.sin(math.radians(a0+(a1-a0)*i/n))) for i in range(n+1)]
def L(*p): return LineString(p).buffer(S,cap_style=2,join_style=2,mitre_limit=6)
def C(p): return LineString(p).buffer(S,cap_style=2,join_style=1,quad_segs=10)
T=H-S; B=S; M=H/2
def oval(w,h0=B,h1=T,r=None):  # straight sided O on centre lines
    r=r or (w/2); x0=S;x1=S+w; 
    p=arc(x0+r,h1-r*1.08,r,r*1.08,180,90)+arc(x1-r,h1-r*1.08,r,r*1.08,90,0)+arc(x1-r,h0+r*1.08,r,r*1.08,0,-90)+arc(x0+r,h0+r*1.08,r,r*1.08,-90,-180)
    return p+[p[0],p[1]]
G={}
def g(c,w,*shp): G[c]=(w,unary_union(shp))
def clipY(s,a=0,b=H): return s.intersection(Polygon([(-200,a),(1500,a),(1500,b),(-200,b)]))
w=300; F=w+2*S
g('O',F,C(oval(w))); 
g('0',F-14,C(oval(w-14)))
g('Q',F,C(oval(w)),L((S+w*.56,S+130),(S+w+34,-20)))
def cshape(w,a=28):
    r=w/2; return arc(S+r,T-r*1.08,r,r*1.08,4,180)+arc(S+r,B+r*1.08,r,r*1.08,180,356)
g('C',F,C([(S+w,T-w*.54-28)]+cshape(w)+[(S+w,B+w*.54+28)]))
g('G',F,C([(S+w,T-w*.54-14)]+arc(S+w/2,T-w*.54,w/2,w*.54,4,180)+arc(S+w/2,B+w*.54,w/2,w*.54,180,360)+[(S+w,M-28)]),L((S+w*.5,M-6-S*0.4),(S+w+S,M-6-S*0.4)))
g('H',F,L((S,0),(S,H)),L((S+w,0),(S+w,H)),L((S,M),(S+w,M)))
g('I',2*S,L((S,0),(S,H)))
def sshape(w,b=1.0):
    r1=(T-M)/2; r2=(M-B)/2; rx=w/2; cx=S+rx
    return arc(cx,T-r1,rx,r1,22,90,10)+arc(cx,T-r1,rx,r1,90,206,18)[1:]+arc(cx,B+r2,rx,r2,26,-90,18)+arc(cx,B+r2,rx,r2,-90,-158,10)[1:]
g('S',F-20,C(sshape(w-20)))
g('T',F-10,L((0,T),(F-10,T)),L(((F-10)/2,0),((F-10)/2,H)))
g('L',F-50,L((S,H),(S,B),(F-50,B)))
g('E',F-36,L((F-36,T),(S,T),(S,B),(F-36,B)),L((S,M),(F-66,M)))
g('F',F-44,L((F-44,T),(S,T),(S,0)),L((S,M-10),(F-76,M-10)))
def bowl(x0,x1,y0,y1): r=(y1-y0)/2; return [(x0,y1)]+arc(x1-r*.92,y1-r,r*.92,r,90,-90,22)+[(x0,y0)]
g('P',F-10,L((S,0),(S,H)),C(bowl(S,S+w-10,M-24,T)))
g('R',F,L((S,0),(S,H)),C(bowl(S,S+w-8,M-24,T)),clipY(L((S+w*.46,M-24),(S+w+4,-30))))
g('B',F,L((S,0),(S,H)),C(bowl(S,S+w-22,M,T)),C(bowl(S,S+w,B,M)))
g('D',F,L((S,0),(S,H)),C([(S,T)]+arc(S+w-150,T-162,150,162,90,0)+arc(S+w-150,B+162,150,162,0,-90)+[(S,B)]))
g('U',F,C([(S,H)]+arc(S+w/2,B+w*.54,w/2,w*.54,180,360)+[(S+w,H)]))
g('J',F-60,C([(S+w-60,H)]+arc(S+(w-60)/2,B+130,(w-60)/2,130,0,-150)))
mw=390
g('M',mw+2*S,L((S,0),(S,H)),L((S+mw,0),(S+mw,H)),clipY(L((S-12,H+20),(S+mw/2,150),(S+mw+12,H+20)).intersection(Polygon([(0,0),(mw+2*S,0),(mw+2*S,H),(0,H)]))))
g('N',F+8,L((S,0),(S,H)),L((S+w+8,0),(S+w+8,H)),clipY(L((S-14,H+30),(S+w+22,-30))).intersection(Polygon([(0,0),(F+8,0),(F+8,H),(0,H)])))
aw=430
g('A',aw,clipY(L((S*.9-14,-40),(aw/2,H-S*0.2+34),(aw-S*.9+14,-40))),L((88,190),(aw-88,190)))
g('V',aw-10,clipY(L((S*.9-14,H+40),(aw/2-5,S*.2-34),(aw-10-S*.9+14,H+40))))
ww=640
g('W',ww,clipY(L((S*.9-10,H+40),(ww*.27,-22),(ww/2,H-60),(ww*.73,-22),(ww-S*.9+10,H+40))))
g('X',aw-10,clipY(L((S-8,-30),(aw-10-S+8,H+30))),clipY(L((S-8,H+30),(aw-10-S+8,-30))))
g('Y',aw-20,clipY(L((S-12,H+30),((aw-20)/2,300))),clipY(L((aw-20-S+12,H+30),((aw-20)/2,300))),L(((aw-20)/2,0),((aw-20)/2,322)))
g('Z',F-10,L((14,T),(F-14,T)),L((8,B),(F-10,B)),clipY(L((S+6,-10+B*0.4),(F-10-S-2,H+10-B*.4))).intersection(Polygon([(0,20),(F,20),(F,H-20),(0,H-20)])))
g('K',F+4,L((S,0),(S,H)),clipY(L((S+10,250),(F-20,H+34))),clipY(L((S+w*.33,M+20),(F-8,-34))))
g('1',210,L((210-S,0),(210-S,H)),L((210-S,T-14),(18,T-140)))
g('2',F-20,C([(S+2,T-150)]+arc(S+(w-20)/2,T-148,(w-20)/2,148,176,-20,20)+[(S+30,B+30)]),L((S-6,B),(F-20,B)))
g('3',F-24,C(arc(S+(w-24)/2,T-150,(w-24)/2,150,168,-90,22)),C(arc(S+(w-24)/2,B+162,(w-24)/2,162,90,-168,22)))
g('4',F+4,L((S+w*.62,H),(S+8,190),(F+4,190)).intersection(Polygon([(0,0),(F+4,0),(F+4,H),(0,H)])),L((S+w*.74,0),(S+w*.74,360)))
g('5',F-20,L((F-50,T),(S+22,T),(S+4,M+10)),C([(S+4,M+14)]+arc(S+(w-20)/2,B+190,(w-20)/2,190,128,-160,24)))
g('6',F-16,C(oval(w-16,B,M+72,142)),C([(S,B+170)]+[(S+4,M+20)]+arc(S+196,M+60,190,T-M-60,170,100,10)))
g('7',F-30,L((0,T),(F-30-S*.6,T),(S+58,-30)).intersection(Polygon([(0,0),(F-30,0),(F-30,H),(0,H)])))
g('8',F-14,C(oval(w-54,M,T,138)) if False else C([(x+20,y) for x,y in oval(w-54,M+6,T,142)]),C(oval(w-14,B,M+6,150)))
W6=F-16
from shapely.affinity import rotate, translate
g('9',W6,rotate(G['6'][1],180,origin=(W6/2,H/2)))
d=S*1.12
sq=lambda x,y:Polygon([(x-d,y-d),(x+d,y-d),(x+d,y+d),(x-d,y+d)])
g('.',2*d,sq(d,d)); g(',',2*d,sq(d,d),L((d,d),(d-34,-96))); g(':',2*d,sq(d,d+60),sq(d,440))
g('-',230,L((10,M),(220,M))); g('–',330,L((10,M),(320,M))); g('+',330,L((10,M),(320,M)),L((165,M-155),(165,M+155)))
g('/',300,clipY(L((S-6,-30),(300-S+6,H+30)))); g('·',2*d,sq(d,M)); g('°',210,C(arc(105,T-66,66,66,0,360,30)+arc(105,T-66,66,66,0,24,3)))
g('(',170,C(arc(330,M,290,M+60,150,210,16))); g(')',170,translate(rotate(G['('][1],180,origin=(85,M)),0,0))
g('×',330,L((40,M-125),(290,M+125)),L((40,M+125),(290,M-125))); g("'",2*S,L((S,H),(S,H-190))); g('%',600,C([(x*.5,y) for x,y in oval(w,M+40,T,120)]),C([(x*.5+375,y) for x,y in oval(w,B,M-40,120)]),clipY(L((150,-20),(450,H+20))))
g('?',F-40,C([(S+2,T-150)]+arc(S+(w-40)/2,T-145,(w-40)/2,145,176,-40,20)+[(S+(w-40)/2,M-30),(S+(w-40)/2,M-140)]),sq(S+(w-40)/2,d)); g('!',2*d,L((d,H),(d,210)),sq(d,d))
SB=34; tight={'A':10,'V':10,'Y':8,'T':12,'W':12,'X':10,'7':14,'/':10,'L':0,'J':14,'4':18}
order=['.notdef','space']+[('u%04X'%ord(c)) for c in G]
cmap={32:'space'}; gl={}; hm={'space':(250,0),'.notdef':(400,0)}
gl['.notdef']=gl['space']=TTGlyphPen(None).glyph()
for c,(w1,sh) in G.items():
    n='u%04X'%ord(c); cmap[ord(c)]=n
    if c.isalpha(): cmap[ord(c.lower())]=n
    sb=tight.get(c,SB); pen=TTGlyphPen(None); sh=sh.simplify(1.0)
    for p in (sh.geoms if isinstance(sh,MultiPolygon) else [sh]):
        if p.is_empty or p.geom_type!='Polygon': continue
        from shapely.geometry.polygon import orient
        p=orient(p,-1)
        for r in [p.exterior,*p.interiors]:
            q=[(round(x+sb),round(y)) for x,y in list(r.coords)[:-1]]
            pen.moveTo(q[0]); [pen.lineTo(k) for k in q[1:]]; pen.closePath()
    gl[n]=pen.glyph(); hm[n]=(round(w1+2*sb),sb)
fb=FontBuilder(1000,isTTF=True); fb.setupGlyphOrder(order); fb.setupCharacterMap(cmap); fb.setupGlyf(gl)
fb.setupHorizontalMetrics({k:(v[0],gl[k].xMin if hasattr(gl[k],'xMin') and gl[k].numberOfContours else 0) for k,v in hm.items()})
fb.setupHorizontalHeader(ascent=900,descent=-250); fb.setupNameTable({'familyName':'Ridge Sans','styleName':'Regular'}); fb.setupOS2(sTypoAscender=900,sTypoDescender=-250,usWinAscent=900,usWinDescent=250,sCapHeight=700); fb.setupPost()
fb.font.flavor='woff2'; b=io.BytesIO(); fb.save(b); data=b.getvalue()
open(sys.argv[1],'w').write('// Ridge Sans: caps-only HUD typeface drawn for this game (tools/tests/combat/font.py rebuilds it). woff2, base64.\nexport const RIDGE_SANS = "'+base64.b64encode(data).decode()+'";\n')
print(len(data))
