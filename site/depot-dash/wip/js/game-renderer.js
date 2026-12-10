import {el} from './renderer.js';
import {PaperGameBoard,PAPER_PITCH,paperPoint} from './paper-game.js';
import {depotMoves} from './game-engine.js';

const DEPOT_PAINTS=[
  {top:'#ff789c',bottom:'#f02c62',stripe:'#fff9ed',name:'Coral'},
  {top:'#6cf0b3',bottom:'#1db978',stripe:'#fff9ed',name:'Mint'},
  {top:'#fff078',bottom:'#f2be1a',stripe:'#fffdf2',name:'Sun'},
  {top:'#8cd8ff',bottom:'#3e9ed9',stripe:'#f5fcff',name:'Sky'},
  {top:'#c5b3ff',bottom:'#7f63db',stripe:'#faf8ff',name:'Lavender'},
  {top:'#ffc275',bottom:'#eb8024',stripe:'#fffaf2',name:'Tangerine'}
];
const DEPOT_GOAL_PAINT=[0,1,3,4];
const DEPOT_TILE_INSET=3;
const DEPOT_TILE_RADIUS=7;
const DEPOT_CURB_WIDTH=9;

export class DepotDashView extends PaperGameBoard {
  constructor(svg,commit){
    super(svg,commit);
    this.animState=null;
    this.puffs=[];
    this.ensureDefs();
    svg.addEventListener('keydown',event=>this.keyPress(event),true);
    svg.addEventListener('click',event=>{
      if(this.inputLocked||this.isAnimating||this.ignoreClick)return;
      const gate=event.target.closest('[data-gate]');
      if(!gate)return;
      const id=Number(gate.dataset.gate);
      const activeIndex=this.state.level.goals.findIndex(({id:gid})=>this.state.positions[gid]>=0);
      const goalIndex=this.state.level.goals.findIndex(({id:gid})=>gid===id);
      if(goalIndex!==activeIndex){
        const activeNumber=activeIndex+1;
        this.onSfx?.('bump');
        gate.classList.remove('bump');
        void gate.offsetWidth;
        gate.classList.add('bump');
        this.onMessage?.(`Dispatch car ${activeNumber} first!`);
        return;
      }
      const moves=depotMoves(this.state.level,this.state.positions,id);
      if(moves.some(m=>m.to===-1)){
        this.animateDispatch(id,this.state.level.goals[goalIndex].end);
      }else{
        this.onSfx?.('bump');
        this.onMessage?.('Clear the vehicles blocking this lane first.');
      }
    });
  }

  ensureDefs(){
    if(this.defs.querySelector('#depot-lot-grad'))return;
    const lot=el('linearGradient',{id:'depot-lot-grad',x1:'0%',y1:'0%',x2:'100%',y2:'100%'});
    lot.append(
      el('stop',{offset:'0%', 'stop-color':'#f3ece0'}),
      el('stop',{offset:'100%', 'stop-color':'#e7decf'})
    );
    const glass=el('linearGradient',{id:'depot-glass',x1:'0%',y1:'0%',x2:'100%',y2:'100%'});
    glass.append(
      el('stop',{offset:'0%', 'stop-color':'#3b358f'}),
      el('stop',{offset:'100%', 'stop-color':'#181352'})
    );
    const roofGloss=el('linearGradient',{id:'depot-roof-sheen',x1:'0%',y1:'0%',x2:'0%',y2:'100%'});
    roofGloss.append(
      el('stop',{offset:'0%', 'stop-color':'#ffffff','stop-opacity':'0.42'}),
      el('stop',{offset:'55%', 'stop-color':'#ffffff','stop-opacity':'0.06'}),
      el('stop',{offset:'100%', 'stop-color':'#160b83','stop-opacity':'0.08'})
    );
    this.defs.append(lot,glass,roofGloss);

    DEPOT_PAINTS.forEach((p,i)=>{
      const g=el('linearGradient',{id:`depot-paint-${i}`,x1:'0%',y1:'0%',x2:'0%',y2:'100%'});
      g.append(
        el('stop',{offset:'0%','stop-color':p.top}),
        el('stop',{offset:'100%','stop-color':p.bottom})
      );
      this.defs.append(g);
    });
  }

