import {el,roundedCorners} from './renderer.js';
import {PaperGameBoard,PAPER_MARGIN,PAPER_PITCH,paperPoint} from './paper-game.js';
import {CABLE_COLORS} from './game-engine.js';

const BRIDGE_HALF_HEIGHT=10;
const BRIDGE_HALF_WIDTH=17;
const BRIDGE_CABLE_OVERLAP=4;
const CABLE_TILE_INSET=2;
const CABLE_TILE_RADIUS=8;

const SOCKET_SHADES=[
  {top:'#866ef2',bottom:'#553cc2',sym:'#fffdf7'},
  {top:'#ff7a9c',bottom:'#e82d5e',sym:'#fffdf7'},
  {top:'#ffe966',bottom:'#eab308',sym:'#160b83'},
  {top:'#68eba8',bottom:'#1db978',sym:'#160b83'},
  {top:'#ffb86c',bottom:'#eb7a1c',sym:'#fffdf7'},
  {top:'#7ed2ff',bottom:'#2b96d6',sym:'#fffdf7'},
  {top:'#cbb2ff',bottom:'#8b64e0',sym:'#fffdf7'},
  {top:'#24a7a6',bottom:'#0b6570',sym:'#fffdf7'},
  {top:'#c54c8b',bottom:'#831852',sym:'#fffdf7'}
];

function cablePath(points){
  if(points.length<2)return '';
  let d=`M${points[0][0].toFixed(2)},${points[0][1].toFixed(2)}`;
  for(const {enter,control,leave} of roundedCorners(points,14)){
    d+=`L${enter[0].toFixed(2)},${enter[1].toFixed(2)}Q${control[0].toFixed(2)},${control[1].toFixed(2)} ${leave[0].toFixed(2)},${leave[1].toFixed(2)}`;
  }
  const last=points.at(-1);
  return `${d}L${last[0].toFixed(2)},${last[1].toFixed(2)}`;
}

function createSymbol(id,x,y,scale=1,colorOverride=null){
  const idx=id%SOCKET_SHADES.length;
  const color=colorOverride??SOCKET_SHADES[idx].sym;
  const g=el('g',{
    class:'socket-sym',
    transform:`translate(${x},${y})${scale===1?'':` scale(${scale})`}`
  });
  let shape;
  switch(idx){
    case 0: // 4-point star
      shape=el('path',{d:'M0,-6.4 L1.85,-1.85 L6.4,0 L1.85,1.85 L0,6.4 L-1.85,1.85 L-6.4,0 L-1.85,-1.85 Z',fill:color});
      break;
    case 1: // Diamond
      shape=el('path',{d:'M0,-6.2 L5.1,0 L0,6.2 L-5.1,0 Z',fill:color});
      break;
    case 2: // Concentric dot
      shape=el('circle',{cx:0,cy:0,r:3.7,fill:color});
      break;
    case 3: // Visual-centroid-centered triangle
      shape=el('path',{d:'M0,-5.6 L5.6,4.2 L-5.6,4.2 Z',fill:color});
      break;
    case 4: // Rounded plus
      shape=el('path',{d:'M-5.1,0 H5.1 M0,-5.1 V5.1',fill:'none',stroke:color,'stroke-width':'2.8','stroke-linecap':'round'});
      break;
    case 5: // Visual-centroid-centered crescent
      shape=el('path',{d:'M2.2,-5.4 A5.6,5.6 0 1,0 2.2,5.4 A4.1,4.1 0 1,1 2.2,-5.4 Z',fill:color});
      break;
    case 6: // Rounded square
      shape=el('rect',{x:-4.2,y:-4.2,width:8.4,height:8.4,rx:1.8,fill:color});
      break;
    case 7: // Diagonal cross
      shape=el('path',{d:'M-4,-4L4,4M-4,4L4,-4',fill:'none',stroke:color,'stroke-width':2.5,'stroke-linecap':'round'});
      break;
    default: // Ring
      shape=el('circle',{cx:0,cy:0,r:4.6,fill:'none',stroke:color,'stroke-width':2.3});
  }
  g.append(shape);
  return g;
}

export class CableLinkView extends PaperGameBoard {
  constructor(svg,commit){
    super(svg,commit);
    this.warnedCoverage=false;
    this.ensureDefs();
    svg.addEventListener('keydown',event=>this.keyPress(event),true);
  }

