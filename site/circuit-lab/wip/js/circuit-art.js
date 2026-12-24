import { getTileSpec, rotateDir } from './circuit-engine.js';

const CELL = 72;
const PAD = 20;

function portPoint(cx, cy, dir, radius = CELL / 2) {
  if (dir === 0) return [cx, cy - radius];
  if (dir === 1) return [cx + radius, cy];
  if (dir === 2) return [cx, cy + radius];
  return [cx - radius, cy];
}

function wireColor(sim, level, r, c, port) {
  if (sim.shortCircuit) return 'var(--circuit-danger)';
  if (level.mode === 'logic') {
    if (!sim.driven[r][c][port]) return 'var(--circuit-trace-off)';
    return sim.logicVal[r][c][port] === 1 ? 'var(--circuit-high)' : 'var(--circuit-low)';
  }
  const v = sim.voltage[r][c][port];
  if (v <= 0) return 'var(--circuit-trace-off)';
  if (v > 5) return 'var(--circuit-hot)';
  return 'var(--circuit-live)';
}

function isEnergized(sim, level, r, c, port) {
  if (sim.shortCircuit) return true;
  if (level.mode === 'logic') return sim.driven[r][c][port] && sim.logicVal[r][c][port] === 1;
  return sim.voltage[r][c][port] > 0;
}

function renderTracePath(x1, y1, x2, y2, color, energized) {
  const pulse = energized
    ? `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" class="trace-pulse" />`
    : '';
  return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${color}" class="trace-line" />${pulse}`;
}

