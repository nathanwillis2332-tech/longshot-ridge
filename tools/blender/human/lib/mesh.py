import numpy as np, scipy.sparse as sp, bpy
from .rt import vnormals
def adjacency(n, F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); A = sp.coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)).tocsr(); A = A + A.T; A.data[:] = 1; return A
def edges(F): e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); return np.unique(e, axis=0)
def smooth(V, F, it=5, lam=.5, mu=None, mask=None, A=None):
    A = adjacency(len(V), F) if A is None else A; D = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)); W = D @ A; V = V.copy(); m = 1. if mask is None else mask[:, None]
    for i in range(it):
        V = V + lam * m * (W @ V - V)
        if mu: V = V + mu * m * (W @ V - V)
    return V
def smooth_attr(X, F, n, it=3, lam=.5, A=None):
    A = adjacency(n, F) if A is None else A; W = sp.diags(1 / np.maximum(np.asarray(A.sum(1)).ravel(), 1)) @ A
    for _ in range(it): X = X + lam * (W @ X - X)
    return X
def compact(V, F, *attrs):
    u, iv = np.unique(F, return_inverse=True); return (V[u], iv.reshape(F.shape), *[a[u] for a in attrs])
def weld(V, F, eps=1e-6, *attrs):
    k = np.round(V / eps).astype(np.int64); _, fi, iv = np.unique(k, axis=0, return_index=True, return_inverse=True); iv = iv.reshape(-1); F = iv[F]; ok = (F[:, 0] != F[:, 1]) & (F[:, 1] != F[:, 2]) & (F[:, 0] != F[:, 2]); return (V[fi], F[ok], *[a[fi] for a in attrs])
def largest(V, F, keep=1, *attrs):
    from scipy.sparse.csgraph import connected_components
    n, l = connected_components(adjacency(len(V), F)); c = np.bincount(l); k = np.argsort(-c)[:keep]; f = np.isin(l[F[:, 0]], k); return compact(V, F[f], *attrs)
def to_obj(V, F, name='m'):
    me = bpy.data.meshes.new(name); me.vertices.add(len(V)); me.vertices.foreach_set('co', np.asarray(V, np.float32).ravel()); me.loops.add(len(F) * 3); me.loops.foreach_set('vertex_index', np.asarray(F, np.int32).ravel()); me.polygons.add(len(F)); me.polygons.foreach_set('loop_start', np.arange(0, len(F) * 3, 3, dtype=np.int32)); me.update(calc_edges=True); o = bpy.data.objects.new(name, me); bpy.context.collection.objects.link(o); return o
def from_obj(o):
    dg = bpy.context.evaluated_depsgraph_get(); e = o.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles(); V = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', V); F = np.empty(len(me.loop_triangles) * 3, np.int32); me.loop_triangles.foreach_get('vertices', F); e.to_mesh_clear(); return V.reshape(-1, 3).astype(float), F.reshape(-1, 3)
def drop(o): me = o.data; bpy.data.objects.remove(o); bpy.data.meshes.remove(me)
def decimate(V, F, target, weight=None, sym=False):
    """quadric collapse; weight 0..1 per vertex = keep detail"""
    if len(F) <= target: return V, F
    o = to_obj(V, F); m = o.modifiers.new('d', 'DECIMATE'); m.ratio = target / len(F); m.use_symmetry = sym
    if weight is not None:
        g = o.vertex_groups.new(name='w'); q = np.round(np.clip(weight, 0, 1) * 20).astype(int)
        for i in range(21):
            ix = np.nonzero(q == i)[0]
            if len(ix): g.add(ix.tolist(), i / 20, 'REPLACE')
        m.vertex_group = 'w'; m.invert_vertex_group = True; m.vertex_group_factor = 1.
    bpy.context.view_layer.update(); r = from_obj(o); drop(o); return r
def boundary(F):
    e = np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]); s = np.sort(e, 1); u, iv, c = np.unique(s, axis=0, return_inverse=True, return_counts=True); return e[c[iv.reshape(-1)] == 1]
def area(V, F): t = V[F]; return .5 * np.linalg.norm(np.cross(t[:, 1] - t[:, 0], t[:, 2] - t[:, 0]), axis=1)
def unwrap(V, F, chart, margin=.004, stretch=True, scale=None):
    """seams wherever chart ids differ; returns per-corner uv in chart-area-consistent units (not packed)"""
    o = to_obj(V, F); me = o.data; bpy.context.view_layer.objects.active = o; o.select_set(True)
    ek = np.empty(len(me.edges) * 2, np.int32); me.edges.foreach_get('vertices', ek); ek = np.sort(ek.reshape(-1, 2), 1); n = len(V)
    e = np.sort(np.concatenate([F[:, [0, 1]], F[:, [1, 2]], F[:, [2, 0]]]), 1); k = e[:, 0].astype(np.int64) * n + e[:, 1]; c = np.tile(chart, 3); od = np.lexsort((c, k)); ks, cs = k[od], c[od]; diff = (ks[1:] == ks[:-1]) & (cs[1:] != cs[:-1]); sk = np.unique(ks[1:][diff])
    seam = np.isin(ek[:, 0].astype(np.int64) * n + ek[:, 1], sk); me.edges.foreach_set('use_seam', seam); me.uv_layers.new(name='uv')
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.select_all(action='SELECT') if False else None
    bpy.ops.uv.unwrap(method='MINIMUM_STRETCH' if stretch else 'ANGLE_BASED', margin=0.001, **(dict(iterations=60) if stretch else {})); bpy.ops.uv.average_islands_scale(); bpy.ops.object.mode_set(mode='OBJECT')
    uv = np.empty(len(me.loops) * 2, np.float32); me.uv_layers[0].data.foreach_get('uv', uv); lv = np.empty(len(me.loops), np.int32); me.loops.foreach_get('vertex_index', lv); assert (lv.reshape(-1, 3) == F).all(); drop(o); return uv.reshape(-1, 3, 2).astype(float)
