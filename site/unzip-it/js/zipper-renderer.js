import {BoardRenderer,COLORS,el,roundedCorners,toPoint} from './renderer.js';
import {ZIPPER_ACCENTS} from './zipper.js';

const ZIPPER_COLORS = [...COLORS,...ZIPPER_ACCENTS];
const zipClamp = (n, low, high) => Math.min(high, Math.max(low, n));
const zipLerp = (a, b, t) => a + (b - a) * t;
const toothPitch = 4.6;
const crossedTeeth = (from, to) => Math.floor(to/toothPitch)-Math.floor(from/toothPitch);
const zipEndTolerance = 4;
const liftOffset = axis => axis==='horizontal' ? [0,-5] : [-5,0];

function makeRail(points, bridges) {
  const samples = [{x:points[0][0], y:points[0][1], s:0}];
  let path = `M${points[0]}`;
  function add([x, y]) {
    const previous = samples.at(-1);
    const length = Math.hypot(x - previous.x, y - previous.y);
    if (length > .01) samples.push({x, y, s:previous.s + length});
  }
  for (const {enter, control, leave} of roundedCorners(points,14)) {
    const turn = (control[0]-enter[0])*(leave[1]-control[1])-(control[1]-enter[1])*(leave[0]-control[0]);
    if (!turn) continue;
    const cx = enter[0]+leave[0]-control[0], cy = enter[1]+leave[1]-control[1];
    const radius = Math.hypot(enter[0]-cx,enter[1]-cy);
    const angle = Math.atan2(enter[1]-cy,enter[0]-cx);
    const sweep = Math.sign(turn);
    path += `L${enter}A${radius},${radius} 0 0 ${turn>0?1:0} ${leave}`;
    add(enter);
    for (let step=1; step<10; step++) {
      const t=angle+sweep*Math.PI*step/20;
      add([cx+Math.cos(t)*radius,cy+Math.sin(t)*radius]);
    }
    add(leave);
  }
  add(points.at(-1));
  const flat = {samples,length:samples.at(-1).s,path:path+`L${points.at(-1)}`};
  if (!bridges.size) return flat;
  const lifts = [...bridges.values()].map(cell => {
    const s = projectRail(flat,toPoint(cell),0,flat.length).s;
    const angle = railPoint(flat,s).angle;
    return {s, offset:liftOffset(Math.abs(Math.sin(angle))<.5?'horizontal':'vertical')};
  }).sort((a,b)=>a.s-b.s);
  const positions = new Set(samples.map(point=>point.s));
  for (const lift of lifts) {
    for (let step=-16; step<=16; step+=4) positions.add(zipClamp(lift.s+step,0,flat.length));
  }
  const raised = [...positions].sort((a,b)=>a-b).map(s => {
    const {x,y} = railPoint(flat,s);
    const lift = lifts.find(point=>Math.abs(point.s-s)<16);
    if (!lift) return [x,y];
    const arch = (1-((s-lift.s)/16)**2)**2;
    return [x+lift.offset[0]*arch,y+lift.offset[1]*arch];
  });
  samples.splice(1);
  raised.slice(1).forEach(add);
  return {samples, length:samples.at(-1).s, path:zipTrace(samples)};
}

function railPoint(rail, travel) {
  const s = zipClamp(travel, 0, rail.length);
  const i = rail.samples.findIndex((point, index) => index > 0 && point.s >= s);
  const [a, b] = [rail.samples[i - 1], rail.samples[i]];
  const t = (s - a.s) / (b.s - a.s);
  return {x:zipLerp(a.x, b.x, t), y:zipLerp(a.y, b.y, t), s, angle:Math.atan2(b.y - a.y, b.x - a.x)};
}

function projectRail(rail, [x, y], low, high) {
  let best = {s:low, error:Infinity, side:0};
  for (let i = 1; i < rail.samples.length; i++) {
    const a = rail.samples[i - 1], b = rail.samples[i];
    if (b.s < low || a.s > high) continue;
    const length = b.s - a.s;
    const ux = (b.x - a.x) / length, uy = (b.y - a.y) / length;
    const step = zipClamp((x - a.x) * ux + (y - a.y) * uy, Math.max(0, low - a.s), Math.min(length, high - a.s));
    const ox = x - a.x - ux * step, oy = y - a.y - uy * step;
    const error = Math.hypot(ox, oy);
    if (error < best.error) best = {s:a.s + step, error, side:oy * ux - ox * uy};
  }
  return best;
}