  pick(point,event){
    if(event.target.closest('[data-gate]'))return null;
    const {level,positions}=this.state;
    const id=level.vehicles.findIndex(({axis,lane,length},index)=>{
      const position=positions[index];
      if(position<0)return false;
      const horizontal=axis==='h';
      const [x,y]=paperPoint(horizontal?position-.5:lane,horizontal?lane:position-.5);
      const along=horizontal?point[0]-x:point[1]-y;
      const across=horizontal?point[1]-y:point[0]-x;
      return along>=-2&&along<=length*PAPER_PITCH+2&&Math.abs(across)<=20;
    });
    if(id<0)return null;
    const origin=positions[id],{axis,length}=level.vehicles[id];
    const extent=axis==='h'?level.cols:level.rows;
    const direction=axis==='h'?0:1;
    const moves=depotMoves(level,positions,id);
    const options=moves.filter(move=>move.to>=0).map(move=>move.to);
    const exit=moves.some(move=>move.to===-1)?level.goals.find(goal=>goal.id===id).end:null;
    return {
      id,origin,position:origin,lastSlot:origin,to:origin,at:point[direction],
      direction,exit,extent,length,
      min:Math.min(origin,...options),
      max:Math.max(origin,...options)
    };
  }

  follow(point){
    const drag=this.drag;
    const raw=drag.origin+(point[drag.direction]-drag.at)/PAPER_PITCH;
    const dispatch=drag.exit==='max'&&raw>drag.extent-drag.length+.34||drag.exit==='min'&&raw<-.34;
    const visual=dispatch?(drag.exit==='max'?drag.extent-drag.length+.55:-.55):Math.min(drag.max,Math.max(drag.min,raw));
    if(Math.abs(visual-drag.position)<.01)return;
    drag.position=visual;
    drag.to=dispatch?-1:Math.round(visual);
    if(drag.to>=0&&drag.to!==drag.lastSlot){
      drag.lastSlot=drag.to;
      this.onSfx?.('tick');
    }
    this.draw();
  }

  release(drag){
    if(this.isAnimating)return;
    const movedDist=Math.abs(drag.position-drag.origin);
    if(drag.to===-1){
      this.animateDispatch(drag.id,drag.exit,drag.position);
      return;
    }
    if(movedDist<0.08&&drag.exit){
      this.animateDispatch(drag.id,drag.exit,drag.origin);
      return;
    }
    if(drag.to!==drag.origin){
      this.animateSnap(drag.id,drag.position,drag.to);
    }
  }

  animateSnap(id,fromPos,toPos){
    const reduced=this.svg.ownerDocument?.documentElement?.classList?.contains('reduced-motion');
    if(reduced||typeof requestAnimationFrame==='undefined'||Math.abs(toPos-fromPos)<0.03){
      this.commit({id,to:toPos});
      return;
    }
    this.isAnimating=true;
    const start=performance.now(),duration=105;
    const step=now=>{
      const t=Math.min(1,(now-start)/duration);
      const ease=1-Math.pow(1-t,3);
      this.animState={id,position:fromPos+(toPos-fromPos)*ease};
      this.draw();
      if(t<1){
        requestAnimationFrame(step);
      }else{
        this.animState=null;
        this.isAnimating=false;
        this.commit({id,to:toPos});
        this.draw();
      }
    };
    requestAnimationFrame(step);
  }

  animateDispatch(id,end,fromPos=this.state.positions[id]){
    const vehicle=this.state.level.vehicles[id];
    const extent=vehicle.axis==='h'?this.state.level.cols:this.state.level.rows;
    const targetPos=end==='max'?extent+0.55:-vehicle.length-0.55;
    this.onSfx?.('dispatch');
    const reduced=this.svg.ownerDocument?.documentElement?.classList?.contains('reduced-motion');
    if(reduced||typeof requestAnimationFrame==='undefined'){
      this.commit({id,to:-1});
      return;
    }
    this.isAnimating=true;
    const puffOffsets=[0.18,0.42,0.7];
    const start=performance.now(),duration=235;
    const step=now=>{
      const t=Math.min(1,(now-start)/duration);
      const ease=t*t*(1.4-0.4*t);
      const curPos=fromPos+(targetPos-fromPos)*ease;
      this.animState={id,position:curPos,opacity:Math.max(0,1-Math.max(0,(t-0.55)/0.45))};
      this.puffs=puffOffsets.filter(p=>t>=p*0.45).map((p,idx)=>{
        const age=Math.min(1,(t-p*0.45)/0.65);
        const backPos=end==='max'?fromPos+idx*0.25:fromPos+vehicle.length-idx*0.25;
        return {vehicle,position:backPos,age,idx};
      });
      this.draw();
      if(t<1){
        requestAnimationFrame(step);
      }else{
        this.animState=null;
        this.puffs=[];
        this.isAnimating=false;
        this.commit({id,to:-1});
        this.draw();
      }
    };
    requestAnimationFrame(step);
  }

