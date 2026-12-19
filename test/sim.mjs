// Automated 50-run playable simulation for Space Runner: Warp Rush (Build 5)
import { RailRushEngine, createDefaultSave, getBaseSpeedForDistance, SPEED_CURVE } from '../src/engine.js';

function verifySpeedCurve() {
  let prev = getBaseSpeedForDistance(0);
  for (let d = 50; d <= 3500; d += 50) {
    const cur = getBaseSpeedForDistance(d);
    if (!Number.isFinite(cur) || cur < prev || cur - prev > 1.0 || cur > SPEED_CURVE.MAX) {
      throw new Error(`Speed curve spike/invalid at ${d}m: ${prev} -> ${cur}`);
    }
    prev = cur;
  }
  return `0m=${getBaseSpeedForDistance(0)} -> 500m=${getBaseSpeedForDistance(500)} -> 1500m=${getBaseSpeedForDistance(1500)} -> 3000m=${getBaseSpeedForDistance(3000)} -> max=${SPEED_CURVE.MAX}`;
}

function runSim(runs = 50, targetSec = 40) {
  const curveSummary = verifySpeedCurve();
  let completed = 0;
  let totalCoins = 0;
  let minWallet = Infinity;
  let maxWallet = 0;
  let totalPickups = 0;
  let totalDist = 0;
  let maxDist = 0;
  let totalSlingshots = 0;
  let maxSector = 1;
  let feverCount = 0;
  let nanErrors = 0;

  for (let r = 0; r < runs; r++) {
    const save = createDefaultSave();
    save.tutorialSeen = true;
    const eng = new RailRushEngine(save, { seed: 4000 + r * 41 });
    const dt = 0.05;
    let steps = 0;
    while (eng.phase === 'running' && steps * dt < targetSec) {
      const lookAhead = Math.max(14, eng.speed * 0.65);
      const ahead = eng.obstacles.filter((o) => o.z + o.len > -0.4 && o.z < lookAhead);
      const danger = ahead.filter((o) => o.lane === eng.lane).sort((a, b) => a.z - b.z)[0];
      const ringAhead = eng.rings.find((rg) => !rg.triggered && rg.lane === eng.lane && rg.z > 0.5 && rg.z < eng.speed * 0.22);

      if (danger) {
        if (danger.type === 'low') {
          if (danger.z < eng.speed * 0.26 && eng.jumpY < 0.05) eng.swipeUp();
        } else if (danger.type === 'high') {
          if (danger.z < eng.speed * 0.32 && eng.rollTimer <= 0) eng.swipeDown();
        } else {
          const laneClearDist = (l) => {
            const obs = ahead.filter((o) => o.lane === l && o.z + o.len > -0.4);
            if (!obs.length) return 999;
            if (obs.some((o) => o.type === 'ship' && o.z < 12)) return -100 + Math.min(...obs.map((o) => o.z));
            return 500 + Math.min(...obs.map((o) => o.z));
          };
          const bestLane = [0, 1, 2].sort((a, b) => laneClearDist(b) - laneClearDist(a))[0];
          if (bestLane < eng.lane) eng.swipeLeft();
          else if (bestLane > eng.lane) eng.swipeRight();
        }
      } else if (ringAhead && eng.jumpY < 0.05) {
        eng.swipeUp();
      }
      eng.step(dt);
      if (!Number.isFinite(eng.score) || !Number.isFinite(eng.distance) || !Number.isFinite(eng.speed) || !Number.isFinite(eng.laneX)) {
        nanErrors++;
      }
      for (const ev of eng.drainEvents()) {
        if (ev.type === 'fever_start') feverCount++;
        if (ev.type === 'slingshot') totalSlingshots++;
      }
      maxSector = Math.max(maxSector, eng.sectorNumber);
      steps++;
    }
    if (eng.phase === 'running') completed++;
    if (eng.phase === 'running' || eng.phase === 'dying') { eng.phase = 'revive'; eng.declineRevive(); }
    else if (eng.phase === 'revive') eng.declineRevive();
    const wallet = eng.runWalletPayout;
    totalCoins += wallet;
    totalPickups += eng.coinPickups;
    minWallet = Math.min(minWallet, wallet);
    maxWallet = Math.max(maxWallet, wallet);
    totalDist += eng.distance;
    if (eng.distance > maxDist) maxDist = eng.distance;
  }

  console.log(`[sim] Speed curve OK: ${curveSummary}`);
  console.log(`[sim] ${runs} cosmic runs @ ${targetSec}s: ${completed}/${runs} survived (${Math.round((completed / runs) * 100)}%), avg dist ${Math.round(totalDist / runs)}m, max dist ${Math.round(maxDist)}m, avg wallet coins/run ${(totalCoins / runs).toFixed(1)} (min ${minWallet}, max ${maxWallet}), avg pickups ${Math.round(totalPickups / runs)}, slingshots=${totalSlingshots}, fevers=${feverCount}, maxSector=${maxSector}, nanErrors=${nanErrors}`);
  if (maxWallet > 40 || totalCoins / runs > 25) {
    console.error('[sim] FAIL: §14 run wallet payout too high');
    process.exit(1);
  }
  if (nanErrors > 0 || completed < runs * 0.78) {
    console.error('[sim] FAIL: nanErrors or survival rate below threshold');
    process.exit(1);
  }
}

runSim();
