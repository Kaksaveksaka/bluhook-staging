import { BALL_RADIUS, BUMPER_RADIUS, CRUMBLE_TIME, PATROL_RADIUS, patrolPosition, pulseState } from './maze-engine.js';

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

function starPoints(outer, inner, points = 5) {
  const pts = [];
  for (let i = 0; i < points * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / points - Math.PI / 2;
    pts.push(`${(Math.cos(angle) * r).toFixed(3)},${(Math.sin(angle) * r).toFixed(3)}`);
  }
  return pts.join(' ');
}

function sawToothPoints(outer, inner, teeth = 8) {
  const pts = [];
  for (let i = 0; i < teeth * 2; i++) {
    const r = i % 2 === 0 ? outer : inner;
    const angle = (i * Math.PI) / teeth;
    pts.push(`${(Math.cos(angle) * r).toFixed(3)},${(Math.sin(angle) * r).toFixed(3)}`);
  }
  return pts.join(' ');
}

const spikeWallPath =
  'M.22 .18L.31 .01L.40 .18L.50 .01L.60 .18L.69 .01L.78 .18' +
  'L.82 .22L.99 .31L.82 .40L.99 .50L.82 .60L.99 .69L.82 .78' +
  'L.78 .82L.69 .99L.60 .82L.50 .99L.40 .82L.31 .99L.22 .82' +
  'L.18 .78L.01 .69L.18 .60L.01 .50L.18 .40L.01 .31L.18 .22Z';

