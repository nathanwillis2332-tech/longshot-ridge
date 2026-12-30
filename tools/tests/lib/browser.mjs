// Finds a Chromium on this machine and opens a page for the checks: CHROME_PATH, then PLAYWRIGHT_BROWSERS_PATH or the usual cache folders, then an installed Chrome.
import { chromium } from 'playwright-core'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path';
const EXE = ['chrome-linux64/chrome', 'chrome-linux/chrome', 'chrome-mac/Chromium.app/Contents/MacOS/Chromium', 'chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing', 'chrome-win64/chrome.exe', 'chrome-win/chrome.exe'];
export function chromePath() {
  if (process.env.CHROME_PATH) return process.env.CHROME_PATH; const h = os.homedir();
  for (const d of [process.env.PLAYWRIGHT_BROWSERS_PATH, '/opt/pw-browsers', path.join(h, '.cache/ms-playwright'), path.join(h, 'Library/Caches/ms-playwright'), path.join(h, 'AppData/Local/ms-playwright')]) { if (!d || !fs.existsSync(d)) continue; for (const v of fs.readdirSync(d).filter((n) => /^chromium-\d+$/.test(n)).sort((a, b) => +b.slice(9) - +a.slice(9))) for (const e of EXE) { const p = path.join(d, v, e); if (fs.existsSync(p)) return p; } }
  for (const p of ['/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', 'C:/Program Files/Google/Chrome/Application/chrome.exe']) if (fs.existsSync(p)) return p;
  throw new Error('No Chromium found. Run "npx playwright-core install chromium" or set CHROME_PATH.');
}
export const ARGS = ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--disable-gpu-watchdog', '--autoplay-policy=no-user-gesture-required'];
export const launch = (o = {}) => chromium.launch({ executablePath: chromePath(), ...o, args: [...ARGS, ...(o.args || [])] });
