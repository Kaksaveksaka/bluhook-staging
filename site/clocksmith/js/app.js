import { gameHapticsSupported, settingsControlIcon, initGameShell, createRewardedHints, addGameThemeSetting, addGamePlayServiceSettings, createPlayServicesSync, renderCampaignPicker, bindCampaignPicker, campaignUnlocked, finishGameSplash, readGameSave, writeGameSave } from './game-shell.js';
import { PLATFORM_CONFIG } from './platform-config.js';
import { createGameAdController } from './ads.js';
import { createPlatformRuntime } from './platform.js';
import { AttributionService } from './attribution.js';
import { PlaytestLog } from './telemetry.js';
import { loadProgress, saveProgress } from './storage.js';
import { CLOCK_LEVELS } from './campaign.js';
import { GearRound, placementProblem, solveClock } from './gear-engine.js';
import { ClockArt, clockIcon, clockPaceWarning, trayArt } from './clock-art.js';
import { ClockAudio } from './clock-audio.js';
import { ClockCamera } from './clock-camera.js';

const clockFind = id => document.getElementById(id);
const clockLayout = clockFind('clock-game');
const clockDialog = clockFind('clock-dialog');
const clockBoard = clockFind('clock-mechanism');
const clockStage = clockFind('clock-stage');
const clockTray = clockFind('clock-tray');
const clockFeedback = clockFind('clock-feedback');
const clockAudio = new ClockAudio();
const clockReduced = matchMedia('(prefers-reduced-motion: reduce)');
const clockPrefix = PLATFORM_CONFIG.attribution.storagePrefix;
const clockStorage = clockPrefix + '-progress-v1';
const clockProgress = loadProgress(undefined, clockStorage);
const clockLog = new PlaytestLog(undefined, clockPrefix + '-playtest-v1');
const clockUnlocked = () => campaignUnlocked(CLOCK_LEVELS.length, clockProgress);
const clockResumeLevel = () => Math.min(clockUnlocked(), clockProgress.level);

const clockAttemptKey = clockStorage + '-attempt';
let clockRound = null;
let clockSolution;
let clockHintActive = false;
let clockArt = null;
let clockSelected = null;
let clockDrag = null;
let clockWin = null;
let clockFrameId = 0;
let clockTickAt = null;
let clockMessageTimer = 0;
let clockFeedbackTimer = 0;
let clockFailed = 0;
let clockMoves = 0;
let clockStartedAt = 0;
let clockAttempt = 0;
let clockSuspended = false;
const clockView = new ClockCamera(clockBoard,
  () => Boolean(clockRound && !clockRound.locked && !clockDialog.open && clockBoard.hasAttribute('data-zoomable')),
  cancelClockDrag);

const clockAttribution = new AttributionService(PLATFORM_CONFIG.attribution);
const clockPlatform = createPlatformRuntime({
  attribution: clockAttribution,
  config: PLATFORM_CONFIG,
  onAudioSuspend: pauseClock,
  onAudioResume: resumeClock,
  onBackButton: clockBack
});
const clockAds = createGameAdController(clockPlatform, {attribution: clockAttribution, onPause: () => { clockLayout.inert = true; cancelClockDrag(); pauseClock(); syncClockFinish(); },
  onResume: () => { clockLayout.inert = false; resumeClock(); syncClockFinish(); }, onEvent: clockRecord});
const clockPlayServices = createPlayServicesSync(clockPlatform, {
  ads: clockAds,
  cloudKey: clockStorage,
  readLocal: () => clockProgress,
  applyMerged: merged => {
    Object.assign(clockProgress.completed, merged.completed ?? {});
    clockProgress.level = Math.max(clockProgress.level, merged.level ?? 1);
    if (Number.isInteger(merged.hints)) clockHints.reset(merged.hints);
    clockStore();
  }
});

const clockHints = createRewardedHints(clockAds, clockFind('clock-hint'), () => ({
  level: clockRound.level.id, attempt: clockAttempt, custom: clockRound.level.id <= 2, visible: !document.hidden
}), {
  maxHints: 3,
  rewardGrant: 3,
  read: () => ({ hints: clockProgress.hints, hintHalf: clockProgress.hintHalf }),
  write: next => { clockProgress.hints = next.hints; clockProgress.hintHalf = next.hintHalf; clockStore(); },
  onEmpty: () => clockExplain('No hints left. Complete levels to earn more.', true, 2400)
});
const clockTierClass = label => label.toLowerCase().replace(' ', '-');
const clockLabel = number => String(number).padStart(2, '0');
const clockStore = () => saveProgress(clockProgress, undefined, clockStorage);

