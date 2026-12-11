import { gearStages, gearRadius } from './gear-engine.js';

const CLOCK_INK = '#261285';
const CLOCK_PAPER = '#fff9ed';
const CLOCK_MINT = '#79e9ab';
const clockTAU = 2 * Math.PI;
const svgNS = 'http://www.w3.org/2000/svg';

export const clockIcon = (name, cls = '') => '<svg class="' + cls + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';

const toothPaths = new Map();
function toothPath(teeth, radius) {
  const key = teeth + ':' + radius;
  if (toothPaths.has(key)) return toothPaths.get(key);
  const points = [];
  const shape = [[-.50, -.09], [-.32, -.09], [-.23, .045], [.23, .045], [.32, -.09]];
  for (let tooth = 0; tooth < teeth; tooth++) {
    for (const [offset, depth] of shape) {
      const angle = clockTAU * (tooth + offset) / teeth;
      const edge = radius * (1 + depth);
      points.push((Math.cos(angle) * edge).toFixed(2) + ',' + (Math.sin(angle) * edge).toFixed(2));
    }
  }
  const result = 'M' + points.join('L') + 'Z';
  toothPaths.set(key, result);
  return result;
}

function gearFace(stage, color = stage.color) {
  const { radius, teeth } = stage;
  const shape = toothPath(teeth, radius);
  const border = Math.max(1.15, radius * .068);
  return `<path d="${shape}" transform="translate(0 ${(radius * .115).toFixed(2)})" fill="#534180" stroke="${CLOCK_INK}" stroke-width="${border}"/>
    <path d="${shape}" fill="${color}" stroke="${CLOCK_INK}" stroke-width="${border}" stroke-linejoin="round"/>
    <circle r="${radius * .67}" fill="#fff9ed" fill-opacity=".17" stroke="#fff9ed" stroke-opacity=".6" stroke-width="${border * .72}"/>
    <path d="M${-radius * .57} ${-radius * .5} A${radius * .75} ${radius * .75} 0 0 1 ${radius * .47} ${-radius * .58}" fill="none" stroke="#fff9ed" stroke-width="${border}" stroke-linecap="round" opacity=".77"/>
    <circle r="${radius * .22}" fill="${CLOCK_PAPER}" stroke="${CLOCK_INK}" stroke-width="${border}"/>
    <circle r="${radius * .061}" fill="${CLOCK_INK}"/>`;
}

export function gearArt(type, color) {
  return gearStages(type).map((stage, plane) => {
    if (!plane) return gearFace(stage, color);
    return `<g transform="translate(0 -1)">${gearFace(stage, color || '#ffe161')}</g>`;
  }).join('');
}

export function trayArt(type) {
  return `<svg xmlns="${svgNS}" viewBox="-41 -40 82 84" aria-hidden="true">${gearArt(type)}</svg>`;
}

const caseShapes = {
  watch: 'M111 32H249Q313 32 313 99V326Q313 392 247 392H113Q47 392 47 326V99Q47 32 111 32Z',
  travel: 'M50 48H310Q334 48 334 72V348Q334 372 310 372H50Q26 372 26 348V72Q26 48 50 48Z',
  alarm: 'M180 48C267 48 337 111 337 212S269 377 180 377 23 313 23 212 93 48 180 48Z',
  pocket: 'M180 51C281 51 330 129 330 215S275 389 180 389 30 306 30 215 79 51 180 51Z',
  wall: 'M180 24C265 24 333 83 333 174V348Q333 393 288 393H72Q27 393 27 348V174C27 83 95 24 180 24Z',
  regulator: 'M102 42H258L321 111V330L296 370H223L201 411H159L137 370H64L39 330V111Z',
  orbit: 'M101 39H259L334 113V310L259 385H101L26 310V113Z',
  master: 'M80 36H233Q284 36 299 87L321 146H338V318Q338 354 294 368L214 394H81Q22 394 22 337V117Q22 58 80 36Z'
};
const bezelColors = { watch:'#ff6c92', travel:'#74e2a4', alarm:'#ffb66d', pocket:'#ffe06d',
  wall:'#80d5f3', regulator:'#a695f4', orbit:'#b29af7', master:'#ffd364' };

