// ?mods=world,sites&site=hamlet : camera helpers for tests. game.look([x,y,z] eye relative to the site centre (y above pad), [x,y,z] target, fov)
import { SITES } from '../world/layout.js'; import { heightAt } from '../world/height.js';
export default function debug(ctx, sites, id) { const s = SITES.find((q) => q.id === id) || SITES[0]; ctx.freeCam = true;
  ctx.look = (e, t, fov = 60, site = id) => { const q = SITES.find((v) => v.id === site) || s, cam = ctx.camera; cam.position.set(q.x + e[0], q.h + e[1], q.z + e[2]); cam.lookAt(q.x + t[0], q.h + t[1], q.z + t[2]); cam.fov = fov; cam.updateProjectionMatrix(); };
  /** chunk-local camera */
  ctx.lookIn = (chunk, e, t, fov = 65) => { const c = sites.plan.find((v) => v.id === chunk), cam = ctx.camera; cam.position.set(c.wx(e[0], e[2]), c.y + e[1], c.wz(e[0], e[2])); cam.lookAt(c.wx(t[0], t[2]), c.y + t[1], c.wz(t[0], t[2])); cam.fov = fov; cam.updateProjectionMatrix(); };
  ctx.ridge = (t, fov = 9, site = id) => { const q = SITES.find((v) => v.id === site) || s, cam = ctx.camera; cam.position.set(0, heightAt(0, -.5) + .4, -.5); cam.lookAt(q.x + t[0], q.h + t[1], q.z + t[2]); cam.fov = fov; cam.updateProjectionMatrix(); };
  ctx.look([0, 26, s.r * 1.1], [0, 0, 0], 60); }
