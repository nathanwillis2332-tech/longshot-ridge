# Working rules for one piece of the upgrades

Used by everybody who builds one of the pieces in `STATUS.md`, person or AI agent. `AGENTS.md` comes first; this adds the practical side.

- Read `STATUS.md`, `ARCHITECTURE.md`, `src/modes/README.md` and `tools/tests/README.md`, then the code you will change. The request is in `upgrade-brief.txt`.
- One branch and one worktree per piece (`git worktree add ../w-p2 -b phase-2 next`), one commit at the end, landed on `next` in turn. Keep edits to shared files small; put new things in new files.
- Many files have very long one-line functions. Do not reformat them; change them with small scripts that check the exact number of matches.
- Test first: a check that fails before (or the number before), then the change, then the check passing. Add it to `tools/tests/run.mjs` and `tools/tests/README.md`. A check ends with `ALL OK` or `BAD <n>`; the runner counts every line that begins with FAIL or BAD as a failure, also "BAD 0". Run it once through the real runner: `npm run build && node tools/tests/run.mjs --only <name>`.
- Since phase 1 enemies stand somewhere else in every run. A check that needs a man at a certain place puts him there itself.
- At most two browsers at once on a small machine (`tools/tests/lib/slot.mjs`). The checks without a browser (`npm run test:unit`, `tools/tests/enemies/world.mjs`) answer many questions faster.
- Phones: the owner plays on an iPhone and had the game freeze because of heavy effects. Nothing may build a shader during play (`src/core/warm.js`), allocate every frame or make a phone's picture clearly heavier. Without a graphics card judge by draw calls, triangles, pixels times steps and milliseconds of `update()`.
- Merge conflicts inside long lines: `python3 tools/linemerge.py`.
- Measure views before and after: `tools/tests/quality/views.mjs`, on High and on Low.
- Report what was not finished and not verified.
