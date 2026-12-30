// The dead, by what they were. hp: what it takes to the body (a head shot ends almost all of them). walk, far, run: metres per second near you, on the way to you, and at a run (you jog at 4.7 and sprint at 7.7);
// runs: share that can run. hit: damage of a blow, bite: of a bite, each. reach: metres. torso: how much of a body hit counts. weight: how little a hit moves it. body: scale. mesh: whose body it borrows. eye: colour of its eyes.
export const TYPES = {
  hoodie: { name: 'Walker', hp: 92, walk: [1.9, 2.8], far: [3.0, 3.8], run: [5.0, 5.8], runs: 0.32, hit: 14, bite: 12, reach: 1.15, torso: 0.62, weight: 1, body: [0.97, 1.04] },
  office: { name: 'Walker', hp: 96, walk: [1.8, 2.6], far: [2.9, 3.6], run: [4.8, 5.6], runs: 0.24, hit: 14, bite: 12, reach: 1.15, torso: 0.62, weight: 1, body: [0.97, 1.04] },
  nurse: { name: 'Runner', hp: 74, walk: [2.6, 3.3], far: [3.5, 4.2], run: [5.7, 6.5], runs: 0.8, hit: 12, bite: 11, reach: 1.1, torso: 0.68, weight: 0.8, body: [0.93, 0.98] },
  leaper: { name: 'Leaper', mesh: 'nurse', hp: 66, walk: [3.2, 3.8], far: [4.2, 4.8], run: [6.0, 6.8], runs: 1, hit: 15, bite: 13, reach: 1.1, torso: 0.7, weight: 0.8, body: [0.93, 0.98], eye: [1.0, 0.30, 0.04, 3.2] },
  screamer: { name: 'Screamer', mesh: 'office', hp: 120, walk: [2.2, 2.6], far: [3.6, 4.2], run: [4.8, 5.2], runs: 0, hit: 12, bite: 11, reach: 1.15, torso: 0.62, weight: 1.2, body: [0.97, 1.04], eye: [0.45, 0.80, 1.0, 3.2] },
  spitter: { name: 'Spitter', mesh: 'office', hp: 100, walk: [1.8, 2.3], far: [3.3, 4.0], run: [4.6, 5.2], runs: 0.1, hit: 12, bite: 11, reach: 1.15, torso: 0.66, weight: 1, body: [0.97, 1.04], eye: [0.40, 1.0, 0.16, 3.6] },
  fat: { name: 'Bloater', hp: 250, walk: [1.9, 2.3], far: [2.6, 3.1], run: [3.4, 3.9], runs: 0.2, hit: 20, bite: 16, reach: 1.25, torso: 0.62, weight: 2, body: [1.02, 1.08] },
  riot: { name: 'Armoured', hp: 190, walk: [2.0, 2.6], far: [3.0, 3.6], run: [4.3, 4.9], runs: 0.4, hit: 20, bite: 14, reach: 1.2, torso: 0.34, weight: 1.8, helmet: 150, body: [1.02, 1.06] },
  brute: { name: 'Brute', hp: 1500, walk: [2.5, 2.9], far: [3.6, 4.0], run: [5.6, 6.2], runs: 1, hit: 46, bite: 46, reach: 2.0, torso: 0.55, weight: 9, body: [1.30, 1.38] },
};
