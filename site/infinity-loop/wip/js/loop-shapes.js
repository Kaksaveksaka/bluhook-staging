import {SHAPE_META} from './generator.js';
import {LOOP_N, LOOP_E, LOOP_S, LOOP_W, LOOP_DIRS, maskDegree} from './loop-engine.js';

const ORTHO = [
  [0, -1],
  [1, 0],
  [0, 1],
  [-1, 0]
];

export const BOX_GLYPH_MASK = Object.freeze({
  '╭': LOOP_E | LOOP_S,
  '╮': LOOP_S | LOOP_W,
  '╰': LOOP_N | LOOP_E,
  '╯': LOOP_N | LOOP_W,
  '─': LOOP_E | LOOP_W,
  '│': LOOP_N | LOOP_S,
  '├': LOOP_N | LOOP_E | LOOP_S,
  '┤': LOOP_N | LOOP_S | LOOP_W,
  '┬': LOOP_E | LOOP_S | LOOP_W,
  '┴': LOOP_N | LOOP_E | LOOP_W,
  '┼': LOOP_N | LOOP_E | LOOP_S | LOOP_W
});

export function mirrorMaskH(mask) {
  let out = mask & (LOOP_N | LOOP_S);
  if (mask & LOOP_E) out |= LOOP_W;
  if (mask & LOOP_W) out |= LOOP_E;
  return out;
}

export function isLineArtPattern(pattern) {
  if (!Array.isArray(pattern)) return false;
  for (const line of pattern) {
    for (const ch of line) {
      if (BOX_GLYPH_MASK[ch] !== undefined) return true;
    }
  }
  return false;
}

export const LOOP_SYMMETRIC_SHAPES = new Set([
  'rectangle', 'heart', 'butterfly', 'cat', 'star', 'diamond', 'clover',
  'triangle', 'triangle_down', 'circle', 'hexagon', 'octagon', 'pentagon',
  'trapezoid', 'plus', 'chevron', 'hourglass', 'shield', 'arch', 'house',
  'gem', 'arrow_up', 'pine', 'crown', 'mushroom', 'bell', 'rocket', 'ghost',
  'chess_pawn', 'chess_rook', 'chess_queen', 'chess_king'
]);

