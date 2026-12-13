import { readMaze } from './maze-engine.js';

const lessons = [
  ['Easy', 'Hold toward an edge to tilt. Let go to level the board.', [
    '#####',
    '#S.E#',
    '#####',
  ]],
  ['Easy', 'Change direction at the corner.', [
    '#######',
    '#S....#',
    '#####.#',
    '#####E#',
    '#######',
  ]],
  ['Easy', 'Roll over the yellow checkpoint to open the exit.', [
    '#######',
    '#S...E#',
    '###.###',
    '#..C..#',
    '#######',
  ]],
  ['Normal', 'Pick a route through the forks.', [
    '#########',
    '#S......#',
    '###.###.#',
    '#...#...#',
    '#.###.###',
    '#......E#',
    '#########',
  ]],
  ['Normal', 'Go around the holes. A shorter tilt helps on narrow turns.', [
    '#########',
    '#S..#...#',
    '#.O...O.#',
    '#...#...#',
    '###...###',
    '#....E..#',
    '#########',
  ]],
];

const turns = [[2, 0], [0, 2], [-2, 0], [0, -2]];

function carveMaze(size, seed) {
  const pick = limit => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor(seed / 4294967296 * limit);
  };
  const side = size * 2 + 1;
  const map = Array.from({length: side}, () => Array(side).fill('#'));
  const root = {x: 1 + 2 * pick(size), y: 1 + 2 * pick(size), depth: 0};
  map[root.y][root.x] = '.';
  const stack = [root];
  const leaves = [];
  let exit = root;
  while (stack.length) {
    const node = stack.at(-1);
    const {x, y, depth} = node;
    const options = turns.filter(([dx, dy]) => x + dx > 0 && x + dx < side - 1 && y + dy > 0 && y + dy < side - 1 && map[y + dy][x + dx] === '#');
    if (!options.length) {
      if (!node.branched && node !== root) leaves.push(node);
      stack.pop();
      continue;
    }
    const [dx, dy] = options[pick(options.length)];
    const next = {x: x + dx, y: y + dy, depth: depth + 1};
    map[y + dy / 2][x + dx / 2] = '.';
    map[next.y][next.x] = '.';
    node.branched = true;
    stack.push(next);
    if (next.depth > exit.depth) exit = next;
  }
  return {map, root, exit, branches: leaves.filter(leaf => leaf !== exit)};
}

function campaignMaze(number, used) {
  const size = number < 11 ? 3 : number < 21 ? 4 : number < 28 ? 5 : 6;
  const hard = number >= 10 && number % 5 === 0;
  const veryHard = number >= 20 && number % 10 === 0;
  const checkpoint = number >= 8 && (number % 4 === 0 || veryHard);
  const pits = number >= 12 && number % 3 !== 1;
  const candidates = [];
  for (let sample = 0; sample < 32; sample++) {
    const candidate = carveMaze(size, 8209 + number * 7919 + sample * 10007);
    if (candidate.branches.length < (checkpoint ? 1 : 0) + (pits ? 1 : 0)) continue;
    candidates.push(candidate);
  }
  candidates.sort((a, b) => hard ? b.exit.depth - a.exit.depth : a.exit.depth - b.exit.depth);
  for (const {map, root, exit, branches} of candidates) {
    map[root.y][root.x] = 'S';
    map[exit.y][exit.x] = 'E';
    if (checkpoint) {
      const stop = branches.shift();
      map[stop.y][stop.x] = 'C';
    }
    if (pits) for (const hole of branches.slice(0, hard ? 3 : 1)) map[hole.y][hole.x] = 'O';
    const rows = map.map(row => row.join(''));
    const key = rows.join('\n');
    if (used.has(key)) continue;
    used.add(key);
    return [veryHard ? 'Very Hard' : hard ? 'Hard' : 'Normal', '', rows];
  }
  throw new Error(`No distinct maze for level ${number}.`);
}

const layouts = new Set(lessons.map(([, , rows]) => rows.join('\n')));
export const MAZE_LEVELS = [...lessons, ...Array.from({length: 25}, (_, index) => campaignMaze(index + 6, layouts))]
  .map(([difficulty, cue, rows]) => ({difficulty, cue, maze: readMaze(rows)}));
