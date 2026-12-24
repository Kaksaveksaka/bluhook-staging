import { PLATFORM_CONFIG } from './platform-config.js';
import {createGameAdController} from './ads.js';
import {createPlatformRuntime} from './platform.js';
import {AttributionService} from './attribution.js';
import {PlaytestLog} from './telemetry.js';
import { settingsControlIcon, createGameHaptics, initGameShell, createRewardedHints, addGameThemeSetting, addGamePlayServiceSettings, createPlayServicesSync, renderCampaignPicker, bindCampaignPicker, campaignUnlocked, finishGameSplash, readGameSave, writeGameSave } from './game-shell.js';
import { CAMPAIGN } from './campaign.js';
import { FABRICS, analyzePuzzle, compilePuzzle, measurePattern, nextFabricHint, puzzleFromHash, puzzleHash, scorePattern } from './fabric-engine.js';
import { createFabricBoard, drawGuides, fabricIcon } from './fabric-view.js';
import { createFabricAudio } from './fabric-sound.js';
import { loadProgress, saveProgress } from './storage.js';

const find = id => document.getElementById(id);
const progressKey = 'bluhook-unroll-it-v1';
const fabricAttemptKey = progressKey + '-attempt';
const progress = loadProgress(undefined, progressKey);
const audio = createFabricAudio(() => progress.sound && !fabricPlatform.adapter?.isAudioMuted?.());
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const modal = find('modal');
const fabricLog = new PlaytestLog(undefined, PLATFORM_CONFIG.attribution.storagePrefix + '-playtest-v1');
const fabricAttribution = new AttributionService(PLATFORM_CONFIG.attribution);
const fabricPlatform = createPlatformRuntime({
  config: PLATFORM_CONFIG,
  attribution: fabricAttribution,
  onAudioSuspend: () => audio.suspend(),
  onAudioResume: () => { if (progress.sound && !fabricAds.busy && !fabricPlatform.adapter?.isAudioMuted?.()) audio.resume(); }
});
const gameHaptics = createGameHaptics(fabricPlatform.adapter, progress, () => saveProgress(progress, undefined, progressKey));
const fabricAds = createGameAdController(fabricPlatform, {attribution: fabricAttribution, onEvent: (type, detail) => fabricLog.record(type, detail),
  onPause: () => { find('game').inert = true; syncBoardFinish(); }, onResume: () => { find('game').inert = false; syncBoardFinish(); }});
const fabricPlayServices = createPlayServicesSync(fabricPlatform, {
  ads: fabricAds,
  cloudKey: progressKey,
  readLocal: () => progress,
  applyMerged: merged => {
    Object.assign(progress.completed, merged.completed ?? {});
    progress.level = Math.max(progress.level, merged.level ?? 1);
    if (Number.isInteger(merged.hints)) fabricHints.reset(merged.hints);
    saveProgress(progress, undefined, progressKey);
  }
});
const draft = puzzleFromHash();
const fabricUnlocked = () => campaignUnlocked(CAMPAIGN.length, progress);
const tierLabels = { Easy: 'Easy', Medium: 'Normal', Hard: 'Hard', Expert: 'Very Hard' };
let fabricStarted = false;
let fabricAttempt = 0;
let currentLevel = Math.min(progress.level, fabricUnlocked()) - 1;
let model;
let table;
let stack = [];
let history = [];
let moves = 0;
let busy = false;
let revision = 0;
let levelWon = false;
const fabricHints = createRewardedHints(fabricAds, find('hint'), () => ({
  level: currentLevel + 1, attempt: fabricAttempt, custom: Boolean(draft), visible: !document.hidden
}), {
  maxHints: 3,
  rewardGrant: 3,
  read: () => ({ hints: progress.hints, hintHalf: progress.hintHalf }),
  write: next => { progress.hints = next.hints; progress.hintHalf = next.hintHalf; saveProgress(progress, undefined, progressKey); }
});

function levelNumber(index) {
  return String(index + 1).padStart(2, '0');
}