  keyPress(event){
    if(this.inputLocked||this.isAnimating||this.drag)return;
    const car=event.target.closest?.('[data-car]');
    const gate=event.target.closest?.('[data-gate]');
    if(!car&&!gate)return;
    const id=Number(car?.dataset.car??gate.dataset.gate);
    const {axis}=this.state.level.vehicles[id];
    let to;
    if(event.key==='Enter'||event.key===' ')to=-1;
    else if(axis==='h'&&event.key==='ArrowRight'||axis==='v'&&event.key==='ArrowDown')to=this.state.positions[id]+1;
    else if(axis==='h'&&event.key==='ArrowLeft'||axis==='v'&&event.key==='ArrowUp')to=this.state.positions[id]-1;
    else return;
    event.preventDefault();event.stopImmediatePropagation();
    if(to===-1){
      const moves=depotMoves(this.state.level,this.state.positions,id);
      const goal=this.state.level.goals.find(g=>g.id===id);
      if(goal&&moves.some(m=>m.to===-1))this.animateDispatch(id,goal.end);
      else this.onSfx?.('bump');
    }else if(to>=0){
      this.commit({id,to});
    }
  }

  transform(vehicle,position){
    const horizontal=vehicle.axis==='h';
    const [x,y]=horizontal?paperPoint(position-.5,vehicle.lane):paperPoint(vehicle.lane,position-.5);
    return `translate(${x},${y})${horizontal?'':' rotate(90)'}`;
  }

