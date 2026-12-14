export const GEAR_SIZES = Object.freeze({
  XS: { radius: 12, teeth: 8, color: '#f28e47' },
  S: { radius: 18, teeth: 12, color: '#4bbce9' },
  M: { radius: 24, teeth: 16, color: '#ff5986' },
  L: { radius: 30, teeth: 20, color: '#77dea7' },
  XL: { radius: 36, teeth: 24, color: '#a491f4' }
});

const ringGear = { radius: 66, teeth: 44, color: '#72d6ab', ring: true };
export const gearStages = gear => gear ? gear.split('/').map(size => size === 'R' ? ringGear : GEAR_SIZES[size]) : [];
export const gearRadius = gear => Math.max(...gearStages(gear).map(stage => stage.radius), 0);
export const pulleyStage = (gear, rim = 0) => gearStages(gear)[rim];

export function gearContact(distance, a, b, meshTolerance = .35, collisionTolerance = .35) {
  const error = distance - a - b;
  if (error < -collisionTolerance) return 'collision';
  if (Math.abs(error) <= meshTolerance) return 'mesh';
  return 'gap';
}

function shaftContact(distance, first, second, meshTolerance, collisionTolerance) {
  const a = first[0], b = second[0];
  if (a.ring && b.ring) {
    return { collision: distance < a.radius + b.radius + 14, ratio: 0 };
  }
  if (a.ring || b.ring) {
    const ring = a.ring ? a : b;
    const pinion = a.ring ? b : a;
    const clearance = ring.radius - distance - pinion.radius;
    if (Math.abs(clearance) <= meshTolerance) return { collision: false, ratio: a.teeth / b.teeth, flip: 1 };
    return { collision: clearance < -collisionTolerance && distance - pinion.radius < ring.radius + 7, ratio: 0 };
  }
  // Two compound bases cannot pass through one another to reach the smaller rims.
  if (first.length > 1 && second.length > 1) {
    const contact = gearContact(distance, a.radius, b.radius, meshTolerance, collisionTolerance);
    return { collision: contact === 'collision', ratio: contact === 'mesh' ? a.teeth / b.teeth : 0, flip: -1 };
  }
  let ratio = 0;
  for (const a of first) {
    for (const b of second) {
      if (gearContact(distance, a.radius, b.radius, meshTolerance, collisionTolerance) !== 'mesh') continue;
      const speed = a.teeth / b.teeth;
      if (ratio && Math.abs(ratio - speed) > .001) return { collision: true, ratio: 0 };
      ratio = speed;
    }
  }
  const collision = !ratio && distance < first[0].radius + second[0].radius - collisionTolerance;
  return { collision, ratio, flip: -1 };
}

export function compileClock(level) {
  const { shafts, meshTolerance = .35, collisionTolerance = .35 } = level;
  const types = new Set([...level.tray, ...shafts.map(shaft => shaft.fixed).filter(Boolean)]);
  const stages = new Map([...types].map(type => [type, gearStages(type)]));
  const pairs = shafts.map((shaft, i) => shafts.map((other, j) => {
    if (i === j) return null;
    const distance = Math.hypot(shaft.x - other.x, shaft.y - other.y);
    return new Map([...types].map(first => [first, new Map([...types].map(second => [
      second, shaftContact(distance, stages.get(first), stages.get(second), meshTolerance, collisionTolerance)
    ]))]));
  }));
  return { level, pairs };
}

const occupiedTypes = ({ level }, placement) => level.shafts.map((shaft, i) => shaft.fixed || level.tray[placement[i]] || null);
const contactAt = (clock, i, j, a, b) => clock.pairs[i][j].get(a).get(b);

