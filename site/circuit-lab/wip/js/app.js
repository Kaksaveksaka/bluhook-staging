import {
  gameHapticsSupported,
  settingsControlIcon,
  initGameShell,
  createRewardedHints,
  addGameThemeSetting,
  addGamePlayServiceSettings,
  createPlayServicesSync,
  renderCampaignPicker,
  bindCampaignPicker,
  campaignUnlocked,
  finishGameSplash
} from './game-shell.js';
import { PLATFORM_CONFIG } from './platform-config.js';
import { createGameAdController } from './ads.js';
import { createPlatformRuntime } from './platform.js';
import { AttributionService } from './attribution.js';
import { PlaytestLog } from './telemetry.js';
import { loadProgress, saveProgress } from './storage.js';
import { CHAPTERS, CIRCUIT_LEVELS } from './campaign.js';
import { COMPONENT_META, createBoard, simulateCircuit } from './circuit-engine.js';
import { renderBoardSVG, renderHomeArt, renderTrayIconSVG } from './circuit-art.js';
import { CircuitAudio } from './circuit-audio.js';

const find = id => document.getElementById(id);
const layout = find('circuit-game');
const dialog = find('circuit-dialog');
const dialogContent = find('circuit-dialog-content');
const boardEl = find('circuit-board');
const trayEl = find('circuit-tray');
const feedbackEl = find('circuit-feedback');
const promptEl = find('circuit-prompt');
const undoBtn = find('circuit-undo');
const resetBtn = find('circuit-reset');
const audio = new CircuitAudio();

const prefix = PLATFORM_CONFIG.attribution.storagePrefix;
const storageKey = prefix + '-progress-v1';
const progress = loadProgress(undefined, storageKey);
const log = new PlaytestLog(undefined, prefix + '-playtest-v1');
const store = () => saveProgress(progress, undefined, storageKey);
const unlockedCount = () => campaignUnlocked(CIRCUIT_LEVELS.length, progress);
const resumeLevelId = () => Math.min(unlockedCount(), progress.level || 1);

let currentLevel = null;
let board = null;
let trayCounts = {};
let selectedTray = null; // component type or 'ERASE'
let history = [];
let moves = 0;
let won = false;
let feedbackTimer = 0;

const attribution = new AttributionService(PLATFORM_CONFIG.attribution);
const platform = createPlatformRuntime({
  attribution,
  config: PLATFORM_CONFIG,
  onAudioSuspend: () => audio.suspend(),
  onAudioResume: () => {},
  onBackButton: () => {
    if (dialog.open) { dialog.close(); return true; }
    if (!layout.classList.contains('home-mode')) { showHome(); return true; }
    return false;
  }
});

const ads = createGameAdController(platform, {
  attribution,
  onPause: () => { layout.inert = true; audio.suspend(); },
  onResume: () => { layout.inert = false; },
  onEvent: (event, detail = {}) => log.record(event, { level: currentLevel?.id, ...detail })
});

const playServices = createPlayServicesSync(platform, {
  ads,
  cloudKey: storageKey,
  readLocal: () => progress,
  applyMerged: merged => {
    Object.assign(progress.completed, merged.completed ?? {});
    progress.level = Math.max(progress.level, merged.level ?? 1);
    if (Number.isInteger(merged.hints)) hints.reset(merged.hints);
    store();
  }
});

const hints = createRewardedHints(ads, find('circuit-hint'), () => ({
  level: currentLevel?.id ?? 1, attempt: 1, custom: false, visible: !document.hidden
}), {
  maxHints: 3,
  rewardGrant: 3,
  read: () => ({ hints: progress.hints, hintHalf: progress.hintHalf }),
  write: next => { progress.hints = next.hints; progress.hintHalf = next.hintHalf; store(); },
  onEmpty: () => showFeedback('No hints left. Complete levels to earn more!', 'warn')
});

function haptic(style = 'light') {
  if (progress.vibration && gameHapticsSupported()) {
    void Promise.resolve(platform.adapter.haptic?.(style)).then(ok => {
      if (!ok && progress.vibration) navigator.vibrate?.(style === 'medium' ? 18 : 9);
    }).catch(() => {});
  }
}

