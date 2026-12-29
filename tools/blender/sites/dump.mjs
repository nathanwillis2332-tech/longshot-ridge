// plan + terrain samples -> /tmp/sites/plan.json for the mesh builder
import fs from 'node:fs'; import { buildPlan } from '../../../src/sites/plan/index.js'; import { heightAt } from '../../../src/world/height.js';
const out = []; for (const c of buildPlan()) { let R = 6; for (const p of c.prims) for (const k of ['x0', 'x1', 'z0', 'z1', 'x', 'z']) if (typeof p[k] === 'number') R = Math.max(R, Math.abs(p[k]) + 3.5); for (const p of c.prims) if (p.a) for (const q of [p.a, p.b]) R = Math.max(R, Math.abs(q[0]) + 1.5, Math.abs(q[1]) + 1.5); for (const p of c.props) R = Math.max(R, Math.abs(p.x) + 2, Math.abs(p.z) + 2);
  R = Math.min(40, Math.ceil(R)); const s = .25, n = Math.round(2 * R / s) + 1, g = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) g.push(+(heightAt(c.wx(-R + i * s, -R + j * s), c.wz(-R + i * s, -R + j * s)) - c.y).toFixed(3));
  out.push({ site: c.site, id: c.id, x: c.x, y: c.y, z: c.z, yaw: c.yaw, prims: c.prims, props: c.props, interiors: c.interiors, solids: c.solids, ground: { R, s, n, g } }); }
fs.mkdirSync('/tmp/sites', { recursive: true }); fs.writeFileSync('/tmp/sites/plan.json', JSON.stringify(out)); console.log(out.length, 'chunks');
