// Rail Rush: Sky Runner — Pure Simulation, Physics, Onboarding & Economy Engine

export const RUNNERS = [
  { id: 'volt', name: 'Volt', cost: 0, primary: '#22F2FF', secondary: '#FFD166', suit: '#19224A', visor: '#7BF8FF', tagline: 'Starter Sky Sprinter' },
  { id: 'nova', name: 'Nova', cost: 350, primary: '#FF4FD8', secondary: '#FFF07C', suit: '#2A1449', visor: '#FF9BF0', tagline: 'Neon Sunset Ace' },
  { id: 'ember', name: 'Ember', cost: 700, primary: '#FF6B35', secondary: '#FFE169', suit: '#3A1520', visor: '#FFB870', tagline: 'Solar Flare Striker' },
  { id: 'drift', name: 'Drift', cost: 1200, primary: '#3BFF9C', secondary: '#22F2FF', suit: '#11333B', visor: '#9EFFD0', tagline: 'Cyber Mint Phantom' },
  { id: 'zenith', name: 'Zenith', cost: 2000, primary: '#B388FF', secondary: '#FFE87A', suit: '#1E1448', visor: '#FFFFFF', tagline: 'Apex Rail Legend' },
];

export const HOVERBOARDS = [
  { id: 'aero', name: 'Aero Gold', cost: 0, primary: '#FFB703', accent: '#22F2FF', glow: 'rgba(255,183,3,0.75)' },
  { id: 'neon', name: 'Neon Prism', cost: 450, primary: '#FF4FD8', accent: '#22F2FF', glow: 'rgba(255,79,216,0.85)' },
  { id: 'magma', name: 'Magma Core', cost: 900, primary: '#FF5A2E', accent: '#FFE169', glow: 'rgba(255,90,46,0.85)' },
  { id: 'ghost', name: 'Phantom X', cost: 1600, primary: '#9D7BFF', accent: '#7BF8FF', glow: 'rgba(157,123,255,0.85)' },
];

export const DAILY_REWARDS = [
  { day: 1, coins: 75, shields: 0, label: '75 Coins' },
  { day: 2, coins: 120, shields: 0, label: '120 Coins' },
  { day: 3, coins: 150, shields: 1, label: '150 Coins + Shield' },
  { day: 4, coins: 200, shields: 0, label: '200 Coins' },
  { day: 5, coins: 250, shields: 2, label: '250 Coins + 2 Shields' },
  { day: 6, coins: 350, shields: 0, label: '350 Coins' },
  { day: 7, coins: 600, shields: 3, label: '600 Coins + 3 Shields' },
];

export const ECONOMY = {
  STARTER_COINS: 150,
  STARTER_SHIELDS: 2,
  STARTER_MAGNETS: 1,
  STARTER_JETS: 1,
  REVIVE_COST: 80,
  SHIELD_COST: 60,
  MAGNET_COST: 70,
  JET_COST: 100,
  MAX_REVIVES_PER_RUN: 1,
};

export const TUTORIAL_STEPS = [
  { id: 'switch', cue: 'Swipe Left or Right to Switch', dir: 'horizontal' },
  { id: 'jump', cue: 'Swipe Up to Jump', dir: 'up' },
  { id: 'roll', cue: 'Swipe Down to Roll', dir: 'down' },
];

export function createDefaultSave() {
  return {
    coins: ECONOMY.STARTER_COINS,
    bestScore: 0,
    bestDistance: 0,
    totalRuns: 0,
    tutorialSeen: false,
    adsRemoved: false,
    ownedProducts: [],
    unlockedRunners: ['volt'],
    selectedRunner: 'volt',
    unlockedBoards: ['aero'],
    selectedBoard: 'aero',
    stock: {
      shield: ECONOMY.STARTER_SHIELDS,
      magnet: ECONOMY.STARTER_MAGNETS,
      jet: ECONOMY.STARTER_JETS,
    },
    dailyStreak: 0,
    lastDailyClaimDate: null,
    soundMuted: false,
    hapticsEnabled: true,
    reduceMotion: false,
  };
}