function renderComponentGlyph(tile, cx, cy, sim, level, r, c) {
  const rot = ((tile.rot ?? 0) % 4 + 4) % 4;
  const deg = rot * 90;
  const spec = getTileSpec(tile);

  switch (tile.type) {
    case 'BLOCK':
      return `<g class="comp-block">
        <circle cx="${cx}" cy="${cy}" r="14" class="block-post"/>
        <circle cx="${cx}" cy="${cy}" r="5" class="block-hole"/>
      </g>`;

    case 'BATTERY': {
      const ports = tile.ports ?? [1];
      const stubs = ports.map(p => {
        const [px, py] = portPoint(cx, cy, p);
        return renderTracePath(cx, cy, px, py, tile.voltage > 5 ? 'var(--circuit-hot)' : 'var(--circuit-live)', true);
      }).join('');
      const hot = (tile.voltage ?? 3) > 5;
      return `${stubs}<g class="comp-battery ${hot ? 'is-hot' : ''}">
        <rect x="${cx - 22}" y="${cy - 20}" width="44" height="40" rx="10" class="comp-body"/>
        <text x="${cx}" y="${cy - 2}" class="comp-label">${tile.label ?? `${tile.voltage}V`}</text>
        <text x="${cx}" y="${cy + 13}" class="comp-sub">+PWR</text>
      </g>`;
    }

    case 'GND': {
      const ports = tile.ports ?? [0, 1, 2, 3];
      const stubs = ports.map(p => {
        const [px, py] = portPoint(cx, cy, p);
        return `<line x1="${cx}" y1="${cy}" x2="${px}" y2="${py}" stroke="${sim.shortCircuit ? 'var(--circuit-danger)' : 'var(--circuit-trace-off)'}" class="trace-line"/>`;
      }).join('');
      return `${stubs}<g class="comp-gnd ${sim.shortCircuit ? 'is-short' : ''}">
        <rect x="${cx - 20}" y="${cy - 18}" width="40" height="36" rx="9" class="comp-body"/>
        <path d="M${cx} ${cy - 10}v8M${cx - 10} ${cy - 2}h20M${cx - 6} ${cy + 3}h12M${cx - 3} ${cy + 8}h6" class="gnd-symbol"/>
      </g>`;
    }

    case 'LED': {
      const ports = tile.ports ?? [0, 1, 2, 3];
      const target = sim.targets.find(t => t.r === r && t.c === c);
      const status = target?.status ?? 'off';
      const stubs = ports.map(p => {
        const [px, py] = portPoint(cx, cy, p);
        const col = wireColor(sim, level, r, c, p);
        return renderTracePath(cx, cy, px, py, col, isEnergized(sim, level, r, c, p));
      }).join('');
      return `${stubs}<g class="comp-led is-${status}">
        <circle cx="${cx}" cy="${cy}" r="21" class="led-halo"/>
        <circle cx="${cx}" cy="${cy}" r="16" class="led-bulb"/>
        <path d="M${cx - 5} ${cy + 4}v-6a5 5 0 0 1 10 0v6" class="led-filament"/>
        <text x="${cx}" y="${cy + 27}" class="comp-tiny">${tile.label ?? 'LED'}</text>
      </g>`;
    }

    case 'INPUT': {
      const ports = tile.ports ?? [1];
      const val = tile.value ? 1 : 0;
      const stubs = ports.map(p => {
        const [px, py] = portPoint(cx, cy, p);
        return renderTracePath(cx, cy, px, py, val ? 'var(--circuit-high)' : 'var(--circuit-low)', val === 1);
      }).join('');
      return `${stubs}<g class="comp-input is-${val ? 'high' : 'low'}">
        <rect x="${cx - 22}" y="${cy - 18}" width="44" height="36" rx="9" class="comp-body"/>
        <text x="${cx}" y="${cy + 4}" class="comp-label">${tile.label ?? val}</text>
      </g>`;
    }

    case 'PROBE': {
      const ports = tile.ports ?? [3];
      const target = sim.targets.find(t => t.r === r && t.c === c);
      const status = target?.status ?? 'off';
      const stubs = ports.map(p => {
        const [px, py] = portPoint(cx, cy, p);
        return renderTracePath(cx, cy, px, py, wireColor(sim, level, r, c, p), isEnergized(sim, level, r, c, p));
      }).join('');
      const display = target?.value === null || target?.value === undefined ? '?' : target.value;
      return `${stubs}<g class="comp-probe is-${status}">
        <circle cx="${cx}" cy="${cy}" r="20" class="probe-ring"/>
        <circle cx="${cx}" cy="${cy}" r="15" class="probe-core"/>
        <text x="${cx}" y="${cy + 4}" class="comp-label">${display}</text>
        <text x="${cx}" y="${cy + 28}" class="comp-tiny">${tile.label ?? 'OUT'}=${tile.target ?? 1}</text>
      </g>`;
    }

    case 'WIRE_LINE': {
      const [p1, p2] = spec.groups[0];
      const [x1, y1] = portPoint(cx, cy, p1);
      const [x2, y2] = portPoint(cx, cy, p2);
      return renderTracePath(x1, y1, x2, y2, wireColor(sim, level, r, c, p1), isEnergized(sim, level, r, c, p1))
        + `<circle cx="${cx}" cy="${cy}" r="4" class="solder-pad"/>`;
    }

    case 'WIRE_CORNER': {
      const [p1, p2] = spec.groups[0];
      const [x1, y1] = portPoint(cx, cy, p1);
      const [x2, y2] = portPoint(cx, cy, p2);
      const col = wireColor(sim, level, r, c, p1);
      const en = isEnergized(sim, level, r, c, p1);
      return `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" stroke="${col}" class="trace-line"/>`
        + (en ? `<path d="M${x1} ${y1} Q${cx} ${cy} ${x2} ${y2}" class="trace-pulse"/>` : '')
        + `<circle cx="${cx}" cy="${cy}" r="4" class="solder-pad"/>`;
    }

    case 'WIRE_TEE': {
      const grp = spec.groups[0];
      const col = wireColor(sim, level, r, c, grp[0]);
      const en = isEnergized(sim, level, r, c, grp[0]);
      return grp.map(p => {
        const [px, py] = portPoint(cx, cy, p);
        return renderTracePath(cx, cy, px, py, col, en);
      }).join('') + `<circle cx="${cx}" cy="${cy}" r="6" class="solder-junction"/>`;
    }

    case 'WIRE_CROSS': {
      const colV = wireColor(sim, level, r, c, 0);
      const enV = isEnergized(sim, level, r, c, 0);
      const colH = wireColor(sim, level, r, c, 1);
      const enH = isEnergized(sim, level, r, c, 1);
      const [nx, ny] = portPoint(cx, cy, 0);
      const [sx, sy] = portPoint(cx, cy, 2);
      const [wx, wy] = portPoint(cx, cy, 3);
      const [ex, ey] = portPoint(cx, cy, 1);
      return renderTracePath(nx, ny, sx, sy, colV, enV)
        + `<circle cx="${cx}" cy="${cy}" r="9" class="bridge-insulator"/>`
        + `<path d="M${wx} ${wy} H${cx - 10} A10 10 0 0 1 ${cx + 10} ${cy} H${ex}" stroke="${colH}" class="trace-line"/>`
        + (enH ? `<path d="M${wx} ${wy} H${cx - 10} A10 10 0 0 1 ${cx + 10} ${cy} H${ex}" class="trace-pulse"/>` : '');
    }

    case 'RESISTOR': {
      const [p1, p2] = spec.resistor;
      const [x1, y1] = portPoint(cx, cy, p1);
      const [x2, y2] = portPoint(cx, cy, p2);
      const c1 = wireColor(sim, level, r, c, p1);
      const c2 = wireColor(sim, level, r, c, p2);
      return renderTracePath(x1, y1, cx, cy, c1, isEnergized(sim, level, r, c, p1))
        + renderTracePath(cx, cy, x2, y2, c2, isEnergized(sim, level, r, c, p2))
        + `<g transform="translate(${cx},${cy}) rotate(${deg})">
            <rect x="-17" y="-9" width="34" height="18" rx="6" class="resistor-body"/>
            <rect x="-10" y="-9" width="4" height="18" fill="#b45309"/>
            <rect x="-2" y="-9" width="4" height="18" fill="#182033"/>
            <rect x="6" y="-9" width="4" height="18" fill="#dc2626"/>
          </g>`;
    }

    case 'DIODE': {
      const { inPort, outPort } = spec.directed;
      const [x1, y1] = portPoint(cx, cy, inPort);
      const [x2, y2] = portPoint(cx, cy, outPort);
      const blocked = sim.blockedDiodes.some(([br, bc]) => br === r && bc === c);
      return renderTracePath(x1, y1, cx, cy, wireColor(sim, level, r, c, inPort), isEnergized(sim, level, r, c, inPort))
        + renderTracePath(cx, cy, x2, y2, wireColor(sim, level, r, c, outPort), isEnergized(sim, level, r, c, outPort))
        + `<g transform="translate(${cx},${cy}) rotate(${deg})" class="${blocked ? 'is-blocked' : ''}">
            <rect x="-18" y="-13" width="36" height="26" rx="7" class="comp-body"/>
            <polygon points="-9,-8 7,0 -9,8" class="diode-arrow"/>
            <line x1="8" y1="-8" x2="8" y2="8" class="diode-bar"/>
          </g>`;
    }

    case 'SWITCH': {
      const p1 = rotateDir(3, rot);
      const p2 = rotateDir(1, rot);
      const [x1, y1] = portPoint(cx, cy, p1);
      const [x2, y2] = portPoint(cx, cy, p2);
      const closed = tile.closed !== false;
      const c1 = closed ? wireColor(sim, level, r, c, p1) : 'var(--circuit-trace-off)';
      return renderTracePath(x1, y1, cx, cy, c1, closed && isEnergized(sim, level, r, c, p1))
        + renderTracePath(cx, cy, x2, y2, c1, closed && isEnergized(sim, level, r, c, p2))
        + `<g transform="translate(${cx},${cy}) rotate(${deg})" class="comp-switch ${closed ? 'is-closed' : 'is-open'}">
            <rect x="-18" y="-14" width="36" height="28" rx="8" class="comp-body"/>
            <circle cx="-9" cy="2" r="3" class="solder-pad"/>
            <circle cx="9" cy="2" r="3" class="solder-pad"/>
            <line x1="-9" y1="2" x2="9" y2="${closed ? 2 : -8}" class="switch-blade"/>
          </g>`;
    }

    case 'GATE_NOT':
    case 'GATE_AND':
    case 'GATE_OR':
    case 'GATE_XOR': {
      const { kind, inputs, output } = spec.gate;
      const inStubs = inputs.map(p => {
        const [px, py] = portPoint(cx, cy, p);
        return renderTracePath(px, py, cx, cy, wireColor(sim, level, r, c, p), isEnergized(sim, level, r, c, p));
      }).join('');
      const [ox, oy] = portPoint(cx, cy, output);
      const outStub = renderTracePath(cx, cy, ox, oy, wireColor(sim, level, r, c, output), isEnergized(sim, level, r, c, output));
      return `${inStubs}${outStub}<g transform="translate(${cx},${cy}) rotate(${deg})" class="comp-gate">
        <rect x="-18" y="-17" width="36" height="34" rx="8" class="gate-body"/>
        <text x="0" y="4" transform="rotate(${-deg})" class="gate-label">${kind}</text>
      </g>`;
    }

    default:
      return '';
  }
}