// Line-art blueprints use Unicode box-drawing glyphs (`╭╮╰╯─│├┤┬┴┼`) so the
// actual rendered SVG quarter-circle arcs and segments trace the named figure.
// Rectangle/Square stays as `#` templates to use procedural edge carving.
export const LOOP_SHAPES = Object.freeze({
  rectangle: {
    squareCompact: [
      '####',
      '####',
      '####',
      '####'
    ],
    squareLarge: [
      '######',
      '######',
      '######',
      '######',
      '######',
      '######'
    ],
    squareXl: [
      '#######',
      '#######',
      '#######',
      '#######',
      '#######',
      '#######',
      '#######'
    ],
    rectCompact: [
      '######',
      '######',
      '######',
      '######'
    ],
    rectLarge: [
      '#######',
      '#######',
      '#######',
      '#######',
      '#######'
    ],
    rectXl: [
      '########',
      '########',
      '########',
      '########',
      '########',
      '########'
    ]
  },

  heart: {
    compact: [
      '╭╮..╭╮',
      '│╰╮╭╯│',
      '╰╮╰╯╭╯',
      '.╰╮╭╯.',
      '..╰╯..'
    ],
    large: [
      '.╭╮..╭╮.',
      '╭╯╰╮╭╯╰╮',
      '│..╰╯..│',
      '╰╮....╭╯',
      '.╰╮..╭╯.',
      '..╰──╯..'
    ],
    xl: [
      '.╭─╮..╭─╮.',
      '╭╯.╰╮╭╯.╰╮',
      '│..╭┴┴╮..│',
      '│..╰╮╭╯..│',
      '╰╮..╰╯..╭╯',
      '.╰╮....╭╯.',
      '..╰────╯..'
    ]
  },

  cloud: {
    compact: [
      '..╭──╮..',
      '╭─╯..╰─╮',
      '│......│',
      '╰──────╯'
    ],
    large: [
      '...╭──╮...',
      '.╭─╯..╰─╮.',
      '╭╯......╰╮',
      '│........│',
      '╰────────╯'
    ]
  },

  diamond: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '╭╯..╰╮',
      '╰╮..╭╯',
      '.╰╮╭╯.',
      '..╰╯..'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰╮....╭╯',
      '.╰╮..╭╯.',
      '..╰╮╭╯..',
      '...╰╯...'
    ],
    xl: [
      '....╭╮....',
      '...╭╯╰╮...',
      '..╭╯..╰╮..',
      '.╭╯....╰╮.',
      '╭╯......╰╮',
      '╰╮......╭╯',
      '.╰╮....╭╯.',
      '..╰╮..╭╯..',
      '...╰╮╭╯...',
      '....╰╯....'
    ]
  },

  cat: {
    compact: [
      '╭╮...╭╮',
      '│╰───╯│',
      '│.....│',
      '╰╮...╭╯',
      '.╰───╯.'
    ],
    large: [
      '╭╮.....╭╮',
      '│╰╮...╭╯│',
      '│.╰───╯.│',
      '│.......│',
      '╰╮.....╭╯',
      '.╰─────╯.'
    ]
  },

  butterfly: {
    compact: [
      '╭╮..╭╮',
      '╰┴╮╭┴╯',
      '..├┤..',
      '╭┬╯╰┬╮',
      '╰╯..╰╯'
    ],
    large: [
      '╭──╮..╭──╮',
      '│..╰──╯..│',
      '│........│',
      '╰──┬──┬──╯',
      '...├──┤...',
      '╭──┴──┴──╮',
      '│..╭──╮..│',
      '╰──╯..╰──╯'
    ]
  },

  clover: {
    compact: [
      '╭╮╭╮',
      '╰┼┼╯',
      '╭┼┼╮',
      '╰╯╰╯'
    ],
    large: [
      '╭──╮╭──╮',
      '│..││..│',
      '│..╰╯..│',
      '╰─┬──┬─╯',
      '╭─┴──┴─╮',
      '│..╭╮..│',
      '│..││..│',
      '╰──╯╰──╯'
    ]
  },

  blob: {
    compact: [
      '.╭───╮.',
      '╭╯...╰╮',
      '│..╭──╯',
      '╰╮.╰─╮.',
      '.╰───╯.'
    ],
    large: [
      '..╭───╮..',
      '.╭╯...╰╮.',
      '╭╯....╭╯.',
      '│.....╰─╮',
      '╰╮......│',
      '.╰──╮..╭╯',
      '....╰──╯.'
    ]
  },

  star: {
    compact: [
      '..╭╮..',
      '╭─╯╰─╮',
      '╰╮..╭╯',
      '╭╯╭╮╰╮',
      '╰─╯╰─╯'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '╭─╯..╰─╮',
      '╰╮....╭╯',
      '.│....│.',
      '╭╯.╭╮.╰╮',
      '╰──╯╰──╯'
    ],
    xl: [
      '....╭╮....',
      '...╭╯╰╮...',
      '╭──╯..╰──╮',
      '╰─╮....╭─╯',
      '..│....│..',
      '.╭╯.╭╮.╰╮.',
      '╭╯.╭╯╰╮.╰╮',
      '╰──╯..╰──╯'
    ]
  },

  bolt: {
    compact: [
      '..╭─╮.',
      '.╭╯╭╯.',
      '╭╯.╰─╮',
      '╰─╮.╭╯',
      '.╭╯╭╯.',
      '.╰─╯..'
    ],
    large: [
      '...╭───╮..',
      '..╭╯..╭╯..',
      '.╭╯..╭╯...',
      '╭╯...╰───╮',
      '╰───╮...╭╯',
      '...╭╯..╭╯.',
      '..╭╯..╭╯..',
      '..╰───╯...'
    ]
  },

  triangle: {
    compact: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰──────╯'
    ],
    large: [
      '....╭╮....',
      '...╭╯╰╮...',
      '..╭╯..╰╮..',
      '.╭╯....╰╮.',
      '╭╯......╰╮',
      '╰────────╯'
    ],
    xl: [
      '.....╭╮.....',
      '....╭╯╰╮....',
      '...╭╯..╰╮...',
      '..╭╯....╰╮..',
      '.╭╯......╰╮.',
      '╭╯........╰╮',
      '╰──────────╯'
    ]
  },

  hexagon: {
    compact: [
      '.╭────╮.',
      '╭╯....╰╮',
      '│......│',
      '╰╮....╭╯',
      '.╰────╯.'
    ],
    large: [
      '..╭────╮..',
      '.╭╯....╰╮.',
      '╭╯......╰╮',
      '╰╮......╭╯',
      '.╰╮....╭╯.',
      '..╰────╯..'
    ]
  },

  circle: {
    compact: [
      '.╭──╮.',
      '╭╯..╰╮',
      '│....│',
      '│....│',
      '╰╮..╭╯',
      '.╰──╯.'
    ],
    large: [
      '..╭──╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '│......│',
      '│......│',
      '╰╮....╭╯',
      '.╰╮..╭╯.',
      '..╰──╯..'
    ]
  },

  triangle_right: {
    compact: [
      '╭╮....',
      '│╰╮...',
      '│.╰╮..',
      '│..╰╮.',
      '│...╰╮',
      '╰────╯'
    ],
    large: [
      '╭╮......',
      '│╰╮.....',
      '│.╰╮....',
      '│..╰╮...',
      '│...╰╮..',
      '│....╰╮.',
      '│.....╰╮',
      '╰──────╯'
    ]
  },

  shield: {
    compact: [
      '╭────╮',
      '│....│',
      '│....│',
      '╰╮..╭╯',
      '.╰╮╭╯.',
      '..╰╯..'
    ],
    large: [
      '╭──────╮',
      '│......│',
      '│......│',
      '│......│',
      '╰╮....╭╯',
      '.╰╮..╭╯.',
      '..╰╮╭╯..',
      '...╰╯...'
    ],
    xl: [
      '╭────────╮',
      '│........│',
      '├────────┤',
      '│........│',
      '│........│',
      '╰╮......╭╯',
      '.╰╮....╭╯.',
      '..╰╮..╭╯..',
      '...╰╮╭╯...',
      '....╰╯....'
    ]
  },

  triangle_down: {
    compact: [
      '╭──────╮',
      '╰╮....╭╯',
      '.╰╮..╭╯.',
      '..╰╮╭╯..',
      '...╰╯...'
    ],
    large: [
      '╭────────╮',
      '╰╮......╭╯',
      '.╰╮....╭╯.',
      '..╰╮..╭╯..',
      '...╰╮╭╯...',
      '....╰╯....'
    ],
    xl: [
      '╭──────────╮',
      '╰╮........╭╯',
      '.╰╮......╭╯.',
      '..╰╮....╭╯..',
      '...╰╮..╭╯...',
      '....╰╮╭╯....',
      '.....╰╯.....'
    ]
  },

  house: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '╭╯..╰╮',
      '╰╮..╭╯',
      '.│..│.',
      '.╰──╯.'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰┬────┬╯',
      '.│....│.',
      '.│....│.',
      '.╰────╯.'
    ]
  },

  hourglass: {
    compact: [
      '╭────╮',
      '╰╮..╭╯',
      '.╰╮╭╯.',
      '.╭╯╰╮.',
      '╭╯..╰╮',
      '╰────╯'
    ],
    large: [
      '╭──────╮',
      '╰╮....╭╯',
      '.╰╮..╭╯.',
      '..╰╮╭╯..',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰──────╯'
    ]
  },

  octagon: {
    compact: [
      '.╭──╮.',
      '╭╯..╰╮',
      '│....│',
      '╰╮..╭╯',
      '.╰──╯.'
    ],
    large: [
      '..╭────╮..',
      '.╭╯....╰╮.',
      '╭╯......╰╮',
      '│........│',
      '│........│',
      '╰╮......╭╯',
      '.╰╮....╭╯.',
      '..╰────╯..'
    ]
  },

  pentagon: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '╭╯..╰╮',
      '│....│',
      '│....│',
      '╰────╯'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '│......│',
      '│......│',
      '╰──────╯'
    ]
  },

  trapezoid: {
    compact: [
      '..╭──╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰──────╯'
    ],
    large: [
      '...╭──╮...',
      '..╭╯..╰╮..',
      '.╭╯....╰╮.',
      '╭╯......╰╮',
      '╰────────╯'
    ],
    xl: [
      '....╭──╮....',
      '...╭╯..╰╮...',
      '..╭╯....╰╮..',
      '.╭╯......╰╮.',
      '╭╯........╰╮',
      '╰──────────╯'
    ]
  },

  plus: {
    compact: [
      '..╭╮..',
      '..││..',
      '╭─╯╰─╮',
      '╰─╮╭─╯',
      '..││..',
      '..╰╯..'
    ],
    large: [
      '...╭──╮...',
      '...│..│...',
      '...│..│...',
      '╭──╯..╰──╮',
      '│........│',
      '│........│',
      '╰──╮..╭──╯',
      '...│..│...',
      '...│..│...',
      '...╰──╯...'
    ]
  },

  arch: {
    compact: [
      '.╭──╮.',
      '╭╯..╰╮',
      '│╭──╮│',
      '││..││',
      '╰╯..╰╯'
    ],
    large: [
      '..╭────╮..',
      '.╭╯....╰╮.',
      '╭╯.╭──╮.╰╮',
      '│..│..│..│',
      '│..│..│..│',
      '╰──╯..╰──╯'
    ]
  },

  gem: {
    compact: [
      '.╭──╮.',
      '╭┴──┴╮',
      '╰╮..╭╯',
      '.╰╮╭╯.',
      '..╰╯..'
    ],
    large: [
      '..╭────╮..',
      '.╭┴────┴╮.',
      '╭╯......╰╮',
      '╰╮......╭╯',
      '.╰╮....╭╯.',
      '..╰╮..╭╯..',
      '...╰╮╭╯...',
      '....╰╯....'
    ]
  },

  chevron: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '╭╯╭╮╰╮',
      '│╭╯╰╮│',
      '╰╯..╰╯'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '│..╭╮..│',
      '│.╭╯╰╮.│',
      '╰─╯..╰─╯'
    ],
    xl: [
      '....╭╮....',
      '...╭╯╰╮...',
      '..╭╯..╰╮..',
      '.╭╯....╰╮.',
      '╭╯......╰╮',
      '│...╭╮...│',
      '│..╭╯╰╮..│',
      '╰──╯..╰──╯'
    ]
  },

  crescent: {
    compact: [
      '...╭─╮',
      '.╭─╯╭╯',
      '╭╯.╭╯.',
      '╰╮.╰╮.',
      '.╰─╮╰╮',
      '...╰─╯'
    ],
    large: [
      '....╭───╮',
      '..╭─╯.╭─╯',
      '.╭╯..╭╯..',
      '╭╯...│...',
      '╰╮...│...',
      '.╰╮..╰╮..',
      '..╰─╮.╰─╮',
      '....╰───╯'
    ]
  },

  arrow_up: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '╭╯..╰╮',
      '╰─╮╭─╯',
      '..││..',
      '..││..',
      '..╰╯..'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰─╮..╭─╯',
      '..│..│..',
      '..│..│..',
      '..╰──╯..'
    ]
  },

  pine: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '╭╯..╰╮',
      '╰─┬┬─╯',
      '..││..',
      '..╰╯..'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰╮....╭╯',
      '╭╯....╰╮',
      '╰─┬──┬─╯',
      '..│..│..',
      '..╰──╯..'
    ]
  },

  mushroom: {
    compact: [
      '..╭──╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰─┬──┬─╯',
      '..│..│..',
      '..╰──╯..'
    ],
    large: [
      '...╭──╮...',
      '.╭─╯..╰─╮.',
      '╭╯......╰╮',
      '╰──┬──┬──╯',
      '...│..│...',
      '...│..│...',
      '...╰──╯...'
    ]
  },

  crown: {
    compact: [
      '╭╮.╭╮.╭╮',
      '│╰─╯╰─╯│',
      '│......│',
      '╰──────╯'
    ],
    large: [
      '╭╮..╭╮..╭╮',
      '│╰─╮││╭─╯│',
      '│..╰╯╰╯..│',
      '│........│',
      '╰────────╯'
    ],
    xl: [
      '╭╮...╭╮...╭╮',
      '│╰╮.╭╯╰╮.╭╯│',
      '│.╰─╯..╰─╯.│',
      '│..........│',
      '├──────────┤',
      '╰──────────╯'
    ]
  },

  ghost: {
    compact: [
      '.╭──╮.',
      '╭╯..╰╮',
      '│....│',
      '│.╭╮.│',
      '╰─╯╰─╯'
    ],
    large: [
      '..╭──╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '│......│',
      '│╭╮..╭╮│',
      '╰╯╰──╯╰╯'
    ]
  },

  bell: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '.│..│.',
      '╭╯..╰╮',
      '╰┬──┬╯',
      '.╰──╯.'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '..│..│..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '│......│',
      '╰─┬──┬─╯',
      '..╰──╯..'
    ],
    xl: [
      '....╭╮....',
      '...╭╯╰╮...',
      '...│..│...',
      '..╭╯..╰╮..',
      '.╭╯....╰╮.',
      '╭╯......╰╮',
      '│........│',
      '╰──┬──┬──╯',
      '...╰──╯...'
    ]
  },

  fish: {
    compact: [
      '..╭──╮.╭╮',
      '╭─╯..╰─╯│',
      '╰─╮..╭─╮│',
      '..╰──╯.╰╯'
    ],
    large: [
      '...╭───╮..╭╮',
      '.╭─╯...╰─╮││',
      '╭╯.......╰╯│',
      '╰╮.......╭╮│',
      '.╰─╮...╭─╯││',
      '...╰───╯..╰╯'
    ]
  },

  rocket: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '.│..│.',
      '╭┤..├╮',
      '│╰┬┬╯│',
      '╰─╯╰─╯'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '.│....│.',
      '╭┤....├╮',
      '││....││',
      '│╰─┬┬─╯│',
      '╰──╯╰──╯'
    ],
    xl: [
      '....╭╮....',
      '...╭╯╰╮...',
      '..╭╯..╰╮..',
      '..│....│..',
      '..│....│..',
      '.╭┤....├╮.',
      '╭╯│....│╰╮',
      '│.╰─┬┬─╯.│',
      '╰───╯╰───╯'
    ]
  },

  chess_pawn: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '.╰┬┬╯.',
      '..││..',
      '.╭╯╰╮.',
      '╭╯..╰╮',
      '╰────╯'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '.╰─┬┬─╯.',
      '..╭╯╰╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '│......│',
      '╰──────╯'
    ]
  },

  chess_rook: {
    compact: [
      '╭╮╭╮╭╮',
      '│╰╯╰╯│',
      '╰╮..╭╯',
      '.│..│.',
      '╭╯..╰╮',
      '╰────╯'
    ],
    large: [
      '╭╮.╭╮.╭╮',
      '│╰─╯╰─╯│',
      '╰╮....╭╯',
      '.│....│.',
      '.│....│.',
      '╭╯....╰╮',
      '╰──────╯'
    ],
    xl: [
      '╭╮..╭╮..╭╮',
      '│╰──╯╰──╯│',
      '╰╮......╭╯',
      '.│......│.',
      '.│......│.',
      '.│......│.',
      '╭╯......╰╮',
      '├────────┤',
      '╰────────╯'
    ]
  },

  chess_bishop: {
    compact: [
      '..╭╮..',
      '.╭╯╰╮.',
      '╭╯╭─╯.',
      '│.╰─╮.',
      '╰╮..│.',
      '╭┴──┴╮',
      '╰────╯'
    ],
    large: [
      '...╭╮...',
      '..╭╯╰╮..',
      '.╭╯╭─╯..',
      '╭╯.╰──╮.',
      '│.....│.',
      '╰╮....│.',
      '.╰╮..╭╯.',
      '╭─┴──┴─╮',
      '╰──────╯'
    ],
    xl: [
      '....╭╮....',
      '...╭╯╰╮...',
      '..╭╯╭─╯...',
      '.╭╯.╰───╮.',
      '.│......│.',
      '.╰╮.....│.',
      '..╰╮...╭╯.',
      '.╭─┴───┴─╮',
      '╭╯.......╰╮',
      '╰─────────╯'
    ]
  },

  chess_queen: {
    compact: [
      '╭╮.╭╮.╭╮',
      '│╰─╯╰─╯│',
      '╰╮....╭╯',
      '.│....│.',
      '.╰╮..╭╯.',
      '╭─╯..╰─╮',
      '╰──────╯'
    ],
    large: [
      '╭╮..╭╮..╭╮',
      '│╰─╮││╭─╯│',
      '╰╮.╰╯╰╯.╭╯',
      '.│......│.',
      '.╰╮....╭╯.',
      '╭─╯....╰─╮',
      '╰────────╯'
    ],
    xl: [
      '╭╮...╭╮...╭╮',
      '│╰╮.╭╯╰╮.╭╯│',
      '╰╮╰─╯..╰─╯╭╯',
      '.│........│.',
      '.│........│.',
      '.╰╮......╭╯.',
      '╭─┴──────┴─╮',
      '╰──────────╯'
    ]
  },

  chess_king: {
    compact: [
      '..╭╮..',
      '╭─╯╰─╮',
      '╰─╮╭─╯',
      '.╭╯╰╮.',
      '.│..│.',
      '╭╯..╰╮',
      '╰────╯'
    ],
    large: [
      '...╭╮...',
      '.╭─╯╰─╮.',
      '.╰─╮╭─╯.',
      '╭──╯╰──╮',
      '╰╮....╭╯',
      '.│....│.',
      '╭╯....╰╮',
      '╰──────╯'
    ],
    xl: [
      '....╭╮....',
      '..╭─╯╰─╮..',
      '..╰─╮╭─╯..',
      '.╭──╯╰──╮.',
      '╭╯......╰╮',
      '╰╮......╭╯',
      '.│......│.',
      '╭┴──────┴╮',
      '╰────────╯'
    ]
  },

  chess_knight: {
    compact: [
      '.╭──╮.',
      '╭╯..╰╮',
      '╰─╮..│',
      '..│..│',
      '.╭╯..│',
      '╭╯...│',
      '╰────╯'
    ],
    large: [
      '..╭──╮..',
      '.╭╯..╰╮.',
      '╭╯....╰╮',
      '╰──╮...│',
      '...│...│',
      '..╭╯...│',
      '.╭╯....│',
      '╭╯.....│',
      '╰──────╯'
    ],
    xl: [
      '...╭───╮..',
      '..╭╯...╰╮.',
      '.╭╯.....╰╮',
      '╭╯.......│',
      '╰──╮.....│',
      '...│.....│',
      '..╭╯.....│',
      '.╭╯......│',
      '╭┴───────┴╮',
      '╰─────────╯'
    ]
  }
});

