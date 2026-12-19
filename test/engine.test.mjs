import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RailRushEngine,
  createDefaultSave,
  canClaimDaily,
  claimDailyReward,
  purchaseRunner,
  purchaseBoard,
  SPEED_CURVE,
  DEATH_TIMING,
  COSMIC_SECTORS,
  SECTOR_DISTANCE,
  getBaseSpeedForDistance,
  ECONOMY,
  DAILY_REWARDS,
} from '../src/engine.js';

test('Build 2 starting speed is ~32% slower than Build 1 and ramps smoothly across 0m -> 3000m+', () => {
  assert.equal(SPEED_CURVE.START, 17.0);
  assert.equal(getBaseSpeedForDistance(0), 17.0);
  assert.equal(getBaseSpeedForDistance(500), 23.0);
  assert.equal(getBaseSpeedForDistance(1500), 31.0);
  assert.equal(getBaseSpeedForDistance(3000), 39.0);
  assert.ok(getBaseSpeedForDistance(6000) <= SPEED_CURVE.MAX);
  // Monotonic gentle acceleration (no abrupt spikes)
  let prev = getBaseSpeedForDistance(0);
  for (let d = 50; d <= 5000; d += 50) {
    const cur = getBaseSpeedForDistance(d);
    assert.ok(cur >= prev && cur - prev < 1.0, `smooth ramp at ${d}m: ${prev} -> ${cur}`);
    prev = cur;
  }
});

test('Zero train/planet lane blockers exist; full-lane blockers are 3D spaceships', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 77 });
  for (let i = 0; i < 60; i++) eng.step(0.1);
  assert.ok(eng.obstacles.length > 0);
  assert.equal(eng.obstacles.some((o) => o.type === 'train'), false);
  assert.ok(eng.obstacles.some((o) => o.type === 'ship'));
});

test('§9 once-ever first-play cue: one tiny cue, dismissed on first swipe, never shown again', () => {
  const save = createDefaultSave();
  const eng = new RailRushEngine(save, { seed: 42 });
  assert.equal(eng.tutorialActive, true);
  assert.equal(eng.getCurrentTutorialStep().cue, 'Swipe to steer, jump & roll');
  assert.equal(save.firstCueSeen, true, 'cue flagged as shown immediately');

  // Abandoned first run (no swipe) -> next run shows NO cue
  const engAbandoned = new RailRushEngine(save, { seed: 43 });
  assert.equal(engAbandoned.tutorialActive, false);
  assert.equal(engAbandoned.getCurrentTutorialStep(), null);

  // First swipe of any kind dismisses the cue
  const save2 = createDefaultSave();
  const eng2 = new RailRushEngine(save2, { seed: 44 });
  assert.equal(eng2.swipeRight(), true);
  assert.equal(eng2.tutorialActive, false);
  assert.equal(eng2.getCurrentTutorialStep(), null);
  assert.equal(save2.tutorialSeen, true);
  assert.ok(eng2.rings.length > 0, 'Orbital Slingshot Ring available after first swipe');
  const eng3 = new RailRushEngine(save2, { seed: 45 });
  assert.equal(eng3.tutorialActive, false, 'Run 2+ shows zero tip');
});

test('§14 economy: starting 30 coins + 1 shield, 4 pickups = 1 wallet coin, capped run payout', () => {
  const save = createDefaultSave();
  assert.equal(save.coins, 30);
  assert.deepEqual(save.stock, { shield: 1, magnet: 0, jet: 0 });
  assert.ok(save.coins < ECONOMY.REVIVE_COST, 'new player cannot afford a revive');
  assert.equal(ECONOMY.REVIVE_COST, 120);
  assert.equal(ECONOMY.SHIELD_COST, 60);
  assert.equal(ECONOMY.MAGNET_COST, 75);
  assert.equal(ECONOMY.JET_COST, 100);
  assert.deepEqual(DAILY_REWARDS.map((d) => d.coins), [15, 20, 25, 30, 40, 50, 60]);

  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 5 });
  eng.obstacles = [];
  eng.rings = [];
  eng.coins = [];
  for (let i = 0; i < 9; i++) {
    eng.coins.push({ id: 500 + i, lane: 1, x: 1, y: 0.55, z: 0.2, collected: false });
    eng.step(0.001);
  }
  assert.equal(eng.coinPickups, 9);
  assert.equal(eng.runCoins, 2, '9 pickups -> 2 wallet coins');

  // Run payout capped at 38
  eng.runCoins = 500;
  eng.distance = 2500;
  eng.declineRevive.call(eng);
  eng.phase = 'revive';
  eng.declineRevive();
  assert.equal(eng.phase, 'gameover');
  assert.ok(eng.runWalletPayout <= 38 && eng.runWalletPayout >= 35, 'cap 35-40');
  assert.equal(save.coins, 30 + eng.runWalletPayout);

  // Rewarded free power-up grants without spending coins
  eng.phase = 'running';
  const before = save.coins;
  assert.equal(eng.grantRewardedPowerup('magnet').ok, true);
  assert.ok(eng.magnetTimer > 0);
  assert.equal(save.coins, before);
});

