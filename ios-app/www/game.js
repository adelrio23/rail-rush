// Space Runner (Build 3) — 3D Hyperspace Warp Starfield, Rushing Skybox Planets, 3D Spaceship Obstacles & 5 Space Characters
import {
  RUNNERS,
  HOVERBOARDS,
  DAILY_REWARDS,
  COSMIC_SECTORS,
  ECONOMY,
  DEATH_TIMING,
  createDefaultSave,
  canClaimDaily,
  claimDailyReward,
  purchaseRunner,
  purchaseBoard,
  RailRushEngine,
} from './engine.js';
import {
  setMuted,
  setHapticsEnabled,
  sfxSwipe,
  sfxInvalidEdge,
  sfxJump,
  sfxRoll,
  sfxSlam,
  sfxCoin,
  sfxNearMiss,
  sfxSlingshot,
  sfxSectorWarp,
  sfxPowerup,
  sfxFeverStart,
  sfxShieldBreak,
  sfxCrash,
  sfxClick,
  sfxPurchase,
  sfxReward,
} from './audio.js';
import {
  initAds,
  setAdsRemoved,
  recordRunCompleted,
  maybeShowInterstitial,
  showRewardedAd,
} from './ads.js';
import {
  initIAP,
  getCatalog,
  getDisplayPrice,
  isOwned,
  hydrateOwnedFromSave,
  getOwnedIds,
  purchaseProduct,
  restorePurchases,
} from './iap.js';

const SAVE_KEY = 'rail_rush_save_v1';

function loadSave() {
  const base = createDefaultSave();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    const merged = {
      ...base,
      ...parsed,
      stock: { ...base.stock, ...(parsed.stock || {}) },
    };
    // Migrate legacy runner IDs cleanly to Astronaut starter
    const validIds = new Set(RUNNERS.map((r) => r.id));
    if (!validIds.has(merged.selectedRunner)) merged.selectedRunner = 'astronaut';
    merged.unlockedRunners = (merged.unlockedRunners || []).filter((id) => validIds.has(id));
    if (!merged.unlockedRunners.includes('astronaut')) merged.unlockedRunners.unshift('astronaut');
    return merged;
  } catch (_) {
    return base;
  }
}

function persistSave() {
  save.ownedProducts = getOwnedIds();
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(save));
  } catch (_) {}
}

const save = loadSave();
hydrateOwnedFromSave(save.ownedProducts);
if (save.adsRemoved) setAdsRemoved(true);
setMuted(save.soundMuted);
setHapticsEnabled(save.hapticsEnabled);

// DOM refs
const canvas = document.getElementById('game-canvas');
const ctx = canvas.getContext('2d');
const hangarCanvas = document.getElementById('hangar-hero-canvas');
const hangarCtx = hangarCanvas ? hangarCanvas.getContext('2d') : null;

const homeScreen = document.getElementById('home-screen');
const hudScreen = document.getElementById('hud-screen');
const homeCoinVal = document.getElementById('home-coin-val');
const homeBestVal = document.getElementById('home-best-val');
const dailyDot = document.getElementById('daily-dot');

const hudScore = document.getElementById('hud-score');
const hudMult = document.getElementById('hud-mult');
const hudFeverFill = document.getElementById('hud-fever-fill');
const hudCombo = document.getElementById('hud-combo');
const hudCoins = document.getElementById('hud-coins');
const hudBuffs = document.getElementById('hud-active-buffs');
const hudToast = document.getElementById('hud-toast');
const sectorBanner = document.getElementById('sector-banner');
const tutBanner = document.getElementById('tutorial-banner');
const tutArrow = document.getElementById('tutorial-arrow');
const tutCue = document.getElementById('tutorial-cue');

const pwrShieldTag = document.getElementById('pwr-shield-tag');
const pwrMagnetTag = document.getElementById('pwr-magnet-tag');
const pwrJetTag = document.getElementById('pwr-jet-tag');

const modalPause = document.getElementById('modal-pause');
const modalRevive = document.getElementById('modal-revive');
const modalGameover = document.getElementById('modal-gameover');
const modalShop = document.getElementById('modal-shop');
const modalGarage = document.getElementById('modal-garage');
const modalDaily = document.getElementById('modal-daily');
const modalSettings = document.getElementById('modal-settings');
const modalHelp = document.getElementById('modal-help');
const globalToast = document.getElementById('global-toast');

let mode = 'home';
let engine = null;
let garageTab = 'runners';
let previewRunnerId = save.selectedRunner;
let viewW = 440;
let viewH = 956;
let dpr = 2;
let animTime = 0;
let frameCount = 0;
let shakeTimer = 0;
let shakeMag = 0;
let screenFlash = 0;
let screenFlashColor = '255, 79, 216';
let toastTimer = 0;
let hudToastTimer = 0;
let sectorBannerTimer = 0;
let lastTapTime = 0;
let reviveOpenedShop = false;

// Particles, shockwaves & floating popups
const particles = [];
const shockwaves = [];
const popups = [];

// --- TRUE 3D HYPERSPACE WARP STARFIELD (200 stars rushing TOWARD camera!) ---
function makeWarpStar(randomZ = true) {
  const angle = Math.random() * Math.PI * 2;
  const radius = 0.14 + Math.random() * 1.45;
  return {
    x: Math.cos(angle) * radius,
    y: Math.sin(angle) * radius * 0.85 - 0.08,
    z: randomZ ? 0.15 + Math.random() * 3.8 : 3.6 + Math.random() * 0.6,
    prevZ: 4.0,
    hue: Math.random() < 0.25 ? '#7BF8FF' : Math.random() < 0.2 ? '#FFE6A3' : '#FFFFFF',
    size: 0.7 + Math.random() * 1.3,
  };
}
const warpStars = Array.from({ length: 200 }, () => makeWarpStar(true));

// --- APPROACHING NEBULA WISPS (drifting outward from vanishing point) ---
const warpNebulae = Array.from({ length: 6 }, (_, i) => ({
  side: i % 2 === 0 ? -1 : 1,
  x: (i % 2 === 0 ? -1 : 1) * (0.4 + (i % 3) * 0.22),
  y: -0.26 - (i % 3) * 0.14,
  z: 0.8 + i * 0.55,
  tint: i % 2,
}));

// --- RUSHING DEEP-SPACE SKYBOX PLANETS & MOONS (sweep past left/right flanks!) ---
const SKYBOX_PLANET_THEMES = [
  { kind: 'ringed', c0: '#FFF0B8', c1: '#FF7B47', c2: '#9E2478', c3: '#2D0A4E', ring: '#7BF8FF' },
  { kind: 'moon', c0: '#FFFFFF', c1: '#B6DCFF', c2: '#4A6FA8', c3: '#1A2454' },
  { kind: 'gas', c0: '#D4FFF2', c1: '#22D8FF', c2: '#5E24B8', c3: '#1A0A4A' },
  { kind: 'ringed', c0: '#FFD4FF', c1: '#B852FF', c2: '#5B1A9E', c3: '#1D0640', ring: '#FFE49E' },
];
let nextSkyboxId = 0;
function makeSkyboxPlanet(zInit) {
  const id = nextSkyboxId++;
  const side = id % 2 === 0 ? -1 : 1;
  const theme = SKYBOX_PLANET_THEMES[id % SKYBOX_PLANET_THEMES.length];
  return {
    id,
    side,
    x: side * (1.25 + (id % 3) * 0.35),
    y: -0.42 - (id % 3) * 0.16,
    z: zInit,
    baseR: 52 + (id % 3) * 18,
    theme,
  };
}
const skyboxPlanets = [
  makeSkyboxPlanet(1.25),
  makeSkyboxPlanet(2.35),
  makeSkyboxPlanet(3.45),
  makeSkyboxPlanet(4.55),
];

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 3);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.round(viewW * dpr);
  canvas.height = Math.round(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);
resize();

function lerp(a, b, t) { return a + (b - a) * t; }
function lerpRgb(c1, c2, t) {
  return `rgb(${Math.round(lerp(c1[0], c2[0], t))},${Math.round(lerp(c1[1], c2[1], t))},${Math.round(lerp(c1[2], c2[2], t))})`;
}

function showGlobalToast(msg) {
  globalToast.textContent = msg;
  globalToast.classList.remove('hidden');
  toastTimer = 2.2;
}

function showHudToast(msg) {
  hudToast.textContent = msg;
  hudToast.classList.remove('hidden');
  hudToastTimer = 1.45;
}

function showSectorBanner(num, name) {
  sectorBanner.textContent = `SECTOR ${num} · ${name}`;
  sectorBanner.classList.remove('hidden');
  sectorBannerTimer = 2.6;
}

function triggerShake(mag = 8, dur = 0.22) {
  if (save.reduceMotion) return;
  shakeMag = Math.max(shakeMag, mag);
  shakeTimer = Math.max(shakeTimer, dur);
}

