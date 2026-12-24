import { readMaze } from './maze-engine.js';

export const TOTAL_LEVELS = 500;

export const WORLDS = [
  {id: 1, name: 'First Roll', start: 1, end: 50},
  {id: 2, name: 'Kinetic Arcade', start: 51, end: 100},
  {id: 3, name: 'Clockwork & Gravity', start: 101, end: 150},
  {id: 4, name: 'Surface Alchemy', start: 151, end: 200},
  {id: 5, name: 'Rift Chambers', start: 201, end: 250},
  {id: 6, name: 'Shifting Labyrinths', start: 251, end: 300},
  {id: 7, name: 'Iron Clockwork', start: 301, end: 350},
  {id: 8, name: 'Shattered Vaults', start: 351, end: 400},
  {id: 9, name: 'Labyrinth Mastery', start: 401, end: 450},
  {id: 10, name: 'Grand Citadel', start: 451, end: 500},
];

export function worldForLevel(levelNumber) {
  return WORLDS[Math.min(WORLDS.length - 1, Math.floor((levelNumber - 1) / 50))];
}

function mulberry32(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function randInt(rng, min, max) {
  return min + Math.floor(rng() * (max - min + 1));
}

function shuffleWith(items, rng) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function hasSafeRoute(maze, {allowSwitch = true, allowPortals = true, oneShotCracked = true} = {}) {
  const {start, rows, checkpoint, portals, keys, cracked} = maze;
  const portalMap = new Map(portals.map(p => [`${Math.floor(p.x)},${Math.floor(p.y)}`, {
    x: Math.floor(p.target.x), y: Math.floor(p.target.y),
  }]));
  const keyMap = new Map(keys.map((k, idx) => [`${Math.floor(k.x)},${Math.floor(k.y)}`, 1 << idx]));
  const crackedMap = oneShotCracked && cracked.length
    ? new Map(cracked.map((d, idx) => [`${d.col},${d.row}`, 1n << BigInt(idx)]))
    : null;
  const fullMask = (1 << keys.length) - 1;
  const first = [Math.floor(start.x), Math.floor(start.y), 0, 0, 0, 0n];
  const seen = new Set([first.join(',')]);
  const queue = [first];

  for (let head = 0; head < queue.length; head++) {
    const [x, y, open, stamped, keyMask, dMask] = queue[head];
    if (rows[y][x] === 'E' && (!checkpoint || stamped) && keyMask === fullMask) return true;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const tile = rows[ny]?.[nx];
      if (!tile || '#ORABW'.includes(tile) || (tile === 'G' && !open) || (tile === 'T' && !allowSwitch)) continue;
      if (!allowPortals && (tile === 'P' || tile === 'Q')) continue;
      const dBit = crackedMap ? (crackedMap.get(`${nx},${ny}`) ?? 0n) : 0n;
      if (dBit && (dMask & dBit) !== 0n) continue;
      const nextOpen = open || (tile === 'T' ? 1 : 0);
      const nextStamped = stamped || (tile === 'C' ? 1 : 0);
      const nextMask = keyMask | (keyMap.get(`${nx},${ny}`) ?? 0);
      const nextDMask = dMask | dBit;
      const warp = allowPortals ? portalMap.get(`${nx},${ny}`) : null;
      const state = warp
        ? [warp.x, warp.y, nextOpen, nextStamped, nextMask, nextDMask]
        : [nx, ny, nextOpen, nextStamped, nextMask, nextDMask];
      const id = state.join(',');
      if (seen.has(id)) continue;
      seen.add(id);
      queue.push(state);
    }
  }
  return false;
}

export function shortestRouteLength(maze, avoid) {
  const {start, rows, checkpoint, portals, keys, cracked} = maze;
  const portalMap = new Map(portals.map(p => [`${Math.floor(p.x)},${Math.floor(p.y)}`, {
    x: Math.floor(p.target.x), y: Math.floor(p.target.y),
  }]));
  const keyMap = new Map(keys.map((k, idx) => [`${Math.floor(k.x)},${Math.floor(k.y)}`, 1 << idx]));
  const crackedMap = cracked.length
    ? new Map(cracked.map((d, idx) => [`${d.col},${d.row}`, 1n << BigInt(idx)]))
    : null;
  const fullMask = (1 << keys.length) - 1;
  const first = [Math.floor(start.x), Math.floor(start.y), 0, 0, 0, 0n];
  const seen = new Map([[first.join(','), 0]]);
  const queue = [first];

  for (let head = 0; head < queue.length; head++) {
    const cur = queue[head];
    const [x, y, open, stamped, keyMask, dMask] = cur;
    const dist = seen.get(cur.join(','));
    if (rows[y][x] === 'E' && (!checkpoint || stamped) && keyMask === fullMask) return dist;
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      const tile = rows[ny]?.[nx];
      if (!tile || '#ORABW'.includes(tile) || (tile === 'G' && !open)) continue;
      if (avoid?.(tile, nx, ny)) continue;
      const dBit = crackedMap ? (crackedMap.get(`${nx},${ny}`) ?? 0n) : 0n;
      if (dBit && (dMask & dBit) !== 0n) continue;
      const nextOpen = open || (tile === 'T' ? 1 : 0);
      const nextStamped = stamped || (tile === 'C' ? 1 : 0);
      const nextMask = keyMask | (keyMap.get(`${nx},${ny}`) ?? 0);
      const nextDMask = dMask | dBit;
      const warp = portalMap.get(`${nx},${ny}`);
      const state = warp
        ? [warp.x, warp.y, nextOpen, nextStamped, nextMask, nextDMask]
        : [nx, ny, nextOpen, nextStamped, nextMask, nextDMask];
      const id = state.join(',');
      if (seen.has(id)) continue;
      seen.set(id, dist + 1);
      queue.push(state);
    }
  }
  return -1;
}

