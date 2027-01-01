# Longshot Ridge: how it is built

Browser game, plain ES modules, no TypeScript. Three.js r188 (WebGL2, GLSL), Jolt Physics, Vite. One shared game, three modes (Mission, Waves, Zombies), three maps (desert, city, jungle).

## How a page starts

1. `index.html` shows the loading screen. `vite.config.js` puts in the name and colours of the mode the site was built for (GAME_MODE, `src/modes/<mode>/page.json`).
2. `src/main.js` keeps the browser from zooming, then calls `loadMode()` from `src/core/mode.js`: `?mode=` in the address decides, else the mode of the build. First the mode's values are loaded, then its parts.
3. `src/game.js` is the game: it downloads the art packs of this mode and map, sets up the modules one after the other and runs the loop. `window.game` is `ctx`, the object every module gets.

Mode and map are chosen when the page loads; choosing another one on the start screen loads the page again. Files may therefore read `mode` and `MAP_ID` at their top level.

## Folders

| Folder | What is in it |
|---|---|
| `src/core` | mode, map, settings, ammunition and guns (`ammo.js`: the only table), assets and packs, input, solids, navigation, hits, points and ranks |
| `src/world`, `src/city`, `src/jungle` | ground, sky, sun, air, plants, water, streets and houses of the maps, small things near the viewer (`world/pieces.js`); `world/layout.js` picks the plan of the map |
| `src/sites` | buildings of the desert and all furniture; `ruin.js` lets walls break and houses fall, `breakables.js` what can be shot to pieces |
| `src/fx`, `src/audio`, `src/physics` | particles, fire, marks (see Hits and fires); synthesised sound (made in a worker; footsteps are recordings, `sound/steps.dat`); Jolt |
| `src/human` | bodies, clothes, guns in the hand, animation (`animator.js`, `motion/`), ragdolls |
| `src/player`, `src/combat`, `src/hud`, `src/weapons` | the player, shooting and explosions, everything on the glass, crates and guns lying about |
| `src/trucks` | the five pick-ups and the convoy |
| `src/enemies` | what all enemies use: the pool of places on the map (`places.js`), finding ways round (`tactics.js`), houses, hit volumes, bursting bodies |
| `src/soldiers` | soldiers, who stands where this time (`deploy.js`), their squads, fire teams (`teams.js`, `command.js`) and trades, civilians, camels and donkeys: Mission and Waves |
| `src/waves` | clock, card, keys and result page of modes with waves: Waves and Zombies |
| `src/net` | two players, see "Two to four players" below: the line (`link.js`, its two ways `room.js` and `direct.js`, `address.js`), the room before the game loads (`door.js`), packing (`wire.js`), what may come over the line (`rules.js`), what the host believes (`judge.js`), what the two do for each other (`team.js`), what both kinds of game share (`duo.js`), the friend's body (`mate.js`). The rest is in `soldiers/duo.js` and `modes/zombies/duo.js`, the picture in `hud/team.js` and `hud/duo.js` |
| `src/modes` | one folder per mode, see `src/modes/README.md` |
| `public/assets` | shared art; `public/assets/modes/<mode>`: art of one mode |
| `tools/blender`, `tools/city`, `tools/jungle`, `tools/textures` | scripts that make the art |
| `tools/tests` | checks, see below |
| `relay` | the room service for two players, a program of its own that runs at Cloudflare (`relay/README.md`) |

Shared code never asks which mode is played: it reads `mode.<value>` or calls `mode.<hook>?.()`. `assetUrl('human/lods.dat')` gives a mode's own version of a file when its `files.json` lists it.

## Building

`tools/build.mjs [mode]` runs Vite with GAME_MODE and then `tools/pack.mjs`, which folds `dist/assets/<folders>` into packs of at most 14 MB, sorted by who needs them: everybody, one map, one mode, or both. The page downloads only the packs of its mode and map. JavaScript is split into `mode` (read first, with the way to the room of two players), `three`, `game`, `soldiers` and small files per mode. **`core/mode.js` and `core/map.js` must stay out of the big files**: a file that reads `mode` before `loadMode()` has filled it gets an empty one. Mode values (`index.js` and what it imports) may not import shared files for the same reason.

What a mode keeps on the device begins with its own letters (`SAVE` in `core/mode.js`): `lr.` on a mode's own site, as always; `lrz.` for Zombies everywhere; `lrm.` and `lrw.` for Mission and Waves on another mode's site. The chosen map (`lr.map`) is shared.

## Tests

| Command | What it does |
|---|---|
| `npm run test:unit` | checks without a browser, seconds |
| `npm test` | those and the finished build in a browser |
| `node tools/tests/run.mjs --list` | what would run; `--only waves,crate` picks some |
| `node tools/tests/modes/record.mjs`, `compare.mjs`, `screens.mjs` | is a build the same as another one: shaders, a scripted fight step by step, pictures, every text on the screen |
| `node tools/shot.mjs <script> --w 1280 --h 720 --url "?mods=world,trucks" [--mode waves] [--q low]` | starts the game without a window and runs a script against it |

Parameters for tests: `auto=0` (the clock only moves with `game.advance(seconds)` or `game.update(dt)`, `game.draw()` paints), `bot=1` a scripted player, `god=1`, `seed=`, `q=high|medium|low`, `phone=1`, `touch=1`, `map=`, `mode=`, `wave=`, `guide=0`, `nowarm=1`. `game.freeCam = true` frees the camera: every module that moves it must then leave it alone. `game.errors` must stay empty.

## Conventions
Metres, seconds, radians. Y up. Valley/north = -Z, east = +X. Player starts at about (0, h, 26) on the ridge and walks to the lip at z~0. Road runs along X near z=-430 (distance ~430 m, drop ~54 m).
Convoy enters from the right (+X) and drives toward -X. A ruined mud-brick house stands beside the road near x=-95.
Ground: `src/world/height.js` (heightAt, normalAt, roadZ, roadPoint, surfaceAt, gravelAt, raycastTerrain). It is the only ground truth.
Objects with a "front" face +Z in local space, Y up, so their left is +X and right is -X (humans, rifles, trucks).
Sun: `src/world/sun.js` (`SUN_DIR` moves through the day: read it, never copy it). Colours: linear workflow, textures tagged sRGB, albedo in realistic range (sand ~0.45-0.55 linear, never > 0.8).
All lit surfaces use MeshStandardMaterial / MeshPhysicalMaterial (extend with onBeforeCompile, always set customProgramCacheKey, chain any existing onBeforeCompile). World patches THREE.ShaderChunk globally so shadows, aerial haze and sky ambient apply automatically. Raw ShaderMaterials include `ATMOS_GLSL` from `src/world/atmos.js`.
Physics: `src/physics/physics.js` (ctx.physics: addBody, box, sphere, capsule, convex, trimesh, heightTile, sync, remove, impulse, preStep/postStep sets, LAYER). Raw Jolt at ctx.physics.Jolt. Free temporaries.
Hits: `src/core/hittables.js`. Register anything a bullet/rangefinder/camera should strike. Bullets call `hit.onHit(info)`.
Randomness: ctx.rng or makeRng(seed). Never Math.random() for gameplay or layout. Settings: ctx.settings (quality table in core/settings.js; every module honours low/medium/high).
Lifecycle: each module's index.js `export default async function init(ctx)` returns `{update(dt), lateUpdate(dt), preRender(dt), reset?()}`. Order: see MODULES in `src/game.js`. update = decide, then physics steps, then lateUpdate = pose/attach/camera, then preRender.
Restart (Enter) reloads game state via event 'mission:reset': every module listening must return to its initial state without leaking (or the lead reloads the page; keep state resettable where cheap).
Be defensive: another module may be absent or half built (`ctx.fx?.impact?.(...)`). Never leave a file that does not parse. No per-frame allocations in hot paths.

