import { BoardCamera } from './camera.js';

export class ClockCamera {
  constructor(svg, active, cancelGear) {
    this.svg = svg;
    this.active = active;
    this.cancelGear = cancelGear;
    this.camera = new BoardCamera(360, 426, { panPadX: .2, panPadY: .24 });
    this.pointers = new Map();
    this.moved = false;
    this.blockClick = false;
    svg.addEventListener('pointerdown', event => this.down(event));
    window.addEventListener('pointermove', event => this.move(event));
    window.addEventListener('pointerup', event => this.end(event));
    window.addEventListener('pointercancel', event => this.end(event));
    svg.addEventListener('wheel', event => this.wheel(event), { passive: false });
    svg.addEventListener('keydown', event => this.key(event));
    svg.addEventListener('click', event => {
      if (!this.blockClick || !event.detail) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    }, true);
  }

  configure(enabled) {
    this.pointers.clear();
    this.moved = this.blockClick = false;
    this.svg.toggleAttribute('data-zoomable', enabled);
    if (enabled) this.svg.setAttribute('tabindex', '0');
    else this.svg.removeAttribute('tabindex');
    this.fit();
  }

  get pinching() { return this.pointers.size > 1; }

  point(x, y) {
    return new DOMPoint(x, y).matrixTransform(this.svg.getScreenCTM().inverse());
  }

  get aspect() {
    const rect = this.svg.getBoundingClientRect();
    return rect.width / rect.height;
  }

  apply() {
    const { x, y, width, height } = this.camera.view;
    this.svg.setAttribute('viewBox', [x, y, width, height].join(' '));
  }

  fit() {
    this.camera.fit();
    this.apply();
  }

  down(event) {
    if (!this.active() || (event.pointerType === 'mouse' && event.button !== 0)) return;
    this.blockClick = false;
    if (!this.pointers.size) this.moved = false;
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY,
      pan: !event.target.closest('[data-peg]'), startX: event.clientX, startY: event.clientY });
    if (this.pinching) {
      this.cancelGear();
      this.moved = true;
      for (const id of this.pointers.keys()) this.svg.setPointerCapture(id);
    }
  }

  move(event) {
    const old = this.pointers.get(event.pointerId);
    if (!old || !this.active()) return;
    const next = { ...old, x: event.clientX, y: event.clientY };
    this.pointers.set(event.pointerId, next);
    if (this.pinching) {
      const other = [...this.pointers].find(([id]) => id !== event.pointerId)[1];
      const oldDistance = Math.hypot(old.x - other.x, old.y - other.y);
      const newDistance = Math.hypot(next.x - other.x, next.y - other.y);
      if (oldDistance < 6 || newDistance < 6) return;
      const previousCenter = this.point((old.x + other.x)/2, (old.y + other.y)/2);
      const nextCenter = this.point((next.x + other.x)/2, (next.y + other.y)/2);
      this.camera.pan(nextCenter.x - previousCenter.x, nextCenter.y - previousCenter.y, this.aspect);
      this.apply();
      const anchor = this.point((next.x + other.x)/2, (next.y + other.y)/2);
      this.camera.zoomAt(newDistance / oldDistance, anchor.x, anchor.y, this.aspect);
    } else if (old.pan) {
      if (!this.moved && Math.hypot(next.x - old.startX, next.y - old.startY) < 5) return;
      this.moved = true;
      if (!this.svg.hasPointerCapture(event.pointerId)) this.svg.setPointerCapture(event.pointerId);
      const a = this.point(old.x, old.y);
      const b = this.point(next.x, next.y);
      this.camera.pan(b.x - a.x, b.y - a.y, this.aspect);
    } else return;
    this.apply();
  }

  end(event) {
    if (!this.pointers.delete(event.pointerId)) return;
    if (this.moved) this.blockClick = true;
    if (!this.pointers.size) this.moved = false;
  }

  wheel(event) {
    if (!this.active()) return;
    event.preventDefault();
    const factor = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? 420 : 1;
    const delta = Math.max(-500, Math.min(500, event.deltaY * factor));
    const point = this.point(event.clientX, event.clientY);
    this.camera.zoomAt(Math.exp(-delta * .002), point.x, point.y, this.aspect);
    this.apply();
  }

  key(event) {
    if (!this.active() || event.target !== this.svg) return;
    const directions = { ArrowLeft:[30,0], ArrowRight:[-30,0], ArrowUp:[0,30], ArrowDown:[0,-30] };
    if (event.key === '0') this.fit();
    else if (['+','=','-'].includes(event.key)) {
      this.camera.zoomAt(event.key === '-' ? .8 : 1.25, this.camera.cx, this.camera.cy, this.aspect);
    } else if (directions[event.key]) this.camera.pan(...directions[event.key], this.aspect);
    else return;
    event.preventDefault();
    this.apply();
  }
}
