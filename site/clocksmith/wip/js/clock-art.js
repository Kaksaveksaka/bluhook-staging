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
  watch: 'M131 20H229Q328 20 328 114V316Q328 409 237 409H123Q32 409 32 316V114Q32 20 131 20Z',
  travel: 'M62 34H298Q330 34 330 65V355Q330 385 298 385H62Q30 385 30 355V65Q30 34 62 34Z',
  alarm: 'M91 24H269Q333 24 333 89V345Q333 403 274 403H86Q27 403 27 345V89Q27 24 91 24Z',
  pocket: 'M112 23H248Q328 23 328 105V326Q328 406 249 406H111Q32 406 32 326V105Q32 23 112 23Z',
  wall: 'M105 18H255Q336 18 336 104V334Q336 410 255 410H105Q24 410 24 334V104Q24 18 105 18Z',
  regulator: 'M104 16H264Q330 16 330 103V355Q330 391 292 407L70 409Q29 397 29 349V100Q29 16 104 16Z',
  orbit: 'M111 17H256Q335 17 335 96V325Q335 409 254 409H108Q24 409 24 330V96Q24 28 111 17Z',
  master: 'M96 19H236Q324 19 331 98L340 347Q341 410 263 410H101Q20 410 20 340V116Q20 78 60 57Z'
};
const bezelColors = { watch:'#ff6c92', travel:'#74e2a4', alarm:'#ffb66d', pocket:'#ffe06d',
  wall:'#80d5f3', regulator:'#a695f4', orbit:'#b29af7', master:'#ffd364' };

function projection(level) {
  const trayRadius = Math.max(12, ...level.tray.map(gearRadius));
  const bounds = level.shafts.reduce(({ left, top, right, bottom }, shaft, index) => {
    const isOutput = level.outputs.some(output => output.shaft === index);
    const radius = (shaft.fixed ? gearRadius(shaft.fixed) : trayRadius) + (isOutput ? 10 : 4);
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
  if (skin === 'watch') return `<path d="M125 8V-17Q125-27 135-27H225Q235-27 235-17V8M125 405v29q0 10 10 10h90q10 0 10-10v-29" fill="${color}" stroke="${CLOCK_INK}" stroke-width="4"/>`;
  if (skin === 'alarm') return `<path d="M34 77Q1 40 39 16Q66-3 96 31ZM326 77q33-37-5-61q-27-19-57 15Z M74 389l-15 22m227-22 15 22" fill="${color}" stroke="${CLOCK_INK}" stroke-width="5" stroke-linejoin="round"/>`;
  if (skin === 'pocket') return `<rect x="161" y="1" width="38" height="26" rx="8" fill="${color}" stroke="${CLOCK_INK}" stroke-width="4"/><path d="M174 12h12" stroke="${CLOCK_INK}" stroke-width="2.5" stroke-linecap="round"/>`;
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
  const pillars = [[54,pinY],[306,pinY],[54,350],[306,350]].map(([x,y]) =>
    `<circle cx="${x}" cy="${y}" r="4" class="clock-case-pin"/><path d="M${x-1.6} ${y+1.6}l3.2-3.2" stroke="#a69780" stroke-width="1.25" stroke-linecap="round"/>`).join('');
  const face = `<g class="clock-bezel">${caseHardware(level.skin,color)}
    <path d="${profile}" fill="none" stroke="${CLOCK_INK}" stroke-width="13"/>
    <path d="${profile}" fill="none" stroke="${color}" stroke-width="8"/>
    <ellipse cx="180" cy="${level.outside ? 263 : 211}" rx="144" ry="${level.outside ? 129 : 174}" fill="none" stroke="#fff9ee" stroke-width="1.9" opacity=".92"/>
  </g>`;
  return {
    plate: `<path class="clock-case-edge" transform="translate(0 7)" d="${profile}"/>
      <path class="clock-case" d="${profile}"/>
      <ellipse class="clock-plate-line" cx="180" cy="${ringY}" rx="127" ry="${ringRadius}"/>${pillars}`,
    face
  };
}

function smallHand(radius, good) {
  return `<path data-clock-hand d="M0 2.5V${-radius * .51}" stroke="${good ? '#1a7c62' : CLOCK_INK}" stroke-width="${Math.max(1.55,radius*.105)}" stroke-linecap="round"/>`;
}

function dialFace() {
  const marks = Array.from({ length: 12 }, (_, i) => `<path transform="rotate(${i*30})" d="M0 -53v${i%3 === 0 ? 8 : 4}" stroke="${CLOCK_INK}" stroke-width="${i%3 === 0 ? 2.1 : 1.25}" stroke-linecap="round"/>`).join('');
  return `<g transform="translate(180 202)">
    <circle r="64" fill="#fffaf0" fill-opacity=".92" stroke="${CLOCK_INK}" stroke-width="3.4"/>
    <circle r="58" fill="none" stroke="#e3cfb3" stroke-width="1"/>
    ${marks}
    <path d="M0 4v-29" transform="rotate(54)" fill="none" stroke="${CLOCK_INK}" stroke-width="4" stroke-linecap="round"/>
    <path data-dial-minute d="M0 5v-39" transform="rotate(-34)" fill="none" stroke="${CLOCK_INK}" stroke-width="3" stroke-linecap="round"/>
    <path data-dial-second d="M0 10v-45" transform="rotate(110)" fill="none" stroke="#eb477f" stroke-width="1.7" stroke-linecap="round"/>
    <circle r="5" fill="#ffcd59" stroke="${CLOCK_INK}" stroke-width="2"/>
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
        const color = shaft.source ? CLOCK_MINT : objective ? '#ffe06d' : undefined;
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
        </g>`);
      }
      if (shaft.source) marks.push(`<g transform="${xy}" pointer-events="none">
        <circle r="8.2" fill="${CLOCK_PAPER}" stroke="${CLOCK_INK}" stroke-width="1.5"/>
        <path d="m1-5-4.5 6H0l-.9 4.6L4-.5H.8Z" fill="${CLOCK_INK}"/>
      </g>`);
      if (objective) {
        const output = result.outputs.find(entry => entry.shaft === i);
        const good = output?.powered && output.matches && !['jam','collision'].includes(result.reason);
        marks.push(`<g transform="${xy}" pointer-events="none">${directionArt(objective.direction, radius, good)}
          <circle r="7.5" fill="${good ? CLOCK_MINT : CLOCK_PAPER}" stroke="${CLOCK_INK}" stroke-width="1.25"/>
          ${smallHand(radius, good)}
        </g>`);
      }
    });
    this.svg.innerHTML = `<g class="clock-world">${frame.plate}
      <g data-gears transform="translate(${projection.x} ${projection.y}) scale(${projection.scale})">
        ${gears.join('')}${marks.join('')}${sockets.join('')}<g data-ghost class="clock-ghost" visibility="hidden"></g>
      </g>
      ${frame.face}
      <g class="clock-bezel">${dialFace()}</g>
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
    const jammed = ['jam','collision'].includes(this.peek.reason);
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
