import assert from 'node:assert/strict';
import {
  RUNNERS,
  HOVERBOARDS,
  ECONOMY,
  createDefaultSave,
  canClaimDaily,
  claimDailyReward,
  purchaseRunner,
  purchaseBoard,
  RailRushEngine,
} from '../src/engine.js';
import {
  AD_POLICY,
  canShowInterstitial,
  recordRunCompleted,
  resetInterstitialCooldown,
} from '../src/ads.js';
import { IAP_CATALOG } from '../src/iap.js';

let passed = 0;
function test(name, fn) {
  fn();
  passed += 1;
  console.log('  PASS:', name);
}

console.log('Running Rail Rush unit tests...');

test('Lane switching & invalid edge bounce clamping', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 42 });
  assert.equal(eng.lane, 1);
  assert.equal(eng.swipeLeft(), true);
  assert.equal(eng.lane, 0);
  // Edge bounce when already in lane 0
  assert.equal(eng.swipeLeft(), false);
  assert.equal(eng.lane, 0);
  const evs = eng.drainEvents();
  assert.ok(evs.some((e) => e.type === 'invalid_edge' && e.dir === -1));
  assert.equal(eng.swipeRight(), true);
  assert.equal(eng.swipeRight(), true);
  assert.equal(eng.lane, 2);
  assert.equal(eng.swipeRight(), false);
});

test('Jump, variable gravity, and mid-air fast-fall slam', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 7 });
  assert.equal(eng.swipeUp(), true);
  eng.step(0.05);
  assert.ok(eng.jumpY > 0.4, 'should be airborne after jump');
  // Mid-air swipeDown slams downward and triggers roll
  assert.equal(eng.swipeDown(), true);
  assert.ok(eng.jumpVy < -20, 'fast-fall velocity applied');
  assert.ok(eng.rollTimer > 0.4, 'roll timer armed');
  for (let i = 0; i < 12; i++) eng.step(0.03);
  assert.equal(eng.jumpY, 0, 'landed cleanly');
});

test('Interactive 3-step onboarding completes and persists tutorialSeen', () => {
  const save = createDefaultSave();
  assert.equal(save.tutorialSeen, false);
  const eng = new RailRushEngine(save, { seed: 99 });
  assert.equal(eng.tutorialActive, true);
  assert.equal(eng.getCurrentTutorialStep().id, 'switch');
  eng.swipeRight();
  assert.equal(eng.getCurrentTutorialStep().id, 'jump');
  eng.swipeUp();
  assert.equal(eng.getCurrentTutorialStep().id, 'roll');
  eng.swipeDown();
  assert.equal(eng.tutorialActive, false);
  assert.equal(save.tutorialSeen, true);
});

test('Hitbox fairness: jump clears low barrier, roll clears high arch, shield absorbs train', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 101 });
  eng.obstacles = [{ id: 1, type: 'low', lane: 1, z: 0.9, len: 1.8, nearMissed: false }];
  eng.swipeUp();
  for (let i = 0; i < 6; i++) eng.step(0.03);
  assert.equal(eng.phase, 'running', 'jumping clears low hurdle');

  eng.jumpY = 0; eng.jumpVy = 0;
  eng.obstacles = [{ id: 2, type: 'high', lane: 1, z: 0.9, len: 2.0, nearMissed: false }];
  eng.swipeDown();
  for (let i = 0; i < 5; i++) eng.step(0.03);
  assert.equal(eng.phase, 'running', 'rolling clears high arch');

  // Shield absorbs train crash
  eng.obstacles = [{ id: 3, type: 'train', lane: 1, z: 0.8, len: 8.0, nearMissed: false }];
  eng.activatePowerup('shield');
  eng.step(0.03);
  assert.equal(eng.phase, 'running', 'shield saves player from train');
  assert.equal(eng.shieldTimer, 0, 'shield consumed');
  assert.ok(eng.invincibleTimer > 1.0, 'post-shield invincibility granted');
});

