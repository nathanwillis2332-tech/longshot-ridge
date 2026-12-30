// "Play with a friend" on the start sheet: makes the link, sends it, and says how it stands. The game itself is in net/duo.js.
import { FONT } from './font.js';
import { newCode, cleanCode, roomOf, keyOf, whole, byHand, localBroker } from '../net/link.js';
import { MAP_ID } from '../core/map.js';
import { mode, MODE_ID, MODES, HOME } from '../core/mode.js';
const CSS = `
#ui .duo{font-family:${FONT};text-transform:none;letter-spacing:.05em;font-size:clamp(12.5px,1.9vh,18px);line-height:1.4;color:#f6f7f8;display:flex;flex-wrap:wrap;gap:6px 14px;align-items:center;max-width:36em}
#ui .duo p{margin:0;flex:1 1 100%}#ui .duo p.wait::before{content:'';display:inline-block;width:.55em;height:.55em;border-radius:50%;background:#9fd4ff;margin-right:.6em;animation:duob 1.1s infinite alternate}@keyframes duob{to{opacity:.25}}#ui .duo p.good{color:#a9ecb4}#ui .duo p.bad{color:#ff9d8c}
#ui .duo button{font:inherit;color:inherit;background:rgba(255,255,255,.10);border:1px solid rgba(255,255,255,.42);border-radius:99px;min-height:44px;padding:0 1.35em;cursor:pointer;touch-action:manipulation;white-space:nowrap}#ui .duo button.main{background:#f6f7f8;color:#14161a;border-color:#f6f7f8}#ui .duo button.plain{background:none;border-color:transparent;padding:0 .4em;opacity:.8}
#ui .duo p.what{color:rgba(246,247,248,.86);font-size:.88em;line-height:1.35}#ui .duo p b{font-weight:400;letter-spacing:.12em;white-space:nowrap;color:#bfe6ff}#ui .duo input{font:inherit;letter-spacing:.14em;text-transform:uppercase;color:#fff;background:rgba(12,14,17,.55);border:1px solid rgba(255,255,255,.5);border-radius:99px;min-height:44px;box-sizing:border-box;width:13.5em;padding:0 1.1em;font-size:max(16px,1em)}
#ui .duomsg{position:absolute;left:50%;top:31%;transform:translateX(-50%);z-index:5;font-family:${FONT};text-transform:none;letter-spacing:.05em;font-size:clamp(14px,2.3vh,21px);color:#fff;background:rgba(12,14,17,.72);border-radius:8px;padding:.7em 1.2em;text-align:center;display:none;max-width:80vw}
#ui.sheeted .duomsg{display:none!important}
`;
export class DuoMenu {
  constructor(ctx, hud) {
    this.ctx = ctx; this.hud = hud; const q = ctx.params, s = document.createElement('style'); s.textContent = CSS; document.head.append(s); this.el = document.createElement('div'); this.el.className = 'duo'; this.el.addEventListener('click', (e) => e.stopPropagation()); this.msg = document.createElement('div'); this.msg.className = 'duomsg'; hud.root.append(this.msg);
    this.code = cleanCode((q.get('duo') || '') + (/^#k=([A-Z0-9]+)$/i.exec(location.hash)?.[1] || '')); this.host = q.get('host') === '1'; if (this.code && this.host && !whole(this.code) && !localBroker(q.get('broker'))) { location.replace(this.url({ duo: newCode(), host: 1 })); this.code = ''; } /* a host never waits behind a code without a whole key */ this.state = this.code ? 'dial' : 'off'; this.draw();
  }
  btn(t, f, c = '') { const b = document.createElement('button'); b.type = 'button'; b.textContent = t; b.className = c; b.onclick = (e) => { e.stopPropagation(); f(b); }; this.el.append(b); return b; }
  url(o) { const u = new URL(location.href), keep = ['q', 'broker'], k = Object.fromEntries(keep.filter((n) => u.searchParams.has(n)).map((n) => [n, u.searchParams.get(n)])); u.search = ''; u.hash = ''; for (const [a, b] of Object.entries({ mode: MODE_ID === HOME ? null : MODE_ID, map: MAP_ID, ...k, ...o })) if (b != null) u.searchParams.set(a, a === 'duo' ? roomOf(b) : b); if (o.duo && keyOf(o.duo)) u.hash = 'k=' + keyOf(o.duo); return u.href; }
  get link() { const u = new URL(this.url({ duo: this.code })); u.searchParams.delete('q'); return u.href; }
  /** Called once the whole game is loaded. */
  async open() { if (!this.code) return; const Duo = await mode.duo(); new Duo(this.ctx, { host: this.host, code: this.code, broker: this.ctx.params.get('broker'), menu: (n, i) => this.on(n, i) }); }
  on(n, i) {
    if (n === 'map') { this.say('Loading the map your friend has picked'); const u = new URL(location.href); u.searchParams.set('map', i); location.replace(u.href); return; }
    if (n === 'note') { this.say(i || ''); return; }
    if (n === 'error' && i === 'taken') { this.fresh(); return; } this.why = i; if (n === 'back') n = this.ctx.duo?.live ? 'live' : 'joined'; if (n === 'live' && this.state === 'quiet') this.say(''); this.state = n; this.draw(); const D = this.ctx.duo;
    if (n === 'joined' || n === 'hisIn') { if (!D.live) this.say(D.meIn ? (D.hisIn ? '' : 'Your friend is here. Waiting for the first tap over there') : ''); if (n === 'joined') this.ctx.audio?.ui?.('uiOpen', 0.9); } else if (n === 'live') this.say(''); else if (n === 'lost') this.say(this.host ? 'Your friend has lost the line. You can play on' : 'The line is cut. Trying again', this.host ? 5 : 0); else if (n === 'quiet') this.say('Nothing from your friend for some seconds. A dark screen or another app stops the game there'); else if (n === 'error') this.say(this.host ? '' : 'Your friend cannot be reached. Ask for a new link'); else this.say('');
  }
  /** A new room with a new key: the old link opens nothing any more. */
  fresh() { location.replace(this.url({ duo: newCode(), host: 1 })); }
  /** Typed by hand: room and the first letters of the key. */
  typed(t) { const c = cleanCode(t); if (c.length < 10) return false; const u = new URL(this.url({ duo: c })); u.searchParams.delete('map'); location.href = u.href; return true; }
  say(t, sec = 0) { clearTimeout(this.t); this.msg.textContent = t; this.msg.style.display = t ? 'block' : 'none'; if (t && sec) this.t = setTimeout(() => this.say(''), sec * 1000); }
  async send(b) { const url = this.link, d = { title: document.title, text: 'Play Longshot Ridge with me', url }; const was = b.textContent; try { if (navigator.share && /iPhone|iPad|Android|Mac/i.test(navigator.userAgent)) { await navigator.share(d); return; } throw 0; } catch (e) { if (e?.name === 'AbortError') return; try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied'; } catch { prompt('Send this link to your friend', url); } setTimeout(() => { b.textContent = was; }, 2200); } }
  draw() {
    const S = this.state, H = this.host, D = this.ctx.duo; this.el.textContent = ''; const p = (t, c = '') => { const e = document.createElement('p'); e.textContent = t; e.className = c; this.el.append(e); }; if (S === 'off') { if (this.typing) { const i = document.createElement('input'); i.placeholder = 'ABC DEF K7M2'; i.maxLength = 24; i.autocapitalize = 'characters'; i.autocomplete = 'off'; i.spellcheck = false; i.setAttribute('aria-label', 'Code of your friend'); this.el.append(i); const go = () => { if (!this.typed(i.value)) i.focus(); }; i.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') go(); }); this.btn('Join', go, 'main'); this.btn('Back', () => { this.typing = false; this.draw(); }, 'plain'); i.focus(); return; }
      this.btn('Play with a friend', () => { location.href = this.url({ duo: newCode(), host: 1 }); }); this.btn('I have a code', () => { this.typing = true; this.draw(); }, 'plain'); return; }
    let hand = null; const what = () => p('Together: kneel beside your friend to help him up, hand him ammunition, mark enemies for him. Points, kills and the goal count for both.', 'what');
    if (S === 'error') { p(this.why === 'code' ? 'That code does not open this game. Ask for the link, or type the code again' : this.why === 'full' ? 'Two are already playing there. Ask your friend for a new link' : this.why === 'net' ? 'No line to the internet service that brings you together. Check the connection and try again' : this.why === 'gone' ? 'Your friend is not there. Ask for the link again, or try once more' : this.why || 'That did not work', 'bad'); this.btn('Try again', () => location.reload(), 'main'); }
    else if (S === 'dial') p(H ? 'Making a link' : 'Looking for your friend', 'wait'); else if (S === 'ready') { p('Send the link to your friend. You begin together as soon as you are both here', 'wait'); what(); this.btn('Send link', (b) => this.send(b), 'main'); if (whole(this.code)) { const e = (hand = document.createElement('p')), b = document.createElement('b'); b.textContent = byHand(this.code); e.className = 'what'; e.append(`Or your friend picks ${MODES.find((m) => m[0] === MODE_ID)[1]}, taps "I have a code" and types `, b); } }
    else if (S === 'lost') { p(H ? 'Your friend has lost the line. Only the same device gets back in' : 'The line is cut. Trying again', 'bad'); if (H) { this.btn('Send link', (b) => this.send(b), 'main'); this.btn('New link for another device', () => this.fresh()); } } else p(D?.live ? 'Playing with your friend' : D?.hisIn ? 'Your friend is ready. Tap to begin' : 'Your friend is here. Tap to begin', 'good'), what();
    this.btn('Play alone', () => { location.href = this.url({}); }, 'plain'); if (hand) this.el.append(hand);
  }
}