export function evaluateClock(clock, placement, { ignoreDirection = false, geometryOnly = false } = {}) {
  const { level } = clock;
  const types = occupiedTypes(clock, placement);
  const links = types.map(() => []);
  const collisions = [];
  types.forEach((a, i) => {
    if (!a) return;
    for (let j = i + 1; j < types.length; j++) {
      if (!types[j]) continue;
      const { collision, ratio, flip } = contactAt(clock, i, j, a, types[j]);
      if (collision) collisions.push([i, j]);
      if (ratio) {
        links[i].push([j, ratio, flip]);
        links[j].push([i, 1 / ratio, flip]);
      }
    }
  });
  for (const [from, to, crossed, rims] of level.belts ?? []) {
    if (!types[from] || !types[to]) continue;
    const drive = pulleyStage(types[from], rims?.[0]);
    const driven = pulleyStage(types[to], rims?.[1]);
    if (!drive || !driven) continue;
    const ratio = drive.teeth / driven.teeth;
    const flip = crossed ? -1 : 1;
    links[from].push([to, ratio, flip]);
    links[to].push([from, 1 / ratio, flip]);
  }

  const motion = Array(types.length).fill(null);
  let jammed = false;
  function propagate(root, direction, powered) {
    const queue = [root];
    motion[root] = { direction, speed: 1, powered };
    for (let slot = 0; slot < queue.length; slot++) {
      const from = queue[slot];
      for (const [to, ratio, directionChange] of links[from]) {
        const nextDirection = directionChange * motion[from].direction;
        if (motion[to]) {
          if (motion[to].direction !== nextDirection) jammed = true;
          continue;
        }
        motion[to] = { direction: nextDirection, speed: motion[from].speed * ratio, powered };
        queue.push(to);
      }
    }
  }

  level.shafts.forEach((shaft, i) => {
    if (!shaft.source) return;
    if (!motion[i]) propagate(i, shaft.source, true);
    else if (motion[i].direction !== shaft.source) jammed = true;
  });
  types.forEach((type, i) => {
    if (type && !motion[i]) propagate(i, 1, false);
  });

  const outputs = level.outputs.map(({ shaft, direction, pace, syncWith }) => {
    const state = motion[shaft];
    const directionMatches = !direction || state?.direction === direction;
    const reference = motion[syncWith];
    const paceMatches = pace === 'match' ? reference?.powered === true &&
      Math.abs(state?.speed - reference.speed) <= reference.speed * .035 :
      !pace || (pace === 'fast' ? state?.speed > 1.1 : state?.speed < .9);
    return { shaft, powered: state?.powered === true, matches: directionMatches && paceMatches, directionMatches, paceMatches };
  });
  const filled = level.shafts.every((shaft, i) => shaft.optional || types[i]);
  const stopped = level.shafts.every((shaft, i) => !shaft.stop || !motion[i]?.powered);
  const clutchesMatch = level.shafts.every((shaft, i) => !shaft.clutch || !motion[i]?.powered || motion[i].direction === shaft.clutch);
  const inBudget = !level.gearLimit || placement.filter(item => item != null).length <= level.gearLimit;
  const reason = collisions.length ? 'collision' : jammed ? 'jam' : !geometryOnly && !clutchesMatch ? 'clutch' : !filled ? 'missing' :
    outputs.some(output => !output.powered) ? 'gap' :
    !geometryOnly && !inBudget ? 'budget' : !geometryOnly && !stopped ? 'stop' :
    !ignoreDirection && outputs.some(output => !output.directionMatches) ? 'direction' :
    !geometryOnly && outputs.some(output => !output.paceMatches) ? 'pace' : null;
  return { solved: !reason, reason, motion, links, outputs, collisions, stopped, inBudget, clutchesMatch };
}

export function placementProblem(clock, placement, shaftIndex, item) {
  const { level } = clock;
  const shaft = level.shafts[shaftIndex];
  const type = level.tray[item];
  if (!shaft || shaft.fixed || !type || (shaft.sizes && !shaft.sizes.includes(type))) return 'incompatible';

  const occupied = occupiedTypes(clock, placement);
  const current = placement.indexOf(item);
  if (current >= 0) occupied[current] = null;
  if (occupied.some((other, j) => other && j !== shaftIndex && contactAt(clock, shaftIndex, j, type, other).collision)) {
    return 'collision';
  }

  if (level.belts?.some(([from,to,,rims]) => (shaftIndex === from && pulleyStage(type, rims?.[0])) ||
    (shaftIndex === to && pulleyStage(type, rims?.[1])))) return null;

  const options = new Set(level.tray.filter((_, i) => i !== item));
  const touches = occupied.some((other, j) => {
    if (j === shaftIndex) return false;
    if (other && contactAt(clock, shaftIndex, j, type, other).ratio) return true;
    const neighbour = level.shafts[j];
    return !neighbour.fixed && [...options].some(candidate => (!neighbour.sizes || neighbour.sizes.includes(candidate)) &&
      contactAt(clock, shaftIndex, j, type, candidate).ratio);
  });
  return touches ? null : 'gap';
}

export class GearRound {
  constructor(level) {
    this.clock = compileClock(level);
    this.level = level;
    this.reset();
  }

  reset() {
    this.placement = this.level.shafts.map(() => null);
    this.history = [];
    this.locked = false;
  }

