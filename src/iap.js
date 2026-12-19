// Rail Rush — Native Swift StoreKit 2 IAP wrapper + Web QA fallback
import { setAdsRemoved } from './ads.js';

export const BUNDLE_ID = 'com.riverdevelopment.railrush';

// All descriptions strictly <= 55 characters for App Store Connect compliance.
export const IAP_CATALOG = [
  {
    id: 'com.riverdevelopment.railrush.starter_pack',
    key: 'starter_pack',
    title: 'Warp Starter Pack',
    description: 'Remove Ads + 500 Coins + Neon Hoverboard.',
    type: 'non_consumable',
    fallbackPrice: '$2.99',
    badge: 'BEST VALUE',
    grant: { removeAds: true, coins: 500, boardId: 'neon', shields: 3 },
  },
  {
    id: 'com.riverdevelopment.railrush.remove_ads',
    key: 'remove_ads',
    title: 'Remove Ads',
    description: 'Permanently remove all interstitial ads.',
    type: 'non_consumable',
    fallbackPrice: '$3.99',
    badge: null,
    grant: { removeAds: true },
  },
  {
    id: 'com.riverdevelopment.railrush.coins_small',
    key: 'coins_small',
    title: 'Coin Pouch',
    description: '500 Gold Coins for upgrades and skins.',
    type: 'consumable',
    fallbackPrice: '$0.99',
    badge: null,
    grant: { coins: 500 },
  },
  {
    id: 'com.riverdevelopment.railrush.coins_medium',
    key: 'coins_medium',
    title: 'Star Vault',
    description: '1,800 Gold Coins to unlock runners fast.',
    type: 'consumable',
    fallbackPrice: '$2.99',
    badge: 'POPULAR',
    grant: { coins: 1800 },
  },
  {
    id: 'com.riverdevelopment.railrush.coins_large',
    key: 'coins_large',
    title: 'Mega Star Stash',
    description: '5,000 Gold Coins for the full star garage.',
    type: 'consumable',
    fallbackPrice: '$6.99',
    badge: null,
    grant: { coins: 5000 },
  },
];

const localizedPrices = new Map();
const processedTxIds = new Set();
let onGrantCb = null;
let ownedIds = new Set();

function getStoreKit() {
  if (typeof window === 'undefined') return null;
  if (!window.Capacitor?.isNativePlatform?.()) return null;
  return window.Capacitor?.Plugins?.StoreKit || null;
}

export function getCatalog() {
  return IAP_CATALOG;
}

export function getDisplayPrice(productId) {
  if (localizedPrices.has(productId)) return localizedPrices.get(productId);
  const item = IAP_CATALOG.find((p) => p.id === productId);
  return item ? item.fallbackPrice : '$0.99';
}

export function isOwned(productId) {
  return ownedIds.has(productId);
}

export function hydrateOwnedFromSave(savedIds = []) {
  ownedIds = new Set(Array.isArray(savedIds) ? savedIds : []);
  if (
    ownedIds.has('com.riverdevelopment.railrush.remove_ads') ||
    ownedIds.has('com.riverdevelopment.railrush.starter_pack')
  ) {
    setAdsRemoved(true);
  }
}

export function getOwnedIds() {
  return Array.from(ownedIds);
}

function applyGrant(productId, isRestore = false, txId = null) {
  if (txId && processedTxIds.has(txId)) return { applied: false, duplicate: true };
  const item = IAP_CATALOG.find((p) => p.id === productId);
  if (!item) return { applied: false };

  if (item.type === 'non_consumable') {
    const already = ownedIds.has(productId);
    ownedIds.add(productId);
    if (item.grant.removeAds) setAdsRemoved(true);
    if (already && isRestore) {
      if (onGrantCb) onGrantCb(item, { isRestore: true, alreadyOwned: true });
      return { applied: false, alreadyOwned: true };
    }
  }

  if (txId) processedTxIds.add(txId);
  if (onGrantCb) onGrantCb(item, { isRestore, alreadyOwned: false });
  return { applied: true, item };
}

export async function initIAP(onGrant) {
  onGrantCb = onGrant;
  const sk = getStoreKit();
  if (!sk) return { native: false };

  try {
    const ids = IAP_CATALOG.map((p) => p.id);
    const prodRes = await sk.getProducts({ productIds: ids });
    if (Array.isArray(prodRes?.products)) {
      for (const p of prodRes.products) {
        if (p.id && p.displayPrice) localizedPrices.set(p.id, p.displayPrice);
      }
    }

    const entRes = await sk.getEntitlements();
    if (Array.isArray(entRes?.productIds)) {
      for (const pid of entRes.productIds) {
        applyGrant(pid, true);
      }
    }

    if (sk.addListener) {
      sk.addListener('transactionUpdate', (data) => {
        if (data?.productId) {
          applyGrant(data.productId, false, data.transactionId || null);
        }
      });
    }
    return { native: true };
  } catch (_) {
    return { native: false };
  }
}

export async function purchaseProduct(productId) {
  const item = IAP_CATALOG.find((p) => p.id === productId);
  if (!item) return { status: 'error', message: 'Unknown product' };
  if (item.type === 'non_consumable' && ownedIds.has(productId)) {
    return { status: 'already_owned', item };
  }

  const sk = getStoreKit();
  if (!sk) {
    // Web / Playwright QA preview mode
    const res = applyGrant(productId, false, 'preview-' + Date.now() + '-' + Math.random());
    return { status: 'purchased', preview: true, item, applied: res.applied };
  }

  try {
    const res = await sk.purchase({ productId });
    if (res?.status === 'purchased') {
      applyGrant(productId, false, res.transactionId || null);
      return { status: 'purchased', item };
    }
    if (res?.status === 'cancelled') return { status: 'cancelled' };
    if (res?.status === 'pending') return { status: 'pending' };
    return { status: 'failed' };
  } catch (err) {
    return { status: 'error', message: err?.message || 'Purchase failed' };
  }
}

export async function restorePurchases() {
  const sk = getStoreKit();
  if (!sk) {
    const restored = getOwnedIds();
    for (const pid of restored) applyGrant(pid, true);
    return { status: 'restored', preview: true, restoredCount: restored.length, productIds: restored };
  }

  try {
    const res = await sk.restorePurchases();
    const list = Array.isArray(res?.productIds) ? res.productIds : [];
    for (const pid of list) applyGrant(pid, true);
    return { status: 'restored', restoredCount: list.length, productIds: list };
  } catch (err) {
    return { status: 'error', message: err?.message || 'Restore failed' };
  }
}
