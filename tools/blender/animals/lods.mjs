// node lods.mjs in out nV nI t0 t1 t2 : in = pos f32*3, attr f32*5 (normal, uv), idx u32 -> one index list per detail level
import fs from 'node:fs'; const { MeshoptSimplifier: S } = await import(process.env.MESHOPT || '/tmp/mo/node_modules/meshoptimizer/index.js'); await S.ready;
const [, , a, b, nv, ni, ...ts] = process.argv, V = +nv, I = +ni, u = fs.readFileSync(a), ab = u.buffer.slice(u.byteOffset, u.byteOffset + u.length), pos = new Float32Array(ab, 0, V * 3), at = new Float32Array(ab, V * 12, V * 5), idx = new Uint32Array(ab, V * 32, I), head = [], out = []; let from = idx;
for (const [k, t] of ts.entries()) { let [r, e] = S.simplifyWithAttributes(from, pos, 3, at, 5, k ? [.2, .2, .2, .4, .4] : [.5, .5, .5, .8, .8], null, t * 3, 1, k ? ['Permissive'] : []); console.log('lod', k, r.length / 3, 'err', e); r = r.slice(); head.push(r.length); out.push(Buffer.from(r.buffer)); from = r; }
fs.writeFileSync(b, Buffer.concat([Buffer.from(new Uint32Array(head).buffer), ...out]));
