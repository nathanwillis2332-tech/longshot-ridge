// One line of help under the compass: the first-minute guide (one control at a time, once per device), and short notes such as "Town clear" or where the last hostiles are.
import { FONT } from './font.js';
import { press } from './tap.js';
import { prefs } from '../core/settings.js';
import { bearing, compassWord } from './compass.js';
import { mode } from '../core/mode.js';
const CSS = `
#ui .say{position:absolute;left:0;right:0;top:calc(max(8px,1.6vh) + 60px + env(safe-area-inset-top));display:flex;flex-direction:column;align-items:center;gap:2px;font-family:${FONT};font-size:clamp(12.5px,2vh,19px);line-height:1.3;letter-spacing:.09em;text-transform:none;color:rgba(255,251,243,.96);text-shadow:0 0 .35em rgba(42,28,14,.75),0 .06em .14em rgba(30,18,8,.7);text-align:center;opacity:0;transition:opacity .25s;pointer-events:none}
#ui .say.on{opacity:1}#ui .say.side{right:52%;left:calc(4vw + env(safe-area-inset-left));top:22%;align-items:flex-start;text-align:left}#ui .say.side button{padding-left:0}
#ui .say p{margin:0;max-width:min(34em,74vw)}
#ui .say button{font:inherit;font-size:max(11px,.78em);letter-spacing:.12em;color:rgba(255,251,243,.86);background:none;border:0;min-width:64px;min-height:44px;padding:0 1em;pointer-events:auto;cursor:pointer;display:none;touch-action:manipulation}
#ui .say.guide button{display:block}
@media (orientation:landscape){#ui.touchui .say.side{left:calc(182px + env(safe-area-inset-left))}}
#ui.sheeted .say{opacity:0!important}#ui.sheeted .say button{pointer-events:none}
`;
export class Guide {
  constructor(ctx, combat, hud) {
    this.ctx = ctx; this.c = combat; this.hud = hud; const s = document.createElement('style'); s.textContent = CSS; document.head.append(s); this.el = document.createElement('div'); this.el.className = 'say'; this.p = document.createElement('p'); this.b = document.createElement('button'); this.b.type = 'button'; this.b.textContent = 'Skip guide'; this.b.addEventListener('pointerdown', (e) => e.stopPropagation()); press(this.b, () => this.finish()); this.el.append(this.p, this.b); hud.root.append(this.el);
    const q = ctx.params; this.want = q.has('guide') ? q.get('guide') !== '0' : q.get('auto') !== '0' && q.get('bot') !== '1' && !prefs.get('guided', false); this.i = -1; this.noteT = 0; this.idle = 0; this.hintT = 0; this.fired = 0;
    const E = ctx.events; E.on('weapon:fired', (e) => { if (e.shooter === 'player') this.fired++; }); E.on('enemy:down', () => { this.idle = 0; this.hintT = 0; }); E.on('enemy:hit', () => { this.idle = Math.min(this.idle, 20); }); if (mode.soldiers) { E.on('civilian:down', (e) => this.civil(e)); E.on('mortar:call', (e) => { hud.marks?.mark(e.enemy); this.note('A radio man is calling mortars on you. Take him out or move', 5); }); E.on('mortar:fired', () => this.note('Mortars coming in. Move', 4)); E.on('mortar:silenced', () => this.note('His call was cut off', 3)); E.on('group:clear', (g) => this.note(`${g.name} clear`, 4)); } E.on('player:hit', () => { this.idle = Math.min(this.idle, 20); });
  }
  reset() { this.noteT = 0; this.idle = 0; this.hintT = 0; this.fired = 0; this.lastPos = null; }
  civil(e) { if (e.byPlayer) this.note(mode.texts.civil, 5); }
  note(text, sec = 4) { this.text = text; this.noteT = sec; }
  start() { this.want = true; this.i = -1; }
  finish() { this.want = false; this.i = -1; prefs.set('guided', true); this._show(''); }
  steps() {
    const { ctx, c } = this, P = ctx.player, T = this.hud.touch.on, scoped = () => c.view.k > 0.9 || c.view.a > 0.9; const F = { moved: 0, turned: 0, held: 0, y: P.yaw, p: P.pitch, fired: this.fired, elev: c.elevationMils, gun: c.weaponId };
    return [
      { say: T ? 'Drag on the left side to walk' : 'W A S D to walk', done: (dt) => (F.moved += P.speed * dt) > 4 },
      { say: T ? 'Drag on the right side to look around' : 'Move the mouse to look around', done: () => { F.turned += Math.abs(P.yaw - F.y) + Math.abs(P.pitch - F.p); F.y = P.yaw; F.p = P.pitch; return F.turned > 0.9; } },
      { say: T ? 'Tap Run to sprint, or push the stick all the way up' : 'Hold Shift to sprint', done: () => P.speed > 4.6 },
      { say: T ? 'Tap the crosshair button to aim' : 'Right mouse to look through the scope', done: scoped },
      { say: T ? 'Plus and minus change the zoom' : 'Turn the wheel to zoom', scope: true, done: () => (F.fov ??= c.view.fov, Math.abs(c.fov - F.fov) > 1) },
      c.help.on ? { say: 'Put the red dot on the target. Range, drop and wind are already set', scope: true, done: (dt) => c.view.k > 0.98 && (F.dot = (F.dot || 0) + dt) > 3.5 } : { say: T ? 'Up and Down set the scope to the range you read' : 'Point at the target and press T to set the scope to that range', scope: true, done: () => c.ranged > 0 || c.elevationMils !== F.elev },
      { say: T ? 'Keep Hold pressed to calm the crosshair' : 'Hold Shift to calm the crosshair', scope: true, done: (dt) => P.physio.holding && (F.held += dt) > 0.7 },
      { say: T ? 'Tap either bullet to fire. Drag from it to keep aiming' : 'Left mouse to fire', done: () => this.fired > F.fired },
      mode.texts.tip && { say: mode.texts.tip, done: (dt) => (F.read = (F.read || 0) + dt) > 4 },
      { say: T ? 'Tap a gun below to change, or All guns' : 'Press Tab to change to another gun', done: () => this.hud.guns.open || c.weaponId !== (mode.rules.anyGun ? F.gun : 'bolt') },
    ].filter(Boolean);
  }
  _show(t, guide) { if (t && t !== this.now) { this.p.textContent = t; this.now = t; } const on = !!t; if (on !== this.on) { this.on = on; this.el.classList.toggle('on', on); if (!on) this.now = ''; } const g = on && !!guide; if (g !== this.g) { this.g = g; this.el.classList.toggle('guide', g); } }
  update(dt, hide) {
    const { ctx, c } = this, P = ctx.player; const side = c.view.k > 0.5; if (side !== this.side) { this.side = side; this.el.classList.toggle('side', side); }   // the scope keeps its middle free
    if (hide || P.dead || this.hud.overlay?.open || this.hud.wave?.on) { this._show(''); return; } if (this.noteT > 0) { this.noteT -= dt; this._show(this.text); return; }
    if (this.want && c.arsenal) { if (this.i < 0) { this.list = this.steps(); this.i = 0; this.t = 0; } let s = this.list[this.i]; this.t += dt; const quiet = P.healthSys.sinceHit < 4; if (s.done(dt) || this.t > 40) { if (++this.i >= this.list.length) { this.finish(); this.note('That is all. ' + mode.texts.done[this.hud.touch.on ? 0 : 1], 5); return; } this.list = this.steps(); this.t = -0.35; return; }
      if (s.scope && c.view.k < 0.5 && c.weapon?.sniper) { this._show(this.hud.touch.on ? 'Tap the crosshair button to aim' : 'Right mouse to look through the scope', true); this.t = Math.max(0, this.t - dt); return; } if (s.scope && !c.weapon?.sniper) { this.t = 99; return; } this._show(quiet || this.t < 0 ? '' : s.say, true); return; }
    // --- the first few times somebody moves in the scope: what the ring is for
    if (c.help.on && c.help.lead && c.view.k > 0.98 && (this.told ??= prefs.get('leadtold', 0)) < 3 && ctx.time - (this.toldAt ?? -99) > 25) { this.toldAt = ctx.time; prefs.set('leadtold', ++this.told); this.note((mode.texts.he || 'He') + ' is moving: put the red dot on the blue ring', 4.5); return; }
    // --- five or four left and a while without contact: say which way (the last three: last.js)
    const n = this.hud.n; this.idle += dt; if (n > 3 && n <= 5 && this.idle > 80 && (this.hintT -= dt) <= 0) { let b = null, bd = 1e9; for (const e of ctx.enemies?.list || []) if (e.alive) { const d = e.pos.distanceTo(P.pos); if (d < bd) { bd = d; b = e; } } if (b) { this.hintT = 45; const far = bd > 40 ? Math.round(bd / 20) * 20 : 0; this.note(far ? `Nearest ${mode.texts.them || 'hostile'}: about ${far} m ${compassWord(bearing(b.pos.x - P.pos.x, b.pos.z - P.pos.z))}` : (mode.texts.one || 'A hostile') + ' is very close', 6); } return; }
    this._show('');
  }
}