function projection(level) {
  const trayRadius = Math.max(12, ...level.tray.map(gearRadius));
  const bounds = level.shafts.reduce(({ left, top, right, bottom }, shaft, index) => {
    const output = level.outputs.find(output => output.shaft === index);
    const radius = (shaft.fixed ? gearRadius(shaft.fixed) : trayRadius) + (output?.pace ? 24 : output ? 10 : 4);
    return { left: Math.min(left, shaft.x - radius), top: Math.min(top, shaft.y - radius),
      right: Math.max(right, shaft.x + radius), bottom: Math.max(bottom, shaft.y + radius) };
  }, { left: Infinity, right: -Infinity, top: Infinity, bottom: -Infinity });
  const width = level.outside ? 336 : 254;
  const scale = Math.min(width / (bounds.right - bounds.left), 330 / (bounds.bottom - bounds.top), 2.15);
  return {
    x: 180 - scale * (bounds.left + bounds.right) / 2,
    y: 211 - scale * (bounds.top + bounds.bottom) / 2,
    scale
  };
}

function directionArt(direction, radius, good) {
  const r = radius + 6;
  const markColor = good ? '#178b67' : '#b52a69';
  const sign = direction === -1 ? -1 : 1;
  if (!direction) {
    return `<circle r="${r}" fill="none" stroke="${markColor}" stroke-width="1.8" stroke-dasharray="2.5 3.2"/>`;
  }
  return `<g transform="scale(${sign} 1)">
    <path d="M${-r * .71} ${-r * .71} A${r} ${r} 0 0 1 ${r * .88} ${-r * .47}" fill="none" stroke="${CLOCK_PAPER}" stroke-width="4.2" stroke-linecap="round"/>
    <path d="M${-r * .71} ${-r * .71} A${r} ${r} 0 0 1 ${r * .88} ${-r * .47}" fill="none" stroke="${markColor}" stroke-width="2.15" stroke-linecap="round"/>
    <path d="M${r * .87 - 4.5} ${-r * .47 - 2}l7 4-1.5 -8z" fill="${markColor}" stroke="${CLOCK_PAPER}" stroke-width=".75" stroke-linejoin="round"/>
  </g>`;
}

function caseHardware(skin, color) {
  if (skin === 'watch') return `<rect x="127" y="1" width="106" height="423" rx="16" fill="${color}" stroke="${CLOCK_INK}" stroke-width="4"/><rect x="304" y="184" width="23" height="50" rx="8" fill="${color}" stroke="${CLOCK_INK}" stroke-width="4"/>`;
  if (skin === 'alarm') return `<path d="M30 105Q2 70 43 34Q72 11 101 49ZM330 105q28-35-13-71q-29-23-58 15Z M92 356l-27 49m203-49 27 49" fill="${color}" stroke="${CLOCK_INK}" stroke-width="5" stroke-linejoin="round"/>`;
  if (skin === 'pocket') return `<circle cx="180" cy="26" r="21" fill="none" stroke="${CLOCK_INK}" stroke-width="5"/><rect x="156" y="40" width="48" height="22" rx="8" fill="${color}" stroke="${CLOCK_INK}" stroke-width="4"/>`;
  if (skin === 'travel') return `<path d="M42 344H318L345 394H15Z" fill="${color}" stroke="${CLOCK_INK}" stroke-width="4" stroke-linejoin="round"/>`;
  if (skin === 'regulator') return `<path d="M72 368h216v25q0 14-16 14H88q-16 0-16-14Z" fill="${color}" stroke="${CLOCK_INK}" stroke-width="3"/>`;
  return '';
}

