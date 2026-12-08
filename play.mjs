// Kampung Kick — browser playtest. Serves game/ and drives it in headless
// Chromium with Playwright: title screen, kickoff, movement, passing,
// shooting, a forced goal, halftime and full time. Fails loudly on any
// page error, failed request, or broken expectation.

import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import { chromium } from '/home/hatch/workspace/n8n/node_modules/playwright-core/index.mjs';

const SHELL = resolve(process.env.HOME, '.cache/ms-playwright/chromium_headless_shell-1255/chrome-headless-shell-linux64/chrome-headless-shell');

const PORT = 8123;
const BASE = `http://localhost:${PORT}`;

let failures = 0;
let checks = 0;
function check(name, ok, extra = '') {
  checks++;
  if (ok) console.log(`  PASS ${name}`);
  else {
    failures++;
    console.log(`  FAIL ${name} ${extra}`);
  }
}

const server = spawn(process.execPath, ['serve.ts'], {
  cwd: new URL('.', import.meta.url).pathname,
  env: { ...process.env, PORT: String(PORT) },
  stdio: 'pipe',
});
await new Promise((r) => setTimeout(r, 1200));

const browser = await chromium.launch({ executablePath: SHELL });
const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
const errors = [];
const badRequests = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => {
  if (m.type() === 'error') errors.push(m.text());
});
page.on('requestfailed', (r) => badRequests.push(r.url()));
page.on('request', (r) => {
  if (!r.url().startsWith(BASE)) badRequests.push(`external: ${r.url()}`);
});

try {
  await page.goto(`${BASE}/index.html`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(600);
  const hook = await page.evaluate(() => !!window.__kampungKick);
  check('game boots and exposes test hook', hook);
  const phase0 = await page.evaluate(() => window.__kampungKick.state.phase);
  check('title screen shows first', phase0 === 'title', `got ${phase0}`);

  // Click KICK OFF (button at 490..790 x, 470..534 y).
  await page.mouse.click(640, 502);
  await page.waitForTimeout(400);
  const phase1 = await page.evaluate(() => window.__kampungKick.state.phase);
  check('clicking KICK OFF starts the match', phase1 === 'play', `got ${phase1}`);

  // Clock counts down.
  const c0 = await page.evaluate(() => window.__kampungKick.state.clock);
  await page.waitForTimeout(1500);
  const c1 = await page.evaluate(() => window.__kampungKick.state.clock);
  check('match clock counts down', c1 < c0, `${c0} -> ${c1}`);

  // Movement: hold D, controlled player moves right.
  const x0 = await page.evaluate(() => window.__kampungKick.state.controlled.x);
  await page.keyboard.down('KeyD');
  await page.waitForTimeout(600);
  await page.keyboard.up('KeyD');
  const x1 = await page.evaluate(() => window.__kampungKick.state.controlled.x);
  check('controlled player moves with keyboard', x1 > x0 + 20, `${x0} -> ${x1}`);

  // Passing: give the ball to the controlled player, press X, ball leaves.
  // (Hold the key across frames: a tap between two frames never registers.)
  // Control auto-switches to the receiver, so compare the owner's id.
  const ownerBefore = await page.evaluate(() => {
    const s = window.__kampungKick.state;
    s.ball.owner = s.controlled;
    return s.ball.owner.id;
  });
  await page.keyboard.down('KeyX');
  await page.waitForTimeout(150);
  await page.keyboard.up('KeyX');
  await page.waitForTimeout(300);
  const passResult = await page.evaluate(() => {
    const s = window.__kampungKick.state;
    return { ownerId: s.ball.owner ? s.ball.owner.id : null };
  });
  check('X passes the ball away', passResult.ownerId !== ownerBefore, `owner ${ownerBefore} -> ${passResult.ownerId}`);

  // Shooting: ball back to controlled player, shoot, ball flies fast.
  await page.evaluate(() => {
    const s = window.__kampungKick.state;
    s.ball.owner = s.controlled;
    s.controlled.x = 900;
    s.controlled.y = 400;
    s.ball.x = 920;
    s.ball.y = 400;
  });
  await page.keyboard.down('Space');
  await page.waitForTimeout(120);
  await page.keyboard.up('Space');
  const shot = await page.evaluate(() => {
    const s = window.__kampungKick.state;
    const b = s.ball;
    return { shots: s.shotsTaken[0], speed: Math.hypot(b.vx, b.vy), loose: b.owner === null };
  });
  check('SPACE shoots the ball hard', shot.shots === 1 && shot.loose && shot.speed > 300, JSON.stringify(shot));

  // Goal: place the ball inside the right net and let the game see it.
  await page.evaluate(() => {
    const s = window.__kampungKick.state;
    s.ball.owner = null;
    s.ball.x = 1225;
    s.ball.y = 440;
    s.ball.vx = 120;
    s.ball.vy = 0;
    s.ball.z = 0;
    s.ball.vz = 0;
  });
  await page.waitForTimeout(400);
  const afterGoal = await page.evaluate(() => ({
    phase: window.__kampungKick.state.phase,
    score: window.__kampungKick.state.score,
  }));
  check('ball in the net scores and celebrates', afterGoal.phase === 'goal' && afterGoal.score[0] === 1, JSON.stringify(afterGoal));

  // Wait out the celebration, kickoff resumes.
  await page.waitForTimeout(2800);
  const resumed = await page.evaluate(() => window.__kampungKick.state.phase);
  check('match resumes after the goal celebration', resumed === 'play', `got ${resumed}`);

  // Full time via the fast clock: reload with clockscale and wait.
  // 180s at 60x = 3s of play plus the 3s halftime break.
  await page.goto(`${BASE}/index.html?clockscale=60`, { waitUntil: 'networkidle' });
  await page.mouse.click(640, 502);
  await page.waitForTimeout(7500);
  const end = await page.evaluate(() => ({
    phase: window.__kampungKick.state.phase,
    clock: window.__kampungKick.state.clock,
    score: window.__kampungKick.state.score,
  }));
  check('a match ends at full time', end.phase === 'fulltime' && end.clock === 0, JSON.stringify(end));

  // Scenes render without errors (the four screenshot stagings).
  for (const scene of ['kickoff', 'attack', 'goal', 'fulltime']) {
    await page.goto(`${BASE}/index.html?scene=${scene}`, { waitUntil: 'networkidle' });
    await page.waitForTimeout(800);
    const ok = await page.evaluate(() => !!window.__kampungKick && document.querySelector('canvas'));
    check(`scene ${scene} renders`, ok);
  }

  check('no page errors', errors.length === 0, errors.join(' | ').slice(0, 300));
  check('no failed or external requests', badRequests.length === 0, badRequests.join(' | ').slice(0, 300));
} finally {
  await browser.close();
  server.kill();
}

console.log(`\nplaytest: ${checks - failures}/${checks} checks passed`);
process.exit(failures ? 1 : 0);