function clockRecord(event, detail = {}) {
  const level = clockRound?.level.id;
  clockLog.record(event, { level, attempt: clockAttempt, ...detail });
  clockPlatform.analytics.trackDesign('clocksmith:' + event + ':level_' + (level ?? 0));
}

function clockHaptic(style) {
  if (clockProgress.vibration && gameHapticsSupported()) {
    void Promise.resolve(clockPlatform.adapter.haptic?.(style)).then(handled => {
      if (!handled && clockProgress.vibration) navigator.vibrate?.(style === 'medium' ? 18 : 9);
    }).catch(() => {});
  }
}

function clockBadgeMarkup(level) {
  if (!level || !['Hard', 'Very Hard'].includes(level.difficulty)) return '';
  return `<span class="next-diff-badge" data-difficulty="${clockTierClass(level.difficulty)}">${clockIcon('flame')}${level.difficulty.toUpperCase()}</span>`;
}

function clockStarsMarkup(stars) {
  return `<span class="score-stars" role="img" aria-label="${stars} of 3 stars">${[1,2,3].map(i => clockIcon('star', i <= stars ? 'earned' : '')).join('')}</span>`;
}

function syncClockSound() {
  clockAudio.enabled = clockProgress.sound && !clockPlatform.adapter?.isAudioMuted?.();
  for (const id of ['game-sound', 'home-sound']) {
    const button = clockFind(id);
    button.setAttribute('aria-pressed', String(clockProgress.sound));
    button.querySelector('use').setAttribute('href', clockProgress.sound ? '#i-sound-hud' : '#i-muted');
  }
  clockFind('clock-sound-switch')?.setAttribute('aria-checked', String(clockProgress.sound));
}

function toggleClockSound() {
  clockProgress.sound = !clockProgress.sound;
  syncClockSound();
  if (clockAudio.enabled) clockAudio.warm();
  else clockAudio.suspend();
  clockStore();
}

function clockExplain(text = '', error = false, duration = 0) {
  clearTimeout(clockMessageTimer);
  clockFeedback.textContent = text;
  clockFeedback.toggleAttribute('data-error', error);
  if (duration) clockMessageTimer = setTimeout(() => {
    const pace = clockRound ? clockPaceWarning(clockRound.level, clockArt?.peek, clockArt?.speedLabels) : '';
    clockExplain(pace, Boolean(pace));
  }, duration);
}

const clockLessons = {
  1: 'Drag the gear onto the empty shaft.',
  2: 'Find the gear that meets both rims.',
  5: 'Split the drive to power both hands.',
  6: 'Choose the route that turns the hand with the arrow.',
  7: 'A belt carries the turn without reversing it.',
  8: 'Power the hand and keep the red gear still.',
  9: 'Repair both drives on this clock.',
  10: 'Both rims of a stacked gear turn together. Fit it where both rims mesh.',
  12: 'Follow the pulley belt to repair the second plate.',
  14: 'A crossed belt reverses the turn.',
  16: 'Use both rims of a stacked gear to drive the two hands.',
  18: 'The circular arrow marks a one-way clutch. It must turn with the arrow.',
  20: 'Mesh a gear inside the ring. Both gears turn in the same direction.',
  27: 'Pinch or scroll to zoom. Drag empty space to move.',
  42: 'Use the larger rim to mesh with the ring and the smaller rim to turn the hand.'
};

const clockFailures = {
  incompatible: 'Choose an empty or adjustable shaft.',
  collision: 'Too large. The rims collide.',
  gap: 'There’s a gap in the gear train.',
  missing: 'Fill the required empty shafts.',
  direction: 'A hand is turning the wrong way.',
  stop: 'Keep the red gear still. Try another route.',
  budget: 'Too many gears. Find a shorter route.',
  clutch: 'The one-way clutch is turning against its arrow.',
  jam: 'The gears jam. Try a different route.'
};

function redrawClock(seated = -1) {
  const level = clockRound.level;
  const result = clockRound.evaluate();
  const focus = document.activeElement?.dataset.peg ?? null;
  clockArt.render(clockRound.placement, result, clockSelected, seated);
  if (focus !== null && !clockRound.locked) clockBoard.querySelector('[data-peg="' + focus + '"]')?.focus({ preventScroll: true });
  const targets = result.outputs.filter(output => output.powered && output.matches).length;
  const budget = clockFind('clock-budget');
  const placed = clockRound.placement.filter(item => item !== null).length;
  budget.hidden = !level.gearLimit;
  budget.textContent = `Gears ${placed} / ${level.gearLimit}`;
  budget.toggleAttribute('data-error', !result.inBudget);
  clockFind('clock-levels').style.setProperty('--progress', (100 * targets / level.outputs.length) + '%');
  clockFind('clock-undo').disabled = clockRound.locked || clockRound.history.length === 0;
  clockFind('clock-reset').disabled = clockRound.locked || clockRound.history.length === 0;
  clockTray.inert = clockRound.locked;
  clockFind('clock-tools').inert = clockRound.locked;
  for (const button of clockTray.querySelectorAll('button')) {
    const item = Number(button.dataset.item);
    button.disabled = clockRound.placement.includes(item);
    button.setAttribute('aria-pressed', String(item === clockSelected));
  }
  showClockGuide();
  return result;
}

