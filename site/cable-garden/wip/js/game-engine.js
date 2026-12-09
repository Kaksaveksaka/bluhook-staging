export const CABLE_COLORS = ['#6b52db','#ff4f7b','#ffd83b','#34d399','#ff9838','#4ab8ea','#b08df5','#13838b','#a12867'];
export const CABLE_MARKS = ['✦','◆','●','▲','✚','☾','■','✕','○'];

export function cableNetwork(level) {
  const bridges = new Set(level.bridges ?? []);
  const mask = new Set(level.mask);
  const nodes = level.mask.flatMap(cell=>bridges.has(cell)?[cell*2,cell*2+1]:[cell*2]);
  const fixed = new Map();
  level.pairs.forEach(({a,b,relay},id)=>{
    fixed.set(a*2,id);fixed.set(b*2,id);
    if(relay!==undefined)fixed.set(relay*2,id);
  });
  const moves = new Map(nodes.map(node=>{
    const cell=node>>1, x=cell%level.cols, y=Math.floor(cell/level.cols);
    const nearby=[[x-1,y],[x+1,y],[x,y-1],[x,y+1]].flatMap(([nx,ny],direction)=>{
      const target=nx+ny*level.cols, lane=direction>=2?1:0;
      if(nx<0||nx>=level.cols||ny<0||!mask.has(target)||(bridges.has(cell)&&(node%2)!==lane))return [];
      return [target*2+(bridges.has(target)?lane:0)];
    });
    return [node,nearby];
  }));
  return {nodes,moves,fixed,bridges};
}

// Exhaustive within a checked visit budget. Across a bridge, the horizontal
// and vertical lanes are separate nodes in both the game and the solver.
export function solveCables(level,{limit=2,budget=150000}={}) {
  const net=cableNetwork(level);
  const occupied=new Set(), solutions=[], routes=level.pairs.map(()=>[]);
  let visits=0, branches=0, backtracks=0, truncated=false;
  const canEnter=(id,node)=>!occupied.has(node)&&(!net.fixed.has(node)||net.fixed.get(node)===id);
  const distance=index=>{
    const {a,b,relay}=level.pairs[index];
    return Math.abs(a%level.cols-b%level.cols)+Math.abs(Math.floor(a/level.cols)-Math.floor(b/level.cols))+(relay===undefined?0:1);
  };
  const order=level.pairs.map((_,i)=>i).sort((a,b)=>distance(a)-distance(b));
  const stop=()=>solutions.length>=limit||truncated;
  const checkDegrees=level.mask.length>36;
  const ends=checkDegrees?new Set(level.pairs.flatMap(({a,b})=>[a*2,b*2])):null;

  // A free tile needs two available neighbours, except for a socket or the
  // active cable tip. Ignore colours here to keep the test conservative.
  function remainingCanFill(tip){
    for(const node of net.nodes){
      if(occupied.has(node))continue;
      let degree=0;
      for(const next of net.moves.get(node))if(next===tip||!occupied.has(next))degree++;
      if(degree<(ends.has(node)?1:2))return false;
    }
    return true;
  }

  function reachable(id, start, end) {
    const queue=[start], seen=new Set(queue);
    for(let i=0;i<queue.length;i++){
      for(const node of net.moves.get(queue[i])){
        if(node===end)return true;
        if(!seen.has(node)&&canEnter(id,node)){seen.add(node);queue.push(node);}
      }
    }
    return start===end;
  }

  function pairAt(step) {
    if(stop())return;
    if(step===order.length){
      if(occupied.size===net.nodes.length)solutions.push(routes.map(route=>[...route]));
      return;
    }
    if(checkDegrees&&!remainingCanFill())return;
    for(const id of order.slice(step)){
      const {a,b,relay}=level.pairs[id];
      if(!reachable(id,a*2,relay===undefined?b*2:relay*2) ||
        relay!==undefined&&!reachable(id,relay*2,b*2))return;
    }
    const id=order[step];
    const {a,b,relay}=level.pairs[id], end=b*2, checkpoint=relay===undefined?null:relay*2;
    const route=routes[id];
    function walk(node,visitedRelay) {
      if(stop())return;
      if(++visits>budget){truncated=true;return;}
      occupied.add(node);route.push(node);
      if(node===end){
        if(visitedRelay)pairAt(step+1);
      }else if((!checkDegrees||route.length%3!==0||remainingCanFill(node))&&reachable(id,node,visitedRelay?end:checkpoint)){
        const options=net.moves.get(node).filter(next=>canEnter(id,next)&&(visitedRelay||next!==end)&&
          (!net.bridges.has(next>>1)||!route.some(previous=>previous>>1===next>>1)));
        if(options.length>1)branches++;
        for(const next of options){
          const before=solutions.length;
          walk(next,visitedRelay||next===checkpoint);
          if(before===solutions.length&&!truncated)backtracks++;
          if(stop())break;
        }
      }
      route.pop();occupied.delete(node);
    }
    walk(a*2,checkpoint===null);
  }
  pairAt(0);
  const openings=level.pairs.reduce((total,{a,b},id)=>total+[a,b].reduce((sum,cell)=>sum+
    net.moves.get(cell*2).filter(nd=>canEnter(id,nd)).length,0),0);
  return {solutions,visits,branches,backtracks,openings,truncated};
}