// Peaks come after practice with the newest obstacle, before the next lesson.
const rolloutPeaks = new Map([
  [10, 'R'], [15, 'A'], [20, '+'], [25, 'G'], [29, 'I'], [32, 'I'], [36, 'M'], [40, 'M'], [50, '><^v'],
  [59, 'B'], [70, '*'], [79, 'P'], [89, 'Q'], [99, 'D'], [105, 'X'], [110, 'x'], [119, 'HV'], [125, 'W'],
]);
const rolloutSummits = new Set([70, 99, 125]);

export function difficultyForLevel(n) {
  if (n === 500) return 'Extreme';
  if (n <= 5) return 'Easy';
  if (n <= 125) return rolloutSummits.has(n) ? 'Very Hard' : rolloutPeaks.has(n) ? 'Hard' : 'Normal';
  const slot = (n - 1) % 10; // 0..9 sawtooth cycle
  if (slot === 0 || slot === 5) return 'Normal';
  if (slot === 9) return n >= 300 ? 'Extreme' : 'Very Hard';
  if (slot === 4 || (slot === 8 && n >= 260)) return 'Very Hard';
  return n >= 180 || slot === 3 || slot === 8 ? 'Hard' : 'Normal';
}

const COMBO_THEMES = [
  ['ice', 'mud', 'wells'],
  ['bumpers', 'armor', 'saws'],
  ['portals', 'keys', 'gate'],
  ['conveyors', 'cracked', 'pulses'],
  ['ice', 'conveyors', 'holes', 'saws'],
  ['mud', 'pulses', 'altPulse', 'keys'],
  ['portals', 'dualPortals', 'armor', 'bumpers'],
  ['cracked', 'wells', 'gate', 'keys'],
  ['ice', 'bumpers', 'pulses', 'saws'],
  ['portals', 'cracked', 'conveyors', 'armor'],
  ['mud', 'wells', 'gate', 'saws'],
  ['ice', 'mud', 'portals', 'dualPortals', 'keys'],
  ['armor', 'bumpers', 'pulses', 'altPulse', 'saws'],
  ['conveyors', 'cracked', 'wells', 'gate', 'holes'],
  ['ice', 'portals', 'dualPortals', 'saws', 'wells', 'keys'],
];

