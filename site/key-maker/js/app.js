import { settingsControlIcon, createGameHaptics, initGameShell, createRewardedSkip, createPeekBank, addGameThemeSetting, addGamePlayServiceSettings, createPlayServicesSync, renderCampaignPicker, bindCampaignPicker, finishGameSplash, writeGameSave } from './game-shell.js';
import {PLATFORM_CONFIG} from './platform-config.js';
import {createGameAdController} from './ads.js';
import {createPlatformRuntime} from './platform.js';
import {AttributionService} from './attribution.js';
import {PlaytestLog} from './telemetry.js';
import {KEY_LEVELS, KEY_LEVEL_COUNT} from './campaign.js';
import {KeyRound} from './game-engine.js';
import {artIcon, artKey, artHero, artPrinter, keyBowStyle, keyColorIndex, keyColors} from './game-art.js';
import {KeySound} from './game-sound.js';
import {LockStage} from './lock-stage.js';

const keyById = id => document.getElementById(id);
const layout = document.querySelector('.key-layout');
const modal = keyById('modal');
const title = keyById('phase-title');
const copy = keyById('phase-copy');
const scene = keyById('key-scene');
const footer = keyById('key-footer');
const live = keyById('key-live');
const sound = new KeySound();
const storageKey = `${PLATFORM_CONFIG.attribution.storagePrefix}-progress-v1`;
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const useRewardedPeek = PLATFORM_CONFIG.sdk !== 'none' && location.protocol !== 'file:';
const keyLog = new PlaytestLog(undefined, PLATFORM_CONFIG.attribution.storagePrefix + '-playtest-v1');
const keyAttribution = new AttributionService(PLATFORM_CONFIG.attribution);
const platform = createPlatformRuntime({
  config: PLATFORM_CONFIG,
  attribution: keyAttribution,
  onAudioSuspend: () => { sound.enabled = false; sound.context?.suspend?.(); },
  onAudioResume: () => { sound.enabled = progress.sound && !platform.adapter?.isAudioMuted?.(); if (sound.enabled) sound.context?.resume?.(); }
});
const peekAds = createGameAdController(platform, {attribution: keyAttribution, onEvent: (type, detail) => keyLog.record(type, detail),
  onPause: () => { sound.enabled = false; sound.context?.suspend?.(); syncBoardFinish(); },
  onResume: () => { sound.enabled = progress.sound && !platform.adapter?.isAudioMuted?.(); if (sound.enabled) sound.context?.resume?.(); syncBoardFinish(); }});
peekAds.subscribe?.(() => updatePeekButton());
const keyPlayServices = createPlayServicesSync(platform, {
  ads: peekAds,
  cloudKey: storageKey,
  readLocal: () => progress,
  applyMerged: merged => {
    progress.completed = Math.max(progress.completed, merged.completed ?? 0);
    progress.highestUnlocked = Math.max(progress.highestUnlocked, merged.highestUnlocked ?? 1);
    Object.assign(progress.stars, merged.stars ?? {});
    if (merged.freePeek === 0 || merged.freePeek === 1) progress.freePeek = merged.freePeek;
    if (Number.isInteger(merged.adPeeks)) progress.adPeeks = Math.min(3, Math.max(0, merged.adPeeks));
    saveProgress();
  }
});
const keySkip = createRewardedSkip({key: storageKey+'-skip-streak', ads: peekAds, total: KEY_LEVEL_COUNT,
  onSkip(level) {
    progress.highestUnlocked = Math.max(progress.highestUnlocked, level + 1);
    saveProgress();
    platform.analytics.trackDesign('Campaign:LevelSkipped', level);
    keyLog.record('level_skipped', {level});
    startLevel(level + 1);
  }});
const keyAttemptContext = () => ({level: round.level.number, attempt: attemptId, visible: !document.hidden});