## What the modules give each other
### ctx.pipeline / ctx.world
`pipeline.render(dt)`, `pipeline.resize(w,h)`, `pipeline.depthTexture` (opaque depth, readable by fxScene), `pipeline.size`, `pipeline.exposure`.
Frame: sun shadow cascades -> ctx.scene into HDR half-float MSAA target -> ctx.fxScene (transparent soft particles, depth tested by hand against depthTexture) -> ctx.distortScene (materials write signed RG screen offset, additive, into a half-res target; used for heat haze/blast) -> composite: distortion, global scope mirage, bloom, tone map (filmic, soft shoulder), grade, light vignette/grain, AA -> screen.
`pipeline.scope = {active:0..1, haze:0..1, blurEdge:0..1, radial..}`: scope optics (soft dark corners, edge softness, slight CA) are done in the composite; combat sets values and draws the reticle itself.
Shadows: 3 cascades: around the player (sharp, ~12 m), around the camera (~90 m) and a FOCUS cascade: `world.shadowFocus = {x,y,z,radius}` set by combat to what the scope sees so convoy shadows are crisp at 400 m. In scope view cascades may be refit to the narrow frustum.
`world.addCollider`, rocks/poles/ruin are hittable ('rock','wood','sand'-coloured mud brick = 'rock') and have static bodies near the road. `world.coverNear(pos, r)` -> rock cover points.
`src/world/atmos.js` exports ATMOS_GLSL + `atmosUniforms` (sun dir/color, sky ambient, haze) + function applyAtmos(material).
### ctx.humans
`humans.create({role:'player'|'fighter', variant})` -> `{rig, root, height, setLod(0..2), setQuality, meshes, gear, headMesh, dispose(), update(dt,{wind,vel})}`. `rig` is `src/human/rig.js` Rig (skeleton.json: names, joint positions, IDENTITY rest rotations). GLBs are authored in the rest A-pose of skeleton.json with vertex groups named like the bones. Cloth/ghillie/strap sway: vertex shader + spring values driven by update().
`humans.weapon('sniper'|'carbine'|'lmg'|'mountedGun')` -> Object3D clone, +Z muzzle, +Y up, origin at the pistol grip. Sniper named nodes: BoltHandle (rotate about its own +Z to lift ~70 deg, slide -Z 0.10), Magazine, Trigger, BipodL, BipodR (rotate.x to deploy; userData.deployed/folded angles) and empties socket_muzzle, socket_eject, socket_gripR, socket_gripL, socket_butt, socket_cheek, socket_scopeEye, socket_boltGrab, socket_magGrab. Until the GLB exists use these numbers: length 1.24, butt z=-0.36, muzzle z=+0.88, bore y=+0.065, gripL z=+0.34 y=+0.02, scope axis y=+0.125 eye z=-0.10, bolt knob (-0.055,0.055,-0.055), mag z=+0.09 y=-0.03, bipod pivot z=+0.52. Carbine: length 0.88, butt z=-0.30, muzzle z=+0.55, gripL z=+0.27. Magazine/casing/loose round are separate nodes too. Casing model: `humans.weapon('casing')`.
Hands: finger poses 'relaxed','rifleGripR','rifleGripL','boltR','magL','fist','flat','wheel' belong to the Animator.
### Animator `src/human/animator.js`
`const a = new Animator(ctx, rig, {seed, scale, style})`; `a.update(dt, s)` with persistent state object `s = {pos:Vector3 (feet on ground), yaw, vel:Vector3 (world), stance:'stand'|'crouch'|'kneel'|'prone'|'sit'|'drive'|'gunner'|'crouchCover', aim:0..1, aimDir:Vector3, look:Vector3|null (world point), fatigue:0..1, breath:{phase,depth}, weapon:Object3D|null, weaponHold:'ready'|'low'|'shoulder'|'sling'|'none', seat:Matrix4|null, platformVel, ground:(x,z)=>y}`.
All motion is procedural/authored keys: gait cycles with planted feet (no sliding: stance foot locked in world, two-bone IK to ground, foot roll), pelvis bob/sway/rotation, counter-swing, lean into acceleration and turns, weight shift idle, breathing on spine/clavicles, smooth stance changes (stand<->crouch<->kneel<->prone through believable in-betweens: one knee, hand down, lower), spring secondary motion. The weapon is parented by the animator: shouldered at aim (butt seated in shoulder pocket, cheek to stock, hands on sockets by IK).
`a.play(name, opts)`: 'flinch','duck','shout','point','wave','chat','lookAround','hit' {bone,dir,force},'recoil' {amount},'climb','dismount','mountGun','throwDown'. `a.setHand('L'|'R', {obj|null, pos,quat, weight, pose})` overrides a hand target (combat drives bolt and magazine work with it). `a.fingers(side, poseName, w)`.
`a.footstep` callback -> emits event 'footstep'.
### Ragdoll `src/human/ragdoll.js`: `new Ragdoll(ctx, rig, {velocity, hitBone, hitPoint, impulse})`, starts from the current pose and velocity, joint limits, briefly motorised toward the last pose then limp, settles and sleeps, collides with STATIC+VEHICLE. `blast(center,radius,strength)`.
### ctx.trucks
`trucks.list[i] = {id, name, root:Object3D, body, seats:[{id:'driver'|'passenger'|'bed1'|'bed2'|'gun', node:Object3D (hip point, +Z facing), pose:'drive'|'sit'|'gunner', occupant:null, exit:Vector3 local, door}], speed, state:'driving'|'braking'|'stopped'|'disabled'|'burning'|'wreck', cover(threatPos)->[{pos,normal,height}], gun?:{yawNode,pitchNode,muzzle,grips,aim(point,dt),fire()}, onDriverDown(), steerAngle, wheels}`. 5 trucks, 4 seats each = 20 fighters. Truck index 1 carries the mounted gun (seats driver, passenger, bed1, gun). `trucks.alarm(pos)`; `trucks.halt()`.
Mission motion: lead truck starts x=+330 heading -X at ~8.5 m/s, ~26 m spacing; undisturbed the convoy halts with the lead at x=-62, ~15 m spacing, engines idling. On alarm while moving: speed up 2-3 s, then brake to a staggered halt; trucks never leave the field (|x|<380); trucks behind a dead truck stop or steer around. Damage: tire / engine / driver stops it; fuel tank or enough damage -> fire -> 4-9 s later explosion -> wreck burning with black smoke.
### ctx.enemies (soldiers: src/soldiers/index.js)
`enemies.list[i] = {id, alive, state:'unaware'|'alert'|'cover'|'search'|'suppress'|'gunner'|'down', pos, truck, seat, human, animator, ragdoll}`, `enemies.remaining`. Hit volumes: per-bone capsules in ctx.hit with surface 'cloth'/'body' and part 'head'|'torso'|'arm'|'leg'. Head/torso = down; limb = wound: stagger/limp, second hit downs. Truck explosion downs occupants and anyone within ~6 m.
### ctx.player / ctx.combat
`player = {pos, yaw, pitch, stance, vel, fatigue, heart, breath, eye:Vector3, aiming, human, animator, rifle}`; `combat = {scoped:0..1, zoom, elevationMils, windage, range, rounds, chambered, fire(), state}`. Test hooks: `player.debugSet({...})`, `combat.debugAim(point)`.
### ctx.fx
`impact({point,normal,dir,surface,energy,ammo,speed,hit})` (always hand over `hit`, what `ctx.hit` returned: only then is it known what was struck and whether a mark can stay), `flight(bullet,from,dir,len)`, `caps()`, `stats()`, `muzzle({pos,dir,kind:'sniper'|'rifle'|'mounted', groundPoint})`, `trail(bullet)->handle{update(pos),end()}` (faint vapour + mirage wake), `dust({pos,vel,size,amount,color})`, `footPuff({pos,speed,surface})`, `wheelDust(emitterId,{pos,vel,amount})`, `glass({pos,normal,size,vel})`, `sparks`, `fire({parent|pos,size})->handle{set(k),stop()}`, `smoke({parent|pos,intensity,color})->handle`, `explosion({pos,vel,size})`, `scorch({pos,radius})`, `debris({pos,vel,count,kind})`, ambient blowing sand driven by ctx.wind.
### ctx.audio all synthesised, positional, delayed by distance/343 automatically
`play(name,{pos,gain,pitch,delay})`, `loop(name,{pos|obj,gain})->handle{set({gain,pitch,rpm,load}),stop()}`, `resume()`. Names: rifleShot, rifleTail, boltUp, boltBack, boltForward, boltDown, casing, magOut, magIn, click, dryFire, breathIn, breathOut, breathHold, gasp, heartbeat, stepSand, stepGravel, cloth, proneDown, impactSand, impactRock, impactMetal, impactGlass, impactBody, tirePop, ricochet, bulletSnap, enemyRifle, mountedGun, explosion, fireLoop, engineDiesel (loop, rpm/load), engineStall, doorOpen, shout (formant-synth voice, no words), chatter, wind (ambient loop), dirtSlide.
### Events (ctx.events)
weapon:fired {pos,dir,shooter} | bullet:impact {hit,info} | bullet:pass {pos,dist} | enemy:hit {enemy,part} | enemy:down {enemy,cause} | enemies:remaining {n} | alarm {pos,confidence} | truck:hit | truck:tire | truck:disabled {truck,cause} | truck:fire | truck:explode {truck,pos} | physics:blast {center,radius,strength,up} | footstep {pos,surface,speed,who,foot} | player:stance {from,to} | mission:clear | mission:reset

