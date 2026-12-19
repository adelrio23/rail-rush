// Rail Rush: Sky Runner — 2.5D/3D Perspective Neon-Sunset Renderer, Controls & UI Controller
import {
  RUNNERS,
  HOVERBOARDS,
  DAILY_REWARDS,
  ECONOMY,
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

let mode = 'home'; // 'home' | 'playing'
let engine = null;
let garageTab = 'runners';
let viewW = 440;
let viewH = 956;
let dpr = 2;
let animTime = 0;
let shakeTimer = 0;
let shakeMag = 0;
let feverFlash = 0;
let toastTimer = 0;
let hudToastTimer = 0;
let lastTapTime = 0;
let reviveOpenedShop = false;

// Visual particles & floating score popups
const particles = [];
const popups = [];
const speedLines = Array.from({ length: 26 }, (_, i) => ({
  angle: (i / 26) * Math.PI * 2,
  dist: 0.25 + (i % 5) * 0.14,
  len: 40 + (i % 4) * 28,
  speed: 1.6 + (i % 3) * 0.6,
}));

// Static skyline towers for parallax city
const skylineLeft = Array.from({ length: 8 }, (_, i) => ({
  x: -0.02 + i * 0.042,
  w: 0.036 + (i % 3) * 0.012,
  h: 0.10 + (1 - i / 9) * 0.18 + ((i * 31) % 40) / 420,
  hue: i % 2 === 0 ? '#22F2FF' : '#FF4FD8',
}));
const skylineRight = Array.from({ length: 8 }, (_, i) => ({
  x: 1.02 - i * 0.042,
  w: 0.036 + ((i + 1) % 3) * 0.012,
  h: 0.10 + (1 - i / 9) * 0.18 + ((i * 47) % 40) / 420,
  hue: i % 2 === 0 ? '#FFD166' : '#22F2FF',
}));
const stars = Array.from({ length: 42 }, (_, i) => ({
  x: ((i * 73) % 100) / 100,
  y: ((i * 41) % 42) / 100,
  r: 0.8 + (i % 3) * 0.65,
  tw: i * 1.1,
}));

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

function showGlobalToast(msg) {
  globalToast.textContent = msg;
  globalToast.classList.remove('hidden');
  toastTimer = 2.2;
}

function showHudToast(msg) {
  hudToast.textContent = msg;
  hudToast.classList.remove('hidden');
  hudToastTimer = 1.4;
}

function triggerShake(mag = 8, dur = 0.22) {
  if (save.reduceMotion) return;
  shakeMag = Math.max(shakeMag, mag);
  shakeTimer = Math.max(shakeTimer, dur);
}

function spawnParticles(sx, sy, color, count = 10, speed = 180) {
  if (save.reduceMotion) count = Math.min(count, 4);
  for (let i = 0; i < count; i++) {
    const a = Math.random() * Math.PI * 2;
    const sp = speed * (0.4 + Math.random() * 0.8);
    particles.push({
      x: sx,
      y: sy,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp - 60,
      r: 2.5 + Math.random() * 4.5,
      color,
      life: 0.45 + Math.random() * 0.3,
      maxLife: 0.75,
    });
  }
}

function spawnPopup(sx, sy, text, color = '#FFF5A5') {
  popups.push({ x: sx, y: sy, text, color, life: 0.95, maxLife: 0.95 });
}

// --- 2.5D/3D Perspective Projection ---
// laneX in [0..2], center is 1; y >= 0 height above rail; z >= 0 depth ahead
function project(laneX, y, z) {
  const horizonY = viewH * 0.36;
  const trackBottomY = viewH * 0.93;
  const zClamped = Math.max(-1.5, z);
  const focal = 11.5;
  const scale = focal / (focal + zClamped + 3.2);
  const curve = engine ? engine.trackCurve : Math.sin(animTime * 0.45) * 0.35;
  const curveOffset = curve * zClamped * zClamped * 0.048 * (viewW / 440);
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

  // Active buff chips
  const chips = [];
  if (engine.feverTimer > 0) chips.push(`<span class="buff-chip fever">FEVER ${engine.feverTimer.toFixed(1)}s</span>`);
  if (engine.shieldTimer > 0) chips.push(`<span class="buff-chip">SHIELD ${engine.shieldTimer.toFixed(0)}s</span>`);
  if (engine.magnetTimer > 0) chips.push(`<span class="buff-chip">MAGNET ${engine.magnetTimer.toFixed(0)}s</span>`);
  if (engine.jetTimer > 0) chips.push(`<span class="buff-chip">JET ${engine.jetTimer.toFixed(1)}s</span>`);
  if (engine.multiplierTimer > 0) chips.push(`<span class="buff-chip">2X STAR ${engine.multiplierTimer.toFixed(0)}s</span>`);
  hudBuffs.innerHTML = chips.join('');

  // Interactive Tutorial Banner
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
  hudScreen.classList.remove('active');
  homeScreen.classList.add('active');
  syncHomeUI();
}

function startRun(opts = {}) {
  sfxClick();
  closeAllModals();
  mode = 'playing';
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

  // Opt-in Rewarded Ad free coins card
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
            <p>Sky-Rail Hoverboard</p>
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
  // Show interstitial only if policy allows (after run >=2, >=75s session, every 3 runs, >=45s cooldown)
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

// Power-up tray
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

// Revive modal buttons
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

// Game Over modal buttons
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

// Shop actions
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

// Garage actions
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

// Daily rewards claim
document.getElementById('btn-claim-daily').addEventListener('click', () => {
  const reward = claimDailyReward(save);
  if (!reward) return;
  persistSave();
  syncHomeUI();
  renderDaily();
  sfxReward();
  showGlobalToast(`Claimed ${reward.label}!`);
});

// Settings toggles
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

// Close buttons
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
      // Double-tap activates Hoverboard Shield if stocked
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

// --- Process Engine Events -> Audio, Particles, Popups, Modals ---
function processEngineEvents() {
  if (!engine) return;
  const evs = engine.drainEvents();
  const pPos = project(engine.laneX, engine.jumpY + 0.6, 0.5);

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
      case 'powerup':
        sfxPowerup();
        spawnParticles(pPos.x, pPos.y, '#22F2FF', 18, 250);
        showHudToast(`${ev.kind.toUpperCase()} ACTIVE!`);
        break;
      case 'fever_start':
        sfxFeverStart();
        feverFlash = 0.65;
        triggerShake(10, 0.28);
        spawnParticles(pPos.x, pPos.y, '#FF4FD8', 26, 300);
        showHudToast('FEVER OVERDRIVE! 2X');
        break;
      case 'smash':
        sfxNearMiss();
        triggerShake(6, 0.15);
        spawnParticles(pPos.x, pPos.y, '#FFD13B', 16, 260);
        spawnPopup(pPos.x, pPos.y - 46, '+50 SMASH!', '#FF87E5');
        break;
      case 'shield_break':
        sfxShieldBreak();
        triggerShake(11, 0.26);
        spawnParticles(pPos.x, pPos.y, '#22F2FF', 24, 290);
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
      case 'crash':
        sfxCrash();
        triggerShake(14, 0.35);
        spawnParticles(pPos.x, pPos.y, '#FF5A2E', 28, 310);
        break;
      case 'offer_revive':
        showReviveModal(ev);
        break;
      case 'gameover':
        showGameOverModal(ev);
        break;
    }
  }
}

