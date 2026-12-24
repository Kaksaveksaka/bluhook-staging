// AUTO-SYNCED from packages/puzzle-engine/generator.js — edit the source in packages/ and run "npm run sync".
import {DIRECTIONS, key, solveLevel} from './engine.js';

function randomSeed(seed) {
  return () => {
    let t = seed += 0x6D2B79F5;
    t = Math.imul(t ^ t >>> 15,t|1);
    t ^= t + Math.imul(t ^ t >>> 7,t|61);
    return ((t ^ t >>> 14)>>>0)/4294967296;
  };
}
const pick = (rng,arr) => arr[Math.floor(rng()*arr.length)];

export const SHAPE_META = {
  rectangle:      {label:'Rectangle',         group:'rectangle', minCols:5,  minRows:5,  minLevel:1,  fill:1.0,  maxTier:4},
  heart:          {label:'Heart',             group:'iconic',    minCols:18, minRows:22, minLevel:5,  fill:0.57, maxTier:3},
  cloud:          {label:'Cloud',             group:'iconic',    minCols:20, minRows:24, minLevel:9,  fill:0.51, maxTier:3},
  diamond:        {label:'Diamond',           group:'triangle',  minCols:18, minRows:20, minLevel:10, fill:0.50, maxTier:3},
  cat:            {label:'Cat',               group:'iconic',    minCols:22, minRows:26, minLevel:12, fill:0.68, maxTier:3},
  butterfly:      {label:'Butterfly',         group:'iconic',    minCols:22, minRows:26, minLevel:15, fill:0.71, maxTier:3},
  clover:         {label:'Clover',            group:'iconic',    minCols:22, minRows:26, minLevel:18, fill:0.72, maxTier:3},
  blob:           {label:'Organic',           group:'iconic',    minCols:22, minRows:26, minLevel:22, fill:0.57, maxTier:3},
  star:           {label:'Star',              group:'iconic',    minCols:24, minRows:28, minLevel:22, fill:0.31, maxTier:2},
  bolt:           {label:'Lightning',         group:'iconic',    minCols:24, minRows:28, minLevel:24, fill:0.30, maxTier:2},
  triangle:       {label:'Triangle',          group:'triangle',  minCols:18, minRows:20, minLevel:5,  fill:0.46, maxTier:3},
  hexagon:        {label:'Hexagon',           group:'geometric', minCols:18, minRows:20, minLevel:8,  fill:0.60, maxTier:3},
  circle:         {label:'Circle',            group:'geometric', minCols:18, minRows:20, minLevel:10, fill:0.69, maxTier:3},
  triangle_right: {label:'Right Triangle',    group:'triangle',  minCols:18, minRows:20, minLevel:11, fill:0.48, maxTier:3},
  shield:         {label:'Shield',            group:'geometric', minCols:20, minRows:24, minLevel:14, fill:0.68, maxTier:3},
  triangle_down:  {label:'Inverted Triangle', group:'triangle',  minCols:18, minRows:20, minLevel:15, fill:0.48, maxTier:3},
  house:          {label:'House',             group:'geometric', minCols:20, minRows:24, minLevel:16, fill:0.52, maxTier:3},
  hourglass:      {label:'Hourglass',         group:'triangle',  minCols:20, minRows:24, minLevel:17, fill:0.59, maxTier:3},
  octagon:        {label:'Octagon',           group:'geometric', minCols:18, minRows:20, minLevel:21, fill:0.70, maxTier:3},
  pentagon:       {label:'Pentagon',          group:'geometric', minCols:18, minRows:20, minLevel:21, fill:0.59, maxTier:3},
  trapezoid:      {label:'Trapezoid',         group:'geometric', minCols:18, minRows:20, minLevel:21, fill:0.57, maxTier:3},
  plus:           {label:'Plus',              group:'geometric', minCols:20, minRows:22, minLevel:21, fill:0.55, maxTier:3},
  arch:           {label:'Arch',              group:'geometric', minCols:18, minRows:20, minLevel:21, fill:0.75, maxTier:3},
  gem:            {label:'Gem',               group:'triangle',  minCols:20, minRows:24, minLevel:21, fill:0.49, maxTier:3},
  chevron:        {label:'Chevron',           group:'triangle',  minCols:22, minRows:26, minLevel:21, fill:0.41, maxTier:2},
  crescent:       {label:'Crescent',          group:'geometric', minCols:22, minRows:26, minLevel:22, fill:0.33, maxTier:2},
  arrow_up:       {label:'Arrow',             group:'iconic',    minCols:22, minRows:26, minLevel:22, fill:0.38, maxTier:2},
  pine:           {label:'Pine Tree',         group:'triangle',  minCols:24, minRows:28, minLevel:23, fill:0.42, maxTier:3},
  mushroom:       {label:'Mushroom',          group:'iconic',    minCols:22, minRows:26, minLevel:24, fill:0.55, maxTier:3},
  crown:          {label:'Crown',             group:'iconic',    minCols:24, minRows:28, minLevel:25, fill:0.48, maxTier:3},
  ghost:          {label:'Ghost',             group:'iconic',    minCols:22, minRows:26, minLevel:25, fill:0.64, maxTier:3},
  bell:           {label:'Bell',              group:'iconic',    minCols:22, minRows:26, minLevel:26, fill:0.51, maxTier:3},
  fish:           {label:'Fish',              group:'iconic',    minCols:24, minRows:28, minLevel:27, fill:0.43, maxTier:2},
  rocket:         {label:'Rocket',            group:'iconic',    minCols:24, minRows:28, minLevel:28, fill:0.42, maxTier:2},
  chess_pawn:     {label:'Chess Pawn',        group:'chess',     minCols:26, minRows:32, minLevel:20, fill:0.41, maxTier:3},
  chess_rook:     {label:'Chess Rook',        group:'chess',     minCols:28, minRows:34, minLevel:26, fill:0.54, maxTier:4},
  chess_bishop:   {label:'Chess Bishop',      group:'chess',     minCols:30, minRows:36, minLevel:34, fill:0.39, maxTier:3},
  chess_queen:    {label:'Chess Queen',       group:'chess',     minCols:36, minRows:42, minLevel:45, fill:0.51, maxTier:3},
  chess_king:     {label:'Chess King',        group:'chess',     minCols:36, minRows:42, minLevel:50, fill:0.47, maxTier:3},
  chess_knight:   {label:'Chess Knight',      group:'chess',     minCols:36, minRows:42, minLevel:56, fill:0.52, maxTier:3}
};
export const SHAPES = Object.keys(SHAPE_META);
const inPolygon=(x,y,points)=>{
  let inside=false;
  for(let i=0,j=points.length-1;i<points.length;j=i++){
    const [xi,yi]=points[i],[xj,yj]=points[j];
    if(((yi>y)!==(yj>y))&&(x<(xj-xi)*(y-yi)/(yj-yi)+xi))inside=!inside;
  }
  return inside;
};
export function shapeContains(shape,x,y){
  const ellipse=(cx,cy,rx,ry)=>((x-cx)/rx)**2+((y-cy)/ry)**2<=1;
  const box=(x0,y0,x1,y1)=>x>=x0&&x<=x1&&y>=y0&&y<=y1;
  if(shape==='cat')return inPolygon(x,y,[[.04,.01],[.35,.19],[.65,.19],[.96,.01],[.94,.53],[.86,.79],[.68,.96],[.32,.96],[.14,.79],[.06,.53]]);
  if(shape==='heart')return ellipse(.28,.28,.26,.25)||ellipse(.72,.28,.26,.25)||inPolygon(x,y,[[.03,.3],[.97,.3],[.89,.55],[.5,.98],[.11,.55]]);
  if(shape==='butterfly')return ellipse(.24,.28,.23,.27)||ellipse(.76,.28,.23,.27)||ellipse(.29,.72,.2,.24)||ellipse(.71,.72,.2,.24)||Math.abs(x-.5)<.07;
  if(shape==='star'){
    const points=Array.from({length:10},(_,i)=>{const a=-Math.PI/2+i*Math.PI/5,r=i%2?.23:.49;return [.5+Math.cos(a)*r,.5+Math.sin(a)*r];});
    return inPolygon(x,y,points);
  }
  if(shape==='cloud')return ellipse(.5,.38,.28,.35)||ellipse(.24,.52,.23,.25)||ellipse(.77,.53,.22,.25)||(x>.2&&x<.8&&y>.4&&y<.78);
  if(shape==='diamond')return Math.abs(x-.5)/.49+Math.abs(y-.5)/.49<=1;
  if(shape==='clover')return ellipse(.3,.3,.27,.27)||ellipse(.7,.3,.27,.27)||ellipse(.3,.7,.27,.27)||ellipse(.7,.7,.27,.27);
  if(shape==='bolt')return inPolygon(x,y,[[.44,.01],[.91,.01],[.62,.4],[.85,.4],[.2,.99],[.38,.57],[.12,.57]]);
  if(shape==='blob'){const a=Math.atan2(y-.5,x-.5),r=Math.hypot(x-.5,y-.5);return r<.41+.065*Math.sin(3*a)+.035*Math.cos(5*a);}
  if(shape==='triangle')return inPolygon(x,y,[[.44,.02],[.56,.02],[.98,.96],[.02,.96]]);
  if(shape==='triangle_down')return inPolygon(x,y,[[.02,.04],[.98,.04],[.56,.98],[.44,.98]]);
  if(shape==='triangle_right')return inPolygon(x,y,[[.04,.02],[.14,.02],[.96,.88],[.96,.96],[.04,.96]]);
  if(shape==='circle')return ellipse(.5,.5,.49,.49);
  if(shape==='hexagon')return inPolygon(x,y,[[.26,.04],[.74,.04],[.98,.5],[.74,.96],[.26,.96],[.02,.5]]);
  if(shape==='octagon')return inPolygon(x,y,[[.3,.02],[.7,.02],[.98,.3],[.98,.7],[.7,.98],[.3,.98],[.02,.7],[.02,.3]]);
  if(shape==='pentagon')return inPolygon(x,y,[[.45,.03],[.55,.03],[.97,.39],[.81,.97],[.19,.97],[.03,.39]]);
  if(shape==='trapezoid')return inPolygon(x,y,[[.22,.08],[.78,.08],[.98,.92],[.02,.92]]);
  if(shape==='plus')return box(.31,.03,.69,.97)||box(.03,.31,.97,.69);
  if(shape==='chevron')return inPolygon(x,y,[[.44,.04],[.56,.04],[.98,.54],[.98,.94],[.5,.5],[.02,.94],[.02,.54]]);
  if(shape==='hourglass')return inPolygon(x,y,[[.04,.03],[.96,.03],[.96,.12],[.64,.5],[.96,.88],[.96,.97],[.04,.97],[.04,.88],[.36,.5],[.04,.12]]);
  if(shape==='shield')return box(.08,.04,.92,.46)||(y>=.46&&y<=.97&&Math.abs(x-.5)<=.42*Math.sqrt(Math.max(0,1-((y-.46)/.52)**2))+.04*(1-(y-.46)/.52));
  if(shape==='arch')return ellipse(.5,.44,.47,.41)||box(.03,.44,.97,.97);
  if(shape==='house')return inPolygon(x,y,[[.44,.03],[.56,.03],[.98,.44],[.84,.44],[.84,.97],[.16,.97],[.16,.44],[.02,.44]]);
  if(shape==='gem')return inPolygon(x,y,[[.24,.06],[.76,.06],[.98,.36],[.56,.95],[.44,.95],[.02,.36]]);
  if(shape==='crescent')return ellipse(.5,.5,.48,.48)&&!ellipse(.72,.5,.36,.36)&&x<=.76;
  if(shape==='arrow_up')return inPolygon(x,y,[[.44,.03],[.56,.03],[.96,.46],[.69,.46],[.69,.97],[.31,.97],[.31,.46],[.04,.46]]);
  if(shape==='pine')return inPolygon(x,y,[[.43,.03],[.57,.03],[.82,.35],[.66,.35],[.9,.61],[.7,.61],[.95,.82],[.64,.82],[.64,.97],[.36,.97],[.36,.82],[.05,.82],[.3,.61],[.1,.61],[.34,.35],[.18,.35]]);
  if(shape==='crown')return inPolygon(x,y,[[.04,.22],[.13,.22],[.3,.52],[.45,.12],[.55,.12],[.7,.52],[.87,.22],[.96,.22],[.92,.9],[.08,.9]]);
  if(shape==='mushroom')return (ellipse(.5,.44,.48,.38)&&y<=.54)||box(.28,.5,.72,.96);
  if(shape==='bell')return ellipse(.5,.36,.32,.3)||inPolygon(x,y,[[.18,.34],[.82,.34],[.96,.82],[.04,.82]])||ellipse(.5,.84,.16,.13);
  if(shape==='rocket')return inPolygon(x,y,[[.44,.02],[.56,.02],[.72,.28],[.72,.64],[.95,.84],[.95,.96],[.7,.86],[.64,.96],[.36,.96],[.3,.86],[.05,.96],[.05,.84],[.28,.64],[.28,.28]]);
  if(shape==='fish')return ellipse(.38,.5,.36,.32)||inPolygon(x,y,[[.62,.5],[.96,.18],[.96,.82]]);
  if(shape==='ghost')return ellipse(.5,.38,.44,.34)||box(.06,.38,.94,.82)||ellipse(.2,.82,.14,.14)||ellipse(.5,.82,.14,.14)||ellipse(.8,.82,.14,.14);
  if(shape==='chess_pawn')return ellipse(.5,.2,.2,.16)||box(.27,.33,.73,.42)||inPolygon(x,y,[[.33,.41],[.67,.41],[.79,.79],[.21,.79]])||box(.12,.78,.88,.96);
  if(shape==='chess_rook')return box(.14,.05,.32,.24)||box(.41,.05,.59,.24)||box(.68,.05,.86,.24)||box(.14,.21,.86,.34)||inPolygon(x,y,[[.23,.33],[.77,.33],[.83,.79],[.17,.79]])||box(.1,.78,.9,.96);
  if(shape==='chess_bishop')return ellipse(.5,.09,.09,.06)||(inPolygon(x,y,[[.44,.13],[.56,.13],[.72,.3],[.66,.44],[.34,.44],[.28,.3]])&&!inPolygon(x,y,[[.55,.3],[.78,.17],[.78,.28]]))||box(.26,.43,.74,.5)||inPolygon(x,y,[[.32,.49],[.68,.49],[.8,.79],[.2,.79]])||box(.12,.78,.88,.96);
  if(shape==='chess_queen')return ellipse(.14,.16,.08,.07)||ellipse(.5,.09,.09,.07)||ellipse(.86,.16,.08,.07)||inPolygon(x,y,[[.08,.19],[.22,.19],[.34,.35],[.43,.13],[.57,.13],[.66,.35],[.78,.19],[.92,.19],[.8,.44],[.2,.44]])||box(.21,.43,.79,.5)||inPolygon(x,y,[[.29,.49],[.71,.49],[.82,.79],[.18,.79]])||box(.1,.78,.9,.96);
  if(shape==='chess_king')return box(.43,.02,.57,.26)||box(.33,.07,.67,.15)||inPolygon(x,y,[[.18,.26],[.82,.26],[.74,.45],[.26,.45]])||ellipse(.5,.31,.31,.1)||box(.22,.44,.78,.51)||inPolygon(x,y,[[.3,.5],[.7,.5],[.82,.79],[.18,.79]])||box(.1,.78,.9,.96);
  if(shape==='chess_knight')return inPolygon(x,y,[[.38,.03],[.48,.03],[.54,.11],[.68,.15],[.8,.27],[.86,.46],[.84,.79],[.18,.79],[.26,.61],[.36,.48],[.46,.39],[.3,.43],[.14,.48],[.08,.41],[.11,.3],[.25,.19],[.34,.12]])||box(.11,.78,.89,.96);
  return true;
}
// Start with the filled silhouette and peel escaping paths from its boundary.
// Each peeled head has an unobstructed ray through all still-unassigned cells,
// so the recorded peel order is a solution. Avoid stranding isolated cells.
export function generatePuzzle(config,customMask=null) {
  const number=config.number??1;
  if(!Number.isSafeInteger(number)||number<1)throw new Error('Level must be a positive safe integer');
  const {cols,rows,maxLength}=config,rng=randomSeed(config.seed);
  const mask=[];
  if(customMask)mask.push(...customMask.map(c=>[...c]));
  else for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(shapeContains(config.shape,x/(cols-1),y/(rows-1)))mask.push([x,y]);
  if(!mask.length)throw new Error('Draw a layout with at least two adjacent cells.');
  const remaining=new Map(mask.map(c=>[key(c),c])),peeled=[];
  const removedOwners=new Map(),peelDepth=[],original=new Set(mask.map(key));let roots=0;
  const neighbors=c=>DIRECTIONS.map(([dx,dy])=>[c[0]+dx,c[1]+dy]).filter(n=>remaining.has(key(n)));
  while(remaining.size){
    const left=new Map(),right=new Map(),top=new Map(),bottom=new Map();
    for(const [x,y] of remaining.values()){
      left.set(y,Math.min(left.get(y)??Infinity,x));right.set(y,Math.max(right.get(y)??-Infinity,x));
      top.set(x,Math.min(top.get(x)??Infinity,y));bottom.set(x,Math.max(bottom.get(x)??-Infinity,y));
    }
    const heads=[];
    for(const [x,y] of remaining.values())for(const [dx,dy] of DIRECTIONS){
      if((dx===-1&&x!==left.get(y))||(dx===1&&x!==right.get(y))||(dy===-1&&y!==top.get(x))||(dy===1&&y!==bottom.get(x)))continue;
      const behind=[x-dx,y-dy];if(remaining.has(key(behind))){
        const blockers=new Set();let rx=x+dx,ry=y+dy;
        for(;rx>=0&&ry>=0&&rx<cols&&ry<rows;rx+=dx,ry+=dy){const owner=removedOwners.get(`${rx},${ry}`);if(owner!==undefined)blockers.add(owner);}
        const depth=blockers.size?1+Math.max(...[...blockers].map(id=>peelDepth[id])):1;
        heads.push({head:[x,y],behind,blockers,depth});
      }
    }
    if(!heads.length)break;
    const dependent=heads.filter(h=>h.blockers.size>0),unblocked=heads.filter(h=>!h.blockers.size);
    let pool=heads;
    if(config.braided){
      if(roots<(config.rootBudget??2)&&unblocked.length)pool=unblocked;
      else if(dependent.length){
        pool=dependent;
        if(rng()<(config.chainStrength??.7)){
          const latest=dependent.filter(h=>h.blockers.has(peeled.length-1));
          const deepest=Math.max(...dependent.map(h=>h.depth));
          pool=latest.length?latest:dependent.filter(h=>h.depth===deepest);
        }
      }
    }
    let best=null,bestScore=-Infinity,bestHead=null;
    for(let attempt=0;attempt<(config.candidatePaths??18);attempt++){
      const candidate=pick(rng,pool),{head,behind}=candidate,path=[head,behind],used=new Set(path.map(key));
      const minimum=config.minLength??4,desired=minimum+Math.floor(rng()*Math.max(1,maxLength-minimum+1));let last=[behind[0]-head[0],behind[1]-head[1]],run=1;
      while(path.length<desired){
        const tail=path.at(-1),options=neighbors(tail).filter(n=>!used.has(key(n)));if(!options.length)break;
        const straight=options.find(n=>n[0]-tail[0]===last[0]&&n[1]-tail[1]===last[1]);
        const turned=options.filter(n=>n!==straight);
        const keepStraight=straight&&(run<(config.minRun??1)||(run<(config.maxRun??Infinity)&&rng()<(config.straightBias??.68)));
        const next=keepStraight?straight:pick(rng,turned.length?turned:options);
        const nextDir=[next[0]-tail[0],next[1]-tail[1]];run=nextDir[0]===last[0]&&nextDir[1]===last[1]?run+1:1;
        last=nextDir;path.push(next);used.add(key(next));
      }
      // Rescue a dangling neighbor when it can extend the tail of this path.
      const stranded=()=>{
        const found=new Map();
        for(const c of path)for(const n of neighbors(c))if(!used.has(key(n))&&neighbors(n).every(m=>used.has(key(m))))found.set(key(n),n);
        return [...found.values()];
      };
      let isolated=stranded();
      while(isolated.length===1&&Math.abs(isolated[0][0]-path.at(-1)[0])+Math.abs(isolated[0][1]-path.at(-1)[1])===1){
        path.push(isolated[0]);used.add(key(isolated[0]));isolated=stranded();
      }
      const bends=path.slice(2).reduce((sum,c,i)=>sum+((c[0]-path[i+1][0]!==path[i+1][0]-path[i][0]||c[1]-path[i+1][1]!==path[i+1][1]-path[i][1])?1:0),0);
      let successor=false;
      if(config.sustainChain){
        outer:for(const c of path)for(const [dx,dy] of DIRECTIONS){
          const h=[c[0]+dx,c[1]+dy],behind=[c[0]+dx*2,c[1]+dy*2];
          if(!remaining.has(key(h))||used.has(key(h))||!remaining.has(key(behind))||used.has(key(behind)))continue;
          let clear=true;
          for(let x=c[0],y=c[1];x>=0&&y>=0&&x<cols&&y<rows;x-=dx,y-=dy)if(remaining.has(`${x},${y}`)&&!used.has(`${x},${y}`)){clear=false;break;}
          if(clear){successor=true;break outer;}
        }
      }
      const lockScore=config.braided?(candidate.depth*(config.dependencyBias??6)+candidate.blockers.size*3):0;
      const score=path.length-isolated.length*400+bends*(config.bendBias??0)+lockScore+(successor?160:0)+rng()*3;
      if(score>bestScore){bestScore=score;best=path;bestHead=candidate;}
    }
    const owner=peeled.length;for(const c of best){remaining.delete(key(c));removedOwners.set(key(c),owner);}
    if(!bestHead.blockers.size)roots++;peelDepth.push(bestHead.depth);
    peeled.push(best.reverse());
  }
  const arrows=peeled.reverse().map((cells,id)=>({id,cells,color:id%3}));
  const covered=arrows.reduce((sum,a)=>sum+a.cells.length,0);
  const level={number,...config,mask,arrows,coverage:covered/mask.length};
  if(!arrows.length||!solveLevel(level))throw new Error('Level generation failed');
  return level;
}
