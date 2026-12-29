// Stand-ins used only when the character, animator or rifle modules are missing.
import * as THREE from 'three';
import { Rig } from '../human/rig.js';
import { makeStubMesh } from '../human/stubHuman.js';
export function fallbackHuman() { const rig = new Rig(); makeStubMesh(rig, 0x5d5a3c); return { rig, root: rig.root, height: 1.78, setLod() {}, update() {}, dispose() {}, stub: true }; }
export function fallbackRifle() {
  const g = new THREE.Group(), m = new THREE.MeshStandardMaterial({ color: 0x2a2a28, roughness: 0.6, metalness: 0.4 }), cyl = (r, l, x, y, z, p = g, r2 = r) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(r, r2, l, 16), m); o.rotation.x = Math.PI / 2; o.position.set(x, y, z); o.castShadow = true; p.add(o); return o; };
  cyl(0.011, 0.62, 0, 0.065, 0.57); cyl(0.02, 0.36, 0, 0.055, 0.12); cyl(0.017, 0.3, 0, 0.125, 0.05); cyl(0.027, 0.07, 0, 0.125, 0.22); cyl(0.022, 0.05, 0, 0.125, -0.1); cyl(0.026, 0.3, 0, 0.0, -0.2); cyl(0.022, 0.4, 0, 0.03, 0.26);
  const node = (n, x, y, z, p = g) => { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); p.add(o); return o; };
  const bolt = node('BoltHandle', 0, 0.065, -0.05); const k = new THREE.Mesh(new THREE.SphereGeometry(0.011, 12, 8), m); k.position.set(-0.055, -0.01, -0.005); bolt.add(k); node('socket_boltGrab', -0.055, -0.01, -0.005, bolt);
  const mag = node('Magazine', 0, -0.03, 0.09); const b = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.07, 0.075), m); mag.add(b); node('socket_magGrab', 0, -0.03, 0, mag);
  for (const [n, x] of [['BipodL', 0.02], ['BipodR', -0.02]]) { const o = node(n, x, 0.02, 0.52); const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.26, 8), m); leg.position.set(x * 2, -0.13, 0); leg.rotation.z = x * 6; o.add(leg); o.userData = { deployed: 0, folded: -1.5 }; }
  node('Trigger', 0, 0.01, 0.03); node('socket_muzzle', 0, 0.065, 0.88); node('socket_eject', -0.02, 0.07, 0.03); node('socket_gripR', 0, 0, 0); node('socket_gripL', 0, 0.02, 0.34); node('socket_butt', 0, 0.02, -0.36); node('socket_cheek', 0, 0.08, -0.2); node('socket_scopeEye', 0, 0.125, -0.10);
  g.userData.stub = true; return g;
}
export function fallbackCasing() { const p = [[0, 0], [.0054, 0], [.006, .001], [.0052, .003], [.006, .005], [.0059, .038], [.0043, .043], [.0042, .051], [.0036, .051], [.0036, .046], [0, .046]].map(([x, y]) => new THREE.Vector2(x, y - 0.0255)); return new THREE.Mesh(new THREE.LatheGeometry(p, 18), new THREE.MeshStandardMaterial({ color: 0xc8963e, metalness: 1, roughness: 0.28 })); }