function spawnParticles(sx, sy, color, count = 10, speed = 180, isShard = false) {
  if (save.reduceMotion) count = Math.min(count, 5);
  for (let i = 0; i < count; i++) {
    const a = isShard ? (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2 : Math.random() * Math.PI * 2;
    const sp = speed * (0.45 + Math.random() * 0.85);
    particles.push({
      x: sx,
      y: sy,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - (isShard ? 20 : 50),
      r: isShard ? 3.5 + Math.random() * 5.0 : 2.5 + Math.random() * 4.2,
      color,
      shard: isShard,
      rot: Math.random() * Math.PI * 2,
      vrot: (Math.random() - 0.5) * 10,
      life: isShard ? 0.55 + Math.random() * 0.25 : 0.42 + Math.random() * 0.28,
      maxLife: isShard ? 0.8 : 0.7,
    });
  }
}

function spawnShockwave(sx, sy, color = '#22F2FF', maxR = 160) {
  shockwaves.push({ x: sx, y: sy, r: 12, maxR, color, life: 0.48, maxLife: 0.48 });
}

function spawnPopup(sx, sy, text, color = '#FFF5A5') {
  popups.push({ x: sx, y: sy, text, color, life: 1.0, maxLife: 1.0 });
}

// --- 2.5D/3D Perspective Projection (with smooth death camera pull-back) ---
function project(laneX, y, z) {
  const pull = engine ? engine.cameraPullback : 0;
  const horizonY = viewH * (0.35 - pull * 0.03);
  const trackBottomY = viewH * (0.93 - pull * 0.04);
  const zClamped = Math.max(-1.5, z + pull * 2.4);
  const focal = 11.5;
  const scale = focal / (focal + zClamped + 3.2);
  const curve = engine ? engine.trackCurve : Math.sin(animTime * 0.42) * 0.26;
  const curveOffset = curve * zClamped * zClamped * 0.044 * (viewW / 440);
  const trackHalfW = Math.min(viewW * 0.42, 235);
  const laneSpacing = trackHalfW * 0.64;
  const x = viewW * 0.5 + (laneX - 1) * laneSpacing * scale * 1.48 + curveOffset;
  const groundY = horizonY + (trackBottomY - horizonY) * Math.pow(scale, 1.08);
  const screenY = groundY - y * 92 * scale;
  return { x, y: screenY, groundY, scale };
}

function getEquippedRunner() {
  return RUNNERS.find((r) => r.id === save.selectedRunner) || RUNNERS[0];
}

function getEquippedBoard() {
  return HOVERBOARDS.find((b) => b.id === save.selectedBoard) || HOVERBOARDS[0];
}

// --- Expressive Space Character Renderer (Used in Gameplay, Home Screen & Hangar Hero Showcase!) ---
function drawSpaceCharacter(c, runner, opts = {}) {
  const {
    s = 1,
    t = animTime,
    isRolling = false,
    isJumping = false,
    isJet = false,
    isFever = false,
    isSlingshot = false,
    isShield = false,
    board = getEquippedBoard(),
    showBoard = true,
  } = opts;

  c.save();

  // Hoverboard under feet
  if (showBoard) {
    const boardY = -4 * s;
    c.save();
    c.shadowColor = isSlingshot ? '#3BFF9C' : isFever ? '#FF4FD8' : board.primary;
    c.shadowBlur = isShield || isFever || isSlingshot ? 22 : 11;
    c.fillStyle = board.primary;
    c.beginPath();
    c.roundRect(-24 * s, boardY, 48 * s, 10 * s, 5 * s);
    c.fill();
    c.strokeStyle = isSlingshot ? '#3BFF9C' : board.accent;
    c.lineWidth = 2.2 * s;
    c.stroke();
    c.restore();
  }

  // Richer Twin Jetpack Plasma Plumes (outer glow + bright white inner core)
  const flamePower = isJet || isSlingshot || isFever ? 1.7 : isJumping ? 1.28 : 0.82;
  const flameLen = (20 + Math.sin(t * 46) * 6) * s * flamePower;
  const jetCol = isSlingshot ? '#3BFF9C' : isFever ? '#FFD13B' : runner.id === 'gold' ? '#FFE47A' : runner.jet || '#22F2FF';
  for (const fx of [-11 * s, 11 * s]) {
    const fy = isRolling ? -14 * s : -26 * s;
    const fg = c.createLinearGradient(fx, fy, fx, fy + flameLen);
    fg.addColorStop(0, '#FFFFFF');
    fg.addColorStop(0.38, jetCol);
    fg.addColorStop(1, 'rgba(34,242,255,0)');
    c.save();
    c.shadowColor = jetCol;
    c.shadowBlur = 12 * s;
    c.fillStyle = fg;
    c.beginPath();
    c.moveTo(fx - 5.2 * s, fy);
    c.lineTo(fx + 5.2 * s, fy);
    c.lineTo(fx, fy + flameLen);
    c.closePath();
    c.fill();
    // Hot white plasma core
    c.fillStyle = 'rgba(255,255,255,0.92)';
    c.beginPath();
    c.moveTo(fx - 2.2 * s, fy);
    c.lineTo(fx + 2.2 * s, fy);
    c.lineTo(fx, fy + flameLen * 0.55);
    c.closePath();
    c.fill();
    c.restore();
  }

  if (isRolling) {
    // Low aerodynamic slide tuck!
    c.fillStyle = runner.suit;
    c.beginPath();
    c.ellipse(0, -18 * s, 20 * s, 14 * s, 0, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = runner.secondary;
    c.lineWidth = 2.6 * s;
    c.stroke();
    // Visor glint while tucked
    c.fillStyle = runner.visor;
    c.beginPath();
    c.roundRect(-10 * s, -23 * s, 20 * s, 8 * s, 4 * s);
    c.fill();
    c.strokeStyle = 'rgba(255,255,255,0.75)';
    c.lineWidth = 1.4 * s;
    c.beginPath();
    c.moveTo(-6 * s, -20 * s);
    c.lineTo(5 * s, -20 * s);
    c.stroke();
    c.restore();
    return;
  }

  const stride = Math.sin(t * 14) * 7 * s;
  const armSwing = Math.cos(t * 14) * 6 * s;

  // Star Captain flowing energy mantle behind torso
  if (runner.id === 'captain') {
    const wave = Math.sin(t * 9) * 5 * s;
    const cg = c.createLinearGradient(0, -54 * s, 0, -8 * s);
    cg.addColorStop(0, '#FF3B6B');
    cg.addColorStop(1, 'rgba(130, 36, 255, 0.25)');
    c.fillStyle = cg;
    c.beginPath();
    c.moveTo(-14 * s, -52 * s);
    c.lineTo(14 * s, -52 * s);
    c.lineTo(22 * s + wave, -10 * s);
    c.lineTo(-22 * s + wave, -10 * s);
    c.closePath();
    c.fill();
  }

  // Jetpack backpack pods behind shoulders
  c.fillStyle = runner.id === 'gold' ? '#C47A00' : '#2C3A66';
  c.strokeStyle = runner.secondary;
  c.lineWidth = 1.6 * s;
  c.beginPath();
  c.roundRect(-17 * s, -52 * s, 34 * s, 24 * s, 7 * s);
  c.fill();
  c.stroke();

  // Animated Legs & Space Boots
  c.lineCap = 'round';
  c.strokeStyle = runner.suit;
  c.lineWidth = 8.5 * s;
  c.beginPath();
  c.moveTo(-7 * s, -24 * s);
  c.lineTo(-8 * s, -6 * s + stride * 0.45);
  c.moveTo(7 * s, -24 * s);
  c.lineTo(8 * s, -6 * s - stride * 0.45);
  c.stroke();

  // Boot cuffs
  c.fillStyle = runner.secondary;
  c.beginPath();
  c.roundRect(-12 * s, -9 * s + stride * 0.45, 9 * s, 5 * s, 2.5 * s);
  c.roundRect(3 * s, -9 * s - stride * 0.45, 9 * s, 5 * s, 2.5 * s);
  c.fill();

  // Animated Arms
  c.strokeStyle = runner.suit;
  c.lineWidth = 6.5 * s;
  c.beginPath();
  c.moveTo(-15 * s, -48 * s);
  c.lineTo(-21 * s, -32 * s + armSwing * 0.6);
  c.moveTo(15 * s, -48 * s);
  c.lineTo(21 * s, -32 * s - armSwing * 0.6);
  c.stroke();

  // Space Suit Torso with shoulder/chest trim
  const torsoGrad = c.createLinearGradient(-15 * s, -56 * s, 15 * s, -22 * s);
  if (runner.id === 'gold') {
    torsoGrad.addColorStop(0, '#FFF6B8');
    torsoGrad.addColorStop(0.5, '#FFD038');
    torsoGrad.addColorStop(1, '#B86B00');
  } else if (runner.id === 'astronaut') {
    torsoGrad.addColorStop(0, '#FFFFFF');
    torsoGrad.addColorStop(0.65, '#DCE8FA');
    torsoGrad.addColorStop(1, '#9CB4D8');
  } else {
    torsoGrad.addColorStop(0, runner.primary);
    torsoGrad.addColorStop(1, runner.suit);
  }
  c.fillStyle = torsoGrad;
  c.beginPath();
  c.roundRect(-15 * s, -56 * s, 30 * s, 34 * s, 10 * s);
  c.fill();
  c.strokeStyle = runner.secondary;
  c.lineWidth = 2.2 * s;
  c.stroke();

  // Chest control module / glowing core
  c.fillStyle = runner.id === 'droid' ? '#0C1628' : '#18244A';
  c.beginPath();
  c.roundRect(-8 * s, -49 * s, 16 * s, 13 * s, 4 * s);
  c.fill();
  c.fillStyle = runner.secondary;
  c.beginPath();
  c.arc(-3 * s, -42.5 * s, 2.6 * s, 0, Math.PI * 2);
  c.arc(3.5 * s, -42.5 * s, 2.2 * s, 0, Math.PI * 2);
  c.fill();

  // Character-Specific Head / Helmet!
  if (runner.id === 'alien') {
    // Glowing bobbing antennae
    const antWiggle = Math.sin(t * 10) * 2.5 * s;
    c.strokeStyle = '#44FF9A';
    c.lineWidth = 2.5 * s;
    c.beginPath();
    c.moveTo(-6 * s, -79 * s);
    c.lineTo(-11 * s + antWiggle, -91 * s);
    c.moveTo(6 * s, -79 * s);
    c.lineTo(11 * s - antWiggle, -91 * s);
    c.stroke();
    c.fillStyle = '#B8FFD8';
    c.beginPath();
    c.arc(-11 * s + antWiggle, -91 * s, 3.2 * s, 0, Math.PI * 2);
    c.arc(11 * s - antWiggle, -91 * s, 3.2 * s, 0, Math.PI * 2);
    c.fill();

    // Emerald alien head
    const ag = c.createRadialGradient(-4 * s, -74 * s, 2 * s, 0, -70 * s, 15 * s);
    ag.addColorStop(0, '#B8FFD8');
    ag.addColorStop(0.55, '#2CE684');
    ag.addColorStop(1, '#0E7A48');
    c.fillStyle = ag;
    c.beginPath();
    c.ellipse(0, -70 * s, 13 * s, 14.5 * s, 0, 0, Math.PI * 2);
    c.fill();
    // Large expressive cosmos eyes
    c.fillStyle = '#081224';
    c.beginPath();
    c.ellipse(-5 * s, -70 * s, 3.6 * s, 5 * s, -0.2, 0, Math.PI * 2);
    c.ellipse(5 * s, -70 * s, 3.6 * s, 5 * s, 0.2, 0, Math.PI * 2);
    c.fill();
    c.fillStyle = '#7BF8FF';
    c.beginPath();
    c.arc(-5.6 * s, -71.5 * s, 1.3 * s, 0, Math.PI * 2);
    c.arc(4.4 * s, -71.5 * s, 1.3 * s, 0, Math.PI * 2);
    c.fill();
  } else if (runner.id === 'droid') {
    // Angular chrome android head + glowing optic visor
    c.fillStyle = '#CFE4FA';
    c.strokeStyle = '#00E5FF';
    c.lineWidth = 2.2 * s;
    c.beginPath();
    c.roundRect(-13 * s, -83 * s, 26 * s, 23 * s, 6 * s);
    c.fill();
    c.stroke();
    // Glowing optic scanner bar
    c.fillStyle = '#081224';
    c.beginPath();
    c.roundRect(-10 * s, -76 * s, 20 * s, 8 * s, 3 * s);
    c.fill();
    c.fillStyle = '#FF3B7A';
    c.shadowColor = '#FF3B7A';
    c.shadowBlur = 10;
    c.beginPath();
    c.roundRect(-7 * s, -73.5 * s, 14 * s, 3.2 * s, 1.6 * s);
    c.fill();
    c.shadowBlur = 0;
  } else {
    // Sleek Space Helmet (Astronaut, Star Captain, Gold Suit)
    const hg = c.createRadialGradient(-5 * s, -76 * s, 2 * s, 0, -70 * s, 15 * s);
    if (runner.id === 'gold') {
      hg.addColorStop(0, '#FFFBE0');
      hg.addColorStop(0.5, '#FFD644');
      hg.addColorStop(1, '#B86E00');
    } else if (runner.id === 'captain') {
      hg.addColorStop(0, '#FF8AA0');
      hg.addColorStop(0.5, '#E62E58');
      hg.addColorStop(1, '#580D32');
    } else {
      hg.addColorStop(0, '#FFFFFF');
      hg.addColorStop(0.65, '#E2ECFC');
      hg.addColorStop(1, '#9AB0D4');
    }
    c.fillStyle = hg;
    c.beginPath();
    c.arc(0, -70 * s, 14.5 * s, 0, Math.PI * 2);
    c.fill();
    c.strokeStyle = runner.secondary;
    c.lineWidth = 2 * s;
    c.stroke();

    // Reflective curved helmet visor with bright specular highlight glint
    const vg = c.createLinearGradient(-10 * s, -76 * s, 10 * s, -64 * s);
    vg.addColorStop(0, runner.id === 'captain' ? '#7BF8FF' : '#2466B8');
    vg.addColorStop(1, runner.visor);
    c.fillStyle = vg;
    c.beginPath();
    c.roundRect(-10.5 * s, -76.5 * s, 21 * s, 12.5 * s, 6 * s);
    c.fill();

    // Curved specular visor glint
    c.strokeStyle = 'rgba(255, 255, 255, 0.85)';
    c.lineWidth = 2.2 * s;
    c.lineCap = 'round';
    c.beginPath();
    c.moveTo(-6.5 * s, -73 * s);
    c.quadraticCurveTo(0, -75 * s, 5.5 * s, -72.5 * s);
    c.stroke();
  }

  // Energy Shield / Slingshot Aura Dome
  if (isShield || isSlingshot) {
    const col = isSlingshot ? '#3BFF9C' : isFever ? '#FFD13B' : '#22F2FF';
    c.strokeStyle = col;
    c.lineWidth = 3 * s;
    c.fillStyle = isSlingshot ? 'rgba(59, 255, 156, 0.16)' : 'rgba(34, 242, 255, 0.14)';
    c.beginPath();
    c.arc(0, -38 * s, 48 * s, 0, Math.PI * 2);
    c.fill();
    c.stroke();
  }

  c.restore();
}

// Render the live animated Star Hangar Hero Showcase
function drawHangarHeroShowcase() {
  if (!hangarCtx || modalGarage.classList.contains('hidden') || garageTab !== 'runners') return;
  const runner = RUNNERS.find((r) => r.id === previewRunnerId) || getEquippedRunner();
  const W = hangarCanvas.width;
  const H = hangarCanvas.height;
  hangarCtx.clearRect(0, 0, W, H);

  // Cosmic halo behind hero
  const bg = hangarCtx.createRadialGradient(W * 0.5, H * 0.48, 12, W * 0.5, H * 0.48, W * 0.48);
  bg.addColorStop(0, runner.id === 'gold' ? 'rgba(255, 214, 68, 0.36)' : 'rgba(34, 242, 255, 0.32)');
  bg.addColorStop(1, 'rgba(8, 4, 28, 0)');
  hangarCtx.fillStyle = bg;
  hangarCtx.fillRect(0, 0, W, H);

  // Glowing platform ring
  hangarCtx.strokeStyle = runner.secondary;
  hangarCtx.lineWidth = 3;
  hangarCtx.beginPath();
  hangarCtx.ellipse(W * 0.5, H * 0.86, 56, 14, 0, 0, Math.PI * 2);
  hangarCtx.stroke();

  const bob = Math.sin(animTime * 3.6) * 5;
  hangarCtx.save();
  hangarCtx.translate(W * 0.5, H * 0.84 + bob);
  drawSpaceCharacter(hangarCtx, runner, { s: 1.55, t: animTime, showBoard: true });
  hangarCtx.restore();
}

// --- UI Sync ---
function syncHomeUI() {
  homeCoinVal.textContent = String(save.coins);
  homeBestVal.textContent = String(save.bestScore);
  dailyDot.classList.toggle('hidden', !canClaimDaily(save));
}

function syncPowerupTray() {
  const s = save.stock;
  // §15: booster badges stay quiet — stock or coin price only (never an 'AD' upsell tag).
  const tag = (kind, cost) => (s[kind] > 0 ? `x${s[kind]}` : `${cost}c`);
  pwrShieldTag.textContent = tag('shield', ECONOMY.SHIELD_COST);
  pwrMagnetTag.textContent = tag('magnet', ECONOMY.MAGNET_COST);
  pwrJetTag.textContent = tag('jet', ECONOMY.JET_COST);
}

const TUT_ARROWS = {
  horizontal: '<svg viewBox="0 0 28 28"><path d="M3 14h22M8 9l-5 5 5 5M20 9l5 5-5 5" fill="none" stroke="#22F2FF" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  up: '<svg viewBox="0 0 28 28"><path d="M14 23V5M8 11l6-6 6 6" fill="none" stroke="#FFD13B" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  down: '<svg viewBox="0 0 28 28"><path d="M14 5v18M8 17l6 6 6-6" fill="none" stroke="#FF4FD8" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
};

function syncHudUI() {
  if (!engine) return;
  hudScore.textContent = String(Math.floor(engine.score));
  hudMult.textContent = `x${engine.getScoreMultiplier()}`;
  hudCoins.textContent = String(engine.runCoins);

  const feverPct = engine.feverTimer > 0 ? (engine.feverTimer / 8) * 100 : engine.feverCharge;
  hudFeverFill.style.width = `${Math.min(100, Math.max(0, feverPct))}%`;

  if (engine.combo >= 2) {
    hudCombo.textContent = `x${engine.combo} COMBO`;
    hudCombo.classList.remove('hidden');
  } else {
    hudCombo.classList.add('hidden');
  }

  const chips = [];
  if (engine.slingshotTimer > 0) chips.push(`<span class="buff-chip slingshot">SLINGSHOT ${engine.slingshotTimer.toFixed(1)}s</span>`);
  if (engine.feverTimer > 0) chips.push(`<span class="buff-chip fever">FEVER ${engine.feverTimer.toFixed(1)}s</span>`);
  if (engine.shieldTimer > 0) chips.push(`<span class="buff-chip">SHIELD ${engine.shieldTimer.toFixed(0)}s</span>`);
  if (engine.magnetTimer > 0) chips.push(`<span class="buff-chip">MAGNET ${engine.magnetTimer.toFixed(0)}s</span>`);
  if (engine.jetTimer > 0) chips.push(`<span class="buff-chip">JET ${engine.jetTimer.toFixed(1)}s</span>`);
  if (engine.multiplierTimer > 0) chips.push(`<span class="buff-chip">2X STAR ${engine.multiplierTimer.toFixed(0)}s</span>`);
  hudBuffs.innerHTML = chips.join('');

  const step = engine.getCurrentTutorialStep();
  if (step && engine.phase === 'running') {
    tutBanner.classList.remove('hidden');
    tutCue.textContent = step.cue;
    tutArrow.innerHTML = TUT_ARROWS[step.dir] || TUT_ARROWS.horizontal;
  } else {
    tutBanner.classList.add('hidden');
  }

  syncPowerupTray();
}

function closeAllModals() {
  [modalPause, modalRevive, modalGameover, modalShortfall, modalShop, modalGarage, modalDaily, modalSettings, modalHelp].forEach((m) =>
    m.classList.add('hidden')
  );
}

function openHome() {
  mode = 'home';
  engine = null;
  closeAllModals();
  sectorBanner.classList.add('hidden');
  hudScreen.classList.remove('active');
  homeScreen.classList.add('active');
  syncHomeUI();
}

function startRun(opts = {}) {
  sfxClick();
  closeAllModals();
  mode = 'playing';
  particles.length = 0;
  shockwaves.length = 0;
  popups.length = 0;
  engine = new RailRushEngine(save, opts);
  shortfallDeclinedThisRun = false; // §15: declined-this-run resets every new run
  modalShortfall.classList.add('hidden');
  persistSave(); // persist once-ever first-play cue flag immediately
  homeScreen.classList.remove('active');
  hudScreen.classList.add('active');
  syncHudUI();
}

// --- Shop Modal ---
const SHOP_ART = {
  starter_pack: '<svg viewBox="0 0 36 36"><rect x="4" y="10" width="28" height="20" rx="5" fill="url(#rr-pink)"/><path d="M4 17h28M18 10v20" stroke="#FFF6C4" stroke-width="3"/><polygon points="18,3 22,10 14,10" fill="url(#rr-gold)"/></svg>',
  remove_ads: '<svg viewBox="0 0 36 36"><path d="M18 4l12 5v8c0 7-5 12.5-12 15C11 29.5 6 24 6 17V9l12-5z" fill="url(#rr-cyan)"/><path d="M12 18l4 4 8-9" fill="none" stroke="#081C3A" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  coins_small: '<svg viewBox="0 0 36 36"><circle cx="18" cy="18" r="13" fill="url(#rr-gold)" stroke="#FFF7C2" stroke-width="2.2"/><polygon points="18,9 21,15 27,18 21,21 18,27 15,21 9,18 15,15" fill="#FFF8D6"/></svg>',
  coins_medium: '<svg viewBox="0 0 36 36"><circle cx="13" cy="21" r="9" fill="url(#rr-gold)" stroke="#FFF7C2" stroke-width="1.8"/><circle cx="23" cy="20" r="9" fill="url(#rr-gold)" stroke="#FFF7C2" stroke-width="1.8"/><circle cx="18" cy="13" r="9" fill="url(#rr-gold)" stroke="#FFF7C2" stroke-width="1.8"/></svg>',
  coins_large: '<svg viewBox="0 0 36 36"><rect x="5" y="14" width="26" height="17" rx="4" fill="url(#rr-sunset)" stroke="#FFF6C4" stroke-width="2"/><path d="M5 18h26" stroke="#FFE87A" stroke-width="3"/><circle cx="18" cy="11" r="6" fill="url(#rr-gold)" stroke="#FFF7C2" stroke-width="1.6"/></svg>',
  free_ad: '<svg viewBox="0 0 36 36"><rect x="4" y="8" width="28" height="20" rx="6" fill="url(#rr-mint)"/><polygon points="15,13 24,18 15,23" fill="#06281A"/></svg>',
};

function renderShop() {
  document.getElementById('shop-coin-val').textContent = String(save.coins);
  const list = document.getElementById('shop-list');
  const cards = getCatalog().map((item) => {
    const owned = item.type === 'non_consumable' && isOwned(item.id);
    const featured = item.key === 'starter_pack';
    const ribbon = item.badge
      ? `<div class="card-ribbon ${item.badge === 'POPULAR' ? 'popular' : ''}">${item.badge}</div>`
      : '';
    return `
      <div class="shop-card ${featured ? 'featured' : ''}">
        ${ribbon}
        <div class="card-art">${SHOP_ART[item.key] || SHOP_ART.coins_small}</div>
        <div class="card-info">
          <h3>${item.title}</h3>
          <p>${item.description}</p>
        </div>
        <button class="card-cta ${owned ? 'owned' : ''}" data-buy="${item.id}" ${owned ? 'disabled' : ''}>
          ${owned ? 'OWNED' : getDisplayPrice(item.id)}
        </button>
      </div>
    `;
  });

  cards.push(`
    <div class="shop-card">
      <div class="card-art">${SHOP_ART.free_ad}</div>
      <div class="card-info">
        <h3>Free Star Coins</h3>
        <p>Watch a short video for +35 Coins.</p>
      </div>
      <button class="card-cta mint" data-free-ad="1">+35 FREE</button>
    </div>
  `);

  list.innerHTML = cards.join('');
}

function openShop(fromRevive = false) {
  sfxClick();
  reviveOpenedShop = fromRevive;
  renderShop();
  modalShop.classList.remove('hidden');
}

// --- Commercial Star Hangar Modal ---
function renderRunnerCardIcon(r) {
  if (r.id === 'alien') {
    return `<svg viewBox="0 0 36 36"><line x1="13" y1="8" x2="10" y2="3" stroke="#44FF9A" stroke-width="2"/><line x1="23" y1="8" x2="26" y2="3" stroke="#44FF9A" stroke-width="2"/><circle cx="10" cy="3" r="1.8" fill="#B8FFD8"/><circle cx="26" cy="3" r="1.8" fill="#B8FFD8"/><ellipse cx="18" cy="12" rx="7" ry="7.5" fill="#32E685"/><ellipse cx="15" cy="12" rx="2" ry="2.8" fill="#081224"/><ellipse cx="21" cy="12" rx="2" ry="2.8" fill="#081224"/><path d="M11 22c0-2.5 3-4.5 7-4.5s7 2 7 4.5l-2 10H13l-2-10z" fill="#2B1458" stroke="#44FF9A" stroke-width="1.8"/></svg>`;
  }
  if (r.id === 'droid') {
    return `<svg viewBox="0 0 36 36"><rect x="10" y="5" width="16" height="13" rx="3.5" fill="#CFE4FA" stroke="#00E5FF" stroke-width="1.8"/><rect x="12" y="9" width="12" height="4.5" rx="2" fill="#081224"/><rect x="14" y="10.4" width="8" height="1.8" rx="1" fill="#FF3B7A"/><path d="M10 21c0-2 3-3.5 8-3.5s8 1.5 8 3.5l-2 11H12l-2-11z" fill="#24344D" stroke="#00E5FF" stroke-width="1.8"/></svg>`;
  }
  if (r.id === 'captain') {
    return `<svg viewBox="0 0 36 36"><path d="M8 20l20 0 3 13H5z" fill="#FF3B6B" opacity="0.5"/><circle cx="18" cy="11.5" r="7" fill="#E62E58" stroke="#FFD13B" stroke-width="1.6"/><rect x="13" y="9" width="10" height="5" rx="2.5" fill="#7BF8FF"/><path d="M11 21c0-2.5 3-4 7-4s7 1.5 7 4l-2 11H13l-2-11z" fill="#251052" stroke="#FFD13B" stroke-width="1.8"/></svg>`;
  }
  if (r.id === 'gold') {
    return `<svg viewBox="0 0 36 36"><circle cx="18" cy="11.5" r="7" fill="#FFD644" stroke="#FFF6C4" stroke-width="1.8"/><rect x="13" y="9" width="10" height="5" rx="2.5" fill="#1A1038"/><line x1="15" y1="10.5" x2="21" y2="10.5" stroke="#FFF6C4" stroke-width="1.3" stroke-linecap="round"/><path d="M11 21c0-2.5 3-4 7-4s7 1.5 7 4l-2 11H13l-2-11z" fill="#E89B10" stroke="#FFF6C4" stroke-width="1.8"/></svg>`;
  }
  return `<svg viewBox="0 0 36 36"><circle cx="18" cy="11.5" r="7" fill="#F4F8FF" stroke="#22F2FF" stroke-width="1.8"/><rect x="13" y="9" width="10" height="5" rx="2.5" fill="#102A5C"/><line x1="15" y1="10.5" x2="21" y2="10.5" stroke="#FFFFFF" stroke-width="1.3" stroke-linecap="round"/><path d="M11 21c0-2.5 3-4 7-4s7 1.5 7 4l-2 11H13l-2-11z" fill="#E6EEFA" stroke="#22F2FF" stroke-width="1.8"/></svg>`;
}

function updateHangarShowcase() {
  const showcase = document.getElementById('hangar-showcase');
  if (!showcase) return;
  showcase.classList.toggle('hidden', garageTab !== 'runners');
  if (garageTab !== 'runners') return;
  const r = RUNNERS.find((x) => x.id === previewRunnerId) || getEquippedRunner();
  const pill = document.getElementById('hangar-rarity');
  pill.textContent = r.rarity || 'STARTER';
  pill.className = `rarity-pill ${(r.rarity || 'starter').toLowerCase()}`;
  document.getElementById('hangar-hero-name').textContent = r.name;
  document.getElementById('hangar-hero-tagline').textContent = r.tagline;
  drawHangarHeroShowcase();
}

function renderGarage() {
  document.getElementById('garage-coin-val').textContent = String(save.coins);
  document.getElementById('tab-runners').classList.toggle('active', garageTab === 'runners');
  document.getElementById('tab-boards').classList.toggle('active', garageTab === 'boards');
  updateHangarShowcase();
  const list = document.getElementById('garage-list');

  if (garageTab === 'runners') {
    list.innerHTML = RUNNERS.map((r) => {
      const unlocked = save.unlockedRunners.includes(r.id);
      const equipped = save.selectedRunner === r.id;
      const rarityClass = (r.rarity || 'starter').toLowerCase();
      const ctaText = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `${r.cost} c`;
      return `
        <div class="garage-card ${previewRunnerId === r.id ? 'featured' : ''}" data-preview="${r.id}">
          <div class="card-art">${renderRunnerCardIcon(r)}</div>
          <div class="card-info">
            <div class="card-title-row">
              <h3>${r.name}</h3>
              <span class="rarity-pill ${rarityClass}">${r.rarity}</span>
            </div>
            <p>${r.tagline}</p>
          </div>
          <button class="card-cta ${equipped ? 'equipped' : ''}" data-runner="${r.id}">${ctaText}</button>
        </div>
      `;
    }).join('');
  } else {
    list.innerHTML = HOVERBOARDS.map((b) => {
      const unlocked = save.unlockedBoards.includes(b.id);
      const equipped = save.selectedBoard === b.id;
      const art = `<svg viewBox="0 0 36 36"><rect x="4" y="13" width="28" height="10" rx="5" fill="${b.primary}" stroke="${b.accent}" stroke-width="2.2"/><line x1="9" y1="18" x2="27" y2="18" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round"/></svg>`;
      const ctaText = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `${b.cost} c`;
      return `
        <div class="garage-card">
          <div class="card-art">${art}</div>
          <div class="card-info">
            <h3>${b.name}</h3>
            <p>Neon-Glass Star Board</p>
          </div>
          <button class="card-cta ${equipped ? 'equipped' : ''}" data-board="${b.id}">${ctaText}</button>
        </div>
      `;
    }).join('');
  }
}

function openGarage() {
  sfxClick();
  previewRunnerId = save.selectedRunner;
  renderGarage();
  modalGarage.classList.remove('hidden');
}

// --- Daily Rewards Modal ---
function renderDaily() {
  const claimable = canClaimDaily(save);
  const nextIdx = save.dailyStreak % DAILY_REWARDS.length;
  const grid = document.getElementById('daily-grid');
  grid.innerHTML = DAILY_REWARDS.map((d, i) => {
    const claimed = i < nextIdx || (!claimable && i === (nextIdx === 0 ? 6 : nextIdx - 1));
    const isToday = claimable && i === nextIdx;
    return `
      <div class="daily-cell ${d.day === 7 ? 'day7' : ''} ${claimed ? 'claimed' : ''} ${isToday ? 'today' : ''}">
        <span class="daily-day">DAY ${d.day}</span>
        <strong class="daily-reward">${d.label}</strong>
      </div>
    `;
  }).join('');

  const btn = document.getElementById('btn-claim-daily');
  btn.disabled = !claimable;
  btn.textContent = claimable ? `CLAIM DAY ${nextIdx + 1} REWARD` : 'CLAIMED TODAY — COME BACK TOMORROW';
}

function openDaily() {
  sfxClick();
  renderDaily();
  modalDaily.classList.remove('hidden');
}

function renderSettings() {
  document.getElementById('val-sound').textContent = save.soundMuted ? 'OFF' : 'ON';
  document.getElementById('val-haptics').textContent = save.hapticsEnabled ? 'ON' : 'OFF';
  document.getElementById('val-motion').textContent = save.reduceMotion ? 'ON' : 'OFF';
}

function openSettings() {
  sfxClick();
  renderSettings();
  modalSettings.classList.remove('hidden');
}

// --- Revive & Game Over Modals ---
function showReviveModal(info) {
  document.getElementById('revive-stats').textContent =
    `${info.distance}m reached · Score ${info.score}`;
  const hasCoins = save.coins >= ECONOMY.REVIVE_COST;
  document.getElementById('btn-revive-coins').classList.toggle('hidden', !hasCoins);
  document.getElementById('btn-revive-shop').classList.toggle('hidden', hasCoins);
  // §14: Watch Rewarded Ad is the primary highlighted CTA whenever short on coins.
  const adBtn = document.getElementById('btn-revive-ad');
  adBtn.classList.toggle('btn-primary-highlight', !hasCoins);
  modalRevive.classList.remove('hidden');
  armOverlayLockout(modalRevive, 'revive');
}

function showGameOverModal(info) {
  modalRevive.classList.add('hidden');
  document.getElementById('go-newbest').classList.toggle('hidden', !info.isNewBest);
  document.getElementById('go-score').textContent = String(info.score);
  document.getElementById('go-dist').textContent = `${info.distance}m`;
  document.getElementById('go-coins').textContent = `+${info.totalEarned}`;
  document.getElementById('go-best').textContent = String(save.bestScore);
  const dblBtn = document.getElementById('btn-double-coins');
  dblBtn.disabled = false;
  dblBtn.classList.remove('hidden');
  modalGameover.classList.remove('hidden');
  armOverlayLockout(modalGameover, 'gameover');

  recordRunCompleted();
  persistSave();
  syncHomeUI();
  maybeShowInterstitial().catch(() => {});
}

// --- StoreKit 2 IAP Grant Handler ---
initIAP((item, meta) => {
  if (item.grant.removeAds) save.adsRemoved = true;
  if (!meta.alreadyOwned) {
    if (item.grant.coins) save.coins += item.grant.coins;
    if (item.grant.shields) save.stock.shield += item.grant.shields;
    if (item.grant.boardId && !save.unlockedBoards.includes(item.grant.boardId)) {
      save.unlockedBoards.push(item.grant.boardId);
      save.selectedBoard = item.grant.boardId;
    }
  }
  persistSave();
  syncHomeUI();
  syncPowerupTray();
  if (!modalShop.classList.contains('hidden')) renderShop();
  if (!modalGarage.classList.contains('hidden')) renderGarage();
  if (!meta.isRestore) {
    sfxPurchase();
    showGlobalToast(`${item.title} Unlocked!`);
  }
});

initAds().catch(() => {});

// --- Wire DOM Events ---
document.getElementById('btn-play').addEventListener('click', () => startRun());
document.getElementById('btn-home-coins').addEventListener('click', () => openShop(false));
document.getElementById('btn-open-shop').addEventListener('click', () => openShop(false));
document.getElementById('btn-open-garage').addEventListener('click', () => openGarage());
document.getElementById('btn-open-daily').addEventListener('click', () => openDaily());
document.getElementById('btn-home-settings').addEventListener('click', () => openSettings());
document.getElementById('btn-home-help').addEventListener('click', () => {
  sfxClick();
  modalHelp.classList.remove('hidden');
});

document.getElementById('btn-pause').addEventListener('click', () => {
  if (!engine || engine.phase !== 'running') return;
  sfxClick();
  engine.phase = 'paused';
  modalPause.classList.remove('hidden');
});
document.getElementById('btn-resume').addEventListener('click', () => {
  if (!engine) return;
  sfxClick();
  modalPause.classList.add('hidden');
  engine.phase = 'running';
});
document.getElementById('btn-pause-restart').addEventListener('click', () => startRun());
document.getElementById('btn-pause-help').addEventListener('click', () => {
  sfxClick();
  modalHelp.classList.remove('hidden');
});
document.getElementById('btn-pause-home').addEventListener('click', () => {
  sfxClick();
  openHome();
});

// --- §15 Zero Mid-Run Upsell: quiet booster shortfall sheet ---
const modalShortfall = document.getElementById('modal-shortfall');
const PWR_LABELS = { shield: 'SHIELD', magnet: 'MAGNET', jet: 'JET BOOST' };
let shortfallDeclinedThisRun = false; // per-run; reset in startRun()
let shortfallKind = null;
let shortfallAdBusy = false;

function wiggleBooster(btn) {
  btn.classList.remove('wiggle');
  void btn.offsetWidth;
  btn.classList.add('wiggle');
  setTimeout(() => btn.classList.remove('wiggle'), 460);
  sfxInvalidEdge(); // soft "no" sound, no text toast
}

function openShortfallSheet(kind) {
  shortfallKind = kind;
  const costs = { shield: ECONOMY.SHIELD_COST, magnet: ECONOMY.MAGNET_COST, jet: ECONOMY.JET_COST };
  const cost = costs[kind];
  const need = Math.max(0, cost - save.coins);
  document.getElementById('shortfall-title').textContent = PWR_LABELS[kind];
  const icon = document.querySelector(`#btn-pwr-${kind} svg`);
  document.getElementById('shortfall-icon').innerHTML = icon ? icon.outerHTML : '';
  document.getElementById('shortfall-msg').innerHTML =
    `<span class="sf-line">Costs ${cost} coins · You have ${save.coins}</span><span class="sf-line sf-need">Need ${need} more</span>`;
  document.getElementById('shortfall-ad-label').textContent = `WATCH AD · FREE ${PWR_LABELS[kind]}`;
  // Pause gameplay cleanly while the sheet is open
  if (engine && engine.phase === 'running') engine.phase = 'paused';
  modalShortfall.classList.remove('hidden');
}

function closeShortfallSheet(resume = true) {
  modalShortfall.classList.add('hidden');
  shortfallKind = null;
  if (resume && engine && engine.phase === 'paused' && mode === 'playing') engine.phase = 'running';
}

document.querySelectorAll('.pwr-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!engine || engine.phase !== 'running' || !modalShortfall.classList.contains('hidden')) return;
    const kind = btn.dataset.pwr;
    const res = engine.activatePowerup(kind);
    if (res.ok) {
      persistSave();
      syncHudUI();
      return;
    }
    if (res.reason !== 'insufficient_coins') return;
    // §15: never auto-launch an ad or jump to the Shop from a booster tap.
    if (shortfallDeclinedThisRun) {
      wiggleBooster(btn); // declined earlier this run -> tiny wiggle only
      return;
    }
    openShortfallSheet(kind);
  });
});

