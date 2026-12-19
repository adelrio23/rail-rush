// Automated Cold-Start Blind-Player Playthrough QA (iPhone 6.9" + iPad 13")
import http from 'node:http';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require('/workspace/tunnel-game/node_modules/playwright');

const ROOT = resolve(new URL('..', import.meta.url).pathname);
const SRC = join(ROOT, 'src');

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
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
  const full = join(SRC, rel);
  if (!existsSync(full)) { res.writeHead(404); res.end('Not Found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[extname(full)] || 'application/octet-stream' });
  res.end(readFileSync(full));
});

await new Promise((r) => server.listen(0, '127.0.0.1', r));
const baseUrl = `http://127.0.0.1:${server.address().port}/`;

const browser = await chromium.launch({
  executablePath: '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu-sandbox'],
});

const errors = [];

async function swipe(page, x0, y0, x1, y1) {
  await page.mouse.move(x0, y0);
  await page.mouse.down();
  await page.mouse.move(x1, y1, { steps: 6 });
  await page.mouse.up();
  await page.waitForTimeout(160);
}

async function runBlind(label, width, height, dpr) {
  const ctx = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: dpr,
    hasTouch: true,
    isMobile: label === 'iphone',
  });
  const page = await ctx.newPage();
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`[${label}] console.error: ${m.text()}`); });
  page.on('pageerror', (e) => errors.push(`[${label}] pageerror: ${e.message}`));

  await page.goto(baseUrl, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });

  const canvasBox = () => page.locator('#game-canvas').boundingBox();

  // 1. Cold start -> Play Now -> §9: ONE tiny once-ever cue, floating absolute overlay
  const homeCanvas = await canvasBox();
  await page.click('#btn-play');
  await page.waitForTimeout(220);
  const cueVisible = await page.locator('#tutorial-banner').isVisible();
  assert.equal(cueVisible, true, `${label}: one-time cue visible on very first play`);
  const cueStyle = await page.locator('#tutorial-banner').evaluate((el) => {
    const cs = getComputedStyle(el);
    return { position: cs.position, pointerEvents: cs.pointerEvents };
  });
  assert.equal(cueStyle.position, 'absolute', `${label}: cue is position:absolute overlay`);
  assert.equal(cueStyle.pointerEvents, 'none', `${label}: cue is pointer-events:none`);
  const cueBox = await page.locator('#tutorial-banner').boundingBox();
  assert.ok(cueBox && cueBox.width > 60 && cueBox.y > 0 && cueBox.y + cueBox.height <= height, `${label}: cue inside viewport`);
  const cue1 = (await page.locator('#tutorial-cue').textContent()).trim();
  assert.ok(cue1.split(/\s+/).length <= 6, `${label}: cue is tiny (${cue1})`);
  const withCue = await canvasBox();
  assert.deepEqual(withCue, homeCanvas, `${label}: canvas unchanged when cue appears`);
  const trayWithCue = await page.locator('.powerup-tray').boundingBox();

  const cx = width * 0.5;
  const cy = height * 0.52;

  // 2. First real swipe -> cue dismissed immediately
  await swipe(page, cx, cy, cx + 110, cy);
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#tutorial-banner').isHidden(), true, `${label}: cue vanishes on first swipe`);
  const afterCue = await canvasBox();
  assert.deepEqual(afterCue, withCue, `${label}: canvas unchanged when cue disappears`);
  const trayAfterCue = await page.locator('.powerup-tray').boundingBox();
  assert.deepEqual(trayAfterCue, trayWithCue, `${label}: power-up tray does not shift when cue hides`);

  // 3. Further swipes never bring back sequential tips; invalid edge swipe = non-text feedback only
  await swipe(page, cx, cy, cx + 110, cy);
  assert.equal(await page.locator('#tutorial-banner').isHidden(), true, `${label}: no second sequential tip`);
  assert.equal(await page.locator('#hud-toast').isVisible(), false, `${label}: invalid swipe gives no text nag banner`);
  await swipe(page, cx, cy, cx, cy - 120);
  await swipe(page, cx, cy, cx, cy + 120);
  assert.equal(await page.locator('#tutorial-banner').isHidden(), true, `${label}: no later sequential tip`);

  // 4. Pause -> Home -> Run 2 shows ZERO tip
  await page.click('#btn-pause');
  await page.click('#btn-pause-home');
  await page.click('#btn-play');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#tutorial-banner').isHidden(), true, `${label}: Run 2 shows zero tip`);

  // 5. Reload -> Run 3 still zero tip (persisted once-ever flag)
  await page.reload({ waitUntil: 'networkidle' });
  await page.click('#btn-play');
  await page.waitForTimeout(250);
  assert.equal(await page.locator('#tutorial-banner').isHidden(), true, `${label}: cue never reappears after reload`);
  const cueFlags = await page.evaluate(() => { const sv = window.__RAIL_RUSH__.getSave(); return { t: sv.tutorialSeen, f: sv.firstCueSeen }; });
  assert.equal(cueFlags.f, true, `${label}: firstCueSeen persisted`);

  // ? How to Play opens/closes
  await page.click('#btn-pause');
  await page.click('#btn-pause-help');
  await page.waitForTimeout(120);
  assert.equal(await page.locator('#modal-help').isVisible(), true, `${label}: ? How to Play opens`);
  await page.click('#modal-help [data-close="modal-help"]');
  await page.waitForTimeout(120);
  assert.equal(await page.locator('#modal-help').isVisible(), false, `${label}: ? How to Play closes`);
  await page.click('#btn-pause-home');
  await page.click('#btn-play');
  await page.waitForTimeout(200);

  // 6. Activate Shield power-up from tray
  await page.click('#btn-pwr-shield');
  await page.waitForTimeout(120);
  const buffsText = await page.locator('#hud-active-buffs').textContent();
  assert.match(buffsText, /SHIELD/i);

  // 7. Pause -> Home -> Shop -> Restore Purchases -> Buy Coins -> Reload & verify persistence
  await page.click('#btn-pause');
  await page.click('#btn-pause-home');
  await page.click('#btn-open-shop');
  await page.waitForTimeout(150);
  const restoreVisible = await page.locator('#btn-restore-shop').isVisible();
  assert.equal(restoreVisible, true, `${label}: Restore Purchases visible in Shop`);
  await page.click('#btn-restore-shop');
  await page.click('[data-buy="com.riverdevelopment.railrush.coins_small"]');
  await page.waitForTimeout(150);
  const coinsAfterBuy = Number(await page.locator('#shop-coin-val').textContent());
  assert.ok(coinsAfterBuy >= 365, `${label}: coins credited after purchase (${coinsAfterBuy})`);

  // Reload and confirm tutorialSeen + coin balance persisted
  await page.reload({ waitUntil: 'networkidle' });
  const persistedCoins = Number(await page.locator('#home-coin-val').textContent());
  assert.equal(persistedCoins, coinsAfterBuy, `${label}: coins persisted across reload`);
  const tutorialPersisted = await page.evaluate(() => window.__RAIL_RUSH__.getSave().tutorialSeen);
  assert.equal(tutorialPersisted, true, `${label}: tutorialSeen persisted across reload`);

  await ctx.close();
  console.log(`[QA-ONBOARDING] ${label} (${width}x${height} @${dpr}x) blind playthrough PASSED!`);
}

await runBlind('iphone', 440, 956, 3);
await runBlind('ipad', 1032, 1376, 2);

await browser.close();
server.close();

if (errors.length > 0) {
  console.error('ONBOARDING ERRORS:', errors);
  process.exit(1);
}
console.log('[QA-ONBOARDING] 0 console errors, 0 page errors.');
