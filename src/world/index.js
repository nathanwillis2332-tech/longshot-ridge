// WORLD: render pipeline, sun and sky, terrain, vegetation and rocks, roadside props.
import * as THREE from 'three';
import { SUN_DIR } from './sun.js';
import { applyAtmos, ATMOS_GLSL } from './atmos.js';
import { Day } from './day.js';
import { patchChunks, sunMapUniforms, roomUniforms, ROOMS } from './chunks.js';
import { SunShadows } from './shadows.js';
import { Pipeline } from './pipeline.js';
import { createSky } from './sky.js';
import { createTerrain } from './terrain.js';
import { MAPS, BUILT } from './terrainLayout.js';
import { createScatter } from './scatter.js';
import { createMountains } from './mountains.js';
import { createPoles } from './poles.js';
import { assetUrl } from '../core/assets.js';
import { CITY, JUNGLE, DESERT, MAP_ID } from '../core/map.js';
import { createPlants } from '../jungle/plants.js';
import { createWater } from '../jungle/water.js';
import { plantSolids, leaves } from '../jungle/solids.js';
import { mode } from '../core/mode.js';

export default async function init(ctx) {
  const rich = !ctx.settings.phone && ctx.settings.quality !== 'low'; patchChunks(ctx.settings.phone ? 0 : { high: 16, medium: 10, low: 0 }[ctx.settings.quality], rich); // settings.phone: tablets and phones take the cheap filter at every level
  const A = ctx.assets, st = ctx.settings, aniso = Math.min(ctx.renderer.capabilities.getMaxAnisotropy(), st.quality === 'low' ? 4 : 16);
  const lite = st.phone || st.quality === 'low', T = (n, o = {}) => A.texture('world/' + n, { aniso: st.phone ? Math.min(aniso, 6) : aniso, max: lite ? 1024 : 0, ...o }); // nothing above 1024 on phones and on low
  const white = () => { const t = new THREE.DataTexture(new Uint8Array([0, 128, 128, 255]), 1, 1); t.needsUpdate = true; return t; };
  const own = mode.world || {}, many = async (o) => { const k = Object.keys(o), v = await Promise.all(Object.values(o)); return Object.fromEntries(k.map((n, i) => [n, v[i]])); };   // a mode may bring its own ground, sky and lights: modes/README.md
  const [noise, grain, maskNear, maskFar, zones, built, rockC, rockN, rest] = await Promise.all([T('noise.png'), T('grain.webp'), ...(!DESERT ? [white(), white(), white(), null] : [T('mask_near.webp', { repeat: false, flip: false }), T('mask_far.webp', { repeat: false, flip: false }), T('zones.webp', { repeat: false, flip: false }), T('built.webp', { repeat: false, flip: false })]), T('rock_c.webp', { srgb: true }), T('rock_n.webp'), many(own.textures ? own.textures(T) : { ripples: T('ripples.webp'), gravelC: T('gravel_c.webp', { srgb: true }), gravelN: T('gravel_n.webp'), sky: !DESERT ? A.texture(MAP_ID + '/sky.webp', { aniso: 1, max: 0 }) : T('cirrus.webp', { aniso: 4 }), mud: T('mud.webp'), mountains: T('mountains.webp', { repeat: false, max: 0 }) })]);
  for (const m of [maskNear, maskFar, zones, built]) if (m?.flipY) { m.flipY = false; m.needsUpdate = true; }
  const tex = { noise, grain, maskNear, maskFar, zones, built, rockC, rockN, ...rest };
  if (!DESERT) { const P = { repeat: false, flip: false, max: 0, mips: false, aniso: 1 }; tex.plan = await A.texture(MAP_ID + '/plan.webp', P); tex.shade = await A.texture(MAP_ID + '/shade.webp', P); for (const t of [tex.plan, tex.shade]) { t.flipY = false; t.generateMipmaps = false; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; } }
  sunMapUniforms.lrSunMap.value = maskNear; sunMapUniforms.lrSunMapR.value.set(MAPS.near.x0, MAPS.near.z0, 1 / MAPS.near.size, 1 / MAPS.near.size); if (JUNGLE) { sunMapUniforms.lrSunMap.value = tex.shade; sunMapUniforms.lrSunMapR.value.set(-440, -800, 1 / 880, 1 / 880); } else { sunMapUniforms.lrFarMap.value = DESERT ? built : tex.shade; if (DESERT) sunMapUniforms.lrFarR.value.set(BUILT.x0, BUILT.z0, 1 / BUILT.size, 1 / BUILT.size); else sunMapUniforms.lrFarR.value.set(-440, -800, 1 / 880, 1 / 880); }

  const pipeline = (ctx.pipeline = new Pipeline(ctx, noise));
  const world = { tex, sunDir: SUN_DIR, shadowFocus: { x: 0, y: 0, z: 0, radius: 0 }, applyAtmos, ATMOS_GLSL, colliders: [] };
  ctx.world = world;
  const shadows = (world.shadows = new SunShadows(ctx)); const day = (world.day = new Day(ctx, shadows)), sky = (day.sky = world.sky = createSky(ctx, tex.sky)); sky.buildEnv(day.ground, day.look.amb); // the light: day.js
  const terrain = (world.terrain = await createTerrain(ctx, tex));

  if (DESERT && tex.mountains) world.mountains = await createMountains(ctx, tex);
  world.poles = !DESERT ? null : createPoles(ctx, tex);
  const scatter = (world.scatter = CITY ? { field: { update() {} } } : JUNGLE ? await createPlants(ctx, world, tex) : await createScatter(ctx, world, tex));
  if (JUNGLE) { world.water = createWater(ctx, tex); plantSolids(ctx, world); world.leaves = leaves; }
  world.gloom = scatter.gloom;
  pipeline.beforeRender.push((cam) => { day.draw(); terrain.update(cam); shadows.update(cam, world.shadowFocus.radius > 0 && ctx.combat?.scoped > 0.5 ? world.shadowFocus : null); scatter.field.update(cam); });
  const extra = own.setup?.(ctx, world, tex); if (extra?.preRender) pipeline.beforeRender.push(extra.preRender); let rt = 0; const near = []; world.update = (dt) => { day.update(dt); extra?.update(dt); // which rooms matter: the nearest ones to the camera
    if ((rt -= dt) > 0 || !ctx.sites?.interiors) return; rt = 0.3; const c = ctx.camera.position; near.length = 0; for (const it of ctx.sites.interiors) { const d = Math.hypot((it.min.x + it.max.x) / 2 - c.x, (it.min.y + it.max.y) / 2 - c.y, (it.min.z + it.max.z) / 2 - c.z); it._d = d; if (d < 60 * Math.max(1, ctx.lodScale || 1)) near.push(it); } near.sort((a, b) => a._d - b._d);
    for (let i = 0; i < ROOMS; i++) { const A = roomUniforms.lrRoomA.value[i], B = roomUniforms.lrRoomB.value[i], it = near[i]; if (!it) { A.set(0, -1e4, 0, 0); continue; } const b = it.box, k = it.c; A.set((it.min.x + it.max.x) / 2, (it.min.y + it.max.y) / 2, (it.min.z + it.max.z) / 2, (it.max.y - it.min.y) / 2); B.set(k.c, k.s, (b[3] - b[0]) / 2, (b[5] - b[2]) / 2); } }; world.reset = () => { world.shadowFocus.radius = 0; };
  ctx.events.on('mission:reset', () => world.reset());
  return world;
}