document.getElementById('btn-shortfall-close').addEventListener('click', () => {
  sfxClick();
  shortfallDeclinedThisRun = true;
  closeShortfallSheet(true);
});

document.getElementById('btn-shortfall-ad').addEventListener('click', async () => {
  if (shortfallAdBusy || !shortfallKind) return;
  shortfallAdBusy = true;
  const kind = shortfallKind;
  try {
    const ad = await showRewardedAd();
    if (ad.rewarded && engine && mode === 'playing') {
      closeShortfallSheet(true);
      if (engine.phase === 'running') {
        engine.grantRewardedPowerup(kind);
        sfxPowerup();
        showHudToast(`FREE ${PWR_LABELS[kind]}!`);
        syncHudUI();
      }
    } else {
      // Ad unavailable: stay quiet, keep the sheet so the player can Close.
      document.getElementById('shortfall-ad-label').textContent = 'AD NOT READY · TRY LATER';
    }
  } finally {
    shortfallAdBusy = false;
  }
});

// --- ~700ms input lockout for Revive / Game Over overlays ---
const OVERLAY_INPUT_LOCKOUT_MS = 750;
let reviveShownAt = -Infinity;
let gameoverShownAt = -Infinity;
function armOverlayLockout(modal, which) {
  if (which === 'revive') reviveShownAt = performance.now();
  else gameoverShownAt = performance.now();
  modal.classList.add('input-locked');
  setTimeout(() => modal.classList.remove('input-locked'), OVERLAY_INPUT_LOCKOUT_MS);
}
function reviveInputLocked() {
  return performance.now() - reviveShownAt < OVERLAY_INPUT_LOCKOUT_MS;
}
function gameoverInputLocked() {
  return performance.now() - gameoverShownAt < OVERLAY_INPUT_LOCKOUT_MS;
}
// Swallow stray taps/swipes that land on the overlay during the lockout window.
[modalRevive, modalGameover].forEach((m) => {
  ['pointerdown', 'pointerup', 'click', 'touchstart', 'touchend'].forEach((type) => {
    m.addEventListener(type, (e) => {
      const locked = m === modalRevive ? reviveInputLocked() : gameoverInputLocked();
      if (locked) {
        e.preventDefault();
        e.stopPropagation();
      }
    }, true);
  });
});

