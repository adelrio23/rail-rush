// Build 4 Explicit Menu -> Play Resume + Death/Revive/Restart Regression Test
// Runs on 6.9" iPhone (440x956 @3x = 1320x2868) AND 13" iPad (1032x1376 @2x = 2064x2752)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/tunnel-game/package.json');
const { chromium } = require('playwright');

const SRC = '/workspace/rail-rush/src';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
  const full = path.join(SRC, rel);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
    res.writeHead(404); res.end('Not found'); return;
  }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

async function testDevice(browser, port, label, width, height, scale) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: scale,
    hasTouch: true,
    isMobile: true,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(300);

  // 1. Start initial run -> mark tutorial complete so we test full active play
  await page.click('#btn-play');
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const s = window.__RAIL_RUSH__.getSave();
    s.tutorialSeen = true;
    const e = window.__RAIL_RUSH__.getEngine();
    e.tutorialActive = false;
  });

  // 2. Pause -> Return to Home/Menu
  await page.click('#btn-pause');
  await page.waitForTimeout(180);
  const pausedPhase = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().phase);
  if (pausedPhase !== 'paused') throw new Error(`${label}: expected paused, got ${pausedPhase}`);
  await page.click('#btn-pause-home');
  await page.waitForTimeout(200);

  // 3. Open Star Hangar -> preview Alien -> close -> Open Star Shop -> close
  await page.click('#btn-open-garage');
  await page.waitForTimeout(200);
  await page.click('[data-preview="alien"]');
  await page.waitForTimeout(150);
  await page.click('[data-close="modal-garage"]');
  await page.waitForTimeout(150);
  await page.click('#btn-open-shop');
  await page.waitForTimeout(200);
  await page.click('[data-close="modal-shop"]');
  await page.waitForTimeout(150);

  // 4. Tap PLAY NOW again -> verify active rendering, frame progression, distance advancing, and responsive swipe/jump/slide!
  await page.click('#btn-play');
  await page.waitForTimeout(150);
  const snap1 = await page.evaluate(() => ({
    frames: window.__RAIL_RUSH__.getFrameCount(),
    dist: window.__RAIL_RUSH__.getEngine().distance,
    lane: window.__RAIL_RUSH__.getEngine().lane,
  }));

  // Swipe right, jump, slide via keyboard controls
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(120);
  const laneAfterRight = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().lane);
  await page.keyboard.press('ArrowUp');
  await page.waitForTimeout(120);
  const jumped = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().jumpY > 0.2);
  await page.keyboard.press('ArrowDown');
  await page.waitForTimeout(300);

  const snap2 = await page.evaluate(() => ({
    frames: window.__RAIL_RUSH__.getFrameCount(),
    dist: window.__RAIL_RUSH__.getEngine().distance,
    phase: window.__RAIL_RUSH__.getEngine().phase,
  }));

  if (snap2.frames <= snap1.frames + 5) throw new Error(`${label}: canvas frozen after Menu->Play resume! ${snap1.frames} -> ${snap2.frames}`);
  if (snap2.dist <= snap1.dist + 2) throw new Error(`${label}: distance stuck after Menu->Play resume! ${snap1.dist} -> ${snap2.dist}`);
  if (laneAfterRight !== 2) throw new Error(`${label}: swipe right ignored! lane=${laneAfterRight}`);
  if (!jumped) throw new Error(`${label}: jump ignored after Menu->Play resume!`);

  // 5. Verify Death -> Revive -> Decline -> Game Over -> Play Again loop!
  await page.evaluate(() => window.__RAIL_RUSH__.triggerReviveForQA());
  await page.waitForTimeout(850); // wait out the ~700ms Revive input lockout (Build 6)
  await page.click('#btn-revive-skip');
  await page.waitForTimeout(850); // wait out the ~700ms Game Over input lockout (Build 6)
  const goVisible = await page.evaluate(() => !document.getElementById('modal-gameover').classList.contains('hidden'));
  if (!goVisible) throw new Error(`${label}: Game Over modal did not appear after declining revive`);

  await page.click('#btn-restart');
  await page.waitForTimeout(350);
  const restartSnap = await page.evaluate(() => ({
    phase: window.__RAIL_RUSH__.getEngine().phase,
    dist: window.__RAIL_RUSH__.getEngine().distance,
    frames: window.__RAIL_RUSH__.getFrameCount(),
  }));
  if (restartSnap.phase !== 'running' || restartSnap.dist <= 1) {
    throw new Error(`${label}: Play Again restart failed! ${JSON.stringify(restartSnap)}`);
  }

  console.log(`[QA-REGRESSION] ${label} (${width * scale}x${height * scale}) PASSED! Menu->Play frames=+${snap2.frames - snap1.frames}, dist=+${(snap2.dist - snap1.dist).toFixed(1)}m, lane=${laneAfterRight}, jumped=${jumped}, restartDist=${restartSnap.dist.toFixed(1)}m, errors=${errors.length}`);
  if (errors.length) {
    console.error(errors.join('\n'));
    process.exitCode = 1;
  }
  await ctx.close();
}

server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const browser = await chromium.launch({
    executablePath: '/usr/bin/google-chrome',
    args: ['--no-sandbox', '--disable-gpu-sandbox'],
  });
  try {
    await testDevice(browser, port, 'iphone69', 440, 956, 3);
    await testDevice(browser, port, 'ipad13', 1032, 1376, 2);
  } finally {
    await browser.close();
    server.close();
  }
});
