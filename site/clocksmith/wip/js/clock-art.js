import { FAST_PACE_MIN, gearStages, gearRadius, pulleyStage } from './gear-engine.js';

const CLOCK_INK = '#261285';
const CLOCK_PAPER = '#fff9ed';
const CLOCK_MINT = '#79e9ab';
const clockTAU = 2 * Math.PI;
const svgNS = 'http://www.w3.org/2000/svg';

export const clockIcon = (name, cls = '') => '<svg class="' + cls + '" aria-hidden="true"><use href="#i-' + name + '"/></svg>';

const toothPaths = new Map();
function toothPath(teeth, radius, inward = false) {
  const key = teeth + ':' + radius + ':' + inward;
  if (toothPaths.has(key)) return toothPaths.get(key);
  const points = [];
  const shape = [[-.50, -.09], [-.32, -.09], [-.23, .045], [.23, .045], [.32, -.09]];
  for (let tooth = 0; tooth < teeth; tooth++) {
    for (const [offset, depth] of shape) {
      const angle = clockTAU * (tooth + offset) / teeth;
      const edge = radius * (1 + depth * (inward ? -.55 : 1));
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

function ringFace({radius, teeth, color}) {
  const edge = radius + 7;
  const shape = `M0 -${edge} A${edge} ${edge} 0 1 1 0 ${edge} A${edge} ${edge} 0 1 1 0 -${edge}Z` +
    toothPath(teeth, radius, true);
  return `<path d="${shape}" transform="translate(0 2)" fill="#534180" fill-rule="evenodd" stroke="${CLOCK_INK}" stroke-width="1.6"/>
    <path d="${shape}" fill="${color}" fill-rule="evenodd" stroke="${CLOCK_INK}" stroke-width="1.6" stroke-linejoin="round"/>
    <circle r="${radius + 5}" fill="none" stroke="${CLOCK_PAPER}" stroke-width="1.2" opacity=".78"/>`;
}

export function gearArt(type, color) {
  return gearStages(type).map((stage, i) => gearFace(stage, i === 0 ? color : undefined)).join('');
}

export function trayArt(type) {
  return `<svg xmlns="${svgNS}" viewBox="-44 -51 88 96" aria-hidden="true">${gearArt(type)}</svg>`;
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

const caseCenter = [180, 212];
const caseScale = [1.045, 1.025];
const caseStretch = `translate(${caseCenter.join(' ')}) scale(${caseScale.join(' ')}) translate(-180 -212)`;
const caseSampleAngles = Array.from({ length: 32 }, (_, i) => {
  const angle = i * clockTAU / 32;
  return [Math.cos(angle), Math.sin(angle)];
});
const casePaths = new Map();
let caseGeometryContext;

export function clockGearEnvelopes(level) {
  const trayRadius = Math.max(12, ...level.tray.map(gearRadius));
  return level.shafts.map((shaft, index) => {
    const output = level.outputs.find(output => output.shaft === index);
    const radius = shaft.fixed ? gearRadius(shaft.fixed) : trayRadius;
    // Include the teeth, the offset underneath the gear, and nearby objective marks.
    const detail = output?.pace || level.outputs.some(target => target.syncWith === index) ? 24 : shaft.clutch ? 14 : output ? 11 : 0;
    return { x: shaft.x, y: shaft.y, radius: Math.max(radius * 1.22 + 1, radius + detail) };
  });
}

export function clockCaseLayout(level) {
  const profile = caseShapes[level.skin] ?? caseShapes.watch;
  if (!casePaths.has(profile)) casePaths.set(profile, new Path2D(profile));
  const path = casePaths.get(profile);
  caseGeometryContext ??= document.createElement('canvas').getContext('2d');
  const envelopes = clockGearEnvelopes(level);
  const left = Math.min(...envelopes.map(gear => gear.x - gear.radius));
  const right = Math.max(...envelopes.map(gear => gear.x + gear.radius));
  const top = Math.min(...envelopes.map(gear => gear.y - gear.radius));
  const bottom = Math.max(...envelopes.map(gear => gear.y + gear.radius));
  const centerX = (left + right) / 2;
  const centerY = (top + bottom) / 2;
  const [cx, cy] = caseCenter;
  const [sx, sy] = caseScale;
  const maxScale = Math.min(332 / (right - left), 368 / (bottom - top), 2.15);
  const fits = scale => envelopes.every(gear => caseSampleAngles.every(([dx, dy]) => {
    const rim = gear.radius * scale + 4;
    const x = cx + ((gear.x - centerX) * scale + dx * rim) / sx;
    const y = cy + ((gear.y - centerY) * scale + dy * rim) / sy;
    return caseGeometryContext.isPointInPath(path, x, y);
  }));
  let scale = maxScale;
  if (!fits(scale)) {
    let low = 0, high = maxScale;
    for (let i = 0; i < 12; i++) {
      const probe = (low + high) / 2;
      if (fits(probe)) low = probe;
      else high = probe;
    }
    scale = low;
  }
  return {
    profile, x: cx - scale * centerX, y: cy - scale * centerY, scale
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

function clockFrame(level, profile) {
  const color = bezelColors[level.skin] ?? bezelColors.watch;
  const ringY = caseCenter[1];
  const pins = ['alarm','pocket','orbit','regulator'].includes(level.skin) ? [[180,69],[180,353]] : [[90,88],[265,88],[90,340],[265,340]];
  const pillars = pins.map(([x,y]) =>
    `<circle cx="${x}" cy="${y}" r="4" class="clock-case-pin"/><path d="M${x-1.6} ${y+1.6}l3.2-3.2" stroke="#a69780" stroke-width="1.25" stroke-linecap="round"/>`).join('');
  const hardware = caseHardware(level.skin,color);
  const face = `<g class="clock-bezel">${hardware}<g transform="${caseStretch}">
    <path d="${profile}" fill="${color}" stroke="${CLOCK_INK}" stroke-width="5" stroke-linejoin="round"/>
    <path d="${profile}" transform="translate(180 ${ringY}) scale(.91) translate(-180 ${-ringY})" fill="#fff9ee" stroke="${CLOCK_INK}" stroke-width="2.8" stroke-linejoin="round"/>
    </g>${dialFace(ringY)}
  </g>`;
  return {
    plate: `${hardware}<g transform="${caseStretch}"><path class="clock-case-edge" transform="translate(0 7)" d="${profile}"/>
      <path class="clock-case" d="${profile}"/>
      </g><ellipse class="clock-plate-line" cx="180" cy="${ringY}" rx="115" ry="140"/>${pillars}`,
    face
  };
}

function smallHand(shaft, radius, good) {
  return `<path data-clock-hand="${shaft}" d="M0 2.5V${-radius * .51}" stroke="${good ? '#1a7c62' : CLOCK_INK}" stroke-width="${Math.max(1.55,radius*.105)}" stroke-linecap="round"/>`;
}

function outputPaceLabel(level, output) {
  if (output.pace === 'match') return 'MATCH SPEED';
  if (output.pace) return output.pace.toUpperCase();
  return level.outputs.some(target => target.syncWith === output.shaft) ? 'PARTNER' : '';
}

export function clockSpeedPair(level) {
  const match = level.outputs.find(target => target.pace === 'match');
  const reference = match && level.outputs.find(target => target.shaft === match.syncWith);
  if (!reference) return [];
  const pair = [match, reference];
  const first = level.shafts[match.shaft], second = level.shafts[reference.shaft];
  if (Math.abs(first.x - second.x) > Math.abs(first.y - second.y)) {
    pair.sort((a, b) => level.shafts[a.shaft].x - level.shafts[b.shaft].x);
    return [{...pair[0], name:'Left hand'}, {...pair[1], name:'Right hand'}];
  }
  pair.sort((a, b) => level.shafts[a.shaft].y - level.shafts[b.shaft].y);
  const lower = level.shafts[pair[1].shaft];
  const otherHands = level.outputs.filter(target => target.shaft !== pair[1].shaft).map(target => level.shafts[target.shaft]);
  const lowerName = otherHands.every(hand => lower.x - hand.x > 18) ? 'Right hand' :
    otherHands.every(hand => hand.x - lower.x > 18) ? 'Left hand' : 'Lower hand';
  return [{...pair[0], name:'Top hand'}, {...pair[1], name:lowerName}];
}

const clockMotionBlocked = result => ['jam', 'collision', 'clutch'].includes(result.reason);

export function clockSpeedComparison(pair, result) {
  if (!pair.length) return null;
  const moving = !clockMotionBlocked(result);
  const readings = pair.map(target => {
    const motion = result.motion[target.shaft];
    return { ...target, speed: moving && motion?.powered ? motion.speed : 0 };
  });
  const scale = Math.max(3, Math.ceil(Math.max(...readings.map(reading => reading.speed))));
  return {
    readings,
    scale,
    matched: readings.every(hand => hand.speed > 0 && result.outputs.find(output => output.shaft === hand.shaft)?.paceMatches)
  };
}

export function clockPaceWarning(level, result) {
  if (result?.reason !== 'pace') return '';
  const output = level.outputs[result.outputs.findIndex(target => !target.paceMatches)];
  const label = outputPaceLabel(level, output);
  if (output.pace !== 'match') return `The ${label} hand needs to spin ${output.pace === 'fast' ? 'faster' : 'slower'}.`;
  const partnerMotion = result.motion[output.syncWith];
  if (!partnerMotion?.powered) return 'Power both hands to compare their speeds.';
  const difference = result.motion[output.shaft].speed < partnerMotion.speed ? 'slower' : 'faster';
  const pair = clockSpeedPair(level);
  const hand = pair.find(target => target.shaft === output.shaft);
  const partner = pair.find(target => target.shaft === output.syncWith);
  if (hand && partner) return `The ${hand.name.toLowerCase()} spins ${difference} than the ${partner.name.toLowerCase()}.`;
  const reference = level.outputs.find(target => target.shaft === output.syncWith);
  return `${label} spins ${difference} than ${reference ? outputPaceLabel(level, reference) : 'its partner'}.`;
}

function drawClockBelts(level, result, placement) {
  const belts = [[], []];
  for (const [a, b, crossed, rims] of level.belts ?? []) {
    const from = level.shafts[a], to = level.shafts[b];
    const line = Math.hypot(to.x - from.x, to.y - from.y);
    const nx = (from.y - to.y) / line, ny = (to.x - from.x) / line;
    const first = pulleyStage(from.fixed ?? level.tray[placement[a]], rims?.[0]);
    const second = pulleyStage(to.fixed ?? level.tray[placement[b]], rims?.[1]);
    const start = first?.radius * .72 || 12;
    const end = second?.radius * .72 || 12;
    const belt = [-1, 1].map(side => {
      const far = crossed ? -side : side;
      return `M${from.x + nx*start*side} ${from.y + ny*start*side}L${to.x + nx*end*far} ${to.y + ny*end*far}`;
    }).join('');
    const powered = first && second && !clockMotionBlocked(result) && result.motion[a]?.powered && result.motion[b]?.powered;
    const color = powered ? (crossed ? '#913c88' : '#258e71') : '#afa3bf';
    belts[Number(Boolean(rims?.includes(1)))].push(`<g role="img" aria-label="${crossed ? 'Crossed belt reverses direction' : 'Straight belt keeps the same direction'}" pointer-events="none">
      <path d="${belt}" fill="none" stroke="#fff9ed" stroke-width="${powered ? 6 : 4}"/>
      <path class="${powered ? 'clock-belt-moving' : ''}" d="${belt}" fill="none" stroke="${color}" stroke-width="${powered ? 3.1 : 2.1}" stroke-dasharray="5 2"/>
    </g>`);
  }
  return belts.map(group => group.join(''));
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
    this.projection = clockCaseLayout(level);
    this.speedPair = clockSpeedPair(level);
    this.angles = level.shafts.map(() => 0);
    this.dialElapsed = 0;
  }

  render(placement, result, selected = null, seated = -1) {
    const { level, projection } = this;
    const frame = clockFrame(level, projection.profile);
    const bases = [];
    const singles = [];
    const tops = [];
    const shaftMarkers = [];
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
        const color = shaft.fixed
          ? shaft.stop ? '#f67b91' : shaft.source ? CLOCK_MINT : objective ? '#ffe06d' : undefined
          : undefined;
        const stages = gearStages(type);
        stages.forEach((stage, rim) => {
          const group = rim ? tops : stages.length === 1 && !stage.ring ? singles : bases;
          group.push(`<g transform="${xy}"><g class="${i === seated ? 'clock-impact' : ''}">
            <g data-rotor="${i}">${stage.ring ? ringFace(stage) : gearFace(stage, rim ? undefined : color)}</g>
          </g></g>`);
        });
      }
      if (!shaft.fixed && this.interactive) {
        const label = (type ? type.replaceAll('/', ' / ') + ' gear on shaft ' : shaft.optional ? 'Optional shaft ' : 'Empty shaft ') + (i+1);
        const chosen = item != null && item === selected;
        if (!type) shaftMarkers.push(`<g class="clock-shaft${shaft.optional ? ' optional' : ''}" transform="${xy}">
          <circle class="shaft-ring" r="10"/><circle class="shaft-pivot" r="4"/>
        </g>`);
        sockets.push(`<g class="clock-socket${chosen ? ' can-seat' : ''}"
          data-peg="${i}" transform="${xy}" tabindex="0" role="button" aria-label="${label}">
          <circle class="shaft-hit" r="${Math.max(radius, 15)}" fill="transparent"/>
        </g>`);
      }
      if (shaft.source) marks.push(`<g transform="${xy}${type === 'R' ? ` translate(0 ${-radius - 3})` : ''}" pointer-events="none"
        role="img" aria-label="${type === 'R' ? 'Ring gear drive' : 'Drive gear'}">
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
        const badgeX = objective ? radius + 3 : 0;
        marks.push(`<g transform="${xy}" pointer-events="none" role="img" aria-label="One-way clutch turns ${direction} only">
          ${objective ? '' : directionArt(shaft.clutch, radius, good)}
          <g transform="translate(${badgeX} 0)">
            <circle r="8.6" fill="${good ? '#178b67' : '#613892'}" stroke="${CLOCK_PAPER}" stroke-width="1.5"/>
            <path d="M3.8 1A4.5 4.5 0 1 1 3.5-3M.5-3 4.3-2.6 4.2-6.3" fill="none"
              stroke="${CLOCK_PAPER}" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round" transform="scale(${shaft.clutch} 1)"/>
          </g>
        </g>`);
      }
      if (objective) {
        const output = result.outputs.find(entry => entry.shaft === i);
        const turning = output?.powered && !clockMotionBlocked(result);
        const directionGood = turning && output.directionMatches;
        const good = directionGood && output.paceMatches;
        const linked = this.speedPair.find(target => target.shaft === i);
        const paceLabel = outputPaceLabel(level, objective);
        const paceColor = turning ? (output.paceMatches ? '#178b67' : '#9c1b4d') : '#51268b';
        const pace = linked ? `<g data-speed-linked transform="translate(0 ${radius + 14})" color="#51268b">
            <rect x="-10" y="-8" width="20" height="16" rx="7" fill="#f7edff" stroke="currentColor" stroke-width="1.35"/>
            <use href="#i-speed-link" x="-9" y="-9" width="18" height="18"/>
          </g>` : paceLabel ? `<g transform="translate(0 ${radius + 14})" color="${paceColor}">
            <rect x="-23" y="-7" width="46" height="14" rx="6" fill="${good ? '#e1f7eb' : CLOCK_PAPER}" stroke="currentColor" stroke-width="1.1"/>
            <text x="${good ? -5 : 0}" y="3" text-anchor="middle" fill="currentColor" font-size="8.5" font-weight="800">${paceLabel}</text>
            ${good ? '<use href="#i-speed-check" x="7" y="-5" width="10" height="10"/>' : ''}
          </g>` : '';
        const label = linked ? linked.name + ', match speed' : paceLabel || 'Clock output';
        marks.push(`<g transform="${xy}" pointer-events="none" role="img" aria-label="${label}">${directionArt(objective.direction, radius, directionGood)}
          <circle r="7.5" fill="${good ? CLOCK_MINT : CLOCK_PAPER}" stroke="${CLOCK_INK}" stroke-width="1.25"/>
          ${smallHand(i, radius, good)}
          ${pace}
        </g>`);
      }
    });
    const [outerBelts, innerBelts] = drawClockBelts(level, result, placement);
    this.svg.innerHTML = `<g class="clock-world">${frame.plate}
      <g class="clock-internals" data-gears transform="translate(${projection.x} ${projection.y}) scale(${projection.scale})">
        <g aria-hidden="true" pointer-events="none">${shaftMarkers.join('')}</g>
        ${outerBelts}${bases.join('')}${innerBelts}${singles.join('')}${tops.join('')}${marks.join('')}${sockets.join('')}<g data-ghost class="clock-ghost" visibility="hidden"></g>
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
    this.spin(0, 0);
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

  spin(dt, intensity) {
    const jammed = ['jam','collision','clutch'].includes(this.peek.reason);
    this.peek.motion.forEach((motion, index) => {
      if (!jammed && motion?.powered) this.angles[index] += dt * 52 * intensity * motion.direction * motion.speed / this.maxSpeed;
    });
    this.rotors.forEach(node => node.setAttribute('transform', `rotate(${this.angles[Number(node.dataset.rotor)]})`));
    this.hands.forEach(hand => {
      const shaft = Number(hand.dataset.clockHand);
      hand.setAttribute('transform', `rotate(${this.angles[shaft]})`);
    });
  }

  tickDial(dt) {
    this.dialElapsed += dt;
    this.minute.setAttribute('transform', `rotate(${-34 + this.dialElapsed * .35})`);
    this.second.setAttribute('transform', `rotate(${110 + Math.floor(this.dialElapsed * 2) * 6})`);
  }
}
