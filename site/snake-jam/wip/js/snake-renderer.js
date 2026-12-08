import {direction} from './engine.js';
import {BoardRenderer, el, roundedCorners, toPoint} from './renderer.js';
import {collisionTravel, trailSampler} from './motion.js';
import {SNAKE_PALETTE} from './snake.js';

const SNAKE_CELL_SPACING = 34;

export function snakePath(points) {
  if (points.length < 2) return '';
  let d = `M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`;
  for (const {enter, control, leave} of roundedCorners(points, 12)) {
    d += `L${enter[0].toFixed(2)},${enter[1].toFixed(2)}Q${control[0].toFixed(2)},${control[1].toFixed(2)} ${leave[0].toFixed(2)},${leave[1].toFixed(2)}`;
  }
  const last = points.at(-1);
  return `${d}L${last[0].toFixed(2)},${last[1].toFixed(2)}`;
}

function headingAngle([dx, dy]) {
  return Math.atan2(dy, dx) * (180 / Math.PI);
}

function drawSnakeGeometry(group, points, dir) {
  const d = snakePath(points);
  for (const cls of ['.snake-shadow', '.snake-outline', '.snake-body', '.snake-stripe', '.snake-hit']) {
    group.querySelector(cls)?.setAttribute('d', d);
  }
  const headPt = points.at(-1);
  const head = group.querySelector('.snake-head');
  if (head && headPt) {
    head.setAttribute('transform', `translate(${headPt[0].toFixed(2)},${headPt[1].toFixed(2)}) rotate(${headingAngle(dir).toFixed(1)})`);
  }
  const tailPt = points[0];
  const tail = group.querySelector('.snake-tail');
  if (tail && tailPt) {
    tail.setAttribute('cx', tailPt[0].toFixed(2));
    tail.setAttribute('cy', tailPt[1].toFixed(2));
  }
}

export function miniSnakeMarkup(colorIndex) {
  const palette = SNAKE_PALETTE[colorIndex % SNAKE_PALETTE.length] ?? SNAKE_PALETTE[0];
  return `<svg class="tray-snake-icon" viewBox="0 0 44 44" aria-hidden="true">
    <path d="M11 32 C11 24 22 28 24 22 C26 16 17 14 23 11" fill="none" stroke="#160b83" stroke-width="11" stroke-linecap="round"/>
    <path d="M11 32 C11 24 22 28 24 22 C26 16 17 14 23 11" fill="none" stroke="${palette.fill}" stroke-width="7.2" stroke-linecap="round"/>
    <path d="M11 32 C11 24 22 28 24 22 C26 16 17 14 23 11" fill="none" stroke="${palette.stripe}" stroke-width="2.5" stroke-linecap="round" stroke-dasharray="2.5 5.5"/>
    <g transform="translate(27,12) rotate(-10)">
      <path d="M6 0 L12 0 M10 0 L13 -2.5 M10 0 L13 2.5" stroke="#ff356c" stroke-width="1.8" stroke-linecap="round" fill="none"/>
      <ellipse cx="0" cy="0" rx="7.6" ry="6.4" fill="${palette.fill}" stroke="#160b83" stroke-width="2.2"/>
      <circle cx="2" cy="-2.6" r="2.2" fill="#fffaf0" stroke="#160b83" stroke-width="1"/>
      <circle cx="2" cy="2.6" r="2.2" fill="#fffaf0" stroke="#160b83" stroke-width="1"/>
      <circle cx="2.8" cy="-2.6" r="1.15" fill="#160b83"/>
      <circle cx="2.8" cy="2.6" r="1.15" fill="#160b83"/>
    </g>
  </svg>`;
}

export class SnakeRenderer extends BoardRenderer {
  constructor(svg) {
    super(svg, {showGrid: true});
  }

  makePiece(snake) {
    const dir = direction(snake);
    const dirName = dir[0] > 0 ? 'right' : dir[0] < 0 ? 'left' : dir[1] > 0 ? 'down' : 'up';
    const palette = SNAKE_PALETTE[snake.color % SNAKE_PALETTE.length] ?? SNAKE_PALETTE[0];
    const group = el('g', {
      class: 'snake-piece arrow-piece',
      'data-id': snake.id,
      'data-color': snake.color,
      role: 'button',
      tabindex: 0,
      'aria-label': `${palette.name} snake ${snake.id + 1}, facing ${dirName}. Tap or press Enter to slither into the tray.`
    });
    group.style.setProperty('--snake-fill', palette.fill);
    group.style.setProperty('--snake-stripe', palette.stripe);
    group.style.setProperty('--snake-dark', palette.dark);

    const head = el('g', {class: 'snake-head'});
    head.append(
      el('path', {class: 'snake-tongue', d: 'M7 0 L14 0 M11.4 0 L15 -3 M11.4 0 L15 3'}),
      el('ellipse', {class: 'snake-head-shape', cx: 0, cy: 0, rx: 9.6, ry: 8.2, fill: palette.fill}),
      el('ellipse', {class: 'snake-head-gloss', cx: -2.2, cy: -2.4, rx: 3.4, ry: 1.8}),
      el('circle', {class: 'snake-eye', cx: 2.5, cy: -3.6, r: 2.9}),
      el('circle', {class: 'snake-eye', cx: 2.5, cy: 3.6, r: 2.9}),
      el('circle', {class: 'snake-pupil', cx: 3.5, cy: -3.6, r: 1.55}),
      el('circle', {class: 'snake-pupil', cx: 3.5, cy: 3.6, r: 1.55}),
      el('circle', {class: 'snake-catchlight', cx: 4.1, cy: -4.2, r: 0.6}),
      el('circle', {class: 'snake-catchlight', cx: 4.1, cy: 3.0, r: 0.6})
    );

    group.append(
      el('path', {class: 'snake-shadow'}),
      el('path', {class: 'snake-outline'}),
      el('path', {class: 'snake-body', stroke: palette.fill}),
      el('path', {class: 'snake-stripe', stroke: palette.stripe}),
      el('circle', {class: 'snake-tail', r: 4.2, fill: palette.dark}),
      head,
      el('path', {class: 'snake-hit'})
    );
    drawSnakeGeometry(group, snake.cells.map(toPoint), dir);
    return group;
  }