function paintPit(parent, cx, cy) {
  shape(parent, 'circle', {cx, cy, r: '.37', class: 'maze-pit-rim'});
  shape(parent, 'circle', {cx, cy: cy + .015, r: '.30', class: 'maze-pit-wall'});
  shape(parent, 'circle', {cx, cy: cy + .04, r: '.23', class: 'maze-pit'});
  shape(parent, 'path', {d: `M${cx - .18} ${cy + .18}a.26 .26 0 0 0 .36 0`, class: 'maze-pit-glint'});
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

  for (const well of maze.wells) {
    shape(svg, 'circle', {cx: well.x, cy: well.y, r: '.88', class: 'maze-well-aura'});
  }

  for (const patrol of maze.patrols) {
    const [x1, y1, x2, y2] = patrol.axis === 'H'
      ? [patrol.min, patrol.fixed, patrol.max, patrol.fixed]
      : [patrol.fixed, patrol.min, patrol.fixed, patrol.max];
    shape(svg, 'line', {x1, y1, x2, y2, class: 'maze-patrol-track-outer'});
    shape(svg, 'line', {x1, y1, x2, y2, class: 'maze-patrol-track'});
  }

  const walls = shape(svg, 'g', {class: 'maze-walls'});
  const gates = [];
  const crackedNodes = [];
  const directions = {'>': 0, v: 90, '<': 180, '^': 270};
  let edges = '';
  let gleam = '';

  for (const [y, row] of maze.rows.entries()) for (const [x, tile] of [...row].entries()) {
    if (tile === 'R') {
      const group = shape(svg, 'g', {class: 'maze-block maze-block-R', transform: `translate(${x} ${y})`});
      shape(group, 'path', {d: spikeWallPath, class: 'maze-spike-blades'});
      shape(group, 'rect', {x: '.17', y: '.17', width: '.66', height: '.66', rx: '.11', class: 'maze-spike-core'});
      shape(group, 'rect', {x: '.25', y: '.25', width: '.50', height: '.50', rx: '.06', class: 'maze-spike-bevel'});
      for (const [rx, ry] of [[.28, .28], [.72, .28], [.28, .72], [.72, .72]]) {
        shape(group, 'circle', {cx: rx, cy: ry, r: '.035', class: 'maze-spike-rivet'});
      }
      continue;
    }
    if (tile === 'A') {
      const group = shape(svg, 'g', {class: 'maze-block maze-block-A', transform: `translate(${x} ${y})`});
      shape(group, 'rect', {x: '.05', y: '.05', width: '.90', height: '.90', rx: '.14', class: 'maze-shock-frame'});
      shape(group, 'rect', {x: '.18', y: '.18', width: '.64', height: '.64', rx: '.09', class: 'maze-shock-core'});
      shape(group, 'path', {d: 'M.55 .22L.35 .52h.18L.43 .78L.67 .46H.49Z', class: 'maze-shock-bolt'});
      continue;
    }
    if (tile === 'G') {
      const group = shape(svg, 'g', {class: 'maze-block maze-block-G', transform: `translate(${x} ${y})`});
      shape(group, 'rect', {x: '.04', y: '.12', width: '.18', height: '.76', rx: '.07', class: 'maze-gate-pillar'});
      shape(group, 'rect', {x: '.78', y: '.12', width: '.18', height: '.76', rx: '.07', class: 'maze-gate-pillar'});
      shape(group, 'rect', {x: '.18', y: '.24', width: '.64', height: '.11', rx: '.04', class: 'maze-gate-bar'});
      shape(group, 'rect', {x: '.18', y: '.445', width: '.64', height: '.11', rx: '.04', class: 'maze-gate-bar'});
      shape(group, 'rect', {x: '.18', y: '.65', width: '.64', height: '.11', rx: '.04', class: 'maze-gate-bar'});
      shape(group, 'path', {d: 'M.5 .35L.62 .43V.57L.5 .65L.38 .57V.43Z', class: 'maze-gate-lock'});
      gates.push(group);
      continue;
    }
    if (tile === 'I') {
      const group = shape(svg, 'g', {transform: `translate(${x} ${y})`});
      shape(group, 'rect', {x: '.03', y: '.03', width: '.94', height: '.94', rx: '.13', class: 'maze-ice'});
      shape(group, 'rect', {x: '.10', y: '.10', width: '.80', height: '.80', rx: '.08', class: 'maze-ice-inner'});
      shape(group, 'path', {d: 'M.22 .72L.62 .24M.42 .76L.78 .34', class: 'maze-ice-shine'});
      shape(group, 'path', {d: 'M.24 .24h.06M.27 .21v.06M.74 .72h.06M.77 .69v.06', class: 'maze-ice-glint'});
      continue;
    }
    if (Object.hasOwn(directions, tile)) {
      const group = shape(svg, 'g', {transform: `translate(${x} ${y})`});
      shape(group, 'rect', {x: '.04', y: '.04', width: '.92', height: '.92', rx: '.13', class: 'maze-belt'});
      const rot = shape(group, 'g', {transform: `translate(.5 .5) rotate(${directions[tile]})`});
      shape(rot, 'line', {x1: '-.38', y1: '-.34', x2: '.38', y2: '-.34', class: 'maze-belt-rail'});
      shape(rot, 'line', {x1: '-.38', y1: '.34', x2: '.38', y2: '.34', class: 'maze-belt-rail'});
      shape(rot, 'path', {d: 'M-.28-.26v.52M0-.26v.52M.28-.26v.52', class: 'maze-belt-slat'});
      shape(rot, 'path', {d: 'M-.19-.16L0 0L-.19.16M.06-.16L.25 0L.06.16', class: 'maze-belt-arrow'});
      continue;
    }
    if (tile === 'M') {
      const group = shape(svg, 'g', {transform: `translate(${x} ${y})`});
      shape(group, 'rect', {x: '.03', y: '.03', width: '.94', height: '.94', rx: '.13', class: 'maze-mud'});
      shape(group, 'ellipse', {cx: '.36', cy: '.38', rx: '.21', ry: '.13', class: 'maze-mud-pool'});
      shape(group, 'ellipse', {cx: '.64', cy: '.65', rx: '.20', ry: '.12', class: 'maze-mud-pool'});
      shape(group, 'circle', {cx: '.66', cy: '.31', r: '.065', class: 'maze-mud-bubble'});
      shape(group, 'circle', {cx: '.30', cy: '.70', r: '.05', class: 'maze-mud-bubble'});
      shape(group, 'path', {d: 'M.24 .35q.10-.06 .20 0M.55 .62q.09-.05 .18 0', class: 'maze-mud-glint'});
      continue;
    }
    if (tile === 'D') {
      const group = shape(svg, 'g', {class: 'maze-cracked', transform: `translate(${x} ${y})`});
      paintPit(group, .5, .5);
      shape(group, 'rect', {x: '.04', y: '.04', width: '.92', height: '.92', rx: '.13', class: 'maze-cracked-slab'});
      shape(group, 'rect', {x: '.11', y: '.11', width: '.78', height: '.78', rx: '.08', class: 'maze-cracked-bevel'});
      shape(group, 'path', {d: 'M.18 .20L.46 .44L.34 .80M.82 .22L.52 .48L.78 .78M.46 .44L.58 .32', class: 'maze-cracked-lines'});
      crackedNodes.push(group);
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
  socket(svg, maze.start, .34, 'maze-start');

  for (const hole of maze.holes) {
    paintPit(svg, hole.x, hole.y);
  }

  for (const well of maze.wells) {
    const group = shape(svg, 'g', {class: 'maze-well', transform: `translate(${well.x} ${well.y})`});
    shape(group, 'circle', {r: '.40', class: 'maze-well-ring'});
    shape(group, 'path', {d: 'M-.30 0a.30 .30 0 0 1 .30-.30M.30 0a.30 .30 0 0 1-.30 .30', class: 'maze-well-swirl'});
    shape(group, 'circle', {r: '.20', class: 'maze-well-core'});
    shape(group, 'circle', {cx: '-.24', cy: '-.20', r: '.035', class: 'maze-well-spark'});
    shape(group, 'circle', {cx: '.24', cy: '.20', r: '.035', class: 'maze-well-spark'});
  }

  const pulseNodes = maze.pulses.map(pulse => {
    const group = shape(svg, 'g', {class: 'maze-pulse safe', transform: `translate(${pulse.x} ${pulse.y})`});
    shape(group, 'rect', {x: '-.38', y: '-.38', width: '.76', height: '.76', rx: '.14', class: 'maze-pulse-pad'});
    shape(group, 'rect', {x: '-.26', y: '-.26', width: '.52', height: '.52', rx: '.08', class: 'maze-pulse-grate'});
    for (const [cx, cy] of [[-.25, -.25], [.25, -.25], [-.25, .25], [.25, .25]]) {
      shape(group, 'circle', {cx, cy, r: '.06', class: 'maze-pulse-dot'});
    }
    shape(group, 'path', {d: 'M-.24-.24L.24.24M.24-.24L-.24.24', class: 'maze-pulse-beam'});
    return group;
  });

  for (const portal of maze.portals) {
    const group = shape(svg, 'g', {class: `maze-portal maze-portal-${portal.pair}`, transform: `translate(${portal.x} ${portal.y})`});
    shape(group, 'circle', {r: '.39', class: 'maze-portal-ring'});
    shape(group, 'circle', {r: '.27', class: 'maze-portal-well'});
    shape(group, 'path', {d: 'M-.25 0a.25 .25 0 0 1 .25-.25M.25 0a.25 .25 0 0 1-.25 .25', class: 'maze-portal-swirl'});
    if (portal.pair === 'P') shape(group, 'circle', {r: '.11', class: 'maze-portal-core'});
    else shape(group, 'path', {d: 'M0-.14L.14 0L0 .14L-.14 0Z', class: 'maze-portal-core'});
  }

  const heartNodes = maze.hearts.map(heart => {
    const group = shape(svg, 'g', {class: 'maze-heart-pickup', transform: `translate(${heart.x} ${heart.y})`});
    shape(group, 'circle', {r: '.32', class: 'maze-heart-halo'});
    shape(group, 'path', {d: 'M0 .20C-.19 .07-.25-.08-.16-.17A.12.12 0 0 1 0-.09A.12.12 0 0 1 .16-.17C.25-.08.19 .07 0 .20Z', class: 'maze-heart-icon'});
    shape(group, 'circle', {cx: '-.08', cy: '-.08', r: '.035', class: 'maze-heart-shine'});
    return group;
  });

  const keyNodes = maze.keys.map(keyPos => {
    const group = shape(svg, 'g', {class: 'maze-key-gem', transform: `translate(${keyPos.x} ${keyPos.y})`});
    shape(group, 'circle', {r: '.33', class: 'maze-key-halo'});
    shape(group, 'polygon', {points: '0,-.25 .22,0 0,.25 -.22,0', class: 'maze-key-body'});
    shape(group, 'polygon', {points: '0,-.14 .11,0 0,.14 -.11,0', class: 'maze-key-facet'});
    shape(group, 'circle', {cx: '-.05', cy: '-.09', r: '.032', class: 'maze-key-shine'});
    return group;
  });

  const exit = shape(svg, 'g', {class: 'maze-goal', transform: `translate(${maze.exit.x} ${maze.exit.y})`});
  shape(exit, 'circle', {r: '.42', class: 'maze-goal-rim'});
  shape(exit, 'circle', {r: '.32', class: 'maze-goal-core'});
  shape(exit, 'polygon', {points: starPoints(.22, .10, 5), class: 'maze-goal-star'});
  shape(exit, 'path', {d: 'M-.20-.20L.20 .20M.20-.20L-.20 .20', class: 'maze-goal-shutter'});
  shape(exit, 'rect', {x: '-.10', y: '-.04', width: '.20', height: '.16', rx: '.04', class: 'maze-goal-lock'});
  shape(exit, 'path', {d: 'M-.06-.04v-.05a.06 .06 0 0 1 .12 0v.05', class: 'maze-goal-shackle'});

  let checkpoint;
  if (maze.checkpoint) {
    const {x, y} = maze.checkpoint;
    checkpoint = shape(svg, 'g', {transform: `translate(${x} ${y})`, class: 'maze-checkpoint'});
    shape(checkpoint, 'circle', {r: '.34', class: 'maze-checkpoint-pad'});
    shape(checkpoint, 'polygon', {points: starPoints(.21, .095, 5), class: 'maze-checkpoint-star'});
    shape(checkpoint, 'path', {d: 'M-.12 .01L-.03 .10L.14-.09', class: 'maze-checkpoint-check'});
  }

  let switchPad;
  if (maze.switchPad) {
    const {x, y} = maze.switchPad;
    switchPad = shape(svg, 'g', {transform: `translate(${x} ${y})`, class: 'maze-switch'});
    shape(switchPad, 'rect', {x: '-.34', y: '-.34', width: '.68', height: '.68', rx: '.16', class: 'maze-switch-base'});
    shape(switchPad, 'circle', {r: '.23', class: 'maze-switch-ring'});
    shape(switchPad, 'path', {d: 'M-.10-.08a.13 .13 0 0 1 .18 0', class: 'maze-switch-shine'});
  }

  const bumperNodes = maze.bumpers.map(bumper => {
    const group = shape(svg, 'g', {class: 'maze-bumper', transform: `translate(${bumper.x} ${bumper.y})`});
    shape(group, 'circle', {r: BUMPER_RADIUS, class: 'maze-bumper-ring'});
    shape(group, 'polygon', {points: sawToothPoints(BUMPER_RADIUS - .06, BUMPER_RADIUS - .14, 6), class: 'maze-bumper-star'});
    shape(group, 'circle', {r: '.15', class: 'maze-bumper-cap'});
    shape(group, 'circle', {cx: '-.05', cy: '-.05', r: '.045', class: 'maze-bumper-shine'});
    return group;
  });

  const patrolNodes = maze.patrols.map(patrol => {
    const pos = patrolPosition(patrol, 0);
    const group = shape(svg, 'g', {class: 'maze-patrol', transform: `translate(${pos.x} ${pos.y})`});
    shape(group, 'polygon', {points: sawToothPoints(PATROL_RADIUS + .05, PATROL_RADIUS - .08, 8), class: 'maze-patrol-body'});
    shape(group, 'circle', {r: '.14', class: 'maze-patrol-hub'});
    shape(group, 'circle', {r: '.06', class: 'maze-patrol-core'});
    return group;
  });

  const marble = shape(svg, 'g', {});
  const shadow = shape(marble, 'circle', {cy: '.075', r: BALL_RADIUS, class: 'maze-shadow'});
  const ball = shape(marble, 'circle', {r: BALL_RADIUS, fill: `url(#${ballPaint})`, class: 'maze-marble'});
  const glint = shape(marble, 'circle', {cx: '-.075', cy: '-.085', r: '.055', class: 'maze-marble-glint'});

  return {
    draw(state) {
      marble.setAttribute('transform', `translate(${state.x} ${state.y})`);
      const scale = state.falling ? Math.max(.05, state.falling / .42) : 1;
      const radius = BALL_RADIUS * scale;
      ball.setAttribute('r', radius);
      shadow.setAttribute('r', radius);
      glint.setAttribute('r', .055 * scale);
      ball.classList.toggle('maze-hit', state.invulnerable > 0);
      const locked = Boolean((checkpoint && !state.stamped) || state.takenKeys.some(taken => !taken));
      exit.classList.toggle('locked', locked);
      checkpoint?.classList.toggle('visited', state.stamped);
      switchPad?.classList.toggle('pressed', state.gateOpen);
      for (const gate of gates) gate.classList.toggle('open', state.gateOpen);
      crackedNodes.forEach((node, i) => {
        const timer = state.crumble[i];
        node.classList.toggle('crumbling', timer > 0 && timer < CRUMBLE_TIME);
        node.classList.toggle('broken', timer >= CRUMBLE_TIME);
      });
      pulseNodes.forEach((node, i) => {
        node.setAttribute('class', `maze-pulse ${pulseState(state.clock, maze.pulses[i].offset)}`);
      });
      heartNodes.forEach((node, i) => node.classList.toggle('taken', Boolean(state.takenHearts[i])));
      keyNodes.forEach((node, i) => node.classList.toggle('collected', Boolean(state.takenKeys[i])));
      bumperNodes.forEach((node, i) => node.classList.toggle('hit', state.bumperFlash[i] > 0));
      const spin = (state.clock * 260) % 360;
      patrolNodes.forEach((node, i) => {
        const pos = patrolPosition(maze.patrols[i], state.clock);
        node.setAttribute('transform', `translate(${pos.x} ${pos.y}) rotate(${spin.toFixed(1)})`);
      });
    },
  };
}
