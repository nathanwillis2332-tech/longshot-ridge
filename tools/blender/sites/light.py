# Light in the houses of the desert: python3 light.py [chunk ids]      then      python3 light.py write
# Blender's Cycles traces, for every point of every wall, floor, beam and thing inside a house, how much light of the sky and of the bright ground outside reaches it through windows, doors, stair holes and broken roofs,
# with up to six bounces from the walls. Only the one byte "light" of these points is changed in public/assets/sites/sites.dat and public/assets/modes/zombies/sites/sites.dat (their shells are the same); no shape moves.
# First: node dump.mjs. Work goes to <work folder>/sites/l_<chunk>.npz (LR_TMP, default the system's temp folder). A house takes 5 to 30 s and under 1 GB.
import sys, os, json, gzip, time, tempfile, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); PUB = os.path.join(HERE, '../../../public/assets'); WORK = os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'sites') + os.sep
FILES = [os.path.join(PUB, 'sites/sites.dat'), os.path.join(PUB, 'modes/zombies/sites/sites.dat')]; SPP = int(os.environ.get('SPP', 320))
def read(p):
    d = gzip.open(p).read(); n = int(np.frombuffer(d[:4], np.uint32)[0]); return json.loads(d[4:4 + n]), bytearray(d[4 + n:])
def mesh(h, B):   # the same steps as put() in src/sites/render.js
    B = np.frombuffer(bytes(B[h['at']:h['at'] + h['nv'] * 21 + h['nt'] * 9]), np.uint8); n = h['nv']; p = 0; acc = lambda a, m: np.cumsum(a.astype(np.int64)) & m
    q = [acc(B[2 * n * k:2 * n * k + n].astype(np.int64) | (B[2 * n * k + n:2 * n * k + 2 * n].astype(np.int64) << 8), 65535) for k in range(3)]; p = 6 * n; N = np.stack([acc(B[p + k * n:p + (k + 1) * n], 255) for k in range(3)], 1).astype(np.uint8).astype(np.int8) / 126.; p += 3 * n + 4 * n
    b = [acc(B[p + k * n:p + (k + 1) * n], 255) for k in range(8)]; at = h['at'] + p + 6 * n; p += 8 * n; m = h['nt'] * 3; c = B[p:p + m].astype(np.int64) | (B[p + m:p + 2 * m].astype(np.int64) << 8) | (B[p + 2 * m:p + 3 * m].astype(np.int64) << 16); F = np.empty(m, np.int64); hi = -1
    for i, v in enumerate(c.tolist()):
        v = hi + 1 - v; F[i] = v; hi = v if v > hi else hi
    return dict(P=np.stack(q, 1) * h['s'] + np.array(h['o']), N=N, L=b[0], AO=b[6], at=at, F=F.reshape(-1, 3))
INV = np.linspace(0, 1, 2049); _t = np.clip((INV - .4) / .5, 0, 1); _t = _t * _t * (3 - 2 * _t); CURVE = INV * INV * (1 - _t) + INV * _t   # stored value w -> light, as in src/sites/material.js: dark places get most of the steps
enc = lambda E: np.interp(np.clip(E, 0, 1), CURVE, INV)
def scene():
    import bpy, addon_utils
    bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.preferences.addon_enable(module='cycles'); s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = SPP; s.cycles.use_adaptive_sampling = False; s.cycles.max_bounces = 7; s.cycles.diffuse_bounces = 6; s.cycles.sample_clamp_indirect = 6; s.render.threads_mode = 'FIXED'; s.render.threads = 2
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; bg = next((n for n in w.node_tree.nodes if n.type == 'BACKGROUND'), None)
    if bg is None: bg = w.node_tree.nodes.new('ShaderNodeBackground'); o = w.node_tree.nodes.new('ShaderNodeOutputWorld'); w.node_tree.links.new(bg.outputs[0], o.inputs[0])
    # above the horizon the sky, below it the sunlit ground (no ground plane: all light from outside then comes from the world, and the portals in the windows find it with little noise)
    t = w.node_tree; g = t.nodes.new('ShaderNodeNewGeometry'); x = t.nodes.new('ShaderNodeSeparateXYZ'); r = t.nodes.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = -.04; r.inputs['From Max'].default_value = .04; r.inputs['To Min'].default_value = -.42; r.inputs['To Max'].default_value = -1.; t.links.new(g.outputs['Incoming'], x.inputs[0]); n = t.nodes.new('ShaderNodeMath'); n.operation = 'MULTIPLY'; n.inputs[1].default_value = -1.; t.links.new(x.outputs[2], n.inputs[0]); t.links.new(n.outputs[0], r.inputs[0]); q = t.nodes.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; q.inputs[1].default_value = -1.; t.links.new(r.outputs[0], q.inputs[0]); t.links.new(q.outputs[0], bg.inputs[1]); bg.inputs[0].default_value = (1, 1, 1, 1)
    w.cycles.sampling_method = 'MANUAL'; w.cycles.sample_map_resolution = 128
    return bpy
