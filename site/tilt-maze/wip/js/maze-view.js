import { BALL_RADIUS } from './maze-engine.js';

const ns = 'http://www.w3.org/2000/svg';

function shape(parent, tag, attrs) {
  const node = document.createElementNS(ns, tag);
  for (const [name, value] of Object.entries(attrs)) node.setAttribute(name, value);
  parent.append(node);
  return node;
}

function socket(svg, point, radius, className) {
  return shape(svg, 'circle', {cx: point.x, cy: point.y, r: radius, class: className});
}

export function paintMaze(svg, maze) {
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${maze.width} ${maze.height}`);
  const defs = shape(svg, 'defs', {});
  const ballPaint = `marble-${svg.id}`;
  const shine = shape(defs, 'radialGradient', {id: ballPaint, cx: '.32', cy: '.25', r: '.76'});
  shape(shine, 'stop', {offset: '0', 'stop-color': '#ffabc5'});
  shape(shine, 'stop', {offset: '.45', 'stop-color': '#ff5686'});
  shape(shine, 'stop', {offset: '1', 'stop-color': '#e52464'});
  shape(svg, 'rect', {width: maze.width, height: maze.height, class: 'maze-floor'});
  const walls = shape(svg, 'g', {class: 'maze-walls'});
  const gates = [];
  const directions = {'>': 0, v: 90, '<': 180, '^': 270};
  let edges = '';
  let gleam = '';
  for (const [y, row] of maze.rows.entries()) for (const [x, tile] of [...row].entries()) {
    if (tile === 'R' || tile === 'A' || tile === 'G') {
      const group = shape(svg, 'g', {class: `maze-block maze-block-${tile}`, transform: `translate(${x} ${y})`});
      shape(group, 'rect', {x: '.024', y: '.024', width: '.952', height: '.952', rx: '.13'});
      shape(group, 'path', {d: tile === 'R' ? 'M.5 .25v.27m0 .18v.015' : tile === 'A' ? 'M.54 .24.37 .54h.19l-.09 .22' : 'M.23 .34h.54m-.54 .16h.54m-.54 .16h.54'});
      if (tile === 'G') gates.push(group);
      continue;
    }
    if (tile === 'I' || Object.hasOwn(directions, tile)) {
      const ice = tile === 'I';
      shape(svg, 'rect', {x: x + .03, y: y + .03, width: '.94', height: '.94', rx: '.12', class: ice ? 'maze-ice' : 'maze-belt'});
      shape(svg, 'path', {d: ice ? 'M-.22 .12.05-.15M0 .19l.2-.2' : 'M-.18-.17 0 0-.18.17M.05-.17.23 0 .05.17',
        transform: `translate(${x + .5} ${y + .5}) rotate(${ice ? 0 : directions[tile]})`, class: 'maze-floor-mark'});
      continue;
    }
    if (tile !== '#') continue;
    shape(walls, 'rect', {x, y, width: 1, height: 1});
    if (maze.rows[y - 1]?.[x] && maze.rows[y - 1][x] !== '#') edges += `M${x} ${y}h1`;
    if (maze.rows[y + 1]?.[x] && maze.rows[y + 1][x] !== '#') {
      edges += `M${x} ${y + 1}h1`;
      gleam += `M${x} ${y + .9}h1`;
    }
    if (x > 0 && row[x - 1] !== '#') {
      edges += `M${x} ${y}v1`;
      gleam += `M${x + .1} ${y}v1`;
    }
    if (x < maze.width - 1 && row[x + 1] !== '#') edges += `M${x + 1} ${y}v1`;
  }
  shape(svg, 'path', {d: gleam, class: 'maze-wall-light'});
  shape(svg, 'path', {d: edges, class: 'maze-wall-edges'});
  socket(svg, maze.start, .35, 'maze-start');
  for (const hole of maze.holes) {
    socket(svg, hole, .36, 'maze-pit-rim');
    socket(svg, {...hole, y: hole.y + .025}, .27, 'maze-pit');
  }
  const exit = shape(svg, 'g', {class: 'maze-goal', transform: `translate(${maze.exit.x} ${maze.exit.y})`});
  socket(exit, {x: 0, y: 0}, .39, 'maze-goal-ring');
  shape(exit, 'path', {d: 'M-.14 0h.27m-.11-.11L.13 0 .02.11', class: 'maze-goal-arrow'});
  let checkpoint;
  if (maze.checkpoint) {
    const {x, y} = maze.checkpoint;
    checkpoint = shape(svg, 'path', {d: 'M0 -.33.33 0 0 .33-.33 0Z', transform: `translate(${x} ${y})`, class: 'maze-checkpoint'});
  }
  let switchPad;
  if (maze.switchPad) {
    const {x, y} = maze.switchPad;
    switchPad = shape(svg, 'g', {transform: `translate(${x} ${y})`, class: 'maze-switch'});
    socket(switchPad, {x: 0, y: 0}, .32, 'maze-switch-ring');
    shape(switchPad, 'path', {d: 'M-.12 0h.24M0-.12v.24', class: 'maze-goal-arrow'});
  }
  const marble = shape(svg, 'g', {});
  const shadow = shape(marble, 'circle', {cy: '.075', r: BALL_RADIUS, class: 'maze-shadow'});
  const ball = shape(marble, 'circle', {r: BALL_RADIUS, fill: `url(#${ballPaint})`, class: 'maze-marble'});
  return {
    draw(state) {
      marble.setAttribute('transform', `translate(${state.x} ${state.y})`);
      const radius = state.falling ? BALL_RADIUS * Math.max(.05, state.falling / .42) : BALL_RADIUS;
      ball.setAttribute('r', radius);
      shadow.setAttribute('r', radius);
      ball.classList.toggle('maze-hit', state.invulnerable > 0);
      exit.classList.toggle('locked', Boolean(checkpoint && !state.stamped));
      checkpoint?.classList.toggle('visited', state.stamped);
      switchPad?.classList.toggle('pressed', state.gateOpen);
      for (const gate of gates) gate.classList.toggle('open', state.gateOpen);
    },
  };
}
