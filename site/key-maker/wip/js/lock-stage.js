import {getKeyBow, keyBowStyle, keyColorIndex, keyColors, lockColors} from './game-art.js';

const LS_W = 440;
const LS_H = 350;
const LS_INK = '#22157d';
const LS_KEY_SCALE = 0.74;
const LS_AXIS_Y = 188;
const LS_SHEAR_Y = 212;
const LS_CHAMBER_FLOOR = 259;
const LS_REST_TOP_Y = 182.0;
const LS_DRIVER_H = 22;
const LS_CUT_STEP = 5.8 * LS_KEY_SCALE;
const LS_BASE_BOT_Y = LS_AXIS_Y + (75 - 56.5) * LS_KEY_SCALE;
const LS_TOP_SPINE_Y = LS_AXIS_Y + (40 - 56.5) * LS_KEY_SCALE;
const LS_HALF_THICK = 3.6;
const LS_SEATED_CX = 294;
const LS_CENTER_CX = 220;

const lsClamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lsLerp = (a, b, t) => a + (b - a) * t;
const lsEaseOutCubic = t => 1 - Math.pow(1 - lsClamp(t, 0, 1), 3);
const lsEaseInOut = t => {
  const c = lsClamp(t, 0, 1);
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
};
const lsEaseOutBack = t => {
  const c = lsClamp(t, 0, 1);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(c - 1, 3) + c1 * Math.pow(c - 1, 2);
};

// Parse simple M/L/Q/C/Z SVG path string into dense sampled point loops for 3D extrusion.
function lsSampleSvgPath(d) {
  const tokens = d.match(/[MLQCZmlqcz]|-?\d*\.?\d+/g) || [];
  const loops = [];
  let current = [];
  let cx = 0;
  let cy = 0;
  let sx = 0;
  let sy = 0;
  let i = 0;
  let cmd = '';

  const nextNum = () => Number(tokens[i++]);
  const pushPt = (x, y) => {
    const prev = current[current.length - 1];
    if (!prev || Math.hypot(x - prev[0], y - prev[1]) > 0.35) {
      current.push([x, y]);
    }
  };

  while (i < tokens.length) {
    if (/^[MLQCZmlqcz]$/.test(tokens[i])) {
      cmd = tokens[i++];
      if (cmd === 'Z' || cmd === 'z') {
        if (current.length) {
          pushPt(sx, sy);
          loops.push(current);
          current = [];
        }
        cx = sx;
        cy = sy;
        continue;
      }
    }
    if (cmd === 'M' || cmd === 'L') {
      const x = nextNum();
      const y = nextNum();
      if (cmd === 'M') {
        if (current.length) loops.push(current);
        current = [[x, y]];
        sx = x;
        sy = y;
        cmd = 'L';
      } else {
        pushPt(x, y);
      }
      cx = x;
      cy = y;
    } else if (cmd === 'Q') {
      const x1 = nextNum();
      const y1 = nextNum();
      const x = nextNum();
      const y = nextNum();
      const steps = 10;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        pushPt(mt * mt * cx + 2 * mt * t * x1 + t * t * x, mt * mt * cy + 2 * mt * t * y1 + t * t * y);
      }
      cx = x;
      cy = y;
    } else if (cmd === 'C') {
      const x1 = nextNum();
      const y1 = nextNum();
      const x2 = nextNum();
      const y2 = nextNum();
      const x = nextNum();
      const y = nextNum();
      const steps = 12;
      for (let s = 1; s <= steps; s++) {
        const t = s / steps;
        const mt = 1 - t;
        pushPt(
          mt * mt * mt * cx + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t * t * t * x,
          mt * mt * mt * cy + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t * t * t * y,
        );
      }
      cx = x;
      cy = y;
    } else {
      i++;
    }
  }
  if (current.length) loops.push(current);
  return loops;
}

const lsBowCache = new Map();
function lsGetBowGeometry(bowId) {
  let cached = lsBowCache.get(bowId);
  if (cached) return cached;
  const spec = getKeyBow(bowId);
  const outer = lsSampleSvgPath(`M64 73 ${spec.outerTail} Z`)[0] || [];
  const holes = lsSampleSvgPath(spec.hole);
  const glint = lsSampleSvgPath(spec.glint);
  cached = {spec, outer, holes, glint};
  lsBowCache.set(bowId, cached);
  return cached;
}

function lsBladeLayout(pattern) {
  const len = pattern.length;
  const pitch = Math.min(35, 126 / len);
  const left = 145 - (pitch * len) / 2;
  const centers = pattern.map((_, i) => left + pitch * (i + 0.5));
  return {pitch, left, centers};
}

// Evaluate flipped (teeth-down) blade bottom Y at a given key-local x (in artKey 64..228 space).
function lsSampleBladeBottomY(pattern, layout, localX) {
  if (localX < 64 || localX > 228) return null;
  if (localX > 207) {
    // Angled insertion ramp from (207, baseBotY) up to (228, axisY - 1.8)
    const u = (localX - 207) / (228 - 207);
    return lsLerp(LS_BASE_BOT_Y, LS_AXIS_Y - 1.8, u);
  }
  if (localX < 72) return LS_AXIS_Y + (73 - 56.5) * LS_KEY_SCALE;
  if (localX < 78) {
    const u = (localX - 72) / 6;
    return lsLerp(LS_AXIS_Y + (73 - 56.5) * LS_KEY_SCALE, LS_BASE_BOT_Y, u);
  }
  const {pitch, centers} = layout;
  const edge = pitch / 2 - 1;
  for (let i = 0; i < pattern.length; i++) {
    const depth = pattern[i];
    if (!depth) continue;
    const cx = centers[i];
    const xL = cx - edge;
    const xR = cx + edge;
    if (localX >= xL && localX <= xR) {
      const cutY = LS_BASE_BOT_Y - depth * LS_CUT_STEP;
      const flatL = cx - 4;
      const flatR = cx + 4;
      if (localX <= flatL) {
        return lsLerp(LS_BASE_BOT_Y, cutY, (localX - xL) / Math.max(0.5, flatL - xL));
      }
      if (localX >= flatR) {
        return lsLerp(cutY, LS_BASE_BOT_Y, (localX - flatR) / Math.max(0.5, xR - flatR));
      }
      return cutY;
    }
  }
  return LS_BASE_BOT_Y;
}

function lsRoundRectPath(ctx, x, y, w, h, r) {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
}

