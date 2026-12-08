import {LoopState} from './loop-engine.js';
import {generateLoopLevel, loopLevelConfig, LOOP_CAMPAIGN_SIZE} from './loop-levels.js';
import {loadLoopProgress, saveLoopProgress, LOOP_PROGRESS_KEY} from './loop-storage.js';
import {LoopRenderer} from './loop-renderer.js';
import {AdsController} from './ads.js';
import {PLATFORM_CONFIG} from './platform-config.js';
import {AttributionService} from './attribution.js';
import {createPlatformRuntime} from './platform.js';
import {PlaytestLog} from './telemetry.js';

const $ = id => document.getElementById(id);
const playLayout = document.querySelector('.play-layout');
const modal = $('modal');
const icon = (name, cls = '') => `<svg${cls ? ` class="${cls}"` : ''} aria-hidden="true"><use href="#i-${name}"/></svg>`;
const difficultyKey = label => String(label || 'Easy').toLowerCase().replace(/\s+/g, '-');

let progress = loadLoopProgress(undefined, LOOP_PROGRESS_KEY);
let state = null;
let page = 0;
let audioCtx = null;
let messageTimer = null;
let homeHideTimer = null;
let fitCueTimer = null;
let fitCueHideTimer = null;
let fitCueCount = 0;
let fitCueDismissed = false;
let modalDismissible = true;
let adBusy = false;
let finishing = false;
let attemptSerial = 0;
let attemptId = '';
let attemptStartedAt = 0;
let hintsUsed = 0;
let outcomeLogged = false;

const FIT_CUE_DELAY_MS = 3500;
const FIT_CUE_REPEAT_MS = 11000;
const FIT_CUE_DURATION_MS = 2600;
const FIT_CUE_MAX = 2;
const PENTATONIC_HZ = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];

const reducedMotion = () => progress.reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
const isBusy = () => adBusy || finishing;

const renderer = new LoopRenderer($('board'));
renderer.onCameraChange = () => scheduleFitCue();

const playtest = new PlaytestLog(undefined, 'infinity-loop-playtest-v1');
const attribution = new AttributionService(PLATFORM_CONFIG.attribution);

function handleBackButton() {
  if (adBusy || finishing) return true;
  if (modal.open) {
    if (modalDismissible) closeModal();
    return true;
  }
  if (!playLayout.classList.contains('home-mode')) {
    showHome();
    return true;
  }
  return false;
}

const platform = createPlatformRuntime({
  config: PLATFORM_CONFIG,
  attribution,
  externalProvider: globalThis.ArrowEscapeAdProvider ?? null,
  onAudioSuspend: () => audioCtx?.suspend?.(),
  onAudioResume: () => {
    if (progress.sound && !adBusy) audioCtx?.resume?.();
  },
  onBackButton: handleBackButton
});

const ads = new AdsController({
  provider: platform.adProvider,
  attribution,
  policy: platform.adPolicy,
  onPause: () => {
    adBusy = true;
    renderer.inputLocked = true;
    ads.hideBanner();
    closeModal();
    audioCtx?.suspend?.();
    updateUI();
  },
  onResume: () => {
    adBusy = false;
    renderer.inputLocked = state?.won || finishing ? true : false;
    if (progress.sound) audioCtx?.resume?.();
    updateUI();
  },
  onEvent: (type, detail) => {
    playtest.record(type, {...detail, attempt: attemptId});
    if (type === 'ad_impression') {
      platform.analytics.trackAdEvent(
        'Show',
        detail.format === 'rewarded' ? 'RewardedVideo' : 'Interstitial',
        detail.placement,
        detail.network ?? 'unknown'
      );
    }
    if (type === 'reward_granted') {
      platform.analytics.trackAdEvent('RewardReceived', 'RewardedVideo', detail.placement, detail.network ?? 'unknown');
    }
  }
});

globalThis.InfinityLoopPlatform = {platform, attribution, ads};

const adContext = () => ({
  level: state?.level?.number ?? 1,
  custom: false,
  attempt: attemptId,
  visible: !document.hidden
});

