import { BUMPER_RADIUS, CRUMBLE_TIME, patrolPosition, pulseState } from './maze-engine.js';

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

function paintLurkingCat(parent, cx, cy, furGradId) {
  // Standalone chunky 3/4 sitting calico-tabby cat directly on the floor
  const group = shape(parent, 'g', {class: 'maze-lurk-cat', transform: `translate(${cx} ${cy})`});
  shape(group, 'ellipse', {cx: '0', cy: '.28', rx: '.33', ry: '.10', class: 'maze-shadow'});
  const bodyWrap = shape(group, 'g', {class: 'maze-lurk-body-wrap'});
  // Long sweeping striped tail wrapping out the right side
  const tail = shape(bodyWrap, 'path', {d: 'M.18 .20Q.46 .22 .40 -.08Q.38 -.18 .31 -.20', class: 'maze-lurk-tail'});
  const tailStripe = shape(bodyWrap, 'path', {d: 'M.18 .20Q.46 .22 .40 -.08Q.38 -.18 .31 -.20', class: 'maze-lurk-tail-core'});
  // Plump sitting body
  shape(bodyWrap, 'ellipse', {cx: '0', cy: '.13', rx: '.29', ry: '.21', fill: `url(#${furGradId})`, class: 'maze-lurk-body'});
  // Soft warm orange back/side patches
  shape(bodyWrap, 'path', {d: 'M-.24 .05C-.14 .02 -.08 .16 -.18 .26C-.27 .22 -.29 .12 -.24 .05Z', class: 'maze-lurk-spot'});
  shape(bodyWrap, 'path', {d: 'M.24 .07C.15 .04 .11 .18 .19 .27C.27 .22 .29 .13 .24 .07Z', class: 'maze-lurk-spot'});
  // Cream belly chest tuft
  shape(bodyWrap, 'ellipse', {cx: '0', cy: '.15', rx: '.13', ry: '.12', class: 'maze-lurk-belly'});
  // Front paws neatly tucked in front with little toe lines
  const pawL = shape(bodyWrap, 'g', {class: 'maze-lurk-paw-group', transform: 'translate(-.12 .29)'});
  shape(pawL, 'ellipse', {rx: '.088', ry: '.062', class: 'maze-lurk-paw'});
  shape(pawL, 'path', {d: 'M-.028 .01v.042M.028 .01v.042', class: 'maze-lurk-toes'});
  const pawR = shape(bodyWrap, 'g', {class: 'maze-lurk-paw-group', transform: 'translate(.12 .29)'});
  shape(pawR, 'ellipse', {rx: '.088', ry: '.062', class: 'maze-lurk-paw'});
  shape(pawR, 'path', {d: 'M-.028 .01v.042M.028 .01v.042', class: 'maze-lurk-toes'});
  // Ears perched cleanly on top of the head (rounded, unmistakably cat — not bat!)
  shape(bodyWrap, 'path', {d: 'M-.25 -.16Q-.24 -.37 -.19 -.39Q-.13 -.39 -.05 -.26Z', class: 'maze-lurk-ear'});
  shape(bodyWrap, 'path', {d: 'M-.21 -.19Q-.20 -.31 -.18 -.32Q-.15 -.31 -.09 -.24Z', class: 'maze-cat-ear-inner'});
  shape(bodyWrap, 'path', {d: 'M.25 -.16Q.24 -.37 .19 -.39Q.13 -.39 .05 -.26Z', class: 'maze-lurk-ear'});
  shape(bodyWrap, 'path', {d: 'M.21 -.19Q.20 -.31 .18 -.32Q.15 -.31 .09 -.24Z', class: 'maze-cat-ear-inner'});
  // Plump round cat head
  const head = shape(bodyWrap, 'g', {class: 'maze-lurk-head'});
  shape(head, 'ellipse', {cx: '0', cy: '-.09', rx: '.29', ry: '.245', fill: `url(#${furGradId})`, class: 'maze-lurk-fur'});
  // Classic tabby forehead patch & M-stripes
  shape(head, 'path', {d: 'M-.15 -.29Q-.08 -.32 0 -.32Q.08 -.32 .15 -.29Q.12 -.19 0 -.21Q-.12 -.19 -.15 -.29Z', class: 'maze-lurk-spot'});
  shape(head, 'path', {d: 'M-.075 -.30L-.055 -.22M0 -.32V-.22M.075 -.30L.055 -.22', class: 'maze-lurk-stripe'});
  // Cheek tabby ticks
  shape(head, 'path', {d: 'M-.26 -.13L-.18 -.12M.26 -.13L.18 -.12', class: 'maze-lurk-stripe'});
  // Soft cream muzzle pads
  shape(head, 'ellipse', {cx: '-.062', cy: '-.005', rx: '.085', ry: '.062', class: 'maze-lurk-muzzle'});
  shape(head, 'ellipse', {cx: '.062', cy: '-.005', rx: '.085', ry: '.062', class: 'maze-lurk-muzzle'});
  // Expressive green cat eyes with tracking slit pupils & white shine dots
  const eyeL = shape(head, 'ellipse', {cx: '-.11', cy: '-.115', rx: '.062', ry: '.056', class: 'maze-cat-eye'});
  const pupilL = shape(head, 'ellipse', {cx: '-.11', cy: '-.115', rx: '.024', ry: '.042', class: 'maze-cat-pupil'});
  const glintL = shape(head, 'circle', {cx: '-.128', cy: '-.135', r: '.017', class: 'maze-lurk-eye-glint'});
  const eyeR = shape(head, 'ellipse', {cx: '.11', cy: '-.115', rx: '.062', ry: '.056', class: 'maze-cat-eye'});
  const pupilR = shape(head, 'ellipse', {cx: '.11', cy: '-.115', rx: '.024', ry: '.042', class: 'maze-cat-pupil'});
  const glintR = shape(head, 'circle', {cx: '.092', cy: '-.135', r: '.017', class: 'maze-lurk-eye-glint'});
  // Cute pink triangle nose + classic :3 kitty mouth
  shape(head, 'polygon', {points: '-.042,-.038 .042,-.038 0,.008', class: 'maze-cat-nose'});
  shape(head, 'path', {d: 'M-.08 .018Q-.04 .064 0 .012Q.04 .064 .08 .018', class: 'maze-lurk-mouth'});
  // Crisp dark whiskers clearly visible on cream floor
  shape(head, 'path', {
    d: 'M-.20 -.025L-.40 -.08M-.21 .012L-.42 .012M-.20 .048L-.39 .10' +
      'M.20 -.025L.40 -.08M.21 .012L.42 .012M.20 .048L.39 .10',
    class: 'maze-lurk-whisker',
  });
  // Alert "!" mark shown when the rat gets close
  const alert = shape(group, 'g', {class: 'maze-cat-alert', transform: 'translate(0 -.49)'});
  shape(alert, 'rect', {x: '-.044', y: '-.14', width: '.088', height: '.16', rx: '.036', class: 'maze-cat-alert-mark'});
  shape(alert, 'circle', {cx: '0', cy: '.08', r: '.044', class: 'maze-cat-alert-mark'});
  return {group, bodyWrap, head, tail, tailStripe, pawL, pawR, eyeL, eyeR, pupilL, pupilR, glintL, glintR, alert, x: cx, y: cy};
}

