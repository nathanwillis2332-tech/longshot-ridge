import * as THREE from 'three';
import { CITY } from '../core/map.js';
// Direction TO the sun. Low, from the left and slightly behind a player who looks north (-Z). Shadows fall right and a little forward.
export const SUN_DIR = new THREE.Vector3(-0.82, 0.31, 0.44).normalize();
export const SUN_COLOR = CITY ? new THREE.Color(1.0, 0.80, 0.58) : new THREE.Color(1.0, 0.86, 0.68);
