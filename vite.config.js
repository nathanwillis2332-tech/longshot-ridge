import fs from 'node:fs';
import { defineConfig } from 'vite';
// Which mode the page opens by itself: GAME_MODE=mission | waves | zombies (npm run build:waves sets it; on Vercel it is an environment variable of the project). All modes are in every build, ?mode= opens another one.
const MODE = process.env.GAME_MODE || 'mission';
if (!fs.existsSync(new URL(`src/modes/${MODE}/page.json`, import.meta.url))) throw new Error(`GAME_MODE=${MODE}: there is no src/modes/${MODE}/page.json`);
const page = JSON.parse(fs.readFileSync(new URL(`src/modes/${MODE}/page.json`, import.meta.url), 'utf8'));
/** index.html is written for Mission; the other modes put their name and colours in. */
const dress = { name: 'mode-page', transformIndexHtml(html) {
  const put = (re, to) => { if (!re.test(html)) throw new Error('index.html: nothing to replace for ' + re); html = html.replace(re, () => to); };
  put(/<title>.*?<\/title>/, `<title>${page.title}</title>`); put(/name="claude:search" content=".*?"/, `name="claude:search" content="${page.about}"`); put(/name="apple-mobile-web-app-title" content=".*?"/, `name="apple-mobile-web-app-title" content="${page.app}"`);
  put(/<div id="load">.*<\/div>/, `<div id="load">${page.load}</div>`); if (MODE !== 'mission') put(/<\/style>/, page.css + '</style>'); return html;
} };
export default defineConfig({
  base: './', plugins: [dress], define: { __GAME_MODE__: JSON.stringify(MODE) },
  build: { target: 'es2022', assetsInlineLimit: 0, chunkSizeWarningLimit: 6000, modulePreload: false,
    // Few and big files. The start page and a mode's light values must stay out of `game`: they are read before it (src/core/mode.js).
    rollupOptions: { output: { codeSplitting: { groups: [
      { name: 'mode', test: /[\\/]src[\\/]core[\\/](mode|map)\.js/, priority: 40 },
      { name: 'three', test: /node_modules[\\/]three[\\/]/, priority: 30 },
      { name: 'game', test: /[\\/]src[\\/](?!(main|game)\.js|modes[\\/]|soldiers[\\/]|net[\\/])/, priority: 20 },
      { name: 'soldiers', test: /[\\/]src[\\/]soldiers[\\/](?!duo\.js|crew\.js)/, priority: 10 },
    ] } } } },
  worker: { format: 'es' },
  optimizeDeps: { include: ['three', 'jolt-physics/wasm-compat', 'three/examples/jsm/loaders/GLTFLoader.js', 'three/examples/jsm/libs/meshopt_decoder.module.js', 'three/examples/jsm/utils/BufferGeometryUtils.js'] },
  server: { host: '127.0.0.1', port: 5173, hmr: false },
});
