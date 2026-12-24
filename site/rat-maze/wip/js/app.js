import { PLATFORM_CONFIG } from './platform-config.js';
import {createGameAdController} from './ads.js';
import {createPlatformRuntime} from './platform.js';
import {AttributionService} from './attribution.js';
import {PlaytestLog} from './telemetry.js';
import { settingsControlIcon, createGameHaptics, initGameShell, createRewardedSkip, addGameThemeSetting, addGamePlayServiceSettings, createPlayServicesSync, renderCampaignPicker, bindCampaignPicker, campaignUnlocked, finishGameSplash, readGameSave, writeGameSave } from './game-shell.js';
import { MAZE_LEVELS } from './campaign.js';
import { WORLDS } from './maze-generator.js';
import { createMarble, isMarblePinned, MAX_HEALTH, MAZE_STEP, stepMaze } from './maze-engine.js';
import { paintMaze } from './maze-view.js';
import { arrowPadVector, connectControllerGyro, connectPhoneTilt, detectGamepadInfo, isMobileDevice, pointTilt, readGamepadActions, readGamepadTilt, tiltVector } from './maze-input.js';
import { loadProgress, saveProgress } from './storage.js';
import { createMazeAudio } from './maze-audio.js';

const byId = id => document.getElementById(id);
const progressKey = 'bluhook-rat-maze-v1';
const mazeAttemptKey = progressKey + '-checkpoint';
const progress = loadProgress(undefined, progressKey);
const mazeUnlocked = () => campaignUnlocked(MAZE_LEVELS.length, progress);
const mazeAudio = createMazeAudio();
mazeAudio.setEnabled(progress.sound);
const soundReady = mazeAudio.unlock;
const board = byId('maze-input');
const arrowsPad = byId('maze-arrows');
const arrowButtons = new Map(
  Array.from(arrowsPad.querySelectorAll('.maze-arrow')).map(btn => [btn.dataset.dir, btn]),
);
const modal = byId('maze-modal');
const health = byId('maze-health');
const keysHud = byId('maze-keys');
const mobileDevice = isMobileDevice();
health.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S2 15 2 8.8C2 3.4 8.4 2 12 7c3.6-5 10-3.6 10 1.8C22 15 12 21 12 21Z"/></svg>'.repeat(MAX_HEALTH);
const neutralTilt = {x: 0, y: 0};
const keys = new Set();
const arrowPointers = new Map();
const mazeLog = new PlaytestLog(undefined, PLATFORM_CONFIG.attribution.storagePrefix + '-playtest-v1');
const mazeAttribution = new AttributionService(PLATFORM_CONFIG.attribution);
const mazePlatform = createPlatformRuntime({
  config: PLATFORM_CONFIG,
  attribution: mazeAttribution,
  onAudioSuspend: () => mazeAudio.setEnabled(false),
  onAudioResume: () => mazeAudio.setEnabled(progress.sound && !mazeAds.busy && !mazePlatform.adapter?.isAudioMuted?.())
});
const gameHaptics = createGameHaptics(mazePlatform.adapter, progress, () => saveProgress(progress, undefined, progressKey));
const mazeAds = createGameAdController(mazePlatform, {attribution: mazeAttribution, onEvent: (type, detail) => mazeLog.record(type, detail),
  onPause: () => { clearInput(); mazeAudio.setEnabled(false); syncBoardFinish(); },
  onResume: () => { mazeAudio.setEnabled(progress.sound && !mazePlatform.adapter?.isAudioMuted?.()); syncBoardFinish(); }});
const mazePlayServices = createPlayServicesSync(mazePlatform, {
  ads: mazeAds,
  cloudKey: progressKey,
  readLocal: () => progress,
  applyMerged: merged => {
    Object.assign(progress.completed, merged.completed ?? {});
    progress.level = Math.max(progress.level, merged.level ?? 1);
    if (Number.isInteger(merged.rewardedThrough)) progress.rewardedThrough = Math.max(progress.rewardedThrough ?? 1, merged.rewardedThrough);
    saveProgress(progress, undefined, progressKey);
  }
});
const keyDirections = {ArrowLeft: [-1,0], a: [-1,0], ArrowRight: [1,0], d: [1,0], ArrowUp: [0,-1], w: [0,-1], ArrowDown: [0,1], s: [0,1]};
let levelIndex = Math.min(progress.level, mazeUnlocked()) - 1;
let level, marble, scene;
let mazeStarted = false;
let mazeAttempt = 0;
let mazeAttemptId = '';
const mazeContext = () => ({level: levelIndex + 1, attempt: mazeAttemptId, visible: !document.hidden});
const mazeSkip = createRewardedSkip({key: progressKey+'-skip-streak', ads: mazeAds, total: MAZE_LEVELS.length,
  onSkip(number) {
    progress.rewardedThrough = Math.max(mazeUnlocked(), number + 1);
    saveProgress(progress, undefined, progressKey);
    mazePlatform.analytics.trackDesign('Campaign:LevelSkipped', number);
    mazeLog.record('level_skipped', {level: number});
    play(number);
  }});
