# LONGSHOT RIDGE - build contract (read fully before writing code)

Browser desert sniper game. Three.js r188 WebGLRenderer (WebGL2, GLSL), Jolt Physics, Vite, plain ES modules, no TypeScript.
`refs/BRIEF.txt` is the client's full brief. `refs/*.jpg` are the client's reference frames and ARE THE VISUAL TARGET (look at all five): pale tan
sand with soft ripples, scattered dark dry shrubs and pebbles, low warm sun from the left, long soft-edged bluish shadows to the right, hazy
horizon, hairline black reticle, tiny letter-spaced caps at bottom centre. Match mood and realism; design every object yourself. No real brands,
badges, flags, insignia or script. Nothing downloaded: every model, texture, animation and sound is authored here (Blender/numpy/GLSL/WebAudio).
Non-graphic violence: no blood, no gore, hits read as dust off clothing.

## Tools
- Blender 5.3 is a Python module: `python3 tools/blender/<you>/build.py` with `import bpy`. numpy/scipy/Pillow: pip install --break-system-packages if missing.
- `node tools/shot.mjs path/to/script.mjs --w 1280 --h 720 --url "?mods=world,trucks" [--q low] [--log]` boots the game headless (software GL, slow but correct), manual
  stepping (`auto=0`). Script: `export default async ({page, shot, ev, log}) => { await ev(() => { game.advance(5); game.camera... }); await shot('trucks/side'); }`
  `game` is ctx. `game.advance(sec)` simulates without drawing, `game.draw()` renders. To place a free camera: set `game.freeCam = true`, then game.camera position/lookAt/fov + updateProjectionMatrix().
  EVERY module that moves the camera must do nothing when `ctx.freeCam` is true. Keep scripts in `tools/tests/<you>/`, images in `shots/<you>/`.
- The machine has 2 CPU cores and 7 GB RAM shared by six agents. Shot runs take a slot lock (2 at once). Keep Blender jobs < 3 min and < 1.5 GB each, prefer 960x540 shots, batch several shots into one boot, never leave processes running. Only kill processes you started.
- Look at your screenshots with the Read tool. Compare to refs. Iterate until it would pass as a frame from a current-gen game. Blocky, flat, plasticky or unfinished = keep going.

## Conventions
Metres, seconds, radians. Y up. Valley/north = -Z, east = +X. Player starts at about (0, h, 26) on the ridge and walks to the lip at z~0. Road runs along X near z=-430 (distance ~430 m, drop ~54 m).
Convoy enters from the right (+X) and drives toward -X. A ruined mud-brick house stands beside the road near x=-95.
Ground: `src/world/height.js` (heightAt, normalAt, roadZ, roadPoint, surfaceAt, gravelAt, raycastTerrain). It is the ONLY ground truth; do not change it without telling the lead.
Objects with a "front" face +Z in local space, Y up, so their left is +X and right is -X (humans, rifles, trucks).
Sun: `src/world/sun.js`. Colours: linear workflow, textures tagged sRGB, albedo in realistic range (sand ~0.45-0.55 linear, never > 0.8).
All lit surfaces use MeshStandardMaterial / MeshPhysicalMaterial (extend with onBeforeCompile, always set customProgramCacheKey, chain any existing onBeforeCompile). World patches THREE.ShaderChunk globally so shadows, aerial haze and sky ambient apply automatically. Raw ShaderMaterials include `ATMOS_GLSL` from `src/world/atmos.js`.
Physics: `src/physics/physics.js` (ctx.physics: addBody, box, sphere, capsule, convex, trimesh, heightTile, sync, remove, impulse, preStep/postStep sets, LAYER). Raw Jolt at ctx.physics.Jolt. Free temporaries.
Hits: `src/core/hittables.js`. Register anything a bullet/rangefinder/camera should strike. Bullets call `hit.onHit(info)`.
Randomness: ctx.rng or makeRng(seed). Never Math.random() for gameplay or layout. Settings: ctx.settings (quality table in core/settings.js; every module honours low/medium/high).
Lifecycle: each module's index.js `export default async function init(ctx)` returns `{update(dt), lateUpdate(dt), preRender(dt), reset?()}`. Order: world, fx, audio, humans, trucks, enemies, player, combat. update = decide, then physics steps, then lateUpdate = pose/attach/camera, then preRender.
Restart (Enter) reloads game state via event 'mission:reset': every module listening must return to its initial state without leaking (or the lead reloads the page; keep state resettable where cheap).
Be defensive: another module may be absent or half built (`ctx.fx?.impact?.(...)`). Never leave a file that does not parse. No per-frame allocations in hot paths.

