# Longshot Ridge

A desert sniper game that runs in the browser. Built with Three.js, Jolt Physics and custom shaders.

## Start

```
npm start
```

Needs Node.js 20 or newer, nothing else to install. The game opens at http://127.0.0.1:8080. Use Chrome or Edge on a PC with a graphics card for the best result.

## Mission

Stop the convoy and clear the valley: 40 hostiles, 20 in five trucks and 20 guarding the town, the hamlet, the farm and the outposts. If you die, the mission restarts. After the last one a sheet shows your time, accuracy and longest hit next to the best results kept on this device.

On the start screen you choose the difficulty (on Easy and Normal aim help is on, on Hard it is off), where to begin (the ridge, or close to the town), sound, aim help, look and scope speed, camera shake and, on a phone, aim help. The choices are remembered.

## Controls

| Key | Action |
|---|---|
| W A S D, mouse | Move, look |
| Shift | Sprint. In the scope: hold breath |
| X / C / Space | Crouch / prone / hop or climb a low wall |
| Right mouse | Scope or sights |
| Left mouse | Fire |
| Wheel | Scope zoom. Unscoped: change weapon |
| T in the scope | Set the scope to the range you see |
| Q / E in the scope | Elevation down / up |
| Tab, 1 to 0 and minus | Choose a gun |
| R / B | Reload / auto or single shots |
| G | Grenade, hold for distance |
| E | Pick up, refill ammo, use a field dressing |
| F | Shoulder the gun without the sight |
| Enter / Esc | Restart the mission / pause |

## On a phone

The left thumb walks wherever it lands (push all the way up or tap Run to sprint), also while aiming; the right side looks. The bullet fires: one on each side, and either can be dragged to keep aiming. The crosshair aims. Around the right one sit reload, jump, crouch, prone, run and grenade; behind a scope plus and minus zoom and Hold calms the crosshair. The two guns you carry are at the bottom, All guns opens the picker, and a button appears when ammunition or a dressing is within reach. Sideways is best; upright works too. On an iPhone, Share, Add to Home Screen gives the whole screen.

## On the screen

The strip at the top is a compass: the diamond is the nearest group still to deal with, the small box ammunition, the plus a field dressing, red dots the hostiles you have marked. Hold the crosshair on somebody for a moment to mark him; the mark fades. An arc round the middle points to where a shot at you came from. Small ticks confirm a hit: longer for the head, upright bars for metal, red when he is down.

## Shooting far

With aim help on the scope works out range, drop and wind for whatever is under the crosshair, so the round lands on the red dot. For somebody who moves, put the dot on the blue ring. With aim help off, read the range, press T (or dial with Q and E), hold into the wind and aim ahead of anything that moves; the marks under the centre show the drop at each hundred metres. At 430 m the bullet needs about 0.6 seconds. The arrow in the scope shows the wind; blowing sand and smoke show it too.

## Graphics

The first start picks High, Medium or Low from your graphics chip. Change it on the start screen. If the frame rate drops, the game first trims hidden costs such as far shadows, then lowers its resolution a little, never below a sharp minimum. The pause screen shows the current frame rate and resolution. If the picture ever stands still for more than a moment, Settings shows the longest stop and what was going on.

## Changing the game

`npm install`, then `npm run dev` for a live version and `npm run build` for a new release in `dist/`. `ARCHITECTURE.md` explains the parts.

The world, trucks, buildings, weapons, effects and sounds were made in code for this game. The people were generated with Higgsfield and fitted to the game's own skeleton and animation.