  car(vehicle,id,position,goal,goalSpec,opacity=1){
    const horizontal=vehicle.axis==='h';
    const span=vehicle.length*PAPER_PITCH;
    const paintIdx=goal>=0?DEPOT_GOAL_PAINT[goal]:2+(id%4);
    const paintUrl=`url(#depot-paint-${paintIdx})`;
    const facingMin=goal>=0?goalSpec.end==='min':(id%3===1);
    const isDragging=this.drag?.id===id;

    const node=el('g',{
      class:`depot-car${isDragging?' dragging':''}`,
      'data-car':id,
      'data-focus':`vehicle-${id}`,
      role:'button',
      tabindex:0,
      'aria-label':`${goal>=0?`Dispatch car ${goal+1}`:vehicle.length===3?'Semi truck':id%2===0?'Sedan':'Van'}, ${horizontal?'horizontal':'vertical'} lane`,
      transform:this.transform(vehicle,position),
      opacity:String(opacity)
    });

    const chassis=el('g',facingMin?{transform:`translate(${span},0) scale(-1,1)`}:{});

    if(vehicle.length===3){
      // 6 symmetric tires
      for(const wx of [13,31,108])for(const wy of [-17.5,13.5]){
        chassis.append(el('rect',{x:wx,y:wy,width:13,height:4,rx:2,class:'depot-wheel'}));
      }
      // Ground shadow
      chassis.append(
        el('rect',{x:6,y:-13.5,width:82,height:30,rx:5.5,class:'depot-car-shadow'}),
        el('rect',{x:92,y:-12.5,width:41,height:28,rx:7.5,class:'depot-car-shadow'})
      );
      // Hitch coupler
      chassis.append(el('rect',{x:84,y:-5.5,width:10,height:11,rx:2.5,class:'depot-hitch'}));
      // Cargo trailer
      chassis.append(
        el('rect',{x:5,y:-15,width:82,height:30,rx:5.5,fill:paintUrl,class:'depot-body'}),
        el('rect',{x:9.5,y:-11,width:73,height:22,rx:3.5,class:'depot-trailer'})
      );
      for(const rx of [25,45,65]){
        chassis.append(el('line',{x1:rx,x2:rx,y1:-10.5,y2:10.5,class:'depot-trailer-rib'}));
      }
      chassis.append(el('path',{d:'M13,-8.5H78',class:'depot-gloss-line'}));
      // Rear trailer taillights
      chassis.append(
        el('rect',{x:5.5,y:-10.5,width:2.8,height:5.5,rx:1.2,class:'depot-lamp-rear'}),
        el('rect',{x:5.5,y:5,width:2.8,height:5.5,rx:1.2,class:'depot-lamp-rear'})
      );
      // Tractor cab
      chassis.append(
        el('rect',{x:92,y:-14,width:41,height:28,rx:7.5,fill:paintUrl,class:'depot-body'}),
        el('rect',{x:100,y:-16.8,width:4,height:3,rx:1.3,class:'depot-mirror'}),
        el('rect',{x:100,y:13.8,width:4,height:3,rx:1.3,class:'depot-mirror'}),
        el('path',{d:'M112,-10.5L123,-8.5Q126,0 123,8.5L112,10.5Q115,0 112,-10.5Z',class:'depot-glass'}),
        el('path',{d:'M115,-7L121,-5M114,-2.5L119,-0.5',class:'depot-glass-glare'}),
        el('rect',{x:95,y:-10,width:14,height:20,rx:3.5,fill:paintUrl,class:'depot-roof'}),
        el('rect',{x:95,y:-10,width:14,height:20,rx:3.5,fill:'url(#depot-roof-sheen)'}),
        el('path',{d:'M97,-7.5H106',class:'depot-gloss-line'}),
        el('rect',{x:128.5,y:-9.8,width:3.2,height:5.2,rx:1.4,class:'depot-lamp-front'}),
        el('rect',{x:128.5,y:4.6,width:3.2,height:5.2,rx:1.4,class:'depot-lamp-front'})
      );
    }else if(goal>=0||id%2===0){
      // Hero sport car (goal >= 0) or sleek City Sedan
      for(const wx of [14,64])for(const wy of [-17.5,13.5]){
        chassis.append(el('rect',{x:wx,y:wy,width:14,height:4,rx:2,class:'depot-wheel'}));
      }
      chassis.append(el('rect',{x:5.5,y:-13.5,width:82,height:30,rx:11.5,class:'depot-car-shadow'}));
      chassis.append(
        el('rect',{x:60,y:-17.2,width:4.2,height:3.2,rx:1.4,class:'depot-mirror'}),
        el('rect',{x:60,y:14,width:4.2,height:3.2,rx:1.4,class:'depot-mirror'}),
        el('rect',{x:5,y:-15,width:82,height:30,rx:11.5,fill:paintUrl,class:'depot-body'})
      );
      if(goal>=0){
        chassis.append(
          el('rect',{x:7,y:-4.5,width:78,height:3.2,rx:1.5,fill:DEPOT_PAINTS[paintIdx].stripe,class:'depot-stripe'}),
          el('rect',{x:7,y:1.3,width:78,height:3.2,rx:1.5,fill:DEPOT_PAINTS[paintIdx].stripe,class:'depot-stripe'})
        );
      }else{
        chassis.append(
          el('line',{x1:70,x2:81,y1:-6.5,y2:-5.5,class:'depot-hood-crease'}),
          el('line',{x1:70,x2:81,y1:6.5,y2:5.5,class:'depot-hood-crease'})
        );
      }
      // Front & rear glass + glossy roof
      chassis.append(
        el('path',{d:'M53,-11.2L68,-9.2Q71.5,0 68,9.2L53,11.2Q56,0 53,-11.2Z',class:'depot-glass'}),
        el('path',{d:'M56,-7.5L64,-5.2M55,-2.5L62,-0.5',class:'depot-glass-glare'}),
        el('path',{d:'M24,-10.2L15.5,-8.2Q13.5,0 15.5,8.2L24,10.2Q21.5,0 24,-10.2Z',class:'depot-glass'}),
        el('rect',{x:26,y:-10.8,width:27,height:21.6,rx:5.5,fill:paintUrl,class:'depot-roof'}),
        el('rect',{x:26,y:-10.8,width:27,height:21.6,rx:5.5,fill:'url(#depot-roof-sheen)'}),
        el('path',{d:'M29,-8.2H50',class:'depot-gloss-line'}),
        el('rect',{x:82.5,y:-10.2,width:3.2,height:5.4,rx:1.4,class:'depot-lamp-front'}),
        el('rect',{x:82.5,y:4.8,width:3.2,height:5.4,rx:1.4,class:'depot-lamp-front'}),
        el('rect',{x:5.5,y:-10,width:2.8,height:5.2,rx:1.2,class:'depot-lamp-rear'}),
        el('rect',{x:5.5,y:4.8,width:2.8,height:5.2,rx:1.2,class:'depot-lamp-rear'})
      );
    }else{
      // Cargo Van (boxier silhouette with roof rack ribs)
      for(const wx of [14,64])for(const wy of [-17.5,13.5]){
        chassis.append(el('rect',{x:wx,y:wy,width:14,height:4,rx:2,class:'depot-wheel'}));
      }
      chassis.append(el('rect',{x:5.5,y:-13.5,width:82,height:30,rx:8,class:'depot-car-shadow'}));
      chassis.append(
        el('rect',{x:62,y:-17.2,width:4.2,height:3.2,rx:1.4,class:'depot-mirror'}),
        el('rect',{x:62,y:14,width:4.2,height:3.2,rx:1.4,class:'depot-mirror'}),
        el('rect',{x:5,y:-15,width:82,height:30,rx:8,fill:paintUrl,class:'depot-body'}),
        el('path',{d:'M61,-11.5L73.5,-9.5Q76.5,0 73.5,9.5L61,11.5Q63.5,0 61,-11.5Z',class:'depot-glass'}),
        el('path',{d:'M64,-7.5L71,-5M63,-2L69,0',class:'depot-glass-glare'}),
        el('rect',{x:10,y:-11.2,width:48,height:22.4,rx:4.5,fill:paintUrl,class:'depot-roof'}),
        el('rect',{x:10,y:-11.2,width:48,height:22.4,rx:4.5,fill:'url(#depot-roof-sheen)'}),
        el('path',{d:'M14,-8.6H53',class:'depot-gloss-line'})
      );
      for(const rx of [19,32,45]){
        chassis.append(el('line',{x1:rx,x2:rx,y1:-9.5,y2:9.5,class:'depot-van-rib'}));
      }
      chassis.append(
        el('rect',{x:82.5,y:-10.4,width:3.2,height:5.4,rx:1.4,class:'depot-lamp-front'}),
        el('rect',{x:82.5,y:5,width:3.2,height:5.4,rx:1.4,class:'depot-lamp-front'}),
        el('rect',{x:5.5,y:-10.2,width:2.8,height:5.2,rx:1.2,class:'depot-lamp-rear'}),
        el('rect',{x:5.5,y:5,width:2.8,height:5.2,rx:1.2,class:'depot-lamp-rear'})
      );
    }

    node.append(chassis);

    if(goal>=0){
      const bx=facingMin?52.5:39.5;
      const badge=el('g',{transform:`translate(${bx},0)${horizontal?'':' rotate(-90)'}`});
      badge.append(el('circle',{cx:0,cy:0,r:8.8,class:'depot-number-disc'}));
      const mark=el('text',{x:0,y:0.5,class:'depot-number'});
      mark.textContent=String(goal+1);
      badge.append(mark);
      node.append(badge);
    }
    return node;
  }