function challengeBadge(badge, tier) {
  badge.hidden = tier !== 'Hard' && tier !== 'Expert';
  if (badge.hidden) return;
  const label = tierLabels[tier];
  badge.dataset.difficulty = label.toLowerCase().replace(' ', '-');
  badge.innerHTML = fabricIcon('flame') + label.toUpperCase();
}

function starIcons(score) {
  const star = fabricIcon('star');
  return star.replace('<svg ', '<svg class="earned" ').repeat(score) + star.repeat(3 - score);
}

function saveFabricAttempt() {
  if (draft) return;
  const solved = measurePattern(model, stack).solved;
  writeGameSave(fabricAttemptKey, solved ? null : {
    puzzle: JSON.stringify(model.puzzle), level: currentLevel, stack, history, moves, hints: fabricHints.remaining()
  });
}

function restoreFabricAttempt() {
  const saved = readGameSave(fabricAttemptKey);
  const valid = order => Array.isArray(order) && new Set(order).size === order.length &&
    order.every(index => Number.isInteger(index) && index >= 0 && index < model.puzzle.rolls.length);
  if (draft || saved?.level !== currentLevel || saved.puzzle !== JSON.stringify(model.puzzle) || !valid(saved.stack)) return;
  if (measurePattern(model, saved.stack).solved) return;
  stack = saved.stack;
  history = Array.isArray(saved.history) ? saved.history.filter(valid) : [];
  moves = Number.isSafeInteger(saved.moves) && saved.moves >= 0 ? saved.moves : 0;
  table.render(stack);
  updateTable();
}

function setupLevel(levelIndex, {restore = false} = {}) {
  if (!draft && (levelIndex < 0 || levelIndex >= fabricUnlocked())) return;
  currentLevel = levelIndex;
  fabricStarted = false;
  const puzzle = draft || CAMPAIGN[currentLevel];
  model = compilePuzzle(puzzle);
  const { tier } = analyzePuzzle(model);
  const difficulty = tierLabels[tier];
  find('level-number').textContent = draft ? 'Workshop preview' : `LEVEL ${levelNumber(currentLevel)}`;
  find('level-pill').dataset.difficulty = difficulty.toLowerCase().replace(' ', '-');
  find('difficulty').textContent = difficulty;
  challengeBadge(find('play-tier'), tier);

  createFabricBoard(find('target'), puzzle);
  const tableRoot = find('table-board');
  table = createFabricBoard(tableRoot, puzzle, toggleRoll);
  drawGuides(tableRoot, model);

  if (!draft) {
    progress.level = currentLevel + 1;
    saveProgress(progress, undefined, progressKey);
  }
  resetBoard();
  if (restore) restoreFabricAttempt();
  else saveFabricAttempt();
}

function resetBoard() {
  revision++;
  busy = false;
  levelWon = false;
  stack = [];
  history = [];
  moves = 0;
  fabricHints.reset();
  find('confetti').replaceChildren();
  table.hint();
  table.render(stack);
  updateTable('Tap a roll to unroll it.');
  syncBoardFinish();
}

function syncBoardFinish() {
  const finish = find('board-finish');
  if (!finish) return;
  const ready = Boolean(levelWon && !modal.open && !find('fabric-stage').hidden && !fabricAds.busy);
  finish.hidden = !ready;
  if (ready) {
    find('board-finish-action').textContent = draft ? 'Back to Workshop' : CAMPAIGN[currentLevel + 1] ? 'Next Level →' : 'Explore Levels';
  }
}

function updateTable(message) {
  const { solved, percent } = measurePattern(model, stack);
  const levelPill = find('level-pill');
  levelPill.style.setProperty('--progress', `${percent}%`);
  levelPill.setAttribute('aria-label', `${find('level-number').textContent}, ${find('difficulty').textContent}, ${percent}% match${draft ? '' : '. Choose a level'}`);
  find('move-score').textContent = `${moves} ${moves === 1 ? 'move' : 'moves'} · 3★ at ${model.puzzle.rolls.length}`;
  find('undo').disabled = solved || !history.length;
  find('hint').disabled = solved;
    find('tip').textContent = message;
}

