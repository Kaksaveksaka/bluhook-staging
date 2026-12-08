import {BoardCamera, detailZoomForViewport} from './camera.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
export const LOOP_TILE_SIZE = 44;
export const LOOP_PAD = 36;

const CANONICAL_PATHS = Object.freeze({
  curve: 'M22,0 A22,22 0 0 0 44,22',
  straight: 'M22,0 L22,44',
  tee: 'M22,0 A22,22 0 0 0 44,22 M22,44 A22,22 0 0 1 44,22',
  cross: 'M22,0 A22,22 0 0 0 44,22 M44,22 A22,22 0 0 0 22,44 M22,44 A22,22 0 0 0 0,22 M0,22 A22,22 0 0 0 22,0'
});

function svgEl(tag, attrs = {}) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  return node;
}

export class LoopRenderer {
  constructor(svg) {
    this.svg = svg;
    this.groups = new Map();
    this.camera = new BoardCamera(1, 1, {panPadX: 0.38, panPadY: 0.24});
    this.pointers = new Map();
    this.dragged = false;
    this.ignoreClick = false;
    this.inputLocked = false;
    this.homePreview = false;
    this.width = 1;
    this.height = 1;
    this.onTap = null;
    this.onCameraChange = null;
    this.pulseTimer = null;
    this.hintTimer = null;
    this.bindGestures();
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(() => {
        if (this.pendingDetailZoom) this.startDetailView();
      }).observe(svg);
    }
  }

  viewportAspect() {
    const r = this.svg.getBoundingClientRect();
    return r.width > 0 && r.height > 0 ? r.width / r.height : (this.width / this.height || 1);
  }

  screenMetrics() {
    const r = this.svg.getBoundingClientRect();
    const v = this.camera.view;
    const scale = Math.min(r.width / v.width, r.height / v.height) || 1;
    return {
      r,
      v,
      scale,
      ox: (r.width - v.width * scale) / 2,
      oy: (r.height - v.height * scale) / 2
    };
  }

  worldPoint(x, y) {
    const {r, v, scale, ox, oy} = this.screenMetrics();
    return [v.x + (x - r.left - ox) / scale, v.y + (y - r.top - oy) / scale];
  }

  applyCamera() {
    const v = this.camera.view;
    this.svg.setAttribute('viewBox', `${v.x} ${v.y} ${v.width} ${v.height}`);
    this.onCameraChange?.();
  }

  isGridFullyVisible(margin = 16) {
    if (!this.width || !this.height) return true;
    const {visW, visH} = this.camera.bounds(this.viewportAspect());
    const minX = this.camera.cx - visW / 2;
    const maxX = this.camera.cx + visW / 2;
    const minY = this.camera.cy - visH / 2;
    const maxY = this.camera.cy + visH / 2;
    return minX <= margin && maxX >= this.width - margin && minY <= margin && maxY >= this.height - margin;
  }

  cancelCameraAnim() {
    if (this.cameraAnim) {
      cancelAnimationFrame(this.cameraAnim);
      this.cameraAnim = null;
    }
  }

  fit() {
    this.cancelCameraAnim();
    this.pendingDetailZoom = false;
    this.camera.fit();
    this.applyCamera();
  }

  playTargetZoom(rect) {
    const cols = this.state?.level?.cols ?? 0;
    const rows = this.state?.level?.rows ?? 0;
    if ((cols > 11 || rows > 11) && rect?.width && rect?.height) {
      return Math.max(
        this.camera.fitZoom,
        detailZoomForViewport(this.width, this.height, rect.width, rect.height, 26)
      );
    }
    return this.camera.fitZoom;
  }

  startDetailView() {
    const r = this.svg.getBoundingClientRect();
    if (!r.width || !r.height) return;
    this.camera.zoom = this.playTargetZoom(r);
    this.pendingDetailZoom = false;
    this.applyCamera();
  }

  setHomePreview(active, animate = false, reducedMotion = false) {
    this.homePreview = active;
    if (!this.state) return;
    if (active) {
      this.cancelCameraAnim();
      this.pendingDetailZoom = false;
      this.camera.reset(this.width, this.height, 1);
      this.camera.zoom = 1.12;
      this.applyCamera();
    } else if (animate) {
      this.animateToPlayView(reducedMotion);
    } else {
      this.fit();
    }
  }

  animateToPlayView(reducedMotion = false, targetRect = null) {
    this.cancelCameraAnim();
    this.pendingDetailZoom = false;
    const rect = targetRect ?? this.svg.getBoundingClientRect();
    const targetZoom = this.playTargetZoom(rect);
    const startZoom = this.camera.zoom;
    const startX = this.camera.cx;
    const startY = this.camera.cy;
    const endX = this.width / 2;
    const endY = this.height / 2;

    if (
      reducedMotion ||
      typeof requestAnimationFrame === 'undefined' ||
      (Math.abs(targetZoom - startZoom) < 0.002 && Math.abs(endX - startX) < 0.5 && Math.abs(endY - startY) < 0.5)
    ) {
      this.camera.cx = endX;
      this.camera.cy = endY;
      this.camera.zoom = targetZoom;
      this.applyCamera();
      return;
    }

    const start = performance.now();
    const duration = 440;
    const step = now => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.cx = startX + (endX - startX) * ease;
      this.camera.cy = startY + (endY - startY) * ease;
      this.camera.zoom = startZoom + (targetZoom - startZoom) * ease;
      this.applyCamera();
      if (t < 1) this.cameraAnim = requestAnimationFrame(step);
      else this.cameraAnim = null;
    };
    this.cameraAnim = requestAnimationFrame(step);
  }

  bounceBack() {
    const aspect = this.viewportAspect();
    const {out, targetCx, targetCy} = this.camera.isOutOfBounds(aspect);
    if (!out) return;
    this.cancelCameraAnim();
    const startX = this.camera.cx;
    const startY = this.camera.cy;
    const reduced = this.svg.ownerDocument?.documentElement?.classList?.contains('reduced-motion');
    if (reduced || typeof requestAnimationFrame === 'undefined') {
      this.camera.cx = targetCx;
      this.camera.cy = targetCy;
      this.applyCamera();
      return;
    }
    const start = performance.now();
    const duration = 240;
    const step = now => {
      const t = Math.min(1, (now - start) / duration);
      const ease = 1 - Math.pow(1 - t, 3);
      this.camera.cx = startX + (targetCx - startX) * ease;
      this.camera.cy = startY + (targetCy - startY) * ease;
      this.applyCamera();
      if (t < 1) this.cameraAnim = requestAnimationFrame(step);
      else this.cameraAnim = null;
    };
    this.cameraAnim = requestAnimationFrame(step);
  }

  bindGestures() {
    const svg = this.svg;
    const points = this.pointers;
    const win = svg.ownerDocument?.defaultView ?? svg;
    const pinch = () => {
      const [a, b] = [...points.values()];
      return {
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2,
        d: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y))
      };
    };

    svg.addEventListener('pointerdown', e => {
      if (this.inputLocked) return;
      this.cancelCameraAnim();
      this.pendingDetailZoom = false;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (!points.size) {
        this.dragged = false;
        this.ignoreClick = false;
        this.origin = {x: e.clientX, y: e.clientY};
        this.last = {...this.origin};
      }
      points.set(e.pointerId, {x: e.clientX, y: e.clientY});
      if (points.size === 1) {
        const tileGroup = e.target?.closest?.('.loop-tile');
        tileGroup?.classList.add('pressed');
      } else {
        this.dragged = true;
        svg.querySelectorAll('.pressed').forEach(g => g.classList.remove('pressed'));
        this.pinch = pinch();
      }
    });

    const onMove = e => {
      if (this.inputLocked || !points.has(e.pointerId)) return;
      this.pendingDetailZoom = false;
      points.set(e.pointerId, {x: e.clientX, y: e.clientY});
      const aspect = this.viewportAspect();
      if (points.size === 1) {
        if (!this.dragged && Math.hypot(e.clientX - this.origin.x, e.clientY - this.origin.y) < 7) return;
        this.dragged = true;
        svg.querySelectorAll('.pressed').forEach(g => g.classList.remove('pressed'));
        const {scale} = this.screenMetrics();
        this.camera.panElastic((e.clientX - this.last.x) / scale, (e.clientY - this.last.y) / scale, aspect);
        this.last = {x: e.clientX, y: e.clientY};
      } else {
        const next = pinch();
        const prev = this.pinch;
        if (!prev) {
          this.pinch = next;
          return;
        }
        if (!this.dragged && Math.abs(next.d - prev.d) < 4 && Math.hypot(next.x - prev.x, next.y - prev.y) < 4) return;
        this.dragged = true;
        svg.querySelectorAll('.pressed').forEach(g => g.classList.remove('pressed'));
        const {scale} = this.screenMetrics();
        this.camera.panElastic((next.x - prev.x) / scale, (next.y - prev.y) / scale, aspect);
        this.applyCamera();
        const anchor = this.worldPoint(next.x, next.y);
        this.camera.zoomAt(next.d / prev.d, ...anchor, aspect);
        this.pinch = next;
      }
      if (e.cancelable) e.preventDefault();
      this.applyCamera();
      svg.classList.add('panning');
    };

    const finish = e => {
      if (!points.has(e.pointerId)) return;
      points.delete(e.pointerId);
      svg.querySelectorAll('.pressed').forEach(g => g.classList.remove('pressed'));
      if (this.dragged) {
        this.ignoreClick = true;
        clearTimeout(this.ignoreClickTimer);
        this.ignoreClickTimer = setTimeout(() => { this.ignoreClick = false; }, 240);
      }
      if (points.size >= 2) {
        this.pinch = pinch();
      } else {
        this.pinch = null;
        if (points.size === 1) {
          this.last = {...[...points.values()][0]};
          this.origin = {...this.last};
        }
      }
      if (!points.size) {
        svg.classList.remove('panning');
        if (!this.inputLocked) this.bounceBack();
      }
    };

    win.addEventListener('pointermove', onMove, {passive: false});
    win.addEventListener('pointerup', finish);
    win.addEventListener('pointercancel', finish);

    svg.addEventListener('touchstart', e => {
      if (!this.inputLocked && e.touches.length >= 2 && e.cancelable) e.preventDefault();
    }, {passive: false});

    svg.addEventListener('touchmove', e => {
      if (this.inputLocked || !e.cancelable) return;
      const moved = e.touches.length === 1 && this.origin &&
        Math.hypot(e.touches[0].clientX - this.origin.x, e.touches[0].clientY - this.origin.y) >= 5;
      if (e.touches.length >= 2 || this.dragged || moved) e.preventDefault();
    }, {passive: false});

    svg.addEventListener('click', e => {
      if (this.ignoreClick) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    }, true);

    svg.addEventListener('dragstart', e => e.preventDefault());

    svg.addEventListener('wheel', e => {
      if (this.inputLocked) return;
      this.cancelCameraAnim();
      this.pendingDetailZoom = false;
      e.preventDefault();
      const delta = e.deltaY * (e.deltaMode === 1 ? 16 : 1);
      const point = this.worldPoint(e.clientX, e.clientY);
      this.camera.zoomAt(Math.exp(-Math.max(-500, Math.min(500, delta)) * 0.002), ...point, this.viewportAspect());
      this.applyCamera();
    }, {passive: false});

    win.addEventListener('keydown', e => {
      if (this.inputLocked) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target?.tagName)) return;
      if (svg.ownerDocument?.querySelector('dialog[open]')) return;
      if (['+', '=', '-', '0', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        const aspect = this.viewportAspect();
        if (e.key === '0') {
          this.fit();
        } else if (['+', '=', '-'].includes(e.key)) {
          this.camera.zoomAt(e.key === '-' ? 0.8 : 1.25, this.camera.cx, this.camera.cy, aspect);
          this.applyCamera();
        } else {
          this.camera.panElastic(
            e.key === 'ArrowLeft' ? 45 : e.key === 'ArrowRight' ? -45 : 0,
            e.key === 'ArrowUp' ? 45 : e.key === 'ArrowDown' ? -45 : 0,
            aspect
          );
          this.applyCamera();
          clearTimeout(this.keyBounceTimer);
          this.keyBounceTimer = setTimeout(() => this.bounceBack(), 140);
        }
      }
    });
  }

  render(state, {preserveCamera = false} = {}) {
    this.clearPulse();
    this.state = state;
    this.groups.clear();
    this.svg.innerHTML = '';
    this.svg.classList.remove('board-solved');

    const {cols, rows} = state.level;
    this.width = cols * LOOP_TILE_SIZE + LOOP_PAD * 2;
    this.height = rows * LOOP_TILE_SIZE + LOOP_PAD * 2;

    if (!preserveCamera) {
      this.camera.reset(this.width, this.height, 1);
      if (this.homePreview) {
        this.camera.zoom = 1.12;
      } else {
        const rect = this.svg.getBoundingClientRect();
        if (rect.width > 0 && rect.height > 0) {
          this.camera.zoom = this.playTargetZoom(rect);
          this.pendingDetailZoom = false;
        } else {
          this.pendingDetailZoom = cols > 11 || rows > 11;
        }
      }
      this.applyCamera();
    }

    const defs = svgEl('defs');
    const filter = svgEl('filter', {
      id: 'loop-energy-glow',
      x: '-40%',
      y: '-40%',
      width: '180%',
      height: '180%'
    });
    filter.append(
      svgEl('feGaussianBlur', {in: 'SourceGraphic', stdDeviation: '3.2', result: 'blur'}),
      svgEl('feMerge')
    );
    filter.lastChild.append(
      svgEl('feMergeNode', {in: 'blur'}),
      svgEl('feMergeNode', {in: 'SourceGraphic'})
    );
    defs.append(filter);

    const silhouetteLayer = svgEl('g', {class: 'loop-silhouette-layer', 'aria-hidden': 'true'});
    const tilesLayer = svgEl('g', {class: 'loop-tiles-layer'});
    const sparksLayer = svgEl('g', {class: 'loop-sparks-layer', 'aria-hidden': 'true'});

    for (const tile of state.tiles) {
      const tx = LOOP_PAD + tile.x * LOOP_TILE_SIZE;
      const ty = LOOP_PAD + tile.y * LOOP_TILE_SIZE;

      silhouetteLayer.append(svgEl('rect', {
        class: 'loop-cell-pad',
        x: tx + 2,
        y: ty + 2,
        width: LOOP_TILE_SIZE - 4,
        height: LOOP_TILE_SIZE - 4,
        rx: 10
      }));

      const group = svgEl('g', {
        class: `loop-tile loop-kind-${tile.kind}`,
        'data-id': tile.id,
        role: 'button',
        tabindex: 0,
        transform: `translate(${tx}, ${ty})`
      });

      const hit = svgEl('rect', {
        class: 'loop-hit',
        x: 0,
        y: 0,
        width: LOOP_TILE_SIZE,
        height: LOOP_TILE_SIZE,
        fill: 'transparent'
      });

      const rotor = svgEl('g', {class: 'loop-rotor'});
      rotor.style.transform = `rotate(${tile.visualTurns * 90}deg)`;

      const rotorFrame = svgEl('rect', {
        class: 'loop-rotor-frame',
        x: 0,
        y: 0,
        width: LOOP_TILE_SIZE,
        height: LOOP_TILE_SIZE,
        fill: 'transparent',
        stroke: 'none',
        'pointer-events': 'none'
      });

      const d = CANONICAL_PATHS[tile.kind] ?? '';
      const halo = svgEl('path', {class: 'loop-halo', d});
      const outline = svgEl('path', {class: 'loop-outline', d});
      const stroke = svgEl('path', {class: 'loop-stroke', d});
      const pulse = svgEl('path', {class: 'loop-pulse', d});

      rotor.append(rotorFrame, halo, outline, stroke, pulse);

      const lockDot = svgEl('circle', {
        class: 'loop-lock-dot',
        cx: LOOP_TILE_SIZE / 2,
        cy: LOOP_TILE_SIZE / 2,
        r: 4.5,
        'aria-hidden': 'true'
      });

      group.append(hit, rotor, lockDot);

      group.addEventListener('click', e => {
        if (this.inputLocked || this.ignoreClick) return;
        e.stopPropagation();
        this.onTap?.(tile.id);
      });

      group.addEventListener('keydown', e => {
        if (this.inputLocked) return;
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          this.onTap?.(tile.id);
        }
      });

      tilesLayer.append(group);
      this.groups.set(tile.id, {group, rotor, tile});
      this.updateTileAria(group, tile);
    }

    this.sparksLayer = sparksLayer;
    this.svg.append(defs, silhouetteLayer, tilesLayer, sparksLayer);
    this.syncClosedStates(state.analysis);
  }

  updateTileAria(group, tile) {
    const label = `${tile.kind} segment at row ${tile.y + 1} column ${tile.x + 1}${tile.locked ? ', locked by hint' : '. Tap or press Enter to rotate 90 degrees.'}`;
    group.setAttribute('aria-label', label);
  }

  syncTile(tile) {
    const entry = this.groups.get(tile.id);
    if (!entry) return;
    entry.rotor.style.transform = `rotate(${tile.visualTurns * 90}deg)`;
    entry.group.classList.toggle('is-locked', tile.locked);
    this.updateTileAria(entry.group, tile);
  }

  pulseSymmetric(id) {
    const entry = this.groups.get(id);
    if (!entry) return;
    entry.group.classList.remove('sym-shimmer');
    void entry.group.offsetWidth;
    entry.group.classList.add('sym-shimmer');
  }

  highlightHint(id) {
    clearTimeout(this.hintTimer);
    for (const {group} of this.groups.values()) group.classList.remove('is-hinted');
    const entry = this.groups.get(id);
    if (!entry) return;
    entry.group.classList.add('is-hinted');
    this.hintTimer = setTimeout(() => {
      entry.group.classList.remove('is-hinted');
    }, 1100);
  }

  syncClosedStates(analysis) {
    for (const [id, {group, tile}] of this.groups.entries()) {
      group.classList.toggle('is-closed', analysis.closedTileIds.has(id));
      group.classList.toggle('is-locked', tile.locked);
    }
  }

  clearPulse() {
    clearTimeout(this.pulseTimer);
    this.pulseTimer = null;
    if (this.sparksLayer) this.sparksLayer.innerHTML = '';
    for (const {group} of this.groups.values()) {
      group.classList.remove('energized');
      group.style.removeProperty('--pulse-delay');
    }
  }

  playEnergyPulse(state, originId = null, {reduced = false} = {}) {
    this.clearPulse();
    this.svg.classList.add('board-solved');
    const {steps, maxStep} = state.waveDistances(originId);

    const sparkCandidates = [];
    for (const tile of state.tiles) {
      const entry = this.groups.get(tile.id);
      if (!entry) continue;
      const step = steps.get(tile.id) ?? 0;
      const delayMs = reduced ? 0 : step * 48;
      entry.group.style.setProperty('--pulse-delay', `${delayMs}ms`);
      entry.group.classList.add('energized');
      sparkCandidates.push({tile, delayMs});
    }

    if (!reduced && this.sparksLayer) {
      const stride = Math.max(1, Math.ceil(sparkCandidates.length / 56));
      for (let i = 0; i < sparkCandidates.length; i += stride) {
        const {tile, delayMs} = sparkCandidates[i];
        const cx = LOOP_PAD + tile.x * LOOP_TILE_SIZE + LOOP_TILE_SIZE / 2;
        const cy = LOOP_PAD + tile.y * LOOP_TILE_SIZE + LOOP_TILE_SIZE / 2;
        const spark = svgEl('circle', {
          class: 'energy-spark',
          cx,
          cy,
          r: 4.5
        });
        spark.style.setProperty('--pulse-delay', `${delayMs}ms`);
        this.sparksLayer.append(spark);
      }
    }

    const duration = reduced ? 40 : Math.min(1450, 720 + maxStep * 44);
    return new Promise(resolve => {
      this.pulseTimer = setTimeout(() => {
        this.pulseTimer = null;
        resolve();
      }, duration);
    });
  }
}
