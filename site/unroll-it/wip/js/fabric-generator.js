import { analyzePuzzle, compilePuzzle, fabricCells, rollAnchor, FABRICS, MAX_ROLLS } from './fabric-engine.js';

function seededRandom(seed) {
  let state = seed >>> 0;
  return limit => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 4294967296 * limit);
  };
}

export function arrangementKey(puzzle) {
  return puzzle.rolls.map(({ x, y, w, h, direction }) => `${x},${y},${w},${h},${direction}`).join('|');
}

export function generateFabricPuzzle({ size = 7, count = 4, minChain = 2, maxChain = count, maxOrders = Infinity, openings, minCrossings = 1,
  minPressure = 0, maxPressure = Infinity,
  seed = 1, title = 'Studio sample', exclude = new Set(), attempts = 3200 } = {}) {
  if (!Number.isInteger(size) || size < 5 || size > 12 || !Number.isInteger(count) || count < 2 || count > MAX_ROLLS || minChain > count) return null;
  const pick = seededRandom(seed);
  const palette = Object.keys(FABRICS);
  for (let attempt = 0; attempt < attempts; attempt++) {
    const occupied = new Set();
    const anchors = new Set();
    const rolls = [];
    const colors = [...palette];
    const initialVertical = pick(2);
    for (let index = 0; index < count; index++) {
      const vertical = (index + initialVertical) % 2 === 1;
      for (let trial = 0; trial < 30; trial++) {
        const breadth = 1 + pick(count < 4 ? 3 : 2);
        const length = Math.min(size, 3 + pick(size - 2));
        const [w, h] = vertical ? [breadth, length] : [length, breadth];
        const x = pick(size - w + 1);
        const y = pick(size - h + 1);
        const direction = vertical ? ['N', 'S'][pick(2)] : ['E', 'W'][pick(2)];
        const roll = { id: colors[0], x, y, w, h, direction };
        const anchor = fabricCells(size, rollAnchor(roll));
        if (anchor.some(cell => anchors.has(cell))) continue;
        const cells = fabricCells(size, roll);
        if (index > 0 && !cells.some(cell => occupied.has(cell))) continue;
        roll.id = colors.splice(pick(colors.length), 1)[0];
        rolls.push(roll);
        for (const cell of cells) occupied.add(cell);
        for (const cell of anchor) anchors.add(cell);
        break;
      }
      if (rolls.length !== index + 1) break;
    }
    if (rolls.length !== count) continue;
    const puzzle = { title, size, rolls };
    if (exclude.has(arrangementKey(puzzle))) continue;
    const model = compilePuzzle(puzzle);
    const analysis = analyzePuzzle(model);
    if (analysis.visible.some(cells => cells < 1) || analysis.chain < minChain || analysis.chain > maxChain ||
        analysis.pressure < minPressure || analysis.pressure >= maxPressure || analysis.orders > maxOrders ||
        (openings !== undefined && analysis.opening !== openings)) continue;
    const horizontal = roll => roll.direction === 'E' || roll.direction === 'W';
    const crossings = analysis.dependencies.filter(([a, b]) => horizontal(rolls[a]) !== horizontal(rolls[b])).length;
    if (crossings >= minCrossings) return puzzle;
  }
  return null;
}