function attachBanner(screen) {
  const slot = $('ad-banner');
  if (!slot) return;
  slot.hidden = false;
  slot.hidden = !ads.mountBanner(slot, {...adContext(), screen});
}

function persist() {
  saveLoopProgress(progress, undefined, LOOP_PROGRESS_KEY);
}

function applyTheme() {
  const theme = progress.theme === 'zen-dark' ? 'zen-dark' : 'paper';
  document.body.dataset.theme = theme;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', theme === 'zen-dark' ? '#111428' : '#fff9ed');
}

function syncBoardProgress() {
  if (!state || state.won) return;
  progress.board = state.snapshot();
  persist();
}

function wakeAudio() {
  if (!progress.sound || adBusy) return null;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
    return audioCtx;
  } catch {
    return null;
  }
}

function playTone(ctx, freq, startOffset, duration, volume = 0.08, type = 'sine') {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  const t0 = ctx.currentTime + startOffset;
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  gain.gain.setValueAtTime(0.0001, t0);
  gain.gain.exponentialRampToValueAtTime(volume, t0 + 0.014);
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t0);
  osc.stop(t0 + duration + 0.02);
}

function playLoopSound(kind, stepIndex = 0) {
  if (!progress.sound || adBusy) return;
  const ctx = wakeAudio();
  if (!ctx) return;
  try {
    if (kind === 'rotate') {
      const freq = PENTATONIC_HZ[stepIndex % PENTATONIC_HZ.length];
      playTone(ctx, freq, 0, 0.11, 0.065, 'sine');
    } else if (kind === 'subloop') {
      playTone(ctx, 659.25, 0, 0.18, 0.07, 'triangle');
      playTone(ctx, 987.77, 0.055, 0.24, 0.06, 'sine');
    } else if (kind === 'win') {
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => {
        playTone(ctx, f, i * 0.075, 0.36, 0.085, 'sine');
      });
    } else if (kind === 'ui') {
      playTone(ctx, 480, 0, 0.07, 0.045, 'sine');
    } else if (kind === 'ui-back') {
      playTone(ctx, 360, 0, 0.07, 0.04, 'sine');
    } else if (kind === 'ui-toggle-on') {
      playTone(ctx, 520, 0, 0.08, 0.05, 'sine');
      playTone(ctx, 680, 0.04, 0.09, 0.05, 'sine');
    } else if (kind === 'ui-toggle-off') {
      playTone(ctx, 420, 0, 0.08, 0.045, 'sine');
    }
  } catch {
    // Web Audio is optional.
  }
}

function vibrationSupported() {
  if (globalThis.Capacitor?.isNativePlatform?.()) return true;
  if (typeof navigator === 'undefined' || typeof navigator.vibrate !== 'function') return false;
  return matchMedia('(pointer: coarse)').matches || /Android|Mobile|Tablet/i.test(navigator.userAgent || '');
}

function haptic(ms = 8, style = 'subtle') {
  if (!vibrationSupported() || !progress.vibration || adBusy || reducedMotion()) return;
  platform.adapter.haptic(style).then(handled => {
    if (!handled) {
      try { navigator.vibrate?.(ms); } catch {}
    }
  }).catch(() => {
    try { navigator.vibrate?.(ms); } catch {}
  });
}

function showMessage(text, duration = 2600) {
  const el = $('board-message');
  if (!el) return;
  clearTimeout(messageTimer);
  el.textContent = text;
  el.classList.add('visible');
  messageTimer = setTimeout(() => el.classList.remove('visible'), duration);
}

function stopFitCue(dismiss = false) {
  clearTimeout(fitCueTimer);
  clearTimeout(fitCueHideTimer);
  fitCueTimer = null;
  fitCueHideTimer = null;
  $('fit-button')?.classList.remove('fit-cue');
  if (dismiss) fitCueDismissed = true;
}

