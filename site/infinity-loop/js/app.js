import { gameHapticsSupported, settingsControlIcon, initGameShell, addGameThemeSetting, addGamePlayServiceSettings, createPlayServicesSync, renderCampaignPicker, bindCampaignPicker, applyGameTheme, readGameSave, writeGameSave, creditHintOnLevelComplete } from './game-shell.js';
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
    if (progress.sound && !adBusy && !platform.adapter?.isAudioMuted?.()) audioCtx?.resume?.();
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
    if (progress.sound && !platform.adapter?.isAudioMuted?.()) audioCtx?.resume?.();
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
platform.adapter?.onAdStateChanged?.(() => ads.notifyStateChanged());
ads.subscribe(() => { if (state) updateUI(); });
const playServices = createPlayServicesSync(platform, {
  ads,
  cloudKey: LOOP_PROGRESS_KEY,
  readLocal: () => progress,
  applyMerged: merged => {
    Object.assign(progress.completed, merged.completed ?? {});
    progress.level = Math.max(progress.level, merged.level ?? 1);
    if (Number.isInteger(merged.hints)) { progress.hints = Math.min(3, Math.max(0, merged.hints)); progress.hintHalf = merged.hintHalf === 1 ? 1 : 0; if (state) state.hints = progress.hints; }
    persist();
    updateUI();
  }
});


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
  applyGameTheme(readGameSave('bluhook-theme') ?? (progress.theme === 'zen-dark' ? 'zen-dark' : 'paper'));
}

function syncBoardProgress() {
  if (!state) return;
  progress.hints = Math.min(3, Math.max(0, state.hints));
  if (progress.hints >= 3) progress.hintHalf = 0;
  if (!state.won) progress.board = state.snapshot();
  persist();
}