test('§14 IAP packs: 350 / 1,300 / 3,800 coins, Starter Pack 500 + Remove Ads', async () => {
  const src = await import('node:fs').then((fs) => fs.readFileSync(new URL('../src/iap.js', import.meta.url), 'utf8'));
  assert.match(src, /coins_small[\s\S]*?grant: \{ coins: 350 \}/);
  assert.match(src, /coins_medium[\s\S]*?grant: \{ coins: 1300 \}/);
  assert.match(src, /coins_large[\s\S]*?grant: \{ coins: 3800 \}/);
  assert.match(src, /starter_pack[\s\S]*?grant: \{ removeAds: true, coins: 500, boardId: 'neon' \}/);
  for (const id of ['starter_pack', 'remove_ads', 'coins_small', 'coins_medium', 'coins_large']) {
    assert.ok(src.includes('com.riverdevelopment.railrush.' + id), id);
  }
});

test('Signature Mechanic #1: Orbital Slingshot Ring triggers surge, bonus & shatters planets', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 9 });
  eng.obstacles = [
    { id: 100, type: 'ship', variant: 'cruiser', lane: 1, z: 3.5, len: 7.2, nearMissed: false },
  ];
  eng.rings = [
    { id: 101, lane: 1, y: 1.65, z: 0.7, triggered: false },
  ];
  eng.jumpY = 1.6; // leaping through the ring!
  const scoreBefore = eng.score;
  eng.step(0.05);
  assert.ok(eng.slingshotTimer > 2.0, 'slingshot surge active');
  assert.ok(eng.score > scoreBefore + 140, 'slingshot +150 bonus awarded');
  // Advance into planet: Slingshot Surge smashes it for shatter points instead of crashing!
  for (let i = 0; i < 6; i++) eng.step(0.05);
  assert.equal(eng.phase, 'running');
  assert.equal(eng.obstacles.some((o) => o.id === 100), false, 'planet smashed during Slingshot Surge');
});

test('Signature Mechanic #2: Cosmic Warp Sectors transition cleanly every 500m', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 12 });
  assert.equal(eng.sectorIndex, 0);
  assert.equal(COSMIC_SECTORS[eng.sectorIndex].name, 'SOLAR RIM');

  eng.distance = SECTOR_DISTANCE + 5;
  eng.step(0.05);
  assert.equal(eng.sectorIndex, 1);
  assert.equal(eng.sectorNumber, 2);
  const evs = eng.drainEvents();
  assert.ok(evs.some((e) => e.type === 'sector_warp' && e.name === 'EMERALD NEBULA'));

  eng.distance = SECTOR_DISTANCE * 2 + 5;
  eng.step(0.05);
  assert.equal(eng.sectorIndex, 2);
  assert.equal(COSMIC_SECTORS[eng.sectorIndex].name, 'RINGED GIANT');
});

test('Clean 3-phase death animation: 120ms hitstop -> 0.5s pullback -> revive/gameover', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  save.coins = 200;
  const eng = new RailRushEngine(save, { seed: 3 });
  eng.obstacles = [{ id: 1, type: 'ship', variant: 'interceptor', lane: 1, z: 0.6, len: 7.2, nearMissed: false }];
  eng.step(0.05);
  assert.equal(eng.phase, 'dying');
  const impactEvs = eng.drainEvents();
  assert.ok(impactEvs.some((e) => e.type === 'crash_impact'));

  // During 120ms hitstop, timeScale is ~0.12x and modal has not popped yet
  eng.step(0.08);
  assert.equal(eng.phase, 'dying');
  assert.equal(eng.timeScale, 0.12);

  // Advance past 0.62s total death transition -> cleanly enters revive phase
  for (let i = 0; i < 12; i++) eng.step(0.06);
  assert.equal(eng.phase, 'revive');
  assert.ok(eng.cameraPullback > 0.9);

  // Revive works cleanly
  const res = eng.revive('coins');
  assert.equal(res.ok, true);
  assert.equal(eng.phase, 'running');
  assert.equal(eng.cameraPullback, 0);
  assert.equal(save.coins, 200 - ECONOMY.REVIVE_COST);
});