let atHome = true;
let pointerId;
let heldTilt = neutralTilt;
let arrowMove = neutralTilt;
let shownTilt = neutralTilt;
let keyThrottle = 0;
let lastKeyDir = neutralTilt;
let motionControl;
let connecting = false;
let motionNotice = '';
let gamepadInfo = detectGamepadInfo();
let prevPadActions = {confirm: false, cancel: false, recenter: false, restart: false};
const cue = byId('maze-cue');
const recenterPrompt = byId('maze-recenter');
const arrowsKey = `${progressKey}-arrows`;
let cueTimer;
let exitContact = false;
let pinnedFor = 0;
let lastRecenter = -Infinity;
let arrowsEnabled = true;
try { arrowsEnabled = localStorage.getItem(arrowsKey) !== 'off'; } catch {}
let remainder = 0;
let previousFrame;

function difficultyBadge(element, difficulty) {
  element.hidden = !['Hard', 'Very Hard', 'Extreme'].includes(difficulty);
  element.textContent = element.hidden ? '' : difficulty.toUpperCase();
  if (!element.hidden) element.dataset.difficulty = difficulty.toLowerCase().replace(' ', '-');
}

function showCue(text = '', duration = 5500) {
  clearTimeout(cueTimer);
  cue.textContent = text;
  cue.hidden = !text;
  if (text) {
    cueTimer = setTimeout(() => showCue(), duration);
  }
}

function checkExitCue() {
  const {exit, checkpoint} = level.maze;
  const nearExit = !marble.falling && Math.hypot(marble.x - exit.x, marble.y - exit.y) < .44;
  if (nearExit && !exitContact) {
    const tasks = [];
    if (marble.takenKeys.some(taken => !taken)) tasks.push('the remaining keys');
    if (checkpoint && !marble.stamped) tasks.push('the yellow checkpoint');
    if (tasks.length) showCue(`Collect ${tasks.join(' and ')} first.`);
  }
  exitContact = nearExit;
}