function recipeForLevel(n, rng) {
  const diff = difficultyForLevel(n);
  const slot = (n - 1) % 10;
  const isBreather = (slot === 0 || slot === 5) && !rolloutPeaks.has(n);
  const isBoss = slot === 4 || slot === 9;

  // Determine board size (always odd dimensions)
  let width = 11;
  let height = 7;
  if (n <= 11) { width = 9; height = 7; }
  else if (n <= 40) {
    width = n >= 20 && rolloutPeaks.has(n) ? 13 : 11;
    height = isBreather ? 7 : 9;
  }
  else if (n <= 60) { width = isBoss ? 11 : 9 + (n > 30 ? 2 : 0); height = isBoss ? 9 : 7; }
  else if (n <= 150) { width = isBoss ? 13 : 11; height = isBoss ? 9 : 9; }
  else if (n <= 320) { width = isBoss ? 15 : 11 + (slot >= 6 ? 2 : 0); height = isBoss ? 11 : 9; }
  else { width = isBoss ? 17 : n >= 440 ? 15 : 13; height = isBoss ? 11 : 9 + (n >= 380 ? 2 : 0); }

  const opts = {
    width, height, diff, isBreather, isBoss,
    checkpoint: n >= 15 && (!isBreather || n >= 80) && (n % 2 === 1 || isBoss || n >= 100),
    holes: 0, redWalls: 0, orangeWalls: 0, hearts: 0,
    gate: false, ice: 0, mud: 0, conveyors: 0,
    bumpers: 0, keys: 0, portals: false, dualPortals: false,
    cracked: 0, pulses: 0, altPulse: false, patrols: 0, wells: 0,
  };

  if (n <= 125) {
    // Structured mechanic rollout across first 125 levels
    if (n >= 2) opts.holes = n < 20 ? 2 : 3;
    if (n >= 6) opts.redWalls = n < 20 ? 3 : 4;
    if (n >= 11) opts.orangeWalls = n < 25 ? 3 : 4;
    if (n >= 16) opts.hearts = 1;
    if (n >= 21 && (n <= 25 || n % 3 === 0 || isBoss)) opts.gate = true;
    if (n >= 26 && (n <= 32 || n % 2 === 0)) opts.ice = 5;
    if (n >= 33 && (n <= 40 || n % 2 === 1)) opts.mud = 4;
    if (n >= 12 && n <= 40 && !isBreather) {
      opts.redWalls += 2;
      opts.orangeWalls += 1;
      if (opts.ice) opts.ice += 2;
      if (opts.mud) opts.mud += 2;
    }
    if (n >= 41 && (n <= 50 || n % 3 === 1)) opts.conveyors = 4;
    if (n >= 51 && (n <= 60 || n % 2 === 0)) opts.bumpers = isBoss ? 4 : 3;
    if (n >= 61 && (n <= 70 || n % 3 === 2 || isBoss)) opts.keys = n >= 95 && isBoss ? 2 : 1;
    if (n >= 71 && (n <= 90 || n % 4 === 1)) opts.portals = true;
    if (n >= 81 && (n <= 90 || (opts.portals && isBoss))) {
      opts.dualPortals = true;
      opts.width = Math.max(opts.width, 13);
    }
    if (n >= 91 && (n <= 100 || n % 3 === 0)) opts.cracked = 4;
    if (n >= 101 && (n <= 110 || n % 3 === 1)) {
      opts.pulses = 3;
      opts.altPulse = n >= 106;
    }
    if (n >= 111 && (n <= 120 || n % 3 === 2 || isBoss)) opts.patrols = isBoss ? 2 : 1;
    if (n >= 121) opts.wells = n >= 123 ? 2 : 1;
    if (isBreather) {
      opts.holes = Math.min(opts.holes, 2);
      opts.redWalls = Math.min(opts.redWalls, 2);
      opts.patrols = n >= 111 && n <= 120 ? 1 : 0;
      opts.wells = n >= 121 ? 1 : 0;
    }
  } else {
    // Levels 126-500: escalating permutations & combinations
    const themeIdx = Math.floor((n - 126) / 5) % COMBO_THEMES.length;
    const theme = new Set(COMBO_THEMES[themeIdx]);
    const tier = n <= 220 ? 1 : n <= 350 ? 2 : 3;
    if (n >= 220 && isBoss) {
      const bonus = COMBO_THEMES[(themeIdx + 3) % COMBO_THEMES.length];
      for (const item of bonus.slice(0, tier + 1)) theme.add(item);
    }
    if (n >= 450 && slot >= 7) {
      theme.add('portals'); theme.add('saws'); theme.add('pulses'); theme.add('altPulse');
    }

    opts.holes = (theme.has('holes') || rng() < .55) ? (isBreather ? 2 : 2 + tier) : 1;
    opts.redWalls = isBreather ? 2 : 3 + tier + (isBoss ? 2 : 0);
    if (theme.has('armor') || rng() < .45) {
      opts.orangeWalls = isBreather ? 2 : 3 + tier;
      opts.hearts = tier >= 2 ? 2 : 1;
    }
    if (theme.has('gate') || (isBoss && rng() < .5)) opts.gate = true;
    if (theme.has('ice')) opts.ice = 5 + tier * 2;
    if (theme.has('mud')) opts.mud = 4 + tier;
    if (theme.has('conveyors')) opts.conveyors = 4 + tier;
    if (theme.has('bumpers')) opts.bumpers = isBreather ? 2 : 3 + tier;
    if (theme.has('keys') || isBoss) opts.keys = isBoss && tier >= 2 ? 2 : 1;
    if (theme.has('portals')) {
      opts.portals = true;
      opts.dualPortals = theme.has('dualPortals') && width >= 13;
    }
    if (theme.has('cracked')) opts.cracked = isBreather ? 3 : 4 + tier;
    if (theme.has('pulses')) {
      opts.pulses = isBreather ? 2 : 3 + tier;
      opts.altPulse = theme.has('altPulse') || tier >= 2;
    }
    if (theme.has('saws')) opts.patrols = isBreather ? 1 : Math.min(3, 1 + Math.floor(tier * .8) + (isBoss ? 1 : 0));
    if (theme.has('wells')) opts.wells = isBreather ? 1 : Math.min(2, 1 + Math.floor(tier / 2));
  }
  return opts;
}

function makeGrid(width, height, fill = '#') {
  return Array.from({length: height}, () => Array(width).fill(fill));
}

function carveMaze(grid, startX, startY, rng, {minX, maxX, minY, maxY, braid = .3}) {
  const stack = [[startX, startY]];
  grid[startY][startX] = '.';
  while (stack.length) {
    const [cx, cy] = stack[stack.length - 1];
    const dirs = shuffleWith([[0, -2], [2, 0], [0, 2], [-2, 0]], rng);
    let carved = false;
    for (const [dx, dy] of dirs) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < minX || nx > maxX || ny < minY || ny > maxY || grid[ny][nx] !== '#') continue;
      grid[cy + dy / 2][cx + dx / 2] = '.';
      grid[ny][nx] = '.';
      stack.push([nx, ny]);
      carved = true;
      break;
    }
    if (!carved) stack.pop();
  }
  if (braid > 0) {
    for (let y = minY; y <= maxY; y += 2) {
      for (let x = minX; x <= maxX; x += 2) {
        if (grid[y][x] !== '.') continue;
        const openDirs = [[0, -1], [1, 0], [0, 1], [-1, 0]].filter(([dx, dy]) => grid[y + dy]?.[x + dx] === '.');
        if (openDirs.length === 1 && rng() < braid) {
          const candidates = shuffleWith([[0, -1], [1, 0], [0, 1], [-1, 0]], rng);
          for (const [dx, dy] of candidates) {
            const wx = x + dx;
            const wy = y + dy;
            const nx = x + dx * 2;
            const ny = y + dy * 2;
            if (nx >= minX && nx <= maxX && ny >= minY && ny <= maxY && grid[wy][wx] === '#' && grid[ny][nx] === '.') {
              grid[wy][wx] = '.';
              break;
            }
          }
        }
      }
    }
  }
}

