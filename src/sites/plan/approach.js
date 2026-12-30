// Cover on the open ground between the foot of the ridge and the town, and the ruined fold where the town start begins. No levelled pads: every piece stands on the ground as it is.
import { heightAt } from '../../world/height.js';
import { OUTPOSTS } from '../../world/layout.js';
import { Chunk } from './kit.js';
const D = Math.PI / 180, N = Math.PI, win = (at, w = 1.1, y0 = 1.05, y1 = 1.9) => ({ at, w, y0, y1, kind: 'window' });
const mk = (S, out) => { const s = OUTPOSTS.find((q) => q.id === S); return (id, x, z, yaw = 0) => { const c = new Chunk(S, id, x - s.x, z - s.z, yaw * D, { y: heightAt(x, z) }); out.push(c); return c; }; };
/** Tumbled field wall along local x, about breast high, with a low place to shoot over. */
const field = (c, x0, z, x1, prof, o = {}) => c.wall(x0, z, x1, o.z1 ?? z, { t: .46, h: 1.4, prof, ...o });

export function approach() { // local -z = toward the road and the town
  const out = [], C = mk('approach', out);
  { const c = C('a1', -38, -212, 6); field(c, -4.2, 0, 3.4, [[0, .7], [1.2, 1.25], [3, 1.3], [3.8, .95], [5.2, 1.0], [6, 1.35], [7.6, .8]]); c.wall(3.3, 0, 4.2, 2.8, { t: .46, h: 1.2, prof: [[0, .8], [1, 1.15], [2.9, .4]] }); // foot of the trail
    c.prop('bricksFallen', -4.4, .7, {}); c.prop('stones', 1.0, 1.0, {}); c.prop('brush', -5.2, .4, {}); c.prop('trough', -1.6, 1.3, { yaw: .1 }); c.post(-.2, .75, N, 'wall', { low: true, y: .02 }); }
  { const c = C('a2', -10, -258, -8); c.prop('cart', .4, 0, { yaw: 1.35 }); field(c, -5.6, .3, -1.4, [[0, .5], [.9, 1.15], [3.2, 1.2], [4.2, .7]]); field(c, 2.2, -.3, 5.0, [[0, .9], [1.2, 1.3], [2.8, .5]]); c.prop('hay', -2.6, 1.2, { yaw: .3 }); c.prop('hay', -1.5, 1.3, { yaw: -.2 }); c.prop('wheel', 1.4, .9, {}); c.prop('stones', 3.6, .8, {}); }
  { const c = C('a3', 3, -292, 4); // the dug-in post: sandbags on three sides, open at the back, a rest at chest height toward the road
    c.prop('sandbags', -1.95, -1.9, { yaw: .05 }); c.prop('sandbags', .05, -2.05, {}); c.prop('sandbags', 2.05, -1.9, { yaw: -.06 }); c.prop('sandbags', -3.1, -.9, { yaw: 1.45 }); c.prop('sandbags', -3.2, 1.1, { yaw: 1.62 }); c.prop('sandbags', 3.2, -.9, { yaw: 1.7 }); c.prop('sandbags', 3.3, 1.1, { yaw: 1.52 });
    c.prop('block', -2.5, -2.75, { yaw: .3 }); c.prop('jersey', 1.6, -3.0, { yaw: .05 }); c.prop('crateL', -2.3, 1.5, { yaw: .15 }); c.prop('crate', 2.55, -.2, { yaw: 1.5 }); c.prop('barrel', 2.6, 1.6, {}); c.prop('jerrycan', 2.1, 1.75, { yaw: .6 }); c.prop('bundle', -2.5, .3, { yaw: 1.4 }); c.prop('tyre', 3.9, 2.3, {}); c.prop('scrapSheet', -4.2, -1.8, {}); c.prop('stakes', 4.6, -2.4, {});
    c.post(-1.0, -1.05, N, 'wall', { low: true, y: .02 }); c.post(1.0, -1.1, N, 'wall', { low: true, y: .02 }); c.spot('cache', -.4, 1.5, 0, { ground: 1 }); c.pickup(2.55, -.2, .47); }
  { const c = C('a4', -21, -322, -10); field(c, -3.8, 0, 3.6, [[0, 1.1], [1.6, 1.35], [2.6, .8], [3.8, .85], [4.8, 1.3], [7.4, .6]]); c.wall(-3.7, .1, -4.3, 3.2, { t: .46, h: 1.3, prof: [[0, 1.1], [1.6, 1.0], [3.1, .4]] }); c.prop('bricksFallen', 3.8, .8, { n: 1 }); c.prop('palmLog', 1.2, 2.2, { yaw: .3 }); c.prop('brush', -2.8, 1.2, {}); }
  { const c = C('a5', 13, -336, 10); field(c, -3.4, 0, 4.0, [[0, .6], [1, 1.2], [3, 1.3], [4, .9], [5, .95], [6, 1.3], [7.4, 1.0]]); c.prop('blockS', -4.2, .6, { yaw: .4 }); c.prop('stones', .6, 1, {}); c.prop('tyres', 3.3, 1.0, {}); c.prop('barrelLying', -1.4, 1.1, { yaw: .1 }); }
  { const c = C('a6', -7, -366, -3), x0 = -3.4, x1 = 3.4, z0 = -2.6, z1 = 2.6; // ruined pump house: two windows to the road, the back wall fallen
    c.room(x0, z0, x1, z1, { h: 2.7, t: .46, N: [win(-1.75), win(1.5, 1.3, 1.05, 2.0)], S: [], E: [{ at: 1.2, w: 1.3, y0: 0, y1: 99, kind: 'gap' }], W: [win(-.4, .8, 1.15, 1.85)], pN: [[-3.4, 2.75], [-.6, 2.6], [.2, 2.3], [2.6, 2.5], [3.4, 2.1]], pS: [[-3.4, 1.9], [-2.2, 1.1], [-1.2, .3], [1.4, .25], [2.4, .9], [3.4, 1.3]], pW: [[-2.6, 2.7], [.6, 2.3], [2.6, 1.8]], pE: [[-2.6, 2.1], [-.6, 1.6], [2.6, 1.3]] });
    c.prop('engine', -2.2, 1.2, { yaw: .3 }); c.prop('barrel', 2.7, -1.9, {}); c.prop('crate', .1, -1.9, { yaw: .1 }); c.prop('bricksFallen', .2, 2.4, { n: 1 }); c.prop('beamFallen', .8, 1.0, { y: .02, yaw: .7, lean: .4, len: 3.4 }); c.prop('beamFallen', -.6, 1.4, { y: .02, yaw: 1.5, lean: .2, len: 3.0 }); c.prop('rubble', 1.2, 1.8, {}); c.prop('sandbags', 4.9, -1.9, { yaw: .3 }); c.prop('trough', -5.0, .6, { yaw: 1.5 }); c.prop('brush', 4.4, 2.2, {});
    c.post(-1.75, -1.75, N, 'window', { y: .02 }); c.post(1.5, -1.75, N, 'window', { y: .02 }); c.test('pump house', 0, -.6, { y: .02 }); }
  { const c = C('a7', 20, -374, 0); c.prop('carShell', 0, 0, { yaw: 1.35, v: 1 }); c.boxC(0, 0, .85, 2.05, 0, 1.35, 1.35, 'metal', { part: 'carShell' }); field(c, 3.4, .4, 7.2, [[0, .8], [1, 1.25], [3, 1.1], [3.8, .5]]); c.prop('tyre', -2.6, 1.0, {}); c.prop('block', -3.4, -.4, { yaw: .2 }); }
  { const c = C('a8', 2, -391, 0); c.prop('jersey', -2.4, 0, { yaw: .12 }); c.prop('jersey', -.2, .2, { yaw: -.05 }); c.prop('sandbags', 2.2, 0, { yaw: .1 }); c.prop('blockS', 3.9, .5, { yaw: .5 }); field(c, -18.6, -.6, -14.2, [[0, .6], [1.2, 1.3], [3.2, 1.2], [4.4, .7]]); c.prop('bricks', 17.6, -.2, { yaw: .3 }); c.prop('block', 15.8, .2, { yaw: -.1 }); c.post(-1.2, .9, N, 'wall', { low: true, y: .02 }); } // last cover before the road
  { const c = C('a9', 8, -426, 0); c.prop('jersey', -1.2, 0, { yaw: .1 }); c.prop('jersey', 1.2, .3, { yaw: -.2 }); c.prop('block', 3.4, .6, { yaw: .3 }); c.prop('barrelLying', -3.2, .4, { yaw: .4 }); c.prop('tyres', -3.9, -.3, {}); } // across the road, short of the first houses
  return out;
}