export function renderBoardSVG(svg, level, board, sim, selectedCell) {
  const w = level.cols * CELL + PAD * 2;
  const h = level.rows * CELL + PAD * 2;
  svg.setAttribute('viewBox', `0 0 ${w} ${h}`);

  let html = `<rect x="4" y="4" width="${w - 8}" height="${h - 8}" rx="18" class="pcb-board"/>`;

  // Draw grid slots
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const x = PAD + c * CELL;
      const y = PAD + r * CELL;
      const tile = board[r][c];
      const isSelected = selectedCell && selectedCell.r === r && selectedCell.c === c;
      const cls = ['pcb-slot'];
      if (tile.fixed) cls.push('is-fixed');
      if (tile.type === 'EMPTY') cls.push('is-empty');
      if (isSelected) cls.push('is-selected');
      html += `<g data-r="${r}" data-c="${c}" class="${cls.join(' ')}">
        <rect x="${x + 3}" y="${y + 3}" width="${CELL - 6}" height="${CELL - 6}" rx="12" class="slot-bg"/>
        <circle cx="${x + CELL / 2}" cy="${y + 3}" r="2.2" class="pin-dot"/>
        <circle cx="${x + CELL - 3}" cy="${y + CELL / 2}" r="2.2" class="pin-dot"/>
        <circle cx="${x + CELL / 2}" cy="${y + CELL - 3}" r="2.2" class="pin-dot"/>
        <circle cx="${x + 3}" cy="${y + CELL / 2}" r="2.2" class="pin-dot"/>
      </g>`;
    }
  }

  // Draw components on top
  for (let r = 0; r < level.rows; r++) {
    for (let c = 0; c < level.cols; c++) {
      const tile = board[r][c];
      if (!tile || tile.type === 'EMPTY') continue;
      const cx = PAD + c * CELL + CELL / 2;
      const cy = PAD + r * CELL + CELL / 2;
      html += `<g class="cell-glyph" data-r="${r}" data-c="${c}">${renderComponentGlyph(tile, cx, cy, sim, level, r, c)}</g>`;
    }
  }

  svg.innerHTML = html;
}

