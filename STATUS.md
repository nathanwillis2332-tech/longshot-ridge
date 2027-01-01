# Where the work stands

Read this first when you take over. Whoever changes something updates this file in the same commit (rule in `AGENTS.md`). Last updated: 1 January 2027 (New York).

## In one minute

- **All three live sites run `main` 3557598 since 1 January 2027, 3:25 PM** (pull request 7): Mission 40, Waves 28, Dead Waves 28. Checked on the live sites: no errors, `enemies/facing` green on Mission and Waves, a host on Waves and a friend on Dead Waves met in one room and fought together. Mission `dpl_4uz3hTBAzjUYZgi5xm4XWYQSMtPo`, Waves `dpl_Gqt3Rg9NEWnQ5iNE5m2ZByFgRdgH`, Dead Waves `dpl_B8iS9CRHsFYZaRx6wcLkeKsNuWkX`. Real phones: not reported yet.
- **Waiting for the owner: branch `gun-skins`, Mission 41, Waves 29, Dead Waves 29** (all guns textured), see Next piece: graphics. Pull request as soon as its full run is green.
- The owner merged pull requests 1, 2, 3, 4, 6 and 7 (5 is inside 6). **Nobody but the owner merges into `main` or pushes to it.** Vercel is his as well; on 31 December he had the two other sites moved ("Just fix the other games").
- **A merge into `main` updates only Mission by itself.** The Vercel projects `longshot-ridge-waves` and `dead-waves` are still connected to the old repository, their new versions were built by hand from `longshot-ridge` `main`. Until the owner connects them (each project: Settings, Git, disconnect, connect `longshot-ridge`), both need a new production deployment from `main` after every merge, and `longshot-dead-waves.vercel.app` has to be pointed at the new one (it is tied to the branch `zombies` of the old repository). All three must run the same version, else friends cannot follow from one to the other.
- To go back: the old deployments are still there. The version before this one (`main` 9ed4d83): Mission `dpl_4PYe75X7vVCGc6YxyMQRAymwWuXg`, Waves `dpl_EaBckwLLQQcAhc1MNqcWaJJ8c1a6`, Dead Waves `dpl_4GGJtT15q9nqCqTS88vsGaZpqj5k`. Before that (`main` 5da9613): Mission `dpl_A1s14fb5HyQoTCJiDFT76AAYDqFx`, Waves 23 `dpl_6gK1ABNa6Ft1quRadH4iA24mt7D2`, Dead Waves 23 `dpl_7i3M84r2wtRC8VuNGpnD4zosq4Aj`. From before the move: Waves 13 `dpl_5SHi4NteBrT6t7wN68xLYMKdSDSR`, Dead Waves 13 `dpl_Ejcz83vb6SaugY4dZhfEiLHjksjX`. Set in Vercel: GAME_MODE `waves` and `zombies`; in `dead-waves` the ignored build step lets only `longshot-ridge` through (before: only the branch `zombies`).

## Taking over

