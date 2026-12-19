// Rail Rush: Sky Runner (Build 2) — Cosmic Star-Bridge 2.5D/3D Renderer, Planets, Slingshot Rings, Warp Sectors & UI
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
    return {
      ...base,
      ...parsed,
      stock: { ...base.stock, ...(parsed.stock || {}) },
    };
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
let viewW = 440;
let viewH = 956;
let dpr = 2;
let animTime = 0;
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

const speedLines = Array.from({ length: 28 }, (_, i) => ({
  angle: (i / 28) * Math.PI * 2,
  dist: 0.22 + (i % 5) * 0.14,
  len: 44 + (i % 4) * 30,
  speed: 1.7 + (i % 3) * 0.65,
}));

// Multi-layer deep-space starfield & drifting nebula clouds
const deepStars = Array.from({ length: 72 }, (_, i) => ({
  x: ((i * 73 + 17) % 1000) / 1000,
  y: ((i * 41 + 9) % 620) / 1000,
  r: 0.7 + (i % 4) * 0.55,
  tw: i * 0.9,
  layer: i % 3,
}));

const nebulaClouds = [
  { x: 0.18, y: 0.20, rx: 0.34, ry: 0.14, rot: -0.25, speed: 0.08 },
  { x: 0.82, y: 0.24, rx: 0.36, ry: 0.15, rot: 0.22, speed: 0.06 },
  { x: 0.50, y: 0.14, rx: 0.42, ry: 0.12, rot: 0.05, speed: 0.05 },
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
    const a = (isShard ? (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.2 : Math.random() * Math.PI * 2);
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
  const curve = engine ? engine.trackCurve : Math.sin(animTime * 0.42) * 0.32;
  const curveOffset = curve * zClamped * zClamped * 0.046 * (viewW / 440);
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

// --- UI Sync ---
function syncHomeUI() {
  homeCoinVal.textContent = String(save.coins);
  homeBestVal.textContent = String(save.bestScore);
  dailyDot.classList.toggle('hidden', !canClaimDaily(save));
}

function syncPowerupTray() {
  const s = save.stock;
  pwrShieldTag.textContent = s.shield > 0 ? `x${s.shield}` : `${ECONOMY.SHIELD_COST}c`;
  pwrMagnetTag.textContent = s.magnet > 0 ? `x${s.magnet}` : `${ECONOMY.MAGNET_COST}c`;
  pwrJetTag.textContent = s.jet > 0 ? `x${s.jet}` : `${ECONOMY.JET_COST}c`;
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
  [modalPause, modalRevive, modalGameover, modalShop, modalGarage, modalDaily, modalSettings, modalHelp].forEach((m) =>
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
        <h3>Free Sky Coins</h3>
        <p>Watch a short video for +75 Coins.</p>
      </div>
      <button class="card-cta mint" data-free-ad="1">+75 FREE</button>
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

// --- Garage Modal ---
function renderGarage() {
  document.getElementById('garage-coin-val').textContent = String(save.coins);
  document.getElementById('tab-runners').classList.toggle('active', garageTab === 'runners');
  document.getElementById('tab-boards').classList.toggle('active', garageTab === 'boards');
  const list = document.getElementById('garage-list');

  if (garageTab === 'runners') {
    list.innerHTML = RUNNERS.map((r) => {
      const unlocked = save.unlockedRunners.includes(r.id);
      const equipped = save.selectedRunner === r.id;
      const art = `<svg viewBox="0 0 36 36"><circle cx="18" cy="11" r="6.5" fill="${r.primary}"/><rect x="13" y="9" width="10" height="4" rx="2" fill="${r.visor}"/><path d="M11 20c0-3 3-5 7-5s7 2 7 5l-2 11H13l-2-11z" fill="${r.suit}" stroke="${r.secondary}" stroke-width="2"/></svg>`;
      const ctaText = equipped ? 'EQUIPPED' : unlocked ? 'EQUIP' : `${r.cost} c`;
      return `
        <div class="garage-card">
          <div class="card-art">${art}</div>
          <div class="card-info">
            <h3>${r.name}</h3>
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
            <p>Cosmic Star-Bridge Board</p>
          </div>
          <button class="card-cta ${equipped ? 'equipped' : ''}" data-board="${b.id}">${ctaText}</button>
        </div>
      `;
    }).join('');
  }
}

function openGarage() {
  sfxClick();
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
  modalRevive.classList.remove('hidden');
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

document.querySelectorAll('.pwr-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!engine || engine.phase !== 'running') return;
    const kind = btn.dataset.pwr;
    const res = engine.activatePowerup(kind);
    if (res.ok) {
      persistSave();
      syncHudUI();
    } else if (res.reason === 'insufficient_coins') {
      sfxInvalidEdge();
      showHudToast(`Need ${res.cost} Coins!`);
    }
  });
});

document.getElementById('btn-revive-ad').addEventListener('click', async () => {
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
  if (!engine || engine.phase !== 'revive') return;
  const res = engine.revive('coins');
  if (res.ok) {
    persistSave();
    modalRevive.classList.add('hidden');
    sfxPowerup();
    showHudToast('SHIELD REVIVE!');
  }
});

document.getElementById('btn-revive-shop').addEventListener('click', () => openShop(true));
document.getElementById('btn-revive-skip').addEventListener('click', () => {
  if (!engine) return;
  sfxClick();
  engine.declineRevive();
});

document.getElementById('btn-double-coins').addEventListener('click', async () => {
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

document.getElementById('btn-restart').addEventListener('click', () => startRun());
document.getElementById('btn-go-garage').addEventListener('click', () => openGarage());
document.getElementById('btn-go-shop').addEventListener('click', () => openShop(false));
document.getElementById('btn-go-home').addEventListener('click', () => {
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
      save.coins += 75;
      persistSave();
      syncHomeUI();
      renderShop();
      sfxReward();
      showGlobalToast('+75 Free Coins!');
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
    const res = purchaseRunner(save, rBtn.dataset.runner);
    if (res.ok) {
      persistSave();
      syncHomeUI();
      renderGarage();
      res.unlocked ? sfxPurchase() : sfxClick();
      showGlobalToast(res.unlocked ? `Unlocked ${res.runner.name}!` : 'Runner Equipped');
    } else {
      sfxInvalidEdge();
      showGlobalToast(`Need ${res.needed} more coins`);
    }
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
        spawnParticles(pPos.x, pPos.y + 18, '#22F2FF', 6, 130);
        break;
      case 'invalid_edge':
        sfxInvalidEdge();
        triggerShake(5, 0.14);
        spawnParticles(pPos.x + ev.dir * 26, pPos.y, '#FF6B4A', 8, 170);
        showHudToast('OUTER RAIL!');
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
        spawnPopup(pPos.x, pPos.y - 46, `+${ev.pts || 75} SHATTER!`, ev.slingshot ? '#3BFF9C' : '#FF87E5');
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
        showHudToast('NICE MOVE!');
        break;
      case 'tutorial_complete':
        persistSave();
        sfxFeverStart();
        showHudToast('READY TO RUSH!');
        break;
      case 'tutorial_stumble':
        sfxInvalidEdge();
        triggerShake(5, 0.16);
        showHudToast('TRY THE SWIPE CUE!');
        break;
      case 'crash_impact': {
        // Clean 3-phase death animation: crisp radial flash + shockwave + 32 energy shards + starlight dissolve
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

// --- Cosmic Star-Bridge & Planets 2.5D/3D Renderer ---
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

function drawCosmicWorld(sector, isFever, isSlingshot) {
  const horizonY = viewH * 0.35;

  // 1. Deep-space cosmic sky gradient (smoothly cross-faded across 4 sectors)
  const sky = ctx.createLinearGradient(0, 0, 0, viewH);
  sky.addColorStop(0, isFever ? '#12043A' : sector.skyTop);
  sky.addColorStop(0.22, isFever ? '#4E0B82' : sector.skyMid);
  sky.addColorStop(0.35, isFever ? '#FF269E' : sector.skyLow);
  sky.addColorStop(0.41, isFever ? '#FFE169' : sector.skyHorizon);
  sky.addColorStop(0.55, '#120830');
  sky.addColorStop(1, '#060314');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  // 2. Drifting parallax nebula clouds
  for (let i = 0; i < nebulaClouds.length; i++) {
    const nc = nebulaClouds[i];
    const cx = ((nc.x + Math.sin(animTime * nc.speed + i) * 0.04) * viewW);
    const cy = nc.y * viewH;
    const rx = nc.rx * viewW;
    const ry = nc.ry * viewH;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(nc.rot);
    const ng = ctx.createRadialGradient(0, 0, 10, 0, 0, rx);
    ng.addColorStop(0, i % 2 === 0 ? sector.nebulaA : sector.nebulaB);
    ng.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = ng;
    ctx.scale(1, ry / rx);
    ctx.beginPath();
    ctx.arc(0, 0, rx, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3. Multi-layer twinkling starfield
  const starDrift = (engine ? engine.distance * 0.0004 : animTime * 0.008);
  for (const s of deepStars) {
    const sx = ((s.x + starDrift * (s.layer + 1) * 0.05) % 1) * viewW;
    const sy = s.y * viewH;
    const a = 0.35 + 0.65 * Math.abs(Math.sin(animTime * (1.2 + s.layer * 0.5) + s.tw));
    ctx.fillStyle = `rgba(230, 248, 255, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Distant glowing crescent moon (upper-right sky accent)
  const moonX = viewW * 0.82;
  const moonY = viewH * 0.16;
  const moonR = Math.min(viewW * 0.055, 32);
  ctx.save();
  ctx.fillStyle = '#FFF5D4';
  ctx.shadowColor = 'rgba(255, 240, 190, 0.7)';
  ctx.shadowBlur = 16;
  ctx.beginPath();
  ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = sector.skyMid;
  ctx.beginPath();
  ctx.arc(moonX + moonR * 0.38, moonY - moonR * 0.14, moonR * 0.88, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 5. Radiant Horizon Cosmic Star OR Ringed Gas Giant (Sector 3)
  const orbR = Math.min(viewW * 0.22, 128);
  const orbX = viewW * 0.5 + (engine ? engine.trackCurve * 24 : 0);
  const orbY = horizonY - orbR * 0.16;

  const halo = ctx.createRadialGradient(orbX, orbY, orbR * 0.25, orbX, orbY, orbR * 2.2);
  halo.addColorStop(0, isSlingshot ? 'rgba(120, 255, 220, 0.6)' : 'rgba(255, 224, 140, 0.52)');
  halo.addColorStop(0.5, 'rgba(255, 92, 178, 0.22)');
  halo.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(orbX, orbY, orbR * 2.2, 0, Math.PI * 2);
  ctx.fill();

  if (sector.hasRingedHorizon) {
    // Massive ringed gas giant rising behind the horizon in Sector 3!
    ctx.save();
    ctx.translate(orbX, orbY);
    // Back ring half
    ctx.strokeStyle = 'rgba(255, 210, 255, 0.55)';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.ellipse(0, 0, orbR * 1.85, orbR * 0.38, -0.22, Math.PI, Math.PI * 2);
    ctx.stroke();

    // Banded violet-rose planet sphere
    const pg = ctx.createRadialGradient(-orbR * 0.35, -orbR * 0.35, orbR * 0.1, 0, 0, orbR);
    pg.addColorStop(0, '#FFD4FF');
    pg.addColorStop(0.45, '#A952FF');
    pg.addColorStop(1, '#2D0E6E');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(0, 0, orbR, 0, Math.PI * 2);
    ctx.fill();

    // Front ring half
    ctx.strokeStyle = 'rgba(255, 232, 190, 0.85)';
    ctx.lineWidth = 12;
    ctx.beginPath();
    ctx.ellipse(0, 0, orbR * 1.85, orbR * 0.38, -0.22, 0, Math.PI);
    ctx.stroke();
    ctx.restore();
  } else {
    // Radiant cosmic star with subtle atmosphere
    const sg = ctx.createRadialGradient(orbX - orbR * 0.2, orbY - orbR * 0.2, orbR * 0.1, orbX, orbY, orbR);
    if (sector.id === 'emerald_nebula') {
      sg.addColorStop(0, '#E8FFF6');
      sg.addColorStop(0.5, '#3BFFB8');
      sg.addColorStop(1, '#086E78');
    } else if (sector.id === 'aurora_core') {
      sg.addColorStop(0, '#FFFFFF');
      sg.addColorStop(0.45, '#86F4FF');
      sg.addColorStop(1, '#A445FF');
    } else {
      sg.addColorStop(0, '#FFFAD0');
      sg.addColorStop(0.5, '#FFBE42');
      sg.addColorStop(1, '#E83288');
    }
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbR, 0, Math.PI * 2);
    ctx.fill();
  }

  // Horizon cosmic mist separating sky from deep-space abyss
  const mist = ctx.createLinearGradient(0, horizonY - 24, 0, horizonY + 52);
  mist.addColorStop(0, 'rgba(0,0,0,0)');
  mist.addColorStop(0.45, sector.nebulaA);
  mist.addColorStop(1, 'rgba(10, 4, 28, 0)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, horizonY - 24, viewW, 76);
}

function drawStarBridge(dist, sector, isFever, isSlingshot) {
  const maxZ = 92;
  const steps = 30;
  const leftPts = [];
  const rightPts = [];
  for (let i = 0; i <= steps; i++) {
    const z = (i / steps) * maxZ;
    leftPts.push(project(-0.62, 0, z));
    rightPts.push(project(2.62, 0, z));
  }

  // Sleek translucent glass-energy star-bridge deck
  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i <= steps; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
  for (let i = steps; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
  ctx.closePath();
  const deckGrad = ctx.createLinearGradient(0, leftPts[steps].y, 0, leftPts[0].y);
  deckGrad.addColorStop(0, 'rgba(46, 24, 102, 0.72)');
  deckGrad.addColorStop(0.5, 'rgba(20, 12, 58, 0.84)');
  deckGrad.addColorStop(1, 'rgba(12, 7, 38, 0.92)');
  ctx.fillStyle = deckGrad;
  ctx.fill();

  // Luminous glass-energy cross ribs rushing toward camera
  const tieSpacing = 3.4;
  const tieOffset = dist % tieSpacing;
  for (let z = maxZ; z >= 0.4; z -= tieSpacing) {
    const tz = z - tieOffset;
    if (tz < 0.2) continue;
    const pL = project(-0.58, 0, tz);
    const pR = project(2.58, 0, tz);
    const alpha = Math.max(0.08, Math.min(0.6, 1 - tz / maxZ));
    ctx.strokeStyle = isSlingshot
      ? `rgba(59, 255, 156, ${alpha.toFixed(2)})`
      : isFever
      ? `rgba(255, 214, 90, ${alpha.toFixed(2)})`
      : sector.tieGlow;
    ctx.lineWidth = Math.max(1, 2.8 * pL.scale);
    ctx.beginPath();
    ctx.moveTo(pL.x, pL.y);
    ctx.lineTo(pR.x, pR.y);
    ctx.stroke();
  }

  // Pulsing star-bridge light pylons flanking the deck every 24m
  const pylonSpacing = 24;
  const pylonOffset = dist % pylonSpacing;
  for (let z = maxZ; z >= 2; z -= pylonSpacing) {
    const pz = z - pylonOffset;
    if (pz < 1.2 || pz > maxZ) continue;
    for (const sideX of [-0.72, 2.72]) {
      const b = project(sideX, -0.3, pz);
      const t = project(sideX, 2.6, pz);
      ctx.strokeStyle = sector.pylonGlow;
      ctx.lineWidth = Math.max(1.5, 4.5 * b.scale);
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(t.x, t.y);
      ctx.stroke();
      // Glowing pylon beacon orb
      ctx.fillStyle = '#FFFFFF';
      ctx.beginPath();
      ctx.arc(t.x, t.y, Math.max(1.8, 5 * b.scale), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Crisp lane dividers (at lane boundaries 0.5 and 1.5) for instant 3-lane readability
  for (const divX of [0.5, 1.5]) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = project(divX, 0.01, (i / steps) * maxZ);
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = 'rgba(210, 245, 255, 0.34)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Subtle glowing center energy track conduits in each lane
  for (let lane = 0; lane < 3; lane++) {
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = project(lane, 0.01, (i / steps) * maxZ);
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = isSlingshot ? 'rgba(59, 255, 156, 0.5)' : isFever ? 'rgba(255, 215, 80, 0.5)' : 'rgba(130, 236, 255, 0.22)';
    ctx.lineWidth = 2.6;
    ctx.stroke();
  }

  // Radiant outer energy star-rails
  const railCol = isSlingshot ? '#3BFF9C' : isFever ? '#FFD13B' : sector.railGlow;
  for (const pts of [leftPts, rightPts]) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = railCol;
    ctx.lineWidth = 4.2;
    ctx.shadowColor = railCol;
    ctx.shadowBlur = 14;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function drawPlanetObstacle(o) {
  const centerZ = Math.max(0.4, o.z + o.len * 0.35);
  const hover = Math.sin(animTime * 3.2 + o.id) * 0.12;
  const p = project(o.lane, 1.15 + hover, centerZ);
  const r = Math.max(8, 42 * p.scale);

  // Soft shadow on energy deck below planet
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, r * 0.95, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);

  if (o.variant === 'ringed') {
    // Back half of tilted luminous planetary ring
    ctx.strokeStyle = 'rgba(123, 248, 255, 0.65)';
    ctx.lineWidth = Math.max(2, r * 0.2);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.65, r * 0.42, -0.26, Math.PI, Math.PI * 2);
    ctx.stroke();

    // 3D shaded Ringed Planet sphere with rim glow
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.12, 0, 0, r);
    g.addColorStop(0, '#FFF0B8');
    g.addColorStop(0.42, '#FF7B47');
    g.addColorStop(0.82, '#9E2478');
    g.addColorStop(1, '#2D0A4E');
    ctx.fillStyle = g;
    ctx.shadowColor = '#FF6B4A';
    ctx.shadowBlur = 14 * p.scale;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Atmospheric bands
    ctx.save();
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.clip();
    ctx.fillStyle = 'rgba(255, 232, 168, 0.28)';
    ctx.fillRect(-r, -r * 0.25, r * 2, r * 0.22);
    ctx.fillStyle = 'rgba(72, 14, 96, 0.28)';
    ctx.fillRect(-r, r * 0.18, r * 2, r * 0.24);
    ctx.restore();

    // Crisp rim highlight
    ctx.strokeStyle = 'rgba(255, 238, 190, 0.85)';
    ctx.lineWidth = Math.max(1, 2.2 * p.scale);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();

    // Front half of luminous planetary ring wrapping across sphere
    ctx.strokeStyle = '#7BF8FF';
    ctx.lineWidth = Math.max(2.2, r * 0.22);
    ctx.beginPath();
    ctx.ellipse(0, 0, r * 1.65, r * 0.42, -0.26, 0, Math.PI);
    ctx.stroke();
  } else if (o.variant === 'moon') {
    // Floating Cratered Moon
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#FFFFFF');
    g.addColorStop(0.45, '#B6DCFF');
    g.addColorStop(0.85, '#4A6FA8');
    g.addColorStop(1, '#1A2454');
    ctx.fillStyle = g;
    ctx.shadowColor = '#7BF8FF';
    ctx.shadowBlur = 14 * p.scale;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Shaded craters
    const craters = [[-0.3, -0.18, 0.22], [0.28, -0.1, 0.16], [0.05, 0.32, 0.20], [-0.36, 0.28, 0.12]];
    for (const [cx, cy, cr] of craters) {
      ctx.fillStyle = 'rgba(28, 42, 92, 0.42)';
      ctx.beginPath();
      ctx.arc(cx * r, cy * r, cr * r, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(230, 248, 255, 0.45)';
      ctx.lineWidth = Math.max(0.8, 1.4 * p.scale);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(180, 245, 255, 0.85)';
    ctx.lineWidth = Math.max(1, 2.2 * p.scale);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  } else {
    // Luminous Gas Giant (Emerald / Violet Swirl)
    const g = ctx.createRadialGradient(-r * 0.35, -r * 0.35, r * 0.1, 0, 0, r);
    g.addColorStop(0, '#C8FFF0');
    g.addColorStop(0.42, '#22D8FF');
    g.addColorStop(0.82, '#5E24B8');
    g.addColorStop(1, '#1A0A4A');
    ctx.fillStyle = g;
    ctx.shadowColor = '#22F2FF';
    ctx.shadowBlur = 16 * p.scale;
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;

    // Glowing storm swirl
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.lineWidth = Math.max(1.2, 3 * p.scale);
    ctx.beginPath();
    ctx.ellipse(0, r * 0.08, r * 0.65, r * 0.18, -0.15, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = '#9EFFFF';
    ctx.lineWidth = Math.max(1, 2.2 * p.scale);
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  ctx.restore();
}

function drawObstacle(o) {
  if (o.z > 90 || o.z + o.len < -2) return;

  if (o.type === 'planet') {
    drawPlanetObstacle(o);
    return;
  }

  if (o.type === 'low') {
    // Low Plasma Asteroid Hurdle (jump over!)
    const pL = project(o.lane - 0.42, 0, o.z);
    const pR = project(o.lane + 0.42, 0, o.z);
    const tL = project(o.lane - 0.42, 0.90, o.z);
    const tR = project(o.lane + 0.42, 0.90, o.z);

    // Plasma containment energy barrier
    const g = ctx.createLinearGradient(0, tL.y, 0, pL.y);
    g.addColorStop(0, '#FFE47A');
    g.addColorStop(0.5, '#FF6833');
    g.addColorStop(1, '#8C1446');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(tL.x, tL.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(pR.x, pR.y);
    ctx.lineTo(pL.x, pL.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFF6C4';
    ctx.lineWidth = Math.max(1.2, 2.4 * pL.scale);
    ctx.stroke();

    // Upward jump chevron crest
    const cx = (tL.x + tR.x) * 0.5;
    const cy = (tL.y + pL.y) * 0.5;
    const sz = Math.max(4, 11 * pL.scale);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.5, 2.6 * pL.scale);
    ctx.beginPath();
    ctx.moveTo(cx - sz, cy + sz * 0.35);
    ctx.lineTo(cx, cy - sz * 0.45);
    ctx.lineTo(cx + sz, cy + sz * 0.35);
    ctx.stroke();
    return;
  }

  if (o.type === 'high') {
    // High Orbital Asteroid Gate (roll under!)
    const bL = project(o.lane - 0.44, 0, o.z);
    const bR = project(o.lane + 0.44, 0, o.z);
    const mL = project(o.lane - 0.44, 1.05, o.z);
    const mR = project(o.lane + 0.44, 1.05, o.z);
    const tL = project(o.lane - 0.44, 2.15, o.z);
    const tR = project(o.lane + 0.44, 2.15, o.z);

    // Glowing side energy pylons
    ctx.strokeStyle = '#7B66FF';
    ctx.lineWidth = Math.max(2, 5.2 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(bL.x, bL.y);
    ctx.lineTo(tL.x, tL.y);
    ctx.moveTo(bR.x, bR.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.stroke();

    // Overhead orbital plasma arch
    const sg = ctx.createLinearGradient(0, tL.y, 0, mL.y);
    sg.addColorStop(0, '#FF4FD8');
    sg.addColorStop(0.6, '#6E1EDB');
    sg.addColorStop(1, '#2D1078');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(tL.x, tL.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(mR.x, mR.y);
    ctx.lineTo(mL.x, mL.y);
    ctx.closePath();
    ctx.fill();

    // Clear luminous underside glow so players instantly read roll-under space
    ctx.strokeStyle = '#22F2FF';
    ctx.lineWidth = Math.max(1.5, 3.2 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(mL.x, mL.y);
    ctx.lineTo(mR.x, mR.y);
    ctx.stroke();

    // Downward roll chevron marker
    const cx = (mL.x + mR.x) * 0.5;
    const cy = (tL.y + mL.y) * 0.5;
    const sz = Math.max(4, 10 * bL.scale);
    ctx.strokeStyle = '#7BF8FF';
    ctx.lineWidth = Math.max(1.5, 2.6 * bL.scale);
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

  // Ground halo indicator directly underneath ring
  ctx.strokeStyle = 'rgba(59, 255, 156, 0.45)';
  ctx.lineWidth = Math.max(1, 2.2 * p.scale);
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, rx * 0.72, rx * 0.22, 0, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.translate(p.x, p.y);
  // Outer holographic plasma ring
  ctx.shadowColor = '#3BFF9C';
  ctx.shadowBlur = 18 * p.scale;
  ctx.strokeStyle = '#3BFF9C';
  ctx.lineWidth = Math.max(2.5, 7 * p.scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Inner bright cyan energy ring
  ctx.shadowBlur = 0;
  ctx.strokeStyle = '#E6FFFF';
  ctx.lineWidth = Math.max(1.2, 2.8 * p.scale);
  ctx.beginPath();
  ctx.ellipse(0, 0, rx * 0.8, ry * 0.8, 0, 0, Math.PI * 2);
  ctx.stroke();

  // Subtle rotating orbiting spark dots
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

  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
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

  // Radiant 4-point star glint core
  ctx.fillStyle = '#FFFFFF';
  ctx.beginPath();
  ctx.moveTo(0, -r * 0.58);
  ctx.lineTo(r * 0.18, -r * 0.18);
  ctx.lineTo(r * 0.58, 0);
  ctx.lineTo(r * 0.18, r * 0.18);
  ctx.lineTo(0, r * 0.58);
  ctx.lineTo(-r * 0.18, r * 0.18);
  ctx.lineTo(-r * 0.58, 0);
  ctx.lineTo(-r * 0.18, -r * 0.18);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawPickup(pk) {
  if (pk.z > 88 || pk.z < -1.5) return;
  const bob = Math.sin(animTime * 5 + pk.id) * 0.14;
  const p = project(pk.lane, pk.y + bob, pk.z);
  const r = Math.max(6, 20 * p.scale);
  const colors = {
    magnet: '#FF4FD8',
    shield: '#22F2FF',
    jet: '#FF6B35',
    multiplier: '#FFD13B',
  };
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
  const isShield = engine ? engine.shieldTimer > 0 : false;
  const isJet = engine ? engine.jetTimer > 0 : false;
  const isFever = engine ? engine.feverTimer > 0 : false;
  const isSlingshot = engine ? engine.slingshotTimer > 0 : false;
  const isDying = engine ? engine.phase === 'dying' : false;
  const deathProgress = isDying ? Math.min(1, engine.deathTimer / DEATH_TIMING.TOTAL_SEC) : 0;

  // Runner dissolves cleanly into starlight motes during death shatter (zero glitchy sprite freeze)
  if (isDying && deathProgress > 0.42) return;

  const lean = engine ? (engine.lane - engine.laneX) * 0.36 + engine.edgeBounceDir * engine.edgeBounce * 0.6 : Math.cos(animTime * 1.1) * 0.12;
  const p = project(laneX, jumpY, 0.55);
  const s = p.scale * 1.08 * (isDying ? 1 + deathProgress * 0.45 : 1);

  ctx.save();
  if (isDying) {
    ctx.globalAlpha = Math.max(0, 1 - deathProgress / 0.42);
  }

  const shadowScale = Math.max(0.35, 1 - jumpY * 0.18);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, 30 * s * shadowScale, 10 * s * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(p.x, p.y);
  ctx.rotate(lean);

  // Hoverboard under feet
  const boardY = -4 * s;
  ctx.save();
  ctx.shadowColor = isSlingshot ? '#3BFF9C' : isFever ? '#FF4FD8' : board.primary;
  ctx.shadowBlur = isShield || isFever || isSlingshot ? 24 : 12;
  ctx.fillStyle = board.primary;
  ctx.beginPath();
  ctx.roundRect(-24 * s, boardY, 48 * s, 11 * s, 6 * s);
  ctx.fill();
  ctx.strokeStyle = isSlingshot ? '#3BFF9C' : board.accent;
  ctx.lineWidth = 2.4 * s;
  ctx.stroke();
  ctx.restore();

  // Thruster flames during Jet, Slingshot, or Fever
  if (isJet || isFever || isSlingshot) {
    const flameLen = (24 + Math.sin(animTime * 42) * 8) * s;
    for (const fx of [-13 * s, 13 * s]) {
      const fg = ctx.createLinearGradient(fx, boardY + 8 * s, fx, boardY + 8 * s + flameLen);
      fg.addColorStop(0, '#FFFFFF');
      fg.addColorStop(0.45, isSlingshot ? '#3BFF9C' : '#FF6B35');
      fg.addColorStop(1, 'rgba(34,242,255,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx - 5 * s, boardY + 8 * s);
      ctx.lineTo(fx + 5 * s, boardY + 8 * s);
      ctx.lineTo(fx, boardY + 8 * s + flameLen);
      ctx.closePath();
      ctx.fill();
    }
  }

  if (isRolling) {
    ctx.fillStyle = runner.suit;
    ctx.beginPath();
    ctx.arc(0, -20 * s, 17 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = runner.primary;
    ctx.lineWidth = 3.5 * s;
    ctx.stroke();
  } else {
    const stride = Math.sin(animTime * 15) * 6 * s;
    ctx.strokeStyle = runner.suit;
    ctx.lineWidth = 8 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7 * s, -22 * s);
    ctx.lineTo(-9 * s, -5 * s + stride * 0.35);
    ctx.moveTo(7 * s, -22 * s);
    ctx.lineTo(9 * s, -5 * s - stride * 0.35);
    ctx.stroke();

    ctx.fillStyle = runner.suit;
    ctx.beginPath();
    ctx.roundRect(-15 * s, -54 * s, 30 * s, 34 * s, 10 * s);
    ctx.fill();
    ctx.strokeStyle = runner.primary;
    ctx.lineWidth = 2.6 * s;
    ctx.stroke();

    ctx.fillStyle = runner.secondary;
    ctx.beginPath();
    ctx.roundRect(-7 * s, -48 * s, 14 * s, 18 * s, 5 * s);
    ctx.fill();

    ctx.fillStyle = runner.primary;
    ctx.beginPath();
    ctx.arc(0, -68 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = runner.visor;
    ctx.beginPath();
    ctx.roundRect(-9 * s, -72 * s, 18 * s, 7 * s, 3.5 * s);
    ctx.fill();
  }

  // Energy Shield / Slingshot Aura Dome
  if (isShield || isSlingshot || (engine && engine.invincibleTimer > 0)) {
    const col = isSlingshot ? '#3BFF9C' : isFever ? '#FFD13B' : '#22F2FF';
    ctx.strokeStyle = col;
    ctx.lineWidth = 3 * s;
    ctx.fillStyle = isSlingshot ? 'rgba(59, 255, 156, 0.16)' : 'rgba(34, 242, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(0, -36 * s, 46 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawSpeedLines(isFever, isSlingshot) {
  if (save.reduceMotion) return;
  const speedFactor = engine ? Math.max(0, (engine.speed - 20) / 26) : 0.2;
  const alpha = isSlingshot ? 0.58 : isFever ? 0.52 : speedFactor * 0.30;
  if (alpha <= 0.04) return;

  const cx = viewW * 0.5;
  const cy = viewH * 0.36;
  ctx.save();
  ctx.strokeStyle = isSlingshot
    ? `rgba(110, 255, 210, ${alpha.toFixed(2)})`
    : isFever
    ? `rgba(255, 224, 102, ${alpha.toFixed(2)})`
    : `rgba(140, 245, 255, ${alpha.toFixed(2)})`;
  ctx.lineWidth = isSlingshot || isFever ? 2.6 : 1.5;
  for (const sl of speedLines) {
    const r0 = ((sl.dist + animTime * sl.speed * (isSlingshot || isFever ? 2.0 : 1)) % 1) * Math.max(viewW, viewH) * 0.72 + 70;
    const r1 = r0 + sl.len * (isSlingshot || isFever ? 1.6 : 1);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(sl.angle) * r0, cy + Math.sin(sl.angle) * r0);
    ctx.lineTo(cx + Math.cos(sl.angle) * r1, cy + Math.sin(sl.angle) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawEffects(dt) {
  // Shockwaves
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

  // Particles & energy shards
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
      ctx.moveTo(0, -pt.r * 1.4);
      ctx.lineTo(pt.r * 0.8, 0);
      ctx.lineTo(0, pt.r * 1.4);
      ctx.lineTo(-pt.r * 0.8, 0);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Popups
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

  if (mode === 'playing' && engine) {
    engine.step(dt);
    processEngineEvents();
    syncHudUI();
  }

  if (toastTimer > 0) {
    toastTimer -= dt;
    if (toastTimer <= 0) globalToast.classList.add('hidden');
  }
  if (hudToastTimer > 0) {
    hudToastTimer -= dt;
    if (hudToastTimer <= 0) hudToast.classList.add('hidden');
  }
  if (sectorBannerTimer > 0) {
    sectorBannerTimer -= dt;
    if (sectorBannerTimer <= 0) sectorBanner.classList.add('hidden');
  }
  if (screenFlash > 0) screenFlash = Math.max(0, screenFlash - dt * 1.5);

  ctx.save();
  if (shakeTimer > 0) {
    shakeTimer -= dt;
    const sx = (Math.random() - 0.5) * shakeMag * 2;
    const sy = (Math.random() - 0.5) * shakeMag * 2;
    ctx.translate(sx, sy);
    if (shakeTimer <= 0) shakeMag = 0;
  }

  const sector = getBlendedSector();
  const isFever = !!(engine && engine.feverTimer > 0);
  const isSlingshot = !!(engine && engine.slingshotTimer > 0);
  const dist = engine ? engine.distance : animTime * 16;

  drawCosmicWorld(sector, isFever, isSlingshot);
  drawStarBridge(dist, sector, isFever, isSlingshot);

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
  drawSpeedLines(isFever, isSlingshot);
  drawEffects(dt);

  if (screenFlash > 0) {
    ctx.fillStyle = `rgba(${screenFlashColor}, ${(screenFlash * 0.34).toFixed(2)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  ctx.restore();
  requestAnimationFrame(loop);
}

// Clean QA handle for visual & onboarding verification
window.__RAIL_RUSH__ = {
  getSave: () => save,
  getEngine: () => engine,
  getMode: () => mode,
  startRun,
  openHome,
  openShop,
  openGarage,
  openDaily,
  stageCosmicGameplayForQA: () => {
    if (!engine) return;
    engine.tutorialActive = false;
    save.tutorialSeen = true;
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
    engine.obstacles = [
      { id: 901, type: 'planet', variant: 'ringed', lane: 0, z: 16, len: 7.2, nearMissed: false },
      { id: 902, type: 'low', lane: 1, z: 26, len: 1.8, nearMissed: false },
      { id: 903, type: 'planet', variant: 'moon', lane: 2, z: 34, len: 7.2, nearMissed: false },
      { id: 904, type: 'high', lane: 0, z: 46, len: 2.2, nearMissed: false },
    ];
    engine.rings = [
      { id: 915, lane: 1, y: 1.65, z: 14, triggered: false },
    ];
    engine.coins = [
      { id: 910, lane: 1, x: 1, y: 0.55, z: 7, collected: false },
      { id: 911, lane: 1, x: 1, y: 1.15, z: 10.5, collected: false },
      { id: 912, lane: 1, x: 1, y: 1.65, z: 14, collected: false },
      { id: 913, lane: 1, x: 1, y: 1.15, z: 17.5, collected: false },
    ];
    engine.pickups = [
      { id: 920, kind: 'magnet', lane: 2, y: 0.9, z: 18, collected: false },
    ];
    syncHudUI();
  },
  stageSector2SlingshotForQA: () => {
    if (!engine) return;
    engine.sectorIndex = 1; // Emerald Nebula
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
      { id: 930, type: 'planet', variant: 'gas', lane: 0, z: 20, len: 7.2, nearMissed: false },
      { id: 931, type: 'planet', variant: 'ringed', lane: 2, z: 32, len: 7.2, nearMissed: false },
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