function showFeedback(text, kind = '') {
  clearTimeout(feedbackTimer);
  feedbackEl.textContent = text;
  feedbackEl.className = 'circuit-feedback is-visible' + (kind ? ` is-${kind}` : '');
  if (text) {
    feedbackTimer = setTimeout(() => {
      feedbackEl.classList.remove('is-visible');
    }, 3200);
  }
}

function syncSoundUI() {
  audio.enabled = progress.sound !== false;
  for (const btn of document.querySelectorAll('.sound-button')) {
    btn.setAttribute('aria-pressed', String(audio.enabled));
    btn.querySelector('use')?.setAttribute('href', audio.enabled ? '#i-sound-hud' : '#i-muted');
  }
}

function showHome() {
  layout.classList.add('home-mode');
  find('circuit-header').hidden = true;
  find('circuit-play').hidden = true;
  find('home-screen').hidden = false;
  renderHomeArt(find('circuit-home-art'));
}

function showPlay() {
  layout.classList.remove('home-mode');
  find('home-screen').hidden = true;
  find('circuit-header').hidden = false;
  find('circuit-play').hidden = false;
}

function cloneSnapshot() {
  return {
    board: board.map(row => row.map(cell => ({ ...cell }))),
    trayCounts: { ...trayCounts },
    moves
  };
}

function pushHistory() {
  history.push(cloneSnapshot());
  undoBtn.disabled = false;
  resetBtn.disabled = false;
}

function undoMove() {
  if (!history.length || won) return;
  const prev = history.pop();
  board = prev.board;
  trayCounts = prev.trayCounts;
  moves = prev.moves;
  audio.cue('undo');
  undoBtn.disabled = history.length === 0;
  resetBtn.disabled = history.length === 0;
  renderAll();
}

function resetBoard() {
  if (!currentLevel) return;
  loadLevel(currentLevel.id);
  audio.cue('undo');
}

function loadLevel(id) {
  const level = CIRCUIT_LEVELS.find(l => l.id === id) ?? CIRCUIT_LEVELS[0];
  currentLevel = level;
  progress.level = level.id;
  store();

  board = createBoard(level);
  trayCounts = {};
  for (const item of level.tray) {
    trayCounts[item.type] = item.count;
  }
  selectedTray = level.tray[0]?.type ?? null;
  history = [];
  moves = 0;
  won = false;

  undoBtn.disabled = true;
  resetBtn.disabled = true;
  showPlay();

  find('level-number').textContent = `LEVEL ${String(level.id).padStart(2, '0')}`;
  const diffEl = find('difficulty');
  diffEl.textContent = level.difficulty;
  find('circuit-levels').dataset.difficulty = level.difficulty.toLowerCase().replace(' ', '-');
  promptEl.textContent = `${level.title}: ${level.prompt}`;
  feedbackEl.classList.remove('is-visible');
  hints.update();

  renderAll();
}

function renderTray() {
  const items = currentLevel.tray.map(item => {
    const rem = trayCounts[item.type] ?? 0;
    const meta = COMPONENT_META[item.type];
    const active = selectedTray === item.type && rem > 0;
    return `<button type="button" class="tray-chip ${active ? 'is-active' : ''}" data-type="${item.type}" ${rem === 0 ? 'disabled' : ''} title="${meta.desc}">
      ${renderTrayIconSVG(item.type)}
      <span>${meta.short}</span>
      <span class="tray-badge">${rem}</span>
    </button>`;
  });

  const hasPlaced = board.some(row => row.some(cell => !cell.fixed && cell.type !== 'EMPTY'));
  if (hasPlaced) {
    items.push(`<button type="button" class="tray-chip ${selectedTray === 'ERASE' ? 'is-active' : ''}" data-type="ERASE" title="Tap any placed part to remove it">
      <span>Remove</span>
    </button>`);
  }

  trayEl.innerHTML = items.join('');
}

