// lets node import the browser sources: JSON modules without attributes
import { registerHooks } from 'node:module'; import fs from 'node:fs'; import { fileURLToPath } from 'node:url';
registerHooks({ load(url, c, next) { if (url.endsWith('.json')) return { format: 'module', shortCircuit: true, source: 'export default ' + fs.readFileSync(fileURLToPath(url), 'utf8') }; return next(url, c); } });
