import warnings; warnings.filterwarnings('ignore')
"""quick look: python3 preview.py <idx> [views] -> <work folder>/trk/pv_<idx>_<view>.png  (flat material colours, Cycles)"""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
import bpy, time, tempfile; WORK = os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'trk'); os.makedirs(WORK, exist_ok=True)
from designs import *
COL = dict(paintA=(.48, .24, .08), paintB=(.5, .42, .3), steel=(.08, .07, .06), chrome=(.5, .48, .45), rubber=(.05, .045, .04), plastic=(.04, .04, .04), canvas=(.25, .23, .15), wood=(.3, .2, .11), seat=(.2, .14, .09), vinyl=(.13, .1, .07), lens=(.6, .6, .6), reflector=(.7, .7, .7), amber=(.7, .25, .03), red=(.4, .02, .01), blanketA=(.35, .1, .07), blanketB=(.12, .15, .2), rope=(.45, .35, .2), mat=(.4, .28, .15), gauge=(.02, .02, .02), jerry=(.1, .12, .06), barrel=(.25, .08, .05), zinc=(.4, .4, .4), liner=(.3, .27, .2), void=(.005, .005, .005), sack=(.4, .32, .2), rubbermat=(.05, .05, .05), tarp=(.2, .24, .27), gunmetal=(.04, .04, .045), wheel=(.35, .2, .1), foam=(.6, .5, .3), ammo=(.1, .11, .06), cloth=(.3, .3, .25))
VIEWS = dict(f34=((4.6, 1.9, 6.2), (0, .92, -.1), 40), side=((8.5, 1.35, -.15), (0, 1.0, -.15), 42), r34=((4.6, 2.4, -6.2), (0, .92, -.2), 40), front=((.6, 1.2, 7), (0, .95, 0), 24), inside=((2.1, 1.75, 1.3), (-.1, 1.1, .3), 40), wheel=((2.2, .7, 2.6), (.75, .5, 1.4), 30), top=((2.5, 5, -2), (0, 1, 0), 40), r2=((-4.6, 2.1, -5.6), (0, .92, -.2), 40))
def scene(B, res=(960, 540)):
    bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene; b2 = lambda p: np.stack([p[:, 0], -p[:, 2], p[:, 1]], -1)
    mats = {}
    for m in set(p['mat'] for p in B.parts):
        n = MATS[m]; mt = bpy.data.materials.new(n); mt.use_nodes = True; bs = mt.node_tree.nodes['Principled BSDF']; bs.inputs['Base Color'].default_value = (*COL[n], 1); bs.inputs['Roughness'].default_value = .35 if n in ('chrome', 'reflector', 'lens') else .6; bs.inputs['Metallic'].default_value = 1 if n in ('chrome', 'reflector') else 0; mats[m] = mt
    for m in mats:
        ps = [p for p in B.parts if p['mat'] == m]; P = np.concatenate([p['P'] for p in ps]); N = np.concatenate([p['N'] for p in ps]); o = np.cumsum([0] + [len(p['P']) for p in ps[:-1]]); F = np.concatenate([p['F'] + k for p, k in zip(ps, o)])
        me = bpy.data.meshes.new('m'); me.from_pydata(b2(P).tolist(), [], F.tolist()); me.polygons.foreach_set('use_smooth', np.ones(len(me.polygons), bool)); me.normals_split_custom_set_from_vertices(b2(N).tolist()); ob = bpy.data.objects.new('m', me); ob.data.materials.append(mats[m]); sc.collection.objects.link(ob)
    bpy.ops.mesh.primitive_plane_add(size=60); g = bpy.data.materials.new('g'); g.use_nodes = True; g.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (.5, .4, .27, 1); g.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 1; bpy.context.object.data.materials.append(g)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.42, .52, .7, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 4.2; l.color = (1, .87, .7); l.angle = .01; lo = bpy.data.objects.new('s', l); sc.collection.objects.link(lo); d = Vector((.75, -.75, .55)); lo.rotation_euler = d.to_track_quat('Z', 'Y').to_euler()
    sc.render.engine = 'CYCLES'; sc.cycles.samples = 14; sc.cycles.use_denoising = False; sc.cycles.max_bounces = 3; sc.render.resolution_x, sc.render.resolution_y = res; sc.view_settings.view_transform = 'AgX'; sc.render.threads_mode = 'FIXED'; sc.render.threads = 2
    try: sc.cycles.use_denoising = True
    except Exception: pass
    return sc
def shoot(sc, view, path):
    p, t, f = VIEWS[view]; c = bpy.data.cameras.new('c'); c.lens_unit = 'FOV'; c.angle = np.radians(f); c.clip_start = .02; o = bpy.data.objects.new('c', c); sc.collection.objects.link(o); q = Vector((p[0], -p[2], p[1])); tt = Vector((t[0], -t[2], t[1])); o.location = q; o.rotation_euler = (q - tt).to_track_quat('Z', 'Y').to_euler(); sc.camera = o; sc.render.filepath = path; bpy.ops.render.render(write_still=True)
if __name__ == '__main__':
    i = int(sys.argv[1]); vs = (sys.argv[2] if len(sys.argv) > 2 else 'f34').split(','); lod = int(sys.argv[3]) if len(sys.argv) > 3 else 0; t = time.time(); CUR[0] = i
    B = Builder(0); D, b = DESIGNS[i](B); print('lod0 tris', B.tris(), 'charts', len(B.charts), 'glass', len(B.glass), f'{time.time() - t:.1f}s')
    if lod: B = Builder(lod); DESIGNS[i](B); print('lod', lod, B.tris())
    bad = sum((~np.isfinite(p['P'])).sum() + (~np.isfinite(p['N'])).sum() for p in B.parts); print('nan', bad)
    by = {}
    for p in B.parts: k = p['chart'].split(':')[0]; by[k] = by.get(k, 0) + len(p['F'])
    print(sorted(by.items(), key=lambda a: -a[1])[:22])
    sc = scene(B); [shoot(sc, v, f'{WORK}/pv_{i}_{v}.png') for v in vs]; print(f'{time.time() - t:.1f}s')