function scheduleFitCue() {
  if (fitCueDismissed || fitCueCount >= FIT_CUE_MAX || !state || state.won || modal.open || playLayout.classList.contains('home-mode')) {
    return;
  }
  if (renderer.isGridFullyVisible()) {
    stopFitCue(false);
    return;
  }
  if (fitCueTimer || fitCueHideTimer) return;
  const delay = fitCueCount === 0 ? FIT_CUE_DELAY_MS : FIT_CUE_REPEAT_MS;
  fitCueTimer = setTimeout(() => {
    fitCueTimer = null;
    if (fitCueDismissed || !state || state.won || modal.open || playLayout.classList.contains('home-mode') || renderer.isGridFullyVisible()) {
      return;
    }
    const btn = $('fit-button');
    if (!btn) return;
    fitCueCount++;
    btn.classList.add('fit-cue');
    fitCueHideTimer = setTimeout(() => {
      fitCueHideTimer = null;
      btn.classList.remove('fit-cue');
      scheduleFitCue();
    }, FIT_CUE_DURATION_MS);
  }, delay);
}

function unlockedLevel() {
  const completedMax = Object.keys(progress.completed).reduce((max, n) => Math.max(max, Number(n)), 0);
  return Math.min(LOOP_CAMPAIGN_SIZE, Math.max(1, progress.level, completedMax + 1));
}

function updateSoundButtons() {
  const sym = progress.sound ? '#i-sound-hud' : '#i-muted';
  for (const id of ['sound-button', 'home-sound-button']) {
    const btn = $(id);
    if (!btn) continue;
    btn.setAttribute('aria-pressed', String(progress.sound));
    btn.querySelector('use')?.setAttribute('href', sym);
  }
}

function updateVibrateButton() {
  const btn = $('home-vibrate-button');
  if (!btn) return;
  const supported = vibrationSupported();
  btn.hidden = !supported;
  if (supported) {
    btn.setAttribute('aria-pressed', String(progress.vibration));
    btn.querySelector('use')?.setAttribute('href', progress.vibration ? '#i-vibrate-hud' : '#i-vibrate-off-hud');
  }
}

function updateUI() {
  document.documentElement.classList.toggle('reduced-motion', reducedMotion());
  applyTheme();
  updateSoundButtons();
  updateVibrateButton();

  if (!state) return;
  const {level} = state;
  $('level-number').textContent = String(level.number).padStart(2, '0');
  $('shape-label').textContent = level.shapeLabel || 'Loop';

  const isHardTier = ['Hard', 'Very Hard', 'Extreme'].includes(level.difficulty);
  const diffEl = $('difficulty');
  diffEl.hidden = !isHardTier;
  diffEl.textContent = isHardTier ? level.difficulty : '';
  diffEl.classList.toggle('hard', isHardTier);

  const pill = $('level-title');
  pill.dataset.difficulty = difficultyKey(level.difficulty);
  const pct = Math.round((state.won ? 1 : state.analysis.progressRatio) * 100);
  pill.style.setProperty('--progress', `${pct}%`);
  pill.disabled = isBusy();

  const undoBtn = $('undo-button');
  if (undoBtn) undoBtn.disabled = isBusy() || state.won || !state.undoStack.length;

  const hintCountEl = $('hint-count');
  const hintBtn = $('hint-button');
  const canRewardHint = !state.hints && ads.rewardAllowed('hint', adContext());
  if (hintCountEl) {
    const label = state.hints > 0 ? String(state.hints) : canRewardHint ? 'Ad' : '0';
    if (hintCountEl.textContent !== label) {
      hintCountEl.textContent = label;
      hintCountEl.classList.remove('tick');
      void hintCountEl.offsetWidth;
      hintCountEl.classList.add('tick');
    }
  }
  if (hintBtn) hintBtn.disabled = isBusy() || state.won || (!state.hints && !canRewardHint);
}

function openModal(html, {wide = false, closable = true, dismissible = true} = {}) {
  ads.hideBanner();
  modal.classList.toggle('modal-wide', wide);
  $('modal-close').hidden = !closable;
  modalDismissible = dismissible;
  $('modal-content').innerHTML = html;
  if (!modal.open) modal.showModal();
}

