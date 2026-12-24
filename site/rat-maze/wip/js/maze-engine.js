export const BALL_RADIUS = .25;
export const BUMPER_RADIUS = .34;
export const LURK_CAT_RADIUS = .46;
export const PATROL_RADIUS = .28;
export const MAZE_STEP = 1 / 120;
export const MAX_HEALTH = 3;
export const PULSE_CYCLE = 3.2;
export const CRUMBLE_TIME = .55;
export const WELL_PULL_RADIUS = 1.9;
export const WELL_CAPTURE_RADIUS = .30;
export const BOOST_DURATION = .9;
export const BOOST_MAX_SPEED = 6.4;

const belts = {'>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1]};
const wallPriority = {'#': 1, G: 1, A: 2, R: 3};

export function pulseState(clock, offset = 0) {
  const phase = ((clock + offset) % PULSE_CYCLE + PULSE_CYCLE) % PULSE_CYCLE;
  return phase < 1.55 ? 'safe' : phase < 2.10 ? 'warn' : 'active';
}

export function patrolPosition(patrol, clock) {
  const span = patrol.max - patrol.min;
  if (span <= 0) {
    return patrol.axis === 'H' ? {x: patrol.startPos, y: patrol.fixed} : {x: patrol.fixed, y: patrol.startPos};
  }
  const d = (patrol.startPos - patrol.min + clock * patrol.speed) % (2 * span);
  const pos = d <= span ? patrol.min + d : patrol.max - (d - span);
  return patrol.axis === 'H' ? {x: pos, y: patrol.fixed} : {x: patrol.fixed, y: pos};
}

export function readMaze(rows) {
  const width = rows[0].length;
  let start, exit, checkpoint, switchPad;
  const holes = [];
  const bumpers = [];
  const portalGroups = {P: [], Q: []};
  const cracked = [];
  const crackedIndex = new Map();
  const pulses = [];
  const hearts = [];
  const patrols = [];
  const keys = [];
  const wells = [];

  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error('Maze rows must have the same width.');
    for (const [x, tile] of [...row].entries()) {
      const point = {x: x + .5, y: y + .5};
      if (tile === 'S') start = point;
      if (tile === 'E') exit = point;
      if (tile === 'C') checkpoint = point;
      if (tile === 'O') holes.push(point);
      if (tile === 'T') switchPad = point;
      if (tile === 'B') bumpers.push(point);
      if (tile === 'P' || tile === 'Q') portalGroups[tile].push({...point, pair: tile});
      if (tile === 'D') {
        crackedIndex.set(`${x},${y}`, cracked.length);
        cracked.push({col: x, row: y, ...point});
      }
      if (tile === 'X' || tile === 'x') pulses.push({...point, offset: tile === 'X' ? 0 : PULSE_CYCLE / 2});
      if (tile === '+') hearts.push(point);
      if (tile === '*') keys.push(point);
      if (tile === 'W') wells.push(point);
      if (tile === 'H') {
        let minCol = x;
        let maxCol = x;
        while (minCol > 0 && !'#RAGB'.includes(row[minCol - 1])) minCol--;
        while (maxCol < width - 1 && !'#RAGB'.includes(row[maxCol + 1])) maxCol++;
        patrols.push({axis: 'H', min: minCol + .5, max: maxCol + .5, fixed: y + .5, startPos: x + .5, speed: 2.1});
      }
      if (tile === 'V') {
        let minRow = y;
        let maxRow = y;
        while (minRow > 0 && !'#RAGB'.includes(rows[minRow - 1][x])) minRow--;
        while (maxRow < rows.length - 1 && !'#RAGB'.includes(rows[maxRow + 1][x])) maxRow++;
        patrols.push({axis: 'V', min: minRow + .5, max: maxRow + .5, fixed: x + .5, startPos: y + .5, speed: 2.1});
      }
    }
  });
  if (!start || !exit) throw new Error('A maze needs a start and an exit.');

  const portals = [];
  for (const pair of ['P', 'Q']) {
    const group = portalGroups[pair];
    if (group.length && group.length !== 2) throw new Error(`Portal ${pair} must appear in a pair.`);
    if (group.length === 2) {
      portals.push({...group[0], target: group[1]}, {...group[1], target: group[0]});
    }
  }

  return {
    rows, width, height: rows.length, start, exit, checkpoint, holes, switchPad,
    bumpers, portals, cracked, crackedIndex, pulses, hearts, patrols, keys, wells,
    armored: rows.some(row => row.includes('A')),
    hasDynamic: holes.length > 0 || pulses.length > 0 || patrols.length > 0 || cracked.length > 0 || bumpers.length > 0 || wells.length > 0,
  };
}

