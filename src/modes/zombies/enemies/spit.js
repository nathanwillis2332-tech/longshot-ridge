// What the spitters throw: a lump of bile in a high arc, and the puddle it leaves, which burns whoever stands in it.
import * as THREE from 'three';
import { clamp } from '../../../core/noise.js';
import { heightAt, normalAt } from '../../../world/height.js';
const V3 = THREE.Vector3, _a = new V3(), _b = new V3(), _c = new V3(), Z = new V3(0, 0, 1), LIFE = 7, POOL = 10;
const VS = `varying vec2 vQ; varying vec3 vW; #include <fog_pars_vertex>\nvoid main(){ vQ = position.xy; vec4 mvPosition = modelViewMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position, 1.0)).xyz; gl_Position = projectionMatrix * mvPosition; }`.replace('#include <fog_pars_vertex>\n', '');
const FS = `varying vec2 vQ; varying vec3 vW; uniform float uT, uK, uS;
float h2(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); } float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
void main(){ float r = length(vQ), e = r + (n2(vQ * 3.1 + uS) - 0.5) * 0.55 + (n2(vQ * 8.0 - uS) - 0.5) * 0.16; if (e > uK) discard; float rim = smoothstep(uK, uK - 0.10, e), b = 0.0;
  for (int i = 0; i < 3; i++) { float fi = float(i); vec2 g = vQ * (8.0 + fi * 5.0) + fi * 7.7 + uS, c = floor(g), f = fract(g) - 0.5; float s = h2(c + fi), t = fract(uT * (0.35 + 0.5 * s) + s * 9.0), R = 0.36 * t; vec2 o = (vec2(h2(c + 3.1), h2(c + 5.7)) - 0.5) * 0.4; float d = length(f - o); b += smoothstep(R, R - 0.06, d) * smoothstep(R - 0.16, R - 0.03, d) * (1.0 - smoothstep(0.75, 1.0, t)); }
  float m = n2(vQ * 4.0 + vec2(uT * 0.25, -uT * 0.18)) * 0.6 + n2(vQ * 11.0 - uT * 0.3) * 0.4, sh = pow(n2(vQ * 6.0 + uT * 0.12 + 9.0), 6.0); vec3 c = mix(vec3(0.010, 0.016, 0.004), vec3(0.042, 0.074, 0.010), m * m) + vec3(0.040, 0.070, 0.014) * min(b, 1.0) + vec3(0.10, 0.13, 0.11) * sh * rim + vec3(0.050, 0.095, 0.012) * (1.0 - rim) * 0.8; c *= 0.6; gl_FragColor = vec4(c, 0.93 * smoothstep(0.0, 0.45, rim + 0.20)); }`;
