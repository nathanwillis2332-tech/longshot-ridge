"""build.py in.glb camel|donkey : one generated animal (nose along +Z, feet down) -> rigged, three detail levels, colour texture.
Writes public/assets/animals/<name>.glb + <name>_c.webp. Joints are read off the side view (f = forward, u = up, model units) and pulled to the middle of the limb."""
import sys, os, json, struct, subprocess, math, io, tempfile; import numpy as np; import bpy
from PIL import Image; from scipy.spatial import cKDTree
src, name = sys.argv[1:3]; HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = HERE + '/../../../public/assets/animals/'; os.makedirs(ROOT, exist_ok=True)
px = lambda x, y: ((1050 - x) / 583.33, (300 - y) / 583.33)
S = {
 'camel': dict(scale=2.72, tex=2048, F=[(1000,245),(1022,308),(1027,420),(1024,497),(996,524)], H=[(1258,205),(1236,322),(1284,405),(1244,498),(1216,524)], N=[(972,222),(906,228),(864,172),(850,112),(764,135)], T=[(1284,182),(1312,250),(1335,345)], ear=(862,90), eartip=(868,82), saddle=(1125,130), body=(1115,220)),
 'donkey': dict(scale=1.80, tex=2048, F=[(982,262),(1004,335),(996,440),(996,508),(978,543)], H=[(1262,215),(1238,325),(1292,418),(1264,510),(1240,543)], N=[(968,215),(915,175),(868,135),(785,275)], T=[(1300,185),(1326,290),(1338,400)], ear=(852,105), eartip=(842,55), saddle=(1085,150), body=(1110,240)),
}[name]
bpy.ops.wm.read_factory_settings(use_empty=True); bpy.ops.import_scene.gltf(filepath=src); ob = [o for o in bpy.data.objects if o.type == 'MESH'][0]; me = ob.data; me.calc_loop_triangles()
co = np.array([ob.matrix_world @ v.co for v in me.vertices]); uvl = me.uv_layers[0].data; F = np.array([t.vertices[:] for t in me.loop_triangles]); L = np.array([t.loops[:] for t in me.loop_triangles]); uv = np.array([d.uv[:] for d in uvl]); ln = np.array([l.normal[:] for l in me.loops]) if hasattr(me.loops[0], 'normal') else None
# blender (x, -forward, up) -> game (x, up, forward); one vertex per (vertex, uv)
key = np.concatenate([F.reshape(-1, 1), np.round(uv[L.reshape(-1)] * 65535).astype(int)], 1); u_, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); inv = inv.reshape(-1); vi = u_[:, 0]
g = lambda a: np.stack([a[:, 0], a[:, 2], -a[:, 1]], 1); V = g(co)[vi]; N = g(np.array([v.normal[:] for v in me.vertices]))[vi]; U = uv[L.reshape(-1)[first]].copy(); U[:, 1] = 1 - U[:, 1]; I = inv.reshape(-1, 3); base = V[:, 1].min(); W0 = g(co)
print('verts', len(V), 'tris', len(I))
def mid(f, u, side, rf=.055, ru=.014, lat=None):
    m = (np.abs(W0[:, 1] - u) < ru) & (np.abs(W0[:, 2] - f) < rf) & (W0[:, 0] * side > .015); q = W0[m]
    return np.array([(q[:, 0].min() + q[:, 0].max()) / 2, u, (q[:, 2].min() + q[:, 2].max()) / 2]) if len(q) > 5 else np.array([side * .09, u, f])
J = {}; par = {}
def j(n, p, pa): J[n] = np.array(p, float); par[n] = pa
bf, bu = px(*S['body']); j('body', (0, bu, bf), None)
for s, sg in (('L', 1), ('R', -1)):   # +x is the animal's left when it looks along +z
    for k, set_, nm in (('f', S['F'], ['Up', 'Fore', 'Can', 'Foot']), ('h', S['H'], ['Up', 'Fore', 'Can', 'Foot'])):
        P = [px(*q) for q in set_]; low = [mid(P[i][0], P[i][1], sg) for i in (2, 3)]; top = [np.array([sg * abs(low[0][0]) * .92, P[i][1], P[i][0] + (low[0][2] - P[2][0]) * (.35 if i == 0 else .7)]) for i in (0, 1)]; toe = np.array([low[1][0], base + .012, low[1][2] + P[4][0] - P[3][0]])
        pa = 'body'
        for n, p in zip(nm, [top[0], top[1], low[0], low[1]]): j(k + n + s, p, pa); pa = k + n + s
        j(k + 'Toe' + s, toe, pa)
nk = [px(*q) for q in S['N']]; pa = 'body'
def midAll(f, u, r=.035):
    m = (np.abs(W0[:, 1] - u) < r) & (np.abs(W0[:, 2] - f) < r); q = W0[m]; return float((q[:, 0].min() + q[:, 0].max()) / 2) if len(q) else 0