export function createMarble(maze) {
  return {
    ...maze.start, vx: 0, vy: 0, stamped: false, falling: 0, won: false,
    gateOpen: false, checkpointGate: false, health: MAX_HEALTH, invulnerable: 0,
    clock: 0, portalCooldown: 0, portalLockedAt: null, boostTimer: 0, catCatch: null,
    crumble: maze.cracked.map(() => 0),
    takenHearts: maze.hearts.map(() => false),
    takenKeys: maze.keys.map(() => false),
    checkpointKeys: maze.keys.map(() => false),
    bumperFlash: maze.bumpers.map(() => 0),
    bumperSoundCooldown: 0,
  };
}

function hitsWall(maze, x, y, gateOpen) {
  const r = BALL_RADIUS;
  let hit;
  for (let row = Math.floor(y - r); row <= Math.floor(y + r); row++) {
    for (let col = Math.floor(x - r); col <= Math.floor(x + r); col++) {
      const tile = maze.rows[row]?.[col] ?? '#';
      if (!wallPriority[tile] || (tile === 'G' && gateOpen)) continue;
      const dx = x - Math.max(col, Math.min(x, col + 1));
      const dy = y - Math.max(row, Math.min(y, row + 1));
      if (dx * dx + dy * dy < r * r && (!hit || wallPriority[tile] > wallPriority[hit])) hit = tile;
    }
  }
  return hit;
}

export function isMarblePinned(maze, ball, tilt) {
  if (ball.won || ball.falling || Math.hypot(ball.vx, ball.vy) > .25) return false;
  const {x, y, gateOpen} = ball;
  const reach = .04;
  return (Math.abs(tilt.x) >= .10 && hitsWall(maze, x + Math.sign(tilt.x) * reach, y, gateOpen) === '#') ||
    (Math.abs(tilt.y) >= .10 && hitsWall(maze, x, y + Math.sign(tilt.y) * reach, gateOpen) === '#');
}

const enters = (ball, point, radius) => Math.hypot(ball.x - point.x, ball.y - point.y) < radius;