function closeModal() {
  ads.hideBanner();
  if (modal.open) modal.close();
}

function showHome() {
  closeModal();
  clearTimeout(homeHideTimer);
  stopFitCue(false);
  const home = $('home-screen');
  home.hidden = false;
  home.classList.remove('leaving');
  playLayout.classList.add('home-mode');
  $('board-wrap').inert = true;
  renderer.setHomePreview(true, false, reducedMotion());
  updateUI();
}

function hideHome(animate = true) {
  const home = $('home-screen');
  if (home.hidden && !playLayout.classList.contains('home-mode')) return;
  clearTimeout(homeHideTimer);
  playLayout.classList.remove('home-mode');
  $('board-wrap').inert = false;
  renderer.setHomePreview(false, animate, reducedMotion());
  scheduleFitCue();

  if (animate && !reducedMotion()) {
    home.classList.add('leaving');
    homeHideTimer = setTimeout(() => {
      home.hidden = true;
      home.classList.remove('leaving');
    }, 300);
  } else {
    home.hidden = true;
    home.classList.remove('leaving');
  }
}

function startLevel(number, {stayHome = false, restore = null} = {}) {
  closeModal();
  stopFitCue(true);
  fitCueDismissed = false;
  fitCueCount = 0;
  finishing = false;
  renderer.inputLocked = false;
  $('board-finish').hidden = true;
  $('board-message')?.classList.remove('visible');

  const level = generateLoopLevel(number);
  state = new LoopState(level);
  if (restore) state.restore(restore);

  attemptSerial++;
  attemptId = `loop-${level.number}-${attemptSerial}`;
  attemptStartedAt = Date.now();
  hintsUsed = 0;
  outcomeLogged = false;

  if (!stayHome) {
    progress.level = level.number;
    persist();
  }

  renderer.homePreview = stayHome;
  renderer.render(state);
  updateUI();

  if (!stayHome) {
    playtest.record('level_start', {level: level.number, shape: level.shape, difficulty: level.difficulty, attempt: attemptId});
    platform.analytics.trackProgression('Start', `level_${String(level.number).padStart(3, '0')}`, level.shape);
    scheduleFitCue();
  }
}

async function completeLevel(originId = null) {
  if (finishing) return;
  finishing = true;
  renderer.inputLocked = true;
  stopFitCue(true);

  const lvl = state.level;
  progress.completed[lvl.number] = 3;
  if (lvl.number < LOOP_CAMPAIGN_SIZE && progress.level <= lvl.number) {
    progress.level = lvl.number + 1;
  }
  progress.board = null;
  persist();
  updateUI();

  if (!outcomeLogged) {
    outcomeLogged = true;
    const elapsedMs = Math.max(0, Date.now() - attemptStartedAt);
    playtest.record('level_complete', {
      level: lvl.number,
      shape: lvl.shape,
      moves: state.moves,
      hints: hintsUsed,
      elapsedMs,
      attempt: attemptId
    });
    platform.analytics.trackProgression('Complete', `level_${String(lvl.number).padStart(3, '0')}`, lvl.shape, state.moves);
  }

  playLoopSound('win');
  haptic(14, 'medium');

  await renderer.playEnergyPulse(state, originId ?? state.lastTappedId, {reduced: reducedMotion()});

  if (lvl.number >= 8) {
    ads.noteWin(lvl.number);
    await ads.betweenLevels({...adContext(), transition: 'level_complete'});
  }

  finishing = false;
  showWinModal();
}

function handleTap(tileId) {
  if (!state || isBusy() || modal.open || state.won || renderer.inputLocked) return;
  const result = state.tap(tileId);
  if (!result.tile) return;

  if (result.symmetric) {
    renderer.pulseSymmetric(tileId);
    playLoopSound('rotate', state.moves);
    haptic(4, 'subtle');
    return;
  }
  if (!result.changed) return;

  renderer.syncTile(result.tile);
  renderer.syncClosedStates(state.analysis);
  syncBoardProgress();
  updateUI();

  if (result.won) {
    completeLevel(tileId);
    return;
  }

  if (result.newlyClosedIds.length) {
    playLoopSound('subloop');
    haptic(10, 'light');
  } else {
    playLoopSound('rotate', state.moves);
    haptic(6, 'subtle');
  }
}