function toggleRoll(index) {
  if (fabricAds.busy || busy || measurePattern(model, stack).solved) return;
  const updated = stack.includes(index) ? stack.filter(item => item !== index) : [...stack, index];
  history.push(stack);
  animateMove(index, updated);
}

function animateMove(index, updated) {
  const rewind = stack.includes(index);
  const roll = model.puzzle.rolls[index];
  const length = roll.direction === 'N' || roll.direction === 'S' ? roll.h : roll.w;
  const duration = motionPreference.matches ? 0 : 350 + length * 26;
  const generation = ++revision;
  const label = FABRICS[roll.id];
  busy = true;
  table.hint();
  table.render(rewind ? stack : updated, index);
  table.pieces[index].classList.remove('flat');
  audio.roll(rewind, duration, index);
  void gameHaptics.pulse();

  function finish() {
    stack = updated;
    saveFabricAttempt();
    moves++;
    busy = false;
    table.render(stack);
    const { solved } = measurePattern(model, stack);
    const completeButWrong = !solved && stack.length === model.puzzle.rolls.length;
    updateTable(solved ? 'Perfect match!' : completeButWrong ? 'Check the crossings. Tap a fabric to rewind it.' : `${label} ${rewind ? 'rewound' : 'unrolled'}.`);
    if (solved) completeLevel(generation);
  }

  if (duration === 0) { finish(); return; }
  let startedAt;
  function animate(timestamp) {
    if (revision !== generation) return;
    startedAt ??= timestamp;
    const time = Math.min(1, (timestamp - startedAt) / duration);
    const rolled = time * time * (3 - 2 * time);
    table.spread(index, rewind ? 1 - rolled : rolled);
    if (time < 1) requestAnimationFrame(animate);
    else finish();
  }
  requestAnimationFrame(animate);
}

function completeLevel(generation) {
  const stars = scorePattern(model.puzzle.rolls.length, moves);
  if (!draft) {
    const id = currentLevel + 1;
    fabricAds.noteWin(id);
    fabricPlatform.adapter.levelComplete(id);
    fabricLog.record('level_complete', {level: id, stars});
    fabricPlatform.analytics.trackProgression('Complete', id, {score: stars});
    progress.completed[id] = Math.max(stars, progress.completed[id] || 0);
    progress.level = Math.min(id + 1, CAMPAIGN.length);
    fabricHints.onLevelComplete();
    saveProgress(progress, undefined, progressKey);
    fabricPlayServices.onLevelWin({level: id, score: stars, completedCount: Object.keys(progress.completed).length, reviewKey: 'bluhook-unroll-it-review-v1'});
  }
  audio.cue('win');
  void gameHaptics.pulse('medium');
  const confetti = find('confetti');
  const colors = ['#957df1', '#ffe454', '#ff547f', '#6ee2a4'];
  if (!motionPreference.matches) for (let n = 0; n < 22; n++) {
    const particle = document.createElement('i');
    const angle = n * 2 * Math.PI / 22;
    const travel = 75 + (n % 4) * 32;
    particle.style.cssText = `--color:${colors[n % colors.length]};--dx:${Math.cos(angle) * travel}px;--dy:${Math.sin(angle) * travel}px;--twist:${(n % 2 ? 1 : -1) * (90 + n * 12)}deg`;
    confetti.append(particle);
  }
  setTimeout(() => {
    if (revision !== generation) return;
    confetti.replaceChildren();
    if (!find('fabric-stage').hidden) showResult(stars);
  }, motionPreference.matches ? 0 : 660);
}

function openView(view) {
  const content = find('modal-content');
  content.replaceChildren(find(`${view}-view`).content.cloneNode(true));
  modal.dataset.view = view;
  const close = modal.querySelector('.modal-close');
  close.hidden = view === 'win';
  modal.classList.toggle('modal-wide', view === 'levels' || view === 'target');
  if (!modal.open) modal.showModal();
  else (view === 'win' ? find('next-level') : close).focus();
  const card = modal.querySelector('.modal-card');
  if (card) card.scrollTop = 0;
  syncBoardFinish();
}