let saved = {};
try { saved = JSON.parse(localStorage.getItem(storageKey) ?? '{}') ?? {}; } catch {}
const progress = {
  completed: Number.isInteger(saved.completed) ? Math.min(KEY_LEVEL_COUNT, Math.max(0, saved.completed)) : 0,
  highestUnlocked: Number.isInteger(saved.highestUnlocked) ? Math.min(KEY_LEVEL_COUNT, Math.max(1, saved.highestUnlocked)) : 1,
  freePeek: saved.freePeek === 0 ? 0 : 1,
  adPeeks: Number.isInteger(saved.adPeeks) && saved.adPeeks >= 0 ? Math.min(3, saved.adPeeks) : 0,
  sound: saved.sound !== false,
  vibration: saved.vibration !== false,
  stars: Object.fromEntries(Object.entries(saved.stars ?? {}).filter(([level, count]) =>
    Number.isInteger(Number(level)) && Number(level) >= 1 && Number(level) <= KEY_LEVEL_COUNT && [1, 2, 3].includes(count))),
};

const peekBank = createPeekBank({
  maxAdPeeks: 3,
  read: () => ({freePeek: progress.freePeek, adPeeks: progress.adPeeks}),
  write: next => {
    progress.freePeek = next.freePeek;
    progress.adPeeks = next.adPeeks;
    saveProgress();
  }
});

const gameHaptics = createGameHaptics(platform.adapter, progress, saveProgress);

let round = null;
let lockStage = null;
let attemptId = '';
let keyAttemptNumber = 0;
let frame = 0;
let previousTick = null;
let elapsed = 0;
let duration = 0;
let cueIndex = 0;
let cues = [];
let modalClosable = true;

const unlocked = () => Math.min(Math.max(progress.completed + 1, progress.highestUnlocked), KEY_LEVEL_COUNT);
const labelLevel = number => String(number).padStart(2, '0');
const tierClass = difficulty => difficulty.toLowerCase().replace(' ', '-');
const icon = artIcon;

function saveProgress() {
  writeGameSave(storageKey, progress);
}

function starRow(count) {
  const stars = [1, 2, 3].map(star => icon('star', star <= count ? 'earned' : '')).join('');
  return `<span class="score-stars" role="img" aria-label="${count} of 3 stars">${stars}</span>`;
}

function badge(level) {
  if (!level || !['Hard', 'Very Hard'].includes(level.difficulty)) return '';
  return `<span class="key-badge ${tierClass(level.difficulty)}">${icon('flame')}${level.difficulty}</span>`;
}

function updateSound() {
  sound.enabled = progress.sound && !platform.adapter?.isAudioMuted?.();
  for (const button of document.querySelectorAll('.sound-button')) {
    button.setAttribute('aria-pressed', String(progress.sound));
    button.querySelector('use').setAttribute('href', progress.sound ? '#i-sound-hud' : '#i-muted');
  }
  keyById('setting-sound')?.setAttribute('aria-checked', String(progress.sound));
}

function destroyLockStage() {
  if (!lockStage) return;
  lockStage.destroy();
  lockStage = null;
}

function showHome() {
  closeModal();
  destroyLockStage();
  round = null;
  stopClock();
  keyById('home-screen').hidden = false;
  keyById('game-header').hidden = keyById('key-board').hidden = true;
  layout.classList.add('home-mode');
  const level = KEY_LEVELS[unlocked() - 1];
  keyById('home-play').innerHTML = `${icon('play')}<span>Play</span>${badge(level)}`;
  keyById('home-play').setAttribute('aria-label', `Play level ${level.number}, ${level.difficulty}`);
  syncBoardFinish();
}

function startLevel(number, retries = 0, peeks = 0) {
  if (!Number.isInteger(number) || number < 1 || number > unlocked()) return;
  closeModal();
  destroyLockStage();
  round = new KeyRound(KEY_LEVELS[number - 1], retries, peeks);
  platform.adapter.levelStart(number);
  keyLog.record('level_start', {level: number});
  platform.analytics.trackProgression('Start', number);
  attemptId = Date.now().toString(36) + '-' + (++keyAttemptNumber);
  keyById('home-screen').hidden = true;
  keyById('game-header').hidden = keyById('key-board').hidden = false;
  layout.classList.remove('home-mode');
  keyById('level-number').textContent = labelLevel(number);
  keyById('difficulty').textContent = round.level.difficulty;
  keyById('level-title').dataset.difficulty = tierClass(round.level.difficulty);
  renderPhase();
  syncBoardFinish();
  title.focus({preventScroll: true});
}