  place(shaft, item) {
    if (this.locked) return 'locked';
    if (this.placement[shaft] === item && Number.isInteger(item)) return null;
    const problem = placementProblem(this.clock, this.placement, shaft, item);
    if (problem) return problem;
    this.history.push(this.placement);
    this.placement = this.placement.map((value, index) => index === shaft ? item : value === item ? null : value);
    return null;
  }

  remove(shaft) {
    if (this.locked || this.placement[shaft] == null) return false;
    this.history.push(this.placement);
    this.placement = this.placement.map((value, i) => i === shaft ? null : value);
    return true;
  }

  undo() {
    if (this.locked || !this.history.length) return false;
    this.placement = this.history.pop();
    return true;
  }

  evaluate() {
    return evaluateClock(this.clock, this.placement);
  }
}

export function solveClock(level, clock = compileClock(level), {firstOnly = false} = {}) {
  const occupied = occupiedTypes(clock, []);
  const shafts = level.shafts.map((shaft, index) => ({ shaft, index })).filter(entry => !entry.shaft.fixed);
  shafts.sort((a, b) => Number(Boolean(a.shaft.optional)) - Number(Boolean(b.shaft.optional)));
  const placement = level.shafts.map(() => null);
  const used = new Set();
  const starts = new Set();
  const directions = new Set();
  const routes = new Set();
  const wrongRoutes = new Set();
  const forbiddenRoutes = new Set();
  const overBudgetRoutes = new Set();
  const clutchRoutes = new Set();
  const paceRepairs = new Set();
  const poweredChoices = shafts.map(() => new Set());
  let solutions = 0;
  let minPlaced = Infinity;
  let solution = null;
  let leaves = 0;

  function visit(depth) {
    if (firstOnly && solution) return;
    if (depth === shafts.length) {
      leaves++;
      const result = evaluateClock(clock, placement, { ignoreDirection: true, geometryOnly: true });
      if (!result.solved) return;
      const route = shafts.filter(({ index }) => result.motion[index]?.powered).map(({ index }) => index).join(',');
      directions.add(result.outputs.map(output => result.motion[output.shaft].direction).join(','));
      const correctDirection = result.outputs.every(output => output.directionMatches);
      const correctPace = result.outputs.every(output => output.paceMatches);
      if (result.inBudget) {
        shafts.forEach(({ index }, slot) => {
          const type = result.motion[index]?.powered ? level.tray[placement[index]] : null;
          poweredChoices[slot].add(type);
        });
      }
      if (!result.stopped && result.inBudget && correctDirection && correctPace && result.clutchesMatch) forbiddenRoutes.add(route);
      if (!result.inBudget && result.stopped && correctDirection && correctPace && result.clutchesMatch) overBudgetRoutes.add(route);
      if (!correctDirection && result.inBudget && result.stopped && correctPace && result.clutchesMatch) wrongRoutes.add(route);
      if (!result.clutchesMatch && result.inBudget && result.stopped && correctDirection && correctPace) clutchRoutes.add(route);
      if (!correctPace && result.inBudget && result.stopped && correctDirection && result.clutchesMatch) {
        paceRepairs.add(placement.map(item => level.tray[item] ?? '').join(','));
      }
      if (!result.stopped || !result.inBudget || !correctDirection || !correctPace || !result.clutchesMatch) return;
      routes.add(route);
      solutions++;
      for (const { index } of shafts) {
        if (placement[index] !== null) starts.add(index + ':' + level.tray[placement[index]]);
      }
      if (used.size < minPlaced) {
        minPlaced = used.size;
        solution = [...placement];
      }
      return;
    }

    const { shaft, index } = shafts[depth];
    if (shaft.optional) visit(depth + 1);
    const tried = new Set();
    level.tray.forEach((type, item) => {
      if (used.has(item) || tried.has(type) || (shaft.sizes && !shaft.sizes.includes(type))) return;
      tried.add(type);
      if (occupied.some((other, j) => other && j !== index && contactAt(clock, index, j, type, other).collision)) return;
      occupied[index] = type;
      placement[index] = item;
      used.add(item);
      visit(depth + 1);
      used.delete(item);
      occupied[index] = placement[index] = null;
    });
  }

  visit(0);
  return { solutions, minPlaced, solution, leaves, directionVariants: directions.size, productivePairs: starts.size,
    routes: routes.size, wrongRoutes: wrongRoutes.size, forbiddenRoutes: forbiddenRoutes.size, overBudgetRoutes: overBudgetRoutes.size,
    clutchRoutes: clutchRoutes.size, paceRepairs: paceRepairs.size,
    decisionShafts: poweredChoices.filter(choices => choices.size > 1).length };
}
