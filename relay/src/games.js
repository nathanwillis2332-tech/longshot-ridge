// Which games may use this service. One entry per game (or family of games that share rooms). Add your next game here and deploy again.
//   places    how many players fit into one room (2 now; the service can do up to 4)
//   sites     addresses the game is played at. A page from anywhere else is turned away
//   vercel    names of Vercel projects whose preview addresses (<name>-....vercel.app) are allowed as well
export const GAMES = {
  longshot: {
    places: 2,
    sites: ['https://longshot-ridge.vercel.app', 'https://longshot-ridge-waves.vercel.app', 'https://longshot-dead-waves.vercel.app'],
    vercel: ['longshot-ridge', 'longshot-ridge-waves', 'longshot-dead-waves'],
  },
};
/** May this page (its Origin) use the rooms of this game? A page on this same machine always may: that is for development and the checks. */
export function allowed(game, origin) {
  if (!origin) return false; let u; try { u = new URL(origin); } catch { return false; } if (u.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(u.hostname)) return true;
  return game.sites.includes(u.origin) || (u.protocol === 'https:' && (game.vercel || []).some((n) => u.hostname.startsWith(n + '-') && /^[a-z0-9-]+\.vercel\.app$/.test(u.hostname)));
}
