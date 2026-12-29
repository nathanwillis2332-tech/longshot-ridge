# Longshot Ridge

A desert sniper game that runs in the browser. Built with Three.js, Jolt Physics and custom shaders.

## Start

```
npm start
```

Needs Node.js 20 or newer, nothing else to install. The game opens at http://127.0.0.1:8080. Use Chrome or Edge on a PC with a graphics card for the best result.

## Mission

Stop the convoy and clear the valley: 32 hostiles, 20 in five trucks and 12 guarding the buildings. If you die, the mission restarts.

## Controls

| Key | Action |
|---|---|
| W A S D, mouse | Move, look |
| Shift | Sprint. In the scope: hold breath |
| X / C / Space | Crouch / prone / hop or climb a low wall |
| Right mouse | Scope or sights |
| Left mouse | Fire |
| Wheel | Scope zoom. Unscoped: change weapon |
| Q / E in the scope | Elevation down / up |
| 1 2 3 4 | Weapons |
| R / B | Reload / auto or single shots |
| G | Grenade, hold for distance |
| E | Pick up, refill ammo, use a field dressing |
| F | Shoulder the gun without the sight |
| Enter / Esc | Restart the mission / pause |

On a phone or tablet, on-screen controls appear.

## Shooting far

Read the range in the scope, dial the same distance with Q and E, wait for a calm breath, and aim ahead of anything that moves. At 430 m the bullet needs about 0.6 seconds. The arrow in the scope shows the wind; blowing sand and smoke show it too.

## Graphics

The first start picks High, Medium or Low from your graphics chip. Change it on the start screen. If the frame rate drops, the game first trims hidden costs such as far shadows, then lowers its resolution a little, never below a sharp minimum. The pause screen shows the current frame rate and resolution.

## Changing the game

`npm install`, then `npm run dev` for a live version and `npm run build` for a new release in `dist/`. `ARCHITECTURE.md` explains the parts.

The world, trucks, buildings, weapons, effects and sounds were made in code for this game. The people were generated with Higgsfield and fitted to the game's own skeleton and animation.