function setHome(home) {
  const preview = find('home-screen');
  find('game').classList.toggle('home-mode', home);
  find('game-topbar').inert = home;
  find('game-toolbar').inert = home;
  find('fabric-stage').hidden = home;
  preview.hidden = !home;
  syncBoardFinish();
}

function showSettings() {
  openView('settings');
  find('sound-label').innerHTML = settingsControlIcon('sound') + '<span>Sound</span>';
  const home = find('fabric-stage').hidden;
  if (home) {
    addGameThemeSetting(modal.querySelector('.settings-toggles'));
    const howBtn = find('settings-how');
    const stack = document.createElement('div');
    stack.className = 'modal-stack';
    stack.append(howBtn);
    modal.querySelector('.modal-btn-row').replaceWith(stack);
    find('sound-switch').onclick = toggleSound;
    updateSound();
    howBtn.onclick = () => openView('guide');
    return;
  }
  gameHaptics.addSetting(modal.querySelector('.settings-toggles'));
  addGameThemeSetting(modal.querySelector('.settings-toggles'));
  addGamePlayServiceSettings(modal.querySelector('.modal-stack'), fabricPlatform);
  find('reset').hidden = find('settings-home').hidden = false;
  find('sound-switch').onclick = toggleSound;
  updateSound();
  find('settings-levels').hidden = Boolean(draft);
  find('settings-levels').onclick = () => showBook();
  find('reset').disabled = !busy && moves === 0;
  find('reset').onclick = restart;
  find('settings-home').querySelector('span').textContent = draft ? 'Workshop' : 'Home';
  find('settings-home').onclick = returnHome;
  find('settings-how').onclick = () => openView('guide');
}

function showTarget() {
  openView('target');
  const target = find('target-large');
  const { puzzle } = model;
  const layers = analyzePuzzle(model).dependencies.map(([lower, upper]) =>
    `${FABRICS[puzzle.rolls[lower].id]} lies below ${FABRICS[puzzle.rolls[upper].id]}`);
  target.setAttribute('aria-label', ['Target fabric pattern', ...layers].join('. '));
  createFabricBoard(target, puzzle);
}

function showBook(page, focusPage = false) {
  openView('levels');
  const content = find('modal-content');
  content.innerHTML = renderCampaignPicker({page, total: CAMPAIGN.length, unlocked: fabricUnlocked(), current: currentLevel + 1, level(number) {
    const score = progress.completed[number];
    return {difficulty: tierLabels[CAMPAIGN[number - 1].tier], completed: Boolean(score),
      detail: score ? ', '+score+' of 3 stars' : '', result: score ? '<span class="score-stars" aria-hidden="true">'+starIcons(score)+'</span>' : ''};
  }});
  bindCampaignPicker(content, number => { modal.close();setupLevel(number - 1);startPlaying(); }, target => showBook(target, true), focusPage);
}

function showResult(stars) {
  levelWon = true;
  openView('win');
  const row = find('result-stars');
  row.innerHTML = starIcons(stars);
  row.setAttribute('aria-label', `${stars} out of 3 stars earned`);
  const completed = draft ? 'Workshop preview' : `Level ${levelNumber(currentLevel)}`;
  find('win-caption').textContent = `${completed} · ${moves} ${moves === 1 ? 'move' : 'moves'}`;
  const next = CAMPAIGN[currentLevel + 1];
  find('next-label').textContent = draft ? 'Back to Workshop' : next ? 'Next Level' : 'Explore Levels';
  challengeBadge(find('next-tier'), draft ? undefined : next?.tier);
  find('next-level').onclick = advanceLevel;
  find('win-levels').hidden = Boolean(draft);
  find('win-levels').onclick = () => showBook();
  find('win-retry').onclick = restart;
  find('win-home').onclick = () => {
    if (!draft && next) setupLevel(currentLevel + 1);
    else if (!draft) resetBoard();
    returnHome();
  };
  find('win-home').hidden = Boolean(draft);
}

