// AUTO-SYNCED from packages/core/ads.js — edit the source in packages/ and run "npm run sync".
// Ad pacing and consent enforcement. Supports both the default legacy policy
// (preserved for standalone unit tests) and the segmented time-interval policy
// used across Web, Playgama, and Android Play Store builds (with zero in-house ads).
export const AD_POLICY = Object.freeze({
  mode: 'legacy',
  firstAdLevel: 8,
  sessionGraceMs: 120000,
  interstitialGapMs: 120000,
  rewardQuietMs: 120000,
  winsBetweenInterstitials: 3,
  maxInterstitialsPerSession: 3,
  rewardCooldownMs: 30000,
  maxHintRewards: 2,
  maxRevives: 1,
  timeoutMs: 120000,
  // Segmented time-interval policy fields (seconds):
  inHouseAdsEnabled: false,
  organicStartIntervalSec: 300,
  organicIntervalStepSec: 20,
  organicEndIntervalSec: 100,
  organicEndFrequencyLevel: 11,
  nonOrganicIntervalSec: 45,
  rewardQuietSec: 0,
  nonOrganicRewardQuietSec: 0,
  rewardCooldownSec: 30,
  bannerForOrganic: true,
  organicBannerMinLevel: 16,
  bannerAllScreensForOrganic: true,
  bannerForNonOrganic: true,
  bannerAllScreensForNonOrganic: true,
  bannerScreens: Object.freeze(['levels', 'results'])
});

/**
 * Computes the required minimum time interval (in milliseconds) between interstitials
 * for segmented policy mode.
 *
 * - Non-organic: fixed `nonOrganicIntervalSec` across all levels.
 * - Organic: when `organicIntervalStepSec > 0`, starts at `organicStartIntervalSec` (300s at level 1),
 *   decreases by `organicIntervalStepSec` (20s) per level, and floors at `organicEndIntervalSec` (100s at level 11+).
 *   Otherwise ramps linearly in frequency space from `organicStartIntervalSec` up to `organicEndFrequencyLevel`.
 */
export function computeInterstitialIntervalMs(level, segment = 'organic', policy = AD_POLICY) {
  const safeLevel = Math.max(1, Number(level) || 1);
  if (segment === 'non_organic') {
    const sec = Number(policy.nonOrganicIntervalSec ?? 60);
    return sec > 0 ? Math.round(sec * 1000) : Infinity;
  }

  const startSec = Number(policy.organicStartIntervalSec ?? 0);
  const stepSec = Number(policy.organicIntervalStepSec ?? 0);
  const endSec = Number(policy.organicEndIntervalSec ?? 100);

  if (stepSec > 0 && startSec > 0) {
    const floorSec = endSec > 0 ? endSec : 0;
    const sec = Math.max(floorSec, startSec - stepSec * (safeLevel - 1));
    return sec > 0 ? Math.round(sec * 1000) : Infinity;
  }

  const endLevel = Math.max(1, Number(policy.organicEndFrequencyLevel ?? 15));

  const startRate = startSec > 0 ? 1 / startSec : 0;
  const endRate = endSec > 0 ? 1 / endSec : 0;
  const progress = endLevel <= 1 ? 1 : Math.min(1, Math.max(0, (safeLevel - 1) / (endLevel - 1)));
  const rate = startRate + progress * (endRate - startRate);

  if (rate <= 0) return Infinity;
  return Math.round((1 / rate) * 1000);
}

export class AdsController {
  constructor({provider = null, attribution = null, now = () => Date.now(), onPause = () => {}, onResume = () => {}, onEvent = () => {}, policy = {}} = {}) {
    this.provider = provider;
    this.attribution = attribution;
    this.now = now;
    this.onPause = onPause;
    this.onResume = onResume;
    this.onEvent = onEvent;
    this.policy = {...AD_POLICY, ...policy};
    this.startedAt = now();
    this.lastInterstitial = -Infinity;
    this.lastReward = -Infinity;
    this.interstitials = 0;
    this.wins = 0;
    this.seenWins = new Set();
    this.rewards = new Map();
    this.busy = false;
    this.adsRemoved = false;
    this.banner = null;
    this.lastBannerLevel = 0;
    this.stateListeners = new Set();

    if (this.attribution?.subscribe) {
      this.unsubscribeAttribution = this.attribution.subscribe(() => {
        if (this.isOrganic() && this.isSegmented() && (!this.policy.bannerForOrganic || this.lastBannerLevel < Number(this.policy.organicBannerMinLevel ?? 16))) {
          this.hideBanner();
        }
        this.notifyStateChanged();
      });
    }
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.stateListeners.add(listener);
    return () => this.stateListeners.delete(listener);
  }