function bfsReachable(grid, sx, sy) {
  const dist = new Map([[`${sx},${sy}`, 0]]);
  const queue = [[sx, sy]];
  for (let head = 0; head < queue.length; head++) {
    const [x, y] = queue[head];
    const d = dist.get(`${x},${y}`);
    for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (grid[ny]?.[nx] !== '.' && !'SCTPGQ*+'.includes(grid[ny]?.[nx])) continue;
      const k = `${nx},${ny}`;
      if (dist.has(k)) continue;
      dist.set(k, d + 1);
      queue.push([nx, ny]);
    }
  }
  return dist;
}

function pickSwitchCell(grid, gx, gy, reach, rng) {
  const gateNeighbors = [[gx - 1, gy], [gx + 1, gy], [gx, gy - 1], [gx, gy + 1]]
    .filter(([nx, ny]) => reach.has(`${nx},${ny}`));
  const bestGateNeighbor = gateNeighbors
    .sort((a, b) => (reach.get(`${a[0]},${a[1]}`) ?? 0) - (reach.get(`${b[0]},${b[1]}`) ?? 0))[0];
  const distG = bestGateNeighbor ? bfsReachable(grid, bestGateNeighbor[0], bestGateNeighbor[1]) : new Map();
  const directSG = bestGateNeighbor ? (reach.get(`${bestGateNeighbor[0]},${bestGateNeighbor[1]}`) ?? 0) : 0;

  const candidates = [...reach.entries()]
    .filter(([k]) => {
      const [cx, cy] = k.split(',').map(Number);
      return grid[cy][cx] === '.';
    })
    .map(([k, dS]) => {
      const [cx, cy] = k.split(',').map(Number);
      const dG = distG.get(k) ?? 0;
      const manhattan = Math.abs(cx - gx) + Math.abs(cy - gy);
      const detour = (dS + dG) - directSG;
      const openNeighbors = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]
        .filter(([nx, ny]) => grid[ny]?.[nx] && !'#R'.includes(grid[ny][nx])).length;
      const isDeadEnd = openNeighbors === 1 ? 1 : 0;
      return {cx, cy, dS, dG, manhattan, detour, isDeadEnd, score: detour * 6 + isDeadEnd * 10 + dG * 2 + manhattan};
    });
  if (!candidates.length) return null;

  // Strongly prefer dead-end side branches well off the direct S -> G path
  let pool = candidates.filter(c => c.detour >= 6 && c.manhattan >= 4 && c.dG >= 4);
  if (!pool.length) pool = candidates.filter(c => c.detour >= 4 && c.manhattan >= 4 && c.dG >= 4);
  if (!pool.length) pool = candidates.filter(c => c.detour >= 4 && c.manhattan >= 3 && c.dG >= 3);
  if (!pool.length) pool = candidates.filter(c => c.detour >= 2 && c.manhattan >= 3 && c.dG >= 3);
  if (!pool.length) pool = candidates.filter(c => c.manhattan >= 3 && c.dG >= 3);
  if (!pool.length) pool = candidates;

  pool.sort((a, b) => b.score - a.score);
  return pool[randInt(rng, 0, Math.min(1, pool.length - 1))];
}

function pickOffRoutePortalSwitch(grid, entryX, entryY, targetX, targetY, rng) {
  const reachS = bfsReachable(grid, entryX, entryY);
  const reachT = bfsReachable(grid, targetX, targetY);
  const direct = reachS.get(`${targetX},${targetY}`) ?? 0;
  const candidates = [...reachS.entries()]
    .filter(([k]) => {
      const [cx, cy] = k.split(',').map(Number);
      return grid[cy][cx] === '.';
    })
    .map(([k, dS]) => {
      const [cx, cy] = k.split(',').map(Number);
      const dT = reachT.get(k) ?? 0;
      const detour = (dS + dT) - direct;
      const openNeighbors = [[cx - 1, cy], [cx + 1, cy], [cx, cy - 1], [cx, cy + 1]]
        .filter(([nx, ny]) => grid[ny]?.[nx] && !'#R'.includes(grid[ny][nx])).length;
      const isDeadEnd = openNeighbors === 1 ? 1 : 0;
      return {cx, cy, detour, isDeadEnd, score: detour * 6 + isDeadEnd * 10 + dS + dT};
    });
  if (!candidates.length) return null;
  let pool = candidates.filter(c => c.detour >= 4);
  if (!pool.length) pool = candidates.filter(c => c.detour >= 2);
  if (!pool.length) pool = candidates;
  pool.sort((a, b) => b.score - a.score);
  return pool[randInt(rng, 0, Math.min(1, pool.length - 1))];
}

function sealExitWithGate(grid, startX, startY, exitX, exitY) {
  const openNeighbors = [[exitX - 1, exitY], [exitX + 1, exitY], [exitX, exitY - 1], [exitX, exitY + 1]]
    .filter(([nx, ny]) => grid[ny]?.[nx] === '.');
  if (!openNeighbors.length) return false;
  for (const [gx, gy] of openNeighbors) {
    if (gx === startX && gy === startY) continue;
    const saved = [];
    for (const [ox, oy] of openNeighbors) {
      if (ox !== gx || oy !== gy) {
        saved.push([ox, oy, grid[oy][ox]]);
        grid[oy][ox] = '#';
      }
    }
    grid[gy][gx] = '#';
    const reach = bfsReachable(grid, startX, startY);
    const gateAccessible = [[gx - 1, gy], [gx + 1, gy], [gx, gy - 1], [gx, gy + 1]]
      .some(([ax, ay]) => (ax !== exitX || ay !== exitY) && reach.has(`${ax},${ay}`));
    if (gateAccessible) {
      grid[gy][gx] = 'G';
      return {gx, gy, reach};
    }
    grid[gy][gx] = '.';
    for (const [ox, oy, ch] of saved) grid[oy][ox] = ch;
  }
  return false;
}