function wakeAudio() {
  if (!progress.sound || adBusy || platform.adapter?.isAudioMuted?.()) return null;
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


function haptic(ms = 8, style = 'subtle') {
  if (!gameHapticsSupported() || !progress.vibration || adBusy || reducedMotion()) return;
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
  const supported = gameHapticsSupported();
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

  const finish = $('board-finish');
  if (finish) {
    finish.hidden = isBusy() || !state.won || modal.open || playLayout.classList.contains('home-mode');
    $('board-finish-title').textContent = 'Loop complete!';
    $('board-finish-action').textContent = state.level.number >= LOOP_CAMPAIGN_SIZE ? 'Explore Levels' : 'Next Level →';
  }
}

function openModal(html, {wide = false, closable = true, dismissible = true} = {}) {
  ads.hideBanner();
  modal.classList.toggle('modal-wide', wide);
  $('modal-close').hidden = !closable;
  modalDismissible = dismissible;
  $('modal-content').innerHTML = html;
  if (!modal.open) modal.showModal();
  const card = modal.querySelector('.modal-card');
  if (card) card.scrollTop = 0;
}

function closeModal() {
  ads.hideBanner();
  if (modal.open) modal.close();
  updateUI();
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
  state.hints = progress.hints ?? 3;
  if (restore) {
    state.restore(restore);
    state.hints = Math.min(3, state.hints);
  }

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
  platform.adapter.levelStart(level.number);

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
  creditHintOnLevelComplete(progress, 3);
  if (lvl.number < LOOP_CAMPAIGN_SIZE && progress.level <= lvl.number) {
    progress.level = lvl.number + 1;
  }
  progress.board = null;
  persist();
  updateUI();
  playServices.onLevelWin({level: lvl.number, score: 3, completedCount: Object.keys(progress.completed).length, reviewKey: 'bluhook-infinity-loop-review-v1'});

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
    let hintRes = null;
    const res = await ads.reward('hint', adContext(), () => {
      if (state === current && !state.won) {
        state.hints = Math.min(3, Math.max(0, state.hints) + 3);
        hintRes = state.hint();
        syncBoardProgress();
      }
    });
    updateUI();
    if (res.rewarded && state === current) {
      if (hintRes) {
        hintsUsed++;
        playtest.record('hint_used', {attempt: attemptId, level: state.level.number});
        renderer.syncTile(hintRes.tile);
        renderer.syncClosedStates(state.analysis);
        renderer.highlightHint(hintRes.tile.id);
        if (hintRes.won) {
          completeLevel(hintRes.tile.id);
          return;
        }
      }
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
      <div class="win-infinity-badge">${icon('check')}<span>${lvl.shapeLabel}</span></div>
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

function showLevels(page, focusPage = false) {
  const unlocked = unlockedLevel();
  const current = state.level.custom ? unlocked : state.level.number;
  openModal(renderCampaignPicker({page, total: LOOP_CAMPAIGN_SIZE, unlocked, current, banner: true, level(number) {
    const config = loopLevelConfig(number);
    const score = progress.completed[number];
    return {difficulty: config.difficulty, completed: Boolean(score),
      detail: score ? ', completed' : '', result: (score ? '<span class="tile-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9"/></svg></span>' : '')};
  }}), {wide: true, closable: true, dismissible: true});
  bindCampaignPicker($('modal-content'), number => { hideHome(false);closeModal();startLevel(number); }, target => showLevels(target, true), focusPage);
  attachBanner('levels');
}

function showSettings() {
  if (isBusy()) return;
  const onHome = Boolean(document.getElementById('home-screen').closest('.home-mode'));
  if (onHome) {
    openModal(`
      <h2 id="modal-title" class="modal-heading">SETTINGS</h2>
      <div class="settings-toggles">
        <div class="setting-row">
          <span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
          <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
        </div>
      </div>
      <div class="modal-stack">
        <button class="modal-btn" id="settings-how">${icon('help')}<span>How to Play</span></button>
      </div>
    `, {closable: true, dismissible: true});
    addGameThemeSetting($('modal-content').querySelector('.settings-toggles'));
    $('setting-sound').onclick = () => {
      progress.sound = !progress.sound;
      persist();
      $('setting-sound').setAttribute('aria-checked', String(progress.sound));
      updateUI();
      if (progress.sound) playLoopSound('ui-toggle-on');
      haptic(6, 'subtle');
    };
    $('settings-how').onclick = showHow;
    return;
  }
  const canVib = gameHapticsSupported();

  openModal(`
    <h2 id="modal-title" class="modal-heading">SETTINGS</h2>
    <div class="settings-toggles">
      <div class="setting-row">
        <span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
        <button id="setting-sound" class="switch" role="switch" aria-label="Sound effects" aria-checked="${progress.sound}"></button>
      </div>
      <div class="setting-row" ${canVib ? '' : 'hidden'}>
        <span class="setting-label">${settingsControlIcon('vibration')}<span>Vibration</span></span>
        <button id="setting-vibration" class="switch" role="switch" aria-label="Vibration" aria-checked="${progress.vibration}"></button>
      </div>
    </div>
    <div class="modal-stack">
      <button class="modal-btn" id="settings-levels">${icon('grid', 'grid-icon')}<span>Levels</span></button>
      <button class="modal-btn" id="settings-restart">${icon('restart')}<span>Restart</span></button>
      <button class="modal-btn" id="settings-home">${icon('home')}<span>Home</span></button>
      <button class="modal-btn" id="settings-how">${icon('help')}<span>How to Play</span></button>
    </div>
  `, {closable: true, dismissible: true});

  addGameThemeSetting($('modal-content').querySelector('.settings-toggles'));
  addGamePlayServiceSettings($('modal-content').querySelector('.modal-stack'), platform, {onStatus: msg => { closeModal(); showMessage(msg); }});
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
  writeGameSave('bluhook-theme', progress.theme);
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
$('home-settings').onclick = showSettings;
$('level-title').onclick = () => showLevels(Math.floor((state.level.number - 1) / 20));
$('fit-button').onclick = () => {
  if (adBusy) return;
  playLoopSound('ui');
  stopFitCue(true);
  renderer.fit();
};
$('modal-close').onclick = closeModal;
$('board-finish-action').onclick = () => {
  if (!state?.won || isBusy()) return;
  closeModal();
  if (state.level.number >= LOOP_CAMPAIGN_SIZE) showLevels();
  else startLevel(state.level.number + 1);
};
modal.addEventListener('close', () => updateUI());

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

initGameShell();
