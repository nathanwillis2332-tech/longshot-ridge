Everything from the upgrade list, in all three modes and on all three maps. It builds on pull request 1 and goes into its branch `modes`, so **merging this one does not put anything live**. Live comes with pull request 1.

> **Before anything goes live:** the room service has to be online (steps in `relay/README.md`): https://longshot-ridge.lucidspace719-314.workers.dev/health has to say `"ok":true`. It has done so since 31 December, and all three modes were played through it by two browsers. Still open: real phones, and **the relay has to be deployed again for more than two players** (`/health` then says `"places":{"longshot":4}`).

## What the player gets
- **Enemies** use the whole map and stand somewhere else in every run. 75 of 303 city houses can be entered (18 before). They fight in teams; Easy, Normal and Hard differ in how they fight.
- **Light:** time of day from afternoon to dusk, baked light in rooms, haze, moving clouds; the night of Zombies changes too.
- **City** details modelled in Blender, rooms behind the windows, no repeating walls, a river one can look into.
- **Hits:** every surface answers in its own way, marks stay, wrecks burn down.
- **End of a round:** the last three enemies show up, a card after wave 10, a page with the best moment.
- **Up to four players** in every mode, with one link. A room of our own that connects when the networks forbid a direct line, one link for all modes, everybody comes along, lost lines come back, even movement. Names and colours, bigger waves from three players on, late joiners appear beside the host. Helping up, sharing ammunition, marking enemies, checks against cheating.

## Faults put right on the way
- About half the soldiers could often not fire. **There is more enemy fire than in the live games.**
- Own grenades and rockets brought no points in Mission and Waves.
- The free relay for two players had been shut down since 2023.
- Two effects built a shader during play, which can make a phone stand still.

## Numbers
Draw calls of the busiest city street on High about 600 before, 374 now. A player's download grows by 0.3 to 1.1 MB. More in `docs/plan/results.md`, open points in `STATUS.md`.

## Not proven
No real iPhone and no two phones on two networks were available here. Difficulty was measured with scripted players, nobody has played it by hand.

Modes changed: Mission (Version 35), Waves (23), Dead Waves (23). State of the checks: see `STATUS.md`.