function buildTopology(opts, rng) {
  const {width, height, gate, portals, dualPortals} = opts;
  const grid = makeGrid(width, height, '#');

  if (portals && width >= 11) {
    // Split into 2 or 3 solid-walled chambers connected only by portals
    const regions = dualPortals && width >= 13
      ? [{minX: 1, maxX: 3}, {minX: 5, maxX: width - 6}, {minX: width - 4, maxX: width - 2}]
      : [{minX: 1, maxX: width === 11 ? 5 : 5}, {minX: width === 11 ? 7 : 7, maxX: width - 2}];
    for (const r of regions) {
      carveMaze(grid, r.minX, 1, rng, {minX: r.minX, maxX: r.maxX, minY: 1, maxY: height - 2, braid: .32});
    }
    const sx = regions[0].minX;
    const sy = 1;
    grid[sy][sx] = 'S';
    const last = regions[regions.length - 1];
    const ex = last.maxX;
    const ey = height - 2;
    grid[ey][ex] = 'E';

    const r0Reach = [...bfsReachable(grid, sx, sy).entries()]
      .filter(([k]) => k !== `${sx},${sy}`)
      .sort((a, b) => b[1] - a[1]);
    const [p1x, p1y] = r0Reach[0][0].split(',').map(Number);
    grid[p1y][p1x] = 'P';

    const r1Reach = [...bfsReachable(grid, regions[1].minX, 1).keys()];
    const p2c = r1Reach[randInt(rng, 0, Math.min(2, r1Reach.length - 1))].split(',').map(Number);
    grid[p2c[1]][p2c[0]] = 'P';

    if (regions.length === 3) {
      const r1Far = [...bfsReachable(grid, p2c[0], p2c[1]).entries()]
        .filter(([k]) => k !== `${p2c[0]},${p2c[1]}`)
        .sort((a, b) => b[1] - a[1]);
      const [q1x, q1y] = r1Far[0][0].split(',').map(Number);
      grid[q1y][q1x] = 'Q';
      const r2Reach = [...bfsReachable(grid, last.minX, 1).keys()]
        .filter(k => k !== `${ex},${ey}`);
      const q2c = r2Reach[0].split(',').map(Number);
      grid[q2c[1]][q2c[0]] = 'Q';

      if (gate) {
        const sealed = sealExitWithGate(grid, q2c[0], q2c[1], ex, ey);
        if (sealed) {
          const pick = pickOffRoutePortalSwitch(grid, sx, sy, p1x, p1y, rng)
            ?? pickOffRoutePortalSwitch(grid, p2c[0], p2c[1], q1x, q1y, rng);
          if (pick) grid[pick.cy][pick.cx] = 'T';
        }
      }
    } else if (gate) {
      const sealed = sealExitWithGate(grid, p2c[0], p2c[1], ex, ey);
      if (sealed) {
        const pick = pickOffRoutePortalSwitch(grid, sx, sy, p1x, p1y, rng);
        if (pick) grid[pick.cy][pick.cx] = 'T';
      }
    }
    return grid;
  }

  const mode = randInt(rng, 0, 3);
  if (mode === 0 && !gate) {
    // Serpentine Gauntlet with alcoves
    const lanes = Math.floor((height - 1) / 2);
    for (let lane = 0; lane < lanes; lane++) {
      const y = 1 + lane * 2;
      for (let x = 1; x <= width - 2; x++) grid[y][x] = '.';
      if (lane < lanes - 1) {
        const dropX = lane % 2 === 0 ? width - 2 : 1;
        grid[y + 1][dropX] = '.';
        // Carve 1-2 resting alcoves into divider
        for (let a = 0; a < 2; a++) {
          const ax = randInt(rng, 2, width - 3);
          if (grid[y + 1][ax] === '#') grid[y + 1][ax] = '.';
        }
      }
    }
    grid[1][1] = 'S';
    const endX = (lanes - 1) % 2 === 0 ? width - 2 : 1;
    grid[height - 2][endX] = 'E';
    return grid;
  }

  if (mode === 1 && !gate) {
    // Open Arena with pillars
    for (let y = 1; y <= height - 2; y++) {
      for (let x = 1; x <= width - 2; x++) grid[y][x] = '.';
    }
    const pillarCount = Math.floor((width * height) / 14);
    for (let i = 0; i < pillarCount; i++) {
      const px = randInt(rng, 2, width - 3);
      const py = randInt(rng, 2, height - 3);
      if ((px <= 2 && py <= 2) || (px >= width - 3 && py >= height - 3)) continue;
      grid[py][px] = '#';
    }
    grid[1][1] = 'S';
    grid[height - 2][width - 2] = 'E';
    return grid;
  }

  // Braided Labyrinth / Gate-Choke Labyrinth
  if (gate) {
    let bestGrid = null;
    let bestDetour = -1;
    for (let retry = 0; retry < 6; retry++) {
      const g = makeGrid(width, height, '#');
      carveMaze(g, 1, 1, rng, {minX: 1, maxX: width - 2, minY: 1, maxY: height - 2, braid: .18});
      g[1][1] = 'S';
      const reach = bfsReachable(g, 1, 1);
      const far = [...reach.entries()].filter(([k]) => k !== '1,1').sort((a, b) => b[1] - a[1]);
      const [ex, ey] = far[0][0].split(',').map(Number);
      g[ey][ex] = 'E';
      const sealed = sealExitWithGate(g, 1, 1, ex, ey);
      if (!sealed) continue;
      const pick = pickSwitchCell(g, sealed.gx, sealed.gy, sealed.reach, rng);
      if (!pick) continue;
      g[pick.cy][pick.cx] = 'T';
      if (pick.detour > bestDetour) {
        bestDetour = pick.detour;
        bestGrid = g;
      }
      if (pick.detour >= 6) return g;
    }
    if (bestGrid) return bestGrid;
  }

  carveMaze(grid, 1, 1, rng, {minX: 1, maxX: width - 2, minY: 1, maxY: height - 2, braid: gate ? .18 : .34});
  grid[1][1] = 'S';
  const reach = bfsReachable(grid, 1, 1);
  const far = [...reach.entries()].filter(([k]) => k !== '1,1').sort((a, b) => b[1] - a[1]);
  const [ex, ey] = far[0][0].split(',').map(Number);
  grid[ey][ex] = 'E';

  if (gate) {
    const sealed = sealExitWithGate(grid, 1, 1, ex, ey);
    if (sealed) {
      const pick = pickSwitchCell(grid, sealed.gx, sealed.gy, sealed.reach, rng);
      if (pick) grid[pick.cy][pick.cx] = 'T';
    }
  }
  return grid;
}