1. Clone the repository, `git switch next`, `npm ci`, `npm run dev` (Mission; add `?mode=waves` or `?mode=zombies`, `&map=city` or `jungle`). Node 22. For Blender work: `pip install bpy`.
2. Read `AGENTS.md` (the rules, they bind AI agents too), then this file, then `ARCHITECTURE.md`. What each piece did and measured: `docs/plan/results.md`. How we work on one piece: `docs/plan/work-rules.md`.
3. Next steps, in this order:
   - done on 31 December: pull request 4 (a page that freezes twice while it loads keeps its line; a friend's 40 mm rounds all count), 116 of 116, run 53004087181, merged and live on all three sites;
   - the owner tries real phones on different networks, two to four of them;
   - then the open points, then "For later", one at a time.
4. Merge conflicts inside the very long lines: `python3 tools/linemerge.py`.
5. To hand the work to an AI agent, say: "Read AGENTS.md and STATUS.md on the branch next of longshot-ridge and go on with the next step. Do not push to main and do not change Vercel."

Nothing needed for the work lives outside GitHub. The owner also has a backup file of all three games from the morning of 30 December. The state before the move is in the history: Mission `47dbf68` (live), Waves and Dead Waves in `longshot-ridge-waves`.

## Branches

| Branch | What it is | State |
|---|---|---|
| `main` | what is live, all three modes | only the owner merges |
| `modes` | one repository, three modes | merged into `main`; done |
| `next` | the next version | Mission 36, Waves 24, Dead Waves 24; pull request into `main` |
| `wip/...` | snapshots of the pieces before they were joined | all of them are in `next` now; kept as a record |

The repository `longshot-ridge-waves` stays as it is, as a backup of Waves and Dead Waves.

## The upgrades

The owner's request is in `docs/plan/upgrade-brief.txt` (it speaks of three "versions"; they are modes now). The look pass comes from a post he sent: `docs/plan/look-list.md`. Working rules for each piece: `docs/plan/work-rules.md`.

| Piece | Modes | State | Where |
|---|---|---|---|
| 0 Trades survive a flank, first enemies know where you stand, rocket men find a place that sees you | all | done, checks green on GitHub (47 of 47) | `next` |
| 1 Enemies use more of the map, other places in every run, 75 of 303 city houses open | all | built, own checks passed | `next` |
| 2 Fire teams, suppression, flanks, Easy/Normal/Hard fight differently | all | built, headless fights measured; whole suite: see open points | `next` |
| 3 Last three enemies show up, card after wave 10, page at the end of a round | all, card only Zombies | built, own checks passed | `next` |
| 4 Revive, shared ammunition, spotting, the host checks what the guest sends | all | built, own checks passed; two real phones not tried | `next` |
| 4b Two players: own room service, one link for all modes and sites, reconnecting, even movement | all | built, own checks passed; service online since 31 December, two real phones not tried | `next` |
| 4c Up to four players in one fight, all modes: one line from the host to each friend, friends see, help and supply one another by way of the host, names and colours, bigger waves from three on | all | built 31 December; `net/party` plays it with four browsers in every mode; two-player checks unchanged. The relay online has 4 seats since 31 December, 8:14 am (deployed by the owner); four browsers played every mode through it: all of `net/party` passed. One start in Waves stalled for three minutes before anybody was connected, the first run after hours of rest; not reproduced: the same run again passed, then 6 of 6 starts in 24 to 26 s and 25 of 25 rooms on the bare line in under 0.9 s. Real phones not tried | `next` |
| 5 Baked light, haze, sky, time of day | all | built and looked at; whole suite: see open points | `next` |
| 6 Hits by surface, lasting marks, burning wrecks | all (Zombies keeps its night colours) | built; whole suite: see open points | `next` |
| Look: modelled city details, rooms behind windows, no repeating walls, things on the ground, river | all | built and looked at, own checks passed. City views on High went from about 600 to under 280 draw calls; a player's download of the city grows by 0.7 MB | `next` |

Each piece lands on `next` as one commit (the look pass as several), with `README.md`, `ARCHITECTURE.md`, this file and the version labels.

## Open points

1. The whole suite was green with all pieces and the new line for two players: 113 of 113, run 52921644411 (3c322d8). After that came four players (4c): 116 of 116, run 52936001173 (fc99db0). `main` 5da9613, the version that is live: 116 of 116, run 52973663077. **Then `net/honest` in Waves failed in two of three runs (52973623861 on `modes`, 52981097794 on `next`): the host turned away one honest hit. The reason was not in those logs; repeated here with the same settings, the refusals were all of one kind: when a friend had several 40 mm rounds in the air, the host took each explosion for the oldest round that could be it, so a near one used up the entry of a far one and the far one then did nothing at the host. It is in the live version too, in all modes. Put right in `src/net/judge.js` (`which`), with the recorded shots as a test in `rules.test.mjs`. A second, harmless refusal came up in the repeats: a burning ammunition crate that had already gone up at the host was counted as a false claim (`Judge.crate`), put right as well; the suite now prints the reason of every refusal. Repeats on the waves build: before, refusals for explosions in 2 of 4 runs with mostly the launcher and in 2 of 10 with all guns; with the first fix none for explosions in 12 launcher runs, but one for the crate; with both fixes no refusal at all in 14 runs with all guns, and none in one run of Zombies. (The commit message of 504cbd8 says "0 of 24 after": these are the exact numbers.)**
2. **Two players, first priority of the owner.** Before: "never connects" (the free public relay in PeerJS was shut down in 2023), "connects, then drops", "laggy". Now: our own room service (`relay/`, a Cloudflare Worker), one room for all three modes and all three sites, the friend comes along when the host changes mode or map, a direct line when the networks allow it and the service when not, reconnecting without a new wave, even movement on one shared clock. **State on 31 December: the owner has made the Worker `longshot-ridge` on Cloudflare and its address stands in `src/net/address.js`, and on 31 December at 2:15 am (Eastern) the relay code from `next` (commit 9c1bc8a) was deployed to it with `npm run deploy` from `relay/`. `/health` answers `"ok":true`, a page from https://longshot-ridge.vercel.app gets a room, a page from another address is turned away, and `npm test` in `relay/` passes on the latest code. The built game was then played through it by two browsers, once in each mode, with WebRTC blocked so that everything went through the service: together, each in the right place to a centimetre, the same number of enemies, back within about a second after a 3 second cut, no errors; a message there and back took 37 ms (from a data centre in the east of the USA). Cloudflare's own build from GitHub fails (first one: 3c322d8; its log is only in the owner's dashboard; the owner sent the log on 31 December: "Missing script: build", because the build command is set to `npm run build` and `relay/` has none. To put right in Cloudflare under Settings, Build: build command empty, deploy command `npx wrangler deploy`, root directory `relay`, branch `main`). It changes nothing online; until it is put right, changes in `relay/` need `npm run deploy`. All three sites must be released from the same commit. In Cloudflare set the build watch path to `relay/*`, every deployment cuts the lines for a moment.** Then two real phones on two networks. Known gaps: a friend who reloads the page does not see older holes in walls; ricochets of the friend do not count. Every new message needs a line in `src/net/rules.js`.
3. In Mission and Waves kills with your own grenades and rockets gave no points before phase 3. They do now, so old best scores were made under the old counting.
4. Difficulty: phase 2 put an old fault right (the muzzles of about half the soldiers were worked out from stale positions, so they could not fire). Headless, seconds per hit on the player, before and after: Easy 25 and 37, Normal 11 and 16, Hard 7 and 7. Nobody has played it by hand yet.
5. Three houses of the city (`c_b8`, `c_b196`, `c_b245`) no longer fall to rockets in Mission and Waves because they can be entered now.
6. Desert town on High is over the limit of 2.5 million triangles, as before (now 2.6 to 2.8, before 2.9 to 3.2). City views with all pieces: at most 374 draw calls.
7. The soldiers who jump off the convoy still use much the same places in every run.
8. Freeze on the owner's iPhone: fixed after two causes were found, but never seen here, so not proven on a real phone. If it happens again: Settings shows "Longest stop so far".
9. Easy in the city may be too quiet: no hit on the scripted player in six games.
10. With all pieces together the desert valley on High has 452 draw calls, 2 over the limit.

## Next piece: graphics

The full brief is `docs/plan/graphics-brief.md`. Work is on the branch `graphics`, made from `next`. Nobody pushes to `main`.

**All guns textured, 1 January 2027 (version 41 / 29 / 29, branch `gun-skins`, made from `player-guns`).** The owner: "Yeah work the other guns". All modes:
- Bolt rifle, AK, SMG, marksman rifle, heavy rifle, shotgun, both machine guns, grenade launcher and rocket launcher have new outsides as the AR does, made over their own outlines: size, sights, hands, reloading and bullets are the same. How: ARCHITECTURE, Textured guns.
- Looked at each: both sides in sunlight, close up, in his hands, aiming standing and lying, reloading. Put right on the way: bars the generator had added, an oval and rough barrel, melted tops of the machine guns in the sight picture, tints in dark metal, boxes in their own shadow.
- Cost at the same place and time, High: Mission 424 draw calls (before 422) and 2.31 million triangles (2.28); Dead Waves 310 (308) and 1.90 million (1.85). To load: about 9 MB more for each map (desert 94.7 MB).
- Higgsfield: five models at 22 and five at 12.5, and 12.5 for a second try of the shotgun (Seed3D) that was not needed; the pictures were free. 185 credits in all (he was told about 220); 188 are left. Eleven orders that timed out were refunded.

**Footsteps, the soldier, the AR, 1 January 2027 (version 40 / 28 / 28, branch `player-guns`, made from `next`).** The owner said: "when the character walks it still sounds like walking in water all the time. It doesn't sound like walking in sand or dirt" and "Start 1 and 4 and I want actual cool looking military grade weapons styles / details on the guns and military suit". All modes:
- Footsteps on sand, dirt and leaves are recordings (`sound/steps.dat`). Cause, measured: the computed step on hard ground, which is most of the desert, held 2 to 8 short ringing tones, a step in water holds 2 to 5; the recordings hold none (`audio/steps`). In Dead Waves the wind also rose when he walked; it no longer does.
- The player is a soldier (`human/operator`): helmet, headset, glasses, scarf, plate carrier, pouches, pack, knee pads. The sniper in leaves and the ghillie code path are gone. In Dead Waves he is Dex, and Dex is now the first choice; Mara is as she was. While he aims his own head is hidden from his eye (`player/ownhead`).
- The AR has a textured skin (`armory/ar_skin`): suppressor, laser box, light, angled grip, skeleton stock. Sight, sling and moving parts are still modelled. Other guns can follow the same way, see ARCHITECTURE, Textured guns.
- Found on the way and put right: `tools/blender/armory/pack.mjs` overwrote point 0 of a part, so most guns, the ammo crate and the rocket had slivers across them (`armory/models.test`).
- **People turn again** (Mission, Waves; the owner, 1 January 2027, with two recordings: "Characters are constantly walking backwards or facing wrong directions when shooting"). Cause: since 30 December (1b72e73, team tactics) `orders.js` had a function `_turn` ("is it my turn?") that took the place of `_turn` in `fighter.js`, which turns the body; nobody turned at all. Measured on the live version: 14 of 18 walking townspeople and 11 of 19 hostiles walked sideways or backwards, whoever fired stood 110 degrees away from his target in the middle; now none, and 0 to 3 degrees. Two parts of a soldier with one name now stop the game at the start, and `enemies/facing` watches it. Dead Waves has its own dead and was never affected.
- **A broken number can no longer freeze the game** (all modes). The first state of the fix above (b7b08fa, never merged) had missed one caller, so a man's heading became "not a number"; when he fell, his body passed it to the physics engine, which then never came back from its step: the whole game would have stood still. `physics.js` now lets no such number in (noted once in `game.errors`), a man who has no number to turn by keeps his heading, and `enemies/broken.test` puts broken numbers in on purpose.
- As hard as before, four scripted games on Normal: 30 s until he falls (before 28), 1.5 deaths a minute (1.9), 6 hits a minute (7).
- `weapons/heavy` (one red line in the full run of 4c70d78): the gun was right, the check was not. Hit once, a man drops behind his rock, and the check went on firing into the rock (6 of 40 tries). It now goes to where the man can be seen; the rule, dead within 12 rounds, is the same.
- `animals/all` (the one red line of 132 in the full run of f5bf270): it counts the objects in the world before and after and found 61 more where 60 are allowed. Nothing is left behind (nine restarts in a row: pictures, shapes and physics level); the number swings with how many men happen to carry an AR, which has more pieces since it is textured. Guns in hands are not counted any more; the limit is the same.
- Cost at the same place and time, High: Mission 422 draw calls (before 431) and 2.33 million triangles (2.31); Dead Waves 308 (308) and 1.84 million (1.79).
- Higgsfield: 72.5 credits this round (three sounds at 9.5, two models at 22), about 545 in all for this work. Other spending on the same account on 1 January (Meshy models, 82.75) is not from here. The owner then said "Yeah work the other guns": ten models at 22, branch `gun-skins`.
- Not done: nobody has listened to the steps in the game with ears, they were measured; not tried on a real phone.

**Props and guns, night of 31 December (version 39 / 27 / 27, built on `graphics-props`, put into `graphics-people` and pull request 6).** The owner stopped the other agent ("I stopped grok so continue with what you need with higgsfield", "I want great detail / High quality", "And make the guns more realistic"). Done, in all modes: eight scanned props in place of the modelled ones (see ARCHITECTURE, Scanned props); all guns with real metal, wood and webbing, wear that comes and goes, engraved invented numbers and slings drawn up along the gun. Found and fixed on the way: 56 % of a sandbag wall of version 37 could be looked through (now 0); stones and dead trees stood elsewhere in their farther versions, so their shadows lay beside them; a rocket man boxed in behind a wall never fired (`_stepOut` now searches wider). First full run of pull request 6 (53075185395): 116 of 120, the four failures were that rocket man and three checks that the new roll of the dice upset (one fight judged alone; rounds over a man who lay down; a bomb runner taken for an ordinary man): all four repeated here, put right and green. Second full run (53087997746, commit 96b4c3c): 121 of 121 passed; merged by the owner on 1 January 2027 (main 9ed4d83, exactly the tested tree) and live on all three sites: Waves `dpl_EaBckwLLQQcAhc1MNqcWaJJ8c1a6`, Dead Waves `dpl_4GGJtT15q9nqCqTS88vsGaZpqj5k` (built by hand, `longshot-dead-waves.vercel.app` moved to it). Checked live: versions 39 / 27 / 27 start without errors, models and textures the same as tested, a host on the Waves site and a friend on the Dead Waves site meet in one room. Open with the owner: one gun (the AR) as a wholly new generated model, about 18 credits; a try on a real phone. Measured in the desert, before and after: draw calls the same, triangles a little fewer (High 18.08 to 17.81 million over eight views, Low 9.46 to 9.30). Download on a phone: Mission desert 82.4 MB in packs (78.9 before), about 3.5 MB more per map. Credits: 142 for this, 472 of the 600 together. **Left out on purpose: new paint for the trucks (looked at all five up close, they are good, a generated repaint would only blur them) and the crate (the wooden crates here are good).** Ideas for the remaining 128: nothing needs them now. Real phones: not tried.

**New people and the bomb runner, 31 December, late evening (branch `graphics-people`, made from `graphics`, so it contains the sandbags too).** The owner said: "Do what you can with higgsfield for improvements" (after buying 1,000 credits), and wanted an enemy who carries explosives. Done: 8 bodies for Mission and Waves (4 townspeople, 4 fighters), 4 for Zombies, chosen per match (`src/human/cast.js`); a bomb runner with a pack in Mission and Waves (`src/soldiers/charge.js`). Left out on purpose: an explosive vest, and a man who sets it off on himself; he throws the pack and runs. The market woman, the worker and a crate had been generated by the other agent for stage 1; the first two are used here, **the crate (its job is in the owner's Higgsfield history, 31 December 23:54 UTC) is not built in yet.** Stage 1's truck repaint and the other props are open. Credits: 330 of the 600 are spent, both agents together (balance on 31 December: 670.5). Checks on the finished build: unit checks 32 of 32, `humans/cast.test`, `enemies/runner` in Mission and Waves, `civilians/town` (its rocket also hit a hostile who happened to stand near with the new random order, so the check moves hostiles away first). The checks with friends ran out of time here; see the run of the pull request. The first push (808d93c) did not start Zombies in the finished build, only on the development server: `cast.js` was packed with the game and so loaded the game before the values of the mode; it is in the group `mode` of `vite.config.js` now. Whatever `src/modes/<mode>/index.js` imports from the shared code must be in that group. Pictures with `quality/lineup.mjs`. Download on a phone about as before (Mission desert 78.4 MB in packs and about 2 MB for each of 5 bodies; before 89.5). Town on High 2.81 million triangles (before 2.90), still over the limit. Real phones: not tried. **Sandbags still look like stacked discs in the town picture; worth another go.**

**Stage 0, sandbags (all modes), 31 December evening:** done on `graphics`. The old bags were smooth domes. They are now flattened burlap bags, staggered, with dust in the folds. Outer size kept. Other packed shapes in both desert `sites.dat` files are byte for byte as before. City and jungle `props.dat` were rebuilt from the shared pack. Check: `sites/sandbags` (fails on the old domes). Credits spent: 0.

Looked at in the game, same spots as before: desert post and town, close up, High and a phone setting; jungle camp; Zombies desert post and town at night. Clearly better than the domes. Still not elite: the bags are a little even, seams and tied corners are faint, a few gaps remain between bags. Real iPhone: not tried. Zombies before pictures: not taken; the old bags there were the same packed shapes as Mission.

Download before and after this piece (build print, same to 0.1 MB): Mission and Waves desert 89.5 MB, city 77.0, jungle 88.1; Zombies desert 74.5, city 65.4, jungle 76.5.

Town on High, same camera as before: 257 draw calls, 2.896 million triangles (before 2.895 million). Still over 2.5 million, as listed above. Post on High: 277 draw calls, 2.310 million triangles (before 2.306 million). Zombies town on High after: 284 draw calls, 2.864 million triangles. Valley draw calls not remeasured this step. `game.errors` was empty on every sandbag picture run.

`npm run test:unit`: 31 of 31. Builds of all three modes: passed. `npm test` (the whole suite) was not run for this stage. `tools/tests/quality/views.mjs` was not run.

The owner has since allowed Higgsfield work (see above), up to the 600 credits named to him; see the balance before spending.

Blender here is 5.2.6, not 5.3.1. `python3 -c "import bpy"` fails; the bake ran with Blender's own Python.

## For later, one at a time

Small differences between the modes that came from three separate repositories and were kept on purpose during the move: old sand footsteps and clean-tap buttons in Zombies; the list of things that break; tougher parked trucks (owner decides); no page when you fall in Mission (owner decides); more physics bodies; one shared choice of map; undamaged houses in Zombies probably cast no moon shadow (`paleShadows`); distance spheres in the jungle (`roundJungle`); 40 mm shots in the accuracy of Zombies (done with phase 3).

## Not testable here

A real iPhone, and two phones on two networks. Everything else runs with `npm test` (`tools/tests/README.md`). A whole run takes about 50 minutes on GitHub. The repository is private, so runs use the owner's Actions minutes: push finished pieces together. Snapshots on `wip/` branches carry `[skip ci]`.

## Decisions of the owner

- Two players: own relay on Cloudflare's free plan, first for the three Longshot modes, built so that his other games can join (`relay/README.md`, "Another game"). He has been given the steps to put it online and will send the address.
- Hits (phase 6) in all three modes. Freeze fix went live in all three games on 30 December.
- No limit for all assets together any more; 15 MB per file and 2048 pixel textures stay.
- Graphics and gameplay need no approval in between as long as the quality is high. Going live always does.
- Blender for the details of the world; nothing blocky. No blur of the background or of speed during play (phone, and enemies must stay visible).
