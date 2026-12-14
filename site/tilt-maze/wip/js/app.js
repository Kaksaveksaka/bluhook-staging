import { MAZE_LEVELS } from './campaign.js';
import { WORLDS } from './maze-generator.js';
import { createMarble, isMarblePinned, MAX_HEALTH, MAZE_STEP, stepMaze } from './maze-engine.js';
import { paintMaze } from './maze-view.js';
import { connectControllerGyro, connectPhoneTilt, detectGamepadInfo, isMobileDevice, pointTilt, readGamepadActions, readGamepadTilt, tiltVector } from './maze-input.js';
import { loadProgress, saveProgress } from './storage.js';

const byId = id => document.getElementById(id);
const progressKey = 'bluhook-tilt-maze-v1';
const progress = loadProgress(undefined, progressKey);
const board = byId('maze-input');
const joystick = byId('maze-joystick');
const modal = byId('maze-modal');
const health = byId('maze-health');
const keysHud = byId('maze-keys');
const mobileDevice = isMobileDevice();
health.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S2 15 2 8.8C2 3.4 8.4 2 12 7c3.6-5 10-3.6 10 1.8C22 15 12 21 12 21Z"/></svg>'.repeat(MAX_HEALTH);
const neutralTilt = {x: 0, y: 0};
const keys = new Set();
const keyDirections = {ArrowLeft: [-1,0], a: [-1,0], ArrowRight: [1,0], d: [1,0], ArrowUp: [0,-1], w: [0,-1], ArrowDown: [0,1], s: [0,1]};
let levelIndex = Math.min(progress.level, MAZE_LEVELS.length) - 1;
let level, marble, scene;
let atHome = true;
let pointerId;
let pointerSurface;
let heldTilt = neutralTilt;
let shownTilt = neutralTilt;
let motionControl;
let connecting = false;
let motionNotice = '';
let gamepadInfo = detectGamepadInfo();
let prevPadActions = {confirm: false, cancel: false, recenter: false, restart: false};
const cue = byId('maze-cue');
const rotateTip = byId('maze-rotate-tip');
const recenterPrompt = byId('maze-recenter');
const portrait = matchMedia('(orientation: portrait)');
const landscapeTipKey = `${progressKey}-landscape-tip`;
let cueTimer;
let rotateTimer;
let exitContact = false;
let pinnedFor = 0;
let lastRecenter = -Infinity;
let sawLandscapeTip = false;
try { sawLandscapeTip = localStorage.getItem(landscapeTipKey) === '1'; } catch {}
let audio;
let remainder = 0;
let previousFrame;

