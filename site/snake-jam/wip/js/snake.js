import {PuzzleState, availableArrows} from './engine.js';
import {generatePuzzle, SHAPE_META} from './generator.js';

export const TRAY_CAPACITY = 5;
export const MAX_TRAY_CAPACITY = 6;
export const MATCH_SIZE = 3;
export const SNAKE_CAMPAIGN_SIZE = 500;

export const SNAKE_PALETTE = Object.freeze([
  Object.freeze({name: 'Berry',     fill: '#6c52e0', stripe: '#a38fff', dark: '#462ea8'}),
  Object.freeze({name: 'Coral',     fill: '#ff4f7d', stripe: '#ff96b2', dark: '#c72452'}),
  Object.freeze({name: 'Sunny',     fill: '#ffcb2b', stripe: '#ffea85', dark: '#c28800'}),
  Object.freeze({name: 'Mint',      fill: '#2ec98a', stripe: '#80f2c3', dark: '#158758'}),
  Object.freeze({name: 'Tangerine', fill: '#ff8636', stripe: '#ffc08f', dark: '#c2510c'}),
  Object.freeze({name: 'Sky',       fill: '#33a3f7', stripe: '#8cd0ff', dark: '#1169b0'})
]);

export const SNAKE_COLORS = Object.freeze(SNAKE_PALETTE.map(c => c.fill));

// Hand-crafted opening levels teaching the core loop step-by-step:
// L1: 3 bent snakes, 1 color -> tap to slither into tray -> 3 match & disappear
// L2: 6 bent snakes, 2 colors -> untangle & match 2 triples
// L3: 9 bent snakes, 3 colors -> Easy, gentle blocker freeing
// L4: 12 bent snakes, 3 colors (6 + 3 + 3) -> Easy, longer bends with comfortable tray margin
const SNAKE_OPENINGS = {
  1: {
    cols: 5, rows: 5, difficulty: 'Easy', lesson: 'Tap unblocked snakes to match 3 in the tray',
    snakes: [
      {id: 0, color: 0, cells: [[0, 1], [1, 1], [1, 0], [2, 0]]},
      {id: 1, color: 0, cells: [[2, 3], [2, 2], [2, 1]]},
      {id: 2, color: 0, cells: [[4, 3], [3, 3], [3, 4], [4, 4]]}
    ]
  },
  2: {
    cols: 6, rows: 6, difficulty: 'Easy', lesson: 'Match 3 of each color before the tray fills',
    snakes: [
      {id: 0, color: 0, cells: [[0, 1], [1, 1], [1, 0], [2, 0]]},
      {id: 1, color: 1, cells: [[3, 0], [4, 0], [4, 1], [5, 1]]},
      {id: 2, color: 0, cells: [[2, 1], [2, 2], [1, 2], [0, 2]]},
      {id: 3, color: 1, cells: [[3, 2], [4, 2], [4, 3], [5, 3]]},
      {id: 4, color: 0, cells: [[1, 3], [1, 4], [2, 4], [2, 5]]},
      {id: 5, color: 1, cells: [[3, 4], [4, 4], [4, 5], [5, 5]]}
    ]
  },
  3: {
    cols: 7, rows: 7, difficulty: 'Easy', lesson: 'Free blockers first to reach matching colors',
    snakes: [
      {id: 0, color: 0, cells: [[0, 1], [1, 1], [1, 0], [2, 0]]},
      {id: 1, color: 1, cells: [[4, 0], [5, 0], [5, 1], [6, 1]]},
      {id: 2, color: 2, cells: [[0, 3], [0, 2], [1, 2], [2, 2]]},
      {id: 3, color: 0, cells: [[3, 1], [3, 2], [4, 2], [4, 1]]},
      {id: 4, color: 1, cells: [[5, 2], [5, 3], [6, 3]]},
      {id: 5, color: 2, cells: [[2, 3], [3, 3], [3, 4], [3, 5]]},
      {id: 6, color: 0, cells: [[0, 5], [1, 5], [1, 4], [0, 4]]},
      {id: 7, color: 1, cells: [[4, 4], [5, 4], [5, 5], [6, 5]]},
      {id: 8, color: 2, cells: [[1, 6], [2, 6], [3, 6], [4, 6]]}
    ]
  },
  4: {
    cols: 8, rows: 8, difficulty: 'Easy', lesson: 'Clear matching triples cleanly across 12 snakes',
    snakes: [
      {id: 0,  color: 0, cells: [[0, 1], [1, 1], [1, 0], [2, 0]]},
      {id: 1,  color: 1, cells: [[5, 0], [6, 0], [6, 1], [7, 1]]},
      {id: 2,  color: 2, cells: [[0, 3], [0, 2], [1, 2], [2, 2]]},
      {id: 3,  color: 0, cells: [[3, 1], [3, 0], [4, 0]]},
      {id: 4,  color: 0, cells: [[4, 1], [4, 2], [5, 2], [5, 1]]},
      {id: 5,  color: 1, cells: [[6, 2], [6, 3], [7, 3]]},
      {id: 6,  color: 2, cells: [[2, 3], [3, 3], [3, 4], [2, 4]]},
      {id: 7,  color: 0, cells: [[4, 3], [4, 4], [5, 4], [5, 3]]},
      {id: 8,  color: 0, cells: [[0, 5], [1, 5], [1, 4], [0, 4]]},
      {id: 9,  color: 1, cells: [[6, 4], [6, 5], [7, 5]]},
      {id: 10, color: 2, cells: [[1, 6], [2, 6], [2, 7], [3, 7]]},
      {id: 11, color: 0, cells: [[4, 6], [5, 6], [6, 6], [6, 7]]}
    ]
  }
};