function renderAll() {
  const sim = simulateCircuit(currentLevel, board);
  renderBoardSVG(boardEl, currentLevel, board, sim, null);
  renderTray();

  if (sim.diagnosis && !sim.solved) {
    showFeedback(sim.diagnosis.message, sim.diagnosis.kind === 'short' || sim.diagnosis.kind === 'overload' ? 'warn' : '');
    if (sim.diagnosis.kind === 'short' || sim.diagnosis.kind === 'overload') {
      audio.cue('warn');
    }
  }

  if (sim.solved && !won) {
    won = true;
    const par = currentLevel.parMoves ?? 4;
    const stars = moves <= par + 1 ? 3 : moves <= par + 3 ? 2 : 1;
    progress.completed[currentLevel.id] = Math.max(progress.completed[currentLevel.id] ?? 0, stars);
    if (currentLevel.id < CIRCUIT_LEVELS.length) {
      progress.level = Math.max(progress.level, currentLevel.id + 1);
    }
    store();
    hints.onLevelComplete();
    audio.cue('win');
    haptic('medium');
    setTimeout(() => openVictoryModal(stars), 340);
  }
}

function handleCellTap(r, c, forceRemove = false) {
  if (won || !currentLevel) return;
  audio.warm();
  const cell = board[r][c];

  // Fixed interactive switch
  if (cell.fixed && cell.type === 'SWITCH') {
    pushHistory();
    cell.closed = !cell.closed;
    moves++;
    audio.cue('switch');
    haptic('light');
    renderAll();
    return;
  }

  if (cell.fixed) return;

  // Remove placed component
  if ((forceRemove || selectedTray === 'ERASE') && cell.type !== 'EMPTY') {
    pushHistory();
    trayCounts[cell.type] = (trayCounts[cell.type] ?? 0) + 1;
    const removedType = cell.type;
    board[r][c] = { type: 'EMPTY', fixed: false, rot: 0 };
    if (selectedTray === 'ERASE') selectedTray = removedType;
    moves++;
    audio.cue('remove');
    haptic('light');
    renderAll();
    return;
  }

  // Rotate existing placed component
  if (cell.type !== 'EMPTY') {
    pushHistory();
    cell.rot = ((cell.rot ?? 0) + 1) % 4;
    moves++;
    audio.cue('rotate');
    haptic('light');
    renderAll();
    return;
  }

  // Place from tray
  if (selectedTray && selectedTray !== 'ERASE' && (trayCounts[selectedTray] ?? 0) > 0) {
    pushHistory();
    trayCounts[selectedTray]--;
    board[r][c] = { type: selectedTray, fixed: false, rot: 0, closed: true };
    moves++;
    audio.cue('place');
    haptic('light');

    if (trayCounts[selectedTray] === 0) {
      const nextAvail = currentLevel.tray.find(t => (trayCounts[t.type] ?? 0) > 0);
      selectedTray = nextAvail ? nextAvail.type : null;
    }
    renderAll();
  } else if (cell.type === 'EMPTY') {
    showFeedback('Select a component from the tray below first.');
  }
}

function applyHint() {
  if (won || !currentLevel?.solution) return false;
  for (const step of currentLevel.solution) {
    const cell = board[step.r][step.c];
    if (cell.fixed && cell.type === 'SWITCH' && cell.closed !== step.closed) {
      pushHistory();
      cell.closed = step.closed;
      audio.cue('switch');
      showFeedback('Hint: Toggled the Switch!');
      renderAll();
      return true;
    }
    if (!cell.fixed && (cell.type !== step.type || (cell.rot ?? 0) !== (step.rot ?? 0))) {
      pushHistory();
      if (cell.type !== 'EMPTY') {
        trayCounts[cell.type] = (trayCounts[cell.type] ?? 0) + 1;
      }
      if ((trayCounts[step.type] ?? 0) > 0) {
        trayCounts[step.type]--;
        board[step.r][step.c] = { type: step.type, fixed: false, rot: step.rot ?? 0, closed: true };
        audio.cue('place');
        showFeedback(`Hint: Placed ${COMPONENT_META[step.type]?.short ?? step.type}!`);
        renderAll();
        return true;
      }
    }
  }
  return false;
}