  notifyStateChanged() {
    for (const listener of this.stateListeners) {
      try { listener(); } catch {}
    }
  }

  setProvider(provider) {
    this.provider = provider;
    this.notifyStateChanged();
  }

  setAdsRemoved(removed) {
    this.adsRemoved = Boolean(removed);
    if (this.adsRemoved) this.hideBanner();
    this.notifyStateChanged();
  }

  isSegmented() {
    return this.policy.mode === 'segmented';
  }

  userSegment(context = {}) {
    if (context.segment) return context.segment;
    if (this.attribution?.getSegment) return this.attribution.getSegment();
    return 'organic';
  }

  isOrganic(context = {}) {
    return this.userSegment(context) === 'organic';
  }

  consent() {
    try { return this.provider?.canRequestAds?.() === true; } catch { return false; }
  }

  ready(format, placement) {
    try { return this.consent() && this.provider?.isReady?.(format, placement) === true; } catch { return false; }
  }

  noteWin(level) {
    if (!this.seenWins.has(level)) {
      this.seenWins.add(level);
      this.wins++;
    }
  }

  interstitialIntervalMs(level, context = {}) {
    if (!this.isSegmented()) return this.policy.interstitialGapMs;
    return computeInterstitialIntervalMs(level, this.userSegment(context), this.policy);
  }

  rewardAllowed(placement, context) {
    if (!['hint', 'delete', 'undo', 'revive', 'extra_slot', 'skip_level'].includes(placement) || this.busy || context.custom || context.visible === false) return false;
    if (!this.isSegmented() && context.level < this.policy.firstAdLevel) return false;
    const used = this.rewards.get(`${context.attempt}:${placement}`) ?? 0;
    const cap = placement === 'skip_level' ? 1 : (placement === 'revive' || placement === 'extra_slot') ? this.policy.maxRevives : this.policy.maxHintRewards;
    const cooldownMs = this.isSegmented()
      ? Number(this.policy.rewardCooldownSec ?? 30) * 1000
      : this.policy.rewardCooldownMs;
    return used < cap && this.now() - this.lastReward >= cooldownMs && this.ready('rewarded', placement);
  }

  interstitialAllowed(context) {
    if (this.adsRemoved || this.busy || context.custom || context.visible === false || context.transition !== 'level_complete') return false;
    if (!this.ready('interstitial', 'level_complete')) return false;

    if (this.isSegmented()) {
      const requiredIntervalMs = this.interstitialIntervalMs(context.level, context);
      if (!Number.isFinite(requiredIntervalMs)) return false;
      const now = this.now();
      const elapsedSinceLast = this.lastInterstitial === -Infinity ? now - this.startedAt : now - this.lastInterstitial;
      const rewardQuietSec = this.isOrganic(context)
        ? Number(this.policy.rewardQuietSec ?? 0)
        : Number(this.policy.nonOrganicRewardQuietSec ?? 0);
      const rewardQuietMs = Math.max(0, rewardQuietSec) * 1000;
      return elapsedSinceLast >= requiredIntervalMs && (rewardQuietMs <= 0 || now - this.lastReward >= rewardQuietMs);
    }

    return context.level >= this.policy.firstAdLevel &&
      this.now() - this.startedAt >= this.policy.sessionGraceMs &&
      this.now() - this.lastInterstitial >= this.policy.interstitialGapMs &&
      this.now() - this.lastReward >= this.policy.rewardQuietMs &&
      this.wins >= this.policy.winsBetweenInterstitials &&
      this.interstitials < this.policy.maxInterstitialsPerSession;
  }

