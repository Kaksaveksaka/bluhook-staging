import { MAZE_LEVELS } from './campaign.js';
import { createMarble, MAX_HEALTH, MAZE_STEP, stepMaze } from './maze-engine.js';
import { paintMaze } from './maze-view.js';
import { connectPhoneTilt, pointTilt, tiltVector } from './maze-input.js';
import { loadProgress, saveProgress } from './storage.js';

const byId = id => document.getElementById(id);
const progressKey = 'bluhook-tilt-maze-v1';
const progress = loadProgress(undefined, progressKey);
const board = byId('maze-input');
const modal = byId('maze-modal');
const health = byId('maze-health');
health.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21S2 15 2 8.8C2 3.4 8.4 2 12 7c3.6-5 10-3.6 10 1.8C22 15 12 21 12 21Z"/></svg>'.repeat(MAX_HEALTH);
const neutralTilt = {x: 0, y: 0};
const keys = new Set();
const keyDirections = {ArrowLeft: [-1,0], a: [-1,0], ArrowRight: [1,0], d: [1,0], ArrowUp: [0,-1], w: [0,-1], ArrowDown: [0,1], s: [0,1]};
let levelIndex = Math.min(progress.level, MAZE_LEVELS.length) - 1;
let level, marble, scene;
let atHome = true;
let pointerId;
let heldTilt = neutralTilt;
let shownTilt = neutralTilt;
let phone;
let connecting = false;
let motionNotice = '';
let started = false;
let audio;
let remainder = 0;
let previousFrame;

function soundReady() {
  if (!progress.sound) return;
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!Audio) return;
  audio ??= new Audio();
  if (audio.state === 'suspended') audio.resume().catch(() => {});
}

function cueSound(event) {
  if (!progress.sound || audio?.state !== 'running') return;
  const notes = {checkpoint: [520, 740], switch: [455, 690], damage: [205], crash: [260, 125], fall: [250, 145], win: [520, 660, 875]}[event];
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
  element.hidden = !['Hard', 'Very Hard'].includes(difficulty);
  element.textContent = element.hidden ? '' : difficulty.toUpperCase();
  if (!element.hidden) element.dataset.difficulty = difficulty.toLowerCase().replace(' ', '-');
}

function updateCue(event) {
  const checkpointNeeded = level.maze.checkpoint && !marble.stamped;
  const feedback = {damage: `${marble.health} ${marble.health === 1 ? 'heart' : 'hearts'} left`, crash: 'Marble reset', switch: 'Gate open'};
  byId('maze-cue').textContent = feedback[event] || (!started && level.cue ?
    (levelIndex === 0 && phone ? 'Tilt your phone toward the green exit.' : level.cue) :
    checkpointNeeded ? 'Roll over the yellow checkpoint to open the exit.' : '');
}

function updateHealth() {
  health.hidden = !level.maze.armored;
  health.setAttribute('aria-label', `${marble.health} of ${MAX_HEALTH} hearts`);
  Array.from(health.children).forEach((heart, index) => heart.classList.toggle('lost', index >= marble.health));
}

function showTilt(tilt) {
  if (tilt.x === shownTilt.x && tilt.y === shownTilt.y) return;
  board.style.setProperty('--pitch', `${tilt.y * -7}deg`);
  board.style.setProperty('--roll', `${tilt.x * 7}deg`);
  shownTilt = tilt;
}

function clearInput() {
  if (pointerId !== undefined && board.hasPointerCapture(pointerId)) board.releasePointerCapture(pointerId);
  pointerId = undefined;
  heldTilt = neutralTilt;
  keys.clear();
  remainder = 0;
  showTilt(neutralTilt);
}

function loadMaze(index) {
  levelIndex = index;
  level = MAZE_LEVELS[index];
  marble = createMarble(level.maze);
  started = false;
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
  byId('level-pill').style.setProperty('--progress', '0%');
  difficultyBadge(byId('play-tier'), level.difficulty);
  updateCue();
  updateHealth();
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
  (home ? byId('home-play') : board).focus({preventScroll: true});
}

function openView(name) {
  clearInput();
  byId('modal-content').replaceChildren(byId(`${name}-view`).content.cloneNode(true));
  modal.dataset.view = name;
  modal.classList.toggle('modal-wide', name === 'levels');
  byId('close-modal').hidden = name === 'win';
  if (!modal.open) modal.showModal();
  (name === 'win' ? byId('next-level') : byId('close-modal')).focus({preventScroll: true});
}

function updateSettings() {
  for (const button of [byId('sound'), byId('home-sound')]) {
    button.setAttribute('aria-pressed', String(progress.sound));
    button.querySelector('use').setAttribute('href', progress.sound ? '#i-sound-hud' : '#i-muted');
  }
  const homeTilt = byId('home-tilt');
  homeTilt.disabled = connecting;
  homeTilt.setAttribute('aria-pressed', String(Boolean(phone)));
  homeTilt.querySelector('span').textContent = phone ? 'Phone Tilt On' : 'Enable Phone Tilt';
  const homeNotice = byId('home-motion-note');
  homeNotice.textContent = motionNotice;
  homeNotice.hidden = !motionNotice;
  if (modal.dataset.view !== 'settings' || !modal.open) return;
  byId('sound-switch').setAttribute('aria-checked', String(progress.sound));
  byId('tilt-switch').setAttribute('aria-checked', String(Boolean(phone)));
  byId('tilt-switch').disabled = connecting;
  byId('center-tilt').hidden = !phone;
  byId('motion-note').textContent = motionNotice || (phone ? 'Hold your phone comfortably and recenter any time.' : 'Hold your phone comfortably before enabling tilt.');
}

