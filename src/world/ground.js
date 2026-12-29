// Height of the drawn ground. If height.js already adds driftAt() it exports HAS_DRIFT = true.
import * as H from './height.js';
import { driftAt } from './drift.js';
export const groundAt = H.HAS_DRIFT ? H.heightAt : (x, z) => H.heightAt(x, z) + driftAt(x, z, H.roadDist(x, z));