function switchDetour(grid) {
  let sx, sy, gx, gy, tx, ty;
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[0].length; x++) {
      const ch = grid[y][x];
      if (ch === 'S') { sx = x; sy = y; }
      if (ch === 'G') { gx = x; gy = y; }
      if (ch === 'T') { tx = x; ty = y; }
    }
  }
  if (sx === undefined || gx === undefined || tx === undefined) return Infinity;
  const distFrom = (rx, ry) => {
    const dist = new Map([[`${rx},${ry}`, 0]]);
    const q = [[rx, ry]];
    for (let i = 0; i < q.length; i++) {
      const [x, y] = q[i];
      const d = dist.get(`${x},${y}`);
      for (const [nx, ny] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
        const ch = grid[ny]?.[nx];
        if (!ch || '#ORABWG'.includes(ch)) continue;
        const k = `${nx},${ny}`;
        if (!dist.has(k)) { dist.set(k, d + 1); q.push([nx, ny]); }
      }
    }
    return dist;
  };
  const dS = distFrom(sx, sy);
  const gateAdj = [[gx - 1, gy], [gx + 1, gy], [gx, gy - 1], [gx, gy + 1]]
    .filter(([x, y]) => dS.has(`${x},${y}`))
    .sort((a, b) => dS.get(`${a[0]},${a[1]}`) - dS.get(`${b[0]},${b[1]}`))[0];
  if (!gateAdj || !dS.has(`${tx},${ty}`)) return Infinity;
  const dG = distFrom(gateAdj[0], gateAdj[1]);
  if (!dG.has(`${tx},${ty}`)) return Infinity;
  return dS.get(`${tx},${ty}`) + dG.get(`${tx},${ty}`) - dS.get(`${gateAdj[0]},${gateAdj[1]}`);
}

function isGridValid(grid, opts) {
  try {
    const maze = readMaze(grid.map(r => r.join('')));
    if (!hasSafeRoute(maze)) return false;
    if (maze.rows.some(r => r.includes('G')) && hasSafeRoute(maze, {allowSwitch: false})) return false;
    if (opts.portals && maze.portals.length && hasSafeRoute(maze, {allowPortals: false})) return false;
    return true;
  } catch {
    return false;
  }
}

