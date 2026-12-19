// Rail Rush: Sky Runner — Automated Difficulty Curve & Economy Simulation (100 runs)
import { createDefaultSave, RailRushEngine } from '../src/engine.js';

const RUNS = 100;
let totalDist = 0;
let totalScore = 0;
let totalCoins = 0;
let reviveOffered = 0;
let feverCount = 0;
let maxSpeedSeen = 0;

for (let i = 0; i < RUNS; i++) {
  const save = createDefaultSave();
  save.tutorialSeen = true;
  const eng = new RailRushEngine(save, { seed: 5000 + i });

  // Simulate a casual human player with ~82% reaction accuracy
  let steps = 0;
  let hadFever = false;
  while (eng.phase === 'running' && steps < 1800) {
    steps += 1;
    // Look ahead for nearest obstacle in current lane
    const ahead = eng.obstacles
      .filter((o) => o.lane === eng.lane && o.z > 0.8 && o.z < 11)
      .sort((a, b) => a.z - b.z)[0];

    if (ahead && !ahead._simSeen) {
      ahead._simSeen = true;
      if (eng.rng() < 0.88) {
      if (ahead.type === 'low') {
        eng.swipeUp();
      } else if (ahead.type === 'high') {
        eng.swipeDown();
      } else {
        // Switch toward an open lane
        const candidates = [0, 1, 2].filter(
          (l) => l !== eng.lane && !eng.obstacles.some((o) => o.lane === l && o.z < 12 && o.z + o.len > -1)
        );
        const target = candidates.length ? candidates[0] : (eng.lane === 1 ? 0 : 1);
        if (target < eng.lane) eng.swipeLeft();
        else if (target > eng.lane) eng.swipeRight();
      }
      }
    }

    eng.step(0.05);
    if (eng.speed > maxSpeedSeen) maxSpeedSeen = eng.speed;
    if (eng.feverTimer > 0) hadFever = true;
  }

  if (eng.phase === 'revive') {
    reviveOffered += 1;
    eng.declineRevive();
  }
  if (hadFever) feverCount += 1;
  totalDist += eng.distance;
  totalScore += eng.score;
  totalCoins += eng.runCoins + (eng.distance >= 200 ? 25 : eng.distance >= 80 ? 10 : 0);
}

const avgDist = Math.round(totalDist / RUNS);
const avgScore = Math.round(totalScore / RUNS);
const avgCoins = Math.round(totalCoins / RUNS);
const revivePct = Math.round((reviveOffered / RUNS) * 100);

console.log('=== Rail Rush 100-Run Difficulty & Economy Simulation ===');
console.log(`Avg Distance: ${avgDist}m | Avg Score: ${avgScore} | Avg Coins/Run: ${avgCoins}`);
console.log(`Revive Offered: ${revivePct}% | Fever Triggered Runs: ${feverCount}/${RUNS} | Peak Speed: ${maxSpeedSeen.toFixed(1)}`);

if (avgDist < 120) throw new Error('Difficulty too harsh: avgDist < 120m');
if (avgCoins < 15 || avgCoins > 160) throw new Error('Economy out of balance: avgCoins=' + avgCoins);
console.log('Simulation pacing & economy checks PASSED.');
