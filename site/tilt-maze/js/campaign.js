import { readMaze } from './maze-engine.js';
import { TOTAL_LEVELS, difficultyForLevel, generateLevelMap, worldForLevel } from './maze-generator.js';

const handcrafted = new Map([
  [1, ['Easy', 'Hold toward an edge to tilt. Let go to level the board.', '#####/#S.E#/#####']],
  [2, ['Easy', 'Steer around corners and dodge the dark hole.', '#######/#S....#/#####.#/#..O..#/#E....#/#######']],
  [3, ['Easy', 'Roll over the yellow star checkpoint to unlock the exit.', '#########/#S..#..E#/#.#...#.#/#...C...#/#########']],
  [4, ['Normal', 'Weave between holes. Gentle tilts help on tight turns.', '#########/#S..#...#/#.O...O.#/#...#...#/###...###/#..O...E#/#########']],
  [5, ['Normal', '', '#########/#S..#..E#/#.#.O.#.#/#...#...#/#.O.#.O.#/#..C....#/#########']],
  [6, ['Normal', 'Red spiked walls reset the marble on contact.', '#########/#S....R.#/#.RRR...#/#.....R##/#..RRR..#/#......E#/#########']],
  [7, ['Normal', '', '#########/#S..O.R.#/#.##R##.#/#..C....#/#.###.#.#/#R....OE#/#########']],
  [8, ['Normal', '', '###########/#S...#...E#/#.#.O#O.#.#/#...C.....#/#.R.###.R.#/#.........#/###########']],
  [9, ['Normal', '', '###########/#S..R..#..#/#.#.#..#O.#/#....C....#/#.##R##.#.#/#..O.....E#/###########']],
  [10, ['Hard', '', '###########/#S...R...C#/#.##.#.##.#/#..O...O..#/#.##.#.##.#/#....R...E#/###########']],
  [11, ['Normal', 'Orange shock walls cost a heart. You have three.', '#########/#S.....A#/####A#..#/#A......#/#..#A####/#A.....E#/#########']],
  [16, ['Normal', 'Collect pink heart gems to recover lost health.', '###########/#S.....A..#/##AAAA.#..#/#..+...#A.#/###.AAA#..#/#A.......E#/###########']],
  [21, ['Normal', 'Press the purple switch pad to retract the gate.', '#########/#S..#..E#/#.#.##G##/#.#....##/#.###.#.#/#T....R.#/#########']],
  [26, ['Normal', 'Blue crystal ice carries your speed across turns.', '#########/#S.IIII.#/######I.#/#.IIII..#/#.I######/#.IIII.E#/#########']],
  [33, ['Normal', 'Sticky amber mud slows your marble down. Use it to brake.', '#########/#S.IIIMR#/######.##/#RMIIIM.#/##.######/#.MM...E#/#########']],
  [41, ['Normal', 'Conveyors push your marble along their arrows.', '###########/#S..>>>..R#/########..#/#R..<<<...#/#..########/#..>>>...E#/###########']],
  [51, ['Normal', 'Arcade bumpers bounce your marble away on contact.', '###########/#S...B....#/#..B...B..#/#....B....#/#.B..#..B.#/#....#...E#/###########']],
  [61, ['Normal', 'Collect every crystal key gem to unlock the exit.', '###########/#S..*....E#/#.###.###.#/#...#.#...#/###.#.#.###/#..C...*..#/###########']],
  [71, ['Normal', 'Swirling portals warp your marble to the matching pad.', '###########/#S...#...E#/#.##.#.##.#/#..P.#.P..#/#.##.#.##.#/#....#....#/###########']],
  [81, ['Normal', 'Each portal color links its own pair of pads.', '###########/#S..#Q...T#/#.O.#.###.#/#..P#..P..#/#####.###.#/#Q..#.#.R.#/#.B.#######/#...G..E..#/###########']],
  [91, ['Normal', 'Cracked glass breaks shortly after you roll onto it. Keep moving.', '###########/#S..DDD...#/#########.#/#C..DDD...#/#.#########/#...DDD..E#/###########']],
  [94, ['Hard', '', '#############/#S.DDDDDDDDD#/###########D#/#DDDDD.DDDDD#/#D###########/#DDDDDDDDD.E#/#############']],
  [99, ['Very Hard', '', '###############/#SDDDDDDDDDDDD#/#############D#/#DDDDDDCDDDDDD#/#D#############/#DDDDDDDDDDDDD#/#############D#/#EDDDDDDDDDDDD#/###############']],
  [101, ['Normal', 'Laser pulse traps flash amber before firing. Wait in alcoves.', '###########/#S..X..X..#/###.##.##.#/#...##..#.#/###.##.##.#/#E..X..X..#/###########']],
  [106, ['Normal', 'Alternating pulse traps fire on opposite beats.', '###########/#S.X.x.X..#/#########.#/#C.x.X.x..#/#.#########/#..X.x.X.E#/###########']],
  [111, ['Normal', 'Spinning saw blades patrol their tracks. Duck into alcoves.', '###########/#S.#...#..#/#...H.....#/##.#.#.#.##/#.....H...#/#..#...#.E#/###########']],
  [121, ['Normal', 'Gravity wells pull your marble inward. Steer wide around them.', '###########/#S........#/#..W...W..#/#....#....#/#..C.#.W..#/#........E#/###########']],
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