function seededRand(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// Compute a BFS wave-layered peel order so outer frontier snakes group naturally
// by unlock depth before deeper inner snakes.
function computeWavePeelOrder(arrows, cols, rows, seed = 1, waveJitter = 0) {
  const rand = seededRand(seed * 7919 + arrows.length * 31);
  let remaining = arrows.map(a => ({...a, unlockWave: 0}));
  const seenFree = new Set(availableArrows(remaining, cols, rows).map(a => a.id));
  let wave = 0;
  const order = [];
  while (remaining.length) {
    const free = availableArrows(remaining, cols, rows);
    if (!free.length) return null;
    for (const f of free) {
      if (!seenFree.has(f.id)) {
        seenFree.add(f.id);
        f.unlockWave = ++wave;
      }
    }
    free.sort((a, b) => (a.unlockWave - b.unlockWave) || (a.id - b.id));
    const windowSize = Math.min(free.length, 1 + Math.floor(rand() * (1 + waveJitter)));
    const chosen = free[Math.floor(rand() * windowSize)];
    order.push(chosen.id);
    remaining = remaining.filter(a => a.id !== chosen.id);
  }
  return order;
}

const GENTLE_PAIR_PATTERNS = [
  [0, 0, 1, 0, 1, 1],
  [0, 1, 0, 0, 1, 1]
];

// Safe 2-triple (6-snake) interleave patterns: every pattern keeps tray <= 4 before a match-3 pop.
const PAIR_PATTERNS = [
  [0, 0, 1, 0, 1, 1],
  [0, 1, 0, 1, 0, 1],
  [0, 1, 1, 0, 0, 1],
  [0, 0, 1, 1, 0, 1]
];

// Safe 3-triple (9-snake) interleave patterns: peak tray 5 only on the exact 3rd match-3 trigger.
const TRIPLE_PATTERNS = [
  [0, 1, 2, 0, 0, 1, 1, 2, 2],
  [0, 1, 0, 2, 0, 1, 2, 1, 2],
  [0, 1, 1, 2, 1, 0, 0, 2, 2]
];

const SNAKE_MILESTONE_SHAPES = [
  'crown', 'star', 'chess_rook', 'chess_queen', 'chess_king',
  'chess_knight', 'shield', 'rocket', 'chess_bishop', 'chess_knight'
];

const SNAKE_CORE_CYCLE = [
  'Easy', 'Normal', 'Normal', 'Easy', 'Hard',
  'Easy', 'Normal', 'Normal', 'Normal', 'Very Hard'
];

export function snakeDifficultyForLevel(n) {
  if (n <= 4) return 'Easy';
  if (n <= 6) return 'Normal';
  if (n === 7) return 'Easy';
  if (n <= 9) return 'Normal';
  if (n === 10) return 'Hard';
  if (n === 11) return 'Easy';
  if (n <= 13) return 'Normal';
  if (n === 14) return 'Easy';
  if (n === 15) return 'Hard';
  if (n === 16) return 'Easy';
  if (n <= 18) return 'Normal';
  if (n === 19) return 'Easy';
  if (n === 20) return 'Very Hard';
  if (n % 25 === 0) return 'Extreme';
  if ((n - 1) % 25 === 0) return 'Easy';
  if ((n + 1) % 50 === 0) return 'Normal';
  return SNAKE_CORE_CYCLE[(n - 21) % SNAKE_CORE_CYCLE.length];
}

function buildSnakeCampaignPlan() {
  const rng = seededRand(20261209);
  const allShapes = Object.keys(SHAPE_META);
  const seenCount = Object.fromEntries(allShapes.map(s => [s, 0]));
  const lastSeen = Object.fromEntries(allShapes.map(s => [s, -999]));

  const earlyShapes = {
    1: 'rectangle', 2: 'rectangle', 3: 'rectangle', 4: 'rectangle',
    5: 'cloud', 6: 'diamond', 7: 'rectangle', 8: 'hexagon', 9: 'circle',
    10: 'heart', 11: 'triangle', 12: 'clover', 13: 'crown', 14: 'house',
    15: 'butterfly', 16: 'bell', 17: 'fish', 18: 'hourglass', 19: 'mushroom', 20: 'cat'
  };

  const plan = [];
  for (let n = 1; n <= SNAKE_CAMPAIGN_SIZE; n++) {
    const difficulty = snakeDifficultyForLevel(n);
    let shape;
    if (earlyShapes[n]) {
      shape = earlyShapes[n];
    } else if (n % 25 === 0) {
      shape = SNAKE_MILESTONE_SHAPES[(n / 25 - 1) % SNAKE_MILESTONE_SHAPES.length];
    } else {
      const prev = plan[n - 2]?.shape;
      const cooldown = Math.max(3, 10 - Math.floor((n - 1) / 60));
      let pool = allShapes.filter(s => s !== prev);
      const cooled = pool.filter(s => n - lastSeen[s] >= cooldown);
      if (cooled.length) pool = cooled;
      const unseen = pool.filter(s => seenCount[s] === 0);
      if (unseen.length) {
        shape = unseen[Math.floor(rng() * unseen.length)];
      } else {
        const weights = pool.map(s => 1 / (1 + seenCount[s] * 0.25));
        const total = weights.reduce((a, b) => a + b, 0);
        let r = rng() * total;
        shape = pool[pool.length - 1];
        for (let i = 0; i < pool.length; i++) {
          r -= weights[i];
          if (r <= 0) { shape = pool[i]; break; }
        }
      }
    }
    plan.push({shape, difficulty});
    seenCount[shape]++;
    lastSeen[shape] = n;
  }
  return plan;
}

const SNAKE_CAMPAIGN_PLAN = buildSnakeCampaignPlan();

function targetSnakeCountForLevel(n, difficulty) {
  const ch = Math.floor((n - 1) / 50); // 0..9
  if (n <= 4) return n * 3;
  if (n <= 9) {
    if (difficulty === 'Easy') return 9;
    return n <= 6 ? 12 : 15;
  }
  if (n <= 20) {
    if (difficulty === 'Easy') return 12;
    if (difficulty === 'Normal') return n <= 13 ? 15 : 18;
    if (difficulty === 'Hard') return n === 10 ? 18 : 21;
    return 24;
  }
  if (difficulty === 'Easy') return 12 + Math.min(2, Math.floor(ch / 4)) * 3; // 12..18
  if (difficulty === 'Normal') return 15 + Math.min(5, Math.floor(ch / 2)) * 3; // 15..30
  if (difficulty === 'Hard') return 21 + Math.min(5, Math.floor(ch / 2)) * 3; // 21..36
  if (difficulty === 'Very Hard') return 27 + Math.min(5, Math.floor((ch + 1) / 2)) * 3; // 27..42
  return 27 + Math.min(9, Math.floor((n - 25) / 50)) * 3; // Extreme: 27 at L25, 33 at L50 .. 54 at L500
}

export function snakeLevelConfig(number) {
  if (!Number.isSafeInteger(number) || number < 1 || number > SNAKE_CAMPAIGN_SIZE) {
    throw new Error(`Choose level 1–${SNAKE_CAMPAIGN_SIZE}.`);
  }
  if (SNAKE_OPENINGS[number]) {
    const o = SNAKE_OPENINGS[number];
    return {
      number,
      cols: o.cols,
      rows: o.rows,
      shape: 'rectangle',
      difficulty: o.difficulty,
      lesson: o.lesson,
      targetSnakes: o.snakes.length,
      giant: false,
      large: false
    };
  }
  const {shape, difficulty} = SNAKE_CAMPAIGN_PLAN[number - 1];
  const targetSnakes = targetSnakeCountForLevel(number, difficulty);
  const fill = SHAPE_META[shape]?.fill ?? 0.65;
  const avgLen = difficulty === 'Easy' ? 4.2 : difficulty === 'Normal' ? 4.8 : difficulty === 'Hard' ? 5.2 : difficulty === 'Very Hard' ? 5.6 : 6.0;
  const desiredCells = (targetSnakes * avgLen) / Math.max(0.28, fill);
  const side = Math.max(7, Math.min(24, Math.ceil(Math.sqrt(desiredCells))));
  const cols = side;
  const rows = Math.min(26, Math.max(8, Math.round(side * 1.1)));
  return {
    number,
    cols,
    rows,
    shape,
    difficulty,
    targetSnakes,
    giant: Math.max(cols, rows) >= 18,
    large: Math.max(cols, rows) >= 14,
    lesson: difficulty === 'Extreme' ? 'Milestone boss puzzle' : difficulty === 'Very Hard' ? 'Plan tray colors carefully' : difficulty === 'Hard' ? 'Watch blocker layers' : 'Tap unblocked snakes'
  };
}

function assignWaveColors(arrows, cols, rows, difficulty, levelNum, attempt = 0) {
  const waveJitter = difficulty === 'Easy' ? 0 : difficulty === 'Normal' ? 2 : difficulty === 'Hard' ? 3 : difficulty === 'Very Hard' ? 4 : 5;
  const peelOrder = computeWavePeelOrder(arrows, cols, rows, levelNum + attempt * 37, waveJitter);
  if (!peelOrder || peelOrder.length < MATCH_SIZE) return {arrows, peelOrder: null};

  const keepCount = peelOrder.length - (peelOrder.length % MATCH_SIZE);
  const trimmedOrder = peelOrder.slice(0, keepCount);
  const keptSet = new Set(trimmedOrder);
  const keptArrows = arrows.filter(a => keptSet.has(a.id));

  const groupCount = keepCount / MATCH_SIZE;
  const maxColors = groupCount <= 1 ? 1 : groupCount === 2 ? 2 : groupCount === 3 ? 3 : groupCount <= 5 ? 4 : groupCount <= 8 ? 5 : SNAKE_PALETTE.length;
  let targetColors;
  if (difficulty === 'Easy') targetColors = levelNum <= 7 ? 3 : Math.min(maxColors, levelNum < 80 ? 3 : 4);
  else if (difficulty === 'Normal') targetColors = Math.min(maxColors, levelNum <= 6 ? 3 : levelNum < 60 ? 4 : 5);
  else if (difficulty === 'Hard') targetColors = Math.min(maxColors, levelNum < 30 ? 4 : 5);
  else targetColors = Math.min(maxColors, levelNum < 20 ? 5 : SNAKE_PALETTE.length);

  const rand = seededRand(levelNum * 13397 + keepCount * 97 + attempt * 4099);
  const groupColors = [];
  for (let g = 0; g < groupCount; g++) {
    let color = g < targetColors ? g : Math.floor(rand() * targetColors);
    if (g > 0 && targetColors > 1 && color === groupColors[g - 1]) {
      color = (color + 1 + Math.floor(rand() * (targetColors - 1))) % targetColors;
    }
    if (g > 1 && targetColors > 2 && color === groupColors[g - 2]) {
      color = (color + 1) % targetColors;
      if (color === groupColors[g - 1]) color = (color + 1) % targetColors;
    }
    groupColors.push(color);
  }
  const colorOffset = Math.floor(rand() * SNAKE_PALETTE.length);
  const shiftedColors = groupColors.map(c => (c + colorOffset) % SNAKE_PALETTE.length);

  const colorById = new Map();
  let g = 0;
  let pos = 0;
  while (g < groupCount) {
    const remainingGroups = groupCount - g;
    if (difficulty === 'Easy') {
      const col = shiftedColors[g];
      for (let i = 0; i < 3; i++) colorById.set(trimmedOrder[pos + i], col);
      g += 1;
      pos += 3;
    } else if (difficulty === 'Normal') {
      if (remainingGroups >= 3 && levelNum >= 12 && rand() < 0.25) {
        const pattern = TRIPLE_PATTERNS[Math.floor(rand() * TRIPLE_PATTERNS.length)];
        const cols3 = [shiftedColors[g], shiftedColors[g + 1], shiftedColors[g + 2]];
        for (let i = 0; i < 9; i++) colorById.set(trimmedOrder[pos + i], cols3[pattern[i]]);
        g += 3;
        pos += 9;
      } else if (remainingGroups >= 2) {
        const pattern = PAIR_PATTERNS[Math.floor(rand() * PAIR_PATTERNS.length)];
        const cols2 = [shiftedColors[g], shiftedColors[g + 1]];
        for (let i = 0; i < 6; i++) colorById.set(trimmedOrder[pos + i], cols2[pattern[i]]);
        g += 2;
        pos += 6;
      } else {
        const col = shiftedColors[g];
        for (let i = 0; i < 3; i++) colorById.set(trimmedOrder[pos + i], col);
        g += 1;
        pos += 3;
      }
    } else {
      const tripleChance = difficulty === 'Extreme' ? 0.88 : difficulty === 'Very Hard' ? 0.72 : 0.45;
      if (remainingGroups >= 3 && rand() < tripleChance) {
        const pattern = TRIPLE_PATTERNS[Math.floor(rand() * TRIPLE_PATTERNS.length)];
        const cols3 = [shiftedColors[g], shiftedColors[g + 1], shiftedColors[g + 2]];
        for (let i = 0; i < 9; i++) colorById.set(trimmedOrder[pos + i], cols3[pattern[i]]);
        g += 3;
        pos += 9;
      } else if (remainingGroups >= 2) {
        const pattern = PAIR_PATTERNS[Math.floor(rand() * PAIR_PATTERNS.length)];
        const cols2 = [shiftedColors[g], shiftedColors[g + 1]];
        for (let i = 0; i < 6; i++) colorById.set(trimmedOrder[pos + i], cols2[pattern[i]]);
        g += 2;
        pos += 6;
      } else {
        const col = shiftedColors[g];
        for (let i = 0; i < 3; i++) colorById.set(trimmedOrder[pos + i], col);
        g += 1;
        pos += 3;
      }
    }
  }

  return {
    arrows: keptArrows.map(a => ({
      id: a.id,
      color: colorById.get(a.id) ?? 0,
      cells: a.cells.map(c => [...c])
    })),
    peelOrder: trimmedOrder
  };
}

const SNAKE_LEVEL_CACHE = new Map();

function estimateGreedyWinRate(level, trials = 18) {
  const rand = seededRand((level.number ?? 1) * 997 + level.arrows.length * 13);
  const {cols, rows} = level;
  let wins = 0;
  for (let t = 0; t < trials; t++) {
    let rem = level.arrows;
    let tray = [];
    let won = false;
    while (rem.length) {
      const free = availableArrows(rem, cols, rows);
      if (!free.length) break;
      const counts = new Map();
      for (const item of tray) counts.set(item.color, (counts.get(item.color) ?? 0) + 1);
      free.sort((a, b) => ((counts.get(b.color) ?? 0) - (counts.get(a.color) ?? 0)) + (rand() - 0.5) * 0.4);
      const chosen = free[0];
      rem = rem.filter(a => a.id !== chosen.id);
      const {tray: inserted} = insertGroupedTray(tray, {id: chosen.id, color: chosen.color});
      const match = findTrayMatch(inserted, chosen.color);
      if (match) {
        const drop = new Set(match.indices);
        tray = inserted.filter((_, i) => !drop.has(i));
      } else {
        tray = inserted;
        if (tray.length >= TRAY_CAPACITY) break;
      }
    }
    if (!rem.length && tray.length < TRAY_CAPACITY) won = true;
    if (won) wins++;
  }
  return wins / trials;
}

const TARGET_WIN_BANDS = {
  Easy: [0.85, 1.0],
  Normal: [0.68, 0.92],
  Hard: [0.42, 0.72],
  'Very Hard': [0.22, 0.48],
  Extreme: [0.15, 0.38]
};

export function generateSnakeLevel(number) {
  if (!Number.isSafeInteger(number) || number < 1 || number > SNAKE_CAMPAIGN_SIZE) {
    throw new Error(`Choose level 1–${SNAKE_CAMPAIGN_SIZE}.`);
  }
  if (SNAKE_LEVEL_CACHE.has(number)) {
    const cached = SNAKE_LEVEL_CACHE.get(number);
    return {
      ...cached,
      mask: cached.mask?.map(c => [...c]),
      arrows: cached.arrows.map(a => ({id: a.id, color: a.color, cells: a.cells.map(c => [...c])})),
      peelHintOrder: cached.peelHintOrder ? [...cached.peelHintOrder] : undefined
    };
  }

  if (SNAKE_OPENINGS[number]) {
    const opening = SNAKE_OPENINGS[number];
    const mask = Array.from({length: opening.cols * opening.rows}, (_, i) => [i % opening.cols, Math.floor(i / opening.cols)]);
    const built = {
      number,
      cols: opening.cols,
      rows: opening.rows,
      shape: 'rectangle',
      mask,
      difficulty: opening.difficulty,
      lesson: opening.lesson,
      presentationScale: number <= 2 ? 0.92 : 1,
      minCellPixels: 0,
      arrows: opening.snakes.map(s => ({id: s.id, color: s.color, cells: s.cells.map(c => [...c])})),
      snakePrepared: true
    };
    SNAKE_LEVEL_CACHE.set(number, built);
    return generateSnakeLevel(number);
  }

  const cfg = snakeLevelConfig(number);
  const {difficulty, shape, targetSnakes} = cfg;
  const isHard = difficulty === 'Hard' || difficulty === 'Very Hard' || difficulty === 'Extreme';
  const [bandLo, bandHi] = TARGET_WIN_BANDS[difficulty] ?? [0.65, 0.95];
  const minLength = 3;
  const maxLength = difficulty === 'Easy' ? 5 : difficulty === 'Normal' ? 6 : difficulty === 'Hard' ? 7 : difficulty === 'Very Hard' ? 8 : 9;

  let bestLevel = null;
  let bestCost = Infinity;
  const maxGeoAttempts = isHard ? 4 : 3;
  for (let attempt = 0; attempt < maxGeoAttempts; attempt++) {
    const grow = attempt > 1 ? attempt - 1 : 0;
    const cols = Math.min(26, cfg.cols + grow);
    const rows = Math.min(28, cfg.rows + grow);
    const raw = generatePuzzle({
      number,
      cols,
      rows,
      shape,
      minLength,
      maxLength,
      minRun: 1,
      maxRun: difficulty === 'Easy' ? 3 : 4,
      straightBias: difficulty === 'Easy' ? 0.42 : 0.48,
      braided: difficulty !== 'Easy',
      rootBudget: difficulty === 'Easy' ? 6 : difficulty === 'Normal' ? 4 : difficulty === 'Hard' ? 3 : 2,
      chainStrength: difficulty === 'Easy' ? 0.25 : difficulty === 'Normal' ? 0.45 : difficulty === 'Hard' ? 0.68 : 0.82,
      seed: number * 7919 + 313 + attempt * 104729,
      candidatePaths: attempt === 0 ? 6 : 8
    });

    const waveJitter = difficulty === 'Easy' ? 0 : difficulty === 'Normal' ? 2 : difficulty === 'Hard' ? 3 : difficulty === 'Very Hard' ? 4 : 5;
    const baseOrder = computeWavePeelOrder(raw.arrows, cols, rows, number + attempt * 17, waveJitter);
    if (!baseOrder || baseOrder.length < MATCH_SIZE) continue;

    // Trim excess tail snakes (preserving blocker-free peel prefix) to match targetSnakes cleanly.
    const maxCap = Math.min(baseOrder.length, targetSnakes + (isHard ? 3 : 0));
    const keepCount = maxCap - (maxCap % MATCH_SIZE);
    if (keepCount < MATCH_SIZE) continue;

    const keptSet = new Set(baseOrder.slice(0, keepCount));
    const trimmedRaw = raw.arrows.filter(a => keptSet.has(a.id));

    const colorVariants = difficulty === 'Easy' ? 1 : isHard ? 5 : 2;
    let foundBand = false;
    for (let cTry = 0; cTry < colorVariants; cTry++) {
      const {arrows, peelOrder} = assignWaveColors(trimmedRaw, cols, rows, difficulty, number, attempt * 10 + cTry);
      if (!peelOrder || arrows.length < MATCH_SIZE) continue;

      const candidate = {
        ...raw,
        number,
        cols,
        rows,
        shape,
        difficulty,
        lesson: cfg.lesson,
        presentationScale: 1,
        minCellPixels: Math.max(cols, rows) >= 16 ? 22 : 0,
        giant: Math.max(cols, rows) >= 18,
        large: Math.max(cols, rows) >= 14,
        arrows,
        peelHintOrder: peelOrder,
        snakePrepared: true
      };

      const sizePenalty = Math.abs(arrows.length - targetSnakes) * 0.04;
      let bandPenalty = 0;
      if (difficulty !== 'Easy') {
        const winRate = estimateGreedyWinRate(candidate, 14);
        if (winRate < bandLo) bandPenalty = (bandLo - winRate) * 10;
        else if (winRate > bandHi) bandPenalty = (winRate - bandHi) * 10;
      }
      const cost = sizePenalty + bandPenalty;
      if (cost < bestCost) {
        bestCost = cost;
        bestLevel = candidate;
      }
      if (bandPenalty === 0 && arrows.length >= targetSnakes - 3) {
        foundBand = true;
        break;
      }
    }
    if (foundBand) break;
  }

  if (!bestLevel) {
    throw new Error(`Could not generate Snake Jam level ${number}`);
  }
  SNAKE_LEVEL_CACHE.set(number, bestLevel);
  return generateSnakeLevel(number);
}

export function prepareSnakeLevel(level) {
  if (!level) return level;
  if (level.snakePrepared) return level;

  // Campaign levels 1..500 use Snake Jam's dedicated retention curve & board generator
  if (!level.custom && Number.isInteger(level.number) && level.number >= 1 && level.number <= SNAKE_CAMPAIGN_SIZE) {
    return generateSnakeLevel(level.number);
  }

  // Custom editor levels preserve authored pieces directly (mapping colors into our 6-color palette).
  if (level.custom) {
    return {
      ...level,
      arrows: level.arrows.map(a => ({...a, color: ((a.color ?? 0) % SNAKE_PALETTE.length + SNAKE_PALETTE.length) % SNAKE_PALETTE.length})),
      snakePrepared: true
    };
  }

  const {arrows, peelOrder} = assignWaveColors(level.arrows, level.cols, level.rows, level.difficulty ?? 'Normal', level.number ?? 1);
  if (!peelOrder) return {...level, snakePrepared: true};
  return {
    ...level,
    arrows,
    peelHintOrder: peelOrder,
    snakePrepared: true
  };
}

// Insert an entry into the tray grouped immediately after existing entries of the same color.
export function insertGroupedTray(tray, entry) {
  const next = tray.map(item => ({...item}));
  let insertIndex = next.length;
  for (let i = next.length - 1; i >= 0; i--) {
    if (next[i].color === entry.color) {
      insertIndex = i + 1;
      break;
    }
  }
  next.splice(insertIndex, 0, {id: entry.id, color: entry.color});
  return {tray: next, insertIndex};
}

// Find a contiguous or total triple of a color in the tray.
export function findTrayMatch(tray, preferredColor = null) {
  const counts = new Map();
  for (let i = 0; i < tray.length; i++) {
    const c = tray[i].color;
    const list = counts.get(c) ?? [];
    list.push(i);
    counts.set(c, list);
  }
  if (preferredColor !== null && (counts.get(preferredColor)?.length ?? 0) >= MATCH_SIZE) {
    return {color: preferredColor, indices: counts.get(preferredColor).slice(0, MATCH_SIZE)};
  }
  for (const [color, indices] of counts.entries()) {
    if (indices.length >= MATCH_SIZE) {
      return {color, indices: indices.slice(0, MATCH_SIZE)};
    }
  }
  return null;
}

export class SnakeJamState extends PuzzleState {
  constructor(rawLevel) {
    const level = prepareSnakeLevel(rawLevel);
    super(level);
    this.tray = [];
    this.trayCapacity = TRAY_CAPACITY;
    this.undos = 3;
    this.revives = 0;
    this.matchedCount = 0;
  }

  get cleared() {
    return this.level.arrows.length - this.remaining.length;
  }

  get lost() {
    return this.tray.length >= this.trayCapacity && !findTrayMatch(this.tray);
  }

  get won() {
    return this.remaining.length === 0 && !this.lost;
  }

  unlockExtraSlot() {
    if (this.trayCapacity >= MAX_TRAY_CAPACITY) return false;
    this.trayCapacity = MAX_TRAY_CAPACITY;
    return true;
  }

  trayCountByColor() {
    const counts = new Map();
    for (const item of this.tray) counts.set(item.color, (counts.get(item.color) ?? 0) + 1);
    return counts;
  }

  attempt(id) {
    if (this.lost || this.won) return {type: 'finished'};
    const snake = this.remaining.find(a => a.id === id);
    if (!snake) return {type: 'missing'};
    const blocker = this.blocker(id);
    if (blocker !== null) {
      this.mistakes++;
      return {type: 'blocked', arrow: snake, snake, blocker};
    }

    this.history.push(snake);
    this.remaining = this.remaining.filter(a => a.id !== snake.id);
    if (this.lastHintId === snake.id) this.lastHintId = null;

    const {tray: insertedTray, insertIndex} = insertGroupedTray(this.tray, {id: snake.id, color: snake.color});
    const match = findTrayMatch(insertedTray, snake.color);

    if (match) {
      const indexSet = new Set(match.indices);
      const matched = match.indices.map(i => insertedTray[i]);
      this.tray = insertedTray.filter((_, i) => !indexSet.has(i));
      this.matchedCount += matched.length;
      return {
        type: 'escaped',
        arrow: snake,
        snake,
        insertIndex,
        preMatchTray: insertedTray,
        matched,
        matchedIndices: match.indices,
        tray: this.tray.map(item => ({...item})),
        jammed: false
      };
    }

    this.tray = insertedTray;
    const jammed = this.tray.length >= this.trayCapacity;
    return {
      type: 'escaped',
      arrow: snake,
      snake,
      insertIndex,
      preMatchTray: insertedTray,
      matched: [],
      matchedIndices: [],
      tray: this.tray.map(item => ({...item})),
      jammed
    };
  }

  canUndo() {
    return !this.won && !this.lost && this.undos > 0 && this.tray.length > 0;
  }

  undo() {
    if (!this.canUndo()) return null;
    // Find the most recently tapped snake that is still sitting in the tray.
    const trayIds = new Set(this.tray.map(item => item.id));
    let histIdx = -1;
    for (let i = this.history.length - 1; i >= 0; i--) {
      if (trayIds.has(this.history[i].id)) {
        histIdx = i;
        break;
      }
    }
    if (histIdx === -1) return null;
    const [snake] = this.history.splice(histIdx, 1);
    const removedIndex = this.tray.findIndex(item => item.id === snake.id);
    this.tray.splice(removedIndex, 1);
    this.remaining.push(snake);
    this.undos--;
    this.lastHintId = null;
    return {snake, removedIndex};
  }

  // Magnet Revive when tray is full: completes & clears the most abundant color in the tray
  // by pulling its remaining 1–2 matching snakes off the grid, preserving multiple-of-3 counts!
  revive() {
    if (!this.lost) return null;
    const counts = this.trayCountByColor();
    const candidates = [...counts.entries()].sort((a, b) => b[1] - a[1]);
    for (const [color, inTray] of candidates) {
      const needed = MATCH_SIZE - inTray;
      const matchingOnBoard = this.remaining.filter(s => s.color === color);
      if (matchingOnBoard.length >= needed) {
        // Prefer unblocked matching snakes first, then shortest ones.
        const freeIds = new Set(this.available().map(s => s.id));
        const sorted = [...matchingOnBoard].sort((a, b) =>
          (freeIds.has(b.id) ? 1 : 0) - (freeIds.has(a.id) ? 1 : 0) || a.cells.length - b.cells.length
        );
        const pulled = sorted.slice(0, needed);
        const pulledIds = new Set(pulled.map(s => s.id));
        this.remaining = this.remaining.filter(s => !pulledIds.has(s.id));
        this.history.push(...pulled);
        const clearedTray = this.tray.filter(item => item.color === color);
        this.tray = this.tray.filter(item => item.color !== color);
        this.matchedCount += clearedTray.length + pulled.length;
        this.revives++;
        this.lastHintId = null;
        return {mode: 'magnet', color, clearedTray, pulled};
      }
    }
    // Fallback for irregular custom boards: return up to 2 most recent tray snakes to the board.
    const returned = [];
    for (let step = 0; step < 2 && this.tray.length > 0; step++) {
      const trayIds = new Set(this.tray.map(item => item.id));
      let histIdx = -1;
      for (let i = this.history.length - 1; i >= 0; i--) {
        if (trayIds.has(this.history[i].id)) { histIdx = i; break; }
      }
      if (histIdx === -1) break;
      const [snake] = this.history.splice(histIdx, 1);
      this.tray = this.tray.filter(item => item.id !== snake.id);
      this.remaining.push(snake);
      returned.push(snake);
    }
    if (!returned.length) return null;
    this.revives++;
    this.lastHintId = null;
    return {mode: 'return', returned};
  }

  bestHintCandidates(limit = 1) {
    if (this.won || this.lost) return [];
    const free = this.available();
    if (!free.length) return [];

    // First try our fast tray-5 solver from the current state to pick a provably winning move!
    const solution = solveSnakeJamFromState(this, {maxNodes: 2500});
    if (solution?.length) {
      const first = free.find(s => s.id === solution[0]);
      if (first) {
        if (limit <= 1) return [first];
        const rest = free.filter(s => s.id !== first.id);
        return [first, ...rest].slice(0, limit);
      }
    }

    // Heuristic fallback: prefer completing a triple (count=2), then pairing (count=1), then any free.
    const counts = this.trayCountByColor();
    const ranked = [...free].sort((a, b) => {
      const ca = counts.get(a.color) ?? 0;
      const cb = counts.get(b.color) ?? 0;
      return cb - ca;
    });
    return ranked.slice(0, limit);
  }

  hint() {
    if (this.won || this.lost) return null;
    const free = this.available();
    if (!free.length) return null;
    const existing = this.lastHintId !== null ? free.find(a => a.id === this.lastHintId) : null;
    if (existing) return existing;
    if (!this.hints) return null;
    const [best] = this.bestHintCandidates(1);
    if (!best) return null;
    this.hints--;
    this.lastHintId = best.id;
    return best;
  }

  restoreSaved(board) {
    if (!board || !Array.isArray(board.clearedIds)) return false;
    const clearedSet = new Set(board.clearedIds);
    const byId = new Map(this.level.arrows.map(a => [a.id, a]));
    if (!board.clearedIds.every(id => byId.has(id))) return false;
    this.history = board.clearedIds.map(id => byId.get(id));
    this.remaining = this.level.arrows.filter(a => !clearedSet.has(a.id));
    this.trayCapacity = board.extraSlot ? MAX_TRAY_CAPACITY : TRAY_CAPACITY;
    if (Array.isArray(board.tray)) {
      this.tray = board.tray
        .filter(item => clearedSet.has(item.id))
        .slice(0, this.trayCapacity)
        .map(item => ({id: item.id, color: byId.get(item.id).color}));
    } else {
      this.tray = [];
    }
    this.matchedCount = Math.max(0, this.history.length - this.tray.length);
    this.mistakes = board.mistakes ?? 0;
    this.hints = board.hints ?? 3;
    this.undos = board.undos ?? 3;
    this.revives = board.revives ?? 0;
    return !this.won && !this.lost;
  }
}

// Fast bounded tray solver: verifies that a level (or mid-game state) can be cleared
// without ever overflowing the active tray capacity (strictly 5 slots on fresh levels).
export function solveSnakeJamFromState(startState, {maxNodes = 6000} = {}) {
  const {cols, rows} = startState.level;
  const capacity = startState.trayCapacity ?? TRAY_CAPACITY;
  const totalCount = startState.remaining.length;
  if (totalCount === 0) return [];

  // Fast path: if starting fresh on a level with a constructive peelHintOrder, verify it directly in O(N)!
  if (startState.tray.length === 0 && Array.isArray(startState.level.peelHintOrder) && startState.level.peelHintOrder.length === totalCount) {
    const sim = new SnakeJamState(startState.level);
    let ok = true;
    for (const id of startState.level.peelHintOrder) {
      const res = sim.attempt(id);
      if (res.type !== 'escaped' || res.jammed) { ok = false; break; }
    }
    if (ok && sim.won) return [...startState.level.peelHintOrder];
  }

  const visited = new Set();
  let nodes = 0;

  function stateKey(remaining, tray) {
    const remKey = remaining.map(s => s.id).sort((a, b) => a - b).join(',');
    const trayKey = tray.map(t => t.color).sort((a, b) => a - b).join('');
    return `${remKey}|${trayKey}`;
  }

  function applyTray(tray, snake) {
    const {tray: inserted} = insertGroupedTray(tray, {id: snake.id, color: snake.color});
    const match = findTrayMatch(inserted, snake.color);
    if (match) {
      const drop = new Set(match.indices);
      return {tray: inserted.filter((_, i) => !drop.has(i)), jammed: false, matched: true};
    }
    return {tray: inserted, jammed: inserted.length >= capacity, matched: false};
  }

  function dfs(remaining, tray, path) {
    if (remaining.length === 0) return path;
    if (++nodes > maxNodes) return null;

    const k = stateKey(remaining, tray);
    if (visited.has(k)) return null;
    visited.add(k);

    const free = availableArrows(remaining, cols, rows);
    if (!free.length) return null;

    const counts = new Map();
    for (const t of tray) counts.set(t.color, (counts.get(t.color) ?? 0) + 1);

    // Order moves: instant match-3 (count=2) -> pair (count=1) -> new color (count=0).
    free.sort((a, b) => (counts.get(b.color) ?? 0) - (counts.get(a.color) ?? 0));

    for (const snake of free) {
      const {tray: nextTray, jammed} = applyTray(tray, snake);
      if (jammed) continue;
      const nextRem = remaining.filter(s => s.id !== snake.id);
      path.push(snake.id);
      const solved = dfs(nextRem, nextTray, path);
      if (solved) return solved;
      path.pop();
    }
    return null;
  }

  return dfs([...startState.remaining], startState.tray.map(t => ({...t})), []);
}

export function solveSnakeJam(rawLevel, options = {}) {
  const state = new SnakeJamState(rawLevel);
  return solveSnakeJamFromState(state, options);
}