export class Spit {
  constructor(dir) { this.dir = dir; this.globs = []; this.pools = []; this.geo = new THREE.IcosahedronGeometry(0.085, 2); { const P = this.geo.attributes.position; for (let i = 0; i < P.count; i++) { _a.fromBufferAttribute(P, i); const k = 1 + 0.22 * Math.sin(_a.x * 70 + _a.y * 40) * Math.cos(_a.z * 60); P.setXYZ(i, _a.x * k, _a.y * k, _a.z * k * 1.25); } this.geo.computeVertexNormals(); } this.mat = new THREE.MeshStandardMaterial({ color: 0x3f6b12, roughness: 0.18, emissive: 0x5fa81c, emissiveIntensity: 0.35 }); this.disc = new THREE.CircleGeometry(1, 28); }
  reset() { for (const g of this.globs) g.m.removeFromParent(); this.globs.length = 0; for (const p of this.pools) this._gone(p); this.pools.length = 0; }
  _gone(p) { p.m.removeFromParent(); p.m.material.dispose(); if (p.g) this.dir.ctx.combat?.glow?.remove(p.g); }
  /** The lump in its mouth while it draws breath. */
  cud(f, k) { let m = f.cudM; if (!m) { m = f.cudM = new THREE.Mesh(this.geo, this.mat); m.position.set(0, 0.045, 0.10); m.visible = false; f.rig.bones.head.add(m); } m.visible = k > 0; if (k > 0) m.scale.setScalar(0.25 + 0.55 * k); }
  throw(f) {
    const { ctx } = this.dir, P = ctx.player; this.cud(f, 0); f.rig.root.updateWorldMatrix(true, true); const from = _a.setFromMatrixPosition(f.rig.bones.head.matrixWorld).clone(); from.y += 0.05; const d = f.pos.distanceTo(P.pos), T = clamp(d / 15, 0.45, 1.7), k = 0.55 + 0.35 * this.dir.rng(), to = _b.copy(P.pos).addScaledVector(P.vel || _c.set(0, 0, 0), T * k); to.y += 0.15; const vel = to.clone().sub(from).multiplyScalar(1 / T); vel.y += 4.905 * T;
this.fly(f, from, vel); ctx.duo?.told('v', from, vel, f.id); this.dir.sound('zFlesh', from, 1.1, 0.7); this.dir.sound('zSnarl', from, 1, 0.7);
  }
  fly(f, from, vel) { const m = new THREE.Mesh(this.geo, this.mat); m.position.copy(from); m.castShadow = true; this.dir.ctx.scene.add(m); this.globs.push({ m, vel, pos: from, t: 0, f, drip: 0 }); }
  _land(p, y, n) {
    const { ctx } = this.dir; this.dir.sound('zBurst', p, 0.8, 1.5); for (let i = 0; i < 7; i++) ctx.fx?.dust?.({ pos: _c.set(p.x, y + 0.1, p.z), vel: { x: (Math.random() - 0.5) * 2.6, y: 0.8 + Math.random(), z: (Math.random() - 0.5) * 2.6 }, size: 0.4, amount: 0.3, color: [0.05, 0.10, 0.02] }); while (this.pools.length >= POOL) this._gone(this.pools.shift());
    const m = new THREE.Mesh(this.disc, new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: FS, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uS: { value: Math.random() * 40 } }, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })); m.position.set(p.x, y + 0.035, p.z); m.quaternion.setFromUnitVectors(Z, n); m.scale.setScalar(1.9); m.renderOrder = 2; ctx.scene.add(m); const g = ctx.combat?.glow?.add({ pos: new V3(p.x, y, p.z), w: 1.5, h: 0.9, c: [0.16, 0.34, 0.06], k: 0 }); this.pools.push({ m, g, t: 0, x: p.x, y, z: p.z, r: 1.55, bite: 0 });
  }
  update(dt) {
    const { ctx } = this.dir, P = ctx.player, hit = this.dir.rule?.hit ?? 1; for (let i = this.globs.length - 1; i >= 0; i--) {
      const g = this.globs[i]; g.t += dt; g.vel.y -= 9.81 * dt; _a.copy(g.pos); g.pos.addScaledVector(g.vel, dt); _b.subVectors(g.pos, _a); const l = _b.length() || 1e-6; _b.divideScalar(l); g.m.position.copy(g.pos); g.m.quaternion.setFromUnitVectors(Z, _b); if ((g.drip -= dt) < 0) { g.drip = 0.05; ctx.fx?.dust?.({ pos: g.pos.clone(), vel: { x: 0, y: -0.4, z: 0 }, size: 0.16, amount: 0.12, color: [0.06, 0.12, 0.02] }); }
      let end = null; if (P && !P.dead && Math.hypot(P.pos.x - g.pos.x, P.pos.z - g.pos.z) < 0.5 && g.pos.y > P.pos.y - 0.1 && g.pos.y < P.pos.y + (P.eyeH || 1.6) + 0.15) { P.damage({ amount: 15 * hit, from: g.f.pos.clone(), part: 'torso' }); this.dir.splat(0.5); end = { x: P.pos.x, y: P.pos.y, z: P.pos.z }; }
      const h = heightAt(g.pos.x, g.pos.z); if (!end) { const w = ctx.solids?.raycast(_a, _b, l + 0.05, true)?.[0]; if (w) { const fy = w.normal?.y > 0.5 ? w.point.y : ctx.solids.floorAt(_a.x, _a.z, _a.y + 0.2); end = { x: _a.x, y: fy, z: _a.z }; } else if (g.pos.y <= h) end = { x: g.pos.x, y: h, z: g.pos.z }; else if (g.t > 5) end = null; }
      if (end || g.t > 5) { g.m.removeFromParent(); this.globs.splice(i, 1); if (end) { const soil = Math.abs(end.y - heightAt(end.x, end.z)) < 0.1, n = soil ? normalAt(end.x, end.z, new V3()) || new V3(0, 1, 0) : new V3(0, 1, 0); this._land(end, end.y, n.isVector3 ? n : new V3(0, 1, 0)); } }
    }
    for (let i = this.pools.length - 1; i >= 0; i--) {
      const p = this.pools[i]; p.t += dt; const k = clamp(p.t * 3.2) * clamp((LIFE - p.t) / 1.4), u = p.m.material.uniforms; u.uT.value = p.t; u.uK.value = 0.78 * Math.sqrt(k); if (p.g) p.g.k = 0.55 * k; if (p.t > LIFE) { this._gone(p); this.pools.splice(i, 1); continue; }
      if (P && !P.dead && k > 0.4 && (p.bite -= dt) <= 0 && Math.abs(P.pos.y - p.y) < 0.6 && Math.hypot(P.pos.x - p.x, P.pos.z - p.z) < p.r) { p.bite = 0.55; P.damage({ amount: 6 * hit, from: _c.set(p.x, p.y, p.z).clone(), part: 'leg' }); this.dir.sound('zFlesh', P.pos, 0.6, 1.6); }
    }
  }
}
