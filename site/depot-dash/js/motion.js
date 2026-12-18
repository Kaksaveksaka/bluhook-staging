// AUTO-SYNCED from packages/puzzle-engine/motion.js — edit the source in packages/ and run "npm run sync".
import {direction} from './engine.js';

// Stop the moving arrow's tip at the first blocking stroke, not at its center.
export function collisionTravel(arrow,blocker,spacing=34){
  const head=arrow.cells.at(-1),[dx,dy]=direction(arrow);
  let nearest=Infinity,cell=null;
  for(const p of blocker.cells){
    const along=(p[0]-head[0])*dx+(p[1]-head[1])*dy;
    const across=(p[0]-head[0])*(-dy)+(p[1]-head[1])*dx;
    if(across===0&&along>0&&along<nearest){nearest=along;cell=p;}
  }
  if(!cell)return 0;
  const bh=blocker.cells.at(-1),bd=direction(blocker);
  const opposingTip=cell[0]===bh[0]&&cell[1]===bh[1]&&bd[0]*dx+bd[1]*dy===-1;
  return Math.max(0,nearest*spacing-12-(opposingTip?12:4.5));
}

// Both escape and blocked movement follow the same body track. Sampling zero
// reproduces the original points exactly, so rollback never drifts the puzzle.
export function trailSampler(points,extension){
  const distances=[0];
  for(let i=1;i<points.length;i++)distances.push(distances.at(-1)+Math.hypot(points[i][0]-points[i-1][0],points[i][1]-points[i-1][1]));
  const length=distances.at(-1),last=points.at(-1),before=points.at(-2);
  const d=Math.hypot(last[0]-before[0],last[1]-before[1]);
  const track=[...points,[last[0]+(last[0]-before[0])/d*extension,last[1]+(last[1]-before[1])/d*extension]];
  distances.push(length+extension);
  const at=distance=>{
    for(let i=1;i<track.length;i++)if(distances[i]>=distance){
      const t=(distance-distances[i-1])/(distances[i]-distances[i-1]);
      return [track[i-1][0]+(track[i][0]-track[i-1][0])*t,track[i-1][1]+(track[i][1]-track[i-1][1])*t];
    }
    return track.at(-1);
  };
  return {length,sample(distance){
    const visible=[at(distance)];
    for(let i=1;i<track.length;i++)if(distances[i]>distance&&distances[i]<distance+length)visible.push(track[i]);
    visible.push(at(distance+length));return visible;
  }};
}
