// AUTO-SYNCED from packages/core/attribution.js — edit the source in packages/ and run "npm run sync".
const DEFAULT_STORAGE_PREFIX = 'bluhook-arrow-escape';

export const USER_SEGMENTS = Object.freeze({
  ORGANIC: 'organic',
  NON_ORGANIC: 'non_organic'
});

function normalizeSegment(value, fallback = USER_SEGMENTS.ORGANIC) {
  if (typeof value !== 'string') return fallback;
  const cleaned = value.trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (cleaned === 'non_organic' || cleaned === 'nonorganic' || cleaned === 'inorganic' || cleaned === 'paid' || cleaned === 'ua') {
    return USER_SEGMENTS.NON_ORGANIC;
  }
  if (cleaned === 'organic') return USER_SEGMENTS.ORGANIC;
  return fallback;
}

export class AttributionService {
  constructor({storage = null, defaultSegment = USER_SEGMENTS.ORGANIC, mmp = 'none', storagePrefix = DEFAULT_STORAGE_PREFIX} = {}) {
    this.storage = storage ?? (typeof globalThis !== 'undefined' ? globalThis.localStorage : null);
    const prefix = String(storagePrefix || DEFAULT_STORAGE_PREFIX);
    this.attributionKey = `${prefix}-attribution-v1`;
    this.debugOverrideKey = `${prefix}-segment-override`;
    this.listeners = new Set();
    this.state = {
      segment: normalizeSegment(defaultSegment, USER_SEGMENTS.ORGANIC),
      source: 'unknown',
      campaign: '',
      mmp: mmp || 'none',
      resolvedAt: null,
      locked: false
    };
    this.debugOverride = null;
    this.load();
  }

  load() {
    try {
      const saved = JSON.parse(this.storage?.getItem?.(this.attributionKey) ?? 'null');
      if (saved && typeof saved === 'object') {
        this.state = {
          segment: normalizeSegment(saved.segment, this.state.segment),
          source: typeof saved.source === 'string' ? saved.source : 'unknown',
          campaign: typeof saved.campaign === 'string' ? saved.campaign : '',
          mmp: typeof saved.mmp === 'string' ? saved.mmp : this.state.mmp,
          resolvedAt: typeof saved.resolvedAt === 'number' ? saved.resolvedAt : null,
          locked: Boolean(saved.locked)
        };
      }
      const override = this.storage?.getItem?.(this.debugOverrideKey);
      if (override) this.debugOverride = normalizeSegment(override, null);
    } catch {
      /* Storage may be unavailable in restricted contexts. */
    }
  }

  persist() {
    try {
      this.storage?.setItem?.(this.attributionKey, JSON.stringify(this.state));
    } catch {
      /* Ignore storage quota/privacy errors. */
    }
  }

  getSegment() {
    return this.debugOverride ?? this.state.segment;
  }

  isOrganic() {
    return this.getSegment() === USER_SEGMENTS.ORGANIC;
  }

  getMetadata() {
    return {
      ...this.state,
      effectiveSegment: this.getSegment(),
      debugOverride: this.debugOverride
    };
  }

  // Called by a future MMP adapter (AppsFlyer / Adjust / Singular) or native AttributionController.
  applyAttribution({segment, source = 'unknown', campaign = '', mmp = this.state.mmp, force = false} = {}) {
    const normalized = normalizeSegment(segment, null);
    if (!normalized) return false;
    // Once a user is attributed as non-organic, keep that classification unless forced.
    if (this.state.locked && this.state.segment === USER_SEGMENTS.NON_ORGANIC && !force) {
      return false;
    }
    const previous = this.getSegment();
    this.state = {
      segment: normalized,
      source: String(source || 'unknown'),
      campaign: String(campaign || ''),
      mmp: String(mmp || this.state.mmp || 'none'),
      resolvedAt: Date.now(),
      locked: true
    };
    this.persist();
    if (previous !== this.getSegment()) this.notify();
    return true;
  }

  setDebugOverride(segment) {
    const previous = this.getSegment();
    if (!segment) {
      this.debugOverride = null;
      try { this.storage?.removeItem?.(this.debugOverrideKey); } catch {}
    } else {
      const normalized = normalizeSegment(segment, null);
      if (!normalized) return false;
      this.debugOverride = normalized;
      try { this.storage?.setItem?.(this.debugOverrideKey, normalized); } catch {}
    }
    if (previous !== this.getSegment()) this.notify();
    return true;
  }

  subscribe(listener) {
    if (typeof listener !== 'function') return () => {};
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  notify() {
    const snapshot = this.getMetadata();
    for (const listener of this.listeners) {
      try { listener(snapshot); } catch {}
    }
  }
}
