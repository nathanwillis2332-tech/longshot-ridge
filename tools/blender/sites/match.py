# distance between drawn shells and collision solids (metres), per chunk
import json,numpy as np,pack
plan=json.load(open('/tmp/sites/plan.json'))
for c in plan:
    try: m=pack.load(f'/tmp/sites/c_{c["id"]}.npz')[0]
    except Exception: continue
    L=np.round(m.L).astype(int); k=np.isin(L,[32,3,36,35] if c['site']!='wreck' else [7])&(m.P[:,1]>.35)&(m.P[:,1]<2.3); P=m.P[k]
    if len(P)<50: continue
    P=P[np.random.default_rng(0).choice(len(P),min(4000,len(P)),False)]; W=np.stack([c['x']+P[:,0]*np.cos(c['yaw'])+P[:,2]*np.sin(c['yaw']),c['y']+P[:,1],c['z']-P[:,0]*np.sin(c['yaw'])+P[:,2]*np.cos(c['yaw'])],1); best=np.full(len(P),9.); ins=np.zeros(len(P))
    for s in c['solids']:
        if s['kind']=='ramp': continue
        d=W-[s['x'],s['y'],s['z']]
        if s['kind']=='box': cs,sn=np.cos(s['yaw']),np.sin(s['yaw']); q=np.abs(np.stack([d[:,0]*cs-d[:,2]*sn,d[:,1],d[:,0]*sn+d[:,2]*cs],1))-[s['hx'],s['hy'],s['hz']]
        else: q=np.stack([np.hypot(d[:,0],d[:,2])-s['r'],np.abs(d[:,1]-s['h']/2)-s['h']/2],1)
        sd=np.linalg.norm(np.maximum(q,0),axis=1)+np.minimum(q.max(1),0); best=np.minimum(best,sd)
    print(c['id'],len(P),'visual outside solid p50 %.3f p90 %.3f p98 %.3f | inside(deepest) p10 %.3f p2 %.3f'%(*np.percentile(best,[50,90,98]),*np.percentile(best,[10,2])))