function stopClock() {
  cancelAnimationFrame(frame);
  frame = 0;
  previousTick = null;
  duration = elapsed = 0;
}

function syncClock() {
  cancelAnimationFrame(frame);
  previousTick = null;
  const paused = document.hidden || modal.open;
  layout.classList.toggle('key-paused', paused);
  lockStage?.setPaused(paused);
  if (!paused && duration) frame = requestAnimationFrame(tick);
}

function startClock(milliseconds, phaseCues = []) {
  duration = milliseconds;
  cueIndex = 0;
  cues = phaseCues;
  syncClock();
}

function tick(timestamp) {
  if (!round || document.hidden || modal.open) return;
  if (previousTick !== null) elapsed += timestamp - previousTick;
  previousTick = timestamp;
  const fraction = Math.min(1, elapsed / duration);
  if (round.phase === 'validate') lockStage?.setValidateProgress(fraction);
  while (cueIndex < cues.length && fraction >= cues[cueIndex][0]) {
    sound.play(cues[cueIndex++][1]);
  }
  const meter = footer.querySelector('.key-time-track i');
  if (meter) {
    meter.style.transform = `scaleX(${1 - fraction})`;
    const seconds = `${Math.ceil(Math.max(0, duration - elapsed) / 1000)}s`;
    const count = keyById('preview-time');
    if (count.textContent !== seconds) count.textContent = seconds;
  }
  if (fraction === 1) nextPhase();
  else frame = requestAnimationFrame(tick);
}

function nextPhase() {
  const wasFocused = footer.contains(document.activeElement);
  round.advance();
  renderPhase();
  if (wasFocused) title.focus({preventScroll: true});
}

function action(command, label, symbol, type = 'modal-btn', extra = '') {
  return `<button type="button" class="${type}" data-command="${command}">${symbol ? icon(symbol) : ''}<span>${label}</span>${extra}</button>`;
}

const padButton = (command, label, symbol = 'up') =>
  `<button type="button" class="pad-button" data-command="${command}" aria-label="${label}">${icon(symbol)}</button>`;

function renderDevice() {
  scene.innerHTML = `<div class="key-device">
    <div class="device-mark" aria-hidden="true"><strong>KEY MAKER</strong><span class="device-led"></span></div>
    <div class="screen-bezel"><div class="lcd"><div class="lcd-info"><span id="lcd-key-index"></span><span id="lcd-cut"></span></div><div id="lcd-diagram"></div></div></div>
    <div class="device-controls">
      <aside aria-hidden="true">↑ ↓<br>Depth</aside><div class="d-pad" role="group" aria-label="Key Maker controls">
      ${padButton('up', 'Make cut shallower')}${padButton('left', 'Previous cut')}${padButton('confirm', 'Confirm key', 'check-pad')}${padButton('right', 'Next cut')}${padButton('down', 'Cut deeper')}
      </div><aside aria-hidden="true">← →<br>Cut</aside>
    </div><div class="device-speaker" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
  </div>`;
  drawBlank();
}

function drawBlank() {
  const {index, count, tooth, blank, level} = round;
  const depth = blank[tooth];
  keyById('lcd-key-index').textContent = `KEY ${index + 1}/${count}`;
  keyById('lcd-cut').textContent = `CUT ${tooth + 1}/${blank.length}`;
  keyById('lcd-diagram').innerHTML = artKey(blank, {lcd: true, selected: tooth, bow: keyBowStyle(level.number, index)});
  const locked = {left: tooth === 0, right: tooth === blank.length - 1, up: depth === 0, down: depth === level.maxHeight};
  for (const [command, disabled] of Object.entries(locked)) {
    // Keep focus on a held direction when it reaches its limit.
    scene.querySelector(`[data-command="${command}"]`).setAttribute('aria-disabled', String(disabled));
  }
  live.textContent = `Key ${index + 1} of ${count}. Cut ${tooth + 1} of ${blank.length}, depth ${depth} of ${level.maxHeight}.`;
}

