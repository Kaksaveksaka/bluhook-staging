import { CAMPAIGN } from './campaign.js';
import { FABRICS, DIRECTIONS, MAX_ROLLS, analyzePuzzle, compilePuzzle, createPuzzle, fabricCells, rollAnchor, puzzleFromHash, puzzleHash } from './fabric-engine.js';
import { createFabricBoard, fabricIcon, fabricSwatch } from './fabric-view.js';
import { generateFabricPuzzle } from './fabric-generator.js';

const byId = id => document.getElementById(id);
const editorKey = 'bluhook-unroll-workshop-v1';
const grid = byId('draw-overlay');
const layerForm = byId('layer-edit');
const slider = byId('solution');
const playUrl = document.querySelector('.brand').getAttribute('href');
const passedLevel = Number(new URLSearchParams(location.search).get('level'));
const campaignIndex = Number.isInteger(passedLevel) && passedLevel >= 1 && passedLevel <= CAMPAIGN.length ? passedLevel - 1 : 0;
const past = [];
const future = [];
let working = puzzleFromHash() || readDraft() || structuredClone(CAMPAIGN[campaignIndex]);
let selected = working.rolls[0]?.id;
let editorBoard;
let report;
let drawing;
let pendingCorner;

function editorMessage(message = '', error = false) {
  byId('editor-status').textContent = message;
  byId('editor-status').toggleAttribute('data-error', error);
}

function validateRoll({ id, direction, x, y, w, h }, size) {
  if (!Object.hasOwn(FABRICS, id) || !Object.hasOwn(DIRECTIONS, direction) || ![x, y, w, h].every(Number.isInteger) ||
      Math.min(x, y) < 0 || Math.min(w, h) < 1 || x + w > size || y + h > size) {
    throw new Error('The whole roll needs to fit on the grid.');
  }
  const length = direction === 'E' || direction === 'W' ? w : h;
  if (length < 2) throw new Error('A fabric needs at least two cells in its unroll direction.');
}

function readDraft() {
  try {
    const data = JSON.parse(localStorage.getItem(editorKey));
    if (!data || !Array.isArray(data.rolls)) return null;
    if (data.rolls.length >= 2) return createPuzzle(data);
    if (!Number.isInteger(data.size) || data.size < 5 || data.size > 12 || typeof data.title !== 'string') return null;
    data.rolls.forEach(roll => validateRoll(roll, data.size));
    return data;
  } catch { return null; }
}

function storeDraft() {
  try { localStorage.setItem(editorKey, JSON.stringify(working)); }
  catch { return false; }
  return true;
}

function commitEditor(next, id = selected) {
  past.push(working);
  if (past.length > 80) past.shift();
  future.length = 0;
  working = next;
  selected = id;
  storeDraft();
  refreshEditor();
}

function fillOptions(select, options, value = select.value) {
  select.replaceChildren(...Object.entries(options).map(([key, label]) => new Option(label, key)));
  if (Object.hasOwn(options, value)) select.value = value;
}

function refreshEditor() {
  pendingCorner = null;
  editorMessage();
  byId('pattern-name').value = working.title;
  byId('size').value = working.size;
  byId('draft-label').textContent = `${working.rolls.length} / ${MAX_ROLLS} rolls`;
  const available = Object.fromEntries(Object.entries(FABRICS).filter(([id]) => !working.rolls.some(roll => roll.id === id)));
  fillOptions(byId('new-fabric'), available);
  byId('new-fabric').disabled = working.rolls.length === MAX_ROLLS;
  byId('add-roll').disabled = working.rolls.length === MAX_ROLLS;
  byId('undo-edit').disabled = past.length === 0;
  byId('redo-edit').disabled = future.length === 0;
  if (!working.rolls.some(roll => roll.id === selected)) selected = working.rolls[0]?.id;
  refreshLayers();
  const found = working.rolls.length >= 2 ? analyzePuzzle(compilePuzzle(working)) : null;
  report = found;
  editorBoard = createFabricBoard(byId('edit-board'), working);
  grid.style.setProperty('--size', working.size);
  grid.replaceChildren(...Array.from({ length: working.size ** 2 }, () => document.createElement('i')));
  const hidden = found ? working.rolls.filter((_, index) => found.visible[index] === 0) : [];
  const canPublish = found && hidden.length === 0;
  const tier = byId('editor-tier');
  tier.textContent = found?.tier || 'Draft';
  tier.dataset.tier = found?.tier || '';
  byId('stat-open').textContent = found?.opening ?? '—';
  byId('stat-chain').textContent = found?.chain ?? '—';
  byId('stat-orders').textContent = found?.orders.toLocaleString() ?? '—';
  byId('stat-constraints').textContent = found?.dependencies.length ?? '—';
  const analysisText = !found ? 'Add at least two rolls to analyze a pattern.' : hidden.length ?
    `Expose at least one cell of ${hidden.map(roll => FABRICS[roll.id]).join(', ')} before testing or exporting.` :
    found.dependencies.map(([lower, upper]) => `${FABRICS[working.rolls[lower].id]} → ${FABRICS[working.rolls[upper].id]}`).join(' · ') || 'Every roll can go down in any order.';
  byId('analysis-note').textContent = analysisText;
  byId('test-play').setAttribute('aria-disabled', String(!canPublish));
  byId('test-play').href = canPublish ? `${playUrl}${puzzleHash(createPuzzle(working))}` : '#';
  byId('export-level').disabled = !canPublish;
  slider.disabled = !report;
  slider.max = working.rolls.length;
  slider.value = slider.max;
  updateSolution();
}

