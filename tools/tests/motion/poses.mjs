import { THREE, make, V, wp, flat, fakeRifle } from './common.mjs';
const f = (v) => [v.x, v.y, v.z].map((x) => x.toFixed(3).padStart(7)).join(' ');
for (const st of ['stand', 'crouch', 'kneel', 'prone', 'standAim', 'kneelAim', 'proneAim']) {
  const { rig, a } = make(); const aim = /Aim/.test(st) ? 1 : 0, stance = st.replace('Aim', ''); const s = { pos: V(), yaw: 0, vel: V(), stance, aim, aimDir: V(0, 0, 1), weapon: fakeRifle(), weaponHold: aim ? 'shoulder' : 'ready', ground: flat };
  for (let i = 0; i < 120; i++) a.update(1 / 60, s); rig.root.updateMatrixWorld(true);
  console.log('==', st, 'drop', a.drop.toFixed(3), 'cheek', a.err.cheek?.toFixed(3), 'relief', a.err.relief?.toFixed(3), 'bipodGap', a.bipodGap?.toFixed(3), 'wrist', a.wristAngle.map((x) => (x * 57.3).toFixed(0)).join(' '), 'reach', a.err.hand.map((x) => x.toFixed(3)).join(' '));
  for (const n of ['hips', 'upperChest', 'head', 'eyeR', 'kneeL', 'shinL', 'shinR', 'footL', 'footR', 'toesL', 'toesR', 'foreArmL', 'foreArmR', 'handL', 'handR']) if (rig.bones[n]) process.stdout.write(`${n.padEnd(10)} ${f(wp(rig, n))}\n`);
  const w = s.weapon.getWorldPosition(V()); console.log('weapon    ', f(w));
}
