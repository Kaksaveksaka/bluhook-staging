export const FABRICS = Object.freeze({
  lilac: 'Lavender', coral: 'Guava', butter: 'Buttercup', mint: 'Mint',
  blue: 'Cornflower', berry: 'Mulberry', peach: 'Apricot', leaf: 'Fern',
  ink: 'Indigo', rose: 'Petal'
});

export const DIRECTIONS = Object.freeze({ E: 'Right', S: 'Down', W: 'Left', N: 'Up' });
export const MAX_ROLLS = Object.keys(FABRICS).length;

export function createPuzzle(input) {
  if (!input || !Number.isInteger(input.size) || input.size < 5 || input.size > 12) {
    throw new Error('Use a grid size from 5 to 12.');
  }
  const { size } = input;
  if (!Array.isArray(input.rolls) || input.rolls.length < 2 || input.rolls.length > MAX_ROLLS) {
    throw new Error(`Use 2 to ${MAX_ROLLS} rolls.`);
  }
  const seen = new Set();
  const rolls = input.rolls.map(roll => {
    if (!roll || !Object.hasOwn(FABRICS, roll.id) || seen.has(roll.id) || !Object.hasOwn(DIRECTIONS, roll.direction)) {
      throw new Error('Each roll needs a different fabric and a compass direction.');
    }
    const { id, direction, x, y, w, h } = roll;
    const length = direction === 'E' || direction === 'W' ? w : h;
    if (![x, y, w, h].every(Number.isInteger) || Math.min(x, y) < 0 || Math.min(w, h) < 1 || x + w > size || y + h > size || length < 2) {
      throw new Error(`${FABRICS[id]} needs to fit on the grid and unroll for at least two cells.`);
    }
    seen.add(id);
    return { id, direction, x, y, w, h };
  });
  const title = typeof input.title === 'string' ? input.title.trim().slice(0, 48) : '';
  return { title: title || 'Untitled pattern', size, rolls };
}

export function fabricCells(size, { x, y, w, h }) {
  const cells = [];
  for (let row = y; row < y + h; row++) {
    for (let col = x; col < x + w; col++) cells.push(row * size + col);
  }
  return cells;
}

export function rollAnchor(roll) {
  const { direction, x, y, w, h } = roll;
  if (direction === 'E') return { x, y, w: 1, h };
  if (direction === 'W') return { x: x + w - 1, y, w: 1, h };
  if (direction === 'N') return { x, y: y + h - 1, w, h: 1 };
  return { x, y, w, h: 1 };
}

export function compilePuzzle(puzzle) {
  const { size, rolls } = puzzle;
  const cells = rolls.map(roll => fabricCells(size, roll));
  const covering = new Uint16Array(size * size);
  const target = new Int8Array(size * size).fill(-1);
  const prereqs = new Uint16Array(rolls.length);
  cells.forEach((footprint, index) => {
    for (const cell of footprint) {
      target[cell] = index;
      covering[cell] |= 1 << index;
    }
  });
  for (let cell = 0; cell < target.length; cell++) {
    const top = target[cell];
    if (top >= 0) prereqs[top] |= covering[cell] & ~(1 << top);
  }
  return { puzzle, cells, target, covering, prereqs, all: (1 << rolls.length) - 1 };
}

export function analyzePuzzle(model) {
  const { puzzle, target, prereqs, all } = model;
  const visible = puzzle.rolls.map(() => 0);
  for (const index of target) if (index >= 0) visible[index]++;

  const depths = [];
  const ancestors = [];
  const dependencies = [];
  for (let upper = 0; upper < prereqs.length; upper++) {
    const parents = puzzle.rolls.map((_, index) => index).filter(index => prereqs[upper] & (1 << index));
    depths.push(1 + Math.max(0, ...parents.map(index => depths[index])));
    ancestors.push(parents.reduce((mask, index) => mask | (1 << index) | ancestors[index], 0));
    const indirect = parents.reduce((mask, index) => mask | ancestors[index], 0);
    for (const lower of parents) if (!(indirect & (1 << lower))) dependencies.push([lower, upper]);
  }

  const ways = new Uint32Array(all + 1);
  const order = [];
  ways[all] = 1;
  for (let mask = all - 1; mask >= 0; mask--) {
    for (const index of availableRolls(model, mask)) ways[mask] += ways[mask | (1 << index)];
  }
  for (let mask = 0; mask < all;) {
    const next = availableRolls(model, mask)[0];
    order.push(next);
    mask |= 1 << next;
  }

  const count = prereqs.length;
  const opening = availableRolls(model).length;
  const chain = Math.max(...depths);
  // Compare the legal orders against the permutations players could reasonably try.
  const permutations = puzzle.rolls.reduce((total, _, index) => total * (index + 1), 1);
  const pressure = Math.log2(permutations / ways[0]);
  const tier = count <= 3 || pressure < 1.5 ? 'Easy' : pressure < 5 ? 'Medium' : pressure < 10 ? 'Hard' : 'Expert';
  return { visible, dependencies, order, opening, chain, orders: ways[0], pressure, tier };
}

export function availableRolls({ prereqs }, mask = 0) {
  const available = [];
  for (let index = 0; index < prereqs.length; index++) {
    if (!(mask & (1 << index)) && (prereqs[index] & mask) === prereqs[index]) available.push(index);
  }
  return available;
}

export function measurePattern({ cells, target }, stack) {
  const visible = new Int8Array(target.length).fill(-1);
  for (const index of stack) for (const cell of cells[index]) visible[cell] = index;
  let covered = 0;
  let matched = 0;
  for (let cell = 0; cell < target.length; cell++) {
    if (target[cell] < 0) continue;
    covered++;
    if (target[cell] === visible[cell]) matched++;
  }
  return { percent: Math.round(100 * matched / covered), solved: stack.length === cells.length && matched === covered };
}

export function nextFabricHint(model, stack) {
  let kept = 0;
  let rewind;
  for (const index of stack) {
    const needed = model.prereqs[index];
    if ((kept & needed) === needed) kept |= 1 << index;
    else rewind = index;
  }
  if (rewind !== undefined) {
    const above = stack.slice(stack.indexOf(rewind) + 1);
    const aboveMask = above.reduce((mask, index) => mask | (1 << index), 0);
    const cells = model.cells[rewind];
    // A buried layer has no tap target until a layer covering it is rewound.
    if (cells.every(cell => model.covering[cell] & aboveMask)) {
      rewind = above.findLast(index => cells.some(cell => model.covering[cell] & (1 << index)));
    }
    return { index: rewind, rewind: true };
  }
  const next = availableRolls(model, kept)[0];
  return next === undefined ? null : { index: next, rewind: false };
}

export function scorePattern(rollCount, moves) {
  if (moves === rollCount) return 3;
  return moves <= rollCount + 2 ? 2 : 1;
}

export function puzzleFromHash() {
  if (!location.hash.startsWith('#draft=')) return null;
  try { return createPuzzle(JSON.parse(decodeURIComponent(location.hash.slice(7)))); }
  catch { return null; }
}

export function puzzleHash(puzzle) {
  return `#draft=${encodeURIComponent(JSON.stringify(puzzle))}`;
}
