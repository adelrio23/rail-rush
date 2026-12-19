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

test('First-run onboarding walks through 3 swipe cues and marks tutorialSeen', () => {
  const save = createDefaultSave();
  const eng = new RailRushEngine(save, { seed: 42 });
  assert.equal(eng.tutorialActive, true);
  assert.equal(eng.getCurrentTutorialStep().dir, 'horizontal');

  assert.equal(eng.swipeRight(), true);
  assert.equal(eng.tutorialStep, 1);
  assert.equal(eng.getCurrentTutorialStep().dir, 'up');

  assert.equal(eng.swipeUp(), true);
  assert.equal(eng.tutorialStep, 2);
  assert.equal(eng.getCurrentTutorialStep().dir, 'down');

  assert.equal(eng.swipeDown(), true);
  assert.equal(eng.tutorialActive, false);
  assert.equal(save.tutorialSeen, true);
  assert.ok(eng.rings.length > 0, 'Orbital Slingshot Ring spawns right after tutorial');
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
  save.coins = 100;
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
  assert.equal(save.coins, 100 - ECONOMY.REVIVE_COST);
});

test('Daily rewards & Garage unlocks work cleanly', () => {
  const save = createDefaultSave();
  assert.equal(canClaimDaily(save), true);
  const d1 = claimDailyReward(save);
  assert.equal(d1.day, 1);
  assert.equal(save.coins, 225);
  assert.equal(canClaimDaily(save), false);

  save.coins = 2000;
  const r = purchaseRunner(save, 'alien');
  assert.equal(r.ok, true);
  assert.equal(save.selectedRunner, 'alien');
  const b = purchaseBoard(save, 'neon');
  assert.equal(b.ok, true);
  assert.equal(save.selectedBoard, 'neon');
});