function paintCatchBurst(parent) {
  // Playful non-graphic cartoon tumble cloud + spinning stars + swipe arcs
  const root = shape(parent, 'g', {class: 'maze-catch-fx', opacity: '0'});
  // Cartoon paw-swipe arcs
  const swipe = shape(root, 'path', {
    d: 'M-.34 -.24Q0 -.42 .36 -.18M-.38 .02Q0 -.14 .38 .04M-.32 .24Q0 .10 .32 .28',
    class: 'maze-catch-swipe',
  });
  // Fluffy dust cloud puffs
  const cloud = shape(root, 'g', {class: 'maze-catch-cloud'});
  const puffs = [
    [-.18, -.10, .18], [.19, -.08, .17], [-.06, .17, .19], [.12, .15, .16],
    [0, -.18, .16], [-.22, .10, .14], [.02, .01, .21],
  ];
  for (const [px, py, r] of puffs) {
    shape(cloud, 'circle', {cx: px, cy: py, r, class: 'maze-catch-puff'});
  }
  // Spinning golden cartoon stars
  const stars = shape(root, 'g', {class: 'maze-catch-stars'});
  const starSpots = [[-.38, -.32, .12], [.40, -.26, .11], [.32, .34, .10], [-.35, .28, .11]];
  for (const [sx, sy, sr] of starSpots) {
    const s = shape(stars, 'g', {transform: `translate(${sx} ${sy})`});
    shape(s, 'polygon', {points: starPoints(sr, sr * .44, 5), class: 'maze-catch-star'});
  }
  return {root, cloud, stars, swipe};
}

function paintTriggerRatTrap(parent) {
  const body = shape(parent, 'g', {class: 'maze-trap-inner'});
  // Warm wooden paddle base
  shape(body, 'rect', {x: '-.44', y: '-.42', width: '.88', height: '.84', rx: '.11', class: 'maze-trap-wood'});
  shape(body, 'path', {d: 'M-.38 -.18H.38M-.38 .18H.38', class: 'maze-trap-grain'});
  // Cheese bait trigger plate (bottom half)
  shape(body, 'rect', {x: '-.18', y: '.08', width: '.36', height: '.22', rx: '.04', class: 'maze-trap-pedal'});
  shape(body, 'circle', {cx: '0', cy: '.19', r: '.055', class: 'maze-trap-bait'});
  // Metal spring rod across center
  shape(body, 'rect', {x: '-.36', y: '-.06', width: '.72', height: '.10', rx: '.04', class: 'maze-trap-bar'});
  shape(body, 'path', {d: 'M-.20 -.10v.18M-.12 -.10v.18M.12 -.10v.18M.20 -.10v.18', class: 'maze-trap-coil'});
  // Open metal wire striker bail (cocked at the top when armed)
  shape(body, 'path', {d: 'M-.33 -.05V-.31H.33V-.05', class: 'maze-trap-bail-open'});
  // Closed wire striker bail (flipped over the cheese plate when snapped!)
  shape(body, 'path', {d: 'M-.33 .02V.32H.33V.02', class: 'maze-trap-bail-closed'});
  // Tiny tension lines shown briefly while arming / rattling
  shape(body, 'path', {d: 'M-.40 -.34L-.47 -.42M.40 -.34L.47 -.42M0 -.40V-.49', class: 'maze-trap-warn-lines'});
  // Playful non-gruesome cartoon snap burst + puff ring
  const burst = shape(parent, 'g', {class: 'maze-trap-burst', opacity: '0'});
  shape(burst, 'circle', {r: '.32', class: 'maze-trap-puff'});
  shape(burst, 'path', {
    d: 'M-.44 -.26L-.30 -.18M.44 -.26L.30 -.18M-.46 .16L-.31 .10M.46 .16L.31 .10M0 -.46V-.32M0 .46V.32',
    class: 'maze-trap-spark',
  });
  return {body, burst};
}

