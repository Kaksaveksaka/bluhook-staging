import { readMaze } from './maze-engine.js';
import { TOTAL_LEVELS, difficultyForLevel, generateLevelMap, worldForLevel } from './maze-generator.js';

const handcrafted = new Map([
  [1, ['Easy', 'Hold toward an edge or use arrows to scurry to the cheese.', '#####/#S.E#/#####']],
  [2, ['Easy', 'Steer around corners and watch out for the lurking cat.', '#######/#S....#/#####.#/#..O..#/#E....#/#######']],
  [3, ['Easy', 'Step on the yellow star checkpoint to unlock the cheese.', '#########/#S..#..E#/#.#...#.#/#...C...#/#########']],
  [4, ['Normal', 'Weave between lurking cats. Short nudges help on tight turns.', '#########/#S..#...#/#.O...O.#/#...#...#/###...###/#..O...E#/#########']],
  [5, ['Normal', '', '#########/#S..#..E#/#.#.O.#.#/#...#...#/#.O.#.O.#/#..C....#/#########']],
  [6, ['Normal', 'Red spiked walls reset the rat on contact.', '#########/#S....R.#/#.RRR...#/#.....R##/#..RRR..#/#......E#/#########']],
  [7, ['Normal', '', '#########/#S..O.R.#/#.##R##.#/#..C....#/#.###.#.#/#R....OE#/#########']],
  [8, ['Normal', '', '###########/#S...#...E#/#.#.O#O.#.#/#...C.....#/#.R.###.R.#/#.........#/###########']],
  [9, ['Normal', '', '###########/#S..R..#..#/#.#.#..#O.#/#....C....#/#.##R##.#.#/#..O.....E#/###########']],
  [10, ['Hard', '', '###########/#S...R...C#/#.##.#.##.#/#..O...O..#/#.##.#.##.#/#....R...E#/###########']],
  [11, ['Normal', 'Electric zappers cost a heart. You have three.', '#########/#S.....A#/####A#..#/#A......#/#..#A####/#A.....E#/#########']],
  [16, ['Normal', 'Collect pink heart gems to recover lost health.', '###########/#S.....A..#/##AAAA.#..#/#..+...#A.#/###.AAA#..#/#A.......E#/###########']],
  [21, ['Normal', 'Take the side detour to press the purple switch and open the cage gate.', '###########/#S......#E#/#.##.#.##G#/#....#....#/#.####.#..#/#...T#R...#/###########']],
  [26, ['Normal', 'Turbo boost pads give your rat a fast zoomie burst with full steering.', '#########/#S.IIII.#/######I.#/#.IIII..#/#.I######/#.IIII.E#/#########']],
  [33, ['Normal', 'Sticky peanut butter slows your rat down. Pair it with boost pads to weave cleanly.', '#########/#S.IIIMR#/######.##/#RMIIIM.#/##.######/#.MM...E#/#########']],
  [41, ['Normal', 'Conveyors push your rat along their arrows.', '###########/#S..>>>..R#/########..#/#R..<<<...#/#..########/#..>>>...E#/###########']],
  [51, ['Normal', 'Arcade bumpers bounce your rat away on contact.', '###########/#S...B....#/#..B...B..#/#....B....#/#.B..#..B.#/#....#...E#/###########']],
  [61, ['Normal', 'Collect every key to unlock the cheese.', '###########/#S..*....E#/#.###.###.#/#...#.#...#/###.#.#.###/#..C...*..#/###########']],
  [71, ['Normal', 'Swirling portals warp your rat to the matching pad.', '###########/#S...#...E#/#.##.#.##.#/#..P.#.P..#/#.##.#.##.#/#....#....#/###########']],
  [81, ['Normal', 'Each portal color links its own pair of pads.', '###########/#S..#Q...T#/#.O.#.###.#/#..P#..P..#/#####.###.#/#Q..#.#.R.#/#.B.#######/#...G..E..#/###########']],
  [91, ['Normal', 'Snap rat traps trigger when stepped on. Keep moving before they snap!', '###########/#S..DDD...#/#########.#/#C..DDD...#/#.#########/#...DDD..E#/###########']],
  [94, ['Hard', '', '#############/#S.DDDDDDDDD#/###########D#/#DDDDD.DDDDD#/#D###########/#DDDDDDDDD.E#/#############']],
  [99, ['Very Hard', '', '###############/#SDDDDDDDDDDDD#/#############D#/#DDDDDDCDDDDDD#/#D#############/#DDDDDDDDDDDDD#/#############D#/#EDDDDDDDDDDDD#/###############']],
  [101, ['Normal', 'Stove burners glow amber before firing. Wait in alcoves.', '###########/#S.X..X...#/##.#.##.#.#/#########.#/##.#.##.#.#/#E.X..X...#/###########']],
  [106, ['Normal', 'Alternating stove burners fire on opposite beats.', '###########/#S.X.x.X..#/#########.#/#C.x.X.x..#/#.#########/#..X.x.X.E#/###########']],
  [111, ['Normal', 'Hungry cats prowl their lanes. Duck into alcoves to sneak past.', '###########/#S.#...#..#/#...H.....#/##.#.#.#.##/#.....H...#/#..#...#.E#/###########']],
  [121, ['Normal', 'Vacuum vortices pull your rat inward. Steer wide around them.', '###########/#S........#/#..W...W..#/#....#....#/#..C.#.W..#/#........E#/###########']],
  [500, ['Extreme', '', '###############/#S.II.M.X.DD.P#/###############/#P.B..+..H...A#/#A.>>.#T..#Q.*#/###############/#Q.x..X..C...V#/#############.#/#E.*<<.G.DD...#/#R.B.W.#.#O...#/###############']],
]);

export const MAZE_LEVELS = Array.from({length: TOTAL_LEVELS}, (_, index) => {
  const number = index + 1;
  const custom = handcrafted.get(number);
  const difficulty = custom ? custom[0] : difficultyForLevel(number);
  const cue = custom ? custom[1] : '';
  const world = worldForLevel(number);
  let cached;
  return {
    number,
    world,
    difficulty,
    cue,
    get maze() {
      if (!cached) {
        const rows = custom
          ? (typeof custom[2] === 'string' ? custom[2].split('/') : custom[2])
          : generateLevelMap(number);
        cached = readMaze(rows);
      }
      return cached;
    },
  };
});
