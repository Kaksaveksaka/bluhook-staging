// AUTO-SYNCED from packages/puzzle-engine/progression.js — edit the source in packages/ and run "npm run sync".
import {SHAPE_META} from './generator.js';
export const CAMPAIGN_SIZE=500;
export const CAMPAIGN_VERSION=3;
export const CHALLENGE_BANDS={Easy:[0,58],Normal:[59,67],Hard:[68,75],'Very Hard':[76,82],Extreme:[83,100]};
const opening=[
  [5,5,'Easy','rectangle',.48],[6,6,'Easy','rectangle',.53],[6,7,'Easy','rectangle',.6],
  [12,14,'Normal','rectangle',1],[22,26,'Normal','triangle',1],[24,28,'Hard','heart',1],
  [18,22,'Easy','rectangle',1],[22,26,'Normal','hexagon',1],[24,28,'Normal','cloud',1],
  [28,32,'Hard','diamond',1],[24,28,'Easy','circle',1],[30,34,'Very Hard','cat',1],
  [28,32,'Normal','triangle_right',1],[28,32,'Normal','shield',1],[30,34,'Hard','butterfly',1],
  [26,30,'Easy','house',1],[28,32,'Normal','hourglass',1],[32,36,'Hard','clover',1],
  [26,30,'Easy','triangle_down',1],[34,40,'Very Hard','chess_pawn',1]
];
const cycle=['Easy','Normal','Normal','Hard','Easy','Very Hard','Easy','Normal','Hard','Extreme'];
const megaShapes=['chess_king','chess_knight','triangle','chess_queen','rectangle','chess_rook','shield','chess_bishop','chess_knight','chess_king'];
export const VARIETY_CURVE=[
  {chapter:1,paletteSize:36,rectShare:.07,triangleWeight:1.8,chessWeight:1.1,cooldown:10},
  {chapter:2,paletteSize:30,rectShare:.08,triangleWeight:1.7,chessWeight:1.15,cooldown:9},
  {chapter:3,paletteSize:26,rectShare:.09,triangleWeight:1.65,chessWeight:1.1,cooldown:8},
  {chapter:4,paletteSize:23,rectShare:.10,triangleWeight:1.6,chessWeight:1.1,cooldown:7},
  {chapter:5,paletteSize:20,rectShare:.11,triangleWeight:1.55,chessWeight:1.1,cooldown:6},
  {chapter:6,paletteSize:18,rectShare:.12,triangleWeight:1.5,chessWeight:1.1,cooldown:5},
  {chapter:7,paletteSize:16,rectShare:.14,triangleWeight:1.5,chessWeight:1.1,cooldown:4},
  {chapter:8,paletteSize:14,rectShare:.15,triangleWeight:1.45,chessWeight:1.1,cooldown:4},
  {chapter:9,paletteSize:12,rectShare:.16,triangleWeight:1.45,chessWeight:1.15,cooldown:3},
  {chapter:10,paletteSize:11,rectShare:.18,triangleWeight:1.45,chessWeight:1.2,cooldown:3}
];
function progressionRng(seed){
  return ()=>{
    let t=seed+=0x6D2B79F5;
    t=Math.imul(t^t>>>15,t|1);
    t^=t+Math.imul(t^t>>>7,t|61);
    return ((t^t>>>14)>>>0)/4294967296;
  };
}
function shuffleShapes(rng,arr){
  const copy=[...arr];
  for(let i=copy.length-1;i>0;i--){
    const j=Math.floor(rng()*(i+1));
    [copy[i],copy[j]]=[copy[j],copy[i]];
  }
  return copy;
}
function planCampaignShapes(){
  const rng=progressionRng(20260500);
  const allShapes=Object.keys(SHAPE_META);
  const seenCount=Object.fromEntries(allShapes.map(s=>[s,0]));
  const lastSeen=Object.fromEntries(allShapes.map(s=>[s,-999]));
  const chapterPalettes=VARIETY_CURVE.map((cfg,ch)=>{
    if(ch===0)return allShapes;
    const triangles=shuffleShapes(rng,allShapes.filter(s=>SHAPE_META[s].group==='triangle'));
    const otherChess=shuffleShapes(rng,allShapes.filter(s=>SHAPE_META[s].group==='chess'&&s!=='chess_rook'));
    const others=shuffleShapes(rng,allShapes.filter(s=>s!=='rectangle'&&SHAPE_META[s].group!=='triangle'&&SHAPE_META[s].group!=='chess'));
    const set=new Set(['rectangle','chess_rook',megaShapes[ch]]);
    for(const s of triangles.slice(0,3))if(set.size<cfg.paletteSize)set.add(s);
    for(const s of otherChess.slice(0,1))if(set.size<cfg.paletteSize)set.add(s);
    for(const s of shuffleShapes(rng,[...triangles.slice(3),...otherChess.slice(1),...others])){
      if(set.size>=cfg.paletteSize)break;
      set.add(s);
    }
    return [...set];
  });
  const planned=[];
  for(let n=1;n<=CAMPAIGN_SIZE;n++){
    const ch=Math.floor((n-1)/50),cfg=VARIETY_CURVE[ch];
    let chosen;
    if(n<=20)chosen=opening[n-1][3];
    else if(n%50===0)chosen=megaShapes[n/50-1];
    else{
      const diff=cycle[(n-21)%10],tier=['Easy','Normal','Hard','Very Hard','Extreme'].indexOf(diff);
      const prev=planned[n-2];
      if(tier===4){
        if(prev==='rectangle')chosen='chess_rook';
        else if(prev==='chess_rook')chosen='rectangle';
        else chosen=rng()<.55?'rectangle':'chess_rook';
      }else{
        const palette=chapterPalettes[ch];
        const nextMega=n%50===49?megaShapes[Math.floor(n/50)]:null;
        let eligible=palette.filter(s=>n>=SHAPE_META[s].minLevel&&tier<=SHAPE_META[s].maxTier);
        if(nextMega){
          const withoutMega=eligible.filter(s=>s!==nextMega);
          if(withoutMega.length)eligible=withoutMega;
        }
        const nonRect=eligible.filter(s=>s!=='rectangle');
        const wantRect=prev!=='rectangle'&&n-lastSeen.rectangle>=3&&nextMega!=='rectangle'&&rng()<cfg.rectShare;
        if(wantRect)chosen='rectangle';
        else{
          let pool=nonRect.filter(s=>n-lastSeen[s]>=cfg.cooldown);
          if(!pool.length)pool=nonRect.filter(s=>s!==prev);
          if(!pool.length)pool=eligible.filter(s=>s!==prev);
          if(!pool.length)pool=eligible;
          const unseen=pool.filter(s=>seenCount[s]===0);
          if(unseen.length&&(ch<=1||rng()<.6))chosen=unseen[Math.floor(rng()*unseen.length)];
          else{
            const weights=pool.map(s=>{
              const g=SHAPE_META[s].group;
              const base=g==='triangle'?cfg.triangleWeight:g==='chess'?cfg.chessWeight:1;
              return base/(1+seenCount[s]*.2);
            });
            const total=weights.reduce((a,b)=>a+b,0);
            let r=rng()*total;
            chosen=pool[pool.length-1];
            for(let i=0;i<pool.length;i++){
              r-=weights[i];
              if(r<=0){chosen=pool[i];break;}
            }
          }
        }
      }
    }
    planned.push(chosen);
    seenCount[chosen]++;
    lastSeen[chosen]=n;
  }
  return planned;
}
const campaignShapePlan=planCampaignShapes();
export function campaignSpec(number){
  if(!Number.isSafeInteger(number)||number<1||number>CAMPAIGN_SIZE)throw new Error(`Choose a campaign level from 1 to ${CAMPAIGN_SIZE}.`);
  const stage=Math.min(8,Math.max(0,Math.floor((number-21)/50))),growth=Math.floor(stage/2);
  let cols,rows,difficulty,shape=campaignShapePlan[number-1],presentationScale=1;
  if(number<=20)[cols,rows,difficulty,shape,presentationScale]=opening[number-1];
  else{
    difficulty=cycle[(number-21)%10];
    const sizes={Easy:[24+growth,28+growth],Normal:[28+growth,32+growth],Hard:[32+growth,36+growth],'Very Hard':[36+growth,40+growth],Extreme:[38+growth,44+growth]};
    [cols,rows]=sizes[difficulty];
    if(number%50===0){cols=48;rows=48;difficulty='Very Hard';}
    else{
      const meta=SHAPE_META[shape],tierIndex=['Easy','Normal','Hard','Very Hard','Extreme'].indexOf(difficulty);
      cols=Math.max(cols,meta.minCols);rows=Math.max(rows,meta.minRows);
      if(shape!=='rectangle'){
        const targetCells=[430,430,580,890,1260][tierIndex];
        if(cols*rows*meta.fill<targetCells){
          const scale=Math.sqrt(targetCells/(cols*rows*meta.fill));
          cols=Math.min(48,Math.ceil(cols*scale));
          rows=Math.min(48,Math.ceil(rows*scale));
        }
        if(tierIndex===4){cols=48;rows=48;}
      }
    }
  }
  const tier=['Easy','Normal','Hard','Very Hard','Extreme'].indexOf(difficulty);
  return {number,cols,rows,shape,difficulty,presentationScale,minCellPixels:number<=3?0:24,giant:cols>=36,large:cols>=24,
    minLength:[8,10,12,14,16][tier],maxLength:[30,34,38,42,44][tier],minRun:2,maxRun:[7,8,9,10,11][tier],straightBias:.7,bendBias:2.5,
    braided:true,rootBudget:number%50===0?1:number===4?3:number===5?3:number===6?2:[number<10?7:12,6,3,2,1][tier],chainStrength:[.15,.5,.85,1,1][tier],sustainChain:true,dependencyBias:[0,3,8,14,20][tier],
    seed:number*7919+4812,candidatePaths:32,targetScore:([number===7?48:55,63,72,79,85][tier]),
    lesson:number===1?'Tap a clear arrow':number===2?'Follow a bend':number===3?'Clear a blocker':number===6?'First challenge':number===7?'Use what you learned':number<=20?'Practice':'Explore',
    phase:number<=3?'teach':difficulty==='Easy'?'recover':['Hard','Very Hard','Extreme'].includes(difficulty)?'challenge':'practice'};
}
// A score alone is not a shipping gate. These reject the old parallel-exit
// boards and require actual tracing and sustained blocking after onboarding.
export function campaignQualityErrors(spec,m){
  if(spec.number<=3)return [];
  const tier=['Easy','Normal','Hard','Very Hard','Extreme'].indexOf(spec.difficulty),late=spec.number>=21,errors=[];
  const minArrows=late?[32,30,spec.shape==='rectangle'?60:40,65,110][tier]:spec.number===4?10:spec.number===5?16:spec.number===6?22:spec.number===7?18:[20,20,25,35,60][tier];
  if(m.arrows<minArrows)errors.push('too few paths');
  if(m.turnsPerArrow<(late?((spec.shape==='rectangle'||spec.number===21)?2:1.5):1.5))errors.push('too many straight paths');
  if(m.openingRatio>[.3,.25,.12,.08,.035][tier])errors.push('too many independent opening exits');
  if(m.independentFraction>.08)errors.push('too many independent straight arrows');
  if(m.dependencyDepth<(late?[8,14,22,32,50][tier]:spec.number===4?4:spec.number===7?5:[5,6,10,15,25][tier]))errors.push('blocker chains too shallow');
  if(m.easiestFrontier>[Math.max(10,m.arrows*.22),12,9,Math.max(7,m.arrows*.045),Math.max(6.5,m.arrows*.05)][tier])errors.push('too many easy exits throughout solving');
  if(late&&m.score<[52,60,68,76,83][tier])errors.push('below chapter challenge floor');
  if(tier===4&&m.sustainedBottlenecks<.14)errors.push('extreme lacks sustained bottlenecks');
  return errors;
}
