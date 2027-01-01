// The ten waves.
import { CITY, JUNGLE } from '../../core/map.js';
/**
 men: hostiles. trucks: which of the five trucks bring four each; the rest come on foot from the villages and posts.
 stops: where each truck of the convoy halts (x on the road, lead first); where: the same in words for the start screen.
 spread, react, eyes: how wide they shoot, how long they need, how well they see (1 = as in the single mission).
 riders: how many of the men on camels and donkeys are out.
 rpg, dmr: how many carry a launcher or a marksman's rifle. press: seconds until those who have not found the player go looking for him.
*/
export const PLAN = [
  { men: 15, riders: 2, trucks: [0, 2, 4], stops: [-62, -47, -32], where: 'below the ridge', spread: 1.30, react: 1.25, eyes: 0.90, rpg: 0, dmr: 0, press: 170 },
  { men: 18, riders: 3, trucks: [0, 1, 4], stops: [34, 50, 66], where: 'in front of the town', spread: 1.22, react: 1.15, eyes: 0.94, rpg: 0, dmr: 1, press: 140 },
  { men: 21, riders: 3, trucks: [0, 2, 3, 4], stops: [-148, -132, -116, -100], where: 'at the hamlet', spread: 1.14, react: 1.08, eyes: 0.97, rpg: 1, dmr: 1, press: 115 },
  { men: 24, riders: 4, trucks: [0, 1, 2, 3], stops: [-92, -54, -8, 36], where: 'strung out along the road', spread: 1.07, react: 1.00, eyes: 1.00, rpg: 1, dmr: 1, press: 95 },
  { men: 27, riders: 4, trucks: [0, 1, 3, 4], stops: [172, 188, 204, 220], where: 'at the checkpoint', spread: 1.00, react: 0.95, eyes: 1.03, rpg: 2, dmr: 2, press: 80 },
  { men: 30, riders: 4, trucks: [0, 1, 2, 3, 4], stops: [-236, -220, -204, -188, -172], where: 'in the west, under the watchtower', spread: 0.95, react: 0.90, eyes: 1.06, rpg: 2, dmr: 2, press: 70 },
  { men: 33, riders: 4, trucks: [0, 1, 2, 3, 4], stops: [-140, -124, 22, 38, 54], where: 'in two groups, hamlet and town', spread: 0.90, react: 0.85, eyes: 1.09, rpg: 3, dmr: 2, press: 60 },
  { men: 36, riders: 4, trucks: [0, 1, 2, 3, 4], stops: [-30, -15, 0, 15, 30], where: 'close together below the ridge', spread: 0.86, react: 0.80, eyes: 1.12, rpg: 3, dmr: 3, press: 52 },
  { men: 38, riders: 4, trucks: [0, 1, 2, 3, 4], stops: [-128, -112, 160, 176, 192], where: 'at both ends, checkpoint and hamlet', spread: 0.82, react: 0.75, eyes: 1.15, rpg: 4, dmr: 3, press: 45 },
  { men: 40, riders: 4, trucks: [0, 1, 2, 3, 4], stops: [-196, -104, -28, 48, 180], where: 'spread over the whole road', spread: 0.78, react: 0.70, eyes: 1.18, rpg: 4, dmr: 4, press: 40 },
];
// Men with a trade of their own, wave by wave (soldiers/roles.js).
[[0, 0, 0, 0], [0, 1, 0, 0], [1, 1, 0, 1], [1, 2, 1, 1], [2, 2, 1, 2], [2, 2, 1, 2], [3, 3, 1, 2], [3, 3, 2, 3], [4, 3, 2, 3], [5, 4, 2, 4]].forEach(([heavy, grenadier, radio, runner], i) => Object.assign(PLAN[i], { heavy, grenadier, radio, runner }));
// The same ten waves in the city: metres along Long Street, the lead truck first (0 = just north of the canal, less = nearer to the hill).
if (CITY) [[[-62, -47, -32], 'on the Long Bridge'], [[-150, -134, -118], 'south of the customs house'], [[22, 38, 54, 70], 'at the Canal Hotel'], [[-190, -120, -50, 30], 'strung out along Long Street'], [[140, 156, 172, 188], 'on Bell Square'], [[-212, -196, -180, -164, -148], 'in front of the Lamp Arcade'], [[-150, -134, 22, 38, 54], 'in two groups, customs house and hotel'], [[-40, -25, -10, 5, 20], 'close together at the bridge'], [[-205, -189, 140, 156, 172], 'at both ends, arcade and square'], [[-205, -110, -20, 70, 165], 'spread over the whole street']].forEach(([stops, where], i) => Object.assign(PLAN[i], { stops, where, riders: 0 }));
// And in the jungle: metres along the river road (less = nearer to the falls, the ford is at 145 to 210 and stays free).
if (JUNGLE) [[[-62, -47, -32], 'past the River Gardens'], [[22, 38, 54], 'in front of Lowbank'], [[-148, -132, -116, -100], 'below the River Gardens'], [[-92, -54, -8, 36], 'strung out along the river road'], [[82, 98, 114, 130], 'at the ford'], [[-212, -196, -180, -164, -148], 'close below the falls'], [[-140, -124, 22, 38, 54], 'in two groups, gardens and Lowbank'], [[-30, -15, 0, 15, 30], 'close together at Lowbank'], [[-205, -189, 98, 114, 130], 'at both ends, falls and ford'], [[-205, -110, -20, 50, 128], 'spread over the whole road']].forEach(([stops, where], i) => Object.assign(PLAN[i], { stops, where, riders: 0 }));