export function parseShapeTemplate(pattern, {symmetric = false} = {}) {
  const rows = pattern.length;
  const cols = rows ? Math.max(...pattern.map(line => line.length)) : 0;
  const cells = [];
  for (let y = 0; y < rows; y++) {
    const line = pattern[y];
    for (let x = 0; x < line.length; x++) {
      if (line[x] === '#') cells.push([x, y]);
    }
  }
  return {cols, rows, cells, symmetric};
}

export function parseLineArtBlueprint(pattern, {symmetric = false} = {}) {
  const rows = pattern.length;
  const cols = rows ? Math.max(...pattern.map(line => [...line].length)) : 0;
  const cells = [];
  const tiles = [];
  let id = 0;
  for (let y = 0; y < rows; y++) {
    const chars = [...pattern[y]];
    for (let x = 0; x < chars.length; x++) {
      const mask = BOX_GLYPH_MASK[chars[x]];
      if (mask !== undefined) {
        cells.push([x, y]);
        tiles.push({id: id++, x, y, solvedMask: mask});
      }
    }
  }
  return {cols, rows, cells, tiles, symmetric, isLineArt: true};
}

export function isValidLineArtBlueprint(parsed) {
  if (!parsed?.tiles || parsed.tiles.length < 4) return false;
  const byCoord = new Map(parsed.tiles.map(t => [`${t.x},${t.y}`, t]));

  for (const tile of parsed.tiles) {
    if (maskDegree(tile.solvedMask) < 2) return false;
    for (const d of LOOP_DIRS) {
      if (!(tile.solvedMask & d.bit)) continue;
      const nb = byCoord.get(`${tile.x + d.dx},${tile.y + d.dy}`);
      if (!nb || !(nb.solvedMask & d.opp)) return false;
    }
  }

  // Verify single connected component traversing active bit-edges.
  const first = parsed.tiles[0];
  const visited = new Set([first.id]);
  const queue = [first];
  for (let i = 0; i < queue.length; i++) {
    const cur = queue[i];
    for (const d of LOOP_DIRS) {
      if (!(cur.solvedMask & d.bit)) continue;
      const nb = byCoord.get(`${cur.x + d.dx},${cur.y + d.dy}`);
      if (nb && !visited.has(nb.id)) {
        visited.add(nb.id);
        queue.push(nb);
      }
    }
  }
  if (visited.size !== parsed.tiles.length) return false;

  if (parsed.symmetric) {
    for (const tile of parsed.tiles) {
      const mirror = byCoord.get(`${parsed.cols - 1 - tile.x},${tile.y}`);
      if (!mirror || mirror.solvedMask !== mirrorMaskH(tile.solvedMask)) return false;
    }
  }

  return true;
}