document.getElementById('btn-revive-ad').addEventListener('click', async () => {
  if (reviveInputLocked()) return; // ~700ms input lockout
  if (!engine || engine.phase !== 'revive') return;
  const res = await showRewardedAd();
  if (res.rewarded) {
    modalRevive.classList.add('hidden');
    engine.revive('ad');
    sfxPowerup();
    showHudToast('REVIVED! GO!');
  } else {
    showGlobalToast('Ad not ready — try coins or restart');
  }
});

document.getElementById('btn-revive-coins').addEventListener('click', () => {
  if (reviveInputLocked()) return; // ~700ms input lockout
  if (!engine || engine.phase !== 'revive') return;
  const res = engine.revive('coins');
  if (res.ok) {
    persistSave();
    modalRevive.classList.add('hidden');
    sfxPowerup();
    showHudToast('SHIELD REVIVE!');
  }
});

document.getElementById('btn-revive-shop').addEventListener('click', () => {
  if (reviveInputLocked()) return; // ~700ms input lockout
  openShop(true);
});
document.getElementById('btn-revive-skip').addEventListener('click', () => {
  if (reviveInputLocked()) return; // ~700ms input lockout
  if (!engine) return;
  sfxClick();
  engine.declineRevive();
});

document.getElementById('btn-double-coins').addEventListener('click', async () => {
  if (gameoverInputLocked()) return; // ~700ms input lockout
  if (!engine || engine.phase !== 'gameover') return;
  const res = await showRewardedAd();
  if (res.rewarded) {
    const bonus = engine.doubleRunCoins();
    persistSave();
    syncHomeUI();
    document.getElementById('go-coins').textContent = `+${engine.runCoins}`;
    const btn = document.getElementById('btn-double-coins');
    btn.disabled = true;
    btn.classList.add('hidden');
    sfxReward();
    showGlobalToast(`+${bonus} Bonus Coins!`);
  }
});

document.getElementById('btn-restart').addEventListener('click', () => {
  if (gameoverInputLocked()) return; // ~700ms input lockout
  startRun();
});
document.getElementById('btn-go-garage').addEventListener('click', () => {
  if (gameoverInputLocked()) return; // ~700ms input lockout
  openGarage();
});
document.getElementById('btn-go-shop').addEventListener('click', () => {
  if (gameoverInputLocked()) return; // ~700ms input lockout
  openShop(false);
});
document.getElementById('btn-go-home').addEventListener('click', () => {
  if (gameoverInputLocked()) return; // ~700ms input lockout
  sfxClick();
  openHome();
});

document.getElementById('shop-list').addEventListener('click', async (e) => {
  const buyBtn = e.target.closest('[data-buy]');
  if (buyBtn) {
    const pid = buyBtn.dataset.buy;
    const res = await purchaseProduct(pid);
    if (res.status === 'purchased') {
      renderShop();
      if (reviveOpenedShop && engine && engine.phase === 'revive') {
        const hasCoins = save.coins >= ECONOMY.REVIVE_COST;
        document.getElementById('btn-revive-coins').classList.toggle('hidden', !hasCoins);
        document.getElementById('btn-revive-shop').classList.toggle('hidden', hasCoins);
      }
    }
    return;
  }
  const freeBtn = e.target.closest('[data-free-ad]');
  if (freeBtn) {
    const res = await showRewardedAd();
    if (res.rewarded) {
      save.coins += 35; // §14 shop rewarded ad payout
      persistSave();
      syncHomeUI();
      renderShop();
      sfxReward();
      showGlobalToast('+35 Free Coins!');
    }
  }
});

async function handleRestore() {
  sfxClick();
  const res = await restorePurchases();
  persistSave();
  renderShop();
  if (res.restoredCount > 0) {
    sfxPurchase();
    showGlobalToast(`Restored ${res.restoredCount} purchase(s)!`);
  } else {
    showGlobalToast('Purchases synced — up to date');
  }
}
document.getElementById('btn-restore-shop').addEventListener('click', handleRestore);
document.getElementById('btn-restore-settings').addEventListener('click', handleRestore);

document.getElementById('tab-runners').addEventListener('click', () => {
  sfxClick();
  garageTab = 'runners';
  renderGarage();
});
document.getElementById('tab-boards').addEventListener('click', () => {
  sfxClick();
  garageTab = 'boards';
  renderGarage();
});
document.getElementById('garage-list').addEventListener('click', (e) => {
  const rBtn = e.target.closest('[data-runner]');
  if (rBtn) {
    previewRunnerId = rBtn.dataset.runner;
    const res = purchaseRunner(save, rBtn.dataset.runner);
    if (res.ok) {
      persistSave();
      syncHomeUI();
      renderGarage();
      res.unlocked ? sfxPurchase() : sfxClick();
      showGlobalToast(res.unlocked ? `Unlocked ${res.runner.name}!` : `${res.runner.name} Equipped`);
    } else {
      sfxInvalidEdge();
      renderGarage();
      showGlobalToast(`Need ${res.needed} more coins`);
    }
    return;
  }
  const previewCard = e.target.closest('[data-preview]');
  if (previewCard) {
    sfxClick();
    previewRunnerId = previewCard.dataset.preview;
    renderGarage();
    return;
  }
  const bBtn = e.target.closest('[data-board]');
  if (bBtn) {
    const res = purchaseBoard(save, bBtn.dataset.board);
    if (res.ok) {
      persistSave();
      syncHomeUI();
      renderGarage();
      res.unlocked ? sfxPurchase() : sfxClick();
      showGlobalToast(res.unlocked ? `Unlocked ${res.board.name}!` : 'Hoverboard Equipped');
    } else {
      sfxInvalidEdge();
      showGlobalToast(`Need ${res.needed} more coins`);
    }
  }
});

