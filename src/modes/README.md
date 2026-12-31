# Modes

A mode is a folder with three files that every mode has, and whatever else only it needs.

| File | What it is |
|---|---|
| `index.js` | Its values: names, texts, rules, colours. Read before the game is loaded, so it may import nothing of the shared game except `core/map.js` |
| `parts.js` | Its parts that are built on the shared game: enemies, waves, cards, result page. Loaded right after `index.js`, only when the mode is played |
| `page.json` | Title, description and loading screen of the page |
| `files.json` | Only if it has art of its own: `own` = files under `public/assets/modes/<mode>/` that take the place of a shared file or come on top, `unused` = shared files it never loads |

`src/core/mode.js` puts both into one object, `mode`. Shared code reads values from it and calls its hooks; whatever a mode leaves out has a standard.

## The life of a mode

| Step | Hook | When |
|---|---|---|
| set up | `setup(ctx)` | before physics and world. Makes `ctx.waves`, `ctx.perks`, its own `ctx.score` |
| start | `crew` | list of modules `[name, load]` put between trucks and items: who is on the map. Each has `init(ctx)`, `update`, `lateUpdate`, `reset` like every module |
| | `fighters(ctx, dir, {wake})` | modes with soldiers: who fights this time. Returns `{muster, update?}` |
| update | `ctx.waves`, the modules of `crew`, and `update` of whatever `world.setup`, `player`, `combat` and `hudParts` returned | every step |
| reset | event `mission:reset {wave}`; `wave:start` between two waves | a new try |
| win | `cleared(ctx)` | the last enemy is down (standard: `mission:clear`). A mode without a last wave may end a run as won: `ctx.waves.finish()`, then `hud.sum.won()` (`modes/zombies/hud/victory.js`) |
| lose | `fallen(ctx)` | the player has been down for a few seconds (standard: start again) |
| end | `Summary` | class of the page at the end (`modes/mission/sheet.js`, `waves/sheet.js`): it fills the rows. Best moment, kills by weapon and rank come from the shared page (`hud/summary.js`), the counting from `hud/tally.js` |

## Values and hooks

| Name | What the shared game does with it |
|---|---|
| `heading`, `version`, `texts`, `keys`, `maps`, `page` | words on the start sheet, in the guide, at the foot of the screen |
| `line` | two players only find each other in the same line. `duo()` loads the class for two players |
| `soldiers` | true: hostiles talk, surrender ground in groups, civilians are about |
| `rules` | single numbers: `bleed` and `out` (two players: seconds until one who is down has bled out, and until he is back after that; standard 40, 30, 22 by difficulty, and 20), `hostiles`, `overAt`, `enterRestarts`, `crateWait`, `first`, `slots`, `back`, `tuning`, `trucks`, `towerMarksmen`, `anySecond`, `anyGun`, `plainTap`, `wander`; `moment`: what is remarkable at the end of a run (`far` metres, `row` kills in a row, `bang` down with one explosion; `hud/tally.js`) |
| `difficulty`, `starts`, `start`, `choices` | instead of the standard ones in `core/settings.js`; `choices` are further things to choose, kept on the device |
| `arms`, `spots` | changed numbers of guns and rounds (`core/ammo.js`), where guns lie about in the desert |
| `look` | light, sky, air, ground, walls, dust, blood: read by `world/`, `fx/`, `sites/`, `city/`, `jungle/`. `look.rooms` = the rooms behind the city's closed windows (`city/rooms.js`): `share` of them with a lamp, `lamp` how bright, `flicker` 1 = none burns steadily, `day` how much daylight they get |
| `day` | how the time of day passes: `{ minutes }` from start to dusk by playing time, or `{ waves }`: the day ends with this wave. Without it the light stands still (`world/day.js`) |
| `look.day` | light and sky of its own at several moments of the day, in the words of `world/daylight.js` (Zombies: the night). `look.exposure(settings)` is multiplied with its `expo`, `look.roomTint` colours the baked light in rooms |
| `people` | bodies of its own (`human/outfits/scans.js`) |
| `sounds`, `air`, `voices.js` | loudness table, what is always in the air, sounds of its own (listed in `modes/voices.js`, because the sound worker loads them too) |
| `sites` | `litter` how much lies about on the ground (1), `hollow` city houses, `lamps`, `deserted` town, what does not break (`solid`), walls that break its own way (`Ruins`) |
| `world` | `textures(T)`, `ground(ctx, tex)`, `setup(ctx, world, tex)` returning `{update, preRender}` |
| `convoy(ctx)` | which trucks come, where they halt, or where they were left standing |
| `player(ctx, player)`, `combat(ctx, C)` | something of its own in the player or the fight; returns `{update}` |
| `hudBelow`, `hudEvents`, `hudParts`, `ownScore`, `flag`, `group`, `badStart` | cards and numbers on the screen, marks on the compass |
| `sheetPicks`, `sheetPicks2`, `sheetShown`, `settingsLast` | more choices on the start sheet |

## A new mode

1. Copy the folder of the mode that is nearest to it, for soldiers `mission`, for waves `waves`.
2. Add it to `MODES` and to `loadMode` in `src/core/mode.js`, and give it a prefix in `SAVE` there.
3. Change values in `index.js` first; write parts only for what values cannot say.
4. Add `"build:<name>": "node tools/build.mjs <name>"` to `package.json`, the mode to `.github/workflows/checks.yml` and to `tools/tests/run.mjs`.
5. `node tools/tests/modes/record.mjs` for the other modes before and after: they must stay the same.

Zombies' desert buildings (`public/assets/modes/zombies/sites/sites.dat`) and bodies were made with slightly different versions of the scripts in `tools/blender`; those are in the branch `zombies` of the repository `longshot-ridge-waves` (commit c39eda9).
