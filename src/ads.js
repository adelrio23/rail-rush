// Rail Rush — Google AdMob (@capacitor-community/admob ^9.1.0) wrapper
// Ad pacing rules (Studio KB):
// - No banner ads
// - §16 first-ever interstitial: >= 3 lifetime completed runs AND >= 3 min (180s) lifetime session time
// - §16 later sessions: 75s warm-up before any interstitial
// - §16 frequency: max 1 per 3 completed runs AND >= 120s since last interstitial
// - §16 session cap: max 3 interstitials per session
// - §16 rewarded protection: no interstitial for 120s AND 2 completed runs after any rewarded ad
// - Interstitials only after Game Over / Run Summary (never before the Revive choice)
// - Remove Ads permanently disables interstitials while keeping opt-in rewarded ads available
// - NEVER show HTML placeholder ads on native iOS

import { setAdMuted } from './audio.js';

// Google official iOS test units — unused dev fallback only (never active while USE_LIVE_ADS = true).
const TEST_AD_UNITS = {
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
  isTesting: true,
};

// Rail Rush live AdMob ad units (publisher pub-8642308061772821).
const LIVE_AD_UNITS = {
  interstitial: 'ca-app-pub-8642308061772821/3281516179',
  rewarded: 'ca-app-pub-8642308061772821/4294022972',
  isTesting: false,
};

export const USE_LIVE_ADS = true;
export const ADMOB_IOS = {
  ...(USE_LIVE_ADS ? LIVE_AD_UNITS : TEST_AD_UNITS),
};

export const AD_POLICY = {
  // First-ever interstitial (lifetime)
  FIRST_MIN_RUNS: 3,
  FIRST_MIN_PLAY_MS: 180000,
  // Later sessions warm-up
  LATER_SESSION_WARMUP_MS: 75000,
  // Frequency
  RUNS_PER_INTERSTITIAL: 3,
  INTERSTITIAL_COOLDOWN_MS: 120000,
  // Session cap
  MAX_INTERSTITIALS_PER_SESSION: 3,
  // Rewarded protection
  POST_REWARDED_COOLDOWN_MS: 120000,
  POST_REWARDED_MIN_RUNS: 2,
};

const LIFETIME_KEY = 'space_runner_ad_lifetime_v1';

function loadLifetime() {
  try {
    if (typeof localStorage === 'undefined') return null;
    const raw = localStorage.getItem(LIFETIME_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) {
    return null;
  }
}

export function saveLifetime(state = adState) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(LIFETIME_KEY, JSON.stringify({
      runs: state.lifetimeRuns,
      playMs: lifetimePlayMs(state),
      interstitialsShown: state.lifetimeInterstitials,
    }));
  } catch (_) {}
}

function lifetimePlayMs(state, nowMs = Date.now()) {
  return (state.lifetimePlayBaseMs || 0) + Math.max(0, nowMs - state.sessionStartMs);
}

let initialized = false;
let interstitialReady = false;
let rewardedReady = false;
let adsRemoved = false;

const _lt = loadLifetime() || {};
export const adState = {
  sessionStartMs: Date.now(),
  completedRuns: 0, // this session
  runsSinceLastInterstitial: 99, // allow first eligible interstitial once gates pass
  lastInterstitialMs: 0,
  interstitialsThisSession: 0,
  lastRewardedMs: 0,
  runsSinceRewarded: 99,
  lifetimeRuns: Number(_lt.runs) || 0,
  lifetimePlayBaseMs: Number(_lt.playMs) || 0,
  lifetimeInterstitials: Number(_lt.interstitialsShown) || 0,
};

export function isNativeIOS() {
  return typeof window !== 'undefined' && !!window.Capacitor?.isNativePlatform?.();
}

function getPlugin() {
  if (typeof window === 'undefined') return null;
  return window.Capacitor?.Plugins?.AdMob || null;
}

export function setAdsRemoved(v) {
  adsRemoved = !!v;
}

export function isAdsRemoved() {
  return adsRemoved;
}

export function interstitialBlockReason(state = adState, nowMs = Date.now(), removed = adsRemoved) {
  if (removed) return 'ads_removed';
  if (state.interstitialsThisSession >= AD_POLICY.MAX_INTERSTITIALS_PER_SESSION) return 'session_cap';
  if (state.lifetimeInterstitials === 0) {
    // First-ever interstitial: >= 3 lifetime runs AND >= 3 minutes
    if (state.lifetimeRuns < AD_POLICY.FIRST_MIN_RUNS) return 'first_runs';
    if (lifetimePlayMs(state, nowMs) < AD_POLICY.FIRST_MIN_PLAY_MS) return 'first_playtime';
  } else if (nowMs - state.sessionStartMs < AD_POLICY.LATER_SESSION_WARMUP_MS) {
    return 'session_warmup';
  }
  if (state.runsSinceLastInterstitial < AD_POLICY.RUNS_PER_INTERSTITIAL) return 'runs_since_interstitial';
  if (state.lastInterstitialMs > 0 && nowMs - state.lastInterstitialMs < AD_POLICY.INTERSTITIAL_COOLDOWN_MS) {
    return 'interstitial_cooldown';
  }
  if (state.lastRewardedMs > 0) {
    if (nowMs - state.lastRewardedMs < AD_POLICY.POST_REWARDED_COOLDOWN_MS) return 'post_rewarded_cooldown';
    if (state.runsSinceRewarded < AD_POLICY.POST_REWARDED_MIN_RUNS) return 'post_rewarded_runs';
  }
  return null;
}