  ensureDefs(){
    SOCKET_SHADES.forEach((s,i)=>{
      const g=el('linearGradient',{id:`cable-socket-${i}`,x1:'0%',y1:'0%',x2:'0%',y2:'100%'});
      g.append(
        el('stop',{offset:'0%','stop-color':s.top}),
        el('stop',{offset:'100%','stop-color':s.bottom})
      );
      this.defs.append(g);
    });
  }

  load(state){
    this.warnedCoverage=false;
    clearTimeout(this.relayTimer);
    this.relayCue=undefined;
    super.load(state);
  }

  point(cell){
    return paperPoint(cell%this.state.level.cols,Math.floor(cell/this.state.level.cols));
  }

  cell([x,y]){
    const cx=Math.round((x-PAPER_MARGIN)/PAPER_PITCH);
    const cy=Math.round((y-PAPER_MARGIN)/PAPER_PITCH);
    if(cx<0||cx>=this.state.level.cols||cy<0||cy>=this.state.level.rows)return -1;
    const idx=cx+cy*this.state.level.cols;
    return this.state.level.mask.includes(idx)?idx:-1;
  }

  socket(cell){
    return this.state.level.pairs.findIndex(({a,b})=>a===cell||b===cell);
  }

  pick(point){
    const cell=this.cell(point);
    if(cell<0)return null;
    const socket=this.socket(cell);
    if(socket>=0)return {id:socket,route:[cell*2],previous:point,dirty:false};
    const [x,y]=this.point(cell);
    const betweenLanes=this.state.net.bridges.has(cell);
    const vertical=betweenLanes&&Math.abs(point[1]-y)>Math.max(BRIDGE_HALF_HEIGHT,Math.abs(point[0]-x));
    const preferred=cell*2+Number(vertical);
    let id=this.state.routes.findIndex(route=>route.includes(preferred));
    if(id<0&&betweenLanes)id=this.state.routes.findIndex(route=>route.includes(preferred^1));
    if(id<0)return null;
    const route=this.state.routes[id];
    return {id,route:route.slice(0,route.findIndex(node=>node>>1===cell)+1),previous:point,dirty:false};
  }

  step(active,cell){
    if(cell<0)return false;
    const {id,route}=active;
    if(route.at(-1)>>1===cell)return false;
    const previous=route.findIndex(node=>node>>1===cell);
    if(previous>=0){
      if(!this.state.net.moves.get(route.at(-1)).includes(route[previous]))return false;
      route.length=previous+1;
      active.dirty=true;
      this.onSfx?.('tick');
      return true;
    }
    const node=this.state.net.moves.get(route.at(-1)).find(next=>next>>1===cell);
    if(node===undefined)return false;
    const missing=this.state.missedRelay(id,route,node);
    if(missing!==undefined){
      if(this.relayCue!==missing){
        this.relayCue=missing;
        this.onMessage?.('Go through the highlighted relay before connecting the ends.');
        this.draw();
        clearTimeout(this.relayTimer);
        this.relayTimer=setTimeout(()=>{this.relayCue=undefined;this.draw();},3600);
      }
      return false;
    }
    if(!this.state.canStep(id,route,node,{allowCut:true}))return false;
    route.push(node);
    active.dirty=true;
    const {relay}=this.state.level.pairs[id];
    if(this.state.connected(id,route))this.onSfx?.('connect');
    else if(relay!==undefined&&node===relay*2){
      if(this.relayCue===relay){
        this.relayCue=undefined;
        clearTimeout(this.relayTimer);
        this.onMessage?.('');
      }
      this.onSfx?.('relay');
    }
    else this.onSfx?.('tick');
    return true;
  }

  stepWithAssist(active,targetCell,point){
    if(targetCell<0)return false;
    const cur=active.route.at(-1)>>1;
    if(cur===targetCell)return false;
    const cols=this.state.level.cols;
    const dx=(targetCell%cols)-(cur%cols);
    const dy=Math.floor(targetCell/cols)-Math.floor(cur/cols);
    if(Math.abs(dx)===1&&Math.abs(dy)===1){
      const [cx,cy]=this.point(cur);
      const tryXFirst=Math.abs(point[0]-cx)>=Math.abs(point[1]-cy);
      const first=tryXFirst?cur+dx:cur+dy*cols;
      const second=tryXFirst?cur+dy*cols:cur+dx;
      let changed=false;
      if(this.step(active,first))changed=true;
      else if(this.step(active,second))changed=true;
      changed=this.step(active,targetCell)||changed;
      return changed;
    }
    return this.step(active,targetCell);
  }

