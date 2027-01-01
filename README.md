# Longshot Ridge

A sniper game that runs in the browser, with three modes and three maps. Built with Three.js, Jolt Physics and custom shaders.

| Mode | What it is | Its own site | Link into any site |
|---|---|---|---|
| Mission | One convoy, a garrison, 40 hostiles. Clear the area | https://longshot-ridge.vercel.app | `?mode=mission` |
| Waves | Ten waves of soldiers, each better than the last | https://longshot-ridge-waves.vercel.app | `?mode=waves` |
| Zombies (Dead Waves) | A dead town at night, waves without end | https://longshot-dead-waves.vercel.app | `?mode=zombies` |

Every site has all three modes and opens its own first. Mode, map (Desert, City, Jungle) and difficulty are chosen on the start screen.

## Start

```
npm install
npm run build
npm start
```

Needs Node.js 20 or newer. The game opens at http://127.0.0.1:8080. Use Chrome or Edge on a PC with a graphics card for the best result.

## Mission

Stop the convoy and clear the valley: 40 hostiles, 20 in five trucks, 4 riders on camels and donkeys and 16 guarding the town, the hamlet, the farm and the outposts. If you die, the mission restarts. Who guards what is different every time: other places held, other windows and roofs, men lying in wait beside the road, others on their rounds. After the last one a page shows how it went (see The end of a round).

## Waves

Hold out for ten waves: 15 hostiles in the first, 40 in the last, some in trucks and some on foot. Each wave aims better, reacts faster and comes looking for you sooner, and the men on foot come from other places every time. There are 30 seconds between waves, with health and ammunition filled, unless you killed civilians. If you die you can try the same wave again or start from wave 1.

## How the soldiers fight (Mission and Waves)

The level you choose changes what they do, not how many they are. On every level the first rounds of a fight go wide until they have found the range; on Easy that takes them longest.

| Level | They |
|---|---|
| Easy | fight every man for himself, react slowly, soon stop shooting at a place they no longer see you in |
| Normal | work in teams of two to four: one pair fires while the other runs, then they change. One group at a time goes round you. Sit still long enough and a grenade comes; reload near them and somebody may rush you |
| Hard | the same, quicker and overlapping: groups go round both sides, they rush you when you reload or keep your head down, grenades come early, and when it goes quiet somebody fires just over your cover to keep your head down |

They shout before they do something, and every shout has its own shape: two short syllables, a pair is about to run; one long shout and a quiet answer, somebody goes round you; two sharp ones close together, they are coming at you; one long high call, a grenade; two long loud calls, the next team is on its way; one low call, their leader is down, and for a few seconds nobody gives orders. When half of a team is down the rest falls back to the next one.

Rounds that pass close make you start; in a hail of them the edges of the picture darken a little, the world sounds duller and the sights wander more, but you can always move, aim and shoot.

## Zombies

Hold out as long as you can: 16 of the dead in the first wave, 72 in the tenth, and after that it never ends. A few are always close when the night begins. A shot, a sprint or your torch brings them. Between waves there are 20 seconds; a part of your ammunition comes back, crates have more, and you choose one of three upgrades to keep. After the tenth wave you have held the night: keep going without end, or finish there and take the run as won. If you fall you can try the same wave again or start from wave 1.

| Kind | What to know |
|---|---|
| Walkers | Slow, many. The head ends them, anything else takes several rounds |
| Runners | Fast, weak, loud. On Normal and Hard some of them make for where you are running to |
| Leapers | Jump at you from a distance; from wave 3 on Normal, and always on Hard, in twos from two sides |
| Screamers | Call the others, on harder levels from several sides. Kill them first |
| Spitters | Their bile burns. Keep moving |
| Bloaters | Take a lot, then burst. Do not stand next to one |
| Armoured | Vest and helmet: shoot the helmet off or go for the legs |
| Brute | From wave 5. Walks through walls. Empty everything into its head |

Arms, legs and heads come off; without a leg they crawl. When one grabs you, tap or click fast to tear loose. In every wave a flare goes up: there in time means supplies, too late and they all go wild. The harder the level and the later the wave, the more sides they come from at once; on Hard, and later on Normal, they gather round the corner for a few seconds and then all come together. Buildings break: grenades and rockets blow holes, heavy rounds chew through walls, and when too much of the ground floor is gone the house comes down on whoever is inside. You are Mara or Dex.

