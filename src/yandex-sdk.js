// Официальный адаптер Яндекс Игр SDK (v65)
// Безопасно работает и вне платформы (локальный/GitHub Pages режим)

let ysdk = null;
let player = null;
let readySent = false;
let gameplayActive = false;
let lastCloudPushAt = 0;
let pendingCloudTimer = null;

export function isYandexAvailable() {
  return !!ysdk;
}

export function isPlayerAuthorized() {
  try {
    return !!(player && typeof player.getMode === 'function' && player.getMode() !== 'lite');
  } catch {
    return false;
  }
}

export async function initYandexSDK() {
  if (ysdk) return ysdk;
  if (typeof window === 'undefined' || !window.YaGames || typeof window.YaGames.init !== 'function') {
    console.info('[YandexSDK] /sdk.js недоступен — работаем в локальном гостевом режиме.');
    return null;
  }
  try {
    ysdk = await window.YaGames.init();
    console.info('[YandexSDK] Инициализирован успешно.');
    try {
      player = await ysdk.getPlayer({ scopes: false });
    } catch (e) {
      console.warn('[YandexSDK] Гостевой режим (getPlayer):', e?.message || e);
    }
    return ysdk;
  } catch (e) {
    console.warn('[YandexSDK] Ошибка инициализации SDK:', e?.message || e);
    ysdk = null;
    return null;
  }
}

export function signalGameReady() {
  if (readySent || !ysdk) return;
  try {
    ysdk.features?.LoadingAPI?.ready?.();
    readySent = true;
    console.info('[YandexSDK] LoadingAPI.ready() отправлен.');
  } catch (e) {
    console.warn('[YandexSDK] LoadingAPI.ready() error:', e?.message || e);
  }
}

export function gameplayStart() {
  if (gameplayActive || !ysdk) return;
  try {
    ysdk.features?.GameplayAPI?.start?.();
    gameplayActive = true;
  } catch (e) {
    console.warn('[YandexSDK] GameplayAPI.start() error:', e?.message || e);
  }
}

export function gameplayStop() {
  if (!gameplayActive || !ysdk) return;
  try {
    ysdk.features?.GameplayAPI?.stop?.();
    gameplayActive = false;
  } catch (e) {
    console.warn('[YandexSDK] GameplayAPI.stop() error:', e?.message || e);
  }
}

export async function requestAuth() {
  if (!ysdk) return false;
  try {
    if (!player) player = await ysdk.getPlayer({ scopes: false });
    if (isPlayerAuthorized()) return true;
    await ysdk.auth.openAuthDialog();
    player = await ysdk.getPlayer({ scopes: false });
    return isPlayerAuthorized();
  } catch (e) {
    console.warn('[YandexSDK] Авторизация отменена или недоступна:', e?.message || e);
    return false;
  }
}

export async function loadCloudSave() {
  if (!player || !isPlayerAuthorized()) return null;
  try {
    const data = await player.getData(['save']);
    return data && data.save && typeof data.save === 'object' ? data.save : null;
  } catch (e) {
    console.warn('[YandexSDK] Ошибка загрузки облачного сохранения:', e?.message || e);
    return null;
  }
}

export async function saveCloudSaveNow(stateObj) {
  if (!player || !isPlayerAuthorized() || !stateObj) return false;
  try {
    lastCloudPushAt = Date.now();
    await player.setData({ save: stateObj }, true);
    return true;
  } catch (e) {
    console.warn('[YandexSDK] Ошибка облачного сохранения:', e?.message || e);
    return false;
  }
}

// Умеренная очередь сохранения (не чаще 1 раза в 10 сек)
export function scheduleCloudSave(stateObj, delayMs = 10000) {
  if (!player || !isPlayerAuthorized() || !stateObj) return;
  const elapsed = Date.now() - lastCloudPushAt;
  if (elapsed >= delayMs) {
    saveCloudSaveNow(stateObj);
    return;
  }
  if (pendingCloudTimer) return;
  pendingCloudTimer = setTimeout(() => {
    pendingCloudTimer = null;
    saveCloudSaveNow(stateObj);
  }, delayMs - elapsed);
}

export function showInterstitial({ onOpen, onClose, onError } = {}) {
  if (!ysdk?.adv?.showFullscreenAdv) {
    onClose?.(false);
    return;
  }
  ysdk.adv.showFullscreenAdv({
    callbacks: {
      onOpen: () => {
        gameplayStop();
        onOpen?.();
      },
      onClose: (wasShown) => {
        onClose?.(wasShown);
      },
      onError: (err) => {
        console.warn('[YandexSDK] Interstitial error:', err);
        onError?.(err);
      },
    },
  });
}

export function showRewarded({ onOpen, onRewarded, onClose, onError } = {}) {
  if (!ysdk?.adv?.showRewardedVideo) {
    onError?.(new Error('Rewarded ads unavailable'));
    return;
  }
  let rewarded = false;
  ysdk.adv.showRewardedVideo({
    callbacks: {
      onOpen: () => {
        gameplayStop();
        onOpen?.();
      },
      onRewarded: () => {
        rewarded = true;
        onRewarded?.();
      },
      onClose: () => {
        onClose?.(rewarded);
      },
      onError: (err) => {
        console.warn('[YandexSDK] Rewarded error:', err);
        onError?.(err);
      },
    },
  });
}
