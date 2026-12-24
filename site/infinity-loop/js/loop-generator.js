import {shapeContains} from './generator.js';
import {LOOP_DIRS, LOOP_N, LOOP_E, LOOP_S, LOOP_W, analyzeLoopBoard, canonicalTile, maskDegree, rotateMaskCW, tileKind} from './loop-engine.js';
import {LOOP_SYMMETRIC_SHAPES, findEnclosedInteriorCells, getLoopSilhouette} from './loop-shapes.js';
export {LOOP_SYMMETRIC_SHAPES};

export function loopRng(seed) {
  let s = (Number(seed) || 1) >>> 0;
  return () => {
    let t = s += 0x6D2B79F5;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function loopShuffle(rng, arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export const LOOP_SHAPE_SIZES = Object.freeze({
  rectangle:      [6, 6],
  heart:          [7, 7],
  cloud:          [8, 7],
  diamond:        [9, 9],
  cat:            [9, 9],
  butterfly:      [9, 8],
  clover:         [7, 7],
  blob:           [8, 8],
  star:           [11, 11],
  bolt:           [11, 13],
  triangle:       [8, 8],
  hexagon:        [7, 7],
  circle:         [7, 7],
  triangle_right: [8, 8],
  shield:         [8, 8],
  triangle_down:  [8, 8],
  house:          [8, 8],
  hourglass:      [9, 9],
  octagon:        [7, 7],
  pentagon:       [7, 7],
  trapezoid:      [8, 7],
  plus:           [8, 8],
  arch:           [7, 7],
  gem:            [8, 8],
  chevron:        [9, 9],
  crescent:       [11, 12],
  arrow_up:       [9, 9],
  pine:           [10, 11],
  mushroom:       [8, 8],
  crown:          [9, 8],
  ghost:          [8, 9],
  bell:           [8, 8],
  fish:           [10, 8],
  rocket:         [10, 11],
  chess_pawn:     [9, 11],
  chess_rook:     [9, 11],
  chess_bishop:   [10, 12],
  chess_queen:    [11, 13],
  chess_king:     [11, 13],
  chess_knight:   [11, 13]
});

function largestConnectedCells(cellSet) {
  const visited = new Set();
  let best = [];
  for (const ck of cellSet) {
    if (visited.has(ck)) continue;
    const comp = [];
    const queue = [ck];
    visited.add(ck);
    for (let i = 0; i < queue.length; i++) {
      const cur = queue[i];
      comp.push(cur);
      const [x, y] = cur.split(',').map(Number);
      for (const d of LOOP_DIRS) {
        const nk = `${x + d.dx},${y + d.dy}`;
        if (cellSet.has(nk) && !visited.has(nk)) {
          visited.add(nk);
          queue.push(nk);
        }
      }
    }
    if (comp.length > best.length) best = comp;
  }
  return new Set(best);
}

function pruneTwoCore(cellSet) {
  let active = new Set(cellSet);
  let changed = true;
  while (changed) {
    changed = false;
    for (const ck of [...active]) {
      const [x, y] = ck.split(',').map(Number);
      let deg = 0;
      for (const d of LOOP_DIRS) {
        if (active.has(`${x + d.dx},${y + d.dy}`)) deg++;
      }
      if (deg < 2) {
        active.delete(ck);
        changed = true;
      }
    }
  }
  return active;
}

export function buildSilhouetteCore(shape, cols, rows) {
  const raw = new Set();
  const symmetric = LOOP_SYMMETRIC_SHAPES.has(shape);
  for (let y = 0; y < rows; y++) {
    const ny = rows > 1 ? y / (rows - 1) : 0.5;
    for (let x = 0; x < cols; x++) {
      const nx = cols > 1 ? x / (cols - 1) : 0.5;
      if (shapeContains(shape, nx, ny)) {
        raw.add(`${x},${y}`);
        if (symmetric) raw.add(`${cols - 1 - x},${y}`);
      }
    }
  }

  let core = largestConnectedCells(raw);
  while (true) {
    const pruned = pruneTwoCore(core);
    const connected = largestConnectedCells(pruned);
    if (connected.size === core.size) {
      core = connected;
      break;
    }
    core = connected;
    if (!core.size) break;
  }

  if (!core.size) return {cols: 0, rows: 0, cells: [], symmetric};

  const coords = [...core].map(ck => ck.split(',').map(Number));
  const minX = Math.min(...coords.map(([x]) => x));
  const maxX = Math.max(...coords.map(([x]) => x));
  const minY = Math.min(...coords.map(([, y]) => y));
  const maxY = Math.max(...coords.map(([, y]) => y));

  const trimmed = coords
    .map(([x, y]) => [x - minX, y - minY])
    .sort((a, b) => a[1] - b[1] || a[0] - b[0]);

  const trimCols = maxX - minX + 1;
  const trimRows = maxY - minY + 1;

  // Verify exact horizontal symmetry in trimmed coordinates.
  let isSym = symmetric;
  if (isSym) {
    const tSet = new Set(trimmed.map(([x, y]) => `${x},${y}`));
    for (const [x, y] of trimmed) {
      if (!tSet.has(`${trimCols - 1 - x},${y}`)) {
        isSym = false;
        break;
      }
    }
  }

  return {cols: trimCols, rows: trimRows, cells: trimmed, symmetric: isSym};
}

function carveHollowCore(cells, cols, rows, symmetric, targetTiles, rng) {
  if (!targetTiles || cells.length <= targetTiles) return cells;
  const active = new Set(cells.map(([x, y]) => `${x},${y}`));
  const origSet = new Set(active);
  const degOf = (set, x, y) => LOOP_DIRS.reduce((d, dir) => d + (set.has(`${x + dir.dx},${y + dir.dy}`) ? 1 : 0), 0);
  const isOuter = (x, y) => degOf(origSet, x, y) < 4;

  while (active.size > targetTiles) {
    let bestGroup = null;
    let bestScore = -Infinity;
    const seen = new Set();

    for (const ck of active) {
      if (seen.has(ck)) continue;
      const [x, y] = ck.split(',').map(Number);
      const mck = `${cols - 1 - x},${y}`;
      const group = symmetric && mck !== ck ? [ck, mck] : [ck];
      for (const g of group) seen.add(g);
      if (!group.every(g => active.has(g))) continue;
      if (active.size - group.length < Math.max(4, targetTiles - 1)) continue;

      const next = new Set(active);
      for (const g of group) next.delete(g);

      let ok = true;
      for (const g of group) {
        const [gx, gy] = g.split(',').map(Number);
        for (const d of LOOP_DIRS) {
          const nx = gx + d.dx;
          const ny = gy + d.dy;
          const nk = `${nx},${ny}`;
          if (next.has(nk) && degOf(next, nx, ny) < 2) {
            ok = false;
            break;
          }
        }
        if (!ok) break;
      }
      if (!ok) continue;
      if (largestConnectedCells(next).size !== next.size) continue;

      const touchesOuter = group.some(g => {
        const [gx, gy] = g.split(',').map(Number);
        return isOuter(gx, gy);
      });
      if (touchesOuter) continue;
      const distCenter = Math.hypot(x - (cols - 1) / 2, y - (rows - 1) / 2);
      const score = 12 - distCenter * 0.6 + rng() * 1.4;
      if (score > bestScore) {
        bestScore = score;
        bestGroup = group;
      }
    }

    if (!bestGroup) break;
    for (const g of bestGroup) active.delete(g);
  }

  return [...active].map(ck => ck.split(',').map(Number)).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
}

export function analyzeLoopDifficulty(tiles) {
  if (!tiles?.length) {
    return {tiles: 0, interior: 0, rotatable: 0, tees: 0, crosses: 0, avgDeg: 0, waves: 0, forcedRatio: 1, ambiguous: 0};
  }
  const byCoord = new Map(tiles.map(t => [`${t.x},${t.y}`, t]));
  const possible = new Map();
  for (const t of tiles) {
    const canon = canonicalTile(t.solvedMask);
    const opts = [];
    for (let r = 0; r < canon.period; r++) opts.push(rotateMaskCW(canon.baseMask, r));
    possible.set(t.id, opts);
  }

  let waves = 0;
  while (true) {
    let changed = false;
    const next = new Map();
    for (const t of tiles) {
      const opts = possible.get(t.id);
      if (opts.length <= 1) {
        next.set(t.id, opts);
        continue;
      }
      const filtered = opts.filter(mask => {
        for (const d of LOOP_DIRS) {
          const nb = byCoord.get(`${t.x + d.dx},${t.y + d.dy}`);
          const hasBit = Boolean(mask & d.bit);
          if (!nb) {
            if (hasBit) return false;
          } else {
            const nbOpts = possible.get(nb.id);
            if (hasBit && !nbOpts.some(m => Boolean(m & d.opp))) return false;
            if (!hasBit && nbOpts.every(m => Boolean(m & d.opp))) return false;
          }
        }
        return true;
      });
      if (filtered.length > 0 && filtered.length < opts.length) {
        next.set(t.id, filtered);
        changed = true;
      } else {
        next.set(t.id, opts);
      }
    }
    for (const [id, opts] of next) possible.set(id, opts);
    if (!changed) break;
    waves++;
  }

  let forced = 0;
  let interior = 0;
  let rotatable = 0;
  let tees = 0;
  let crosses = 0;
  let totalDeg = 0;

  for (const t of tiles) {
    if (possible.get(t.id).length === 1) forced++;
    const deg = maskDegree(t.solvedMask);
    totalDeg += deg;
    if (deg === 3) tees++;
    if (deg === 4) crosses++;
    if (canonicalTile(t.solvedMask).period > 1) rotatable++;
    let nbs = 0;
    for (const d of LOOP_DIRS) {
      if (byCoord.has(`${t.x + d.dx},${t.y + d.dy}`)) nbs++;
    }
    if (nbs === 4) interior++;
  }

  return {
    tiles: tiles.length,
    interior,
    rotatable,
    tees,
    crosses,
    avgDeg: totalDeg / tiles.length,
    waves,
    forcedRatio: forced / tiles.length,
    ambiguous: tiles.length - forced
  };
}

export function deductionForcedRatio(tiles) {
  return analyzeLoopDifficulty(tiles).forcedRatio;
}

function isSingleConnectedGraph(masks, cells, coordToIdx, overrides = null) {
  if (!cells.length) return false;
  const visited = new Uint8Array(cells.length);
  const queue = [0];
  visited[0] = 1;
  let seen = 1;

  for (let q = 0; q < queue.length; q++) {
    const idx = queue[q];
    const [x, y] = cells[idx];
    const mask = overrides?.has(idx) ? overrides.get(idx) : masks[idx];
    for (const d of LOOP_DIRS) {
      if (!(mask & d.bit)) continue;
      const nbIdx = coordToIdx.get(`${x + d.dx},${y + d.dy}`);
      if (nbIdx !== undefined && !visited[nbIdx]) {
        visited[nbIdx] = 1;
        seen++;
        queue.push(nbIdx);
      }
    }
  }
  return seen === cells.length;
}

function scrambleSolvedTiles(solvedTiles, config, seed) {
  const rng = loopRng(seed);
  const tiles = solvedTiles.map(t => {
    const canon = canonicalTile(t.solvedMask);
    return {
      id: t.id,
      x: t.x,
      y: t.y,
      solvedMask: t.solvedMask,
      initialRot: canon.rot,
      period: canon.period
    };
  });

  const rotatable = tiles.filter(t => t.period > 1);
  if (rotatable.length < 2) return null;

  const scrambleRate = config.scrambleRate ?? 0.58;
  const scrambleCount = Math.min(
    rotatable.length,
    Math.max(2, Math.round(rotatable.length * scrambleRate))
  );
  const chosen = loopShuffle(rng, rotatable).slice(0, scrambleCount);
  for (const tile of chosen) {
    const offset = 1 + Math.floor(rng() * (tile.period - 1));
    tile.initialRot = (tile.initialRot + offset) % 4;
  }

  const checkTiles = tiles.map(t => ({
    ...t,
    baseMask: canonicalTile(t.solvedMask).baseMask,
    rot: t.initialRot
  }));
  if (analyzeLoopBoard(checkTiles).won) {
    const tweak = rotatable[0];
    tweak.initialRot = (tweak.initialRot + 1) % 4;
  }

  return tiles.map(({id, x, y, solvedMask, initialRot}) => ({id, x, y, solvedMask, initialRot}));
}

function buildPuzzleFromCells(cells, cols, rows, symmetric, config, seed) {
  const rng = loopRng(seed);
  const cellSet = new Set(cells.map(([x, y]) => `${x},${y}`));
  const coordToIdx = new Map(cells.map(([x, y], i) => [`${x},${y}`, i]));
  const masks = new Int32Array(cells.length);
  const edges = [];

  for (let i = 0; i < cells.length; i++) {
    const [x, y] = cells[i];
    const rightIdx = coordToIdx.get(`${x + 1},${y}`);
    if (rightIdx !== undefined) {
      masks[i] |= LOOP_E;
      masks[rightIdx] |= LOOP_W;
      edges.push({u: i, v: rightIdx, dirU: LOOP_E, dirV: LOOP_W, horiz: true, x, y});
    }
    const downIdx = coordToIdx.get(`${x},${y + 1}`);
    if (downIdx !== undefined) {
      masks[i] |= LOOP_S;
      masks[downIdx] |= LOOP_N;
      edges.push({u: i, v: downIdx, dirU: LOOP_S, dirV: LOOP_N, horiz: false, x, y});
    }
  }

  const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);
  const edgeMap = new Map(edges.map(e => [edgeKey(e.u, e.v), e]));
  const mirrorIdx = cells.map(([x, y]) => (symmetric ? coordToIdx.get(`${cols - 1 - x},${y}`) : undefined));

  // Perimeter-Contour Edge Locking: never sever outer silhouette boundary edges.
  const perimeterEdges = new Set();
  for (const e of edges) {
    const isPerim = e.horiz
      ? (!cellSet.has(`${e.x},${e.y - 1}`) || !cellSet.has(`${e.x + 1},${e.y - 1}`) ||
         !cellSet.has(`${e.x},${e.y + 1}`) || !cellSet.has(`${e.x + 1},${e.y + 1}`))
      : (!cellSet.has(`${e.x - 1},${e.y}`) || !cellSet.has(`${e.x - 1},${e.y + 1}`) ||
         !cellSet.has(`${e.x + 1},${e.y}`) || !cellSet.has(`${e.x + 1},${e.y + 1}`));
    if (isPerim) perimeterEdges.add(edgeKey(e.u, e.v));
  }

  const activeEdges = new Set(edgeMap.keys());
  const targetAvgDeg = config.targetAvgDeg ?? 2.14;
  const targetCrossCap = config.targetCrossCap ?? 0.08;

  const stats = () => {
    let totalDeg = 0;
    let crosses = 0;
    for (let i = 0; i < masks.length; i++) {
      const d = maskDegree(masks[i]);
      totalDeg += d;
      if (d === 4) crosses++;
    }
    return {avgDeg: totalDeg / masks.length, crossRatio: crosses / masks.length};
  };

  while (true) {
    const cur = stats();
    if (cur.avgDeg <= targetAvgDeg && cur.crossRatio <= targetCrossCap) break;

    let bestGroup = null;
    let bestScore = -Infinity;

    for (const ek of activeEdges) {
      if (perimeterEdges.has(ek)) continue;
      const e = edgeMap.get(ek);
      const group = [e];
      if (symmetric) {
        const mu = mirrorIdx[e.u];
        const mv = mirrorIdx[e.v];
        if (mu === undefined || mv === undefined) continue;
        const mek = edgeKey(mu, mv);
        if (perimeterEdges.has(mek)) continue;
        if (mek !== ek) {
          if (!activeEdges.has(mek)) continue;
          group.push(edgeMap.get(mek));
        }
      }

      const nextMasks = new Map();
      let valid = true;
      for (const edge of group) {
        const mu = (nextMasks.get(edge.u) ?? masks[edge.u]) & ~edge.dirU;
        nextMasks.set(edge.u, mu);
        const mv = (nextMasks.get(edge.v) ?? masks[edge.v]) & ~edge.dirV;
        nextMasks.set(edge.v, mv);
      }
      for (const nm of nextMasks.values()) {
        if (maskDegree(nm) < 2) {
          valid = false;
          break;
        }
      }
      if (!valid) continue;
      // Single-Component Connectivity Guard: never fragment into floating loops.
      if (!isSingleConnectedGraph(masks, cells, coordToIdx, nextMasks)) continue;

      let score = rng() * 1.4;
      for (const [idx, nm] of nextMasks.entries()) {
        const oldDeg = maskDegree(masks[idx]);
        const newDeg = maskDegree(nm);
        if (oldDeg === 4) score += 6.0;
        else if (oldDeg === 3) score += 2.2;
        if (newDeg === 2) {
          score += tileKind(nm) === 'curve' ? 2.8 : 0.4;
        }
      }
      if (group.length === 1 && symmetric) score += 0.35;

      if (score > bestScore) {
        bestScore = score;
        bestGroup = {group, nextMasks};
      }
    }

    if (!bestGroup) break;
    for (const edge of bestGroup.group) activeEdges.delete(edgeKey(edge.u, edge.v));
    for (const [idx, nm] of bestGroup.nextMasks.entries()) masks[idx] = nm;
  }

  return scrambleSolvedTiles(
    cells.map(([x, y], id) => ({id, x, y, solvedMask: masks[id]})),
    config,
    seed
  );
}

function fillAndCarveBlueprintInterior(blueprint, config, seed) {
  const interiorCells = findEnclosedInteriorCells(blueprint.cols, blueprint.rows, blueprint.cells);
  if (!interiorCells.length || config.fillMode === 'none') {
    return scrambleSolvedTiles(blueprint.tiles, config, seed);
  }

  const rng = loopRng(seed);
  const {cols, symmetric} = blueprint;
  const allCells = [...blueprint.cells, ...interiorCells].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  const coordToIdx = new Map(allCells.map(([x, y], i) => [`${x},${y}`, i]));
  const outlineMaskByCoord = new Map(blueprint.tiles.map(t => [`${t.x},${t.y}`, t.solvedMask]));
  const interiorSet = new Set(interiorCells.map(([x, y]) => `${x},${y}`));

  const masks = new Int32Array(allCells.length);
  const edges = [];
  const lockedEdges = new Set();
  const edgeKey = (a, b) => (a < b ? `${a}-${b}` : `${b}-${a}`);

  for (let i = 0; i < allCells.length; i++) {
    const [x, y] = allCells[i];
    const k = `${x},${y}`;
    const isIntU = interiorSet.has(k);
    const omU = outlineMaskByCoord.get(k) ?? 0;

    for (const [dx, dy, dirU, dirV] of [[1, 0, LOOP_E, LOOP_W], [0, 1, LOOP_S, LOOP_N]]) {
      const nk = `${x + dx},${y + dy}`;
      const j = coordToIdx.get(nk);
      if (j === undefined) continue;
      const isIntV = interiorSet.has(nk);
      if (!isIntU && !isIntV) {
        if (omU & dirU) {
          masks[i] |= dirU;
          masks[j] |= dirV;
          edges.push({u: i, v: j, dirU, dirV, boundaryTouch: false});
          lockedEdges.add(edgeKey(i, j));
        }
      } else {
        masks[i] |= dirU;
        masks[j] |= dirV;
        edges.push({u: i, v: j, dirU, dirV, boundaryTouch: isIntU !== isIntV, uInt: isIntU, vInt: isIntV});
      }
    }
  }

  const edgeMap = new Map(edges.map(e => [edgeKey(e.u, e.v), e]));
  const mirrorIdx = allCells.map(([x, y]) => (symmetric ? coordToIdx.get(`${cols - 1 - x},${y}`) : undefined));
  const activeEdges = new Set(edgeMap.keys());
  const targetAvgDeg = config.targetAvgDeg ?? 2.46;
  const targetCrossCap = config.targetCrossCap ?? 0.06;

  const stats = () => {
    let totalDeg = 0;
    let crosses = 0;
    for (let i = 0; i < masks.length; i++) {
      const d = maskDegree(masks[i]);
      totalDeg += d;
      if (d === 4) crosses++;
    }
    return {avgDeg: totalDeg / masks.length, crossRatio: crosses / masks.length};
  };

  while (true) {
    const cur = stats();
    if (cur.avgDeg <= targetAvgDeg && cur.crossRatio <= targetCrossCap) break;

    let bestGroup = null;
    let bestScore = -Infinity;

    for (const ek of activeEdges) {
      if (lockedEdges.has(ek)) continue;
      const e = edgeMap.get(ek);
      const group = [e];
      if (symmetric) {
        const mu = mirrorIdx[e.u];
        const mv = mirrorIdx[e.v];
        if (mu === undefined || mv === undefined) continue;
        const mek = edgeKey(mu, mv);
        if (lockedEdges.has(mek)) continue;
        if (mek !== ek) {
          if (!activeEdges.has(mek)) continue;
          group.push(edgeMap.get(mek));
        }
      }

      const nextMasks = new Map();
      let valid = true;
      for (const edge of group) {
        const mu = (nextMasks.get(edge.u) ?? masks[edge.u]) & ~edge.dirU;
        nextMasks.set(edge.u, mu);
        const mv = (nextMasks.get(edge.v) ?? masks[edge.v]) & ~edge.dirV;
        nextMasks.set(edge.v, mv);
      }
      for (const nm of nextMasks.values()) {
        if (maskDegree(nm) < 2) {
          valid = false;
          break;
        }
      }
      if (!valid || !isSingleConnectedGraph(masks, allCells, coordToIdx, nextMasks)) continue;

      let score = rng() * 1.6;
      for (const edge of group) {
        if (edge.boundaryTouch) {
          const outlineIdx = edge.uInt ? edge.v : edge.u;
          if (maskDegree(masks[outlineIdx]) >= 3) score += 1.2;
        }
      }
      for (const [idx, nm] of nextMasks.entries()) {
        const oldDeg = maskDegree(masks[idx]);
        const newDeg = maskDegree(nm);
        if (oldDeg === 4) score += 7.5;
        else if (oldDeg === 3) score += 1.6;
        if (newDeg === 3) score += 1.8;
        if (newDeg === 2) {
          score += tileKind(nm) === 'curve' ? 2.2 : 0.3;
        }
      }
      if (group.length === 1 && symmetric) score += 0.35;

      if (score > bestScore) {
        bestScore = score;
        bestGroup = {group, nextMasks};
      }
    }

    if (!bestGroup) break;
    for (const edge of bestGroup.group) activeEdges.delete(edgeKey(edge.u, edge.v));
    for (const [idx, nm] of bestGroup.nextMasks.entries()) masks[idx] = nm;
  }

  return scrambleSolvedTiles(
    allCells.map(([x, y], id) => ({id, x, y, solvedMask: masks[id]})),
    config,
    seed
  );
}

function scoreDifficultyCandidate(metrics, difficulty) {
  const teeRatio = metrics.tiles ? metrics.tees / metrics.tiles : 0;
  const crossRatio = metrics.tiles ? metrics.crosses / metrics.tiles : 0;

  if (difficulty === 'Easy') {
    return metrics.forcedRatio * 100 - crossRatio * 20;
  }
  if (difficulty === 'Normal') {
    if (metrics.forcedRatio < 0.95) return -1000 + metrics.forcedRatio * 100;
    return 100 + metrics.tees * 2.5 + metrics.waves * 4 + metrics.interior * 0.8 - metrics.crosses * 6;
  }

  const targets = difficulty === 'Extreme'
    ? {waves: 6, teeRatio: 0.28, forcedCenter: 0.60, forcedMin: 0.25, forcedMax: 0.85}
    : difficulty === 'Very Hard'
      ? {waves: 5, teeRatio: 0.26, forcedCenter: 0.68, forcedMin: 0.35, forcedMax: 0.88}
      : {waves: 4, teeRatio: 0.22, forcedCenter: 0.78, forcedMin: 0.45, forcedMax: 0.95};

  let score = 0;
  score += Math.min(metrics.waves, targets.waves + 3) * 7.5;
  if (metrics.waves < targets.waves) score -= (targets.waves - metrics.waves) * 14;
  score += Math.min(teeRatio, 0.48) * 65;
  if (teeRatio < targets.teeRatio) score -= (targets.teeRatio - teeRatio) * 90;
  if (metrics.tees < 8) score -= (8 - metrics.tees) * 12;
  score += metrics.interior * 0.75;
  score -= Math.abs(metrics.forcedRatio - targets.forcedCenter) * 45;
  if (metrics.forcedRatio < targets.forcedMin) score -= (targets.forcedMin - metrics.forcedRatio) * 160;
  if (metrics.forcedRatio > targets.forcedMax) score -= (metrics.forcedRatio - targets.forcedMax) * 90;
  if (crossRatio > 0.08) score -= (crossRatio - 0.08) * 180;
  return score;
}

export function generateLoopPuzzle(config) {
  const baseSeed = config.seed ?? (config.number * 9973 + 17);
  const rng = loopRng(baseSeed);
  const difficulty = config.difficulty ?? 'Easy';
  const fillMode = config.fillMode ?? (difficulty === 'Easy' ? 'none' : difficulty.toLowerCase().replace(' ', '-'));
  let cols = config.cols ?? 6;
  let rows = config.rows ?? 6;
  let cells = config.cells ?? null;
  let blueprintTiles = null;
  let symmetric = config.symmetric ?? LOOP_SYMMETRIC_SHAPES.has(config.shape);
  let shapeLabel = config.shapeLabel ?? null;

  if (!cells) {
    const templateBuilt = getLoopSilhouette(config.shape ?? 'rectangle', {
      difficulty: config.difficulty ?? 'Normal',
      number: config.number ?? 1,
      targetTiles: config.targetTiles ?? null
    });
    const built = templateBuilt ?? buildSilhouetteCore(config.shape ?? 'rectangle', cols, rows);
    cols = built.cols;
    rows = built.rows;
    cells = built.cells;
    blueprintTiles = built.tiles ?? null;
    symmetric = built.symmetric;
    if (!shapeLabel && built.shapeLabel) shapeLabel = built.shapeLabel;
  }

  if (blueprintTiles) {
    const bp = {cols, rows, cells, tiles: blueprintTiles, symmetric};
    let bestTiles = null;

    if (fillMode === 'none') {
      bestTiles = scrambleSolvedTiles(blueprintTiles, config, baseSeed);
    } else if (fillMode === 'normal') {
      const minDeductionRatio = config.minDeductionRatio ?? 0.95;
      let bestScore = -Infinity;
      for (let attempt = 0; attempt < 16; attempt++) {
        const attemptCfg = attempt < 8
          ? {...config, fillMode}
          : {
              ...config,
              fillMode,
              targetAvgDeg: Math.max(2.04, (config.targetAvgDeg ?? 2.24) - (attempt - 7) * 0.025),
              targetCrossCap: 0
            };
        const candidate = fillAndCarveBlueprintInterior(bp, attemptCfg, baseSeed + attempt * 7919);
        if (!candidate) continue;
        const metrics = analyzeLoopDifficulty(candidate);
        if (metrics.forcedRatio >= minDeductionRatio) {
          const s = scoreDifficultyCandidate(metrics, 'Normal');
          if (s > bestScore) {
            bestScore = s;
            bestTiles = candidate;
          }
        }
      }
      if (!bestTiles) {
        bestTiles = scrambleSolvedTiles(blueprintTiles, config, baseSeed);
      }
    } else {
      let bestScore = -Infinity;
      for (let attempt = 0; attempt < 16; attempt++) {
        const attemptCfg = attempt < 10
          ? {...config, fillMode}
          : {
              ...config,
              fillMode,
              targetAvgDeg: Math.max(2.36, (config.targetAvgDeg ?? 2.46) - (attempt - 9) * 0.02),
              targetCrossCap: config.targetCrossCap ?? 0.06
            };
        const candidate = fillAndCarveBlueprintInterior(bp, attemptCfg, baseSeed + attempt * 7919);
        if (!candidate) continue;
        const metrics = analyzeLoopDifficulty(candidate);
        const s = scoreDifficultyCandidate(metrics, difficulty);
        if (s > bestScore) {
          bestScore = s;
          bestTiles = candidate;
        }
      }
    }

    if (!bestTiles) {
      throw new Error(`Blueprint "${config.shape}" generated too few rotatable tiles.`);
    }
    return {
      number: config.number ?? 1,
      shape: config.shape ?? 'rectangle',
      shapeLabel: shapeLabel ?? 'Loop',
      difficulty,
      cols,
      rows,
      symmetric,
      tiles: bestTiles
    };
  }

  if (cells.length < 4) {
    throw new Error(`Silhouette "${config.shape}" produced too few 2-core cells (${cells.length}).`);
  }

  if (config.targetTiles && cells.length > config.targetTiles) {
    cells = carveHollowCore(cells, cols, rows, symmetric, config.targetTiles, rng);
  }

  const minDeductionRatio = config.minDeductionRatio ?? 0.95;
  let bestTiles = null;
  let bestRatio = -1;
  let bestDiffScore = -Infinity;

  for (let attempt = 0; attempt < 16; attempt++) {
    const attemptCfg = attempt < 8
      ? config
      : {
          ...config,
          targetAvgDeg: Math.max(
            difficulty === 'Easy' || difficulty === 'Normal' ? 2.02 : 2.34,
            (config.targetAvgDeg ?? 2.14) - (attempt - 7) * 0.02
          ),
          targetCrossCap: attempt >= 12 && (difficulty === 'Easy' || difficulty === 'Normal')
            ? 0
            : (config.targetCrossCap ?? 0.08)
        };
    const candidate = buildPuzzleFromCells(cells, cols, rows, symmetric, attemptCfg, baseSeed + attempt * 7919);
    if (!candidate) continue;
    const metrics = analyzeLoopDifficulty(candidate);

    if (difficulty === 'Easy' || difficulty === 'Normal') {
      const s = scoreDifficultyCandidate(metrics, difficulty);
      if (metrics.forcedRatio >= minDeductionRatio) {
        if (s > bestDiffScore) {
          bestDiffScore = s;
          bestTiles = candidate;
          bestRatio = metrics.forcedRatio;
        }
      } else if (bestDiffScore === -Infinity && metrics.forcedRatio > bestRatio) {
        bestRatio = metrics.forcedRatio;
        bestTiles = candidate;
      }
    } else {
      const s = scoreDifficultyCandidate(metrics, difficulty);
      if (s > bestDiffScore) {
        bestDiffScore = s;
        bestTiles = candidate;
      }
    }
  }

  if (!bestTiles) {
    throw new Error(`Silhouette "${config.shape}" generated too few rotatable tiles.`);
  }

  return {
    number: config.number ?? 1,
    shape: config.shape ?? 'rectangle',
    shapeLabel: shapeLabel ?? 'Loop',
    difficulty,
    cols,
    rows,
    symmetric,
    tiles: bestTiles
  };
}
