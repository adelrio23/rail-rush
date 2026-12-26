// Rail Rush: Sky Runner (Build 2) — Cosmic Star-Bridge Simulation, Physics, Slingshot Rings, Warp Sectors & Economy Engine

export const RUNNERS = [
  { id: 'astronaut', name: 'Astronaut', rarity: 'STARTER', cost: 0, primary: '#F4F8FF', secondary: '#22F2FF', visor: '#102A5C', suit: '#E6EEFA', jet: '#22F2FF', tagline: 'Orbital EVA Explorer' },
  { id: 'alien', name: 'Alien', rarity: 'RARE', cost: 400, primary: '#44FF9A', secondary: '#9B4DFF', visor: '#0A1828', suit: '#2B1458', jet: '#3BFF9C', tagline: 'Nebula Bio-Tech Scout' },
  { id: 'droid', name: 'Cyber Droid', rarity: 'RARE', cost: 900, primary: '#B8D4F0', secondary: '#00E5FF', visor: '#FF3B7A', suit: '#24344D', jet: '#00E5FF', tagline: 'Chrome Optic Android' },
  { id: 'captain', name: 'Star Captain', rarity: 'EPIC', cost: 1800, primary: '#FF4566', secondary: '#FFD13B', visor: '#7BF8FF', suit: '#251052', jet: '#FF5A2E', tagline: 'Fleet Ion Commander' },
  { id: 'gold', name: 'Gold Suit', rarity: 'LEGENDARY', cost: 3000, primary: '#FFD644', secondary: '#FFF6C4', visor: '#1A1038', suit: '#E89B10', jet: '#FFE47A', tagline: 'Solar Prestige Legend' },
];

export const HOVERBOARDS = [
  { id: 'aero', name: 'Aero Gold', cost: 0, primary: '#FFB703', accent: '#22F2FF', glow: 'rgba(255,183,3,0.75)' },
  { id: 'neon', name: 'Neon Prism', cost: 750, primary: '#FF4FD8', accent: '#22F2FF', glow: 'rgba(255,79,216,0.85)' },
  { id: 'magma', name: 'Magma Core', cost: 1600, primary: '#FF5A2E', accent: '#FFE169', glow: 'rgba(255,90,46,0.85)' },
  { id: 'ghost', name: 'Phantom X', cost: 3000, primary: '#9D7BFF', accent: '#7BF8FF', glow: 'rgba(157,123,255,0.85)' },
];

export const DAILY_REWARDS = [
  { day: 1, coins: 10, shields: 0, label: '10 Coins' },
  { day: 2, coins: 15, shields: 0, label: '15 Coins' },
  { day: 3, coins: 20, shields: 0, label: '20 Coins' },
  { day: 4, coins: 25, shields: 0, label: '25 Coins' },
  { day: 5, coins: 30, shields: 0, label: '30 Coins' },
  { day: 6, coins: 35, shields: 0, label: '35 Coins' },
  { day: 7, coins: 40, shields: 0, label: '40 Coins' },
];

