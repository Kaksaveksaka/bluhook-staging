/**
 * Circuit Lab — 40-level progressive electronics & digital logic campaign.
 * Every level includes a `lesson` object taught upon completion and stored in the Field Guide.
 */

export const CHAPTERS = [
  { id: 'loops', title: '1. Continuity & Loops', subtitle: 'Closed paths, corners, parallel splits & bridges' },
  { id: 'resistors', title: '2. Voltage & Resistors', subtitle: 'Ohm’s law, current limiting & short circuits' },
  { id: 'diodes', title: '3. Diodes & Control', subtitle: 'One-way polarity & interactive switches' },
  { id: 'gates', title: '4. Digital Logic Gates', subtitle: 'NOT, AND, OR, XOR, NAND, NOR & XNOR' },
  { id: 'combo', title: '5. Combinational Mastery', subtitle: 'Multi-gate logic, parity & the Binary Half-Adder' }
];

export const CIRCUIT_LEVELS = [
  // ================= CHAPTER 1: CONTINUITY & LOOPS (1–8) =================
  {
    id: 1,
    chapter: 'loops',
    title: 'First Spark',
    difficulty: 'Easy',
    mode: 'analog',
    rows: 3,
    cols: 3,
    parMoves: 1,
    prompt: 'Connect the 3V Battery to the LED with a Straight Wire.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 1, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [{ type: 'WIRE_LINE', count: 1 }],
    solution: [{ r: 1, c: 1, type: 'WIRE_LINE', rot: 1 }],
    lesson: {
      concept: 'Closed Circuit & Continuity',
      summary: 'Electricity only flows when there is an unbroken conductive path from the power source to the load.',
      takeaway: 'A gap anywhere in the path creates an "open circuit" and stops current flow.',
      realWorld: 'Light switches work by intentionally opening and closing this conductive path.',
      formula: 'Path: +V → Wire → LED'
    }
  },
  {
    id: 2,
    chapter: 'loops',
    title: 'Round the Bend',
    difficulty: 'Easy',
    mode: 'analog',
    rows: 3,
    cols: 4,
    parMoves: 3,
    prompt: 'Route around the mounting post to power the LED.',
    fixed: [
      { r: 0, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 1, c: 1, type: 'BLOCK' },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_LINE', count: 1 },
      { type: 'WIRE_CORNER', count: 2 }
    ],
    solution: [
      { r: 0, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 0, c: 2, type: 'WIRE_CORNER', rot: 2 },
      { r: 1, c: 2, type: 'WIRE_CORNER', rot: 0 }
    ],
    lesson: {
      concept: 'Routing Traces',
      summary: 'Copper traces on a circuit board bend around mounting holes and components without changing the signal.',
      takeaway: 'As long as two conductors touch cleanly, current follows the path regardless of turns.',
      realWorld: 'Printed Circuit Boards (PCBs) use copper traces to connect dozens of chips in tight spaces.',
      formula: 'Continuity = Unbroken Path'
    }
  },
  {
    id: 3,
    chapter: 'loops',
    title: 'Split the Current',
    difficulty: 'Easy',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 3,
    prompt: 'Use a T-Junction to power both LEDs from one battery.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 0, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [2], label: '3V' },
      { r: 2, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_LINE', count: 1 },
      { type: 'WIRE_CORNER', count: 1 },
      { type: 'WIRE_TEE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 2, type: 'WIRE_TEE', rot: 3 },
      { r: 2, c: 2, type: 'WIRE_CORNER', rot: 0 }
    ],
    lesson: {
      concept: 'Parallel Branches',
      summary: 'A T-junction splits a circuit into parallel branches, delivering the same 3V to both LEDs.',
      takeaway: 'In parallel, every branch gets full source voltage—if one LED is unplugged, the other stays lit.',
      realWorld: 'Home wall outlets are wired in parallel so every appliance receives full voltage independently.',
      formula: 'V_branch1 = V_branch2 = V_source'
    }
  },
  {
    id: 4,
    chapter: 'loops',
    title: 'Overpass',
    difficulty: 'Easy',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 3,
    prompt: 'Use the Insulated Bridge so two wires can cross without touching.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 0, c: 2, type: 'BATTERY', voltage: 3, ports: [2], label: '3V' },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' },
      { r: 3, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [0], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_LINE', count: 2 },
      { type: 'WIRE_CROSS', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 2, type: 'WIRE_CROSS', rot: 0 },
      { r: 2, c: 2, type: 'WIRE_LINE', rot: 0 }
    ],
    lesson: {
      concept: 'Insulated Crossovers',
      summary: 'When two traces must cross on a board, an insulated bridge lets them pass over each other safely.',
      takeaway: 'Without insulation, crossing wires would merge their signals or short-circuit.',
      realWorld: 'Modern PCBs use multiple copper layers and tiny plated holes ("vias") to cross thousands of signals.',
      formula: 'Bridge: (N↔S) ⟂ (W↔E)'
    }
  },
  {
    id: 5,
    chapter: 'loops',
    title: 'Double Corner',
    difficulty: 'Easy',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 5,
    prompt: 'Thread the 3V trace around both mounting posts to reach the LED.',
    fixed: [
      { r: 2, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 1, c: 1, type: 'BLOCK' },
      { r: 1, c: 2, type: 'BLOCK' },
      { r: 0, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [2], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_LINE', count: 3 },
      { type: 'WIRE_CORNER', count: 2 }
    ],
    solution: [
      { r: 2, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 2, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 2, c: 3, type: 'WIRE_CORNER', rot: 3 },
      { r: 1, c: 3, type: 'WIRE_LINE', rot: 0 }
    ],
    lesson: {
      concept: 'Trace Clearance',
      summary: 'Good circuit layouts route traces cleanly around mechanical obstacles like screw holes and standoffs.',
      takeaway: 'Keeping traces away from mounting posts prevents accidental shorts to metal enclosures.',
      realWorld: 'PCB designers define "keep-out zones" around every screw hole on a board.',
      formula: 'Keep-Out → Clean Path'
    }
  },
  {
    id: 6,
    chapter: 'loops',
    title: 'Triple Branch',
    difficulty: 'Easy',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 5,
    prompt: 'Power all THREE LEDs from a single 3V battery using two T-Junctions.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 0, c: 1, type: 'LED', minV: 2, maxV: 4, ports: [2], label: '3V' },
      { r: 0, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [2], label: '3V' },
      { r: 2, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [0], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_TEE', count: 2 }
    ],
    solution: [
      { r: 1, c: 1, type: 'WIRE_TEE', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_TEE', rot: 3 }
    ],
    lesson: {
      concept: 'Parallel Fan-Out (Power Bus)',
      summary: 'Chaining T-junctions creates a shared power bus that feeds multiple loads at the same voltage.',
      takeaway: 'Every node connected by bare wire shares the same electrical potential (voltage).',
      realWorld: 'A computer’s 5V USB rail fans out to power the mouse, keyboard, and status LEDs together.',
      formula: 'V_node1 = V_node2 = V_node3'
    }
  },
  {
    id: 7,
    chapter: 'loops',
    title: 'Twin Rails',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 6,
    prompt: 'Route two independent 3V circuits cleanly to their matching LEDs.',
    fixed: [
      { r: 0, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 3, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 1, c: 2, type: 'BLOCK' },
      { r: 0, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' },
      { r: 3, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_LINE', count: 4 }
    ],
    solution: [
      { r: 0, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 0, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 3, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 3, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'Independent Power Rails',
      summary: 'Separating power traces keeps circuits modular so each source drives its own dedicated load.',
      takeaway: 'Parallel buses don’t need to cross when paths are planned along opposite edges.',
      realWorld: 'Audio boards keep noisy digital power traces separate from sensitive analog audio rails.',
      formula: 'Rail 1 ∥ Rail 2'
    }
  },
  {
    id: 8,
    chapter: 'loops',
    title: 'Maze Bus',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 5,
    cols: 5,
    parMoves: 6,
    prompt: 'Cross two perpendicular paths using Bridges and Corners.',
    fixed: [
      { r: 2, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 0, c: 2, type: 'BATTERY', voltage: 3, ports: [2], label: '3V' },
      { r: 2, c: 4, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' },
      { r: 4, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [0], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_LINE', count: 4 },
      { type: 'WIRE_CROSS', count: 1 }
    ],
    solution: [
      { r: 2, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 2, c: 2, type: 'WIRE_CROSS', rot: 0 },
      { r: 2, c: 3, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 0 },
      { r: 3, c: 2, type: 'WIRE_LINE', rot: 0 }
    ],
    lesson: {
      concept: 'Orthogonal Routing',
      summary: 'Routing horizontal signals on one layer and vertical signals on another minimizes tangles.',
      takeaway: 'Insulated crossovers make orthogonal Manhattan routing possible on dense boards.',
      realWorld: 'Chipmakers route Layer 1 horizontally and Layer 2 vertically inside every microprocessor.',
      formula: 'X-Layer ⟂ Y-Layer'
    }
  },

  // ================= CHAPTER 2: VOLTAGE & RESISTORS (9–16) =================
  {
    id: 9,
    chapter: 'resistors',
    title: 'Too Hot to Handle',
    difficulty: 'Easy',
    mode: 'analog',
    rows: 3,
    cols: 4,
    parMoves: 2,
    prompt: '9V will burn out a 3–5V LED! Use a Resistor to drop the voltage.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'WIRE_LINE', count: 1 },
      { type: 'RESISTOR', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'Ohm’s Law & Current Limiting',
      summary: 'Connecting a 9V battery directly to a 3–5V LED pushes too much current. A resistor drops the excess voltage.',
      takeaway: 'Resistors convert excess electrical energy into a tiny bit of heat, protecting delicate parts.',
      realWorld: 'Every LED indicator on a router, keyboard, or charger has a series resistor beside it.',
      formula: 'V = I × R  (9V → 4V)'
    }
  },
  {
    id: 10,
    chapter: 'resistors',
    title: 'Twin Lamps, One Guard',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 3,
    prompt: 'Protect both LEDs from the 9V battery using just ONE Resistor.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 0, c: 2, type: 'LED', minV: 2, maxV: 5, ports: [2], label: '3-5V' },
      { r: 2, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_TEE', count: 1 },
      { type: 'WIRE_CORNER', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_TEE', rot: 3 },
      { r: 2, c: 2, type: 'WIRE_CORNER', rot: 0 }
    ],
    lesson: {
      concept: 'Shared Series Resistor',
      summary: 'Placing a resistor upstream before a T-junction lowers the voltage for every parallel branch after it.',
      takeaway: 'Order matters: put the resistor on the main trunk so both LEDs receive safe 4V power.',
      realWorld: 'Voltage regulators and current-limiting stages sit upstream of entire circuit subsystems.',
      formula: '9V → [Resistor] → 4V Split'
    }
  },
  {
    id: 11,
    chapter: 'resistors',
    title: 'Don’t Dim It!',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 4,
    prompt: 'Two resistors in series drop voltage too low! Use only ONE resistor.',
    fixed: [
      { r: 0, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 1, c: 1, type: 'BLOCK' },
      { r: 2, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 2 },
      { type: 'WIRE_LINE', count: 2 },
      { type: 'WIRE_CORNER', count: 2 }
    ],
    solution: [
      { r: 0, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 0, c: 2, type: 'WIRE_CORNER', rot: 2 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 0 },
      { r: 2, c: 2, type: 'WIRE_CORNER', rot: 0 }
    ],
    lesson: {
      concept: 'Series Resistance Adds Up',
      summary: 'Stacking two resistors in series drops the voltage twice (9V → 4V → 1V), starving the LED.',
      takeaway: 'In series, total resistance is the sum of each resistor: R_total = R₁ + R₂.',
      realWorld: 'Volume knobs (potentiometers) vary series resistance to make audio louder or quieter.',
      formula: 'R_total = R₁ + R₂'
    }
  },
  {
    id: 12,
    chapter: 'resistors',
    title: 'Ground Fault',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 4,
    prompt: 'Route around Ground (GND) — never connect +V directly to GND!',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 1, c: 2, type: 'GND', label: 'GND' },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [0], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_LINE', count: 2 },
      { type: 'WIRE_CORNER', count: 3 }
    ],
    solution: [
      { r: 1, c: 1, type: 'WIRE_CORNER', rot: 3 },
      { r: 0, c: 1, type: 'WIRE_CORNER', rot: 1 },
      { r: 0, c: 2, type: 'RESISTOR', rot: 0 },
      { r: 0, c: 3, type: 'WIRE_CORNER', rot: 2 }
    ],
    lesson: {
      concept: 'Short Circuit Protection',
      summary: 'Connecting +V directly to Ground (GND) with zero resistance creates a short circuit that bypasses the LED.',
      takeaway: 'Electricity always takes the path of least resistance—shorts drain batteries and overheat wires.',
      realWorld: 'Fuses and circuit breakers trip immediately when they detect a short circuit.',
      formula: 'Short: +V → GND (R ≈ 0)'
    }
  },
  {
    id: 13,
    chapter: 'resistors',
    title: 'High-Voltage Split',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 5,
    prompt: 'Drop 9V with a vertical Resistor, then split to both LEDs.',
    fixed: [
      { r: 0, c: 1, type: 'BATTERY', voltage: 9, ports: [2], label: '9V' },
      { r: 2, c: 0, type: 'LED', minV: 2, maxV: 5, ports: [1], label: '3-5V' },
      { r: 2, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_TEE', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'RESISTOR', rot: 1 },
      { r: 2, c: 1, type: 'WIRE_TEE', rot: 0 },
      { r: 2, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'Orientation-Independent Resistors',
      summary: 'Resistors have no polarity—they drop voltage equally whether placed horizontally or vertically.',
      takeaway: 'Unlike diodes or batteries, a resistor works the same way in either direction.',
      realWorld: 'You can solder a standard axial resistor onto a board facing either direction.',
      formula: 'Resistor = Non-Polarized'
    }
  },
  {
    id: 14,
    chapter: 'resistors',
    title: 'Bridge & Drop',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 4,
    prompt: 'Cross the 3V and 9V rails cleanly, and protect the 3–5V LED.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 0, c: 2, type: 'BATTERY', voltage: 3, ports: [2], label: '3V' },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' },
      { r: 3, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [0], label: '3V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_CROSS', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_CROSS', rot: 0 },
      { r: 2, c: 2, type: 'WIRE_LINE', rot: 0 }
    ],
    lesson: {
      concept: 'Mixed-Voltage Isolation',
      summary: 'Never let a 9V rail touch a 3V rail! An insulated bridge keeps their voltages completely separate.',
      takeaway: 'Only add a resistor to the rail that actually exceeds the load’s voltage rating.',
      realWorld: 'Power management ICs isolate high-voltage battery lines from low-voltage sensor lines.',
      formula: '9V Rail (Dropped) ⟂ 3V Rail'
    }
  },
  {
    id: 15,
    chapter: 'resistors',
    title: 'Safe Detour',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 5,
    prompt: 'Two Ground hazards block the direct path—detour and drop 9V safely.',
    fixed: [
      { r: 0, c: 0, type: 'BATTERY', voltage: 9, ports: [2], label: '9V' },
      { r: 0, c: 1, type: 'GND', label: 'GND' },
      { r: 2, c: 1, type: 'GND', label: 'GND' },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_CORNER', count: 2 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 0, type: 'WIRE_CORNER', rot: 0 },
      { r: 1, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'Ground Clearance',
      summary: 'Ground planes surround active traces on PCBs; routing through an open corridor avoids shorting.',
      takeaway: 'Always check neighboring pins before placing a bare wire or T-junction.',
      realWorld: 'Automated Design Rule Checks (DRC) scan every PCB layout for accidental clearances to GND.',
      formula: 'Clearance > 0 → No Short'
    }
  },
  {
    id: 16,
    chapter: 'resistors',
    title: 'Dual 9V Rails',
    difficulty: 'Hard',
    mode: 'analog',
    rows: 5,
    cols: 4,
    parMoves: 6,
    prompt: 'Two 9V batteries, two LEDs, one GND in the middle. Protect both LEDs!',
    fixed: [
      { r: 0, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 4, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 2, c: 2, type: 'GND', label: 'GND' },
      { r: 0, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' },
      { r: 4, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 2 },
      { type: 'WIRE_LINE', count: 2 }
    ],
    solution: [
      { r: 0, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 0, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 4, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 4, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'Per-Channel Current Limiting',
      summary: 'Each independent 9V channel needs its own series resistor to protect its dedicated LED.',
      takeaway: 'Sizing one resistor per channel ensures balanced brightness across separate power sources.',
      realWorld: 'RGB LED strips place a separate current-limiting resistor on each Red, Green, and Blue channel.',
      formula: 'Ch1: 9V→[R]→LED | Ch2: 9V→[R]→LED'
    }
  },

  // ================= CHAPTER 3: DIODES & CONTROL (17–24) =================
  {
    id: 17,
    chapter: 'diodes',
    title: 'One-Way Street',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 3,
    cols: 4,
    parMoves: 2,
    prompt: 'Point the Diode arrow toward the LED so current can flow.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [
      { type: 'DIODE', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'DIODE', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'The Diode (One-Way Valve)',
      summary: 'A diode conducts electricity in one direction (Anode → Cathode, shown by its arrow) and blocks reverse flow.',
      takeaway: 'If a diode is backwards, it acts like an open switch and stops the circuit.',
      realWorld: 'LEDs themselves are Light-Emitting Diodes—they only light up when wired in the right direction!',
      formula: 'Anode (+) →|─ Cathode (−)'
    }
  },
  {
    id: 18,
    chapter: 'diodes',
    title: 'Diode Detour',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 4,
    prompt: 'Drop 9V with a Resistor and guide current down through the Diode.',
    fixed: [
      { r: 0, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 1, c: 1, type: 'BLOCK' },
      { r: 2, c: 1, type: 'GND', label: 'GND' },
      { r: 2, c: 3, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'DIODE', count: 1 },
      { type: 'WIRE_CORNER', count: 2 }
    ],
    solution: [
      { r: 0, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 0, c: 2, type: 'WIRE_CORNER', rot: 2 },
      { r: 1, c: 2, type: 'DIODE', rot: 1 },
      { r: 2, c: 2, type: 'WIRE_CORNER', rot: 0 }
    ],
    lesson: {
      concept: 'Polarity & Reverse Protection',
      summary: 'Combining resistors and diodes controls both voltage level and flow direction.',
      takeaway: 'Diodes keep current moving forward into the load without back-feeding.',
      realWorld: 'Solar panels use blocking diodes so batteries don’t discharge back into the panel at night.',
      formula: 'Safe + Polarized Flow'
    }
  },
  {
    id: 19,
    chapter: 'diodes',
    title: 'Master Switch',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 3,
    cols: 4,
    parMoves: 2,
    prompt: 'Wire the circuit and tap the Switch on the board to close it!',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 1, c: 2, type: 'SWITCH', rot: 0, closed: false },
      { r: 1, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [{ type: 'WIRE_LINE', count: 1 }],
    solution: [
      { r: 1, c: 1, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 2, type: 'SWITCH', rot: 0, closed: true }
    ],
    lesson: {
      concept: 'Switches & Open Circuits',
      summary: 'A switch is a mechanical gap that you can open or close to control when current flows.',
      takeaway: 'Open switch = no current. Closed switch = complete circuit.',
      realWorld: 'Every button, keyboard key, and power toggle is a tiny switch.',
      formula: 'Closed = ON, Open = OFF'
    }
  },
  {
    id: 20,
    chapter: 'diodes',
    title: 'Dual Power Bridge',
    difficulty: 'Hard',
    mode: 'analog',
    rows: 5,
    cols: 5,
    parMoves: 5,
    prompt: 'Power both LEDs safely: 9V needs a Resistor, and both rails cross at the Bridge.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 0, c: 2, type: 'BATTERY', voltage: 3, ports: [2], label: '3V' },
      { r: 1, c: 4, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' },
      { r: 4, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [0], label: '3V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_CROSS', count: 1 },
      { type: 'DIODE', count: 2 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_CROSS', rot: 0 },
      { r: 1, c: 3, type: 'DIODE', rot: 0 },
      { r: 2, c: 2, type: 'DIODE', rot: 1 },
      { r: 3, c: 2, type: 'WIRE_LINE', rot: 0 }
    ],
    lesson: {
      concept: 'Multi-Rail Power Routing',
      summary: 'Real devices run multiple voltage rails (like 9V motors and 3V chips) on the same board.',
      takeaway: 'Insulated bridges keep separate voltage rails isolated while resistors and diodes protect each load.',
      realWorld: 'Laptop motherboards manage 19V, 5V, 3.3V, and 1V rails simultaneously.',
      formula: 'Rail A (9V→4V) ⟂ Rail B (3V)'
    }
  },
  {
    id: 21,
    chapter: 'diodes',
    title: 'Switched Guard',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 3,
    cols: 5,
    parMoves: 3,
    prompt: 'Protect the LED from 9V with a Resistor, and close the Switch!',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 1, c: 2, type: 'SWITCH', rot: 0, closed: false },
      { r: 1, c: 4, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 1, c: 2, type: 'SWITCH', rot: 0, closed: true },
      { r: 1, c: 3, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'Switched Protected Load',
      summary: 'A switch controls power delivery while a series resistor ensures the load is safe the moment it turns on.',
      takeaway: 'Inrush current hits immediately when a switch closes—protection must already be in series.',
      realWorld: 'Flashlights pair a mechanical switch with a current-limiting resistor or driver.',
      formula: '9V → [R] → [SW] → LED'
    }
  },
  {
    id: 22,
    chapter: 'diodes',
    title: 'Twin Switches',
    difficulty: 'Normal',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 4,
    prompt: 'Split 3V to both branches and close both Switches to light both LEDs.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 0, c: 2, type: 'SWITCH', rot: 0, closed: false },
      { r: 0, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' },
      { r: 2, c: 2, type: 'SWITCH', rot: 0, closed: false },
      { r: 2, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_TEE', count: 1 },
      { type: 'WIRE_CORNER', count: 2 }
    ],
    solution: [
      { r: 1, c: 1, type: 'WIRE_TEE', rot: 3 },
      { r: 0, c: 1, type: 'WIRE_CORNER', rot: 1 },
      { r: 0, c: 2, type: 'SWITCH', rot: 0, closed: true },
      { r: 2, c: 1, type: 'WIRE_CORNER', rot: 0 },
      { r: 2, c: 2, type: 'SWITCH', rot: 0, closed: true }
    ],
    lesson: {
      concept: 'Independent Branch Switching',
      summary: 'Placing a switch in each parallel branch lets you turn each load on or off independently.',
      takeaway: 'Opening one branch switch does not interrupt current to the other parallel branch.',
      realWorld: 'Your home’s breaker panel and room light switches control each parallel branch separately.',
      formula: 'Branch A (SW₁) ∥ Branch B (SW₂)'
    }
  },
  {
    id: 23,
    chapter: 'diodes',
    title: 'Diode Split',
    difficulty: 'Hard',
    mode: 'analog',
    rows: 4,
    cols: 4,
    parMoves: 4,
    prompt: 'Split 3V through a T-Junction and orient both Diodes toward the LEDs.',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 3, ports: [1], label: '3V' },
      { r: 0, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' },
      { r: 2, c: 3, type: 'LED', minV: 2, maxV: 4, ports: [3], label: '3V' }
    ],
    tray: [
      { type: 'WIRE_TEE', count: 1 },
      { type: 'WIRE_CORNER', count: 2 },
      { type: 'DIODE', count: 2 }
    ],
    solution: [
      { r: 1, c: 1, type: 'WIRE_TEE', rot: 3 },
      { r: 0, c: 1, type: 'WIRE_CORNER', rot: 1 },
      { r: 0, c: 2, type: 'DIODE', rot: 0 },
      { r: 2, c: 1, type: 'WIRE_CORNER', rot: 0 },
      { r: 2, c: 2, type: 'DIODE', rot: 0 }
    ],
    lesson: {
      concept: 'Diode Isolation',
      summary: 'Putting a diode on each branch prevents one branch from back-feeding into the other.',
      takeaway: 'Diodes act as one-way check valves in multi-branch power distribution.',
      realWorld: 'Backup battery circuits use dual diodes ("diode OR-ing") to switch seamlessly between wall power and battery.',
      formula: 'Branch A (→|─) ∥ Branch B (→|─)'
    }
  },
  {
    id: 24,
    chapter: 'diodes',
    title: 'Protected Bus',
    difficulty: 'Hard',
    mode: 'analog',
    rows: 5,
    cols: 5,
    parMoves: 6,
    prompt: 'Combine Resistor, Diode, Bridge, and Switch to power both LEDs safely!',
    fixed: [
      { r: 1, c: 0, type: 'BATTERY', voltage: 9, ports: [1], label: '9V' },
      { r: 0, c: 2, type: 'BATTERY', voltage: 3, ports: [2], label: '3V' },
      { r: 1, c: 3, type: 'SWITCH', rot: 0, closed: false },
      { r: 1, c: 4, type: 'LED', minV: 2, maxV: 5, ports: [3], label: '3-5V' },
      { r: 4, c: 2, type: 'LED', minV: 2, maxV: 4, ports: [0], label: '3V' }
    ],
    tray: [
      { type: 'RESISTOR', count: 1 },
      { type: 'WIRE_CROSS', count: 1 },
      { type: 'DIODE', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'RESISTOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_CROSS', rot: 0 },
      { r: 1, c: 3, type: 'SWITCH', rot: 0, closed: true },
      { r: 2, c: 2, type: 'DIODE', rot: 1 },
      { r: 3, c: 2, type: 'WIRE_LINE', rot: 0 }
    ],
    lesson: {
      concept: 'Complete Analog Subsystem',
      summary: 'Real-world power stages combine current limiting, polarity protection, switching, and isolation.',
      takeaway: 'Every analog component has a clear job: wire routes, resistor limits, diode directs, switch controls.',
      realWorld: 'USB-C power delivery boards use all four mechanisms to safely charge phones and laptops.',
      formula: 'R + Diode + SW + Bridge'
    }
  },

  // ================= CHAPTER 4: DIGITAL LOGIC GATES (25–32) =================
  {
    id: 25,
    chapter: 'gates',
    title: 'Flip the Signal',
    difficulty: 'Normal',
    mode: 'logic',
    rows: 3,
    cols: 4,
    parMoves: 2,
    prompt: 'Input A is 0 (LOW), but OUT needs 1 (HIGH). Use a NOT Gate!',
    fixed: [
      { r: 1, c: 0, type: 'INPUT', value: 0, ports: [1], label: 'A=0' },
      { r: 1, c: 3, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_NOT', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_NOT', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'The NOT Gate (Inverter)',
      summary: 'Digital circuits represent data as 1 (HIGH) and 0 (LOW). A NOT gate flips 0 to 1, and 1 to 0.',
      takeaway: 'Inverting a signal is the simplest digital operation.',
      realWorld: 'Used for active-low reset buttons and inverting enable signals inside CPUs.',
      formula: 'NOT 0 = 1,  NOT 1 = 0'
    }
  },
  {
    id: 26,
    chapter: 'gates',
    title: 'Both Required',
    difficulty: 'Normal',
    mode: 'logic',
    rows: 4,
    cols: 4,
    parMoves: 2,
    prompt: 'Combine A=1 and B=1 with an AND Gate to output 1.',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 1, ports: [0], label: 'B=1' },
      { r: 1, c: 3, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_AND', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_AND', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'The AND Gate',
      summary: 'An AND gate outputs 1 only when BOTH of its inputs are 1. If either input is 0, it outputs 0.',
      takeaway: 'Think of AND as two switches in series: both must be ON.',
      realWorld: 'Safety interlocks (e.g., microwave only runs if timer > 0 AND door is closed).',
      formula: '1 AND 1 = 1'
    }
  },
  {
    id: 27,
    chapter: 'gates',
    title: 'Either Works',
    difficulty: 'Normal',
    mode: 'logic',
    rows: 4,
    cols: 4,
    parMoves: 2,
    prompt: 'A is 0 and B is 1. Use an OR Gate to output 1.',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 0, ports: [2], label: 'A=0' },
      { r: 2, c: 1, type: 'INPUT', value: 1, ports: [0], label: 'B=1' },
      { r: 1, c: 3, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_OR', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_OR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'The OR Gate',
      summary: 'An OR gate outputs 1 whenever AT LEAST ONE input is 1.',
      takeaway: 'Think of OR as two switches in parallel: closing either one turns the lamp on.',
      realWorld: 'Doorbell systems where pressing either the front OR back button rings the chime.',
      formula: '0 OR 1 = 1'
    }
  },
  {
    id: 28,
    chapter: 'gates',
    title: 'Odd One Out',
    difficulty: 'Hard',
    mode: 'logic',
    rows: 4,
    cols: 4,
    parMoves: 2,
    prompt: 'A=1 and B=0 are different. Use an XOR Gate to detect the difference!',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 0, ports: [0], label: 'B=0' },
      { r: 1, c: 3, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_XOR', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_XOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'The XOR Gate (Exclusive OR)',
      summary: 'XOR outputs 1 only when its two inputs are DIFFERENT (one is 1 and the other is 0).',
      takeaway: 'If both inputs are 1 (or both are 0), XOR outputs 0.',
      realWorld: 'XOR is the core of binary addition and error-checking (parity bits) in RAM.',
      formula: '1 XOR 0 = 1,  1 XOR 1 = 0'
    }
  },
  {
    id: 29,
    chapter: 'gates',
    title: 'NAND Lock',
    difficulty: 'Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 3,
    prompt: 'Chain an AND Gate into a NOT Gate to build a NAND circuit (1 NAND 1 = 0).',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 1, ports: [0], label: 'B=1' },
      { r: 1, c: 4, type: 'PROBE', target: 0, ports: [3], label: 'NAND' }
    ],
    tray: [
      { type: 'GATE_AND', count: 1 },
      { type: 'GATE_NOT', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_AND', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'GATE_NOT', rot: 0 }
    ],
    lesson: {
      concept: 'The Universal NAND Gate',
      summary: 'Connecting AND into NOT creates NAND ("Not AND"), which outputs 0 only when both inputs are 1.',
      takeaway: 'NAND is a "universal gate"—every computer chip in history can be built from NAND gates alone!',
      realWorld: 'Flash memory (SSDs, USB drives) is literally called NAND Flash.',
      formula: 'NAND = NOT (A AND B)'
    }
  },
  {
    id: 30,
    chapter: 'gates',
    title: 'Double Inversion',
    difficulty: 'Normal',
    mode: 'logic',
    rows: 3,
    cols: 5,
    parMoves: 3,
    prompt: 'Chain two NOT Gates together to restore A=1 back to 1 (a digital Buffer).',
    fixed: [
      { r: 1, c: 0, type: 'INPUT', value: 1, ports: [1], label: 'A=1' },
      { r: 1, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_NOT', count: 2 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_NOT', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'GATE_NOT', rot: 0 }
    ],
    lesson: {
      concept: 'Double Negation (Buffer)',
      summary: 'Inverting a signal twice restores its original value: NOT(NOT A) = A.',
      takeaway: 'Even though the logic value doesn’t change, two inverters boost weak signals along long wires.',
      realWorld: 'Clock distribution trees in CPUs use inverter pairs as repeaters to keep signals sharp.',
      formula: 'NOT (NOT A) = A'
    }
  },
  {
    id: 31,
    chapter: 'gates',
    title: 'NOR Gate',
    difficulty: 'Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 3,
    prompt: 'Build NOR by chaining an OR Gate into a NOT Gate (0 NOR 0 = 1).',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 0, ports: [2], label: 'A=0' },
      { r: 2, c: 1, type: 'INPUT', value: 0, ports: [0], label: 'B=0' },
      { r: 1, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'NOR' }
    ],
    tray: [
      { type: 'GATE_OR', count: 1 },
      { type: 'GATE_NOT', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_OR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'GATE_NOT', rot: 0 }
    ],
    lesson: {
      concept: 'The Universal NOR Gate',
      summary: 'NOR ("Not OR") outputs 1 only when BOTH inputs are 0. Like NAND, NOR is also a universal gate.',
      takeaway: 'A NOR gate acts as an "all-off detector" that goes HIGH only when every input is LOW.',
      realWorld: 'The Apollo Guidance Computer that landed astronauts on the Moon was built entirely from NOR gates!',
      formula: 'NOR = NOT (A OR B)'
    }
  },
  {
    id: 32,
    chapter: 'gates',
    title: 'XNOR Match',
    difficulty: 'Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 3,
    prompt: 'Chain XOR into NOT to build XNOR — it outputs 1 when A and B are EQUAL!',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 1, ports: [0], label: 'B=1' },
      { r: 1, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'EQ' }
    ],
    tray: [
      { type: 'GATE_XOR', count: 1 },
      { type: 'GATE_NOT', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_XOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'GATE_NOT', rot: 0 }
    ],
    lesson: {
      concept: 'The XNOR Equality Comparator',
      summary: 'Inverting XOR produces XNOR, which outputs 1 whenever both inputs match (0=0 or 1=1).',
      takeaway: 'XOR checks "are they different?", while XNOR checks "are they equal?".',
      realWorld: 'CPU comparators use XNOR gates to check if two binary numbers or memory addresses are identical.',
      formula: 'XNOR = NOT (A ⊕ B)'
    }
  },

  // ================= CHAPTER 5: COMBINATIONAL MASTERY (33–40) =================
  {
    id: 33,
    chapter: 'combo',
    title: 'Inverted Guard',
    difficulty: 'Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 4,
    prompt: 'Output 1 only when A=1 AND B=0 (invert B first!).',
    fixed: [
      { r: 0, c: 2, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 0, type: 'INPUT', value: 0, ports: [1], label: 'B=0' },
      { r: 1, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_NOT', count: 1 },
      { type: 'GATE_AND', count: 1 },
      { type: 'WIRE_CORNER', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 2, c: 1, type: 'GATE_NOT', rot: 0 },
      { r: 2, c: 2, type: 'WIRE_CORNER', rot: 3 },
      { r: 1, c: 2, type: 'GATE_AND', rot: 0 },
      { r: 1, c: 3, type: 'WIRE_LINE', rot: 1 }
    ],
    lesson: {
      concept: 'Conditional Logic (A AND NOT B)',
      summary: 'Inverting one input before an AND gate lets a circuit check "A is active while B is off".',
      takeaway: 'Combinational logic chains simple gates to evaluate complex conditions instantaneously.',
      realWorld: 'Car airbags check: (Impact=1) AND (NOT SeatbeltFault).',
      formula: 'OUT = A AND (NOT B)'
    }
  },
  {
    id: 34,
    chapter: 'combo',
    title: 'Signal Crossroads',
    difficulty: 'Very Hard',
    mode: 'logic',
    rows: 5,
    cols: 5,
    parMoves: 6,
    prompt: 'Cross signals A and B with the Bridge, then compute A OR (B XOR C).',
    fixed: [
      { r: 1, c: 1, type: 'INPUT', value: 1, ports: [1], label: 'A=1' },
      { r: 0, c: 2, type: 'INPUT', value: 0, ports: [2], label: 'B=0' },
      { r: 4, c: 2, type: 'INPUT', value: 1, ports: [0], label: 'C=1' },
      { r: 2, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'WIRE_CROSS', count: 1 },
      { type: 'WIRE_CORNER', count: 2 },
      { type: 'WIRE_LINE', count: 1 },
      { type: 'GATE_XOR', count: 1 },
      { type: 'GATE_OR', count: 1 }
    ],
    solution: [
      { r: 1, c: 2, type: 'WIRE_CROSS', rot: 0 },
      { r: 1, c: 3, type: 'WIRE_CORNER', rot: 2 },
      { r: 2, c: 2, type: 'WIRE_LINE', rot: 0 },
      { r: 3, c: 2, type: 'GATE_XOR', rot: 0 },
      { r: 3, c: 3, type: 'WIRE_CORNER', rot: 3 },
      { r: 2, c: 3, type: 'GATE_OR', rot: 0 }
    ],
    lesson: {
      concept: 'Bus Routing & Multi-Stage Logic',
      summary: 'Multi-stage circuits pass outputs from one gate into another while insulated bridges keep signal buses clean.',
      takeaway: 'Breaking a big expression into small gate stages is how hardware engineers design processors.',
      realWorld: 'Arithmetic Logic Units (ALUs) inside CPUs route dozens of bit-lines across multi-layer buses.',
      formula: 'OUT = A OR (B XOR C)'
    }
  },
  {
    id: 35,
    chapter: 'combo',
    title: 'Half-Adder Core',
    difficulty: 'Very Hard',
    mode: 'logic',
    rows: 5,
    cols: 5,
    parMoves: 8,
    prompt: 'Add binary 1 + 1! Route A and B to both XOR (SUM=0) and AND (CARRY=1).',
    fixed: [
      { r: 1, c: 0, type: 'INPUT', value: 1, ports: [1], label: 'A=1' },
      { r: 1, c: 4, type: 'INPUT', value: 1, ports: [3], label: 'B=1' },
      { r: 2, c: 2, type: 'PROBE', target: 0, ports: [0], label: 'SUM' },
      { r: 4, c: 2, type: 'PROBE', target: 1, ports: [0], label: 'CARRY' }
    ],
    tray: [
      { type: 'WIRE_TEE', count: 2 },
      { type: 'WIRE_LINE', count: 2 },
      { type: 'WIRE_CORNER', count: 2 },
      { type: 'GATE_XOR', count: 1 },
      { type: 'GATE_AND', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'WIRE_TEE', rot: 2 },
      { r: 1, c: 2, type: 'GATE_XOR', rot: 1 },
      { r: 1, c: 3, type: 'WIRE_TEE', rot: 2 },
      { r: 2, c: 1, type: 'WIRE_LINE', rot: 0 },
      { r: 2, c: 3, type: 'WIRE_LINE', rot: 0 },
      { r: 3, c: 1, type: 'WIRE_CORNER', rot: 0 },
      { r: 3, c: 2, type: 'GATE_AND', rot: 1 },
      { r: 3, c: 3, type: 'WIRE_CORNER', rot: 3 }
    ],
    lesson: {
      concept: 'The Binary Half-Adder',
      summary: 'You just built a real CPU building block! Adding 1 + 1 in binary equals 10: SUM = 0 (XOR) and CARRY = 1 (AND).',
      takeaway: 'Every calculator and computer adds numbers by chaining Half-Adders and Full-Adders together.',
      realWorld: 'A modern 64-bit CPU contains thousands of adder circuits performing billions of additions per second.',
      formula: 'SUM = A⊕B,  CARRY = A·B'
    }
  },
  {
    id: 36,
    chapter: 'combo',
    title: 'Three-Input AND',
    difficulty: 'Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 4,
    prompt: 'Cascade two AND Gates to check that A=1, B=1, AND C=1 are all HIGH.',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 1, ports: [0], label: 'B=1' },
      { r: 3, c: 3, type: 'INPUT', value: 1, ports: [0], label: 'C=1' },
      { r: 2, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_AND', count: 2 },
      { type: 'WIRE_LINE', count: 1 },
      { type: 'WIRE_CORNER', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_AND', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'WIRE_CORNER', rot: 2 },
      { r: 2, c: 3, type: 'GATE_AND', rot: 0 }
    ],
    lesson: {
      concept: 'Cascaded Multi-Input AND',
      summary: 'Chaining two 2-input AND gates creates a 3-input AND: (A AND B) AND C.',
      takeaway: 'Because AND is associative, you can combine any number of conditions in a tree.',
      realWorld: 'Address decoders in memory chips use wide AND trees to select one exact memory cell.',
      formula: 'OUT = (A · B) · C'
    }
  },
  {
    id: 37,
    chapter: 'combo',
    title: 'Three-Input OR',
    difficulty: 'Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 4,
    prompt: 'Cascade two OR Gates so any HIGH input (C=1) triggers OUT=1.',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 0, ports: [2], label: 'A=0' },
      { r: 2, c: 1, type: 'INPUT', value: 0, ports: [0], label: 'B=0' },
      { r: 3, c: 3, type: 'INPUT', value: 1, ports: [0], label: 'C=1' },
      { r: 2, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_OR', count: 2 },
      { type: 'WIRE_LINE', count: 1 },
      { type: 'WIRE_CORNER', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_OR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'WIRE_CORNER', rot: 2 },
      { r: 2, c: 3, type: 'GATE_OR', rot: 0 }
    ],
    lesson: {
      concept: 'Cascaded Multi-Input OR',
      summary: 'Chaining OR gates combines multiple alert or trigger lines into a single output.',
      takeaway: 'Even if A and B are 0, C=1 propagates through the final OR stage.',
      realWorld: 'Interrupt controllers (IRQs) OR together signals from USB, keyboard, and network cards to wake the CPU.',
      formula: 'OUT = (A + B) + C'
    }
  },
  {
    id: 38,
    chapter: 'combo',
    title: 'Override Logic',
    difficulty: 'Very Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 4,
    prompt: 'Compute (A AND B) OR C so C=1 overrides the failing A·B check.',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 0, ports: [0], label: 'B=0' },
      { r: 3, c: 3, type: 'INPUT', value: 1, ports: [0], label: 'C=1' },
      { r: 2, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_AND', count: 1 },
      { type: 'GATE_OR', count: 1 },
      { type: 'WIRE_LINE', count: 1 },
      { type: 'WIRE_CORNER', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_AND', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'WIRE_CORNER', rot: 2 },
      { r: 2, c: 3, type: 'GATE_OR', rot: 0 }
    ],
    lesson: {
      concept: 'Sum-of-Products (AND-OR)',
      summary: 'Combining AND into OR lets an override signal (C) activate the output even when (A AND B) is 0.',
      takeaway: 'Any Boolean truth table can be written as a Sum-of-Products (AND gates feeding an OR gate).',
      realWorld: 'Programmable Logic Arrays (PLAs) inside chips are built from an AND plane feeding an OR plane.',
      formula: 'OUT = (A · B) + C'
    }
  },
  {
    id: 39,
    chapter: 'combo',
    title: '3-Bit Parity Check',
    difficulty: 'Very Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 4,
    prompt: 'Chain two XOR Gates to compute 3-bit odd parity: (1 XOR 1) XOR 1 = 1.',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 1, ports: [0], label: 'B=1' },
      { r: 3, c: 3, type: 'INPUT', value: 1, ports: [0], label: 'C=1' },
      { r: 2, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'PAR' }
    ],
    tray: [
      { type: 'GATE_XOR', count: 2 },
      { type: 'WIRE_LINE', count: 1 },
      { type: 'WIRE_CORNER', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_XOR', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'WIRE_CORNER', rot: 2 },
      { r: 2, c: 3, type: 'GATE_XOR', rot: 0 }
    ],
    lesson: {
      concept: 'Odd Parity Error Detection',
      summary: 'Chaining XOR gates counts whether an odd number of inputs are 1—here three 1s produce parity 1.',
      takeaway: 'If any single bit flips due to noise, the XOR parity output flips immediately!',
      realWorld: 'ECC server memory (RAM) and Ethernet packets use XOR parity trees to detect corrupted data.',
      formula: 'PAR = A ⊕ B ⊕ C'
    }
  },
  {
    id: 40,
    chapter: 'combo',
    title: 'Switched Logic Bus',
    difficulty: 'Very Hard',
    mode: 'logic',
    rows: 4,
    cols: 5,
    parMoves: 3,
    prompt: 'Compute A AND B, wire it to the output Switch, and close the Switch!',
    fixed: [
      { r: 0, c: 1, type: 'INPUT', value: 1, ports: [2], label: 'A=1' },
      { r: 2, c: 1, type: 'INPUT', value: 1, ports: [0], label: 'B=1' },
      { r: 1, c: 3, type: 'SWITCH', rot: 0, closed: false },
      { r: 1, c: 4, type: 'PROBE', target: 1, ports: [3], label: 'OUT' }
    ],
    tray: [
      { type: 'GATE_AND', count: 1 },
      { type: 'WIRE_LINE', count: 1 }
    ],
    solution: [
      { r: 1, c: 1, type: 'GATE_AND', rot: 0 },
      { r: 1, c: 2, type: 'WIRE_LINE', rot: 1 },
      { r: 1, c: 3, type: 'SWITCH', rot: 0, closed: true }
    ],
    lesson: {
      concept: 'Gated Output Enable',
      summary: 'Placing a switch after a logic gate acts like an Output Enable—disconnecting or passing the computed bit.',
      takeaway: 'Digital buses share wires between many chips by enabling only one output driver at a time.',
      realWorld: 'Tri-state buffers inside CPUs use an Enable line to connect or isolate registers from the data bus.',
      formula: 'OUT = EN ? (A · B) : Hi-Z'
    }
  }
];