## The places

The city's houses have real window frames, shutters, doors, shop fronts, balconies, cornices and chimneys, with worn edges and knocked-off corners; behind closed windows you look into deserted rooms, some with curtains, a few with a lamp (in Zombies it flickers). Nobody is ever in those: whoever shoots at you stands in a window without glass. Rubble, bricks, paper, leaves and weeds lie in the corners of city and desert town. Sandbag walls are stacks of flattened burlap bags, staggered, with dust in the folds. The jungle river is clear at the bank and dark in the middle, with foam where rocks and posts stand in it.

## Light

The day goes on while you play. A Mission begins in the late afternoon (in the jungle after noon) and reaches dusk after a quarter of an hour; in Waves dusk falls with the tenth wave; in Zombies the moon moves, the clouds drift and the east turns pale before the end. Shadows, sky, haze and colours change with it, and every new run begins at the start again. All players see the same time. Rooms get soft light from their windows and doors and dark corners, and a hole shot into a wall lets more in; towards dusk more lamps burn behind the closed windows of the city. On High and Medium on a computer dust and mist also show beams of light; phones and Low leave those out.

In all modes you choose the difficulty (on Easy and Normal aim help is on, on Hard it is off), and behind Settings sound, aim help, blood, look and scope speed, camera shake and graphics. The choices are remembered. Play with friends makes a link for up to three more players.

### With friends, up to four players

One of you taps Play with friends and sends the link, or reads out the ten letters; the others open it, or tap I have a code in any of the three games. Up to three can join, all modes and maps alike. The game begins when whoever made the link and one friend have tapped; whoever comes later joins the running fight beside the others. You stay together from then on: whoever made the link can pick another mode or another map at any time, before a round or after it, and everybody comes along. When one leaves, the others play on; when the one who made the link leaves, the game is over for all.

With one friend he is simply called Friend. With more of them each has a number and a colour, on his name, his marks and in the results. Enemies share themselves out among you, and from three players on a wave is bigger: a quarter more with three, half as many again with four. In Zombies they also come quicker, the more you are. Mission has the same 40 for any number.

It works on any network, also between two phones on mobile data. If you switch to another app, lock the screen or change from wifi to mobile data, the game says that your friend is reconnecting and goes on when the line is back. The place is kept for two minutes; after that, or when the friend has left with Play alone, somebody else can have his place. Whoever comes back, or has loaded the page again by mistake, joins the running fight: no new wave, the points stay. A line with some delay does not make enemies jump: each of you sees them a moment later than they are at the other one's phone, but evenly, and a hit counts where you saw it. A shot that is surely deadly drops your target at once; it counts as soon as the friend's phone agrees.

- **Help him up.** Whoever falls bleeds for about half a minute. Go to him and hold E, on a phone the blue button beside Reload, for four seconds. Letting go or being hit starts it over. If nobody comes he is back after 20 more seconds, or when the wave ends. If you both lie there it is lost.
- **Give ammunition.** Beside a friend whose gun is running low, H or the blue button hands him a magazine or two from your own.
- **Mark enemies.** With one in your sight, V or the blue button shows him to your friends for some seconds, with the distance. Whoever hits him gets a bonus, and so do you.
- Points, kills and the goal count for both. The page at the end shows what each of you did. The one who made the link starts a new round and can cut a break short; the other one can ask for it.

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
| E held, H, V | With a friend: help him up, give him ammunition, mark an enemy for him |
| L | Torch on, off (Zombies) |
| Enter / Esc | Restart the mission, or start the next wave now / pause |

## On a phone

The left thumb walks wherever it lands (push all the way up or tap Run to sprint), also while aiming; the right side looks. The bullet fires: one on each side, and either can be dragged to keep aiming. The crosshair aims. Around the right one sit reload, jump, crouch, prone, run and grenade; behind a scope plus and minus zoom and Hold calms the crosshair. The two guns you carry are at the bottom, All guns opens the picker, and a button appears when ammunition or a dressing is within reach. With a friend one more, blue, comes up beside Reload when you can do something for him. Sideways is best; upright works too. On an iPhone, Share, Add to Home Screen gives the whole screen.