test('Fever Mode activates at 100 charge and smashes obstacles for bonus score', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 12 });
  eng._addFever(100);
  assert.ok(eng.feverTimer > 7.5, 'Fever lasts 8s');
  const scoreBefore = eng.score;
  eng.obstacles = [{ id: 9, type: 'train', lane: 1, z: 0.7, len: 8, nearMissed: false }];
  eng.step(0.03);
  assert.equal(eng.phase, 'running');
  assert.ok(eng.score > scoreBefore + 50, 'smashing obstacle awards bonus');
});

test('Revive cap (1 per run) & coin/ad revive + 2x coins on summary', () => {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  save.coins = 100;
  const eng = new RailRushEngine(save, { seed: 55 });
  eng.obstacles = [{ id: 1, type: 'train', lane: 1, z: 0.6, len: 8, nearMissed: false }];
  eng.step(0.03);
  assert.equal(eng.phase, 'revive');
  const r1 = eng.revive('coins');
  assert.equal(r1.ok, true);
  assert.equal(save.coins, 20);
  assert.equal(eng.phase, 'running');

  // Second crash skips revive and goes straight to gameover
  eng.invincibleTimer = 0;
  eng.shieldTimer = 0;
  eng.obstacles = [{ id: 2, type: 'train', lane: 1, z: 0.6, len: 8, nearMissed: false }];
  eng.step(0.03);
  assert.equal(eng.phase, 'gameover');
  const coinsBeforeDouble = save.coins;
  const bonus = eng.doubleRunCoins();
  assert.ok(bonus >= 25);
  assert.equal(save.coins, coinsBeforeDouble + bonus);
  assert.equal(eng.doubleRunCoins(), 0, 'cannot double twice');
});

test('Garage skins/boards unlocks & Daily 7-day rewards', () => {
  const save = createDefaultSave();
  assert.equal(RUNNERS.length, 5);
  assert.equal(HOVERBOARDS.length, 4);
  assert.equal(purchaseRunner(save, 'nova').ok, false); // needs 350
  save.coins = 1000;
  assert.equal(purchaseRunner(save, 'nova').ok, true);
  assert.equal(save.selectedRunner, 'nova');
  assert.equal(purchaseBoard(save, 'neon').ok, true);
  assert.equal(save.selectedBoard, 'neon');

  assert.equal(canClaimDaily(save, '2026-12-18'), true);
  const d1 = claimDailyReward(save, '2026-12-18');
  assert.equal(d1.coins, 75);
  assert.equal(canClaimDaily(save, '2026-12-18'), false);
  const d2 = claimDailyReward(save, '2026-12-19');
  assert.equal(d2.coins, 120);
});

test('StoreKit 2 IAP catalog IDs & <= 55-char descriptions', () => {
  assert.equal(IAP_CATALOG.length, 5);
  for (const p of IAP_CATALOG) {
    assert.ok(p.id.startsWith('com.riverdevelopment.railrush.'), 'namespaced id: ' + p.id);
    assert.ok(p.description.length <= 55, `description too long (${p.description.length}): ${p.id}`);
  }
});

test('AdMob pacing: ad-free onboarding, 3-run & 45s cooldown, rewarded reset, Remove Ads', () => {
  const st = { sessionStartMs: 0, completedRuns: 0, runsSinceLastInterstitial: 0, lastInterstitialMs: 0 };
  // Run 1 & 2 blocked by onboarding
  recordRunCompleted(st);
  assert.equal(canShowInterstitial(st, 100000, false), false);
  recordRunCompleted(st);
  assert.equal(canShowInterstitial(st, 100000, false), false);
  // Run 3 before 75s blocked
  recordRunCompleted(st);
  assert.equal(canShowInterstitial(st, 60000, false), false);
  // Run 3 after 75s allowed!
  assert.equal(canShowInterstitial(st, 80000, false), true);
  // Remove Ads permanently blocks interstitial
  assert.equal(canShowInterstitial(st, 80000, true), false);
  // Rewarded ad resets cooldown & run counter
  resetInterstitialCooldown(st, 80000);
  assert.equal(canShowInterstitial(st, 100000, false), false);
  recordRunCompleted(st); recordRunCompleted(st); recordRunCompleted(st);
  assert.equal(canShowInterstitial(st, 110000, false), false, '< 45s since reset');
  assert.equal(canShowInterstitial(st, 126000, false), true, '>= 45s and 3 runs');
});

console.log(`All ${passed} unit tests PASSED.`);