export function renderTrayIconSVG(type) {
  const cx = 24;
  const cy = 24;
  switch (type) {
    case 'WIRE_LINE':
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><line x1="6" y1="24" x2="42" y2="24" stroke="var(--ui-ink)" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="24" r="4" fill="var(--ui-ink)"/></svg>`;
    case 'WIRE_CORNER':
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M24 6 Q24 24 42 24" fill="none" stroke="var(--ui-ink)" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="24" r="4" fill="var(--ui-ink)"/></svg>`;
    case 'WIRE_TEE':
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 24 H42 M24 6 V24" fill="none" stroke="var(--ui-ink)" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="24" r="5" fill="var(--ui-ink)"/></svg>`;
    case 'WIRE_CROSS':
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><line x1="24" y1="6" x2="24" y2="42" stroke="var(--ui-ink)" stroke-width="5" stroke-linecap="round"/><circle cx="24" cy="24" r="8" fill="var(--paper-card)"/><path d="M6 24 H16 A8 8 0 0 1 32 24 H42" fill="none" stroke="var(--ui-ink)" stroke-width="5" stroke-linecap="round"/></svg>`;
    case 'RESISTOR':
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><line x1="4" y1="24" x2="44" y2="24" stroke="var(--ui-ink)" stroke-width="4"/><rect x="10" y="16" width="28" height="16" rx="5" fill="#fde68a" stroke="var(--ui-ink)" stroke-width="2.5"/><rect x="15" y="16" width="4" height="16" fill="#b45309"/><rect x="22" y="16" width="4" height="16" fill="#182033"/><rect x="29" y="16" width="4" height="16" fill="#dc2626"/></svg>`;
    case 'DIODE':
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><line x1="4" y1="24" x2="44" y2="24" stroke="var(--ui-ink)" stroke-width="4"/><rect x="10" y="14" width="28" height="20" rx="6" fill="var(--paper-card)" stroke="var(--ui-ink)" stroke-width="2.5"/><polygon points="17,18 29,24 17,30" fill="var(--ui-ink)"/><line x1="30" y1="17" x2="30" y2="31" stroke="var(--ui-ink)" stroke-width="3"/></svg>`;
    case 'SWITCH':
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><line x1="4" y1="26" x2="17" y2="26" stroke="var(--ui-ink)" stroke-width="4"/><line x1="31" y1="26" x2="44" y2="26" stroke="var(--ui-ink)" stroke-width="4"/><line x1="17" y1="26" x2="31" y2="16" stroke="var(--ui-ink)" stroke-width="4" stroke-linecap="round"/><circle cx="17" cy="26" r="3.5" fill="var(--ui-ink)"/><circle cx="31" cy="26" r="3.5" fill="var(--ui-ink)"/></svg>`;
    default: {
      const label = type.replace('GATE_', '');
      return `<svg viewBox="0 0 48 48" aria-hidden="true"><line x1="4" y1="24" x2="44" y2="24" stroke="var(--ui-ink)" stroke-width="3.5"/><rect x="10" y="10" width="28" height="28" rx="7" fill="#dbeafe" stroke="var(--ui-ink)" stroke-width="2.5"/><text x="${cx}" y="${cy + 4}" text-anchor="middle" font-size="11" font-weight="900" fill="#182033">${label}</text></svg>`;
    }
  }
}