function soundReady() {
  if (!progress.sound) return;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return;
  audio ??= new AudioCtx();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function cueSound(event) {
  if (!progress.sound || audio?.state !== 'running') return;
  const notes = {
    checkpoint: [520, 740], switch: [455, 690], damage: [205], heal: [587, 784],
    key: [660, 880, 1046], bumper: [340, 560], portal: [420, 630, 840],
    crack: [190, 150], crash: [260, 125], fall: [250, 145], win: [520, 660, 875],
  }[event];
  if (!notes) return;
  notes.forEach((frequency, index) => {
    const time = audio.currentTime + index * .075;
    const tone = audio.createOscillator();
    const gain = audio.createGain();
    tone.frequency.value = frequency;
    tone.type = 'sine';
    gain.gain.setValueAtTime(.001, time);
    gain.gain.exponentialRampToValueAtTime(.09, time + .014);
    gain.gain.exponentialRampToValueAtTime(.001, time + .16);
    tone.connect(gain).connect(audio.destination);
    tone.start(time);
    tone.stop(time + .17);
  });
}

function difficultyBadge(element, difficulty) {
  element.hidden = !['Hard', 'Very Hard', 'Extreme'].includes(difficulty);
  element.textContent = element.hidden ? '' : difficulty.toUpperCase();
  if (!element.hidden) element.dataset.difficulty = difficulty.toLowerCase().replace(' ', '-');
}

function showCue(text = '', duration = 3000) {
  clearTimeout(cueTimer);
  cue.textContent = text;
  cue.hidden = !text;
  if (text) {
    dismissRotateTip();
    cueTimer = setTimeout(() => showCue(), duration);
  }
}

function dismissRotateTip() {
  clearTimeout(rotateTimer);
  rotateTip.hidden = true;
}

function suggestLandscape() {
  if (atHome || sawLandscapeTip || !mobileDevice || !portrait.matches || levelIndex < 5 || !cue.hidden || level.maze.width / level.maze.height < 1.4) return;
  sawLandscapeTip = true;
  try { localStorage.setItem(landscapeTipKey, '1'); } catch {}
  rotateTip.hidden = false;
  rotateTimer = setTimeout(dismissRotateTip, 6500);
}

function checkExitCue() {
  const {exit, checkpoint} = level.maze;
  const nearExit = !marble.falling && Math.hypot(marble.x - exit.x, marble.y - exit.y) < .44;
  if (nearExit && !exitContact) {
    const tasks = [];
    if (marble.takenKeys.some(taken => !taken)) tasks.push('the remaining crystal keys');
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
    keysHud.textContent = `◆ ${takenKeys}/${totalKeys}`;
    keysHud.classList.toggle('ready', takenKeys === totalKeys);
    keysHud.setAttribute('aria-label', `${takenKeys} of ${totalKeys} crystal keys collected`);
  }

  const totalObj = (level.maze.checkpoint ? 1 : 0) + totalKeys;
  const doneObj = (marble.stamped ? 1 : 0) + takenKeys;
  const pct = totalObj > 0 ? Math.round((doneObj / totalObj) * 75) : 0;
  if (!marble.won) byId('level-pill').style.setProperty('--progress', `${pct}%`);
}

function showTilt(tilt) {
  if (tilt.x === shownTilt.x && tilt.y === shownTilt.y) return;
  board.style.setProperty('--pitch', `${tilt.y * -7}deg`);
  board.style.setProperty('--roll', `${tilt.x * 7}deg`);
  shownTilt = tilt;
}

function clearInput() {
  if (pointerId !== undefined && pointerSurface.hasPointerCapture(pointerId)) pointerSurface.releasePointerCapture(pointerId);
  releaseSteering();
  keys.clear();
  remainder = 0;
  pinnedFor = 0;
  recenterPrompt.hidden = true;
  showTilt(neutralTilt);
}

function releaseSteering() {
  pointerId = undefined;
  pointerSurface = undefined;
  heldTilt = neutralTilt;
  joystick.style.removeProperty('--stick-x');
  joystick.style.removeProperty('--stick-y');
}

function updateJoystick() {
  const visible = mobileDevice && !atHome && !motionControl;
  joystick.hidden = !visible;
  byId('game').classList.toggle('has-joystick', visible);
}

function loadMaze(index) {
  levelIndex = index;
  level = MAZE_LEVELS[index];
  marble = createMarble(level.maze);
  exitContact = false;
  dismissRotateTip();
  clearInput();
  const panel = byId('maze-play');
  panel.classList.toggle('tutorial-lane', index === 0);
  panel.style.setProperty('--cols', level.maze.width);
  panel.style.setProperty('--rows', level.maze.height);
  scene = paintMaze(byId('maze'), level.maze);
  scene.draw(marble);
  byId('level-number').textContent = `LEVEL ${String(index + 1).padStart(2, '0')}`;
  byId('difficulty').textContent = level.difficulty;
  byId('level-pill').dataset.difficulty = level.difficulty.toLowerCase().replace(' ', '-');
  difficultyBadge(byId('play-tier'), level.difficulty);
  showCue();
  updateObjectives();
  progress.level = index + 1;
  saveProgress(progress, undefined, progressKey);
}

function setHome(home) {
  atHome = home;
  clearInput();
  byId('game').classList.toggle('home-mode', home);
  byId('game-topbar').inert = home;
  byId('home-screen').hidden = !home;
  byId('maze-stage').hidden = home;
  updateJoystick();
  (home ? byId('home-play') : board).focus({preventScroll: true});
  if (home) dismissRotateTip();
  else {
    if (levelIndex === 0 && motionControl) showCue(mobileDevice ? 'Tilt your phone toward the green exit.' : 'Tilt your controller toward the green exit.', 5200);
    else if (level.cue) showCue(level.cue, 5200);
    suggestLandscape();
  }
}

function openView(name) {
  clearInput();
  byId('modal-content').replaceChildren(byId(`${name}-view`).content.cloneNode(true));
  modal.dataset.view = name;
  modal.classList.toggle('modal-wide', name === 'levels');
  byId('close-modal').hidden = name === 'win';
  if (name === 'help') {
    byId('help-controls').textContent = mobileDevice
      ? 'Drag the joystick or hold and drag on the board. You can also enable Phone Tilt below Play.'
      : 'Hold and drag on the board, use arrow keys or WASD, or connect a controller (stick, D-pad, or Enable Controller Gyro).';
  }
  if (!modal.open) modal.showModal();
  (name === 'win' ? byId('next-level') : byId('close-modal')).focus({preventScroll: true});
}

function updateSettings() {
  updateJoystick();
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
  byId('sound-switch').onclick = toggleSound;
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

function renderWorldLevels(worldIdx) {
  const world = WORLDS[worldIdx];
  for (const tab of byId('world-tabs').children) {
    const active = Number(tab.dataset.world) === worldIdx;
    tab.classList.toggle('active', active);
    tab.setAttribute('aria-selected', String(active));
  }
  let completedCount = 0;
  const tiles = [];
  for (let number = world.start; number <= world.end; number++) {
    const index = number - 1;
    const {difficulty} = MAZE_LEVELS[index];
    const completed = Boolean(progress.completed[number]);
    if (completed) completedCount++;
    const tile = document.createElement('button');
    tile.type = 'button';
    tile.className = 'level-option';
    tile.classList.toggle('completed', completed);
    tile.classList.toggle('current', index === levelIndex);
    tile.setAttribute('aria-label', `Level ${number}, ${difficulty}${completed ? ', complete' : ''}`);
    if (index === levelIndex) tile.setAttribute('aria-current', 'true');
    tile.textContent = String(number).padStart(2, '0');
    if (completed) tile.insertAdjacentHTML('beforeend', '<svg class="maze-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-9"/></svg>');
    if (difficulty.includes('Hard') || difficulty === 'Extreme') {
      const label = document.createElement('small');
      label.className = 'challenge-tier';
      label.textContent = difficulty === 'Hard' ? 'Hard' : difficulty === 'Very Hard' ? 'V. Hard' : 'Extreme';
      tile.append(label);
    }
    tile.onclick = () => play(index);
    tiles.push(tile);
  }
  byId('world-title').textContent = `World ${world.id}: ${world.name}`;
  byId('world-progress').textContent = `${completedCount} / 50`;
  byId('level-list').replaceChildren(...tiles);
}

function showLevels(worldIdx = Math.floor(levelIndex / 50)) {
  openView('levels');
  const tabs = WORLDS.map((world, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.role = 'tab';
    btn.className = 'world-tab';
    btn.dataset.world = String(idx);
    btn.textContent = `W${world.id}`;
    btn.setAttribute('aria-label', `World ${world.id}: ${world.name}`);
    btn.onclick = () => renderWorldLevels(idx);
    return btn;
  });
  byId('world-tabs').replaceChildren(...tabs);
  renderWorldLevels(worldIdx);
}

function play(index) {
  modal.close();
  soundReady();
  loadMaze(index);
  setHome(false);
}

function showWin() {
  const next = MAZE_LEVELS[levelIndex + 1];
  progress.completed[levelIndex + 1] = 1;
  progress.level = next ? levelIndex + 2 : levelIndex + 1;
  saveProgress(progress, undefined, progressKey);
  byId('level-pill').style.setProperty('--progress', '100%');
  openView('win');
  byId('next-label').textContent = next ? 'Next Level' : 'Explore Levels';
  difficultyBadge(byId('next-tier'), next?.difficulty);
  byId('next-level').onclick = () => next ? play(levelIndex + 1) : showLevels();
  byId('win-retry').onclick = () => play(levelIndex);
  byId('win-home').onclick = () => {
    modal.close();
    loadMaze(next ? levelIndex + 1 : levelIndex);
    setHome(true);
  };
}

function active() { return !atHome && !modal.open && !document.hidden && !marble.won; }

function currentTilt(padTilt) {
  if (pointerId !== undefined) return heldTilt;
  if (keys.size) {
    let x = 0, y = 0;
    for (const key of keys) {
      x += keyDirections[key][0];
      y += keyDirections[key][1];
    }
    return tiltVector(x, y);
  }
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
    if (modal.open && modal.dataset.view !== 'win') modal.close();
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
  pollGamepadEvents();
  if (!active()) return;
  const padTilt = readGamepadTilt();
  const tilt = currentTilt(padTilt);
  showTilt(tilt);
  const usingMotion = motionControl && pointerId === undefined && !keys.size && !padTilt.x && !padTilt.y;
  const pinned = usingMotion && now - lastRecenter >= 8000 && isMarblePinned(level.maze, marble, tilt);
  pinnedFor = pinned ? Math.min(2.5, pinnedFor + elapsed) : Math.max(0, pinnedFor - 5 * elapsed);
  if (pinnedFor >= 2.5 && cue.hidden) {
    dismissRotateTip();
    recenterPrompt.hidden = false;
  } else if (!pinnedFor || !usingMotion || !cue.hidden) recenterPrompt.hidden = true;
  const tile = level.maze.rows[Math.floor(marble.y)]?.[Math.floor(marble.x)] ?? '.';
  const onConveyor = '><^v'.includes(tile);
  if (!level.maze.hasDynamic && !marble.falling && !marble.invulnerable && !marble.portalCooldown && !onConveyor && !tilt.x && !tilt.y && Math.abs(marble.vx) + Math.abs(marble.vy) < .006) return;

  remainder += elapsed;
  while (remainder >= MAZE_STEP) {
    remainder -= MAZE_STEP;
    const event = stepMaze(level.maze, marble, tilt);
    if (event === 'respawn') {
      clearInput();
      updateObjectives();
      exitContact = false;
      break;
    }
    if (event === 'damage' || event === 'heal' || event === 'crash' || event === 'key' || event === 'checkpoint') updateObjectives();
    cueSound(event);
    if (event === 'win') {
      showWin();
      break;
    }
  }
  scene.draw(marble);
  if (!marble.won) checkExitCue();
}

function steerPointer(event) {
  heldTilt = pointTilt(event.clientX, event.clientY, pointerSurface.getBoundingClientRect());
  if (pointerSurface === joystick) {
    joystick.style.setProperty('--stick-x', heldTilt.x);
    joystick.style.setProperty('--stick-y', heldTilt.y);
  }
}

function startSteering(event) {
  if (!active() || pointerId !== undefined || event.button !== 0) return;
  soundReady();
  pointerId = event.pointerId;
  pointerSurface = event.currentTarget;
  pointerSurface.setPointerCapture(pointerId);
  board.focus({preventScroll: true});
  steerPointer(event);
}

for (const surface of [board, joystick]) {
  surface.addEventListener('pointerdown', startSteering);
  surface.addEventListener('pointermove', event => {
    if (event.pointerId === pointerId) steerPointer(event);
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
    surface.addEventListener(type, event => {
      if (event.pointerId === pointerId) releaseSteering();
    });
  }
}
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
portrait.addEventListener('change', () => {
  clearInput();
  dismissRotateTip();
});
rotateTip.onclick = dismissRotateTip;
recenterPrompt.onclick = () => {
  recenterMotion();
  board.focus({preventScroll: true});
  showCue('Tilt centered.', 1400);
};
modal.addEventListener('cancel', event => { if (modal.dataset.view === 'win') event.preventDefault(); });
modal.addEventListener('close', () => {
  if (atHome || modal.open) return;
  if (marble.won) showWin();
  else board.focus({preventScroll: true});
});
for (const id of ['sound', 'home-sound']) byId(id).onclick = toggleSound;
for (const id of ['settings', 'home-settings']) byId(id).onclick = showSettings;
for (const id of ['level-pill', 'home-levels']) byId(id).onclick = () => showLevels();
byId('home-play').onclick = () => { soundReady(); setHome(false); };
byId('home-tilt').onclick = toggleMotion;

const homeMaze = MAZE_LEVELS[499].maze;
paintMaze(byId('home-maze'), homeMaze).draw(createMarble(homeMaze));
loadMaze(levelIndex);
updateSettings();
requestAnimationFrame(frame);
