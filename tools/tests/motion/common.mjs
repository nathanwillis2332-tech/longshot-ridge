import './hooks.mjs';
export const THREE = await import('three'); export const { Rig } = await import('../../../src/human/rig.js'); export const { Animator } = await import('../../../src/human/animator.js'); export const H = await import('../../../src/world/height.js');
export const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export function fakeRifle(kind = 'sniper') { const g = new THREE.Group(); g.name = kind; const n = (nm, x, y, z) => { const o = new THREE.Object3D(); o.name = nm; o.position.set(x, y, z); g.add(o); }; if (kind === 'sniper') { n('socket_gripR', 0, 0, 0); n('socket_gripL', 0, .02, .34); n('socket_butt', 0, .02, -.36); n('socket_scopeEye', 0, .125, -.10); n('BipodL', .02, .02, .52); n('socket_muzzle', 0, .065, .88); } return g; }
export function make(o = {}) { const rig = new Rig(); const scene = new THREE.Scene(); scene.add(rig.root); const a = new Animator({ events: { emit() {} } }, rig, { seed: 3, ...o }); return { rig, a, scene }; }
export const wp = (rig, n) => { return rig.bones[n].getWorldPosition(new THREE.Vector3()); };
export const flat = () => 0;
