// ZOMBIES: how loud and how far its sounds (voices.js) carry. first: made before the others when there is no worker. cloth: how much of his jacket is heard when he runs.
export const sounds = {
  first: ['wind'], cloth: 0.45,
  table: { stepSand: { g: 0.30, ref: 2.5, v: 0.1 },
    zGroan: { g: 0.72, ref: 7, p: 0.92, v: 0.05, s: 0.3 }, zSnarl: { g: 0.85, ref: 7, p: 0.95, v: 0.05, s: 0.3 }, zScream: { g: 0.9, ref: 16, p: 0.8, v: 0.05, s: 0.55 }, zDie: { g: 0.75, ref: 7, p: 0.95, v: 0.05, s: 0.25 }, zRoar: { g: 1.1, ref: 22, p: 0.75, v: 0.03, s: 0.7 }, zFlesh: { g: 0.7, ref: 6, p: 0.95, v: 0.08, s: 0.1 }, zPop: { g: 0.95, ref: 9, p: 0.9, v: 0.07, s: 0.25 }, zTear: { g: 0.85, ref: 7, p: 0.95, v: 0.07, s: 0.2 }, zBite: { g: 0.85, ref: 5, p: 1, v: 0.07, s: 0.1 }, zClaw: { g: 0.85, ref: 5, p: 1, v: 0.07, s: 0.1 }, zBurst: { g: 1.1, ref: 13, p: 0.85, v: 0.05, s: 0.4 }, horde: { g: 0.5 }, wallBreak: { g: 1.0, ref: 14, p: 0.85, v: 0.08, s: 0.4 }, collapse: { g: 1.25, ref: 26, p: 0.75, v: 0.05, s: 0.6 }, rain: { g: 0.42 }, thunder: { g: 1.0, v: 0.08 }, },
};