## Walking, shooting and buildings

- `src/world/layout.js` is the map: bounds, SITES, ROCKS, CACHES, WEAPON_SPAWNS and more, one file per map behind it. After changing a desert plan: `node tools/tests/sites/check.mjs town,farm` must say fail 0, then `node tools/blender/sites/dump.mjs`, then `python3 build.py <chunk ids> pack` in `tools/blender/sites`.
- `ctx.solids` (`src/core/solids.js`): boxes, cylinders, ramps for walls, rocks, floors, stairs. `resolve(p, r, h)` pushes a walker out of walls, `floorAt(x, z, y)` gives the ground including floors, stairs and roofs (use it instead of heightAt near buildings), `ceilingAt`, `clear(a, b)` line of sight. Solids can be hit by bullets and have static bodies.
- `ctx.nav` (`src/core/nav.js`): `path(from, to)`, `free`, `nearestFree`.
- `ctx.sites = { list: [{id, center, radius, posts: [{x, y, z, yaw, kind: 'window'|'roof'|'door'|'wall'|'patrol'|'tower', cover, indoor}], interiors, pickups}], coverNear(pos, r, threatPos) }`.
- Player: `player.health`, `player.damage({amount, from, part})`, events `player:hit`, `player:down`, `player:heal`. Hostiles fire real bullets with spread growing with range; cover works because the bullets are traced.
- `src/core/ammo.js` is the single table: AMMO, WEAPONS, GRENADES, START_LOADOUT, damageAt(). Do not write any of these numbers elsewhere; a mode changes them in `arms`.
- Bullet hits carry `info.ammo` and `info.speed`. All explosions go through `ctx.combat.explode({pos, ammo: 'rocket'|'frag'|'40mm'|'fuel'|'ammobox', shooter, normal})`: damage with falloff behind cover, fragments, `physics:blast`, picture and sound.
- The player owns all eleven guns from the start (`arsenal.pool`, `own(id)`, `choose(id)`, `combat.chooseGun(id)`, order GUN_ORDER). Guns on the ground give ammunition.
- Resolution: `pipeline.resize` renders at the screen's density up to `settings.maxPx`; `dynres.js` sheds hidden costs (`ctx.shed` 0..3) before resolution and never goes under `minPx`.
- Who fights is settled once the player stands where he begins (`boot:progress` of `player`), on every `mission:reset` and `wave:start`. A soldier's `trade` (heavy, grenadier, radio, runner) is what he is and changes only in a new muster; `role` is what he does for his squad at the moment (`flank`, `there`).
- The bomb runner (`src/soldiers/charge.js`, Mission and Waves): branch `runs with the charge` of the behaviour tree, one at a time. `strikes()` decides whether a round meets the pack, `_packOff()` sets it off, `explosives.throwPack()` throws it: from then on it is a grenade like any other (hazard for everybody, ammo `charge`, sent to friends as `k`). Numbers per wave in `modes/waves/plan.js`, per difficulty in `modes/mission/fighters.js`.
- **Who is in a match** (`src/human/cast.js`, no three.js): a match loads only some of the bodies, at most 6 on a phone, on Low and with friends, 8 on a computer, chosen from the room (so that everybody sees the same people), the `seed` or chance. `man3` is always there (his hands are the player's). Fighters and people of the town have lists of their own; each kind of the dead has one or two bodies (`DEAD`). Bodies that are not always needed stay outside the packs as files of their own (`isSingle`, `tools/pack.mjs`). Test address: `?cast=elder,captain`. New body: `tools/blender/scan/people.sh`, then `lods.mjs` and `loose.py` (also with `zombies`), then its name into `cast.js` and, for the dead, `files.json` and `EYES`; check `humans/cast.test`, pictures `quality/lineup.mjs`.
- Two players: the host runs the game, the guest sends his steps and hits. A guest's game never decides who comes or when a wave ends ("Two players").

## Two to four players

One machine is the host: it runs the hostiles, trucks and waves. The others, up to three, show them as puppets. Each machine moves its own player, flies his rounds and decides what a blast or a bullet does to him. The line (`net/link.js`) has two ways: `say` (JSON lists, always arrive, in order) and `blurt` (Int16 packets, may be late or lost).

**Who is connected with whom.** Lines go only between the host and each guest: with three guests the host has three `Link`s in the same room, each with its own numbers, direct line and gate. Everything the host's machine keeps about one of them is a `Peer` (`net/peer.js`: line, gate, judge, clock, mail, what waits, his body); a guest has a single peer, the host. `DuoBase.cur` is the peer whose words are being worked on, and `judge`, `mate`, `head`, `link`, `hisIn` ... mean his then, else those of the first one. `mate` outside of that is the nearest friend on his feet; `mates` are all, `standing` those who are up, `mateAt(seat)` a certain one. Seats: 0 the host, 1 to 3 the guests, as the room gives them.

- `say(...)` at the host goes to all guests, `tell(peer => [...])` says it to each in his own words (whose kill it was: `d` and `T` say 1 or 2 only to him), `sayTo(seat, ...)` to one of them, whichever way he is reached.
- One guest to another goes by way of the host: `["to", seat, [..]]` (only helping up, thanks, ammunition, a mark that was hit), which the host weighs and hands on as `["of", seat, [..]]`. What a guest does and the others have to see (`a b k x`), his marks and his results the host passes on in the same way. The gate looks at what is inside by the rules of its kind, with a measure for each speaker.
- Places: behind the hostiles, the trucks and his own place the host's packet carries the other guests, 20 numbers each, the first one `2 + 16 * seat`, as they stand on the host's machine in this moment. So a guest sees another guest where the hostiles do, both ways late. All guests get the same packet.
- `pl` says who else is playing (with every whole state too); the guest makes or removes their bodies after it.
- Hostiles go for the nearest one, each with a leaning of its own of up to 30 % of the way so that not all pick the same; they change when another is 20 % nearer (`_nearer`). A squad keeps what it knows of each player apart (`squad.kn`), every player has his own `Visibility`.
- From three players on a wave is a quarter bigger for each more (`waves/clock.js`, `_for`); in Zombies 35 % more pressure for every friend (`crowd`).
- Joining: the game begins when the host and one friend have tapped. Whoever comes later gets `R` with `resume` alone with the host's place (`at`) and stands beside him, unhurt for 3.5 s. `left` and a place that ran out take the peer away, the rest play on.
- Load, four players, everything through the room: about 67 messages a second to the service from all together, 11 to 21 KB a second out of it (`net/party`).

**One clock** (`net/flow.js`, plain JavaScript). Everything sent carries the sender's clock (`performance.now()`). `Playhead` works out how long the line takes at best and how uneven it is, and says which moment of the other machine is being shown: one step (0.1 s) plus the unevenness behind the newest place, at most 0.45 s. It goes on evenly; after a gap it runs up to 2.5 times as fast until it has caught up, it does not jump. `Track` keeps the last ten places of one body and gives the place at that moment: between two of them, or a little further with his speed when nothing new has come (a man 0.15 s, a truck longer). What a new place changes about it melts away in 0.2 s. Hostiles, the dead, trucks with their riders and the friend all use the same moment, so they fit together.

**What happens, happens at its time.** The words (`d` somebody is down, `p` a movement, `s` a shot, `T` a truck, `x` an explosion ...) wait until the picture has come to the moment when they happened (`DuoBase._one`, `_due`). At once goes what concerns this player himself: damage, help, ammunition, his own hits (`ATONCE`, `_own`).

**Bundles.** `say()` only puts a message into the mail; `_send` hands everything over together, at most every 0.1 s, urgent things (`HURRY`) after 0.07 s: `["+", clock, moment shown, 80, [..], [..], 30, [..]]`; a number says how many milliseconds before `clock` the following ones happened. Places go ten times a second in one packet: hostiles, trucks, and at the end the host's own place. Who stands still is sent three times and then once a second, who is more than 120 m from every friend and not where one looks every other time (`_fresh`). When the line says `link.relayed`, the packet travels as text at the end of the bundle, because a relay counts every message: 10 to 11 a second from each player. About 4 to 5 KB a second to the guest, 1 KB back.

**The guest's own shots.** Marker, blood and sound are there at once, as always. When the hit is deadly beyond doubt (his own hits on him together at least 1.15 times his full health, no armour; in Zombies any clean head shot but the brute's), he also falls at once (`_expect`). Counting waits for the host's `d` (`_kept`): points, the number left. If no word comes within about two seconds, he stands up again and nothing has been counted.