function handleUndo() {
  if (!state || isBusy() || modal.open || state.won) return;
  const res = state.undo();
  if (!res.changed) return;
  renderer.syncTile(res.tile);
  renderer.syncClosedStates(state.analysis);
  syncBoardProgress();
  updateUI();
  playLoopSound('ui-back');
  haptic(6, 'subtle');
}

function handleHint() {
  if (!state || isBusy() || modal.open || state.won) return;
  if (!state.hints) {
    if (ads.rewardAllowed('hint', adContext())) {
      showHintReward();
    } else {
      showMessage('No hints left on this board.');
    }
    return;
  }

  const res = state.hint();
  if (!res) {
    showMessage('All segments are already aligned.');
    return;
  }

  hintsUsed++;
  playtest.record('hint_used', {attempt: attemptId, level: state.level.number});
  renderer.syncTile(res.tile);
  renderer.syncClosedStates(state.analysis);
  renderer.highlightHint(res.tile.id);
  syncBoardProgress();
  updateUI();

  if (res.won) {
    completeLevel(res.tile.id);
  } else {
    playLoopSound('subloop');
    haptic(8, 'light');
  }
}

function showHintReward() {
  openModal(`
    <div class="modal-center">
      <h2 id="modal-title" class="modal-heading">NEED HINTS?</h2>
      <p class="modal-caption">Watch a short video for 3 calming hints.</p>
      <div class="modal-stack">
        <button class="modal-primary" id="reward-hint">${icon('video', 'modal-video-icon')}<span>Get +3 Hints</span></button>
      </div>
      <button class="modal-text-btn" id="skip-hint-ad">No Thanks</button>
    </div>
  `, {closable: false, dismissible: true});

  $('skip-hint-ad').onclick = closeModal;
  $('reward-hint').onclick = async () => {
    const current = state;
    closeModal();
    const res = await ads.reward('hint', adContext(), () => {
      if (state === current && !state.won) {
        state.hints += 3;
        syncBoardProgress();
      }
    });
    updateUI();
    if (res.rewarded && state === current && !state.won) {
      showMessage('+3 hints added. Tap Hint anytime.');
      playLoopSound('subloop');
    } else if (!res.rewarded) {
      showMessage('No reward earned. Take your time.');
    }
  };
}

function showWinModal() {
  const lvl = state.level;
  const isFinal = lvl.number >= LOOP_CAMPAIGN_SIZE;
  const nextLabel = isFinal ? 'Explore Levels' : 'Next Level';
  const nextDiff = !isFinal ? loopLevelConfig(lvl.number + 1).difficulty : null;
  const showBadge = ['Hard', 'Very Hard', 'Extreme'].includes(nextDiff);
  const badge = showBadge
    ? `<span class="next-diff-badge" id="next-level-difficulty" data-difficulty="${difficultyKey(nextDiff)}">${icon('flame')}<span>${nextDiff}</span></span>`
    : '';

  openModal(`
    <div class="modal-center">
      <h2 id="modal-title" class="modal-heading win">LOOP<br>COMPLETE!</h2>
      <div class="win-infinity-badge">${icon('infinity')}<span>${lvl.shapeLabel}</span></div>
      <p class="modal-subtitle">Level ${String(lvl.number).padStart(2, '0')} &middot; ${state.moves} taps</p>
      <div class="modal-stack">
        <button class="modal-green" id="next-level">${icon('arrow')}<span>${nextLabel}</span>${badge}</button>
        <button class="modal-btn" id="win-levels">${icon('grid', 'grid-icon')}<span>Levels</span></button>
        <div class="modal-btn-row">
          <button class="modal-btn" id="win-retry">${icon('restart')}<span>Replay</span></button>
          <button class="modal-btn" id="win-home">${icon('home')}<span>Home</span></button>
        </div>
      </div>
      <div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div>
    </div>
  `, {closable: false, dismissible: false});

  attachBanner('results');
  $('next-level').onclick = () => {
    closeModal();
    if (isFinal) showLevels();
    else startLevel(lvl.number + 1);
  };
  $('win-levels').onclick = () => showLevels();
  $('win-retry').onclick = () => {
    closeModal();
    startLevel(lvl.number);
  };
  $('win-home').onclick = () => {
    const nextNum = Math.min(LOOP_CAMPAIGN_SIZE, lvl.number + 1);
    startLevel(nextNum, {stayHome: true});
    showHome();
  };
}