function paintCat(group, furGradId) {
  // Chunky 3/4 prowling cocoa-cream cat matching the lurking cat style (NO top-down!)
  // Distinguished by rich chestnut fur, cream socks/bib, bright red collar, gold bell & amber eyes
  shape(group, 'ellipse', {cx: '0', cy: '.28', rx: '.32', ry: '.095', class: 'maze-shadow'});
  const bodyWrap = shape(group, 'g', {class: 'maze-cat-body-wrap'});
  const tail = shape(bodyWrap, 'path', {d: 'M.18 .19Q.45 .21 .39 -.07Q.37 -.17 .30 -.19', class: 'maze-prowl-tail'});
  const tailCore = shape(bodyWrap, 'path', {d: 'M.18 .19Q.45 .21 .39 -.07Q.37 -.17 .30 -.19', class: 'maze-prowl-tail-core'});
  // Plump body
  shape(bodyWrap, 'ellipse', {cx: '0', cy: '.13', rx: '.27', ry: '.20', fill: `url(#${furGradId})`, class: 'maze-prowl-body'});
  // Cream chest bib
  shape(bodyWrap, 'ellipse', {cx: '0', cy: '.14', rx: '.12', ry: '.11', class: 'maze-prowl-cream'});
  // Stepping cream socks / paws
  const pawL = shape(bodyWrap, 'g', {class: 'maze-prowl-paw-group', transform: 'translate(-.12 .29)'});
  shape(pawL, 'ellipse', {rx: '.084', ry: '.058', class: 'maze-prowl-paw'});
  shape(pawL, 'path', {d: 'M-.026 .01v.038M.026 .01v.038', class: 'maze-prowl-toes'});
  const pawR = shape(bodyWrap, 'g', {class: 'maze-prowl-paw-group', transform: 'translate(.12 .29)'});
  shape(pawR, 'ellipse', {rx: '.084', ry: '.058', class: 'maze-prowl-paw'});
  shape(pawR, 'path', {d: 'M-.026 .01v.038M.026 .01v.038', class: 'maze-prowl-toes'});
  // Red patrol collar + shiny golden bell
  shape(bodyWrap, 'path', {d: 'M-.19 .05Q0 .12 .19 .05', class: 'maze-prowl-collar'});
  shape(bodyWrap, 'circle', {cx: '0', cy: '.11', r: '.052', class: 'maze-prowl-bell'});
  shape(bodyWrap, 'circle', {cx: '-.015', cy: '.095', r: '.015', class: 'maze-lurk-eye-glint'});
  // Rounded cat ears perched on top of head
  shape(bodyWrap, 'path', {d: 'M-.24 -.16Q-.23 -.36 -.18 -.38Q-.12 -.38 -.04 -.25Z', class: 'maze-prowl-ear'});
  shape(bodyWrap, 'path', {d: 'M-.20 -.19Q-.19 -.30 -.17 -.31Q-.14 -.30 -.08 -.23Z', class: 'maze-cat-ear-inner'});
  shape(bodyWrap, 'path', {d: 'M.24 -.16Q.23 -.36 .18 -.38Q.12 -.38 .04 -.25Z', class: 'maze-prowl-ear'});
  shape(bodyWrap, 'path', {d: 'M.20 -.19Q.19 -.30 .17 -.31Q.14 -.30 .08 -.23Z', class: 'maze-cat-ear-inner'});
  // Plump round head
  const head = shape(bodyWrap, 'g', {class: 'maze-prowl-head'});
  shape(head, 'ellipse', {cx: '0', cy: '-.09', rx: '.275', ry: '.235', fill: `url(#${furGradId})`, class: 'maze-prowl-fur'});
  // Subtle forehead brow tuft
  shape(head, 'path', {d: 'M-.07 -.28L-.05 -.21M0 -.30V-.21M.07 -.28L.05 -.21', class: 'maze-prowl-stripe'});
  // Soft cream muzzle pads
  shape(head, 'ellipse', {cx: '-.058', cy: '-.008', rx: '.08', ry: '.058', class: 'maze-prowl-cream-flat'});
  shape(head, 'ellipse', {cx: '.058', cy: '-.008', rx: '.08', ry: '.058', class: 'maze-prowl-cream-flat'});
  // Glowing amber eyes + slit pupils
  shape(head, 'ellipse', {cx: '-.105', cy: '-.112', rx: '.058', ry: '.052', class: 'maze-prowl-eye'});
  const pupilL = shape(head, 'ellipse', {cx: '-.105', cy: '-.112', rx: '.022', ry: '.039', class: 'maze-cat-pupil'});
  shape(head, 'circle', {cx: '-.122', cy: '-.132', r: '.016', class: 'maze-lurk-eye-glint'});
  shape(head, 'ellipse', {cx: '.105', cy: '-.112', rx: '.058', ry: '.052', class: 'maze-prowl-eye'});
  const pupilR = shape(head, 'ellipse', {cx: '.105', cy: '-.112', rx: '.022', ry: '.039', class: 'maze-cat-pupil'});
  shape(head, 'circle', {cx: '.088', cy: '-.132', r: '.016', class: 'maze-lurk-eye-glint'});
  // Pink triangle nose + cheeky kitty grin
  shape(head, 'polygon', {points: '-.04,-.036 .04,-.036 0,.008', class: 'maze-cat-nose'});
  shape(head, 'path', {d: 'M-.075 .018Q-.038 .062 0 .012Q.038 .062 .075 .018', class: 'maze-prowl-mouth'});
  // Visible whiskers
  shape(head, 'path', {
    d: 'M-.19 -.024L-.38 -.075M-.20 .012L-.40 .012M-.19 .046L-.37 .095' +
      'M.19 -.024L.38 -.075M.20 .012L.40 .012M.19 .046L.37 .095',
    class: 'maze-prowl-whisker',
  });
  return {bodyWrap, head, tail, tailCore, pawL, pawR, pupilL, pupilR};
}

