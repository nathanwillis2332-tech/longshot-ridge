// node tools/blender/trucks/pack.mjs   (dev tool; needs `npm i meshoptimizer @gltf-transform/core @gltf-transform/extensions` in /tmp/trk)
import { createRequire } from 'node:module'; import fs from 'node:fs'; import path from 'node:path'; import { pathToFileURL } from 'node:url';
const req = createRequire('/tmp/trk/package.json'); const imp = (m) => import(pathToFileURL(req.resolve(m)).href);
const { MeshoptSimplifier: S, MeshoptEncoder: E } = await imp('meshoptimizer'); const { Document, NodeIO, Accessor } = await imp('@gltf-transform/core'); const { EXTMeshoptCompression, KHRMeshQuantization } = await imp('@gltf-transform/extensions');
await S.ready; await E.ready; const RAW = '/tmp/trk/raw', OUT = path.resolve(import.meta.dirname, '../../../public/assets/trucks'); const names = ['scout', 'mule', 'ochre', 'pearl', 'brick'].filter((n) => fs.existsSync(`${RAW}/${n}.json`)); const TARGET = [84000, 19000, 3900], ERR = [0.0035, 0.018, 0.10];
const rd = (f, T) => { const b = fs.readFileSync(f); return new T(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)); };
function load(n) { return { P: rd(`${RAW}/${n}.P`, Float32Array), N: rd(`${RAW}/${n}.N`, Float32Array), U: rd(`${RAW}/${n}.U`, Float32Array), J: rd(`${RAW}/${n}.J`, Uint8Array), W: rd(`${RAW}/${n}.W`, Float32Array), I: rd(`${RAW}/${n}.I`, Uint8Array), F: rd(`${RAW}/${n}.F`, Uint32Array) }; }
function simplify(m, target, err) {
  const n = m.P.length / 3; if (m.F.length / 3 <= target) return m.F; const at = new Float32Array(n * 5); for (let i = 0; i < n; i++) { at.set(m.N.subarray(i * 3, i * 3 + 3), i * 5); at[i * 5 + 3] = m.U[i * 2] * 4; at[i * 5 + 4] = m.U[i * 2 + 1] * 4; }
  // per bone, so that moving parts keep their share
  const groups = new Map(); for (let t = 0; t < m.F.length; t += 3) { const b = m.J[m.F[t] * 2]; let g = groups.get(b); if (!g) groups.set(b, (g = [])); g.push(m.F[t], m.F[t + 1], m.F[t + 2]); }
  const run = (e) => { const out = []; for (const g of groups.values()) { const [r] = S.simplifyWithAttributes(new Uint32Array(g), m.P, 3, at, 5, [0.35, 0.35, 0.35, 0.15, 0.15], null, 0, e, ['ErrorAbsolute', 'Prune']); for (const i of r) out.push(i); } return out; };
  let lo = 0.0002, hi = err * 4, best = null; for (let k = 0; k < 9; k++) { const e = Math.sqrt(lo * hi), r = run(e); if (r.length / 3 > target) lo = e; else { best = r; hi = e; } m.err = hi; } return new Uint32Array(best || run(hi));
}
function compact(m, F) { const n = m.P.length / 3, map = new Int32Array(n).fill(-1); const [remap, uniq] = E.reorderMesh(new Uint32Array(F), true, true); const out = { F: new Uint32Array(F.length) }; const T = { P: 3, N: 3, U: 2, J: 2, W: 2, I: 4 };
  // reorderMesh returns indices already remapped in place of a copy: rebuild by hand
  const idx = new Uint32Array(F); let c = 0; for (let i = 0; i < idx.length; i++) { const v = idx[i]; if (map[v] < 0) map[v] = c++; out.F[i] = map[v]; } for (const k in T) { const A = new m[k].constructor(c * T[k]); for (let i = 0; i < n; i++) if (map[i] >= 0) for (let q = 0; q < T[k]; q++) A[map[i] * T[k] + q] = m[k][i * T[k] + q]; out[k] = A; } out.n = c; return out; }
const all = {}; let total = 0;
for (const n of names) {
  const meta = JSON.parse(fs.readFileSync(`${RAW}/${n}.json`)); const doc = new Document(); const buf = doc.createBuffer(); doc.createExtension(KHRMeshQuantization).setRequired(true); doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE }); const scene = doc.createScene('s'); meta.lodTris = []; meta.scale = 4 / 32767;
  const put = (name, m, F) => { const c = compact(m, F); const Q = 32767 / 4, P = new Int16Array(c.n * 4), N = new Int8Array(c.n * 4), U = new Uint16Array(c.n * 2), J = new Uint8Array(c.n * 4), W = new Uint8Array(c.n * 4), I = new Uint8Array(c.n * 4);
    for (let i = 0; i < c.n; i++) { for (let k = 0; k < 3; k++) { P[i * 4 + k] = Math.round(c.P[i * 3 + k] * Q); N[i * 4 + k] = Math.round(Math.max(-1, Math.min(1, c.N[i * 3 + k])) * 127); } for (let k = 0; k < 2; k++) { U[i * 2 + k] = Math.round(Math.max(0, Math.min(1, c.U[i * 2 + k])) * 65535); J[i * 4 + k] = c.J[i * 2 + k]; } const w1 = Math.round(c.W[i * 2 + 1] * 255); W[i * 4] = 255 - w1; W[i * 4 + 1] = w1; for (let k = 0; k < 4; k++) I[i * 4 + k] = c.I[i * 4 + k]; }
    // three int16 per position (gltf-transform pads)
    const P3 = new Int16Array(c.n * 3), N3 = new Int8Array(c.n * 3); for (let i = 0; i < c.n; i++) for (let k = 0; k < 3; k++) { P3[i * 3 + k] = P[i * 4 + k]; N3[i * 3 + k] = N[i * 4 + k]; }
    const acc = (a, t, norm) => doc.createAccessor().setArray(a).setType(t).setNormalized(norm).setBuffer(buf); const prim = doc.createPrimitive().setAttribute('POSITION', acc(P3, 'VEC3', true)).setAttribute('NORMAL', acc(N3, 'VEC3', true)).setAttribute('TEXCOORD_0', acc(U, 'VEC2', true)).setAttribute('JOINTS_0', acc(J, 'VEC4', false)).setAttribute('WEIGHTS_0', acc(W, 'VEC4', true)).setAttribute('_INFO', acc(I, 'VEC4', false)).setIndices(acc(c.n < 65535 ? new Uint16Array(c.F) : c.F, 'SCALAR', false));
    scene.addChild(doc.createNode(name).setMesh(doc.createMesh(name).addPrimitive(prim))); return c.F.length / 3; };
  for (const l of [0, 1, 2]) { const m = load(n + l); const F = simplify(m, TARGET[l], ERR[l]); meta.lodTris.push(put('lod' + l, m, F)); const g = load(n + 'g' + l); put('glass' + l, g, g.F); console.log(n, l, m.F.length / 3, '->', F.length / 3, 'err', m.err?.toFixed(5)); }
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression, KHRMeshQuantization]).registerDependencies({ 'meshopt.encoder': E }); const bin = await io.writeBinary(doc); fs.writeFileSync(`${OUT}/${n}.glb`, bin); total += bin.length; all[n] = meta; console.log(n, (bin.length / 1e6).toFixed(2), 'MB', meta.lodTris);
}
fs.writeFileSync(`${OUT}/trucks.json`, JSON.stringify(all)); let s = 0; for (const f of fs.readdirSync(OUT)) s += fs.statSync(`${OUT}/${f}`).size; console.log('assets total', (s / 1e6).toFixed(2), 'MB');
