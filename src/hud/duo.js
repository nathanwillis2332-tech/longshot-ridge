// "Play with friends" on the start sheet, up to four players: makes the link and the code, sends them, and says how it stands. One room for all modes: when the host picks another mode or map, all pages load it and are still together (net/door.js). The game itself is in net/duo.js.
import { FONT } from './font.js';
import { newCode, cleanCode, whole, byHand } from '../net/room.js';
import { RELAY, localRelay } from '../net/address.js';
import { door, address, follow, BUILD } from '../net/door.js';
import { COLOURS } from '../net/peer.js';
import { MAP_ID, MAPS } from '../core/map.js';
import { mode, MODES, MODE_ID, jump } from '../core/mode.js';
const CSS = `
#ui .duo{font-family:${FONT};text-transform:none;letter-spacing:.05em;font-size:clamp(12.5px,1.9vh,18px);line-height:1.4;color:#f6f7f8;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;max-width:36em}
#ui .duo p{margin:0;flex:1 1 100%}#ui .duo p.wait::before{content:'';display:inline-block;width:.55em;height:.55em;border-radius:50%;background:#9fd4ff;margin-right:.6em;animation:duob 1.1s infinite alternate}@keyframes duob{to{opacity:.25}}#ui .duo p.good{color:#a9ecb4}#ui .duo p.bad{color:#ff9d8c}
#ui .duo button{font:inherit;color:inherit;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.42);border-radius:99px;min-height:44px;padding:0 1.35em;cursor:pointer;touch-action:manipulation;white-space:nowrap}#ui .duo button.main{background:#f6f7f8;color:#14161a;border-color:#f6f7f8}#ui .duo button.plain{background:none;border-color:transparent;padding:0 .4em;opacity:.8}
#ui .duo .who{display:flex;flex-wrap:wrap;gap:4px 14px;flex:1 1 100%}#ui .duo .who span::before{content:'';display:inline-block;width:.6em;height:.6em;border-radius:50%;background:var(--c);margin-right:.45em}#ui .duo .who span.off{opacity:.55}
#ui .duo p.what{color:rgba(246,247,248,.86);font-size:.88em;line-height:1.35}#ui .duo p small{font-size:.88em;color:rgba(246,247,248,.72);margin-left:.7em;white-space:nowrap}#ui .duo .code{font-size:clamp(21px,4.4vh,34px);line-height:1.1;letter-spacing:.12em;white-space:nowrap;color:#bfe6ff;-webkit-user-select:text;user-select:text;margin-right:.3em}#ui .duo input{font:inherit;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:rgba(12,14,17,.55);border:1px solid rgba(255,255,255,.5);border-radius:99px;min-height:44px;box-sizing:border-box;width:13.5em;padding:0 1.1em;font-size:max(16px,1em)}
#ui .duomsg{position:absolute;left:50%;top:31%;transform:translateX(-50%);z-index:5;font-family:${FONT};text-transform:none;letter-spacing:.05em;font-size:clamp(14px,2.3vh,21px);color:#fff;background:rgba(12,14,17,.72);border-radius:8px;padding:.7em 1.2em;text-align:center;display:none;max-width:80vw;box-sizing:border-box}
@media (max-height:520px){#ui .duo p.what.long{display:none}}@media (orientation:portrait){#ui .duo p small{display:block;margin-left:0}}
#ui.sheeted .duomsg{display:none!important}
`;
/** What went wrong, for the player. */
const WRONG = {
  service: 'Playing together needs the room service of the game. It is not online yet', browser: 'This browser cannot connect two players. Try Safari or Chrome, up to date', key: 'That code does not open this game. Ask for the link, or type the code again', full: 'Four are already playing there. Ask your friend for a new link',
  net: 'No line to the service that brings you together. Trying again', busy: 'Too many games were opened from your network. Try again in an hour', version: 'This page is an old version of the game. Load it again', hello: 'That did not work. Load the page again', out: 'Your friend\'s game has closed the line. Ask for a new link', moved: 'You have opened this game a second time. It goes on over there',
};
const FINAL = new Set(['service', 'browser', 'key', 'full', 'busy', 'version', 'hello', 'out', 'moved']);
export class DuoMenu {
  constructor(ctx, hud) {
    this.ctx = ctx; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); this.el = document.createElement('div'); this.el.className = 'duo'; this.el.addEventListener('click', (e) => e.stopPropagation()); this.msg = document.createElement('div'); this.msg.className = 'duomsg'; hud.root.append(this.msg);
    this.code = door.code; this.host = door.host; this.state = this.code ? 'dial' : 'off'; this.st = new Map(); this.draw();
  }
  /** What the player with this seat is called. */
  who(n) { const D = this.ctx.duo; return D?.mateAt(n)?.name || (n && D?.peers.length > 1 ? `Player ${n + 1}` : 'Your friend'); }
  /** Host with several friends: the sheet says how the one stands who is farthest. */
  _best() { const L = [...this.st.values()]; return ['live', 'hisIn', 'joined', 'wait', 'lost'].find((s) => L.includes(s)) || 'ready'; }
  btn(t, f, c = '') { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = c; b.onclick = (e) => { e.stopPropagation(); f(b); }; this.el.append(b); return b; }
  /** What goes to the friend: only the room, the key and where to begin. */
  get link() { const u = new URL(address({ duo: this.code, mode: MODE_ID })); u.searchParams.delete('q'); return u.href; }
  /** The line, once there is one. */
  get line() { return this.ctx.duo?.link; }
  /** Called once the whole game is loaded. */
  async open() {
    if (!this.code || this.ctx.duo) return; const R = door.room; if (!R) return; const at = follow(); if (at === 'gone') return; if (at === 'old') { this.on('old'); R.on = (k) => { if (k === 'over') this.on('left'); else if (!door.leaving && follow() === 'here') { R.on = null; this.state = 'dial'; this.open(); } }; return; }
    const Duo = await mode.duo(); new Duo(this.ctx, { host: this.host, code: this.code, room: R, menu: (n, i, w) => this.on(n, i, w) });
  }
  /** A step of the line (net/link.js) or of the two players (net/duo.js). */
  on(n, i, w = 0) {
    if (door.leaving) return; const N = this.who(w), many = this.host && this.ctx.duo?.peers.length > 1; if (n === 'seats') { const D = this.ctx.duo; for (const k of [...this.st.keys()]) if (!D?.peers.some((p) => p.n === k)) this.st.delete(k); if (this.host && ['dial', 'wait', 'error'].includes(this.state) && door.room?.in && !this.st.size && !D?.peers.length) { this.on('ready'); return; } this.draw(); return; } if (n === 'now' || n === 'map' || n === 'joined') { if (follow() === 'gone') { const R = door.room.now; this.say(`Your friend has picked ${this.name('mode', R.mode)}, ${this.name('map', R.map)}. Loading`); return; } if (n !== 'joined') return; }
    if (n === 'note') { this.say(i || ''); return; } if (n === 'path') { this.draw(); return; } if (n === 'quiet') n = 'wait'; if (n === 'error' && i === 'taken') { this.fresh(); return; }
    const D = this.ctx.duo, was = this.state; this.why = i; if (n === 'ready' || n === 'away') this._newer(); const p = D?.peers.find((q) => q.n === w); if (n === 'back') { if ((this.host ? this.st.get(w) : was) !== 'wait') return; n = p?.live ? 'live' : p?.hisIn ? 'hisIn' : 'joined'; this.st.set(w, n); this.state = this.host ? this._best() : n; this.draw(); if (n === 'live') this.say(`${N} is back`, 1.6); else this.say(''); return; } if (n === 'wait' && (this.host ? this.st.get(w) : was) === 'wait') return;
    if (this.host && w) { if (n === 'left' || n === 'ready' || n === 'away') this.st.delete(w); else if (n !== 'error') this.st.set(w, n); } this.state = this.host && w && n !== 'error' && !(n === 'left' && !this.st.size) ? this._best() : n; this.draw(); if (many || (this.host && n === 'left' && this.st.size)) { /* one of several: the others play on, a short line is enough */ const t = { joined: D.live ? '' : `${N} is here`, wait: `${N} is reconnecting`, lost: `${N} is still reconnecting`, left: `${N} has left`, live: D.live && was === 'live' ? `${N} is in` : '' }[n]; if (t) this.say(t, 2.5); if (n === 'joined' && was !== 'joined') this.ctx.audio?.ui?.('uiOpen', 0.9); if (n === 'live' && was !== 'live') this.say(''); return; } if (n === 'joined' || n === 'hisIn') { if (!D.live) this.say(D.meIn ? (p?.hisIn ? '' : `${N} is here. Waiting for the first tap over there`) : ''); if (n === 'joined' && was !== 'joined') this.ctx.audio?.ui?.('uiOpen', 0.9); }
    else if (n === 'wait') this.say(door.room.in ? `${N} is reconnecting` : 'Reconnecting'); else if (n === 'lost') this.say(this.host ? `${N} is still reconnecting. You can play on` : 'Reconnecting. The game waits', this.host ? 5 : 0); else if (n === 'left') { this.say(this.host ? `${N} has left. You can play on` : `${N} has left the game`, 6); if (!this.host) this.sheet(); } else if (n === 'error' && !this.host) { this.say(WRONG[i] || (/ /.test(i || '') ? i : WRONG.hello)); if (FINAL.has(i) && D?.began) this.sheet(); } else this.say('');
  }
  /** Bring the sheet up: there the buttons are. */
  sheet() { const o = this.hud.overlay; if (o?.started && !o.open) { document.exitPointerLock?.(); o.show(true); } }
  name(k, v) { return (k === 'mode' ? MODES : MAPS).find((m) => m[0] === v)?.[1] || v; }
  /** Host: the friend's page is newer than this one and he waits for it (net/door.js, old). Nobody has begun yet: load the newer one. */
  _newer() { const s = this.host && door.room?.seats.find((q) => q.n && q.here && q.info?.old === BUILD); if (!s || this.ctx.duo?.meIn) return; let k = null; try { k = sessionStorage.getItem('lr.newer'); sessionStorage.setItem('lr.newer', BUILD); } catch {} if (k !== BUILD) { door.leaving = true; jump(location.href, true); } }
  /** The sheet asks before it changes mode or map. True: it is done here, because two are playing. */
  pick(o) {
    if (this.state === 'off' || !door.room || (door.room.dead && !this.host)) return false; if (!this.host) { this.flash('Your friend picks the mode and the map. You come along'); return true; }
    if (door.leaving) return true; door.leaving = true; const now = { mode: MODE_ID, map: MAP_ID, ...o }; if (o.map) try { localStorage.setItem('lr.map', o.map); } catch {} this.flash(`Loading ${this.name('mode', now.mode)}, ${this.name('map', now.map)}. ${this.ctx.duo?.up ? (this.ctx.duo.peers.length > 1 ? 'The others come along' : 'Your friend comes along') : ''}`); door.room.play(now).then(() => jump(address({ ...now, duo: this.code, host: 1 }))); return true;
  }
  /** A line on the sheet for a moment. */
  flash(t) { let p = this.el.querySelector('p.note'); if (!p) { p = document.createElement('p'); p.className = 'note'; this.el.append(p); } p.textContent = t; }
  /** A new room with a new key: the old link opens nothing any more. */
  fresh() { this.go(address({ duo: newCode(), host: 1 }), true); }
  /** To another address, but first the friend is told that this player has left. */
  go(href, replace) { door.leaving = true; const R = door.room; if (R?.in) { R.leave(); setTimeout(() => jump(href, replace), 200); } else jump(href, replace); }
  /** Typed by hand: room and the first letters of the key. Which mode, map and site it is says the room. */
  typed(t) { const c = cleanCode(t); if (c.length < 10) return false; jump(address({ duo: c })); return true; }
  say(t, sec = 0) { clearTimeout(this.t); this.msg.textContent = t; this.msg.style.display = t ? 'block' : 'none'; if (t && sec) this.t = setTimeout(() => this.say(''), sec * 1000); }
  async send(b) { const url = this.link, d = { title: 'Longshot Ridge', text: `Play Longshot Ridge with me. The code is ${byHand(this.code)}`, url }; const was = b.textContent; try { if (navigator.share && /iPhone|iPad|Android|Mac/i.test(navigator.userAgent)) { await navigator.share(d); return; } throw 0; } catch (e) { if (e?.name === 'AbortError') return; try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch { prompt('Send this link to your friend', url); } setTimeout(() => { b.textContent = was; }, 2200); } }
  draw() {
    const S = this.state, H = this.host, D = this.ctx.duo; this.el.textContent = ''; const p = (t, c = '', more = '') => { const e = document.createElement('p'); e.textContent = t; e.className = c; if (more) { const s = document.createElement('small'); s.textContent = more; e.append(s); } this.el.append(e); return e; };
    if (S === 'off') {
      if (this.typing) { const i = document.createElement('input'); i.placeholder = 'ABC DEF K7M2'; i.maxLength = 24; i.autocapitalize = 'characters'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', 'Code of your friend'); this.el.append(i); const go = () => { if (!this.typed(i.value)) i.focus(); }; i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }); this.btn('Join', go, 'main'); this.btn('Back', () => { this.typing = false; this.draw(); }, 'plain'); i.focus(); return; }
      const can = (f) => () => { if (RELAY || localRelay(this.ctx.params.get('relay'))) f(); else this.flash(WRONG.service); }; this.btn('Play with friends', can(() => jump(address({ duo: newCode(), host: 1 })))); this.btn('I have a code', can(() => { this.typing = true; this.draw(); }), 'plain'); return;
    }
    const alone = () => this.btn('Play alone', () => this.go(address({})), 'plain'), send = (c = 'main') => this.btn('Send link', (b) => this.send(b), c), code = () => { if (!whole(this.code)) return; const e = document.createElement('div'); e.className = 'code'; e.textContent = byHand(this.code); this.el.append(e); }, how = this.line?.relayed === false ? 'Direct line' : 'Line through the room service';
    if (S === 'error') { const w = this.why; p(WRONG[w] || (/ /.test(w || '') ? w : WRONG.hello), w === 'net' ? 'wait' : 'bad'); if (w !== 'net') this.btn('Try again', () => jump(location.href, true), 'main'); if (H && ['out', 'busy'].includes(w)) this.btn('New link', () => this.fresh()); }
    else if (S === 'old') { p('Your friend\'s page is another version of the game. Ask your friend to load it again', 'wait'); this.btn('Load this page again', () => jump(location.href, true)); }
    else if (S === 'dial') p(H ? 'Making a link' : 'Looking for your friend', 'wait'); else if (S === 'away') p('Your friend\'s game is not open right now. You are joined as soon as it is', 'wait');
    else if (S === 'ready') { p('Send your friends the link, or read out this code', 'wait'); code(); send(); p('Up to three friends can join, now or later. It opens on every phone and computer. With the code: tap "I have a code" in any of the three games. Change mode or map whenever you like, everybody comes along.', 'what long'); }
    else if (S === 'wait') p(door.room?.in ? 'Your friend is reconnecting' : 'Reconnecting', 'wait'); else if (S === 'lost') { p(H ? 'Your friend is still reconnecting. The place is kept for two minutes' : 'Reconnecting. The game waits', 'wait'); if (H) { send(); this.btn('New link', () => this.fresh()); } }
    else if (S === 'left') { p('Your friend has left the game', 'bad'); if (H) { code(); send(); } else this.btn('Try again', () => jump(location.href, true), 'main'); }
    else {
      const n = D ? (H ? D.peers.filter((q) => q.up).length : D.mates.length) : 1, more = n > 1; p(D?.live ? (more ? `Playing with ${n} friends` : 'Playing with your friend') : more ? `${n} friends are here. Tap to begin` : D?.hisIn ? 'Your friend is ready. Tap to begin' : 'Your friend is here. Tap to begin', 'good', how); if (more) this._party(D);
      if (H && door.room?.seats.length < 4) { code(); send(''); } p(more ? 'Together: kneel beside whoever is down to help him up, hand out ammunition, mark enemies for all. Points, kills and the goal count for everybody.' : 'Together: kneel beside your friend to help him up, hand him ammunition, mark enemies for him. Points, kills and the goal count for both.', 'what'); if (H) p(`${3 - n > 0 ? `${3 - n} more can join with the same link. ` : ''}Everybody comes along when you change mode or map.`, 'what long');
    }
    alone();
  }
  /** Who is there, each with his colour. */
  _party(D) { const e = document.createElement('div'); e.className = 'who'; const add = (n, t, off) => { const s = document.createElement('span'); s.textContent = t; s.style.setProperty('--c', COLOURS[n]); if (off) s.className = 'off'; e.append(s); }; add(D.seat, `You, player ${D.seat + 1}`); for (const m of D.mates) { const p = D.host ? D.peers.find((q) => q.n === m.n) : null, s = p && this.st.get(m.n); add(m.n, `Player ${m.n + 1}${s === 'wait' || s === 'lost' ? ', reconnecting' : s === 'hisIn' ? ', ready' : ''}`, s === 'wait' || s === 'lost'); } this.el.append(e); }
}