export function renderHomeArt(svg) {
  svg.innerHTML = `
    <rect x="20" y="24" width="280" height="132" rx="22" class="pcb-board"/>
    <path d="M56 90 H118 M172 90 H212 Q226 90 226 76 V64 M172 90 H212 Q226 90 226 104 V116 H264" fill="none" stroke="var(--circuit-live)" stroke-width="6" stroke-linecap="round"/>
    <path d="M56 90 H118 M172 90 H212 Q226 90 226 104 V116 H264" class="trace-pulse"/>
    <rect x="36" y="70" width="44" height="40" rx="10" class="comp-body"/>
    <text x="58" y="94" class="comp-label">9V</text>
    <rect x="118" y="78" width="54" height="24" rx="7" class="resistor-body"/>
    <rect x="130" y="78" width="6" height="24" fill="#b45309"/>
    <rect x="142" y="78" width="6" height="24" fill="#182033"/>
    <rect x="154" y="78" width="6" height="24" fill="#dc2626"/>
    <g class="comp-led is-lit">
      <circle cx="226" cy="54" r="18" class="led-halo"/>
      <circle cx="226" cy="54" r="13" class="led-bulb"/>
    </g>
    <g class="comp-led is-lit">
      <circle cx="268" cy="116" r="18" class="led-halo"/>
      <circle cx="268" cy="116" r="13" class="led-bulb"/>
    </g>
  `;
}
