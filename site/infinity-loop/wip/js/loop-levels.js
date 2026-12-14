import {SHAPE_META} from './generator.js';
import {LOOP_N, LOOP_E, LOOP_S, LOOP_W, canonicalTile} from './loop-engine.js';
import {getLoopSilhouette} from './loop-shapes.js';
import {LOOP_SHAPE_SIZES, generateLoopPuzzle, loopRng} from './loop-generator.js';

export const LOOP_CAMPAIGN_SIZE = 500;

const LOOP_DIFFICULTY_CYCLE = [
  'Easy', 'Normal', 'Normal', 'Easy', 'Hard',
  'Easy', 'Normal', 'Normal', 'Normal', 'Very Hard'
];

const LOOP_DIFF_PARAMS = Object.freeze({
  Easy:        {tier: 0, extraSize: 0, fillMode: 'none',      targetAvgDeg: 2.08, targetCrossCap: 0.04, scrambleRate: 0.50, minDeductionRatio: 1.00},
  Normal:      {tier: 1, extraSize: 0, fillMode: 'normal',    targetAvgDeg: 2.24, targetCrossCap: 0.05, scrambleRate: 0.60, minDeductionRatio: 0.95},
  Hard:        {tier: 2, extraSize: 1, fillMode: 'hard',      targetAvgDeg: 2.46, targetCrossCap: 0.06, scrambleRate: 0.72, minDeductionRatio: 0.55},
  'Very Hard': {tier: 3, extraSize: 1, fillMode: 'very-hard', targetAvgDeg: 2.54, targetCrossCap: 0.06, scrambleRate: 0.78, minDeductionRatio: 0.42},
  Extreme:     {tier: 4, extraSize: 2, fillMode: 'extreme',   targetAvgDeg: 2.60, targetCrossCap: 0.06, scrambleRate: 0.84, minDeductionRatio: 0.32}
});

const LOOP_MILESTONE_SHAPES = [
  'crown', 'star', 'chess_rook', 'chess_queen', 'chess_king',
  'chess_knight', 'shield', 'rocket', 'chess_bishop', 'chess_knight'
];

function makeOpeningTile(id, x, y, solvedMask, offsetTurns) {
  const canon = canonicalTile(solvedMask);
  return {
    id,
    x,
    y,
    solvedMask,
    initialRot: (canon.rot + offsetTurns) % 4
  };
}

export const LOOP_OPENINGS = Object.freeze({
  1: Object.freeze({
    number: 1,
    shape: 'rectangle',
    shapeLabel: 'First Loop',
    difficulty: 'Easy',
    cols: 2,
    rows: 2,
    symmetric: true,
    tiles: [
      makeOpeningTile(0, 0, 0, LOOP_E | LOOP_S, 3),
      makeOpeningTile(1, 1, 0, LOOP_S | LOOP_W, 3),
      makeOpeningTile(2, 0, 1, LOOP_N | LOOP_E, 3),
      makeOpeningTile(3, 1, 1, LOOP_N | LOOP_W, 3)
    ]
  }),
  2: Object.freeze({
    number: 2,
    shape: 'rectangle',
    shapeLabel: 'Twin Loops',
    difficulty: 'Easy',
    cols: 4,
    rows: 2,
    symmetric: false,
    tiles: [
      makeOpeningTile(0, 0, 0, LOOP_E | LOOP_S, 3),
      makeOpeningTile(1, 1, 0, LOOP_E | LOOP_W, 1),
      makeOpeningTile(2, 2, 0, LOOP_E | LOOP_S | LOOP_W, 3),
      makeOpeningTile(3, 3, 0, LOOP_S | LOOP_W, 3),
      makeOpeningTile(4, 0, 1, LOOP_N | LOOP_E, 3),
      makeOpeningTile(5, 1, 1, LOOP_E | LOOP_W, 1),
      makeOpeningTile(6, 2, 1, LOOP_N | LOOP_E | LOOP_W, 3),
      makeOpeningTile(7, 3, 1, LOOP_N | LOOP_W, 3)
    ]
  })
});

function loopDifficultyForLevel(n) {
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
  return LOOP_DIFFICULTY_CYCLE[(n - 21) % LOOP_DIFFICULTY_CYCLE.length];
}

function targetLoopTiles(number, difficulty) {
  const ch = Math.floor((number - 1) / 50); // 0..9
  if (number === 3 || number === 4) return 16;
  if (difficulty === 'Easy') return 16 + Math.min(4, Math.floor(ch / 3));
  if (difficulty === 'Normal') return 21 + Math.min(9, ch);
  if (difficulty === 'Hard') return 28 + Math.min(12, Math.round(ch * 1.3));
  if (difficulty === 'Very Hard') return 35 + Math.min(13, Math.round(ch * 1.4));
  return 44 + Math.min(16, Math.round(ch * 1.7));
}