// 4 distinct Cosmic Warp Sectors (transitions smoothly every 500m)
export const COSMIC_SECTORS = [
  {
    id: 'solar_rim',
    name: 'SOLAR RIM',
    skyTop: [8, 4, 30],
    skyMid: [38, 12, 82],
    skyLow: [168, 36, 110],
    skyHorizon: [255, 168, 92],
    nebulaA: 'rgba(255, 92, 168, 0.28)',
    nebulaB: 'rgba(255, 196, 86, 0.22)',
    railGlow: '#22F2FF',
    tieGlow: 'rgba(86, 224, 255, 0.45)',
    pylonGlow: 'rgba(255, 112, 198, 0.58)',
    hasRingedHorizon: false,
  },
  {
    id: 'emerald_nebula',
    name: 'EMERALD NEBULA',
    skyTop: [4, 18, 32],
    skyMid: [9, 54, 72],
    skyLow: [16, 128, 118],
    skyHorizon: [96, 255, 196],
    nebulaA: 'rgba(59, 255, 156, 0.28)',
    nebulaB: 'rgba(34, 242, 255, 0.22)',
    railGlow: '#3BFF9C',
    tieGlow: 'rgba(59, 255, 156, 0.45)',
    pylonGlow: 'rgba(34, 242, 255, 0.58)',
    hasRingedHorizon: false,
  },
  {
    id: 'ringed_giant',
    name: 'RINGED GIANT',
    skyTop: [10, 6, 38],
    skyMid: [44, 18, 106],
    skyLow: [112, 34, 168],
    skyHorizon: [216, 118, 255],
    nebulaA: 'rgba(182, 104, 255, 0.30)',
    nebulaB: 'rgba(255, 79, 216, 0.24)',
    railGlow: '#FF66E0',
    tieGlow: 'rgba(218, 130, 255, 0.46)',
    pylonGlow: 'rgba(130, 225, 255, 0.58)',
    hasRingedHorizon: true,
  },
  {
    id: 'aurora_core',
    name: 'AURORA CORE',
    skyTop: [6, 14, 44],
    skyMid: [22, 48, 128],
    skyLow: [148, 52, 168],
    skyHorizon: [255, 224, 128],
    nebulaA: 'rgba(72, 224, 255, 0.30)',
    nebulaB: 'rgba(255, 218, 102, 0.26)',
    railGlow: '#FFE169',
    tieGlow: 'rgba(160, 246, 255, 0.52)',
    pylonGlow: 'rgba(255, 214, 102, 0.65)',
    hasRingedHorizon: false,
  },
];

export const SECTOR_DISTANCE = 500;

export const SPEED_CURVE = {
  TUTORIAL: 13.5,
  START: 17.0, // ~32% slower than Build 1's 25.0 for crisp planetary readability
  MAX: 44.0,
};

export const DEATH_TIMING = {
  HITSTOP_SEC: 0.12,     // 120ms slow-mo impact hitstop (~0.12x timeScale)
  TRANSITION_SEC: 0.50,  // 0.5s eased shatter + camera pull-back into Revive/Summary
  TOTAL_SEC: 0.62,
};

export function getBaseSpeedForDistance(distance) {
  const d = Math.max(0, distance);
  if (d <= 500) {
    // 0m -> 500m: 17.0 -> 23.0
    return SPEED_CURVE.START + (d / 500) * 6.0;
  }
  if (d <= 1500) {
    // 500m -> 1500m: 23.0 -> 31.0
    return 23.0 + ((d - 500) / 1000) * 8.0;
  }
  if (d <= 3000) {
    // 1500m -> 3000m: 31.0 -> 39.0
    return 31.0 + ((d - 1500) / 1500) * 8.0;
  }
  // 3000m+: gentle asymptotic climb capped at 44.0
  return Math.min(SPEED_CURVE.MAX, 39.0 + ((d - 3000) / 2000) * 5.0);
}

export function getSectorIndexForDistance(distance) {
  return Math.floor(Math.max(0, distance) / SECTOR_DISTANCE) % COSMIC_SECTORS.length;
}

export const ECONOMY = {
  STARTER_COINS: 15,
  STARTER_SHIELDS: 1,
  STARTER_MAGNETS: 0,
  STARTER_JETS: 0,
  REVIVE_COST: 130,
  SHIELD_COST: 80,
  MAGNET_COST: 90,
  JET_COST: 100,
  PICKUPS_PER_WALLET_COIN: 14, // v1.0.1: 1 wallet coin per 14 pickups (was 12)
  DIST_BONUS_EXTRA_EVERY_M: 1500, // v1.0.1: past 200m, +1 distance coin per extra 1500m, no ceiling
  // v1.0.1: hard per-run wallet cap (was 18) removed.
  MAX_REVIVES_PER_RUN: 1,
};

// §9: ONE tiny once-ever first-play cue (never sequential tips).
export const TUTORIAL_STEPS = [
  { id: 'first', cue: 'Swipe to steer, jump & roll', dir: 'horizontal' },
];

