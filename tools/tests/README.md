# Checks

| Command | What it does |
|---|---|
| `npm run test:unit` | the checks that need no browser, in seconds |
| `npm run build`, then `npm test` | those, then the build in `dist/` in a browser (software drawing, one browser at a time: about half an hour) |
| `node tools/tests/run.mjs --list` | what would run |
| `node tools/tests/run.mjs --only waves,crate --verbose` | only some, by name or mode, with everything they say |
| `node tools/tests/run.mjs --base "http://127.0.0.1:8400/{mode}/"` | against builds that are served elsewhere |
| `node tools/tests/start.mjs waves` | does the build start in this mode, without errors, with a picture |

`CHECK_SLOW=3` triples the time limits. Chromium is looked for in `CHROME_PATH`, `PLAYWRIGHT_BROWSERS_PATH` and the usual places; `npx playwright-core install chromium` fetches one. `LR_SLOTS=1` allows one browser at a time on the whole machine (normally 2).

**A new check** is a file with `export default async ({ page, ev, shot, log, root }) => {}`; `ev(f, x)` runs in the page, where `game` is. Say `ok ...` or `FAIL ...` with `log`; a line that starts with FAIL or BAD, an exception or an entry in `game.errors` makes it fail. Chance (`Math.random`) runs the same way every time. A check of one mode adds `export const mode = 'waves'`. To make `npm test` run it, add a line in `run.mjs`.

**A check with two players** is a program of its own: `import { pair } from '../lib/pair.mjs'` and an entry with `own: 1` in `run.mjs`. It opens two pages in one browser (one place in the queue), joins them through `lib/relay.mjs` (the real code of the room service, `relay/src`, in a small stand-in for Cloudflare that needs no package and can cut, silence and restart the line), and moves both by one clock (`run(seconds)`), so that a slow machine changes nothing. By hand: `node tools/tests/net/share.mjs waves --base http://127.0.0.1:8080/ [--url "&map=city"]`; `node tools/tests/lib/relay.mjs 8787` alone starts the stand-in for `?relay=127.0.0.1:8787` (also with `npm run dev`; `?build=x` pretends another version of the game). `rtc: 'blocked'` in the options forbids a direct line.

## In `npm test`

`enemies/runner` (Mission, Waves): the bomb runner comes, throws his pack and gets away; a round into the pack sets it off, one into the head does not.

Without a browser: `humans/cast.test` (who is in a match, every body complete), `combat/arsenal.test`, `ballistics.test`, `hits.test`, `pure.test` (guns, bullets, sway), `sites/check` (every room, door, stair and post of the desert can be walked), `sites/light` (light baked into rooms on all three maps), `sites/levels` (near, middle and far version of a prop are the same thing in the same place), `sites/sandbags` (nobody looks through a wall of sandbags), `motion/sway`, `motion/deaths`, `motion/treads` (cloth, falling, feet on stairs), `core/dynres.test` (long stops make the picture lighter, a single hiccup does not), `net/rules.test` (two players: what is let through and what the host makes of the guest's shots, throws and steps), `net/relay.test` (the room service: coming in, a wrong key, a third player, places lost and regained, the host's reload, limits, rubbish), `net/link.test` (the line over it: nothing is lost or doubled when it is cut, silent, or changes between the room and the direct way), `net/flow.test` (two players: the clock of the other machine over an uneven line, where somebody is shown between two places, bundles).

