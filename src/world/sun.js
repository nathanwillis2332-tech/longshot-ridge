import * as THREE from 'three';
import { sunAt } from './sunpath.js';
import { KEYS } from './daylight.js';
// Direction TO the sun, or the moon. At the start low, from the left and slightly behind a player who looks north (-Z): shadows fall right and a little forward. day.js moves this very vector through the day.
export const SUN_DIR = sunAt(KEYS[0].el, new THREE.Vector3());
export const SUN_COLOR = new THREE.Color(...KEYS[0].sun);