  bannerAllowed(context) {
    const screens = this.policy.bannerScreens ?? ['levels', 'results'];
    if (this.adsRemoved || this.busy || context.custom) return false;
    if (this.isSegmented()) {
      const isOrg = this.isOrganic(context);
      if (isOrg) {
        if (!this.policy.bannerForOrganic) return false;
        const minLevel = Number(this.policy.organicBannerMinLevel ?? 16);
        if (minLevel > 0 && (Number(context.level) || 0) < minLevel) return false;
        if (this.policy.bannerAllScreensForOrganic === false && !screens.includes(context.screen)) {
          return false;
        }
      } else {
        if (!this.policy.bannerForNonOrganic) return false;
        if (this.policy.bannerAllScreensForNonOrganic === false && !screens.includes(context.screen)) {
          return false;
        }
      }
      return this.ready('banner', context.screen);
    }
    return screens.includes(context.screen) && context.level >= this.policy.firstAdLevel && this.ready('banner', context.screen);
  }

  async show(format, placement, context = {}) {
    if (this.busy) return {shown: false, rewarded: false};
    this.busy = true;
    this.hideBanner();
    let earned = false, shown = false, network = null;
    try {
      this.onPause(placement);
      return await new Promise(resolve => {
        let done = false;
        const finish = (error, meta = {}) => {
          if (done) return;
          done = true;
          clearTimeout(timer);
          resolve({shown, rewarded: format === 'rewarded' && earned, network: meta.network ?? network, error});
        };
        const timer = setTimeout(() => finish('timeout'), this.policy.timeoutMs);
        try {
          const result = this.provider[format === 'rewarded' ? 'showRewarded' : 'showInterstitial']({
            placement,
            level: context.level,
            segment: this.userSegment(context),
            onStart: meta => {
              if (done) return;
              shown = true;
              if (meta?.network) network = meta.network;
              this.onEvent('ad_impression', {format, placement, network, segment: this.userSegment(context), level: context.level});
            },
            onReward: () => { if (!done && format === 'rewarded') earned = true; },
            onClose: meta => finish(null, meta),
            onError: err => finish(typeof err === 'string' ? err : 'sdk_error')
          });
          if (result === false) finish('no_fill');
          else result?.catch?.(() => finish('sdk_error'));
        } catch { finish('sdk_error'); }
      });
    } finally {
      this.busy = false;
      this.onResume();
    }
  }

  async reward(placement, context, grant) {
    if (!this.rewardAllowed(placement, context)) return {shown: false, rewarded: false};
    const result = await this.show('rewarded', placement, context);
    if (result.shown || result.rewarded) this.lastReward = this.now();
    if (result.rewarded) {
      const key = `${context.attempt}:${placement}`;
      this.rewards.set(key, (this.rewards.get(key) ?? 0) + 1);
      grant();
      this.onEvent('reward_granted', {placement, level: context.level, network: result.network, segment: this.userSegment(context)});
    }
    return result;
  }

  async betweenLevels(context) {
    if (!this.interstitialAllowed(context)) return {shown: false};
    const result = await this.show('interstitial', 'level_complete', context);
    if (result.shown) {
      this.lastInterstitial = this.now();
      this.interstitials++;
      this.wins = 0;
    }
    return result;
  }

  mountBanner(container, context) {
    this.hideBanner();
    if (!container || !this.bannerAllowed(context)) return false;
    try {
      this.lastBannerLevel = Number(context.level) || 0;
      this.banner = this.provider.mountBanner?.({container, placement: context.screen, segment: this.userSegment(context), level: context.level}) ?? null;
      return !!this.banner;
    } catch { return false; }
  }

  hideBanner() {
    try { this.banner?.destroy?.(); } catch {}
    this.banner = null;
  }
}

export function createGameAdController(platform, options = {}) {
  const {onEvent, ...hooks} = options;
  const controller = new AdsController({
    provider: platform.adProvider,
    policy: platform.adPolicy,
    ...hooks,
    onEvent(type, detail) {
      onEvent?.(type, detail);
      if (type === 'ad_impression') platform.analytics.trackAdEvent('Show',
        detail.format === 'rewarded' ? 'RewardedVideo' : 'Interstitial', detail.placement, detail.network ?? 'unknown');
      if (type === 'reward_granted') platform.analytics.trackAdEvent('RewardReceived',
        'RewardedVideo', detail.placement, detail.network ?? 'unknown');
    }
  });
  if (platform.adapter?.isAdsRemoved?.()) {
    controller.setAdsRemoved(true);
  }
  platform.adapter?.onEntitlementsChanged?.(({adsRemoved}) => {
    controller.setAdsRemoved(Boolean(adsRemoved));
  });
  platform.adapter?.onAdStateChanged?.(() => {
    controller.notifyStateChanged();
  });
  return controller;
}
