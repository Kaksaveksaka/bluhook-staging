// AUTO-SYNCED from packages/puzzle-engine/level-codec.js — edit the source in packages/ and run "npm run sync".
import {DIRECTIONS} from './engine.js';
import {shapeContains} from './generator.js';
export function packLevel(level){
  return {number:level.number,cols:level.cols,rows:level.rows,shape:level.shape,difficulty:level.difficulty,presentationScale:level.presentationScale??1,minCellPixels:level.minCellPixels??0,phase:level.phase,lesson:level.lesson,seed:level.seed,tutorial:!!level.tutorial,name:level.name,mask:level.shape==='custom'?level.mask.map(([x,y])=>x+y*level.cols):undefined,
    metrics:level.metrics,paths:level.arrows.map(a=>{
      let moves='';for(let i=1;i<a.cells.length;i++){const [x,y]=a.cells[i],b=a.cells[i-1];moves+='URDL'[DIRECTIONS.findIndex(d=>d[0]===x-b[0]&&d[1]===y-b[1])];}
      return [a.cells[0][0]+a.cells[0][1]*level.cols,moves,a.color];
    })};
}
export function unpackLevel(record){
  const {cols,rows}=record,mask=[];
  if(record.mask)mask.push(...record.mask.map(n=>[n%cols,Math.floor(n/cols)]));
  else for(let y=0;y<rows;y++)for(let x=0;x<cols;x++)if(shapeContains(record.shape,x/(cols-1),y/(rows-1)))mask.push([x,y]);
  const arrows=record.paths.map(([start,moves,color],id)=>{
    const cells=[[start%cols,Math.floor(start/cols)]];
    for(const move of moves){const d=DIRECTIONS['URDL'.indexOf(move)],b=cells.at(-1);cells.push([b[0]+d[0],b[1]+d[1]]);}
    return {id,cells,color};
  });
  return {...record,arrows,mask,coverage:arrows.reduce((n,a)=>n+a.cells.length,0)/mask.length};
}