export function paintMaze(svg, maze) {
  svg.replaceChildren();
  svg.setAttribute('viewBox', `0 0 ${maze.width} ${maze.height}`);
  const defs = shape(svg, 'defs', {});
  const furPaint = `rat-fur-${svg.id}`;
  const fur = shape(defs, 'radialGradient', {id: furPaint, cx: '.42', cy: '.32', r: '.72'});
  shape(fur, 'stop', {offset: '0', 'stop-color': '#d7dce6'});
  shape(fur, 'stop', {offset: '.52', 'stop-color': '#9ea6b8'});
  shape(fur, 'stop', {offset: '1', 'stop-color': '#747d94'});
  const cheesePaint = `cheese-top-${svg.id}`;
  const cheeseGrad = shape(defs, 'linearGradient', {id: cheesePaint, x1: '0', y1: '0', x2: '1', y2: '1'});
  shape(cheeseGrad, 'stop', {offset: '0', 'stop-color': '#fff480'});
  shape(cheeseGrad, 'stop', {offset: '.55', 'stop-color': '#ffd93d'});
  shape(cheeseGrad, 'stop', {offset: '1', 'stop-color': '#f9b91e'});
  const cheeseSidePaint = `cheese-side-${svg.id}`;
  const cheeseSide = shape(defs, 'linearGradient', {id: cheeseSidePaint, x1: '0', y1: '0', x2: '0', y2: '1'});
  shape(cheeseSide, 'stop', {offset: '0', 'stop-color': '#f5a81c'});
  shape(cheeseSide, 'stop', {offset: '1', 'stop-color': '#d47e06'});
  const catFurPaint = `cat-fur-${svg.id}`;
  const catFur = shape(defs, 'radialGradient', {id: catFurPaint, cx: '.4', cy: '.28', r: '.72'});
  shape(catFur, 'stop', {offset: '0', 'stop-color': '#ffcf87'});
  shape(catFur, 'stop', {offset: '.58', 'stop-color': '#f7a246'});
  shape(catFur, 'stop', {offset: '1', 'stop-color': '#d97622'});
  const prowlFurPaint = `prowl-fur-${svg.id}`;
  const prowlFur = shape(defs, 'radialGradient', {id: prowlFurPaint, cx: '.4', cy: '.26', r: '.74'});
  shape(prowlFur, 'stop', {offset: '0', 'stop-color': '#9b7464'});
  shape(prowlFur, 'stop', {offset: '.56', 'stop-color': '#755244'});
  shape(prowlFur, 'stop', {offset: '1', 'stop-color': '#4d3228'});
  shape(svg, 'rect', {width: maze.width, height: maze.height, class: 'maze-floor'});

  for (const well of maze.wells) {
    shape(svg, 'circle', {cx: well.x, cy: well.y, r: '.90', class: 'maze-well-aura'});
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
  const mudNodes = new Map();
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
      const group = shape(svg, 'g', {class: 'maze-block maze-block-A maze-live-wire', transform: `translate(${x} ${y})`});
      // Outer glowing wire halo + crisp yellow sheath + hot white-yellow wire core (attached behind corner posts)
      const wirePath = 'M.19 .1175H.81M.19 .8825H.81M.1175 .19V.81M.8825 .19V.81';
      shape(group, 'path', {d: wirePath, class: 'maze-wire-glow'});
      shape(group, 'path', {d: wirePath, class: 'maze-wire-sheath'});
      shape(group, 'path', {d: wirePath, class: 'maze-wire-strand'});
      // Interior warning sign (yellow triangle + bold ! mark + top specular glint)
      const warn = shape(group, 'g', {class: 'maze-wire-warning', transform: 'translate(.23 .245) scale(.00818)'});
      shape(warn, 'polygon', {points: '33,4 62,55 4,55', class: 'maze-wire-warn-glow'});
      shape(warn, 'polygon', {points: '33,4 62,55 4,55', class: 'maze-wire-warn-tri'});
      shape(warn, 'rect', {x: '29', y: '20', width: '8', height: '19', rx: '4', class: 'maze-wire-warn-mark'});
      shape(warn, 'circle', {cx: '33', cy: '46.5', r: '4.2', class: 'maze-wire-warn-mark'});
      shape(warn, 'circle', {cx: '33', cy: '13', r: '2.2', class: 'maze-wire-warn-dot'});
      // Four corner-attached orange fence posts with bevel shading, glow, and corner shine dot
      for (const [px, py] of [[.025, .025], [.79, .025], [.025, .79], [.79, .79]]) {
        const post = shape(group, 'g', {class: 'maze-wire-post-group', transform: `translate(${px} ${py})`});
        shape(post, 'rect', {x: '-.025', y: '-.025', width: '.235', height: '.235', rx: '.072', class: 'maze-wire-post-glow'});
        shape(post, 'rect', {x: '0', y: '0', width: '.185', height: '.185', rx: '.058', class: 'maze-wire-post'});
        shape(post, 'path', {d: 'M.036 .036H.149', class: 'maze-wire-post-hi'});
        shape(post, 'path', {d: 'M.036 .149H.149', class: 'maze-wire-post-lo'});
        shape(post, 'circle', {cx: '.058', cy: '.058', r: '.02', class: 'maze-wire-post-dot'});
      }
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
      const group = shape(svg, 'g', {class: 'maze-boost-tile', transform: `translate(${x} ${y})`});
      // Standalone circular speed boost badge with lightning bolt (no square box)
      shape(group, 'circle', {cx: '.50', cy: '.50', r: '.38', class: 'maze-boost-ring'});
      shape(group, 'path', {
        d: 'M.54 .24L.32 .53h.17L.43 .76L.69 .45H.51Z',
        class: 'maze-boost-bolt',
      });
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
      const group = shape(svg, 'g', {class: 'maze-mud-tile', transform: `translate(${x} ${y})`});
      shape(group, 'rect', {x: '.03', y: '.03', width: '.94', height: '.94', rx: '.13', class: 'maze-mud'});
      shape(group, 'path', {
        d: 'M.16 .38C.16 .20 .39 .14 .52 .26C.69 .16 .86 .31 .78 .51C.88 .70 .64 .86 .45 .77C.26 .88 .10 .69 .21 .52Z',
        class: 'maze-mud-pool',
      });
      shape(group, 'circle', {cx: '.66', cy: '.32', r: '.07', class: 'maze-mud-bubble maze-mud-b1'});
      shape(group, 'circle', {cx: '.30', cy: '.67', r: '.058', class: 'maze-mud-bubble maze-mud-b2'});
      shape(group, 'circle', {cx: '.54', cy: '.58', r: '.042', class: 'maze-mud-bubble maze-mud-b3'});
      shape(group, 'path', {d: 'M.27 .36q.10-.07 .20 0M.50 .64q.10-.06 .19 0', class: 'maze-mud-glint'});
      mudNodes.set(`${x},${y}`, group);
      continue;
    }
    if (tile === 'D') {
      const group = shape(svg, 'g', {class: 'maze-cracked maze-snap-trap', transform: `translate(${x + .5} ${y + .5})`});
      const parts = paintTriggerRatTrap(group);
      crackedNodes.push({group, ...parts, snapAt: null});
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

  const lurkingCats = maze.holes.map(hole => paintLurkingCat(svg, hole.x, hole.y, catFurPaint));

  const wellSwirls = maze.wells.map(well => {
    const group = shape(svg, 'g', {class: 'maze-well', transform: `translate(${well.x} ${well.y})`});
    shape(group, 'circle', {r: '.42', class: 'maze-well-ring'});
    const rotor = shape(group, 'g', {class: 'maze-well-rotor'});
    shape(rotor, 'path', {
      d: 'M-.30 0a.30 .30 0 0 1 .30-.30M.30 0a.30 .30 0 0 1-.30 .30M0-.30a.22 .22 0 0 1 .22 .22M0 .30a.22 .22 0 0 1-.22-.22',
      class: 'maze-well-swirl',
    });
    shape(group, 'circle', {r: '.19', class: 'maze-well-core'});
    shape(group, 'circle', {cx: '-.24', cy: '-.20', r: '.035', class: 'maze-well-spark'});
    shape(group, 'circle', {cx: '.24', cy: '.20', r: '.035', class: 'maze-well-spark'});
    return rotor;
  });

  // Kitchen Stove Burner Pulse Traps (X / x)
  const pulseNodes = maze.pulses.map(pulse => {
    const group = shape(svg, 'g', {class: 'maze-pulse safe', transform: `translate(${pulse.x} ${pulse.y})`});
    shape(group, 'rect', {x: '-.40', y: '-.40', width: '.80', height: '.80', rx: '.14', class: 'maze-pulse-pad'});
    shape(group, 'circle', {r: '.29', class: 'maze-pulse-coil-outer'});
    shape(group, 'circle', {r: '.18', class: 'maze-pulse-coil-inner'});
    shape(group, 'path', {d: 'M-.30 0h.14M.16 0h.14M0-.30v.14M0 .16v.14', class: 'maze-pulse-grate'});
    shape(group, 'circle', {r: '.075', class: 'maze-pulse-dot'});
    shape(group, 'path', {d: 'M-.20-.20L.20.20M.20-.20L-.20.20', class: 'maze-pulse-beam'});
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
    const k = shape(group, 'g', {transform: 'rotate(-35)'});
    shape(k, 'path', {d: 'M-.04 -.04h.25v.08h-.05v.09h-.06v-.09h-.05v.07h-.05v-.07h-.04Z', class: 'maze-key-body'});
    shape(k, 'circle', {cx: '-.12', cy: '0', r: '.115', class: 'maze-key-body'});
    shape(k, 'circle', {cx: '-.12', cy: '0', r: '.045', class: 'maze-key-facet'});
    shape(k, 'circle', {cx: '-.16', cy: '-.045', r: '.025', class: 'maze-key-shine'});
    return group;
  });

  // Full Golden Swiss Cheese Goal (NO circle backdrop!)
  const exit = shape(svg, 'g', {class: 'maze-goal', transform: `translate(${maze.exit.x} ${maze.exit.y})`});
  shape(exit, 'ellipse', {cx: '0', cy: '.25', rx: '.39', ry: '.12', class: 'maze-cheese-shadow'});
  const cheese = shape(exit, 'g', {class: 'maze-goal-cheese'});
  // Front vertical wedge block
  shape(cheese, 'path', {
    d: 'M-.40 .04L.40 .20L.40 .33L-.40 .17Z',
    fill: `url(#${cheeseSidePaint})`,
    class: 'maze-cheese-side',
  });
  // Top creamy cheddar wedge face
  shape(cheese, 'path', {
    d: 'M-.40 .04L.10 -.35L.40 .20Z',
    fill: `url(#${cheesePaint})`,
    class: 'maze-cheese-top',
  });
  // Right back edge depth
  shape(cheese, 'path', {
    d: 'M.40 .20L.40 .33L.38 .32Z',
    class: 'maze-cheese-side',
  });
  // Swiss cheese holes on top & front face
  shape(cheese, 'circle', {cx: '.03', cy: '-.04', r: '.082', class: 'maze-cheese-hole'});
  shape(cheese, 'circle', {cx: '.20', cy: '.06', r: '.062', class: 'maze-cheese-hole'});
  shape(cheese, 'circle', {cx: '-.14', cy: '.01', r: '.052', class: 'maze-cheese-hole'});
  shape(cheese, 'circle', {cx: '.07', cy: '-.21', r: '.038', class: 'maze-cheese-hole'});
  shape(cheese, 'circle', {cx: '-.19', cy: '.15', r: '.044', class: 'maze-cheese-hole-dark'});
  shape(cheese, 'circle', {cx: '.09', cy: '.21', r: '.036', class: 'maze-cheese-hole-dark'});
  shape(cheese, 'circle', {cx: '.28', cy: '.24', r: '.038', class: 'maze-cheese-hole-dark'});
  // Creamy top sheen + sparkle star when unlocked
  shape(cheese, 'path', {d: 'M-.28 -.03L.05 -.29', class: 'maze-cheese-shine'});
  shape(cheese, 'path', {d: 'M-.30 -.24l.04-.09 .04 .09 .09 .04-.09 .04-.04 .09-.04-.09-.09-.04Z', class: 'maze-cheese-sparkle'});
  // Locked wire-cage bars & padlock directly over the cheese
  shape(exit, 'path', {d: 'M-.30 -.32V.30M-.10 -.34V.32M.10 -.34V.32M.30 -.32V.30', class: 'maze-goal-shutter'});
  shape(exit, 'rect', {x: '-.36', y: '-.34', width: '.72', height: '.66', rx: '.14', class: 'maze-goal-cage'});
  shape(exit, 'rect', {x: '-.13', y: '-.04', width: '.26', height: '.21', rx: '.05', class: 'maze-goal-lock'});
  shape(exit, 'path', {d: 'M-.08 -.04v-.07a.08 .08 0 0 1 .16 0v.07', class: 'maze-goal-shackle'});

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

  // Prowling Cocoa-Cream Cats (H / V)
  const patrolCats = maze.patrols.map(patrol => {
    const pos = patrolPosition(patrol, 0);
    const group = shape(svg, 'g', {class: 'maze-patrol maze-cat', transform: `translate(${pos.x} ${pos.y})`});
    const parts = paintCat(group, prowlFurPaint);
    return {group, ...parts};
  });

  // Sticky peanut-butter / mud footprint & goo splat pool (drawn beneath the rat)
  const mudFxLayer = shape(svg, 'g', {class: 'maze-mud-fx-layer'});
  const mudSplats = Array.from({length: 8}, () => {
    const g = shape(mudFxLayer, 'g', {class: 'maze-mud-splat', opacity: '0'});
    shape(g, 'circle', {r: '.11', class: 'maze-mud-splat-drop'});
    shape(g, 'circle', {cx: '.05', cy: '-.04', r: '.045', class: 'maze-mud-splat-drop'});
    return {node: g, x: 0, y: 0, born: -10, scale: 1};
  });
  const mudRing = shape(mudFxLayer, 'ellipse', {class: 'maze-mud-ripple', rx: '.22', ry: '.17', opacity: '0'});
  let mudSplatIdx = 0;
  let lastMudSplat = -1;
  let stickyStepsLeft = 0;
  let mudRipplePhase = 0;
  let activeMudNode = null;

  // Player: Cute Top-Down Rat / Mouse
  const marble = shape(svg, 'g', {class: 'maze-rat-wrap'});
  const boostTrail = shape(marble, 'g', {class: 'maze-rat-boost-trail', opacity: '0'});
  shape(boostTrail, 'path', {d: 'M-.34 -.13h-.22M-.39 0h-.26M-.34 .13h-.22', class: 'maze-rat-speed-line'});
  const shadow = shape(marble, 'ellipse', {cy: '.065', rx: '.24', ry: '.19', class: 'maze-shadow'});
  const rat = shape(marble, 'g', {class: 'maze-rat'});
  const tail = shape(rat, 'path', {d: 'M-.20 0Q-.33 .07 -.45 -.01', class: 'maze-rat-tail'});
  const pawFL = shape(rat, 'ellipse', {cx: '.11', cy: '-.155', rx: '.05', ry: '.033', class: 'maze-rat-paw'});
  const pawFR = shape(rat, 'ellipse', {cx: '.11', cy: '.155', rx: '.05', ry: '.033', class: 'maze-rat-paw'});
  const pawBL = shape(rat, 'ellipse', {cx: '-.11', cy: '-.17', rx: '.055', ry: '.038', class: 'maze-rat-paw'});
  const pawBR = shape(rat, 'ellipse', {cx: '-.11', cy: '.17', rx: '.055', ry: '.038', class: 'maze-rat-paw'});
  const body = shape(rat, 'path', {
    d: 'M-.23 0C-.23 -.16 -.08 -.195 .06 -.15C.17 -.115 .255 -.055 .27 0C.255 .055 .17 .115 .06 .15C-.08 .195 -.23 .16 -.23 0Z',
    fill: `url(#${furPaint})`,
    class: 'maze-rat-body',
  });
  shape(rat, 'ellipse', {cx: '-.05', cy: '-.03', rx: '.11', ry: '.065', class: 'maze-rat-glint'});
  shape(rat, 'path', {
    d: 'M.21 -.06L.31 -.13M.22 -.035L.33 -.06M.22 -.015L.32 .00' +
       'M.21 .06L.31 .13M.22 .035L.33 .06M.22 .015L.32 .00',
    class: 'maze-rat-whisker',
  });
  shape(rat, 'circle', {cx: '.03', cy: '-.155', r: '.086', class: 'maze-rat-ear'});
  shape(rat, 'circle', {cx: '.038', cy: '-.155', r: '.048', class: 'maze-rat-ear-inner'});
  shape(rat, 'circle', {cx: '.03', cy: '.155', r: '.086', class: 'maze-rat-ear'});
  shape(rat, 'circle', {cx: '.038', cy: '.155', r: '.048', class: 'maze-rat-ear-inner'});
  shape(rat, 'circle', {cx: '.145', cy: '-.062', r: '.032', class: 'maze-rat-eye'});
  shape(rat, 'circle', {cx: '.153', cy: '-.071', r: '.011', class: 'maze-rat-eye-glint'});
  shape(rat, 'circle', {cx: '.145', cy: '.062', r: '.032', class: 'maze-rat-eye'});
  shape(rat, 'circle', {cx: '.153', cy: '.053', r: '.011', class: 'maze-rat-eye-glint'});
  shape(rat, 'circle', {cx: '.275', cy: '0', r: '.036', class: 'maze-rat-nose'});

  const catchFx = paintCatchBurst(svg);
  let facing = 0;

  return {
    draw(state, steer) {
      const speed = Math.hypot(state.vx, state.vy);
      if (speed > .18) {
        const target = Math.atan2(state.vy, state.vx);
        let diff = target - facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        facing += diff * .35;
      } else if (steer && (steer.x || steer.y)) {
        const target = Math.atan2(steer.y, steer.x);
        let diff = target - facing;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        facing += diff * .28;
      }
      const catching = state.falling > 0 && state.catCatch;
      const catchProgress = catching ? Math.min(1, 1 - state.falling / .42) : 0;
      const scale = catching
        ? Math.max(.35, 1 - catchProgress * .65)
        : (state.falling ? Math.max(.05, state.falling / .42) : 1);
      const fallSpin = catching
        ? Math.sin(catchProgress * Math.PI * 4) * 28
        : (state.falling ? (1 - scale) * 320 : 0);
      const tileKey = `${Math.floor(state.x)},${Math.floor(state.y)}`;
      const currentMudNode = !state.falling ? (mudNodes.get(tileKey) ?? null) : null;
      if (currentMudNode !== activeMudNode) {
        activeMudNode?.classList.remove('active');
        currentMudNode?.classList.add('active');
        activeMudNode = currentMudNode;
      }
      const inMud = currentMudNode !== null;
      const mudWobble = inMud && speed > .08 ? Math.sin(state.clock * 10) * 6.5 : 0;
      const deg = (facing * 180 / Math.PI) + fallSpin + mudWobble;
      const ratDrawX = catching ? state.catCatch.ratX + (state.catCatch.x - state.catCatch.ratX) * catchProgress * .35 : state.x;
      const ratDrawY = catching ? state.catCatch.ratY + (state.catCatch.y - state.catCatch.ratY) * catchProgress * .35 : state.y;
      marble.setAttribute('transform', `translate(${ratDrawX.toFixed(3)} ${ratDrawY.toFixed(3)}) scale(${scale.toFixed(3)})`);
      // Sticky peanut-butter ripple & trailing goo droplets under the rat
      if (inMud) {
        stickyStepsLeft = 3;
        mudRipplePhase = (state.clock * 2.2) % 1;
        const rScale = .75 + mudRipplePhase * 1.15;
        mudRing.setAttribute('cx', state.x.toFixed(3));
        mudRing.setAttribute('cy', state.y.toFixed(3));
        mudRing.setAttribute('rx', (.20 * rScale).toFixed(3));
        mudRing.setAttribute('ry', (.16 * rScale).toFixed(3));
        mudRing.setAttribute('opacity', ((1 - mudRipplePhase) * (speed > .06 ? .82 : .42)).toFixed(2));
      } else {
        mudRing.setAttribute('opacity', '0');
      }
      const splatInterval = inMud ? .14 : .18;
      if (!state.falling && speed > .12 && (inMud || stickyStepsLeft > 0) && state.clock - lastMudSplat >= splatInterval) {
        const s = mudSplats[mudSplatIdx % mudSplats.length];
        mudSplatIdx++;
        lastMudSplat = state.clock;
        const side = (mudSplatIdx % 2 === 0 ? 1 : -1) * .09;
        const perpX = -Math.sin(facing) * side;
        const perpY = Math.cos(facing) * side;
        s.x = state.x - Math.cos(facing) * .12 + perpX;
        s.y = state.y - Math.sin(facing) * .12 + perpY;
        s.born = state.clock;
        s.scale = inMud ? (0.85 + Math.random() * .35) : (0.55 + stickyStepsLeft * .1);
        if (!inMud) stickyStepsLeft--;
      }
      for (const s of mudSplats) {
        const age = state.clock - s.born;
        if (age < 0 || age > .95) {
          s.node.setAttribute('opacity', '0');
        } else {
          const p = age / .95;
          const sc = s.scale * (1 - p * .35);
          s.node.setAttribute('transform', `translate(${s.x.toFixed(3)} ${s.y.toFixed(3)}) scale(${sc.toFixed(2)})`);
          s.node.setAttribute('opacity', ((1 - p) * .78).toFixed(2));
        }
      }
      const stride = speed > .15 ? Math.sin(state.clock * (12 + speed * 4)) : 0;
      const wag = Math.sin(state.clock * (speed > .15 ? 16 : 4.2)) * (speed > .15 ? .11 : .055);
      tail.setAttribute('d', `M-.20 0Q-.32 ${(-wag * .85).toFixed(3)} -.45 ${wag.toFixed(3)}`);
      const stepOffset = stride * .038;
      pawFL.setAttribute('cx', (.11 + stepOffset).toFixed(3));
      pawBR.setAttribute('cx', (-.11 + stepOffset).toFixed(3));
      pawFR.setAttribute('cx', (.11 - stepOffset).toFixed(3));
      pawBL.setAttribute('cx', (-.11 - stepOffset).toFixed(3));
      const squash = 1 + Math.abs(stride) * .045;
      rat.setAttribute('transform', `rotate(${deg.toFixed(1)}) scale(${squash.toFixed(3)} ${(1 / squash).toFixed(3)})`);
      shadow.setAttribute('rx', (.24 * squash).toFixed(3));
      const boosted = state.boostTimer > 0 && !state.falling;
      boostTrail.setAttribute('opacity', boosted && speed > .35 ? Math.min(.92, state.boostTimer * 1.4).toFixed(2) : '0');
      boostTrail.setAttribute('transform', `rotate(${(facing * 180 / Math.PI).toFixed(1)}) translate(${(-Math.sin(state.clock * 32) * .03).toFixed(3)} 0)`);
      body.classList.toggle('maze-hit', state.invulnerable > 0);
      rat.classList.toggle('maze-hit', state.invulnerable > 0);
      const locked = Boolean((checkpoint && !state.stamped) || state.takenKeys.some(taken => !taken));
      exit.classList.toggle('locked', locked);
      checkpoint?.classList.toggle('visited', state.stamped);
      switchPad?.classList.toggle('pressed', state.gateOpen);
      for (const gate of gates) gate.classList.toggle('open', state.gateOpen);
      crackedNodes.forEach((trap, i) => {
        const timer = state.crumble[i];
        const crumbling = timer > 0 && timer < CRUMBLE_TIME;
        const snapped = timer >= CRUMBLE_TIME;
        trap.group.classList.toggle('crumbling', crumbling);
        trap.group.classList.toggle('snapped', snapped);
        if (crumbling) {
          const wobble = Math.sin(state.clock * 65 + i * 2.1) * 5.5;
          trap.body.setAttribute('transform', `rotate(${wobble.toFixed(1)})`);
        } else {
          trap.body.removeAttribute('transform');
        }
        if (snapped) {
          if (trap.snapAt === null) trap.snapAt = state.clock;
          const age = state.clock - trap.snapAt;
          if (age < .42) {
            const p = age / .42;
            const s = .65 + p * .85;
            trap.burst.setAttribute('opacity', (1 - p).toFixed(2));
            trap.burst.setAttribute('transform', `scale(${s.toFixed(2)})`);
          } else {
            trap.burst.setAttribute('opacity', '0');
          }
        } else {
          trap.snapAt = null;
          trap.burst.setAttribute('opacity', '0');
        }
      });
      pulseNodes.forEach((node, i) => {
        node.setAttribute('class', `maze-pulse ${pulseState(state.clock, maze.pulses[i].offset)}`);
      });
      heartNodes.forEach((node, i) => node.classList.toggle('taken', Boolean(state.takenHearts[i])));
      keyNodes.forEach((node, i) => node.classList.toggle('collected', Boolean(state.takenKeys[i])));
      bumperNodes.forEach((node, i) => node.classList.toggle('hit', state.bumperFlash[i] > 0));
      const spin = (state.clock * 140) % 360;
      wellSwirls.forEach(rotor => rotor.setAttribute('transform', `rotate(${spin.toFixed(1)})`));
      lurkingCats.forEach((cat, i) => {
        const dx = state.x - cat.x;
        const dy = state.y - cat.y;
        const dist = Math.hypot(dx, dy);
        const dirX = dist > 1e-4 ? dx / dist : 0;
        const dirY = dist > 1e-4 ? dy / dist : 1;
        const isCatcher = catching && state.catCatch.kind === 'lurking' && state.catCatch.index === i;
        const isAlert = !isCatcher && dist < 1.35 && !state.falling;
        cat.group.classList.toggle('alert', isAlert);
        cat.group.classList.toggle('pouncing', isCatcher);
        const lunge = isCatcher ? Math.sin(catchProgress * Math.PI) * .28 : 0;
        const crouch = isAlert ? Math.sin(state.clock * 22 + i) * .022 : Math.sin(state.clock * 3.1 + i) * .014;
        const scaleX = isCatcher ? (1.06 + Math.sin(catchProgress * Math.PI) * .22) : (isAlert ? 1.10 : 1.06);
        const scaleY = isCatcher ? (1.06 + Math.sin(catchProgress * Math.PI) * .16) : (isAlert ? 1.02 : 1.06 - crouch);
        cat.group.setAttribute('transform', `translate(${(cat.x + dirX * lunge).toFixed(3)} ${(cat.y + dirY * lunge).toFixed(3)})`);
        cat.bodyWrap.setAttribute('transform', `translate(0 ${(isAlert ? -.02 : 0).toFixed(3)}) scale(${scaleX.toFixed(3)} ${scaleY.toFixed(3)})`);
        const headTilt = Math.max(-7, Math.min(7, dirX * 7));
        cat.head.setAttribute('transform', `rotate(${headTilt.toFixed(1)} 0 -.09)`);
        const wagFreq = isCatcher ? 26 : (isAlert ? 13 : 3.8);
        const wagAmp = isCatcher ? .12 : (isAlert ? .10 : .06);
        const wag = Math.sin(state.clock * wagFreq + i * 1.7) * wagAmp;
        const tailD = `M.18 .20Q${(.46 + wag).toFixed(3)} .22 ${(.40 + wag * .7).toFixed(3)} -.08Q${(.38 + wag).toFixed(3)} -.18 ${(0.31 + wag * .9).toFixed(3)} -.20`;
        cat.tail.setAttribute('d', tailD);
        cat.tailStripe.setAttribute('d', tailD);
        const pawY = isCatcher ? .34 : (isAlert ? .31 : .29);
        cat.pawL.setAttribute('transform', `translate(-.12 ${pawY.toFixed(3)})`);
        cat.pawR.setAttribute('transform', `translate(.12 ${pawY.toFixed(3)})`);
        const lookX = dirX * .022;
        const lookY = dirY * .016;
        cat.pupilL.setAttribute('cx', (-.11 + lookX).toFixed(3));
        cat.pupilL.setAttribute('cy', (-.115 + lookY).toFixed(3));
        cat.pupilR.setAttribute('cx', (.11 + lookX).toFixed(3));
        cat.pupilR.setAttribute('cy', (-.115 + lookY).toFixed(3));
        cat.glintL.setAttribute('cx', (-.128 + lookX * .6).toFixed(3));
        cat.glintL.setAttribute('cy', (-.135 + lookY * .6).toFixed(3));
        cat.glintR.setAttribute('cx', (.092 + lookX * .6).toFixed(3));
        cat.glintR.setAttribute('cy', (-.135 + lookY * .6).toFixed(3));
        const eyeRy = (isAlert || isCatcher) ? .064 : .056;
        cat.eyeL.setAttribute('ry', eyeRy.toFixed(3));
        cat.eyeR.setAttribute('ry', eyeRy.toFixed(3));
        cat.pupilL.setAttribute('rx', (isAlert || isCatcher ? .032 : .024).toFixed(3));
        cat.pupilR.setAttribute('rx', (isAlert || isCatcher ? .032 : .024).toFixed(3));
        cat.alert.setAttribute('opacity', isAlert ? '1' : '0');
      });

      patrolCats.forEach((cat, i) => {
        const patrol = maze.patrols[i];
        const pos = patrolPosition(patrol, state.clock);
        const next = patrolPosition(patrol, state.clock + .02);
        const isCatcher = catching && state.catCatch.kind === 'patrol' && state.catCatch.index === i;
        const moveX = next.x - pos.x;
        const moveY = next.y - pos.y;
        const dx = state.x - pos.x;
        const dy = state.y - pos.y;
        const dist = Math.hypot(dx, dy);
        // Keep upright 3/4 silhouette: flip horizontally when moving left (never upside-down!)
        const flipX = patrol.axis === 'H' ? (moveX < -.0001 ? -1 : 1) : (dx < -.05 ? -1 : 1);
        const stride = Math.sin(state.clock * (isCatcher ? 20 : 11) + i);
        const bounceY = Math.abs(stride) * -.04;
        const pounceScale = isCatcher ? (1.06 + Math.sin(catchProgress * Math.PI) * .24) : 1.04;
        const lungeX = isCatcher ? (state.catCatch.ratX - state.catCatch.x) * Math.sin(catchProgress * Math.PI) * .32 : 0;
        const lungeY = isCatcher ? (state.catCatch.ratY - state.catCatch.y) * Math.sin(catchProgress * Math.PI) * .32 : 0;
        const drawX = (isCatcher ? state.catCatch.x : pos.x) + lungeX;
        const drawY = (isCatcher ? state.catCatch.y : pos.y) + lungeY;
        const wag = Math.sin(state.clock * (isCatcher ? 24 : 8.5) + i) * (isCatcher ? .13 : .08);
        const tailD = `M.18 .19Q${(.45 + wag).toFixed(3)} .21 ${(.39 + wag * .7).toFixed(3)} -.07Q${(.37 + wag).toFixed(3)} -.17 ${(.30 + wag * .9).toFixed(3)} -.19`;
        cat.group.classList.toggle('alert', !isCatcher && dist < 1.25 && !state.falling);
        cat.group.classList.toggle('pouncing', isCatcher);
        cat.group.setAttribute('transform', `translate(${drawX.toFixed(3)} ${drawY.toFixed(3)})`);
        cat.bodyWrap.setAttribute('transform', `translate(0 ${(isCatcher ? 0 : bounceY).toFixed(3)}) scale(${(flipX * pounceScale).toFixed(3)} ${pounceScale.toFixed(3)})`);
        cat.tail.setAttribute('d', tailD);
        cat.tailCore.setAttribute('d', tailD);
        const pawStep = isCatcher ? 0 : stride * .036;
        const pawBaseY = isCatcher ? .33 : .29;
        cat.pawL.setAttribute('transform', `translate(-.12 ${(pawBaseY + pawStep).toFixed(3)})`);
        cat.pawR.setAttribute('transform', `translate(.12 ${(pawBaseY - pawStep).toFixed(3)})`);
        const headTilt = patrol.axis === 'H' ? 4 : Math.max(-6, Math.min(6, moveY * 220));
        cat.head.setAttribute('transform', `rotate(${headTilt.toFixed(1)} 0 -.09)`);
        const lookX = (dist > 1e-4 ? (dx / dist) * flipX : 0) * .018;
        const lookY = (dist > 1e-4 ? dy / dist : 0) * .014;
        cat.pupilL.setAttribute('cx', (-.105 + lookX).toFixed(3));
        cat.pupilL.setAttribute('cy', (-.112 + lookY).toFixed(3));
        cat.pupilR.setAttribute('cx', (.105 + lookX).toFixed(3));
        cat.pupilR.setAttribute('cy', (-.112 + lookY).toFixed(3));
      });

      if (catching) {
        const fxX = (state.catCatch.x + state.catCatch.ratX) / 2;
        const fxY = (state.catCatch.y + state.catCatch.ratY) / 2;
        const cloudScale = .65 + Math.sin(catchProgress * Math.PI) * .68;
        const fxOpacity = catchProgress < .75 ? 1 : (1 - (catchProgress - .75) / .25);
        catchFx.root.setAttribute('transform', `translate(${fxX.toFixed(3)} ${fxY.toFixed(3)})`);
        catchFx.root.setAttribute('opacity', Math.max(0, fxOpacity).toFixed(2));
        catchFx.cloud.setAttribute('transform', `scale(${cloudScale.toFixed(3)}) rotate(${(catchProgress * 55).toFixed(1)})`);
        catchFx.stars.setAttribute('transform', `scale(${(.75 + catchProgress * .75).toFixed(3)}) rotate(${(catchProgress * 120).toFixed(1)})`);
        catchFx.swipe.setAttribute('opacity', (Math.max(0, 1 - catchProgress * 2.2)).toFixed(2));
      } else {
        catchFx.root.setAttribute('opacity', '0');
      }
    },
  };
}