export class LockStage {
  constructor(container, {onSound = null, reducedMotion = false} = {}) {
    this.container = container;
    this.onSound = onSound;
    this.reducedMotion = reducedMotion;
    this.paused = false;
    this.destroyed = false;
    this.rafId = 0;
    this.lastTime = null;

    this.sceneEl = document.createElement('div');
    this.sceneEl.className = 'lock-scene';
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'lock-stage-canvas';
    this.canvas.setAttribute('aria-hidden', 'true');
    this.sceneEl.appendChild(this.canvas);
    this.container.replaceChildren(this.sceneEl);
    this.ctx = this.canvas.getContext('2d');
    this.resizeCanvas();

    this.phase = 'validate';
    this.validateFraction = 0;
    this.phaseClock = 0;
    this.lockCx = LS_SEATED_CX;
    this.shackleLift = 0;
    this.shackleVel = 0;
    this.boltRetract = 0;
    this.lockShakeX = 0;
    this.lockShakeY = 0;
    this.lockTilt = 0;
    this.unlockFlash = 0;
    this.snapTriggered = false;
    this.fractureFlash = 0;
    this.particles = [];
    this.glints = [];
    this.shards = [];
    this.brokenRear = null;
    this.pins = [];
    this.lastCrestKey = '';
  }

  resizeCanvas() {
    const dpr = Math.min(3, Math.max(2, globalThis.devicePixelRatio || 2));
    this.dpr = dpr;
    this.canvas.width = LS_W * dpr;
    this.canvas.height = LS_H * dpr;
  }

  configure(round) {
    const prevPhase = this.phase;
    const prevLevel = this.levelNumber;
    const prevIndex = this.keyIndex;
    this.round = round;
    this.levelNumber = round.level.number;
    this.keyIndex = round.index;
    this.keyCount = round.count;
    this.phase = round.phase;
    this.target = round.target;
    this.blank = round.blank;
    this.matches = round.matches;
    this.isFinalKey = round.index === round.count - 1;
    this.bowId = keyBowStyle(this.levelNumber, this.keyIndex);
    this.keyPalette = keyColors[keyColorIndex(this.levelNumber, this.keyIndex)];
    this.lockPalette = lockColors[(this.levelNumber - 1) % lockColors.length];
    this.layout = lsBladeLayout(this.target);

    const sameRoundContext = prevLevel === this.levelNumber;
    const enteringResultFromValidate =
      sameRoundContext && prevPhase === 'validate' && (this.phase === 'success' || this.phase === 'failure');
    const advancingKey =
      sameRoundContext && prevPhase === 'validate' && this.phase === 'validate' && prevIndex !== this.keyIndex;

    if (!enteringResultFromValidate) {
      this.validateFraction = 0;
      this.snapTriggered = false;
      this.fractureFlash = 0;
      this.brokenRear = null;
      this.shards = [];
      this.initPins();
    }

    if (!sameRoundContext || (!enteringResultFromValidate && !advancingKey)) {
      this.lockCx = this.phase === 'validate' ? LS_SEATED_CX : LS_CENTER_CX;
      this.shackleLift = this.phase === 'success' ? 32 : 0;
      this.shackleVel = 0;
      this.boltRetract = this.phase === 'success' ? 1 : 0;
      this.particles = [];
      this.glints = [];
    }

    if (this.phase === 'success') {
      this.phaseClock = 0;
      this.unlockFlash = 1;
      this.shackleVel = 240;
      this.spawnUnlockCelebration();
      if (this.reducedMotion) {
        this.lockCx = LS_CENTER_CX;
        this.shackleLift = 32;
        this.boltRetract = 1;
      }
    } else if (this.phase === 'failure') {
      this.phaseClock = 0;
      if (!enteringResultFromValidate) {
        this.snapTriggered = true;
        this.initPins(true);
      }
      if (this.reducedMotion) {
        this.lockCx = LS_CENTER_CX;
      }
    } else {
      this.phaseClock = 0;
      this.boltRetract = 0;
      this.shackleLift = 0;
      this.lockCx = LS_SEATED_CX;
    }

    this.syncDataset();
    this.ensureLoop();
    this.render();
  }

  initPins(seatedMismatch = false) {
    this.pins = this.target.map((targetDepth, i) => {
      const height = (LS_SHEAR_Y - LS_BASE_BOT_Y) + targetDepth * LS_CUT_STEP;
      const seatedSurface = lsSampleBladeBottomY(this.blank, this.layout, this.layout.centers[i]);
      const topY = seatedMismatch && seatedSurface !== null ? Math.max(LS_REST_TOP_Y, seatedSurface) : LS_REST_TOP_Y;
      return {
        index: i,
        localX: this.layout.centers[i],
        height,
        topY,
        vel: 0,
        lastSoundTop: topY,
        mismatch: this.blank[i] !== targetDepth,
      };
    });
  }

  setValidateProgress(fraction) {
    this.validateFraction = lsClamp(fraction, 0, 1);
  }

  setPaused(paused) {
    this.paused = Boolean(paused);
    if (!this.paused) {
      this.lastTime = null;
      this.ensureLoop();
    }
  }