**The whole state** (`=`, every four seconds and after a cut; `_all`, `_same`): who is alive, wave, trucks with tyres, fallen houses, crates, broken things, powers lying about. What differs at the guest is put right and counted in `game.duo.fixed`; if a man is missing he asks (`need`) and the host says anew who there is. Holes in walls are not part of it. A friend who has lost the line, or loaded the page again, joins the running fight (`R` with `resume`); only the first time a new game begins. `game` counts the host's games, so that both know whether it is still the same one. Pages with another version (`hi`, `v`) are told to load again.

**What they do for each other** (`net/team.js`, `hud/team.js`; the same in every mode). Helping up: who falls while the other stands bleeds for 40, 30 or 22 seconds (easy, normal, hard; `rules.bleed`), the other kneels within 2.2 m and holds E or the blue button for 4 s. The machine of the one who is down counts, so both rings show the same; letting go, a hit or 1.4 s without a word sets it back to nothing. He stands up where he lies with half his health. Nobody came: out for 20 s (`rules.out`), then back beside the friend; the end of a wave brings him back at once. All down = lost, as alone. Ammunition: H or the button gives a magazine or 15 % of the full reserve of the gun the other one holds, offered when he has under 45 % and stands within 2.8 m; what does not fit comes back. Marks: V or the button while a hostile is under the crosshair, 8 s, five at most; the first hit pays the shooter 50 and the spotter 30. Points: each machine counts its own player's; `score.total` is all together and is what the picture shows. A kill counts for the one who made it (`f.by`).

**The line** (`net/link.js`). Both pages are in a room of our own service (`relay/`, a Cloudflare Worker with one Durable Object per room, described in `relay/README.md`; its address is the one constant in `net/address.js`). `net/room.js` keeps the WebSocket to it, which works wherever web pages work: a signal every 2 s, given up after 6.5 s of silence, tried again after 0.2 s and then every 2 s; it looks at once when the page comes back to the front or the phone has another net. When both are in, the host offers a direct line (`net/direct.js`, WebRTC with public STUN servers, the room carries the signalling). After three answers in a row everything moves over to it (`link.relayed` = false); 1.6 s of silence or an error, and the next word goes through the room again; it is tried anew after 6, 20, 60 and 180 s. Nothing is lost on the way: each `say` has a number, stays with the sender until the other side has confirmed it, and is said again after a change of the way or a gap; the receiver puts them in order and drops doubles.