function toggleSound() {
  progress.sound = !progress.sound;
  soundReady();
  updateSettings();
  saveProgress(progress, undefined, progressKey);
}

async function togglePhone() {
  if (connecting) return;
  motionNotice = '';
  if (phone) {
    phone.stop();
    phone = undefined;
  } else {
    soundReady();
    connecting = true;
    motionNotice = 'Waiting for motion access…';
    updateSettings();
    try {
      phone = await connectPhoneTilt();
      motionNotice = '';
    } catch (error) {
      motionNotice = error.name === 'Error' ? error.message : 'Motion access is off. You can still play with touch.';
    } finally {
      connecting = false;
    }
  }
  updateSettings();
  updateCue();
}

function showSettings() {
  motionNotice = '';
  openView('settings');
  byId('sound-switch').onclick = toggleSound;
  byId('tilt-switch').onclick = togglePhone;
  byId('center-tilt').onclick = () => {
    phone.center();
    motionNotice = 'Tilt centered.';
    updateSettings();
  };
  byId('settings-levels').onclick = showLevels;
  byId('settings-home').hidden = atHome;
  byId('settings-restart').hidden = atHome;
  byId('settings-home').onclick = () => { modal.close(); setHome(true); };
  byId('settings-restart').onclick = () => play(levelIndex);
  byId('settings-help').onclick = () => openView('help');
  updateSettings();
}

function showLevels() {
  openView('levels');
  const tiles = MAZE_LEVELS.map(({difficulty}, index) => {
    const tile = document.createElement('button');
    const number = index + 1;
    const completed = Boolean(progress.completed[number]);
    tile.type = 'button';
    tile.className = 'level-option';
    tile.classList.toggle('completed', completed);
    tile.classList.toggle('current', index === levelIndex);
    tile.setAttribute('aria-label', `Level ${number}, ${difficulty}${completed ? ', complete' : ''}`);
    if (index === levelIndex) tile.setAttribute('aria-current', 'true');
    tile.textContent = String(number).padStart(2, '0');
    if (completed) tile.insertAdjacentHTML('beforeend', '<svg class="maze-check" viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4 4 10-9"/></svg>');
    if (difficulty.includes('Hard')) {
      const label = document.createElement('small');
      label.className = 'challenge-tier';
      label.textContent = difficulty === 'Hard' ? 'Hard' : 'V. Hard';
      tile.append(label);
    }
    tile.onclick = () => play(index);
    return tile;
  });
  byId('level-list').replaceChildren(...tiles);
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

function currentTilt() {
  if (pointerId !== undefined) return heldTilt;
  if (!keys.size) return phone?.read() ?? neutralTilt;
  let x = 0, y = 0;
  for (const key of keys) {
    x += keyDirections[key][0];
    y += keyDirections[key][1];
  }
  return tiltVector(x, y);
}

function frame(now) {
  requestAnimationFrame(frame);
  const elapsed = Math.min(.05, (now - (previousFrame ?? now)) / 1000);
  previousFrame = now;
  if (!active()) return;
  const tilt = currentTilt();
  showTilt(tilt);
  if (!started && (tilt.x || tilt.y)) {
    started = true;
    updateCue();
  }
  const tile = level.maze.rows[Math.floor(marble.y)][Math.floor(marble.x)];
  const onConveyor = '><^v'.includes(tile);
  if (!marble.falling && !marble.invulnerable && !onConveyor && !tilt.x && !tilt.y && Math.abs(marble.vx) + Math.abs(marble.vy) < .006) return;

  remainder += elapsed;
  while (remainder >= MAZE_STEP) {
    remainder -= MAZE_STEP;
    const event = stepMaze(level.maze, marble, tilt);
    if (event === 'respawn') {
      clearInput();
      updateHealth();
      updateCue();
      break;
    }
    if (event === 'damage' || event === 'crash' || event === 'switch') {
      updateHealth();
      updateCue(event);
    }
    if (event === 'checkpoint') {
      byId('level-pill').style.setProperty('--progress', '50%');
      updateCue();
    }
    cueSound(event);
    if (event === 'win') {
      showWin();
      break;
    }
  }
  scene.draw(marble);
}

board.addEventListener('pointerdown', event => {
  if (!active() || pointerId !== undefined || event.button !== 0) return;
  soundReady();
  pointerId = event.pointerId;
  board.setPointerCapture(pointerId);
  board.focus({preventScroll: true});
  heldTilt = pointTilt(event.clientX, event.clientY, board.getBoundingClientRect());
});
board.addEventListener('pointermove', event => {
  if (event.pointerId === pointerId) heldTilt = pointTilt(event.clientX, event.clientY, board.getBoundingClientRect());
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  board.addEventListener(type, event => {
    if (event.pointerId !== pointerId) return;
    pointerId = undefined;
    heldTilt = neutralTilt;
  });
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
document.addEventListener('visibilitychange', clearInput);
modal.addEventListener('cancel', event => { if (modal.dataset.view === 'win') event.preventDefault(); });
modal.addEventListener('close', () => {
  if (atHome || modal.open) return;
  if (marble.won) showWin();
  else board.focus({preventScroll: true});
});
for (const id of ['sound', 'home-sound']) byId(id).onclick = toggleSound;
for (const id of ['settings', 'home-settings']) byId(id).onclick = showSettings;
for (const id of ['level-pill', 'home-levels']) byId(id).onclick = showLevels;
byId('home-play').onclick = () => { soundReady(); setHome(false); };
byId('home-tilt').onclick = togglePhone;

const homeMaze = MAZE_LEVELS[3].maze;
paintMaze(byId('home-maze'), homeMaze).draw(createMarble(homeMaze));
loadMaze(levelIndex);
updateSettings();
requestAnimationFrame(frame);
