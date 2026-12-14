import {LevelDraft, generateForTarget} from './editor-model.js';
import {shapeContains, SHAPE_META} from './generator.js';
import {analyzeLevel} from './analysis.js';
import {customDocument, newCustomId, saveCustomLevel, loadCustomLevels, readCustomDocument, exportCustomDocument} from './custom-levels.js';
import {generateLevel} from './levels.js';
import {key, direction, availableArrows} from './engine.js';
import {el, toPoint, roundedPath, headPoints} from './renderer.js';
import {SnakeJamState, prepareSnakeLevel, SNAKE_COLORS, TRAY_CAPACITY} from './snake.js';
import {SnakeRenderer, miniSnakeMarkup} from './snake-renderer.js';
import {loadProgress, SNAKE_PROGRESS_KEY} from './storage.js';

const E = id => document.getElementById(id), editSVG = E('editor-board');
let draft = new LevelDraft(), draftId = newCustomId(), tool = 'paint', stroke = null, ghost = [], metrics = null, solvingStep = 0, generating = false, saveTimer;
let previewState, previewBusy = false;
const previewRenderer = new SnakeRenderer(E('preview-board'));
const editorReduced = () => loadProgress(undefined, SNAKE_PROGRESS_KEY).reducedMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
function notice(text) { E('editor-message').textContent = text; }
function documentValue() { return customDocument(draft.snapshot(), {id: draftId, name: E('level-name').value || 'My puzzle', targetDifficulty: E('target-difficulty').value}); }
function autoSave() { clearTimeout(saveTimer); saveTimer = setTimeout(() => save(false), 350); }
function savedOptions() {
  const selected = E('saved-levels').value;
  E('saved-levels').replaceChildren(new Option('Choose a saved draft', ''));
  for (const doc of loadCustomLevels()) E('saved-levels').append(new Option(doc.name, doc.id));
  E('saved-levels').value = selected;
}
function save(explicit = true) {
  const ok = saveCustomLevel(documentValue());
  E('save-status').textContent = ok ? 'Draft saved in this browser.' : 'Browser storage is unavailable. Export JSON to keep your work.';
  savedOptions();
  E('saved-levels').value = draftId;
  if (explicit) notice(ok ? 'Draft saved.' : 'Could not save in this browser. Export JSON instead.');
  return ok;
}
function loadDocument(doc) {
  clearTimeout(saveTimer);
  draft = new LevelDraft(doc);
  draftId = doc.id;
  E('level-name').value = doc.name;
  E('target-difficulty').value = doc.targetDifficulty || 'Normal';
  E('columns').value = draft.cols;
  E('rows').value = draft.rows;
  solvingStep = 0;
  refresh();
}
function renderEditorSnake(arrow, {removed = false, ready = false, temporary = false} = {}) {
  const points = arrow.cells.map(toPoint), d = roundedPath(points);
  const g = el('g', {class: `editor-arrow${removed ? ' removed' : ''}${ready ? ' ready' : ''}${temporary ? ' editor-ghost' : ''}`, 'aria-hidden': 'true'});
  const color = SNAKE_COLORS[((arrow.color ?? 0) % SNAKE_COLORS.length + SNAKE_COLORS.length) % SNAKE_COLORS.length];
  g.append(el('path', {d, class: 'arrow-outline'}), el('path', {d, class: 'arrow-color', stroke: color}), el('polygon', {points: headPoints(points.at(-1), direction(arrow)), class: 'arrow-head', fill: color}));
  return g;
}
function renderCanvas() {
  const width = (draft.cols - 1) * 34 + 56, height = (draft.rows - 1) * 34 + 56;
  editSVG.setAttribute('viewBox', `0 0 ${width} ${height}`);
  editSVG.style.setProperty('--grid-width', `${draft.cols * 24}px`);
  editSVG.style.setProperty('--grid-ratio', `${width}/${height}`);
  const allowed = new Set(draft.mask.map(key)), fragment = document.createDocumentFragment();
  for (let y = 0; y < draft.rows; y++) for (let x = 0; x < draft.cols; x++) {
    const [cx, cy] = toPoint([x, y]);
    fragment.append(el('rect', {x: cx - 15, y: cy - 15, width: 30, height: 30, rx: 4, class: `editor-cell${allowed.has(`${x},${y}`) ? ' in-layout' : ''}`}));
    if (allowed.has(`${x},${y}`)) fragment.append(el('circle', {cx, cy, r: 1.6, class: 'editor-grid-dot'}));
  }
  const removed = new Set(metrics?.solvable ? metrics.order.slice(0, solvingStep) : []), remaining = draft.arrows.filter(a => !removed.has(a.id));
  const safe = new Set(metrics?.solvable ? availableArrows(remaining, draft.cols, draft.rows).map(a => a.id) : []);
  for (const arrow of draft.arrows) fragment.append(renderEditorSnake(arrow, {removed: removed.has(arrow.id), ready: safe.has(arrow.id)}));
  if (ghost.length > 1) fragment.append(renderEditorSnake({cells: ghost, color: draft.arrows.length % SNAKE_COLORS.length}, {temporary: true}));
  editSVG.replaceChildren(fragment);
  E('layout-count').textContent = `${draft.cols} × ${draft.rows} · ${draft.mask.length} cells`;
}
function renderChart() {
  const chart = E('choice-chart');
  chart.replaceChildren();
  if (!metrics?.solvable) return;
  const max = Math.max(1, ...metrics.traces.flatMap(t => t.choices)), n = draft.arrows.length;
  for (const value of [0, Math.ceil(max / 2), max]) {
    const y = 115 - value / max * 100;
    chart.append(el('line', {x1: 24, x2: 274, y1: y, y2: y, stroke: '#e5daee', 'stroke-width': 1}));
    const label = el('text', {x: 18, y: y + 3, fill: '#9983a8', 'font-size': 8, 'text-anchor': 'end'});
    label.textContent = value;
    chart.append(label);
  }
  metrics.traces.forEach((trace, index) => chart.append(el('polyline', {points: trace.choices.map((c, i) => `${24 + i / n * 250},${115 - c / max * 100}`).join(' '), fill: 'none', stroke: ['#272376', '#ff6588', '#baa3d7'][index], 'stroke-width': index ? 1.5 : 2, opacity: index ? .65 : 1})));
  chart.setAttribute('aria-label', `Safe move counts after each move. Opening ${metrics.openingChoices}; dependency depth ${metrics.dependencyDepth}; largest unlock ${metrics.maxUnlock}.`);
}
function refresh({saveAfter = false} = {}) {
  E('columns').value = draft.cols;
  E('rows').value = draft.rows;
  for (const control of document.querySelectorAll('.controls input,.controls select,.controls button')) control.disabled = generating;
  metrics = analyzeLevel({...draft.snapshot(), seed: 17});
  solvingStep = Math.min(solvingStep, draft.arrows.length);
  E('measured-difficulty').textContent = metrics.solvable ? `${metrics.difficulty} · ${metrics.score}/100` : draft.arrows.length ? 'Needs a little work' : 'No snakes yet';
  E('target-match').textContent = metrics.solvable ? `Target: ${E('target-difficulty').value}. Measured: ${metrics.difficulty}.${metrics.difficulty === E('target-difficulty').value ? ' Target matched.' : ' This arrangement does not meet the target yet.'}` : 'Draw a layout and fill it with snakes, or draw your paths by hand.';
  E('validation-errors').textContent = metrics.solvable ? '' : metrics.errors.join(' ');
  const fields = {score: metrics.solvable ? `${metrics.score}/100` : '—', count: metrics.solvable ? `${metrics.arrows} / ${metrics.turns}` : '—', opening: metrics.solvable ? `${metrics.openingChoices} / ${metrics.arrows}` : '—', depth: metrics.solvable ? metrics.dependencyDepth : '—', fill: metrics.solvable ? `${Math.round(metrics.coverage * 100)}%` : '—', unlock: metrics.solvable ? metrics.maxUnlock : '—'};
  for (const [id, value] of Object.entries(fields)) E(`metric-${id}`).textContent = value;
  E('solve-step').disabled = !metrics.solvable || generating;
  E('solve-step').max = draft.arrows.length;
  E('solve-step').value = solvingStep;
  E('step-summary').textContent = metrics.solvable ? `Move ${solvingStep} of ${draft.arrows.length} · ${metrics.choices[solvingStep]} safe snake${metrics.choices[solvingStep] === 1 ? '' : 's'} available.` : 'No solution to preview yet.';
  E('choice-summary').textContent = metrics.solvable ? `Average choices: early ${metrics.earlyChoices}, middle ${metrics.middleChoices}, late ${metrics.lateChoices}. Forced decisions: ${Math.round(metrics.forcedFraction * 100)}%.` : '';
  for (const id of ['test-play', 'play-in-game', 'export-level']) E(id).disabled = !metrics.solvable || generating;
  E('play-in-game').hidden = location.protocol === 'file:';
  E('undo-edit').disabled = generating || !draft.undoStack.length;
  E('redo-edit').disabled = generating || !draft.redoStack.length;
  renderCanvas();
  renderChart();
  if (saveAfter) autoSave();
}
function cellAt(event) {
  const r = editSVG.getBoundingClientRect(), w = (draft.cols - 1) * 34 + 56, h = (draft.rows - 1) * 34 + 56;
  if (!r.width || !r.height) return null;
  const cell = [Math.round(((event.clientX - r.left) / r.width * w - 28) / 34), Math.round(((event.clientY - r.top) / r.height * h - 28) / 34)];
  return cell[0] >= 0 && cell[1] >= 0 && cell[0] < draft.cols && cell[1] < draft.rows ? cell : null;
}
function walkBetween(a, b) {
  const cells = [];
  let [x, y] = a;
  while (x !== b[0] || y !== b[1]) {
    if (x !== b[0]) x += Math.sign(b[0] - x);
    else y += Math.sign(b[1] - y);
    cells.push([x, y]);
  }
  return cells;
}
function changeStroke(cell) {
  if (!cell || !stroke) return;
  const cells = stroke.last ? walkBetween(stroke.last, cell) : [cell];
  stroke.last = cell;
  if (tool === 'paint' || tool === 'erase') draft.paint(cells, tool === 'paint');
  else if (tool === 'remove') for (const c of cells) draft.removeArrowAt(c);
  else {
    const allowed = new Set(draft.mask.map(key)), occupied = new Set(draft.arrows.flatMap(a => a.cells.map(key)));
    for (const c of cells) {
      if (ghost.length > 1 && key(c) === key(ghost.at(-2))) { ghost.pop(); continue; }
      if (!allowed.has(key(c)) || occupied.has(key(c)) || ghost.some(p => key(p) === key(c))) continue;
      if (ghost.length && Math.abs(c[0] - ghost.at(-1)[0]) + Math.abs(c[1] - ghost.at(-1)[1]) !== 1) continue;
      ghost.push(c);
    }
  }
  renderCanvas();
}
editSVG.addEventListener('pointerdown', event => {
  if (generating || event.button > 0) return;
  const cell = cellAt(event);
  if (!cell) return;
  draft.checkpoint();
  solvingStep = 0;
  ghost = [];
  stroke = {last: null, pointer: event.pointerId};
  editSVG.setPointerCapture?.(event.pointerId);
  event.preventDefault();
  changeStroke(cell);
});
editSVG.addEventListener('pointermove', event => { if (stroke?.pointer === event.pointerId) { event.preventDefault(); changeStroke(cellAt(event)); } });
function endStroke(event) {
  if (!stroke || event.pointerId !== stroke.pointer) return;
  if (tool === 'arrow' && ghost.length) { try { draft.addArrow(ghost); notice('Snake added. Check its blockers and the move profile.'); } catch (error) { notice(error.message); } }
  if (editSVG.hasPointerCapture?.(event.pointerId)) editSVG.releasePointerCapture(event.pointerId);
  stroke = null;
  ghost = [];
  refresh({saveAfter: true});
}
for (const event of ['pointerup', 'pointercancel']) editSVG.addEventListener(event, endStroke);
window.addEventListener('pointerup', endStroke);
for (const button of document.querySelectorAll('[data-tool]')) button.onclick = () => {
  if (generating) return;
  tool = button.dataset.tool;
  for (const b of document.querySelectorAll('[data-tool]')) b.setAttribute('aria-pressed', String(b === button));
};
E('apply-template').onclick = () => {
  if (generating) return;
  draft.checkpoint();
  draft.mask = [];
  draft.arrows = [];
  const template = E('template').value, meta = SHAPE_META[template];
  for (let y = 0; y < draft.rows; y++) for (let x = 0; x < draft.cols; x++) if (shapeContains(template, x / (draft.cols - 1), y / (draft.rows - 1))) draft.mask.push([x, y]);
  solvingStep = 0;
  refresh({saveAfter: true});
  notice(meta && (draft.cols < meta.minCols || draft.rows < meta.minRows) ? `Layout applied. Tip: ${meta.label} looks clearest at ${meta.minCols}×${meta.minRows} or larger.` : 'Layout applied. Draw snakes or fill it automatically.');
};
E('resize').onclick = () => {
  const cols = Number(E('columns').value), rows = Number(E('rows').value);
  if (!Number.isInteger(cols) || !Number.isInteger(rows) || cols < 2 || rows < 2 || cols > 48 || rows > 48) { notice('Use 2–48 columns and rows.'); return; }
  if (generating) return;
  draft.checkpoint();
  draft.resize(cols, rows);
  solvingStep = 0;
  refresh({saveAfter: true});
};
E('generate-arrows').onclick = async () => {
  if (generating) return;
  if (draft.mask.length < 2) { notice('Draw at least two adjacent layout cells first.'); return; }
  const difficulty = E('target-difficulty').value, tier = ['Easy', 'Normal', 'Hard', 'Very Hard', 'Extreme'].indexOf(difficulty);
  generating = true;
  E('generate-arrows').disabled = true;
  refresh();
  try {
    const result = await generateForTarget({cols: draft.cols, rows: draft.rows, shape: 'custom', difficulty, seed: Math.floor(Math.random() * 10000000), maxLength: [30, 34, 38, 42, 44][tier], minLength: [8, 10, 12, 14, 16][tier], minRun: 2, maxRun: 9, straightBias: .7, bendBias: 2.5, braided: true, rootBudget: [8, 5, 3, 2, 1][tier], chainStrength: [.15, .5, .85, 1, 1][tier], sustainChain: true, dependencyBias: [0, 3, 8, 14, 20][tier]}, draft.mask, {onProgress: (n, total) => notice(`Trying arrangement ${n} of ${total}…`)});
    draft.checkpoint();
    draft.arrows = result.level.arrows;
    solvingStep = 0;
    notice(result.metrics.coverage < .97 ? 'Some drawn cells cannot join a snake. Connect isolated cells for a fuller board.' : result.targetMatched ? 'A solvable arrangement matches your target. Step through it or test play.' : `Closest arrangement measures ${result.metrics.difficulty}, not ${difficulty}.`);
  } catch (error) { notice(error.message); } finally { generating = false; E('generate-arrows').disabled = false; refresh({saveAfter: true}); }
};
E('undo-edit').onclick = () => { if (draft.undo()) { solvingStep = 0; refresh({saveAfter: true}); } };
E('redo-edit').onclick = () => { if (draft.redo()) { solvingStep = 0; refresh({saveAfter: true}); } };
E('clear-layout').onclick = () => { if (generating) return; draft.checkpoint(); draft.mask = []; draft.arrows = []; solvingStep = 0; refresh({saveAfter: true}); };
E('new-draft').onclick = () => { if (generating) return; save(false); loadDocument(customDocument({cols: 12, rows: 14, mask: [], arrows: []}, {name: 'My puzzle'})); notice('A blank canvas. Draw a layout or apply a template.'); };
E('copy-campaign').onclick = () => {
  if (generating) return;
  try {
    const n = Number(E('campaign-source').value), level = prepareSnakeLevel(generateLevel(n));
    save(false);
    loadDocument(customDocument(level, {name: `Level ${n} variation`, targetDifficulty: level.difficulty}));
    notice(`Copied level ${n}. Campaign progress is unchanged.`);
  } catch (error) { notice(error.message); }
};
E('save-draft').onclick = () => save();
E('load-draft').onclick = () => { if (generating) return; const doc = loadCustomLevels().find(x => x.id === E('saved-levels').value); if (doc) { save(false); loadDocument(doc); notice('Draft loaded.'); } };
E('level-name').oninput = autoSave;
E('target-difficulty').onchange = () => { if (!generating) refresh({saveAfter: true}); };
E('solve-step').oninput = () => { solvingStep = Number(E('solve-step').value); refresh(); };
function exportFile(text, name) { const url = URL.createObjectURL(new Blob([text], {type: 'application/json'})), a = document.createElement('a'); a.href = url; a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(url), 1000); }
E('export-level').onclick = () => { try { const doc = documentValue(); exportFile(exportCustomDocument(doc), `${doc.name.replace(/[^a-z0-9]+/gi, '-').toLowerCase() || 'puzzle'}.json`); notice('Validated level exported.'); } catch (error) { notice(error.message); } };
E('import-level').onchange = async () => {
  const file = E('import-level').files?.[0];
  if (!file || generating) return;
  try {
    if (file.size > 2000000) throw new Error('Use a JSON file smaller than 2 MB.');
    const doc = readCustomDocument(await file.text());
    save(false);
    loadDocument(doc);
    save(false);
    notice('Imported. Check the inspector before testing.');
  } catch (error) { notice(`Import failed: ${error.message}`); } finally { E('import-level').value = ''; }
};
E('play-in-game').onclick = () => { if (metrics.solvable && save(false)) location.href = `./?custom=${encodeURIComponent(draftId)}`; };

