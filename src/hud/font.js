import { RIDGE_SANS } from './fontdata.js';
export const FONT = '"Ridge Sans","DIN Alternate","Bahnschrift","Avenir Next Condensed","Helvetica Neue",Arial,sans-serif';
let p = null;
export function loadFont() { return (p ||= (async () => { try { const f = new FontFace('Ridge Sans', Uint8Array.from(atob(RIDGE_SANS), (c) => c.charCodeAt(0)).buffer); await f.load(); document.fonts.add(f); } catch (e) { console.warn('hud font', e); } })()); }