  destroy() {
    this.destroyed = true;
    cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  syncDataset() {
    this.sceneEl.dataset.lockPhase = this.phase;
    this.sceneEl.dataset.keyBow = this.bowId;
    this.sceneEl.dataset.shackleOpen = String(this.phase === 'success' || this.shackleLift > 14);
    this.sceneEl.dataset.pinsAligned = String(
      this.phase === 'success' || (this.phase === 'validate' && this.matches && this.validateFraction >= 0.5),
    );
  }

  ensureLoop() {
    if (this.destroyed || this.rafId) return;
    const step = now => {
      if (this.destroyed) return;
      this.rafId = 0;
      if (!this.paused) {
        const dt = this.lastTime === null ? 1 / 60 : Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
        this.lastTime = now;
        this.update(dt);
        this.render();
      }
      if (!this.destroyed && !this.paused && this.needsAnimation()) {
        this.rafId = requestAnimationFrame(step);
      }
    };
    this.rafId = requestAnimationFrame(step);
  }

  needsAnimation() {
    if (this.reducedMotion && (this.phase === 'success' || this.phase === 'failure')) return false;
    return true;
  }

  // Compute key horizontal translation (keyShoulderX) & axial angle (radians) for current phase/progress.
  getKeyPose() {
    const seatedShoulderX = this.lockCx - 102;
    if (this.phase === 'validate') {
      const f = this.validateFraction;
      if (this.matches) {
        if (f < 0.14) {
          const u = lsEaseOutCubic(f / 0.14);
          return {shoulderX: lsLerp(seatedShoulderX - 105, seatedShoulderX - 64, u), angle: 0, opacity: lsClamp(f / 0.1, 0, 1), bolt: 0};
        }
        if (f < 0.50) {
          const u = lsEaseOutCubic((f - 0.14) / 0.36);
          return {shoulderX: lsLerp(seatedShoulderX - 64, seatedShoulderX, u), angle: 0, opacity: 1, bolt: 0};
        }
        if (f < 0.62) {
          return {shoulderX: seatedShoulderX, angle: 0, opacity: 1, bolt: 0};
        }
        if (f < 0.84) {
          const u = lsEaseInOut((f - 0.62) / 0.22);
          return {shoulderX: seatedShoulderX, angle: u * (Math.PI / 2), opacity: 1, bolt: u};
        }
        if (this.isFinalKey) {
          return {shoulderX: seatedShoulderX, angle: Math.PI / 2, opacity: 1, bolt: 1};
        }
        const u = lsEaseInOut((f - 0.84) / 0.16);
        const turnBack = Math.max(0, 1 - u * 2.1);
        const pull = u > 0.35 ? lsEaseInOut((u - 0.35) / 0.65) : 0;
        return {
          shoulderX: lsLerp(seatedShoulderX, seatedShoulderX - 110, pull),
          angle: turnBack * (Math.PI / 2),
          opacity: 1 - Math.pow(pull, 2),
          bolt: turnBack,
        };
      }
      // Mismatch path
      if (f < 0.14) {
        const u = lsEaseOutCubic(f / 0.14);
        return {shoulderX: lsLerp(seatedShoulderX - 105, seatedShoulderX - 64, u), angle: 0, opacity: lsClamp(f / 0.1, 0, 1), bolt: 0};
      }
      if (f < 0.48) {
        const u = lsEaseOutCubic((f - 0.14) / 0.34);
        return {shoulderX: lsLerp(seatedShoulderX - 64, seatedShoulderX, u), angle: 0, opacity: 1, bolt: 0};
      }
      if (f < 0.58) {
        return {shoulderX: seatedShoulderX, angle: 0, opacity: 1, bolt: 0};
      }
      if (f < 0.76) {
        const s = (f - 0.58) / 0.18;
        // Two sharp torque attempts hitting the shear line
        const deg = s < 0.45
          ? Math.sin((s / 0.45) * Math.PI) * 14
          : Math.sin(((s - 0.45) / 0.55) * Math.PI * 0.65) * 20;
        return {shoulderX: seatedShoulderX, angle: (deg * Math.PI) / 180, opacity: 1, bolt: 0.06 * (deg / 20), strain: deg / 20};
      }
      // Snapped!
      return {shoulderX: seatedShoulderX, angle: 0, opacity: 1, bolt: 0, snapped: true};
    }

    if (this.phase === 'success') {
      const t = this.reducedMotion ? 1 : this.phaseClock;
      const turnBack = 1 - lsEaseOutCubic(t / 0.28);
      const slideOut = lsEaseInOut((t - 0.18) / 0.45);
      return {
        shoulderX: lsLerp(seatedShoulderX, seatedShoulderX - 190, slideOut),
        angle: turnBack * (Math.PI / 2),
        opacity: 1 - lsClamp((slideOut - 0.35) / 0.65, 0, 1),
        bolt: 1,
      };
    }

    // failure
    return {shoulderX: seatedShoulderX, angle: 0, opacity: 1, bolt: 0, snapped: true};
  }

  spawnSnapEffects(fractureX) {
    const [, side] = this.keyPalette;
    const [top] = this.keyPalette;
    this.fractureFlash = 1;
    this.brokenRear = {
      x: fractureX,
      y: LS_AXIS_Y,
      vx: -95,
      vy: -135,
      rot: -0.05,
      vrot: -4.2,
      opacity: 1,
    };
    for (let i = 0; i < 12; i++) {
      const ang = -Math.PI + (Math.random() - 0.2) * Math.PI * 1.4;
      const spd = 75 + Math.random() * 145;
      this.shards.push({
        x: fractureX + (Math.random() - 0.5) * 8,
        y: LS_AXIS_Y + (Math.random() - 0.5) * 14,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 65,
        size: 3 + Math.random() * 5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 14,
        color: i % 3 === 0 ? '#fff7bd' : i % 2 === 0 ? top : side,
        life: 1,
      });
    }
  }

  spawnUnlockCelebration() {
    const colors = [this.keyPalette[0], '#ff7ca2', '#ffd65e', '#8c71eb', '#7ce8a6'];
    this.glints = [
      {dx: -130, dy: -46, size: 15, color: '#ffce50', phase: 0},
      {dx: 126, dy: -74, size: 18, color: '#ffce50', phase: 0.7},
      {dx: 134, dy: -8, size: 12, color: '#aa8bfa', phase: 1.4},
      {dx: -84, dy: -118, size: 11, color: '#ff7ca2', phase: 2.1},
    ];
    for (let i = 0; i < 18; i++) {
      const ang = -Math.PI * 0.92 + (i / 17) * Math.PI * 0.84 + (Math.random() - 0.5) * 0.2;
      const spd = 95 + Math.random() * 155;
      this.particles.push({
        x: this.lockCx + (Math.random() - 0.5) * 70,
        y: 112 + (Math.random() - 0.5) * 20,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 35,
        size: 3.5 + Math.random() * 4.5,
        rot: Math.random() * Math.PI * 2,
        vrot: (Math.random() - 0.5) * 10,
        color: colors[i % colors.length],
        life: 1,
      });
    }
  }

  update(dt) {
    this.phaseClock += dt;

    // Smooth padlock centering after result
    if (this.phase === 'success' || this.phase === 'failure') {
      if (!this.reducedMotion) {
        this.lockCx = lsLerp(this.lockCx, LS_CENTER_CX, 1 - Math.exp(-9 * dt));
      } else {
        this.lockCx = LS_CENTER_CX;
      }
    } else {
      this.lockCx = LS_SEATED_CX;
    }

    const pose = this.getKeyPose();
    this.boltRetract = this.phase === 'success' ? 1 : pose.bolt ?? 0;

    // Shackle pop spring on success
    if (this.phase === 'success') {
      if (this.reducedMotion) {
        this.shackleLift = 32;
      } else {
        const targetLift = 32;
        const stiffness = 260;
        const damping = 17;
        const accel = (targetLift - this.shackleLift) * stiffness - this.shackleVel * damping;
        this.shackleVel += accel * dt;
        this.shackleLift = Math.max(0, this.shackleLift + this.shackleVel * dt);
        this.lockTilt = Math.sin(Math.min(1, this.phaseClock / 0.48) * Math.PI) * -0.035;
        this.unlockFlash = Math.max(0, this.unlockFlash - dt * 2.1);
      }
    } else {
      this.shackleLift = 0;
      this.lockTilt = 0;
    }

    // Micro shake when straining / snapping
    if (pose.strain > 0.25 && !pose.snapped) {
      this.lockShakeX = (Math.random() - 0.5) * 4.2 * pose.strain;
      this.lockShakeY = (Math.random() - 0.5) * 2.4 * pose.strain;
    } else if (this.fractureFlash > 0.2) {
      this.lockShakeX = (Math.random() - 0.5) * 7 * this.fractureFlash;
      this.lockShakeY = (Math.random() - 0.5) * 5 * this.fractureFlash;
    } else {
      this.lockShakeX *= Math.exp(-18 * dt);
      this.lockShakeY *= Math.exp(-18 * dt);
    }

    // Trigger fracture once on mismatch snap
    if (pose.snapped && !this.snapTriggered) {
      this.snapTriggered = true;
      const fractureX = pose.shoulderX + (82 - 64) * LS_KEY_SCALE;
      this.spawnSnapEffects(fractureX);
    }

    this.fractureFlash = Math.max(0, this.fractureFlash - dt * 3.8);

    // Update tumbling rear half after snap
    if (this.brokenRear) {
      this.brokenRear.vy += 580 * dt;
      this.brokenRear.x += this.brokenRear.vx * dt;
      this.brokenRear.y += this.brokenRear.vy * dt;
      this.brokenRear.rot += this.brokenRear.vrot * dt;
      this.brokenRear.opacity = Math.max(0, this.brokenRear.opacity - dt * 1.45);
    }

    // Update flying shards
    for (let i = this.shards.length - 1; i >= 0; i--) {
      const p = this.shards[i];
      p.vy += 460 * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.life -= dt * 1.6;
      if (p.life <= 0) this.shards.splice(i, 1);
    }

    // Update unlock confetti
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.vy += 290 * dt;
      p.vx *= Math.exp(-1.5 * dt);
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.rot += p.vrot * dt;
      p.life -= dt * 0.95;
      if (p.life <= 0) this.particles.splice(i, 1);
    }

    // Pin tumbler physics driven by actual sliding key contour
    const seatedShoulderX = this.lockCx - 102;
    const keyDeltaLocalX = (pose.shoulderX - seatedShoulderX) / LS_KEY_SCALE;
    const keyInserted = this.phase === 'validate' || this.phase === 'failure';
    for (const pin of this.pins) {
      let targetTop = LS_REST_TOP_Y;
      if (keyInserted && pose.opacity > 0.05) {
        const sampleLocalX = pin.localX - keyDeltaLocalX;
        const bladeBot = lsSampleBladeBottomY(this.blank, this.layout, sampleLocalX);
        if (bladeBot !== null) {
          targetTop = Math.max(LS_REST_TOP_Y, bladeBot);
        }
      }
      const prevTop = pin.topY;
      const springK = 360;
      const damp = 24;
      const acc = (targetTop - pin.topY) * springK - pin.vel * damp;
      pin.vel += acc * dt;
      pin.topY += pin.vel * dt;
      if (pin.topY < LS_REST_TOP_Y) {
        pin.topY = LS_REST_TOP_Y;
        if (pin.vel < 0) pin.vel = 0;
      }
      // Emit subtle pin tumbler click as pins ride over cuts during insertion
      if (
        this.phase === 'validate' &&
        this.validateFraction > 0.14 &&
        this.validateFraction < 0.49 &&
        Math.abs(pin.topY - pin.lastSoundTop) > 4.2 &&
        prevTop !== pin.topY
      ) {
        pin.lastSoundTop = pin.topY;
        this.onSound?.('pin', pin.index);
      }
    }

    this.syncDataset();
  }

