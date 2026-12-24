export const DIRS = [
  [-1, 0], // 0: North
  [0, 1],  // 1: East
  [1, 0],  // 2: South
  [0, -1]  // 3: West
];

export const OPPOSITE = [2, 3, 0, 1];

export const COMPONENT_META = {
  WIRE_LINE: { name: 'Straight Wire', short: 'Wire', category: 'wiring', rotatable: true, desc: 'Conducts electricity straight across two opposite sides.' },
  WIRE_CORNER: { name: 'Corner Wire', short: 'Corner', category: 'wiring', rotatable: true, desc: 'Turns electrical flow 90 degrees around a corner.' },
  WIRE_TEE: { name: 'T-Junction', short: 'Tee', category: 'wiring', rotatable: true, desc: 'Splits or merges a circuit into three directions (parallel branch).' },
  WIRE_CROSS: { name: 'Insulated Bridge', short: 'Bridge', category: 'wiring', rotatable: true, desc: 'Lets two wires cross over each other without touching or mixing.' },
  RESISTOR: { name: 'Resistor', short: 'Resistor', category: 'analog', rotatable: true, desc: 'Limits current and drops voltage (9V → 4V) to protect sensitive LEDs.' },
  DIODE: { name: 'Diode', short: 'Diode', category: 'analog', rotatable: true, desc: 'One-way valve: lets current flow in the arrow direction only.' },
  SWITCH: { name: 'Toggle Switch', short: 'Switch', category: 'wiring', rotatable: true, desc: 'Tap on the board to open or close the circuit path.' },
  GATE_NOT: { name: 'NOT Gate', short: 'NOT', category: 'logic', rotatable: true, desc: 'Inverter: outputs 1 when input is 0, and 0 when input is 1.' },
  GATE_AND: { name: 'AND Gate', short: 'AND', category: 'logic', rotatable: true, desc: 'Outputs 1 only when BOTH inputs (side pins) are 1.' },
  GATE_OR: { name: 'OR Gate', short: 'OR', category: 'logic', rotatable: true, desc: 'Outputs 1 when AT LEAST ONE input is 1.' },
  GATE_XOR: { name: 'XOR Gate', short: 'XOR', category: 'logic', rotatable: true, desc: 'Exclusive OR: outputs 1 when the two inputs are DIFFERENT.' }
};

export function rotateDir(dir, rot = 0) {
  return (dir + ((rot % 4) + 4)) % 4;
}

/**
 * Returns connection groups for a tile.
 * Each group is an array of ports that are electrically connected together.
 * For directional components, returns { groups, directed, gate } metadata.
 */
export function getTileSpec(tile) {
  if (!tile || tile.type === 'EMPTY' || tile.type === 'BLOCK') {
    return { groups: [], directed: null, gate: null };
  }
  const rot = ((tile.rot ?? 0) % 4 + 4) % 4;
  switch (tile.type) {
    case 'BATTERY':
    case 'GND':
    case 'LED':
    case 'INPUT':
    case 'PROBE': {
      const ports = tile.ports ?? [0, 1, 2, 3];
      return { groups: [ports], directed: null, gate: null };
    }
    case 'WIRE_LINE':
      return { groups: [[rotateDir(0, rot), rotateDir(2, rot)]], directed: null, gate: null };
    case 'WIRE_CORNER':
      return { groups: [[rotateDir(0, rot), rotateDir(1, rot)]], directed: null, gate: null };
    case 'WIRE_TEE':
      return { groups: [[rotateDir(3, rot), rotateDir(0, rot), rotateDir(1, rot)]], directed: null, gate: null };
    case 'WIRE_CROSS':
      return { groups: [[0, 2], [1, 3]], directed: null, gate: null };
    case 'SWITCH':
      return tile.closed === false
        ? { groups: [], directed: null, gate: null }
        : { groups: [[rotateDir(3, rot), rotateDir(1, rot)]], directed: null, gate: null };
    case 'RESISTOR':
      return {
        groups: [],
        resistor: [rotateDir(3, rot), rotateDir(1, rot)],
        directed: null,
        gate: null
      };
    case 'DIODE':
      return {
        groups: [],
        directed: { inPort: rotateDir(3, rot), outPort: rotateDir(1, rot) },
        gate: null
      };
    case 'GATE_NOT':
      return {
        groups: [],
        directed: null,
        gate: { kind: 'NOT', inputs: [rotateDir(3, rot)], output: rotateDir(1, rot) }
      };
    case 'GATE_AND':
    case 'GATE_OR':
    case 'GATE_XOR':
      return {
        groups: [],
        directed: null,
        gate: {
          kind: tile.type.slice(5),
          inputs: [rotateDir(0, rot), rotateDir(2, rot)],
          output: rotateDir(1, rot)
        }
      };
    default:
      return { groups: [], directed: null, gate: null };
  }
}

