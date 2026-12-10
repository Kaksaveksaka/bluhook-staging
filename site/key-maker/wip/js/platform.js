// AUTO-SYNCED from packages/core/platform.js — edit the source in packages/ and run "npm run sync".
import {PLATFORM_CONFIG} from './platform-config.js';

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
}

export class PlaygamaPlatformAdapter {
  constructor(config = PLATFORM_CONFIG) {
    this.config = config;
    this.id = 'playgama';
    this.bridge = null;
    this.ready = false;
  }

  async init() {
    const url = this.config.playgama?.scriptUrl;
    if (!globalThis.bridge && url) {
      await loadExternalScript(url);
    }
    if (!globalThis.bridge) return;
    try {
      await globalThis.bridge.initialize();
      this.bridge = globalThis.bridge;
      this.ready = true;
      this.gameReady();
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
    return {
      canRequestAds: () => self.ready && Boolean(self.bridge?.advertisement),
      isReady: format => {
        if (!self.ready || !self.bridge?.advertisement) return false;
        if (format === 'banner') return Boolean(self.bridge.advertisement.isBannerSupported);
        return true;
      },
      showInterstitial({onStart, onClose, onError}) {
        const adv = self.bridge?.advertisement;
        if (!adv) return false;
        const handler = state => {
          if (state === 'opened') onStart();
          else if (state === 'closed') {
            adv.off?.('interstitial_state_changed', handler);
            onClose({network: 'playgama'});
          } else if (state === 'failed') {
            adv.off?.('interstitial_state_changed', handler);
            onError('playgama_failed');
          }
        };
        adv.on?.('interstitial_state_changed', handler);
        adv.showInterstitial?.();
        return true;
      },
      showRewarded({onStart, onReward, onClose, onError}) {
        const adv = self.bridge?.advertisement;
        if (!adv) return false;
        const handler = state => {
          if (state === 'opened') onStart();
          else if (state === 'rewarded') onReward();
          else if (state === 'closed') {
            adv.off?.('rewarded_state_changed', handler);
            onClose({network: 'playgama'});
          } else if (state === 'failed') {
            adv.off?.('rewarded_state_changed', handler);
            onError('playgama_failed');
          }
        };
        adv.on?.('rewarded_state_changed', handler);
        adv.showRewarded?.();
        return true;
      },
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
    this.state = {
      initialized: false,
      consentGranted: true,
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

  async init() {
    const cap = this.getCapacitor();
    const plugin = cap?.Plugins?.GameSdk;
    if (!plugin) return;
    this.plugin = plugin;

    try {
      await plugin.addListener?.('adStateChanged', event => {
        if (!event || typeof event !== 'object') return;
        if (typeof event.consentGranted === 'boolean') this.state.consentGranted = event.consentGranted;
        if (typeof event.interstitialReady === 'boolean') this.state.interstitialReady = event.interstitialReady;
        if (typeof event.rewardedReady === 'boolean') this.state.rewardedReady = event.rewardedReady;
        if (typeof event.bannerReady === 'boolean') this.state.bannerReady = event.bannerReady;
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
        userSegment: this.attribution?.getSegment?.() ?? 'organic'
      });
      if (initResult && typeof initResult === 'object') {
        this.state = {...this.state, ...initResult, initialized: true};
        if (initResult.attribution && this.attribution) {
          this.attribution.applyAttribution(initResult.attribution);
        }
      } else {
        this.state.initialized = true;
      }
    } catch {
      this.state.initialized = false;
    }

    // Wire Capacitor App lifecycle and hardware back button when plugin is present.
    const appPlugin = cap?.Plugins?.App;
    try {
      appPlugin?.addListener?.('appStateChange', ({isActive}) => {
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
    try { this.plugin?.preloadAds?.({level}); } catch {}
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
      mountBanner({placement, segment}) {
        if (!self.plugin || segment === 'organic') return null;
        self.plugin.showBanner?.({placement, segment}).catch?.(() => {});
        return {
          destroy() {
            self.plugin?.hideBanner?.().catch?.(() => {});
          }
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
}

export class AnalyticsBridge {
  constructor({config = PLATFORM_CONFIG, adapter = null, attribution = null} = {}) {
    this.config = config;
    this.adapter = adapter;
    this.attribution = attribution;
    this.webInitialized = false;
  }

  init() {
    const gaConfig = this.config.analytics?.gameAnalytics;
    if (!gaConfig?.enabled) return;
    const nativePlugin = this.adapter?.plugin;
    if (nativePlugin) {
      nativePlugin.setUserSegment?.({segment: this.attribution?.getSegment?.() ?? 'organic'}).catch?.(() => {});
      return;
    }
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

  setUserSegment(segment) {
    try { this.adapter?.plugin?.setUserSegment?.({segment}); } catch {}
    if (this.webInitialized) {
      try { globalThis.gameanalytics?.GameAnalytics?.setCustomDimension01(segment); } catch {}
    }
  }

  trackProgression(status, level, {score = null} = {}) {
    const levelId = `level_${String(level).padStart(3, '0')}`;
    try {
      this.adapter?.plugin?.trackProgression?.({status, progression01: 'campaign', progression02: levelId, score});
    } catch {}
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
    try {
      this.adapter?.plugin?.trackAdEvent?.({action, adType: format, adSdkName: network, adPlacement: placement});
    } catch {}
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
    try {
      this.adapter?.plugin?.trackDesign?.({eventId, value});
    } catch {}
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
    adapter = new PlaygamaPlatformAdapter(config);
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
