// Automated playable simulation for Rail Rush: Sky Runner (Build 2 — Cosmic Star-Bridge)
import { RailRushEngine, createDefaultSave } from '../src/engine.js';

function runSim(runs = 30, targetSec = 35) {
  let completed = 0;
  let totalCoins = 0;
  let totalDist = 0;
  let totalSlingshots = 0;
  let maxSector = 1;
  let feverCount = 0;

  for (let r = 0; r < runs; r++) {
    const save = createDefaultSave();
    save.tutorialSeen = true;
    const eng = new RailRushEngine(save, { seed: 2000 + r * 37 });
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
            if (obs.some((o) => o.type === 'planet' && o.z < 12)) return -100 + Math.min(...obs.map((o) => o.z));
            return 500 + Math.min(...obs.map((o) => o.z)); // low/high are jumpable/rollable!
          };
          const bestLane = [0, 1, 2].sort((a, b) => laneClearDist(b) - laneClearDist(a))[0];
          if (bestLane < eng.lane) eng.swipeLeft();
          else if (bestLane > eng.lane) eng.swipeRight();
        }
      } else if (ringAhead && eng.jumpY < 0.05) {
        eng.swipeUp();
      }
      eng.step(dt);
      for (const ev of eng.drainEvents()) {
        if (ev.type === 'fever_start') feverCount++;
        if (ev.type === 'slingshot') totalSlingshots++;
      }
      maxSector = Math.max(maxSector, eng.sectorNumber);
      steps++;
    }
    if (eng.phase === 'running') completed++;
    totalCoins += eng.runCoins;
    totalDist += eng.distance;
  }

  console.log(`[sim] ${runs} cosmic runs @ ${targetSec}s: ${completed}/${runs} survived (${Math.round((completed / runs) * 100)}%), avg dist ${Math.round(totalDist / runs)}m, avg coins ${Math.round(totalCoins / runs)}, slingshots=${totalSlingshots}, fevers=${feverCount}, maxSector=${maxSector}`);
  if (completed < runs * 0.8) {
    console.error('[sim] FAIL: survival rate too low (<80%)');
    process.exit(1);
  }
}

runSim();