| Mode | Checks |
|---|---|
| every mode | `start`, `enemies/first` (who is there when the first game begins, and how near), `touch/layout`, `world/day` (the time of day goes on, starts again, agrees with sun and shadow, builds no shader; men 300 m off stay readable), `fx/freeze` (an explosion must not stop the game) |
| two players | `net/line` (cut for 3, 20 and 90 s with no direct line possible, Waves; a direct line that breaks and a service that is gone, Mission), `net/room` (one room for all modes: another map, another mode, the code on another site, another version, leaving; Mission), `net/revive` (helping up, letting go, a hit, bleeding out, both down; Mission, Zombies), `net/share` (ammunition, marks, points of both; Waves), `net/hostile` (one hostile message for every rule of the host, nonsense, a third player; Mission, Zombies), `net/honest` (what a scripted guest hits is what counts at the host; Waves with 150 ms on the line, Zombies), `net/sync` (how far the two pictures are apart over a line with delay, jitter, loss and gaps, with limits), `net/again` (the line is cut or the page loaded again: the fight goes on; a wrong picture is put right; a sure hit that the host refuses) |
Without a browser: `combat/arsenal.test`, `ballistics.test`, `hits.test`, `pure.test` (guns, bullets, sway), `sites/check` (every room, door, stair and post can be walked: desert and city), `sites/open` (at least 60 houses of the city can be entered, drawn and fired from), `sites/kit` (the modelled details of the city's houses: drawn at every distance, nothing inside out, each at its anchor, the list fits on a phone, holes keep the plain form), `world/litter` (what lies on the ground: always the same, on the floor, thick along walls, less on a phone; on the jungle map the foam round what stands in the river), `enemies/deploy.test` on each map (who stands where on foot: another seed, other places; never near or in sight; as many men as ever; the answers of the pool of places), `enemies/same.test` in each mode (a second player sees the same enemies in the same places), `enemies/teams.test` (the rules of the fire teams alone: who may run, who takes over, what a level changes; what rounds passing close do to the player), `enemies/tactics.test` in the city (whole fights by script on the three levels: moves with a comrade covering, ways round, rushes on a reload, grenades at somebody who stays put; nobody stands about in the open, runs in circles or blocks a door; half a team falls back and joins the next; every muzzle is on its gun), `enemies/pack.test` in Zombies (from how many sides the dead come on each level, runners who cut you off, leapers in twos, screamers, waiting for each other), `motion/sway`, `motion/deaths`, `motion/treads` (cloth, falling, feet on stairs), `core/dynres.test` (long stops make the picture lighter, a single hiccup does not), `fx/caps.test` on High in the desert and on a phone in the jungle (each material answers a round in its own way, no pool grows over its cap in 500 hits with 6 wrecks, marks go with their wall, a hit makes no objects, leaves jump, a blast behind you leaves the smoke in front of you alone, a wreck burns down).

| Mode | Checks |
|---|---|
| every mode | `enemies/places` on each map (20 runs with 20 seeds: how many places are used, none in more than 40 % of the runs), `start`, `enemies/first` (who is there when the first game begins, and how near), `touch/layout`, `fx/freeze` (an explosion must not stop the game), `fx/fight` on a phone (500 rounds and 6 wrecks: no shader is built, all caps hold, what smoke and marks cost a picture), `end/last` (the last three flash up: not at 4, not at once, not in plain sight, never on a button), `end/summary` (a scripted run with real rounds; the check counts shots, hits, distances and guns itself and compares the page, which must fit five screens) |
| mission, zombies | `sites/near` in the city: details and litter in one draw call, no shader built on the way, a rocket's hole brings back the plain form, a new round stands them up again |
| mission | `animals/all`, `enemies/rocketview` (a rocket man whose cover hides you looks for a better place), `enemies/facing` (`enemies/broken.test`, without a browser: a number that is none never stops the game; people face the way they walk, and whoever shoots faces his target; also in Waves and in the city), `enemies/pressure` (what you see and feel under fire: the edges darken, you keep control, it costs no draw call; `PICS=1` for pictures), `civilians/town`, `sites/route`, `weapons/crate`, `weapons/heavy`, `audio/cover`, `audio/mix`, `audio/noworker`, `combat/aim`, `guns`, `items`, `recoil`, `pc`, `scope`, `touch`, `trucks/unit`, `trucks/bump` |
| waves | `waves/edge`, `waves/civil`, `waves/stops`, `end/duo` (two pages with a line made by the check: the guest sees the last three too) |
| zombies | `z/hard`, `z/guns`, `z/waves_edge`, `end/night` (the card after wave 10, both its buttons, its keys), `end/duo` (also: the host decides on that card, the guest follows) |

What each one looks at stands in its first lines. `PICS=1` with a check in `end/` makes pictures in `shots/end`. In `weapons/heavy` a line that says "weak" is left to chance (launchers past 150 m, rounds per truck) and does not count; `ALL=1` makes it count. The mission checks cover the shared game: guns, trucks, sound, controls.

## Not in `npm test`

**A line as it is outside** (`lib/line.mjs`): takes what the one page wants to send and gives it to the other one later, whatever carries it in the real game. `node tools/tests/net/sync.mjs waves --line relay --base http://127.0.0.1:8080/` measures one case; lines: `wifi`, `mobile`, `relay` (all in order), `bad` (1.5 s of silence every 20 s); `--pace host30|guest30|both30`, `--pause 1`, `--measure 1` for the numbers without limits (that also works with a build before `net/flow.js`).

`net/pics` (two players on a phone: `node tools/tests/net/pics.mjs mission --w 844 --h 390 --base ...`, also `--w 393 --h 760`) is started like the other checks in `net/`.

These make pictures or print numbers for a person to judge. Run them with

    node tools/shot.mjs tools/tests/<file> --q low --w 960 --h 540 [--mode waves] [--base http://127.0.0.1:8080/]

Pictures land in `shots/`. Without `--base` they use the development server (`npm run dev`, started when needed). `dev` = works only there, because it loads files of `src/` by itself. `node` = run it with plain `node`. Files in `z/` and `waves/` open their mode by themselves.

**Known to fail or out of date**

| File | State |
|---|---|
| `combat/states` | walks, vaults, stairs, healing: 7 of its lines still expect the speeds, health rules and yard of an early version; the other lines hold |
| `motion/numeric` (node) | feet and joints in every pose: going prone puts a forearm 4 cm into the ground (limit 3 cm), in the game since before the modes |
| `motion/ragdoll` (node) | bodies on slopes: joints stretch 4 to 5 cm in 4 cases (limit 4 cm), in the game since before the modes |

**Guns, player, controls**

| File | Shows |
|---|---|
| `armory/base`, `armory/lab` (dev), `humans/weapons` | the gun models from every side; `what=ar_R,ar_fp` picks |
| `armory/hand`, `combat/back` | every gun in the hands, at the sights, reloading; the spare guns on the back. `ONLY=ar,ak` |
| `armory/items` (dev), `armory/reach` | crates, racks, dropped guns; can each thing on the ground be reached |
| `combat/first`, `look`, `feel`, `indoor` | every camera, sights and screen state; doors, windows, cover. `ONLY=` picks groups |
| `combat/eye`, `steady` | eye behind the scope in each stance; how much the aim wanders |
| `combat/overlay` | start and pause sheet, mouse lock |
| `combat/boot`, `perf` | what is loaded; milliseconds per module |
| `combat/bot`, `mission` | a scripted player plays (`--url "?bot=1&god=1"`); `LIM=` seconds, `PICS=1` |
| `combat/restart` | three deaths and restarts: numbers before and after must match |
| `player/sprint`, `z/sprint` | seconds from shooting or aiming until he really runs |
| `combat/env`, `combat/font.py` | parts for others: test ground, letters of the screen |

**Enemies, people, bodies**

| File | Shows |
|---|---|
| `enemies/brain`, `life`, `ttk`, `pops`, `deaths`, `navmesh` (node) | decisions in a fight, six situations, how long a player lasts, jumping joints, bodies at rest, paths. `enemies/world` runs the fight without a browser, `probe` counts what looks stupid |
| `enemies/fights`, `horde`, `budget` (node) | the same scenes with many seeds, as numbers: `MAP=city node tools/tests/enemies/fights.mjs 10 easy,normal,hard cover,camper,near,open` (soldiers; `GAME_MODE=waves` too), `GAME_MODE=zombies ... horde.mjs 8 hard stand,run 3,8` (the dead; the last number is the wave), `budget` = milliseconds of work with everybody in the fight. Compare two states of the game with the same seeds, never one run alone |
| `enemies/fair` (node) | whole games from the start with an average scripted player: lives lost, hits and explosions per minute. Copy it and `world.mjs` into an older state of the game to compare: `MAP=desert node tools/tests/enemies/fair.mjs 6 easy,normal 90` |
| `enemies/pics`, `burst`, `wounds` | men using the houses (`PICS=a,b`); men near an explosion; limping, crawling, bleeding |
| `motion/arsenal`, `balance`, `enemies`, `poses` (node) | blast zones, how long a careless player lasts, the whole fight in numbers, joints per pose. `common`, `hooks` are parts for others |
| `motion/fight`, `mission`, `reset`, `scene`, `sheets`, `trucks` | the same in the page, with pictures (`SHEETS=stances,gaits`, `--url "?mods=humans,enemies&motionlab=1"`) |
| `humans/faces`, `line`, `pose` (dev), `range` (dev), `mem` | the people close up, in a row, in poses, at distance; memory (`--url "?mods=world,humans&lineup=1"`) |

**World, buildings, trucks**

| File | Shows |
|---|---|
| `sites/api`, `break`, `full`, `full2`, `shot1`, `slice` | building data, breakable things, the town with everything loaded, detail arriving in slices |
| `sites/inside` | the open houses of the city from the pavement and from inside, and the Market Hall (`HOUSES=b2,b187 VIEWS=door,up`) |
| `sites/cam` (`s.sh`), `rooms` (dev), `views` (dev), `scopes` (dev) | pictures from places you name (`SHOTS=`, `CH=`, `VIEWS=`, `WHO=`); `fresh` is their shared part |
| `sites/climb`, `tris`, `tune`, `vantage` (node) | rocks that can be climbed, triangles per prop, door positions, every sniping place and what it sees (`vantages` is the list) |
| `trucks/arms` (dev), `drive` (dev), `ground` (dev), `ride`, `mem` | damage by round, the drive and halt, wheels on the ground, sway, memory |
| `trucks/near`, `scope` (dev), `show` | the convoy close up, through the scope, one by one (`--url "?mods=world,trucks&truckshow=1"`) |
| `world/views` (dev), `casc` (dev), `stats` (dev), `mem`, `reset` | landscape pictures (`VIEWS=a,b`), shadow steps, draw calls, memory (Linux), restart |
| `world/light_views` | the same places at any time of the day (`DAY=0,.5,1 VIEWS=wide,street,room,scope DIR=name`), with draw calls and triangles |
| `world/accuracy` (node) | how far the drawn ground is from the ground you walk on |

**Effects, sound, speed**

| File | Shows |
|---|---|
| `fx/*` | sheets of effects over time (`shots/fx/*.jpg`): `arsenal`, `arsenal2`, `explosion`, `fire`, `fire2`, `impacts`, `near`, `shot`, `truckhits`, `wind` by name; `checks`, `close`, `final`, `full`, `lowcheck`, `mission`, `mission3`, `round3`, `t1` in the game. Needs `--url "?mods=world,fx&fxlab=1"` where `fxlab` is used. `hits`: every round at every material, near and through the scope at 300 m (`WHAT=near,scope,rounds OUT=name`, desert; `range` is its shooting range). `PICS=1 fx/fight`: wrecks after 18, 75 and 150 s. `run.sh` runs one on a private copy, `sheet` is their shared part |
| `fx/bake/*.py` | make the smoke and fire pictures |
| `fx2/seq`, `misc`, `streamers`, `perf`, `reset` | explosions at three distances, strikes by surface, blowing sand; cost and leftovers |
| `audio/browser`, `phone`, `render` (last two node), `analyze.py` | every sound by name; loudness on a phone speaker; sounds as files, and their measurement |
| `player/ownhead` (all modes, runs with the others) | his own helmet is out of the picture while he aims and back afterwards: five guns, three stances |
| `armory/models.test` (node, runs with the others) | no gun or item has slivers between its parts; textured guns are complete |
| `audio/steps` (all modes, runs with the others) | footsteps on sand, dirt and leaves are the recordings and hold no ringing tones, which are heard as water; the wind does not rise when he walks |
| `audio/phone48k` (node) | start by one tap with a 48 kHz sound card: `node tools/tests/audio/phone48k.mjs <port or address> <word> <mode>` |
| `quality/views` | fixed views on every map: draw calls, triangles, pictures, to lay two builds side by side (`OUT=before PEOPLE=0 PICS=0`); `LOOK=1` takes places close to walls, windows and ground instead |
| `quality/calls`, `cpu`, `mem`, `pass`, `lib` | draw calls, time per module, graphics memory |
| `quality/tour`, `head`, `people`, `leak`, `shadowdbg`, `etc` (dev) | picture tour (`VIEWS=town,men`), faces, levels of detail, light leaks, shadow steps, texture packing |

**Waves**: `waves/all` (all ten waves in numbers), `waves/phone` (cards and texts on a small screen; add `--touch --w 440 --h 796 --url "?touch=1&phone=1"`).

**Zombies**

| File | Shows |
|---|---|
| `z/waves_all`, `z/fair` | ten waves by script (`FROM= TO= RATE= START=town`); can a plain player win (`AIM= HEAD= DIFF=`) |
| `z/around`, `z/rpg` | where the dead come from; what a rocket takes out of a house |
| `z/arms`, `back`, `bodies`, `one`, `gore`, `brute`, `horde`, `ruin`, `play`, `world` | pictures: the player with each gun, the dead close up, wounds, the big one, a crowd in the street, a falling house, a round as the player sees it, places |
| `z/waves_phone` | cards and texts on a small screen (like `waves/phone`) |
| `z/live`, `z/phone` (node) | the build running by itself and on a phone screen: `node tools/tests/z/live.mjs http://127.0.0.1:8080/` |
| `z/start` (dev) | an old saved start place must begin in the main street |

`modes/` compares two builds with each other: shaders, a scripted fight, pictures, texts.

The room service has checks of its own on Cloudflare's runtime: `cd relay && npm ci && npm test` (half a minute; GitHub runs them too).
