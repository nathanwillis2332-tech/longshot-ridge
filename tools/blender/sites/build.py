# python3 build.py [chunk ids | props | pack | all]   bakes to <work folder>/sites (LR_TMP, default the system's temp folder), then packs everything found into public/assets/sites/sites.dat
import sys, os, json, time, glob, numpy as np
import shells, special, props, pack, kit
from kit import *
T=pack.WORK; plan=json.load(open(T+'plan.json')); by={c['id']:c for c in plan}
def bake(c):
    t=time.time(); k={p['k'] for p in c['prims']}; v=None; mats={p.get('mat') for p in c['prims']}
    if c['id'] in special.CH: o,v=special.CH[c['id']](c)
    elif 'floor' in k: o,v=shells.building(c,'concrete' if 'concrete' in mats else 'adobe'); special.extra(c,o,v)
    else: o=shells.yard(c); special.extra(c,o,None)
    L=[join(m) for m in o]; pack.save(T+f'c_{c["id"]}.npz',L); P=c['props']; e=[]
    if P:
        g=shells.Ground(c['ground']); hs=[props.HT.get(p['t'],.6)*p['sc'] for p in P]; pts=np.array([[p['x'],p['y']+.18,p['z']] for p in P]+[[p['x'],p['y']+max(.3,h),p['z']] for p,h in zip(P,hs)]); r=shells.envao(v,pts) if v is not None else np.ones(len(pts)); n=len(P); e=[[round(float(a),3),round(float(b),3)] for a,b in zip(r[:n],r[n:])]
    json.dump(e,open(T+f'e_{c["id"]}.json','w')); print(c['id'],[m.tris() for m in L],round(time.time()-t,1),'s',flush=True)
PAL=[(.62,.60,.56),(.62,.42,.36),(.44,.50,.54),(.52,.52,.40),(.40,.34,.31)]
def tone(p,i):
    r=np.random.default_rng(int(abs(p['x'])*131+abs(p['z'])*977+i)); k=r.uniform(.82,1.12); t=p['t']
    if p.get('fuel'): c=np.array((.74,.33,.24))*(.92+.16*r.random())
    elif t in('barrel','barrelLying'): c=np.array(PAL[r.integers(0,5)])*k*1.1
    elif t=='jerrycan': c=np.array(PAL[r.integers(1,5)])*1.5*k
    else: c=k*(1+r.uniform(-.05,.05,3))
    return [round(float(x),3) for x in np.minimum(c,1.25)]
def packall():
    sh={c['id']:pack.load(T+f'c_{c["id"]}.npz') for c in plan if os.path.exists(T+f'c_{c["id"]}.npz')}; pr={}; used=set(); ch={}
    for c in plan:
        L=[]; e=json.load(open(T+f'e_{c["id"]}.json')) if os.path.exists(T+f'e_{c["id"]}.json') else []
        for i,p in enumerate(c['props']):
            n=props.key(p); used.add(n); q=props.place(p); L.append([n,*[round(float(x),3) for x in q],*(e[i] if i<len(e) else [1,1]),*tone(p,i)])
        ch[c['id']]=L
    for n in sorted(used|{'pouch'}):
        f=T+f'p_{n}.npz'
        if os.path.exists(f): pr[n]=pack.load(f)
    H=pack.write(sh,pr,ch); tot={}
    for c in plan:
        a=[sum(H['shells'][c['id']][l]['nt'] for _ in [0]) if c['id'] in H['shells'] else 0 for l in range(3)]
        for i in ch[c['id']]:
            if i[0] in H['props']: a=[x+H['props'][i[0]][l]['nt'] for l,x in enumerate(a)]
        s=tot.setdefault(c['site'],np.zeros(3,int)); s+=np.array(a)
    print({k:v.tolist() for k,v in tot.items()}); print('missing props',sorted(n for n in used if n not in pr)); print('files',sum(os.path.getsize(f) for f in glob.glob(pack.OUT+'/*'))//1024,'kB')
if __name__=='__main__':
    a=sys.argv[1:] or ['pack']
    if 'all' in a: a=['props']+list(by)+['pack']
    for x in a:
        if x=='pack': packall()
        elif x=='props' or x.startswith('p:'): props.bake_all(plan,x[2:].split(',') if x!='props' else None)
        else:
            for c in plan:
                if x==c['id'] or x==c['site']: bake(c)
