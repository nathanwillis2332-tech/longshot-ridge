# Audio
Everything but the footsteps on sand, dirt and leaves is synthesised by `synth.js` (rendered once in `worker.js`), played by `index.js`. Nothing sounds before `ctx.audio.resume()` runs inside a user gesture (first click/key/touch also triggers it). In headless or without WebAudio every call is a silent no-op.

Footsteps are recordings: `public/assets/sound/steps.dat` (7 on sand, 9 on hard dirt, 8 on leaves), cut by `tools/audio/steps.py`. Steps built from short ringing tones sound like wading, because a bubble is a short ringing tone. `tools/tests/audio/steps.mjs` counts such tones in every step and must find none. Until the file is there `stepSand` of `synth.js` is heard.

## API
`play(name, {pos, gain=1, pitch=1, delay=0})` positional, delayed by distance/343, low-passed by distance and by walls (`ctx.solids.clear`), returns a voice with `kill()` or null.
`loop(name, {pos|obj, gain, pitch})` -> `{set({gain,pitch,rpm,load}), stop()}`; `obj` is an Object3D and is followed. Loops created before `resume()` start afterwards.
`resume()`, `setIndoor(0..1)` (automatic from `ctx.fx.indoors(camera)` when nobody calls it), `setMuffle(0..1)` (low health / dizzy), `setVolume(0..1)`, `names()`, `stats()`.

## Names
rifleShot (starts rifleTail by itself; `{tail:false}` to suppress) rifleTail boltUp boltBack boltForward boltDown casing magOut magIn click dryFire breathIn breathOut breathHold gasp heartbeat stepSand stepGravel stepWood stepConcrete stepStone cloth proneDown dirtSlide impactSand impactMud impactRock impactMetal impactGlass impactWood impactBody tirePop ricochet bulletSnap wallSlap enemyRifle mountedGun explosion ignite engineStall doorOpen shout chatter playerHit heal. 

Arsenal: smgShot arShot akShot dmrShot amrShot (softened crack-less thump versions are used automatically beyond 110 m; `bulletSnap` supplies the crack) rocketLaunch rocketLoad explosionHE explosionFrag explosion (= fuel) cookoff (7 s) fragPin fragBounce arMagOut/In akMagOut/In smgMagOut/In dmrMagOut/In amrMagOut/In chargeBack chargeForward boltSlap emptyClick cacheOpen ammoRefill weaponSwap bodyFall ({surface} picks the hard version for wood, mud, concrete, rock, metal).

Loops: rocketFly engineDiesel (rpm, load) fireLoop wind palmRustle sheetCreak.

## Events handled here (callers do not need to play these)
| event | sound |
|---|---|
| footstep {pos,surface,speed,who} | step* by surface, plus cloth when the player runs |
| bullet:impact {hit,info} | impact* by hit.surface |
| bullet:pass {pos,dist} (not the player's bullets) | bulletSnap |
| weapon:fired {pos,shooter,kind} | `AMMO[ammo].sound` when the event (or its bullet) carries `ammo`; otherwise rifleShot for 'player', mountedGun when kind is 'mounted', else enemyRifle. Own shots duck the world and get a valley echo; automatics get it once, after the burst |
| physics:blast {pos or center, kind} | he explosionHE, frag explosionFrag, fuel explosion, ammo explosionFrag + cookoff. Without `kind` nothing is played |
| truck:explode, truck:tire, truck:fire | explosion, tirePop, ignite (whoosh) |
| player:hit / player:heal / player:down | playerHit + ducking / heal / low playerHit |
| player:stance | proneDown when going prone, else cloth |
| game:pause, mission:reset | suspend or resume, stop one-shots and clear muffle |

Wind, palm rustle and creaking sheet metal run by themselves and follow `ctx.wind`. Wall slap-back after cracks and shots near buildings is automatic. World sounds duck for about 1.5 s after the player's own shot.

**No double triggering:** if a caller plays a sound directly and also emits the event in the same tick at the same place, only one is heard; the event wins when it knows a better name (wood, mud brick).

## Callers must play
bolt*, casing, mag* and all magazine/charging names, fragPin, fragBounce, rocketFly loop, rocketLoad, cacheOpen, ammoRefill, weaponSwap, bodyFall, click, emptyClick, dryFire, breath*, gasp, heartbeat (PLAYER physio), ricochet, shout, chatter, doorOpen, engineStall, dirtSlide, engineDiesel loop, fireLoop (two loops within 3 m are merged).

## Checks
`node tools/tests/audio/render.mjs [names]` writes WAVs to shots/fx-audio/wav, `python3 tools/tests/audio/analyze.py [names]` prints levels and draws spectrograms.

## Space
Own shots are answered by the ridge face (or, from the ridge, by the far hills): a dull copy that comes back after the way there and back at 343 m/s. Outdoors the walls around the listener are measured every 0.6 s (`stats().street`, 0 desert to 1 narrow street) and feed the short room reverb a little; indoors it takes over fully and the desert reverb steps back. `setPaused(on)` freezes everything.
`tools/tests/audio/mix.mjs` records the real mix in the browser and checks delays, levels, muffling and reverb.
