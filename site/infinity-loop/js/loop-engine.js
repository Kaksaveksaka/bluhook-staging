export const LOOP_N = 1;
export const LOOP_E = 2;
export const LOOP_S = 4;
export const LOOP_W = 8;

export const LOOP_DIRS = Object.freeze([
  Object.freeze({bit: LOOP_N, opp: LOOP_S, dx: 0, dy: -1}),
  Object.freeze({bit: LOOP_E, opp: LOOP_W, dx: 1, dy: 0}),
  Object.freeze({bit: LOOP_S, opp: LOOP_N, dx: 0, dy: 1}),
  Object.freeze({bit: LOOP_W, opp: LOOP_E, dx: -1, dy: 0})
]);

export function rotateMaskCW(mask, steps = 1) {
  const s = ((steps % 4) + 4) % 4;
  const clean = mask & 15;
  if (s === 0) return clean;
  return ((clean << s) | (clean >> (4 - s))) & 15;
}

export function maskDegree(mask) {
  const m = mask & 15;
  return (m & 1) + ((m >> 1) & 1) + ((m >> 2) & 1) + ((m >> 3) & 1);
}

export function tileKind(mask) {
  const m = mask & 15;
  const deg = maskDegree(m);
  if (deg === 0) return 'empty';
  if (deg === 1) return 'cap';
  if (deg === 2) return (m === (LOOP_N | LOOP_S) || m === (LOOP_E | LOOP_W)) ? 'straight' : 'curve';
  if (deg === 3) return 'tee';
  return 'cross';
}

export function tilePeriod(mask) {
  const kind = tileKind(mask);
  if (kind === 'empty' || kind === 'cross') return 1;
  if (kind === 'straight') return 2;
  return 4;
}

const CANONICAL_BASES = Object.freeze({
  empty: 0,
  cap: LOOP_N,
  curve: LOOP_N | LOOP_E,
  straight: LOOP_N | LOOP_S,
  tee: LOOP_N | LOOP_E | LOOP_S,
  cross: LOOP_N | LOOP_E | LOOP_S | LOOP_W
});

export function canonicalTile(mask) {
  const clean = mask & 15;
  const kind = tileKind(clean);
  const baseMask = CANONICAL_BASES[kind];
  const period = tilePeriod(clean);
  for (let rot = 0; rot < period; rot++) {
    if (rotateMaskCW(baseMask, rot) === clean) {
      return {kind, baseMask, rot, period};
    }
  }
  return {kind, baseMask: clean, rot: 0, period: 1};
}

function resolveTileMask(tile) {
  if (typeof tile.baseMask === 'number') {
    return rotateMaskCW(tile.baseMask, tile.rot ?? 0);
  }
  return (tile.mask ?? tile.solvedMask ?? 0) & 15;
}

export function analyzeLoopBoard(tiles, byCoord = null) {
  const coordMap = byCoord ?? new Map(tiles.map(t => [`${t.x},${t.y}`, t]));
  const masks = new Map();
  const adj = new Map();
  const tileOpenEnds = new Map();

  let activeTiles = 0;
  let openEnds = 0;
  let matchedConnectors = 0;
  let totalConnectors = 0;
  let matchedTiles = 0;

  for (const tile of tiles) {
    const mask = resolveTileMask(tile);
    masks.set(tile.id, mask);
    adj.set(tile.id, []);
  }

  for (const tile of tiles) {
    const mask = masks.get(tile.id);
    if (!mask) {
      tileOpenEnds.set(tile.id, 0);
      continue;
    }
    activeTiles++;
    let tileOpen = 0;
    for (const dir of LOOP_DIRS) {
      if (!(mask & dir.bit)) continue;
      totalConnectors++;
      const neighbor = coordMap.get(`${tile.x + dir.dx},${tile.y + dir.dy}`);
      if (neighbor && (masks.get(neighbor.id) & dir.opp)) {
        matchedConnectors++;
        adj.get(tile.id).push(neighbor.id);
      } else {
        tileOpen++;
        openEnds++;
      }
    }
    tileOpenEnds.set(tile.id, tileOpen);
    if (tileOpen === 0) matchedTiles++;
  }

  const closedTileIds = new Set();
  const visited = new Set();

  for (const tile of tiles) {
    if (visited.has(tile.id) || !masks.get(tile.id)) continue;
    const queue = [tile.id];
    const component = [];
    let allClosed = true;
    visited.add(tile.id);

    for (let i = 0; i < queue.length; i++) {
      const id = queue[i];
      component.push(id);
      if (tileOpenEnds.get(id) > 0) allClosed = false;
      const neighbors = adj.get(id);
      if (!neighbors.length) allClosed = false;
      for (const nextId of neighbors) {
        if (!visited.has(nextId)) {
          visited.add(nextId);
          queue.push(nextId);
        }
      }
    }

    if (allClosed && component.length >= 2) {
      for (const id of component) closedTileIds.add(id);
    }
  }

  const progressRatio = totalConnectors > 0 ? matchedConnectors / totalConnectors : 0;
  return {
    openEnds,
    matchedConnectors,
    totalConnectors,
    matchedTiles,
    activeTiles,
    closedTileIds,
    tileOpenEnds,
    adj,
    progressRatio,
    won: activeTiles > 0 && openEnds === 0
  };
}

