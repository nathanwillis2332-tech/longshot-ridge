// WORLD: render pipeline, sun and sky, terrain, vegetation and rocks, roadside props.
import * as THREE from 'three';
import { SUN_DIR, SUN_COLOR } from './sun.js';
import { atmosUniforms, integrateAmbient, SUN_RADIANCE, applyAtmos, ATMOS_GLSL } from './atmos.js';
import { patchChunks, sunMapUniforms } from './chunks.js';
import { SunShadows } from './shadows.js';
import { Pipeline } from './pipeline.js';
import { createSky } from './sky.js';
import { createTerrain } from './terrain.js';
import { MAPS } from './terrainLayout.js';
import { createScatter } from './scatter.js';
import { createMountains } from './mountains.js';
import { createPoles } from './poles.js';

export default async function init(ctx) {
  patchChunks();
  const A = ctx.assets, st = ctx.settings, aniso = Math.min(ctx.renderer.capabilities.getMaxAnisotropy(), st.quality === 'low' ? 4 : 16);
  const T = (n, o = {}) => A.texture('world/' + n, { aniso: st.phone ? Math.min(aniso, 6) : aniso, max: st.phone ? 1024 : 0, ...o });
  const [noise, ripples, gravelC, gravelN, grain, cirrus, maskNear, maskFar, zones, mud, rockC, rockN, mountains] = await Promise.all([T('noise.png'), T('ripples.webp'), T('gravel_c.webp', { srgb: true }), T('gravel_n.webp'), T('grain.webp'), T('cirrus.webp', { aniso: 4 }), T('mask_near.webp', { repeat: false, flip: false }), T('mask_far.webp', { repeat: false, flip: false }), T('zones.webp', { repeat: false, flip: false }), T('mud.webp'), T('rock_c.webp', { srgb: true }), T('rock_n.webp'), T('mountains.webp', { repeat: false, max: 0 })]);
  for (const m of [maskNear, maskFar, zones]) if (m.flipY) { m.flipY = false; m.needsUpdate = true; }
  const tex = { noise, ripples, gravelC, gravelN, grain, cirrus, maskNear, maskFar, zones, mud, rockC, rockN, mountains };
  sunMapUniforms.lrSunMap.value = maskNear; sunMapUniforms.lrSunMapR.value.set(MAPS.near.x0, MAPS.near.z0, 1 / MAPS.near.size, 1 / MAPS.near.size);

  const pipeline = (ctx.pipeline = new Pipeline(ctx, noise));
  const world = { tex, sunDir: SUN_DIR, shadowFocus: { x: 0, y: 0, z: 0, radius: 0 }, applyAtmos, ATMOS_GLSL, colliders: [] };
  ctx.world = world;
  const shadows = (world.shadows = new SunShadows(ctx)); const c = atmosUniforms.atSunCol.value; for (const l of shadows.lights) { l.color.setRGB(SUN_COLOR.r, SUN_COLOR.g, SUN_COLOR.b); if (l.intensity) l.intensity = SUN_RADIANCE * Math.PI; }
  const { ground } = integrateAmbient(); const sky = (world.sky = createSky(ctx, cirrus));
  sky.buildEnv(ground, 0.78); for (const v of atmosUniforms.atSH.value) v.multiplyScalar(0.78);
  const terrain = (world.terrain = await createTerrain(ctx, tex));

  world.mountains = await createMountains(ctx, tex);
  world.poles = createPoles(ctx, tex);
  const scatter = (world.scatter = await createScatter(ctx, world, tex));
  pipeline.beforeRender.push((cam) => { terrain.update(cam); shadows.update(cam, world.shadowFocus.radius > 0 && ctx.combat?.scoped > 0.5 ? world.shadowFocus : null); scatter.field.update(cam); });
  world.update = () => {}; world.reset = () => { world.shadowFocus.radius = 0; };
  ctx.events.on('mission:reset', () => world.reset());
  return world;
}