function fillClockTray(level) {
  clockTray.style.setProperty('--tray-count', String(level.tray.length));
  clockTray.toggleAttribute('data-single', level.tray.length === 1);
  clockTray.innerHTML = level.tray.map((type, item) =>
    `<button type="button" data-item="${item}" aria-label="${type.replaceAll('/', ' / ')} gear" aria-pressed="false">${trayArt(type)}<span>${type}</span></button>`).join('');
}

function saveClockAttempt() {
  writeGameSave(clockAttemptKey, clockRound.locked ? null : {
    puzzle: JSON.stringify(clockRound.level), placement: clockRound.placement,
    history: clockRound.history, moves: clockMoves, errors: clockFailed, hints: clockHints.remaining()
  });
}

function restoreClockAttempt() {
  const saved = readGameSave(clockAttemptKey);
  const {level} = clockRound;
  const valid = placement => Array.isArray(placement) && placement.length === level.shafts.length &&
    placement.every((item, index) => item === null ||
      (!level.shafts[index].fixed && Number.isInteger(item) && item >= 0 && item < level.tray.length)) &&
    placement.filter(item => item !== null).length === new Set(placement.filter(item => item !== null)).size;
  if (saved?.puzzle !== JSON.stringify(level) || !valid(saved.placement)) return;
  clockRound.placement = saved.placement;
  clockRound.history = Array.isArray(saved.history) ? saved.history.filter(valid) : [];
  clockMoves = Number.isSafeInteger(saved.moves) && saved.moves >= 0 ? saved.moves : 0;
  clockFailed = Number.isSafeInteger(saved.errors) && saved.errors >= 0 ? saved.errors : 0;
}

function showClockGuide() {
  for (const element of [...clockTray.querySelectorAll("[data-clock-guide]"), ...clockBoard.querySelectorAll("[data-clock-guide]")]) {
    element.removeAttribute('data-clock-guide');
  }
  if (clockRound.locked || (!clockHintActive && clockRound.level.id > 2)) return;
  const {level, placement, clock} = clockRound;
  clockSolution ??= solveClock(level, clock, {firstOnly: true}).solution;
  if (!clockSolution) return;
  const type = item => level.tray[item];
  const markShaft = shaft => clockBoard.querySelector('[data-peg="' + shaft + '"]')?.setAttribute('data-clock-guide', '');
  const wrong = placement.findIndex((item, shaft) => item !== null && type(item) !== type(clockSolution[shaft]));
  if (wrong >= 0) {
    markShaft(wrong);
    clockExplain('Remove the highlighted gear to clear the way.');
    return;
  }
  const shaft = clockSolution.findIndex((item, index) => item !== null && placement[index] === null);
  if (shaft < 0) return;
  const needed = type(clockSolution[shaft]);
  const item = level.tray.findIndex((gear, index) => gear === needed && !placement.includes(index));
  if (item < 0) return;
  clockTray.querySelector('[data-item="' + item + '"]')?.setAttribute('data-clock-guide', '');
  markShaft(shaft);
  clockExplain(type(clockSelected) === needed ? 'Tap the highlighted shaft to seat the gear.' : 'Drag the highlighted gear to the marked shaft, or tap each in order.');
}

function beginClock(levelNumber, {restore = false} = {}) {
  const level = CLOCK_LEVELS[levelNumber - 1];
  if (!level || levelNumber > clockUnlocked()) return;
  closeClockDialog();
  stopClockMotion();
  cancelClockDrag();
  clockRound = new GearRound(level);
  clockArt = new ClockArt(clockBoard, level);
  clockWin = null;
  clockSelected = null;
  clockFailed = clockMoves = 0;
  clockHints.reset();
  clockHintActive = false;
  clockSolution = null;
  if (restore) restoreClockAttempt();
  else writeGameSave(clockAttemptKey, null);
  clockStartedAt = performance.now();
  clockAttempt++;
  clockLayout.classList.remove('home-mode', 'clock-cinematic', 'clock-revealed');
  clockLayout.toggleAttribute('data-milestone', Boolean(level.milestone));
  clockFind('home-screen').hidden = true;
  clockFind('clock-header').hidden = clockFind('clock-play').hidden = false;
  clockFind('clock-header').inert = false;
  const large = level.scale === 'large' || level.shafts.length >= 14;
  clockView.configure(large);
  clockFind('clock-fit').hidden = !large;
  clockFind('clock-skip').hidden = true;
  clockStage.removeAttribute('data-jam');
  clockFind('level-number').textContent = 'LEVEL ' + clockLabel(level.id);
  clockFind('difficulty').textContent = level.difficulty;
  clockFind('clock-levels').dataset.difficulty = clockTierClass(level.difficulty);
  clockProgress.level = level.id;
  clockStore();
  fillClockTray(level);
  redrawClock();
  if (level.id > 2) clockExplain(clockLessons[level.id] ?? '');
  clockRecord('level_start', { difficulty: level.difficulty });
  clockPlatform.analytics.trackProgression('Start', level.id);
  clockPlatform.adapter.levelStart(level.id);
  syncClockMotion();
  syncClockFinish();
}