function updateObjectives() {
  health.hidden = !level.maze.armored;
  health.setAttribute('aria-label', `${marble.health} of ${MAX_HEALTH} hearts`);
  Array.from(health.children).forEach((heart, index) => heart.classList.toggle('lost', index >= marble.health));

  const totalKeys = level.maze.keys.length;
  const takenKeys = marble.takenKeys.filter(Boolean).length;
  keysHud.hidden = totalKeys === 0;
  if (totalKeys > 0) {
    keysHud.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="8" cy="12" r="4.5"/><path d="M12.5 12H21v3h-2.5v2H16v-2h-3.5Z"/></svg><span>${takenKeys}/${totalKeys}</span>`;
    keysHud.classList.toggle('ready', takenKeys === totalKeys);
    keysHud.setAttribute('aria-label', `${takenKeys} of ${totalKeys} keys collected`);
  }

  const totalObj = (level.maze.checkpoint ? 1 : 0) + totalKeys;
  const doneObj = (marble.stamped ? 1 : 0) + takenKeys;
  const pct = totalObj > 0 ? Math.round((doneObj / totalObj) * 75) : 0;
  if (!marble.won) byId('level-pill').style.setProperty('--progress', `${pct}%`);
}

function showTilt(tilt, elapsed = 0) {
  const blend = elapsed > 0 ? 1 - Math.exp(-elapsed * 6.5) : 1;
  const x = Math.abs(tilt.x - shownTilt.x) < .002 ? tilt.x : shownTilt.x + (tilt.x - shownTilt.x) * blend;
  const y = Math.abs(tilt.y - shownTilt.y) < .002 ? tilt.y : shownTilt.y + (tilt.y - shownTilt.y) * blend;
  if (x === shownTilt.x && y === shownTilt.y) return;
  const playPanel = byId('maze-play');
  playPanel.style.setProperty('--pitch', `${(y * -5.2).toFixed(3)}deg`);
  playPanel.style.setProperty('--roll', `${(x * 5.2).toFixed(3)}deg`);
  shownTilt = {x, y};
}

function setArrowHighlight(vec) {
  arrowButtons.get('left')?.classList.toggle('active', vec.x < -0.25);
  arrowButtons.get('right')?.classList.toggle('active', vec.x > 0.25);
  arrowButtons.get('up')?.classList.toggle('active', vec.y < -0.25);
  arrowButtons.get('down')?.classList.toggle('active', vec.y > 0.25);
}

function refreshArrowMove() {
  if (!arrowPointers.size) {
    arrowMove = neutralTilt;
    setArrowHighlight(neutralTilt);
    return;
  }
  let x = 0, y = 0;
  for (const vec of arrowPointers.values()) {
    x += vec.x;
    y += vec.y;
  }
  arrowMove = tiltVector(x, y, 0);
  setArrowHighlight(arrowMove);
}

function clearInput() {
  if (pointerId !== undefined && board.hasPointerCapture(pointerId)) board.releasePointerCapture(pointerId);
  for (const id of arrowPointers.keys()) {
    if (arrowsPad.hasPointerCapture(id)) arrowsPad.releasePointerCapture(id);
  }
  arrowPointers.clear();
  refreshArrowMove();
  releaseBoardDrag();
  keys.clear();
  keyThrottle = 0;
  lastKeyDir = neutralTilt;
  remainder = 0;
  pinnedFor = 0;
  recenterPrompt.hidden = true;
  showTilt(neutralTilt);
}

function releaseBoardDrag() {
  pointerId = undefined;
  heldTilt = neutralTilt;
}

function updateArrows() {
  const visible = mobileDevice && arrowsEnabled && !atHome && !motionControl;
  arrowsPad.hidden = !visible;
  byId('game').classList.toggle('has-arrows', visible);
  if (!visible) {
    arrowPointers.clear();
    refreshArrowMove();
  }
}

function loadMaze(index, {restore = false} = {}) {
  mazeStarted = false;
  levelIndex = index;
  level = MAZE_LEVELS[index];
  marble = createMarble(level.maze);
  const saved = restore ? readGameSave(mazeAttemptKey) : null;
  if (level.maze.checkpoint && saved?.level === index && saved.map === level.maze.rows.join('/') &&
      Number.isInteger(saved.health) && saved.health > 0 && saved.health <= MAX_HEALTH) {
    const checkpointKeys = marble.checkpointKeys.map((_, idx) => saved.keys?.[idx] === true);
    Object.assign(marble, level.maze.checkpoint, {stamped: true, health: saved.health,
      gateOpen: saved.gate === true, checkpointGate: saved.gate === true, checkpointKeys,
      takenKeys: [...checkpointKeys], takenHearts: marble.takenHearts.map((_, idx) => saved.hearts?.[idx] === true)});
  } else writeGameSave(mazeAttemptKey, null);
  exitContact = false;
  byId('maze-play').classList.remove('cat-shake');
  clearInput();
  const panel = byId('maze-play');
  panel.classList.toggle('tutorial-lane', index === 0);
  panel.style.setProperty('--cols', level.maze.width);
  panel.style.setProperty('--rows', level.maze.height);
  scene = paintMaze(byId('maze'), level.maze);
  scene.draw(marble, neutralTilt);
  byId('level-number').textContent = `LEVEL ${String(index + 1).padStart(2, '0')}`;
  byId('difficulty').textContent = level.difficulty;
  byId('level-pill').dataset.difficulty = level.difficulty.toLowerCase().replace(' ', '-');
  difficultyBadge(byId('play-tier'), level.difficulty);
  showCue();
  updateObjectives();
  progress.level = index + 1;
  saveProgress(progress, undefined, progressKey);
  syncBoardFinish();
}

function syncBoardFinish() {
  const finish = byId('board-finish');
  if (!finish) return;
  const ready = Boolean(marble?.won && !atHome && !modal.open && !mazeAds.busy);
  finish.hidden = !ready;
  if (ready) {
    byId('board-finish-action').textContent = MAZE_LEVELS[levelIndex + 1] ? 'Next Level →' : 'Explore Levels';
  }
}

function setHome(home) {
  atHome = home;
  clearInput();
  byId('game').classList.toggle('home-mode', home);
  byId('game-topbar').inert = home;
  byId('home-screen').hidden = !home;
  byId('maze-stage').hidden = home;
  updateArrows();
  syncBoardFinish();
  (home ? byId('home-play') : board).focus({preventScroll: true});
  if (!home) {
    if (levelIndex === 0 && motionControl) showCue(mobileDevice ? 'Tilt your phone to guide the rat to the cheese.' : 'Tilt your controller to guide the rat to the cheese.', 9500);
    else if (level.cue) {
      const text = (levelIndex === 0 && mobileDevice)
        ? 'Use the arrows below or drag on the board to reach the cheese.'
        : level.cue;
      showCue(text, 9500);
    }
  }
}

function openView(name) {
  clearInput();
  byId('modal-content').replaceChildren(byId(`${name}-view`).content.cloneNode(true));
  modal.dataset.view = name;
  modal.classList.toggle('modal-wide', name === 'levels');
  byId('close-modal').hidden = name === 'win' || name === 'loss';
  if (name === 'help') {
    byId('help-controls').textContent = mobileDevice
      ? 'Use the arrow buttons below or hold and drag on the board. You can also enable Phone Tilt below Play.'
      : 'Hold and drag on the board, use arrow keys or WASD, or connect a controller (stick, D-pad, or Enable Controller Gyro).';
  }
  if (!modal.open) modal.showModal();
  const card = modal.querySelector('.modal-card');
  if (card) card.scrollTop = 0;
  syncBoardFinish();
  (name === 'win' ? byId('next-level') : byId('close-modal')).focus({preventScroll: true});
}

function updateSettings() {
  updateArrows();
  for (const button of [byId('sound'), byId('home-sound')]) {
    button.setAttribute('aria-pressed', String(progress.sound));
    button.querySelector('use').setAttribute('href', progress.sound ? '#i-sound-hud' : '#i-muted');
  }
  const homeTilt = byId('home-tilt');
  homeTilt.disabled = connecting;
  homeTilt.setAttribute('aria-pressed', String(Boolean(motionControl)));
  homeTilt.querySelector('use').setAttribute('href', mobileDevice ? '#i-phone' : '#i-controller');
  homeTilt.querySelector('span').textContent = mobileDevice
    ? (motionControl ? 'Phone Tilt On' : 'Enable Phone Tilt')
    : (motionControl ? 'Controller Gyro On' : 'Enable Controller Gyro');

  const homeNotice = byId('home-motion-note');
  const padHint = gamepadInfo.connected && !motionControl
    ? (gamepadInfo.isXbox
      ? 'Xbox controller ready — steer with Left Stick or D-Pad (standard Xbox pads have no built-in gyro).'
      : 'Controller ready — use stick, D-pad, or Enable Controller Gyro.')
    : '';
  const homeHint = motionNotice || (!mobileDevice ? padHint : '');
  homeNotice.textContent = homeHint;
  homeNotice.hidden = !homeHint;

  if (modal.dataset.view !== 'settings' || !modal.open) return;
  byId('sound-switch').setAttribute('aria-checked', String(progress.sound));
  if (!byId('tilt-switch')) return;
  byId('arrows-setting').hidden = !mobileDevice;
  byId('arrows-switch').setAttribute('aria-checked', String(arrowsEnabled));
  byId('tilt-switch').setAttribute('aria-checked', String(Boolean(motionControl)));
  byId('tilt-switch').disabled = connecting;
  byId('tilt-label').querySelector('use').setAttribute('href', mobileDevice ? '#i-phone' : '#i-controller');
  byId('tilt-label-text').textContent = mobileDevice ? 'Phone tilt' : 'Controller gyro';
  byId('center-tilt').textContent = mobileDevice ? 'Recenter Tilt' : 'Recenter Gyro';
  byId('center-tilt').hidden = !motionControl;

  const defaultNote = mobileDevice
    ? (motionControl ? 'Hold your phone comfortably and recenter any time.' : 'Hold your phone comfortably before enabling tilt.')
    : (motionControl
      ? `${motionControl.name || 'Controller'} gyro active. Hold comfortably and recenter any time.`
      : gamepadInfo.connected
        ? (gamepadInfo.isXbox
          ? 'Xbox controller connected — steer with Left Stick or D-Pad. Standard Xbox pads lack gyro hardware; 3rd-party gyro pads work in Switch/PS mode or Gyro-to-Right-Stick.'
          : 'Controller connected — stick & D-pad work now, or enable DualSense / Switch Pro gyro.')
        : 'Connect a DualSense, DualShock 4, or Switch Pro for gyro tilt. Analog sticks, Xbox pads, and D-pad work automatically.');
  byId('motion-note').textContent = motionNotice || defaultNote;
}

function toggleSound() {
  progress.sound = !progress.sound;
  mazeAudio.setEnabled(progress.sound && !mazePlatform.adapter?.isAudioMuted?.());
  soundReady();
  updateSettings();
  saveProgress(progress, undefined, progressKey);
}

async function toggleMotion() {
  if (connecting) return;
  motionNotice = '';
  if (motionControl) {
    clearInput();
    motionControl.stop();
    motionControl = undefined;
  } else {
    soundReady();
    connecting = true;
    motionNotice = mobileDevice ? 'Waiting for motion access…' : 'Select a DualSense, DualShock 4, or Switch Pro controller…';
    updateSettings();
    try {
      motionControl = mobileDevice
        ? await connectPhoneTilt()
        : await connectControllerGyro(() => {
            motionControl = undefined;
            clearInput();
            motionNotice = 'Controller disconnected.';
            updateSettings();
          });
      motionNotice = '';
    } catch (error) {
      motionNotice = error.name === 'Error'
        ? error.message
        : (mobileDevice ? 'Motion access is off. You can still play with touch.' : 'Controller gyro unavailable. Analog sticks, D-pad, mouse, and keys still work.');
    } finally {
      connecting = false;
    }
  }
  updateSettings();
}

function recenterMotion() {
  if (!motionControl) return;
  motionControl.center();
  lastRecenter = performance.now();
  clearInput();
  motionNotice = mobileDevice ? 'Tilt centered.' : 'Gyro centered.';
  updateSettings();
}

function showSettings() {
  motionNotice = '';
  openView('settings');
  byId('sound-label').innerHTML = settingsControlIcon('sound') + '<span>Sound</span>';
  if (atHome) {
    const toggles = modal.querySelector('.settings-toggles');
    for (const node of [...toggles.children].slice(1)) node.remove();
    addGameThemeSetting(toggles);
    const helpBtn = byId('settings-help');
    const stack = document.createElement('div');
    stack.className = 'modal-stack';
    stack.append(helpBtn);
    modal.querySelector('.settings-actions').replaceWith(stack);
    byId('sound-switch').onclick = toggleSound;
    helpBtn.onclick = () => openView('help');
    updateSettings();
    return;
  }
  gameHaptics.addSetting(modal.querySelector('.settings-toggles'));
  addGameThemeSetting(modal.querySelector('.settings-toggles'));
  addGamePlayServiceSettings(modal.querySelector('.modal-stack'), mazePlatform);
  byId('sound-switch').onclick = toggleSound;
  byId('arrows-switch').onclick = () => {
    arrowsEnabled = !arrowsEnabled;
    try { localStorage.setItem(arrowsKey, arrowsEnabled ? 'on' : 'off'); } catch {}
    updateSettings();
  };
  byId('tilt-switch').onclick = toggleMotion;
  byId('center-tilt').onclick = recenterMotion;
  byId('settings-levels').onclick = () => showLevels();
  byId('settings-home').hidden = atHome;
  byId('settings-restart').hidden = atHome;
  byId('settings-home').onclick = () => { modal.close(); setHome(true); };
  byId('settings-restart').onclick = () => play(levelIndex);
  byId('settings-help').onclick = () => openView('help');
  updateSettings();
}

function showLevels(page, focusPage = false) {
  openView('levels');
  const content = byId('modal-content');
  content.innerHTML = renderCampaignPicker({page, total: MAZE_LEVELS.length, unlocked: mazeUnlocked(), current: levelIndex + 1, level(number) {
    const done = Boolean(progress.completed[number]);
    const world = WORLDS[Math.floor((number - 1) / 50)];
    return {difficulty: MAZE_LEVELS[number - 1].difficulty, completed: done, group: 'World '+world.id+', '+world.name,
      detail: done ? ', completed' : '', result: done ? '<span class="tile-check" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="m5 12 4 4 10-9"/></svg></span>' : ''};
  }});
  bindCampaignPicker(content, number => play(number - 1), target => showLevels(target, true), focusPage);
}

function startMazeAttempt() {
  if (mazeStarted) return;
  mazeStarted = true;
  mazeAttemptId = Date.now().toString(36)+'-'+(++mazeAttempt);
  mazePlatform.adapter.levelStart(levelIndex + 1);
  mazeLog.record('level_start', {level: levelIndex + 1});
  mazePlatform.analytics.trackProgression('Start', levelIndex + 1);
}

function play(index) {
  if (index < 0 || index + 1 > mazeUnlocked()) return;
  modal.close();
  soundReady();
  loadMaze(index);
  setHome(false);
  startMazeAttempt();
}

async function advanceMazeLevel(button) {
  if (mazeAds.busy || !marble?.won || atHome) return;
  if (!MAZE_LEVELS[levelIndex + 1]) { showLevels(); return; }
  if (button) button.disabled = true;
  const context = mazeContext();
  await mazeAds.betweenLevels({...context, transition:'level_complete'});
  if (button?.isConnected) button.disabled = false;
  if (context.attempt === mazeAttemptId && marble.won && !atHome) play(context.level);
}

function showWin() {
  writeGameSave(mazeAttemptKey, null);
  const next = MAZE_LEVELS[levelIndex + 1];
  mazeSkip.clear(levelIndex + 1);
  mazeAds.noteWin(levelIndex + 1);
  mazePlatform.adapter.levelComplete(levelIndex + 1);
  mazeLog.record('level_complete', {level: levelIndex + 1, health: marble.health});
  mazePlatform.analytics.trackProgression('Complete', levelIndex + 1, {score: marble.health});
  progress.completed[levelIndex + 1] = 1;
  progress.level = next ? levelIndex + 2 : levelIndex + 1;
  saveProgress(progress, undefined, progressKey);
  mazePlayServices.onLevelWin({level: levelIndex + 1, score: marble.health, completedCount: Object.keys(progress.completed).length, reviewKey: 'bluhook-rat-maze-review-v1'});
  byId('level-pill').style.setProperty('--progress', '100%');
  openView('win');
  byId('win-caption').textContent = `Level ${String(levelIndex + 1).padStart(2, '0')} cleared`;
  byId('next-label').textContent = next ? 'Next Level' : 'Explore Levels';
  difficultyBadge(byId('next-tier'), next?.difficulty);
  byId('win-levels').onclick = () => showLevels();
  byId('next-level').onclick = event => advanceMazeLevel(event.currentTarget);
  byId('win-retry').onclick = () => play(levelIndex);
  byId('win-home').onclick = () => {
    modal.close();
    loadMaze(next ? levelIndex + 1 : levelIndex);
    setHome(true);
  };
}

function mazeLost() {
  writeGameSave(mazeAttemptKey, null);
  const context = mazeContext();
  mazePlatform.adapter.levelFail(context.level);
  mazeLog.record('level_fail', {level: context.level});
  mazePlatform.analytics.trackProgression('Fail', context.level);
  mazeSkip.fail(context);
  mazeStarted = false;
  if (!mazeSkip.available(context)) { startMazeAttempt(); return; }
  openView('loss');
  byId('maze-retry').onclick = () => play(levelIndex);
  mazeSkip.attach(modal.querySelector('.modal-stack'), context);
}

function active() { return !mazeAds.busy && !atHome && !modal.open && !document.hidden && !marble.won; }

function currentTilt(padTilt, elapsed = 0) {
  if (arrowPointers.size) {
    keyThrottle = 0;
    return arrowMove;
  }
  if (pointerId !== undefined) {
    keyThrottle = 0;
    return heldTilt;
  }
  if (keys.size) {
    let x = 0, y = 0;
    for (const key of keys) {
      x += keyDirections[key][0];
      y += keyDirections[key][1];
    }
    const dir = tiltVector(x, y);
    if (!keyThrottle) {
      // Immediate gentle nudge off the line, then smooth racing-game gas-pedal ramp
      keyThrottle = .32;
    } else if (dir.x * lastKeyDir.x + dir.y * lastKeyDir.y < -.2) {
      // Hard opposite reversal drops throttle cleanly before accelerating back up
      keyThrottle = .32;
    } else {
      keyThrottle = Math.min(1, keyThrottle + elapsed * .85);
    }
    lastKeyDir = dir;
    const eased = .28 + .72 * (keyThrottle * keyThrottle * (3 - 2 * keyThrottle));
    return {x: dir.x * eased, y: dir.y * eased};
  }
  keyThrottle = Math.max(0, keyThrottle - elapsed * 3.5);
  lastKeyDir = neutralTilt;
  if (padTilt.x || padTilt.y) return padTilt;
  return motionControl?.read() ?? neutralTilt;
}

function pollGamepadEvents() {
  const nextPadInfo = detectGamepadInfo();
  if (nextPadInfo.connected !== gamepadInfo.connected || nextPadInfo.isXbox !== gamepadInfo.isXbox) {
    gamepadInfo = nextPadInfo;
    updateSettings();
  }
  const padActions = readGamepadActions();
  if (!prevPadActions.confirm && padActions.confirm) {
    if (atHome && !modal.open) {
      soundReady();
      setHome(false);
    } else if (modal.open && modal.dataset.view === 'win') {
      byId('next-level')?.click();
    }
  }
  if (!prevPadActions.cancel && padActions.cancel) {
    if (modal.open && !['win', 'loss'].includes(modal.dataset.view)) modal.close();
  }
  if (!prevPadActions.recenter && padActions.recenter && motionControl) {
    recenterMotion();
  }
  if (!prevPadActions.restart && padActions.restart && active()) {
    play(levelIndex);
  }
  prevPadActions = padActions;
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(.05, (now - (previousFrame ?? now)) / 1000);
  previousFrame = now;
  if (!mazeAds.busy) pollGamepadEvents();
  if (!active()) return;
  const padTilt = readGamepadTilt();
  const tilt = currentTilt(padTilt, elapsed);
  showTilt(tilt, elapsed);
  const usingMotion = motionControl && !arrowPointers.size && pointerId === undefined && !keys.size && !padTilt.x && !padTilt.y;
  const pinned = usingMotion && now - lastRecenter >= 8000 && isMarblePinned(level.maze, marble, tilt);
  pinnedFor = pinned ? Math.min(2.5, pinnedFor + elapsed) : Math.max(0, pinnedFor - 5 * elapsed);
  if (pinnedFor >= 2.5 && cue.hidden) {
    recenterPrompt.hidden = false;
  } else if (!pinnedFor || !usingMotion || !cue.hidden) recenterPrompt.hidden = true;
  const tile = level.maze.rows[Math.floor(marble.y)]?.[Math.floor(marble.x)] ?? '.';
  const onConveyor = '><^v'.includes(tile);
  if (!level.maze.hasDynamic && !marble.falling && !marble.invulnerable && !marble.portalCooldown && !onConveyor && !tilt.x && !tilt.y && Math.abs(marble.vx) + Math.abs(marble.vy) < .006) {
    marble.clock += elapsed;
    scene.draw(marble, tilt);
    return;
  }

  remainder += elapsed;
  while (remainder >= MAZE_STEP) {
    remainder -= MAZE_STEP;
    const exhausted = marble.health === 0 && marble.falling > 0;
    const event = stepMaze(level.maze, marble, tilt, mazeAudio.play);
    if (event === 'respawn') {
      byId('maze-play').classList.remove('cat-shake');
      clearInput();
      updateObjectives();
      exitContact = false;
      if (exhausted) mazeLost();
      break;
    }
    if ((event === 'fall' || event === 'crash') && marble.catCatch) {
      const panel = byId('maze-play');
      panel.classList.remove('cat-shake');
      void panel.offsetWidth;
      panel.classList.add('cat-shake');
    }
    if (event === 'damage' || event === 'heal' || event === 'crash' || event === 'key' || event === 'checkpoint') updateObjectives();
    if (['damage', 'crash', 'fall', 'win'].includes(event)) void gameHaptics.pulse('medium');
    else if (event === 'key' || event === 'heal' || event === 'checkpoint') void gameHaptics.pulse();
    if (marble.stamped && marble.health && ["checkpoint", "damage", "heal", "crash"].includes(event)) {
      writeGameSave(mazeAttemptKey, {level: levelIndex, map: level.maze.rows.join('/'), health: marble.health,
        gate: marble.checkpointGate, keys: marble.checkpointKeys, hearts: marble.takenHearts});
    }
    if (!((event === 'fall' || event === 'crash') && marble.catCatch)) {
      mazeAudio.play(event === 'crash' && marble.health === 0 ? 'lastHeart' : event);
    }
    if (event === 'win') {
      showWin();
      break;
    }
  }
  scene.draw(marble, tilt);
  if (!marble.won) checkExitCue();
}

function steerBoard(event) {
  heldTilt = pointTilt(event.clientX, event.clientY, board.getBoundingClientRect());
}

board.addEventListener('pointerdown', event => {
  if (!active() || pointerId !== undefined || event.button !== 0) return;
  soundReady();
  pointerId = event.pointerId;
  board.setPointerCapture(pointerId);
  board.focus({preventScroll: true});
  steerBoard(event);
});
board.addEventListener('pointermove', event => {
  if (event.pointerId === pointerId) steerBoard(event);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  board.addEventListener(type, event => {
    if (event.pointerId === pointerId) releaseBoardDrag();
  });
}

function updateArrowPointer(event) {
  const rect = arrowsPad.getBoundingClientRect();
  arrowPointers.set(event.pointerId, arrowPadVector(event.clientX, event.clientY, rect));
  refreshArrowMove();
}

arrowsPad.addEventListener('pointerdown', event => {
  if (!active() || event.button !== 0) return;
  event.preventDefault();
  soundReady();
  arrowsPad.setPointerCapture(event.pointerId);
  updateArrowPointer(event);
});
arrowsPad.addEventListener('pointermove', event => {
  if (!arrowPointers.has(event.pointerId)) return;
  event.preventDefault();
  updateArrowPointer(event);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  arrowsPad.addEventListener(type, event => {
    if (!arrowPointers.delete(event.pointerId)) return;
    refreshArrowMove();
  });
}
arrowsPad.addEventListener('contextmenu', event => event.preventDefault());

board.addEventListener('keydown', event => {
  const key = event.key.length === 1 ? event.key.toLowerCase() : event.key;
  if (!active() || !Object.hasOwn(keyDirections, key)) return;
  event.preventDefault();
  soundReady();
  keys.add(key);
});
board.addEventListener('blur', () => keys.clear());
window.addEventListener('keyup', event => keys.delete(event.key.length === 1 ? event.key.toLowerCase() : event.key));
window.addEventListener('blur', clearInput);
window.addEventListener('gamepadconnected', () => {
  gamepadInfo = detectGamepadInfo();
  updateSettings();
});
window.addEventListener('gamepaddisconnected', () => {
  gamepadInfo = detectGamepadInfo();
  updateSettings();
});
document.addEventListener('visibilitychange', clearInput);
window.addEventListener('resize', clearInput);
recenterPrompt.onclick = () => {
  recenterMotion();
  board.focus({preventScroll: true});
  showCue('Tilt centered.', 2600);
};
byId('board-finish-action').onclick = event => advanceMazeLevel(event.currentTarget);
modal.addEventListener('cancel', event => {
  if (mazeAds.busy || ['win', 'loss'].includes(modal.dataset.view)) event.preventDefault();
});
modal.addEventListener('close', () => {
  if (atHome || modal.open) return;
  syncBoardFinish();
  if (!marble.won) board.focus({preventScroll: true});
});
for (const id of ['sound', 'home-sound']) byId(id).onclick = toggleSound;
for (const id of ['settings', 'home-settings']) byId(id).onclick = showSettings;
for (const id of ['level-pill', 'home-levels']) byId(id).onclick = () => showLevels();
byId('home-play').onclick = () => { soundReady(); setHome(false); startMazeAttempt(); };
byId('home-tilt').onclick = toggleMotion;

const homeMaze = MAZE_LEVELS[499].maze;
paintMaze(byId('home-maze'), homeMaze).draw(createMarble(homeMaze), {x: 1, y: 0});
loadMaze(levelIndex, {restore: true});
updateSettings();
requestAnimationFrame(frame);

initGameShell();
finishGameSplash();

void mazePlatform.start();
