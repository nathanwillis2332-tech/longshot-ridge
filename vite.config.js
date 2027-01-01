import fs from 'node:fs'; import crypto from 'node:crypto'; import path from 'node:path';
import { defineConfig } from 'vite';
// Which mode the page opens by itself: GAME_MODE=mission | waves | zombies (npm run build:waves sets it; on Vercel it is an environment variable of the project). All modes are in every build, ?mode= opens another one.
const MODE = process.env.GAME_MODE || 'mission';
if (!fs.existsSync(new URL(`src/modes/${MODE}/page.json`, import.meta.url))) throw new Error(`GAME_MODE=${MODE}: there is no src/modes/${MODE}/page.json`);
const page = JSON.parse(fs.readFileSync(new URL(`src/modes/${MODE}/page.json`, import.meta.url), 'utf8'));
/** A short name for everything the game is made of. Two players need the same one; the three sites have it when they are built from the same files, whichever mode they open first. */
const BUILD = (() => { const h = crypto.createHash('sha256'), root = import.meta.dirname, go = (d, whole) => { for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) { const f = d + '/' + e.name; if (e.isDirectory()) go(f, whole); else if (!e.name.startsWith('.')) h.update(f + (whole ? fs.readFileSync(path.join(root, f), 'latin1') : fs.statSync(path.join(root, f)).size)); } }; go('src', true); go('public', false); h.update(fs.readFileSync(path.join(root, 'package-lock.json'))); return h.digest('hex').slice(0, 10); })();
/** index.html is written for Mission; the other modes put their name and colours in. */
const dress = { name: 'mode-page', transformIndexHtml(html) {
  const put = (re, to) => { if (!re.test(html)) throw new Error('index.html: nothing to replace for ' + re); html = html.replace(re, () => to); };
  put(/<title>.*?<\/title>/, `<title>${page.title}</title>`); put(/name="claude:search" content=".*?"/, `name="claude:search" content="${page.about}"`); put(/name="apple-mobile-web-app-title" content=".*?"/, `name="apple-mobile-web-app-title" content="${page.app}"`);
  put(/<div id="load">.*<\/div>/, `<div id="load">${page.load}</div>`); if (MODE !== 'mission') put(/<\/style>/, page.css + '</style>'); return html;
} };
export default defineConfig({
  base: './', plugins: [dress], define: { __GAME_MODE__: JSON.stringify(MODE), __BUILD__: JSON.stringify(BUILD) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 6000, modulePreload: false,
    // Few and big files. The start page and a mode's light values must stay out of `game`: they are read before it (src/core/mode.js).
    rollupOptions: { output: { codeSplitting: { groups: [
      { name: 'mode', test: /[\\/]src[\\/](core[\\/](mode|map)|human[\\/]cast|net[\\/](door|room|address))\.js/, priority: 40 },   // with the way to the room of two players, which comes before the game too, and the list of bodies, which the values of Zombies read
      { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 30 },
      { name: 'game', test: /[\\/]src[\\/](?!(main|game)\.js|modes[\\/]|soldiers[\\/]|net[\\/])/, priority: 20 },
      { name: 'soldiers', test: /[\\/]src[\\/]soldiers[\\/](?!duo\.js|crew\.js)/, priority: 10 },
    ] } } } },
  worker: { format: 'es' },
  optimizeDeps: { include: ['three', 'jolt-physics/wasm-compat', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js', 'three/examples/jsm/utils/BufferGeometryUtils.js'] },
  server: { host: '127.0.0.1', port: 5173, hmr: false },
});
