// Physical layout of the five trucks. Truck space: metres, +Z front, +X left, Y up, origin on the ground midway between the axles.
// tools/blender/trucks/designs.py holds the same axle / radius numbers; keep them in step.
export const SPECS = [
  { id: 0, name: 'scout', zf: 1.525, zr: -1.525, track: 1.46, trackR: 1.46, R: 0.372, Wt: 0.215, rim: 0.205, mass: 1850, com: [0, 0.74, 0.05], half: 0.84, front: 2.32, rear: -2.62, cab: [1.05, -1.0], roof: 1.72, belt: 1.05, floor: 0.42, freq: [1.45, 1.55], damp: 0.26 },
  { id: 1, name: 'mule', zf: 1.675, zr: -1.675, track: 1.52, trackR: 1.52, R: 0.405, Wt: 0.225, rim: 0.215, mass: 2350, com: [0, 0.82, -0.05], half: 0.90, front: 2.42, rear: -2.85, cab: [1.16, -0.28], roof: 1.88, belt: 1.18, floor: 0.48, freq: [1.35, 1.45], damp: 0.25 },
  { id: 2, name: 'ochre', zf: 1.55, zr: -1.55, track: 1.48, trackR: 1.48, R: 0.385, Wt: 0.22, rim: 0.205, mass: 2050, com: [0, 0.78, 0.0], half: 0.86, front: 2.36, rear: -2.58, cab: [1.05, -0.84], roof: 1.79, belt: 1.10, floor: 0.44, freq: [1.4, 1.5], damp: 0.25 },
  { id: 3, name: 'pearl', zf: 1.475, zr: -1.475, track: 1.44, trackR: 1.50, R: 0.372, Wt: 0.20, rim: 0.205, mass: 1750, com: [0, 0.74, 0.05], half: 0.86, front: 2.20, rear: -2.42, cab: [0.98, -0.50], roof: 1.78, belt: 1.10, floor: 0.44, freq: [1.45, 1.6], damp: 0.24 },
  { id: 4, name: 'brick', zf: 1.225, zr: -1.225, track: 1.40, trackR: 1.40, R: 0.355, Wt: 0.20, rim: 0.195, mass: 1700, com: [0, 0.80, 0.12], half: 0.82, front: 2.12, rear: -2.10, cab: [2.08, 0.40], roof: 1.98, belt: 1.17, floor: 0.50, freq: [1.55, 1.6], damp: 0.25 },
];
export const WHEEL_IDS = ['FL', 'FR', 'RL', 'RR'];