  render() {
    const ctx = this.ctx;
    ctx.save();
    ctx.scale(this.dpr, this.dpr);
    ctx.clearRect(0, 0, LS_W, LS_H);

    const cx = this.lockCx + this.lockShakeX;
    const cyBase = 212 + this.lockShakeY;
    const pose = this.getKeyPose();

    // Floor shadow
    ctx.save();
    ctx.fillStyle = 'rgba(37, 24, 119, 0.13)';
    ctx.beginPath();
    ctx.ellipse(cx, 314, 102 - this.shackleLift * 0.15, 7.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Unlock radial halo
    if (this.phase === 'success' && this.unlockFlash > 0) {
      const r = 80 + (1 - this.unlockFlash) * 95;
      ctx.save();
      ctx.strokeStyle = `rgba(124, 232, 166, ${this.unlockFlash * 0.65})`;
      ctx.lineWidth = 6 * this.unlockFlash;
      ctx.beginPath();
      ctx.arc(cx, 175, r, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(cx, cyBase);
    ctx.rotate(this.lockTilt);
    ctx.translate(-cx, -cyBase);

    this.drawShackleAndCollars(ctx, cx);
    this.drawLockCase(ctx, cx);
    this.drawCutawayInternals(ctx, cx, pose);
    this.drawExternalKey(ctx, cx, pose);
    this.drawKeyholeEscutcheonFront(ctx, cx);
    this.drawIndicatorGems(ctx, cx);

    ctx.restore();

    this.drawVfx(ctx, cx);
    ctx.restore();
  }

  drawShackleAndCollars(ctx, cx) {
    const lift = this.shackleLift;
    const legL = cx - 48;
    const legR = cx + 48;
    const archR = 48;
    const archTopCenterY = 82 - lift;
    const rightTipY = 165 - lift;
    const notchTop = 143 - lift;
    const notchBot = 158 - lift;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const traceShackle = () => {
      ctx.beginPath();
      ctx.moveTo(legL, 128);
      ctx.lineTo(legL, archTopCenterY);
      ctx.arc(cx, archTopCenterY, archR, Math.PI, 0, false);
      ctx.lineTo(legR, Math.min(126, rightTipY));
    };

    traceShackle();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 23;
    ctx.stroke();

    const steelGrad = ctx.createLinearGradient(legL - 10, archTopCenterY - archR, legR + 10, 130);
    steelGrad.addColorStop(0, '#ffffff');
    steelGrad.addColorStop(0.42, '#dbd3f2');
    steelGrad.addColorStop(1, '#9f92c6');
    traceShackle();
    ctx.strokeStyle = steelGrad;
    ctx.lineWidth = 15.5;
    ctx.stroke();

    // Specular highlight along left shackle curve
    ctx.beginPath();
    ctx.moveTo(legL - 4, 108 - lift * 0.4);
    ctx.lineTo(legL - 4, archTopCenterY);
    ctx.arc(cx, archTopCenterY, archR + 4, Math.PI, Math.PI * 1.48, false);
    ctx.strokeStyle = 'rgba(255, 253, 247, 0.88)';
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Shackle collar grommets seated on case top
    for (const lx of [legL, legR]) {
      lsRoundRectPath(ctx, lx - 14, 108, 28, 8, 3);
      ctx.fillStyle = '#4c3e78';
      ctx.fill();
      ctx.strokeStyle = LS_INK;
      ctx.lineWidth = 2.6;
      ctx.stroke();
    }
    ctx.restore();
  }

  drawLockCase(ctx, cx) {
    const [top, face, edge] = this.lockPalette;
    const x = cx - 106;
    const y = 115;
    const w = 212;
    const h = 186;
    const r = 26;

    // 3D bottom extrusion slab
    lsRoundRectPath(ctx, x, y + 8, w, h, r);
    ctx.fillStyle = edge;
    ctx.fill();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // Main enamel face
    const faceGrad = ctx.createLinearGradient(0, y, 0, y + h);
    faceGrad.addColorStop(0, top);
    faceGrad.addColorStop(1, face);
    lsRoundRectPath(ctx, x, y, w, h, r);
    ctx.fillStyle = faceGrad;
    ctx.fill();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 3.8;
    ctx.stroke();

    // Top inner gloss highlight
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x + 26, y + 7.5);
    ctx.lineTo(x + w - 26, y + 7.5);
    ctx.quadraticCurveTo(x + w - 12, y + 7.5, x + w - 9, y + 17);
    ctx.strokeStyle = 'rgba(255, 253, 247, 0.72)';
    ctx.lineWidth = 2.8;
    ctx.lineCap = 'round';
    ctx.stroke();
    ctx.restore();

    // Four corner rivets
    const rivets = [
      [x + 15, y + 15, '#fffdf7'],
      [x + w - 15, y + 15, '#fffdf7'],
      [x + 15, y + h - 15, edge],
      [x + w - 15, y + h - 15, edge],
    ];
    for (const [rx, ry, fill] of rivets) {
      ctx.beginPath();
      ctx.arc(rx, ry, 3, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      ctx.strokeStyle = LS_INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();
    }

    // Recessed backplate of keyhole escutcheon
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 8, 174);
    ctx.lineTo(x + 4, 168);
    ctx.lineTo(x + 21, 168);
    ctx.lineTo(x + 21, 208);
    ctx.lineTo(x + 4, 208);
    ctx.lineTo(x - 8, 202);
    ctx.closePath();
    ctx.fillStyle = '#bfb4df';
    ctx.fill();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 3.2;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  drawCutawayInternals(ctx, cx, pose) {
    const winX = cx - 86;
    const winY = 138;
    const winW = 174;
    const winH = 124;

    ctx.save();
    lsRoundRectPath(ctx, winX, winY, winW, winH, 12);
    ctx.fillStyle = '#251e42';
    ctx.fill();
    ctx.clip();

    // Subtle interior depth bevel
    ctx.fillStyle = '#1b1533';
    ctx.fillRect(winX, winY, winW, 8);

    // Right shackle pocket background & notched shackle leg inside cutaway
    const legR = cx + 48;
    const rightTipY = 166 - this.shackleLift;
    const notchTop = 143 - this.shackleLift;
    const notchBot = 158 - this.shackleLift;
    ctx.fillStyle = '#19132e';
    ctx.fillRect(cx + 35, winY, 26, 36);
    if (rightTipY > winY + 2) {
      const legGrad = ctx.createLinearGradient(legR - 8, winY, legR + 8, winY);
      legGrad.addColorStop(0, '#ffffff');
      legGrad.addColorStop(0.5, '#dbd3f2');
      legGrad.addColorStop(1, '#9f92c6');
      ctx.beginPath();
      ctx.moveTo(legR - 8, winY - 2);
      ctx.lineTo(legR + 8, winY - 2);
      ctx.lineTo(legR + 8, rightTipY);
      ctx.quadraticCurveTo(legR, rightTipY + 4, legR - 8, rightTipY);
      ctx.lineTo(legR - 8, notchBot);
      ctx.lineTo(legR - 1, notchBot - 1);
      ctx.lineTo(legR - 1, notchTop + 1);
      ctx.lineTo(legR - 8, notchTop);
      ctx.closePath();
      ctx.fillStyle = legGrad;
      ctx.fill();
      ctx.strokeStyle = LS_INK;
      ctx.lineWidth = 2.4;
      ctx.stroke();
    }

    // Rotating cylinder plug housing
    const plugW = 114;
    const plugY = 166;
    const plugH = LS_SHEAR_Y - plugY;
    const plugGrad = ctx.createLinearGradient(0, plugY, 0, LS_SHEAR_Y);
    const rotAmt = pose.angle / (Math.PI / 2);
    plugGrad.addColorStop(0, '#5a4d8b');
    plugGrad.addColorStop(lsClamp(0.32 + rotAmt * 0.3, 0.1, 0.8), '#7a6cb0');
    plugGrad.addColorStop(1, '#3d3166');
    ctx.fillStyle = plugGrad;
    ctx.fillRect(winX, plugY, plugW, plugH);
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 2;
    ctx.strokeRect(winX - 2, plugY, plugW + 2, plugH);

    // Keyway slot inside plug (rotates visually when plug turns)
    const slotHalf = Math.max(2.2, 13 * Math.cos(pose.angle));
    ctx.fillStyle = '#17112b';
    ctx.fillRect(winX, LS_AXIS_Y - slotHalf, plugW - 6, slotHalf * 2);

    // Shear line indicator
    const aligned = this.phase === 'success' || (this.phase === 'validate' && this.matches && this.validateFraction >= 0.49);
    const failed = (this.phase === 'failure') || (this.phase === 'validate' && !this.matches && this.validateFraction >= 0.47);
    ctx.save();
    ctx.strokeStyle = aligned ? '#6ef2b4' : failed ? 'rgba(255, 102, 132, 0.72)' : 'rgba(176, 165, 224, 0.45)';
    ctx.lineWidth = aligned ? 2.4 : 1.6;
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    ctx.moveTo(winX, LS_SHEAR_Y);
    ctx.lineTo(winX + plugW, LS_SHEAR_Y);
    ctx.stroke();
    ctx.restore();

    // Draw the blade portion INSIDE the cutaway keyway before pins so brass pins rest cleanly on its teeth!
    this.drawBladeInCutaway(ctx, cx, pose);

    // Pin chambers, springs, driver pins, and brass key pins
    const seatedShoulderX = cx - 102;
    for (const pin of this.pins) {
      const px = seatedShoulderX + (pin.localX - 64) * LS_KEY_SCALE;
      const pinW = 8.4;

      // Chamber channel
      lsRoundRectPath(ctx, px - 5.5, LS_SHEAR_Y, 11, LS_CHAMBER_FLOOR - LS_SHEAR_Y + 2, 3);
      ctx.fillStyle = '#17122b';
      ctx.fill();

      const keyTop = pin.topY;
      const keyBot = keyTop + pin.height;
      const drvTop = keyBot + 0.6;
      const drvBot = drvTop + LS_DRIVER_H;

      // Coiled helical spring from chamber floor up to driver pin bottom
      const springTop = drvBot + 1;
      const springBot = LS_CHAMBER_FLOOR - 1;
      const coils = 5;
      ctx.beginPath();
      for (let c = 0; c <= coils; c++) {
        const sy = lsLerp(springBot, springTop, c / coils);
        const sx = px + (c === 0 || c === coils ? 0 : c % 2 === 1 ? -3.4 : 3.4);
        if (c === 0) ctx.moveTo(sx, sy);
        else ctx.lineTo(sx, sy);
      }
      ctx.strokeStyle = '#a498cf';
      ctx.lineWidth = 1.9;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.stroke();

      // Determine pin highlight state
      const showConflict = failed && pin.mismatch;
      const showSuccess = aligned;

      // Steel driver pin
      lsRoundRectPath(ctx, px - pinW / 2, drvTop, pinW, LS_DRIVER_H, 2.2);
      ctx.fillStyle = showConflict ? '#ff7c98' : '#dbd4f3';
      ctx.fill();
      ctx.strokeStyle = showConflict ? '#911137' : LS_INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Brass key pin
      const brassGrad = ctx.createLinearGradient(px - pinW / 2, 0, px + pinW / 2, 0);
      if (showConflict) {
        brassGrad.addColorStop(0, '#ff8aa3');
        brassGrad.addColorStop(1, '#e6426d');
      } else if (showSuccess) {
        brassGrad.addColorStop(0, '#fff29c');
        brassGrad.addColorStop(1, '#7ce8a6');
      } else {
        brassGrad.addColorStop(0, '#ffe88a');
        brassGrad.addColorStop(1, '#eb962e');
      }
      lsRoundRectPath(ctx, px - pinW / 2, keyTop, pinW, pin.height, 2.5);
      ctx.fillStyle = brassGrad;
      ctx.fill();
      ctx.strokeStyle = showConflict ? '#911137' : LS_INK;
      ctx.lineWidth = 1.8;
      ctx.stroke();

      // Pin conflict pulse ring right on the shear line
      if (showConflict) {
        ctx.beginPath();
        ctx.arc(px, LS_SHEAR_Y, 6.8, 0, Math.PI * 2);
        ctx.strokeStyle = '#ff4b6e';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }

    // Rear rotating cam & sliding locking bolt
    const camX = winX + plugW + 8;
    const camY = LS_AXIS_Y;
    const retractPx = this.boltRetract * 22;

    // Cam linkage arm
    ctx.save();
    ctx.translate(camX, camY);
    ctx.rotate(-pose.angle * 0.55);
    lsRoundRectPath(ctx, -6, -34, 12, 38, 5);
    ctx.fillStyle = '#8b7eb9';
    ctx.fill();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(0, 0, 8.5, 0, Math.PI * 2);
    ctx.fillStyle = '#aca1d8';
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Horizontal steel locking bolt engaging the right shackle notch (x = cx + 41 .. cx + 48)
    const boltX = cx + 15 - retractPx;
    const boltY = 144;
    const boltW = 33;
    const boltH = 13;
    // Bolt return spring on right side
    ctx.beginPath();
    for (let s = 0; s <= 5; s++) {
      const bx = lsLerp(cx + 57, cx + 82, s / 5);
      const by = 150.5 + (s === 0 || s === 5 ? 0 : s % 2 === 1 ? -3.2 : 3.2);
      if (s === 0) ctx.moveTo(bx, by);
      else ctx.lineTo(bx, by);
    }
    ctx.strokeStyle = '#978bc2';
    ctx.lineWidth = 1.8;
    ctx.stroke();

    lsRoundRectPath(ctx, boltX, boltY, boltW, boltH, 4);
    ctx.fillStyle = '#e5dff7';
    ctx.fill();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 2.4;
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(boltX + 4, boltY + 3.5);
    ctx.lineTo(boltX + boltW - 6, boltY + 3.5);
    ctx.strokeStyle = 'rgba(255, 253, 247, 0.85)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    // Subtle glass sheen across cutaway window
    ctx.fillStyle = 'rgba(255, 253, 247, 0.08)';
    ctx.beginPath();
    ctx.moveTo(winX + winW - 44, winY);
    ctx.lineTo(winX + winW - 22, winY);
    ctx.lineTo(winX + winW - 62, winY + winH);
    ctx.lineTo(winX + winW - 84, winY + winH);
    ctx.closePath();
    ctx.fill();

    ctx.restore();

    // Crisp outer border around cutaway window
    lsRoundRectPath(ctx, winX, winY, winW, winH, 12);
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 3.4;
    ctx.stroke();
  }

  // Draw the portion of the key blade inside the cutaway keyway (x > cx - 86)
  drawBladeInCutaway(ctx, cx, pose) {
    if (pose.opacity <= 0.01) return;
    const cosT = Math.cos(pose.angle);
    const sinT = Math.sin(pose.angle);
    const [top, side] = this.keyPalette;
    const xStart = cx - 86;

    const projY = (localY, z = 0) => LS_AXIS_Y + (localY - 56.5) * LS_KEY_SCALE * cosT + z * sinT;
    const toWorldX = localX => pose.shoulderX + (localX - 64) * LS_KEY_SCALE;

    ctx.save();
    ctx.globalAlpha = pose.opacity;
    ctx.beginPath();
    ctx.rect(xStart, 145, 160, 85);
    ctx.clip();

    // If snapped, only draw the detached tip section jammed inside the pins (localX >= 92)
    const minBladeX = pose.snapped ? 92 : 64;
    const traceBlade = z => {
      ctx.beginPath();
      const sX = toWorldX(minBladeX);
      ctx.moveTo(sX, projY(40, z));
      ctx.lineTo(toWorldX(217), projY(40, z));
      ctx.lineTo(toWorldX(228), projY(54, z));
      ctx.lineTo(toWorldX(207), projY(75, z));
      const {pitch, centers} = this.layout;
      const edge = pitch / 2 - 1;
      for (let i = this.blank.length - 1; i >= 0; i--) {
        const depth = this.blank[i];
        if (!depth) continue;
        const c = centers[i];
        if (c + edge < minBladeX) continue;
        const floorY = 75 - depth * 5.8;
        ctx.lineTo(toWorldX(c + edge), projY(75, z));
        ctx.lineTo(toWorldX(c + 4), projY(floorY, z));
        ctx.lineTo(toWorldX(c - 4), projY(floorY, z));
        ctx.lineTo(toWorldX(Math.max(minBladeX, c - edge)), projY(75, z));
      }
      if (minBladeX <= 78) {
        ctx.lineTo(toWorldX(78), projY(75, z));
        ctx.lineTo(toWorldX(72), projY(73, z));
      }
      ctx.lineTo(sX, projY(minBladeX < 72 ? 73 : 75, z));
      if (pose.snapped) {
        ctx.lineTo(sX - 3, projY(62, z));
        ctx.lineTo(sX + 3, projY(51, z));
      }
      ctx.closePath();
    };

    // Extruded edge when turning
    if (sinT > 0.05) {
      for (let s = 4; s >= 1; s--) {
        traceBlade(LS_HALF_THICK * (s / 4));
        ctx.fillStyle = side;
        ctx.fill();
        ctx.strokeStyle = LS_INK;
        ctx.lineWidth = 2.6;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
    }

    traceBlade(-LS_HALF_THICK);
    const bladeGrad = ctx.createLinearGradient(0, LS_TOP_SPINE_Y, 0, LS_BASE_BOT_Y);
    bladeGrad.addColorStop(0, top);
    bladeGrad.addColorStop(1, side);
    ctx.fillStyle = bladeGrad;
    ctx.fill();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 2.6;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // Upright top spine highlight
    ctx.beginPath();
    ctx.moveTo(toWorldX(Math.max(minBladeX + 3, 68)), projY(43, -LS_HALF_THICK));
    ctx.lineTo(toWorldX(213), projY(43, -LS_HALF_THICK));
    ctx.strokeStyle = 'rgba(255, 249, 237, 0.78)';
    ctx.lineWidth = 2;
    ctx.lineCap = 'round';
    ctx.stroke();

    ctx.restore();
  }

  // Draw the portion of the key outside the keyhole (bow + neck entering from left) with true 3D axial rotation
  drawExternalKey(ctx, cx, pose) {
    const keyholeLeft = cx - 102;
    if (pose.snapped && this.brokenRear) {
      if (this.brokenRear.opacity <= 0.01) return;
      ctx.save();
      ctx.globalAlpha = this.brokenRear.opacity;
      ctx.translate(this.brokenRear.x, this.brokenRear.y);
      ctx.rotate(this.brokenRear.rot);
      ctx.translate(-this.brokenRear.x, -this.brokenRear.y);
      const stubShoulderX = this.brokenRear.x - (86 - 64) * LS_KEY_SCALE;
      this.draw3DBowAndNeck(ctx, stubShoulderX, LS_AXIS_Y, 0, 86, true);
      ctx.restore();
      return;
    }

    if (pose.opacity <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = pose.opacity;
    ctx.beginPath();
    ctx.rect(0, 0, keyholeLeft - 1, LS_H);
    ctx.clip();
    this.draw3DBowAndNeck(ctx, pose.shoulderX, LS_AXIS_Y, pose.angle, 228, false);
    ctx.restore();

    // Strain torque arcs around bow when straining against jammed pins
    if (pose.strain > 0.25 && !pose.snapped) {
      const bx = pose.shoulderX - 24 * LS_KEY_SCALE;
      ctx.save();
      ctx.strokeStyle = `rgba(255, 75, 110, ${0.5 + pose.strain * 0.4})`;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(bx, LS_AXIS_Y, 34, -Math.PI * 0.78, -Math.PI * 0.56);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(bx, LS_AXIS_Y, 34, Math.PI * 0.56, Math.PI * 0.78);
      ctx.stroke();
      ctx.restore();
    }
  }

  draw3DBowAndNeck(ctx, shoulderX, axisY, angle, maxLocalX, jaggedTip) {
    const geom = lsGetBowGeometry(this.bowId);
    const [top, side] = this.keyPalette;
    const cosT = Math.cos(angle);
    const sinT = Math.sin(angle);

    // Flip Y around 56.5 so teeth face down and bow upright orientation stays balanced
    const toWorld = (lx, ly, z) => [
      shoulderX + (lx - 64) * LS_KEY_SCALE,
      axisY + ((113 - ly) - 56.5) * LS_KEY_SCALE * cosT + z * sinT,
    ];

    const traceFullKeySlice = (z, includeHoles = true) => {
      ctx.beginPath();
      // Trace bow outer perimeter from (64, 73) -> around bow -> (64, 40)
      for (let i = 0; i < geom.outer.length; i++) {
        const [px, py] = toWorld(geom.outer[i][0], geom.outer[i][1], z);
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      // Continue along upright top spine & blade stub to maxLocalX
      const endX = Math.min(maxLocalX, 207);
      const [tEndX, tEndY] = toWorld(endX, 73, z);
      ctx.lineTo(tEndX, tEndY);
      if (jaggedTip) {
        const [j1x, j1y] = toWorld(endX - 4, 62, z);
        const [j2x, j2y] = toWorld(endX + 4, 51, z);
        ctx.lineTo(j1x, j1y);
        ctx.lineTo(j2x, j2y);
      }
      const [bEndX, bEndY] = toWorld(endX, 38, z);
      ctx.lineTo(bEndX, bEndY);
      // Connect any visible cuts before maxLocalX on bottom teeth
      const {pitch, centers} = this.layout;
      const edge = pitch / 2 - 1;
      for (let i = this.blank.length - 1; i >= 0; i--) {
        const depth = this.blank[i];
        if (!depth) continue;
        const c = centers[i];
        if (c - edge >= endX) continue;
        const floorY = 38 + depth * 5.8;
        if (c + edge <= endX) {
          ctx.lineTo(...toWorld(c + edge, 38, z));
        }
        ctx.lineTo(...toWorld(Math.min(endX, c + 4), floorY, z));
        ctx.lineTo(...toWorld(c - 4, floorY, z));
        ctx.lineTo(...toWorld(c - edge, 38, z));
      }
      ctx.lineTo(...toWorld(78, 38, z));
      ctx.lineTo(...toWorld(72, 40, z));
      ctx.closePath();

      if (includeHoles) {
        for (const hole of geom.holes) {
          for (let i = 0; i < hole.length; i++) {
            const [hx, hy] = toWorld(hole[i][0], hole[i][1], z);
            if (i === 0) ctx.moveTo(hx, hy);
            else ctx.lineTo(hx, hy);
          }
          ctx.closePath();
        }
      }
    };

    // 1. Render extruded thickness slices (back-to-front) for crisp 3D depth during rotation or subtle drop shadow at rest
    const slices = sinT > 0.04 ? 6 : 1;
    for (let s = slices; s >= 1; s--) {
      const z = sinT > 0.04 ? lsLerp(-LS_HALF_THICK, LS_HALF_THICK, s / slices) : 0;
      const yDrop = sinT > 0.04 ? 0 : 3.2;
      ctx.save();
      ctx.translate(0, yDrop);
      traceFullKeySlice(z, true);
      ctx.fillStyle = side;
      ctx.fill('evenodd');
      ctx.strokeStyle = LS_INK;
      ctx.lineWidth = 3;
      ctx.lineJoin = 'round';
      ctx.stroke();
      ctx.restore();
    }

    // 2. Front face with upright world-coordinate top-down gradient
    const frontZ = sinT > 0.04 ? -LS_HALF_THICK : 0;
    traceFullKeySlice(frontZ, true);
    const keyGrad = ctx.createLinearGradient(0, axisY - 24, 0, axisY + 24);
    keyGrad.addColorStop(0, top);
    keyGrad.addColorStop(1, side);
    ctx.fillStyle = keyGrad;
    ctx.fill('evenodd');
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();

    // 3. Top-edge specular highlight (always on top in upright world space)
    ctx.save();
    ctx.strokeStyle = 'rgba(255, 249, 237, 0.8)';
    ctx.lineWidth = 2.2;
    ctx.lineCap = 'round';
    for (const seg of geom.glint) {
      ctx.beginPath();
      for (let i = 0; i < seg.length; i++) {
        const [gx, gy] = toWorld(seg[i][0], seg[i][1], frontZ);
        if (i === 0) ctx.moveTo(gx, gy);
        else ctx.lineTo(gx, gy);
      }
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(...toWorld(68, 70, frontZ));
    ctx.lineTo(...toWorld(Math.min(maxLocalX - 3, 200), 70, frontZ));
    ctx.stroke();
    ctx.restore();
  }

  // Front lip of the keyhole collar so the blade passes cleanly INSIDE the escutcheon slot
  drawKeyholeEscutcheonFront(ctx, cx) {
    const x = cx - 106;
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(x - 8, 174);
    ctx.lineTo(x + 4, 168);
    ctx.lineTo(x + 21, 168);
    ctx.lineTo(x + 21, 177);
    ctx.lineTo(x - 2, 177);
    ctx.lineTo(x - 2, 199);
    ctx.lineTo(x + 21, 199);
    ctx.lineTo(x + 21, 208);
    ctx.lineTo(x + 4, 208);
    ctx.lineTo(x - 8, 202);
    ctx.closePath();
    ctx.fillStyle = '#ebe5fa';
    ctx.fill();
    ctx.strokeStyle = LS_INK;
    ctx.lineWidth = 3;
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  drawIndicatorGems(ctx, cx) {
    for (let i = 0; i < this.keyCount; i++) {
      const gx = cx + (i - (this.keyCount - 1) / 2) * 23;
      const gy = 281;
      const done = i < this.keyIndex || this.phase === 'success' || (this.phase === 'validate' && this.matches && this.validateFraction > 0.82);
      const active = i === this.keyIndex;
      const color = keyColors[keyColorIndex(this.levelNumber, i)][0];
      ctx.save();
      ctx.beginPath();
      ctx.arc(gx, gy, 7.6, 0, Math.PI * 2);
      ctx.fillStyle = done || active ? color : 'rgba(255, 253, 247, 0.58)';
      ctx.fill();
      ctx.strokeStyle = LS_INK;
      ctx.lineWidth = 2.1;
      ctx.stroke();
      if (done) {
        ctx.beginPath();
        ctx.moveTo(gx - 3.2, gy + 0.2);
        ctx.lineTo(gx - 0.8, gy + 2.6);
        ctx.lineTo(gx + 3.6, gy - 2.4);
        ctx.strokeStyle = LS_INK;
        ctx.lineWidth = 2.1;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  drawVfx(ctx, cx) {
    // Snap fracture starburst flash
    if (this.fractureFlash > 0.02) {
      const fx = cx - 88;
      const fy = LS_AXIS_Y;
      const s = 10 + (1 - this.fractureFlash) * 22;
      ctx.save();
      ctx.globalAlpha = this.fractureFlash;
      ctx.translate(fx, fy);
      ctx.fillStyle = '#fff59c';
      ctx.strokeStyle = '#ff4b6e';
      ctx.lineWidth = 2;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const ang = (i * Math.PI) / 4;
        const r = i % 2 === 0 ? s : s * 0.36;
        if (i === 0) ctx.moveTo(Math.cos(ang) * r, Math.sin(ang) * r);
        else ctx.lineTo(Math.cos(ang) * r, Math.sin(ang) * r);
      }
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Flying plastic shards
    for (const p of this.shards) {
      ctx.save();
      ctx.globalAlpha = lsClamp(p.life, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = LS_INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-p.size, -p.size * 0.5);
      ctx.lineTo(p.size, -p.size * 0.3);
      ctx.lineTo(p.size * 0.4, p.size * 0.7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Unlock confetti & 4-point star glints
    for (const p of this.particles) {
      ctx.save();
      ctx.globalAlpha = lsClamp(p.life, 0, 1);
      ctx.translate(p.x, p.y);
      ctx.rotate(p.rot);
      ctx.fillStyle = p.color;
      ctx.strokeStyle = LS_INK;
      ctx.lineWidth = 1.4;
      lsRoundRectPath(ctx, -p.size, -p.size * 0.6, p.size * 2, p.size * 1.2, 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    if (this.phase === 'success') {
      for (const g of this.glints) {
        const pulse = this.reducedMotion ? 1 : 0.72 + 0.28 * Math.sin(this.phaseClock * 4.5 + g.phase);
        const appear = this.reducedMotion ? 1 : lsEaseOutBack((this.phaseClock - g.phase * 0.08) / 0.32);
        const r = g.size * pulse * appear;
        if (r <= 0.5) continue;
        ctx.save();
        ctx.translate(cx + g.dx, 175 + g.dy);
        ctx.fillStyle = g.color;
        ctx.beginPath();
        ctx.moveTo(0, -r);
        ctx.quadraticCurveTo(r * 0.14, -r * 0.14, r, 0);
        ctx.quadraticCurveTo(r * 0.14, r * 0.14, 0, r);
        ctx.quadraticCurveTo(-r * 0.14, r * 0.14, -r, 0);
        ctx.quadraticCurveTo(-r * 0.14, -r * 0.14, 0, -r);
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
    }
  }
}
