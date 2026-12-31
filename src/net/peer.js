// One other page at the other end of a line, and everything this machine keeps about it: its clock, what has been said and waits, what the host believes of it, and the player who sits there.
// The host has one of these for every friend (up to three), a friend has only one: the host. The other friends reach him by way of the host and are only bodies here (net/mate.js).
import { Playhead, Mail } from './flow.js';
const clock = () => performance.now() / 1000, NO_LINE = { up: false, waiting: false, relayed: true, direct: false, stat: { again: 0, direct: 0, relay: 0 }, say() {}, raw() {}, blurt() {}, cut() {}, close() {}, on: {} };
export class Peer {
  /** n: the seat in the room (0 = the host). */
  constructor(n) { this.n = n; this.link = NO_LINE; this.gate = null; this.judge = null; this.mate = null; this.up = this.live = this.hisIn = false; this.head = new Playhead(); this.mail = new Mail(); this.wait = []; this.early = new Map(); this.view = 0; this.hisDown = 0; this.quiet = false; this.reset(); }
  /** The line stands, for the first time or again. */
  reset() { this.heardT = clock(); this.sT = undefined; this.at = 0; this.head.clear(); this.mail.clear(); this.wait.length = 0; this.early.clear(); }
}
/** Colours by seat, for more than two. */
export const COLOURS = ['#ffd38a', '#8fd6ff', '#a9ecb4', '#e9b8ff'];
