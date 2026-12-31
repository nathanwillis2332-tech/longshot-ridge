/*
 What they shout before they do something. No words, but every kind has its own shape, so that whoever listens knows what is coming a moment before it comes:
   go       two short syllables: a pair is about to run, the others open fire        round   a long shout and, a little later, a quiet answer from the men who go round him
   rush     two sharp shouts close together, high: they come at him                  nade    a long high call, then the grenade
   help     two long calls, loud: the next team is on its way                        lost    one low call: their leader is down                    back    a low short shout: they fall back
 [sound, pitch, gain, seconds later]
*/
export const CALLS = {
  go: [['voiceReload', 1.12, 0.9, 0]], round: [['shout', 0.98, 1, 0]], answer: [['voiceReload', 0.95, 0.5, 0]], rush: [['shout', 1.24, 1.15, 0], ['shout', 1.32, 1.15, 0.36]], nade: [['voiceCall', 1.22, 1.1, 0]],
  help: [['voiceCall', 0.96, 1.25, 0], ['voiceCall', 1.02, 1.25, 1.1]], lost: [['voiceCall', 0.82, 0.9, 0]], back: [['shout', 0.80, 1, 0]],
};
/** Only the sound of it: also on the second player's machine. No kind: a plain shout. */
export function cry(ctx, f, kind) { const p = f.eye.clone(), L = CALLS[kind]; if (!L) { ctx.audio?.play?.('shout', { pos: p, gain: 0.9, pitch: f.traits.pitch }); return; } for (const [name, pitch, gain, late] of L) { const o = { pos: p, gain, pitch: f.traits.pitch * pitch }, go = () => ctx.audio?.play?.(name, o); if (late && ctx.enemies?.later) ctx.enemies.later(late, () => f.alive && go()); else go(); } }
