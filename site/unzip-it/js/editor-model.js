// AUTO-SYNCED from packages/puzzle-engine/editor-model.js — edit the source in packages/ and run "npm run sync".
import {key,DIRECTIONS} from './engine.js';
import {generatePuzzle} from './generator.js';
import {analyzeLevel} from './analysis.js';
import {CHALLENGE_BANDS} from './progression.js';
export class LevelDraft{
  constructor({cols=12,rows=14,mask=[],arrows=[]}={}){this.cols=cols;this.rows=rows;this.mask=mask.map(c=>[...c]);this.arrows=arrows.map(a=>({...a,cells:a.cells.map(c=>[...c])}));this.undoStack=[];this.redoStack=[];}
  snapshot(){return {cols:this.cols,rows:this.rows,mask:this.mask.map(c=>[...c]),arrows:this.arrows.map(a=>({...a,cells:a.cells.map(c=>[...c])}))};}
  checkpoint(){this.undoStack.push(this.snapshot());this.undoStack=this.undoStack.slice(-40);this.redoStack=[];}
  restore(s){Object.assign(this,new LevelDraft(s).snapshot());}
  undo(){const s=this.undoStack.pop();if(!s)return false;this.redoStack.push(this.snapshot());this.restore(s);return true;}
  redo(){const s=this.redoStack.pop();if(!s)return false;this.undoStack.push(this.snapshot());this.restore(s);return true;}
  paint(cells,enabled){const set=new Map(this.mask.map(c=>[key(c),c]));const erased=new Set();
    for(const c of cells){if(c[0]<0||c[1]<0||c[0]>=this.cols||c[1]>=this.rows)continue;if(enabled)set.set(key(c),[...c]);else{set.delete(key(c));erased.add(key(c));}}
    this.mask=[...set.values()];if(!enabled)this.arrows=this.arrows.filter(a=>!a.cells.some(c=>erased.has(key(c))));
  }
  removeArrowAt(cell){this.arrows=this.arrows.filter(a=>!a.cells.some(c=>key(c)===key(cell)));}
  addArrow(cells){
    const allowed=new Set(this.mask.map(key)),occupied=new Set(this.arrows.flatMap(a=>a.cells.map(key))),seen=new Set();
    if(cells.length<2)throw new Error('Drag at least two cells, from tail to arrow tip.');
    for(let i=0;i<cells.length;i++){
      const c=cells[i];if(!allowed.has(key(c))||occupied.has(key(c))||seen.has(key(c)))throw new Error('Draw on empty layout cells without crossing a path.');
      if(i&&Math.abs(c[0]-cells[i-1][0])+Math.abs(c[1]-cells[i-1][1])!==1)throw new Error('Use horizontal and vertical steps.');seen.add(key(c));
    }
    const id=Math.max(-1,...this.arrows.map(a=>a.id))+1;this.arrows.push({id,color:id%3,cells:cells.map(c=>[...c])});
  }
  resize(cols,rows){this.cols=cols;this.rows=rows;this.mask=this.mask.filter(([x,y])=>x<cols&&y<rows);this.arrows=this.arrows.filter(a=>a.cells.every(([x,y])=>x<cols&&y<rows));}
}
export async function generateForTarget(config,mask,{attempts=30,onProgress=()=>{}}={}){
  const [lo,hi]=CHALLENGE_BANDS[config.difficulty],target={Easy:55,Normal:63,Hard:72,'Very Hard':79,Extreme:85}[config.difficulty];let best=null,cost=Infinity;
  for(let i=0;i<attempts;i++){
    const candidate=generatePuzzle({...config,number:1,seed:config.seed+i*104729,candidatePaths:14},mask),metrics=analyzeLevel(candidate);
    const nextCost=Math.abs(metrics.score-target)+(metrics.score<lo||metrics.score>hi?1000:0)+(metrics.coverage<.97?500:0);
    if(nextCost<cost){best={level:candidate,metrics};cost=nextCost;}
    onProgress(i+1,attempts);if(cost<=3)break;
    await new Promise(r=>setTimeout(r,0));
  }
  return {...best,targetMatched:best.metrics.difficulty===config.difficulty};
}
