// position is the start of the vehicle on its lane. A position of -1 marks
// a dispatched vehicle. All distances on a lane count as one slide.
export function depotOccupancy(level, positions) {
  const grid=new Int16Array(level.cols*level.rows).fill(-1);
  for(const cell of level.loadingBays??[])grid[cell]=-2;
  level.vehicles.forEach(({axis,lane,length},id)=>{
    if(positions[id]<0)return;
    for(let d=0;d<length;d++){
      const cell=positions[id]+d;
      grid[axis==='h'?lane*level.cols+cell:cell*level.cols+lane]=id;
    }
  });
  return grid;
}

export function depotMoves(level,positions,onlyId) {
  const grid=depotOccupancy(level,positions), moves=[];
  const goal=level.goals.find(({id})=>positions[id]>=0);
  level.vehicles.forEach(({axis,lane,length},id)=>{
    const start=positions[id];
    if(start<0||onlyId!==undefined&&id!==onlyId)return;
    const extent=axis==='h'?level.cols:level.rows;
    const cell=n=>axis==='h'?lane*level.cols+n:n*level.cols+lane;
    let left=start,right=start;
    while(left>0&&grid[cell(left-1)]===-1){left--;moves.push({id,to:left});}
    while(right+length<extent&&grid[cell(right+length)]===-1){right++;moves.push({id,to:right});}
    if(goal?.id===id&&(goal.end==='max'?right+length===extent:left===0))moves.push({id,to:-1});
  });
  return moves;
}

export function depotPositionKey(level) {
  const base=Math.max(level.cols,level.rows)+1;
  if(!Number.isSafeInteger(base**level.vehicles.length))return positions=>positions.join(',');
  return positions=>positions.reduce((key,position)=>key*base+position+1,0);
}

export function solveDepot(level,start=level.start,budget=200000) {
  const atGoal=positions=>level.goals.every(({id})=>positions[id]===-1);
  if(atGoal(start))return {path:[],distance:0,openings:0,optimalOpenings:0,visited:1,truncated:false};
  const initial=depotMoves(level,start);
  const positionKey=depotPositionKey(level);
  const startKey=positionKey(start);
  const base=Math.max(level.cols,level.rows)+1;
  const weights=typeof startKey==='number'?start.map((_,id)=>base**(start.length-1-id)):null;
  const nodes=[{positions:start,key:startKey,parent:-1,depth:0,options:0n}];
  const visited=new Map([[startKey,0]]);
  let found=-1, mask=0n;
  for(let cursor=0;cursor<nodes.length;cursor++){
    const current=nodes[cursor];
    if(found>=0&&current.depth>nodes[found].depth)break;
    if(atGoal(current.positions)){
      if(found<0)found=cursor;
      mask|=current.options;
      continue;
    }
    if(found>=0)continue;
    const moves=cursor===0?initial:depotMoves(level,current.positions);
    for(const [i,move] of moves.entries()){
      const key=weights?current.key+(move.to-current.positions[move.id])*weights[move.id]:
        positionKey(current.positions.map((position,id)=>id===move.id?move.to:position));
      const previous=visited.get(key);
      const options=cursor===0?1n<<BigInt(i):current.options;
      if(previous!==undefined){
        if(nodes[previous].depth===current.depth+1)nodes[previous].options|=options;
        continue;
      }
      if(nodes.length>=budget)return {path:null,openings:initial.length,visited:nodes.length,truncated:true};
      const positions=[...current.positions];
      positions[move.id]=move.to;
      visited.set(key,nodes.length);
      nodes.push({positions,key,parent:cursor,move,depth:current.depth+1,options});
    }
  }
  if(found<0)return {path:null,openings:initial.length,visited:nodes.length,truncated:false};
  const path=[];
  for(let index=found;nodes[index].parent!==-1;index=nodes[index].parent)path.unshift(nodes[index].move);
  const optimalOpenings=initial.reduce((count,_,i)=>count+Number((mask>>BigInt(i))&1n),0);
  return {path,distance:path.length,openings:initial.length,optimalOpenings,visited:nodes.length,truncated:false};
}

export class DepotState {
  constructor(level,saved) {
    this.level=level;
    this.positions=[...level.start];
    this.history=[];
    this.moves=0;
    if(saved&&this.valid(saved.positions)){
      this.positions=[...saved.positions];
      this.moves=Number.isSafeInteger(saved.moves)&&saved.moves>=0?saved.moves:0;
    }
  }
  valid(positions){
    if(!Array.isArray(positions)||positions.length!==this.level.start.length)return false;
    const occupied=new Set(this.level.loadingBays);
    const goalOrder=this.level.goals.map(({id})=>id);
    let foundPending=false;
    for(const id of goalOrder){
      if(positions[id]!==-1)foundPending=true;
      else if(foundPending)return false;
    }
    return this.level.vehicles.every(({axis,lane,length},id)=>{
      const start=positions[id], extent=axis==='h'?this.level.cols:this.level.rows;
      if(start===-1)return goalOrder.includes(id);
      if(!Number.isInteger(start)||start<0||start+length>extent)return false;
      for(let offset=0;offset<length;offset++){
        const cell=axis==='h'?lane*this.level.cols+start+offset:(start+offset)*this.level.cols+lane;
        if(occupied.has(cell))return false;
        occupied.add(cell);
      }
      return true;
    });
  }
  get progress(){return this.level.goals.filter(({id})=>this.positions[id]===-1).length/this.level.goals.length;}
  get won(){return this.progress===1;}
  snapshot(){return {positions:this.positions,moves:this.moves};}
  commit({id,to}){
    if(!depotMoves(this.level,this.positions,id).some(move=>move.to===to))return false;
    this.history.push(this.positions);
    this.positions=this.positions.map((p,index)=>index===id?to:p);
    this.moves++;
    return true;
  }
  undo(){
    if(!this.history.length)return false;
    this.positions=this.history.pop();this.moves++;
    return true;
  }
  nextHint(){return solveDepot(this.level,this.positions).path?.[0]??null;}
}
