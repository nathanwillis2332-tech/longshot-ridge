# python3 tools/sheet.py out.jpg <columns> picture... : several pictures side by side in one
import sys; from PIL import Image
o=sys.argv[1]; c=int(sys.argv[2]); L=[Image.open(f).convert('RGB') for f in sys.argv[3:]]; w,h=L[0].size; s=min(1,2000/(w*c)); w2,h2=int(w*s),int(h*s); r=-(-len(L)//c); S=Image.new('RGB',(w2*c,h2*r))
for i,m in enumerate(L): S.paste(m.resize((w2,h2),Image.LANCZOS),(i%c*w2,i//c*h2))
S.save(o,quality=88)