function renderSteps(number, index, count, phase) {
  const steps = keyById('key-steps');
  steps.innerHTML = count === 1 || phase === 'success' || phase === 'failure' ? '' :
    Array.from({length: count}, (_, i) => `<span class="key-step ${i === index ? 'active' : i < index ? 'done' : ''}" style="--key-step:${keyColors[keyColorIndex(number, i)][0]}"></span>`).join('');
}

function renderPhase() {
  stopClock();
  const {phase, level, index, count} = round;
  const keyLabel = `Key ${index + 1} of ${count}`;
  const colorIndex = keyColorIndex(level.number, index);
  const bow = keyBowStyle(level.number, index);
  const multiple = count > 1;
  keyById('key-board').dataset.phase = phase;
  keyById('level-title').style.setProperty('--progress', `${({memorize: 12, reconstruct: 36, peek: 36, manufacture: 63, validate: 83, success: 100, failure: 83})[phase]}%`);
  renderSteps(level.number, index, count, phase);
  footer.innerHTML = '';
  live.textContent = '';

  if (!['validate', 'success', 'failure'].includes(phase)) destroyLockStage();

  switch (phase) {
    case 'memorize':
    case 'peek': {
      const peeking = phase === 'peek';
      title.textContent = peeking ? 'Quick peek' : 'Memorize the key';
      copy.textContent = multiple ? `${keyLabel} · Study the cuts from left to right.` : 'Remember how deep each cut goes.';
      scene.innerHTML = `<div class="memory-tray" role="img" aria-label="${keyLabel}, cut depths ${round.target.join(', ')}">${artKey(round.target, {index: colorIndex, bow, id: 'preview'})}${multiple ? `<span class="tray-caption">${keyLabel}</span>` : ''}</div>`;
      live.textContent = `${title.textContent}. ${keyLabel}. Cut depths ${round.target.join(', ')}.`;
      const preview = peeking ? 1800 : level.previewMs;
      footer.innerHTML = `<div class="key-timer" aria-hidden="true"><span id="preview-time" class="key-timer-label">${Math.ceil(preview / 1000)}s</span><span class="key-time-track"><i></i></span></div>${action('ready', peeking ? 'Back to key' : 'Ready', 'arrow', 'modal-btn')}`;
      sound.play('preview');
      startClock(preview);
      break;
    }
    case 'reconstruct': {
      title.textContent = 'Rebuild the key';
      copy.textContent = multiple ? `${keyLabel} · Press ✓ to confirm.` : '↓ Deeper · ↑ Shallower · ✓ Confirm';
      renderDevice();
      const peeks = peekBank.total();
      const canAdPeek = !peeks && useRewardedPeek && peekAds.rewardAllowed('hint', keyAttemptContext());
      const peekLabel = canAdPeek ? 'Ad' : String(peeks);
      footer.innerHTML = `${index > 0 ? `<button type="button" class="modal-btn previous-key" data-command="back-key" aria-label="Previous key">${icon('arrow-left')}</button>` : ''}
        ${action('peek', 'Peek', canAdPeek ? 'video' : 'eye', 'modal-primary peek-button', `<span class="hint-count">${peekLabel}</span>`)}${action('confirm', 'Enter', 'check-pad', 'modal-green')}`;
      const peekBtn = footer.querySelector('[data-command="peek"]');
      peekBtn.disabled = !peeks && !canAdPeek;
      peekBtn.setAttribute('aria-label', canAdPeek ? 'Watch an ad for 3 peeks' : `Peek, ${peeks} remaining`);
      break;
    }
    case 'manufacture':
      title.textContent = 'Printing the key';
      copy.textContent = multiple ? keyLabel : '';
      live.textContent = `${title.textContent}. ${keyLabel}.`;
      scene.innerHTML = artPrinter(round.blank, colorIndex, bow);
      startClock(reducedMotion.matches ? 550 : 1240, [[.08, 'print'], [.26, 'print'], [.44, 'print'], [.62, 'print'], [.8, 'print']]);
      break;
    case 'validate': {
      title.textContent = 'Testing the lock';
      copy.textContent = multiple ? keyLabel : '';
      live.textContent = `${title.textContent}. ${keyLabel}.`;
      if (!lockStage || !scene.contains(lockStage.sceneEl)) {
        destroyLockStage();
        lockStage = new LockStage(scene, {onSound: (cue, val) => sound.play(cue, val), reducedMotion: reducedMotion.matches});
      }
      lockStage.configure(round);
      const testMs = reducedMotion.matches ? 600 : round.matches ? 1750 : 1650;
      const testCues = round.matches ? [[.16, 'insert'], [.52, 'align'], [.64, 'turn']] : [[.16, 'insert'], [.60, 'jam'], [.76, 'snap']];
      startClock(testMs, testCues);
      break;
    }
    case 'success': {
      const next = KEY_LEVELS[level.number];
      progress.completed = Math.max(progress.completed, level.number);
      keySkip.clear(level.number);
      peekAds.noteWin(level.number);
      platform.adapter.levelComplete(level.number);
      keyLog.record('level_complete', {level: level.number, stars: round.stars});
      platform.analytics.trackProgression('Complete', level.number, {score: round.stars});
      progress.highestUnlocked = Math.max(progress.highestUnlocked, level.number + (next ? 1 : 0));
      progress.stars[level.number] = Math.max(progress.stars[level.number] ?? 0, round.stars);
      peekBank.onLevelComplete();
      saveProgress();
      keyPlayServices.onLevelWin({level: level.number, score: round.stars, completedCount: progress.completed, reviewKey: 'bluhook-key-maker-review-v1'});
      footer.innerHTML = '';
      const nextBadge = next && ['Hard', 'Very Hard'].includes(next.difficulty)
        ? `<span id="next-level-difficulty" class="next-diff-badge" data-difficulty="${tierClass(next.difficulty)}">${icon('flame')}<span>${next.difficulty}</span></span>`
        : '';
      showModal(`
        <div class="modal-center">
          <h2 id="modal-title" class="modal-heading win">${next ? 'LEVEL<br>COMPLETE!' : 'CAMPAIGN<br>COMPLETE!'}</h2>
          ${starRow(round.stars)}
          <p class="modal-caption">${next ? `Level ${labelLevel(level.number)} complete` : `All ${KEY_LEVEL_COUNT} levels complete`}${round.stars < 3 ? ' · Fewer peeks or retries for 3 stars' : ''}</p>
          <div class="modal-stack">
            ${next ? `<button type="button" class="modal-green" id="next-level" data-command="next-level">${icon('arrow')}<span>Next Level</span>${nextBadge}</button>` : ''}
            <button type="button" class="modal-btn" data-command="levels">${icon('grid', 'grid-icon')}<span>Levels</span></button>
            <div class="modal-btn-row">
              <button type="button" class="modal-btn" data-command="replay">${icon('restart')}<span>Replay</span></button>
              <button type="button" class="modal-btn" data-command="home">${icon('home')}<span>Home</span></button>
            </div>
          </div>
        </div>`, {closable: false});
      live.textContent = `${next ? 'Level complete!' : 'Campaign complete!'} ${round.stars} of 3 stars.`;
      sound.play('open');
      void gameHaptics.pulse('medium');
      break;
    }
    case 'failure':
      void gameHaptics.pulse('medium');
      title.textContent = 'Key snapped!';
      copy.textContent = multiple ? `The cut pattern on key ${index + 1} didn’t match.` : 'The cut depths didn’t match.';
      if (!lockStage || !scene.contains(lockStage.sceneEl)) {
        destroyLockStage();
        lockStage = new LockStage(scene, {onSound: (cue, val) => sound.play(cue, val), reducedMotion: reducedMotion.matches});
      }
      lockStage.configure(round);
      footer.innerHTML = action('retry', 'Try Again', 'restart', 'modal-primary');
      platform.adapter.levelFail(level.number);
      keyLog.record('level_fail', {level: level.number});
      platform.analytics.trackProgression('Fail', level.number);
      const context = keyAttemptContext();
      keySkip.fail(context);
      if (keySkip.available(context)) {
        showModal('<h2 id="modal-title" class="modal-heading">TRY THIS LEVEL AGAIN?</h2><div class="modal-stack">'+action('close', 'Keep trying', '', 'modal-primary')+'</div>');
        keySkip.attach(modal.querySelector('.modal-stack'), context);
      }
      live.textContent = `${title.textContent} ${copy.textContent}`;
      break;
  }
}