function syncClockFinish() {
  const finish = clockFind('board-finish');
  if (!finish) return;
  const ready = Boolean(clockWin?.phase === 'done' && clockRound && !clockDialog.open && !clockFind('clock-play').hidden && !clockAds.busy);
  finish.hidden = !ready;
  if (ready) {
    clockFind('board-finish-action').textContent = clockRound.level.id === CLOCK_LEVELS.length ? 'Explore Levels' : 'Next Level →';
  }
}

function leaveClock() {
  if (clockRound && !clockRound.locked) {
    clockRecord('level_exit', { afterFail: clockFailed > 0, elapsedMs: Math.round(performance.now() - clockStartedAt) });
  }
}

function homeClock() {
  leaveClock();
  closeClockDialog();
  stopClockMotion();
  cancelClockDrag();
  clockRound = clockArt = clockWin = null;
  clockLayout.classList.remove('clock-cinematic', 'clock-revealed');
  clockLayout.classList.add('home-mode');
  clockFind('clock-play').hidden = clockFind('clock-header').hidden = true;
  clockFind('home-screen').hidden = false;
  const next = CLOCK_LEVELS[clockResumeLevel() - 1];
  const label = next.id + ', ' + next.difficulty;
  clockFind('home-play').innerHTML = clockIcon('play') + '<span>Play</span>' + clockBadgeMarkup(next);
  clockFind('home-play').setAttribute('aria-label', 'Play level ' + label);
  syncClockMotion();
  syncClockFinish();
}

function chooseClockItem(item, source) {
  if (!clockRound || clockRound.locked) return;
  if (clockSelected === item) {
    const peg = clockRound.placement.indexOf(item);
    if (peg >= 0) {
      clockRound.remove(peg);
      clockRecord('gear_remove', { shaft: peg });
      clockAudio.cue('undo');
    }
    clockSelected = null;
    if (peg >= 0) return checkClockRepair(redrawClock());
  } else {
    clockSelected = item;
    clockAudio.cue('pickup');
    clockHaptic('subtle');
    clockRecord('gear_pickup', { size: clockRound.level.tray[item], source });
  }
  redrawClock();
}

function placeClockItem(peg, item) {
  if (!clockRound || clockRound.locked) return;
  const level = clockRound.level;
  clockSelected = null;
  if (clockRound.placement[peg] === item) {
    redrawClock();
    return;
  }
  const problem = clockRound.place(peg, item);
  if (problem) {
    clockFailed++;
    saveClockAttempt();
    clockAudio.cue(problem === 'collision' ? 'collision' : 'gap');
    clockHaptic('light');
    clockRecord('invalid_' + problem, { shaft: peg, size: level.tray[item] });
    redrawClock();
    const shaft = level.shafts[peg];
    const point = new DOMPoint(shaft.x, shaft.y).matrixTransform(clockArt.group.getScreenCTM());
    clockArt.preview(point.x, point.y, level.tray[item], peg, problem);
    clearTimeout(clockFeedbackTimer);
    clockFeedbackTimer = setTimeout(() => clockArt?.clearPreview(), 270);
    clockExplain(problem === 'gap' ? 'Too small. The rims leave a gap.' : clockFailures[problem], true, 1700);
    return;
  }
  clockAudio.cue('seat');
  clockHaptic('medium');
  clockRecord('gear_place', { shaft: peg, size: level.tray[item] });
  clockMoves++;
  checkClockRepair(redrawClock(peg));
}

