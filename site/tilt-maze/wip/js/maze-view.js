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
  let edges = '';
  let gleam = '';
  for (const [y, row] of maze.rows.entries()) for (const [x, tile] of [...row].entries()) {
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
  const marble = shape(svg, 'g', {});
  const shadow = shape(marble, 'circle', {cy: '.075', r: BALL_RADIUS, class: 'maze-shadow'});
  const ball = shape(marble, 'circle', {r: BALL_RADIUS, fill: `url(#${ballPaint})`, class: 'maze-marble'});
  return {
    draw(state) {
      marble.setAttribute('transform', `translate(${state.x} ${state.y})`);
      const radius = state.falling ? BALL_RADIUS * Math.max(.05, state.falling / .42) : BALL_RADIUS;
      ball.setAttribute('r', radius);
      shadow.setAttribute('r', radius);
      exit.classList.toggle('locked', Boolean(checkpoint && !state.stamped));
      checkpoint?.classList.toggle('visited', state.stamped);
    },
  };
}