function refreshLayers() {
  const rows = working.rolls.map((roll, index) => {
    const row = document.createElement('div');
    row.className = 'layer-row';
    const choose = document.createElement('button');
    choose.type = 'button';
    choose.className = 'layer-select';
    choose.setAttribute('aria-pressed', String(selected === roll.id));
    const direction = document.createElement('small');
    direction.textContent = DIRECTIONS[roll.direction];
    choose.append(fabricSwatch(roll.id), `${index + 1}. ${FABRICS[roll.id]}`, direction);
    choose.addEventListener('click', () => {
      selected = roll.id;
      refreshLayers();
      byId('layer-list').children[index].firstElementChild.focus();
    });
    row.append(choose);
    for (const [shift, icon, disabled] of [[1, 'up', index === working.rolls.length - 1], [-1, 'down', index === 0]]) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'layer-shift';
      button.setAttribute('aria-label', `Move ${FABRICS[roll.id]} ${shift === 1 ? 'above' : 'below'} the adjacent layer`);
      button.innerHTML = fabricIcon(icon);
      button.disabled = disabled;
      button.addEventListener('click', () => {
        const rolls = [...working.rolls];
        [rolls[index], rolls[index + shift]] = [rolls[index + shift], rolls[index]];
        commitEditor({ ...working, rolls }, roll.id);
        byId('layer-list').children[index + shift].firstElementChild.focus();
      });
      row.append(button);
    }
    return row;
  });
  byId('layer-list').replaceChildren(...rows);
  const active = working.rolls.find(roll => roll.id === selected);
  layerForm.hidden = !active;
  if (!active) return;
  const used = new Set(working.rolls.map(roll => roll.id));
  fillOptions(byId('layer-fabric'), Object.fromEntries(Object.entries(FABRICS).filter(([id]) => id === active.id || !used.has(id))), active.id);
  byId('layer-direction').value = active.direction;
  for (const name of ['x', 'y', 'w', 'h']) {
    layerForm.elements[name].max = working.size;
    layerForm.elements[name].value = active[name] + Number(name === 'x' || name === 'y');
  }
}

function updateSolution() {
  const depth = Number(slider.value);
  const sequence = report?.order || working.rolls.map((_, index) => index);
  editorBoard.render(sequence.slice(0, depth));
  byId('solution-step').textContent = `${depth} / ${working.rolls.length}`;
  const next = working.rolls[sequence[depth]];
  byId('solution-note').textContent = !report ? 'Available when the draft has two rolls.' : next ? `Next in this solution: ${FABRICS[next.id]}.` : 'Completed target swatch.';
}

function editorPoint(event) {
  const box = grid.getBoundingClientRect();
  const { size } = working;
  const col = Math.min(size - 1, Math.max(0, Math.floor((event.clientX - box.left) * size / box.width)));
  const row = Math.min(size - 1, Math.max(0, Math.floor((event.clientY - box.top) * size / box.height)));
  return { x: col, y: row };
}

function rollRectangle(start, end) {
  return { x: Math.min(start.x, end.x), y: Math.min(start.y, end.y), w: Math.abs(start.x - end.x) + 1, h: Math.abs(start.y - end.y) + 1 };
}

function shadeRectangle(start, end) {
  const cells = start ? new Set(fabricCells(working.size, rollRectangle(start, end))) : new Set();
  Array.from(grid.children).forEach((cell, index) => cell.classList.toggle('draw-highlight', cells.has(index)));
}

function appendRoll(rectangle) {
  const id = byId('new-fabric').value;
  const direction = byId('new-direction').value;
  const roll = { ...rectangle, id, direction };
  try {
    validateRoll(roll, working.size);
    commitEditor({ ...working, rolls: [...working.rolls, roll] }, id);
  } catch (error) { editorMessage(error.message, true); }
}

grid.addEventListener('pointerdown', event => {
  if (event.button !== 0 || working.rolls.length === MAX_ROLLS) return;
  grid.setPointerCapture(event.pointerId);
  const point = editorPoint(event);
  drawing = { start: point, pointerId: event.pointerId };
  shadeRectangle(pendingCorner || point, point);
});
grid.addEventListener('pointermove', event => {
  if (drawing?.pointerId === event.pointerId) shadeRectangle(pendingCorner || drawing.start, editorPoint(event));
});
grid.addEventListener('pointercancel', () => { drawing = null; pendingCorner = null; shadeRectangle(); });
grid.addEventListener('pointerup', event => {
  if (drawing?.pointerId !== event.pointerId) return;
  const end = editorPoint(event);
  const start = pendingCorner || drawing.start;
  drawing = null;
  if (!pendingCorner && start.x === end.x && start.y === end.y) {
    pendingCorner = start;
    editorMessage('Select the opposite corner of the fabric.');
    return;
  }
  pendingCorner = null;
  shadeRectangle();
  appendRoll(rollRectangle(start, end));
});

