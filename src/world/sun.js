import * as THREE from 'three';
import { CITY, JUNGLE } from '../core/map.js';
import { mode } from '../core/mode.js';
// Direction TO the sun. Low, from the left and slightly behind a player who looks north (-Z). Shadows fall right and a little forward.
export const SUN_DIR = (JUNGLE ? new THREE.Vector3(-0.59, 0.735, 0.334) : new THREE.Vector3(-0.82, 0.31, 0.44)).normalize();
export const SUN_COLOR = mode.look.sunColor ? new THREE.Color(...mode.look.sunColor) : JUNGLE ? new THREE.Color(1.0, 0.92, 0.77) : CITY ? new THREE.Color(1.0, 0.80, 0.58) : new THREE.Color(1.0, 0.86, 0.68);