for i, (f, u) in enumerate(nk): n = 'nose' if i == len(nk) - 1 else 'head' if i == len(nk) - 2 else f'neck{i+1}'; j(n, (0 if i == 0 else midAll(f, u), u, f), pa); pa = n
tl = [px(*q) for q in S['T']]; pa = 'body'
for i, (f, u) in enumerate(tl): n = ['tail1', 'tail2', 'tailEnd'][i]; j(n, (0, u, f), pa); pa = n
# ears: the highest points left and right of the skull
hm = (W0[:, 2] > px(S['N'][-2][0] + 45, 0)[0]) & (W0[:, 1] > px(0, S['ear'][1] + (12 if name == 'camel' else 0))[1]); H = W0[hm]; hx = J['head'][0] if name == 'camel' else (H[:, 0].min() + H[:, 0].max()) / 2
for s, sg in (('L', 1), ('R', -1)):
    q = H[(H[:, 0] - hx) * sg > (.028 if name == 'camel' else .012)]; tip = q[np.argmax(q[:, 1] + (q[:, 0] - hx) * sg * (.8 if name == 'camel' else .1))]; rt = q[q[:, 1] < q[:, 1].min() + .02].mean(0); j('ear' + s, rt, 'head'); j('earTip' + s, tip, 'ear' + s)
print({k: np.round(v, 3).tolist() for k, v in J.items()})
ends = ['nose', 'tailEnd', 'earTipL', 'earTipR', 'fToeL', 'fToeR', 'hToeL', 'hToeR']; bones = [n for n in J if n not in ends]
kids = {n: [m for m in J if par[m] == n] for n in J}
# --- weights: bone heat on a closed stand-in, carried over to the real mesh
B = lambda p: (p[0], -p[2], p[1]); vm = bpy.data.meshes.new('p'); vm.from_pydata([B(p) for p in W0], [], F.tolist()); po = bpy.data.objects.new('p', vm); bpy.context.collection.objects.link(po)
bpy.context.view_layer.objects.active = po; po.select_set(True); md = po.modifiers.new('r', 'REMESH'); md.mode = 'VOXEL'; md.voxel_size = .0075; bpy.ops.object.modifier_apply(modifier='r'); print('stand-in', len(po.data.vertices))
arm = bpy.data.armatures.new('a'); ao = bpy.data.objects.new('a', arm); bpy.context.collection.objects.link(ao); bpy.context.view_layer.objects.active = ao; bpy.ops.object.mode_set(mode='EDIT'); eb = {}
def tail(n):
    if n == 'body': return J['body'] + [0, 0, .12]
    c = kids[n]; return J[c[0]]
for n in bones: b = arm.edit_bones.new(n); b.head = B(J[n]); b.tail = B(tail(n)); eb[n] = b
for n in bones:
    if par[n]: eb[n].parent = eb[par[n]]
# the trunk needs volume: extra bones that count as body
ex = []; yb = J['body'][1]; zs = np.linspace(J['hUpL'][2] + .0, J['fUpL'][2] - .0, 5)
for i in range(4):
    for x, y in ((0, yb + .06), (.075, yb - .03), (-.075, yb - .03), (0, yb - .09)): b = arm.edit_bones.new(f'x{len(ex)}'); b.head = B((x, y, zs[i])); b.tail = B((x, y, zs[i + 1])); b.parent = eb['body']; ex.append(b.name)
bpy.ops.object.mode_set(mode='OBJECT'); bpy.ops.object.select_all(action='DESELECT'); po.select_set(True); ao.select_set(True); bpy.context.view_layer.objects.active = ao; print(bpy.ops.object.parent_set(type='ARMATURE_AUTO'))
gi = {gr.index: gr.name for gr in po.vertex_groups}; nb = len(bones); PW = np.zeros((len(po.data.vertices), nb)); PP = np.zeros((len(po.data.vertices), 3))
for v in po.data.vertices:
    PP[v.index] = (v.co[0], v.co[2], -v.co[1])
    for e in v.groups: n = gi[e.group]; PW[v.index, bones.index(n) if n in bones else 0] += e.weight
