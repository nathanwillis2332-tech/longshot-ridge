// "Play with a friend" on the start sheet: makes the link and the code, sends them, and says how it stands. One room for all modes: when the host picks another mode or map, both pages load it and are still together (net/door.js). The game itself is in net/duo.js.
import { FONT } from './font.js';
import { newCode, cleanCode, whole, byHand } from '../net/room.js';
import { RELAY, localRelay } from '../net/address.js';
import { door, address, follow, BUILD } from '../net/door.js';
import { MAP_ID, MAPS } from '../core/map.js';
import { mode, MODES, MODE_ID, jump } from '../core/mode.js';
const CSS = `
#ui .duo{font-family:${FONT};text-transform:none;letter-spacing:.05em;font-size:clamp(12.5px,1.9vh,18px);line-height:1.4;color:#f6f7f8;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;max-width:36em}
#ui .duo p{margin:0;flex:1 1 100%}#ui .duo p.wait::before{content:'';display:inline-block;width:.55em;height:.55em;border-radius:50%;background:#9fd4ff;margin-right:.6em;animation:duob 1.1s infinite alternate}@keyframes duob{to{opacity:.25}}#ui .duo p.good{color:#a9ecb4}#ui .duo p.bad{color:#ff9d8c}
#ui .duo button{font:inherit;color:inherit;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.42);border-radius:99px;min-height:44px;padding:0 1.35em;cursor:pointer;touch-action:manipulation;white-space:nowrap}#ui .duo button.main{background:#f6f7f8;color:#14161a;border-color:#f6f7f8}#ui .duo button.plain{background:none;border-color:transparent;padding:0 .4em;opacity:.8}
#ui .duo p.what{color:rgba(246,247,248,.86);font-size:.88em;line-height:1.35}#ui .duo p small{font-size:.88em;color:rgba(246,247,248,.72);margin-left:.7em;white-space:nowrap}#ui .duo .code{font-size:clamp(21px,4.4vh,34px);line-height:1.1;letter-spacing:.12em;white-space:nowrap;color:#bfe6ff;-webkit-user-select:text;user-select:text;margin-right:.3em}#ui .duo input{font:inherit;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:rgba(12,14,17,.55);border:1px solid rgba(255,255,255,.5);border-radius:99px;min-height:44px;box-sizing:border-box;width:13.5em;padding:0 1.1em;font-size:max(16px,1em)}
#ui .duomsg{position:absolute;left:50%;top:31%;transform:translateX(-50%);z-index:5;font-family:${FONT};text-transform:none;letter-spacing:.05em;font-size:clamp(14px,2.3vh,21px);color:#fff;background:rgba(12,14,17,.72);border-radius:8px;padding:.7em 1.2em;text-align:center;display:none;max-width:80vw;box-sizing:border-box}
@media (max-height:520px){#ui .duo p.what.long{display:none}}@media (orientation:portrait){#ui .duo p small{display:block;margin-left:0}}
#ui.sheeted .duomsg{display:none!important}
`;
/** What went wrong, for the player. */
const WRONG = {
  service: 'Playing together needs the room service of the game. It is not online yet', browser: 'This browser cannot connect two players. Try Safari or Chrome, up to date', key: 'That code does not open this game. Ask for the link, or type the code again', full: 'Two are already playing there. Ask your friend for a new link',
  net: 'No line to the service that brings you together. Trying again', busy: 'Too many games were opened from your network. Try again in an hour', version: 'This page is an old version of the game. Load it again', hello: 'That did not work. Load the page again', out: 'Your friend\'s game has closed the line. Ask for a new link', moved: 'You have opened this game a second time. It goes on over there',
};
const FINAL = new Set(['service', 'browser', 'key', 'full', 'busy', 'version', 'hello', 'out', 'moved']);
export class DuoMenu {
  constructor(ctx, hud) {
    this.ctx = ctx; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); this.el = document.createElement('div'); this.el.className = 'duo'; this.el.addEventListener('click', (e) => e.stopPropagation()); this.msg = document.createElement('div'); this.msg.className = 'duomsg'; hud.root.append(this.msg);
    this.code = door.code; this.host = door.host; this.state = this.code ? 'dial' : 'off'; this.draw();
  }
  btn(t, f, c = '') { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = c; b.onclick = (e) => { e.stopPropagation(); f(b); }; this.el.append(b); return b; }
  /** What goes to the friend: only the room, the key and where to begin. */
  get link() { const u = new URL(address({ duo: this.code, mode: MODE_ID })); u.searchParams.delete('q'); return u.href; }
  /** The line, once there is one. */
  get line() { return this.ctx.duo?.link; }
  /** Called once the whole game is loaded. */
  async open() {
    if (!this.code || this.ctx.duo) return; const R = door.room; if (!R) return; const at = follow(); if (at === 'gone') return; if (at === 'old') { this.on('old'); R.on = (k) => { if (k === 'over') this.on('left'); else if (!door.leaving && follow() === 'here') { R.on = null; this.state = 'dial'; this.open(); } }; return; }
    const Duo = await mode.duo(); new Duo(this.ctx, { host: this.host, code: this.code, room: R, menu: (n, i) => this.on(n, i) });
  }
  /** A step of the line (net/link.js) or of the two players (net/duo.js). */
  on(n, i) {
    if (door.leaving) return; if (n === 'now' || n === 'map' || n === 'joined') { if (follow() === 'gone') { const R = door.room.now; this.say(`Your friend has picked ${this.name('mode', R.mode)}, ${this.name('map', R.map)}. Loading`); return; } if (n !== 'joined') return; }
    if (n === 'note') { this.say(i || ''); return; } if (n === 'path') { this.draw(); return; } if (n === 'quiet') n = 'wait'; if (n === 'error' && i === 'taken') { this.fresh(); return; }
    const D = this.ctx.duo, was = this.state; this.why = i; if (n === 'ready' || n === 'away') this._newer(); if (n === 'back') { if (was !== 'wait') return; n = D?.live ? 'live' : D?.hisIn ? 'hisIn' : 'joined'; this.state = n; this.draw(); if (n === 'live') this.say('Your friend is back', 1.6); else this.say(''); return; } if (n === 'wait' && was === 'wait') return;
    this.state = n; this.draw(); if (n === 'joined' || n === 'hisIn') { if (!D.live) this.say(D.meIn ? (D.hisIn ? '' : 'Your friend is here. Waiting for the first tap over there') : ''); if (n === 'joined' && was !== 'joined') this.ctx.audio?.ui?.('uiOpen', 0.9); }
    else if (n === 'wait') this.say(door.room.in ? 'Your friend is reconnecting' : 'Reconnecting'); else if (n === 'lost') this.say(this.host ? 'Your friend is still reconnecting. You can play on' : 'Reconnecting. The game waits', this.host ? 5 : 0); else if (n === 'left') { this.say(this.host ? 'Your friend has left. You can play on' : 'Your friend has left the game', 6); if (!this.host) this.sheet(); } else if (n === 'error' && !this.host) { this.say(WRONG[i] || (/ /.test(i || '') ? i : WRONG.hello)); if (FINAL.has(i) && D?.began) this.sheet(); } else this.say('');
  }
  /** Bring the sheet up: there the buttons are. */
  sheet() { const o = this.hud.overlay; if (o?.started && !o.open) { document.exitPointerLock?.(); o.show(true); } }
  name(k, v) { return (k === 'mode' ? MODES : MAPS).find((m) => m[0] === v)?.[1] || v; }
  /** Host: the friend's page is newer than this one and he waits for it (net/door.js, old). Nobody has begun yet: load the newer one. */
  _newer() { const s = this.host && door.room?.seat(1); if (!s?.here || s.info?.old !== BUILD || this.ctx.duo?.meIn) return; let k = null; try { k = sessionStorage.getItem('lr.newer'); sessionStorage.setItem('lr.newer', BUILD); } catch {} if (k !== BUILD) { door.leaving = true; jump(location.href, true); } }
  /** The sheet asks before it changes mode or map. True: it is done here, because two are playing. */
  pick(o) {
    if (this.state === 'off' || !door.room || (door.room.dead && !this.host)) return false; if (!this.host) { this.flash('Your friend picks the mode and the map. You come along'); return true; }
    if (door.leaving) return true; door.leaving = true; const now = { mode: MODE_ID, map: MAP_ID, ...o }; if (o.map) try { localStorage.setItem('lr.map', o.map); } catch {} this.flash(`Loading ${this.name('mode', now.mode)}, ${this.name('map', now.map)}. ${this.line?.up ? 'Your friend comes along' : ''}`); door.room.play(now).then(() => jump(address({ ...now, duo: this.code, host: 1 }))); return true;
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
      const can = (f) => () => { if (RELAY || localRelay(this.ctx.params.get('relay'))) f(); else this.flash(WRONG.service); }; this.btn('Play with a friend', can(() => jump(address({ duo: newCode(), host: 1 })))); this.btn('I have a code', can(() => { this.typing = true; this.draw(); }), 'plain'); return;
    }
    const alone = () => this.btn('Play alone', () => this.go(address({})), 'plain'), send = (c = 'main') => this.btn('Send link', (b) => this.send(b), c), code = () => { if (!whole(this.code)) return; const e = document.createElement('div'); e.className = 'code'; e.textContent = byHand(this.code); this.el.append(e); }, how = this.line?.relayed === false ? 'Direct line' : 'Line through the room service';
    if (S === 'error') { const w = this.why; p(WRONG[w] || (/ /.test(w || '') ? w : WRONG.hello), w === 'net' ? 'wait' : 'bad'); if (w !== 'net') this.btn('Try again', () => jump(location.href, true), 'main'); if (H && ['out', 'busy'].includes(w)) this.btn('New link', () => this.fresh()); }
    else if (S === 'old') { p('Your friend\'s page is another version of the game. Ask your friend to load it again', 'wait'); this.btn('Load this page again', () => jump(location.href, true)); }
    else if (S === 'dial') p(H ? 'Making a link' : 'Looking for your friend', 'wait'); else if (S === 'away') p('Your friend\'s game is not open right now. You are joined as soon as it is', 'wait');
    else if (S === 'ready') { p('Send your friend the link, or read out this code', 'wait'); code(); send(); p('It opens on every phone and computer. With the code: tap "I have a code" in any of the three games. Change mode or map whenever you like, your friend comes along.', 'what long'); }
    else if (S === 'wait') p(door.room?.in ? 'Your friend is reconnecting' : 'Reconnecting', 'wait'); else if (S === 'lost') { p(H ? 'Your friend is still reconnecting. The place is kept for two minutes' : 'Reconnecting. The game waits', 'wait'); if (H) { send(); this.btn('New link', () => this.fresh()); } }
    else if (S === 'left') { p('Your friend has left the game', 'bad'); if (H) { code(); send(); } else this.btn('Try again', () => jump(location.href, true), 'main'); }
    else { p(D?.live ? 'Playing with your friend' : D?.hisIn ? 'Your friend is ready. Tap to begin' : 'Your friend is here. Tap to begin', 'good', how); p('Together: kneel beside your friend to help him up, hand him ammunition, mark enemies for him. Points, kills and the goal count for both.', 'what'); if (H) p('Your friend comes along when you change mode or map.', 'what long'); }
    alone();
  }
}