What the game hears from the line: `joined`; `wait` (the other one has been silent for 3 s, or the service says that he is off) and `back`, during which nothing is lost; `lost` after 8 s, then `joined` again when he is back (the guest's game waits meanwhile, the host's goes on, and he joins the running fight); `left` when he goes for good. The place in the room is kept for 2 minutes. Timers of the line use the real clock, also in checks that move the game's clock by hand.

**One room for all modes** (`net/door.js`). The page goes to its room before the game is loaded. The room knows what the host plays (`{ mode, map }`), the version of his page (`BUILD`, a hash of all files, the same on the three sites when they are built from the same state) and his address. A friend whose page is another mode or map goes there at once; if the version differs, he goes to the host's site, or loads again once, and is told if that does not help. The host picks another mode or map on the sheet (`DuoMenu.pick`) or after a round (`Another mode or map`): the room is told first, both pages load, and the room is still the same. The friend cannot pick. A friend is only sent to the addresses in `SITES`.

**The code** has a room of 6 letters (what the service knows) and a key of 12 (behind the `#` of the link, never sent to a server; the service sees a hash). By hand one types the room and the first 4 letters of the key: 10 letters instead of 18, about 900,000 possibilities, and after 5 wrong tries the room only opens to the whole key. Up to three devices with the code get a seat: each has a name (`lr.friend` in localStorage, the service sees a hash that is another one in every room), and for two minutes after a lost line only it gets its seat back. The service can read what passes through it; a direct line it cannot.

**What the host believes.** Every message goes through `Gate` (`net/rules.js`): kind, number and type of the parts, ranges, length, how many a second. What does not fit is dropped and counted (`duo.gate.no`), never an error; about 3,000 of those in a short time and the host cuts the line for good. Then the host weighs it (`duo._weigh`, `net/judge.js`, counted in `duo.judge.no`). From guest to host:

| Kind | What it is | What the host does with it |
|---|---|---|
| `hi` `in` `beat` | greeting with map and body, "I have tapped begin", still here | taken; a body only by a known name |
| `a` name, bag | a gesture | known gestures only, none that moves the body; what is called a direction must be one, a bone a bone |
| `gun` name | another gun in his hands | noted; at most 4 a second |
| `b` pos dir speed ammo first gun | a round leaves his gun | the gun must be in his hands (or was, 2.5 s ago), the round must be the gun's, the muzzle within 4.5 m of where he is or was in the last 24 packets (2.4 s), and after a gap in the line as much farther as he can have run, no faster than the gun fires (1.2 times, short bursts after a pause); speed from the table |
| `k` kind pos way who cooked | rocket, 40 mm, hand grenade | same: gun, place, rate, speed of the throw. The host's copy does no damage |
| `x` pos ammo ... | it goes off | once per launch, no farther than it can have flown; with several in the air the launch that fits best in direction and time is used up, not the oldest; a hand grenade not before its fuse; size, owner and truck are the host's. `ammobox` only at a crate that he has just shot at; one that went up at the host a moment earlier is no false claim, only nothing more to do |
| `f` man ammo speed energy dir part bone pos force | a hit | needs one of his rounds of this kind whose path (with its fall) passes the place, not older than its flight and 2 s; a round counts for five hits at most, two on the same man; the man must have been within 1.5 m (5 m on a truck, 3.5 m while he is thrown over and gets up) at the moment the guest says he was looking at (the bundle carries it; 0.35 s of play, never older than 4 s, never later than now; without a bundle: in the last 1.7 s); the part comes from the bone, a head not from under the chest; speed no higher than the table gives after that distance. Damage = `damageAt(ammo, speed, part)`, worked out here |
| `t` truck ... | a hit on a truck | a round that passes within 3.5 m, or a splinter of an explosion of the last 2.5 s nearby |
| `br` pos | a fuel drum goes up | only after one of his rounds or an explosion close to it |
| `up` 0/1, `thx`, `am` gun n, `back` gun n, `sp` man, `sh` man, `my` numbers | helping up, thanks, take these, no room, a mark, your mark was hit, my results | near enough, alive, no more than a handful, five marks at most, paid once and only after a hit the host has allowed; kills not above what fell, points not above what so many kills can bring |
| `to` seat message | something for another guest | `up` only within 5 m of him, `sh` only after a hit the host has allowed; the rest is between the two |
| `need` | somebody is missing at his side | the whole state is sent again, at most every 3 s |
| `bk` thing | his round has broken a door, a crate, a jug | only when it still stands and one of his rounds or an explosion has passed it |
| `ask` again/skip | a wish | shown to the host's player, nothing else |
| `g` `G` `Q` `H` `o` (Zombies) | burst head tears others, tears himself loose, power picked up, still choosing, no longer held | after a real head shot nearby; only when held or once a wave; only if it lies there; 45 s a break |
| `h` `over` `c` `again` `skip` `R` `W` `d` ... | damage to the other player, the end, a falling house, a new game, the next wave, who is there | not in the guest's list: dropped |

**When was it?** The host counts with the time on the guest's clock, moved to its own by the quickest packet of the last three seconds, never later than now, never more than 4 s ago and never backwards. So shots that arrive all at once after a gap are not taken for a gun that fires too fast; and nobody can claim more shots or steps than fit into the time that has really passed. A bundle is opened by the gate and every message in it checked and counted by itself.

Places of the guest (20 numbers): stance, gun and so on must exist; steps longer than a sprint allows (10.5 m/s, in Zombies 12 because of the perk; after a gap in the line what he can have run meanwhile, up to 4 s) are shortened, never outside the map; he can only jump to a start after a new game and to the host's side when he is back. Who is down stays down for the host until he was helped, his time is over or a wave has ended; until then his shots do not count. His health and his ammunition are his own machine's: the host cannot check them. His perks are believed up to what he can have picked by this wave.

The guest checks the host's messages in the same way (`fromHost`): types, tables, ranges, lengths, no names of its own events, lists that are as long as they say. He does trust their meaning: the host runs the game.

**A new message** needs a line in `net/rules.js` (`fromGuest`, `fromHost` or both), or the other side drops it without a word (`game.duo.gate.no` counts them); if the guest sends it, also a case in `_weigh` that says what the host believes of it. The events a host may start at the guest are listed there too (rule `e`).

Not possible here: two real phones in two networks, and the service as it runs at Cloudflare. The checks run two pages of one browser on one machine with the real code of `relay/src` in a small stand-in for Cloudflare (`tools/tests/lib/relay.mjs`); the same questions are asked of Cloudflare's own runtime in `relay/test`. Networks that forbid a direct line are played by a browser that may only use a relay for WebRTC (`net/line`).

## Where the enemies are