export function isValidTwoCoreTemplate(parsed) {
  const set = new Set(parsed.cells.map(([x, y]) => `${x},${y}`));
  if (set.size < 4) return false;
  for (const [x, y] of parsed.cells) {
    let deg = 0;
    for (const [dx, dy] of ORTHO) {
      if (set.has(`${x + dx},${y + dy}`)) deg++;
    }
    if (deg < 2) return false;
  }
  const start = `${parsed.cells[0][0]},${parsed.cells[0][1]}`;
  const seen = new Set([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i].split(',').map(Number);
    for (const [dx, dy] of ORTHO) {
      const nk = `${x + dx},${y + dy}`;
      if (set.has(nk) && !seen.has(nk)) {
        seen.add(nk);
        queue.push(nk);
      }
    }
  }
  return seen.size === set.size;
}

export function findEnclosedInteriorCells(cols, rows, occupiedCells) {
  const occupied = new Set(occupiedCells.map(([x, y]) => `${x},${y}`));
  const outside = new Set(['-1,-1']);
  const queue = [[-1, -1]];

  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const [dx, dy] of ORTHO) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx < -1 || nx > cols || ny < -1 || ny > rows) continue;
      const k = `${nx},${ny}`;
      if (occupied.has(k) || outside.has(k)) continue;
      outside.add(k);
      queue.push([nx, ny]);
    }
  }

  const interior = [];
  for (let y = 0; y < rows; y++) {
    for (let x = 0; x < cols; x++) {
      const k = `${x},${y}`;
      if (!occupied.has(k) && !outside.has(k)) interior.push([x, y]);
    }
  }
  return interior;
}

