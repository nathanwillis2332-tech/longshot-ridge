"""python3 tools/blender/armory/build.py [names] [--fast]   writes public/assets/armory/*.glb and sockets.json"""
import time; from core import *
import autos
REG = dict(ar=(autos.ar_core, autos.AR_CORE), ak=(autos.ak, autos.AK), smg=(autos.smg, autos.SMG))
for mod in ('snipers', 'launcher', 'heavy', 'props'):
    try: REG.update(__import__(mod).REG)
    except ModuleNotFoundError as e: print(e)
import outside
for g in outside.SKINNED:
    if g in REG: REG[g] = (outside.core(REG[g][0], g), *REG[g][1:])   # only what the textured skin (skin.py) does not cover
VIEW = {}
def bake_open(m, n, maxd, angle, lift):
    """occlusion with the lid lifted away, so that the inside is lit when it opens"""
    if not lift or lift not in m.nodes: return m.bake(ao_n=n, maxd=maxd, angle=angle)
    up = np.array([0, 2., 0]); nd = m.nodes[lift]; nd['parts'] = [(V + up, *r) for V, *r in nd['parts']]; bk = m.bake(ao_n=n, maxd=maxd, angle=angle); bk[lift]['V'] = (bk[lift]['V'] - up).astype(np.float32); return bk
def underside(bk, zs):
    """lowest point of the gun without its legs and sling at the two cradle positions, used to lay it on a rack"""
    V = np.concatenate([d['V'][d['M'] != WEB] for n, d in bk.items() if d['V'] is not None and n not in ('BipodL', 'BipodR', 'Magazine', 'Monopod')]); return [[z, float(V[np.abs(V[:, 2] - z) < .02][:, 1].min(initial=0))] for z in zs]   # (a gun with a skin: skin.py measures again)
if __name__ == '__main__':
    a = [x for x in sys.argv[1:] if not x.startswith('--')]; fast = '--fast' in sys.argv; os.makedirs(SHOT, exist_ok=True); fn = OUT + '/sockets.json'; J = json.load(open(fn)) if os.path.exists(fn) else dict(note='metres; +Z muzzle, +Y up, +X left, origin at the pistol grip. Rest pose, weapon root space.', sockets={}, nodes={}, bounds={}, rest={}, tris={})
    for k, v in REG.items():
        if a and k not in a: continue
        t = time.time(); f, so = v[0], v[1]; o = v[2] if len(v) > 2 else {}; nl = o.get('lods', 3); Ls = [marks(f(0), k, L(0))] + [reduce_lod(f(i), T_, o.get('keep', ('Magazine',))) for i, T_ in ((1, o.get('t1', 5200)), (2, o.get('t2', 820))) if i < nl and nl > 1]; Ls = [bake_open(x, 10 if fast else 40, o.get('ao', .07), 38 if i < 2 else 50, o.get('lift')) for i, x in enumerate(Ls)]; [fix_edges(x, i) for i, x in enumerate(Ls)]; [unbury(x, maxd=o.get('ao', .07)) for x in Ls if not o.get('lift')]; print('ao splits', refine_ao(0, Ls[0], o.get('ao', .07))) if not fast else None; [refine_ao(0, x, o.get('ao', .07), tol=.28, minlen=.04, rounds=1) for x in Ls[1:]]; [unbury(x, maxd=o.get('ao', .07)) for x in Ls if not o.get('lift')]; tr = export(Ls, f'{OUT}/{k}.glb', so, dict(kind=k, **o.get('extras', {})))
        A = np.concatenate([d['V'] for d in Ls[0].values() if d['V'] is not None]); J['sockets'][k] = {n: pos(p) for n, p in (so or {}).items()}; J['bounds'][k] = [A.min(0).round(4).tolist(), A.max(0).round(4).tolist()]; J['tris'][k] = tr
        J['nodes'][k] = {n: dict(pivot=pos(d['pivot']), **(d['extras'] or {})) for n, d in Ls[0].items()}
        if o.get('rack'): J['rest'][k] = [[z, round(y, 4)] for z, y in underside(Ls[0], o['rack'])]
        elif 'socket_butt' in (so or {}): J['rest'][k] = [[z, round(y, 4)] for z, y in underside(Ls[0], (-.22, .24))]
        json.dump(J, open(fn, 'w'), indent=1)
        if '--view' in sys.argv: preview(Ls[0], f'{SHOT}/{k}_L.png', (1, .18, .2), size=(1300, 600)); preview(Ls[0], f'{SHOT}/{k}_R.png', (-1, .25, -.2), size=(1300, 600))
        print(k, round(time.time() - t, 1), 's')
    import tempfile; mo = os.environ.get('MESHOPT') or os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'mo/node_modules/meshoptimizer/index.js')
    if os.path.exists(mo) and '--raw' not in sys.argv: import subprocess, glob; print(subprocess.run(['node', os.path.join(HERE, 'pack.mjs'), *sorted(f for f in glob.glob(OUT + '/*.glb') if not f.endswith('_skin.glb'))], env={**os.environ, 'MESHOPT': mo}, capture_output=True, text=True))