function makePortGrid(rows, cols, fillFn) {
  return Array.from({ length: rows }, (_, r) =>
    Array.from({ length: cols }, (_, c) => [fillFn(r, c, 0), fillFn(r, c, 1), fillFn(r, c, 2), fillFn(r, c, 3)])
  );
}

/**
 * Simulates an electrical/logic circuit grid and returns full diagnostic state.
 */
export function simulateCircuit(level, board) {
  const rows = level.rows;
  const cols = level.cols;
  const mode = level.mode ?? 'analog'; // 'analog' | 'logic'

  const voltage = makePortGrid(rows, cols, () => 0);
  const driven = makePortGrid(rows, cols, () => false);
  const logicVal = makePortGrid(rows, cols, () => 0);
  const cellVoltages = Array.from({ length: rows }, () => Array(cols).fill(0));
  const cellDriven = Array.from({ length: rows }, () => Array(cols).fill(false));
  const cellLogic = Array.from({ length: rows }, () => Array(cols).fill(0));
  const blockedDiodes = [];
  let shortCircuit = false;

  if (mode === 'analog') {
    // 1. Check short circuits: zero-resistance path from any BATTERY to any GND
    const gndCells = [];
    const batCells = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = board[r][c];
        if (t?.type === 'BATTERY') batCells.push([r, c, t]);
        if (t?.type === 'GND') gndCells.push([r, c, t]);
      }
    }

    if (gndCells.length > 0 && batCells.length > 0) {
      const zeroVis = makePortGrid(rows, cols, () => false);
      const q = [];
      for (const [r, c, t] of batCells) {
        const spec = getTileSpec(t);
        for (const p of spec.groups[0] ?? []) {
          zeroVis[r][c][p] = true;
          q.push([r, c, p]);
        }
      }
      while (q.length) {
        const [r, c, p] = q.shift();
        const t = board[r][c];
        if (t?.type === 'GND') {
          shortCircuit = true;
          break;
        }
        const spec = getTileSpec(t);
        for (const grp of spec.groups) {
          if (grp.includes(p)) {
            for (const np of grp) {
              if (!zeroVis[r][c][np]) {
                zeroVis[r][c][np] = true;
                q.push([r, c, np]);
              }
            }
          }
        }
        if (spec.directed && spec.directed.inPort === p) {
          const np = spec.directed.outPort;
          if (!zeroVis[r][c][np]) {
            zeroVis[r][c][np] = true;
            q.push([r, c, np]);
          }
        }
        // Cross to neighbor
        const [dr, dc] = DIRS[p];
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
          const op = OPPOSITE[p];
          const nt = board[nr][nc];
          const nSpec = getTileSpec(nt);
          const accepts = nSpec.groups.some(g => g.includes(op)) ||
            (nSpec.directed && nSpec.directed.inPort === op);
          if (accepts && !zeroVis[nr][nc][op]) {
            zeroVis[nr][nc][op] = true;
            q.push([nr, nc, op]);
          }
        }
      }
    }

    // 2. Propagate highest safe/effective voltage via modified BFS/relaxation
    const queue = [];
    for (const [r, c, t] of batCells) {
      const v = t.voltage ?? 3;
      const spec = getTileSpec(t);
      for (const p of spec.groups[0] ?? []) {
        if (v > voltage[r][c][p]) {
          voltage[r][c][p] = v;
          queue.push([r, c, p]);
        }
      }
    }

    let steps = 0;
    const maxSteps = rows * cols * 16;
    while (queue.length && steps < maxSteps) {
      steps++;
      const [r, c, p] = queue.shift();
      const v = voltage[r][c][p];
      const t = board[r][c];
      const spec = getTileSpec(t);

      // Internal groups (wires, switches, battery, led)
      for (const grp of spec.groups) {
        if (grp.includes(p)) {
          for (const np of grp) {
            if (v > voltage[r][c][np]) {
              voltage[r][c][np] = v;
              queue.push([r, c, np]);
            }
          }
        }
      }
      // Resistor drops voltage by 5 (clamped to min 1 if v > 0)
      if (spec.resistor && spec.resistor.includes(p)) {
        const np = spec.resistor[0] === p ? spec.resistor[1] : spec.resistor[0];
        const dropped = v > 0 ? Math.max(1, v - 5) : 0;
        if (dropped > voltage[r][c][np]) {
          voltage[r][c][np] = dropped;
          queue.push([r, c, np]);
        }
      }
      // Diode: only conducts inPort -> outPort
      if (spec.directed && spec.directed.inPort === p) {
        const np = spec.directed.outPort;
        if (v > voltage[r][c][np]) {
          voltage[r][c][np] = v;
          queue.push([r, c, np]);
        }
      }

      // Neighbor port
      const [dr, dc] = DIRS[p];
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
        const op = OPPOSITE[p];
        const nt = board[nr][nc];
        const nSpec = getTileSpec(nt);
        const accepts = nSpec.groups.some(g => g.includes(op)) ||
          (nSpec.resistor && nSpec.resistor.includes(op)) ||
          (nSpec.directed && nSpec.directed.inPort === op);
        if (accepts && v > voltage[nr][nc][op]) {
          voltage[nr][nc][op] = v;
          queue.push([nr, nc, op]);
        }
      }
    }

    // Check blocked diodes (voltage arriving at outPort with 0 at inPort)
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const t = board[r][c];
        if (t?.type === 'DIODE') {
          const spec = getTileSpec(t);
          const { inPort, outPort } = spec.directed;
          const [dr, dc] = DIRS[outPort];
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < rows && nc >= 0 && nc < cols) {
            const incomingFromOut = voltage[nr][nc][OPPOSITE[outPort]];
            if (incomingFromOut > 0 && voltage[r][c][inPort] === 0) {
              blockedDiodes.push([r, c]);
            }
          }
        }
      }
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        cellVoltages[r][c] = Math.max(...voltage[r][c]);
        cellDriven[r][c] = cellVoltages[r][c] > 0;
      }
    }
  } else {
    // Digital Logic Mode
    const maxIter = rows * cols * 4 + 4;
    for (let iter = 0; iter < maxIter; iter++) {
      let changed = false;

      // Drive INPUTs
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const t = board[r][c];
          if (t?.type === 'INPUT') {
            const val = t.value ? 1 : 0;
            const spec = getTileSpec(t);
            for (const p of spec.groups[0] ?? []) {
              if (!driven[r][c][p] || logicVal[r][c][p] !== val) {
                driven[r][c][p] = true;
                logicVal[r][c][p] = val;
                changed = true;
              }
            }
          }
        }
      }

      // Propagate across neighbors & internal connections
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const t = board[r][c];
          const spec = getTileSpec(t);

          // Pull from neighbors
          for (let p = 0; p < 4; p++) {
            const accepts = spec.groups.some(g => g.includes(p)) ||
              (spec.resistor && spec.resistor.includes(p)) ||
              (spec.directed && spec.directed.inPort === p) ||
              (spec.gate && spec.gate.inputs.includes(p));
            if (!accepts) continue;
            const [dr, dc] = DIRS[p];
            const nr = r + dr;
            const nc = c + dc;
            if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
            const op = OPPOSITE[p];
            const nt = board[nr][nc];
            const nSpec = getTileSpec(nt);
            const nOutputs = nSpec.groups.some(g => g.includes(op)) ||
              (nSpec.resistor && nSpec.resistor.includes(op)) ||
              (nSpec.directed && nSpec.directed.outPort === op) ||
              (nSpec.gate && nSpec.gate.output === op);
            if (nOutputs && driven[nr][nc][op]) {
              const nv = logicVal[nr][nc][op];
              if (!driven[r][c][p] || logicVal[r][c][p] !== nv) {
                driven[r][c][p] = true;
                logicVal[r][c][p] = nv;
                changed = true;
              }
            }
          }

          // Internal group propagation
          for (const grp of spec.groups) {
            let anyDriven = false;
            let high = 0;
            for (const p of grp) {
              if (driven[r][c][p]) {
                anyDriven = true;
                if (logicVal[r][c][p] === 1) high = 1;
              }
            }
            if (anyDriven) {
              for (const p of grp) {
                if (!driven[r][c][p] || logicVal[r][c][p] !== high) {
                  driven[r][c][p] = true;
                  logicVal[r][c][p] = high;
                  changed = true;
                }
              }
            }
          }

          // Resistor / Diode pass-through in logic mode
          if (spec.resistor) {
            const [a, b] = spec.resistor;
            if (driven[r][c][a] && (!driven[r][c][b] || logicVal[r][c][b] !== logicVal[r][c][a])) {
              driven[r][c][b] = true; logicVal[r][c][b] = logicVal[r][c][a]; changed = true;
            }
            if (driven[r][c][b] && (!driven[r][c][a] || logicVal[r][c][a] !== logicVal[r][c][b])) {
              driven[r][c][a] = true; logicVal[r][c][a] = logicVal[r][c][b]; changed = true;
            }
          }
          if (spec.directed) {
            const { inPort, outPort } = spec.directed;
            if (driven[r][c][inPort] && (!driven[r][c][outPort] || logicVal[r][c][outPort] !== logicVal[r][c][inPort])) {
              driven[r][c][outPort] = true;
              logicVal[r][c][outPort] = logicVal[r][c][inPort];
              changed = true;
            }
          }

          // Logic gates
          if (spec.gate) {
            const { kind, inputs, output } = spec.gate;
            if (kind === 'NOT') {
              const p = inputs[0];
              if (driven[r][c][p]) {
                const out = logicVal[r][c][p] ? 0 : 1;
                if (!driven[r][c][output] || logicVal[r][c][output] !== out) {
                  driven[r][c][output] = true;
                  logicVal[r][c][output] = out;
                  changed = true;
                }
              }
            } else {
              const [pA, pB] = inputs;
              if (driven[r][c][pA] && driven[r][c][pB]) {
                const a = logicVal[r][c][pA];
                const b = logicVal[r][c][pB];
                let out = 0;
                if (kind === 'AND') out = (a && b) ? 1 : 0;
                else if (kind === 'OR') out = (a || b) ? 1 : 0;
                else if (kind === 'XOR') out = (a !== b) ? 1 : 0;
                if (!driven[r][c][output] || logicVal[r][c][output] !== out) {
                  driven[r][c][output] = true;
                  logicVal[r][c][output] = out;
                  changed = true;
                }
              }
            }
          }
        }
      }

      if (!changed) break;
    }

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        cellDriven[r][c] = driven[r][c].some(Boolean);
        cellLogic[r][c] = logicVal[r][c].some((v, idx) => driven[r][c][idx] && v === 1) ? 1 : 0;
      }
    }
  }

  // Evaluate targets (LEDs & PROBEs)
  const targets = [];
  let allTargetsOk = true;
  let diagnosis = null;

  if (shortCircuit) {
    allTargetsOk = false;
    diagnosis = { kind: 'short', message: 'Short Circuit! Power flows straight to Ground without a load.' };
  }

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const t = board[r][c];
      if (t?.type === 'LED') {
        const v = cellVoltages[r][c];
        const minV = t.minV ?? 2;
        const maxV = t.maxV ?? 5;
        let status = 'off';
        if (shortCircuit) status = 'off';
        else if (v > maxV) status = 'overload';
        else if (v > 0 && v < minV) status = 'dim';
        else if (v >= minV && v <= maxV) status = 'lit';

        if (status !== 'lit') allTargetsOk = false;
        if (!diagnosis && status === 'overload') {
          diagnosis = { kind: 'overload', message: `Overload (${v}V)! Add a Resistor in series to protect the ${t.label ?? '3V'} LED.` };
        } else if (!diagnosis && status === 'dim') {
          diagnosis = { kind: 'dim', message: 'Too dim! Too many resistors in series dropped the voltage too low.' };
        }
        targets.push({ r, c, type: 'LED', status, voltage: v });
      } else if (t?.type === 'PROBE') {
        const isDriven = cellDriven[r][c];
        const val = cellLogic[r][c];
        const want = t.target ?? 1;
        const status = !isDriven ? 'off' : (val === want ? 'lit' : 'wrong');
        if (status !== 'lit') allTargetsOk = false;
        if (!diagnosis && status === 'wrong') {
          diagnosis = { kind: 'wrong', message: `Output ${t.label ?? ''} is ${val}, but needs ${want}. Check your logic gate!` };
        }
        targets.push({ r, c, type: 'PROBE', status, value: isDriven ? val : null, target: want });
      }
    }
  }

  if (!diagnosis && blockedDiodes.length > 0 && !allTargetsOk) {
    diagnosis = { kind: 'diode', message: 'Blocked by Diode! Diodes only conduct in the arrow direction.' };
  }

  return {
    mode,
    solved: !shortCircuit && targets.length > 0 && allTargetsOk,
    shortCircuit,
    voltage,
    driven,
    logicVal,
    cellVoltages,
    cellDriven,
    cellLogic,
    blockedDiodes,
    targets,
    diagnosis
  };
}

/**
 * Creates a fresh mutable board from a level definition.
 */
export function createBoard(level) {
  const board = Array.from({ length: level.rows }, () =>
    Array.from({ length: level.cols }, () => ({ type: 'EMPTY', fixed: false, rot: 0 }))
  );
  for (const item of level.fixed ?? []) {
    board[item.r][item.c] = { ...item, fixed: true, rot: item.rot ?? 0 };
  }
  return board;
}
