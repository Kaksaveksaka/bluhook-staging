// AUTO-SYNCED from packages/puzzle-engine/analysis.js — edit the source in packages/ and run "npm run sync".
import {DIRECTIONS,key,direction,occupancyFor} from './engine.js';

export const DIFFICULTIES=['Easy','Normal','Hard','Very Hard','Extreme'];
export function countTurns(arrow){
  let turns=0;
  for(let i=2;i<arrow.cells.length;i++){
    const a=arrow.cells[i-2],b=arrow.cells[i-1],c=arrow.cells[i];
    if(b[0]-a[0]!==c[0]-b[0]||b[1]-a[1]!==c[1]-b[1])turns++;
  }
  return turns;
}
export function validateLevel(level){
  const errors=[];
  if(!level||!Number.isInteger(level.cols)||!Number.isInteger(level.rows)||level.cols<2||level.rows<2||level.cols>48||level.rows>48)return ['Grid dimensions must be integers between 2 and 48.'];
  if(!Array.isArray(level.mask)||!level.mask.length||level.mask.length>2304)return ['Draw a grid layout first.'];
  const allowed=new Set(),occupied=new Set(),ids=new Set();
  for(const c of level.mask){
    if(!Array.isArray(c)||c.length!==2||!c.every(Number.isInteger)||c[0]<0||c[1]<0||c[0]>=level.cols||c[1]>=level.rows){errors.push('A layout cell is outside the grid.');break;}
    if(allowed.has(key(c)))errors.push('Layout cells must be unique.');allowed.add(key(c));
  }
  if(!Array.isArray(level.arrows)||!level.arrows.length||level.arrows.length>1152)return [...errors,'Add at least one arrow (maximum 1152).'];
  for(const arrow of level.arrows){
    if(!Number.isInteger(arrow.id)||ids.has(arrow.id)){errors.push('Arrow IDs must be unique integers.');break;}ids.add(arrow.id);
    if(!Number.isInteger(arrow.color)||arrow.color<0||arrow.color>2){errors.push('Arrow colors must use palette indices 0–2.');break;}
    if(!Array.isArray(arrow.cells)||arrow.cells.length<2||arrow.cells.length>2304){errors.push('Every arrow needs at least two cells.');break;}
    let bad=false;
    for(let i=0;i<arrow.cells.length;i++){
      const c=arrow.cells[i];
      if(!Array.isArray(c)||c.length!==2||!c.every(Number.isInteger)||!allowed.has(key(c))){errors.push(`Arrow ${arrow.id+1} leaves the drawn layout.`);bad=true;break;}
      if(occupied.has(key(c))){errors.push('Arrows overlap or cross themselves.');bad=true;break;}occupied.add(key(c));
      if(i&&Math.abs(c[0]-arrow.cells[i-1][0])+Math.abs(c[1]-arrow.cells[i-1][1])!==1){errors.push('Arrow cells must be adjacent, without diagonal steps.');bad=true;break;}
    }
    if(bad)break;
    const [dx,dy]=direction(arrow),body=new Set(arrow.cells.slice(0,-1).map(key));let [x,y]=arrow.cells.at(-1);
    for(x+=dx,y+=dy;x>=0&&y>=0&&x<level.cols&&y<level.rows;x+=dx,y+=dy)if(body.has(`${x},${y}`)){errors.push(`Arrow ${arrow.id+1} points into its own body.`);break;}
  }
  return [...new Set(errors)];
}
export function dependencyGraph(level){
  const occupied=occupancyFor(level.arrows),blockers=new Map(),dependents=new Map(level.arrows.map(a=>[a.id,new Set()]));
  for(const arrow of level.arrows){
    const needed=new Set(),[dx,dy]=direction(arrow);let [x,y]=arrow.cells.at(-1);
    for(x+=dx,y+=dy;x>=0&&y>=0&&x<level.cols&&y<level.rows;x+=dx,y+=dy){const id=occupied.get(`${x},${y}`);if(id!==undefined&&id!==arrow.id)needed.add(id);}
    blockers.set(arrow.id,needed);for(const id of needed)dependents.get(id).add(arrow.id);
  }
  return {blockers,dependents};
}
// Available moves can change depending on which safe arrow the player removes.
// Keep several traces, rather than claiming one solver order is the only path.
export function choiceTrace(level,strategy='narrow',graph=dependencyGraph(level)){
  const counts=new Map([...graph.blockers].map(([id,set])=>[id,set.size])),free=new Set([...counts].filter(([,n])=>n===0).map(([id])=>id));
  const choices=[free.size],order=[],unlocks=[],depth=new Map(level.arrows.map(a=>[a.id,1]));
  let state=level.seed??17;
  while(free.size){
    const gain=id=>[...graph.dependents.get(id)].filter(other=>counts.get(other)===1).length;
    const options=[...free].sort((a,b)=>a-b);
    let chosen;
    if(strategy==='random'){state=(Math.imul(state,1664525)+1013904223)>>>0;chosen=options[state%options.length];}
    else chosen=options.sort((a,b)=>(strategy==='wide'?gain(b)-gain(a):gain(a)-gain(b))||a-b)[0];
    free.delete(chosen);order.push(chosen);let released=0;
    for(const other of graph.dependents.get(chosen)){
      counts.set(other,counts.get(other)-1);depth.set(other,Math.max(depth.get(other),depth.get(chosen)+1));
      if(counts.get(other)===0){free.add(other);released++;}
    }
    counts.delete(chosen);choices.push(free.size);unlocks.push(released);
  }
  return {solvable:order.length===level.arrows.length,order,choices,unlocks,depth:Math.max(0,...depth.values())};
}
export function classifyDifficulty(score){return score<59?'Easy':score<68?'Normal':score<76?'Hard':score<83?'Very Hard':'Extreme';}
export function analyzeLevel(level){
  const errors=validateLevel(level);if(errors.length)return {valid:false,solvable:false,errors,score:0,difficulty:'Invalid'};
  const graph=dependencyGraph(level),traces=['narrow','wide','random'].map(s=>choiceTrace(level,s,graph));
  const trace=traces[0],n=level.arrows.length;
  if(!trace.solvable)return {valid:false,solvable:false,errors:['Circular blocking: no complete solution exists.'],score:0,difficulty:'Unsolvable',traces};
  const turns=level.arrows.reduce((sum,a)=>sum+countTurns(a),0),cells=level.arrows.reduce((sum,a)=>sum+a.cells.length,0);
  const decisions=Math.max(1,n-3),ratios=trace.choices.slice(0,n).map((c,i)=>c/(n-i));
  const forcedFraction=trace.choices.slice(0,decisions).filter(c=>c===1).length/decisions;
  const pressure=1-ratios.slice(0,decisions).reduce((a,b)=>a+b,0)/decisions;
  const edges=[...graph.blockers.values()].reduce((sum,s)=>sum+s.size,0);
  const horizon=Math.max(1,n-Math.max(3,Math.ceil(n*.2)));
  const profiles=traces.map(t=>{
    const counts=t.choices.slice(0,horizon);
    return {frontier:counts.reduce((a,b)=>a+b,0)/counts.length,
      pressure:counts.reduce((sum,c,i)=>sum+1-c/(n-i),0)/counts.length,
      scarcity:counts.reduce((sum,c,i)=>sum+Math.min(1,Math.max(1,Math.sqrt((n-i)/80))/Math.max(1,c)),0)/counts.length,
      bottlenecks:counts.filter((c,i)=>c<=Math.max(2,Math.floor((n-i)*.025))).length/counts.length};
  });
  // Use the easiest tested order: a narrow solver trace cannot inflate a label
  // while another order turns most of the board into independent exits.
  const sustainedPressure=Math.min(...profiles.map(p=>p.pressure));
  const scarcity=Math.min(...profiles.map(p=>p.scarcity));
  const sustainedBottlenecks=Math.min(...profiles.map(p=>p.bottlenecks));
  const independentFraction=level.arrows.filter(a=>!graph.blockers.get(a.id).size&&countTurns(a)===0).length/n;
  const structural=(1-trace.choices[0]/n)*14+sustainedPressure*20+scarcity*22+
    Math.sqrt(Math.max(0,trace.depth-1)/Math.max(1,n-1))*14+Math.min(1,(trace.depth-1)/25)*12+
    Math.min(1,turns/n/4)*7+Math.min(1,edges/n/4)*6+Math.min(1,Math.log2(n)/7)*5+sustainedBottlenecks*12;
  const score=Math.round(Math.min(100,edges?structural*Math.min(1,Math.sqrt(n/18)):Math.min(20,Math.log2(n)*2+turns/n*2)));
  const third=Math.max(1,Math.floor(n/3)),avg=xs=>Number((xs.reduce((a,b)=>a+b,0)/Math.max(1,xs.length)).toFixed(2));
  return {valid:true,solvable:true,errors:[],score,difficulty:classifyDifficulty(score),arrows:n,cells,coverage:cells/level.mask.length,
    turns,turnsPerArrow:turns/n,
    independentFraction:Number(independentFraction.toFixed(3)),sustainedPressure:Number(sustainedPressure.toFixed(3)),
    sustainedBottlenecks:Number(sustainedBottlenecks.toFixed(3)),easiestFrontier:Number(Math.max(...profiles.map(p=>p.frontier)).toFixed(2)),dependencyDepth:trace.depth,blockingEdges:edges,openingChoices:trace.choices[0],openingRatio:trace.choices[0]/n,
    forcedFraction:Number(forcedFraction.toFixed(3)),choicePressure:Number(pressure.toFixed(3)),maxUnlock:Math.max(0,...trace.unlocks),
    earlyChoices:avg(trace.choices.slice(0,third)),middleChoices:avg(trace.choices.slice(third,third*2)),lateChoices:avg(trace.choices.slice(third*2,n)),
    choices:trace.choices,unlocks:trace.unlocks,order:trace.order,traces};
}