function checkClockRepair(result) {
  if (!clockRound || clockRound.locked || clockDialog.open) return;
  if (!result.solved) {
    saveClockAttempt();
    const warning = ['direction','budget','stop','jam','clutch','pace'].includes(result.reason);
    if (warning) clockRecord('repair_blocked', { reason: result.reason });
    if (result.reason === 'pace') clockExplain(clockPaceWarning(clockRound.level, result, clockArt.speedLabels), true);
    else clockExplain(warning ? clockFailures[result.reason] : '', warning, warning ? 2200 : 0);
    clockStage.toggleAttribute('data-jam', result.reason === 'jam' || result.reason === 'clutch');
    if (!warning) showClockGuide();
    return;
  }
  const level = clockRound.level;
  clockRound.locked = true;
  saveClockAttempt();
  cancelClockDrag();
  clockView.fit();
  redrawClock();
  const stars = clockFailed === 0 ? 3 : clockFailed < 3 ? 2 : 1;
  clockProgress.completed[level.id] = Math.max(stars, clockProgress.completed[level.id] || 0);
  clockProgress.level = Math.min(level.id + 1, CLOCK_LEVELS.length);
  clockHints.onLevelComplete();
  clockStore();
  clockRecord('level_complete', { moves: clockMoves, errors: clockFailed, elapsedMs: Math.round(performance.now() - clockStartedAt), stars });
  clockAds.noteWin(level.id);
  clockPlatform.analytics.trackProgression('Complete', level.id, { score: stars });
  clockPlatform.adapter.levelComplete(level.id);
  clockPlayServices.onLevelWin({ level: level.id, score: stars, completedCount: Object.keys(clockProgress.completed).length, reviewKey: 'bluhook-clocksmith-review-v1' });
  clockWin = { elapsed: 0, stars, phase: 'drive', end: level.milestone ? 4.0 : 2.95 };
  clockLayout.classList.remove('clock-revealed');
  clockLayout.classList.add('clock-cinematic');
  clockFind('clock-header').inert = true;
  clockAudio.cue('run');
  clockHaptic('medium');
  clockFind('clock-skip').hidden = level.id < 4 || clockReduced.matches;
  if (clockReduced.matches) finishClockRepair();
  else syncClockMotion();
}

function finishClockRepair() {
  if (!clockWin || clockWin.phase === 'done') return;
  clockWin.phase = 'done';
  clockLayout.classList.add('clock-revealed');
  clockFind('clock-header').inert = false;
  clockFind('clock-skip').hidden = true;
  clockAudio.cue('alive');
  clockHaptic('light');
  showClockResult(clockWin.stars);
}

function skipClockRepair() {
  if (!clockWin || clockWin.phase === 'done' || clockRound.level.id < 4) return;
  clockRecord('cinematic_skip', { seconds: Number(clockWin.elapsed.toFixed(2)) });
  finishClockRepair();
}

function stopClockMotion() {
  cancelAnimationFrame(clockFrameId);
  clockFrameId = 0;
  clockTickAt = null;
}

function syncClockMotion() {
  stopClockMotion();
  if (clockSuspended || document.hidden || clockReduced.matches ||
      (clockDialog.open && clockDialog.dataset.view !== 'win')) return;
  clockFrameId = requestAnimationFrame(animateClock);
}

function animateClock(timestamp) {
  const dt = clockTickAt === null ? 0 : Math.min(.06, (timestamp - clockTickAt) / 1000);
  clockTickAt = timestamp;
  if (!clockArt || clockWin?.phase === 'done') {
    (clockArt ?? homeClockArt).tickDial(dt);
    clockFrameId = requestAnimationFrame(animateClock);
    return;
  }
  if (clockWin && clockWin.phase !== 'done') {
    clockWin.elapsed += dt;
    if (clockWin.phase === 'drive' && clockWin.elapsed >= 1.18) {
      clockWin.phase = 'face';
      clockLayout.classList.add('clock-revealed');
      clockAudio.cue(clockRound.level.milestone ? 'bell' : 'tick');
    }
    if (clockWin.elapsed >= clockWin.end) {
      finishClockRepair();
      return;
    }
  }
  if (clockWin?.phase === 'face') clockArt.tickDial(dt);
  else clockArt.spin(dt, clockWin ? 1.9 : .48);
  clockFrameId = requestAnimationFrame(animateClock);
}

function pauseClock() {
  clockSuspended = true;
  clockAudio.enabled = false;
  stopClockMotion();
  clockAudio.suspend();
}

function resumeClock() {
  clockSuspended = false;
  clockAudio.enabled = clockProgress.sound && !clockPlatform.adapter?.isAudioMuted?.();
  if (clockAudio.enabled) clockAudio.warm();
  syncClockMotion();
}

function openClockDialog(view, content) {
  clockDialog.dataset.view = view;
  clockDialog.classList.toggle('modal-wide', view === 'levels');
  clockFind('clock-close').hidden = view === 'win';
  const card = clockFind('clock-dialog-content');
  card.innerHTML = content;
  if (!clockDialog.open) clockDialog.showModal();
  card.scrollTop = 0;
  syncClockMotion();
  syncClockFinish();
}