function showLevels(newPage = page) {
  if (isBusy()) return;
  const totalPages = Math.ceil(LOOP_CAMPAIGN_SIZE / 20);
  page = Math.max(0, Math.min(totalPages - 1, newPage));
  const first = page * 20 + 1;
  const last = Math.min(first + 19, LOOP_CAMPAIGN_SIZE);
  const maxUnlocked = unlockedLevel();
  const chunkStart = Math.floor(page / 5) * 5;
  const dotCount = Math.min(5, totalPages - chunkStart);

  const tilesMarkup = Array.from({length: last - first + 1}, (_, i) => {
    const n = first + i;
    const cfg = loopLevelConfig(n);
    const done = Boolean(progress.completed[n]);
    const isCurrent = state?.level?.number === n;
    const locked = n > maxUnlocked && !done && !isCurrent;
    if (locked) {
      return `<button class="level-option locked" data-level="${n}" disabled aria-label="Level ${n}, locked">${icon('lock')}</button>`;
    }
    const showDiff = ['Hard', 'Very Hard', 'Extreme'].includes(cfg.difficulty);
    const shortDiff = cfg.difficulty === 'Very Hard' ? 'V.HARD' : cfg.difficulty.toUpperCase();
    return `<button class="level-option ${isCurrent ? 'current' : ''} ${done ? 'completed' : ''}" data-level="${n}" aria-label="Level ${n}, ${cfg.shapeLabel}, ${cfg.difficulty}${done ? ', completed' : ''}"><span>${n}</span>${showDiff ? `<small>${shortDiff}</small>` : ''}${done ? `<span class="tile-check" aria-hidden="true">${icon('check')}</span>` : ''}</button>`;
  }).join('');

  const dotsMarkup = Array.from({length: dotCount}, (_, i) => {
    const p = chunkStart + i;
    return `<button class="page-dot ${p === page ? 'active' : ''}" data-page="${p}" aria-label="Page ${p + 1}" ${p === page ? 'aria-current="page"' : ''}></button>`;
  }).join('');

  openModal(`
    <h2 id="modal-title" class="modal-heading">LEVEL SELECT</h2>
    <div class="level-grid">${tilesMarkup}</div>
    <div class="level-pagination" aria-label="Levels ${first} to ${last}">
      <button class="page-arrow" id="previous-levels" aria-label="Previous levels" ${page === 0 ? 'disabled' : ''}>${icon('arrow-left')}</button>
      <div class="page-center">
        <div class="page-dots">${dotsMarkup}</div>
        <span class="page-range" id="levels-range">${first}–${last}</span>
      </div>
      <button class="page-arrow" id="next-levels" aria-label="Next levels" ${page >= totalPages - 1 ? 'disabled' : ''}>${icon('arrow')}</button>
    </div>
    <div id="ad-banner" class="ad-banner" hidden aria-label="Advertisement"></div>
  `, {wide: true, closable: true, dismissible: true});

  $('modal-content').querySelectorAll('[data-level]:not(:disabled)').forEach(btn => {
    btn.onclick = () => {
      hideHome(false);
      closeModal();
      startLevel(Number(btn.dataset.level));
    };
  });
  $('modal-content').querySelectorAll('[data-page]').forEach(btn => {
    btn.onclick = () => showLevels(Number(btn.dataset.page));
  });
  attachBanner('levels');
  $('previous-levels').onclick = () => showLevels(page - 1);
  $('next-levels').onclick = () => showLevels(page + 1);
}