## On the screen

The strip at the top is a compass: the diamond is the nearest group still to deal with, the small box ammunition, the plus a field dressing, red dots the hostiles you have marked. Hold the crosshair on somebody for a moment to mark him; the mark fades. An arc round the middle points to where a shot at you came from. Small ticks confirm a hit: longer for the head, upright bars for metal, red when he is down.

## The end of a round

When three or fewer are left, their places flash up every twelve seconds or so, in the picture, through the scope and on the compass, with the rough distance; not while you see them all anyway. In a game for two both of you see it.

The page at the end shows the best moment of the run (a head shot at 412 m, 4 with one grenade, 9 in a row), points, time, accuracy, the longest shot, the three weapons with the most kills and your way to the next rank, next to the best results kept on this device. Accuracy counts rounds that struck somebody; rockets and grenades do not count as shots. After wave 10 of Zombies: Enter keeps going, F finishes. With a friend the one who made the link decides.

## Shooting far

With aim help on the scope works out range, drop and wind for whatever is under the crosshair, so the round lands on the red dot. For somebody who moves, put the dot on the blue ring. With aim help off, read the range, press T (or dial with Q and E), hold into the wind and aim ahead of anything that moves; the marks under the centre show the drop at each hundred metres. At 430 m the bullet needs about 0.6 seconds. The arrow in the scope shows the wind; blowing sand, rain and smoke show it too.

## Where a round landed

Every surface answers a hit in its own way, so you can read the strike through the scope: a column of sand or clods, pale dust and crumbs off plaster, red dust off brick, splinters off wood, sparks off steel, a spray of glass, a crown of water, leaves that jump. The size follows the round, from 9 mm to 12.7 mm. The hole stays: chipped plaster, a star in a window, a torn plank, bright metal where the paint is gone. The oldest marks fade first, and when a wall falls its marks go with it. Sandbags run out for a moment.

A truck that blew up burns for about two minutes, lights up whatever stands around it, then smoulders and at last only smokes. The smoke leans with the wind, so it shows how to hold.

## Graphics

The first start picks High, Medium or Low from your graphics chip. Change it on the start screen. If the frame rate drops, the game first trims hidden costs such as far shadows, then lowers its resolution a little, never below a sharp minimum. The pause screen shows the current frame rate and resolution. If the picture ever stands still for more than a moment, Settings shows the longest stop and what was going on.

## Changing the game

| Command | What it does |
|---|---|
| `npm run dev` | live version while you work, opens Mission; add `?mode=waves` or `?mode=zombies` |
| `npm run build` | release in `dist/` for the mode named in GAME_MODE, else Mission |
| `npm run build:mission`, `build:waves`, `build:zombies` | release that opens this mode first |
| `npm test` | all checks (needs a build); `npm run test:unit` only those without a browser |

`STATUS.md` says where the work stands and what is open. `ARCHITECTURE.md` explains the parts, `src/modes/README.md` how to change or add a mode, `AGENTS.md` the rules for changes. Every push builds all three modes and runs the checks on GitHub.

Playing together needs the room service in the folder `relay`, which runs on Cloudflare's free plan. `relay/README.md` says how to put it online; its address goes into `src/net/address.js`.

The three sites build from this repository. Each Vercel project has the environment variable GAME_MODE set to `mission`, `waves` or `zombies`; the rest is in `vercel.json`.

The world, trucks, buildings, weapons, effects and sounds were made in code and in Blender for this game, with some photo-scanned surfaces. The people (since version 38 / 26 / 26 twelve more of them: townspeople, fighters and the dead; every match has others) and, since version 39 / 27 / 27, sandbags, sacks, hay, tyres, drums, jars, firewood and rubble were generated with Higgsfield and fitted to the game's own skeleton and animation. Mission and Waves also have a bomb runner: a man with a big pack and a red lamp who runs at you. Shoot the pack. Since version 40 / 28 / 28 you are a soldier with helmet, headset and plate carrier, the AR has a suppressor, laser box and light, and your steps on sand, dirt and leaves are recordings. Since version 41 / 29 / 29 all other guns look as real as the AR. `CREDITS.md` lists everything that comes from elsewhere.