function closeClockDialog() {
  if (clockDialog.open) clockDialog.close();
  syncClockFinish();
}

function showClockLevels(page, focusPage = false) {
  const current = clockRound?.level.id ?? clockResumeLevel();
  openClockDialog('levels', renderCampaignPicker({page, total: CLOCK_LEVELS.length, unlocked: clockUnlocked(), current, titleId: 'clock-dialog-title', level(number) {
    const stars = clockProgress.completed[number];
    return {difficulty: CLOCK_LEVELS[number - 1].difficulty, completed: Boolean(stars),
      detail: stars ? ', '+stars+' of 3 stars' : '', result: stars ? clockStarsMarkup(stars) : ''};
  }}));
  bindCampaignPicker(clockDialog, number => { leaveClock(); beginClock(number); }, target => showClockLevels(target, true), focusPage);
}

async function advanceClockLevel(button) {
  if (clockAds.busy || !clockRound || clockWin?.phase !== 'done') return;
  const number = clockRound.level.id;
  if (number === CLOCK_LEVELS.length) { showClockLevels(); return; }
  if (button) button.disabled = true;
  await clockAds.betweenLevels({ level: number, transition: 'level_complete', visible: !document.hidden });
  if (button?.isConnected) button.disabled = false;
  if (clockRound?.level.id === number && clockRound.locked) beginClock(number + 1);
}

function showClockResult(stars) {
  const number = clockRound.level.id;
  const last = number === CLOCK_LEVELS.length;
  openClockDialog('win', `<div class="modal-center"><h2 id="clock-dialog-title" class="modal-heading win">LEVEL<br>COMPLETE!</h2>
    ${clockStarsMarkup(stars)}<p class="modal-caption">Level ${clockLabel(number)} · ${clockMoves} ${clockMoves === 1 ? 'move' : 'moves'}</p>
    <div class="modal-stack"><button class="modal-green" id="clock-advance" type="button" autofocus>${clockIcon('arrow')}
      <span>${last ? 'Explore Levels' : 'Next Level'}</span>${clockBadgeMarkup(CLOCK_LEVELS[number])}</button>
      <button id="clock-win-levels" class="modal-btn" type="button">${clockIcon('grid', 'grid-icon')}<span>Levels</span></button>
      <div class="modal-btn-row">
        <button id="clock-replay" class="modal-btn" type="button">${clockIcon('restart')}<span>Replay</span></button>
        <button id="clock-win-home" class="modal-btn" type="button">${clockIcon('home')}<span>Home</span></button>
      </div></div></div>`);
  clockFind('clock-advance').onclick = event => advanceClockLevel(event.currentTarget);
  clockFind('clock-win-levels').onclick = () => { if (!clockAds.busy) showClockLevels(); };
  clockFind('clock-replay').onclick = () => { if (!clockAds.busy) beginClock(number); };
  clockFind('clock-win-home').onclick = () => { if (!clockAds.busy) homeClock(); };
}

function showClockHowToPlay() {
  openClockDialog('guide', `<h2 id="clock-dialog-title" class="modal-heading">How to Play</h2>
    <ol class="clock-guide"><li>Drag gears to the shafts, or tap a gear and then a shaft.</li>
    <li>Connect the green drive to every marked output. The rims should touch.</li>
    <li>Two gears meshing on the outside turn in opposite directions. A gear meshing inside a ring turns with the ring.</li>
    <li>Use the dotted shafts to choose a route within the gear limit.</li>
    <li>Keep gears with a stop square still. A one-way clutch has a circular arrow and must turn in that direction.</li>
    <li>Straight belts keep the same direction. Crossed belts reverse it. A smaller pulley turns faster.</li>
    <li>On speed puzzles, O marks the drive. Read the speed rule below each lettered wheel.</li>
    <li>A stacked gear has a smaller rim above its larger rim. Either rim can mesh, and both turn together.</li>
    <li>On large clocks, pinch or scroll to zoom, drag empty space to move, and tap Fit for the full clock.</li></ol>`);
}

