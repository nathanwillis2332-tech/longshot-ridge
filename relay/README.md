# The room service

This small service brings two players together. Both games open a line to a room here (a WebSocket on port 443, which works wherever web pages work). Then they try to reach each other directly; when their networks forbid that, everything goes through the room. It runs on Cloudflare's free plan and uses one product only: a Worker with one Durable Object (a tiny computer with a little storage) per room.

| File | What it is |
|---|---|
| `src/games.js` | which games may use it, from which addresses, how many players per room. **This is the file you edit for another game** |
| `src/index.js` | the way in: `/health`, and `/v1/<game>/<room>` |
| `src/room.js` | one room: places, who is there, what is being played, passing messages on. The list of all messages stands at its top |
| `wrangler.jsonc` | settings for Cloudflare: name of the service, storage kind, how long a place is kept |
| `test/` | the checks, `npm ci && npm test` in this folder runs them on Cloudflare's own runtime on your machine |

## Put it online (about ten minutes, from a phone too)

You give nobody a key. You sign in to Cloudflare yourself, Cloudflare asks GitHub for access to this one repository, and you confirm that on GitHub's page. The free plan is enough; no card is needed for it, and nothing here needs a paid plan. If a page asks for a payment, you are on the wrong page: go back.

The words on Cloudflare's pages change now and then. These are the ones known when this was written; look for the nearest match.

1. Open `dash.cloudflare.com`, make an account (or sign in) and confirm your e-mail address.
2. In the menu on the left (on a phone behind the three lines): **Compute (Workers)**, then **Workers & Pages**. The first time Cloudflare asks you to pick a name for your account's addresses, the part before `.workers.dev`. Pick something short; it becomes part of the service's address.
3. **Create** (or **Create application**), then **Import a repository**. Connect GitHub. On GitHub's page choose **Only select repositories** and only `longshot-ridge`, then **Install & Authorize**.
4. Choose `longshot-ridge` and fill in:

   | Field | Value |
   |---|---|
   | Project name (Worker name) | `longshot-ridge` (it has to be the same as `name` in `wrangler.jsonc`) |
   | Production branch | `main` once this folder is in `main`; until then the branch that has it, `next` |
   | Build command | leave empty |
   | Deploy command | `npx wrangler deploy` (already filled in) |
   | Root directory (under Advanced settings) | `relay` |
   | Builds for other branches | off |

5. **Save and Deploy** (or **Create and deploy**). It takes a minute or two.
6. The page of the service shows its address, `https://longshot-ridge.<your name>.workers.dev`. Open that address with `/health` behind it. It works when the page says `"ok":true`; `places` says how many players fit into a room of each game (4 for `longshot`).
7. Send that address to whoever works on the game, or put it into the game yourself: `src/net/address.js`, the one line `export const RELAY = '';` becomes `export const RELAY = 'longshot-ridge.<your name>.workers.dev';` (without `https://`). The address is no secret.

**A Worker that is already there and shows "Hello world"** (this is where the owner's stood on 31 December 2026): **Workers & Pages**, `longshot-ridge`, **Settings**, **Builds**, **Connect**. Choose this repository, branch `next`, build command empty, deploy command `npx wrangler deploy`, root directory `relay`. Cloudflare builds at the next push to that branch.

Good to set afterwards, in the service's **Settings**, **Build**: **Build watch paths**, include `relay/*`. Then only changes in this folder deploy the service again. Every deployment cuts all lines for a moment; the games come back by themselves within a few seconds.

From a computer instead: `cd relay && npm ci && npx wrangler login && npm run deploy`.

## What the free plan carries

Limits per day, for the whole account, counted anew at midnight UTC: 100,000 requests and 13,000 GB-seconds. A socket message to the service counts as a twentieth of a request; messages from the service and the "still there?" signals are free.

| | A direct line | Everything through the room |
|---|---|---|
| Messages to the service | a few when they meet | about 11 to 12 a second from each player |
| Requests in an hour of play | under 20 | about 4,200 |
| GB-seconds in an hour of play (128 MB while awake) | next to none, the room sleeps | 461 |
| Hours of play a day until the limit | no practical limit | about 24 |

That is for two. Four players with everything through the room: about 67 messages a second to the service from all together, some 12,000 requests an hour, so about 8 hours a day. With direct lines it is next to nothing for four as well.

When a limit is reached the service answers nobody until midnight UTC; the game then says that there is no line. Nothing is charged.

## What it knows, and what keeps strangers out

- The link of a game is `...?duo=ABCDEF#k=...`. The service knows the room, `ABCDEF`. The key behind the `#` is never sent: the page makes a hash of it and shows that. Whoever types the code by hand shows the hash of the first four letters; after five wrong ones a room only takes the whole key.
- A place belongs to the device that took it (a hash again, a different one in every room). It is kept for 2 minutes after the line is lost. Another device gets it after that, or at once when the first one left with "Play alone".
- Only pages from the addresses in `src/games.js` get in. Limits: 131,072 characters a message, 110 messages and 600,000 characters a second for each player (a host talks to three) (a burst may be higher), 6 at the door of a room, four players in it, 60 different rooms an hour from one address.
- It writes no log. A room is deleted when the host leaves, or 2 minutes after the last one is gone. For the limit per address it keeps, for an hour, which rooms were opened, in an object whose name is made from the address by a one-way function.

## Another game

1. Add it to `src/games.js`: `'my-game': { places: 2, sites: ['https://my-game.vercel.app'], vercel: ['my-game'] }`, and deploy (a push does it).
2. Copy `src/net/link.js`, `room.js`, `direct.js` and `address.js` from this repository into the game. They need nothing else, no package and nothing of Longshot Ridge.
3. In the game:

```js
import { Link, newCode } from './net/link.js';
const code = host ? newCode() : codeFromTheLink;              // 18 letters; the first 6 are the room
const link = new Link({ game: 'my-game', host, code, now: { level: 3 }, info: { build: '1.4' }, on: {
  state(name, info) {},   // ready (host: waiting), joined, lost, wait (friend is reconnecting), back, over (he left), error
  now(what) {},           // what is being played, when the host changes it
  say(message) {},        // arrives always and in order, whatever happens to the line
  blurt(buffer) {},       // an ArrayBuffer; may be lost (positions)
} });
link.say({ hello: 'friend' });
link.blurt(new Int16Array([1, 2, 3]).buffer);
link.play({ level: 4 });   // host: another level for both
link.leave();              // for good; the other one is told
```

Send positions about ten times a second and put small messages together; that keeps an evening far below the limits.