export class LoopState {
  constructor(level) {
    this.level = level;
    this.tiles = level.tiles.map(raw => {
      const canon = canonicalTile(raw.solvedMask);
      const rot = ((raw.initialRot ?? canon.rot) % 4 + 4) % 4;
      return {
        id: raw.id,
        x: raw.x,
        y: raw.y,
        kind: canon.kind,
        baseMask: canon.baseMask,
        period: canon.period,
        solvedMask: raw.solvedMask & 15,
        solvedRot: canon.rot,
        rot,
        visualTurns: rot,
        locked: false
      };
    });
    this.byId = new Map(this.tiles.map(t => [t.id, t]));
    this.byCoord = new Map(this.tiles.map(t => [`${t.x},${t.y}`, t]));
    this.moves = 0;
    this.hints = 3;
    this.undoStack = [];
    this.lastTappedId = null;
    this.analysis = analyzeLoopBoard(this.tiles, this.byCoord);
    this.won = this.analysis.won;
  }

  currentMask(tile) {
    return rotateMaskCW(tile.baseMask, tile.rot);
  }

  isTileSolved(tile) {
    return this.currentMask(tile) === tile.solvedMask;
  }

  tap(id) {
    if (this.won) return {changed: false, won: true, newlyClosedIds: [], tile: null};
    const tile = this.byId.get(id);
    if (!tile || tile.locked) return {changed: false, won: this.won, newlyClosedIds: [], tile: tile ?? null};
    if (tile.period === 1) {
      this.lastTappedId = id;
      return {changed: false, symmetric: true, won: this.won, newlyClosedIds: [], tile};
    }

    const prevClosed = this.analysis.closedTileIds;
    this.undoStack.push({id, prevRot: tile.rot, prevVisualTurns: tile.visualTurns});
    tile.rot = (tile.rot + 1) % 4;
    tile.visualTurns += 1;
    this.moves += 1;
    this.lastTappedId = id;

    this.analysis = analyzeLoopBoard(this.tiles, this.byCoord);
    this.won = this.analysis.won;

    const newlyClosedIds = [];
    for (const closedId of this.analysis.closedTileIds) {
      if (!prevClosed.has(closedId)) newlyClosedIds.push(closedId);
    }

    return {changed: true, symmetric: false, won: this.won, newlyClosedIds, tile};
  }

  undo() {
    if (this.won || !this.undoStack.length) return {changed: false, tile: null};
    let entry = null;
    while (this.undoStack.length) {
      const candidate = this.undoStack.pop();
      const t = this.byId.get(candidate.id);
      if (t && !t.locked) {
        entry = candidate;
        break;
      }
    }
    if (!entry) return {changed: false, tile: null};

    const tile = this.byId.get(entry.id);
    tile.rot = entry.prevRot;
    tile.visualTurns = entry.prevVisualTurns;
    this.analysis = analyzeLoopBoard(this.tiles, this.byCoord);
    this.won = this.analysis.won;
    return {changed: true, tile};
  }

