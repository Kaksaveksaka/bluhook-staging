import {campaignSpec} from './progression.js';
export function tutorialLevel(number){
  if(number>3)return null;
  const spec=campaignSpec(number),paths=number===1?[
    [[0,0],[1,0],[2,0]],[[4,1],[4,2],[4,3]],[[2,4],[1,4],[0,4]]
  ]:number===2?[
    [[0,0],[0,1],[1,1],[2,1]],[[3,2],[4,2],[4,3],[4,4]],[[2,5],[1,5],[1,4],[0,4]]
  ]:[
    [[0,2],[1,2],[2,2]],[[4,3],[4,2],[4,1]],[[2,5],[1,5],[0,5]],[[5,6],[4,6],[4,5]]
  ];
  return {...spec,mask:Array.from({length:spec.cols*spec.rows},(_,i)=>[i%spec.cols,Math.floor(i/spec.cols)]),arrows:paths.map((cells,id)=>({id,cells,color:id%3})),tutorial:true};
}
