// Raw input state. Player/combat code reads this; nothing else should add DOM listeners for gameplay.
export class Input {
  constructor(el) {
    this.el = el; this.keys = new Set(); this.pressed = new Set(); this.buttons = new Set(); this.clicked = new Set();
    this.dx = 0; this.dy = 0; this.wheel = 0; this.locked = false; this.enabled = true;
    addEventListener('keydown', (e) => { if (['Space', 'ArrowUp', 'ArrowDown', 'Tab'].includes(e.code)) e.preventDefault(); if (!e.repeat) this.pressed.add(e.code); this.keys.add(e.code); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.buttons.clear(); });
    el.addEventListener('mousedown', (e) => { if (!this.locked) return; this.buttons.add(e.button); this.clicked.add(e.button); });
    addEventListener('mouseup', (e) => this.buttons.delete(e.button));
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.locked) { this.dx += e.movementX; this.dy += e.movementY; } });
    el.addEventListener('wheel', (e) => { e.preventDefault(); this.wheel += Math.sign(e.deltaY); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === el; if (!this.locked) { this.keys.clear(); this.buttons.clear(); } });
  }
  lock() { try { const p = this.el.requestPointerLock?.({ unadjustedMovement: true }); p?.catch?.(() => { try { this.el.requestPointerLock()?.catch?.(() => {}); } catch {} }); } catch {} }
  down(c) { return this.keys.has(c); }
  hit(c) { return this.pressed.has(c); }
  endFrame() { this.pressed.clear(); this.clicked.clear(); this.dx = this.dy = this.wheel = 0; }
}