function openVictoryModal(stars) {
  const lesson = currentLevel.lesson;
  const starRow = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  const hasNext = currentLevel.id < CIRCUIT_LEVELS.length;
  dialogContent.innerHTML = `
    <h2 id="circuit-dialog-title" class="modal-title">Circuit Complete!</h2>
    <p class="modal-subtitle">${currentLevel.title} &nbsp;•&nbsp; <strong style="color:#f59e0b">${starRow}</strong></p>
    <div class="lesson-card">
      <div class="lesson-eyebrow">What You Learned</div>
      <h3 class="lesson-title">${lesson.concept}</h3>
      <p class="lesson-copy">${lesson.summary}</p>
      <p class="lesson-meta"><strong>Key Takeaway:</strong> ${lesson.takeaway}</p>
      <p class="lesson-meta"><strong>Real World:</strong> ${lesson.realWorld}</p>
      ${lesson.formula ? `<span class="lesson-formula">${lesson.formula}</span>` : ''}
    </div>
    <div class="modal-actions">
      ${hasNext ? `<button type="button" class="modal-green" id="victory-next">Next Level</button>` : `<button type="button" class="modal-green" id="victory-home">All Chapters Complete!</button>`}
      <button type="button" class="modal-btn" id="victory-replay">Replay</button>
    </div>
  `;
  dialog.showModal();
  find('victory-next')?.addEventListener('click', () => {
    dialog.close();
    loadLevel(currentLevel.id + 1);
  });
  find('victory-home')?.addEventListener('click', () => {
    dialog.close();
    showHome();
  });
  find('victory-replay')?.addEventListener('click', () => {
    dialog.close();
    loadLevel(currentLevel.id);
  });
}

function openFieldGuide() {
  const sections = CHAPTERS.map(ch => {
    const levels = CIRCUIT_LEVELS.filter(l => l.chapter === ch.id);
    const cards = levels.map(l => {
      const done = Boolean(progress.completed[l.id]);
      if (!done) {
        return `<div class="guide-item is-locked">
          <strong>Level ${String(l.id).padStart(2, '0')} — ${l.title}</strong>
          <p class="lesson-meta">Complete Level ${l.id} to unlock: <em>${l.lesson.concept}</em></p>
        </div>`;
      }
      return `<div class="guide-item">
        <strong>Level ${String(l.id).padStart(2, '0')} — ${l.lesson.concept}</strong>
        <p class="lesson-copy" style="margin-top:4px">${l.lesson.summary}</p>
        <p class="lesson-meta"><strong>Real World:</strong> ${l.lesson.realWorld}</p>
        ${l.lesson.formula ? `<span class="lesson-formula">${l.lesson.formula}</span>` : ''}
      </div>`;
    }).join('');
    return `<div class="guide-chapter">${ch.title}</div>${cards}`;
  }).join('');

  dialogContent.innerHTML = `
    <h2 id="circuit-dialog-title" class="modal-title">Circuit Field Guide</h2>
    <p class="modal-subtitle">Every puzzle you solve unlocks an electronics concept here.</p>
    <div class="guide-list">${sections}</div>
  `;
  dialog.showModal();
}

function openLevelsModal(page) {
  const safePage = Number.isInteger(page) ? page : undefined;
  const unlocked = unlockedCount();
  const current = currentLevel?.id ?? resumeLevelId();
  dialogContent.innerHTML = renderCampaignPicker({
    page: safePage,
    total: CIRCUIT_LEVELS.length,
    unlocked,
    current,
    pageSize: 20,
    titleId: 'circuit-dialog-title',
    level: num => {
      const lvl = CIRCUIT_LEVELS[num - 1];
      const stars = progress.completed[num] ?? 0;
      const ch = CHAPTERS.find(c => c.id === lvl.chapter);
      return {
        difficulty: lvl.difficulty,
        completed: stars > 0,
        group: ch?.title,
        result: stars ? `<small class="level-stars">${'★'.repeat(stars)}</small>` : ''
      };
    }
  });
  bindCampaignPicker(
    dialogContent,
    levelId => { dialog.close(); loadLevel(levelId); },
    nextPage => openLevelsModal(nextPage)
  );
  if (!dialog.open) dialog.showModal();
}