function syncBoardFinish() {
  const finish = keyById('board-finish');
  if (!finish) return;
  const ready = Boolean(round?.phase === 'success' && !modal.open && !keyById('key-board').hidden && !peekAds.busy);
  finish.hidden = !ready;
  if (ready) {
    const next = KEY_LEVELS[round.level.number];
    keyById('board-finish-title').textContent = next ? 'Level complete!' : 'Campaign complete!';
    keyById('board-finish-action').textContent = next ? 'Next Level →' : 'Explore Levels';
  }
}

function showModal(html, options = false) {
  const {wide = false, closable = true} = typeof options === 'boolean' ? {wide: options} : (options ?? {});
  modalClosable = closable;
  modal.classList.toggle('modal-wide', wide);
  const closeBtn = modal.querySelector('.modal-close');
  if (closeBtn) closeBtn.hidden = !closable;
  keyById('modal-content').innerHTML = html;
  if (!modal.open) modal.showModal();
  const card = modal.querySelector('.modal-card');
  if (card) card.scrollTop = 0;
  syncClock();
  syncBoardFinish();
}

function closeModal() {
  if (modal.open) modal.close();
  syncClock();
  syncBoardFinish();
}

function showLevels(page, focusPage = false) {
  const current = round?.level.number ?? unlocked();
  showModal(renderCampaignPicker({page, total: KEY_LEVEL_COUNT, unlocked: unlocked(), current, level(number) {
    const stars = progress.stars[number];
    return {difficulty: KEY_LEVELS[number - 1].difficulty, completed: Boolean(stars),
      detail: stars ? ', '+stars+' of 3 stars' : '', result: stars ? starRow(stars) : ''};
  }}), true);
  bindCampaignPicker(modal, number => startLevel(number), target => showLevels(target, true), focusPage);
}