  hint() {
    if (this.won || this.hints <= 0) return null;
    const candidates = this.tiles.filter(t => !t.locked && !this.isTileSolved(t));
    if (!candidates.length) return null;

    candidates.sort((a, b) => {
      const openDiff = (this.analysis.tileOpenEnds.get(b.id) ?? 0) - (this.analysis.tileOpenEnds.get(a.id) ?? 0);
      if (openDiff !== 0) return openDiff;
      return b.period - a.period || a.id - b.id;
    });

    const tile = candidates[0];
    const prevClosed = this.analysis.closedTileIds;
    const currentPhase = tile.rot % tile.period;
    const targetPhase = tile.solvedRot % tile.period;
    const delta = ((targetPhase - currentPhase) % tile.period + tile.period) % tile.period;

    tile.rot = (tile.rot + delta) % 4;
    tile.visualTurns += delta;
    tile.locked = true;
    this.hints -= 1;
    this.lastTappedId = tile.id;
    this.undoStack = this.undoStack.filter(entry => entry.id !== tile.id);

    this.analysis = analyzeLoopBoard(this.tiles, this.byCoord);
    this.won = this.analysis.won;

    const newlyClosedIds = [];
    for (const closedId of this.analysis.closedTileIds) {
      if (!prevClosed.has(closedId)) newlyClosedIds.push(closedId);
    }

    return {tile, won: this.won, newlyClosedIds};
  }

  waveDistances(originId = null) {
    const steps = new Map();
    if (!this.tiles.length) return {steps, maxStep: 0};

    let origin = originId !== null && originId !== undefined ? this.byId.get(originId) : null;
    if (!origin) {
      const cx = (this.level.cols - 1) / 2;
      const cy = (this.level.rows - 1) / 2;
      let bestDist = Infinity;
      for (const tile of this.tiles) {
        const d = Math.hypot(tile.x - cx, tile.y - cy);
        if (d < bestDist) {
          bestDist = d;
          origin = tile;
        }
      }
    }

    const adj = this.analysis.adj;
    const bfsFrom = (startTile, baseStep) => {
      const queue = [startTile.id];
      steps.set(startTile.id, baseStep);
      for (let i = 0; i < queue.length; i++) {
        const id = queue[i];
        const nextStep = steps.get(id) + 1;
        for (const nextId of adj.get(id) ?? []) {
          if (!steps.has(nextId)) {
            steps.set(nextId, nextStep);
            queue.push(nextId);
          }
        }
      }
    };

    bfsFrom(origin, 0);

    // Handle any disjoint closed components smoothly radiating from origin.
    while (steps.size < this.tiles.length) {
      let bestTile = null;
      let bestDist = Infinity;
      for (const tile of this.tiles) {
        if (steps.has(tile.id)) continue;
        const d = Math.abs(tile.x - origin.x) + Math.abs(tile.y - origin.y);
        if (d < bestDist) {
          bestDist = d;
          bestTile = tile;
        }
      }
      if (!bestTile) break;
      bfsFrom(bestTile, Math.max(1, Math.round(bestDist * 0.7)));
    }

    let maxStep = 0;
    for (const val of steps.values()) {
      if (val > maxStep) maxStep = val;
    }
    return {steps, maxStep};
  }

  snapshot() {
    return {
      level: this.level.number,
      rots: this.tiles.map(t => t.rot),
      lockedIds: this.tiles.filter(t => t.locked).map(t => t.id),
      hints: this.hints,
      moves: this.moves
    };
  }

  restore(saved) {
    if (!saved || saved.level !== this.level.number) return false;
    if (!Array.isArray(saved.rots) || saved.rots.length !== this.tiles.length) return false;
    const lockedSet = new Set(Array.isArray(saved.lockedIds) ? saved.lockedIds : []);
    for (let i = 0; i < this.tiles.length; i++) {
      const tile = this.tiles[i];
      const rot = Number.isInteger(saved.rots[i]) ? ((saved.rots[i] % 4) + 4) % 4 : tile.rot;
      tile.rot = rot;
      tile.visualTurns = rot;
      tile.locked = lockedSet.has(tile.id);
    }
    if (Number.isInteger(saved.hints) && saved.hints >= 0) this.hints = saved.hints;
    if (Number.isInteger(saved.moves) && saved.moves >= 0) this.moves = saved.moves;
    this.undoStack = [];
    this.analysis = analyzeLoopBoard(this.tiles, this.byCoord);
    this.won = this.analysis.won;
    return true;
  }
}