function showSettings() {
  if (isBusy()) return;
  const canVib = vibrationSupported();
  const isZenDark = progress.theme === 'zen-dark';

  openModal(`
    <h2 id="modal-title" class="modal-heading">SETTINGS</h2>
    <div class="settings-toggles">
      <div class="setting-row">
        <span class="setting-label">${icon('sound')}<span>Sound</span></span>
        <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
      </div>
      <div class="setting-row" ${canVib ? '' : 'hidden'}>
        <span class="setting-label">${icon('vibrate')}<span>Vibration</span></span>
        <button id="setting-vibration" class="switch" role="switch" aria-label="Vibration" aria-checked="${progress.vibration}"></button>
      </div>
      <div class="setting-row">
        <span class="setting-label">${icon('moon')}<span>Zen Dark</span></span>
        <button id="setting-theme" class="switch" role="switch" aria-label="Zen Dark theme" aria-checked="${isZenDark}"></button>
      </div>
    </div>
    <div class="modal-stack">
      <button class="modal-btn" id="settings-levels">${icon('grid', 'grid-icon')}<span>Levels</span></button>
      <button class="modal-btn" id="settings-restart">${icon('restart')}<span>Restart</span></button>
      <button class="modal-btn" id="settings-home">${icon('home')}<span>Home</span></button>
      <button class="modal-btn" id="settings-how">${icon('help')}<span>How to Play</span></button>
    </div>
  `, {closable: true, dismissible: true});

  $('setting-sound').onclick = () => {
    progress.sound = !progress.sound;
    persist();
    $('setting-sound').setAttribute('aria-checked', String(progress.sound));
    updateUI();
    if (progress.sound) playLoopSound('ui-toggle-on');
    haptic(6, 'subtle');
  };

  $('setting-vibration').onclick = () => {
    progress.vibration = !progress.vibration;
    persist();
    $('setting-vibration').setAttribute('aria-checked', String(progress.vibration));
    updateUI();
    playLoopSound(progress.vibration ? 'ui-toggle-on' : 'ui-toggle-off');
    if (progress.vibration) haptic(10, 'subtle');
  };

  $('setting-theme').onclick = () => {
    progress.theme = progress.theme === 'zen-dark' ? 'paper' : 'zen-dark';
    persist();
    $('setting-theme').setAttribute('aria-checked', String(progress.theme === 'zen-dark'));
    applyTheme();
    playLoopSound(progress.theme === 'zen-dark' ? 'ui-toggle-on' : 'ui-toggle-off');
    haptic(6, 'subtle');
  };

  $('settings-levels').onclick = () => showLevels();
  $('settings-restart').onclick = () => {
    closeModal();
    showRestart();
  };
  $('settings-home').onclick = showHome;
  $('settings-how').onclick = showHow;
}

function showRestart() {
  if (isBusy()) return;
  if (state.moves === 0 && !state.tiles.some(t => t.locked)) {
    showMessage('Already at the start. Tap any segment to rotate.');
    return;
  }
  openModal(`
    <h2 id="modal-title" class="modal-heading">RESTART?</h2>
    <p class="modal-caption">Reset Level ${String(state.level.number).padStart(2, '0')} (${state.level.shapeLabel}) back to its initial rotations.</p>
    <div class="modal-stack">
      <button class="modal-primary" id="confirm-restart">${icon('restart')}<span>Restart</span></button>
      <button class="modal-btn" id="keep-playing"><span>Keep Playing</span></button>
    </div>
  `, {closable: false, dismissible: true});

  $('confirm-restart').onclick = () => {
    closeModal();
    progress.board = null;
    persist();
    startLevel(state.level.number);
  };
  $('keep-playing').onclick = closeModal;
}