print('without weights', int((PW.sum(1) < 1e-4).sum())); ok = PW.sum(1) > 1e-4; PP, PW = PP[ok], PW[ok]; PW /= PW.sum(1, keepdims=True)
d, ix = cKDTree(PP).query(V, k=8); w = 1 / (d + .002) ** 2; w /= w.sum(1, keepdims=True); SW = (PW[ix] * w[..., None]).sum(1)
# what is strapped on does not bend: blanket and saddle belong to the body
img = bpy.data.images[0]; im = Image.open(io.BytesIO(bytes(img.packed_file.data))).convert('RGB')
sz0, sz1 = ((px(1250, 0)[0], px(1002, 0)[0]) if name == 'camel' else (px(1192, 0)[0], px(994, 0)[0])); su = px(0, 235 if name == 'camel' else 272)[1]; r2 = (V[:, 2] > sz0) & (V[:, 2] < sz1) & (V[:, 1] > su); bi = bones.index('body'); k = np.clip(np.minimum((V[:, 1] - su) / .02 + 1, 1), 0, 1) * r2; SW = SW * (1 - k[:, None]); SW[:, bi] += k
o4 = np.argsort(-SW, 1)[:, :4]; w4 = np.take_along_axis(SW, o4, 1); w4[w4 < .02] = 0; w4 /= w4.sum(1, keepdims=True)
sc = S['scale']; off = np.array([0, -base, 0]); V = (V + off) * sc; T = {n: (J[n] + off) * sc for n in J}; print('height', V[:, 1].max(), 'length', V[:, 2].max() - V[:, 2].min())
# --- detail levels: index lists over the same vertices
tmp = os.path.join(os.environ.get('LR_TMP') or tempfile.gettempdir(), 'an'); os.makedirs(tmp, exist_ok=True); lock = np.zeros(len(V), np.uint8); open(tmp + '/s.in', 'wb').write((V / sc).astype('<f4').tobytes() + np.concatenate([N, U], 1).astype('<f4').tobytes() + I.astype('<u4').tobytes()); ts = [24000, 7000, 2200]
subprocess.check_call(['node', HERE + '/lods.mjs', tmp + '/s.in', tmp + '/s.out', str(len(V)), str(I.size), *map(str, ts)]); b = open(tmp + '/s.out', 'rb').read(); cn = np.frombuffer(b, '<u4', 3); o = 12; LI = []
for c in cn: LI.append(np.frombuffer(b, '<u4', c, o).astype(int)); o += int(c) * 4
used, _ = np.unique(np.concatenate(LI), return_index=True); mp = np.full(len(V), -1); mp[used] = np.arange(len(used)); print('used', len(used))
im.resize((S['tex'],) * 2, Image.LANCZOS).save(ROOT + name + '_c.webp', quality=88, method=6)
bin_ = bytearray(); views = []; acc = []
def add(a, ct, ty, norm=False, mm=False, tgt=34962):
    while len(bin_) % 4: bin_.append(0)
    raw = a.tobytes(); v = {'buffer': 0, 'byteOffset': len(bin_), 'byteLength': len(raw)}
    if tgt: v['target'] = tgt
    if tgt == 34962: v['byteStride'] = a.strides[0]
    views.append(v); bin_.extend(raw); q = {'bufferView': len(views) - 1, 'componentType': ct, 'count': len(a), 'type': ty}
    if norm: q['normalized'] = True
    if mm: q['min'] = [float(x) for x in a.min(0)]; q['max'] = [float(x) for x in a.max(0)]
    acc.append(q); return len(acc) - 1
n4 = np.zeros((len(used), 4), np.int8); n4[:, :3] = np.round(N[used] * 127); wq = np.round(w4[used] * 255).astype(int); wq[:, 0] += 255 - wq.sum(1)
A = {'POSITION': add(V[used].astype('<f4'), 5126, 'VEC3', mm=True), 'NORMAL': add(n4, 5120, 'VEC3', True), 'TEXCOORD_0': add(np.clip(np.round(U[used] * 65535), 0, 65535).astype('<u2'), 5123, 'VEC2', True), 'JOINTS_0': add(o4[used].astype(np.uint8), 5121, 'VEC4'), 'WEIGHTS_0': add(wq.astype(np.uint8), 5121, 'VEC4', True)}
meshes = [{'name': f'lod{l}', 'primitives': [{'attributes': A, 'indices': add(mp[ix].astype('<u2'), 5123, 'SCALAR', tgt=34963)}]} for l, ix in enumerate(LI)]; assert len(used) < 65536
nodes = [{'name': 'lod%d' % l, 'mesh': l} for l in range(3)]
info = {'bones': [{'n': n, 'p': par[n], 'at': [round(float(x), 4) for x in T[n]]} for n in bones], 'ends': {n: [round(float(x), 4) for x in T[n]] for n in ends}, 'saddle': [0, round((px(*S['saddle'])[1] - base) * sc, 4), round(px(*S['saddle'])[0] * sc, 4)]}
jn = {'asset': {'version': '2.0'}, 'scene': 0, 'scenes': [{'nodes': [0, 1, 2]}], 'nodes': nodes, 'meshes': meshes, 'accessors': acc, 'bufferViews': views, 'buffers': [{'byteLength': 0}]}
while len(bin_) % 4: bin_.append(0)
jn['buffers'][0]['byteLength'] = len(bin_); js = json.dumps(jn, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
open(ROOT + name + '.glb', 'wb').write(struct.pack('<4sII', b'glTF', 2, 28 + len(js) + len(bin_)) + struct.pack('<I4s', len(js), b'JSON') + js + struct.pack('<I4s', len(bin_), b'BIN\0') + bytes(bin_)); json.dump(info, open(ROOT + name + '.json', 'w'), separators=(',', ':'), default=float)
for e in ('.glb', '_c.webp', '.json'): print(name + e, os.path.getsize(ROOT + name + e) // 1024, 'KB')