function openSettingsModal() {
  const soundOn = progress.sound !== false;
  const vibOn = progress.vibration !== false;
  dialogContent.innerHTML = `
    <h2 id="circuit-dialog-title" class="modal-heading">Settings</h2>
    <div class="settings-toggles">
      <div class="setting-row">
        <span class="setting-label">${settingsControlIcon('sound')}Sound</span>
        <button class="switch" id="set-sound" type="button" role="switch" aria-label="Sound" aria-checked="${soundOn}"></button>
      </div>
      <div class="setting-row" ${gameHapticsSupported() ? '' : 'hidden'}>
        <span class="setting-label">${settingsControlIcon('vibration')}Vibration</span>
        <button class="switch" id="set-vib" type="button" role="switch" aria-label="Vibration" aria-checked="${vibOn}"></button>
      </div>
      <div id="settings-extra"></div>
    </div>
    ${!layout.classList.contains('home-mode') ? `<div class="modal-stack" style="margin-top:12px"><button type="button" class="modal-btn" id="set-home">Back to Home</button></div>` : ''}
  `;
  const extra = find('settings-extra');
  addGameThemeSetting(extra);
  addGamePlayServiceSettings(extra, platform);

  find('set-sound')?.addEventListener('click', () => {
    progress.sound = progress.sound === false;
    store();
    syncSoundUI();
    find('set-sound')?.setAttribute('aria-checked', String(progress.sound !== false));
  });
  find('set-vib')?.addEventListener('click', () => {
    progress.vibration = progress.vibration === false;
    store();
    find('set-vib')?.setAttribute('aria-checked', String(progress.vibration !== false));
  });
  find('set-home')?.addEventListener('click', () => {
    dialog.close();
    showHome();
  });
  if (!dialog.open) dialog.showModal();
}

function renderAllIfActive() {
  if (currentLevel && !layout.classList.contains('home-mode')) renderAll();
  else renderHomeArt(find('circuit-home-art'));
}

// Event Wiring
boardEl.addEventListener('click', e => {
  const target = e.target.closest('[data-r][data-c]');
  if (!target) return;
  const r = Number(target.dataset.r);
  const c = Number(target.dataset.c);
  handleCellTap(r, c, e.shiftKey);
});

boardEl.addEventListener('contextmenu', e => {
  const target = e.target.closest('[data-r][data-c]');
  if (!target) return;
  e.preventDefault();
  handleCellTap(Number(target.dataset.r), Number(target.dataset.c), true);
});

trayEl.addEventListener('click', e => {
  const btn = e.target.closest('[data-type]');
  if (!btn || btn.disabled) return;
  audio.warm();
  audio.cue('pickup');
  selectedTray = btn.dataset.type;
  renderTray();
});

undoBtn.addEventListener('click', undoMove);
resetBtn.addEventListener('click', resetBoard);
find('circuit-guide-btn').addEventListener('click', openFieldGuide);
find('home-guide').addEventListener('click', openFieldGuide);
find('home-play').addEventListener('click', () => { audio.warm(); loadLevel(resumeLevelId()); });
find('home-levels').addEventListener('click', openLevelsModal);
find('circuit-levels').addEventListener('click', openLevelsModal);
find('home-settings').addEventListener('click', openSettingsModal);
find('circuit-settings').addEventListener('click', openSettingsModal);

for (const btn of document.querySelectorAll('.sound-button')) {
  btn.addEventListener('click', () => {
    progress.sound = progress.sound === false;
    store();
    syncSoundUI();
  });
}

find('circuit-hint').addEventListener('click', () => {
  audio.warm();
  void hints.use(() => applyHint());
});

// Init
initGameShell();
syncSoundUI();
showHome();
finishGameSplash();
void platform.init?.();
