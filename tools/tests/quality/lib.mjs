// Helpers for the picture tour: real player views and free cameras, one draw per picture, with draw statistics.
import fs from 'node:fs'; import path from 'node:path';
export async function setup({ ev, root }) {
  await ev(async () => {
    const g = game; await g.combat?.hud?.ready; const V = (window.V = (x, y, z) => new g.THREE.Vector3(x, y, z)); if (g.player) { g.player.healthSys.god = true; }
    window.H = (await import('/src/world/height.js')).heightAt;
    window.free = (x, y, z, tx, ty, tz, fov = 50, rel = true) => { g.freeCam = true; const c = g.camera; c.up.set(0, 1, 0); c.position.set(x, rel ? g.solids.floorAt(x, z, 1e9) + y : y, z); c.lookAt(tx, rel ? g.solids.floorAt(tx, tz, 1e9) + ty : ty, tz); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); };
    window.P = (o, sec = 1.2) => { g.freeCam = false; g.combat.setScope(false, true); g.player.debugSet(o); g.advance(sec); };
    window.scope = (fov, pt, sec = 0.6) => { g.freeCam = false; g.combat.setScope(true, true); g.combat.setZoom(fov); g.combat.debugAim(pt, true); g.advance(sec); g.combat.debugAim(pt, true); g.advance(1 / 60); };
    // put fighters somewhere for inspection
    window.near = (e, d, fov, az = -0.45, dy = 0, b = 'head') => { const p = V(0, 0, 0); const look = () => { e.human.rig.bones[b].getWorldPosition(p); const q = new g.THREE.Quaternion(); e.human.rig.bones.chest.getWorldQuaternion(q); const f = V(az, 0, 1).applyQuaternion(q); f.y = 0; f.normalize(); g.freeCam = true; const c = g.camera; c.up.set(0, 1, 0); c.position.copy(p).addScaledVector(f, d); c.position.y = p.y + 0.06; c.lookAt(p.x, p.y + dy, p.z); c.fov = fov; c.updateProjectionMatrix(); c.updateMatrixWorld(true); }; look(); for (let i = 0; i < 10; i++) g.advance(1 / 60); look(); };
    window.stat = () => { const i = g.renderer.info, s = g.pipeline.stats; return { calls: s.calls, all: s.allCalls, ktri: Math.round(s.triangles / 1000), prog: i.programs.length, tex: i.memory.textures, geo: i.memory.geometries }; };
  });
}
/** one picture: warm draws first, so caches and LODs settle */
export const maker = ({ ev, root }, dir) => async (name, fn, arg, o = {}) => {
  const t0 = Date.now(); if (fn) await ev(fn, arg); if (o.settle !== 0) await ev(() => { game.advance(0.3); if (game.pipeline.indoor != null) for (let i = 0; i < 1; i++) game.pipeline.indoor = game.sites.interiorAt(game.camera.position) * (1 - (game.pipeline.scope.active || 0)); }); const r = await ev((n) => { for (let i = 0; i < n; i++) game.draw(1 / 60); const s = stat(); return [document.getElementById('view').toDataURL('image/png'), s]; }, o.draws ?? 2);
  const p = path.join(root, 'shots/quality', dir, name + '.png'); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, Buffer.from(r[0].split(',')[1], 'base64')); console.log(name.padEnd(16), JSON.stringify(r[1]), Date.now() - t0 + 'ms'); return r[1];
};