function startPlaying() {
  setHome(false);
  if (!draft && !fabricStarted) {
    fabricStarted = true;
    fabricAttempt++;
    fabricPlatform.adapter.levelStart(currentLevel + 1);
    fabricLog.record('level_start', {level: currentLevel + 1});
    fabricPlatform.analytics.trackProgression('Start', currentLevel + 1);
  }
  if (measurePattern(model, stack).solved) showResult(scorePattern(model.puzzle.rolls.length, moves));
  else find('level-pill').focus({ preventScroll: true });
}

function restart() {
  modal.close();
  audio.cue('reset');
  resetBoard();
  if (!draft) {
    progress.level = currentLevel + 1;
    saveProgress(progress, undefined, progressKey);
    saveFabricAttempt();
  }
  fabricStarted = false;
  startPlaying();
}

function returnHome() {
  levelWon = false;
  modal.close();
  if (draft) location.href = `editor.html${puzzleHash(model.puzzle)}`;
  else {
    setHome(true);
    find('home-play').focus({ preventScroll: true });
  }
}

async function advanceLevel(event) {
  if (draft) returnHome();
  else if (currentLevel + 1 === CAMPAIGN.length) showBook();
  else {
    const button = event?.currentTarget ?? find('next-level') ?? find('board-finish-action');
    if (!button || button.disabled) return;
    button.disabled = true;
    const attempt = fabricAttempt;
    await fabricAds.betweenLevels({level: currentLevel + 1, attempt, visible: !document.hidden, transition:'level_complete'});
    if (button.isConnected) button.disabled = false;
    if (attempt !== fabricAttempt || !levelWon || find('fabric-stage').hidden) return;
    if (modal.open) modal.close();
    setupLevel(currentLevel + 1);
    startPlaying();
  }
}

function updateSound() {
  for (const button of [find('sound'), find('home-sound')]) {
    button.setAttribute('aria-pressed', String(progress.sound));
    button.innerHTML = fabricIcon(progress.sound ? 'sound-hud' : 'muted');
  }
  find('sound-switch')?.setAttribute('aria-checked', String(progress.sound));
}

function toggleSound() {
  progress.sound = !progress.sound;
  updateSound();
  audio.cue('hint');
  saveProgress(progress, undefined, progressKey);
}

find('home-play').onclick = startPlaying;
find('board-finish-action').onclick = advanceLevel;
modal.addEventListener('close', syncBoardFinish);
modal.addEventListener('cancel', event => {
  if (modal.dataset.view === 'win') event.preventDefault();
});
find('home-levels').onclick = () => showBook();
find('sound').onclick = toggleSound;
find('home-sound').onclick = toggleSound;
find('settings').onclick = find('home-settings').onclick = showSettings;
find('target-preview').onclick = showTarget;
find('undo').onclick = () => {
  if (busy || !history.length) return;
  const previous = history.pop();
  const changed = previous.length > stack.length ? previous.find(index => !stack.includes(index)) : stack.find(index => !previous.includes(index));
  animateMove(changed, previous);
};
find('hint').onclick = () => {
  if (busy) return;
  void fabricHints.use(() => {
    const next = nextFabricHint(model, stack);
    if (!next) return false;
    table.hint(next.index);
    audio.cue('hint');
    void gameHaptics.pulse();
    find('tip').textContent = `${next.rewind ? 'Rewind' : 'Unroll'} ${FABRICS[model.puzzle.rolls[next.index].id]} next.`;
    return true;
  }, saveFabricAttempt);
};

if (draft) {
  find('level-pill').setAttribute('aria-disabled', 'true');
} else {
  find('level-pill').onclick = () => showBook();
  const preview = createFabricBoard(find('home-fabric'), CAMPAIGN[0]);
  preview.render([0, 1]);
  preview.spread(2, .38);
}
updateSound();
setupLevel(currentLevel, {restore: true});
setHome(!draft);

initGameShell();
finishGameSplash(Boolean(draft));

void fabricPlatform.start();