function directionalTravel(rail, distance, dx, dy){
  const length = Math.hypot(dx,dy);
  const steps = Math.ceil(length / 8);
  let travel = distance;
  for(let i=0;i<steps;i++){
    const anchor = railPoint(rail,travel);
    // Look a little ahead and behind the tab so a finger can cut a corner
    // without snapping the tab to a different leg of the zipper.
    const alignment = next => {
      const target = railPoint(rail,next);
      const x = target.x-anchor.x, y = target.y-anchor.y;
      const chord = Math.hypot(x,y);
      return chord ? (dx*x+dy*y)/(length*chord) : 0;
    };
    const forward = alignment(travel+14);
    const backward = alignment(travel-14);
    if(Math.max(forward,backward)<.25)break;
    const amount = forward>=backward ? forward : -backward;
    travel = zipClamp(travel+amount*length/steps,0,rail.length);
  }
  return travel;
}

const zipTrace = points => points.length ? `M${points.map(({x,y})=>`${x.toFixed(2)},${y.toFixed(2)}`).join('L')}` : '';

export class ZipperRenderer extends BoardRenderer {
  constructor(svg) {
    super(svg,{showGrid:false});
  }

  orderedPieces(state) {
    const active = new Map(state.remaining.map(piece => [piece.id,piece]));
    return [...state.layers.keys()].filter(id => active.has(id)).map(id => active.get(id));
  }

  makePiece(piece) {
    const group = el('g',{class:'zipper-piece','data-id':piece.id,role:'button',tabindex:0,
      'aria-label':`Zipper ${piece.id+1}. Tap or press Enter to unzip. Drag the tab either way to move it manually.`});
    const layer = this.state.layers.get(piece.id);
    const color = ZIPPER_COLORS[layer.color];
    group.style.setProperty('--tape', color);
    const rail = makeRail(layer.points.map(toPoint),layer.bridges);
    let rim;
    if (layer.bridges.size) {
      const id = `${this.svg.id}-zipper-bridge-${piece.id}`;
      const clip = el('clipPath',{id});
      for (const cell of layer.bridges.values()) {
        const [cx,cy] = toPoint(cell);
        clip.append(el('circle',{cx,cy,r:19}));
      }
      const bridge = el('g',{class:'zip-bridges','clip-path':`url(#${id})`,'aria-hidden':'true'});
      rim = el('g',{class:'zip-bridge-rim'});
      bridge.append(rim);
      group.append(clip,bridge);
    }
    const makeRibbon = (width, split) => {
      const body = el('g',{class:split?'zip-split':'zip-closed','stroke-width':width});
      const paths = ['zip-shadow','zip-hint-track','zip-edge','zip-color','zip-tooth-bed','zip-teeth'].map(cls => el('path',{class:cls}));
      body.append(...paths);
      group.append(body);
      if (rim) {
        const wall = el('path',{'stroke-width':width});
        rim.append(wall);
        paths.unshift(wall);
      }
      return paths;
    };
    const open = [makeRibbon(7,true),makeRibbon(7,true)];
    const closed = makeRibbon(14,false);
    const tab = el('g',{class:'zip-tab'});
    tab.append(
      el('rect',{class:'zip-slider',x:-5,y:-6.6,width:10,height:13.2,rx:2.5}),
      el('path',{class:'zip-grip',d:'M-4,-7 H5 Q9,-7 10,-3 V3 Q9,7 5,7 H-4 Q-7,7 -7,4 V-4 Q-7,-7 -4,-7Z M2,-3 H5 Q6,-3 6,-2 V2 Q6,3 5,3 H2 Q1,3 1,2 V-2 Q1,-3 2,-3Z'}),
      el('circle',{class:'zip-hit',r:13})
    );
    group.append(tab);
    const contacts = new Map();
    for (const [upper,{cell,axis}] of layer.contacts) {
      const [x,y] = toPoint(cell);
      const [dx,dy] = liftOffset(axis);
      contacts.set(upper,projectRail(rail,[x+dx,y+dy],0,rail.length).s);
    }
    group.zip = {rail, open, closed, tab, contacts, pose:null};
    const saved = this.state.pulls.get(piece.id) ?? 0;
    const stop = saved ? contacts.get(this.state.blocker(piece.id)) : undefined;
    const initial = zipClamp(saved,0,stop===undefined?rail.length:Math.max(0,stop-1));
    if (initial!==saved) {
      if (initial>0) this.state.pulls.set(piece.id,initial);
      else this.state.pulls.delete(piece.id);
    }
    this.drawPull(group,initial);
    return group;
  }