  setGuides(visible) {
    if (!this.guideLayer) return;
    this.guideLayer.replaceChildren();
    if (!visible) return;
    for (const snake of this.state.remaining) {
      const [x, y] = toPoint(snake.cells.at(-1));
      const [dx, dy] = direction(snake);
      const palette = SNAKE_PALETTE[snake.color % SNAKE_PALETTE.length] ?? SNAKE_PALETTE[0];
      const ray = {
        x1: x + dx * 18,
        y1: y + dy * 18,
        x2: dx === 0 ? x : dx > 0 ? this.width : 0,
        y2: dy === 0 ? y : dy > 0 ? this.height : 0
      };
      this.guideLayer.append(
        el('line', {...ray, class: 'guide-outline'}),
        el('line', {...ray, class: 'guide-line', stroke: palette.fill})
      );
    }
  }

  async blocked(id, blocker, reducedMotion = false, onImpact = () => {}) {
    this.clearHighlight();
    const group = this.groups.get(id);
    const other = this.groups.get(blocker);
    const snake = this.state.remaining.find(a => a.id === id);
    const obstacle = this.state.remaining.find(a => a.id === blocker);
    if (!group || !snake || !obstacle) return;
    group.style.pointerEvents = 'none';
    const dir = direction(snake);
    const points = snake.cells.map(toPoint);
    const travel = collisionTravel(snake, obstacle);
    const sampler = trailSampler(points, travel + 30);
    const head = points.at(-1);

    const impact = () => {
      onImpact();
      other?.classList.add('blocking');
      const contact = [head[0] + dir[0] * (travel + 12), head[1] + dir[1] * (travel + 12)];
      this.reactDots('wrong', contact, reducedMotion);
      if (!reducedMotion) {
        this.svg.parentElement?.animate?.([
          {transform: 'translate(0,0)'},
          {transform: `translate(${dir[0] * 2.5}px,${dir[1] * 2.5}px)`, offset: 0.2},
          {transform: `translate(${-dir[0] * 1.2}px,${-dir[1] * 1.2}px)`, offset: 0.5},
          {transform: 'translate(0,0)'}
        ], {duration: 280, easing: 'ease-out'});
      }
    };

    if (reducedMotion) {
      impact();
      await new Promise(r => setTimeout(r, 150));
      other?.classList.remove('blocking');
      group.style.pointerEvents = '';
      return;
    }

    const outward = Math.min(420, 190 + Math.sqrt(Math.max(0, travel)) * 11);
    const hold = 60;
    const returning = 380;
    const total = outward + hold + returning;
    const ease = t => t * t * (3 - 2 * t);
    let impacted = false;
    await new Promise(resolve => {
      let start;
      const frame = time => {
        start ??= time;
        const elapsed = time - start;
        let distance;
        if (elapsed < outward) distance = travel * ease(elapsed / outward);
        else {
          if (!impacted) { impacted = true; impact(); }
          distance = elapsed < outward + hold
            ? travel
            : travel * (1 - ease(Math.min(1, (elapsed - outward - hold) / returning)));
        }
        drawSnakeGeometry(group, sampler.sample(distance), dir);
        if (elapsed < total) requestAnimationFrame(frame);
        else {
          drawSnakeGeometry(group, points, dir);
          other?.classList.remove('blocking');
          group.style.pointerEvents = '';
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  }

  async escape(snake, reducedMotion = false) {
    const group = this.groups.get(snake.id);
    if (!group) return;
    if (this.highlightedIds.size > 1) this.clearHighlight(snake.id);
    else this.clearHighlight();
    group.setAttribute('tabindex', '-1');
    group.style.pointerEvents = 'none';
    const palette = SNAKE_PALETTE[snake.color % SNAKE_PALETTE.length] ?? SNAKE_PALETTE[0];
    if (reducedMotion) {
      this.reactEscapePath(snake, true);
      group.remove();
      this.groups.delete(snake.id);
      return;
    }
    group.classList.add('escaping');
    this.escapeLayer?.append(group);
    const points = snake.cells.map(toPoint);
    const dir = direction(snake);
    const {scale} = this.screenMetrics();
    const viewW = globalThis.innerWidth || 1200;
    const viewH = globalThis.innerHeight || 900;
    const offscreen = Math.max(viewW, viewH) / Math.max(0.1, scale) + 120;
    const extra = Math.max(Math.max(this.width, this.height) * 2.1 + 35, offscreen);
    const sampler = trailSampler(points, extra + (points.length - 1) * SNAKE_CELL_SPACING + 20);
    const length = sampler.length;
    const distance = length + extra;
    const duration = 560 + Math.min(180, length * 0.16);
    this.burst(points.at(-1), palette.fill, false);
    this.reactEscapePath(snake, false, duration, distance);
    await new Promise(resolve => {
      let start;
      const frame = time => {
        start ??= time;
        const t = Math.min(1, (time - start) / duration);
        const traveled = t * t * distance;
        drawSnakeGeometry(group, sampler.sample(traveled), dir);
        if (t < 1) requestAnimationFrame(frame);
        else {
          group.remove();
          this.groups.delete(snake.id);
          resolve();
        }
      };
      requestAnimationFrame(frame);
    });
  }
}