export function canShowInterstitial(state = adState, nowMs = Date.now(), removed = adsRemoved) {
  return interstitialBlockReason(state, nowMs, removed) === null;
}
export function recordRunCompleted(state = adState) {
  state.completedRuns += 1;
  state.lifetimeRuns += 1;
  state.runsSinceLastInterstitial += 1;
  state.runsSinceRewarded += 1;
  saveLifetime(state);
}

// Called when an interstitial was actually shown (or counted in web preview cadence).
export function markInterstitialShown(state = adState, nowMs = Date.now()) {
  state.lastInterstitialMs = nowMs;
  state.runsSinceLastInterstitial = 0;
  state.interstitialsThisSession += 1;
  state.lifetimeInterstitials += 1;
  saveLifetime(state);
}

// §16: watching any rewarded ad opens a 120s (+2 runs) interstitial suppression window.
export function noteRewardedWatched(state = adState, nowMs = Date.now()) {
  state.lastRewardedMs = nowMs;
  state.runsSinceRewarded = 0;
}

// Back-compat alias (kept for older callers): treated as a rewarded-ad suppression mark.
export function resetInterstitialCooldown(state = adState, nowMs = Date.now()) {
  noteRewardedWatched(state, nowMs);
}
export async function initAds() {
  if (initialized) return;
  initialized = true;
  adState.sessionStartMs = Date.now();
  if (typeof window !== 'undefined') {
    window.addEventListener('pagehide', () => saveLifetime(adState));
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') saveLifetime(adState); });
  }

  const A = getPlugin();
  if (!isNativeIOS() || !A) return;

  try {
    // 1. Google UMP Consent
    if (A.requestConsentInfo) {
      const consent = await A.requestConsentInfo({}).catch(() => null);
      if (consent?.isConsentFormAvailable && consent?.status === 'REQUIRED' && A.showConsentForm) {
        await A.showConsentForm().catch(() => {});
      }
    }
    // 2. Apple App Tracking Transparency (ATT)
    if (A.requestTrackingAuthorization) {
      await A.requestTrackingAuthorization().catch(() => {});
    }
    // 3. Initialize AdMob with ParentalGuidance rating
    await A.initialize({
      initializeForTesting: ADMOB_IOS.isTesting,
      maxAdContentRating: 'ParentalGuidance',
    });

    if (A.addListener) {
      A.addListener('onInterstitialAdLoaded', () => { interstitialReady = true; });
      A.addListener('onInterstitialAdFailedToLoad', () => { interstitialReady = false; });
      A.addListener('onInterstitialAdDismissed', () => {
        interstitialReady = false;
        setAdMuted(false);
        preloadInterstitial();
      });
      A.addListener('onRewardedVideoAdLoaded', () => { rewardedReady = true; });
      A.addListener('onRewardedVideoAdFailedToLoad', () => { rewardedReady = false; });
      A.addListener('onRewardedVideoAdDismissed', () => {
        rewardedReady = false;
        setAdMuted(false);
        preloadRewarded();
      });
    }

    preloadInterstitial();
    preloadRewarded();
  } catch (_) {
    // Graceful no-op on failure
  }
}

export async function preloadInterstitial() {
  const A = getPlugin();
  if (!isNativeIOS() || !A || adsRemoved) return;
  try {
    await A.prepareInterstitial({
      adId: ADMOB_IOS.interstitial,
      isTesting: ADMOB_IOS.isTesting,
    });
    interstitialReady = true;
  } catch (_) {
    interstitialReady = false;
  }
}

export async function preloadRewarded() {
  const A = getPlugin();
  if (!isNativeIOS() || !A) return;
  try {
    await A.prepareRewardVideoAd({
      adId: ADMOB_IOS.rewarded,
      isTesting: ADMOB_IOS.isTesting,
    });
    rewardedReady = true;
  } catch (_) {
    rewardedReady = false;
  }
}

export async function maybeShowInterstitial() {
  const now = Date.now();
  if (!canShowInterstitial(adState, now, adsRemoved)) return false;

  const A = getPlugin();
  if (!isNativeIOS() || !A) {
    // Web preview: never show fake HTML ad overlays; just mark cadence
    markInterstitialShown(adState, now);
    return false;
  }

  // Native fallback rule: if not ready, skip cleanly and preload
  if (!interstitialReady) {
    preloadInterstitial();
    return false;
  }

  try {
    setAdMuted(true);
    await A.showInterstitial();
    interstitialReady = false;
    markInterstitialShown(adState, Date.now());
    return true;
  } catch (_) {
    setAdMuted(false);
    interstitialReady = false;
    preloadInterstitial();
    return false;
  }
}

export async function showRewardedAd() {
  const A = getPlugin();
  if (!isNativeIOS() || !A) {
    // Web / Playwright QA preview: grant reward cleanly and reset cooldown
    noteRewardedWatched(adState, Date.now());
    return { rewarded: true, preview: true };
  }

  if (!rewardedReady) {
    await preloadRewarded();
    if (!rewardedReady) return { rewarded: false, reason: 'not_ready' };
  }

  try {
    setAdMuted(true);
    const res = await A.showRewardVideoAd();
    setAdMuted(false);
    rewardedReady = false;
    preloadRewarded();
    const earned = !!(res && (res.amount > 0 || res.type));
    if (earned) noteRewardedWatched(adState, Date.now());
    return { rewarded: earned };
  } catch (_) {
    setAdMuted(false);
    rewardedReady = false;
    preloadRewarded();
    return { rewarded: false, reason: 'error' };
  }
}