def add(bpy, name, P, F, albedo):
    me = bpy.data.meshes.new(name); me.from_pydata(np.stack([P[:, 0], -P[:, 2], P[:, 1]], 1).tolist(), [], F.tolist()); me.update(); o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o)
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; t.nodes.clear(); d = t.nodes.new('ShaderNodeBsdfDiffuse'); d.inputs[0].default_value = (albedo,) * 3 + (1,); u = t.nodes.new('ShaderNodeOutputMaterial'); t.links.new(d.outputs[0], u.inputs[0]); me.materials.append(m); return o
def portals(bpy, c):   # a light portal in every window and door to the outside and every hole in a roof: tells Cycles where to look for the sky
    from mathutils import Vector
    def put(p, d, sx, sy):
        l = bpy.data.lights.new('portal', 'AREA'); l.shape = 'RECTANGLE'; l.size = sx; l.size_y = sy; l.cycles.is_portal = True; o = bpy.data.objects.new('portal', l); o.location = (p[0], -p[2], p[1]); o.rotation_mode = 'QUATERNION'; o.rotation_quaternion = Vector((d[0], -d[2], d[1])).to_track_quat('-Z', 'Z' if abs(d[1]) < .5 else 'Y'); bpy.context.scene.collection.objects.link(o)
    n = 0; IN = {'S': (0, 0, -1), 'N': (0, 0, 1), 'E': (-1, 0, 0), 'W': (1, 0, 0)}
    for p in c['prims']:
        if p['k'] == 'wall' and p.get('side'):
            a, b = np.array(p['a'], float), np.array(p['b'], float); u = (b - a) / (np.linalg.norm(b - a) + 1e-9)
            for q in p['open']:
                if q['y1'] > 20: continue
                m = a + u * q['s']; put((m[0], (q['y0'] + q['y1']) / 2, m[1]), IN[p['side']], q['w'] + .1, q['y1'] - q['y0'] + .1); n += 1
        for h in p.get('holes') or []:
            if p['k'] == 'slab': put((h['x'], p['y1'] + .02, h['z']), (0, -1, 0), 2 * h['rx'] + .2, 2 * h['rz'] + .2); n += 1
        for r in p.get('rects') or []:
            if p['k'] == 'slab': put(((r['x0'] + r['x1']) / 2, p['y1'] + .02, (r['z0'] + r['z1']) / 2), (0, -1, 0), r['x1'] - r['x0'], r['z1'] - r['z0']); n += 1
    return n
def even(P, N, E):   # points inside a beam or a wall see nothing: they take the light of their neighbours; the rest of the noise goes with a small average over points that look the same way
    from scipy.spatial import cKDTree
    ok = E > .0015; K = cKDTree(P[ok]); PO, NO, EO = P[ok], N[ok], E[ok]; d, i = K.query(P, 14, distance_upper_bound=.55); i2 = np.minimum(i, len(PO) - 1); w = np.where(i < len(PO), np.exp(-(np.minimum(d, 9) / .16) ** 2) * np.maximum((N[:, None] * NO[i2]).sum(2), 0) ** 6, 0); s = w.sum(1); r = np.where(s > 1e-4, (w * np.sqrt(EO[i2])).sum(1) / np.maximum(s, 1e-9), 0) ** 2
    lost = (s <= 1e-4) & ~ok; d1, j = K.query(P[lost], 1); r[lost] = EO[np.minimum(j, len(PO) - 1)] * .8; keep = (s <= 1e-4) & ok; r[keep] = E[keep]; return r