function showClockSettings() {
  const onHome = clockLayout.classList.contains('home-mode');
  if (onHome) {
    openClockDialog('settings', `<h2 class="modal-heading" id="clock-dialog-title">Settings</h2><div class="settings-toggles">
        <div class="setting-row"><span class="setting-label">${settingsControlIcon('sound')}Sound</span>
        <button class="switch" id="clock-sound-switch" type="button" role="switch" aria-label="Sound" aria-checked="${clockProgress.sound}"></button></div>
      </div><div class="modal-stack">
        <button class="modal-btn" id="clock-how" type="button">${clockIcon('help')}How to Play</button>
      </div>`);
    clockFind('clock-sound-switch').onclick = toggleClockSound;
    addGameThemeSetting(clockDialog.querySelector('.settings-toggles'));
    clockFind('clock-how').onclick = showClockHowToPlay;
    return;
  }
  openClockDialog('settings', `<h2 class="modal-heading" id="clock-dialog-title">Settings</h2><div class="settings-toggles">
      <div class="setting-row"><span class="setting-label">${settingsControlIcon('sound')}Sound</span>
      <button class="switch" id="clock-sound-switch" type="button" role="switch" aria-label="Sound" aria-checked="${clockProgress.sound}"></button></div>
      <div class="setting-row" ${gameHapticsSupported() ? '' : 'hidden'}><span class="setting-label">${settingsControlIcon('vibration')}Vibration</span>
      <button class="switch" id="clock-vibration-switch" type="button" role="switch" aria-label="Vibration" aria-checked="${clockProgress.vibration}"></button></div>
    </div><div class="modal-stack">
      <button class="modal-btn" id="clock-how" type="button">${clockIcon('help')}How to Play</button>
      <div class="modal-btn-row"><button class="modal-btn" id="clock-settings-levels" type="button">${clockIcon('grid')}Levels</button>
      <button class="modal-btn" id="clock-settings-home" type="button">${clockIcon('home')}Home</button></div>
    </div>`);
  clockFind('clock-sound-switch').onclick = toggleClockSound;
  addGameThemeSetting(clockDialog.querySelector('.settings-toggles'));
  addGamePlayServiceSettings(clockDialog.querySelector('.modal-stack'), clockPlatform, { onStatus: msg => { closeClockDialog(); clockExplain(msg, false, 2800); } });
  clockFind('clock-vibration-switch').onclick = event => {
    clockProgress.vibration = !clockProgress.vibration;
    event.currentTarget.setAttribute('aria-checked', String(clockProgress.vibration));
    clockStore();
    clockHaptic('subtle');
  };
  clockFind('clock-settings-levels').onclick = () => showClockLevels();
  clockFind('clock-settings-home').onclick = homeClock;
  clockFind('clock-how').onclick = showClockHowToPlay;
}

function clockBack() {
  if (clockDialog.open) {
    if (clockDialog.dataset.view !== 'win') closeClockDialog();
    else homeClock();
    return true;
  }
  if (!clockRound) return false;
  if (clockWin) skipClockRepair();
  else showClockSettings();
  return true;
}

function cancelClockDrag() {
  if (clockDrag && clockLayout.hasPointerCapture(clockDrag.pointer)) {
    clockLayout.releasePointerCapture(clockDrag.pointer);
  }
  clockDrag = null;
  clearTimeout(clockFeedbackTimer);
  clockArt?.clearPreview();
}

clockLayout.addEventListener('pointerdown', event => {
  if (!clockRound || clockRound.locked || clockDialog.open || clockDrag || clockView.pinching || (event.pointerType === 'mouse' && event.button !== 0)) return;
  const trayButton = event.target.closest('[data-item]:not(:disabled)');
  const peg = event.target.closest('[data-peg]');
  const item = trayButton ? Number(trayButton.dataset.item) : peg ? clockRound.placement[Number(peg.dataset.peg)] : null;
  if (item == null) return;
  clockAudio.warm();
  clockDrag = { pointer: event.pointerId, item, x: event.clientX, y: event.clientY, moved: false };
});

clockLayout.addEventListener('pointermove', event => {
  const drag = clockDrag;
  if (!drag || drag.pointer !== event.pointerId) return;
  if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 6) return;
  const type = clockRound.level.tray[drag.item];
  if (!drag.moved) {
    drag.moved = true;
    clockLayout.setPointerCapture(event.pointerId);
    clockRecord('gear_pickup', { size: type, source: 'drag' });
    clockAudio.cue('pickup');
    clockHaptic('subtle');
  }
  const target = clockArt.nearest(event.clientX, event.clientY, type);
  const problem = target === null ? null : placementProblem(clockRound.clock, clockRound.placement, target, drag.item);
  clockArt.preview(event.clientX, event.clientY, type, target, problem);
});

function dropClockGear(event) {
  if (!clockDrag || clockDrag.pointer !== event.pointerId) return;
  const { item, moved } = clockDrag;
  cancelClockDrag();
  if (!moved || !clockRound || clockRound.locked) return;
  const tray = clockTray.getBoundingClientRect();
  if (event.clientY >= tray.top && event.clientY <= tray.bottom && event.clientX >= tray.left && event.clientX <= tray.right) {
    const peg = clockRound.placement.indexOf(item);
    if (peg >= 0 && clockRound.remove(peg)) {
      clockSelected = null;
      clockRecord('gear_remove', { shaft: peg });
      clockAudio.cue('undo');
      clockMoves++;
      checkClockRepair(redrawClock());
    }
    return;
  }
  const target = clockArt.nearest(event.clientX, event.clientY, clockRound.level.tray[item]);
  if (target !== null) placeClockItem(target, item);
}
window.addEventListener('pointerup', dropClockGear);
window.addEventListener('pointercancel', event => {
  if (clockDrag?.pointer === event.pointerId) cancelClockDrag();
});