document.getElementById('btn-claim-daily').addEventListener('click', () => {
  const reward = claimDailyReward(save);
  if (!reward) return;
  persistSave();
  syncHomeUI();
  renderDaily();
  sfxReward();
  showGlobalToast(`Claimed ${reward.label}!`);
});

document.getElementById('toggle-sound').addEventListener('click', () => {
  save.soundMuted = !save.soundMuted;
  setMuted(save.soundMuted);
  persistSave();
  renderSettings();
  if (!save.soundMuted) sfxClick();
});
document.getElementById('toggle-haptics').addEventListener('click', () => {
  save.hapticsEnabled = !save.hapticsEnabled;
  setHapticsEnabled(save.hapticsEnabled);
  persistSave();
  renderSettings();
  sfxClick();
});
document.getElementById('toggle-motion').addEventListener('click', () => {
  save.reduceMotion = !save.reduceMotion;
  persistSave();
  renderSettings();
  sfxClick();
});
document.getElementById('btn-replay-tutorial').addEventListener('click', () => {
  save.tutorialSeen = false;
  save.firstCueSeen = false;
  persistSave();
  closeAllModals();
  startRun();
});

document.querySelectorAll('[data-close]').forEach((btn) => {
  btn.addEventListener('click', () => {
    sfxClick();
    document.getElementById(btn.dataset.close).classList.add('hidden');
  });
});

// --- <16ms Responsive Swipe + Double-Tap Shield + Keyboard Controls ---
let pointerStart = null;
let swipeHandled = false;
const SWIPE_THRESHOLD = 26;

function onPointerDown(x, y) {
  if (mode !== 'playing' || !engine || engine.phase !== 'running') return;
  pointerStart = { x, y, t: performance.now() };
  swipeHandled = false;
}

function onPointerMove(x, y) {
  if (!pointerStart || swipeHandled || !engine || engine.phase !== 'running') return;
  const dx = x - pointerStart.x;
  const dy = y - pointerStart.y;
  if (Math.hypot(dx, dy) < SWIPE_THRESHOLD) return;
  swipeHandled = true;
  if (Math.abs(dx) > Math.abs(dy)) {
    dx < 0 ? engine.swipeLeft() : engine.swipeRight();
  } else {
    dy < 0 ? engine.swipeUp() : engine.swipeDown();
  }
}

function onPointerUp() {
  if (!pointerStart) return;
  if (!swipeHandled && mode === 'playing' && engine && engine.phase === 'running') {
    const now = performance.now();
    if (now - lastTapTime < 280) {
      if (save.stock.shield > 0) {
        const res = engine.activatePowerup('shield');
        if (res.ok) {
          persistSave();
          syncHudUI();
        }
      }
      lastTapTime = 0;
    } else {
      lastTapTime = now;
    }
  }
  pointerStart = null;
}

canvas.addEventListener('pointerdown', (e) => onPointerDown(e.clientX, e.clientY));
canvas.addEventListener('pointermove', (e) => onPointerMove(e.clientX, e.clientY));
window.addEventListener('pointerup', onPointerUp);

window.addEventListener('keydown', (e) => {
  if (mode !== 'playing' || !engine || engine.phase !== 'running') return;
  if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') { e.preventDefault(); engine.swipeLeft(); }
  else if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') { e.preventDefault(); engine.swipeRight(); }
  else if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W' || e.key === ' ') { e.preventDefault(); engine.swipeUp(); }
  else if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') { e.preventDefault(); engine.swipeDown(); }
});

// --- Process Engine Events -> Audio, Particles, Shockwaves, Popups, Modals ---
function processEngineEvents() {
  if (!engine) return;
  const evs = engine.drainEvents();
  const pPos = project(engine.laneX, engine.jumpY + 0.6, 0.55);

  for (const ev of evs) {
    switch (ev.type) {
      case 'swipe':
        sfxSwipe();
        spawnParticles(pPos.x - (ev.dir || 0) * 16, pPos.y + 10, '#22F2FF', 10, 175);
        spawnParticles(pPos.x - (ev.dir || 0) * 20, pPos.y + 14, '#FFF6C4', 5, 130);
        break;
      case 'invalid_edge':
        sfxInvalidEdge();
        triggerShake(5, 0.14);
        spawnParticles(pPos.x + ev.dir * 26, pPos.y, '#FF6B4A', 8, 170);
        break;
      case 'jump':
        sfxJump();
        spawnParticles(pPos.x, pPos.groundY, '#FFE47A', 8, 150);
        break;
      case 'roll':
        sfxRoll();
        spawnParticles(pPos.x, pPos.groundY, '#FF4FD8', 7, 140);
        break;
      case 'slam':
        sfxSlam();
        triggerShake(7, 0.16);
        spawnParticles(pPos.x, pPos.groundY, '#FF4FD8', 14, 210);
        break;
      case 'land':
        spawnParticles(pPos.x, pPos.groundY, '#C7D6FF', 6, 100);
        break;
      case 'coin':
        sfxCoin(ev.combo);
        spawnParticles(pPos.x, pPos.y - 10, '#FFD13B', 7, 160);
        if (ev.combo % 5 === 0) spawnPopup(pPos.x, pPos.y - 42, `x${ev.combo} STREAK!`, '#FFE66D');
        break;
      case 'near_miss':
        sfxNearMiss();
        spawnParticles(pPos.x, pPos.y, '#3BFF9C', 14, 230);
        spawnPopup(pPos.x, pPos.y - 54, `+${ev.pts} CLOSE CALL!`, '#3BFF9C');
        break;
      case 'slingshot':
        sfxSlingshot();
        screenFlash = 0.45;
        screenFlashColor = '59, 255, 156';
        triggerShake(7, 0.2);
        spawnShockwave(pPos.x, pPos.y, '#3BFF9C', 190);
        spawnParticles(pPos.x, pPos.y, '#7BF8FF', 22, 270, true);
        spawnPopup(pPos.x, pPos.y - 62, `SLINGSHOT! +${ev.pts}`, '#7BF8FF');
        showHudToast('SLINGSHOT SURGE!');
        break;
      case 'sector_warp':
        sfxSectorWarp();
        screenFlash = 0.35;
        screenFlashColor = '123, 248, 255';
        showSectorBanner(ev.sectorNumber, ev.name);
        break;
      case 'powerup':
        sfxPowerup();
        spawnParticles(pPos.x, pPos.y, '#22F2FF', 18, 250);
        showHudToast(`${ev.kind.toUpperCase()} ACTIVE!`);
        break;
      case 'fever_start':
        sfxFeverStart();
        screenFlash = 0.55;
        screenFlashColor = '255, 79, 216';
        triggerShake(9, 0.25);
        spawnShockwave(pPos.x, pPos.y, '#FFD13B', 200);
        spawnParticles(pPos.x, pPos.y, '#FF4FD8', 26, 300, true);
        showHudToast('FEVER OVERDRIVE! 2X');
        break;
      case 'smash':
        sfxNearMiss();
        triggerShake(6, 0.15);
        spawnShockwave(pPos.x, pPos.y, ev.slingshot ? '#3BFF9C' : '#FFD13B', 130);
        spawnParticles(pPos.x, pPos.y, ev.slingshot ? '#7BF8FF' : '#FFD13B', 18, 280, true);
        spawnPopup(pPos.x, pPos.y - 46, `+${ev.pts || 150} SHIP SMASH!`, ev.slingshot ? '#3BFF9C' : '#FF87E5');
        break;
      case 'shield_break':
        sfxShieldBreak();
        triggerShake(10, 0.24);
        spawnShockwave(pPos.x, pPos.y, '#22F2FF', 180);
        spawnParticles(pPos.x, pPos.y, '#22F2FF', 24, 290, true);
        showHudToast('SHIELD SAVED YOU!');
        break;
      case 'tutorial_step':
        sfxReward();
        break;
      case 'tutorial_complete':
        persistSave();
        sfxFeverStart();
        showHudToast('READY TO WARP!');
        break;
      case 'tutorial_stumble':
        sfxInvalidEdge();
        triggerShake(5, 0.16);
        break;
      case 'crash_impact': {
        sfxCrash();
        screenFlash = 0.52;
        screenFlashColor = '140, 244, 255';
        triggerShake(8, 0.22);
        spawnShockwave(pPos.x, pPos.y - 20, '#7BF8FF', 210);
        spawnShockwave(pPos.x, pPos.y - 20, '#FF4FD8', 140);
        spawnParticles(pPos.x, pPos.y - 20, '#7BF8FF', 18, 290, true);
        spawnParticles(pPos.x, pPos.y - 20, '#FFD13B', 16, 240, true);
        break;
      }
      case 'offer_revive':
        showReviveModal(ev);
        break;
      case 'gameover':
        showGameOverModal(ev);
        break;
    }
  }
}

// --- 3D HYPERSPACE WARP SKYBOX & RUSHING DEEP-SPACE PLANETS ---
function getBlendedSector() {
  const curIdx = engine ? engine.sectorIndex : 0;
  const prevIdx = engine ? engine.prevSectorIndex : 0;
  const t = engine ? engine.sectorBlend : 1;
  const a = COSMIC_SECTORS[prevIdx];
  const b = COSMIC_SECTORS[curIdx];
  return {
    skyTop: lerpRgb(a.skyTop, b.skyTop, t),
    skyMid: lerpRgb(a.skyMid, b.skyMid, t),
    skyLow: lerpRgb(a.skyLow, b.skyLow, t),
    skyHorizon: lerpRgb(a.skyHorizon, b.skyHorizon, t),
    nebulaA: b.nebulaA,
    nebulaB: b.nebulaB,
    railGlow: b.railGlow,
    tieGlow: b.tieGlow,
    pylonGlow: b.pylonGlow,
    hasRingedHorizon: b.hasRingedHorizon,
    id: b.id,
  };
}

