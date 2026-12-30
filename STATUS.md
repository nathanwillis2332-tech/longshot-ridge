# Where the work stands

Read this first when you take over. Whoever changes something updates this file in the same commit (rule in `AGENTS.md`). Last updated: 30 December 2026, 18:50 (New York).

## In one minute

- The three live games are still the versions from before this work: Mission 25 (`main` of this repository), Waves 13 (`main` of `longshot-ridge-waves`), Dead Waves 13 (branch `zombies` of `longshot-ridge-waves`).
- This repository now holds all three as modes of one game. That is pull request 1 (`modes` into `main`). It waits for the owner. **Nobody but the owner merges into `main`, pushes to `main` or changes Vercel.**
- The upgrades (phases 0 to 6 and a look pass) are collected on the branch `next`, which is built on `modes`. When `next` is complete and green it becomes the second pull request.

## Branches

| Branch | What it is | State |
|---|---|---|
| `main` | live Mission, version 25 | do not touch |
| `modes` | one repository, three modes | pull request 1, checks green, waits for the owner |
| `next` | the upgrades, one after the other | phases 0, 1, 3, 4 and the look pass are in (Mission 30, Waves 18, Dead Waves 18); checks: see below |
| `wip/phase-2`, `wip/phase-5`, `wip/phase-6` | unfinished work, saved from time to time | snapshots, not reviewed, may not build; replaced without notice |

The repository `longshot-ridge-waves` stays as it is, as a backup of Waves and Dead Waves.

## The upgrades

The owner's request is in `docs/plan/upgrade-brief.txt` (it speaks of three "versions"; they are modes now). The look pass comes from a post he sent: `docs/plan/look-list.md`. Working rules for each piece: `docs/plan/work-rules.md`.

| Piece | Modes | State | Where |
|---|---|---|---|
| 0 Trades survive a flank, first enemies know where you stand, rocket men find a place that sees you | all | done, checks green on GitHub (47 of 47) | `next` |
| 1 Enemies use more of the map, other places in every run, 75 of 303 city houses open | all | built, own checks passed | `next` |
| 2 Fire teams, suppression, flanks, Easy/Normal/Hard fight differently | all | being built | `wip/phase-2` |
| 3 Last three enemies show up, card after wave 10, page at the end of a round | all, card only Zombies | built, own checks passed | `next` |
| 4 Revive, shared ammunition, spotting, the host checks what the guest sends | all | built, own checks passed; two real phones not tried | `next` |
| 5 Baked light, haze, sky, time of day | all | in its last checks | `wip/phase-5` |
| 6 Hits by surface, lasting marks, burning wrecks | all (Zombies keeps its night colours) | being built | `wip/phase-6` |
| Look: modelled city details, rooms behind windows, no repeating walls, things on the ground, river | all | built and looked at, own checks passed. City views on High went from about 600 to under 280 draw calls; a player's download of the city grows by 0.7 MB | `next` |

Each piece lands on `next` as one commit (the look pass as several), with `README.md`, `ARCHITECTURE.md`, this file and the version labels.

## Open points

1. The whole suite on `next` with phases 1, 3 and 4 together: last run (52835829059, without phase 4) 70 of 73. All three failures were in the checks, not in the game, and are put right: a line of sight one metre up that passed under a truck (`weapons/heavy`), a man looked for at the farm (`combat/touch`), enemies who were only wounded (`end/summary`). A new run has to confirm it.
2. Two players: there is no relay server, so some networks may not connect. The host cannot check the guest's own health and ammunition. Every new message needs a line in `src/net/rules.js`, or it is dropped.
3. In Mission and Waves kills with your own grenades and rockets gave no points before phase 3. They do now, so old best scores were made under the old counting.
4. After phase 1 the difficulty was not measured again (`enemies/ttk`, `z/fair`). Men choose cover with more chance than before.
5. Three houses of the city (`c_b8`, `c_b196`, `c_b245`) no longer fall to rockets in Mission and Waves because they can be entered now.
6. Desert town on High is over the limit of 2.5 million triangles, as before (now 2.6 to 2.8, before 2.9 to 3.2). All city views are under 280 draw calls since the look pass.
7. The soldiers who jump off the convoy still use much the same places in every run.
8. Freeze on the owner's iPhone: fixed after two causes were found, but never seen here, so not proven on a real phone. If it happens again: Settings shows "Longest stop so far".

## For later, one at a time

Small differences between the modes that came from three separate repositories and were kept on purpose during the move: old sand footsteps and clean-tap buttons in Zombies; the list of things that break; tougher parked trucks (owner decides); no page when you fall in Mission (owner decides); more physics bodies; one shared choice of map; undamaged houses in Zombies probably cast no moon shadow (`paleShadows`); distance spheres in the jungle (`roundJungle`); 40 mm shots in the accuracy of Zombies (done with phase 3).

## Not testable here

A real iPhone, and two phones on two networks. Everything else runs with `npm test` (`tools/tests/README.md`). A whole run takes about 50 minutes on GitHub. The repository is private, so runs use the owner's Actions minutes: push finished pieces together. Snapshots on `wip/` branches carry `[skip ci]`.

## Decisions of the owner

- Hits (phase 6) in all three modes. Freeze fix went live in all three games on 30 December.
- No limit for all assets together any more; 15 MB per file and 2048 pixel textures stay.
- Graphics and gameplay need no approval in between as long as the quality is high. Going live always does.
- Blender for the details of the world; nothing blocky. No blur of the background or of speed during play (phone, and enemies must stay visible).
