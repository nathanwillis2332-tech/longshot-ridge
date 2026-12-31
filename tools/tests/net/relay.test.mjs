// The room service (relay/src) in the stand-in that the other checks use: coming in, a wrong key, a third player, lost and regained places, the host's reload, limits, rubbish. Twice: awake, and as Cloudflare may run it, forgetting in every pause what it has not written down.
import { relay } from '../lib/relay.mjs'; import { cases } from '../../../relay/test/cases.mjs';
let bad = 0; for (const sleepy of [false, true]) { console.log(sleepy ? '--- with a room that sleeps in every pause' : '--- awake'); const r = await relay({ keep: 1.5, sleepy }); bad += await cases({ at: r.at, keep: 1.5, restart: () => r.restart(), log: (t) => { if (!/^(BAD|ALL)/.test(t)) console.log(t); } }); r.close(); }
console.log(bad ? 'BAD ' + bad : 'ALL OK'); process.exit(bad ? 1 : 0);