  draw(){
    const {level,positions}=this.state;
    const [left,top]=paperPoint(-.5,-.5),[right,bottom]=paperPoint(level.cols-.5,level.rows-.5);
    const w=right-left,h=bottom-top;
    const lotRadius=DEPOT_TILE_RADIUS+DEPOT_TILE_INSET;
    const curbRadius=lotRadius+DEPOT_CURB_WIDTH;
    const tileSize=PAPER_PITCH-2*DEPOT_TILE_INSET;
    const nodes=[
      el('rect',{x:left-DEPOT_CURB_WIDTH,y:top-DEPOT_CURB_WIDTH+3,width:w+2*DEPOT_CURB_WIDTH,height:h+2*DEPOT_CURB_WIDTH,rx:curbRadius,class:'depot-curb-shadow'}),
      el('rect',{x:left-DEPOT_CURB_WIDTH,y:top-DEPOT_CURB_WIDTH,width:w+2*DEPOT_CURB_WIDTH,height:h+2*DEPOT_CURB_WIDTH,rx:curbRadius,class:'depot-curb'}),
      el('rect',{x:left,y:top,width:w,height:h,rx:lotRadius,fill:'url(#depot-lot-grad)',class:'depot-lot'})
    ];

    // Subtle parking bay cells
    for(let cy=0;cy<level.rows;cy++){
      for(let cx=0;cx<level.cols;cx++){
        const [px,py]=paperPoint(cx,cy);
        nodes.push(el('rect',{x:px-tileSize/2,y:py-tileSize/2,width:tileSize,height:tileSize,rx:DEPOT_TILE_RADIUS,class:'depot-tile'}));
      }
    }
    for(let x=1;x<level.cols;x++){
      const [at]=paperPoint(x-.5,0);
      nodes.push(el('line',{x1:at,x2:at,y1:top+6,y2:bottom-6,class:'depot-lane'}));
    }
    for(let y=1;y<level.rows;y++){
      const [,at]=paperPoint(0,y-.5);
      nodes.push(el('line',{y1:at,y2:at,x1:left+6,x2:right-6,class:'depot-lane'}));
    }
    for(const cell of level.loadingBays??[]){
      const [x,y]=paperPoint(cell%level.cols,Math.floor(cell/level.cols));
      const crate=el('g',{class:'depot-loading-bay','aria-label':'Fixed loading bay',transform:`translate(${x},${y})`});
      crate.append(el('rect',{x:-15,y:-15,width:30,height:30,rx:3}),
        el('path',{d:'M-10 -10L10 10M10 -10L-10 10'}));
      nodes.push(crate);
    }

    const active=level.goals.findIndex(({id})=>positions[id]>=0);
    // Clear-path highlight when the active hero car can drive straight out
    if(active>=0&&!this.animState){
      const activeGoal=level.goals[active];
      const moves=depotMoves(level,positions,activeGoal.id);
      if(moves.some(m=>m.to===-1)){
        const veh=level.vehicles[activeGoal.id];
        const pos=positions[activeGoal.id];
        const horizontal=veh.axis==='h';
        const extent=horizontal?level.cols:level.rows;
        const startCell=activeGoal.end==='max'?pos+veh.length:0;
        const endCell=activeGoal.end==='max'?extent:pos;
        if(endCell>startCell){
          const [sx,sy]=horizontal?paperPoint(startCell-.5,veh.lane):paperPoint(veh.lane,startCell-.5);
          const span=(endCell-startCell)*PAPER_PITCH;
          nodes.push(el('rect',{
            x:horizontal?sx+2:sx-15,
            y:horizontal?sy-15:sy+2,
            width:horizontal?span-4:30,
            height:horizontal?30:span-4,
            rx:8,
            fill:DEPOT_PAINTS[DEPOT_GOAL_PAINT[active]].bottom,
            class:'depot-clear-lane'
          }));
        }
      }
    }

    // Cut-out exit bays breaking cleanly through the depot curb
    level.goals.forEach(({id,end},index)=>{
      const {axis,lane}=level.vehicles[id];
      const horizontal=axis==='h';
      const [gx,gy]=horizontal
        ?paperPoint(end==='max'?level.cols-.5:-.5,lane)
        :paperPoint(lane,end==='max'?level.rows-.5:-.5);
      const dir=end==='max'?1:-1;
      const done=positions[id]<0;
      const isActive=index===active;
      const isLocked=!done&&!isActive;
      const rot=horizontal?(dir>0?0:180):(dir>0?90:-90);

      const gate=el('g',{
        class:`depot-gate${isActive?' active':''}${done?' done':''}${isLocked?' locked':''}`,
        'data-gate':id,
        'data-focus':`gate-${id}`,
        role:'button',
        tabindex:0,
        'aria-label':`Exit ${index+1}${isLocked?' (locked until earlier car exits)':''}`,
        transform:`translate(${gx},${gy})`
      });

      const bay=el('g',{transform:`rotate(${rot})`});
      // Asphalt cutout apron breaking cleanly through both curb and lot wall
      bay.append(
        el('rect',{x:-4,y:-19.5,width:24,height:39,rx:5,class:'depot-exit-apron'}),
        el('line',{x1:-1.5,x2:18,y1:-20,y2:-20,class:'depot-exit-curb-edge'}),
        el('line',{x1:-1.5,x2:18,y1:20,y2:20,class:'depot-exit-curb-edge'})
      );
      // Safety bollards framing the opening
      for(const by of [-20,20]){
        bay.append(el('circle',{cx:9,cy:by,r:4.2,class:'depot-bollard'}));
      }
      // Directional chevrons pointing out of the bay
      const color=DEPOT_PAINTS[DEPOT_GOAL_PAINT[index]].bottom;
      bay.append(
        el('path',{d:'M2,-6L7,0L2,6',stroke:color,class:'depot-exit-chevron'}),
        el('path',{d:'M8,-6L13,0L8,6',stroke:color,class:'depot-exit-chevron second'})
      );
      // Red-and-white striped boom barrier if locked
      if(isLocked){
        bay.append(
          el('line',{x1:1,x2:1,y1:-17,y2:17,class:'depot-barrier-base'}),
          el('line',{x1:1,x2:1,y1:-17,y2:17,class:'depot-barrier-stripe'}),
          el('circle',{cx:1,cy:-17,r:3.6,class:'depot-barrier-post'})
        );
      }
      gate.append(bay);

      // Upright gate medallion on outer lip of bay
      const mx=horizontal?dir*18:0;
      const my=horizontal?0:dir*18;
      const med=el('g',{transform:`translate(${mx},${my})`});
      med.append(el('circle',{cx:0,cy:0,r:9.5,fill:done?'#24c481':color,class:'depot-gate-disc'}));
      const text=el('text',{x:0,y:0.5,class:'depot-gate-number'});
      text.textContent=done?'✓':String(index+1);
      med.append(text);
      gate.append(med);

      nodes.push(gate);
    });

    // Hint ghost & directional arrow (including to === -1 dispatch!)
    if(this.hint){
      const {id,to}=this.hint,vehicle=level.vehicles[id];
      const curPos=positions[id];
      const horizontal=vehicle.axis==='h';
      if(to>=0){
        nodes.push(el('rect',{
          x:5,y:-15,width:vehicle.length*PAPER_PITCH-10,height:30,rx:10,
          transform:this.transform(vehicle,to),
          class:'depot-hint'
        }));
      }
      const goalSpec=level.goals.find(g=>g.id===id);
      const targetSlot=to>=0?to:(goalSpec.end==='max'?(horizontal?level.cols:level.rows)-vehicle.length+0.6:-0.6);
      const midA=curPos+vehicle.length/2-0.5;
      const midB=targetSlot+vehicle.length/2-0.5;
      const [x1,y1]=horizontal?paperPoint(midA,vehicle.lane):paperPoint(vehicle.lane,midA);
      const [x2,y2]=horizontal?paperPoint(midB,vehicle.lane):paperPoint(vehicle.lane,midB);
      const ang=Math.atan2(y2-y1,x2-x1);
      const ax=x2-Math.cos(ang)*8,ay=y2-Math.sin(ang)*8;
      const px=-Math.sin(ang)*6,py=Math.cos(ang)*6;
      nodes.push(
        el('line',{x1,y1,x2:ax,y2:ay,class:'depot-hint-arrow'}),
        el('polygon',{points:`${x2},${y2} ${ax+px},${ay+py} ${ax-px},${ay-py}`,class:'depot-hint-head'})
      );
    }

    // Puff particles during animated dispatch
    for(const puff of this.puffs){
      const [px,py]=puff.vehicle.axis==='h'
        ?paperPoint(puff.position-.5,puff.vehicle.lane)
        :paperPoint(puff.vehicle.lane,puff.position-.5);
      nodes.push(el('circle',{
        cx:px,cy:py+(puff.idx-1)*4,
        r:3.5+puff.age*5.5,
        opacity:String(Math.max(0,(1-puff.age)*0.75)),
        class:'depot-puff'
      }));
    }

    // Vehicles
    positions.forEach((origin,id)=>{
      if(origin<0)return;
      let position=origin,opacity=1;
      if(this.animState?.id===id){
        position=this.animState.position;
        opacity=this.animState.opacity??1;
      }else if(this.drag?.id===id){
        position=this.drag.position;
      }
      const goalIdx=level.goals.findIndex(goal=>goal.id===id);
      const car=this.car(level.vehicles[id],id,position,goalIdx,goalIdx>=0?level.goals[goalIdx]:null,opacity);
      if(this.hint?.id===id)car.classList.add('hinted');
      nodes.push(car);
    });

    this.paint(nodes);
  }
}