function tapClockPeg(peg) {
  if (!clockRound || clockRound.locked) return;
  clockAudio.warm();
  const occupant = clockRound.placement[peg];
  if (clockSelected !== null && clockSelected !== occupant) placeClockItem(peg, clockSelected);
  else if (occupant !== null) chooseClockItem(occupant, 'shaft');
}
clockBoard.addEventListener('click', event => {
  const target = event.target.closest('[data-peg]');
  if (target) tapClockPeg(Number(target.dataset.peg));
  else if (clockWin) skipClockRepair();
});
clockBoard.addEventListener('keydown', event => {
  const target = event.target.closest('[data-peg]');
  if (!target || !['Enter', ' '].includes(event.key)) return;
  event.preventDefault();
  tapClockPeg(Number(target.dataset.peg));
});
clockTray.addEventListener('click', event => {
  const button = event.target.closest('[data-item]:not(:disabled)');
  if (button) chooseClockItem(Number(button.dataset.item), 'tray');
});

function bindClockControl(id, action) {
  const button = clockFind(id);
  let touchedAt = -Infinity;
  button.addEventListener('pointerup', event => {
    if (event.pointerType !== 'touch' || button.disabled || clockDrag) return;
    if (document.elementFromPoint(event.clientX, event.clientY)?.closest('button') !== button) return;
    touchedAt = performance.now();
    action();
  });
  button.onclick = event => {
    if (event.detail && performance.now() - touchedAt < 400) return;
    action();
  };
}

clockFind('clock-header').inert = false;
clockFind('home-play').onclick = () => { clockAudio.warm(); beginClock(clockResumeLevel(), {restore: true}); };
clockFind('home-levels').onclick = clockFind('clock-levels').onclick = () => showClockLevels();
clockFind('home-settings').onclick = clockFind('clock-settings').onclick = showClockSettings;
clockFind('game-sound').onclick = clockFind('home-sound').onclick = toggleClockSound;
bindClockControl('clock-skip', skipClockRepair);
bindClockControl('clock-hint', () => {
  if (clockHintActive) {
    showClockGuide();
    return;
  }
  void clockHints.use(() => {
    clockHintActive = true;
    showClockGuide();
    clockRecord('hint_used');
    return true;
  }, saveClockAttempt);
});
bindClockControl('clock-fit', () => clockView.fit());
bindClockControl('clock-undo', () => {
  if (clockRound?.undo()) {
    clockSelected = null;
    clockRecord('undo');
    clockAudio.cue('undo');
    clockExplain();
    clockMoves++;
    checkClockRepair(redrawClock());
  }
});
bindClockControl('clock-reset', () => {
  if (!clockRound || clockRound.locked) return;
  clockRound.reset();
  clockMoves = clockFailed = 0;
  clockHints.reset();
  saveClockAttempt();
  clockStage.removeAttribute('data-jam');
  clockSelected = null;
  clockRecord('reset');
  clockExplain();
  redrawClock();
});
clockFind('board-finish-action').onclick = event => advanceClockLevel(event.currentTarget);
clockDialog.addEventListener('cancel', event => {
  if (clockDialog.dataset.view === 'win') event.preventDefault();
});
clockDialog.addEventListener('close', () => {
  if (!clockRound?.locked || clockWin?.phase === 'done') clockFind('clock-header').inert = false;
  syncClockMotion();
  syncClockFinish();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) pauseClock();
  else resumeClock();
});
window.addEventListener('pagehide', leaveClock);
clockReduced.addEventListener('change', () => {
  if (clockReduced.matches && clockWin) finishClockRepair();
  syncClockMotion();
});

const featured = new GearRound(CLOCK_LEVELS[0]);
featured.place(1, 0);
const homeClockArt = new ClockArt(clockFind('clock-home-art'), featured.level, false);
homeClockArt.render(featured.placement, featured.evaluate());
syncClockSound();
homeClock();
void clockPlatform.start().then(() => {
  if (clockPlatform.adapter.plugin) return;
  const app = globalThis.Capacitor?.Plugins?.App;
  app?.addListener?.('appStateChange', ({isActive}) => isActive ? resumeClock() : pauseClock());
  app?.addListener?.('backButton', () => { if (!clockBack()) app.exitApp?.(); });
});

initGameShell();
finishGameSplash();
