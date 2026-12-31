"""python3 tools/blender/trucks/build.py [ids|glass|all]  then  node tools/blender/trucks/pack.mjs
Models the trucks (bpy + kernel), bakes the atlases and leaves raw meshes in <work folder>/trk/raw (LR_TMP, default the system's temp folder) for pack.mjs, which simplifies the
LODs, quantises, meshopt-compresses and writes public/assets/trucks/<name>.glb + trucks.json."""
import sys, os, json, time, tempfile; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy, cv2
from designs import *
import textures as X
ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')); OUT = os.path.join(ROOT, 'public/assets/trucks'); RAW = os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'trk/raw'); os.makedirs(OUT, exist_ok=True); os.makedirs(RAW, exist_ok=True)
NAMES = ['scout', 'mule', 'ochre', 'pearl', 'brick']; TEX = 2048
SURF = {**{m: 0 for m in MATS}, **{m: 1 for m in ('lens', 'reflector', 'amber', 'red')}, **{m: 2 for m in ('rubber', 'rubbermat')}, 'wood': 3, 'crate': 3, **{m: 4 for m in ('canvas', 'seat', 'vinyl', 'blanketA', 'blanketB', 'rope', 'mat', 'sack', 'tarp', 'cloth', 'foam', 'liner')}}
def flat(B, ref, S):
    P, N, U, J, W, I, F = [], [], [], [], [], [], []; o = 0
    for p in B.parts:
        c = ref.get(p['chart'])
        if c is None: # a chart only the lower lod has: borrow any chart of that material
            c = next((v for v in ref.values() if v['mat'] == MATS[p['mat']]), next(iter(ref.values()))); uv = np.array(c['px'], float) + c['wh'] * .5 + 0 * p['UV']
        else: uv = X.atlas_uv(c, p['UV'])
        n = len(p['P']); P.append(p['P']); N.append(p['N']); U.append(uv / S); j = np.zeros((n, 2), np.uint8); j[:, 0] = p['bone']; w = np.zeros((n, 2)); w[:, 0] = 1
        if p['skin2']: j[:, 1] = p['skin2'][0]; w[:, 1] = p['skin2'][1]; w[:, 0] = 1 - w[:, 1]
        J.append(j); W.append(w); I.append(np.tile([p['tag'], SURF[MATS[p['mat']]], p['mat'], 0], (n, 1)).astype(np.uint8)); F.append(p['F'] + o); o += n
    return [np.concatenate(a) for a in (P, N, U, J, W, I, F)]
def glass(B, lod):
    """panes: gently curved sheets; uv = pane 0..1 mapped into the style cell. Each pane is its own bone."""
    P, N, U, J, I, F = [], [], [], [], [], []; o = 0; q = [.10, .22, .6][lod]
    for g in B.glass:
        if g['kind'] == 'pane':
            b2 = Builder(min(lod, 1)); b2.M = g['M']; reg = g['reg']
            if g.get('drop'): x0, y0, x1, y1 = reg.bounds; reg = reg.intersection(sg.box(x0 - 1, y0 - 1, x1 + 1, y1 - (y1 - y0) * g['drop'] * 2)) # wound part way down
            b2.panel(g['f'], reg, g['out'], 'lens', 'g', hu=q / b2.q, hv=q / b2.q, r=0, flange=0); p = b2.parts[0]; lo, hi = np.array(g['reg'].bounds[:2]), np.array(g['reg'].bounds[2:]); uv = (p['UV'] - lo) / (hi - lo); uv = np.clip(uv, .004, .996); uv[:, 1] = 1 - uv[:, 1]; st = g['style']; bn = B.addbone(g['name'], B.bones[g['bone']][0], p['P'].mean(0))
        elif lod < 2:
            b2 = Builder(min(lod, 1)); b2.M = g['M']
            if g['kind'] == 'lens': r = g['r']; b2.lathe([(r * .985, .002), (r * .8, .012), (r * .45, .021), (0, .025)], 'lens', 'g', n=22); p = b2.parts[0]; uv = .5 + p['UV'] / (2.1 * r) if p['UV'].min() < -.01 else p['UV'] * 0 + .5
            else: b2.panel(lambda u, v: np.stack([u, v, .006 * (1 - (u / g['w'] * 2) ** 2)], -1), rect(-g['w'] / 2, -g['h'] / 2, g['w'] / 2, g['h'] / 2, .01), (0, 0, 1), 'lens', 'g', hu=.05, hv=.05, r=0, flange=0); p = b2.parts[0]; uv = p['UV'] / np.array([g['w'], g['h']]) + .5
            st = 7; bn = g['bone']
        else: continue
        n = len(p['P']); P.append(p['P']); N.append(p['N']); U.append(uv); J.append(np.tile([bn, 0], (n, 1))); I.append(np.tile([TID['glass'], 1, st, 0], (n, 1))); F.append(p['F'] + o); o += n
    return [np.concatenate(a) for a in (P, N, U, J, np.tile([1., 0], (o, 1)), I, F)]
