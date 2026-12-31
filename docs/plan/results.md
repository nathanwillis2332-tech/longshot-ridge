# What the upgrades brought, with numbers

From the reports of those who built each piece, 30 December 2026. "Not proven" is meant literally.

## 1 More of the map
- `src/enemies/places.js` lists all places to fight from (desert about 800, jungle over 1,000, city about 7,000); `src/soldiers/deploy.js` draws who stands where before every run and wave. A third of the places is in use at a time.
- 20 runs each, places at the start, before and after: Mission desert 16 and 240, city 20 and 352, jungle 17 and 359. Most used place: 100 % of the runs before, at most 20 % after. During the fight at most 35 %. The men around the convoy still repeat (up to 90 %).
- City houses that can be entered: 18 before, 75 after. Physics bodies in the city 7,111 and 11,126 (limit 13,312, Zombies 15,360).
- Zombies was varied before and did not become more so.

## 2 Team tactics
- Tables per level: `src/soldiers/doctrine.js`, `src/modes/zombies/enemies/pack.js`.
- 120 fights per level without a picture, before and after: moves with a comrade covering 37 and 35 % on Easy, 37 and 74 % on Normal, 39 and 77 % on Hard. Rushes on a reload on Hard 25 and 47 %. Grenades on Hard 14 and 58.
- Whole Mission games with a scripted average player, lives lost per minute, before phase 1 and now (desert, city, jungle): Easy 0.82, 0.27, 0.85 and 0.61, 0.00, 0.45. Normal 2.49, 0.93, 2.42 and 1.72, 0.62, 1.62.
- Zombies on Normal: survives 311 s before, 280 s now; the difference is smaller than the spread between runs. If it is too hard, lower `sides` and `call` for normal in `pack.js`.
- Longest update in the city 188 to 271 ms before, 10 to 43 ms after.
- Measured before phases 5 and 6 were joined. Hard and Waves were not in the comparison of whole games.

## 3 End of a round
- `src/hud/last.js`, `src/hud/tally.js`, `src/hud/summary.js`, `src/modes/zombies/hud/victory.js`. Own grenade and rocket kills bring points now in Mission and Waves.

## 4 Two players
- `src/net/rules.js` lists every message, `src/net/judge.js` works out what the guest did. 17 hostile messages got through before, none after. A scripted honest guest had no hit refused.
- Bleeding 40, 30 or 22 s by level; helping up takes 4 s.

## 5 Light
- `src/world/day.js`: one number from the start of a game to its end moves everything together. Mission 15 minutes, Waves and Zombies ten waves. The host tells the guest the time.
- Rooms: desert traced with Cycles into `sites.dat` (`tools/blender/sites/light.py`), city and jungle worked out when a house is built (`src/sites/roomlight.js`).

## 6 Hits
- `src/fx/matter.js` knows 22 materials, `src/fx/strikes.js` has a recipe for each. New fires go through `src/fx/firelight.js` and add no lights of their own.
- Effects with six burning wrecks: 3.36 ms before and 1.93 after on High, 2.29 and 1.28 on Low.

## Look pass
- 53 pieces modelled in Blender (`tools/blender/city/facade.py`), all drawn in one call (`src/world/pieces.js`). `pieces.js` needs the exact text of the surface shader in `src/sites/material.js` and says so on the console when it has changed.
- `?kit=0`, `?rooms=0`, `?litter=0` switch the parts off for comparison.

## All together (build of 30 December, evening)
- Draw calls on High with everything: Mission city 357 to 374, Zombies city 185 to 305, desert 283 to 452. Before the upgrades single city views had over 600.
- Triangles on High: city about 1 million; desert valley 2.55 and town 2.80 million, over the limit of 2.5.
- Download, before and after, in MB: Mission and Waves desert 89.1 and 89.5, city 76.0 and 77.0, jungle 87.8 and 88.1. Zombies 74.1 and 74.5, 64.3 and 65.4, 76.2 and 76.5.

## Two players, new line (31 December)
- The version before, with a direct line forbidden: the two never found each other (45 s). Now they play through `relay/`.
- Cuts of 3, 20 and 90 s: the same fight goes on. Before, the host started the wave again.
- Distance of a moving enemy at the friend from his place at the host, 95 % of the time, before and after: wifi 0.75 and 0.04 m, mobile 0.79 and 0.03, through the service 0.85 and 0.15, bad line 0.82 and 0.07 (Mission; simulated lines, `tools/tests/lib/line.mjs`; the comparison favours "before").
- Messages through the service about 22 a second for both together; the free plan carries about 24 hours of play a day.
- Not proven: two real phones on two networks, the deployed service.