## Ownership (edit only your own paths; ask the lead for anything else by noting it in your final report)
| Agent | Paths |
|---|---|
| WORLD | src/world/** (not height.js/sun.js values), tools/blender/world, public/assets/world |
| HUMANS (player look, fighters' look, rifle and gun models) | src/human/index.js, src/human/outfits/**, tools/blender/human, tools/blender/weapons, public/assets/human, public/assets/weapons |
| MOTION+ENEMIES | src/human/animator.js, src/human/motion/**, src/human/ragdoll.js, src/enemies/** |
| TRUCKS | src/trucks/**, tools/blender/trucks, public/assets/trucks |
| COMBAT+PLAYER | src/combat/**, src/player/**, src/hud/** |
| FX+AUDIO | src/fx/**, src/audio/**, public/assets/fx |
| LEAD | everything else |

## Contracts
### ctx.pipeline / ctx.world (WORLD)
`pipeline.render(dt)`, `pipeline.resize(w,h)`, `pipeline.depthTexture` (opaque depth, readable by fxScene), `pipeline.size`, `pipeline.exposure`.
Frame: sun shadow cascades -> ctx.scene into HDR half-float MSAA target -> ctx.fxScene (transparent soft particles, depth tested by hand against depthTexture) -> ctx.distortScene (materials write signed RG screen offset, additive, into a half-res target; used for heat haze/blast) -> composite: distortion, global scope mirage, bloom, tone map (filmic, soft shoulder), grade, light vignette/grain, AA -> screen.
`pipeline.scope = {active:0..1, haze:0..1, blurEdge:0..1, radial..}`: scope optics (soft dark corners, edge softness, slight CA) are done in the composite; COMBAT sets values and draws the reticle itself.
Shadows: 3 cascades: around the player (sharp, ~12 m), around the camera (~90 m) and a FOCUS cascade: `world.shadowFocus = {x,y,z,radius}` set by COMBAT to what the scope sees so convoy shadows are crisp at 400 m. In scope view cascades may be refit to the narrow frustum.
`world.addCollider`, rocks/poles/ruin are hittable ('rock','wood','sand'-coloured mud brick = 'rock') and have static bodies near the road. `world.coverNear(pos, r)` -> rock cover points.
`src/world/atmos.js` exports ATMOS_GLSL + `atmosUniforms` (sun dir/color, sky ambient, haze) + function applyAtmos(material).
### ctx.humans (HUMANS)
`humans.create({role:'player'|'fighter', variant:0..19})` -> `{rig, root, height, setLod(0..2), setQuality, meshes, gear, headMesh, dispose(), update(dt,{wind,vel})}`. `rig` is `src/human/rig.js` Rig (skeleton.json: names, joint positions, IDENTITY rest rotations). GLBs are authored in the rest A-pose of skeleton.json with vertex groups named like the bones. Cloth/ghillie/strap sway: vertex shader + spring values driven by update().
`humans.weapon('sniper'|'carbine'|'lmg'|'mountedGun')` -> Object3D clone, +Z muzzle, +Y up, origin at the pistol grip. Sniper named nodes: BoltHandle (rotate about its own +Z to lift ~70 deg, slide -Z 0.10), Magazine, Trigger, BipodL, BipodR (rotate.x to deploy; userData.deployed/folded angles) and empties socket_muzzle, socket_eject, socket_gripR, socket_gripL, socket_butt, socket_cheek, socket_scopeEye, socket_boltGrab, socket_magGrab. Until the GLB exists use these numbers: length 1.24, butt z=-0.36, muzzle z=+0.88, bore y=+0.065, gripL z=+0.34 y=+0.02, scope axis y=+0.125 eye z=-0.10, bolt knob (-0.055,0.055,-0.055), mag z=+0.09 y=-0.03, bipod pivot z=+0.52. Carbine: length 0.88, butt z=-0.30, muzzle z=+0.55, gripL z=+0.27. Magazine/casing/loose round are separate nodes too. Casing model: `humans.weapon('casing')`.
Hands: finger poses 'relaxed','rifleGripR','rifleGripL','boltR','magL','fist','flat','wheel' belong to the Animator.
### Animator (MOTION) `src/human/animator.js`
`const a = new Animator(ctx, rig, {seed, scale, style})`; `a.update(dt, s)` with persistent state object `s = {pos:Vector3 (feet on ground), yaw, vel:Vector3 (world), stance:'stand'|'crouch'|'kneel'|'prone'|'sit'|'drive'|'gunner'|'crouchCover', aim:0..1, aimDir:Vector3, look:Vector3|null (world point), fatigue:0..1, breath:{phase,depth}, weapon:Object3D|null, weaponHold:'ready'|'low'|'shoulder'|'sling'|'none', seat:Matrix4|null, platformVel, ground:(x,z)=>y}`.
All motion is procedural/authored keys: gait cycles with planted feet (no sliding: stance foot locked in world, two-bone IK to ground, foot roll), pelvis bob/sway/rotation, counter-swing, lean into acceleration and turns, weight shift idle, breathing on spine/clavicles, smooth stance changes (stand<->crouch<->kneel<->prone through believable in-betweens: one knee, hand down, lower), spring secondary motion. The weapon is parented by the animator: shouldered at aim (butt seated in shoulder pocket, cheek to stock, hands on sockets by IK).
`a.play(name, opts)`: 'flinch','duck','shout','point','wave','chat','lookAround','hit' {bone,dir,force},'recoil' {amount},'climb','dismount','mountGun','throwDown'. `a.setHand('L'|'R', {obj|null, pos,quat, weight, pose})` overrides a hand target (COMBAT drives bolt and magazine work with it). `a.fingers(side, poseName, w)`.
`a.footstep` callback -> emits event 'footstep'.
### Ragdoll (MOTION) `src/human/ragdoll.js`: `new Ragdoll(ctx, rig, {velocity, hitBone, hitPoint, impulse})`, starts from the current pose and velocity, joint limits, briefly motorised toward the last pose then limp, settles and sleeps, collides with STATIC+VEHICLE. `blast(center,radius,strength)`.
### ctx.trucks (TRUCKS)
`trucks.list[i] = {id, name, root:Object3D, body, seats:[{id:'driver'|'passenger'|'bed1'|'bed2'|'gun', node:Object3D (hip point, +Z facing), pose:'drive'|'sit'|'gunner', occupant:null, exit:Vector3 local, door}], speed, state:'driving'|'braking'|'stopped'|'disabled'|'burning'|'wreck', cover(threatPos)->[{pos,normal,height}], gun?:{yawNode,pitchNode,muzzle,grips,aim(point,dt),fire()}, onDriverDown(), steerAngle, wheels}`. 5 trucks, 4 seats each = 20 fighters. Truck index 1 carries the mounted gun (seats driver, passenger, bed1, gun). `trucks.alarm(pos)`; `trucks.halt()`.
Mission motion: lead truck starts x=+330 heading -X at ~8.5 m/s, ~26 m spacing; undisturbed the convoy halts with the lead at x=-62, ~15 m spacing, engines idling. On alarm while moving: speed up 2-3 s, then brake to a staggered halt; trucks never leave the field (|x|<380); trucks behind a dead truck stop or steer around. Damage: tire / engine / driver stops it; fuel tank or enough damage -> fire -> 4-9 s later explosion -> wreck burning with black smoke.
### ctx.enemies (ENEMIES)
`enemies.list[i] = {id, alive, state:'unaware'|'alert'|'cover'|'search'|'suppress'|'gunner'|'down', pos, truck, seat, human, animator, ragdoll}`, `enemies.remaining`. Hit volumes: per-bone capsules in ctx.hit with surface 'cloth'/'body' and part 'head'|'torso'|'arm'|'leg'. Head/torso = down; limb = wound: stagger/limp, second hit downs. Truck explosion downs occupants and anyone within ~6 m.
### ctx.player / ctx.combat (COMBAT+PLAYER)
`player = {pos, yaw, pitch, stance, vel, fatigue, heart, breath, eye:Vector3, aiming, human, animator, rifle}`; `combat = {scoped:0..1, zoom, elevationMils, windage, range, rounds, chambered, fire(), state}`. Test hooks: `player.debugSet({...})`, `combat.debugAim(point)`.
### ctx.fx (FX)
`impact({point,normal,dir,surface,energy})`, `muzzle({pos,dir,kind:'sniper'|'rifle'|'mounted', groundPoint})`, `trail(bullet)->handle{update(pos),end()}` (faint vapour + mirage wake), `dust({pos,vel,size,amount,color})`, `footPuff({pos,speed,surface})`, `wheelDust(emitterId,{pos,vel,amount})`, `glass({pos,normal,size,vel})`, `sparks`, `fire({parent|pos,size})->handle{set(k),stop()}`, `smoke({parent|pos,intensity,color})->handle`, `explosion({pos,vel,size})`, `scorch({pos,radius})`, `debris({pos,vel,count,kind})`, ambient blowing sand driven by ctx.wind.
### ctx.audio (AUDIO) all synthesised, positional, delayed by distance/343 automatically
`play(name,{pos,gain,pitch,delay})`, `loop(name,{pos|obj,gain})->handle{set({gain,pitch,rpm,load}),stop()}`, `resume()`. Names: rifleShot, rifleTail, boltUp, boltBack, boltForward, boltDown, casing, magOut, magIn, click, dryFire, breathIn, breathOut, breathHold, gasp, heartbeat, stepSand, stepGravel, cloth, proneDown, impactSand, impactRock, impactMetal, impactGlass, impactBody, tirePop, ricochet, bulletSnap, enemyRifle, mountedGun, explosion, fireLoop, engineDiesel (loop, rpm/load), engineStall, doorOpen, shout (formant-synth voice, no words), chatter, wind (ambient loop), dirtSlide.
### Events (ctx.events)
weapon:fired {pos,dir,shooter} | bullet:impact {hit,info} | bullet:pass {pos,dist} | enemy:hit {enemy,part} | enemy:down {enemy,cause} | enemies:remaining {n} | alarm {pos,confidence} | truck:hit | truck:tire | truck:disabled {truck,cause} | truck:fire | truck:explode {truck,pos} | physics:blast {center,radius,strength,up} | footstep {pos,surface,speed,who,foot} | player:stance {from,to} | mission:clear | mission:reset

## Budgets (high, 1080p, mid gaming GPU, 60 fps)
< 450 draw calls, < 2.5 M triangles in view, particles < 6000. LODs mandatory (convoy is 400 m away but seen at up to 25x zoom: pick LOD by projected pixel size, `ctx.lodScale` = tan(25deg)/tan(fov/2)). Player LOD0 <= 60k tris incl. ghillie cards. Fighter LOD0 <= 24k, LOD1 <= 7k, LOD2 <= 1.8k. Truck LOD0 <= 90k, LOD1 <= 20k, LOD2 <= 4k. Merge by material. Total public/assets <= 45 MB, no file > 15 MB, textures <= 2048 (WebP/JPG/PNG), GLB via Blender exporter. Boot < 10 s on a laptop SSD.

# UPDATE 2 (client change, overrides anything above that conflicts)
The client now wants a LARGER WALKABLE MAP with more enemies, buildings to enter and use as cover, rocks as cover, varied terrain, and a player HEALTH BAR: shots reduce it, death restarts the mission.
- `src/world/layout.js` (LEAD) is the map: MAP bounds (x -430..430, z -790..66: the player may walk everywhere, down TRAIL to the valley, across the road, beyond), SITES, ROCKS formations, KNOLL, wadiX/wadiDist/wadiMask (dry river bed), TRAIL, GARRISON, HOSTILES = 32 (20 convoy + 12 garrison; HUD starts at "32 HOSTILES REMAINING").
- `heightAt` now includes knoll, wadi, trail and level building pads (and is ~2x faster). Physics tiles cover the whole map.
- `ctx.solids` (src/core/solids.js): boxes, cylinders, ramps for walls, rocks, floors, stairs. `solids.resolve(p,r,h)` pushes a walker out of walls, `solids.floorAt(x,z,y)` gives the walkable ground incl. building floors, stairs and roofs (use it instead of heightAt for characters near sites), `solids.ceilingAt`, `solids.clear(a,b)` line of sight. Solids are automatically bullet-hittable and have static Jolt bodies.
- `ctx.nav` (src/core/nav.js): `nav.path(from,to)`, `nav.free`, `nav.nearestFree`.
- New module `sites` (src/sites/**, tools/blender/sites, public/assets/sites; agent SITES), initialised after world: `ctx.sites = { list:[{id, center, radius, posts:[{x,y,z,yaw,kind:'window'|'roof'|'door'|'wall'|'patrol'|'tower', cover:true, indoor}], interiors, pickups}] , coverNear(pos, r, threatPos)->[{pos:Vector3, normal, height:'low'|'high', site}] }`.
- Player: `player.health` 0..100, `player.damage({amount, from:Vector3, part})`, events `player:hit {amount, from, health}`, `player:down`, `player:heal`. Field dressings (pickups at sites) heal. On death: camera slump, fade, short beat, then full mission restart.
- Enemies now fire REAL aimed bullets with dispersion growing with range: from the ridge at 430 m a hit is rare (mounted gun more dangerous), within 150 m they are dangerous, cover works because their bullets are traced through solids/terrain/trucks. Hit on player capsule -> player.damage.

# UPDATE 3 (client change: arsenal, ammunition, ammo-dependent death physics and explosions)
- `src/core/ammo.js` (LEAD) is the single table: AMMO (mass, speed, drag, damage, penetration, ragdoll response, explosion kind, sound), WEAPONS (7 player weapons: bolt, dmr, amr, ar, ak, smg, rpg), GRENADES, START_LOADOUT, damageAt(). Do not hard-code any of these numbers. `layout.js` has CACHES and WEAPON_SPAWNS.
- Bullet hit info now carries `info.ammo` (AMMO key) and `info.speed`; fighters have 100 health and use damageAt(). `physics:blast` and explosions carry `{pos, kind:'he'|'frag'|'fuel'|'ammo', ammo}`.
- Explosions go through ONE function: `ctx.combat.explode({pos, ammo:'rocket'|'frag'|'fuel'|'ammobox', shooter, normal})` (COMBAT): line-of-sight-checked blast damage with falloff to fighters, player and trucks (`truck.blast({pos, ammo, k})`), fragment rays, `physics:blast`, `ctx.fx.explosion({pos, vel, kind, size, normal})`, sound. A truck's own fuel explosion uses the same function when available.
- New models (ARMORY agent): humans.weapon('dmr'|'amr'|'ar'|'ak'|'smg'|'rpg'|'rocket'|'frag'|'ammoCrate'|'weaponRack'), same axes and socket names as the sniper; automatics add nodes ChargingHandle/BoltCarrier, FireSelector, Magazine, sockets socket_muzzle, socket_eject, socket_gripR, socket_gripL, socket_butt, socket_cheek, socket_sight (eye point for aiming), socket_magGrab, socket_charge; rpg: Rocket node, socket_rocket, socket_backblast.
- Controls: 1-4 select weapon, scroll wheel (not scoped/aiming) cycles, G throws a grenade (hold to cook/arc), E interacts (ammo cache, weapon swap, field dressing), B fire mode. Right mouse = scope for snipers, sights for the rest.
- HUD addition: bottom right, same tiny lettering: weapon name, rounds in magazine / carried, grenades.

# UPDATE 4 (client changes, override anything above that conflicts)
- New sites `town` (30,-484, r 47: main street, square, 11 houses, water tower) and `farm` (122,-256, two houses). Plans in `src/sites/plan/town.js` (bld() makes a whole house from a few numbers). HOSTILES = 40. After changing a plan: `node tools/tests/sites/check.mjs town,farm` must say fail 0, then `node tools/blender/sites/dump.mjs`, `cd tools/blender/sites && python3 build.py <chunk ids> pack` (bakes live in /tmp/sites).
- The player owns all 7 guns from the start (`arsenal.pool`, `arsenal.own(id)`, `arsenal.choose(id)`, `combat.chooseGun(id)`, order GUN_ORDER). The Gun button or Tab opens `src/hud/gunmenu.js` (game paused); keys 1-7 pick directly. Guns on the ground give ammunition only.
- Resolution: `pipeline.resize` renders at the screen's density up to `settings.maxPx`; `dynres.js` sheds hidden costs (`ctx.shed` 0..3) before resolution and never goes under `minPx`.
- People: Higgsfield scans in `src/human/outfits/scans.js`, built by `tools/blender/scan`.
- Working together: several agents share this folder. Edit only files you own. `git add` only your own paths and commit often. At most 2 headless browsers run at a time (tools/shot.mjs takes a slot), so keep runs short.

# Version 25 (against standstills)
- `src/fx/fireball.js`: phones march at most 3 fires in 44,000 pixels together (one alone 64,000) with 26 steps or fewer; `warm()` builds the shader behind the loading screen (`src/core/warm.js`).
- `src/core/dynres.js`: three frames in a row over 0.4 s switch everything expensive off and go to the smallest size at once.
- `src/main.js`: in the live game every part runs on its own, a part that fails is noted once in `game.errors` and the rest goes on. `ctx.frameOnce(gap)` is one turn. The longest stop is kept under `lr.stop` and shown in Settings.
- Tests: `node tools/tests/core/dynres.test.mjs`, `node tools/shot.mjs tools/tests/fx/freeze.mjs --q high --w 393 --h 760 --touch --url "?phone=1&seed=3"`.