byId('add-roll').addEventListener('click', () => {
  const vertical = ['N', 'S'].includes(byId('new-direction').value);
  const occupied = new Set(working.rolls.flatMap(roll => fabricCells(working.size, rollAnchor(roll))));
  const w = vertical ? 1 : 2;
  const h = vertical ? 2 : 1;
  let point;
  for (let y = 0; y <= working.size - h && !point; y++) for (let x = 0; x <= working.size - w && !point; x++) {
    if (fabricCells(working.size, { x, y, w, h }).every(cell => !occupied.has(cell))) point = { x, y };
  }
  appendRoll({ ...(point || { x: 0, y: 0 }), w, h });
});

layerForm.addEventListener('submit', event => {
  event.preventDefault();
  const fields = new FormData(layerForm);
  const roll = { id: fields.get('id'), direction: fields.get('direction'), x: Number(fields.get('x')) - 1, y: Number(fields.get('y')) - 1, w: Number(fields.get('w')), h: Number(fields.get('h')) };
  try {
    validateRoll(roll, working.size);
    commitEditor({ ...working, rolls: working.rolls.map(item => item.id === selected ? roll : item) }, roll.id);
  } catch (error) { editorMessage(error.message, true); }
});
byId('remove-roll').addEventListener('click', () => commitEditor({ ...working, rolls: working.rolls.filter(roll => roll.id !== selected) }));
byId('size').addEventListener('change', event => {
  const size = Number(event.target.value);
  try {
    if (!Number.isInteger(size) || size < 5 || size > 12) throw new Error('Use a grid size from 5 to 12.');
    working.rolls.forEach(roll => validateRoll(roll, size));
    commitEditor({ ...working, size });
  } catch (error) { event.target.value = working.size; editorMessage(error.message, true); }
});
byId('pattern-name').addEventListener('change', event => commitEditor({ ...working, title: event.target.value.trim() || 'Untitled pattern' }));
byId('new-draft').addEventListener('click', () => commitEditor({ title: 'Untitled pattern', size: working.size, rolls: [] }));
byId('copy-level').addEventListener('click', () => commitEditor(structuredClone(CAMPAIGN[Number(byId('campaign-copy').value)])));
byId('undo-edit').addEventListener('click', () => { future.push(working); working = past.pop(); storeDraft(); refreshEditor(); });
byId('redo-edit').addEventListener('click', () => { past.push(working); working = future.pop(); storeDraft(); refreshEditor(); });
byId('test-play').addEventListener('click', event => {
  if (event.currentTarget.getAttribute('aria-disabled') === 'true') event.preventDefault();
});
slider.addEventListener('input', updateSolution);

byId('generate').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const settings = new FormData(form);
  const size = working.size;
  const go = form.querySelector('button');
  go.disabled = true;
  editorMessage('Generating a pattern…');
  setTimeout(() => {
    const openings = settings.get('openings');
    const pattern = generateFabricPuzzle({ size, count: Number(settings.get('count')), minChain: Number(settings.get('chain')),
      maxOrders: Number(settings.get('orders')), seed: Number(settings.get('seed')), openings: openings ? Number(openings) : undefined });
    go.disabled = false;
    if (!pattern) { editorMessage('This seed found no pattern within the requested limits. Adjust the seed, grid, or constraints.', true); return; }
    commitEditor(pattern);
    editorMessage('Generated a pattern within the requested limits.');
  }, 40);
});

const fileInput = byId('file-input');
byId('import-level').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files[0];
  fileInput.value = '';
  if (!file) return;
  try {
    if (file.size > 24000) throw new Error('Choose a single Unroll It! pattern JSON file.');
    const imported = createPuzzle(JSON.parse(await file.text()));
    commitEditor(imported);
    editorMessage(`Imported ${imported.title}.`);
  } catch (error) { editorMessage(`Could not import the pattern. ${error.message}`, true); }
});
byId('export-level').addEventListener('click', () => {
  const payload = new Blob([JSON.stringify(createPuzzle(working), null, 2) + '\n'], { type: 'application/json' });
  const link = document.createElement('a');
  link.download = `${working.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'unroll-pattern'}.json`;
  link.href = URL.createObjectURL(payload);
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});

fillOptions(byId('new-direction'), DIRECTIONS, 'E');
fillOptions(byId('layer-direction'), DIRECTIONS);
byId('campaign-copy').append(...CAMPAIGN.map((puzzle, index) => new Option(`${index + 1}. ${puzzle.title}`, String(index))));
byId('campaign-copy').value = String(campaignIndex);
byId('back-to-game').href = playUrl;
storeDraft();
refreshEditor();
