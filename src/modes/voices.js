// Modes with sounds of their own. Loaded by the sound worker too, so keep it apart from the rest of a mode.
export const VOICES = { zombies: () => import('./zombies/voices.js') };
