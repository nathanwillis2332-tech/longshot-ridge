// Where the room service of the games runs (folder relay/, how to put it online: relay/README.md).
// The address that Cloudflare shows after the first deployment, without https://, The name in front has to be the `name` in relay/wrangler.jsonc. If this were empty nobody could play together, and the game would say so.
export const RELAY = 'longshot-ridge.lucidspace719-314.workers.dev';
/** Another service than the real one: only on this machine, for development and the checks (?relay=127.0.0.1:8787). */
export const localRelay = (b) => (/^(127\.0\.0\.1|localhost):\d{1,5}$/.test(b || '') && /^(127\.0\.0\.1|localhost)$/.test(location.hostname) ? b : null);
