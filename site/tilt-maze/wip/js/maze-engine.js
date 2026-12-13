export const BALL_RADIUS = .25;
export const MAZE_STEP = 1 / 120;

export function readMaze(rows) {
  const width = rows[0].length;
  let start, exit, checkpoint;
  const holes = [];
  rows.forEach((row, y) => {
    if (row.length !== width) throw new Error('Maze rows must have the same width.');
    for (const [x, tile] of [...row].entries()) {
      const point = {x: x + .5, y: y + .5};
      if (tile === 'S') start = point;
      if (tile === 'E') exit = point;
      if (tile === 'C') checkpoint = point;
      if (tile === 'O') holes.push(point);
    }
  });
  if (!start || !exit) throw new Error('A maze needs a start and an exit.');
  return {rows, width, height: rows.length, start, exit, checkpoint, holes};
}

export function createMarble(maze) {
  return {...maze.start, vx: 0, vy: 0, stamped: false, falling: 0, won: false};
}

function hitsWall(maze, x, y) {
  const r = BALL_RADIUS;
  for (let row = Math.floor(y - r); row <= Math.floor(y + r); row++) {
    for (let col = Math.floor(x - r); col <= Math.floor(x + r); col++) {
      const tile = maze.rows[row]?.[col];
      if (tile && tile !== '#') continue;
      const dx = x - Math.max(col, Math.min(x, col + 1));
      const dy = y - Math.max(row, Math.min(y, row + 1));
      if (dx * dx + dy * dy < r * r) return true;
    }
  }
  return false;
}

const enters = (ball, point, radius) => Math.hypot(ball.x - point.x, ball.y - point.y) < radius;

export function stepMaze(maze, ball, tilt) {
  if (ball.won) return;
  if (ball.falling > 0) {
    ball.falling = Math.max(0, ball.falling - MAZE_STEP);
    if (!ball.falling) {
      Object.assign(ball, ball.stamped ? maze.checkpoint : maze.start, {vx: 0, vy: 0});
      return 'respawn';
    }
    return;
  }

  const damping = Math.exp(-MAZE_STEP * (Math.hypot(tilt.x, tilt.y) ? 3.1 : 6));
  ball.vx = (ball.vx + tilt.x * 22 * MAZE_STEP) * damping;
  ball.vy = (ball.vy + tilt.y * 22 * MAZE_STEP) * damping;
  const speed = Math.hypot(ball.vx, ball.vy);
  if (speed > 5.5) {
    ball.vx *= 5.5 / speed;
    ball.vy *= 5.5 / speed;
  }
  const x = ball.x + ball.vx * MAZE_STEP;
  if (hitsWall(maze, x, ball.y)) ball.vx *= -.12;
  else ball.x = x;
  const y = ball.y + ball.vy * MAZE_STEP;
  if (hitsWall(maze, ball.x, y)) ball.vy *= -.12;
  else ball.y = y;

  if (maze.holes.some(hole => enters(ball, hole, .34))) {
    ball.falling = .42;
    return 'fall';
  }
  if (maze.checkpoint && !ball.stamped && enters(ball, maze.checkpoint, .40)) {
    ball.stamped = true;
    return 'checkpoint';
  }
  if ((!maze.checkpoint || ball.stamped) && enters(ball, maze.exit, .39)) {
    ball.won = true;
    return 'win';
  }
}