function applyOverlays(grid, opts, rng) {
  const height = grid.length;
  const width = grid[0].length;
  let sx = 1, sy = 1, ex = width - 2, ey = height - 2;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (grid[y][x] === 'S') { sx = x; sy = y; }
    if (grid[y][x] === 'E') { ex = x; ey = y; }
  }
  const nearEndOrStart = (x, y) =>
    Math.abs(x - sx) + Math.abs(y - sy) <= 1 || Math.abs(x - ex) + Math.abs(y - ey) <= 1;

  // 1. Checkpoint
  if (opts.checkpoint) {
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] === '.' && !nearEndOrStart(x, y)) dots.push([x, y]);
    }
    for (const [cx, cy] of shuffleWith(dots, rng).slice(0, 6)) {
      grid[cy][cx] = 'C';
      if (isGridValid(grid, opts)) break;
      grid[cy][cx] = '.';
    }
  }

  // 2. Crystal Key Gems
  if (opts.keys > 0) {
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] === '.' && !nearEndOrStart(x, y)) dots.push([x, y]);
    }
    let placed = 0;
    for (const [kx, ky] of shuffleWith(dots, rng)) {
      if (placed >= opts.keys) break;
      grid[ky][kx] = '*';
      if (isGridValid(grid, opts)) placed++;
      else grid[ky][kx] = '.';
    }
  }

  // 3. Red spiked & orange shock walls (replacing interior # walls only)
  const wallCells = [];
  for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
    if (grid[y][x] !== '#') continue;
    if (Math.abs(x - sx) + Math.abs(y - sy) <= 1) continue;
    const touchesOpen = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]
      .some(([nx, ny]) => grid[ny]?.[nx] && grid[ny][nx] !== '#');
    if (touchesOpen) wallCells.push([x, y]);
  }
  const canBeRedWall = (wx, wy) => {
    for (const [nx, ny] of [[wx - 1, wy], [wx + 1, wy], [wx, wy - 1], [wx, wy + 1]]) {
      const adj = grid[ny]?.[nx];
      if (!adj) continue;
      if ('SEBI'.includes(adj)) return false;
      if (!'#RAGBOW'.includes(adj)) {
        const opp = grid[2 * ny - wy]?.[2 * nx - wx];
        if (!opp || '#RAGBOW'.includes(opp)) return false;
      }
    }
    return true;
  };
  const shuffledWalls = shuffleWith(wallCells, rng);
  const usedWall = new Set();
  let redPlaced = 0;
  for (const [wx, wy] of shuffledWalls) {
    if (redPlaced >= opts.redWalls) break;
    if (!canBeRedWall(wx, wy)) continue;
    grid[wy][wx] = 'R';
    usedWall.add(`${wx},${wy}`);
    redPlaced++;
  }
  let placedOrange = 0;
  for (const [wx, wy] of shuffledWalls) {
    if (placedOrange >= opts.orangeWalls) break;
    if (usedWall.has(`${wx},${wy}`)) continue;
    grid[wy][wx] = 'A';
    usedWall.add(`${wx},${wy}`);
    placedOrange++;
  }

  // 4. Heart pickups when orange walls exist
  if (placedOrange > 0 && opts.hearts > 0) {
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] === '.' && !nearEndOrStart(x, y)) dots.push([x, y]);
    }
    let placed = 0;
    for (const [hx, hy] of shuffleWith(dots, rng)) {
      if (placed >= opts.hearts) break;
      grid[hy][hx] = '+';
      placed++;
    }
  }

  // 5. Holes, Bumpers, Gravity Wells (verified with isGridValid after every placement)
  const placeBlocking = (symbol, count, minChebyshevStart = 2) => {
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== '.') continue;
      if (Math.max(Math.abs(x - sx), Math.abs(y - sy)) < minChebyshevStart) continue;
      if (Math.max(Math.abs(x - ex), Math.abs(y - ey)) < 2) continue;
      const adj = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].map(([nx, ny]) => grid[ny]?.[nx]);
      if (symbol === 'B' && adj.some(ch => ch && 'ROW'.includes(ch))) continue;
      if (adj.some(ch => ch === 'R')) continue;
      const pinchesRed = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]
        .some(([nx, ny]) => grid[ny]?.[nx] && !'#RAGBOW'.includes(grid[ny][nx]) && grid[2 * ny - y]?.[2 * nx - x] === 'R');
      if (pinchesRed) continue;
      dots.push([x, y]);
    }
    let placed = 0;
    for (const [ox, oy] of shuffleWith(dots, rng)) {
      if (placed >= count) break;
      grid[oy][ox] = symbol;
      if (isGridValid(grid, opts) && switchDetour(grid) >= 4) placed++;
      else grid[oy][ox] = '.';
    }
  };
  placeBlocking('O', opts.holes, 2);
  placeBlocking('B', opts.bumpers, 2);
  placeBlocking('W', opts.wells, 2);

  // 6. Moving Patrol Saws (span >= 3, interior alcove, max gap <= 2, no overlap with hazards/objectives)
  if (opts.patrols > 0) {
    const usedRows = new Set();
    const usedCols = new Set();
    const candidates = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== '.' || nearEndOrStart(x, y)) continue;
      for (const axis of ['H', 'V']) candidates.push([x, y, axis]);
    }
    let placed = 0;
    for (const [px, py, axis] of shuffleWith(candidates, rng)) {
      if (placed >= opts.patrols) break;
      if (axis === 'H' && usedRows.has(py)) continue;
      if (axis === 'V' && usedCols.has(px)) continue;
      let min = axis === 'H' ? px : py;
      let max = min;
      const blocked = '#RAGB';
      if (axis === 'H') {
        while (min > 1 && !blocked.includes(grid[py][min - 1])) min--;
        while (max < width - 2 && !blocked.includes(grid[py][max + 1])) max++;
      } else {
        while (min > 1 && !blocked.includes(grid[min - 1][px])) min--;
        while (max < height - 2 && !blocked.includes(grid[max + 1][px])) max++;
      }
      if (max - min < 2) continue;
      let clean = true;
      let interiorAlcove = false;
      let gap = 0;
      let maxGap = 0;
      for (let i = min; i <= max; i++) {
        const ch = axis === 'H' ? grid[py][i] : grid[i][px];
        if ('SCEPQ*OWGTDIXMx><^v'.includes(ch)) { clean = false; break; }
        const perp = axis === 'H'
          ? [grid[py - 1]?.[i], grid[py + 1]?.[i]]
          : [grid[i]?.[px - 1], grid[i]?.[px + 1]];
        const hasSafe = perp.some(n => n && !'#RAGBOW'.includes(n));
        if (hasSafe) {
          if (i > min && i < max) interiorAlcove = true;
          gap = 0;
        } else {
          gap++;
          if (gap > maxGap) maxGap = gap;
        }
      }
      if (!clean || !interiorAlcove || maxGap > 2) continue;
      grid[py][px] = axis;
      if (axis === 'H') usedRows.add(py);
      else usedCols.add(px);
      placed++;
    }
  }

  // 7. Timed Pulse Traps (X / x)
  if (opts.pulses > 0) {
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== '.' || nearEndOrStart(x, y)) continue;
      const openNeighbors = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]
        .filter(([nx, ny]) => grid[ny]?.[nx] && !'#RAGBOW'.includes(grid[ny][nx])).length;
      if (openNeighbors >= 2) dots.push([x, y]);
    }
    let placed = 0;
    for (const [px, py] of shuffleWith(dots, rng)) {
      if (placed >= opts.pulses) break;
      grid[py][px] = opts.altPulse && placed % 2 === 1 ? 'x' : 'X';
      placed++;
    }
  }

  // 8. Conveyors (never pointing straight into R, O, or W)
  if (opts.conveyors > 0) {
    const dirs = [['>', 1, 0], ['<', -1, 0], ['^', 0, -1], ['v', 0, 1]];
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] === '.' && !nearEndOrStart(x, y)) dots.push([x, y]);
    }
    let placed = 0;
    for (const [cx, cy] of shuffleWith(dots, rng)) {
      if (placed >= opts.conveyors) break;
      for (const [sym, dx, dy] of shuffleWith(dirs, rng)) {
        const t1 = grid[cy + dy]?.[cx + dx];
        const t2 = grid[cy + dy * 2]?.[cx + dx * 2];
        if (t1 && !'#RAGBOW'.includes(t1) && (!t2 || !'ROW'.includes(t2))) {
          grid[cy][cx] = sym;
          placed++;
          break;
        }
      }
    }
  }

  // 9. Turbo Boost & Mud floor zones
  const paintFloor = (symbol, count) => {
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] === '.' && (x !== sx || y !== sy)) dots.push([x, y]);
    }
    let placed = 0;
    for (const [fx, fy] of shuffleWith(dots, rng)) {
      if (placed >= count) break;
      grid[fy][fx] = symbol;
      placed++;
    }
  };
  paintFloor('I', opts.ice);
  paintFloor('M', opts.mud);

  // 10. Cracked Floors (D) — straight-through corridors only, verified one-shot solvable
  if (opts.cracked > 0) {
    const maxCracked = Math.min(opts.cracked, opts.isBoss ? 6 : 4);
    const dots = [];
    for (let y = 1; y < height - 1; y++) for (let x = 1; x < width - 1; x++) {
      if (grid[y][x] !== '.' || nearEndOrStart(x, y)) continue;
      const l = grid[y][x - 1], r = grid[y][x + 1], u = grid[y - 1][x], d = grid[y + 1][x];
      const hThrough = l && r && !'#RAGBOW'.includes(l) && !'#RAGBOW'.includes(r);
      const vThrough = u && d && !'#RAGBOW'.includes(u) && !'#RAGBOW'.includes(d);
      if (!hThrough && !vThrough) continue;
      if ([l, r, u, d].some(ch => ch && 'IMGHV'.includes(ch))) continue;
      dots.push([x, y]);
    }
    let placed = 0;
    for (const [dx, dy] of shuffleWith(dots, rng)) {
      if (placed >= maxCracked) break;
      grid[dy][dx] = 'D';
      if (isGridValid(grid, opts)) placed++;
      else grid[dy][dx] = '.';
    }
  }
}