function clockFrame(level, projection) {
  const drive = level.shafts.find(shaft => shaft.source);
  const top = Math.min(132, Math.max(48, projection.y + drive.y * projection.scale + 10));
  const outsideProfile = `M93 ${top}H267Q331 ${top} 331 ${top+52}V340Q331 409 269 409H91Q29 409 29 340V${top+52}Q29 ${top} 93 ${top}Z`;
  const profile = level.outside ? outsideProfile : caseShapes[level.skin] ?? caseShapes.watch;
  const color = bezelColors[level.skin] ?? bezelColors.watch;
  const pinY = level.outside ? top + 42 : 76;
  const ringY = level.outside ? (top + 409) / 2 : 212;
  const ringRadius = level.outside ? (409 - top) / 2 - 23 : 156;
  const pins = ['alarm','pocket','orbit'].includes(level.skin) ? [[180,pinY-7],[180,361]] : [[80,pinY],[280,pinY],[80,350],[280,350]];
  const pillars = pins.map(([x,y]) =>
    `<circle cx="${x}" cy="${y}" r="4" class="clock-case-pin"/><path d="M${x-1.6} ${y+1.6}l3.2-3.2" stroke="#a69780" stroke-width="1.25" stroke-linecap="round"/>`).join('');
  const hardware = caseHardware(level.skin,color);
  const face = `<g class="clock-bezel">${hardware}
    <path d="${profile}" fill="${color}" stroke="${CLOCK_INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="${profile}" transform="translate(180 ${ringY}) scale(.91) translate(-180 ${-ringY})" fill="#fff9ee" stroke="${CLOCK_INK}" stroke-width="2.8" stroke-linejoin="round"/>
    ${dialFace(ringY)}
  </g>`;
  return {
    plate: `${hardware}<path class="clock-case-edge" transform="translate(0 7)" d="${profile}"/>
      <path class="clock-case" d="${profile}"/>
      <ellipse class="clock-plate-line" cx="180" cy="${ringY}" rx="127" ry="${ringRadius}"/>${pillars}`,
    face
  };
}

function smallHand(radius, good) {
  return `<path data-clock-hand d="M0 2.5V${-radius * .51}" stroke="${good ? '#1a7c62' : CLOCK_INK}" stroke-width="${Math.max(1.55,radius*.105)}" stroke-linecap="round"/>`;
}

function drawClockBelts(level, motion, placement) {
  return (level.belts ?? []).map(([a, b, crossed]) => {
    const from = level.shafts[a], to = level.shafts[b];
    const line = Math.hypot(to.x - from.x, to.y - from.y);
    const nx = (from.y - to.y) / line, ny = (to.x - from.x) / line;
    const start = gearRadius(from.fixed ?? level.tray[placement[a]]) * .72 || 12;
    const end = gearRadius(to.fixed ?? level.tray[placement[b]]) * .72 || 12;
    const belt = [-1, 1].map(side => {
      const far = crossed ? -side : side;
      return `M${from.x + nx*start*side} ${from.y + ny*start*side}L${to.x + nx*end*far} ${to.y + ny*end*far}`;
    }).join('');
    const powered = motion[a]?.powered && motion[b]?.powered;
    return `<g role="img" aria-label="${crossed ? 'Crossed belt reverses direction' : 'Straight belt keeps the same direction'}" pointer-events="none">
      <path d="${belt}" fill="none" stroke="#fff9ed" stroke-width="6"/>
      <path class="${powered ? 'clock-belt-moving' : ''}" d="${belt}" fill="none" stroke="${crossed ? '#a0398a' : powered ? '#258e71' : '#6655a1'}" stroke-width="3.1" stroke-dasharray="5 2"/>
    </g>`;
  }).join('');
}

function dialFace(y) {
  return `<g transform="translate(180 ${y})">
    <path d="M0 7V-62" transform="rotate(54)" fill="none" stroke="${CLOCK_INK}" stroke-width="9" stroke-linecap="round"/>
    <path data-dial-minute d="M0 10V-93" transform="rotate(-34)" fill="none" stroke="${CLOCK_INK}" stroke-width="6.2" stroke-linecap="round"/>
    <path data-dial-second d="M0 21V-108" transform="rotate(110)" fill="none" stroke="#eb477f" stroke-width="2.6" stroke-linecap="round"/>
    <circle r="9" fill="#ffcd59" stroke="${CLOCK_INK}" stroke-width="3"/>
  </g>`;
}