  follow(point){
    const active=this.drag;
    const [x,y]=active.previous;
    const steps=Math.max(1,Math.ceil(Math.hypot(point[0]-x,point[1]-y)/9));
    let changed=false;
    for(let n=1;n<=steps;n++){
      const t=n/steps;
      const pt=[x+(point[0]-x)*t,y+(point[1]-y)*t];
      changed=this.stepWithAssist(active,this.cell(pt),pt)||changed;
    }
    active.previous=point;
    if(changed)this.draw();
  }

  release(active){
    if(active.dirty)this.commit(active.id,active.route,{allowCut:true});
  }

  keyPress(event){
    if(this.inputLocked||this.drag)return;
    const control=event.target.closest?.('[data-socket]');
    const dirs={ArrowLeft:-1,ArrowRight:1,ArrowUp:-this.state.level.cols,ArrowDown:this.state.level.cols};
    if(['Enter',' '].includes(event.key)&&control){
      event.preventDefault();event.stopImmediatePropagation();
      if(this.keyboard){this.release(this.keyboard);this.keyboard=null;}
      else this.keyboard={id:Number(control.dataset.socket),route:[Number(control.dataset.cell)*2],dirty:false};
      this.draw();
    }else if(this.keyboard&&event.key in dirs){
      event.preventDefault();event.stopImmediatePropagation();
      this.step(this.keyboard,(this.keyboard.route.at(-1)>>1)+dirs[event.key]);
      if(this.state.connected(this.keyboard.id,this.keyboard.route)){
        const action=this.keyboard;this.keyboard=null;this.release(action);
      }
      this.draw();
    }else if(this.keyboard&&event.key==='Escape'){
      event.preventDefault();this.cancelDrag();
    }
  }

  displayedRoutes(){
    const active=this.drag??this.keyboard;
    const {routes}=this.state;
    if(!active)return routes;
    const taken=new Set(active.route);
    return routes.map((route,id)=>{
      if(id===active.id)return active.route;
      const hit=route.findIndex(nd=>taken.has(nd));
      if(hit<0)return route;
      const trimmed=route.slice(0,hit);
      return trimmed.length<2?[]:trimmed;
    });
  }