function updateAndDrawHyperspaceWorld(dt, sector, isFever, isSlingshot) {
  const vpX = viewW * 0.5 + (engine ? engine.trackCurve * 26 : 0);
  const vpY = viewH * 0.35;
  const simSpeed = engine ? engine.speed * engine.timeScale : 16;
  const warpBoost = isSlingshot ? 2.4 : isFever ? 1.9 : 1.0;
  const dz = (simSpeed * 0.052 * warpBoost) * dt;

  // 1. Deep-space cosmic sky gradient (smoothly cross-faded across 4 sectors)
  const sky = ctx.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, isFever ? '#0C022A' : sector.skyTop);
  sky.addColorStop(0.22, isFever ? '#420874' : sector.skyMid);
  sky.addColorStop(0.35, isFever ? '#E61E8C' : sector.skyLow);
  sky.addColorStop(0.41, isFever ? '#FFD866' : sector.skyHorizon);
  sky.addColorStop(0.56, '#0E0628');
  sky.addColorStop(1, '#050210');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Approaching Nebula Clouds drifting outward from vanishing point
  for (const nc of warpNebulae) {
    nc.z -= dz * 0.35;
    if (nc.z <= 0.25) nc.z = 3.8;
    const sx = vpX + (nc.x / nc.z) * viewW * 0.45;
    const sy = vpY + (nc.y / nc.z) * viewH * 0.38;
    const rad = Math.min(viewW * 0.5, (140 / nc.z));
    const ng = ctx.createRadialGradient(sx, sy, 8, sx, sy, rad);
    ng.addColorStop(0, nc.tint === 0 ? sector.nebulaA : sector.nebulaB);
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.beginPath();
    ctx.arc(sx, sy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. TRUE 3D PERSPECTIVE HYPERSPACE STARFIELD (stars rush TOWARD camera with radial motion streaks!)
  const projScale = Math.max(viewW, viewH) * 0.58;
  ctx.lineCap = 'round';
  for (const st of warpStars) {
    st.prevZ = st.z;
    st.z -= dz * (0.9 + st.size * 0.22);
    if (st.z <= 0.08) {
      const fresh = makeWarpStar(false);
      st.x = fresh.x; st.y = fresh.y; st.z = fresh.z; st.prevZ = fresh.z + 0.04;
      continue;
    }
    const sx = vpX + (st.x / st.z) * projScale;
    const sy = vpY + (st.y / st.z) * projScale;
    if (sx < -60 || sx > viewW + 60 || sy < -60 || sy > viewH + 60) {
      const fresh = makeWarpStar(false);
      st.x = fresh.x; st.y = fresh.y; st.z = fresh.z; st.prevZ = fresh.z + 0.04;
      continue;
    }
    const streakZ = Math.min(4.2, st.prevZ + dz * (isSlingshot ? 4.2 : isFever ? 3.2 : 1.7));
    const px = vpX + (st.x / streakZ) * projScale;
    const py = vpY + (st.y / streakZ) * projScale;

    const proximity = Math.min(1, Math.max(0.15, 1.35 - st.z / 3.4));
    ctx.strokeStyle = isSlingshot ? '#9EFFDC' : st.hue;
    ctx.globalAlpha = proximity;
    ctx.lineWidth = Math.max(1, st.size * (0.8 + proximity * (isSlingshot ? 2.4 : 1.5)));
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(sx, sy);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  // 4. Radiant Horizon Cosmic Core / Ringed Giant (Sector 3)
  const orbR = Math.min(viewW * 0.20, 118);
  const orbY = vpY - orbR * 0.14;
  const halo = ctx.createRadialGradient(vpX, orbY, orbR * 0.2, vpX, orbY, orbR * 2.1);
  halo.addColorStop(0, isSlingshot ? 'rgba(90, 255, 210, 0.55)' : 'rgba(255, 218, 130, 0.48)');
  halo.addColorStop(0.55, 'rgba(255, 79, 216, 0.18)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(vpX, orbY, orbR * 2.1, 0, Math.PI * 2);
  ctx.fill();

  const sg = ctx.createRadialGradient(vpX - orbR * 0.2, orbY - orbR * 0.2, orbR * 0.1, vpX, orbY, orbR);
  if (sector.id === 'emerald_nebula') {
    sg.addColorStop(0, '#E8FFF6'); sg.addColorStop(0.5, '#3BFFB8'); sg.addColorStop(1, '#086E78');
  } else if (sector.id === 'ringed_giant') {
    sg.addColorStop(0, '#FFD4FF'); sg.addColorStop(0.45, '#A952FF'); sg.addColorStop(1, '#2D0E6E');
  } else if (sector.id === 'aurora_core') {
    sg.addColorStop(0, '#FFFFFF'); sg.addColorStop(0.45, '#86F4FF'); sg.addColorStop(1, '#A445FF');
  } else {
    sg.addColorStop(0, '#FFFAD0'); sg.addColorStop(0.5, '#FFBE42'); sg.addColorStop(1, '#E83288');
  }
  ctx.fillStyle = sg;
  ctx.beginPath();
  ctx.arc(vpX, orbY, orbR, 0, Math.PI * 2);
  ctx.fill();

  // 5. RUSHING DEEP-SPACE SKYBOX PLANETS & MOONS (scale up & sweep past left/right flanks!)
  const sortedPlanets = [...skyboxPlanets].sort((a, b) => b.z - a.z);
  for (const pl of sortedPlanets) {
    pl.z -= dz * 0.52;
    if (pl.z <= 0.24) {
      const fresh = makeSkyboxPlanet(4.4 + Math.random() * 0.8);
      pl.side = fresh.side; pl.x = fresh.x; pl.y = fresh.y; pl.z = fresh.z; pl.baseR = fresh.baseR; pl.theme = fresh.theme;
      continue;
    }
    const sx = vpX + (pl.x / pl.z) * viewW * 0.34;
    const sy = vpY + (pl.y / pl.z) * viewH * 0.28;
    const r = Math.min(130, pl.baseR / pl.z);
    if (r < 4 || sx < -r * 2.2 || sx > viewW + r * 2.2) continue;

    ctx.save();
    ctx.translate(sx, sy);
    ctx.globalAlpha = Math.min(1, Math.max(0.25, (4.6 - pl.z) * 0.5));
    const th = pl.theme;

    if (th.kind === 'ringed') {
      ctx.strokeStyle = th.ring;
      ctx.lineWidth = Math.max(2, r * 0.16);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.75, r * 0.42, -0.24, Math.PI, Math.PI * 2);
      ctx.stroke();
    }

    const pg = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    pg.addColorStop(0, th.c0);
    pg.addColorStop(0.45, th.c1);
    pg.addColorStop(0.82, th.c2);
    pg.addColorStop(1, th.c3);
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();

    if (th.kind === 'moon') {
      ctx.fillStyle = 'rgba(22, 36, 82, 0.36)';
      ctx.beginPath(); ctx.arc(-r * 0.28, -r * 0.12, r * 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.arc(r * 0.22, r * 0.22, r * 0.16, 0, Math.PI * 2); ctx.fill();
    }

    if (th.kind === 'ringed') {
      ctx.strokeStyle = th.ring;
      ctx.lineWidth = Math.max(2.2, r * 0.18);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 1.75, r * 0.42, -0.24, 0, Math.PI);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Smooth horizon atmospheric bloom blending seamlessly into the 3D warp skybox
  const bloom = ctx.createLinearGradient(0, vpY - 34, 0, vpY + 54);
  bloom.addColorStop(0, 'rgba(0,0,0,0)');
  bloom.addColorStop(0.45, isSlingshot ? 'rgba(59, 255, 156, 0.22)' : isFever ? 'rgba(255, 214, 90, 0.24)' : 'rgba(123, 248, 255, 0.16)');
  bloom.addColorStop(1, 'rgba(8, 4, 24, 0)');
  ctx.fillStyle = bloom;
  ctx.fillRect(0, vpY - 34, viewW, 88);
}

// --- NEON-GLASS STAR-HIGHWAY ---
function drawStarHighway(dist, sector, isFever, isSlingshot) {
  const maxZ = 92;
  const steps = 30;
  const leftPts = [];
  const rightPts = [];
  for (let i = 0; i <= steps; i++) {
    const z = (i / steps) * maxZ;
    leftPts.push(project(-0.62, 0, z));
    rightPts.push(project(2.62, 0, z));
  }

  // Dark obsidian-glass perspective deck
  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i <= steps; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
  for (let i = steps; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
  ctx.closePath();
  const deckGrad = ctx.createLinearGradient(0, leftPts[steps].y, 0, leftPts[0].y);
  deckGrad.addColorStop(0, 'rgba(34, 20, 82, 0.78)');
  deckGrad.addColorStop(0.5, 'rgba(12, 8, 36, 0.90)');
  deckGrad.addColorStop(1, 'rgba(6, 4, 20, 0.96)');
  ctx.fillStyle = deckGrad;
  ctx.fill();

  // Glass tile perspective cross-lines rushing toward camera
  const tieSpacing = 3.2;
  const tieOffset = dist % tieSpacing;
  for (let z = maxZ; z >= 0.4; z -= tieSpacing) {
    const tz = z - tieOffset;
    if (tz < 0.2) continue;
    const pL = project(-0.58, 0, tz);
    const pR = project(2.58, 0, tz);
    const alpha = Math.max(0.08, Math.min(0.55, 1 - tz / maxZ));
    ctx.strokeStyle = isSlingshot
      ? `rgba(59, 255, 156, ${alpha.toFixed(2)})`
      : isFever
      ? `rgba(255, 214, 90, ${alpha.toFixed(2)})`
      : sector.tieGlow;
    ctx.lineWidth = Math.max(1, 2.4 * pL.scale);
    ctx.beginPath();
    ctx.moveTo(pL.x, pL.y);
    ctx.lineTo(pR.x, pR.y);
    ctx.stroke();
  }

  // Rhythmic passing side energy pylons & light arches rushing past camera!
  const pylonSpacing = 22;
  const pylonOffset = dist % pylonSpacing;
  for (let z = maxZ; z >= 1.5; z -= pylonSpacing) {
    const pz = z - pylonOffset;
    if (pz < 0.8 || pz > maxZ) continue;
    const bL = project(-0.74, -0.25, pz);
    const tL = project(-0.88, 2.8, pz);
    const bR = project(2.74, -0.25, pz);
    const tR = project(2.88, 2.8, pz);

    ctx.strokeStyle = sector.pylonGlow;
    ctx.lineWidth = Math.max(1.5, 4.8 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(bL.x, bL.y); ctx.lineTo(tL.x, tL.y);
    ctx.moveTo(bR.x, bR.y); ctx.lineTo(tR.x, tR.y);
    ctx.stroke();

    // Glowing beacon orb atop each pylon
    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(tL.x, tL.y, Math.max(1.6, 4.8 * bL.scale), 0, Math.PI * 2);
    ctx.arc(tR.x, tR.y, Math.max(1.6, 4.8 * bR.scale), 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp luminous lane dividers (at 0.5 & 1.5)
  for (const divX of [0.5, 1.5]) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = project(divX, 0.01, (i / steps) * maxZ);
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = 'rgba(180, 240, 255, 0.36)';
    ctx.lineWidth = 2.2;
    ctx.stroke();
  }

  // Radiant outer neon-glass energy guardrails + rhythmic traveling energy pulse packets
  const railCol = isSlingshot ? '#3BFF9C' : isFever ? '#FFD13B' : sector.railGlow;
  for (const pts of [leftPts, rightPts]) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = railCol;
    ctx.lineWidth = 4.5;
    ctx.shadowColor = railCol;
    ctx.shadowBlur = 16;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
  const pulseSpacing = 28;
  const pulseOffset = (dist * 1.35) % pulseSpacing;
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 3.2;
  for (let z = maxZ; z >= 2; z -= pulseSpacing) {
    const pz = z - pulseOffset;
    if (pz < 1 || pz > maxZ - 5) continue;
    for (const sideX of [-0.62, 2.62]) {
      const p0 = project(sideX, 0.02, pz);
      const p1 = project(sideX, 0.02, pz + 4.5);
      ctx.beginPath(); ctx.moveTo(p0.x, p0.y); ctx.lineTo(p1.x, p1.y); ctx.stroke();
    }
  }
}

// --- 3D-SHADED SPACESHIP OBSTACLES (Vanguard Cruiser, Cargo Freighter, Delta Interceptor) ---
function drawSpaceshipObstacle(o) {
  const zFront = Math.max(0.2, o.z);
  const zBack = o.z + o.len;
  const fL = project(o.lane - 0.42, 0.12, zFront);
  const fR = project(o.lane + 0.42, 0.12, zFront);
  const bL = project(o.lane - 0.36, 0.18, zBack);
  const bR = project(o.lane + 0.36, 0.18, zBack);
  const fC = project(o.lane, 0.15, zFront);
  const fTop = project(o.lane, 1.38, zFront);
  const bTop = project(o.lane, 1.48, zBack);

  const w = Math.max(10, Math.abs(fR.x - fL.x));
  const h = Math.max(10, fC.groundY - fTop.y);
  const sc = fC.scale;

  // Grounded neon-glass deck reflection + soft shadow pool + subtle rear stern ion glow
  const underCol = o.variant === 'interceptor' ? 'rgba(255, 59, 122, 0.44)' : o.variant === 'freighter' ? 'rgba(255, 190, 60, 0.40)' : 'rgba(34, 242, 255, 0.44)';
  const refG = ctx.createRadialGradient(fC.x, fC.groundY, 2, fC.x, fC.groundY, w * 0.72);
  refG.addColorStop(0, underCol);
  refG.addColorStop(0.65, 'rgba(0, 0, 0, 0.42)');
  refG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = refG;
  ctx.beginPath();
  ctx.ellipse(fC.x, fC.groundY, w * 0.72, Math.max(5, 18 * sc), 0, 0, Math.PI * 2);
  ctx.fill();

  // Subtle rear ion-exhaust glow peeking from stern
  const sternG = ctx.createRadialGradient(bTop.x, bTop.y + h * 0.2, 1, bTop.x, bTop.y + h * 0.2, w * 0.38);
  sternG.addColorStop(0, o.variant === 'interceptor' ? 'rgba(255, 80, 160, 0.65)' : 'rgba(90, 245, 255, 0.55)');
  sternG.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = sternG;
  ctx.beginPath();
  ctx.arc(bTop.x, bTop.y + h * 0.2, w * 0.38, 0, Math.PI * 2);
  ctx.fill();
  const strobeOn = Math.sin(animTime * 11 + o.id * 1.7) > 0;

  if (o.variant === 'cruiser') {
    // 1. VANGUARD SPACE CRUISER — obsidian-titanium hull, swept wings, cyan bridge canopy, twin plasma intakes
    // Swept side wings with strobes
    ctx.fillStyle = '#1E284C';
    ctx.strokeStyle = '#5AE8FF';
    ctx.lineWidth = Math.max(1, 2 * sc);
    ctx.beginPath();
    ctx.moveTo(fL.x - w * 0.16, fC.y - h * 0.25);
    ctx.lineTo(fR.x + w * 0.16, fC.y - h * 0.25);
    ctx.lineTo(bR.x + w * 0.08, bL.y - h * 0.45);
    ctx.lineTo(bL.x - w * 0.08, bL.y - h * 0.45);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Pulsing wingtip navigation strobes
    ctx.fillStyle = strobeOn ? '#FF5A2E' : '#7BF8FF';
    ctx.shadowColor = strobeOn ? '#FF5A2E' : '#22F2FF';
    ctx.shadowBlur = 10 * sc;
    ctx.beginPath();
    ctx.arc(fL.x - w * 0.14, fC.y - h * 0.25, Math.max(2.2, 4.8 * sc), 0, Math.PI * 2);
    ctx.arc(fR.x + w * 0.14, fC.y - h * 0.25, Math.max(2.2, 4.8 * sc), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Upper tapered hull roof with metallic 3D specular ridge
    const roofG = ctx.createLinearGradient(0, bTop.y, 0, fC.y);
    roofG.addColorStop(0, '#5A78A8');
    roofG.addColorStop(0.5, '#2A3966');
    roofG.addColorStop(1, '#121834');
    ctx.fillStyle = roofG;
    ctx.beginPath();
    ctx.moveTo(fL.x, fC.y - h * 0.45);
    ctx.lineTo(fC.x, fTop.y);
    ctx.lineTo(fR.x, fC.y - h * 0.45);
    ctx.lineTo(bR.x, bTop.y + h * 0.15);
    ctx.lineTo(bL.x, bTop.y + h * 0.15);
    ctx.closePath();
    ctx.fill();

    // Front metallic fuselage face
    const faceG = ctx.createLinearGradient(fL.x, fTop.y, fR.x, fC.y);
    faceG.addColorStop(0, '#3C5082');
    faceG.addColorStop(0.5, '#1D274C');
    faceG.addColorStop(1, '#0F1530');
    ctx.fillStyle = faceG;
    ctx.beginPath();
    ctx.moveTo(fL.x, fC.y);
    ctx.lineTo(fL.x + w * 0.1, fTop.y + h * 0.25);
    ctx.lineTo(fC.x, fTop.y);
    ctx.lineTo(fR.x - w * 0.1, fTop.y + h * 0.25);
    ctx.lineTo(fR.x, fC.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#7BF8FF';
    ctx.lineWidth = Math.max(1.2, 2.2 * sc);
    ctx.stroke();

    // Recessed cyan bridge cockpit canopy + crisp specular glass reflection streak
    ctx.fillStyle = '#18D8FF';
    ctx.shadowColor = '#22F2FF';
    ctx.shadowBlur = 12 * sc;
    ctx.beginPath();
    ctx.moveTo(fC.x - w * 0.26, fTop.y + h * 0.36);
    ctx.lineTo(fC.x, fTop.y + h * 0.18);
    ctx.lineTo(fC.x + w * 0.26, fTop.y + h * 0.36);
    ctx.lineTo(fC.x + w * 0.18, fTop.y + h * 0.52);
    ctx.lineTo(fC.x - w * 0.18, fTop.y + h * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = Math.max(1, 2 * sc);
    ctx.beginPath();
    ctx.moveTo(fC.x - w * 0.12, fTop.y + h * 0.34);
    ctx.lineTo(fC.x + w * 0.06, fTop.y + h * 0.24);
    ctx.stroke();
    // Crisp directional specular spine highlight
    ctx.strokeStyle = 'rgba(210, 245, 255, 0.65)';
    ctx.beginPath();
    ctx.moveTo(fC.x, fTop.y);
    ctx.lineTo(bTop.x, bTop.y + h * 0.15);
    ctx.stroke();

    // Twin glowing front plasma intakes
    ctx.fillStyle = '#FFE47A';
    ctx.beginPath();
    ctx.roundRect(fL.x + w * 0.12, fC.y - h * 0.26, w * 0.2, h * 0.14, 3 * sc);
    ctx.roundRect(fR.x - w * 0.32, fC.y - h * 0.26, w * 0.2, h * 0.14, 3 * sc);
    ctx.fill();
  } else if (o.variant === 'freighter') {
    // 2. HEAVY CARGO FREIGHTER — wide armored hull, segmented pods, caution strips, searchlights
    // Top armored cargo deck
    ctx.fillStyle = '#383254';
    ctx.beginPath();
    ctx.moveTo(fL.x, fTop.y + h * 0.08);
    ctx.lineTo(fR.x, fTop.y + h * 0.08);
    ctx.lineTo(bR.x, bTop.y);
    ctx.lineTo(bL.x, bTop.y);
    ctx.closePath();
    ctx.fill();

    // Front armored bulkhead
    const fg = ctx.createLinearGradient(0, fTop.y, 0, fC.y);
    fg.addColorStop(0, '#5A507A');
    fg.addColorStop(0.55, '#2C2648');
    fg.addColorStop(1, '#16122A');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.roundRect(fL.x, fTop.y + h * 0.06, w, h * 0.94, 6 * sc);
    ctx.fill();
    ctx.strokeStyle = '#FFD13B';
    ctx.lineWidth = Math.max(1.2, 2.4 * sc);
    ctx.stroke();

    // Amber caution hazard strip across front bumper
    ctx.fillStyle = '#FFB703';
    ctx.fillRect(fL.x + w * 0.06, fC.y - h * 0.2, w * 0.88, h * 0.12);
    ctx.fillStyle = '#181028';
    for (let i = 0; i < 4; i++) {
      ctx.fillRect(fL.x + w * (0.14 + i * 0.2), fC.y - h * 0.2, w * 0.08, h * 0.12);
    }

    // Recessed armored bridge viewport + glass reflection glint
    ctx.fillStyle = '#FF9E2C';
    ctx.fillRect(fL.x + w * 0.18, fTop.y + h * 0.22, w * 0.64, h * 0.18);
    ctx.fillStyle = 'rgba(255, 250, 220, 0.72)';
    ctx.fillRect(fL.x + w * 0.22, fTop.y + h * 0.25, w * 0.24, h * 0.05);

    // Twin forward searchlight cones
    ctx.fillStyle = '#FFFDF0';
    ctx.shadowColor = '#FFE47A';
    ctx.shadowBlur = 14 * sc;
    ctx.beginPath();
    ctx.arc(fL.x + w * 0.22, fC.y - h * 0.36, Math.max(2.5, 6 * sc), 0, Math.PI * 2);
    ctx.arc(fR.x - w * 0.22, fC.y - h * 0.36, Math.max(2.5, 6 * sc), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  } else {
    // 3. DELTA INTERCEPTOR — razor-sharp crimson/violet wedge fighter, angled stabilizers, dual ion headlights
    // Angled delta wings
    const wg = ctx.createLinearGradient(fL.x, fTop.y, fR.x, fC.y);
    wg.addColorStop(0, '#FF2E78');
    wg.addColorStop(0.5, '#6A149E');
    wg.addColorStop(1, '#FF2E78');
    ctx.fillStyle = wg;
    ctx.beginPath();
    ctx.moveTo(fC.x, fTop.y + h * 0.08);
    ctx.lineTo(fR.x + w * 0.14, fC.y - h * 0.08);
    ctx.lineTo(fC.x, fC.y + h * 0.04);
    ctx.lineTo(fL.x - w * 0.14, fC.y - h * 0.08);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FF94C8';
    ctx.lineWidth = Math.max(1.2, 2.4 * sc);
    ctx.stroke();

    // Central armored spine receding back
    ctx.fillStyle = '#2B0A4E';
    ctx.beginPath();
    ctx.moveTo(fC.x - w * 0.24, fC.y - h * 0.2);
    ctx.lineTo(fC.x, fTop.y);
    ctx.lineTo(fC.x + w * 0.24, fC.y - h * 0.2);
    ctx.lineTo(bTop.x, bTop.y);
    ctx.closePath();
    ctx.fill();

    // Razor cyan visor cockpit + crisp glass glint + wingtip strobes
    ctx.fillStyle = '#7BF8FF';
    ctx.beginPath();
    ctx.moveTo(fC.x, fTop.y + h * 0.18);
    ctx.lineTo(fC.x + w * 0.18, fTop.y + h * 0.5);
    ctx.lineTo(fC.x, fTop.y + h * 0.62);
    ctx.lineTo(fC.x - w * 0.18, fTop.y + h * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.92)';
    ctx.lineWidth = Math.max(1, 1.8 * sc);
    ctx.beginPath();
    ctx.moveTo(fC.x - w * 0.06, fTop.y + h * 0.36);
    ctx.lineTo(fC.x + w * 0.04, fTop.y + h * 0.25);
    ctx.stroke();
    ctx.fillStyle = strobeOn ? '#FFFFFF' : '#FF3B7A';
    ctx.beginPath();
    ctx.arc(fL.x - w * 0.12, fC.y - h * 0.08, Math.max(1.8, 3.8 * sc), 0, Math.PI * 2);
    ctx.arc(fR.x + w * 0.12, fC.y - h * 0.08, Math.max(1.8, 3.8 * sc), 0, Math.PI * 2);
    ctx.fill();

    // Dual pulsing ion-core headlights
    ctx.fillStyle = '#FFFFFF';
    ctx.shadowColor = '#FF3B7A';
    ctx.shadowBlur = 14 * sc;
    ctx.beginPath();
    ctx.arc(fC.x - w * 0.28, fC.y - h * 0.18, Math.max(2.5, 5.5 * sc), 0, Math.PI * 2);
    ctx.arc(fC.x + w * 0.28, fC.y - h * 0.18, Math.max(2.5, 5.5 * sc), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
  }
}

function drawObstacle(o) {
  if (o.z > 90 || o.z + o.len < -2) return;

  if (o.type === 'ship') {
    drawSpaceshipObstacle(o);
    return;
  }

  if (o.type === 'low') {
    // Low Plasma Laser Barrier — twin metallic emitter pylons + pulsing amber/coral laser beams + upward ^ chevron
    const pL = project(o.lane - 0.44, 0, o.z);
    const pR = project(o.lane + 0.44, 0, o.z);
    const tL = project(o.lane - 0.44, 0.92, o.z);
    const tR = project(o.lane + 0.44, 0.92, o.z);

    // Translucent plasma field
    ctx.fillStyle = 'rgba(255, 98, 48, 0.28)';
    ctx.beginPath();
    ctx.moveTo(tL.x, tL.y); ctx.lineTo(tR.x, tR.y); ctx.lineTo(pR.x, pR.y); ctx.lineTo(pL.x, pL.y);
    ctx.closePath();
    ctx.fill();

    // 3 pulsing horizontal laser beams
    const pulse = 0.78 + 0.22 * Math.sin(animTime * 18 + o.id);
    ctx.strokeStyle = `rgba(255, 198, 80, ${pulse.toFixed(2)})`;
    ctx.shadowColor = '#FF6833';
    ctx.shadowBlur = 12 * pL.scale;
    ctx.lineWidth = Math.max(1.8, 4.2 * pL.scale);
    for (const frac of [0.18, 0.5, 0.82]) {
      const yL = lerp(pL.y, tL.y, frac);
      const yR = lerp(pR.y, tR.y, frac);
      ctx.beginPath(); ctx.moveTo(pL.x, yL); ctx.lineTo(pR.x, yR); ctx.stroke();
    }
    ctx.shadowBlur = 0;

    // Metallic emitter pylons flanking the lane
    ctx.strokeStyle = '#C8D8F8';
    ctx.lineWidth = Math.max(2.5, 6 * pL.scale);
    ctx.beginPath();
    ctx.moveTo(pL.x, pL.y); ctx.lineTo(tL.x, tL.y);
    ctx.moveTo(pR.x, pR.y); ctx.lineTo(tR.x, tR.y);
    ctx.stroke();

    // Upward ^ holo-chevron
    const cx = (tL.x + tR.x) * 0.5;
    const cy = (tL.y + pL.y) * 0.5;
    const sz = Math.max(4, 11 * pL.scale);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, 2.8 * pL.scale);
    ctx.beginPath();
    ctx.moveTo(cx - sz, cy + sz * 0.35);
    ctx.lineTo(cx, cy - sz * 0.45);
    ctx.lineTo(cx + sz, cy + sz * 0.35);
    ctx.stroke();
    return;
  }

  if (o.type === 'high') {
    // High Orbital Laser Gate — tall cyber-gantry arch + armored upper beam + downward v chevron + clear space underneath
    const bL = project(o.lane - 0.44, 0, o.z);
    const bR = project(o.lane + 0.44, 0, o.z);
    const mL = project(o.lane - 0.44, 1.05, o.z);
    const mR = project(o.lane + 0.44, 1.05, o.z);
    const tL = project(o.lane - 0.44, 2.15, o.z);
    const tR = project(o.lane + 0.44, 2.15, o.z);

    // Tall cyber-gantry side pillars
    ctx.strokeStyle = '#8A7CFF';
    ctx.lineWidth = Math.max(2.2, 5.5 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(bL.x, bL.y); ctx.lineTo(tL.x, tL.y);
    ctx.moveTo(bR.x, bR.y); ctx.lineTo(tR.x, tR.y);
    ctx.stroke();

    // Upper armored cyber-gantry beam
    const sg = ctx.createLinearGradient(0, tL.y, 0, mL.y);
    sg.addColorStop(0, '#FF4FD8');
    sg.addColorStop(0.55, '#6E1EDB');
    sg.addColorStop(1, '#260C68');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(tL.x, tL.y); ctx.lineTo(tR.x, tR.y); ctx.lineTo(mR.x, mR.y); ctx.lineTo(mL.x, mL.y);
    ctx.closePath();
    ctx.fill();

    // Clear glowing cyan underside bar (instantly signals slide under!)
    ctx.strokeStyle = '#22F2FF';
    ctx.shadowColor = '#22F2FF';
    ctx.shadowBlur = 12 * bL.scale;
    ctx.lineWidth = Math.max(1.8, 3.6 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(mL.x, mL.y); ctx.lineTo(mR.x, mR.y);
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Downward v holo-chevron
    const cx = (mL.x + mR.x) * 0.5;
    const cy = (tL.y + mL.y) * 0.5;
    const sz = Math.max(4, 10 * bL.scale);
    ctx.strokeStyle = '#7BF8FF';
    ctx.lineWidth = Math.max(1.5, 2.8 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(cx - sz, cy - sz * 0.35);
    ctx.lineTo(cx, cy + sz * 0.45);
    ctx.lineTo(cx + sz, cy - sz * 0.35);
    ctx.stroke();
  }
}

function drawSlingshotRing(ring) {
  if (ring.z > 90 || ring.z < -1.5) return;
  const bob = Math.sin(animTime * 4.5 + ring.id) * 0.1;
  const p = project(ring.lane, ring.y + bob, ring.z);
  const rx = Math.max(10, 38 * p.scale);
  const ry = rx * 0.88;

  ctx.strokeStyle = 'rgba(59, 255, 156, 0.45)';
  ctx.lineWidth = Math.max(1, 2.2 * p.scale);
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, rx * 0.72, rx * 0.22, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.shadowColor = '#3BFF9C';
  ctx.shadowBlur = 18 * p.scale;
  ctx.strokeStyle = '#3BFF9C';
  ctx.lineWidth = Math.max(2.5, 7 * p.scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#E6FFFF';
  ctx.lineWidth = Math.max(1.2, 2.8 * p.scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
  ctx.stroke();

  for (let i = 0; i < 3; i++) {
    const a = animTime * 4 + (i * Math.PI * 2) / 3;
    ctx.fillStyle = '#FFE87A';
    ctx.beginPath();
    ctx.arc(Math.cos(a) * rx, Math.sin(a) * ry, Math.max(2, 4.2 * p.scale), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawStarCoin(c) {
  if (c.z > 88 || c.z < -1.5) return;
  const p = project(c.x, c.y + Math.sin(animTime * 6 + c.id) * 0.08, c.z);
  const r = Math.max(3, 14 * p.scale);
  const spin = Math.max(0.35, Math.abs(Math.cos(animTime * 5 + c.id * 0.7)));

  ctx.fillStyle = 'rgba(255, 209, 59, 0.28)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, r * 1.15, r * 0.36, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(spin, 1);
  const cg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  cg.addColorStop(0, '#FFFDF0');
  cg.addColorStop(0.5, '#FFD13B');
  cg.addColorStop(1, '#D97200');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFF9D6';
  ctx.lineWidth = Math.max(1, 2 * p.scale);
  ctx.stroke();

  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.58); ctx.lineTo(r * 0.18, -r * 0.18);
  ctx.lineTo(r * 0.58, 0); ctx.lineTo(r * 0.18, r * 0.18);
  ctx.lineTo(0, r * 0.58); ctx.lineTo(-r * 0.18, r * 0.18);
  ctx.lineTo(-r * 0.58, 0); ctx.lineTo(-r * 0.18, -r * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPickup(pk) {
  if (pk.z > 88 || pk.z < -1.5) return;
  const bob = Math.sin(animTime * 5 + pk.id) * 0.14;
  const p = project(pk.lane, pk.y + bob, pk.z);
  const r = Math.max(6, 20 * p.scale);
  const colors = { magnet: '#FF4FD8', shield: '#22F2FF', jet: '#FF6B35', multiplier: '#FFD13B' };
  const col = colors[pk.kind] || '#22F2FF';

  ctx.save();
  ctx.shadowColor = col;
  ctx.shadowBlur = 16;
  ctx.fillStyle = col;
  ctx.beginPath();
  ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = Math.max(1.5, 2.6 * p.scale);
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.fillStyle = '#0D0624';
  ctx.font = `700 ${Math.round(r * 1.05)}px Fredoka, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const sym = pk.kind === 'magnet' ? 'M' : pk.kind === 'shield' ? 'S' : pk.kind === 'jet' ? 'J' : '2X';
  ctx.fillText(sym, p.x, p.y + 1);
  ctx.restore();
}

function drawRunner() {
  const runner = getEquippedRunner();
  const board = getEquippedBoard();
  const laneX = engine ? engine.laneX : 1 + Math.sin(animTime * 1.1) * 0.35;
  const jumpY = engine ? engine.jumpY : 0.12 + Math.abs(Math.sin(animTime * 3.4)) * 0.1;
  const isRolling = engine ? engine.rollTimer > 0 : false;
  const isShield = engine ? engine.shieldTimer > 0 || engine.invincibleTimer > 0 : false;
  const isJet = engine ? engine.jetTimer > 0 : false;
  const isFever = engine ? engine.feverTimer > 0 : false;
  const isSlingshot = engine ? engine.slingshotTimer > 0 : false;
  const isDying = engine ? engine.phase === 'dying' : false;
  const deathProgress = isDying ? Math.min(1, engine.deathTimer / DEATH_TIMING.TOTAL_SEC) : 0;

  if (isDying && deathProgress > 0.42) return;

  const lean = engine ? (engine.lane - engine.laneX) * 0.36 + engine.edgeBounceDir * engine.edgeBounce * 0.6 : Math.cos(animTime * 1.1) * 0.12;
  const p = project(laneX, jumpY, 0.55);
  const s = p.scale * 1.12 * (isDying ? 1 + deathProgress * 0.45 : 1);

  ctx.save();
  if (isDying) ctx.globalAlpha = Math.max(0, 1 - deathProgress / 0.42);

  const shadowScale = Math.max(0.35, 1 - jumpY * 0.18);
  // Tapering dual hoverboard plasma ribbon wake on obsidian-glass highway
  const wakeCol = isSlingshot ? 'rgba(59, 255, 156, 0.58)' : isFever ? 'rgba(255, 209, 59, 0.58)' : 'rgba(34, 242, 255, 0.45)';
  const wakeLen = (isSlingshot || isFever ? 115 : 72) * s;
  const wakeG = ctx.createLinearGradient(p.x, p.groundY, p.x, p.groundY + wakeLen);
  wakeG.addColorStop(0, wakeCol);
  wakeG.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = wakeG;
  ctx.beginPath();
  ctx.moveTo(p.x - 18 * s * shadowScale, p.groundY);
  ctx.lineTo(p.x + 18 * s * shadowScale, p.groundY);
  ctx.lineTo(p.x + 4 * s, p.groundY + wakeLen);
  ctx.lineTo(p.x - 4 * s, p.groundY + wakeLen);
  ctx.closePath();
  ctx.fill();

  // Luminous hoverboard under-glow pool on deck
  ctx.fillStyle = wakeCol;
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, 32 * s * shadowScale, 11 * s * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  // Speed-aura shimmer ring during Slingshot Surge or Fever Overdrive
  if (isSlingshot || isFever) {
    const auraR = (54 + Math.sin(animTime * 18) * 5) * s;
    const auraG = ctx.createRadialGradient(p.x, p.y - 38 * s, auraR * 0.35, p.x, p.y - 38 * s, auraR);
    auraG.addColorStop(0, 'rgba(0,0,0,0)');
    auraG.addColorStop(0.7, isSlingshot ? 'rgba(59, 255, 156, 0.32)' : 'rgba(255, 209, 59, 0.34)');
    auraG.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = auraG;
    ctx.beginPath();
    ctx.arc(p.x, p.y - 38 * s, auraR, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.translate(p.x, p.y);
  ctx.rotate(lean);

  drawSpaceCharacter(ctx, runner, {
    s,
    t: animTime,
    isRolling,
    isJumping: jumpY > 0.25,
    isJet,
    isFever,
    isSlingshot,
    isShield,
    board,
    showBoard: true,
  });

  ctx.restore();
}

function drawEffects(dt) {
  for (let i = shockwaves.length - 1; i >= 0; i--) {
    const sw = shockwaves[i];
    sw.life -= dt;
    if (sw.life <= 0) { shockwaves.splice(i, 1); continue; }
    const t = 1 - sw.life / sw.maxLife;
    const r = lerp(14, sw.maxR, 1 - Math.pow(1 - t, 3));
    ctx.save();
    ctx.globalAlpha = (1 - t) * 0.85;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = Math.max(1.5, 6 * (1 - t));
    ctx.beginPath();
    ctx.arc(sw.x, sw.y, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += (pt.shard ? 180 : 380) * dt;
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    if (pt.shard) {
      pt.rot += pt.vrot * dt;
      ctx.translate(pt.x, pt.y);
      ctx.rotate(pt.rot);
      ctx.beginPath();
      ctx.moveTo(0, -pt.r * 1.4); ctx.lineTo(pt.r * 0.8, 0);
      ctx.lineTo(0, pt.r * 1.4); ctx.lineTo(-pt.r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  for (let i = popups.length - 1; i >= 0; i--) {
    const pop = popups[i];
    pop.life -= dt;
    if (pop.life <= 0) { popups.splice(i, 1); continue; }
    pop.y -= 52 * dt;
    ctx.globalAlpha = Math.min(1, pop.life / 0.35);
    ctx.font = '700 20px Fredoka, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#14082E';
    ctx.strokeText(pop.text, pop.x, pop.y);
    ctx.fillStyle = pop.color;
    ctx.fillText(pop.text, pop.x, pop.y);
  }
  ctx.globalAlpha = 1;
}

// --- Main 60fps Game Loop ---
let lastFrame = performance.now();
function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrame) / 1000));
  lastFrame = now;
  animTime += dt;
  frameCount += 1;

  if (mode === 'playing' && engine) {
    engine.step(dt);
    processEngineEvents();
    syncHudUI();
  }

  if (toastTimer > 0) { toastTimer -= dt; if (toastTimer <= 0) globalToast.classList.add('hidden'); }
  if (hudToastTimer > 0) { hudToastTimer -= dt; if (hudToastTimer <= 0) hudToast.classList.add('hidden'); }
  if (sectorBannerTimer > 0) { sectorBannerTimer -= dt; if (sectorBannerTimer <= 0) sectorBanner.classList.add('hidden'); }
  if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 1.5);

  ctx.save();
  if (shakeTimer > 0) {
    shakeTimer -= dt;
    ctx.translate((Math.random() - 0.5) * shakeMag * 2, (Math.random() - 0.5) * shakeMag * 2);
    if (shakeTimer <= 0) shakeMag = 0;
  }

  const sector = getBlendedSector();
  const isFever = !!(engine && engine.feverTimer > 0);
  const isSlingshot = !!(engine && engine.slingshotTimer > 0);
  const dist = engine ? engine.distance : animTime * 16;

  updateAndDrawHyperspaceWorld(dt, sector, isFever, isSlingshot);
  drawStarHighway(dist, sector, isFever, isSlingshot);

  if (engine) {
    const drawList = [];
    for (const o of engine.obstacles) drawList.push({ z: o.z + o.len * 0.5, fn: () => drawObstacle(o) });
    for (const r of engine.rings) drawList.push({ z: r.z, fn: () => drawSlingshotRing(r) });
    for (const c of engine.coins) drawList.push({ z: c.z, fn: () => drawStarCoin(c) });
    for (const pk of engine.pickups) drawList.push({ z: pk.z, fn: () => drawPickup(pk) });
    drawList.sort((a, b) => b.z - a.z);
    for (const item of drawList) item.fn();
  }

  drawRunner();
  drawEffects(dt);

  if (screenFlash > 0) {
    ctx.fillStyle = `rgba(${screenFlashColor}, ${(screenFlash * 0.34).toFixed(2)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  ctx.restore();
  drawHangarHeroShowcase();
  requestAnimationFrame(loop);
}

// Clean QA handle for visual & onboarding verification
window.__RAIL_RUSH__ = {
  isShortfallDeclinedThisRun: () => shortfallDeclinedThisRun,
  getOverlayLockoutMs: () => OVERLAY_INPUT_LOCKOUT_MS,
  getSave: () => save,
  getEngine: () => engine,
  getMode: () => mode,
  getFrameCount: () => frameCount,
  startRun,
  openHome,
  openShop,
  openGarage,
  openDaily,
  stageCosmicGameplayForQA: () => {
    if (!engine) return;
    engine.tutorialActive = false;
    save.tutorialSeen = true;
    save.firstCueSeen = true;
    engine.phase = 'running';
    engine.distance = 248;
    engine.score = 1420;
    engine.runCoins = 34;
    engine.combo = 6;
    engine.comboTimer = 3.0;
    engine.feverCharge = 68;
    engine.lane = 1;
    engine.laneX = 1;
    engine.jumpY = 0;
    engine.invincibleTimer = 2.0;
    // Stage all 3 Spaceship classes + Low Plasma Laser Barrier + High Orbital Laser Gate + Orbital Slingshot Ring!
    engine.obstacles = [
      { id: 901, type: 'ship', variant: 'cruiser', lane: 0, z: 14, len: 7.2, nearMissed: false },
      { id: 902, type: 'low', lane: 1, z: 25, len: 1.8, nearMissed: false },
      { id: 903, type: 'ship', variant: 'interceptor', lane: 2, z: 28, len: 7.2, nearMissed: false },
      { id: 904, type: 'high', lane: 0, z: 42, len: 2.2, nearMissed: false },
      { id: 905, type: 'ship', variant: 'freighter', lane: 2, z: 54, len: 7.2, nearMissed: false },
    ];
    engine.rings = [
      { id: 915, lane: 1, y: 1.65, z: 13, triggered: false },
    ];
    engine.coins = [
      { id: 910, lane: 1, x: 1, y: 0.55, z: 6.5, collected: false },
      { id: 911, lane: 1, x: 1, y: 1.15, z: 9.8, collected: false },
      { id: 912, lane: 1, x: 1, y: 1.65, z: 13, collected: false },
      { id: 913, lane: 1, x: 1, y: 1.15, z: 16.5, collected: false },
    ];
    engine.pickups = [
      { id: 920, kind: 'magnet', lane: 2, y: 0.9, z: 16, collected: false },
    ];
    syncHudUI();
  },
  stageSector2SlingshotForQA: () => {
    if (!engine) return;
    engine.sectorIndex = 1;
    engine.prevSectorIndex = 1;
    engine.sectorNumber = 2;
    engine.sectorBlend = 1;
    engine.distance = 524;
    engine.slingshotTimer = 2.4;
    engine.feverTimer = 6.5;
    engine.combo = 14;
    engine.comboTimer = 3.0;
    engine.shieldTimer = 8.0;
    engine.obstacles = [
      { id: 930, type: 'ship', variant: 'freighter', lane: 0, z: 18, len: 7.2, nearMissed: false },
      { id: 931, type: 'ship', variant: 'interceptor', lane: 2, z: 30, len: 7.2, nearMissed: false },
    ];
    showSectorBanner(2, 'EMERALD NEBULA');
    syncHudUI();
  },
  triggerDeathShatterForQA: () => {
    if (!engine) return;
    engine.phase = 'dying';
    engine.deathTimer = 0.22;
    engine.cameraPullback = 0.35;
    const pPos = project(engine.laneX, 0.8, 0.55);
    spawnShockwave(pPos.x, pPos.y - 16, '#7BF8FF', 190);
    spawnShockwave(pPos.x, pPos.y - 16, '#FF4FD8', 130);
    spawnParticles(pPos.x, pPos.y - 16, '#7BF8FF', 20, 220, true);
    spawnParticles(pPos.x, pPos.y - 16, '#FFD13B', 16, 180, true);
  },
  triggerReviveForQA: () => {
    if (!engine) return;
    engine.distance = 542;
    engine.score = 2840;
    engine.runCoins = 54;
    engine.phase = 'revive';
    showReviveModal({ distance: 542, score: 2840, reviveCost: ECONOMY.REVIVE_COST });
  },
};

syncHomeUI();
requestAnimationFrame(loop);