**The pool.** `ctx.places` (`src/enemies/places.js`) is made once per map, in 0.1 to 0.5 s, from what is there anyway: the firing posts of the buildings, both sides of walls, wrecks, crates and sandbags, boulders and trunks near the ways, doorways, folds in the ground beside roads and paths, and points along the streets (`WAYS` in the layout of each map). Desert about 800 places, jungle over 1,000, city about 7,000. A place is `{id, type, x, y, z, yaw, h, high, low, q, cov, site, indoor, crowd, post?}`: `type` window, roof, tower, door, wall, corner, wreck, stack, rock, tree, ditch or street (no cover); `h` metres over the ground; `high` hides a standing man, `low` can be fired over; `q` 0..1 how good; `cov` which approach it covers, bits of `COV` (ROAD the convoy, WAY how the player comes, SITE the middle of its settlement).

| Question | Answer |
|---|---|
| `near(pos, r, f?)` | all places within r metres that f accepts |
| `sees(p, point)`, `hides(p, from)` | can one fire at the point from there; is a crouched man there hidden from `from`. A line of sight each, so ask for a few, not for all |
| `spot(p, threat)` | `{pos, peek, stance, over, post, place}` as fighters take it, or null when there is no shot |
| `next(f, threat, {r, min, max, toward, around, f, like, spread})` | the next cover of fighter f against where the player really is: one of the best few by chance, never one that is taken or was given up a moment ago. At most seven places are looked at |
| `flank(from, target, {r, min, side, clear})` | places 50 to 130 degrees round the target as seen from `from`: `[{p, side: -1 or 1, turn}]`, best first |
| `watching(point, r)` | places that look towards a point, best first: for whoever holds him down |
| `way(rng, from, {r, n})` | a round through the streets |
| `choose(rng, list, weight)`, `taken(p, men, me)`, `lost(p)` | one by weight; somebody is there or on his way; gone with its house |

**Another part of it every time.** `shuffle(rng)` leaves two thirds of the map alone (`p.off`, cells of 3 m; three quarters of the places high up, which everybody would choose) for one run or wave. The groups and `next()` keep to the rest, `near`, `flank` and `watching` return everything and say so in `p.off`. `tac.cover` (trucks, single crates) prefers open cells as well.

**Who stands where.** `src/soldiers/deploy.js` runs before every run and every wave, with `dir.rng`: groups of 1 to 5 hold a settlement (`GARRISON`: `w` how much it matters, `main` one of these always, `max` men), lie in wait beside the road or the way down, or walk a round. First a lookout, then men whose fields of fire cross his. Nobody nearer than 95 m to the player, nobody in his sight nearer than 170 m, everybody able to walk away from where he is. The number of men and of each weapon (`ARMS`) never changes. A man's `o` then holds `{pos, yaw, post, site, near, round, place}`. The convoy starts up to 30 m further on and, in Mission, halts up to 20 m to either side. The dead rise from the same pool (`inTown`, `around` in `modes/zombies/enemies`). Two players: only the host draws, `_muster` sends the result.

`?seed=7` repeats a visit exactly: all of this comes from `dir.rng`, `f.rng` and the seed of the trucks.

**The city's open houses.** 75 of 303 can be entered: 18 large ones (`rooms` in `city/plan.js`), the Market Hall (`city/hall.js`) and 56 narrow ones (`city/narrow.js`), each one house of a row whose front stays as it was. `ROWS` names the rows; `openPart` picks the house (no bay window or corner tower in the way, level ground at the door), `narrow` builds hall, stairs, two rooms per floor and posts, up to four floors. A window says so by `open`; `fan` is the glass left at its top. Furniture is a chunk with `floorY`; its mesh is made when somebody comes within 42 m (26 m on a phone) and thrown away again. `sites/plan/fit.js` moves or drops posts that furniture blocks.

## The end of a round

- `src/hud/last.js`: with 3 or fewer left (`hud.n`) their places flash up for 4.5 s, first after 12 s and then every 12 s: a sign over each man or an arrow at the edge of the free part of the picture (`_room` knows where buttons and scope are), red signs on the compass (`compass.js` reads `hud.last.live`), one line through `hud.guide.note`. Put off while he sees all of them (on the screen, clear line, at least 16 pixels tall) or is trading hits. It reads only `enemies.list`, so it runs on the guest's machine too. Places are those of the moment of the flash, they do not follow.
- `src/hud/tally.js` counts for the page: rounds fired, rounds that hit (a bullet carries `at`, the moment it left, and `gun`; `enemy:hit` brings the `bullet`), the longest shot, kills by weapon, and the best moment, weighed by `mode.rules.moment`. A death by explosion belongs to the newest entry of `combat.explosives.log` (`t`, `n`), because people fall before the event `explosion` goes round; the points in both `score.js` files ask the same list.
- `src/hud/summary.js` is the page (best moment, table, kills by weapon, rank, buttons; two columns, one on an upright phone; only the middle would ever scroll), the class of the mode fills the table.
- Zombies, wave 10: `wave:clear` -> `modes/zombies/hud/victory.js` holds the clock of the break and shows the card -> keep going: the upgrade (`picker.js`), then the break; finish: `waves.finish()` (phase `done`, `mission:clear`) and the page of a won run. Two players: the host decides and sends `night:on` or `night:won`.

## What stands near the viewer

**One call for all of it.** `src/world/pieces.js` draws thousands of small modelled things in one draw call. Every piece is cut into groups of 32 triangles that lie in one integer texture; what is drawn is one list of groups with place, size, turn and colour, written anew when the viewer has gone half a metre or turned (`Near`, about 0.3 ms). Another piece or another level of detail costs no draw call. The pieces wear the surface shader of the buildings, so light, air and shadows are the same; they cast no shadow. Two sources fill the list:

