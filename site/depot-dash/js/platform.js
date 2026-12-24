// AUTO-SYNCED from packages/core/platform.js — edit the source in packages/ and run "npm run sync".
import {PLATFORM_CONFIG} from './platform-config.js';

export function isSdkAudioMuted() {
  return Boolean(globalThis.__bluhookSdkMuted);
}

function setSdkAudioMuted(muted) {
  globalThis.__bluhookSdkMuted = Boolean(muted);
}

export function getCloudDataBridge() {
  return globalThis.__bluhookCloudStorage ?? null;
}

function setCloudDataBridge(bridge) {
  globalThis.__bluhookCloudStorage = bridge ?? null;
}

function loadExternalScript(src) {
  if (typeof document === 'undefined' || !src) return Promise.resolve(false);
  const existing = document.querySelector(`script[src="${src}"]`);
  if (existing) return Promise.resolve(true);
  return new Promise(resolve => {
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export class NoOpPlatformAdapter {
  constructor(config = PLATFORM_CONFIG) {
    this.config = config;
    this.id = config.id ?? 'web';
  }
  async init() {}
  gameReady() {}
  levelStart() {}
  levelComplete() {}
  levelFail() {}
  getAdProvider() { return null; }
  async haptic() { return false; }
  isAudioMuted() { return isSdkAudioMuted(); }
  isNativeAndroid() { return false; }
  isAdsRemoved() { return false; }
  isPrivacyOptionsRequired() { return false; }
  isBillingAvailable() { return false; }
  isPlayGamesEnabled() { return false; }
  isPlayGamesAuthenticated() { return false; }
  onEntitlementsChanged() { return () => {}; }
  onPlayGamesChanged() { return () => {}; }
  onAdStateChanged() { return () => {}; }
  async requestReview() { return false; }
  async showPrivacyOptions() { return {consentGranted: true, privacyOptionsRequired: false}; }
  async queryProducts() { return []; }
  async purchaseRemoveAds() { return {purchased: false, error: 'unsupported'}; }
  async restorePurchases() { return {adsRemoved: false}; }
  async signInPlayGames() { return {enabled: false, authenticated: false}; }
  async showAchievements() { return false; }
  async showLeaderboard() { return false; }
  async submitLeaderboardScore() { return false; }
  async unlockAchievement() { return false; }
  async incrementAchievement() { return false; }
  async loadCloudSnapshot() { return null; }
  async saveCloudSnapshot() { return false; }
  recordError() {}
}

export class CrazyGamesPlatformAdapter {
  constructor(config = PLATFORM_CONFIG, {attribution = null, onAudioSuspend = () => {}, onAudioResume = () => {}} = {}) {
    this.config = config;
    this.id = 'crazygames';
    this.attribution = attribution;
    this.onAudioSuspend = onAudioSuspend;
    this.onAudioResume = onAudioResume;
    this.sdk = null;
    this.ready = false;
    this.gameplayActive = false;
    this.loadingStopped = false;
    this.muted = false;
    this.adActive = false;
    this.readyListeners = new Set();
    this.settingsListener = null;
  }

  hasSdkData() {
    return Boolean(this.ready && this.sdk?.data);
  }

  onReady(listener) {
    if (typeof listener !== 'function') return () => {};
    if (this.ready) {
      try { listener(); } catch {}
    }
    this.readyListeners.add(listener);
    return () => this.readyListeners.delete(listener);
  }

  syncMuteState(muted) {
    this.muted = Boolean(muted);
    setSdkAudioMuted(this.muted || this.adActive);
    if (this.muted || this.adActive) this.onAudioSuspend();
    else this.onAudioResume();
  }

  readInitialMuteParam() {
    try {
      return typeof globalThis.location?.search === 'string'
        && new URLSearchParams(globalThis.location.search).get('muteAudio') === 'true';
    } catch {
      return false;
    }
  }

  async init() {
    const url = this.config.crazygames?.scriptUrl ?? 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
    if (!globalThis.CrazyGames?.SDK && url) {
      await loadExternalScript(url);
    }
    const sdk = globalThis.CrazyGames?.SDK;
    if (!sdk) {
      this.syncMuteState(this.readInitialMuteParam());
      return;
    }
    this.sdk = sdk;
    try {
      await sdk.init?.();
      this.ready = true;
      try { sdk.game?.loadingStart?.(); } catch {}

      const initialMute = Boolean(sdk.game?.settings?.muteAudio) || this.readInitialMuteParam();
      this.syncMuteState(initialMute);
      this.settingsListener = settings => this.syncMuteState(Boolean(settings?.muteAudio));
      try { sdk.game?.addSettingsChangeListener?.(this.settingsListener); } catch {}

      if (sdk.data) {
        setCloudDataBridge({
          getItem: key => {
            try { return sdk.data.getItem(key); } catch { return null; }
          },
          setItem: (key, value) => {
            try { return sdk.data.setItem(key, value); } catch {}
          },
          removeItem: key => {
            try { return sdk.data.removeItem?.(key); } catch {}
          }
        });
      }

      for (const listener of this.readyListeners) {
        try { listener(); } catch {}
      }
    } catch {
      this.ready = false;
    }
  }

  gameReady() {
    if (this.loadingStopped) return;
    this.loadingStopped = true;
    try { this.sdk?.game?.loadingStop?.(); } catch {}
  }

  levelStart() {
    if (this.gameplayActive) return;
    this.gameplayActive = true;
    try { this.sdk?.game?.gameplayStart?.(); } catch {}
  }

  levelComplete() {
    if (this.gameplayActive) {
      this.gameplayActive = false;
      try { this.sdk?.game?.gameplayStop?.(); } catch {}
    }
    try { this.sdk?.game?.happytime?.(); } catch {}
  }

  levelFail() {
    if (!this.gameplayActive) return;
    this.gameplayActive = false;
    try { this.sdk?.game?.gameplayStop?.(); } catch {}
  }

  getAdProvider() {
    const self = this;
    const runVideoAd = (kind, {onStart, onReward, onClose, onError}) => {
      const ad = self.sdk?.ad;
      if (!ad?.requestAd) return false;
      try {
        ad.requestAd(kind, {
          adStarted: () => {
            self.adActive = true;
            setSdkAudioMuted(true);
            self.onAudioSuspend();
            onStart({network: 'crazygames'});
          },
          adFinished: () => {
            self.adActive = false;
            setSdkAudioMuted(self.muted);
            if (kind === 'rewarded') onReward?.();
            if (!self.muted) self.onAudioResume();
            onClose({network: 'crazygames'});
          },
          adError: err => {
            self.adActive = false;
            setSdkAudioMuted(self.muted);
            if (!self.muted) self.onAudioResume();
            onError(typeof err === 'string' ? err : (err?.code || 'crazygames_error'));
          }
        });
        return true;
      } catch {
        return false;
      }
    };

    return {
      canRequestAds: () => Boolean(self.ready && self.sdk?.ad),
      isReady: () => Boolean(self.ready && self.sdk?.ad),
      showInterstitial: handlers => runVideoAd('midgame', handlers),
      showRewarded: handlers => runVideoAd('rewarded', handlers),
      mountBanner({container}) {
        const banner = self.sdk?.banner;
        if (!self.ready || !banner?.requestResponsiveBanner || !container) return null;
        if (!container.id) container.id = 'ad-banner';
        const schedule = typeof globalThis.requestAnimationFrame === 'function'
          ? globalThis.requestAnimationFrame
          : queueMicrotask;
        schedule(() => {
          if (!container.isConnected || container.hidden) return;
          try {
            Promise.resolve(banner.requestResponsiveBanner(container.id)).catch(() => {});
          } catch {}
        });
        return {
          destroy() {
            try { banner.clearBanner?.(container.id); } catch {}
          }
        };
      }
    };
  }

  isAudioMuted() { return isSdkAudioMuted(); }
  async haptic() { return false; }
  isNativeAndroid() { return false; }
  isAdsRemoved() { return false; }
  isPrivacyOptionsRequired() { return false; }
  isBillingAvailable() { return false; }
  isPlayGamesEnabled() { return false; }
  isPlayGamesAuthenticated() { return false; }
  onEntitlementsChanged() { return () => {}; }
  onPlayGamesChanged() { return () => {}; }
  onAdStateChanged() { return () => {}; }
  async requestReview() { return false; }
  async showPrivacyOptions() { return {consentGranted: true, privacyOptionsRequired: false}; }
  async queryProducts() { return []; }
  async purchaseRemoveAds() { return {purchased: false, error: 'unsupported'}; }
  async restorePurchases() { return {adsRemoved: false}; }
  async signInPlayGames() { return {enabled: false, authenticated: false}; }
  async showAchievements() { return false; }
  async showLeaderboard() { return false; }
  async submitLeaderboardScore() { return false; }
  async unlockAchievement() { return false; }
  async incrementAchievement() { return false; }

  async loadCloudSnapshot(name = 'progress') {
    if (!this.hasSdkData() || !name) return null;
    try {
      const raw = await Promise.resolve(this.sdk.data.getItem(name));
      if (!raw || typeof raw !== 'string') return null;
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  async saveCloudSnapshot(name = 'progress', data = {}) {
    if (!this.hasSdkData() || !name) return false;
    try {
      const serialized = typeof data === 'string' ? data : JSON.stringify(data);
      await Promise.resolve(this.sdk.data.setItem(name, serialized));
      return true;
    } catch {
      return false;
    }
  }

  recordError() {}
}

function installRafPauseGate() {
  if (typeof globalThis.requestAnimationFrame !== 'function') return null;
  if (globalThis.__bluhookRafGate) return globalThis.__bluhookRafGate;
  const nativeRaf = globalThis.requestAnimationFrame.bind(globalThis);
  const nativeCaf = typeof globalThis.cancelAnimationFrame === 'function'
    ? globalThis.cancelAnimationFrame.bind(globalThis)
    : () => {};
  let nextId = -1;
  const pending = [];
  const canceled = new Set();
  const gate = {
    flush() {
      if (!pending.length) return;
      const batch = pending.splice(0, pending.length);
      for (const item of batch) {
        if (canceled.delete(item.id)) continue;
        nativeRaf(item.cb);
      }
    }
  };
  globalThis.requestAnimationFrame = cb => {
    if (globalThis.__bluhookSdkPaused) {
      const id = nextId--;
      pending.push({id, cb});
      return id;
    }
    return nativeRaf(cb);
  };
  globalThis.cancelAnimationFrame = id => {
    if (typeof id === 'number' && id < 0) {
      canceled.add(id);
      return;
    }
    nativeCaf(id);
  };
  globalThis.__bluhookRafGate = gate;
  return gate;
}

export class PlaygamaPlatformAdapter {
  constructor(config = PLATFORM_CONFIG, {onAudioSuspend = () => {}, onAudioResume = () => {}} = {}) {
    this.config = config;
    this.id = 'playgama';
    this.onAudioSuspend = onAudioSuspend;
    this.onAudioResume = onAudioResume;
    this.bridge = null;
    this.ready = false;
    this.readyListeners = new Set();
    this.audioEnabled = true;
    this.paused = false;
    this.adActive = false;
    this.audioHandler = null;
    this.pauseHandler = null;
    this.rafGate = null;
  }

  hasSdkData() {
    return Boolean(this.ready && this.bridge?.storage);
  }

  isPaused() {
    return Boolean(this.paused || this.adActive);
  }

  syncSystemState() {
    const shouldPause = Boolean(this.paused || this.adActive);
    const shouldMute = !this.audioEnabled || shouldPause;
    setSdkAudioMuted(shouldMute);
    globalThis.__bluhookSdkPaused = Boolean(this.paused);
    if (!this.paused && this.rafGate) {
      this.rafGate.flush();
    }
    if (typeof document !== 'undefined') {
      document.documentElement?.toggleAttribute?.('data-sdk-muted', shouldMute);
      document.documentElement?.toggleAttribute?.('data-sdk-paused', shouldPause);
      const gameRoot = document.querySelector?.('main.play-layout');
      if (gameRoot) gameRoot.inert = shouldPause;
    }
    if (shouldMute) this.onAudioSuspend();
    else this.onAudioResume();
  }

  onReady(listener) {
    if (typeof listener !== 'function') return () => {};
    if (this.ready) {
      try { listener(); } catch {}
    }
    this.readyListeners.add(listener);
    return () => this.readyListeners.delete(listener);
  }

  async init() {
    const url = this.config.playgama?.scriptUrl ?? 'https://bridge.playgama.com/v2/stable/playgama-bridge.js';
    if (!globalThis.bridge && url) {
      await loadExternalScript(url);
    }
    if (!globalThis.bridge) return;
    try {
      await globalThis.bridge.initialize();
      this.bridge = globalThis.bridge;
      this.ready = true;
      this.rafGate = installRafPauseGate();
      const platformApi = this.bridge.platform;
      if (typeof platformApi?.isAudioEnabled === 'boolean') {
        this.audioEnabled = platformApi.isAudioEnabled;
      }
      if (typeof platformApi?.isPaused === 'boolean') {
        this.paused = platformApi.isPaused;
      }
      const audioEvent = this.bridge.EVENT_NAME?.AUDIO_STATE_CHANGED ?? 'audio_state_changed';
      const pauseEvent = this.bridge.EVENT_NAME?.PAUSE_STATE_CHANGED ?? 'pause_state_changed';
      if (this.audioHandler) try { platformApi?.off?.(audioEvent, this.audioHandler); } catch {}
      if (this.pauseHandler) try { platformApi?.off?.(pauseEvent, this.pauseHandler); } catch {}
      this.audioHandler = isEnabled => {
        this.audioEnabled = Boolean(isEnabled);
        this.syncSystemState();
      };
      this.pauseHandler = isPaused => {
        this.paused = Boolean(isPaused);
        this.syncSystemState();
      };
      platformApi?.on?.(audioEvent, this.audioHandler);
      platformApi?.on?.(pauseEvent, this.pauseHandler);
      this.syncSystemState();
      if (this.bridge.storage) {
        const storage = this.bridge.storage;
        setCloudDataBridge({
          getItem: key => {
            try { return storage.get?.(key); } catch { return null; }
          },
          setItem: (key, value) => {
            try {
              const p = storage.set?.(key, value);
              if (p && typeof p.catch === 'function') p.catch(() => {});
              return p;
            } catch {}
          },
          removeItem: key => {
            try {
              const p = storage.delete?.(key);
              if (p && typeof p.catch === 'function') p.catch(() => {});
              return p;
            } catch {}
          }
        });
      }
      this.gameReady();
      for (const listener of this.readyListeners) {
        try { listener(); } catch {}
      }
    } catch {
      this.bridge = null;
      this.ready = false;
    }
  }

  gameReady() {
    try { this.bridge?.platform?.sendMessage?.('game_ready'); } catch {}
  }

  levelStart(level) {
    try { this.bridge?.platform?.sendMessage?.('gameplay_started', {level}); } catch {}
  }

  levelComplete(level) {
    try { this.bridge?.platform?.sendMessage?.('gameplay_stopped', {level, outcome: 'complete'}); } catch {}
  }

  levelFail(level) {
    try { this.bridge?.platform?.sendMessage?.('gameplay_stopped', {level, outcome: 'fail'}); } catch {}
  }

  getAdProvider() {
    const self = this;
    const activeHandlers = {interstitial: null, rewarded: null};
    const detach = (adv, key, eventName, handler) => {
      try { adv.off?.(eventName, handler); } catch {}
      if (activeHandlers[key] === handler) activeHandlers[key] = null;
    };
    const runAd = (key, eventName, showFnName, {placement, onStart, onReward, onClose, onError}) => {
      const adv = self.bridge?.advertisement;
      if (!adv || typeof adv[showFnName] !== 'function') return false;
      if (activeHandlers[key]) detach(adv, key, eventName, activeHandlers[key]);
      let finished = false;
      const handler = state => {
        if (finished) return;
        if (state === 'opened') {
          self.adActive = true;
          self.syncSystemState();
          onStart({network: 'playgama'});
        } else if (state === 'rewarded' && key === 'rewarded') onReward?.();
        else if (state === 'closed') {
          finished = true;
          detach(adv, key, eventName, handler);
          self.adActive = false;
          self.syncSystemState();
          onClose({network: 'playgama'});
        } else if (state === 'failed') {
          finished = true;
          detach(adv, key, eventName, handler);
          self.adActive = false;
          self.syncSystemState();
          onError('playgama_failed');
        }
      };
      activeHandlers[key] = handler;
      adv.on?.(eventName, handler);
      try {
        adv[showFnName](placement);
        return true;
      } catch {
        finished = true;
        detach(adv, key, eventName, handler);
        self.adActive = false;
        self.syncSystemState();
        return false;
      }
    };
    return {
      canRequestAds: () => self.ready && Boolean(self.bridge?.advertisement),
      isReady: format => {
        const adv = self.bridge?.advertisement;
        if (!self.ready || !adv) return false;
        if (format === 'banner') return Boolean(adv.isBannerSupported);
        if (format === 'rewarded') return adv.isRewardedSupported !== false;
        if (format === 'interstitial') return adv.isInterstitialSupported !== false;
        return true;
      },
      showInterstitial: handlers => runAd('interstitial', 'interstitial_state_changed', 'showInterstitial', handlers),
      showRewarded: handlers => runAd('rewarded', 'rewarded_state_changed', 'showRewarded', handlers),
      mountBanner() {
        const adv = self.bridge?.advertisement;
        if (!adv?.isBannerSupported) return null;
        try {
          adv.showBanner?.();
          return {destroy() { try { adv.hideBanner?.(); } catch {} }};
        } catch {
          return null;
        }
      }
    };
  }

  async haptic() { return false; }
  isAudioMuted() { return isSdkAudioMuted(); }
  isNativeAndroid() { return false; }
  isAdsRemoved() { return false; }
  isPrivacyOptionsRequired() { return false; }
  isBillingAvailable() { return false; }
  isPlayGamesEnabled() { return false; }
  isPlayGamesAuthenticated() { return false; }
  onEntitlementsChanged() { return () => {}; }
  onPlayGamesChanged() { return () => {}; }
  onAdStateChanged() { return () => {}; }
  async requestReview() { return false; }
  async showPrivacyOptions() { return {consentGranted: true, privacyOptionsRequired: false}; }
  async queryProducts() { return []; }
  async purchaseRemoveAds() { return {purchased: false, error: 'unsupported'}; }
  async restorePurchases() { return {adsRemoved: false}; }
  async signInPlayGames() { return {enabled: false, authenticated: false}; }
  async showAchievements() { return false; }
  async showLeaderboard() { return false; }
  async submitLeaderboardScore() { return false; }
  async unlockAchievement() { return false; }
  async incrementAchievement() { return false; }
  async loadCloudSnapshot(name = 'progress') {
    if (!this.hasSdkData() || !name) return null;
    try {
      const raw = await Promise.resolve(this.bridge.storage.get?.(name));
      if (raw === null || raw === undefined) return null;
      if (typeof raw === 'string') return JSON.parse(raw);
      if (typeof raw === 'object') return raw;
      return null;
    } catch {
      return null;
    }
  }

  async saveCloudSnapshot(name = 'progress', data = {}) {
    if (!this.hasSdkData() || !name) return false;
    try {
      const serialized = typeof data === 'string' ? data : JSON.stringify(data);
      await Promise.resolve(this.bridge.storage.set?.(name, serialized));
      return true;
    } catch {
      return false;
    }
  }
  recordError() {}
}

export class CapacitorAndroidAdapter {
  constructor(config = PLATFORM_CONFIG, {attribution = null, onAudioSuspend = () => {}, onAudioResume = () => {}, onBackButton = () => false} = {}) {
    this.config = config;
    this.id = 'android-play';
    this.attribution = attribution;
    this.onAudioSuspend = onAudioSuspend;
    this.onAudioResume = onAudioResume;
    this.onBackButton = onBackButton;
    this.plugin = null;
    this.entitlementListeners = new Set();
    this.playGamesListeners = new Set();
    this.adStateListeners = new Set();
    this.errorHooked = false;
    this.errorCount = 0;
    this.currentLevel = 1;
    this.state = {
      initialized: false,
      consentGranted: true,
      privacyOptionsRequired: false,
      adsRemoved: false,
      billingEnabled: false,
      removeAdsProductId: 'remove_ads',
      playGamesEnabled: false,
      playGamesAuthenticated: false,
      interstitialReady: false,
      rewardedReady: false,
      bannerReady: false
    };
  }

  getCapacitor() {
    return typeof globalThis !== 'undefined' ? globalThis.Capacitor : null;
  }

  isNativeAndroid() {
    const cap = this.getCapacitor();
    return Boolean(cap?.isNativePlatform?.() && cap?.getPlatform?.() === 'android');
  }

  isAudioMuted() {
    return isSdkAudioMuted();
  }

  async init() {
    const cap = this.getCapacitor();
    const plugin = cap?.Plugins?.GameSdk;
    if (!plugin) return;
    this.plugin = plugin;

    try {
      await plugin.addListener?.('adStateChanged', event => {
        if (!event || typeof event !== 'object') return;
        if (typeof event.consentGranted === 'boolean') this.state.consentGranted = event.consentGranted;
        if (typeof event.privacyOptionsRequired === 'boolean') this.state.privacyOptionsRequired = event.privacyOptionsRequired;
        if (typeof event.adsRemoved === 'boolean') this.setAdsRemovedState(event.adsRemoved);
        if (typeof event.interstitialReady === 'boolean') this.state.interstitialReady = event.interstitialReady;
        if (typeof event.rewardedReady === 'boolean') this.state.rewardedReady = event.rewardedReady;
        if (typeof event.bannerReady === 'boolean') this.state.bannerReady = event.bannerReady;
        this.notifyAdStateChanged();
      });

      await plugin.addListener?.('entitlementsUpdated', event => {
        if (event && typeof event.adsRemoved === 'boolean') {
          this.setAdsRemovedState(event.adsRemoved);
        }
      });

      await plugin.addListener?.('playGamesStatusChanged', event => {
        if (!event || typeof event !== 'object') return;
        if (typeof event.enabled === 'boolean') this.state.playGamesEnabled = event.enabled;
        if (typeof event.authenticated === 'boolean') this.state.playGamesAuthenticated = event.authenticated;
        for (const listener of this.playGamesListeners) {
          try { listener({enabled: this.state.playGamesEnabled, authenticated: this.state.playGamesAuthenticated}); } catch {}
        }
      });

      await plugin.addListener?.('attributionUpdated', event => {
        if (event && this.attribution) {
          this.attribution.applyAttribution({
            segment: event.segment,
            source: event.source,
            campaign: event.campaign,
            mmp: event.mmp
          });
        }
      });

      const initResult = await plugin.initialize?.({
        userSegment: this.attribution?.getSegment?.() ?? 'organic',
        level: this.currentLevel
      });
      if (initResult && typeof initResult === 'object') {
        this.state = {...this.state, ...initResult, initialized: true};
        this.setAdsRemovedState(Boolean(initResult.adsRemoved));
        if (initResult.attribution && this.attribution) {
          this.attribution.applyAttribution(initResult.attribution);
        }
        for (const listener of this.playGamesListeners) {
          try { listener({enabled: Boolean(this.state.playGamesEnabled), authenticated: Boolean(this.state.playGamesAuthenticated)}); } catch {}
        }
      } else {
        this.state.initialized = true;
      }
      this.notifyAdStateChanged();
      this.installGlobalErrorBridge();
    } catch {
      this.state.initialized = false;
    }

    // Wire Capacitor App lifecycle and hardware back button when plugin is present.
    const appPlugin = cap?.Plugins?.App;
    try {
      appPlugin?.addListener?.('appStateChange', ({isActive}) => {
        setSdkAudioMuted(!isActive);
        if (isActive) this.onAudioResume();
        else this.onAudioSuspend();
      });
      appPlugin?.addListener?.('backButton', () => {
        const handled = this.onBackButton();
        if (!handled) appPlugin.exitApp?.();
      });
    } catch {}
  }

  gameReady() {
    try { this.plugin?.checkForAppUpdate?.(); } catch {}
  }

  levelStart(level) {
    const parsed = Number(level);
    if (Number.isFinite(parsed) && parsed > 0) this.currentLevel = Math.floor(parsed);
    try { this.plugin?.preloadAds?.({level: this.currentLevel}); } catch {}
  }

  levelComplete() {}
  levelFail() {}

  getAdProvider() {
    const self = this;
    return {
      canRequestAds: () => Boolean(self.plugin && self.state.initialized && self.state.consentGranted),
      isReady: format => {
        if (!self.plugin || !self.state.initialized) return false;
        if (format === 'interstitial') return Boolean(self.state.interstitialReady);
        if (format === 'rewarded') return Boolean(self.state.rewardedReady);
        if (format === 'banner') return Boolean(self.state.bannerReady);
        return false;
      },
      showInterstitial({placement, level, segment, onStart, onClose, onError}) {
        if (!self.plugin) return false;
        return self.plugin.showInterstitial({placement, level, segment}).then(res => {
          if (res?.shown) {
            onStart({network: res.network ?? 'levelplay'});
            onClose({network: res.network ?? 'levelplay'});
          } else {
            onError(res?.error ?? 'no_fill');
          }
        }).catch(() => onError('native_error'));
      },
      showRewarded({placement, level, segment, onStart, onReward, onClose, onError}) {
        if (!self.plugin) return false;
        return self.plugin.showRewarded({placement, level, segment}).then(res => {
          if (res?.shown) onStart({network: res.network ?? 'levelplay'});
          if (res?.rewarded) onReward();
          if (res?.shown || res?.rewarded) onClose({network: res.network ?? 'levelplay'});
          else onError(res?.error ?? 'no_fill');
        }).catch(() => onError('native_error'));
      },
      mountBanner({placement, segment, level} = {}) {
        const resolvedLevel = Number.isFinite(Number(level)) && Number(level) > 0
          ? Math.floor(Number(level))
          : self.currentLevel;
        const organicAllowed = Boolean(self.config?.ads?.bannerForOrganic)
          && resolvedLevel >= Number(self.config?.ads?.organicBannerMinLevel ?? 16);
        if (!self.plugin || (segment === 'organic' && !organicAllowed)) return null;
        self.plugin.showBanner?.({placement, segment, level: resolvedLevel}).catch?.(() => {});
        return {
          // Persistent banner lifecycle is owned by native AdManager across all screens.
          destroy() {}
        };
      }
    };
  }

  async haptic(style = 'light') {
    const haptics = this.getCapacitor()?.Plugins?.Haptics;
    if (!haptics) return false;
    try {
      if (style === 'subtle' && typeof haptics.selectionChanged === 'function') {
        await haptics.selectionChanged();
        return true;
      }
      const impactStyle = style === 'heavy' ? 'HEAVY' : style === 'medium' ? 'MEDIUM' : 'LIGHT';
      await haptics.impact?.({style: impactStyle});
      return true;
    } catch {
      return false;
    }
  }

  setAdsRemovedState(removed) {
    const next = Boolean(removed);
    if (this.state.adsRemoved === next) return;
    this.state.adsRemoved = next;
    for (const listener of this.entitlementListeners) {
      try { listener({adsRemoved: next}); } catch {}
    }
  }

  isAdsRemoved() { return Boolean(this.state.adsRemoved); }
  isPrivacyOptionsRequired() { return Boolean(this.state.privacyOptionsRequired); }
  isBillingAvailable() { return Boolean(this.plugin && this.state.billingEnabled); }
  isPlayGamesEnabled() { return Boolean(this.plugin && this.state.playGamesEnabled); }
  isPlayGamesAuthenticated() { return Boolean(this.plugin && this.state.playGamesAuthenticated); }

  onEntitlementsChanged(listener) {
    if (typeof listener !== 'function') return () => {};
    this.entitlementListeners.add(listener);
    return () => this.entitlementListeners.delete(listener);
  }

  onPlayGamesChanged(listener) {
    if (typeof listener !== 'function') return () => {};
    this.playGamesListeners.add(listener);
    return () => this.playGamesListeners.delete(listener);
  }

  onAdStateChanged(listener) {
    if (typeof listener !== 'function') return () => {};
    this.adStateListeners.add(listener);
    return () => this.adStateListeners.delete(listener);
  }

  notifyAdStateChanged() {
    const snapshot = {...this.state};
    for (const listener of this.adStateListeners) {
      try { listener(snapshot); } catch {}
    }
  }

  async requestReview() {
    if (!this.plugin?.requestReview) return false;
    try {
      const res = await this.plugin.requestReview();
      return Boolean(res?.launched);
    } catch {
      return false;
    }
  }

  async showPrivacyOptions() {
    if (!this.plugin?.showPrivacyOptions) return {consentGranted: this.state.consentGranted, privacyOptionsRequired: false};
    try {
      const res = await this.plugin.showPrivacyOptions();
      if (typeof res?.consentGranted === 'boolean') this.state.consentGranted = res.consentGranted;
      if (typeof res?.privacyOptionsRequired === 'boolean') this.state.privacyOptionsRequired = res.privacyOptionsRequired;
      return res;
    } catch {
      return {consentGranted: this.state.consentGranted, privacyOptionsRequired: this.state.privacyOptionsRequired};
    }
  }

  async queryProducts(productIds = [this.state.removeAdsProductId]) {
    if (!this.plugin?.queryProducts) return [];
    try {
      const res = await this.plugin.queryProducts({productIds});
      return Array.isArray(res?.products) ? res.products : [];
    } catch {
      return [];
    }
  }

  async purchaseRemoveAds(productId = this.state.removeAdsProductId) {
    if (!this.plugin?.purchaseProduct) return {purchased: false, error: 'unsupported'};
    try {
      const res = await this.plugin.purchaseProduct({productId});
      if (typeof res?.adsRemoved === 'boolean') this.setAdsRemovedState(res.adsRemoved);
      return res ?? {purchased: false};
    } catch {
      return {purchased: false, error: 'native_error'};
    }
  }

  async restorePurchases() {
    if (!this.plugin?.restorePurchases) return {adsRemoved: this.state.adsRemoved};
    try {
      const res = await this.plugin.restorePurchases();
      if (typeof res?.adsRemoved === 'boolean') this.setAdsRemovedState(res.adsRemoved);
      return res ?? {adsRemoved: this.state.adsRemoved};
    } catch {
      return {adsRemoved: this.state.adsRemoved};
    }
  }

  async signInPlayGames() {
    if (!this.plugin?.signInPlayGames) return {enabled: false, authenticated: false};
    try {
      const res = await this.plugin.signInPlayGames();
      if (typeof res?.enabled === 'boolean') this.state.playGamesEnabled = res.enabled;
      if (typeof res?.authenticated === 'boolean') this.state.playGamesAuthenticated = res.authenticated;
      return res;
    } catch {
      return {enabled: this.state.playGamesEnabled, authenticated: false};
    }
  }

  async showAchievements() {
    if (!this.plugin?.showAchievements) return false;
    try {
      const res = await this.plugin.showAchievements();
      return Boolean(res?.shown);
    } catch {
      return false;
    }
  }

  async showLeaderboard(key = 'levels_completed') {
    if (!this.plugin?.showLeaderboard) return false;
    try {
      const res = await this.plugin.showLeaderboard({key});
      return Boolean(res?.shown);
    } catch {
      return false;
    }
  }

  async submitLeaderboardScore(key = 'levels_completed', score = 0) {
    if (!this.plugin?.submitLeaderboardScore || !key) return false;
    try {
      const res = await this.plugin.submitLeaderboardScore({key, score});
      return Boolean(res?.submitted);
    } catch {
      return false;
    }
  }

  async unlockAchievement(key) {
    if (!this.plugin?.unlockAchievement || !key) return false;
    try {
      const res = await this.plugin.unlockAchievement({key});
      return Boolean(res?.unlocked);
    } catch {
      return false;
    }
  }

  async incrementAchievement(key, steps = 1) {
    if (!this.plugin?.incrementAchievement || !key) return false;
    try {
      const res = await this.plugin.incrementAchievement({key, steps});
      return Boolean(res?.incremented);
    } catch {
      return false;
    }
  }

  async loadCloudSnapshot(name = 'progress') {
    if (!this.plugin?.loadCloudSnapshot) return null;
    try {
      const res = await this.plugin.loadCloudSnapshot({name});
      if (!res?.loaded || !res?.data) return null;
      return JSON.parse(res.data);
    } catch {
      return null;
    }
  }

  async saveCloudSnapshot(name = 'progress', data = {}, playedTimeMs = 0, description = 'Campaign progress') {
    if (!this.plugin?.saveCloudSnapshot) return false;
    try {
      const res = await this.plugin.saveCloudSnapshot({
        name,
        data: typeof data === 'string' ? data : JSON.stringify(data),
        playedTimeMs,
        description
      });
      return Boolean(res?.saved);
    } catch {
      return false;
    }
  }

  installGlobalErrorBridge() {
    if (this.errorHooked || typeof globalThis.addEventListener !== 'function') return;
    this.errorHooked = true;
    globalThis.addEventListener('error', event => {
      this.recordError(event?.message || 'Uncaught error', event?.error?.stack || `${event?.filename || ''}:${event?.lineno || 0}`);
    });
    globalThis.addEventListener('unhandledrejection', event => {
      const reason = event?.reason;
      const message = reason instanceof Error ? reason.message : String(reason ?? 'Unhandled rejection');
      const stack = reason instanceof Error ? (reason.stack || '') : '';
      this.recordError(message, stack, 'unhandledrejection');
    });
  }

  recordError(message, stack = '', context = '') {
    if (!this.plugin?.recordError || this.errorCount >= 12) return;
    this.errorCount++;
    try {
      this.plugin.recordError({message: String(message || ''), stack: String(stack || ''), context: String(context || '')}).catch?.(() => {});
    } catch {}
  }
}

export class AnalyticsBridge {
  constructor({config = PLATFORM_CONFIG, adapter = null, attribution = null} = {}) {
    this.config = config;
    this.adapter = adapter;
    this.attribution = attribution;
    this.webInitialized = false;
    this.pendingNativeCalls = [];
  }

  flushPendingNativeCalls() {
    const nativePlugin = this.adapter?.plugin;
    if (!nativePlugin || !this.pendingNativeCalls.length) return;
    const queued = this.pendingNativeCalls.splice(0);
    for (const item of queued) {
      try { nativePlugin[item.method]?.(item.payload)?.catch?.(() => {}); } catch {}
    }
  }

  init() {
    const gaConfig = this.config.analytics?.gameAnalytics;
    const nativePlugin = this.adapter?.plugin;
    if (nativePlugin) {
      nativePlugin.setUserSegment?.({segment: this.attribution?.getSegment?.() ?? 'organic'}).catch?.(() => {});
      this.flushPendingNativeCalls();
      return;
    }
    if (!gaConfig?.enabled) return;
    const ga = globalThis.gameanalytics?.GameAnalytics;
    if (ga && gaConfig.gameKey && gaConfig.secretKey) {
      try {
        ga.configureBuild(this.config.versionName ?? '1.0.0');
        ga.configureAvailableCustomDimensions01(['organic', 'non_organic']);
        ga.initialize(gaConfig.gameKey, gaConfig.secretKey);
        ga.setCustomDimension01(this.attribution?.getSegment?.() ?? 'organic');
        this.webInitialized = true;
      } catch {}
    }
  }

  dispatchNative(method, payload) {
    const nativePlugin = this.adapter?.plugin;
    if (nativePlugin) {
      try { nativePlugin[method]?.(payload)?.catch?.(() => {}); } catch {}
      return;
    }
    if (this.adapter?.isNativeAndroid?.() && this.pendingNativeCalls.length < 32) {
      this.pendingNativeCalls.push({method, payload});
    }
  }

  setUserSegment(segment) {
    try { this.adapter?.plugin?.setUserSegment?.({segment}); } catch {}
    if (this.webInitialized) {
      try { globalThis.gameanalytics?.GameAnalytics?.setCustomDimension01(segment); } catch {}
    }
  }

  trackProgression(status, level, {score = null} = {}) {
    const levelId = `level_${String(level).padStart(3, '0')}`;
    this.dispatchNative('trackProgression', {status, progression01: 'campaign', progression02: levelId, score});
    if (this.webInitialized) {
      try {
        const ga = globalThis.gameanalytics?.GameAnalytics;
        const statusEnum = globalThis.gameanalytics?.EGAProgressionStatus?.[status];
        if (ga && statusEnum !== undefined) {
          if (typeof score === 'number') ga.addProgressionEvent(statusEnum, 'campaign', levelId, '', score);
          else ga.addProgressionEvent(statusEnum, 'campaign', levelId);
        }
      } catch {}
    }
  }

  trackAdEvent(action, format, placement, network = 'unknown') {
    this.dispatchNative('trackAdEvent', {action, adType: format, adSdkName: network, adPlacement: placement});
    if (this.webInitialized) {
      try {
        const ga = globalThis.gameanalytics?.GameAnalytics;
        const gaAction = globalThis.gameanalytics?.EGAAdAction?.[action];
        const gaType = globalThis.gameanalytics?.EGAAdType?.[format];
        if (ga && gaAction !== undefined && gaType !== undefined) {
          ga.addAdEvent(gaAction, gaType, network, placement);
        }
      } catch {}
    }
  }

  trackDesign(eventId, value = null) {
    this.dispatchNative('trackDesign', {eventId, value});
    if (this.webInitialized) {
      try {
        const ga = globalThis.gameanalytics?.GameAnalytics;
        if (typeof value === 'number') ga?.addDesignEvent(eventId, value);
        else ga?.addDesignEvent(eventId);
      } catch {}
    }
  }
}

export function createPlatformRuntime({
  config = PLATFORM_CONFIG,
  attribution = null,
  externalProvider = null,
  onAudioSuspend = () => {},
  onAudioResume = () => {},
  onBackButton = () => false
} = {}) {
  let adapter;
  if (config.sdk === 'playgama') {
    adapter = new PlaygamaPlatformAdapter(config, {onAudioSuspend, onAudioResume});
  } else if (config.sdk === 'crazygames') {
    adapter = new CrazyGamesPlatformAdapter(config, {attribution, onAudioSuspend, onAudioResume});
  } else if (config.sdk === 'capacitor-play') {
    adapter = new CapacitorAndroidAdapter(config, {attribution, onAudioSuspend, onAudioResume, onBackButton});
  } else {
    adapter = new NoOpPlatformAdapter(config);
  }

  const analytics = new AnalyticsBridge({config, adapter, attribution});
  if (attribution?.subscribe) {
    attribution.subscribe(snapshot => analytics.setUserSegment(snapshot.effectiveSegment));
  }

  const adProvider = externalProvider ?? adapter.getAdProvider();
  const adPolicy = externalProvider
    ? {mode: 'legacy'}
    : {...(config.ads ?? {}), mode: config.ads?.mode ?? 'segmented'};

  return {
    config,
    adapter,
    analytics,
    adProvider,
    adPolicy,
    async start() {
      await adapter.init();
      analytics.init();
      adapter.gameReady();
    }
  };
}