export class ClockArt {
  constructor(svg, level, interactive = true) {
    this.svg = svg;
    this.level = level;
    this.interactive = interactive;
    this.projection = projection(level);
    this.angles = level.shafts.map(() => 0);
    this.dialElapsed = 0;
  }

  render(placement, result, selected = null, seated = -1) {
    const { level, projection } = this;
    const frame = clockFrame(level, projection);
    const gears = [];
    const sockets = [];
    const marks = [];
    this.selected = selected;
    level.shafts.forEach((shaft, i) => {
      const item = placement[i];
      const type = shaft.fixed || level.tray[item];
      const radius = type ? gearRadius(type) : 12;
      const xy = `translate(${shaft.x} ${shaft.y})`;
      const objective = level.outputs.find(output => output.shaft === i);
      if (type) {
        const color = shaft.stop ? '#f67b91' : shaft.source ? CLOCK_MINT : objective ? '#ffe06d' : undefined;
        gears.push(`<g transform="${xy}"><g class="${i === seated ? 'clock-impact' : ''}">
          <g data-rotor="${i}">${gearArt(type, color)}</g>
        </g></g>`);
      }
      if (!shaft.fixed && this.interactive) {
        const label = type ? type.replace('/', ' / ') + ' gear on shaft ' + (i+1) :
          (shaft.optional ? 'Optional shaft ' : 'Empty shaft ') + (i+1);
        const chosen = item != null && item === selected;
        sockets.push(`<g class="clock-socket${shaft.optional ? ' optional' : ''}${chosen ? ' can-seat' : ''}"
          data-peg="${i}" transform="${xy}" tabindex="0" role="button" aria-label="${label}">
          <circle class="shaft-hit" r="${Math.max(radius, 15)}" fill="transparent"/>
          ${type ? '' : '<circle class="shaft-ring" r="10"/><circle class="shaft-pivot" r="4"/>'}
          ${shaft.plane && !type ? '<circle r="13.5" fill="none" stroke="#3c9caa" stroke-width="1.15"/>' : ''}
        </g>`);
      }
      if (shaft.source) marks.push(`<g transform="${xy}" pointer-events="none">
        <circle r="8.2" fill="${CLOCK_PAPER}" stroke="${CLOCK_INK}" stroke-width="1.5"/>
        <path d="m1-5-4.5 6H0l-.9 4.6L4-.5H.8Z" fill="${CLOCK_INK}"/>
      </g>`);
      if (shaft.stop) marks.push(`<g transform="${xy}" pointer-events="none" role="img" aria-label="Keep this red gear still">
        <circle r="8" fill="${result.motion[i]?.powered ? '#a51f52' : '#d43a63'}" stroke="${CLOCK_INK}" stroke-width="1.35"/>
        <rect x="-3" y="-3" width="6" height="6" rx="1" fill="white"/>
      </g>`);
      if (shaft.clutch) {
        const turning = result.motion[i];
        const good = turning?.powered && turning.direction === shaft.clutch;
        const direction = shaft.clutch === 1 ? 'clockwise' : 'counterclockwise';
        marks.push(`<g transform="${xy}" pointer-events="none" role="img" aria-label="One-way clutch turns ${direction} only">${directionArt(shaft.clutch, radius, good)}
          <path d="M-7-7H7V7H-7Z" fill="#fff9ed" stroke="#261285" stroke-width="1.35"/>
          <path d="M-4 3H3L1-4Z" fill="#69369b"/>
        </g>`);
      }
      if (objective) {
        const output = result.outputs.find(entry => entry.shaft === i);
        const good = output?.powered && output.matches && !['jam','collision','clutch'].includes(result.reason);
        const pace = objective.pace ? `<text y="${radius + 17}" text-anchor="middle" fill="${good ? '#178b67' : '#51268b'}" font-size="9" font-weight="800">${objective.pace.toUpperCase()}</text>` : '';
        marks.push(`<g transform="${xy}" pointer-events="none" role="img" aria-label="${objective.pace ? objective.pace + ' clock hand' : 'Clock output'}">${directionArt(objective.direction, radius, good)}
          <circle r="7.5" fill="${good ? CLOCK_MINT : CLOCK_PAPER}" stroke="${CLOCK_INK}" stroke-width="1.25"/>
          ${smallHand(radius, good)}
          ${pace}
        </g>`);
      }
    });
    this.svg.innerHTML = `<g class="clock-world">${frame.plate}
      <g class="clock-internals" data-gears transform="translate(${projection.x} ${projection.y}) scale(${projection.scale})">
        ${drawClockBelts(level, result.motion, placement)}${gears.join('')}${marks.join('')}${sockets.join('')}<g data-ghost class="clock-ghost" visibility="hidden"></g>
      </g>
      ${frame.face}
    </g>`;
    this.group = this.svg.querySelector('[data-gears]');
    this.ghost = this.svg.querySelector('[data-ghost]');
    this.rotors = this.svg.querySelectorAll('[data-rotor]');
    this.hands = this.svg.querySelectorAll('[data-clock-hand]');
    this.minute = this.svg.querySelector('[data-dial-minute]');
    this.second = this.svg.querySelector('[data-dial-second]');
    this.peek = result;
    this.maxSpeed = Math.max(1, ...result.motion.filter(state => state?.powered).map(state => state.speed));
    this.spin(0, 0, false);
  }

