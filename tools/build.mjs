// npm run build[:mission|:waves|:zombies] : builds dist/ for one mode and packs its files. Without a name GAME_MODE decides (that is how Vercel builds), else Mission.
import { spawnSync } from 'node:child_process'; import path from 'node:path';
const root = path.resolve(import.meta.dirname, '..'), GAME_MODE = process.argv[2] || process.env.GAME_MODE || 'mission', env = { ...process.env, GAME_MODE };
console.log(`Building ${GAME_MODE}`);
for (const a of [[path.join(root, 'node_modules/vite/bin/vite.js'), 'build', ...process.argv.slice(3)], [path.join(root, 'tools/pack.mjs')]]) { const r = spawnSync(process.execPath, a, { cwd: root, env, stdio: 'inherit' }); if (r.status) process.exit(r.status); }