function showSettings() {
  if (!round) {
    showModal(`<h2 id="modal-title" class="modal-heading">SETTINGS</h2>
      <div class="settings-toggles"><div class="setting-row"><span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
      <button id="setting-sound" type="button" class="switch" role="switch" data-command="sound" aria-label="Sound effects" aria-checked="${progress.sound}"></button></div></div>
      <div class="modal-stack">${action('rules', 'How to Play', 'help')}</div>`);
    addGameThemeSetting(modal.querySelector('.settings-toggles'));
    return;
  }
  showModal(`<h2 id="modal-title" class="modal-heading">SETTINGS</h2>
    <div class="settings-toggles"><div class="setting-row"><span class="setting-label">${settingsControlIcon('sound')}<span>Sound</span></span>
    <button id="setting-sound" type="button" class="switch" role="switch" data-command="sound" aria-label="Sound effects" aria-checked="${progress.sound}"></button></div></div>
    <div class="modal-stack">${action('levels', 'Levels', 'grid')}${action('restart', 'Restart', 'restart') + action('home', 'Home', 'home')}${action('rules', 'How to Play', 'help')}${action('about', 'About & Credits', '')}</div>`);
  gameHaptics.addSetting(modal.querySelector('.settings-toggles'));
  addGameThemeSetting(modal.querySelector('.settings-toggles'));
  addGamePlayServiceSettings(modal.querySelector('.modal-stack'), platform);
}

