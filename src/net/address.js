// Where the room service of the games runs (folder relay/, how to put it online: relay/README.md).
// The address that Cloudflare shows after the first deployment, without https://, for example 'game-rooms.my-name.workers.dev'. While it is empty nobody can play together, and the game says so.
export const RELAY = '';
/** Another service than the real one: only on this machine, for development and the checks (?relay=127.0.0.1:8787). */
export const localRelay = (b) => (/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(b || '') && /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? b : null);