  drawPull(group, distance, sway = 0, held = false) {
    const {rail, open, closed, tab} = group.zip;
    const active = railPoint(rail, distance);
    const previous = group.zip.pose;
    group.zip.pose = {distance:active.s, sway};
    if (!previous || previous.distance !== active.s || previous.sway !== sway) {
      const remainder = active.s === 0 ? rail.path : zipTrace([active,...rail.samples.filter(p=>p.s>active.s)]);
      for (const path of closed) path.setAttribute('d',remainder);
      for (const teeth of closed.slice(-2)) teeth.setAttribute('stroke-dashoffset',active.s % toothPitch);
      for (const [index, paths] of open.entries()) {
        const side = index === 0 ? 1 : -1;
        const samples = [];
        for (let s = 0; s < active.s; s += 3) {
          const point = railPoint(rail,s);
          const opening = Math.min(7, (active.s-s)*.29);
          const offset = side * opening + sway * .25 * Math.exp(-(active.s-s)/18);
          samples.push({x:point.x - Math.sin(point.angle)*offset,y:point.y + Math.cos(point.angle)*offset});
        }
        if (samples.length) samples.push(active);
        const pathData = zipTrace(samples);
        for (const path of paths) path.setAttribute('d',pathData);
      }
    }
    const nx = -Math.sin(active.angle), ny = Math.cos(active.angle);
    tab.setAttribute('transform',`translate(${active.x + nx*sway} ${active.y + ny*sway}) rotate(${active.angle * 180 / Math.PI + sway*3})${held?' scale(1.13)':''}`);
    group.classList.toggle('held',held);
  }

  pieceAnchor(piece) {
    const group = this.groups.get(piece.id);
    if (!group) return toPoint(piece.cells[0]);
    const {x,y} = railPoint(group.zip.rail, group.zip.pose.distance);
    return [x,y];
  }

  bindPulls({canPull, onAttempt, onPickup=()=>{}, onSlide=()=>{}, onDrop=()=>{}, reduced}) {
    const win = this.svg.ownerDocument.defaultView;
    this.onSlide = onSlide;
    let pull = null;
    let skipPointerClick = false;
    const settle = () => {
      if (!pull) return;
      const {group, id} = pull;
      const {sway, distance} = group.zip.pose;
      pull = null;
      const target = this.state.pulls.get(id) ?? 0;
      group.classList.remove('held');
      onDrop();
      if (reduced() || distance === target && sway === 0) {
        this.drawPull(group,target);
        return;
      }
      let started;
      const step = now => {
        group.zip.settleFrame = null;
        if (!group.isConnected || group.classList.contains('escaping')) return;
        started ??= now;
        const t = Math.min(1,(now-started)/175);
        const remaining = (1-t) ** 3;
        this.drawPull(group,target+(distance-target)*remaining,sway*remaining*Math.cos(t*Math.PI*1.5));
        if (remaining) group.zip.settleFrame = requestAnimationFrame(step);
      };
      group.zip.settleFrame = requestAnimationFrame(step);
    };
    this.cancelPull = settle;
    this.onPiecePointerDown = event => {
      if (pull) return true;
      skipPointerClick = false;
      if (this.pointers.size || !canPull()) return false;
      const group = event.target.closest('.zip-tab')?.parentElement;
      if (!group || group.classList.contains('escaping')) return false;
      event.preventDefault();
      skipPointerClick = true;
      if (group.zip.settleFrame != null) {
        cancelAnimationFrame(group.zip.settleFrame);
        group.zip.settleFrame = null;
      }
      const id = Number(group.dataset.id);
      const pointer = this.worldPoint(event.clientX,event.clientY);
      const anchor = railPoint(group.zip.rail, group.zip.pose.distance);
      const distance = zipClamp(this.state.pulls.get(id) ?? 0,0,group.zip.rail.length);
      pull = {group,id,pointerId:event.pointerId,offset:[anchor.x-pointer[0],anchor.y-pointer[1]],pointer,distance,grip:[event.clientX,event.clientY],dragged:false};
      this.drawPull(group,distance,0,true);
      onPickup();
      return true;
    };
    const move = event => {
      const {group,id,offset,distance,pointer,grip} = pull;
      if (!pull.dragged && Math.hypot(event.clientX-grip[0],event.clientY-grip[1])<5) return;
      pull.dragged = true;
      const current = this.worldPoint(event.clientX,event.clientY);
      const rail = group.zip.rail;
      const dx = current[0]-pointer[0], dy = current[1]-pointer[1];
      const step = Math.hypot(dx,dy);
      if (!step) return;
      const windowSize = Math.max(20,step*1.65);
      const projected = projectRail(rail,current.map((n,i)=>n+offset[i]),Math.max(0,distance-windowSize),Math.min(rail.length,distance+windowSize));
      pull.pointer = current;
      const sway = zipClamp(projected.side*.45,-7,7);
      const next = projected.error <= 25 ? projected.s : directionalTravel(rail,distance,dx,dy);
      const contact = group.zip.contacts.get(this.state.blocker(id));
      if (contact!==undefined && next>=contact-.01 && next>distance) {
        const teeth = crossedTeeth(distance,contact);
        if (teeth) onSlide(teeth);
        pull = null;
        this.drawPull(group,contact);
        onAttempt(id);
        return;
      }
      pull.distance = next;
      if (next>0) this.state.pulls.set(id,next);
      else this.state.pulls.delete(id);
      this.drawPull(group,next,sway,true);
      const teeth = crossedTeeth(distance,next);
      if (teeth) onSlide(teeth);
    };
    win.addEventListener('pointermove',event => {
      if (pull?.pointerId !== event.pointerId) return;
      if (!canPull() || event.pointerType==='mouse' && event.buttons===0) {settle();return;}
      event.preventDefault();
      move(event);
    },{passive:false});
    win.addEventListener('pointerup',event => {
      if (pull?.pointerId !== event.pointerId) return;
      if (!canPull()) {settle();return;}
      move(event);
      if (!pull) return;
      const {group,id,distance,dragged} = pull;
      const shouldRemove = !dragged || (group.zip.rail.length-distance <= zipEndTolerance && this.state.blocker(id) === null);
      settle();
      if (shouldRemove) onAttempt(id);
    });
    win.addEventListener('pointercancel',event => {
      if (pull?.pointerId===event.pointerId) settle();
    });
    win.addEventListener('blur',settle);
    const activate = event => {
      const group = event.target.closest('.zipper-piece');
      if (!group || this.inputLocked || group.classList.contains('escaping')) return;
      event.preventDefault();
      settle();
      onAttempt(Number(group.dataset.id));
    };
    this.svg.addEventListener('click',event => {
      if (event.detail > 0 && (skipPointerClick || pull)) {
        skipPointerClick = false;
        return;
      }
      activate(event);
    });
    this.svg.addEventListener('keydown',event => {
      if (!event.repeat && (event.key==='Enter'||event.key===' ')) activate(event);
    });
  }