function renderPreviewTray() {
  const host = E('preview-tray');
  if (!host || !previewState) return;
  host.innerHTML = Array.from({length: TRAY_CAPACITY}, (_, i) => {
    const item = previewState.tray[i];
    return `<div class="tray-slot${item ? ' filled' : ''}" data-slot="${i}">${item ? miniSnakeMarkup(item.color) : ''}</div>`;
  }).join('');
  E('preview-tray-badge').textContent = `Tray ${previewState.tray.length}/${TRAY_CAPACITY}`;
}
function updatePreview() {
  renderPreviewTray();
  E('close-preview').disabled = previewBusy;
  E('preview-reset').disabled = previewBusy;
  E('preview-hint').disabled = previewBusy || !previewState.hints || previewState.won || previewState.lost;
}
function resetPreview() {
  previewBusy = false;
  previewState = new SnakeJamState({...draft.snapshot(), number: 0, custom: true, difficulty: metrics.difficulty});
  previewRenderer.render(previewState);
  E('preview-status').textContent = 'Tap an unblocked snake to send it into the tray.';
  updatePreview();
}
E('test-play').onclick = () => { if (!metrics.solvable) return; resetPreview(); E('preview-modal').showModal(); };
async function testSnake(id) {
  if (!E('preview-modal').open || previewBusy || previewState.won || previewState.lost) return;
  const result = previewState.attempt(id);
  if (result.type === 'missing' || result.type === 'finished') return;
  previewBusy = true;
  updatePreview();
  if (result.type === 'blocked') {
    await previewRenderer.blocked(id, result.blocker, editorReduced(), () => {
      E('preview-status').textContent = 'Blocked! Clear the snake in front first.';
    });
    previewBusy = false;
    updatePreview();
    return;
  }
  await previewRenderer.escape(result.snake, editorReduced());
  previewBusy = false;
  if (previewState.won) {
    await previewRenderer.complete(editorReduced());
    E('preview-status').textContent = 'Every snake cleared. Your puzzle is solved.';
  } else if (previewState.lost) {
    E('preview-status').textContent = 'Tray is full! Restart the test to try again.';
  } else if (result.matched.length) {
    E('preview-status').textContent = `Match 3! ${previewState.remaining.length} snakes remain.`;
  } else {
    E('preview-status').textContent = `${previewState.remaining.length} snakes remain · Tray ${previewState.tray.length}/${TRAY_CAPACITY}.`;
  }
  updatePreview();
}
E('preview-board').addEventListener('click', e => { const piece = e.target.closest('.snake-piece'); if (piece) testSnake(Number(piece.dataset.id)); });
E('preview-board').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { const piece = e.target.closest('.snake-piece'); if (piece) { e.preventDefault(); testSnake(Number(piece.dataset.id)); } } });
E('preview-hint').onclick = () => { const snake = previewState.hint(); if (snake) previewRenderer.highlight(snake.id); updatePreview(); };
E('preview-reset').onclick = resetPreview;
E('preview-fit').onclick = () => previewRenderer.fit();
E('close-preview').onclick = () => { if (!previewBusy) E('preview-modal').close(); };
E('preview-modal').addEventListener('cancel', event => { if (previewBusy) event.preventDefault(); });
document.addEventListener('keydown', event => {
  if (generating || E('preview-modal').open || ['INPUT', 'SELECT', 'TEXTAREA'].includes(event.target.tagName)) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') { event.preventDefault(); (event.shiftKey ? E('redo-edit') : E('undo-edit')).click(); }
  else if (['1', '2', '3', '4'].includes(event.key)) document.querySelector(`[data-tool="${['paint', 'erase', 'arrow', 'remove'][Number(event.key) - 1]}"]`).click();
});
const query = new URLSearchParams(location.search), saved = loadCustomLevels();
savedOptions();
if (query.has('source')) {
  try {
    const n = Number(query.get('source')), level = prepareSnakeLevel(generateLevel(n));
    loadDocument(customDocument(level, {name: `Level ${n} variation`, targetDifficulty: level.difficulty}));
  } catch { refresh(); }
} else if (query.has('draft') && saved.some(d => d.id === query.get('draft'))) loadDocument(saved.find(d => d.id === query.get('draft')));
else refresh();