function showAbout() {
  showModal(`<h2 id="modal-title" class="modal-heading">KEY MAKER</h2>
    <p class="modal-caption">Memorize the cuts, rebuild the key on your handheld, and see if it opens the lock.</p>
    <div class="sound-credits"><h3>Sound credits</h3>
      <p>Unlock by Rahul (MIGHTUSER) on <a href="https://pixabay.com/sound-effects/film-special-effects-key-lock-insertion-mechanism-sfx-hd-269470/" target="_blank" rel="noopener noreferrer">Pixabay</a>.</p>
      <p>Key insertion by KieranKeegan on <a href="https://freesound.org/people/KieranKeegan/sounds/418848/" target="_blank" rel="noopener noreferrer">Freesound</a>.</p>
    </div>${action('settings', 'Back', 'arrow-left')}`);
}

function revealPeek() {
  if (round.peek(true)) {
    renderPhase();
    title.focus({preventScroll: true});
  }
}

function updatePeekButton() {
  const peekBtn = footer.querySelector('[data-command="peek"]');
  if (!peekBtn || round?.phase !== 'reconstruct') return;
  const peeks = peekBank.total();
  const canAdPeek = !peeks && useRewardedPeek && peekAds.rewardAllowed('hint', keyAttemptContext());
  peekBtn.disabled = !peeks && !canAdPeek;
  const badgeEl = peekBtn.querySelector('.hint-count');
  if (badgeEl) badgeEl.textContent = canAdPeek ? 'Ad' : String(peeks);
  const useEl = peekBtn.querySelector('use');
  if (useEl) useEl.setAttribute('href', canAdPeek ? '#i-video' : '#i-eye');
  peekBtn.setAttribute('aria-label', canAdPeek ? 'Watch an ad for 3 peeks' : `Peek, ${peeks} remaining`);
}

async function watchForPeek() {
  if (!useRewardedPeek || round?.phase !== 'reconstruct' || peekBank.canPeek() || peekAds.busy) return;
  const context = {level: round.level.number, attempt: attemptId, visible: !document.hidden};
  if (!peekAds.rewardAllowed('hint', context)) {
    showModal(`<h2 id="modal-title" class="modal-heading">PEEK</h2><p class="modal-caption">No rewarded ad is ready. Try again in a moment.</p>${action('close', 'Back to key', 'arrow-left')}`);
    return;
  }
  const activeRound = round;
  showModal('<h2 id="modal-title" class="modal-heading">PEEK</h2><p class="modal-caption" role="status">Opening rewarded ad…</p>');
  const result = await peekAds.reward('hint', context, () => {
    peekBank.grantAd();
  });
  if (result.rewarded) {
    closeModal();
    if (round === activeRound) {
      updatePeekButton();
      copy.textContent = '+3 Peeks added. Tap Peek when ready.';
      live.textContent = '3 peeks added. Tap Peek when ready.';
    }
  } else if (round === activeRound) {
    const copyText = result.shown && !result.error ? 'Finish the ad to get +3 peeks.' : 'The ad couldn’t play. Try again in a moment.';
    showModal(`<h2 id="modal-title" class="modal-heading">PEEK</h2><p class="modal-caption">${copyText}</p>${action('close', 'Back to key', 'arrow-left')}`);
  }
}

function showRules() {
  const rules = ['Study the key’s cuts before the preview ends. Later levels show several keys in order.', 'Use ← and → to select a cut. Press ↓ to cut deeper or ↑ to make it shallower. Press ✓ to confirm.', 'Every key must fit. You earn 1 Peek per level (max 1 free, or up to 4 after ads). From Level 6, a first-try clear without a Peek earns three stars.'];
  showModal(`<h2 id="modal-title" class="modal-heading">HOW TO PLAY</h2><ol class="instruction-list">${rules.map((rule, index) => `<li><span>${index + 1}</span><div><small>${rule}</small></div></li>`).join('')}</ol>${action('close', 'Got it', '', 'modal-primary')}`);
}