def probe(bpy, P, N):   # a speck of a triangle a little in front of every point, seen by no ray; Cycles writes the light on it into its corners
    N = N / (np.linalg.norm(N, axis=1, keepdims=True) + 1e-9); O = P + N * .035; a = np.where(np.abs(N[:, 1:2]) > .9, [[1., 0, 0]], [[0., 1, 0]]); U = np.cross(a, N); U /= np.linalg.norm(U, axis=1, keepdims=True); V = np.cross(N, U); r = .002
    T = np.stack([O + U * r, O + (-.5 * U + .866 * V) * r, O + (-.5 * U - .866 * V) * r], 1).reshape(-1, 3); o = add(bpy, 'probe', T, np.arange(len(T)).reshape(-1, 3), 1.)
    for k in ('camera', 'diffuse', 'glossy', 'transmission', 'volume_scatter', 'shadow'): setattr(o, 'visible_' + k, False)
    c = o.data.color_attributes.new('l', 'FLOAT_COLOR', 'POINT'); o.data.color_attributes.active_color = c
    for q in bpy.context.selected_objects: q.select_set(False)
    o.select_set(True); bpy.context.view_layer.objects.active = o; bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, target='VERTEX_COLORS', margin=0)
    x = np.empty(len(T) * 4, np.float32); o.data.color_attributes['l'].data.foreach_get('color', x); bpy.data.objects.remove(o); return x.reshape(-1, 3, 4)[:, :, :3].mean((1, 2))
def bake(c, H, B):
    t0 = time.time(); ms = [mesh(h, B) for h in H['shells'][c['id']]]; bpy = scene(); a = ms[0]
    for k, alb in ((True, .56), (False, .44)):
        f = a['F'][((a['L'][a['F'][:, 0]] & 16) > 0) == k]
        if len(f): add(bpy, 'shell' + str(k), a['P'], f, alb)
    np_ = portals(bpy, c)
    out = {}; box = c['interiors']; m = [.34, .30, .34]
    ins = lambda P: np.any([np.all((P >= np.array(b[:3]) - m) & (P <= np.array(b[3:]) + m), 1) for b in box], 0) if box else np.zeros(len(P), bool)
    for l, q in enumerate(ms):
        k = np.where(ins(q['P'] + q['N'] * .05))[0]
        if len(k): out[f'k{l}'] = k; e = probe(bpy, q['P'][k], q['N'][k]); raw = e if not l else raw; out[f'e{l}'] = even(q['P'][k], q['N'][k], e)
    L = H['chunks'].get(c['id'], []); p = []; up = np.array([[0, 1., 0], [.9, .3, 0], [-.9, .3, 0], [0, .3, .9], [0, .3, -.9]])
    for i, it in enumerate(L):   # things: light at the foot and at the top, from five sides
        h = H['props'].get(it[0]); 
        if not h or not ins(np.array([[it[1], it[2] + .3, it[3]]]))[0]: continue
        n = h[0]; top = max(.3, n['o'][1] + 0.0 + float(mesh(n, B)['P'][:, 1].max() if n['nv'] else .5) * it[5]); p.append((i, it[1], it[2], it[3], min(top, 2.2)))
    if p: Q = np.array([[x, y + f, z] for _, x, y, z, h in p for f in (.10, h + .05)]); PP = np.repeat(Q, 5, 0); NN = np.tile(up, (len(Q), 1)); out['pi'] = np.array([x[0] for x in p]); out['pe'] = probe(bpy, PP, NN).reshape(-1, 2, 5).mean(2)
    np.savez_compressed(WORK + f'l_{c["id"]}.npz', **out); e = out.get('e0', np.zeros(1)); print(c['id'], 'points', [len(out.get(f'k{l}', [])) for l in range(3)], 'things', len(p), 'portals', np_, 'noise', noise(ms[0], out, raw) if 'k0' in out else '', 'light 5 25 50 75 95 %', np.percentile(e, [5, 25, 50, 75, 95]).round(3), round(time.time() - t0, 1), 's', flush=True)