function parsePattern(pattern, opts) {
  return isLineArtPattern(pattern)
    ? parseLineArtBlueprint(pattern, opts)
    : parseShapeTemplate(pattern, opts);
}

function filledCellCount(pattern, symmetric) {
  const parsed = parsePattern(pattern, {symmetric});
  return parsed.cells.length + findEnclosedInteriorCells(parsed.cols, parsed.rows, parsed.cells).length;
}

export function getLoopSilhouette(shape, {difficulty = 'Normal', number = 1} = {}) {
  const entry = LOOP_SHAPES[shape];
  if (!entry) return null;

  const symmetric = LOOP_SYMMETRIC_SHAPES.has(shape);
  let pattern;
  let shapeLabel = SHAPE_META[shape]?.label ?? shape;

  if (shape === 'rectangle') {
    const useSquare = number % 2 === 1;
    if (useSquare) {
      if ((difficulty === 'Very Hard' || difficulty === 'Extreme') && entry.squareXl) pattern = entry.squareXl;
      else if (difficulty === 'Hard' || difficulty === 'Very Hard' || difficulty === 'Extreme') pattern = entry.squareLarge;
      else pattern = entry.squareCompact;
      shapeLabel = 'Square';
    } else {
      if ((difficulty === 'Very Hard' || difficulty === 'Extreme') && entry.rectXl) pattern = entry.rectXl;
      else if (difficulty === 'Hard' || difficulty === 'Very Hard' || difficulty === 'Extreme') pattern = entry.rectLarge;
      else pattern = entry.rectCompact;
      shapeLabel = 'Rectangle';
    }
  } else if (difficulty === 'Extreme') {
    pattern = entry.xl ?? entry.large ?? entry.compact;
  } else if (difficulty === 'Very Hard') {
    if (entry.xl && (!entry.large || filledCellCount(entry.large, symmetric) < 44)) {
      pattern = entry.xl;
    } else {
      pattern = entry.large ?? entry.compact;
    }
  } else if (difficulty === 'Hard') {
    pattern = entry.large ?? entry.compact;
  } else {
    // Easy and Normal always start from the crisp compact outline
    // (Normal L10+ fills/carves the enclosed interior for a smooth mid-tier bump)
    pattern = entry.compact;
  }

  const parsed = parsePattern(pattern, {symmetric});
  return {
    ...parsed,
    shapeLabel
  };
}