  draw(){
    const {level}=this.state;
    const active=this.drag??this.keyboard;
    const routes=this.displayedRoutes();
    const [left,top]=paperPoint(-.5,-.5);
    const tileSize=PAPER_PITCH-2*CABLE_TILE_INSET;
    const nodes=[el('rect',{x:left,y:top,width:level.cols*PAPER_PITCH,height:level.rows*PAPER_PITCH,rx:CABLE_TILE_RADIUS+CABLE_TILE_INSET,class:'cable-board'})];

    const occupied=new Set(routes.flat());
    const allLinked=level.pairs.every((_,id)=>this.state.connected(id,routes[id]));
    const empty=new Set(level.mask.filter(cell=>!this.state.net.fixed.has(cell*2)&&
      (!occupied.has(cell*2)||this.state.net.bridges.has(cell)&&!occupied.has(cell*2+1))));
    if(allLinked&&empty.size&&!active&&!this.state.won&&!this.warnedCoverage){
      this.warnedCoverage=true;
      this.onMessage?.('Fill the remaining highlighted tiles.');
    }else if(!allLinked||!empty.size){
      this.warnedCoverage=false;
    }

    for(const cell of level.mask){
      const [x,y]=this.point(cell);
      const warn=allLinked&&!this.state.won&&empty.has(cell);
      nodes.push(el('rect',{x:x-tileSize/2,y:y-tileSize/2,width:tileSize,height:tileSize,rx:CABLE_TILE_RADIUS,class:`cable-tile${warn?' empty-warn':''}`}));
    }
    const decks=level.bridges.map(cell=>{
      const [x,y]=this.point(cell);
      const bounds={x:x-BRIDGE_HALF_WIDTH,y:y-BRIDGE_HALF_HEIGHT,width:BRIDGE_HALF_WIDTH*2,height:BRIDGE_HALF_HEIGHT*2};
      const clipId=`bridge-top-${cell}`;
      const clip=el('clipPath',{id:clipId});
      // Extend past the deck's outline so its end caps never cut across the upper cable.
      clip.append(el('rect',{...bounds,x:bounds.x-BRIDGE_CABLE_OVERLAP,width:bounds.width+2*BRIDGE_CABLE_OVERLAP}));
      nodes.push(
        clip,
        el('rect',{x:x-8.5,y:y-17,width:17,height:34,rx:3,class:'bridge-tunnel'})
      );
      return {cell,x,y,bounds,clipId};
    });

    const routePaths=routes.map(route=>cablePath(route.map(node=>this.point(node>>1))));
    let hintPath;
    if(this.hint){
      hintPath=cablePath(this.hint.path.map(node=>this.point(node>>1)));
      nodes.push(
        el('path',{d:hintPath,class:'cable-hint-outline'}),
        el('path',{d:hintPath,class:'cable-hint',stroke:CABLE_COLORS[this.hint.id]})
      );
    }
    routePaths.forEach((d,id)=>{
      if(d)nodes.push(el('path',{d,class:'cable-outline'}),el('path',{d,stroke:CABLE_COLORS[id],class:'cable-body'}));
    });

    // The deck always covers the tunnel. Repaint only the real upper route
    // inside it, including when a drag stops partway across.
    for(const {cell,x,y,bounds,clipId} of decks){
      nodes.push(el('rect',{...bounds,y:bounds.y+2.3,rx:4,class:'bridge-edge'}));
      nodes.push(el('rect',{...bounds,rx:4,class:'bridge-deck'}));
      const upper=el('g',{'clip-path':`url(#${clipId})`});
      const id=routes.findIndex(route=>route.includes(cell*2));
      const d=routePaths[id];
      if(d){
        upper.append(el('path',{d,class:'cable-outline'}),el('path',{d,stroke:CABLE_COLORS[id],class:'cable-body'}));
      }else if(hintPath&&this.hint.path.includes(cell*2)){
        upper.append(el('path',{d:hintPath,class:'cable-hint',stroke:CABLE_COLORS[this.hint.id]}));
      }else{
        upper.append(el('path',{d:`M${x-11},${y}h22`,class:'bridge-guide'}));
      }
      nodes.push(upper);
    }

    level.pairs.forEach(({a,b,relay},id)=>{
      const color=CABLE_COLORS[id];
      const fill=`url(#cable-socket-${id})`;
      const linked=this.state.connected(id,routes[id]);
      for(const cell of [a,b]){
        const [x,y]=this.point(cell);
        const socket=el('g',{
          class:`cable-socket${linked?' linked':''}`,
          'data-socket':id,
          'data-cell':cell,
          'data-focus':`socket-${cell}`,
          role:'button',
          tabindex:0,
          'aria-label':`Socket ${id+1}, row ${Math.floor(cell/level.cols)+1}, column ${cell%level.cols+1}`
        });
        socket.append(
          el('circle',{cx:x,cy:y,r:14,fill,class:'socket-pin'}),
          createSymbol(id,x,y)
        );
        if(linked)socket.prepend(el('circle',{cx:x,cy:y,r:16.5,class:'socket-linked'}));
        nodes.push(socket);
      }

      if(relay!==undefined){
        const [x,y]=this.point(relay);
        const passed=routes[id].includes(relay*2);
        const tag=el('g',{class:'cable-relay','aria-label':`Relay for cable ${id+1}`});
        if(this.relayCue===relay&&!passed)tag.append(el('circle',{cx:x,cy:y,r:17,stroke:color,class:'relay-cue'}));
        tag.append(
          el('rect',{x:x-9,y:y-9,width:18,height:18,rx:3,transform:`rotate(45 ${x} ${y})`,
            ...(passed?{fill}:{}),stroke:passed?'var(--art-ink, #160b83)':color,class:passed?'relay-box':'relay-box unpassed'}),
          createSymbol(id,x,y,.75,passed?null:color)
        );
        nodes.push(tag);
      }
    });
    this.paint(nodes);
  }
}
