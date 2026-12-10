import { CAMPAIGN } from './campaign.js';
import { FABRICS, analyzePuzzle, compilePuzzle, measurePattern, nextFabricHint, puzzleFromHash, puzzleHash, scorePattern } from './fabric-engine.js';
import { createFabricBoard, drawGuides, fabricIcon } from './fabric-view.js';
import { createFabricAudio } from './fabric-sound.js';
import { loadProgress, saveProgress } from './storage.js';

const find = id => document.getElementById(id);
const progressKey = 'bluhook-unroll-it-v1';
const progress = loadProgress(undefined, progressKey);
const audio = createFabricAudio(() => progress.sound);
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const modal = find('modal');
const draft = puzzleFromHash();
const levelsPerPage = 30;
const tierLabels = { Easy: 'Easy', Medium: 'Normal', Hard: 'Hard', Expert: 'Very Hard' };
let currentLevel = Math.min(progress.level, CAMPAIGN.length) - 1;
let model;
let table;
let stack = [];
let history = [];
let moves = 0;
let busy = false;
let revision = 0;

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

function setupLevel(levelIndex) {
  currentLevel = levelIndex;
  const puzzle = draft || CAMPAIGN[currentLevel];
  model = compilePuzzle(puzzle);
  const { tier } = analyzePuzzle(model);
  const difficulty = tierLabels[tier];
  find('level-number').textContent = draft ? 'Workshop preview' : `LEVEL ${levelNumber(currentLevel)}`;
  find('level-pill').dataset.difficulty = difficulty.toLowerCase().replace(' ', '-');
  find('difficulty').textContent = difficulty;
  find('workshop-link').href = `editor.html?level=${currentLevel + 1}`;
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
}

function resetBoard() {
  revision++;
  busy = false;
  stack = [];
  history = [];
  moves = 0;
  find('confetti').replaceChildren();
  table.hint();
  table.render(stack);
  updateTable('Tap a roll to unroll it.');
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
  if (busy || measurePattern(model, stack).solved) return;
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

  function finish() {
    stack = updated;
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
    progress.completed[id] = Math.max(stars, progress.completed[id] || 0);
    saveProgress(progress, undefined, progressKey);
  }
  audio.cue('win');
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
}

function setHome(home) {
  const preview = find('home-screen');
  find('game').classList.toggle('home-mode', home);
  find('game-topbar').inert = home;
  find('game-toolbar').inert = home;
  find('fabric-stage').hidden = home;
  preview.hidden = !home;
}

function showSettings() {
  openView('settings');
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

function showBook(page = Math.floor(currentLevel / levelsPerPage), focusId) {
  openView('levels');
  const completed = CAMPAIGN.filter((_, index) => progress.completed[index + 1]).length;
  find('book-count').textContent = `${completed} of ${CAMPAIGN.length} patterns complete`;
  const first = page * levelsPerPage;
  const totalPages = Math.ceil(CAMPAIGN.length / levelsPerPage);
  const levelButtons = CAMPAIGN.slice(first, first + levelsPerPage).map((puzzle, offset) => {
    const index = first + offset;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'level-option';
    const score = progress.completed[index + 1] || 0;
    button.classList.toggle('completed', score > 0);
    button.classList.toggle('current', index === currentLevel);
    if (index === currentLevel) button.setAttribute('aria-current', 'true');
    button.setAttribute('aria-label', `Level ${index + 1}, ${tierLabels[puzzle.tier]}, ${score} stars`);
    button.innerHTML = `<span>${levelNumber(index)}</span><span class="score-stars" aria-hidden="true">${starIcons(score)}</span>`;
    if (puzzle.tier === 'Hard' || puzzle.tier === 'Expert') {
      const tier = document.createElement('small');
      tier.className = puzzle.tier === 'Expert' ? 'challenge-tier very-hard' : 'challenge-tier';
      tier.textContent = tierLabels[puzzle.tier];
      button.append(tier);
    }
    button.addEventListener('click', () => {
      modal.close();
      setupLevel(index);
      startPlaying();
    });
    return button;
  });
  find('level-list').replaceChildren(...levelButtons);
  const range = find('levels-range');
  range.replaceChildren(...Array.from({ length: totalPages }, (_, index) => {
    const start = index * levelsPerPage + 1;
    const end = Math.min(start + levelsPerPage - 1, CAMPAIGN.length);
    return new Option(`${start}–${end}`, index, false, index === page);
  }));
  range.onchange = () => showBook(Number(range.value), range.id);
  const previous = find('previous-levels');
  const next = find('next-levels');
  previous.disabled = page === 0;
  next.disabled = page === totalPages - 1;
  previous.onclick = () => showBook(page - 1, previous.id);
  next.onclick = () => showBook(page + 1, next.id);
  if (focusId) {
    const control = find(focusId);
    (control.disabled ? range : control).focus({ preventScroll: true });
  }
}

function showResult(stars) {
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
  if (measurePattern(model, stack).solved) showResult(scorePattern(model.puzzle.rolls.length, moves));
  else find('level-pill').focus({ preventScroll: true });
}

function restart() {
  modal.close();
  audio.cue('reset');
  resetBoard();
}

function returnHome() {
  modal.close();
  if (draft) location.href = `editor.html${puzzleHash(model.puzzle)}`;
  else {
    setHome(true);
    find('home-play').focus({ preventScroll: true });
  }
}

function advanceLevel() {
  if (draft) returnHome();
  else if (currentLevel + 1 === CAMPAIGN.length) showBook();
  else {
    modal.close();
    setupLevel(currentLevel + 1);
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
modal.addEventListener('cancel', event => {
  if (modal.dataset.view === 'win') event.preventDefault();
});
find('home-levels').onclick = () => showBook();
find('sound').onclick = toggleSound;
find('home-sound').onclick = toggleSound;
find('settings').onclick = showSettings;
find('target-preview').onclick = showTarget;
find('undo').onclick = () => {
  if (busy || !history.length) return;
  const previous = history.pop();
  const changed = previous.length > stack.length ? previous.find(index => !stack.includes(index)) : stack.find(index => !previous.includes(index));
  animateMove(changed, previous);
};
find('hint').onclick = () => {
  if (busy) return;
  const next = nextFabricHint(model, stack);
  if (!next) return;
  table.hint(next.index);
  audio.cue('hint');
  find('tip').textContent = `${next.rewind ? 'Rewind' : 'Unroll'} ${FABRICS[model.puzzle.rolls[next.index].id]} next.`;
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
setupLevel(currentLevel);
setHome(!draft);