export const EXCLUDED_LOOP_SHAPES = new Set([
  'rectangle',
  'circle',
  'triangle',
  'triangle_down',
  'triangle_right',
  'hexagon',
  'octagon',
  'pentagon',
  'trapezoid'
]);

function buildLoopCampaignPlan() {
  const rng = loopRng(20261208);
  const allShapes = Object.keys(SHAPE_META).filter(s => !EXCLUDED_LOOP_SHAPES.has(s));
  const seenCount = Object.fromEntries(allShapes.map(s => [s, 0]));
  const lastSeen = Object.fromEntries(allShapes.map(s => [s, -999]));

  // Spotlight early iconic silhouettes in levels 3..20
  const earlySpotlight = {
    3: ['heart', 'Easy'],
    4: ['butterfly', 'Easy'],
    5: ['cat', 'Normal'],
    6: ['diamond', 'Normal'],
    7: ['gem', 'Easy'],
    8: ['cloud', 'Normal'],
    9: ['clover', 'Normal'],
    10: ['star', 'Hard'],
    11: ['pine', 'Easy'],
    12: ['crown', 'Normal'],
    13: ['fish', 'Normal'],
    14: ['house', 'Easy'],
    15: ['shield', 'Hard'],
    16: ['bell', 'Easy'],
    17: ['hourglass', 'Normal'],
    18: ['ghost', 'Normal'],
    19: ['mushroom', 'Easy'],
    20: ['chess_pawn', 'Very Hard']
  };

  const plan = [];
  for (let n = 1; n <= LOOP_CAMPAIGN_SIZE; n++) {
    let shape;
    let difficulty = loopDifficultyForLevel(n);

    if (n <= 2) {
      shape = LOOP_OPENINGS[n].shape;
      difficulty = LOOP_OPENINGS[n].difficulty;
    } else if (earlySpotlight[n]) {
      [shape, difficulty] = earlySpotlight[n];
    } else if (n % 25 === 0) {
      shape = LOOP_MILESTONE_SHAPES[(n / 25 - 1) % LOOP_MILESTONE_SHAPES.length];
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
          if (r <= 0) {
            shape = pool[i];
            break;
          }
        }
      }
    }

    plan.push({shape, difficulty});
    seenCount[shape]++;
    lastSeen[shape] = n;
  }
  return plan;
}

const LOOP_CAMPAIGN_PLAN = buildLoopCampaignPlan();

export function loopLevelConfig(number) {
  if (!Number.isSafeInteger(number) || number < 1 || number > LOOP_CAMPAIGN_SIZE) {
    throw new Error(`Choose a campaign level from 1 to ${LOOP_CAMPAIGN_SIZE}.`);
  }
  if (LOOP_OPENINGS[number]) {
    const open = LOOP_OPENINGS[number];
    return {
      number,
      shape: open.shape,
      shapeLabel: open.shapeLabel,
      difficulty: open.difficulty,
      cols: open.cols,
      rows: open.rows,
      seed: number * 7919
    };
  }

  const {shape, difficulty} = LOOP_CAMPAIGN_PLAN[number - 1];
  const params = LOOP_DIFF_PARAMS[difficulty];
  const fillMode = (difficulty === 'Normal' && number <= 9) ? 'none' : params.fillMode;
  const rawTargetTiles = targetLoopTiles(number, difficulty);
  const sil = getLoopSilhouette(shape, {difficulty, number, targetTiles: rawTargetTiles});
  const [baseCols, baseRows] = LOOP_SHAPE_SIZES[shape] ?? [9, 9];
  const stageBoost = number > 200 && difficulty !== 'Easy' ? 1 : 0;
  const scrambleRate = number <= 4 ? 0.45 : params.scrambleRate;

  return {
    number,
    shape,
    shapeLabel: sil?.shapeLabel ?? SHAPE_META[shape]?.label ?? shape,
    difficulty,
    fillMode,
    cols: sil ? sil.cols : baseCols + params.extraSize + stageBoost,
    rows: sil ? sil.rows : baseRows + params.extraSize + stageBoost,
    seed: 100000 + number * 7919,
    targetTiles: fillMode !== 'none' ? null : rawTargetTiles,
    targetAvgDeg: params.targetAvgDeg,
    targetCrossCap: params.targetCrossCap,
    scrambleRate,
    minDeductionRatio: params.minDeductionRatio
  };
}

export function generateLoopLevel(number) {
  const cfg = loopLevelConfig(number);
  if (LOOP_OPENINGS[number]) {
    const open = LOOP_OPENINGS[number];
    return {
      number: open.number,
      shape: open.shape,
      shapeLabel: open.shapeLabel,
      difficulty: open.difficulty,
      cols: open.cols,
      rows: open.rows,
      symmetric: open.symmetric,
      tiles: open.tiles.map(t => ({...t}))
    };
  }
  return generateLoopPuzzle(cfg);
}