export function stepMaze(maze, ball, tilt, emitSound) {
  if (ball.won) return;

  ball.clock += MAZE_STEP;
  ball.bumperSoundCooldown = Math.max(0, ball.bumperSoundCooldown - MAZE_STEP);
  ball.portalCooldown = Math.max(0, ball.portalCooldown - MAZE_STEP);
  for (let i = 0; i < ball.bumperFlash.length; i++) {
    if (ball.bumperFlash[i] > 0) ball.bumperFlash[i] = Math.max(0, ball.bumperFlash[i] - MAZE_STEP);
  }
  for (let i = 0; i < ball.crumble.length; i++) {
    if (ball.crumble[i] > 0 && ball.crumble[i] < CRUMBLE_TIME) {
      ball.crumble[i] = Math.min(CRUMBLE_TIME, ball.crumble[i] + MAZE_STEP);
      if (ball.crumble[i] === CRUMBLE_TIME && !ball.falling) emitSound?.('glassBreak');
    }
  }

  if (ball.falling > 0) {
    ball.falling = Math.max(0, ball.falling - MAZE_STEP);
    if (!ball.falling) {
      if (!ball.health) {
        Object.assign(ball, createMarble(maze));
        return 'respawn';
      }
      Object.assign(ball, ball.stamped ? maze.checkpoint : maze.start, {
        vx: 0, vy: 0, gateOpen: ball.checkpointGate, invulnerable: 0, portalCooldown: 0,
        portalLockedAt: null, boostTimer: 0, catCatch: null,
      });
      if (!ball.stamped) {
        ball.health = MAX_HEALTH;
        ball.takenHearts.fill(false);
      }
      ball.crumble.fill(0);
      ball.takenKeys = [...ball.checkpointKeys];
      return 'respawn';
    }
    return;
  }

  ball.invulnerable = Math.max(0, ball.invulnerable - MAZE_STEP);
  ball.boostTimer = Math.max(0, ball.boostTimer - MAZE_STEP);
  const tile = maze.rows[Math.floor(ball.y)]?.[Math.floor(ball.x)] ?? '.';
  const boostPad = tile === 'I';
  const mud = tile === 'M';
  if (boostPad && !mud) ball.boostTimer = BOOST_DURATION;
  const boosted = ball.boostTimer > 0 && !mud;
  const [beltX, beltY] = belts[tile] ?? [0, 0];
  const hasTilt = Math.hypot(tilt.x, tilt.y) > 0;
  const drag = mud ? 8.5 : hasTilt ? (boosted ? 3.4 : 2.6) : (boosted ? 6.8 : 6.2);
  const steering = mud ? 10 : boosted ? 26 : 13.5;
  const damping = Math.exp(-MAZE_STEP * drag);
  ball.vx = (ball.vx + (tilt.x * steering + beltX * 13) * MAZE_STEP) * damping;
  ball.vy = (ball.vy + (tilt.y * steering + beltY * 13) * MAZE_STEP) * damping;
  for (const well of maze.wells) {
    const dx = well.x - ball.x;
    const dy = well.y - ball.y;
    const dist = Math.hypot(dx, dy);
    if (dist > 1e-4 && dist < WELL_PULL_RADIUS) {
      const pull = 9.5 * (1 - dist / WELL_PULL_RADIUS) * MAZE_STEP;
      ball.vx += (dx / dist) * pull;
      ball.vy += (dy / dist) * pull;
    }
  }
  const maxSpeed = boosted ? BOOST_MAX_SPEED : 4.2;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > maxSpeed) {
    ball.vx *= maxSpeed / speed;
    ball.vy *= maxSpeed / speed;
  }

  const x = ball.x + ball.vx * MAZE_STEP;
  const horizontal = hitsWall(maze, x, ball.y, ball.gateOpen);
  const hitSide = (horizontal === '#' || horizontal === 'G') && Math.abs(ball.vx) >= 2.4;
  if (horizontal) ball.vx *= horizontal === 'A' ? -.45 : -.12;
  else ball.x = x;
  const y = ball.y + ball.vy * MAZE_STEP;
  const vertical = hitsWall(maze, ball.x, y, ball.gateOpen);
  const hitEnd = (vertical === '#' || vertical === 'G') && Math.abs(ball.vy) >= 2.4;
  if (vertical) ball.vy *= vertical === 'A' ? -.45 : -.12;
  else ball.y = y;

  let bumperHit = false;
  for (let i = 0; i < maze.bumpers.length; i++) {
    const bumper = maze.bumpers[i];
    const dx = ball.x - bumper.x;
    const dy = ball.y - bumper.y;
    const dist = Math.hypot(dx, dy);
    const minDist = BALL_RADIUS + BUMPER_RADIUS;
    if (dist < minDist) {
      const nx = dist > 1e-6 ? dx / dist : 1;
      const ny = dist > 1e-6 ? dy / dist : 0;
      const targetX = bumper.x + nx * minDist;
      const targetY = bumper.y + ny * minDist;
      if (!hitsWall(maze, targetX, ball.y, ball.gateOpen)) ball.x = targetX;
      if (!hitsWall(maze, ball.x, targetY, ball.gateOpen)) ball.y = targetY;
      const dot = ball.vx * nx + ball.vy * ny;
      if (dot < 0) {
        ball.vx -= 2 * dot * nx;
        ball.vy -= 2 * dot * ny;
      }
      const launch = Math.min(5.5, Math.max(4.4, Math.hypot(ball.vx, ball.vy) * 1.15));
      ball.vx = nx * launch;
      ball.vy = ny * launch;
      ball.bumperFlash[i] = .22;
      if (!ball.bumperSoundCooldown) {
        ball.bumperSoundCooldown = .08;
        bumperHit = true;
      }
    }
  }

  if (horizontal === 'R' || vertical === 'R') {
    ball.falling = .42;
    return 'crash';
  }
  if ((horizontal === 'A' || vertical === 'A') && !ball.invulnerable) {
    ball.health--;
    if (!ball.health) {
      ball.falling = .42;
      return 'crash';
    }
    ball.invulnerable = .65;
    return 'damage';
  }
  const patrolIdx = maze.patrols.findIndex(patrol => enters(ball, patrolPosition(patrol, ball.clock), BALL_RADIUS + PATROL_RADIUS - .04));
  if (patrolIdx !== -1) {
    const catPos = patrolPosition(maze.patrols[patrolIdx], ball.clock);
    ball.falling = .42;
    ball.catCatch = {kind: 'patrol', index: patrolIdx, x: catPos.x, y: catPos.y, ratX: ball.x, ratY: ball.y};
    emitSound?.('cat');
    return 'crash';
  }
  if (maze.pulses.some(pulse => pulseState(ball.clock, pulse.offset) === 'active' && enters(ball, pulse, .36))) {
    ball.falling = .42;
    emitSound?.('laser');
    return 'crash';
  }
  const caughtByWell = maze.wells.some(well => enters(ball, well, WELL_CAPTURE_RADIUS));
  const holeIdx = maze.holes.findIndex(hole => enters(ball, hole, LURK_CAT_RADIUS));
  if (holeIdx !== -1) {
    const hole = maze.holes[holeIdx];
    ball.falling = .42;
    ball.catCatch = {kind: 'lurking', index: holeIdx, x: hole.x, y: hole.y, ratX: ball.x, ratY: ball.y};
    emitSound?.('cat');
    return 'fall';
  }
  if (caughtByWell ||
      maze.cracked.some((tilePos, i) => ball.crumble[i] >= CRUMBLE_TIME && enters(ball, tilePos, .34))) {
    ball.falling = .42;
    if (caughtByWell) emitSound?.('well');
    return 'fall';
  }

  if (hitSide || hitEnd) emitSound?.('wall');
  const nextTile = maze.rows[Math.floor(ball.y)]?.[Math.floor(ball.x)] ?? '.';
  if (nextTile !== tile) {
    if (nextTile === 'M') emitSound?.('mud');
    else if (nextTile === 'I') emitSound?.('boost');
    else if (belts[nextTile] && !belts[tile]) emitSound?.('belt');
  }

  let crackedHit = false;
  const cIdx = maze.crackedIndex.get(`${Math.floor(ball.x)},${Math.floor(ball.y)}`);
  if (cIdx !== undefined && ball.crumble[cIdx] === 0) {
    ball.crumble[cIdx] = MAZE_STEP;
    crackedHit = true;
  }

  if (ball.portalLockedAt && !enters(ball, ball.portalLockedAt, .48)) {
    ball.portalLockedAt = null;
  }
  if (!ball.portalCooldown && !ball.portalLockedAt) {
    const portal = maze.portals.find(entry => enters(ball, entry, .34));
    if (portal) {
      ball.x = portal.target.x;
      ball.y = portal.target.y;
      ball.vx *= .6;
      ball.vy *= .6;
      ball.portalCooldown = 1.0;
      ball.portalLockedAt = portal.target;
      return 'portal';
    }
  }

  if (ball.health < MAX_HEALTH) {
    const heartIdx = maze.hearts.findIndex((heart, i) => !ball.takenHearts[i] && enters(ball, heart, .38));
    if (heartIdx !== -1) {
      ball.takenHearts[heartIdx] = true;
      ball.health = Math.min(MAX_HEALTH, ball.health + 1);
      return 'heal';
    }
  }

  const keyIdx = maze.keys.findIndex((keyPos, i) => !ball.takenKeys[i] && enters(ball, keyPos, .39));
  if (keyIdx !== -1) {
    ball.takenKeys[keyIdx] = true;
    return 'key';
  }
  if (maze.switchPad && !ball.gateOpen && enters(ball, maze.switchPad, .39)) {
    ball.gateOpen = true;
    return 'switch';
  }
  if (maze.checkpoint && !ball.stamped && enters(ball, maze.checkpoint, .40)) {
    ball.stamped = true;
    ball.checkpointGate = ball.gateOpen;
    ball.checkpointKeys = [...ball.takenKeys];
    return 'checkpoint';
  }
  if ((!maze.checkpoint || ball.stamped) && ball.takenKeys.every(Boolean) && enters(ball, maze.exit, .39)) {
    ball.won = true;
    return 'win';
  }
  if (bumperHit) return 'bumper';
  if (crackedHit) return 'crack';
}
