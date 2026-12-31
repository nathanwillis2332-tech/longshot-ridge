# How to work on this repository

One game, three modes: Mission, Waves and Zombies. For people and for AI agents alike. `STATUS.md` says where the work stands, `ARCHITECTURE.md` explains the parts, `src/modes/README.md` what a mode may bring along.

## Which mode is meant

- Before starting any change, state which mode or modes it applies to: Mission, Waves, Zombies, or all modes.
- If my request does not clearly say which mode, stop and ask me before changing anything. Do not guess.
- If a change to one mode would also affect shared code used by the other modes, tell me that and ask whether it should apply to all modes or only that one.
- Name the affected modes in every commit message and pull request title, for example "[Waves] Shorter wave 1" or "[All] New sand textures".
- When you finish, list which modes changed and confirm the others still build and play the same.

"I", "me" and "my" in these rules are the owner of the repository.

## Where a change goes

- Shared changes go in the shared code (everything in `src/` outside `src/modes/`). Never copy a shared file into a mode to change it there.
- What only one mode has goes in that mode's folder: `src/modes/mission`, `src/modes/waves` or `src/modes/zombies`, its art in `public/assets/modes/<mode>`.
- `src/soldiers/` belongs to Mission and Waves together, `src/waves/` to Waves and Zombies together.
- Shared code never asks which mode is played. It reads a value or calls a hook of `mode` (`src/core/mode.js`). A new difference is a new value or hook with a sensible standard, described in `src/modes/README.md`.
- Use a branch for new work and open a pull request into `main`. Do not push to `main`: every push there goes live.

## Hand-over

- `STATUS.md` says where the work stands: what is live, which branch holds what, what is open, what the owner decided. Read it before you start.
- Keep it true. Every commit that starts, finishes or changes a piece of work updates it, and so does every finding that the next person needs (a failed check, a cause found, something left out).
- Unfinished work must not live on one machine only: save it as a snapshot on a branch `wip/<piece>` at least at the end of each working session, with `[skip ci]` in the message.

## Proof

- Nothing is "fixed" until a test proves it: first write a test that fails because of the problem, then fix, then show that it passes.
- Before every commit: `npm test` and the build of every mode you touched (`npm run build:mission`, `build:waves`, `build:zombies`).
- A change that must not alter a mode is checked against the version before it: `tools/tests/modes/record.mjs` records shaders, a scripted fight and pictures of a build, `compare.mjs` compares two recordings, `screens.mjs` writes down every text on the screen.
- `game.errors` must be empty after a run. A test that was not run is reported as not run.
- The commit message says what the code does now. Do not invent facts; if a request does not match the code, say what you found.

## Every time something changes for the player

Update `README.md`, `ARCHITECTURE.md` and the version label of every mode that changed (`version` in `src/modes/<mode>/index.js`, shown on the start screen).

## Limits

- Under 450 draw calls and 2.5 million triangles in any view, on High and on Low. People: 24,000, 7,000 and 1,800 triangles for near, middle and far.
- No file over 15 MB, textures 2048 pixels at most. There is no limit for all assets together any more (it was 45 MB until 30 December 2026). Still give a player's download before and after (`npm run build` prints it per mode and map): most people play on a phone.
- Blender jobs under 3 minutes and 1.5 GB. No `__pycache__` in the repository.
- Chance in the game comes from `ctx.rng` or `makeRng(seed)`, never from `Math.random()`. (What only you see or hear, such as raindrops and the pitch of a sound, may use it.)

## Art, sound and names

Only work made for this game, or files under CC0, each with its line in `CREDITS.md`. No real brands, badges or flags. Blood and severed limbs only while the Blood switch is on. No steady noise in the background that can be heard as running water.
