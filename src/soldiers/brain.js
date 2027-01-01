/*
 What a hostile does, as a behaviour tree (see bt.js). Read it from the top: the first branch that applies wins, every frame.
 The leaves are the fighter's own methods; `mode` says which of them is under way, so an interrupted man drops one leaf and starts another.
*/
import { sel, seq, when, act, chance, cooldown, queued, RUN } from './bt.js';
const mode = (...m) => (f) => m.includes(f.mode), go = (name, m, fn) => when(name, mode(...m), act(name, (f, dt) => { fn(f, dt); return RUN; }));
const alert = (f) => f.state !== 'unaware' && f.state !== 'suspicious';

/** Where to fight from. Runs once per decision, one man per frame; each leaf either takes a place or fails. `f.P` is the picture he has: threat, distance, squad. */
export const PLACE = sel('choose a place',
  when('nothing known', (f) => !f.P.k, act('search', (f) => f._doSearch())),
  when('no way down from here', (f) => f.holds(), act('hold the post', (f) => f._doHold())),
  when('still looking about', (f) => f.P.stage > 0, act('take cover', (f) => f._doCover())),
  when('told to fall back', (f) => !!f.team?.back && !f.backed, act('run back', (f) => f._doBack())),
  when('told to rush him', (f) => !!f.rush, act('run at him', (f) => f._doRush())),
  when('face to face', (f) => f.sees && f.P.d < 13 && !f.P.burnt, chance(0.75, act('fight where he stands', (f) => f._doOpen(true)))),
  when('ordered to go round', (f) => f.squad.flankOrder(f), act('flank', (f) => f._doFlank())),
  when('launcher in the wall here', (f) => f.arm === 'rpg' && f.noPeek > 1, act('step out for a clear shot', (f) => f._stepOut())),
  when('truck gun without a gunner', (f) => !!(f.P.gun = f.dir.freeGun(f)), act('man the gun', (f) => f._doGun())),
  when('he is in a house', (f) => !!(f.P.exit = f.dir.siege.h && f.pos.distanceTo(f.dir.siege.h.pos) < 75 ? f.dir.siege.watchPoint(f) : null), act('cover an exit', (f) => f._doWatch())),
  when('not his turn', (f) => f._waits(), act('stay where he is', (f) => f._stay())),
  when('he stands well where he is', (f) => !f.cycles, act('use it', (f) => f._here())),
  when('his team moves up', (f) => !!f.team?.push && f.cycles > 0 && !f.role && f.P.d > f._how().keep, act('next cover nearer to him', (f) => f._doBound())),
  when('houses near', (f) => f.P.stage === 0 && f._likesHouses(), act('take a window or roof', (f) => f._doHouse())),
  act('take cover', (f) => f._doCover()),
  when('he cannot be seen from here', (f) => f.P.d < 240 && !f.sees && f._myTurn(), act('move up', (f) => f._advance(f.P.threat))),
  when('the others go first', (f) => f.P.d < 240 && f._inTeam() && !f.sees, act('wait behind something', (f) => f._doWait())),
  act('fight in the open', (f) => f._doOpen(false)));

export const BRAIN = sel('hostile',
  when('knocked down', (f) => !!f.rising, act('get up', (f, dt) => { f._rise(dt); return RUN; })),
  when('leg or lung hit', (f) => f.kneeT > 0 && !f.seat && f.mode !== 'travel', act('on one knee', (f, dt) => { f._kneel(dt); return RUN; })),
  when('truck on fire', (f) => f.truck && f.seat && (f.truck.state === 'burning' || f.truck.state === 'wreck') && f.mode !== 'bail', act('get out', (f) => f._bailNow())),
  when('grenade or fire close', (f) => f.dir.hazards.length > 0 && (f.hzT = (f.hzT || 0) - f.dtN) <= 0, act('run from it', (f) => { f.hzT = 0.15; return f._danger(0.15) || f.mode === 'flee' ? f._fleeing(0) || RUN : false; })),
  when('no gun in his hands', (f) => f.unarmed && !f.seat && f.mode !== 'travel' && f.mode !== 'flee' && f.mode !== 'stood' && alert(f), act('get behind something', (f, dt) => { f._saveHimself(dt); return RUN; })),
  go('keep running', ['flee'], (f, dt) => f._fleeing(dt)),
  go('getting off or on', ['travel'], () => {}),
  when('on the truck', (f) => !!f.seat, sel('on the truck', go('mounted gun', ['gun'], (f, dt) => f._gunner(dt)), go('from the saddle', ['saddle'], (f, dt) => f._saddle(dt)), go('jump off', ['bail'], (f, dt) => f._bail(dt)), go('ride', ['ride'], (f, dt) => f._ride(dt)))),
  go('it is over', ['stood'], (f) => { f.S.aim = 0; f.S.look = null; f.S.stance = 'stand'; }),
  when('fight', alert, sel('fight',
    go('startled', ['react'], (f) => { f.S.look = f._estimate(); if (f.busy <= 0) f._plan(); }),
    when('runs with the charge', (f) => f.pack && f._mayCharge(), act('run at him with it', (f, dt) => { f._charge(dt); return RUN; })),
    go('not any more', ['charge'], (f) => f._plan()),
    go('storm the house', ['raid'], (f, dt) => f._raid(dt)),
    when('needs a place', mode('think'), act('look towards him', (f) => { f.S.look = f._estimate(); }), queued(PLACE)),
    go('to the truck gun', ['mount'], (f, dt) => f._mount(dt)),
    when('at his place', mode('run', 'hide', 'peek'), sel('at his place',
      go('run there', ['run'], (f, dt) => f._run(dt)),
      when('stay down', mode('hide'), sel('stay down',
        when('grenade in hand', (f) => f.frags > 0 && !f.reloading, act('throw it', (f) => { const e = f._estimate(); return f.hideT > 0.2 || !e || !f._maybeGrenade(f.dtN * 6, e) ? false : (f.hideT = Math.max(f.hideT, 1.6), RUN); })),
        act('hide, reload, listen', (f, dt) => { f._hiding(dt); return RUN; }))),
      go('lean out and fire', ['peek'], (f, dt) => f._peeking(dt)))),
    go('stand and fight', ['open'], (f, dt) => f._open(dt)),
    go('hunt', ['hunt'], (f, dt) => f._hunt(dt)))),
  when('uneasy', (f) => f.state === 'suspicious' && !f.seat, act('look and listen', (f, dt) => { f._suspicious(dt); return RUN; })),
  sel('peace', go('daily life', ['life'], (f, dt) => f._life(dt)), go('walk over', ['stroll'], (f) => f._stroll()), act('stand about', (f, dt) => { if (f.mode === 'hunt') f._hunt(dt); else f._post(dt); return RUN; })));
void seq; void cooldown;