  async animatePull(group, to, reduced) {
    const from = group.zip.pose.distance;
    if (from === to) return;
    if (reduced) {
      this.drawPull(group,to);
      const teeth = crossedTeeth(from,to);
      if (teeth) this.onSlide(teeth);
      return;
    }
    const duration = Math.min(650,160+Math.abs(to-from)*1.18);
    await new Promise(resolve => {
      let started, previous=from;
      const step = now => {
        started ??= now;
        const t = Math.min(1,(now-started)/duration);
        const next = zipLerp(from,to,t*t*(3-2*t));
        this.drawPull(group,next);
        const teeth = crossedTeeth(previous,next);
        if (teeth) this.onSlide(teeth);
        previous = next;
        if (t<1) requestAnimationFrame(step);else resolve();
      };
      requestAnimationFrame(step);
    });
  }

  async blocked(id, blocker, reduced, onImpact) {
    const group = this.groups.get(id), upper = this.groups.get(blocker);
    if (!group || !upper) {onImpact();return;}
    if (group.zip.settleFrame != null) {
      cancelAnimationFrame(group.zip.settleFrame);
      group.zip.settleFrame = null;
    }
    this.clearHighlight();
    const contact = group.zip.contacts.get(blocker);
    if (contact===undefined) {onImpact();return;}
    if (group.zip.pose.distance!==contact) await this.animatePull(group,contact,reduced);
    group.classList.add('jammed');
    upper.classList.add('blocking');
    const {x,y} = railPoint(group.zip.rail,contact);
    onImpact();
    if (!reduced) {
      const ring = el('circle',{class:'zip-impact',cx:x,cy:y,r:12});
      this.effects?.append(ring);
      ring.animate?.([{opacity:1,transform:'scale(.65)'},{opacity:0,transform:'scale(1.7)'}],{duration:320,fill:'forwards',easing:'ease-out'});
      setTimeout(()=>ring.remove(),325);
      group.zip.tab.animate?.([{translate:'0 0'},{translate:'3px -1px'},{translate:'-2px 1px'},{translate:'0 0'}],{duration:230});
      await new Promise(resolve=>setTimeout(resolve,185));
    }
    await this.animatePull(group,0,reduced);
    group.classList.remove('jammed');
    upper.classList.remove('blocking');
  }

  async escape(piece, reduced, onRelease=()=>{}, deleted=false) {
    const group = this.groups.get(piece.id);
    if (!group) return;
    this.clearHighlight(piece.id);
    group.classList.add('escaping');
    group.setAttribute('tabindex','-1');
    const rail = group.zip.rail;
    if (!deleted) {
      if (rail.length-group.zip.pose.distance>zipEndTolerance) await this.animatePull(group,rail.length,reduced);
      else this.drawPull(group,rail.length);
    }
    onRelease();
    if (!reduced) {
      group.animate?.([{opacity:1,translate:'0 0'},{opacity:0,translate:'6px -10px'}],{duration:210,easing:'ease-out',fill:'forwards'});
      await new Promise(resolve=>setTimeout(resolve,205));
    }
    group.remove();
    this.groups.delete(piece.id);
  }

  complete(reduced) {
    return this.fitAnimated(reduced);
  }
}