- `src/city/kit.js`: details of the city's houses, modelled in Blender (`tools/blender/city/facade.py` makes `city/kit.dat`): surrounds, sashes, shutters, doors, shop fronts, balconies, brackets, corner stones, pipes, chimney pots, gable tops. Three levels, to 7, 16 and 24 m on High, less below that and on phones, farther through a scope.
- `src/world/litter.js`: what lies on the ground of city and desert town (`tools/blender/city/litter.py` makes `sites/litter.dat`). It follows from the place alone and has no collision; `mode.sites.litter` changes how much.
- **The player's body.** `human/operator` is one body with its own gloved hands (56,000 triangles near, the limit for the player is 60,000), made like the other people; `tools/blender/scan/project.py` first lays the drawn views over the generated model and puts their camouflage, webbing and stitches back into its atlas. `scanPlayer` (`outfits/scans.js`) splits helmet, face and scarf off as `player-ownhead`, which `player/index.js` hides while he aims. `BACK` in `combat/arsenal.js` says where the spare guns lie, by body (`humans.playerBody`).
- **Textured guns.** All eleven guns in `SKINS` (`outfits/weapons.js`) wear `armory/<gun>_skin.glb` with three pictures (colour; normal; roughness, metal or stippling, edges) over what `<gun>.glb` still holds: sight, scope, sling, moving parts, top of the magazine, sockets, and as level 2 a plain whole gun for far away and for the shadow. What stays is told by `KEEP` in `tools/blender/armory/outside.py`. To make one: `outside.py refs <folder> <gun>` draws both side views of the old gun without what stays (and `refs.json`, the box they were drawn on, kept in `tools/blender/armory`); paint over exactly these outlines; make a model of the two pictures (Rodin 2.5 gave straighter edges than Hunyuan, for 12.5 credits instead of 22); then `build.py <gun>` (`weapons/sniper.py` for the bolt rifle) and `skin.py model.glb <gun>`, in this order. `skin.py` lays the model on the old box, takes the magazine from what lies next to the old one, and brings the paints to the right depth (`FIT`: `tone`, `grip`, `soft`; repairs: `press` a stray bar flat, `barrel` round again, `ak_ribs`, `lid`). Side pictures do not show the top, and the top is what one looks along when aiming: look there first (`lid`). Dark greys come out of the graphics card's packing with a green or red tint, so the shader takes their colour away. An ammunition box of level 2 that is wider than the new one lays it in its own shadow (`BOX`). Skins are packed by `pack.mjs`, 13 MB for all eleven. On a phone their pictures are smaller (1024, 768, 512): about 1.6 MB of graphics memory a gun.
- **Scanned props.** Sandbags, sacks, hay, firewood, rubble and fallen bricks, drums, tyres and jars come from dense generated models: `tools/blender/sites/scans.py` (`bake <name> in.glb`, then `layers`, then `patch <sites.dat> ...`, always starting from a `sites.dat` without them or with them, every other shape stays byte for byte). Four shared pictures `public/assets/sites/scan0..3_[cn].webp` are layers of the same texture arrays as all walls, so they cost no draw call. In a vertex `aMat.x` is 76 to 79 for them (never 128 and more: the city folds such parts away, `city/trim.js`), `aMat.y` is four times the surface whose grain is laid over them up close, which keeps them sharp on a phone. City and jungle take their copy with `node tools/city/props.mjs` (`MAP=jungle` for the jungle). The farther levels of a thing must be made from its near one (`sites/levels`): modelled afresh with fewer pieces they come out as other stones in other places, and the middle level casts the shadow.
- **Guns.** One material for all (`src/human/outfits/weapons.js`): a vertex carries what it is made of, how much it is an edge, how open it lies and a seed; steel, wood, webbing and wear are worked out in the shader from `weapons/detail_hard.webp` (`tools/blender/armory/detail.py`). Engraved numbers are flat strips on the nearest level (`mark` in `tools/blender/armory/core.py`). Rebuild: `python3 build.py [names]` in `tools/blender/armory`, `sniper.py` and `guns.py` in `tools/blender/weapons`.

**The plain form.** `houseMesh()` still draws its simple form of each detail and marks it with its anchor (`src/city/trim.js`: `anchor()`, `piece()`, `free()`). The vertex shader folds the simple form up while its anchor is within reach, and the list holds the modelled piece in its place; both use the same numbers (`uKit`), so there is no gap and no double. Shadows come from the simple form. A hole in a wall is cut into the house's own mesh, so `render.kit.cut(e, x, y, z, r)` keeps the simple form around it; both kinds of ruins call it.
**Ledges, gutters, bays, corner towers, round dormers** make the outline of a house and are part of its mesh (levels 0 and 1): mouldings drawn along the wall and mitred at the corners (`mould`, `ledge`), house edges a little round with pieces broken off (`corner`), a tower of 24 sides.
**Rooms behind closed windows** (`src/city/rooms.js`): the glass finds in one picture sheet what the look through it meets, one read per pixel, to about 25 to 90 m depending on zoom and screen. Twelve rooms made by `tools/blender/city/rooms.py`, nobody in them. `mode.look.rooms` sets lamps and daylight.
**No repeats** (`src/sites/repeat.js`): each course of bricks, stones or setts takes its place in the picture from another course; render, sand and asphalt are pulled a little to and fro. No picture is read more often than before.
**Foam in the river** (`foamStrips` in `src/jungle/water.js`): a strip round everything that stands in the water, part of the water's own mesh.
**Shadows of far houses.** The widest shadow step draws all houses of a square of 110 m as one mesh while none of them is damaged (`block()` in `src/sites/render.js`): the fixed city views went from 230 to 630 draw calls down to 130 to 280 on High.
Checks: `sites/kit`, `world/litter` (node), `sites/near` (page).
## Hits and fires

| File in `src/fx` | What it does |
|---|---|
| `matter.js` | `matterOf(ctx, hit)`: one of 22 materials. A solid only says rock, wood or metal; this looks at its material, its part, its house (style, the house of a row, the window or shutter at that very place), the ground and the water over it. Kept on the solid (`solid.matter`) |
| `strikes.js` | one recipe per material: dust, grit, chips, sparks, and which mark in which size. Size follows `AMMO.fx` and the speed left. Puts everything into the pools, makes no objects |
| `ground.js` | everything painted on surfaces by reading the depth of the finished picture, in one draw call: holes (`assets/fx/marks.webp`, 16 pictures), scorch, craters, blood, smoke shadows, the glow of fires. A mark lights itself from the picture under it, so it suits day, dusk and night without knowing about them |
| `firelight.js` | light of fires: fires within 5 m of each other count as one. High has 3 lamps (explosion or strongest fire, muzzle flash, next fire), Medium, Low and phones 2; they are made at the start and never added to. Other fires get a painted glow |
| `src/trucks/burn.js` | how a wreck burns down: 32 s fully, out one by one until 124 s, a small flame until 230 s, smoke until 330 s |

**Marks go away** when their wall does: each knows its solid. Is it gone or cut up by a hole, `ground.js` looks for another solid at that place; without one the mark fades in 0.15 s. Trucks keep their own holes (`trucks/decals.js`), people none. Rounds into the same place widen the mark that is there. Both rings (small and large marks) let their last 28 and 6 marks fade before the place is used again.

| Most there can be | High | Medium | Low | Phone (High, Medium, Low) |
|---|---|---|---|---|
| Small marks, large ones | 320, 28 | 220, 22 | 120, 14 | 160, 120, 96; 16, 14, 12 |
| Puffs / sparks and grains / chips | 4500 / 3000 / 480 | 3030 / 2090 / 333 | 1770 / 1310 / 207 | by `particles` of the level |
| Fires of wrecks and puddles, flames in one picture | 40, 210 | 32, 140 | 22, 80 | 22, 80 |
| Glows in one picture | 6 | 4 | 3 | 3 |
| Smoke and dust, screens one over the other | 26 | 16 | 9 | 14, 11, 8 |

**Too much smoke in one picture** (`puffs.js`, `build`): the large sheets are thinned out first and the ones that stay grow denser, so a column keeps its body with fewer layers; the small puffs at its foot stay longest. The sum is a hard cap (1.6 times the number in the table), whatever the chance numbers of the puffs are. From 6, 4 and 1.6 screens on (phones 2.4, 2, 1.4) all of it is drawn at half resolution.

**What a phone pays** for 6 wrecks and 500 hits is counted in `fx/fight`: pixels times texture reads, at most 16 million a picture (measured: 10 with the wrecks, 13 after the hits).

