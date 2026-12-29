"""Minimal GLB writer with quantised attributes. (KHR_mesh_quantization, read by three's GLTFLoader.)"""
import numpy as np, json, struct
class Glb:
    def __init__(s):
        s.bin = bytearray(); s.g = dict(asset=dict(version='2.0', generator='longshot'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scenes=[dict(nodes=[])], scene=0, nodes=[], meshes=[], accessors=[], bufferViews=[], materials=[])
    def acc(s, a, typ, norm=False, target=None, mm=False, stride=None):
        ct = {np.dtype('int8'): 5120, np.dtype('uint8'): 5121, np.dtype('int16'): 5122, np.dtype('uint16'): 5123, np.dtype('uint32'): 5125, np.dtype('float32'): 5126}[a.dtype]
        n = len(a); raw = a
        if a.ndim == 2 and (a.shape[1] * a.itemsize) % 4: raw = np.concatenate([a, np.zeros((n, (4 - a.shape[1] * a.itemsize % 4) // a.itemsize), a.dtype)], 1)
        while len(s.bin) % 4: s.bin.append(0)
        bv = dict(buffer=0, byteOffset=len(s.bin), byteLength=raw.nbytes)
        if target: bv['target'] = target
        if raw.ndim == 2 and target == 34962: bv['byteStride'] = raw.shape[1] * raw.itemsize
        s.bin += np.ascontiguousarray(raw).tobytes(); s.g['bufferViews'].append(bv)
        ac = dict(bufferView=len(s.g['bufferViews']) - 1, componentType=ct, count=n if a.ndim == 2 else a.size, type=typ)
        if norm: ac['normalized'] = True
        if mm: ac['min'] = [int(x) if a.dtype.kind in 'iu' else float(x) for x in a.min(0)]; ac['max'] = [int(x) if a.dtype.kind in 'iu' else float(x) for x in a.max(0)]
        s.g['accessors'].append(ac); return len(s.g['accessors']) - 1
    def mat(s, name, color=(.5, .5, .5, 1), metal=0., rough=.8, double=False):
        s.g['materials'].append(dict(name=name, doubleSided=double, pbrMetallicRoughness=dict(baseColorFactor=list(color), metallicFactor=metal, roughnessFactor=rough))); return len(s.g['materials']) - 1
    def node(s, name, parent=None, t=None, r=None, mesh=None, extras=None, scale=None):
        n = dict(name=name)
        if t is not None: n['translation'] = [float(x) for x in t]
        if r is not None: n['rotation'] = [float(x) for x in r]
        if scale is not None: n['scale'] = [float(x) for x in scale]
        if mesh is not None: n['mesh'] = mesh
        if extras: n['extras'] = extras
        s.g['nodes'].append(n); i = len(s.g['nodes']) - 1
        (s.g['nodes'][parent].setdefault('children', []) if parent is not None else s.g['scenes'][0]['nodes']).append(i); return i
    def mesh(s, name, V, N, F, mat=0, uv=None, joints=None, weights=None, attrs=None, qpos=True):
        """returns (meshIndex, translation, scale) - put t/scale on the node if qpos"""
        V = np.asarray(V, np.float32); at = {}
        if qpos: lo, hi = V.min(0), V.max(0); c = (lo + hi) / 2; sc = float((hi - lo).max() / 2 * 1.0001 + 1e-9); q = np.round((V - c) / sc * 32767).astype(np.int16); at['POSITION'] = s.acc(q, 'VEC3', True, 34962, True)
        else: c, sc = np.zeros(3), 1.; at['POSITION'] = s.acc(V, 'VEC3', False, 34962, True)
        at['NORMAL'] = s.acc(np.round(np.clip(N, -1, 1) * 127).astype(np.int8), 'VEC3', True, 34962)
        if uv is not None: at['TEXCOORD_0'] = s.acc(np.round(np.clip(uv, 0, 1) * 65535).astype(np.uint16), 'VEC2', True, 34962)
        if joints is not None: at['JOINTS_0'] = s.acc(joints.astype(np.uint8), 'VEC4', False, 34962); at['WEIGHTS_0'] = s.acc(weights.astype(np.uint8), 'VEC4', True, 34962)
        for k, a in (attrs or {}).items(): at[k] = s.acc(a, {2: 'VEC2', 3: 'VEC3', 4: 'VEC4'}[a.shape[1]], a.dtype.kind != 'f', 34962)
        F = np.asarray(F).reshape(-1); F = F.astype(np.uint16 if len(V) < 65536 else np.uint32)
        s.g['meshes'].append(dict(name=name, primitives=[dict(attributes=at, indices=s.acc(F, 'SCALAR', target=34963), material=mat)])); return len(s.g['meshes']) - 1, c, sc
    def save(s, path):
        while len(s.bin) % 4: s.bin.append(0)
        s.g['buffers'] = [dict(byteLength=len(s.bin))]
        if not s.g['materials']: s.mat('m')
        j = json.dumps(s.g, separators=(',', ':')).encode(); j += b' ' * (-len(j) % 4)
        with open(path, 'wb') as f: f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(s.bin))); f.write(struct.pack('<II', len(j), 0x4E4F534A)); f.write(j); f.write(struct.pack('<II', len(s.bin), 0x004E4942)); f.write(s.bin)
        return 28 + len(j) + len(s.bin)
def weld_order(V, F):
    """reorder for vertex cache is left to the driver; drop unused verts"""
    u, inv = np.unique(F, return_inverse=True); return u, inv.reshape(F.shape)