export function getTodayKey(now = new Date()) {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function canClaimDaily(save, todayKey = getTodayKey()) {
  return save.lastDailyClaimDate !== todayKey;
}

export function claimDailyReward(save, todayKey = getTodayKey()) {
  if (!canClaimDaily(save, todayKey)) return null;
  const nextIdx = save.dailyStreak % DAILY_REWARDS.length;
  const reward = DAILY_REWARDS[nextIdx];
  save.coins += reward.coins;
  if (reward.shields > 0) save.stock.shield += reward.shields;
  save.dailyStreak += 1;
  save.lastDailyClaimDate = todayKey;
  return reward;
}

export function purchaseRunner(save, runnerId) {
  const r = RUNNERS.find((x) => x.id === runnerId);
  if (!r) return { ok: false, reason: 'not_found' };
  if (save.unlockedRunners.includes(runnerId)) {
    save.selectedRunner = runnerId;
    return { ok: true, equipped: true };
  }
  if (save.coins < r.cost) return { ok: false, reason: 'insufficient_coins', needed: r.cost - save.coins };
  save.coins -= r.cost;
  save.unlockedRunners.push(runnerId);
  save.selectedRunner = runnerId;
  return { ok: true, unlocked: true, runner: r };
}

export function purchaseBoard(save, boardId) {
  const b = HOVERBOARDS.find((x) => x.id === boardId);
  if (!b) return { ok: false, reason: 'not_found' };
  if (save.unlockedBoards.includes(boardId)) {
    save.selectedBoard = boardId;
    return { ok: true, equipped: true };
  }
  if (save.coins < b.cost) return { ok: false, reason: 'insufficient_coins', needed: b.cost - save.coins };
  save.coins -= b.cost;
  save.unlockedBoards.push(boardId);
  save.selectedBoard = boardId;
  return { ok: true, unlocked: true, board: b };
}

// Seeded PRNG (mulberry32) so tests & simulations are 100% reproducible
export function createRng(seed = 1337) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export class RailRushEngine {
  constructor(save, options = {}) {
    this.save = save;
    this.rng = createRng(options.seed ?? Math.floor(Math.random() * 1e9));
    this.events = [];
    this.resetRun();
  }

  emit(type, payload = {}) {
    this.events.push({ type, ...payload });
  }

  drainEvents() {
    const out = this.events;
    this.events = [];
    return out;
  }

  resetRun() {
    this.phase = 'running'; // 'running' | 'paused' | 'revive' | 'gameover'
    this.time = 0;
    this.distance = 0;
    this.score = 0;
    this.runCoins = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.nearMisses = 0;
    this.revivesUsed = 0;
    this.doubledCoins = false;

    // Speed & difficulty curve
    this.tutorialActive = !this.save.tutorialSeen;
    this.tutorialStep = 0; // 0=switch, 1=jump, 2=roll
    this.tutorialStepTime = 0;
    this.baseSpeed = this.tutorialActive ? 19 : 25;
    this.maxSpeed = 54;
    this.speed = this.baseSpeed;

    // Player physics
    this.lane = 1; // 0=left, 1=center, 2=right
    this.laneX = 1; // interpolated 0..2
    this.jumpY = 0;
    this.jumpVy = 0;
    this.rollTimer = 0;
    this.edgeBounce = 0;
    this.edgeBounceDir = 0;
    this.invincibleTimer = 0;
    this.stumbleFlash = 0;

    // Power-ups & Fever
    this.feverCharge = 0; // 0..100
    this.feverTimer = 0;  // 8s when active
    this.magnetTimer = 0;
    this.shieldTimer = 0;
    this.jetTimer = 0;
    this.multiplierTimer = 0;

    // World entities
    this.obstacles = [];
    this.coins = [];
    this.pickups = [];
    this.nextSpawnZ = 34;
    this.entityId = 1;
    this.trackCurve = 0;
    this.trackCurveTarget = 0;
    this.curveTimer = 4;

    if (this.tutorialActive) {
      this._spawnTutorialStage(0);
    } else {
      // Gentle welcoming opening coin line
      this._spawnCoinLine(1, 18, 6, 3.2, 0.55);
      this.nextSpawnZ = 44;
    }
  }

  getScoreMultiplier() {
    let m = 1 + Math.floor(this.distance / 300);
    m = Math.min(m, 6);
    if (this.multiplierTimer > 0) m *= 2;
    if (this.feverTimer > 0) m *= 2;
    return m;
  }

  getCurrentTutorialStep() {
    if (!this.tutorialActive) return null;
    return TUTORIAL_STEPS[this.tutorialStep] || null;
  }

  // --- Player Inputs ---
  swipeLeft() {
    if (this.phase !== 'running') return false;
    if (this.lane === 0) {
      this.edgeBounce = 0.24;
      this.edgeBounceDir = -1;
      this.emit('invalid_edge', { dir: -1 });
      return false;
    }
    this.lane -= 1;
    this.emit('swipe', { dir: -1, lane: this.lane });
    this._onTutorialAction('switch');
    this._checkNearMissOnSwitch();
    return true;
  }

  swipeRight() {
    if (this.phase !== 'running') return false;
    if (this.lane === 2) {
      this.edgeBounce = 0.24;
      this.edgeBounceDir = 1;
      this.emit('invalid_edge', { dir: 1 });
      return false;
    }
    this.lane += 1;
    this.emit('swipe', { dir: 1, lane: this.lane });
    this._onTutorialAction('switch');
    this._checkNearMissOnSwitch();
    return true;
  }

  swipeUp() {
    if (this.phase !== 'running') return false;
    if (this.jetTimer > 0) return false;
    if (this.jumpY > 0.08) return false; // already airborne
    this.rollTimer = 0;
    this.jumpVy = 15.6;
    this.emit('jump', { lane: this.lane });
    this._onTutorialAction('jump');
    return true;
  }

  swipeDown() {
    if (this.phase !== 'running') return false;
    if (this.jetTimer > 0) return false;
    if (this.jumpY > 0.08) {
      // Fast-fall slam!
      this.jumpVy = -29;
      this.rollTimer = 0.55;
      this.emit('slam', { lane: this.lane });
    } else {
      this.rollTimer = 0.65;
      this.emit('roll', { lane: this.lane });
    }
    this._onTutorialAction('roll');
    return true;
  }

  activatePowerup(kind) {
    if (this.phase !== 'running') return { ok: false, reason: 'not_running' };
    const costs = {
      shield: ECONOMY.SHIELD_COST,
      magnet: ECONOMY.MAGNET_COST,
      jet: ECONOMY.JET_COST,
    };
    const cost = costs[kind];
    if (!cost) return { ok: false, reason: 'invalid' };

    if ((this.save.stock[kind] || 0) > 0) {
      this.save.stock[kind] -= 1;
    } else if (this.save.coins >= cost) {
      this.save.coins -= cost;
    } else {
      this.emit('need_coins', { kind, cost });
      return { ok: false, reason: 'insufficient_coins', cost };
    }

    this._applyPowerupEffect(kind);
    return { ok: true, kind };
  }

  _applyPowerupEffect(kind) {
    if (kind === 'shield') {
      this.shieldTimer = Math.max(this.shieldTimer, 12);
    } else if (kind === 'magnet') {
      this.magnetTimer = Math.max(this.magnetTimer, 9);
    } else if (kind === 'jet') {
      this.jetTimer = Math.max(this.jetTimer, 6.5);
      this.jumpY = 3.2;
      this.jumpVy = 0;
      this._spawnAerialCoinTrail(16, 12);
    } else if (kind === 'multiplier') {
      this.multiplierTimer = Math.max(this.multiplierTimer, 10);
    }
    this.emit('powerup', { kind });
  }

  revive(method = 'ad') {
    if (this.phase !== 'revive') return { ok: false, reason: 'not_in_revive' };
    if (this.revivesUsed >= ECONOMY.MAX_REVIVES_PER_RUN) return { ok: false, reason: 'cap_reached' };

    if (method === 'coins') {
      if (this.save.coins < ECONOMY.REVIVE_COST) {
        return { ok: false, reason: 'insufficient_coins' };
      }
      this.save.coins -= ECONOMY.REVIVE_COST;
    }

    this.revivesUsed += 1;
    this.phase = 'running';
    this.invincibleTimer = 2.6;
    this.shieldTimer = Math.max(this.shieldTimer, 4.0);
    // Clear nearby obstacles cleanly so revive feels heroic & fair
    this.obstacles = this.obstacles.filter((o) => o.z > 32 || o.z < -4);
    this.emit('revived', { method });
    return { ok: true, method };
  }

  declineRevive() {
    if (this.phase !== 'revive') return;
    this._finalizeGameOver();
  }

  doubleRunCoins() {
    if (this.phase !== 'gameover' || this.doubledCoins) return 0;
    this.doubledCoins = true;
    const bonus = Math.max(25, this.runCoins);
    this.save.coins += bonus;
    this.runCoins += bonus;
    this.emit('coins_doubled', { bonus });
    return bonus;
  }

  _finalizeGameOver() {
    this.phase = 'gameover';
    // Run completion bonus faucet
    const distBonus = this.distance >= 200 ? 25 : (this.distance >= 80 ? 10 : 0);
    const totalEarned = this.runCoins + distBonus;
    this.save.coins += totalEarned;
    this.save.totalRuns += 1;
    const finalScore = Math.floor(this.score);
    const isNewBest = finalScore > this.save.bestScore;
    if (isNewBest) this.save.bestScore = finalScore;
    if (Math.floor(this.distance) > this.save.bestDistance) {
      this.save.bestDistance = Math.floor(this.distance);
    }
    this.emit('gameover', {
      score: finalScore,
      distance: Math.floor(this.distance),
      runCoins: this.runCoins,
      distBonus,
      totalEarned,
      isNewBest,
    });
  }

  _onTutorialAction(actionId) {
    if (!this.tutorialActive) return;
    const cur = TUTORIAL_STEPS[this.tutorialStep];
    if (!cur || cur.id !== actionId) return;
    this.tutorialStep += 1;
    this.tutorialStepTime = 0;
    this.emit('tutorial_step', { completed: actionId, nextStep: this.tutorialStep });
    if (this.tutorialStep >= TUTORIAL_STEPS.length) {
      this.tutorialActive = false;
      this.save.tutorialSeen = true;
      this.invincibleTimer = Math.max(this.invincibleTimer, 2.2);
      this.obstacles = this.obstacles.filter((o) => o.z > 42);
      this.emit('tutorial_complete', {});
      this.nextSpawnZ = Math.max(this.nextSpawnZ, 50);
    } else {
      this._spawnTutorialStage(this.tutorialStep);
    }
  }

  _spawnTutorialStage(stepIdx) {
    // Clear far clutter and lay down a clear coin-guided teaching pattern
    this.obstacles = this.obstacles.filter((o) => o.z < 12);
    if (stepIdx === 0) {
      // Guide lane switch with a curving coin line to lane 2
      this._spawnCoinLine(1, 14, 3, 3.0, 0.55);
      this._spawnCoinLine(2, 24, 5, 3.0, 0.55);
      this.nextSpawnZ = 56;
    } else if (stepIdx === 1) {
      // Guide jump with a low barrier + coin arc over it
      const lane = this.lane;
      this.obstacles.push({ id: this.entityId++, type: 'low', lane, z: 34, len: 1.8, nearMissed: false });
      this._spawnCoinArc(lane, 29, 5, 2.5);
      this.nextSpawnZ = 60;
    } else if (stepIdx === 2) {
      // Guide roll with an overhead arch + low coin line
      const lane = this.lane;
      this.obstacles.push({ id: this.entityId++, type: 'high', lane, z: 34, len: 2.2, nearMissed: false });
      this._spawnCoinLine(lane, 28, 5, 2.6, 0.35);
      this.nextSpawnZ = 60;
    }
  }

  _spawnCoinLine(lane, startZ, count, spacing = 3.0, y = 0.55) {
    for (let i = 0; i < count; i++) {
      this.coins.push({
        id: this.entityId++,
        lane,
        x: lane,
        y,
        z: startZ + i * spacing,
        collected: false,
      });
    }
  }

  _spawnCoinArc(lane, startZ, count, spacing = 2.4) {
    for (let i = 0; i < count; i++) {
      const t = i / Math.max(1, count - 1);
      const y = 0.55 + Math.sin(t * Math.PI) * 1.9;
      this.coins.push({
        id: this.entityId++,
        lane,
        x: lane,
        y,
        z: startZ + i * spacing,
        collected: false,
      });
    }
  }

  _spawnAerialCoinTrail(startZ, count) {
    const lane = Math.floor(this.rng() * 3);
    for (let i = 0; i < count; i++) {
      this.coins.push({
        id: this.entityId++,
        lane,
        x: lane,
        y: 3.1,
        z: startZ + i * 3.4,
        collected: false,
      });
    }
  }

  _spawnWave(zStart) {
    // Always guarantee at least 1 clear or jumpable/rollable lane!
    const r = this.rng();
    const diff = Math.min(1, this.distance / 2200);
    const openLane = Math.floor(this.rng() * 3);

    if (r < 0.32) {
      // Two sky-trams leaving openLane clear, plus coin line in openLane
      for (let l = 0; l < 3; l++) {
        if (l === openLane) continue;
        this.obstacles.push({ id: this.entityId++, type: 'train', lane: l, z: zStart, len: 10.5, nearMissed: false });
      }
      this._spawnCoinLine(openLane, zStart - 3, 4, 3.2, 0.55);
      return zStart + 26 - diff * 5;
    }

    if (r < 0.58) {
      // Hurdle row: low barriers across 2 or 3 lanes with coin arc in one lane
      const arcLane = Math.floor(this.rng() * 3);
      for (let l = 0; l < 3; l++) {
        if (l === openLane && this.rng() < 0.45) continue;
        this.obstacles.push({ id: this.entityId++, type: 'low', lane: l, z: zStart, len: 1.8, nearMissed: false });
      }
      this._spawnCoinArc(arcLane, zStart - 5, 4, 2.6);
      return zStart + 21 - diff * 4;
    }

    if (r < 0.80) {
      // Overhead sky-arch + staggered train
      this.obstacles.push({ id: this.entityId++, type: 'high', lane: openLane, z: zStart, len: 2.2, nearMissed: false });
      this._spawnCoinLine(openLane, zStart - 4, 4, 2.8, 0.38);
      const sideLane = (openLane + 1) % 3;
      this.obstacles.push({ id: this.entityId++, type: 'train', lane: sideLane, z: zStart + 4, len: 9.5, nearMissed: false });
      return zStart + 24 - diff * 4;
    }

    // Slalom pattern: train in lane 0, low in lane 1, high in lane 2
    const types = ['train', 'low', 'high'];
    const shift = Math.floor(this.rng() * 3);
    for (let l = 0; l < 3; l++) {
      const t = types[(l + shift) % 3];
      this.obstacles.push({
        id: this.entityId++,
        type: t,
        lane: l,
        z: zStart + (t === 'train' ? 2 : 0),
        len: t === 'train' ? 9.5 : 2.0,
        nearMissed: false,
      });
    }
    const coinLane = (1 + shift) % 3;
    this._spawnCoinArc(coinLane, zStart - 5, 4, 2.5);

    // Occasional power-up pickup (~22% chance per slalom/wave)
    if (this.rng() < 0.38) {
      const kinds = ['magnet', 'shield', 'jet', 'multiplier'];
      const kind = kinds[Math.floor(this.rng() * kinds.length)];
      this.pickups.push({
        id: this.entityId++,
        kind,
        lane: openLane,
        y: 0.9,
        z: zStart + 13,
        collected: false,
      });
    }
    return zStart + 26 - diff * 5;
  }

  _checkNearMissOnSwitch() {
    for (const o of this.obstacles) {
      if (o.nearMissed) continue;
      if (o.z > 0.5 && o.z < 5.5 && Math.abs(o.lane - this.lane) === 1) {
        o.nearMissed = true;
        this.nearMisses += 1;
        this.combo += 1;
        this.comboTimer = 3.2;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        const pts = 35 * this.getScoreMultiplier();
        this.score += pts;
        this._addFever(12);
        this.emit('near_miss', { pts, combo: this.combo, lane: this.lane });
      }
    }
  }

  _addFever(amount) {
    if (this.feverTimer > 0) return;
    this.feverCharge = Math.min(100, this.feverCharge + amount);
    if (this.feverCharge >= 100) {
      this.feverCharge = 0;
      this.feverTimer = 8.0;
      this.emit('fever_start', { duration: 8.0 });
    }
  }

  step(rawDt) {
    if (this.phase !== 'running') return;
    const dt = Math.min(0.05, Math.max(0.001, rawDt));
    this.time += dt;

    // Gentle curve sway for visual dynamism
    this.curveTimer -= dt;
    if (this.curveTimer <= 0) {
      this.curveTimer = 4.5 + this.rng() * 4;
      this.trackCurveTarget = (this.rng() - 0.5) * 0.85;
    }
    this.trackCurve += (this.trackCurveTarget - this.trackCurve) * Math.min(1, dt * 1.1);

    // Speed progression
    if (this.tutorialActive) {
      this.speed = 19;
      this.tutorialStepTime += dt;
      // Keep tutorial obstacles looping gently if player hasn't done the action yet
      if (this.tutorialStepTime > 4.2 && this.obstacles.length === 0 && this.tutorialStep > 0) {
        this.tutorialStepTime = 0;
        this._spawnTutorialStage(this.tutorialStep);
      }
    } else {
      const targetSpeed = Math.min(this.maxSpeed, 25 + this.distance * 0.0115);
      const boost = this.jetTimer > 0 ? 14 : (this.feverTimer > 0 ? 7 : 0);
      this.speed += ((targetSpeed + boost) - this.speed) * Math.min(1, dt * 3.5);
    }

    const dz = this.speed * dt;
    this.distance += dz;
    this.score += dz * 1.8 * this.getScoreMultiplier();

    // Timers
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);
    if (this.edgeBounce > 0) this.edgeBounce = Math.max(0, this.edgeBounce - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.stumbleFlash > 0) this.stumbleFlash = Math.max(0, this.stumbleFlash - dt);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.multiplierTimer > 0) this.multiplierTimer = Math.max(0, this.multiplierTimer - dt);

    if (this.jetTimer > 0) {
      this.jetTimer = Math.max(0, this.jetTimer - dt);
      this.jumpY += (3.1 - this.jumpY) * Math.min(1, dt * 8);
      this.jumpVy = 0;
      if (this.jetTimer === 0) {
        // Safe descent invincibility
        this.invincibleTimer = Math.max(this.invincibleTimer, 1.4);
      }
    } else {
      // Jump & gravity
      if (this.jumpY > 0 || this.jumpVy !== 0) {
        this.jumpY += this.jumpVy * dt;
        const grav = this.jumpVy < 0 ? 52 : 38;
        this.jumpVy -= grav * dt;
        if (this.jumpY <= 0) {
          this.jumpY = 0;
          this.jumpVy = 0;
          this.emit('land', { lane: this.lane });
        }
      }
    }

    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) this.combo = 0;
    }

    // Spring-interpolated lane position
    this.laneX += (this.lane - this.laneX) * Math.min(1, dt * 18);

    // Move & spawn world
    this.nextSpawnZ -= dz;
    if (!this.tutorialActive && this.nextSpawnZ <= 95) {
      this.nextSpawnZ = this._spawnWave(Math.max(95, this.nextSpawnZ));
    }

    const magnetActive = this.magnetTimer > 0 || this.feverTimer > 0;

    // Update coins
    for (const c of this.coins) {
      c.z -= dz;
      if (c.collected) continue;
      if (magnetActive && c.z > -1 && c.z < 18) {
        c.x += (this.laneX - c.x) * Math.min(1, dt * 13);
        c.y += ((this.jumpY + 0.6) - c.y) * Math.min(1, dt * 11);
      }
      const dx = Math.abs(c.x - this.laneX);
      const dy = Math.abs(c.y - (this.jumpY + (this.rollTimer > 0 ? 0.35 : 0.7)));
      if (c.z > -1.3 && c.z < 1.8 && dx < 0.58 && dy < 1.05) {
        c.collected = true;
        const mult = this.multiplierTimer > 0 ? 2 : 1;
        this.runCoins += mult;
        this.combo += 1;
        this.comboTimer = 2.6;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.score += 10 * this.getScoreMultiplier();
        this._addFever(3.5);
        this.emit('coin', { x: c.x, y: c.y, combo: this.combo, count: mult });
      }
    }
    this.coins = this.coins.filter((c) => !c.collected && c.z > -6);

    // Update power-up pickups
    for (const p of this.pickups) {
      p.z -= dz;
      if (p.collected) continue;
      const dx = Math.abs(p.lane - this.laneX);
      if (p.z > -1.4 && p.z < 1.9 && dx < 0.62) {
        p.collected = true;
        this._applyPowerupEffect(p.kind);
      }
    }
    this.pickups = this.pickups.filter((p) => !p.collected && p.z > -6);

    // Update obstacles & collision checks (forgiving hitboxes)
    for (const o of this.obstacles) {
      o.z -= dz;
      if (o.smashed) continue;

      const zFront = o.z;
      const zBack = o.z + o.len;
      // Player sits around z = 0..1.1; forgiving overlap window
      const zHit = zFront < 1.05 && zBack > -0.35;
      const xHit = Math.abs(o.lane - this.laneX) < 0.42;

      if (zHit && xHit) {
        // Check clearance
        if (this.jetTimer > 0) continue;
        if (o.type === 'low' && (this.jumpY > 0.45 || this.jumpVy > 8)) continue;
        if (o.type === 'high' && this.rollTimer > 0) continue;

        // Fever overdrive smashes obstacles for bonus points!
        if (this.feverTimer > 0) {
          o.smashed = true;
          this.score += 50 * this.getScoreMultiplier();
          this.emit('smash', { lane: o.lane, type: o.type });
          continue;
        }

        // Post-revive or post-shield invincibility
        if (this.invincibleTimer > 0) {
          o.smashed = true;
          continue;
        }

        // During interactive tutorial, never kill a brand-new player — give a gentle stumble bounce & remind cue
        if (this.tutorialActive) {
          o.smashed = true;
          this.stumbleFlash = 0.45;
          this.emit('tutorial_stumble', { step: this.tutorialStep });
          continue;
        }

        // Hoverboard Shield absorbs 1 crash cleanly!
        if (this.shieldTimer > 0) {
          this.shieldTimer = 0;
          this.invincibleTimer = 1.6;
          o.smashed = true;
          this.obstacles = this.obstacles.filter((x) => x.z > 16 || x.z < -2);
          this.emit('shield_break', { lane: o.lane });
          continue;
        }

        // Crash -> Offer Revive if under cap, else Game Over
        this.emit('crash', { lane: o.lane, type: o.type });
        if (this.revivesUsed < ECONOMY.MAX_REVIVES_PER_RUN) {
          this.phase = 'revive';
          this.emit('offer_revive', {
            score: Math.floor(this.score),
            distance: Math.floor(this.distance),
            reviveCost: ECONOMY.REVIVE_COST,
          });
        } else {
          this._finalizeGameOver();
        }
        return;
      }
    }
    this.obstacles = this.obstacles.filter((o) => !o.smashed && o.z + o.len > -8);
  }
}
