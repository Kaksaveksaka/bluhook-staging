import { FABRICS } from './fabric-engine.js';

const fabricTurns = { E: 0, S: 90, W: 180, N: 270 };
const stageCorners = [ ['top', 'left'], ['top', 'right'], ['bottom', 'right'], ['bottom', 'left'] ];

export const fabricIcon = name => `<svg aria-hidden="true" focusable="false"><use href="#i-${name}"/></svg>`;

function drawFabric(roll, index, size, onTap) {
  const { direction, x, y, w, h, id } = roll;
  const vertical = direction === 'N' || direction === 'S';
  const [rowEdge, colEdge] = stageCorners[fabricTurns[direction] / 90];
  const patch = document.createElement('span');
  patch.className = 'cloth';
  patch.dataset.fabric = id;
  patch.style.cssText = `--x:${100 * (colEdge === 'left' ? x : x + w) / size}%;--y:${100 * (rowEdge === 'top' ? y : y + h) / size}%;--long:${100 * (vertical ? h : w) / size}cqw;--across:${100 * (vertical ? w : h) / size}cqw;--turn:${fabricTurns[direction]}deg`;
  patch.innerHTML = '<span class="cloth-sheet"></span><span class="cloth-roller" aria-hidden="true"><span class="cloth-wind"></span></span>';
  if (onTap) {
    const hit = document.createElement('button');
    hit.type = 'button';
    hit.className = 'cloth-hit';
    hit.dataset.roll = id;
    hit.addEventListener('click', () => onTap(index));
    patch.append(hit);
  }
  return patch;
}

export function createFabricBoard(host, puzzle, onTap) {
  host.replaceChildren();
  host.style.setProperty('--size', puzzle.size);
  if (onTap) host.style.setProperty('--hint-layer', puzzle.rolls.length * 2 + 1);
  const pieces = puzzle.rolls.map((roll, index) => drawFabric(roll, index, puzzle.size, onTap));
  host.append(...pieces);
  function render(stack, moving = -1) {
    pieces.forEach((piece, index) => {
      const order = stack.indexOf(index);
      const flat = order !== -1;
      piece.style.setProperty('--stack-order', flat ? order + 1 : puzzle.rolls.length + index + 1);
      if (index !== moving) spread(index, Number(flat));
      const hit = piece.querySelector('button');
      if (hit) hit.setAttribute('aria-label', `${flat ? 'Rewind' : 'Unroll'} ${FABRICS[puzzle.rolls[index].id]}`);
    });
  }
  function spread(index, progress) {
    const piece = pieces[index];
    piece.style.setProperty('--spread', progress);
    piece.style.setProperty('--diameter', `${0.52 - 0.36 * progress}em`);
    piece.classList.toggle('flat', progress === 1);
  }
  function hint(index) {
    pieces.forEach((piece, position) => piece.classList.toggle('hinted', position === index));
  }
  render(onTap ? [] : puzzle.rolls.map((_, index) => index));
  return { render, spread, hint, pieces };
}

export function drawGuides(board, model) {
  const grid = document.createElement('div');
  grid.className = 'fabric-guides';
  grid.style.setProperty('--size', model.puzzle.size);
  grid.setAttribute('aria-hidden', 'true');
  const cells = Array.from(model.target, top => {
    const cell = document.createElement('i');
    if (top >= 0) cell.className = 'guide-area';
    return cell;
  });
  grid.append(...cells);
  board.prepend(grid);
}

export function fabricSwatch(id) {
  const swatch = document.createElement('i');
  swatch.className = 'fabric-swatch';
  swatch.dataset.fabric = id;
  swatch.setAttribute('aria-hidden', 'true');
  return swatch;
}