def dump(name, arr):
    for k, a in zip(('P', 'N', 'U', 'J', 'W', 'I', 'F'), arr): a.astype(np.uint32 if k == 'F' else np.uint8 if k in 'JI' else np.float32).tofile(f'{RAW}/{name}.{k}')
def one(i, tex=True):
    CUR[0] = i; t = time.time(); Bs = []
    for l in (0, 1, 2): B = Builder(l); r = DESIGNS[i](B); Bs.append(B); D, b = r if l == 0 else (D, b)
    B = Bs[0]
    if tex:
        a, o, n = X.synth(B, D, TEX); cv2.imwrite(f'{OUT}/{NAMES[i]}_a.webp', a, [cv2.IMWRITE_WEBP_QUALITY, 93]); cv2.imwrite(f'{OUT}/{NAMES[i]}_o.webp', cv2.resize(o, (TEX // 2, TEX // 2), interpolation=cv2.INTER_AREA), [cv2.IMWRITE_WEBP_QUALITY, 88]); cv2.imwrite(f'{OUT}/{NAMES[i]}_n.webp', n, [cv2.IMWRITE_WEBP_QUALITY, 90])
        json.dump({k: dict(lo=c['lo'].tolist(), px=[int(v) for v in c['px']], rot=c['rot'], ppm=c['ppm'], wh=c['wh'].tolist(), mat=c['mat']) for k, c in B.charts.items()}, open(f'{RAW}/{NAMES[i]}.charts.json', 'w'))
    else:
        for k, c in json.load(open(f'{RAW}/{NAMES[i]}.charts.json')).items():
            if k in B.charts: B.charts[k].update(px=tuple(c['px']), rot=c['rot'], ppm=c['ppm'], wh=np.array(c['wh']), lo=np.array(c['lo']))
    for l in (0, 1, 2): dump(f'{NAMES[i]}{l}', flat(Bs[l], B.charts, TEX))
    for l in (0, 1, 2): dump(f'{NAMES[i]}g{l}', glass(B, l))
    # volumes for the engine and tank, from geometry
    def vol(tag): ps = [p['P'] for p in B.parts if p['tag'] == TID[tag]]; a = np.concatenate(ps); return [a.min(0).round(3).tolist(), a.max(0).round(3).tolist()]
    allP = np.concatenate([p['P'] for p in B.parts]); body = [p for p in B.parts if p['tag'] not in (TID['cargo'], TID['gun'])]
    meta = dict(id=i, name=NAMES[i], bones=[dict(name=n, parent=p, pivot=[round(float(v), 4) for v in c]) for n, p, c in B.bones], seats=D['seats'], steerAxis=D['steerAxis'], gun=D.get('gun'), engine=vol('engine'), tank=vol('tank'), bounds=[allP.min(0).round(3).tolist(), allP.max(0).round(3).tolist()], tags=TAGS, zf=D['zf'], zr=D['zr'], R=D['R'], rim=D['rim'], tris=[x.tris() for x in Bs], panes=[dict(name=g['name'], out=[float(v) for v in g['out']], style=g['style']) for g in B.glass if g['kind'] == 'pane'], dims=dict(half=D['half'], front=D['front'], rear=D['rear'], gut=D['gut'], belt=D['belt'], sill=D['sill']))
    json.dump(meta, open(f'{RAW}/{NAMES[i]}.json', 'w')); print(NAMES[i], meta['tris'], f'{time.time() - t:.0f}s', flush=True)
if __name__ == '__main__':
    a = sys.argv[1:] or ['all']; tex = 'notex' not in a; ids = [int(x) for x in a if x.isdigit()] or ([0, 1, 2, 3, 4] if 'all' in a or a == ['notex'] else [])
    if 'glass' in a or 'all' in a: X.glass_atlas(f'{OUT}/glass.webp'); X.hole_atlas(f'{OUT}/holes.webp')
    for i in ids: one(i, tex)