def noise(q, out, raw):   # how far a point is from its nearest neighbour that looks the same way, in the value that is stored
    from scipy.spatial import cKDTree
    k = out['k0']; P, N = q['P'][k], q['N'][k]; d, i = cKDTree(P).query(P, 3); f = lambda e: float(np.median(np.abs(enc(e)[i[:, 1]] - enc(e))[(N * N[i[:, 1]]).sum(1) > .9])); return round(f(raw), 3), round(f(out['e0']), 3)
def contact(c, H, B, size, P):   # what the trace leaves out: things on the floor and along the walls darken what they stand on, and so do the edges where walls, floor and ceiling meet
    k = np.ones(len(P))
    for it in H['chunks'].get(c['id'], []):
        if it[0] not in H['props'] or it[0].startswith(FLAT): continue
        if it[0] not in size: q = mesh(H['props'][it[0]][0], B)['P']; size[it[0]] = (q.min(0), q.max(0))
        lo, hi = size[it[0]]; s = it[5]; d = P - np.array(it[1:4]); C, S = np.cos(it[4]), np.sin(it[4]); x, z = d[:, 0] * C - d[:, 2] * S, d[:, 0] * S + d[:, 2] * C
        if (hi - lo).max() * s > 4: continue
        g = [np.maximum(np.maximum(lo[a] * s - v, v - hi[a] * s), 0) for a, v in ((0, x), (1, d[:, 1]), (2, z))]; k *= 1 - .52 * np.exp(-np.sqrt(g[0] ** 2 + g[1] ** 2 + g[2] ** 2) / .16)
    e = np.ones(len(P))
    for b in c['interiors']:
        lo, hi = np.array(b[:3], float), np.array(b[3:], float); lo[1] += .12; g = np.sort(np.minimum(np.abs(P - lo), np.abs(P - hi)), 1)[:, 1]; near = np.all((P > lo - .5) & (P < hi + .5), 1); e = np.where(near, 1 - .38 * np.exp(-g / .22), e)   # second nearest face: 0 in an edge, large in the middle of a wall
    return k * e
FLAT = ('rug', 'wallRug', 'poster', 'bunting', 'cable', 'sign', 'laundry', 'curtain', 'lantern', 'bulb', 'awning', 'mat', 'drip', 'frame', 'shutter', 'door_', 'palm', 'frond', 'pole', 'coats', 'scarves', 'straw')   # hang free, or lie flat
def write():
    plan = {c['id']: c for c in json.load(open(WORK + 'plan.json'))}
    for f in FILES:
        H, B = read(f); n = 0; size = {}
        for id, S in H['shells'].items():
            p = WORK + f'l_{id}.npz'
            if not os.path.exists(p): continue
            z = np.load(p)
            for l, h in enumerate(S):
                if f'k{l}' not in z: continue
                a = mesh(h, B); w = a['AO'] / 255.; K = z[f'k{l}']; w[K] = enc(z[f'e{l}'] * contact(plan[id], H, B, size, a['P'][K])); q = np.round(np.clip(w, 0, 1) * 63).astype(np.int64) * 4 + (w > .995) * 3; B[a['at']:a['at'] + h['nv']] = (np.diff(q, prepend=0) & 255).astype(np.uint8).tobytes(); n += len(z[f'k{l}'])
            if 'pi' in z:
                for i, e in zip(z['pi'], z['pe']): H['chunks'][id][int(i)][6:8] = [round(float(x), 3) for x in enc(e)]
        j = json.dumps(H, separators=(',', ':')).encode(); j += b' ' * ((-len(j)) % 4); d = gzip.compress(np.uint32(len(j)).tobytes() + j + bytes(B), 9); open(f, 'wb').write(d); print(os.path.relpath(f, PUB), n, 'points,', len(d) // 1024, 'KB')
if __name__ == '__main__':
    a = sys.argv[1:]
    if a == ['write']: write()
    else:
        H, B = read(FILES[0]); plan = [c for c in json.load(open(WORK + 'plan.json')) if c['interiors'] and c['id'] in H['shells']]
        if a == ['list']: print(' '.join(c['id'] for c in plan))
        else:
            for c in plan:
                if not a or c['id'] in a: bake(c, H, B)