test('Daily rewards & Garage unlocks work cleanly', () => {
  const save = createDefaultSave();
  assert.equal(canClaimDaily(save), true);
  const d1 = claimDailyReward(save);
  assert.equal(d1.day, 1);
  assert.equal(save.coins, 45);
  assert.equal(canClaimDaily(save), false);

  save.coins = 2000;
  const r = purchaseRunner(save, 'alien');
  assert.equal(r.ok, true);
  assert.equal(save.selectedRunner, 'alien');
  const b = purchaseBoard(save, 'neon');
  assert.equal(b.ok, true);
  assert.equal(save.selectedBoard, 'neon');
});

// ---- Build 6: §15 Zero Mid-Run Upsell + ~700ms Revive/Game Over lockout (source-level guards) ----
import { readFileSync as rrRead } from 'node:fs';
const rrGame = rrRead(new URL('../src/game.js', import.meta.url), 'utf8');
const rrHtml = rrRead(new URL('../src/index.html', import.meta.url), 'utf8');

test('Build 6 §15: unaffordable booster tap opens quiet shortfall sheet, never an ad or the Shop', () => {
  const start = rrGame.indexOf("document.querySelectorAll('.pwr-btn').forEach((btn) => {");
  const end = rrGame.indexOf("btn-shortfall-close'");
  const handler = rrGame.slice(start, end);
  assert.ok(start > 0 && end > start);
  assert.ok(!handler.includes('showRewardedAd'), 'booster tap must not launch a rewarded ad');
  assert.ok(!handler.includes('openShop'), 'booster tap must not jump to the Shop');
  assert.ok(handler.includes('openShortfallSheet(kind)'));
  assert.ok(handler.includes('shortfallDeclinedThisRun') && handler.includes('wiggleBooster(btn)'), 'declined-this-run -> wiggle only');
  assert.ok(rrHtml.includes('id="modal-shortfall"') && rrHtml.includes('id="btn-shortfall-ad"') && rrHtml.includes('id="btn-shortfall-close"'));
  assert.ok(/showRewardedAd\(\)/.test(rrGame.slice(end, rrGame.indexOf('OVERLAY_INPUT_LOCKOUT_MS'))), 'rewarded ad only from explicit Watch Ad button');
  assert.ok(rrGame.includes('shortfallDeclinedThisRun = false; // §15'), 'declined flag resets every new run');
  assert.ok(!rrGame.includes(": 'AD');"), "booster badges never show an AD upsell tag");
});

test('Build 6 §15: unaffordable power-up leaves coins/stock untouched and reports insufficient_coins', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  save.coins = 30;
  save.stock = { shield: 0, magnet: 0, jet: 0 };
  const eng = new RailRushEngine(save, { seed: 9 });
  for (const k of ['shield', 'magnet', 'jet']) {
    const res = eng.activatePowerup(k);
    assert.equal(res.ok, false);
    assert.equal(res.reason, 'insufficient_coins');
  }
  assert.equal(save.coins, 30);
  assert.deepEqual(save.stock, { shield: 0, magnet: 0, jet: 0 });
});

test('Build 6: Revive / Game Over overlays arm a >= 700ms input lockout on every button', () => {
  const m = rrGame.match(/const OVERLAY_INPUT_LOCKOUT_MS = (\d+);/);
  assert.ok(m && Number(m[1]) >= 700, 'lockout >= 700ms');
  assert.ok(rrGame.includes("armOverlayLockout(modalRevive, 'revive')"));
  assert.ok(rrGame.includes("armOverlayLockout(modalGameover, 'gameover')"));
  for (const id of ['btn-revive-ad', 'btn-revive-coins', 'btn-revive-shop', 'btn-revive-skip']) {
    const i = rrGame.indexOf(`getElementById('${id}').addEventListener('click'`);
    assert.ok(rrGame.slice(i, i + 160).includes('reviveInputLocked()'), `${id} guarded by lockout`);
  }
  for (const id of ['btn-double-coins', 'btn-restart', 'btn-go-garage', 'btn-go-shop', 'btn-go-home']) {
    const i = rrGame.indexOf(`getElementById('${id}').addEventListener('click'`);
    assert.ok(rrGame.slice(i, i + 160).includes('gameoverInputLocked()'), `${id} guarded by lockout`);
  }
});