export function fold() { // behind the town: a broken sheepfold the town start begins in. local +z = toward the town
  const out = [], C = mk('fold', out);
  { const c = C('fo', 0, -600, 0); c.wall(-4.6, 2.4, 4.4, 2.4, { t: .5, h: 2.4, prof: [[0, 2.2], [1.8, 2.3], [2.6, 1.7], [3.4, 1.1], [5.4, 1.05], [6.0, 1.6], [7.2, 2.0], [9, 1.5]] }); c.wall(-4.4, 2.2, -4.8, -2.6, { t: .5, h: 2.1, prof: [[0, 2.0], [1.6, 1.7], [3.2, 1.2], [4.8, .5]] }); c.wall(4.3, 2.2, 4.7, -1.8, { t: .5, h: 1.6, prof: [[0, 1.5], [1.6, 1.1], [2.6, 1.15], [4, .5]] });
    c.prop('crate', -.9, 1.75, { yaw: .1 }); c.prop('trough', 2.9, -.4, { yaw: 1.5 }); c.prop('hay', -3.6, .9, { yaw: 1.5 }); c.prop('hay', -3.5, -.2, { yaw: 1.4 }); c.prop('bricksFallen', 4.9, -2.6, {}); c.prop('bricksFallen', -.2, 3.3, { n: 1 }); c.prop('brush', -5.6, -2.4, {}); c.prop('bucket', 2.2, .7, {}); c.prop('stakes', -6.2, 1.2, {});
    c.post(.6, 1.6, 0, 'wall', { low: true, y: .02 }); c.test('fold', 0, -.6, { y: .02 }); }
  { const c = C('fo2', 11, -574, -12); field(c, -3.2, 0, 3.6, [[0, .6], [1.2, 1.3], [3, 1.2], [4, .85], [5.4, 1.25], [6.8, .6]]); c.prop('stones', .4, -1, {}); c.prop('blockS', 4.4, -.5, { yaw: .3 }); } // one bound further
  { const c = C('fo3', -14, -556, 14); c.prop('jersey', -1.3, 0, { yaw: .1 }); c.prop('barrel', .4, -.1, {}); c.prop('barrel', 1.0, .1, { yaw: 1 }); c.prop('block', 2.4, .1, { yaw: -.2 }); }
  return out;
}