  atClient(x, y) {
    const matrix = this.group?.getScreenCTM();
    return matrix ? new DOMPoint(x, y).matrixTransform(matrix.inverse()) : null;
  }

  nearest(x, y, type) {
    const point = this.atClient(x, y);
    if (!point) return null;
    const range = Math.max(23, Math.min(37, gearRadius(type) + 5));
    let best = range;
    let closest = null;
    this.level.shafts.forEach((shaft, index) => {
      if (shaft.fixed) return;
      const distance = Math.hypot(point.x - shaft.x, point.y - shaft.y);
      if (distance < best) { best = distance; closest = index; }
    });
    return closest;
  }

  preview(x, y, type, index, problem) {
    const point = this.atClient(x, y);
    if (!point) return;
    const shaft = index === null ? point : this.level.shafts[index];
    if (this.ghostType !== type || !this.ghost.firstElementChild) {
      this.ghost.innerHTML = gearArt(type);
      this.ghostType = type;
    }
    this.svg.querySelectorAll('.clock-socket.can-seat, .clock-socket.cannot-seat').forEach(node => node.classList.remove('can-seat', 'cannot-seat'));
    if (index !== null) this.svg.querySelector('[data-peg="' + index + '"]').classList.add(problem ? 'cannot-seat' : 'can-seat');
    this.ghost.classList.toggle('invalid', Boolean(problem));
    this.ghost.setAttribute('transform', `translate(${shaft.x} ${shaft.y})`);
    this.ghost.setAttribute('visibility', 'visible');
  }

  clearPreview() {
    this.svg.querySelectorAll('.clock-socket.can-seat, .clock-socket.cannot-seat').forEach(node => node.classList.remove('can-seat', 'cannot-seat'));
    this.ghost?.setAttribute('visibility', 'hidden');
  }

  spin(dt, intensity, reveal) {
    const jammed = ['jam','collision','clutch'].includes(this.peek.reason);
    this.rotors.forEach(node => {
      const index = Number(node.dataset.rotor);
      const motion = this.peek.motion[index];
      if (!jammed && motion?.powered) this.angles[index] += dt * 52 * intensity * motion.direction * motion.speed / this.maxSpeed;
      node.setAttribute('transform', `rotate(${this.angles[index]})`);
    });
    this.hands.forEach((hand, i) => {
      const shaft = this.level.outputs[i].shaft;
      hand.setAttribute('transform', `rotate(${this.angles[shaft]})`);
    });
    if (reveal) {
      this.dialElapsed += dt;
      const direction = this.peek.motion[this.level.outputs[0].shaft]?.direction || 1;
      this.minute.setAttribute('transform', `rotate(${-34 + this.dialElapsed * 9 * direction})`);
      this.second.setAttribute('transform', `rotate(${110 + Math.floor(this.dialElapsed * 5) * 6 * direction})`);
    }
  }
}