export function generateLevelMap(levelNumber) {
  const focus = rolloutPeaks.get(levelNumber);
  const recovery = !focus && rolloutPeaks.has(levelNumber - 1);
  const early = levelNumber >= 12 && levelNumber <= 40;
  const targetLength = Math.min(44, (early ? 20 : 16) + Math.floor(levelNumber / 3));
  let preferred;
  for (let attempt = 0; attempt < 32; attempt++) {
    const rng = mulberry32((levelNumber * 2654435761) ^ ((attempt + 1) * 2246822519));
    const opts = recipeForLevel(levelNumber, rng);
    const grid = buildTopology(opts, rng);
    applyOverlays(grid, opts, rng);
    const rows = grid.map(r => r.join(''));
    if (!isGridValid(grid, opts)) continue;
    const maze = readMaze(rows);
    const length = shortestRouteLength(maze);
    if (length < Math.min(8, opts.width - 2)) continue;
    if (!focus && !recovery && !early) return rows;
    // A summit should use the mechanic the preceding levels taught.
    const focused = !focus || rows.some(row => [...row].some(tile => focus.includes(tile)));
    let fit = recovery ? Math.abs(length - (early ? 15 : 8)) : Math.abs(length - targetLength);
    if (early && !recovery) {
      const shelteredLength = shortestRouteLength(maze, (tile, x, y) => !'SECT*P+'.includes(tile) &&
        ((focus === 'I' || focus === 'M') && tile === focus ||
          [[x-1,y], [x+1,y], [x,y-1], [x,y+1]].some(([nx, ny]) => /^[RAO]$/.test(rows[ny]?.[nx]))));
      // Prefer routes that actually encounter an obstacle over longer empty detours.
      fit -= shelteredLength < 0 ? 6 : Math.min(6, shelteredLength - length);
    }
    if (!preferred || (focused && !preferred.focused) || (focused === preferred.focused && fit < preferred.fit)) {
      preferred = {rows, fit, focused};
    }
    if (attempt >= (focus ? 15 : 7) && preferred.focused) return preferred.rows;
  }
  if (preferred) return preferred.rows;
  // Deterministic guaranteed serpentine fallback
  const w = 11, h = 7;
  const grid = makeGrid(w, h, '#');
  for (let y = 1; y < h - 1; y += 2) for (let x = 1; x < w - 1; x++) grid[y][x] = '.';
  grid[2][w - 2] = '.';
  grid[4][1] = '.';
  grid[1][1] = 'S';
  grid[5][w - 2] = 'E';
  grid[3][Math.min(w - 3, 2 + (levelNumber % 5))] = 'C';
  return grid.map(r => r.join(''));
}