The sheet of marks comes from `python3 tools/textures/marks.py` (arithmetic only; `--look` shows each on a wall). Checks: `fx/caps.test`, `fx/fight`; pictures: `fx/hits`.

## Light and the time of day

One number, `ctx.world.day.k`, runs from 0 (start of a game) to 1 (its end). Everything that has to do with light comes from it and from nowhere else, as uniforms: no shader is ever built for it.

- `src/world/daylight.js`: what the light looks like at chosen moments of the day, per map (sun, sky, clouds, haze, dust, mist, exposure). A mode may bring its own (`look.day`). `src/world/day.js` moves between them, turns the sun, the shadow axes, the light of the sky and the reflections (the same texture, redrawn one step per frame), and asks the mode how time passes (`mode.day`). `day.set(k)`, `?day=0.7` for tests.
- `src/world/sunpath.js`: the way of the sun over each map. The game and the bakes share it. Terrain, houses and crowns do not store "in the shade" but the height the sun must have to get there, so one picture is right for the whole day: `mask_near/far.webp` (R), `built.webp` (desert houses), `shade.webp` (city, jungle). After moving houses, dunes or trees run `tools/blender/world/bake.mjs near|far|built`, `tools/city/bake.mjs shade`, `tools/jungle/bake.mjs shade`. Where the shadow cascades end, ground and walls take the shade of houses from there (`lrFar` in `chunks.js`); its B channel says how far off the shading house is.
- Light in rooms is one byte per vertex (`aMat.w`), stored so that dark places get most of the steps; `sites/material.js` turns it into light. Desert: traced by Blender's Cycles through every window and door (`tools/blender/sites/light.py`, then `light.py write`; the shapes in `sites.dat` stay as they are). City and jungle: `sites/roomlight.js` works it out while a house is put together, its points spread over several pictures (`Mesh.fill`). Holes shot into walls add light in the shader (`uHole`, in Zombies `uGap`).
- What stands near the viewer (`world/pieces.js`) wears the same surface shader and so gets the same light, haze and time of day. It has no value per corner for a room's light: `world/litter.js` asks `roomLight` once for each thing that lies in a room and darkens its colour. Rooms behind closed windows take the light of the sky of the moment; `lit` in `daylight.js` says how many times as many of their lamps burn as by day.
- `src/world/shafts.js`: beams of light, High and Medium on a computer only: a picture of a third (Medium: a quarter) of the size walks through the shadow maps, not through the scope and not while `ctx.shed` is 1 or more. Banks of mist and smog (`LR_RICH`) likewise.
- Skies of city and jungle: photographs without their sun (`tools/blender/world/skies.py`); the shader puts the glow where the sun is and drifts the clouds.
- Two players: the host says `day.k` with every heartbeat of the line (`beat`, every 1.5 s; `net/rules.js` lets a number from 0 to 1 through, and only from the host), the guest's day follows it; between two of them, and before the first, it uses its own clock.
- Checks: `world/day`, `sites/light`; `world/light_views` makes pictures of the same places at any time of the day.

## How they fight together

**By level.** `src/soldiers/doctrine.js` is one table for Easy, Normal and Hard: size of a team, reaction, pauses, groups going round, grenades, rushes, calls. Numbers of men, hit points and damage are not in it. `f._how()` gives a man his column. The same for the dead is `src/modes/zombies/enemies/pack.js`, which also grows with the wave: sides they come from (`least`, `side`), a way round (`via`), where a runner can meet him (`meet`, `on`: along the free way ahead of him, `player.flow` is how he has been moving), waiting out of his sight for the others (`waits`, six seconds at most), leapers in twos (`twin`).

**Teams.** `teams.js`: a squad is split into teams of two to four with a leader and two pairs. A team is `set`, then `cover` (the other pair opens fire), then `move` (one pair runs, each man one move), then `set` again. `team.may(f, now)`: may he leave his place; if not, his pair is next. When the leader falls the team gets no orders for `lost` seconds. On Easy a team is one man and nothing of this applies.

**A soldier is put together from seven files** (`fighter.js` and the parts `life`, `assault`, `senses`, `wounds`, `orders`, `charge`). A name may exist once; a second function of the same name stops the game at the start with a message, because the later one would silently replace the first.
**Orders.** `command.js` (`dir.command`) looks at all teams that know where a player is four times a second: `_up` move up by pairs, `_round` one group round him while the others fix him (`ops`, also `squad.op`; `role` is `flank` on the way and `there` while they fire from the side), `_rush`, `_flush` (grenade), `_help` (the next team comes), `fell`/`_join` (fall back, join the next squad; `dir.reset` puts everybody back into his own). Whatever needs paths or lines of sight is a generator in `jobs` and does one piece per frame, only when no man has used that frame for his own thinking. What a man does with an order is in `orders.js` and in the tree of `brain.js`. Who covers (`f._covers()`) comes up sooner, fires longer and wider (`wide`). `command.ranging(k)` makes the first rounds of a fight go wide (`range`), `command.hush(k)` lets them fire over his cover after some seconds without a shot (`hush`).

**Two players.** Only the host gives orders. `squad.known` may be about either player; `command._who(k)` says which. A shout goes over the line as the movement `shout` with `{call}`; `calls.js` makes its sound on both sides. Event `enemy:call {enemy, kind}`.

**Under fire.** `src/player/pressure.js`: the first round that passes makes the player start, each further one in a hail counts a fifth of that; `player.pressure.k` (0..1) darkens the edges (one element, only its opacity changes) and dulls the sound a little. `command.passed(P, dist)` is what the soldiers can tell about it.

**Cost.** `tac.clear` asks a 1 m table of the ground, `nav.path` answers at once when two places are not connected (`_isle`), a search for cover is spread over three frames. `tools/tests/enemies/budget` prints milliseconds of work.

## Against standstills

- `src/fx/fireball.js`: phones march at most 3 fires in 44,000 pixels together (one alone 64,000) with 26 steps or fewer; `warm()` builds the shader behind the loading screen (`src/core/warm.js`).
- `src/core/dynres.js`: three frames in a row over 0.4 s switch everything expensive off and go to the smallest size at once.
- `src/game.js`: in the live game every part runs on its own; a part that fails is noted once in `game.errors` and the rest goes on. `ctx.frameOnce(gap)` is one turn. The longest stop is kept on the device (`stop`) and shown in Settings.
- Checks: `core/dynres.test`, `fx/freeze`.

## Budgets

Under 450 draw calls and 2.5 million triangles in view, particles under 6000. The convoy is 400 m away but seen at up to 25 times zoom: pick the level of detail by projected size, `ctx.lodScale` = tan(25 deg) / tan(fov / 2). Player up to 60k triangles. People 24k, 7k, 1.8k. Trucks 90k, 20k, 4k. Textures up to 2048, no file over 15 MB. `public/assets` was meant to stay under 45 MB; with three maps and three modes it is 156 MB, of which a player downloads 64 to 89 MB for one mode on one map.