// --- Neon-Sunset Sky-Rail 2.5D/3D Canvas Renderer ---
function drawSkyAndCity(isFever) {
  const horizonY = viewH * 0.36;

  // 1. Multi-stop sunset sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizonY + 80);
  if (isFever) {
    sky.addColorStop(0, '#120438');
    sky.addColorStop(0.38, '#540B7E');
    sky.addColorStop(0.72, '#FF1E9B');
    sky.addColorStop(1, '#FFE066');
  } else {
    sky.addColorStop(0, '#090420');
    sky.addColorStop(0.35, '#1F0C4F');
    sky.addColorStop(0.68, '#7A196E');
    sky.addColorStop(0.88, '#E9486B');
    sky.addColorStop(1, '#FFB85C');
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, horizonY + 90);

  // Lower chasm backdrop below sky-rails
  const abyss = ctx.createLinearGradient(0, horizonY, 0, viewH);
  abyss.addColorStop(0, '#2B0D49');
  abyss.addColorStop(0.45, '#13082E');
  abyss.addColorStop(1, '#070316');
  ctx.fillStyle = abyss;
  ctx.fillRect(0, horizonY + 20, viewW, viewH - horizonY);

  // 2. Twinkling upper stars
  for (const s of stars) {
    const a = 0.35 + 0.55 * Math.abs(Math.sin(animTime * 1.4 + s.tw));
    ctx.fillStyle = `rgba(220, 245, 255, ${a.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(s.x * viewW, s.y * viewH, s.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Glowing Synthwave Sunset Sun
  const sunR = Math.min(viewW * 0.23, 128);
  const sunX = viewW * 0.5 + (engine ? engine.trackCurve * 26 : 0);
  const sunY = horizonY - sunR * 0.24;

  const halo = ctx.createRadialGradient(sunX, sunY, sunR * 0.2, sunX, sunY, sunR * 2.1);
  halo.addColorStop(0, 'rgba(255, 215, 110, 0.55)');
  halo.addColorStop(0.5, 'rgba(255, 70, 140, 0.24)');
  halo.addColorStop(1, 'rgba(255, 70, 140, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR * 2.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.beginPath();
  ctx.arc(sunX, sunY, sunR, 0, Math.PI * 2);
  ctx.clip();
  const sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
  sunGrad.addColorStop(0, '#FFF8B8');
  sunGrad.addColorStop(0.45, '#FFB73B');
  sunGrad.addColorStop(1, '#FF2E88');
  ctx.fillStyle = sunGrad;
  ctx.fillRect(sunX - sunR, sunY - sunR, sunR * 2, sunR * 2);
  // Stylized sunset horizontal cutouts
  ctx.fillStyle = 'rgba(92, 16, 86, 0.52)';
  for (let i = 0; i < 6; i++) {
    const bandY = sunY + sunR * (0.18 + i * 0.13);
    ctx.fillRect(sunX - sunR, bandY, sunR * 2, 2 + i * 1.3);
  }
  ctx.restore();

  // 4. Parallax Futuristic City Skylines (Left & Right)
  const drawCityGroup = (towers, side) => {
    for (let i = 0; i < towers.length; i++) {
      const t = towers[i];
      const w = t.w * viewW;
      const h = t.h * viewH;
      const x = t.x * viewW - (side === 1 ? w : 0);
      const y = horizonY + 14 - h;
      ctx.fillStyle = i % 2 === 0 ? '#180B3B' : '#241052';
      ctx.fillRect(x, y, w, h + 160);
      // Rim highlight
      ctx.fillStyle = t.hue;
      ctx.globalAlpha = 0.35;
      ctx.fillRect(side === 0 ? x + w - 2 : x, y, 2, h);
      // Lit windows
      ctx.globalAlpha = 0.65;
      for (let wy = y + 8; wy < horizonY + 6; wy += 12) {
        for (let wx = x + 4; wx < x + w - 5; wx += 7) {
          if (((wx * 13 + wy * 7 + i) | 0) % 3 !== 0) {
            ctx.fillRect(wx, wy, 3, 5);
          }
        }
      }
      ctx.globalAlpha = 1;
    }
  };
  drawCityGroup(skylineLeft, 0);
  drawCityGroup(skylineRight, 1);

  // Horizon atmospheric glow band
  const fog = ctx.createLinearGradient(0, horizonY - 26, 0, horizonY + 45);
  fog.addColorStop(0, 'rgba(255, 118, 128, 0)');
  fog.addColorStop(0.5, isFever ? 'rgba(255, 79, 216, 0.42)' : 'rgba(255, 130, 120, 0.32)');
  fog.addColorStop(1, 'rgba(20, 8, 46, 0)');
  ctx.fillStyle = fog;
  ctx.fillRect(0, horizonY - 26, viewW, 71);
}

function drawSkyRails(dist, isFever) {
  const maxZ = 92;
  const steps = 30;

  // Deck polygon from far to near
  const leftPts = [];
  const rightPts = [];
  for (let i = 0; i <= steps; i++) {
    const z = (i / steps) * maxZ;
    leftPts.push(project(-0.62, 0, z));
    rightPts.push(project(2.62, 0, z));
  }

  // Main elevated deck body
  ctx.beginPath();
  ctx.moveTo(leftPts[0].x, leftPts[0].y);
  for (let i = 1; i <= steps; i++) ctx.lineTo(leftPts[i].x, leftPts[i].y);
  for (let i = steps; i >= 0; i--) ctx.lineTo(rightPts[i].x, rightPts[i].y);
  ctx.closePath();
  const deckGrad = ctx.createLinearGradient(0, leftPts[steps].y, 0, leftPts[0].y);
  deckGrad.addColorStop(0, '#2C1459');
  deckGrad.addColorStop(0.45, '#190C3E');
  deckGrad.addColorStop(1, '#10082B');
  ctx.fillStyle = deckGrad;
  ctx.fill();

  // Animated sleeper ties & suspension pylons rushing toward camera
  const tieSpacing = 3.2;
  const tieOffset = dist % tieSpacing;
  for (let z = maxZ; z >= 0.4; z -= tieSpacing) {
    const tz = z - tieOffset;
    if (tz < 0.2) continue;
    const pL = project(-0.56, 0, tz);
    const pR = project(2.56, 0, tz);
    const alpha = Math.max(0.08, Math.min(0.65, 1 - tz / maxZ));
    ctx.strokeStyle = isFever
      ? `rgba(255, 79, 216, ${alpha.toFixed(2)})`
      : `rgba(86, 224, 255, ${(alpha * 0.6).toFixed(2)})`;
    ctx.lineWidth = Math.max(1, 3.2 * pL.scale);
    ctx.beginPath();
    ctx.moveTo(pL.x, pL.y);
    ctx.lineTo(pR.x, pR.y);
    ctx.stroke();
  }

  // Overhead suspension arches every 28m
  const archSpacing = 28;
  const archOffset = dist % archSpacing;
  for (let z = maxZ; z >= 2; z -= archSpacing) {
    const az = z - archOffset;
    if (az < 1.2 || az > maxZ) continue;
    const bL = project(-0.72, 0, az);
    const tL = project(-0.72, 4.4, az);
    const bR = project(2.72, 0, az);
    const tR = project(2.72, 4.4, az);
    const alpha = Math.max(0.1, Math.min(0.8, 1 - az / maxZ));
    ctx.strokeStyle = isFever
      ? `rgba(255, 218, 90, ${alpha.toFixed(2)})`
      : `rgba(255, 79, 216, ${(alpha * 0.72).toFixed(2)})`;
    ctx.lineWidth = Math.max(1.5, 5 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(bL.x, bL.y);
    ctx.lineTo(tL.x, tL.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(bR.x, bR.y);
    ctx.stroke();
  }

  // 3-lane twin steel rails + glowing center energy conduits
  for (let lane = 0; lane < 3; lane++) {
    for (const railOff of [-0.18, 0.18]) {
      ctx.beginPath();
      for (let i = 0; i <= steps; i++) {
        const p = project(lane + railOff, 0.02, (i / steps) * maxZ);
        i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
      }
      ctx.strokeStyle = 'rgba(180, 238, 255, 0.55)';
      ctx.lineWidth = 2.2;
      ctx.stroke();
    }
    // Luminous center conduit
    ctx.beginPath();
    for (let i = 0; i <= steps; i++) {
      const p = project(lane, 0.01, (i / steps) * maxZ);
      i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y);
    }
    ctx.strokeStyle = isFever ? 'rgba(255, 215, 80, 0.65)' : 'rgba(34, 242, 255, 0.35)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Glowing outer neon guardrails
  for (const pts of [leftPts, rightPts]) {
    ctx.beginPath();
    pts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
    ctx.strokeStyle = isFever ? '#FFD13B' : '#22F2FF';
    ctx.lineWidth = 4;
    ctx.shadowColor = isFever ? '#FF4FD8' : '#22F2FF';
    ctx.shadowBlur = 12;
    ctx.stroke();
    ctx.shadowBlur = 0;
  }
}

function drawObstacle(o) {
  if (o.z > 90 || o.z + o.len < -2) return;

  if (o.type === 'train') {
    const frontZ = Math.max(0.2, o.z);
    const backZ = Math.min(92, o.z + o.len);
    const fL = project(o.lane - 0.38, 0, frontZ);
    const fR = project(o.lane + 0.38, 0, frontZ);
    const fTL = project(o.lane - 0.34, 1.95, frontZ);
    const fTR = project(o.lane + 0.34, 1.95, frontZ);
    const bTL = project(o.lane - 0.34, 1.95, backZ);
    const bTR = project(o.lane + 0.34, 1.95, backZ);

    // Roof
    ctx.fillStyle = '#2E1E6B';
    ctx.beginPath();
    ctx.moveTo(fTL.x, fTL.y);
    ctx.lineTo(fTR.x, fTR.y);
    ctx.lineTo(bTR.x, bTR.y);
    ctx.lineTo(bTL.x, bTL.y);
    ctx.closePath();
    ctx.fill();

    // Front face
    const fg = ctx.createLinearGradient(0, fTL.y, 0, fL.y);
    fg.addColorStop(0, '#5A36B8');
    fg.addColorStop(0.55, '#2A1668');
    fg.addColorStop(1, '#160B3B');
    ctx.fillStyle = fg;
    ctx.beginPath();
    ctx.moveTo(fTL.x, fTL.y);
    ctx.lineTo(fTR.x, fTR.y);
    ctx.lineTo(fR.x, fR.y);
    ctx.lineTo(fL.x, fL.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FF4FD8';
    ctx.lineWidth = Math.max(1.2, 2.6 * fL.scale);
    ctx.stroke();

    // Cockpit windshield
    const wW = (fTR.x - fTL.x) * 0.72;
    const wH = (fL.y - fTL.y) * 0.34;
    const wX = (fTL.x + fTR.x) * 0.5 - wW * 0.5;
    const wY = fTL.y + (fL.y - fTL.y) * 0.14;
    ctx.fillStyle = '#7BF8FF';
    ctx.fillRect(wX, wY, wW, wH);

    // Dual glowing headlights
    const hlR = Math.max(2, 6 * fL.scale);
    ctx.fillStyle = '#FFF5A5';
    ctx.beginPath();
    ctx.arc(fL.x + (fR.x - fL.x) * 0.22, fL.y - (fL.y - fTL.y) * 0.2, hlR, 0, Math.PI * 2);
    ctx.arc(fL.x + (fR.x - fL.x) * 0.78, fL.y - (fL.y - fTL.y) * 0.2, hlR, 0, Math.PI * 2);
    ctx.fill();
    return;
  }

  if (o.type === 'low') {
    const pL = project(o.lane - 0.4, 0, o.z);
    const pR = project(o.lane + 0.4, 0, o.z);
    const tL = project(o.lane - 0.4, 0.92, o.z);
    const tR = project(o.lane + 0.4, 0.92, o.z);

    // Glowing hurdle beam
    const g = ctx.createLinearGradient(0, tL.y, 0, pL.y);
    g.addColorStop(0, '#FFD13B');
    g.addColorStop(0.55, '#FF5A2E');
    g.addColorStop(1, '#9E1438');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(tL.x, tL.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(pR.x, pR.y);
    ctx.lineTo(pL.x, pL.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#FFF5B8';
    ctx.lineWidth = Math.max(1.2, 2.4 * pL.scale);
    ctx.stroke();

    // Upward jump chevron cue
    const cx = (tL.x + tR.x) * 0.5;
    const cy = (tL.y + pL.y) * 0.5;
    const sz = Math.max(4, 11 * pL.scale);
    ctx.strokeStyle = '#FFFFFF';
    ctx.lineWidth = Math.max(1.4, 2.6 * pL.scale);
    ctx.beginPath();
    ctx.moveTo(cx - sz, cy + sz * 0.35);
    ctx.lineTo(cx, cy - sz * 0.45);
    ctx.lineTo(cx + sz, cy + sz * 0.35);
    ctx.stroke();
    return;
  }

  if (o.type === 'high') {
    const bL = project(o.lane - 0.42, 0, o.z);
    const bR = project(o.lane + 0.42, 0, o.z);
    const mL = project(o.lane - 0.42, 1.05, o.z);
    const mR = project(o.lane + 0.42, 1.05, o.z);
    const tL = project(o.lane - 0.42, 2.15, o.z);
    const tR = project(o.lane + 0.42, 2.15, o.z);

    // Side pillars
    ctx.strokeStyle = '#7C5CFF';
    ctx.lineWidth = Math.max(2, 5.5 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(bL.x, bL.y);
    ctx.lineTo(tL.x, tL.y);
    ctx.moveTo(bR.x, bR.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.stroke();

    // Overhead neon sign (roll underneath!)
    const sg = ctx.createLinearGradient(0, tL.y, 0, mL.y);
    sg.addColorStop(0, '#FF4FD8');
    sg.addColorStop(1, '#5815B5');
    ctx.fillStyle = sg;
    ctx.beginPath();
    ctx.moveTo(tL.x, tL.y);
    ctx.lineTo(tR.x, tR.y);
    ctx.lineTo(mR.x, mR.y);
    ctx.lineTo(mL.x, mL.y);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#22F2FF';
    ctx.lineWidth = Math.max(1.2, 2.5 * bL.scale);
    ctx.stroke();

    // Downward roll chevron cue
    const cx = (mL.x + mR.x) * 0.5;
    const cy = (tL.y + mL.y) * 0.5;
    const sz = Math.max(4, 10 * bL.scale);
    ctx.strokeStyle = '#7BF8FF';
    ctx.lineWidth = Math.max(1.4, 2.6 * bL.scale);
    ctx.beginPath();
    ctx.moveTo(cx - sz, cy - sz * 0.35);
    ctx.lineTo(cx, cy + sz * 0.45);
    ctx.lineTo(cx + sz, cy - sz * 0.35);
    ctx.stroke();
  }
}

function drawCoin(c) {
  if (c.z > 88 || c.z < -1.5) return;
  const p = project(c.x, c.y + Math.sin(animTime * 6 + c.id) * 0.08, c.z);
  const r = Math.max(3, 14 * p.scale);
  const spin = Math.max(0.32, Math.abs(Math.cos(animTime * 5 + c.id * 0.7)));

  // Shadow on rail
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, r * 0.85, r * 0.28, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3D gold coin
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.scale(spin, 1);
  const cg = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
  cg.addColorStop(0, '#FFFAC2');
  cg.addColorStop(0.55, '#FFD13B');
  cg.addColorStop(1, '#D97200');
  ctx.fillStyle = cg;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#FFF9D6';
  ctx.lineWidth = Math.max(1, 2 * p.scale);
  ctx.stroke();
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

  // Crisp letter emblem (zero emojis)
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
  const lean = engine ? (engine.lane - engine.laneX) * 0.36 + engine.edgeBounceDir * engine.edgeBounce * 0.6 : Math.cos(animTime * 1.1) * 0.12;

  const p = project(laneX, jumpY, 0.55);
  const s = p.scale * 1.08;

  // Ground shadow
  const shadowScale = Math.max(0.35, 1 - jumpY * 0.18);
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.beginPath();
  ctx.ellipse(p.x, p.groundY, 30 * s * shadowScale, 10 * s * shadowScale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(lean);

  // Hoverboard under feet (always visible as signature sky-rail hoverboard!)
  const boardY = -4 * s;
  ctx.save();
  ctx.shadowColor = isFever ? '#FF4FD8' : board.primary;
  ctx.shadowBlur = isShield || isFever ? 22 : 12;
  ctx.fillStyle = board.primary;
  ctx.beginPath();
  ctx.roundRect(-24 * s, boardY, 48 * s, 11 * s, 6 * s);
  ctx.fill();
  ctx.strokeStyle = board.accent;
  ctx.lineWidth = 2.4 * s;
  ctx.stroke();
  ctx.restore();

  // Jet thrusters when Jet Boost or Fever is active
  if (isJet || isFever) {
    const flameLen = (22 + Math.sin(animTime * 40) * 8) * s;
    for (const fx of [-13 * s, 13 * s]) {
      const fg = ctx.createLinearGradient(fx, boardY + 8 * s, fx, boardY + 8 * s + flameLen);
      fg.addColorStop(0, '#FFF8B8');
      fg.addColorStop(0.5, '#FF6B35');
      fg.addColorStop(1, 'rgba(255,46,147,0)');
      ctx.fillStyle = fg;
      ctx.beginPath();
      ctx.moveTo(fx - 5 * s, boardY + 8 * s);
      ctx.lineTo(fx + 5 * s, boardY + 8 * s);
      ctx.lineTo(fx, boardY + 8 * s + flameLen);
      ctx.closePath();
      ctx.fill();
    }
  }

  // Stylized Runner body
  if (isRolling) {
    // Tucked neon-streaked roll sphere
    ctx.fillStyle = runner.suit;
    ctx.beginPath();
    ctx.arc(0, -20 * s, 17 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = runner.primary;
    ctx.lineWidth = 3.5 * s;
    ctx.stroke();
  } else {
    const stride = Math.sin(animTime * 16) * 6 * s;
    // Legs
    ctx.strokeStyle = runner.suit;
    ctx.lineWidth = 8 * s;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7 * s, -22 * s);
    ctx.lineTo(-9 * s, -5 * s + stride * 0.35);
    ctx.moveTo(7 * s, -22 * s);
    ctx.lineTo(9 * s, -5 * s - stride * 0.35);
    ctx.stroke();

    // Torso jacket
    ctx.fillStyle = runner.suit;
    ctx.beginPath();
    ctx.roundRect(-15 * s, -54 * s, 30 * s, 34 * s, 10 * s);
    ctx.fill();
    ctx.strokeStyle = runner.primary;
    ctx.lineWidth = 2.6 * s;
    ctx.stroke();

    // Glowing backpack/stripe
    ctx.fillStyle = runner.secondary;
    ctx.beginPath();
    ctx.roundRect(-7 * s, -48 * s, 14 * s, 18 * s, 5 * s);
    ctx.fill();

    // Head + Cyber Visor Helmet
    ctx.fillStyle = runner.primary;
    ctx.beginPath();
    ctx.arc(0, -68 * s, 13 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = runner.visor;
    ctx.beginPath();
    ctx.roundRect(-9 * s, -72 * s, 18 * s, 7 * s, 3.5 * s);
    ctx.fill();
  }

  // Hoverboard Shield Dome
  if (isShield || (engine && engine.invincibleTimer > 0)) {
    ctx.strokeStyle = isFever ? '#FFD13B' : '#22F2FF';
    ctx.lineWidth = 3 * s;
    ctx.fillStyle = 'rgba(34, 242, 255, 0.14)';
    ctx.beginPath();
    ctx.arc(0, -36 * s, 46 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  ctx.restore();
}

function drawSpeedLines(isFever) {
  if (save.reduceMotion) return;
  const speedFactor = engine ? Math.max(0, (engine.speed - 22) / 30) : 0.25;
  const alpha = isFever ? 0.52 : speedFactor * 0.34;
  if (alpha <= 0.04) return;

  const cx = viewW * 0.5;
  const cy = viewH * 0.38;
  ctx.save();
  ctx.strokeStyle = isFever ? `rgba(255, 224, 102, ${alpha.toFixed(2)})` : `rgba(130, 245, 255, ${alpha.toFixed(2)})`;
  ctx.lineWidth = isFever ? 2.4 : 1.5;
  for (const sl of speedLines) {
    const r0 = ((sl.dist + animTime * sl.speed * (isFever ? 1.8 : 1)) % 1) * Math.max(viewW, viewH) * 0.72 + 70;
    const r1 = r0 + sl.len * (isFever ? 1.5 : 1);
    ctx.beginPath();
    ctx.moveTo(cx + Math.cos(sl.angle) * r0, cy + Math.sin(sl.angle) * r0);
    ctx.lineTo(cx + Math.cos(sl.angle) * r1, cy + Math.sin(sl.angle) * r1);
    ctx.stroke();
  }
  ctx.restore();
}

function drawParticlesAndPopups(dt) {
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.life -= dt;
    if (pt.life <= 0) { particles.splice(i, 1); continue; }
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += 420 * dt;
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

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
  if (feverFlash > 0) feverFlash = Math.max(0, feverFlash - dt * 1.4);

  // Camera shake transform
  ctx.save();
  if (shakeTimer > 0) {
    shakeTimer -= dt;
    const sx = (Math.random() - 0.5) * shakeMag * 2;
    const sy = (Math.random() - 0.5) * shakeMag * 2;
    ctx.translate(sx, sy);
    if (shakeTimer <= 0) shakeMag = 0;
  }

  const isFever = !!(engine && engine.feverTimer > 0);
  const dist = engine ? engine.distance : animTime * 22;

  drawSkyAndCity(isFever);
  drawSkyRails(dist, isFever);

  if (engine) {
    // Painter's algorithm: sort obstacles, coins, pickups back-to-front by z
    const drawList = [];
    for (const o of engine.obstacles) drawList.push({ z: o.z + o.len * 0.5, fn: () => drawObstacle(o) });
    for (const c of engine.coins) drawList.push({ z: c.z, fn: () => drawCoin(c) });
    for (const pk of engine.pickups) drawList.push({ z: pk.z, fn: () => drawPickup(pk) });
    drawList.sort((a, b) => b.z - a.z);
    for (const item of drawList) item.fn();
  }

  drawRunner();
  drawSpeedLines(isFever);
  drawParticlesAndPopups(dt);

  if (feverFlash > 0) {
    ctx.fillStyle = `rgba(255, 79, 216, ${(feverFlash * 0.35).toFixed(2)})`;
    ctx.fillRect(0, 0, viewW, viewH);
  }

  ctx.restore();
  requestAnimationFrame(loop);
}

// Expose clean QA inspection handle (used by Playwright visual & onboarding tests)
window.__RAIL_RUSH__ = {
  getSave: () => save,
  getEngine: () => engine,
  getMode: () => mode,
  startRun,
  openHome,
  openShop,
  openGarage,
  openDaily,
  stageMidRunForQA: () => {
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
      { id: 901, type: 'train', lane: 0, z: 16, len: 10.5, nearMissed: false },
      { id: 902, type: 'low', lane: 1, z: 24, len: 1.8, nearMissed: false },
      { id: 903, type: 'high', lane: 2, z: 32, len: 2.2, nearMissed: false },
      { id: 904, type: 'train', lane: 2, z: 48, len: 10.5, nearMissed: false },
    ];
    engine.coins = [
      { id: 910, lane: 1, x: 1, y: 0.55, z: 9, collected: false },
      { id: 911, lane: 1, x: 1, y: 0.55, z: 13, collected: false },
      { id: 912, lane: 1, x: 1, y: 1.2, z: 20, collected: false },
      { id: 913, lane: 1, x: 1, y: 2.0, z: 24, collected: false },
      { id: 914, lane: 1, x: 1, y: 1.2, z: 28, collected: false },
    ];
    engine.pickups = [
      { id: 920, kind: 'magnet', lane: 2, y: 0.9, z: 18, collected: false },
    ];
    syncHudUI();
  },
  triggerFeverForQA: () => {
    if (!engine) return;
    engine.feverCharge = 100;
    engine.feverTimer = 8.0;
    engine.combo = 12;
    engine.comboTimer = 3.0;
    engine.shieldTimer = 9.0;
    syncHudUI();
  },
  triggerReviveForQA: () => {
    if (!engine) return;
    engine.distance = 342;
    engine.score = 1840;
    engine.runCoins = 48;
    engine.phase = 'revive';
    showReviveModal({ distance: 342, score: 1840, reviveCost: ECONOMY.REVIVE_COST });
  },
};

syncHomeUI();
requestAnimationFrame(loop);
