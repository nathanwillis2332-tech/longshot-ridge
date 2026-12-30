#!/usr/bin/env node
// The same as shot.mjs, against a finished build that is being served on port 8080 (or --base <address>): node tools/shot_dist.mjs <script.mjs> [--w 1280 --h 720 ...]
if (!process.argv.includes('--base')) process.argv.push('--base', 'http://127.0.0.1:8080/');
await import('./shot.mjs');