export function createDefaultSave() {
  return {
    coins: ECONOMY.STARTER_COINS,
    bestScore: 0,
    bestDistance: 0,
    totalRuns: 0,
    tutorialSeen: false,
    firstCueSeen: false,
    adsRemoved: false,
    ownedProducts: [],
    unlockedRunners: ['astronaut'],
    selectedRunner: 'astronaut',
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

export function createRng(seed = 1337) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const SHIP_CLASSES = ['cruiser', 'freighter', 'interceptor'];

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
    this.phase = 'running'; // 'running' | 'paused' | 'dying' | 'revive' | 'gameover'
    this.time = 0;
    this.distance = 0;
    this.score = 0;
    this.runCoins = 0;
    this.coinPickups = 0;
    this.runWalletPayout = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.maxCombo = 0;
    this.nearMisses = 0;
    this.slingshotsHit = 0;
    this.revivesUsed = 0;
    this.doubledCoins = false;

    // Cosmic Warp Sector tracking (transitions every 500m)
    this.sectorIndex = 0;
    this.sectorNumber = 1;
    this.sectorBlend = 1; // 0..1 smooth cross-fade
    this.prevSectorIndex = 0;

    // Death hitstop & smooth shatter sequence
    this.deathTimer = 0;
    this.timeScale = 1;
    this.cameraPullback = 0;

    // Speed & difficulty curve (Build 2: ~32% slower start, smooth readable ramp)
    this.tutorialActive = !this.save.tutorialSeen && !this.save.firstCueSeen;
    if (this.tutorialActive) this.save.firstCueSeen = true; // shown once ever, even if the run is abandoned
    this.tutorialStep = 0;
    this.tutorialStepTime = 0;
    this.baseSpeed = this.tutorialActive ? SPEED_CURVE.TUTORIAL : SPEED_CURVE.START;
    this.maxSpeed = SPEED_CURVE.MAX;
    this.speed = this.baseSpeed;

    // Player physics
    this.lane = 1;
    this.laneX = 1;
    this.jumpY = 0;
    this.jumpVy = 0;
    this.rollTimer = 0;
    this.edgeBounce = 0;
    this.edgeBounceDir = 0;
    this.invincibleTimer = 0;
    this.stumbleFlash = 0;

    // Power-ups, Slingshot Surge & Fever
    this.feverCharge = 0;
    this.feverTimer = 0;
    this.slingshotTimer = 0;
    this.magnetTimer = 0;
    this.shieldTimer = 0;
    this.jetTimer = 0;
    this.multiplierTimer = 0;

    // World entities
    this.obstacles = [];
    this.coins = [];
    this.pickups = [];
    this.rings = []; // Signature Orbital Slingshot Rings
    this.nextSpawnZ = 38;
    this.entityId = 1;
    this.trackCurve = 0;
    this.trackCurveTarget = 0;
    this.curveTimer = 4.5;

    {
      // Welcoming opening Star-Coin line + signature Orbital Slingshot Ring visible within first 5 seconds!
      this._spawnCoinArc(1, 22, 4, 3.0);
      this.rings.push({ id: this.entityId++, lane: 1, y: 1.65, z: 36, triggered: false });
      this.nextSpawnZ = 56;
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

  getCurrentSector() {
    return COSMIC_SECTORS[this.sectorIndex];
  }

  // --- Player Inputs (<16ms swipe response) ---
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
    if (this.jumpY > 0.08) return false;
    this.rollTimer = 0;
    this.jumpVy = 15.8;
    this.emit('jump', { lane: this.lane });
    this._onTutorialAction('jump');
    return true;
  }

  swipeDown() {
    if (this.phase !== 'running') return false;
    if (this.jetTimer > 0) return false;
    if (this.jumpY > 0.08) {
      this.jumpVy = -29;
      this.rollTimer = 0.58;
      this.emit('slam', { lane: this.lane });
    } else {
      this.rollTimer = 0.68;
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

  // §14: Watch 1 Rewarded Ad -> 1 free power-up use when short on coins.
  grantRewardedPowerup(kind) {
    if (this.phase !== 'running') return { ok: false, reason: 'not_running' };
    if (!['shield', 'magnet', 'jet'].includes(kind)) return { ok: false, reason: 'invalid' };
    this._applyPowerupEffect(kind);
    return { ok: true, kind, rewarded: true };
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
    this.deathTimer = 0;
    this.timeScale = 1;
    this.cameraPullback = 0;
    this.invincibleTimer = 2.6;
    this.shieldTimer = Math.max(this.shieldTimer, 4.0);
    this.obstacles = this.obstacles.filter((o) => o.z > 34 || o.z < -4);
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
    const bonus = this.runWalletPayout;
    this.save.coins += bonus;
    this.runWalletPayout += bonus;
    this.emit('coins_doubled', { bonus });
    return bonus;
  }

  _finalizeGameOver() {
    this.phase = 'gameover';
    // v1.0.1: distance bonus keeps growing slowly past 200m (+1 per extra 1500m); no run cap.
    const distBonus = (this.distance >= 200 ? 2 : (this.distance >= 80 ? 1 : 0))
      + Math.floor(Math.max(0, this.distance - 200) / ECONOMY.DIST_BONUS_EXTRA_EVERY_M);
    const totalEarned = this.runCoins + distBonus;
    this.runWalletPayout = totalEarned;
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
    this.tutorialStep = 1;
    this.tutorialActive = false;
    this.save.tutorialSeen = true;
    this.save.firstCueSeen = true;
    this.emit('tutorial_step', { completed: actionId, nextStep: 1 });
    {
      this.invincibleTimer = Math.max(this.invincibleTimer, 2.2);
      this.obstacles = this.obstacles.filter((o) => o.z > 42);
      // Spawn an immediate Orbital Slingshot Ring right after onboarding so players experience the twist!
      this.rings.push({ id: this.entityId++, lane: this.lane, y: 1.65, z: 34, triggered: false });
      this.nextSpawnZ = Math.max(this.nextSpawnZ, 52);
    }
  }

  _spawnTutorialStage(stepIdx) {
    this.obstacles = this.obstacles.filter((o) => o.z < 12);
    if (stepIdx === 0) {
      this._spawnCoinLine(1, 14, 3, 3.0, 0.55);
      this._spawnCoinLine(2, 24, 5, 3.0, 0.55);
      this.nextSpawnZ = 58;
    } else if (stepIdx === 1) {
      const lane = this.lane;
      this.obstacles.push({ id: this.entityId++, type: 'low', lane, z: 32, len: 1.8, nearMissed: false });
      this._spawnCoinArc(lane, 27, 4, 2.6);
      this.nextSpawnZ = 60;
    } else if (stepIdx === 2) {
      const lane = this.lane;
      this.obstacles.push({ id: this.entityId++, type: 'high', lane, z: 32, len: 2.2, nearMissed: false });
      this._spawnCoinLine(lane, 26, 4, 2.8, 0.35);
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

  _spawnCoinArc(lane, startZ, count, spacing = 2.6) {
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

  _pickShipClass() {
    return SHIP_CLASSES[Math.floor(this.rng() * SHIP_CLASSES.length)];
  }

  _spawnWave(zStart) {
    const r = this.rng();
    const diff = Math.min(1, this.distance / 2400);
    const openLane = Math.floor(this.rng() * 3);

    if (r < 0.32) {
      // Twin Cosmic Planets (Ringed Planet / Cratered Moon / Gas Giant) leaving openLane clear
      for (let l = 0; l < 3; l++) {
        if (l === openLane) continue;
        this.obstacles.push({
          id: this.entityId++,
          type: 'ship',
          variant: this._pickShipClass(),
          lane: l,
          z: zStart,
          len: 7.2,
          nearMissed: false,
        });
      }
      this._spawnCoinLine(openLane, zStart - 3, 2, 3.2, 0.55);
      // Optional Orbital Slingshot Ring ahead of the open lane!
      if (this.rng() < 0.45) {
        this.rings.push({ id: this.entityId++, lane: openLane, y: 1.65, z: zStart + 11, triggered: false });
      }
      return zStart + 28 - diff * 5;
    }

    if (r < 0.58) {
      // Plasma Asteroid Hurdles with jumpable Star-Coin arc + Orbital Ring
      const arcLane = Math.floor(this.rng() * 3);
      for (let l = 0; l < 3; l++) {
        if (l === openLane && this.rng() < 0.45) continue;
        this.obstacles.push({ id: this.entityId++, type: 'low', lane: l, z: zStart, len: 1.8, nearMissed: false });
      }
      this._spawnCoinArc(arcLane, zStart - 5, 2, 2.6);
      if (this.rng() < 0.55) {
        this.rings.push({ id: this.entityId++, lane: arcLane, y: 1.75, z: zStart + 0.5, triggered: false });
      }
      return zStart + 23 - diff * 4;
    }

    if (r < 0.80) {
      // High Orbital Asteroid Gate (roll under) + staggered Ringed Planet
      this.obstacles.push({ id: this.entityId++, type: 'high', lane: openLane, z: zStart, len: 2.2, nearMissed: false });
      this._spawnCoinLine(openLane, zStart - 4, 2, 2.8, 0.38);
      const sideLane = (openLane + 1) % 3;
      this.obstacles.push({
        id: this.entityId++,
        type: 'ship',
        variant: this._pickShipClass(),
        lane: sideLane,
        z: zStart + 4,
        len: 7.2,
        nearMissed: false,
      });
      return zStart + 26 - diff * 4;
    }

    // Cosmic Slalom: Planet + Plasma Hurdle + Orbital Gate across the 3 lanes
    const types = ['ship', 'low', 'high'];
    const shift = Math.floor(this.rng() * 3);
    for (let l = 0; l < 3; l++) {
      const t = types[(l + shift) % 3];
      this.obstacles.push({
        id: this.entityId++,
        type: t,
        variant: t === 'ship' ? this._pickShipClass() : undefined,
        lane: l,
        z: zStart + (t === 'ship' ? 2 : 0),
        len: t === 'ship' ? 7.2 : 2.0,
        nearMissed: false,
      });
    }
    const coinLane = (1 + shift) % 3;
    this._spawnCoinArc(coinLane, zStart - 5, 2, 2.5);

    if (this.rng() < 0.42) {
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
    return zStart + 28 - diff * 5;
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

  _triggerSlingshot(ring) {
    ring.triggered = true;
    this.slingshotsHit += 1;
    this.slingshotTimer = Math.max(this.slingshotTimer, 2.8);
    this.combo += 2;
    this.comboTimer = 3.4;
    if (this.combo > this.maxCombo) this.maxCombo = this.combo;
    const pts = 150 * this.getScoreMultiplier();
    this.score += pts;
    this._addFever(22);
    this.emit('slingshot', { pts, lane: ring.lane, combo: this.combo });
  }

  _beginDeathSequence(obstacle) {
    this.phase = 'dying';
    this.deathTimer = 0;
    this.timeScale = 0.12;
    this.cameraPullback = 0;
    this.emit('crash_impact', {
      lane: obstacle.lane,
      obstacleType: obstacle.type,
      variant: obstacle.variant || null,
    });
  }

  step(rawDt) {
    const dt = Math.min(0.05, Math.max(0.001, rawDt));

    // Clean 3-phase death sequence: 120ms slow-mo hitstop -> 0.5s shatter + pullback -> Revive/Summary
    if (this.phase === 'dying') {
      this.deathTimer += dt;
      if (this.deathTimer < DEATH_TIMING.HITSTOP_SEC) {
        this.timeScale = 0.12;
        this.cameraPullback = (this.deathTimer / DEATH_TIMING.HITSTOP_SEC) * 0.15;
      } else {
        const t = Math.min(1, (this.deathTimer - DEATH_TIMING.HITSTOP_SEC) / DEATH_TIMING.TRANSITION_SEC);
        // Smooth ease-out camera pullback & world deceleration
        const eased = 1 - Math.pow(1 - t, 3);
        this.timeScale = 0.12 * (1 - eased);
        this.cameraPullback = 0.15 + eased * 0.85;
      }

      // Gently advance world at slow-mo timeScale during hitstop
      const slowDz = this.speed * dt * this.timeScale;
      for (const o of this.obstacles) o.z -= slowDz;
      for (const c of this.coins) c.z -= slowDz;
      for (const r of this.rings) r.z -= slowDz;

      if (this.deathTimer >= DEATH_TIMING.TOTAL_SEC) {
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
      }
      return;
    }

    if (this.phase !== 'running') return;
    this.time += dt;

    // Gentle track curve sway
    this.curveTimer -= dt;
    if (this.curveTimer <= 0) {
      this.curveTimer = 4.8 + this.rng() * 4.0;
      this.trackCurveTarget = (this.rng() - 0.5) * 0.8;
    }
    this.trackCurve += (this.trackCurveTarget - this.trackCurve) * Math.min(1, dt * 1.1);

    // Smooth readable speed curve
    if (this.tutorialActive) {
      this.speed = SPEED_CURVE.TUTORIAL;
      this.tutorialStepTime += dt;
    } else {
      const targetSpeed = getBaseSpeedForDistance(this.distance);
      const boost = this.jetTimer > 0 ? 12 : (this.slingshotTimer > 0 ? 11 : (this.feverTimer > 0 ? 6 : 0));
      this.speed += ((targetSpeed + boost) - this.speed) * Math.min(1, dt * 3.2);
    }

    const dz = this.speed * dt;
    this.distance += dz;
    this.score += dz * 1.8 * this.getScoreMultiplier();

    // Cosmic Warp Sector transitions every 500m
    const newSectorNum = Math.floor(this.distance / SECTOR_DISTANCE) + 1;
    if (newSectorNum > this.sectorNumber) {
      this.prevSectorIndex = this.sectorIndex;
      this.sectorNumber = newSectorNum;
      this.sectorIndex = getSectorIndexForDistance(this.distance);
      this.sectorBlend = 0;
      this.emit('sector_warp', {
        sectorNumber: this.sectorNumber,
        sectorIndex: this.sectorIndex,
        name: COSMIC_SECTORS[this.sectorIndex].name,
      });
    }
    if (this.sectorBlend < 1) {
      this.sectorBlend = Math.min(1, this.sectorBlend + dt * 0.65);
    }

    // Timers
    if (this.rollTimer > 0) this.rollTimer = Math.max(0, this.rollTimer - dt);
    if (this.edgeBounce > 0) this.edgeBounce = Math.max(0, this.edgeBounce - dt);
    if (this.invincibleTimer > 0) this.invincibleTimer = Math.max(0, this.invincibleTimer - dt);
    if (this.stumbleFlash > 0) this.stumbleFlash = Math.max(0, this.stumbleFlash - dt);
    if (this.feverTimer > 0) this.feverTimer = Math.max(0, this.feverTimer - dt);
    if (this.slingshotTimer > 0) this.slingshotTimer = Math.max(0, this.slingshotTimer - dt);
    if (this.magnetTimer > 0) this.magnetTimer = Math.max(0, this.magnetTimer - dt);
    if (this.shieldTimer > 0) this.shieldTimer = Math.max(0, this.shieldTimer - dt);
    if (this.multiplierTimer > 0) this.multiplierTimer = Math.max(0, this.multiplierTimer - dt);

    if (this.jetTimer > 0) {
      this.jetTimer = Math.max(0, this.jetTimer - dt);
      this.jumpY += (3.1 - this.jumpY) * Math.min(1, dt * 8);
      this.jumpVy = 0;
      if (this.jetTimer === 0) {
        this.invincibleTimer = Math.max(this.invincibleTimer, 1.4);
      }
    } else if (this.jumpY > 0 || this.jumpVy !== 0) {
      this.jumpY += this.jumpVy * dt;
      const grav = this.jumpVy < 0 ? 52 : 36;
      this.jumpVy -= grav * dt;
      if (this.jumpY <= 0) {
        this.jumpY = 0;
        this.jumpVy = 0;
        this.emit('land', { lane: this.lane });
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

    const magnetActive = this.magnetTimer > 0 || this.feverTimer > 0 || this.slingshotTimer > 0;

    // Update Star-Coins
    for (const c of this.coins) {
      c.z -= dz;
      if (c.collected) continue;
      if (magnetActive && c.z > -1 && c.z < 18) {
        c.x += (this.laneX - c.x) * Math.min(1, dt * 13);
        c.y += ((this.jumpY + 0.6) - c.y) * Math.min(1, dt * 11);
      }
      const dx = Math.abs(c.x - this.laneX);
      const dy = Math.abs(c.y - (this.jumpY + (this.rollTimer > 0 ? 0.35 : 0.7)));
      if (c.z > -1.3 && c.z < 1.8 && dx < 0.6 && dy < 1.08) {
        c.collected = true;
        const mult = this.multiplierTimer > 0 ? 2 : 1;
        this.coinPickups += mult;
        this.runCoins = Math.floor(this.coinPickups / ECONOMY.PICKUPS_PER_WALLET_COIN);
        this.combo += 1;
        this.comboTimer = 2.6;
        if (this.combo > this.maxCombo) this.maxCombo = this.combo;
        this.score += 10 * this.getScoreMultiplier();
        this._addFever(3.5);
        this.emit('coin', { x: c.x, y: c.y, combo: this.combo, count: mult });
      }
    }
    this.coins = this.coins.filter((c) => !c.collected && c.z > -6);

    // Update Orbital Slingshot Rings (jump through to trigger Slingshot Surge!)
    for (const ring of this.rings) {
      ring.z -= dz;
      if (ring.triggered) continue;
      const dx = Math.abs(ring.lane - this.laneX);
      const airborne = this.jumpY > 0.65 || this.jetTimer > 0;
      if (ring.z > -1.2 && ring.z < 1.8 && dx < 0.65 && airborne) {
        this._triggerSlingshot(ring);
      }
    }
    this.rings = this.rings.filter((r) => !r.triggered && r.z > -6);

    // Update power-up pickups
    for (const p of this.pickups) {
      p.z -= dz;
      if (p.collected) continue;
      const dx = Math.abs(p.lane - this.laneX);
      if (p.z > -1.4 && p.z < 1.9 && dx < 0.64) {
        p.collected = true;
        this._applyPowerupEffect(p.kind);
      }
    }
    this.pickups = this.pickups.filter((p) => !p.collected && p.z > -6);

    // Update obstacles & forgiving collision checks (~80% hitbox)
    for (const o of this.obstacles) {
      o.z -= dz;
      if (o.smashed) continue;

      const zFront = o.z;
      const zBack = o.z + o.len;
      const zHit = zFront < 1.0 && zBack > -0.3;
      const xHit = Math.abs(o.lane - this.laneX) < 0.40;

      if (zHit && xHit) {
        if (this.jetTimer > 0) continue;
        if (o.type === 'low' && (this.jumpY > 0.45 || this.jumpVy > 8)) continue;
        if (o.type === 'high' && this.rollTimer > 0) continue;

        // Slingshot Surge or Fever Overdrive smashes planets & asteroids for shatter points!
        if (this.slingshotTimer > 0 || this.feverTimer > 0) {
          o.smashed = true;
          const pts = (this.slingshotTimer > 0 ? 150 : 75) * this.getScoreMultiplier();
          this.score += pts;
          this.emit('smash', { lane: o.lane, type: o.type, pts, slingshot: this.slingshotTimer > 0 });
          continue;
        }

        if (this.invincibleTimer > 0) {
          o.smashed = true;
          continue;
        }

        if (this.tutorialActive) {
          o.smashed = true;
          this.stumbleFlash = 0.45;
          this.emit('tutorial_stumble', { step: this.tutorialStep });
          continue;
        }

        if (this.shieldTimer > 0) {
          this.shieldTimer = 0;
          this.invincibleTimer = 1.6;
          o.smashed = true;
          this.obstacles = this.obstacles.filter((x) => x.z > 16 || x.z < -2);
          this.emit('shield_break', { lane: o.lane });
          continue;
        }

        // Clean 3-phase death animation (120ms slow-mo hitstop -> 0.5s shatter -> Revive/Summary)
        this._beginDeathSequence(o);
        return;
      }
    }
    this.obstacles = this.obstacles.filter((o) => !o.smashed && o.z + o.len > -8);
  }
}
