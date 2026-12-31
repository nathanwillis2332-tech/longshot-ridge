import { mode } from '../core/mode.js';
/** A button that also answers a second finger while a thumb rests on the stick: browsers send no "click" for that one. A finger that slides (scrolling) does not count. */
export function onTap(el, fn) {
  let id = null, x = 0, y = 0, t = -1e9;
  el.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; id = e.pointerId; x = e.clientX; y = e.clientY; });
  el.addEventListener('pointerup', (e) => { if (e.pointerId !== id) return; id = null; if (Math.hypot(e.clientX - x, e.clientY - y) > 12) return; t = performance.now(); fn(e); });
  el.addEventListener('pointercancel', (e) => { if (e.pointerId === id) id = null; });
  el.addEventListener('click', (e) => { e.stopPropagation(); if (performance.now() - t < 700) return; fn(e); });
}
/** A button on a card over the game. */
export function press(el, fn) { if (mode.rules.plainTap) el.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); else onTap(el, fn); }
