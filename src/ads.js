// Rail Rush — Google AdMob (@capacitor-community/admob ^9.1.0) wrapper
// Ad pacing rules (Studio KB):
// - No banner ads
// - Ad-free onboarding: no interstitials in first 2 completed runs OR first 75s of session
// - Interstitial cap: max 1 per 3 completed runs AND >= 45s cooldown
// - Watching a rewarded ad resets the interstitial cooldown & run counter
// - Remove Ads permanently disables interstitials while keeping opt-in rewarded ads available
// - NEVER show HTML placeholder ads on native iOS

import { setAdMuted } from './audio.js';

const TEST_AD_UNITS = {
  interstitial: 'ca-app-pub-3940256099942544/4411468910',
  rewarded: 'ca-app-pub-3940256099942544/1712485313',
  isTesting: true,
};

// PHASE 3 SWAP: Replace placeholders with Rail Rush live AdMob unit IDs (pub-8642308061772821)
// and flip USE_LIVE_ADS = true before TestFlight build.
const LIVE_AD_UNITS = {
  interstitial: 'ca-app-pub-8642308061772821/REPLACE_INTERSTITIAL',
  rewarded: 'ca-app-pub-8642308061772821/REPLACE_REWARDED',
  isTesting: false,
};

export const USE_LIVE_ADS = false;
export const ADMOB_IOS = {
  ...(USE_LIVE_ADS ? LIVE_AD_UNITS : TEST_AD_UNITS),
};

export const AD_POLICY = {
  MIN_RUNS_BEFORE_INTERSTITIAL: 2,
  MIN_SESSION_MS_BEFORE_INTERSTITIAL: 75000,
  RUNS_PER_INTERSTITIAL: 3,
  INTERSTITIAL_COOLDOWN_MS: 45000,
};

let initialized = false;
let interstitialReady = false;
let rewardedReady = false;
let adsRemoved = false;

export const adState = {
  sessionStartMs: Date.now(),
  completedRuns: 0,
  runsSinceLastInterstitial: 0,
  lastInterstitialMs: 0,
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

export function canShowInterstitial(state = adState, nowMs = Date.now(), removed = adsRemoved) {
  if (removed) return false;
  if (state.completedRuns < AD_POLICY.MIN_RUNS_BEFORE_INTERSTITIAL) return false;
  if (nowMs - state.sessionStartMs < AD_POLICY.MIN_SESSION_MS_BEFORE_INTERSTITIAL) return false;
  if (state.runsSinceLastInterstitial < AD_POLICY.RUNS_PER_INTERSTITIAL) return false;
  if (state.lastInterstitialMs > 0 && nowMs - state.lastInterstitialMs < AD_POLICY.INTERSTITIAL_COOLDOWN_MS) {
    return false;
  }
  return true;
}

export function recordRunCompleted(state = adState) {
  state.completedRuns += 1;
  state.runsSinceLastInterstitial += 1;
}

export function resetInterstitialCooldown(state = adState, nowMs = Date.now()) {
  state.lastInterstitialMs = nowMs;
  state.runsSinceLastInterstitial = 0;
}

export async function initAds() {
  if (initialized) return;
  initialized = true;
  adState.sessionStartMs = Date.now();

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
    resetInterstitialCooldown(adState, now);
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
    resetInterstitialCooldown(adState, Date.now());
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
    resetInterstitialCooldown(adState, Date.now());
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
    if (earned) resetInterstitialCooldown(adState, Date.now());
    return { rewarded: earned };
  } catch (_) {
    setAdMuted(false);
    rewardedReady = false;
    preloadRewarded();
    return { rewarded: false, reason: 'error' };
  }
}
