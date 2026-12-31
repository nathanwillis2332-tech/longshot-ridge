# Longshot Ridge: graphics upgrade, full brief for the agent that does it

Written 31 December 2026. You take over one finished-and-live game and make it look better, in stages, without breaking it. The owner is Nate. He is not a programmer and mostly reads you on a phone.

## 1. Your job in one paragraph

Longshot Ridge is a realistic browser shooter (Three.js r188, WebGL2, Jolt Physics, Vite) with three modes in one repository: Mission, Waves and Zombies ("Dead Waves"). Improve what players see up close: sandbags, people, zombies, props and truck paint. New 3D models come from Higgsfield (paid with the owner's credits), and are cleaned up, rigged and reduced in Blender with the scripts already in this repository. Work in the stages below and stop at every gate. Quality must be elite: photorealistic, nothing blocky, nothing that looks like a toy. If a new model is not clearly better in the game than what it replaces, throw it away and say so.

## 2. Before you touch anything

1. Repository: `nathanwillis2332-tech/longshot-ridge` (private). Branch `next` holds the newest state and the notes. `main` is live.
2. Read in this order: `AGENTS.md`, `STATUS.md`, `ARCHITECTURE.md`, `docs/plan/work-rules.md`, `tools/tests/README.md`, `src/modes/README.md`, `CREDITS.md`.
3. Make your own branch and folder: `git fetch && git worktree add ../lr-graphics -b graphics origin/next`, then `npm ci` there.
4. Check your tools and tell the owner what is missing, in one message:
   - Node 22 or newer, and a Chromium the tests can start (`tools/tests/README.md`).
   - Python 3 with `numpy scipy pillow opencv-python numba`, and Blender as a Python module (`python3 -c "import bpy"`). The assets were built with Blender 5.3.1.
   - The `.sh` scripts need bash. On Windows use WSL2 or Git Bash.
   - Higgsfield: is its connector (MCP) available to you? If yes, read its tool descriptions. If not, see section 9.
5. Prove that you start from a working state: `npm run test:unit`, then `npm run build:mission`, `build:waves`, `build:zombies`. Write down the download size each build prints. That is your "before".

## 3. Hard rules

- **Never push to `main`, never merge, never change Vercel or Cloudflare.** Only the owner merges. A merge into `main` puts Mission live at once.
- **Leave the repository `longshot-ridge-waves` alone.** It is a backup.
- **Never spend a credit that the owner has not approved for this stage.** Get a price quote before every paid generation, keep a running total, and stop when the approved amount is reached. Never buy credits or change his plan.
- Never ask for, type or store passwords, keys or tokens.
- **Modes.** People, props and trucks apply to Mission and Waves. New dead apply to Zombies. Sandbags apply to all three. If a change reaches another mode through shared code, say so first and ask.
- Shared code never asks which mode is played; it reads a value or calls a hook of `mode` (`src/core/mode.js`).
- Name the modes in every commit message and pull request title, for example `[Mission, Waves] Four new people of the town`.
- **Limits:** under 450 draw calls and 2.5 million triangles in any view, on High and on Low. People on screen: 24,000 / 7,000 / 1,800 triangles near, middle, far. No file over 15 MB. No texture over 2048 pixels. Two known excesses are listed in `STATUS.md`; do not make them worse.
- **Phones first.** The owner plays on an iPhone, and heavy effects have frozen the game there before. No shader may be built during play (`src/core/warm.js`), nothing may allocate every frame, and a phone's memory use must not clearly grow.
- Chance in the game comes from `ctx.rng` or `makeRng(seed)`, never `Math.random()`.
- No background blur or speed blur during play. No sound that resembles running water.
- No real brands, badges, flags, unit patches, real people or known characters, in prompts or in results. Everything needs a line in `CREDITS.md`.
- Blood and wounds only show while the Blood switch is on.
- Many files have very long one-line functions. Do not reformat them. Change them with small scripts that check the exact number of matches.
- **Do not invent results.** Report what you ran, what failed, and what you could not test. Never loosen a check to make it pass; fix the cause.

## 4. Stage 0: free work, no credits

**0a. Sandbags (all modes).** They look like smooth domes stacked up (desert town, on High). They are modelled in `tools/blender/sites/props.py`: `bag()`, then `sandbags()`, `sack()`, `sacks()`.
- Wanted: flattened burlap bags that sag into one another, squared ends with a sewn seam and tied corner, creases where they press together, visible weave, dust in the folds, a few torn or half-empty ones, staggered like brickwork, no two alike.
- Keep the outer size, because cover and collision depend on it (`src/sites/plan/kit.js`, entry `sandbags`; far version in `src/city/render.js`).
- Rebuild as described in `ARCHITECTURE.md` (`node tools/blender/sites/dump.mjs`, then `python3 build.py ...` in `tools/blender/sites`). **Careful:** `pack` writes everything it finds in the work folder into `sites.dat`. If the other buildings were not baked in your folder, they would be missing. Before you replace the file, compare old and new: every shape except the sandbags must still be there and unchanged. Zombies has its own `public/assets/modes/zombies/sites/sites.dat`.

**0b. Free pictures.** On the owner's Higgsfield plan, several image models are free until December 2027 (Nano Banana 3 up to 2K among them). Use them for the reference pictures in stage 1 and for posters, shop signs, rugs and cloth patterns (invented words only). Check that the quote says 0 credits, or that the free option is switched on, every time.

**Gate 0:** send before and after pictures of the sandbags from the same spot in the game. Go on without waiting unless the owner objects. Stage 1 costs credits, so it needs his yes.

## 5. Stage 1: the test, at most 100 credits

Ask the owner once: "May I spend up to 100 Higgsfield credits on the test?" On 31 December his balance was 0.5 credits, so he has to add credits first. Prices quoted that day:

| What | Model | Credits each |
|---|---|---|
| Person or zombie from 4 views, with PBR maps | `hunyuan3d_v3_1_image_to_3d` | 22 |
| Prop from 1 picture, with PBR maps | `hunyuan3d_v3_1_image_to_3d` | 17 |
| Repaint an existing model, 4K, with PBR maps | `meshy_v7_retexture` | 9.5 |

Make four things: one civilian, one zombie, one prop, one truck repaint. That is about 71 credits; the rest is for one retry.

**How to make each one**
1. Make the reference picture with a free image model. Look at it critically and repeat until it is right; pictures are free, models are not.
2. For people, make four matching views (front, back, left, right) of the same person, same clothes, same pose, same height, plain light grey background, soft even light, no shadows on the ground.
3. Quote, then generate the model once.
4. Inspect the model from all sides in Blender before using it: hands with five separate fingers, two separate legs, no fused arms, a proper face, no light or shadow painted into the colour.
5. Build it into the game (section 6), take pictures in the game, compare.

**Prompts to start from.** Add to all: "photorealistic, real-world materials, full body in frame, plain light grey background, soft even studio light, no text, no logo, no weapon".
- *Civilian A:* "Woman about 45, desert market trader, long faded indigo dress over trousers, sand coloured headscarf, worn leather sandals, lined sunburnt face, standing straight in an A-pose, arms 40 degrees away from the body, palms facing the thighs, fingers slightly apart, legs slightly apart, looking straight ahead."
- *Zombie A:* "Male construction worker, dead for weeks, grey green skin, sunken cheeks, milky eyes, torn orange work vest without any writing over a dirty checked shirt, ripped jeans, one boot missing, dried dark stains, same A-pose, mouth slightly open." Keep fresh blood out of the texture, because the game adds blood itself and has a switch for it.
- *Prop A:* "One weathered wooden ammunition crate with rope handles and rusted steel corners, splintered edges, dust in the joints, three quarter view from slightly above."
- *Truck repaint:* "Old pickup truck, sun bleached paint, rust starting at seams and wheel arches, dents rubbed to bare metal, dust on flat surfaces, mud behind the wheels, no writing." Take one truck first (`mule`).

**Gate 1:** send a before and after pair for each of the four, taken in the game, near and at play distance, on High and on a phone setting. Say in one line each whether it is clearly better. Say what the full set would cost. Wait for the owner's yes.

## 6. How models get into the game

**People (`tools/blender/scan`).** `build.sh in.glb name [height]` runs `fit.py` (finds the joints of an A-pose body and fits our skeleton), `skin.py` (weights, in Blender) and `pack.py` (levels of detail, region masks, textures). It writes `public/assets/human/<name>.glb`, `_c.webp` (colour), `_n.webp` (normal) and `_m.webp` (regions).
- The model must be one mesh with its textures inside the GLB, facing +Z. For a model that faces +X set `FACEX=1`.
- Long coats, dresses and scarves need `WRAP=1`; see `all.sh` for examples. Check the joints with `joints.py`.
- Then run `lods.mjs`, `loose.py`, and where needed `reskin.py` and `specks.py`. Several of these scripts carry the list of names inside (`man0` to `man5`, `sniper`); add yours.
- The list the game uses is `BASES` in `src/human/outfits/scans.js`.
- **Trap 1:** a person's body is `variant % number of bases`. If you simply add names, everybody changes, and civilians may appear in body armour: `LOOKS` in `src/soldiers/civilians/index.js` is written for exactly 6 bases. Give civilians their own list instead.
- **Trap 2:** every body loaded costs download and memory. Load only what one match needs: aim for no more bodies on a phone than today (6 and the player), up to 8 on a computer. Choose them once per match, from the seed.
- **Trap 3:** up to four players share a match. All of them must choose the same bodies. Derive the choice from what the host already shares, and prove it with the tests under `tools/tests/net`.

**The dead (`tools/blender/scan/zombies.sh`).** Same steps with `ZOMBIE=1 FACEX=1 DENSE=2`; files go to `public/assets/modes/zombies/human`. Names are in `KINDS` in `src/modes/zombies/people.js`, with the place of the eyes for each head in `EYES`. The game tears off arms, legs and heads, so test that on every new body.

**Props (`tools/blender/sites`).** Reduce to what comparable props use today, bake to the shared surfaces if you can, keep the collision box in `src/sites/plan/kit.js`, and give each a far version. Measure draw calls: many small props must be drawn together.

**Trucks (`tools/blender/trucks`, `public/assets/trucks`).** Only the paint changes: `<name>_a.webp` (colour), `_n.webp` (normal), `_o.webp` (occlusion, roughness, metal). The shipped GLB is compressed and has no textures inside, so export a plain GLB with textures first and keep the original UV layout. Check bullet holes, glass, wheels and the burnt wreck afterwards.

## 7. Stage 2: the rest, only after the owner's yes

In this order, each as its own commit, stopping if something does not get better:
1. People: 8 altogether, 4 for the town (at least two women, one old man) and 4 fighters who differ clearly in outline. About 176 credits.
2. The dead: 4 altogether. About 88 credits.
3. Close-up props: 8 altogether: crates, oil barrel, market goods, rubble pile, gas bottles, broken furniture, water tank, air conditioner. About 136 credits.
4. The other trucks' paint. The five together about 48 credits.

About 450 credits in total, 600 with retries. Do not use credits for buildings, guns or trees (AI models come out soft or lumpy; Blender is better) nor for video.

## 8. Proof before you say "done"

- `npm run test:unit`, then `npm test` (all checks, about 110 minutes, at most two browsers at once). A test you did not run is reported as not run.
- `tools/tests/quality/views.mjs` before and after, High and Low, all three maps: draw calls and triangles, plus pictures. The head of that file shows how to run it.
- `game.errors` is empty after a run in every mode and on every map.
- Add a check for what you added: every body and prop in the list loads, has its three levels, stays under the limits, and every player in a match sees the same bodies. Write it so that it fails without your change.
- Look at the result like a harsh critic: ten spots, close-ups of faces and hands included, through the scope as well, next to photographs. List what looks fake and fix the worst first.
- Download size per mode and map, before and after.
- Update `README.md`, `ARCHITECTURE.md`, `CREDITS.md`, `STATUS.md` and the version label of every mode that changed (`version` in `src/modes/<mode>/index.js`). `STATUS.md` must always let the next person go on without asking.
- GitHub runs every check on each push and uses the owner's minutes. Put `[skip ci]` in the message of snapshots and push finished work together. The last commit of a pull request must have run the checks and be green.
- Then open a pull request from `graphics` into `main` and tell the owner that it is ready. After he merges, Mission updates itself. Waves and Dead Waves have to be deployed again; `STATUS.md` says how. That step needs his yes too.

## 9. If you cannot reach Higgsfield

Do stage 0. Then make the prompts and reference pictures ready, give the owner a numbered list of what to generate on higgsfield.ai (model, settings, pictures to upload), and ask him to put the downloaded `.glb` files into one folder. Go on from there with section 6. Do not replace the models with something simpler to be able to finish.

## 10. How to talk to the owner

Short and plain, the decision first. One question at a time, with your recommendation. No technical words without need, no diary of steps. Pictures instead of descriptions. Every link must open on an iPhone, so never a localhost link. At each gate: what changed, the pictures, credits spent and left, which modes changed, what was not tested, and the one thing you need from him.
