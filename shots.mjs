// Kampung Kick — screenshots. Renders the game's own code in headless
// Chromium at 1280x800 and writes 4 real JPEGs to screenshots/:
// kickoff play, a goal, a tense attack, and the full-time score.
// Each file must stay under 256 KiB for the gate.

import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { statSync } from 'node:fs';
import { chromium } from '/home/hatch/workspace/n8n/node_modules/playwright-core/index.mjs';

const SHELL = resolve(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');
const PORT = 8124;
const BASE = `http://localhost:${PORT}`;
const HERE = new URL('.', import.meta.url).pathname;

const SHOTS = [
  { scene: 'kickoff', file: '1-kickoff.jpg', wait: 500 },
  { scene: 'goal', file: '2-goal.jpg', wait: 600 },
  { scene: 'attack', file: '3-attack.jpg', wait: 120, extra: '&freeze=1' },
  { scene: 'fulltime', file: '4-fulltime.jpg', wait: 900 },
];

const server = spawn(process.execPath, ['serve.ts'], {
  cwd: HERE,
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'pipe',
});
await new Promise((r) => setTimeout(r, 1200));

const browser = await chromium.launch({ executablePath: SHELL });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));

try {
  for (const shot of SHOTS) {
    await page.goto(`${BASE}/index.html?scene=${shot.scene}${shot.extra || ''}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(shot.wait);
    await page.screenshot({ path: `${HERE}screenshots/${shot.file}`, type: 'jpeg', quality: 82 });
    const bytes = statSync(`${HERE}screenshots/${shot.file}`).size;
    console.log(`${shot.file}: ${bytes} bytes ${bytes <= 262144 ? 'OK' : 'OVER 256 KiB!'}`);
  }
} finally {
  await browser.close();
  server.kill();
}
if (errors.length) {
  console.error('page errors during screenshots:', errors.join(' | '));
  process.exit(1);
}
console.log('screenshots done');