export class CableState {
  constructor(level,saved) {
    this.level=level;
    this.net=cableNetwork(level);
    this.routes=level.pairs.map(()=>[]);
    this.history=[];
    this.moves=0;
    if(!saved||!Array.isArray(saved.routes)||saved.routes.length!==this.routes.length)return;
    for(let id=0;id<this.routes.length;id++){
      if(!this.valid(id,saved.routes[id])){this.routes=level.pairs.map(()=>[]);return;}
      this.routes[id]=saved.routes[id];
    }
    if(Number.isSafeInteger(saved.moves)&&saved.moves>=0)this.moves=saved.moves;
  }
  get progress(){return this.routes.filter((_,id)=>this.connected(id)).length/this.routes.length;}
  get won(){return this.progress===1&&this.routes.reduce((sum,route)=>sum+route.length,0)===this.net.nodes.length;}
  snapshot(){return {routes:this.routes,moves:this.moves};}
  connected(id,route=this.routes[id]){
    const {a,b,relay}=this.level.pairs[id];
    return route.length>1 && [a*2,b*2].includes(route.at(-1)) && (relay===undefined||route.includes(relay*2));
  }
  missedRelay(id,route,node){
    const {a,b,relay}=this.level.pairs[id];
    return relay!==undefined&&route.length>0&&node!==route[0]&&
      (node===a*2||node===b*2)&&!route.includes(relay*2)?relay:undefined;
  }
  canStep(id,route,nd,{allowCut=false}={}) {
    if(!this.net.moves.has(nd)||route.some(previous=>previous>>1===nd>>1)||route.length&&this.connected(id,route))return false;
    if(route.length&&!this.net.moves.get(route.at(-1)).includes(nd))return false;
    const fixed=this.net.fixed.get(nd);
    if(fixed!==undefined&&fixed!==id)return false;
    if(this.missedRelay(id,route,nd)!==undefined)return false;
    if(allowCut)return true;
    return !this.routes.some((other,index)=>index!==id&&other.includes(nd));
  }
  valid(id,route,opts){
    if(!Array.isArray(route))return false;
    if(!route.length)return true;
    const {a,b}=this.level.pairs[id];
    return [a*2,b*2].includes(route[0])&&route.every((nd,i)=>this.canStep(id,route.slice(0,i),nd,opts));
  }
  commit(id,route,{allowCut=false}={}) {
    if(this.routes[id].join()===route.join()||!this.valid(id,route,{allowCut}))return false;
    this.history.push(this.routes);
    if(allowCut){
      const taken=new Set(route);
      this.routes=this.routes.map((current,index)=>{
        if(index===id)return [...route];
        const hit=current.findIndex(nd=>taken.has(nd));
        if(hit<0)return current;
        const trimmed=current.slice(0,hit);
        return trimmed.length<2?[]:trimmed;
      });
    }else{
      this.routes=this.routes.map((current,index)=>index===id?[...route]:current);
    }
    this.moves++;
    return true;
  }
  undo(){
    if(!this.history.length)return false;
    this.routes=this.history.pop();
    this.moves++;
    return true;
  }
  nextHint(){
    const id=this.routes.findIndex((route,index)=>{
      const correct=this.level.solution[index];
      return route.join()!==correct.join()&&route.join()!==[...correct].reverse().join();
    });
    return id<0?null:{id,path:this.level.solution[id]};
  }
}
