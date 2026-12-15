// AUTO-SYNCED from packages/puzzle-engine/renderer.js — edit the source in packages/ and run "npm run sync".
import {direction} from './engine.js';
import {BoardCamera,detailZoomForViewport} from './camera.js';
import {collisionTravel,trailSampler} from './motion.js';
const NS = 'http://www.w3.org/2000/svg';
export const COLORS = ['#6750cc','#ff6588','#ffe454'];
const SPACING = 34, MARGIN = 28;
export function el(tag,attrs={}) {
  const node=document.createElementNS(NS,tag);
  for (const [k,v] of Object.entries(attrs)) node.setAttribute(k,v);
  return node;
}
export const toPoint=([x,y])=>[x*SPACING+MARGIN,y*SPACING+MARGIN];
const dist=(a,b)=>Math.hypot(b[0]-a[0],b[1]-a[1]);

export function roundedCorners(points, bendRadius=6) {
  const corners=[];
  for (let i=1;i<points.length-1;i++) {
    const [prev,p,next]=[points[i-1],points[i],points[i+1]];
    const a=dist(prev,p),b=dist(p,next);
    if (!a||!b) continue;
    const radius=Math.min(bendRadius,a/2,b/2);
    const enter=[p[0]-(p[0]-prev[0])/a*radius,p[1]-(p[1]-prev[1])/a*radius];
    const leave=[p[0]+(next[0]-p[0])/b*radius,p[1]+(next[1]-p[1])/b*radius];
    corners.push({enter,control:p,leave});
  }
  return corners;
}
export function roundedPath(points) {
  if (points.length<2) return '';
  let d=`M${points[0][0]},${points[0][1]}`;
  for(const {enter,control,leave} of roundedCorners(points))d+=`L${enter}Q${control} ${leave}`;
  return d+`L${points.at(-1)[0]},${points.at(-1)[1]}`;
}
export function headPoints([x,y],[dx,dy]) {
  const px=-dy,py=dx;
  return [[x+dx*12,y+dy*12],[x-dx*8+px*9,y-dy*8+py*9],[x-dx*3,y-dy*3],[x-dx*8-px*9,y-dy*8-py*9]].map(p=>p.join(',')).join(' ');
}
function drawGeometry(group,points,dir) {
  const d=roundedPath(points);
  group.querySelectorAll('path').forEach(p=>p.setAttribute('d',d));
  group.querySelector('polygon').setAttribute('points',headPoints(points.at(-1),dir));
}