function gameCommand(command) {
  if (peekAds.busy) return;
  sound.wake();
  switch (command) {
    case 'sound':
      progress.sound = !progress.sound;
      updateSound();
      saveProgress();
      if (progress.sound) { sound.wake(); sound.play('select'); }
      return;
    case 'close': closeModal(); return;
    case 'play': startLevel(unlocked()); return;
    case 'levels': showLevels(); return;
    case 'settings': showSettings(); return;
    case 'rules': showRules(); return;
    case 'about': showAbout(); return;
    case 'peek-ad': void watchForPeek(); return;
    case 'home': showHome(); keyById('home-play').focus({preventScroll: true}); return;
    case 'restart':
      showModal(`<h2 id="modal-title" class="modal-heading">RESTART?</h2><p class="modal-caption">Start Level ${labelLevel(round.level.number)} from the preview.</p><div class="modal-stack">${action('restart-confirm', 'Restart', 'restart', 'modal-primary')}${action('settings', 'Cancel', '')}</div>`);
      return;
    case 'restart-confirm':
      if (round) startLevel(round.level.number, round.retries + 1, round.peeks);
      return;
    case 'replay':
      if (round?.phase === 'success') startLevel(round.level.number);
      return;
    case 'next-level':
      if (round?.phase === 'success') {
        const level = round.level.number;
        if (!KEY_LEVELS[level]) { showLevels(); return; }
        closeModal();
        void peekAds.betweenLevels({...keyAttemptContext(), transition:'level_complete'}).then(() => {
          if (round?.level.number === level && round.phase === 'success') startLevel(level + 1);
        });
      }
      return;
  }
  if (!round || modal.open || document.hidden) return;
  switch (command) {
    case 'left': case 'right':
      if (round.select(round.tooth + (command === 'left' ? -1 : 1))) { sound.play('select'); drawBlank(); }
      break;
    case 'up': case 'down':
      if (round.adjust(command === 'down' ? 1 : -1)) { sound.play('level', round.blank[round.tooth]); void gameHaptics.pulse(); drawBlank(); }
      break;
    case 'ready':
      if (round.phase === 'memorize' || round.phase === 'peek') nextPhase();
      break;
    case 'confirm':
      if (round.confirm()) { sound.play('confirm'); void gameHaptics.pulse(); renderPhase(); title.focus({preventScroll: true}); }
      break;
    case 'back-key':
      if (round.back()) { sound.play('swipe'); renderPhase(); title.focus({preventScroll: true}); }
      break;
    case 'peek':
      if (round.phase !== 'reconstruct') break;
      if (peekBank.canPeek()) {
        if (peekBank.consume()) revealPeek();
      } else if (useRewardedPeek && peekAds.rewardAllowed('hint', keyAttemptContext())) {
        showModal(`<h2 id="modal-title" class="modal-heading">PEEK</h2><p class="modal-caption">Watch an ad to get +3 peeks.</p>${action('peek-ad', 'Get +3 Peeks', 'video', 'modal-primary')}`);
      }
      break;
    case 'retry':
      if (round.phase === 'failure') startLevel(round.level.number, round.retries + 1, round.peeks);
      break;
  }
}

modal.addEventListener('close', () => { syncClock(); syncBoardFinish(); });
modal.addEventListener('cancel', event => { if (peekAds.busy || !modalClosable) event.preventDefault(); });
document.addEventListener('visibilitychange', syncClock);
document.addEventListener('pointerdown', event => {
  sound.wake();
}, {passive: true, capture: true});
document.addEventListener('click', event => {
  const button = event.target.closest('button:not(:disabled)');
  if (button?.dataset.command) gameCommand(button.dataset.command);
});

const keyboard = {ArrowUp: 'up', ArrowDown: 'down', ArrowLeft: 'left', ArrowRight: 'right', Enter: 'confirm'};
document.addEventListener('keydown', event => {
  if (modal.open || round?.phase !== 'reconstruct' || event.altKey || event.metaKey || event.ctrlKey) return;
  const command = keyboard[event.key];
  if (!command || (command === 'confirm' && (event.repeat || event.target.closest?.('button')))) return;
  event.preventDefault();
  if (command !== 'confirm') {
    const pad = scene.querySelector(`[data-command="${command}"]`);
    if (pad.getAttribute('aria-disabled') !== 'true') {
      pad.classList.add('pressed');
      setTimeout(() => pad.classList.remove('pressed'), 110);
    }
  }
  gameCommand(command);
});

keyById('key-hero').innerHTML = artHero();
updateSound();
showHome();
void platform.start();

initGameShell();
finishGameSplash();
