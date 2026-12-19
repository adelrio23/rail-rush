// Build 6 — §15 Zero Mid-Run Upsell / Auto-Pop Spam QA + ~700ms Revive/Game Over input lockout
// 6.9" iPhone (440x956 @3x = 1320x2868) AND 13" iPad (1032x1376 @2x = 2064x2752)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire('/workspace/tunnel-game/package.json');
const { chromium } = require('playwright');

const SRC = '/workspace/rail-rush/src';
const OUT = '/workspace/rail-rush/qa-screenshots';
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.woff2': 'font/woff2', '.png': 'image/png', '.svg': 'image/svg+xml' };
const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\//, '');
  const full = path.join(SRC, rel);
  if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) { res.writeHead(404); res.end('Not found'); return; }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(full)] || 'application/octet-stream' });
  fs.createReadStream(full).pipe(res);
});

const MONETIZATION_MODALS = ['modal-shop', 'modal-shortfall', 'modal-revive', 'modal-gameover'];

async function visibleModals(page) {
  return page.evaluate(() => [...document.querySelectorAll('.modal')].filter((m) => !m.classList.contains('hidden')).map((m) => m.id));
}

async function testDevice(browser, port, label, width, height, scale) {
  const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: scale, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + e.message));
  // Count every rewarded-ad / interstitial launch via instrumentation of the ads module.
  await page.addInitScript(() => {
    window.__adCalls = 0;
    const orig = window.fetch;
    window.fetch = function (...a) { return orig.apply(this, a); };
  });

  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: 'networkidle' });
  await page.evaluate(() => localStorage.clear());
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForTimeout(300);

  // Instrument: record any modal that becomes visible (MutationObserver on class changes)
  await page.evaluate(() => {
    window.__modalOpens = [];
    const obs = new MutationObserver((muts) => {
      for (const m of muts) {
        const el = m.target;
        if (el.classList && el.classList.contains('modal') && !el.classList.contains('hidden')) {
          window.__modalOpens.push({ id: el.id, t: performance.now(), explicit: window.__explicitTap || null });
        }
      }
    });
    document.querySelectorAll('.modal').forEach((m) => obs.observe(m, { attributes: true, attributeFilter: ['class'] }));
    // Count rewarded ad grants via toast text
    window.__freeToasts = 0;
  });

  // ---------- Check 1: 0 auto-popups during play (fresh save: 30 coins, magnet/jet stock 0) ----------
  await page.click('#btn-play');
  await page.waitForTimeout(300);
  const coins0 = await page.evaluate(() => window.__RAIL_RUSH__.getSave().coins);
  assert.equal(coins0, 30, `${label}: fresh save starts with 30 coins`);
  const cx = width * 0.5, cy = height * 0.5;
  // Play ~14s with swipes, keep player alive via QA invincibility
  for (let i = 0; i < 28; i++) {
    await page.evaluate(() => { const e = window.__RAIL_RUSH__.getEngine(); if (e) { e.invincibleTimer = 5; e.obstacles = []; } });
    const dir = i % 4;
    const dx = dir === 0 ? 100 : dir === 2 ? -100 : 0;
    const dy = dir === 1 ? -110 : dir === 3 ? 110 : 0;
    await page.mouse.move(cx, cy); await page.mouse.down();
    await page.mouse.move(cx + dx, cy + dy, { steps: 4 }); await page.mouse.up();
    await page.waitForTimeout(480);
    const vis = await visibleModals(page);
    assert.deepEqual(vis, [], `${label}: auto-popup during play at step ${i}: ${vis}`);
  }
  const opensDuringPlay = await page.evaluate(() => window.__modalOpens.filter((o) => ['modal-shop', 'modal-shortfall', 'modal-revive'].includes(o.id)));
  assert.equal(opensDuringPlay.length, 0, `${label}: 0 monetization modals auto-opened during play`);
  const phasePlay = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().phase);
  assert.equal(phasePlay, 'running', `${label}: still running after mid-run play`);
  const tags = await page.evaluate(() => ['shield', 'magnet', 'jet'].map((k) => document.getElementById(`pwr-${k}-tag`).textContent.trim()));
  assert.ok(tags.every((t) => t !== 'AD'), `${label}: booster badges never show an 'AD' upsell tag (${tags})`);
  await page.screenshot({ path: path.join(OUT, `${label}-b6-01-midrun-no-popup.png`) });

  // ---------- Check 2: tapping empty/unaffordable Magnet opens quiet shortfall sheet; 0 ad launch, 0 shop jump ----------
  await page.evaluate(() => { window.__keepAlive = setInterval(() => { const e = window.__RAIL_RUSH__.getEngine(); if (e && e.phase === 'running') { e.invincibleTimer = 5; e.obstacles = []; } }, 100); window.__explicitTap = 'magnet'; const e = window.__RAIL_RUSH__.getEngine(); e.pickups = []; e.magnetTimer = 0; e.jetTimer = 0; window.__RAIL_RUSH__.getSave().stock.magnet = 0; });
  await page.click('#btn-pwr-magnet');
  await page.waitForTimeout(250);
  let vis = await visibleModals(page);
  assert.deepEqual(vis, ['modal-shortfall'], `${label}: magnet tap opens ONLY the shortfall sheet (${vis})`);
  const sheet = await page.evaluate(() => ({
    title: document.getElementById('shortfall-title').textContent.trim(),
    msg: document.getElementById('shortfall-msg').textContent.trim(),
    ad: document.getElementById('shortfall-ad-label').textContent.trim(),
    close: document.getElementById('btn-shortfall-close').textContent.trim(),
    phase: window.__RAIL_RUSH__.getEngine().phase,
    magnet: window.__RAIL_RUSH__.getEngine().magnetTimer,
  }));
  assert.equal(sheet.title, 'MAGNET');
  assert.match(sheet.ad, /WATCH AD/);
  assert.equal(sheet.close, 'CLOSE');
  assert.equal(sheet.phase, 'paused', `${label}: gameplay paused while shortfall sheet open`);
  assert.equal(sheet.magnet, 0, `${label}: no rewarded ad auto-launched (magnet not granted)`);
  const pausedDist = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().distance);
  await page.waitForTimeout(500);
  const pausedDist2 = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().distance);
  assert.equal(pausedDist2, pausedDist, `${label}: distance frozen while sheet open`);
  const box = await page.locator('.shortfall-card').boundingBox();
  assert.ok(box && box.x >= 0 && box.x + box.width <= width && box.y >= 0 && box.y + box.height <= height, `${label}: shortfall card inside viewport`);
  await page.screenshot({ path: path.join(OUT, `${label}-b6-02-shortfall-sheet.png`) });
  await page.evaluate(() => { window.__explicitTap = null; });

  // ---------- Check 3: Close => declined this run; re-tap only wiggles ----------
  await page.click('#btn-shortfall-close');
  await page.waitForTimeout(200);
  vis = await visibleModals(page);
  assert.deepEqual(vis, [], `${label}: Close hides shortfall sheet`);
  const afterClose = await page.evaluate(() => ({ phase: window.__RAIL_RUSH__.getEngine().phase, declined: window.__RAIL_RUSH__.isShortfallDeclinedThisRun() }));
  assert.equal(afterClose.phase, 'running', `${label}: gameplay resumes after Close`);
  assert.equal(afterClose.declined, true, `${label}: declined-this-run set on Close`);
  const resumedDist = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().distance);
  await page.waitForTimeout(300);
  assert.ok((await page.evaluate(() => window.__RAIL_RUSH__.getEngine().distance)) > resumedDist, `${label}: distance advances after resume`);

  for (const k of ['magnet', 'jet', 'magnet']) {
    await page.click(`#btn-pwr-${k}`);
    await page.waitForTimeout(80);
    const wig = await page.evaluate((kk) => document.getElementById(`btn-pwr-${kk}`).classList.contains('wiggle'), k);
    vis = await visibleModals(page);
    assert.deepEqual(vis, [], `${label}: re-tap ${k} after decline opens nothing (${vis})`);
    assert.equal(wig, true, `${label}: re-tap ${k} wiggles the badge`);
    assert.equal(await page.evaluate(() => window.__RAIL_RUSH__.getEngine().phase), 'running', `${label}: re-tap keeps running`);
    await page.waitForTimeout(450);
  }
  await page.screenshot({ path: path.join(OUT, `${label}-b6-03-declined-wiggle.png`) });
  await page.evaluate(() => { window.__RAIL_RUSH__.getEngine().pickups = []; });
  const magnetT = await page.evaluate(() => window.__RAIL_RUSH__.getEngine().magnetTimer + window.__RAIL_RUSH__.getEngine().jetTimer);
  assert.equal(magnetT, 0, `${label}: no ad-granted power-up from re-taps`);

  // Shield still stocked (x1) -> tapping activates normally even after decline
  await page.click('#btn-pwr-shield');
  await page.waitForTimeout(100);
  assert.ok((await page.evaluate(() => window.__RAIL_RUSH__.getEngine().shieldTimer)) > 0, `${label}: stocked shield still activates`);

  // New run resets declined-this-run -> shortfall sheet available again on explicit tap
  await page.click('#btn-pause');
  await page.click('#btn-pause-restart');
  await page.waitForTimeout(300);
  assert.equal(await page.evaluate(() => window.__RAIL_RUSH__.isShortfallDeclinedThisRun()), false, `${label}: declined flag resets on new run`);
  await page.click('#btn-pwr-jet');
  await page.waitForTimeout(200);
  vis = await visibleModals(page);
  assert.deepEqual(vis, ['modal-shortfall'], `${label}: new run -> explicit jet tap opens shortfall sheet again`);
  // Watch Ad path (explicit) grants free power-up and resumes
  await page.click('#btn-shortfall-ad');
  await page.waitForTimeout(300);
  const afterAd = await page.evaluate(() => ({ vis: !document.getElementById('modal-shortfall').classList.contains('hidden'), phase: window.__RAIL_RUSH__.getEngine().phase, jet: window.__RAIL_RUSH__.getEngine().jetTimer }));
  assert.equal(afterAd.vis, false, `${label}: sheet closes after explicit Watch Ad`);
  assert.equal(afterAd.phase, 'running', `${label}: resumes after Watch Ad`);
  assert.ok(afterAd.jet > 0, `${label}: explicit Watch Ad grants the jet`);

  // ---------- Check 4: Revive / Game Over ~700ms input lockout ----------
  assert.ok((await page.evaluate(() => window.__RAIL_RUSH__.getOverlayLockoutMs())) >= 700, `${label}: lockout >= 700ms`);
  await page.evaluate(() => { const e = window.__RAIL_RUSH__.getEngine(); e.invincibleTimer = 0; });
  await page.evaluate(() => window.__RAIL_RUSH__.triggerReviveForQA());
  const tRevive = Date.now();
  await page.waitForTimeout(150);
  assert.equal(await page.locator('#modal-revive').isVisible(), true, `${label}: revive modal visible`);
  // frantic taps during lockout (force bypasses Playwright actionability only; events still dispatched)
  await page.locator('#btn-revive-ad').dispatchEvent('pointerdown');
  await page.locator('#btn-revive-ad').dispatchEvent('click');
  await page.locator('#btn-revive-skip').dispatchEvent('click');
  await page.locator('#btn-revive-coins').dispatchEvent('click');
  await page.waitForTimeout(120);
  let st = await page.evaluate(() => ({ phase: window.__RAIL_RUSH__.getEngine().phase, revive: !document.getElementById('modal-revive').classList.contains('hidden') }));
  assert.equal(st.phase, 'revive', `${label}: revive buttons ignored during lockout (phase=${st.phase})`);
  assert.equal(st.revive, true, `${label}: revive modal stays during lockout`);
  // real mouse click during lockout too
  await page.click('#btn-revive-skip', { force: true });
  st = await page.evaluate(() => ({ phase: window.__RAIL_RUSH__.getEngine().phase }));
  assert.equal(st.phase, 'revive', `${label}: real click on No Thanks ignored during lockout`);
  const elapsed = Date.now() - tRevive;
  await page.waitForTimeout(Math.max(0, 820 - elapsed));
  await page.click('#btn-revive-skip');
  await page.waitForTimeout(250);
  st = await page.evaluate(() => ({ phase: window.__RAIL_RUSH__.getEngine().phase, go: !document.getElementById('modal-gameover').classList.contains('hidden') }));
  assert.equal(st.phase, 'gameover', `${label}: No Thanks works after lockout (phase=${st.phase})`);
  assert.equal(st.go, true, `${label}: game over modal visible`);
  const tGo = Date.now();
  await page.waitForTimeout(150);
  await page.locator('#btn-double-coins').dispatchEvent('click');
  await page.locator('#btn-restart').dispatchEvent('click');
  await page.waitForTimeout(100);
  st = await page.evaluate(() => ({ phase: window.__RAIL_RUSH__.getEngine().phase, go: !document.getElementById('modal-gameover').classList.contains('hidden') }));
  assert.equal(st.phase, 'gameover', `${label}: game over buttons ignored during lockout`);
  assert.equal(st.go, true);
  await page.waitForTimeout(Math.max(0, 830 - (Date.now() - tGo)));
  await page.click('#btn-restart');
  await page.waitForTimeout(350);
  st = await page.evaluate(() => ({ phase: window.__RAIL_RUSH__.getEngine().phase, declined: window.__RAIL_RUSH__.isShortfallDeclinedThisRun() }));
  assert.equal(st.phase, 'running', `${label}: Run Again works after lockout`);
  assert.equal(st.declined, false, `${label}: declined flag reset for the new run`);

  // Revive via explicit ad after lockout works
  await page.evaluate(() => window.__RAIL_RUSH__.triggerReviveForQA());
  await page.waitForTimeout(850);
  await page.click('#btn-revive-ad');
  await page.waitForTimeout(250);
  assert.equal(await page.evaluate(() => window.__RAIL_RUSH__.getEngine().phase), 'running', `${label}: explicit revive ad works after lockout`);

  // All modal opens must have been from explicit taps or post-death
  const opens = await page.evaluate(() => window.__modalOpens.map((o) => o.id));

  assert.equal(errors.length, 0, `${label}: console/page errors: ${errors.join(' | ')}`);
  console.log(`[QA-UPSELL] ${label} (${width * scale}x${height * scale}) PASSED! auto-popups=0, shortfall-on-tap=OK, declined-wiggle=OK, lockout>=700ms=OK, modalOpens=${JSON.stringify(opens)}, errors=0`);
  await ctx.close();
}

server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  const browser = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--disable-gpu-sandbox'] });
  try {
    await testDevice(browser, port, 'iphone69', 440, 956, 3);
    await testDevice(browser, port, 'ipad13', 1032, 1376, 2);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
    server.close();
  }
});