export class BoardRenderer {
  constructor(svg,{showGrid=true}={}) {
    this.svg=svg;this.showGrid=showGrid;this.groups=new Map();this.highlightedIds=new Set();this.camera=new BoardCamera(1,1,{panPadX:.42,panPadY:.26});this.pointers=new Map();this.dragged=false;this.ignoreClick=false;
    this.escapeLayer=el('svg',{class:'escape-layer','aria-hidden':'true',preserveAspectRatio:svg.getAttribute('preserveAspectRatio')||'xMidYMid meet'});
    svg.after?.(this.escapeLayer);
    this.bindGestures();
    if(typeof ResizeObserver!=='undefined')new ResizeObserver(()=>{if(this.pendingDetailZoom)this.startDetailView();}).observe(svg);
  }
  applyCamera(){const v=this.camera.view,box=`${v.x} ${v.y} ${v.width} ${v.height}`;this.svg.setAttribute('viewBox',box);this.escapeLayer?.setAttribute('viewBox',box);this.onCameraChange?.();}
  isGridFullyVisible(margin=14){
    if(!this.width||!this.height)return true;
    const {visW,visH}=this.camera.bounds(this.viewportAspect());
    const minX=this.camera.cx-visW/2,maxX=this.camera.cx+visW/2;
    const minY=this.camera.cy-visH/2,maxY=this.camera.cy+visH/2;
    return minX<=margin&&maxX>=this.width-margin&&minY<=margin&&maxY>=this.height-margin;
  }
  cancelCameraAnim(){if(this.cameraAnim){cancelAnimationFrame(this.cameraAnim);this.cameraAnim=null;}}
  viewportAspect(){
    const r=this.svg.getBoundingClientRect();
    return r.width>0&&r.height>0?r.width/r.height:(this.width/this.height||1);
  }
  bounceBack(){
    const aspect=this.viewportAspect();
    const {out,targetCx,targetCy}=this.camera.isOutOfBounds(aspect);
    if(!out)return;
    this.cancelCameraAnim();
    const startX=this.camera.cx,startY=this.camera.cy;
    const reduced=this.svg.ownerDocument?.documentElement?.classList?.contains('reduced-motion');
    if(reduced||typeof requestAnimationFrame==='undefined'){
      this.camera.cx=targetCx;this.camera.cy=targetCy;this.applyCamera();
      return;
    }
    const start=performance.now(),duration=260;
    const step=now=>{
      const t=Math.min(1,(now-start)/duration),e=1-Math.pow(1-t,3);
      this.camera.cx=startX+(targetCx-startX)*e;
      this.camera.cy=startY+(targetCy-startY)*e;
      this.applyCamera();
      if(t<1)this.cameraAnim=requestAnimationFrame(step);
      else this.cameraAnim=null;
    };
    this.cameraAnim=requestAnimationFrame(step);
  }
  fit(){this.cancelCameraAnim();this.pendingDetailZoom=false;this.camera.fit();this.applyCamera();}
  fitFull(){
    this.cancelCameraAnim();this.pendingDetailZoom=false;
    this.camera.cx=this.width/2;this.camera.cy=this.height/2;this.camera.zoom=1;
    this.applyCamera();
  }
  playTargetZoom(rect){
    if(this.state?.level?.minCellPixels&&rect?.width&&rect?.height){
      return Math.max(this.camera.fitZoom,detailZoomForViewport(this.width,this.height,rect.width,rect.height,this.state.level.minCellPixels));
    }
    return this.camera.fitZoom;
  }
  animateToPlayView(reducedMotion=false,targetRect=null){
    this.cancelCameraAnim();this.pendingDetailZoom=false;
    const rect=targetRect??this.svg.getBoundingClientRect();
    const targetZoom=this.playTargetZoom(rect);
    const startZoom=this.camera.zoom,startX=this.camera.cx,startY=this.camera.cy;
    const endX=this.width/2,endY=this.height/2;
    if(reducedMotion||typeof requestAnimationFrame==='undefined'||(Math.abs(targetZoom-startZoom)<.002&&Math.abs(endX-startX)<.5&&Math.abs(endY-startY)<.5)){
      this.camera.cx=endX;this.camera.cy=endY;this.camera.zoom=targetZoom;this.applyCamera();
      return;
    }
    const start=performance.now(),duration=480;
    const step=now=>{
      const t=Math.min(1,(now-start)/duration),e=1-Math.pow(1-t,3);
      this.camera.cx=startX+(endX-startX)*e;
      this.camera.cy=startY+(endY-startY)*e;
      this.camera.zoom=startZoom+(targetZoom-startZoom)*e;
      this.applyCamera();
      if(t<1)this.cameraAnim=requestAnimationFrame(step);
      else this.cameraAnim=null;
    };
    this.cameraAnim=requestAnimationFrame(step);
  }
  startDetailView(){
    const r=this.svg.getBoundingClientRect();if(!r.width||!r.height)return;
    this.camera.zoom=Math.max(this.camera.fitZoom,detailZoomForViewport(this.width,this.height,r.width,r.height,this.state.level.minCellPixels??0));
    this.pendingDetailZoom=false;this.applyCamera();
  }
  screenMetrics(){const r=this.svg.getBoundingClientRect(),v=this.camera.view;
    const scale=Math.min(r.width/v.width,r.height/v.height)||1;
    return {r,v,scale,ox:(r.width-v.width*scale)/2,oy:(r.height-v.height*scale)/2};
  }
  worldPoint(x,y){const {r,v,scale,ox,oy}=this.screenMetrics();return [v.x+(x-r.left-ox)/scale,v.y+(y-r.top-oy)/scale];}
  bindGestures(){
    const svg=this.svg,points=this.pointers,win=svg.ownerDocument?.defaultView??svg;
    const pinch=()=>{const [a,b]=[...points.values()];return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))};};
    svg.addEventListener('pointerdown',e=>{
      if(this.inputLocked)return;
      this.cancelCameraAnim();
      this.pendingDetailZoom=false;
      if(e.button!==0&&e.pointerType==='mouse')return;
      if(this.onPiecePointerDown?.(e))return;
      if(this.cameraGesturesEnabled===false)return;
      if(!points.size){this.dragged=false;this.ignoreClick=false;this.origin={x:e.clientX,y:e.clientY};this.last={...this.origin};}
      points.set(e.pointerId,{x:e.clientX,y:e.clientY});
      if(points.size===1){
        const piece=e.target.closest('.arrow-piece');piece?.classList.add('pressed');
      }else{
        this.dragged=true;
        svg.querySelectorAll('.pressed').forEach(g=>g.classList.remove('pressed'));
        this.pinch=pinch();
      }
    });
    const onMove=e=>{
      if(this.inputLocked||this.cameraGesturesEnabled===false)return;
      this.pendingDetailZoom=false;
      if(!points.has(e.pointerId))return;
      points.set(e.pointerId,{x:e.clientX,y:e.clientY});
      const aspect=this.viewportAspect();
      if(points.size===1){
        if(!this.dragged&&Math.hypot(e.clientX-this.origin.x,e.clientY-this.origin.y)<6)return;
        this.dragged=true;svg.querySelectorAll('.pressed').forEach(g=>g.classList.remove('pressed'));
        const {scale}=this.screenMetrics();this.camera.panElastic((e.clientX-this.last.x)/scale,(e.clientY-this.last.y)/scale,aspect);
        this.last={x:e.clientX,y:e.clientY};
      }else{
        const next=pinch(),prev=this.pinch;
        if(!prev){this.pinch=next;return;}
        if(!this.dragged&&Math.abs(next.d-prev.d)<4&&Math.hypot(next.x-prev.x,next.y-prev.y)<4)return;
        this.dragged=true;svg.querySelectorAll('.pressed').forEach(g=>g.classList.remove('pressed'));
        const {scale}=this.screenMetrics();
        this.camera.panElastic((next.x-prev.x)/scale,(next.y-prev.y)/scale,aspect);this.applyCamera();
        const anchor=this.worldPoint(next.x,next.y);this.camera.zoomAt(next.d/prev.d,...anchor,aspect);this.pinch=next;
      }
      if(e.cancelable)e.preventDefault();
      this.applyCamera();svg.classList.add('panning');
    };
    const finish=e=>{
      if(!points.has(e.pointerId))return;
      points.delete(e.pointerId);svg.querySelectorAll('.pressed').forEach(g=>g.classList.remove('pressed'));
      if(this.dragged){this.ignoreClick=true;clearTimeout(this.ignoreClickTimer);this.ignoreClickTimer=setTimeout(()=>{this.ignoreClick=false;},240);}
      if(points.size>=2){this.pinch=pinch();}
      else{
        this.pinch=null;
        if(points.size===1){this.last={...[...points.values()][0]};this.origin={...this.last};}
      }
      if(!points.size){svg.classList.remove('panning');if(!this.inputLocked)this.bounceBack();}
    };
    win.addEventListener('pointermove',onMove,{passive:false});
    win.addEventListener('pointerup',finish);
    win.addEventListener('pointercancel',finish);
    // Prevent iOS Safari native page pinch-zoom and touch scroll during board drags/pinches
    svg.addEventListener('touchstart',e=>{if(!this.inputLocked&&e.touches.length>=2&&e.cancelable)e.preventDefault();},{passive:false});
    svg.addEventListener('touchmove',e=>{
      if(this.inputLocked||!e.cancelable)return;
      const moved=e.touches.length===1&&this.origin&&Math.hypot(e.touches[0].clientX-this.origin.x,e.touches[0].clientY-this.origin.y)>=4;
      if(e.touches.length>=2||this.dragged||moved)e.preventDefault();
    },{passive:false});
    for(const g of ['gesturestart','gesturechange','gestureend'])svg.addEventListener(g,e=>{if(!this.inputLocked&&e.cancelable)e.preventDefault();},{passive:false});
    svg.addEventListener('click',e=>{if(this.ignoreClick){e.preventDefault();e.stopImmediatePropagation();} },true);
    svg.addEventListener('dragstart',e=>e.preventDefault());
    svg.addEventListener('wheel',e=>{
      if(this.inputLocked||this.cameraGesturesEnabled===false)return;
      this.cancelCameraAnim();
      this.pendingDetailZoom=false;
      e.preventDefault();const delta=e.deltaY*(e.deltaMode===1?16:1),point=this.worldPoint(e.clientX,e.clientY);
      this.camera.zoomAt(Math.exp(-Math.max(-500,Math.min(500,delta))*.002),...point,this.viewportAspect());this.applyCamera();
    },{passive:false});
    const handleKey=e=>{
      if(this.inputLocked||this.cameraGesturesEnabled===false)return;
      this.pendingDetailZoom=false;
      if(['+','=','-','0','ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key)){
        if(['INPUT','TEXTAREA','SELECT'].includes(e.target?.tagName))return;
        if(document.querySelector('dialog[open]'))return;
        e.preventDefault();
        const aspect=this.viewportAspect();
        if(e.key==='0')this.fit();else if(['+','=','-'].includes(e.key))this.camera.zoomAt(e.key==='-'?.8:1.25,this.camera.cx,this.camera.cy,aspect);
        else{
          this.camera.panElastic(e.key==='ArrowLeft'?45:e.key==='ArrowRight'?-45:0,e.key==='ArrowUp'?45:e.key==='ArrowDown'?-45:0,aspect);
          clearTimeout(this.keyBounceTimer);
          this.keyBounceTimer=setTimeout(()=>this.bounceBack(),110);
        }
        this.applyCamera();
      }
    };
    svg.addEventListener('keydown',handleKey);
    svg.ownerDocument.defaultView?.addEventListener('keydown',handleKey);
  }
  burst(point,color,reducedMotion=false){
    if(reducedMotion||!this.effects)return;
    const burst=el('g',{'aria-hidden':'true',class:'juice-burst'});this.effects.append(burst);
    for(let i=0;i<10;i++){
      const angle=i*Math.PI/5,r=18+Math.random()*22;
      const particle=el(i%3===0?'rect':'circle',i%3===0?{x:point[0]-2,y:point[1]-2,width:4,height:4,rx:1}:{cx:point[0],cy:point[1],r:i%2?2.2:3.2});
      particle.style.transformBox='fill-box';particle.style.transformOrigin='center';
      particle.setAttribute('fill',i%3===0?'#ffe454':color);burst.append(particle);
      particle.animate?.([{transform:'translate(0,0) scale(1)',opacity:1},{transform:`translate(${Math.cos(angle)*r}px,${Math.sin(angle)*r}px) scale(.1)`,opacity:0}],{duration:380+i*12,easing:'cubic-bezier(.12,.7,.3,1)',fill:'forwards'});
    }
    setTimeout(()=>burst.remove(),550);
  }
  orderedPieces(state){return state.remaining;}
  pieceAnchor(arrow){return toPoint(arrow.cells.at(-1));}
  makePiece(arrow){
    const dir=direction(arrow),dirName=dir[0]>0?'right':dir[0]<0?'left':dir[1]>0?'down':'up';
    const group=el('g',{class:'arrow-piece','data-id':arrow.id,role:'button',tabindex:0,'aria-label':`Arrow ${arrow.id+1}, pointing ${dirName}. Press Enter to release.`});
    group.append(el('path',{class:'arrow-outline'}),el('path',{class:'arrow-color',stroke:COLORS[arrow.color]}),el('polygon',{class:'arrow-head',fill:COLORS[arrow.color]}),el('path',{class:'arrow-hit'}));
    drawGeometry(group,arrow.cells.map(toPoint),dir);
    return group;
  }
  render(state,guides=false) {
    const newLevel=this.state?.level!==state.level;
    this.state=state;
    const {cols,rows}=state.level;
    this.width=(cols-1)*SPACING+MARGIN*2;
    this.height=(rows-1)*SPACING+MARGIN*2;
    if(newLevel){this.camera.reset(this.width,this.height,state.level.presentationScale??1);this.pendingDetailZoom=!!state.level.minCellPixels;if(this.pendingDetailZoom)this.startDetailView();}
    this.applyCamera();
    this.svg.replaceChildren(); this.escapeLayer?.replaceChildren(); this.groups.clear(); this.highlightedIds.clear();
    if(this.showGrid){
      const grid=el('g',{class:'grid-layer','aria-hidden':'true'});this.dots=[];this.dotMap=new Map();
      const cells=state.level.mask??Array.from({length:cols*rows},(_,i)=>[i%cols,Math.floor(i/cols)]);
      for (const [x,y] of cells) {
        const [cx,cy]=toPoint([x,y]),dot=el('circle',{cx,cy,r:1.8,class:'grid-dot'});
        grid.append(dot);const entry={dot,x:cx,y:cy};this.dots.push(entry);this.dotMap.set(`${x},${y}`,entry);
      }
      this.svg.append(grid);
    }
    this.guideLayer=el('g',{class:'guide-layer','aria-hidden':'true'});this.svg.append(this.guideLayer);
    const pieces=el('g',{class:'pieces'});this.svg.append(pieces);
    for (const arrow of this.orderedPieces(state)) {
      const group=this.makePiece(arrow);
      pieces.append(group);this.groups.set(arrow.id,group);
    }
    this.effects=el('g',{'aria-hidden':'true',class:'effects'});this.svg.append(this.effects);
    this.setGuides(guides);
  }
  setGuides(visible) {
    if (!this.guideLayer) return;
    this.guideLayer.replaceChildren();
    if (!visible) return;
    for (const arrow of this.state.remaining) {
      const [x,y]=toPoint(arrow.cells.at(-1)),[dx,dy]=direction(arrow);
      const ray={x1:x+dx*17,y1:y+dy*17,x2:dx===0?x:dx>0?this.width:0,y2:dy===0?y:dy>0?this.height:0};
      this.guideLayer.append(el('line',{...ray,class:'guide-outline'}),el('line',{...ray,class:'guide-line',stroke:COLORS[arrow.color]}));
    }
  }
  highlight(id) {
    this.highlightMany([id]);
  }
  highlightMany(ids) {
    this.clearHighlight();
    const list=[...new Set((ids??[]).filter(id=>id!==null&&id!==undefined))];
    if(!list.length)return;
    let firstGroup=null,firstArrow=null;
    for(const id of list){
      const group=this.groups.get(id);
      if(!group)continue;
      this.highlightedIds.add(id);
      group.classList.add('hinted');
      if(!firstGroup){firstGroup=group;firstArrow=this.state.remaining.find(a=>a.id===id)??null;}
    }
    firstGroup?.focus({preventScroll:true});
    if(firstArrow){
      const [x,y]=this.pieceAnchor(firstArrow),v=this.camera.view;
      if(x<v.x+20||y<v.y+20||x>v.x+v.width-20||y>v.y+v.height-20){this.camera.cx=x;this.camera.cy=y;this.camera.clamp(this.viewportAspect());this.applyCamera();}
    }
  }
  clearHighlight(id=null) {
    if(id!==null&&id!==undefined){
      this.highlightedIds.delete(id);
      this.groups.get(id)?.classList.remove('hinted');
      return;
    }
    this.highlightedIds.clear();
    this.groups.forEach(g=>g.classList.remove('hinted'));
  }
  reactDots(kind,origin,reducedMotion=false){
    const all=kind==='complete',radius=kind==='wrong'?105:150;
    const maxDistance=all?Math.max(1,...(this.dots??[]).map(({x,y})=>Math.hypot(x-origin[0],y-origin[1]))):radius;
    const dotFill=this.svg?.ownerDocument?.defaultView?.getComputedStyle?.(this.svg).getPropertyValue('--grid-dot').trim()||'#d6c9e9';
    for(const {dot,x,y} of this.dots??[]){
      const distance=Math.hypot(x-origin[0],y-origin[1]);if(!all&&distance>radius)continue;
      const fill=kind==='wrong'?'#d798ac':all?'#9c88dc':'#b7a7d0';
      const duration=all?950:kind==='wrong'?550:950,delay=reducedMotion?0:all?(distance/maxDistance)*620:Math.min(700,distance*1.25);
      dot.getAnimations?.().forEach(a=>a.cancel());
      const frames=reducedMotion?[{fill:dotFill},{fill},{fill:dotFill}]:[
        {fill:dotFill,transform:'scale(1)',opacity:.85},
        {fill,transform:`scale(${all?2.05:kind==='wrong'?1.65:1.5})`,opacity:1,offset:.38},
        {fill:dotFill,transform:'scale(1)',opacity:.85}
      ];
      dot.animate?.(frames,{duration:reducedMotion?200:duration,delay,easing:'cubic-bezier(.37,0,.3,1)'});
    }
  }
  reactEscapePath(arrow,reducedMotion=false,duration=820,distance=1200){
    if(!this.dotMap||!this.state)return;
    const {cols,rows}=this.state.level,[dx,dy]=direction(arrow),head=arrow.cells.at(-1);
    const seen=new Set(),entries=[];
    const add=(x,y,travel)=>{
      const k=`${x},${y}`;if(seen.has(k))return;
      const entry=this.dotMap.get(k);if(!entry)return;
      seen.add(k);entries.push({dot:entry.dot,travel});
    };
    arrow.cells.forEach(([x,y],i)=>add(x,y,i*SPACING));
    for(let step=1,x=head[0]+dx,y=head[1]+dy;x>=0&&y>=0&&x<cols&&y<rows;step++,x+=dx,y+=dy)add(x,y,step*SPACING);
    const total=Math.max(1,distance);
    const dotFill=this.svg?.ownerDocument?.defaultView?.getComputedStyle?.(this.svg).getPropertyValue('--grid-dot').trim()||'#d6c9e9';
    for(const {dot,travel} of entries){
      const delay=reducedMotion?0:Math.min(duration*.85,duration*Math.sqrt(travel/total));
      dot.getAnimations?.().forEach(a=>a.cancel());
      const frames=reducedMotion?[{fill:dotFill},{fill:'#9c88dc'},{fill:dotFill}]:[
        {fill:dotFill,transform:'scale(1)',opacity:.85},
        {fill:'#9c88dc',transform:'scale(1.85)',opacity:1,offset:.35},
        {fill:dotFill,transform:'scale(1)',opacity:.85}
      ];
      dot.animate?.(frames,{duration:reducedMotion?200:620,delay,easing:'cubic-bezier(.37,0,.3,1)'});
    }
  }
  async fitAnimated(reducedMotion=false,duration=420){
    this.pendingDetailZoom=false;
    const startZoom=this.camera.zoom,startCx=this.camera.cx,startCy=this.camera.cy;
    const endZoom=this.camera.fitZoom,endCx=this.width/2,endCy=this.height/2;
    if(reducedMotion||(Math.abs(startZoom-endZoom)<1e-3&&Math.abs(startCx-endCx)<.5&&Math.abs(startCy-endCy)<.5)){
      this.fit();return;
    }
    await new Promise(resolve=>{
      let start;
      const frame=time=>{
        start??=time;
        const t=Math.min(1,(time-start)/duration),eased=1-(1-t)**3;
        this.camera.zoom=startZoom+(endZoom-startZoom)*eased;
        this.camera.cx=startCx+(endCx-startCx)*eased;
        this.camera.cy=startCy+(endCy-startCy)*eased;
        this.applyCamera();
        if(t<1)requestAnimationFrame(frame);else{this.fit();resolve();}
      };
      requestAnimationFrame(frame);
    });
  }
  async complete(reducedMotion=false){
    await this.fitAnimated(reducedMotion);
    this.reactDots('complete',[this.width/2,this.height/2],reducedMotion);
    if(!reducedMotion)await new Promise(r=>setTimeout(r,1050));
  }
  async blocked(id,blocker,reducedMotion=false,onImpact=()=>{}) {
    this.clearHighlight();
    const group=this.groups.get(id),other=this.groups.get(blocker);
    const arrow=this.state.remaining.find(a=>a.id===id),obstacle=this.state.remaining.find(a=>a.id===blocker);
    if(!group||!arrow||!obstacle)return;
    group.style.pointerEvents='none';
    const dir=direction(arrow),points=arrow.cells.map(toPoint),travel=collisionTravel(arrow,obstacle);
    const sampler=trailSampler(points,travel+30),head=points.at(-1);
    const impact=()=>{
      onImpact();other?.classList.add('blocking');
      const contact=[head[0]+dir[0]*(travel+12),head[1]+dir[1]*(travel+12)];
      this.reactDots('wrong',contact,reducedMotion);
      if(!reducedMotion){
        this.svg.parentElement.animate?.([
          {transform:'translate(0,0)'},{transform:`translate(${dir[0]*2}px,${dir[1]*2}px)`,offset:.2},
          {transform:`translate(${-dir[0]*1}px,${-dir[1]*1}px)`,offset:.5},{transform:'translate(0,0)'}
        ],{duration:300,easing:'ease-out'});
      }
    };
    if(reducedMotion){impact();await new Promise(r=>setTimeout(r,160));other?.classList.remove('blocking');group.style.pointerEvents='';return;}
    const outward=Math.min(520,220+Math.sqrt(travel)*12),hold=65,returning=520,total=outward+hold+returning;
    const ease=t=>t*t*(3-2*t);let impacted=false;
    await new Promise(resolve=>{
      let start;
      const frame=time=>{
        start??=time;const elapsed=time-start;let distance;
        if(elapsed<outward)distance=travel*ease(elapsed/outward);
        else{
          if(!impacted){impacted=true;impact();}
          distance=elapsed<outward+hold?travel:travel*(1-ease(Math.min(1,(elapsed-outward-hold)/returning)));
        }
        drawGeometry(group,sampler.sample(distance),dir);
        if(elapsed<total)requestAnimationFrame(frame);else{
          drawGeometry(group,points,dir);other?.classList.remove('blocking');group.style.pointerEvents='';resolve();
        }
      };requestAnimationFrame(frame);
    });
  }
  async escape(arrow,reducedMotion) {
    const group=this.groups.get(arrow.id);
    if (!group) return;
    if(this.highlightedIds.size>1)this.clearHighlight(arrow.id);
    else this.clearHighlight();
    group.setAttribute('tabindex','-1');group.style.pointerEvents='none';
    if (reducedMotion) {this.reactEscapePath(arrow,true);group.remove();this.groups.delete(arrow.id);return;}
    group.classList.add('escaping');
    this.escapeLayer?.append(group);
    const points=arrow.cells.map(toPoint),dir=direction(arrow);
    const {scale}=this.screenMetrics();
    const viewW=globalThis.innerWidth||1200,viewH=globalThis.innerHeight||900;
    const offscreen=Math.max(viewW,viewH)/Math.max(0.1,scale)+120;
    const extra=Math.max(Math.max(this.width,this.height)*2.5+35,offscreen);
    const sampler=trailSampler(points,extra+(points.length-1)*SPACING+20);
    const length=sampler.length;
    const distance=length+extra,duration=760+Math.min(220,length*.18);
    this.reactEscapePath(arrow,false,duration,distance);
    await new Promise(resolve=>{
      let start;
      const frame=time=>{
        start??=time;
        const t=Math.min(1,(time-start)/duration),traveled=t*t*distance;
        drawGeometry(group,sampler.sample(traveled),dir);
        if(t<1) requestAnimationFrame(frame);else {group.remove();this.groups.delete(arrow.id);resolve();}
      };requestAnimationFrame(frame);
    });
  }
}
