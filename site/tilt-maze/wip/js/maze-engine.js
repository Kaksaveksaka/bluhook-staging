export const BALL_RADIUS = .25;
export const MAZE_STEP = 1 / 120;
export const MAX_HEALTH = 3;
const belts = {'>': [1, 0], '<': [-1, 0], '^': [0, -1], v: [0, 1]};

export function readMaze(rows) {
  const width = rows[0].length;
  let start, exit, checkpoint, switchPad;
  const holes = [];
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error('Maze rows must have the same width.');
    for (const [x, tile] of [...row].entries()) {
      const point = {x: x + .5, y: y + .5};
      if (tile === 'S') start = point;
      if (tile === 'E') exit = point;
      if (tile === 'C') checkpoint = point;
      if (tile === 'O') holes.push(point);
      if (tile === 'T') switchPad = point;
    }
  });
  if (!start || !exit) throw new Error('A maze needs a start and an exit.');
  return {rows, width, height: rows.length, start, exit, checkpoint, holes, switchPad,
    armored: rows.some(row => row.includes('A'))};
}

export function createMarble(maze) {
  return {...maze.start, vx: 0, vy: 0, stamped: false, falling: 0, won: false,
    gateOpen: false, checkpointGate: false, health: MAX_HEALTH, invulnerable: 0};
}

const wallPriority = {'#': 1, G: 1, A: 2, R: 3};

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

const enters = (ball, point, radius) => Math.hypot(ball.x - point.x, ball.y - point.y) < radius;

export function stepMaze(maze, ball, tilt) {
  if (ball.won) return;
  if (ball.falling > 0) {
    ball.falling = Math.max(0, ball.falling - MAZE_STEP);
    if (!ball.falling) {
      Object.assign(ball, ball.stamped ? maze.checkpoint : maze.start, {vx: 0, vy: 0,
        gateOpen: ball.checkpointGate, health: MAX_HEALTH, invulnerable: 0});
      return 'respawn';
    }
    return;
  }

  ball.invulnerable = Math.max(0, ball.invulnerable - MAZE_STEP);
  const tile = maze.rows[Math.floor(ball.y)][Math.floor(ball.x)];
  const ice = tile === 'I';
  const [beltX, beltY] = belts[tile] ?? [0, 0];
  const damping = Math.exp(-MAZE_STEP * (ice ? .85 : Math.hypot(tilt.x, tilt.y) ? 3.1 : 6));
  const steering = ice ? 14 : 22;
  ball.vx = (ball.vx + (tilt.x * steering + beltX * 13) * MAZE_STEP) * damping;
  ball.vy = (ball.vy + (tilt.y * steering + beltY * 13) * MAZE_STEP) * damping;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 5.5) {
    ball.vx *= 5.5 / speed;
    ball.vy *= 5.5 / speed;
  }
  const x = ball.x + ball.vx * MAZE_STEP;
  const horizontal = hitsWall(maze, x, ball.y, ball.gateOpen);
  if (horizontal) ball.vx *= horizontal === 'A' ? -.45 : -.12;
  else ball.x = x;
  const y = ball.y + ball.vy * MAZE_STEP;
  const vertical = hitsWall(maze, ball.x, y, ball.gateOpen);
  if (vertical) ball.vy *= vertical === 'A' ? -.45 : -.12;
  else ball.y = y;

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

  if (maze.holes.some(hole => enters(ball, hole, .34))) {
    ball.falling = .42;
    return 'fall';
  }
  if (maze.switchPad && !ball.gateOpen && enters(ball, maze.switchPad, .39)) {
    ball.gateOpen = true;
    return 'switch';
  }
  if (maze.checkpoint && !ball.stamped && enters(ball, maze.checkpoint, .40)) {
    ball.stamped = true;
    ball.checkpointGate = ball.gateOpen;
    return 'checkpoint';
  }
  if ((!maze.checkpoint || ball.stamped) && enters(ball, maze.exit, .39)) {
    ball.won = true;
    return 'win';
  }
}