function showHow() {
  openModal(`
    <h2 id="modal-title" class="modal-heading">HOW TO PLAY</h2>
    <ul class="instruction-list">
      <li><span>1</span><div><b>Tap to rotate</b><small>Tap any curved or straight segment to rotate it 90° clockwise.</small></div></li>
      <li><span>2</span><div><b>Close every loop</b><small>Connect every open end inside the silhouette with zero loose tips.</small></div></li>
      <li><span>3</span><div><b>Feel the pulse</b><small>No timers or lives—completed paths glow and surge with energy.</small></div></li>
    </ul>
    <button class="modal-green" id="how-got-it">Got It</button>
  `, {closable: true, dismissible: true});
  $('how-got-it').onclick = closeModal;
}

function toggleSound() {
  if (adBusy) return;
  progress.sound = !progress.sound;
  persist();
  updateSoundButtons();
  haptic(6, 'subtle');
  if (progress.sound) playLoopSound('ui-toggle-on');
}

function toggleVibration() {
  if (adBusy) return;
  progress.vibration = !progress.vibration;
  persist();
  updateVibrateButton();
  playLoopSound(progress.vibration ? 'ui-toggle-on' : 'ui-toggle-off');
  if (progress.vibration) haptic(10, 'subtle');
}

function toggleTheme() {
  if (adBusy) return;
  progress.theme = progress.theme === 'zen-dark' ? 'paper' : 'zen-dark';
  persist();
  applyTheme();
  playLoopSound(progress.theme === 'zen-dark' ? 'ui-toggle-on' : 'ui-toggle-off');
}

renderer.onTap = handleTap;
$('sound-button').onclick = toggleSound;
$('home-sound-button').onclick = toggleSound;
$('home-vibrate-button').onclick = toggleVibration;
$('home-play').onclick = () => hideHome(true);
$('home-levels').onclick = () => showLevels(Math.floor(((state?.level?.number ?? progress.level) - 1) / 20));
$('undo-button').onclick = handleUndo;
$('hint-button').onclick = handleHint;
$('settings-button').onclick = showSettings;
$('level-title').onclick = () => showLevels(Math.floor((state.level.number - 1) / 20));
$('fit-button').onclick = () => {
  if (adBusy) return;
  playLoopSound('ui');
  stopFitCue(true);
  renderer.fit();
};
$('modal-close').onclick = closeModal;

document.addEventListener('click', e => {
  const btn = e.target?.closest?.('button');
  if (!btn || btn.disabled || adBusy) return;
  const skip = new Set([
    'sound-button', 'home-sound-button', 'home-vibrate-button',
    'setting-sound', 'setting-vibration', 'setting-theme',
    'undo-button', 'hint-button', 'fit-button'
  ]);
  if (skip.has(btn.id)) return;
  const backIds = new Set(['modal-close', 'keep-playing', 'skip-hint-ad', 'win-home', 'settings-home']);
  playLoopSound(backIds.has(btn.id) ? 'ui-back' : 'ui');
}, true);

modal.addEventListener('click', e => {
  if (e.target === modal && modalDismissible) {
    const r = modal.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) {
      closeModal();
    }
  }
});

document.addEventListener('keydown', e => {
  if (adBusy || modal.open || playLayout.classList.contains('home-mode') || e.ctrlKey || e.metaKey || e.altKey) return;
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
  const k = e.key.toLowerCase();
  if (k === 'h') { e.preventDefault(); handleHint(); }
  else if (k === 'z' || k === 'u') { e.preventDefault(); handleUndo(); }
  else if (k === 'm') { e.preventDefault(); toggleSound(); }
  else if (k === 't') { e.preventDefault(); toggleTheme(); }
});

function runTbhSplash() {
  const splash = $('tbh-splash');
  if (!splash) return;
  if (reducedMotion()) {
    splash.hidden = true;
    return;
  }
  setTimeout(() => {
    splash.classList.add('dissolving');
    setTimeout(() => {
      splash.hidden = true;
      splash.classList.remove('dissolving');
    }, 660);
  }, 820);
}

applyTheme();
const restoreBoard = progress.board?.level === progress.level ? progress.board : null;
startLevel(progress.level, {stayHome: true, restore: restoreBoard});
showHome();
runTbhSplash();
platform.start();
