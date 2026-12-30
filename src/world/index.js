// WORLD: render pipeline, sun and sky, terrain, vegetation and rocks, roadside props.
import * as THREE from 'three';
import { SUN_DIR, SUN_COLOR } from './sun.js';
import { atmosUniforms, integrateAmbient, SUN_RADIANCE, applyAtmos, ATMOS_GLSL } from './atmos.js';
import { patchChunks, sunMapUniforms, roomUniforms, ROOMS } from './chunks.js';
import { SunShadows } from './shadows.js';
import { Pipeline } from './pipeline.js';
import { createSky } from './sky.js';
import { createTerrain } from './terrain.js';
import { MAPS } from './terrainLayout.js';
import { createScatter } from './scatter.js';
import { createMountains } from './mountains.js';
import { createPoles } from './poles.js';
import { assetUrl } from '../core/assets.js';
import { CITY } from '../core/map.js';

export default async function init(ctx) {
  patchChunks(ctx.settings.phone ? 0 : { high: 16, medium: 10, low: 0 }[ctx.settings.quality]); // settings.phone: tablets and phones take the cheap filter at every level
  const A = ctx.assets, st = ctx.settings, aniso = Math.min(ctx.renderer.capabilities.getMaxAnisotropy(), st.quality === 'low' ? 4 : 16);
  const lite = st.phone || st.quality === 'low', T = (n, o = {}) => A.texture('world/' + n, { aniso: st.phone ? Math.min(aniso, 6) : aniso, max: lite ? 1024 : 0, ...o }); // nothing above 1024 on phones and on low
  const white = () => { const t = new THREE.DataTexture(new Uint8Array([255, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t; };
  const [noise, ripples, gravelC, gravelN, grain, cirrus, maskNear, maskFar, zones, mud, rockC, rockN, mountains] = await Promise.all([T('noise.png'), T('ripples.webp'), T('gravel_c.webp', { srgb: true }), T('gravel_n.webp'), T('grain.webp'), CITY ? A.texture('city/sky.webp', { aniso: 1, max: 0 }) : T('cirrus.webp', { aniso: 4 }), ...(CITY ? [white(), white(), white()] : [T('mask_near.webp', { repeat: false, flip: false }), T('mask_far.webp', { repeat: false, flip: false }), T('zones.webp', { repeat: false, flip: false })]), T('mud.webp'), T('rock_c.webp', { srgb: true }), T('rock_n.webp'), T('mountains.webp', { repeat: false, max: 0 })]);
  for (const m of [maskNear, maskFar, zones]) if (m.flipY) { m.flipY = false; m.needsUpdate = true; }
  const tex = { noise, ripples, gravelC, gravelN, grain, cirrus, maskNear, maskFar, zones, mud, rockC, rockN, mountains };
  if (CITY) { const P = { repeat: false, flip: false, max: 0, mips: false, aniso: 1 }; tex.plan = await A.texture('city/plan.webp', P); tex.shade = await A.texture('city/shade.webp', P); for (const t of [tex.plan, tex.shade]) { t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; } }
  sunMapUniforms.lrSunMap.value = maskNear; sunMapUniforms.lrSunMapR.value.set(MAPS.near.x0, MAPS.near.z0, 1 / MAPS.near.size, 1 / MAPS.near.size);

  const pipeline = (ctx.pipeline = new Pipeline(ctx, noise));
  const world = { tex, sunDir: SUN_DIR, shadowFocus: { x: 0, y: 0, z: 0, radius: 0 }, applyAtmos, ATMOS_GLSL, colliders: [] };
  ctx.world = world;
  const shadows = (world.shadows = new SunShadows(ctx)); const c = atmosUniforms.atSunCol.value; for (const l of shadows.lights) { l.color.setRGB(SUN_COLOR.r, SUN_COLOR.g, SUN_COLOR.b); if (l.intensity) l.intensity = SUN_RADIANCE * Math.PI; }
  const { ground } = integrateAmbient(); const sky = (world.sky = createSky(ctx, cirrus));
  sky.buildEnv(ground, 0.90); for (const v of atmosUniforms.atSH.value) v.multiplyScalar(0.90);
  const terrain = (world.terrain = await createTerrain(ctx, tex));

  if (!CITY) world.mountains = await createMountains(ctx, tex);
  world.poles = CITY ? null : createPoles(ctx, tex);
  const scatter = (world.scatter = CITY ? { field: { update() {} } } : await createScatter(ctx, world, tex));
  pipeline.beforeRender.push((cam) => { terrain.update(cam); shadows.update(cam, world.shadowFocus.radius > 0 && ctx.combat?.scoped > 0.5 ? world.shadowFocus : null); scatter.field.update(cam); });
  let rt = 0; const near = []; world.update = (dt) => { // which rooms matter: the nearest ones to the camera
    if ((rt -= dt) > 0 || !ctx.sites?.interiors) return; rt = 0.3; const c = ctx.camera.position; near.length = 0; for (const it of ctx.sites.interiors) { const d = Math.hypot((it.min.x + it.max.x) / 2 - c.x, (it.min.y + it.max.y) / 2 - c.y, (it.min.z + it.max.z) / 2 - c.z); it._d = d; if (d < 60 * Math.max(1, ctx.lodScale || 1)) near.push(it); } near.sort((a, b) => a._d - b._d);
    for (let i = 0; i < ROOMS; i++) { const A = roomUniforms.lrRoomA.value[i], B = roomUniforms.lrRoomB.value[i], it = near[i]; if (!it) { A.set(0, -1e4, 0, 0); continue; } const b = it.box, k = it.c; A.set((it.min.x + it.max.x) / 2, (it.min.y + it.max.y) / 2, (it.min.z + it.max.z) / 2, (it.max.y - it.min.y) / 2); B.set(k.c, k.s, (b[3] - b[0]) / 2, (b[5] - b[2]) / 2); } }; world.reset = () => { world.shadowFocus.radius = 0; };
  ctx.events.on('mission:reset', () => world.reset());
  return world;
}
